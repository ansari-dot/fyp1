"""Production multi-task clothing predictor using CLIP ViT-B/32 + trained MLP heads."""

from __future__ import annotations

import hashlib
import io
import json
import time
from dataclasses import dataclass
from pathlib import Path
from typing import Any

import numpy as np
import torch
import torch.nn as nn
import torch.nn.functional as F
import yaml
from PIL import Image, ImageOps
from transformers import CLIPModel, CLIPProcessor

from .clip_analyzer import ClipZeroShotAnalyzer
from .color_extractor import extract_dominant_colors
from .config import (
    ACTIVE_MODEL_DIR,
    ALL_ATTRIBUTES,
    CLIP_MODEL_ID,
    DEFAULT_ATTR_MIN_CONFIDENCE,
    DEFAULT_ATTR_THRESHOLDS,
    ENABLE_TTA,
    FINETUNED_CHECKPOINT_PATH,
    KEYWORDS_PATH,
    LENGTH_SCALES_BY_CATEGORY,
    MIN_CLOTHING_CONFIDENCE,
    MIN_PRODUCT_TYPE_CONFIDENCE,
    MODELS_DIR,
    NON_APPLICABLE_BY_CATEGORY,
    SELLER_ONLY_ATTRIBUTES,
    TAXONOMY_PATH,
)

MODEL_VERSION = "ds-20261207-v37-prod-ensemble"


def _gelu(x: np.ndarray) -> np.ndarray:
    """Approximate GELU activation matching the trained JS MLP heads."""
    return 0.5 * x * (1.0 + np.tanh(0.7978845608 * (x + 0.044715 * (x ** 3))))


def _l2_normalize(vec: np.ndarray) -> np.ndarray:
    norm = float(np.linalg.norm(vec)) or 1.0
    return (vec / norm).astype(np.float32)


@dataclass(frozen=True)
class MlpHead:
    """Pre-trained 2-layer GELU MLP classification head."""

    classes: list[str]
    w1: np.ndarray  # (hidden_dim, in_dim)
    b1: np.ndarray  # (hidden_dim,)
    w2: np.ndarray  # (out_dim, hidden_dim)
    b2: np.ndarray  # (out_dim,)

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> "MlpHead":
        return cls(
            classes=list(data["classes"]),
            w1=np.asarray(data["W1"], dtype=np.float32),
            b1=np.asarray(data["b1"], dtype=np.float32),
            w2=np.asarray(data["W2"], dtype=np.float32),
            b2=np.asarray(data["b2"], dtype=np.float32),
        )

    def predict_probs(self, emb: np.ndarray) -> np.ndarray:
        h1 = _gelu(self.w1 @ emb + self.b1)
        logits = (self.w2 @ h1 + self.b2).astype(np.float64)
        logits -= np.max(logits)
        exp_logits = np.exp(logits)
        return exp_logits / np.sum(exp_logits)

    def predict(self, emb: np.ndarray) -> list[tuple[str, float]]:
        probs = self.predict_probs(emb)
        ranked = [
            (label, round(float(probs[idx]), 4))
            for idx, label in enumerate(self.classes)
        ]
        ranked.sort(key=lambda item: item[1], reverse=True)
        return ranked


class WideBottleneckHead(nn.Module):
    """Wide-to-bottleneck LayerNorm GELU MLP head for ensemble diversity."""

    def __init__(self, in_dim: int, wide_dim: int, bottleneck_dim: int, out_dim: int, dropout: float = 0.4) -> None:
        super().__init__()
        self.fc1 = nn.Linear(in_dim, wide_dim)
        self.ln1 = nn.LayerNorm(wide_dim)
        self.fc2 = nn.Linear(wide_dim, bottleneck_dim)
        self.ln2 = nn.LayerNorm(bottleneck_dim)
        self.drop = nn.Dropout(dropout)
        self.out = nn.Linear(bottleneck_dim, out_dim)

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        h = self.drop(F.gelu(self.ln1(self.fc1(x))))
        h = self.drop(F.gelu(self.ln2(self.fc2(h))))
        return self.out(h)

    def predict_probs(self, emb: np.ndarray, temperature: float = 1.0) -> np.ndarray:
        self.eval()
        with torch.inference_mode():
            logits = self(torch.from_numpy(emb).unsqueeze(0)) / max(temperature, 0.2)
            return F.softmax(logits, dim=-1).squeeze(0).cpu().numpy().astype(np.float64)


