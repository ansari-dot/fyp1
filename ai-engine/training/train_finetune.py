"""Genuine multi-task PyTorch fine-tuning for ReWearX (CLIP / SigLIP + 12 MLP heads)."""

from __future__ import annotations

import argparse
import csv
import hashlib
import json
import os
import platform
import random
import sys
import time
from collections import Counter
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import numpy as np
import torch
import torch.nn as nn
import torch.nn.functional as F
from PIL import Image, ImageEnhance, ImageOps
from torch.utils.data import DataLoader, Dataset
from transformers import AutoModel, AutoProcessor

AI_ENGINE_DIR = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(AI_ENGINE_DIR))

from app.config import ALL_ATTRIBUTES, CLIP_MODEL_ID, MODELS_DIR
from training.eval_baseline import compute_classification_metrics

DEFAULT_MANIFEST = AI_ENGINE_DIR.parent / "rewearx-dataset-crawler" / "data" / "exports" / "ds-20261203-v32" / "manifest.jsonl"
DEFAULT_DATA_DIR = AI_ENGINE_DIR.parent / "rewearx-dataset-crawler" / "data"
DEFAULT_SOURCE_REGISTER = AI_ENGINE_DIR / "reports" / "source_clearance_register.csv"


def _read_manifest(path: Path) -> list[dict[str, Any]]:
    rows = [json.loads(line) for line in path.read_text(encoding="utf-8").splitlines() if line.strip()]
    if not rows:
        raise ValueError(f"Dataset manifest is empty: {path}")
    return rows


def _training_clearance(row: dict[str, Any], register: dict[str, dict[str, str]]) -> bool:
    source = register.get(str(row.get("source_site") or ""))
    if not source:
        return False
    scope = source.get("permission_scope", "").lower()
    return (
        source.get("license_status", "").lower() not in ("", "unknown", "unverified", "not_cleared")
        and source.get("permission_status", "").lower() == "permission_confirmed"
        and source.get("robots_status", "").lower() in ("clear", "allowed", "permitted", "compliant")
        and source.get("commercial_training_allowed", "").lower() in ("true", "yes", "allowed")
        and "commercial" in scope
        and "training" in scope
        and bool(source.get("owner_or_contact"))
        and bool(source.get("evidence_documentation_reference"))
        and bool(source.get("last_reviewed_at"))
        and source.get("reviewer", "").lower() != "automated_audit_only"
    )


def validate_training_rows(
    rows: list[dict[str, Any]],
    source_register_path: Path = DEFAULT_SOURCE_REGISTER,
) -> tuple[list[dict[str, Any]], dict[str, Any]]:
    """Return only human-verified rows from explicitly commercially cleared sources."""
    if not source_register_path.is_file():
        raise ValueError(f"Source clearance register is missing: {source_register_path}")

    with source_register_path.open("r", encoding="utf-8-sig", newline="") as stream:
        reader = csv.DictReader(stream)
        required = {
            "source_name", "license_status", "permission_status", "permission_scope",
            "commercial_training_allowed", "owner_or_contact", "evidence_documentation_reference",
            "robots_status", "last_reviewed_at", "reviewer",
        }
        missing = required - set(reader.fieldnames or [])
        if missing:
            raise ValueError(f"Source clearance register is missing columns: {', '.join(sorted(missing))}")
        register = {
            str(item.get("source_name") or "").strip(): {
                key: (value or "").strip() for key, value in item.items()
            }
            for item in reader
            if (item.get("source_name") or "").strip()
        }

    approved: list[dict[str, Any]] = []
    blockers: Counter[str] = Counter()
    for row in rows:
        cleared = _training_clearance(row, register)
        verified = row.get("label_status") == "human_verified"
        if not cleared:
            blockers["source_not_cleared_for_commercial_training"] += 1
        if not verified:
            blockers["label_not_human_verified"] += 1
        identity_ok = bool(row.get("product_type") and row.get("sha256") and row.get("image_id") and row.get("product_id") is not None)
        if not identity_ok:
            blockers["required_label_or_identity_missing"] += 1
        if cleared and verified and identity_ok:
            approved.append(row)

    return approved, {
        "manifest_rows": len(rows),
        "eligible_rows": len(approved),
        "blocked_rows": len(rows) - len(approved),
        "blockers": dict(blockers),
    }


