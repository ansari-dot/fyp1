"""Full-dataset (13,208 train) per-task fine-tuning, L2-SP regularization, and TTA evaluation."""

from __future__ import annotations

import copy
import json
import random
import sys
import time
from collections import Counter
from pathlib import Path
from typing import Any

import numpy as np
import torch
import torch.nn as nn
import torch.nn.functional as F

AI_ENGINE_DIR = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(AI_ENGINE_DIR))

from app.config import ALL_ATTRIBUTES, MODELS_DIR
from training.eval_baseline import compute_classification_metrics
from training.train_finetune import MultiTaskMlpHead, load_task_classes

MANIFEST_PATH = AI_ENGINE_DIR.parent / "rewearx-dataset-crawler" / "data" / "exports" / "ds-20261203-v32" / "manifest.jsonl"
CACHE_PATH = AI_ENGINE_DIR / "training" / "cache" / "clip_vit_b32_embeddings.npz"
OUT_DIR = AI_ENGINE_DIR / "models" / "finetuned" / "full_13k_heads"
REPORT_PATH = AI_ENGINE_DIR / "reports" / "full_comparison.json"


def extract_clean_label(row: dict[str, Any], task: str, is_train: bool = False) -> str | None:
    """Extract label from manifest row, masking known contradictory weak labels in train."""
    if is_train:
        if task in ("neckline", "sleeve_type") and row.get("category") == "bottoms":
            return None
        if (
            task == "length"
            and row.get("product_type") in ("t_shirt", "polo_shirt", "casual_shirt", "formal_shirt", "hoodie", "sweatshirt")
            and row.get("length") == "maxi"
        ):
            return None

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


def build_targets(rows: list[dict[str, Any]], task: str, classes: list[str], is_train: bool) -> np.ndarray:
    c2i = {c: i for i, c in enumerate(classes)}
    return np.array(
        [c2i.get(extract_clean_label(r, task, is_train=is_train), -1) for r in rows],
        dtype=np.int64,
    )


def eval_head(
    head: nn.Module,
    emb: np.ndarray,
    tgt: np.ndarray,
    classes: list[str],
    compute_cm: bool = False,
) -> dict[str, Any]:
    mask = tgt >= 0
    if not np.any(mask):
        return {"samples": 0}
    x = torch.from_numpy(emb[mask])
    y = tgt[mask]
    head.eval()
    with torch.inference_mode():
        logits = head(x)
        probs = F.softmax(logits, dim=-1).numpy()

    y_true, y_pred, confs, top3 = [], [], [], []
    for i, gt_idx in enumerate(y):
        order = np.argsort(-probs[i])
        y_true.append(classes[int(gt_idx)])
        y_pred.append(classes[int(order[0])])
        confs.append(round(float(probs[i, order[0]]), 4))
        top3.append([classes[int(idx)] for idx in order[:3]])

    metrics = compute_classification_metrics(
        y_true, y_pred, classes, confs, top3_preds=top3
    )
    if compute_cm:
        c2i = {c: i for i, c in enumerate(classes)}
        cm = [[0] * len(classes) for _ in range(len(classes))]
        for t_lbl, p_lbl in zip(y_true, y_pred):
            cm[c2i[t_lbl]][c2i[p_lbl]] += 1
        metrics["confusion_matrix"] = cm
    return metrics


def train_single_head(
    task: str,
    classes: list[str],
    orig_data: dict[str, Any],
    tr_emb: np.ndarray,
    tr_tgt: np.ndarray,
    va_emb: np.ndarray,
    va_tgt: np.ndarray,
) -> tuple[MultiTaskMlpHead, dict[str, Any]]:
    """Fine-tune one MLP head on full 13,208 train embeddings with L2-SP + class weights."""
    mask = tr_tgt >= 0
    x_tr = torch.from_numpy(tr_emb[mask])
    y_tr = torch.from_numpy(tr_tgt[mask])

    counts = Counter(y_tr.tolist())
    raw_w = [1.0 / (max(counts.get(i, 1), 1) ** 0.5) for i in range(len(classes))]
    mean_w = sum(raw_w) / len(raw_w)
    class_w = torch.tensor([w / mean_w for w in raw_w], dtype=torch.float32)

    orig_head = MultiTaskMlpHead.from_json_checkpoint(orig_data, dropout=0.25)
    orig_val = eval_head(orig_head, va_emb, va_tgt, classes)
    best_val_score = 0.5 * orig_val["macro_f1"] + 0.5 * orig_val["top1_accuracy"]
    best_state = copy.deepcopy(orig_head.state_dict())
    best_epoch = 0

    # Store original weights for L2-SP regularization
    orig_params = {n: p.detach().clone() for n, p in orig_head.named_parameters()}

    # Try controlled learning rates & L2-SP strengths
    for lr, l2_sp, label_smooth in [(3e-4, 1e-2, 0.05), (1e-4, 5e-2, 0.05)]:
        head = MultiTaskMlpHead.from_json_checkpoint(orig_data, dropout=0.30)
        opt = torch.optim.AdamW(head.parameters(), lr=lr, weight_decay=1e-4)
        sched = torch.optim.lr_scheduler.CosineAnnealingLR(opt, T_max=25)
        batch_size = 256
        no_imp = 0

        for epoch in range(1, 26):
            head.train()
            perm = torch.randperm(len(x_tr))
            for i in range(0, len(x_tr), batch_size):
                idx = perm[i : i + batch_size]
                xb, yb = x_tr[idx], y_tr[idx]
                opt.zero_grad()
                logits = head(xb)
                ce = F.cross_entropy(logits, yb, weight=class_w, label_smoothing=label_smooth)
                sp = sum(torch.sum((p - orig_params[n]) ** 2) for n, p in head.named_parameters())
                loss = ce + l2_sp * sp
                loss.backward()
                opt.step()
            sched.step()

            vm = eval_head(head, va_emb, va_tgt, classes)
            score = 0.5 * vm["macro_f1"] + 0.5 * vm["top1_accuracy"]
            if score > best_val_score + 1e-4:
                best_val_score = score
                best_state = copy.deepcopy(head.state_dict())
                best_epoch = epoch
                no_imp = 0
            else:
                no_imp += 1
                if no_imp >= 6:
                    break

    final_head = MultiTaskMlpHead.from_json_checkpoint(orig_data, dropout=0.25)
    final_head.load_state_dict(best_state)
    return final_head, {"best_epoch": best_epoch, "best_val_score": round(best_val_score, 4), "orig_val": orig_val}