class ResMlpHead(nn.Module):
    """Residual LayerNorm MLP head trained for stronger attribute & product classification."""

    def __init__(self, in_dim: int, hidden_dim: int, out_dim: int, dropout: float = 0.35) -> None:
        super().__init__()
        self.proj = nn.Linear(in_dim, hidden_dim)
        self.ln1 = nn.LayerNorm(hidden_dim)
        self.fc_res = nn.Linear(hidden_dim, hidden_dim)
        self.ln2 = nn.LayerNorm(hidden_dim)
        self.drop = nn.Dropout(dropout)
        self.out = nn.Linear(hidden_dim, out_dim)

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        h = F.gelu(self.ln1(self.proj(x)))
        h = h + self.drop(F.gelu(self.ln2(self.fc_res(h))))
        return self.out(self.drop(h))

    def predict_probs(self, emb: np.ndarray) -> np.ndarray:
        self.eval()
        with torch.inference_mode():
            logits = self(torch.from_numpy(emb).unsqueeze(0))
            return F.softmax(logits, dim=-1).squeeze(0).cpu().numpy().astype(np.float64)


class SwiGLUResHead(nn.Module):
    """Residual Gated-Linear (SwiGLU) + cosine-normalized classifier for CLIP embeddings."""

    def __init__(self, in_dim: int, hidden_dim: int, out_dim: int, dropout: float = 0.35) -> None:
        super().__init__()
        self.norm1 = nn.LayerNorm(in_dim)
        self.proj_in = nn.Linear(in_dim, hidden_dim)
        self.gate = nn.Linear(hidden_dim, hidden_dim)
        self.up = nn.Linear(hidden_dim, hidden_dim)
        self.norm2 = nn.LayerNorm(hidden_dim)
        self.drop = nn.Dropout(dropout)
        self.fc_out = nn.Linear(hidden_dim, out_dim, bias=False)
        self.scale = nn.Parameter(torch.tensor(18.0))

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        h = self.proj_in(self.norm1(x))
        z = F.silu(self.gate(h)) * self.up(h)
        h = self.norm2(h + self.drop(z))
        h_n = F.normalize(h, dim=-1)
        w_n = F.normalize(self.fc_out.weight, dim=-1)
        return self.scale * (h_n @ w_n.T)

    def predict_probs(self, emb: np.ndarray) -> np.ndarray:
        self.eval()
        with torch.inference_mode():
            logits = self(torch.from_numpy(emb).unsqueeze(0))
            return F.softmax(logits, dim=-1).squeeze(0).cpu().numpy().astype(np.float64)