def validate_split_integrity(rows: list[dict[str, Any]]) -> None:
    """Reject duplicate identities or products across the immutable dataset splits."""
    by_split: dict[str, dict[str, set[str]]] = {
        split: {"image_id": set(), "product_id": set(), "sha256": set()}
        for split in ("train", "val", "scraped_test")
    }
    for row in rows:
        split = row.get("split")
        if split not in by_split:
            raise ValueError(f"Unsupported or missing split: {split!r}")
        for key in ("image_id", "product_id", "sha256"):
            value = row.get(key)
            if value is not None:
                by_split[split][key].add(str(value))
    for key in ("image_id", "product_id", "sha256"):
        for left, right in (("train", "val"), ("train", "scraped_test"), ("val", "scraped_test")):
            overlap = by_split[left][key] & by_split[right][key]
            if overlap:
                raise ValueError(
                    f"Dataset leakage: {len(overlap)} overlapping {key} value(s) between {left} and {right}."
                )


def _sha256_file(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as stream:
        for block in iter(lambda: stream.read(1024 * 1024), b""):
            digest.update(block)
    return digest.hexdigest()


def _save_checkpoint(payload: dict[str, Any], path: Path) -> None:
    temporary_path = path.with_suffix(path.suffix + ".tmp")
    torch.save(payload, temporary_path)
    os.replace(temporary_path, path)


def _seed_worker(worker_id: int) -> None:
    worker_seed = torch.initial_seed() % (2**32)
    random.seed(worker_seed)
    np.random.seed(worker_seed)


class MultiTaskMlpHead(nn.Module):
    """2-layer GELU MLP head matching the existing ReWearX checkpoint architecture."""

    def __init__(self, in_dim: int, hidden_dim: int, out_dim: int, dropout: float = 0.25) -> None:
        super().__init__()
        self.fc1 = nn.Linear(in_dim, hidden_dim)
        self.drop = nn.Dropout(dropout)
        self.fc2 = nn.Linear(hidden_dim, out_dim)

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        return self.fc2(self.drop(F.gelu(self.fc1(x))))

    @classmethod
    def from_json_checkpoint(cls, data: dict[str, Any], dropout: float = 0.25) -> "MultiTaskMlpHead":
        head = cls(data["inDim"], data["hiddenDim"], data["outDim"], dropout=dropout)
        with torch.no_grad():
            head.fc1.weight.copy_(torch.tensor(data["W1"], dtype=torch.float32))
            head.fc1.bias.copy_(torch.tensor(data["b1"], dtype=torch.float32))
            head.fc2.weight.copy_(torch.tensor(data["W2"], dtype=torch.float32))
            head.fc2.bias.copy_(torch.tensor(data["b2"], dtype=torch.float32))
        return head


class ReWearXDataset(Dataset):
    """Multi-task clothing dataset reading from ds-20261203-v32 manifest.jsonl."""

    def __init__(
        self,
        rows: list[dict[str, Any]],
        data_dir: Path,
        task_classes: dict[str, list[str]],
        augment: bool = False,
    ) -> None:
        self.rows = rows
        self.data_dir = data_dir
        self.task_to_idx = {
            task: {label: idx for idx, label in enumerate(classes)}
            for task, classes in task_classes.items()
        }
        self.augment = augment

    def __len__(self) -> int:
        return len(self.rows)

    def _extract_label(self, row: dict[str, Any], task: str) -> str | None:
        if task == "product_type":
            return row.get("product_type")
        if task == "gender":
            d = row.get("department")
            return d if d in ("men", "women") else None
        if task == "color":
            cols = row.get("colors") or []
            return cols[0] if cols else None
        v = row.get(task)
        return str(v) if v is not None else None

    def __getitem__(self, idx: int) -> tuple[Image.Image, dict[str, int]]:
        row = self.rows[idx]
        img = ImageOps.exif_transpose(Image.open(self.data_dir / row["file"])).convert("RGB")
        if self.augment:
            if random.random() < 0.5:
                img = ImageOps.mirror(img)
            img = ImageEnhance.Brightness(img).enhance(random.uniform(0.9, 1.1))
            img = ImageEnhance.Contrast(img).enhance(random.uniform(0.9, 1.1))

        targets: dict[str, int] = {}
        for task, mapping in self.task_to_idx.items():
            lbl = self._extract_label(row, task)
            targets[task] = mapping.get(lbl, -1) if lbl is not None else -1
        return img, targets


def compute_sqrt_class_weights(
    rows: list[dict[str, Any]],
    task: str,
    classes: list[str],
) -> torch.Tensor:
    counts: Counter[str] = Counter()
    for r in rows:
        if task == "product_type":
            v = r.get("product_type")
        elif task == "gender":
            v = r.get("department") if r.get("department") in ("men", "women") else None
        elif task == "color":
            cols = r.get("colors") or []
            v = cols[0] if cols else None
        else:
            raw = r.get(task)
            v = str(raw) if raw is not None else None
        if v in classes:
            counts[v] += 1
    weights = [1.0 / max(counts[c], 1) ** 0.5 for c in classes]
    mean_w = sum(weights) / len(weights)
    return torch.tensor([w / mean_w for w in weights], dtype=torch.float32)


class ReWearXMultiTaskModel(nn.Module):
    """Vision backbone (CLIP or SigLIP) + 12 multi-task MLP heads."""

    def __init__(
        self,
        backbone_id: str,
        task_classes: dict[str, list[str]],
        init_from_dir: Path | None = None,
        unfreeze_vision_blocks: int = 2,
    ) -> None:
        super().__init__()
        self.backbone_id = backbone_id
        self.backbone = AutoModel.from_pretrained(backbone_id, local_files_only=True)

        # Freeze all backbone parameters first
        for p in self.backbone.parameters():
            p.requires_grad = False

        # Unfreeze last N vision encoder blocks + projection/layernorm
        vision = getattr(self.backbone, "vision_model", self.backbone)
        encoder_layers = getattr(getattr(vision, "encoder", None), "layers", None)
        if encoder_layers is not None and unfreeze_vision_blocks > 0:
            for layer in list(encoder_layers)[-unfreeze_vision_blocks:]:
                for p in layer.parameters():
                    p.requires_grad = True
        for attr_name in ("post_layernorm", "head"):
            mod = getattr(vision, attr_name, None)
            if mod is not None:
                for p in mod.parameters():
                    p.requires_grad = True
        if hasattr(self.backbone, "visual_projection"):
            for p in self.backbone.visual_projection.parameters():
                p.requires_grad = True

        # Infer embedding dimension
        if hasattr(self.backbone, "visual_projection"):
            emb_dim = self.backbone.visual_projection.out_features
        else:
            emb_dim = getattr(vision.config, "hidden_size", 512)

        self.emb_dim = emb_dim
        self.heads = nn.ModuleDict()

        for task, classes in task_classes.items():
            ckpt_file = (
                init_from_dir / ("best_checkpoint.json" if task == "product_type" else f"attr_head_{task}.json")
                if init_from_dir is not None
                else None
            )
            if ckpt_file is not None and ckpt_file.exists():
                data = json.loads(ckpt_file.read_text(encoding="utf-8"))
                if data.get("inDim") == emb_dim and data.get("outDim") == len(classes):
                    self.heads[task] = MultiTaskMlpHead.from_json_checkpoint(data)
                    continue
            self.heads[task] = MultiTaskMlpHead(emb_dim, 256, len(classes))

    def encode_images(self, pixel_values: torch.Tensor) -> torch.Tensor:
        if hasattr(self.backbone, "get_image_features"):
            feats = self.backbone.get_image_features(pixel_values=pixel_values)
            if not isinstance(feats, torch.Tensor):
                pooler = getattr(feats, "pooler_output", None)
                feats = pooler if pooler is not None else feats[0]
        else:
            out = self.backbone(pixel_values=pixel_values)
            pooler = getattr(out, "pooler_output", None)
            feats = pooler if pooler is not None else out.last_hidden_state[:, 0]
        return F.normalize(feats, dim=-1)

    def forward(self, pixel_values: torch.Tensor) -> dict[str, torch.Tensor]:
        emb = self.encode_images(pixel_values)
        return {task: head(emb) for task, head in self.heads.items()}


def load_task_classes(models_dir: Path) -> dict[str, list[str]]:
    ckpt = json.loads((models_dir / "best_checkpoint.json").read_text(encoding="utf-8"))
    tasks: dict[str, list[str]] = {"product_type": list(ckpt["classes"])}
    for attr in ALL_ATTRIBUTES:
        p = models_dir / f"attr_head_{attr}.json"
        if p.exists():
            tasks[attr] = list(json.loads(p.read_text(encoding="utf-8"))["classes"])
    return tasks


def collate_with_processor(processor: Any):
    def _fn(batch: list[tuple[Image.Image, dict[str, int]]]):
        imgs = [b[0] for b in batch]
        targets_list = [b[1] for b in batch]
        inputs = processor(images=imgs, return_tensors="pt")
        batched_targets = {
            k: torch.tensor([t[k] for t in targets_list], dtype=torch.long)
            for k in targets_list[0].keys()
        }
        return inputs["pixel_values"], batched_targets

    return _fn


def evaluate_split(
    model: ReWearXMultiTaskModel,
    loader: DataLoader,
    task_classes: dict[str, list[str]],
    device: str,
) -> dict[str, Any]:
    model.eval()
    all_true: dict[str, list[str]] = {t: [] for t in task_classes}
    all_pred: dict[str, list[str]] = {t: [] for t in task_classes}
    all_conf: dict[str, list[float]] = {t: [] for t in task_classes}
    all_top3: list[list[str]] = []

    t0 = time.perf_counter()
    n_imgs = 0
    with torch.inference_mode():
        for pixel_values, targets in loader:
            pixel_values = pixel_values.to(device)
            n_imgs += pixel_values.size(0)
            logits_dict = model(pixel_values)
            for task, logits in logits_dict.items():
                probs = F.softmax(logits, dim=-1).cpu().numpy()
                tgt = targets[task].numpy()
                classes = task_classes[task]
                for i, gt_idx in enumerate(tgt):
                    if gt_idx < 0:
                        continue
                    order = np.argsort(-probs[i])
                    all_true[task].append(classes[int(gt_idx)])
                    all_pred[task].append(classes[int(order[0])])
                    all_conf[task].append(round(float(probs[i, order[0]]), 4))
                    if task == "product_type":
                        all_top3.append([classes[int(idx)] for idx in order[:3]])

    latency_ms = round(((time.perf_counter() - t0) * 1000.0) / max(n_imgs, 1), 2)
    metrics: dict[str, Any] = {"mean_latency_ms": latency_ms, "tasks": {}}
    for task, classes in task_classes.items():
        metrics["tasks"][task] = compute_classification_metrics(
            all_true[task],
            all_pred[task],
            classes,
            all_conf[task],
            top3_preds=all_top3 if task == "product_type" else None,
        )
        index = {label: i for i, label in enumerate(classes)}
        confusion = np.zeros((len(classes), len(classes)), dtype=np.int64)
        for truth, prediction in zip(all_true[task], all_pred[task]):
            confusion[index[truth], index[prediction]] += 1
        metrics["tasks"][task]["confusion_matrix"] = {
            "labels": classes,
            "counts": confusion.tolist(),
        }
    return metrics


def main() -> None:
    parser = argparse.ArgumentParser(description="Fine-tune ReWearX multi-task clothing model.")
    parser.add_argument("--backbone", default=CLIP_MODEL_ID)
    parser.add_argument("--manifest", type=Path, default=DEFAULT_MANIFEST)
    parser.add_argument("--data-dir", type=Path, default=DEFAULT_DATA_DIR)
    parser.add_argument("--source-register", type=Path, default=DEFAULT_SOURCE_REGISTER)
    parser.add_argument("--output-dir", type=Path)
    parser.add_argument("--epochs", type=int, default=8)
    parser.add_argument("--batch-size", type=int, default=32)
    parser.add_argument("--lr-heads", type=float, default=1e-3)
    parser.add_argument("--lr-vision", type=float, default=1e-5)
    parser.add_argument("--unfreeze-vision-blocks", type=int, default=2)
    parser.add_argument("--patience", type=int, default=3)
    parser.add_argument("--seed", type=int, default=42)
    parser.add_argument("--resume", action="store_true", help="Resume from output-dir/last_checkpoint.pt.")
    args = parser.parse_args()

    if args.epochs < 1 or args.batch_size < 1 or args.patience < 1:
        parser.error("--epochs, --batch-size, and --patience must be positive.")
    if not args.manifest.is_file():
        parser.error(f"Manifest does not exist: {args.manifest}")

    random.seed(args.seed)
    np.random.seed(args.seed)
    torch.manual_seed(args.seed)
    torch.use_deterministic_algorithms(True, warn_only=True)
    if hasattr(torch.backends, "cudnn"):
        torch.backends.cudnn.benchmark = False
        torch.backends.cudnn.deterministic = True

    device = "cuda" if torch.cuda.is_available() else "cpu"
    use_amp = device == "cuda"
    rows = _read_manifest(args.manifest)
    validate_split_integrity(rows)
    approved_rows, eligibility = validate_training_rows(rows, args.source_register)
    if not approved_rows:
        raise SystemExit(
            "Training refused: no rows have both documented commercial-training clearance and "
            "human-verified labels. "
            f"Eligibility: {json.dumps(eligibility, sort_keys=True)}. "
            "Obtain and record source permissions in source_clearance_register.csv, then complete "
            "human verification in the review workflow; do not lower this gate for production training."
        )

    train_rows = [r for r in approved_rows if r["split"] == "train"]
    val_rows = [r for r in approved_rows if r["split"] == "val"]
    if not train_rows or not val_rows:
        raise SystemExit("Training requires cleared, human-verified rows in both train and val splits.")

    task_classes = load_task_classes(MODELS_DIR)
    supported_types = set(task_classes["product_type"])
    unsupported_labels = sorted({str(r.get("product_type")) for r in approved_rows} - supported_types)
    if unsupported_labels:
        raise SystemExit(
            "Approved dataset contains product types without an existing trained head: "
            + ", ".join(unsupported_labels)
            + ". Update the training class mapping deliberately before training."
        )

    data_root = args.data_dir.resolve()
    for row in train_rows + val_rows:
        image_path = (data_root / str(row.get("file") or "")).resolve()
        try:
            image_path.relative_to(data_root)
        except ValueError as exc:
            raise SystemExit(f"Manifest image path escapes the dataset directory: {row.get('file')!r}") from exc
        if not image_path.is_file():
            raise SystemExit(f"Approved training image is missing: {image_path}")
        if _sha256_file(image_path) != str(row["sha256"]).lower():
            raise SystemExit(f"Approved training image SHA-256 mismatch: {image_path}")

    if args.output_dir is None:
        run_id = datetime.now(timezone.utc).strftime(f"run-%Y%m%dT%H%M%S-{os.getpid()}Z")
        args.output_dir = AI_ENGINE_DIR / "models" / "experiments" / run_id
    args.output_dir = args.output_dir.resolve()
    if args.resume:
        if not (args.output_dir / "last_checkpoint.pt").is_file():
            parser.error("--resume requires output-dir/last_checkpoint.pt.")
    elif args.output_dir.exists() and any(args.output_dir.iterdir()):
        parser.error(f"Refusing to overwrite non-empty experiment directory: {args.output_dir}")
    args.output_dir.mkdir(parents=True, exist_ok=True)

    processor = AutoProcessor.from_pretrained(args.backbone, local_files_only=True)
    collate_fn = collate_with_processor(processor)
    train_generator = torch.Generator()
    train_generator.manual_seed(args.seed)

    train_loader = DataLoader(
        ReWearXDataset(train_rows, args.data_dir, task_classes, augment=True),
        batch_size=args.batch_size,
        shuffle=True,
        num_workers=2 if device == "cuda" else 0,
        collate_fn=collate_fn,
        generator=train_generator,
        worker_init_fn=_seed_worker,
    )
    val_loader = DataLoader(
        ReWearXDataset(val_rows, args.data_dir, task_classes, augment=False),
        batch_size=args.batch_size,
        shuffle=False,
        collate_fn=collate_fn,
    )

    model = ReWearXMultiTaskModel(
        args.backbone,
        task_classes,
        init_from_dir=MODELS_DIR,
        unfreeze_vision_blocks=args.unfreeze_vision_blocks,
    ).to(device)

    class_weights = {
        task: compute_sqrt_class_weights(train_rows, task, classes).to(device)
        for task, classes in task_classes.items()
    }

    vision_params = [p for p in model.backbone.parameters() if p.requires_grad]
    head_params = [p for p in model.heads.parameters() if p.requires_grad]
    optimizer = torch.optim.AdamW(
        [
            {"params": vision_params, "lr": args.lr_vision, "weight_decay": 1e-4},
            {"params": head_params, "lr": args.lr_heads, "weight_decay": 1e-4},
        ]
    )
    scheduler = torch.optim.lr_scheduler.ReduceLROnPlateau(optimizer, mode="max", factor=0.5, patience=1)
    scaler = torch.amp.GradScaler("cuda", enabled=use_amp)

    best_score = -1.0
    no_improve = 0
    history: list[dict[str, Any]] = []
    validation_history: list[dict[str, Any]] = []
    start_epoch = 1
    manifest_sha256 = _sha256_file(args.manifest)
    dataset_versions = sorted({str(r.get("dataset_version") or "unknown") for r in approved_rows})
    run_config = {
        "backbone": args.backbone,
        "dataset_version": dataset_versions[0] if len(dataset_versions) == 1 else "mixed",
        "manifest_sha256": manifest_sha256,
        "source_register_sha256": _sha256_file(args.source_register),
        "task_classes": task_classes,
        "seed": args.seed,
        "batch_size": args.batch_size,
        "lr_heads": args.lr_heads,
        "lr_vision": args.lr_vision,
        "unfreeze_vision_blocks": args.unfreeze_vision_blocks,
        "eligibility": eligibility,
        "device": device,
    }

    if args.resume:
        resume_state = torch.load(args.output_dir / "last_checkpoint.pt", map_location=device)
        if resume_state.get("run_config") != run_config:
            parser.error("Resume configuration or dataset hashes differ from the saved experiment.")
        model.load_state_dict(resume_state["model_state_dict"])
        optimizer.load_state_dict(resume_state["optimizer_state_dict"])
        scheduler.load_state_dict(resume_state["scheduler_state_dict"])
        scaler.load_state_dict(resume_state["scaler_state_dict"])
        best_score = float(resume_state["best_score"])
        no_improve = int(resume_state["no_improve"])
        history = list(resume_state["history"])
        validation_history = list(resume_state["validation_history"])
        start_epoch = int(resume_state["epoch"]) + 1
        random.setstate(resume_state["python_rng_state"])
        np.random.set_state(resume_state["numpy_rng_state"])
        torch.set_rng_state(resume_state["torch_rng_state"])
        train_generator.set_state(resume_state["train_generator_state"])
        if device == "cuda" and resume_state.get("cuda_rng_state") is not None:
            torch.cuda.set_rng_state_all(resume_state["cuda_rng_state"])
    else:
        (args.output_dir / "experiment.json").write_text(
            json.dumps({
                **run_config,
                "run_id": args.output_dir.name,
                "created_at": datetime.now(timezone.utc).isoformat(),
                "python": platform.python_version(),
                "pytorch": torch.__version__,
            }, indent=2),
            encoding="utf-8",
        )

    for epoch in range(start_epoch, args.epochs + 1):
        model.train()
        total_loss = 0.0
        steps = 0
        for pixel_values, targets in train_loader:
            pixel_values = pixel_values.to(device)
            optimizer.zero_grad(set_to_none=True)
            with torch.amp.autocast("cuda", enabled=use_amp):
                logits_dict = model(pixel_values)
                loss = torch.tensor(0.0, device=device)
                active_tasks = 0
                for task, logits in logits_dict.items():
                    tgt = targets[task].to(device)
                    mask = tgt >= 0
                    if mask.any():
                        loss = loss + F.cross_entropy(
                            logits[mask],
                            tgt[mask],
                            weight=class_weights[task],
                            label_smoothing=0.05,
                        )
                        active_tasks += 1
                if active_tasks > 0:
                    loss = loss / active_tasks
            scaler.scale(loss).backward()
            scaler.step(optimizer)
            scaler.update()
            total_loss += float(loss.item())
            steps += 1

        val_metrics = evaluate_split(model, val_loader, task_classes, device)
        avg_macro_f1 = float(np.mean([m["macro_f1"] for m in val_metrics["tasks"].values() if m.get("samples", 0) > 0]))
        scheduler.step(avg_macro_f1)

        epoch_rec = {
            "epoch": epoch,
            "train_loss": round(total_loss / max(steps, 1), 4),
            "val_avg_macro_f1": round(avg_macro_f1, 4),
            "val_product_type_top1": val_metrics["tasks"]["product_type"]["top1_accuracy"],
        }
        history.append(epoch_rec)
        validation_history.append({"epoch": epoch, **val_metrics})
        print(json.dumps(epoch_rec))

        if avg_macro_f1 > best_score:
            best_score = avg_macro_f1
            no_improve = 0
            _save_checkpoint(
                {
                    "backbone_id": args.backbone,
                    "task_classes": task_classes,
                    "model_state_dict": model.state_dict(),
                    "epoch": epoch,
                    "best_val_avg_macro_f1": best_score,
                    "dataset_manifest_sha256": manifest_sha256,
                    "dataset_version": run_config["dataset_version"],
                    "run_config": run_config,
                },
                args.output_dir / "best_multitask_checkpoint.pt",
            )
        else:
            no_improve += 1
            if no_improve >= args.patience:
                print(f"Early stopping at epoch {epoch}")
        _save_checkpoint(
            {
                "model_state_dict": model.state_dict(),
                "optimizer_state_dict": optimizer.state_dict(),
                "scheduler_state_dict": scheduler.state_dict(),
                "scaler_state_dict": scaler.state_dict(),
                "epoch": epoch,
                "best_score": best_score,
                "no_improve": no_improve,
                "history": history,
                "validation_history": validation_history,
                "run_config": run_config,
                "python_rng_state": random.getstate(),
                "numpy_rng_state": np.random.get_state(),
                "torch_rng_state": torch.get_rng_state(),
                "train_generator_state": train_generator.get_state(),
                "cuda_rng_state": torch.cuda.get_rng_state_all() if device == "cuda" else None,
            },
            args.output_dir / "last_checkpoint.pt",
        )
        with (args.output_dir / "metrics.jsonl").open("a", encoding="utf-8") as stream:
            stream.write(json.dumps({"epoch": epoch_rec, "validation": val_metrics}) + "\n")
        if no_improve >= args.patience:
            break

    summary = {
        "run_id": args.output_dir.name,
        "backbone": args.backbone,
        "device": device,
        "manifest_sha256": manifest_sha256,
        "eligible_rows": eligibility["eligible_rows"],
        "train_samples": len(train_rows),
        "validation_samples": len(val_rows),
        "test_split_used": False,
        "trainable_vision_params": sum(p.numel() for p in vision_params),
        "trainable_head_params": sum(p.numel() for p in head_params),
        "history": history,
        "validation_history": validation_history,
        "best_val_avg_macro_f1": best_score,
    }
    (args.output_dir / "training_summary.json").write_text(json.dumps(summary, indent=2), encoding="utf-8")


if __name__ == "__main__":
    main()