def export_head_json(head: MultiTaskMlpHead, orig_data: dict[str, Any], out_path: Path) -> None:
    payload = dict(orig_data)
    payload["W1"] = head.fc1.weight.detach().cpu().numpy().tolist()
    payload["b1"] = head.fc1.bias.detach().cpu().numpy().tolist()
    payload["W2"] = head.fc2.weight.detach().cpu().numpy().tolist()
    payload["b2"] = head.fc2.bias.detach().cpu().numpy().tolist()
    out_path.write_text(json.dumps(payload), encoding="utf-8")


def main() -> None:
    random.seed(42)
    np.random.seed(42)
    torch.manual_seed(42)

    rows = [json.loads(l) for l in MANIFEST_PATH.read_text(encoding="utf-8").splitlines() if l.strip()]
    train_rows = [r for r in rows if r["split"] == "train"]
    val_rows = [r for r in rows if r["split"] == "val"]
    test_rows = [r for r in rows if r["split"] == "scraped_test"]

    cache = np.load(CACHE_PATH)
    tr_emb = cache["train_emb"]
    va_emb = cache["val_emb"]
    te_emb = cache["test_emb"]
    te_tta_emb = (cache["test_emb"] + cache["test_flip_emb"]) / 2.0
    te_tta_emb = te_tta_emb / np.linalg.norm(te_tta_emb, axis=-1, keepdims=True)

    task_classes = load_task_classes(MODELS_DIR)
    OUT_DIR.mkdir(parents=True, exist_ok=True)

    # Copy supporting metadata files so OUT_DIR is a complete drop-in model dir
    for meta_name in ("class_mapping.json", "model_config.json", "attribute_mappings.json"):
        src = MODELS_DIR / meta_name
        if src.exists():
            (OUT_DIR / meta_name).write_text(src.read_text(encoding="utf-8"), encoding="utf-8")

    comparison: dict[str, Any] = {"dataset_version": "ds-20261203-v32", "tasks": {}}

    for task, classes in task_classes.items():
        fname = "best_checkpoint.json" if task == "product_type" else f"attr_head_{task}.json"
        orig_data = json.loads((MODELS_DIR / fname).read_text(encoding="utf-8"))
        orig_head = MultiTaskMlpHead.from_json_checkpoint(orig_data)

        tr_tgt = build_targets(train_rows, task, classes, is_train=True)
        va_tgt = build_targets(val_rows, task, classes, is_train=False)
        te_tgt = build_targets(test_rows, task, classes, is_train=False)

        base_test = eval_head(orig_head, te_emb, te_tgt, classes, compute_cm=True)
        base_tta_test = eval_head(orig_head, te_tta_emb, te_tgt, classes, compute_cm=False)

        ft_head, train_info = train_single_head(task, classes, orig_data, tr_emb, tr_tgt, va_emb, va_tgt)
        ft_test = eval_head(ft_head, te_emb, te_tgt, classes, compute_cm=True)
        ft_tta_test = eval_head(ft_head, te_tta_emb, te_tgt, classes, compute_cm=False)

        export_head_json(ft_head, orig_data, OUT_DIR / fname)

        comparison["tasks"][task] = {
            "train_info": train_info,
            "baseline": base_test,
            "baseline_tta": base_tta_test,
            "finetuned_full": ft_test,
            "finetuned_full_tta": ft_tta_test,
        }
        print(
            f"{task:12s} | Base: T1={base_test['top1_accuracy']:.4f} F1={base_test['macro_f1']:.4f} "
            f"| Base+TTA: T1={base_tta_test['top1_accuracy']:.4f} F1={base_tta_test['macro_f1']:.4f} "
            f"| FT: T1={ft_test['top1_accuracy']:.4f} F1={ft_test['macro_f1']:.4f} (ep={train_info['best_epoch']})"
        )

    REPORT_PATH.write_text(json.dumps(comparison, indent=2), encoding="utf-8")
    print("Saved full comparison to:", REPORT_PATH)


if __name__ == "__main__":
    main()