class ClothingPredictor:
    """Loads CLIP ViT-B/32 and all trained ReWearX MLP heads for production inference."""

    def __init__(
        self,
        model_dir: Path = ACTIVE_MODEL_DIR,
        taxonomy_path: Path = TAXONOMY_PATH,
        keywords_path: Path = KEYWORDS_PATH,
        clip_model_id: str = CLIP_MODEL_ID,
        min_confidence: float = MIN_PRODUCT_TYPE_CONFIDENCE,
        attr_min_confidence: float = DEFAULT_ATTR_MIN_CONFIDENCE,
    ) -> None:
        self.model_dir = Path(model_dir)
        self.min_confidence = min_confidence
        self.attr_min_confidence = attr_min_confidence
        self.model_version = MODEL_VERSION
        self.min_clothing_confidence = MIN_CLOTHING_CONFIDENCE

        ckpt_path = self.model_dir / "best_checkpoint.json"
        ckpt_raw = ckpt_path.read_text(encoding="utf-8")
        ckpt = json.loads(ckpt_raw)

        self.checkpoint_sha256 = hashlib.sha256(ckpt_raw.encode("utf-8")).hexdigest()
        self.dataset_version: str = ckpt["dataset_version"]
        self.backbone_name: str = ckpt.get("backbone", clip_model_id)
        self.product_head = MlpHead.from_dict(ckpt)

        class_mapping = json.loads(
            (self.model_dir / "class_mapping.json").read_text(encoding="utf-8")
        )
        self.excluded_types: list[str] = list(class_mapping.get("excluded_classes", []))

        taxonomy = json.loads(Path(taxonomy_path).read_text(encoding="utf-8"))
        self.type_to_category: dict[str, str] = {
            t["code"]: t["category"] for t in taxonomy.get("types", [])
        }

        keywords = yaml.safe_load(Path(keywords_path).read_text(encoding="utf-8")) or {}
        self.palette_rgb: dict[str, list[int]] = keywords.get("palette_rgb", {})

        self.attr_heads: dict[str, MlpHead] = {}
        for attr in ALL_ATTRIBUTES:
            head_path = self.model_dir / f"attr_head_{attr}.json"
            if head_path.exists():
                head_data = json.loads(head_path.read_text(encoding="utf-8"))
                self.attr_heads[attr] = MlpHead.from_dict(head_data)

        self.device = "cuda" if torch.cuda.is_available() else "cpu"
        self._finetuned_model = None
        if FINETUNED_CHECKPOINT_PATH and Path(FINETUNED_CHECKPOINT_PATH).exists():
            from training.train_finetune import ReWearXMultiTaskModel, load_task_classes

            finetuned_path = Path(FINETUNED_CHECKPOINT_PATH)
            ft_ckpt = torch.load(finetuned_path, map_location=self.device)
            backbone_id = ft_ckpt.get("backbone_id", clip_model_id)
            ft_classes = ft_ckpt.get("task_classes") or load_task_classes(self.model_dir)
            self._finetuned_model = ReWearXMultiTaskModel(
                backbone_id, ft_classes, init_from_dir=None, unfreeze_vision_blocks=0
            ).to(self.device)
            self._finetuned_model.load_state_dict(ft_ckpt["model_state_dict"])
            self._finetuned_model.eval()
            self._clip_processor = CLIPProcessor.from_pretrained(backbone_id, local_files_only=True)
            self._clip_model = self._finetuned_model.backbone
            self.checkpoint_sha256 = hashlib.sha256(finetuned_path.read_bytes()).hexdigest()
            self.backbone_name = backbone_id
            self.dataset_version = ft_ckpt.get("dataset_version", self.dataset_version)
            self.model_version = f"{MODEL_VERSION}-finetuned-{self.checkpoint_sha256[:12]}"
            for task, head_mod in self._finetuned_model.heads.items():
                mlp = MlpHead(
                    classes=ft_classes[task],
                    w1=head_mod.fc1.weight.detach().cpu().numpy().astype(np.float32),
                    b1=head_mod.fc1.bias.detach().cpu().numpy().astype(np.float32),
                    w2=head_mod.fc2.weight.detach().cpu().numpy().astype(np.float32),
                    b2=head_mod.fc2.bias.detach().cpu().numpy().astype(np.float32),
                )
                if task == "product_type":
                    self.product_head = mlp
                elif task in ALL_ATTRIBUTES:
                    self.attr_heads[task] = mlp
        else:
            self._clip_processor = CLIPProcessor.from_pretrained(clip_model_id, local_files_only=True)
            self._clip_model = CLIPModel.from_pretrained(clip_model_id, local_files_only=True).to(self.device)
            self._clip_model.eval()

        self._analyzer = ClipZeroShotAnalyzer(
            self._clip_model,
            self._clip_processor,
            self.device,
            list(self.palette_rgb.keys()) or [
                "black", "white", "grey", "beige", "brown", "red", "maroon",
                "pink", "orange", "yellow", "green", "olive", "teal", "blue",
                "navy", "purple", "gold", "silver",
            ],
        )

        self._res_heads: dict[str, ResMlpHead] = {}
        self._res_alphas: dict[str, float] = {}
        self._wide_heads: dict[str, WideBottleneckHead] = {}
        self._wide_alphas: dict[str, float] = {}
        self._swiglu_heads: dict[str, list[SwiGLUResHead]] = {}
        self._swiglu_alphas: dict[str, float] = {}
        self._cond_heads: dict[str, ResMlpHead] = {}
        self._cond_alphas: dict[str, float] = {}
        self._zs_alphas: dict[str, float] = {}
        self._zs_temps: dict[str, float] = {}
        self._crop_weights: dict[str, list[float]] = {}
        self._temps: dict[str, float] = {}
        self._use_multicrop: bool = False
        res_path = self.model_dir / "res_ensemble.pt"
        if res_path.exists():
            res_bundle = torch.load(res_path, map_location="cpu")
            self._res_alphas = {k: float(v) for k, v in res_bundle.get("alphas", {}).items()}
            self._wide_alphas = {k: float(v) for k, v in res_bundle.get("wide_alphas", {}).items()}
            self._swiglu_alphas = {k: float(v) for k, v in res_bundle.get("swiglu_alphas", {}).items()}
            self._cond_alphas = {k: float(v) for k, v in res_bundle.get("cond_alphas", {}).items()}
            self._zs_alphas = {k: float(v) for k, v in res_bundle.get("zs_alphas", {}).items()}
            self._zs_temps = {k: float(v) for k, v in res_bundle.get("zs_temps", {}).items()}
            self._crop_weights = {k: [float(x) for x in v] for k, v in res_bundle.get("crop_weights", {}).items()}
            self._temps = {k: float(v) for k, v in res_bundle.get("temps", {}).items()}
            self._use_multicrop = bool(res_bundle.get("use_multicrop", False))
            for task, spec in res_bundle.get("heads", {}).items():
                mod = ResMlpHead(spec["in_dim"], spec["hidden_dim"], spec["out_dim"])
                mod.load_state_dict(spec["state_dict"])
                mod.eval()
                self._res_heads[task] = mod
            for task, spec in res_bundle.get("wide_heads", {}).items():
                mod = WideBottleneckHead(spec["in_dim"], spec["wide_dim"], spec["bottleneck_dim"], spec["out_dim"])
                mod.load_state_dict(spec["state_dict"])
                mod.eval()
                self._wide_heads[task] = mod
            for task, raw_specs in res_bundle.get("swiglu_heads", {}).items():
                spec_list = raw_specs if isinstance(raw_specs, list) else [raw_specs]
                fold_mods: list[SwiGLUResHead] = []
                for spec in spec_list:
                    mod = SwiGLUResHead(spec["in_dim"], spec["hidden_dim"], spec["out_dim"])
                    mod.load_state_dict(spec["state_dict"])
                    mod.eval()
                    fold_mods.append(mod)
                self._swiglu_heads[task] = fold_mods
            for task, spec in res_bundle.get("cond_heads", {}).items():
                mod = ResMlpHead(spec["in_dim"], spec["hidden_dim"], spec["out_dim"])
                mod.load_state_dict(spec["state_dict"])
                mod.eval()
                self._cond_heads[task] = mod
            if res_bundle.get("version"):
                self.model_version = str(res_bundle["version"])

    @property
    def supported_types(self) -> list[str]:
        return self.product_head.classes

    @property
    def trained_attributes(self) -> list[str]:
        return list(self.attr_heads.keys())

    def get_metadata(self) -> dict[str, Any]:
        return {
            "model_version": self.model_version,
            "dataset_version": self.dataset_version,
            "backbone": self.backbone_name,
            "checkpoint_sha256": self.checkpoint_sha256,
            "device": self.device,
            "min_confidence": self.min_confidence,
            "supported_types": self.supported_types,
            "type_to_category": self.type_to_category,
            "excluded_types": self.excluded_types,
            "attributes": {
                attr: {
                    "trained": attr in self.attr_heads,
                    "classes": self.attr_heads[attr].classes if attr in self.attr_heads else [],
                    "threshold": DEFAULT_ATTR_THRESHOLDS.get(attr, self.attr_min_confidence),
                }
                for attr in ALL_ATTRIBUTES
            },
            "seller_only_attributes": SELLER_ONLY_ATTRIBUTES,
            "non_applicable_by_category": {k: sorted(v) for k, v in NON_APPLICABLE_BY_CATEGORY.items()},
            "length_scales_by_category": LENGTH_SCALES_BY_CATEGORY,
        }

    def _encode_clip_batch(self, imgs: list[Image.Image]) -> np.ndarray:
        inputs = self._clip_processor(images=imgs, return_tensors="pt")
        inputs = {k: v.to(self.device) for k, v in inputs.items()}
        with torch.inference_mode():
            features = self._clip_model.get_image_features(**inputs)
            if not isinstance(features, torch.Tensor):
                pooler = getattr(features, "pooler_output", None)
                features = pooler if pooler is not None else features[0]
            features = features / features.norm(dim=-1, keepdim=True)
        return features.detach().cpu().numpy().astype(np.float32)

    def _extract_view_embeddings(self, image: Image.Image) -> tuple[np.ndarray, np.ndarray | None, np.ndarray | None]:
        rgb_img = ImageOps.exif_transpose(image).convert("RGB")
        if self._use_multicrop:
            w, h = rgb_img.size
            c_img = rgb_img.crop((int(w * 0.175), int(h * 0.175), int(w * 0.825), int(h * 0.825)))
            u_img = rgb_img.crop((int(w * 0.175), int(h * 0.05), int(w * 0.825), int(h * 0.58)))
            feats = self._encode_clip_batch([rgb_img, c_img, u_img])
            return _l2_normalize(feats[0]), _l2_normalize(feats[1]), _l2_normalize(feats[2])
        imgs = [rgb_img, ImageOps.mirror(rgb_img)] if ENABLE_TTA else [rgb_img]
        feats = self._encode_clip_batch(imgs)
        return _l2_normalize(feats.mean(axis=0)), None, None

    def _extract_embedding(self, image: Image.Image) -> np.ndarray:
        emb_full, _, _ = self._extract_view_embeddings(image)
        return emb_full

    def _detect_clothing(self, image: Image.Image, image_embedding: np.ndarray) -> dict[str, Any]:
        rgb = ImageOps.exif_transpose(image).convert("RGB")
        ood = self._analyzer.check_is_clothing(image_embedding)

        arr = np.asarray(rgb.resize((128, 128)), dtype=np.float32)
        if arr.size == 0:
            quality = "needs_review"
        else:
            gray = arr.mean(axis=2)
            laplacian = (
                4.0 * gray[1:-1, 1:-1]
                - gray[:-2, 1:-1]
                - gray[2:, 1:-1]
                - gray[1:-1, :-2]
                - gray[1:-1, 2:]
            )
            laplacian_variance = float(laplacian.var())
            quality = "review" if rgb.width < 64 or rgb.height < 64 or laplacian_variance < 5.0 else "acceptable"

        if not ood["is_clothing"]:
            status = "rejected"
        elif quality != "acceptable":
            status = "needs_review"
        else:
            status = "accepted"

        return {
            "status": status,
            "is_clothing": ood["is_clothing"],
            "clothing_margin": ood["clothing_margin"],
            "detected_object": None if ood["is_clothing"] else ood["top_non_clothing_label"],
            "confidence": round(max(0.0, min(1.0, 0.5 + ood["clothing_margin"] * 5.0)), 4),
            "threshold": 0.0,
            "quality": quality,
            "model": "clip-vit-base-patch32-zero-shot-ood",
        }

    def _validate_prediction(self, result: dict[str, Any]) -> dict[str, Any]:
        supported_categories = set(self.type_to_category.values())
        canonical = result["canonical_category"]
        top_k = result["top_k"]
        valid = (
            result["product_type"] in ({"unknown", *self.supported_types})
            and (canonical is None or canonical in supported_categories)
            and all(item["value"] in self.supported_types for item in top_k)
            and all(0.0 <= float(item["confidence"]) <= 1.0 for item in top_k)
        )
        return {
            "schema_valid": bool(valid),
            "taxonomy_valid": bool(canonical is None or canonical in supported_categories),
            "unknown_attributes_not_inferred": True,
        }

    def _score_task_view(
        self, task: str, view_emb: np.ndarray, base_head: MlpHead, pt_probs: np.ndarray | None = None
    ) -> np.ndarray:
        w_res = self._res_alphas.get(task, 0.0) if task in self._res_heads else 0.0
        w_wide = self._wide_alphas.get(task, 0.0) if task in self._wide_heads else 0.0
        w_swi = self._swiglu_alphas.get(task, 0.0) if task in self._swiglu_heads else 0.0
        w_cond = self._cond_alphas.get(task, 0.0) if (pt_probs is not None and task in self._cond_heads) else 0.0
        w_base = max(0.0, 1.0 - w_res - w_wide - w_swi - w_cond)

        probs = w_base * base_head.predict_probs(view_emb) if w_base > 0.0 else np.zeros(len(base_head.classes), dtype=np.float64)
        if w_res > 0.0:
            probs = probs + w_res * self._res_heads[task].predict_probs(view_emb)
        if w_wide > 0.0:
            probs = probs + w_wide * self._wide_heads[task].predict_probs(view_emb)
        if w_swi > 0.0:
            folds = self._swiglu_heads[task]
            swi_p = sum(mod.predict_probs(view_emb) for mod in folds) / float(len(folds))
            probs = probs + w_swi * swi_p
        if w_cond > 0.0 and pt_probs is not None:
            cond_in = np.concatenate([view_emb, pt_probs.astype(np.float32)])
            probs = probs + w_cond * self._cond_heads[task].predict_probs(cond_in)
        return probs

    def _score_task(
        self,
        task: str,
        views: tuple[np.ndarray, np.ndarray | None, np.ndarray | None],
        base_head: MlpHead,
        pt_probs: np.ndarray | None = None,
    ) -> np.ndarray:
        emb_full, emb_center, emb_upper = views
        cw = self._crop_weights.get(task)
        if cw and len(cw) == 3 and (emb_center is not None or emb_upper is not None):
            wf, wc, wu = cw
            probs = wf * self._score_task_view(task, emb_full, base_head, pt_probs) if wf > 0.0 else 0.0
            if wc > 0.0 and emb_center is not None:
                probs = probs + wc * self._score_task_view(task, emb_center, base_head, pt_probs)
            if wu > 0.0 and emb_upper is not None:
                probs = probs + wu * self._score_task_view(task, emb_upper, base_head, pt_probs)
        else:
            probs = self._score_task_view(task, emb_full, base_head, pt_probs)

        default_zs = 0.15 if task == "product_type" else 0.0
        w_zs = self._zs_alphas.get(task, default_zs)
        if w_zs > 0.0:
            zs_temp = self._zs_temps.get(task)
            if task == "product_type":
                zs_p = self._analyzer.zero_shot_probs_for_classes(emb_full, base_head.classes, temp=zs_temp)
            else:
                zs_p = self._analyzer.zero_shot_probs_for_attribute(emb_full, task, base_head.classes, temp=zs_temp)
            if zs_p is not None:
                probs = (1.0 - w_zs) * probs + w_zs * zs_p

        temp = self._temps.get(task, 1.0)
        if abs(temp - 1.0) > 1e-4:
            probs = np.power(np.clip(probs, 1e-12, 1.0), 1.0 / max(temp, 0.25))
            probs = probs / (float(probs.sum()) or 1.0)
        return probs

    def predict_bytes(self, image_bytes: bytes) -> dict[str, Any]:
        t0 = time.perf_counter()
        image = Image.open(io.BytesIO(image_bytes))
        image.load()

        views = self._extract_view_embeddings(image)
        emb, emb_center, emb_upper = views
        detection = self._detect_clothing(image, emb)

        fused_probs = self._score_task("product_type", views, self.product_head)
        # Disambiguate coat vs hoodie when CLIP zero-shot overwhelmingly favors hoodie
        if "coat" in self.product_head.classes and "hoodie" in self.product_head.classes:
            coat_idx = self.product_head.classes.index("coat")
            hoodie_idx = self.product_head.classes.index("hoodie")
            if int(np.argmax(fused_probs)) == coat_idx:
                zs_pt = self._analyzer.zero_shot_probs_for_classes(emb, self.product_head.classes)
                if zs_pt is not None and float(zs_pt[hoodie_idx]) >= 0.50 and float(zs_pt[hoodie_idx]) > float(zs_pt[coat_idx]) * 2.0:
                    fused_probs = 0.35 * fused_probs + 0.65 * zs_pt
                    fused_probs = fused_probs / (float(fused_probs.sum()) or 1.0)
        ranked = [
            (label, round(float(fused_probs[idx]), 4))
            for idx, label in enumerate(self.product_head.classes)
        ]
        ranked.sort(key=lambda item: item[1], reverse=True)

        top1_label, top1_conf = ranked[0]
        is_uncertain = top1_conf < self.min_confidence
        if detection["status"] != "accepted":
            is_uncertain = True
            canonical_category = None
        else:
            canonical_category = None if is_uncertain else self.type_to_category.get(top1_label)
        non_applicable = NON_APPLICABLE_BY_CATEGORY.get(canonical_category or "", set())

        top3 = [
            {
                "canonical_category": self.type_to_category.get(label),
                "product_type": label,
                "confidence": conf,
            }
            for label, conf in ranked[:3]
        ]
        top_k = [
            {
                "value": label,
                "confidence": conf,
                "status": "predicted",
            }
            for label, conf in ranked[:3]
        ]

        pixel_colors = extract_dominant_colors(image, self.palette_rgb)

        attributes: dict[str, Any] = {}
        if detection["status"] != "accepted":
            for attr in ALL_ATTRIBUTES:
                attributes[attr] = {
                    "value": "unknown",
                    "confidence": 0.0,
                    "threshold": DEFAULT_ATTR_THRESHOLDS.get(attr, self.attr_min_confidence),
                    "applicable": True,
                    "status": "unknown",
                    "recommended_status": "needs_review",
                }
            top3 = []
            top_k = []
        else:
            for attr in ALL_ATTRIBUTES:
                head = self.attr_heads.get(attr)
                if head is None:
                    attributes[attr] = {
                        "value": "unknown",
                        "confidence": 0,
                        "threshold": None,
                        "status": "not_trained",
                        "recommended_status": "not_trained",
                    }
                    continue

                a_probs = self._score_task(attr, views, head, pt_probs=fused_probs)
                best_idx = int(np.argmax(a_probs))
                best_label = head.classes[best_idx]
                best_conf = round(float(a_probs[best_idx]), 4)
                th = DEFAULT_ATTR_THRESHOLDS.get(attr, self.attr_min_confidence)
                uncertain = best_conf < th

                if attr in non_applicable:
                    entry: dict[str, Any] = {
                        "value": "not_applicable",
                        "raw_model_prediction": best_label,
                        "confidence": best_conf,
                        "threshold": th,
                        "applicable": False,
                        "status": "not_applicable",
                        "recommended_status": "not_applicable",
                    }
                    if attr == "length" and canonical_category in LENGTH_SCALES_BY_CATEGORY:
                        entry["expected_scale"] = LENGTH_SCALES_BY_CATEGORY[canonical_category]
                    attributes[attr] = entry
                    continue

                if attr == "color":
                    dominant = pixel_colors[0] if pixel_colors else ("unknown" if uncertain else best_label)
                    secondary = pixel_colors[1] if len(pixel_colors) > 1 else None
                    attributes["color"] = {
                        "value": "unknown" if uncertain else best_label,
                        "raw_model_prediction": best_label,
                        "confidence": best_conf,
                        "threshold": th,
                        "dominant_color": dominant,
                        "secondary_color": secondary,
                        "pixel_colors": pixel_colors,
                        "applicable": True,
                        "status": "uncertain" if uncertain else "trained",
                        "recommended_status": "uncertain_review" if uncertain else "confident",
                    }
                else:
                    attributes[attr] = {
                        "value": "unknown" if uncertain else best_label,
                        "raw_model_prediction": best_label,
                        "confidence": best_conf,
                        "threshold": th,
                        "applicable": True,
                        "status": "uncertain" if uncertain else "trained",
                        "recommended_status": "uncertain_review" if uncertain else "confident",
                    }

        latency_ms = round((time.perf_counter() - t0) * 1000)
        final_status = "rejected" if detection["status"] == "rejected" else (
            "needs_review" if detection["status"] == "needs_review" else ("uncertain" if is_uncertain else "predicted")
        )
        visual_analysis = None
        if detection["status"] == "accepted":
            g_val = attributes.get("gender", {}).get("value", "unknown")
            visual_analysis = self._analyzer.analyze_visual_features(
                emb=emb,
                product_type="unknown" if is_uncertain else top1_label,
                canonical_category=canonical_category,
                gender_val=g_val,
                pixel_colors=pixel_colors,
                emb_center=emb_center,
                emb_upper=emb_upper,
            )

        note_msg = (
            f"Non-clothing image rejected (detected: {detection.get('detected_object')})."
            if final_status == "rejected"
            else "Weakly-supervised multi-attribute predictions + CLIP zero-shot visual analysis; user confirmation required."
        )
        result = {
            "model": {
                "name": "rewearx-multitask-clip",
                "version": self.model_version,
                "backbone": self.backbone_name,
            },
            "model_version": self.model_version,
            "dataset_version": self.dataset_version,
            "checkpoint_sha256_prefix": self.checkpoint_sha256[:16],
            "status": final_status,
            "is_clothing": detection["is_clothing"],
            "detection": detection,
            "canonical_category": canonical_category,
            "product_type": "unknown" if final_status in {"rejected", "needs_review", "uncertain"} else top1_label,
            "confidence": 0.0 if final_status in {"rejected", "needs_review"} else top1_conf,
            "top3": top3,
            "top_k": top_k,
            "attributes": attributes,
            "visual_analysis": visual_analysis,
            "seller_only_attributes": SELLER_ONLY_ATTRIBUTES,
            "advisory_only": True,
            "note": note_msg,
            "latency_ms": latency_ms,
        }
        result["validation"] = self._validate_prediction(result)
        if not result["validation"]["schema_valid"]:
            result["status"] = "needs_review"
            result["product_type"] = "unknown"
            result["canonical_category"] = None
            result["top3"] = []
            result["top_k"] = []
        return result
