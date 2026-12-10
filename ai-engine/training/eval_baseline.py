"""Evaluate the existing baseline ReWearX model on the held-out scraped_test split."""

from __future__ import annotations

import json
import sys
import time
from collections import defaultdict
from pathlib import Path
from typing import Any

import numpy as np
import torch
from PIL import Image, ImageOps
from transformers import CLIPModel, CLIPProcessor

AI_ENGINE_DIR = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(AI_ENGINE_DIR))

from app.config import ALL_ATTRIBUTES, CLIP_MODEL_ID, DEFAULT_ATTR_THRESHOLDS, MODELS_DIR
from app.predictor import MlpHead

MANIFEST_PATH = AI_ENGINE_DIR.parent / "rewearx-dataset-crawler" / "data" / "exports" / "ds-20261203-v32" / "manifest.jsonl"
DATA_DIR = AI_ENGINE_DIR.parent / "rewearx-dataset-crawler" / "data"
OUTPUT_JSON = AI_ENGINE_DIR / "reports" / "baseline_test_eval.json"


def compute_ece(confidences: np.ndarray, correct: np.ndarray, n_bins: int = 10) -> float:
    bins = np.linspace(0.0, 1.0, n_bins + 1)
    ece = 0.0
    n = len(confidences)
    if n == 0:
        return 0.0
    for i in range(n_bins):
        lo, hi = bins[i], bins[i + 1]
        mask = (confidences > lo) & (confidences <= hi) if i > 0 else (confidences >= lo) & (confidences <= hi)
        if np.any(mask):
            ece += (np.sum(mask) / n) * abs(float(np.mean(correct[mask])) - float(np.mean(confidences[mask])))
    return round(float(ece), 4)


def compute_classification_metrics(
    y_true: list[str],
    y_pred: list[str],
    classes: list[str],
    confs: list[float],
    top3_preds: list[list[str]] | None = None,
) -> dict[str, Any]:
    n = len(y_true)
    if n == 0:
        return {"samples": 0}

    correct = np.array([1.0 if t == p else 0.0 for t, p in zip(y_true, y_pred)], dtype=np.float64)
    top1 = float(np.mean(correct))
    top3 = (
        float(np.mean([1.0 if t in preds else 0.0 for t, preds in zip(y_true, top3_preds)]))
        if top3_preds is not None
        else None
    )

    per_class: dict[str, dict[str, Any]] = {}
    precisions, recalls, f1s, supports = [], [], [], []

    for c in classes:
        tp = sum(1 for t, p in zip(y_true, y_pred) if t == c and p == c)
        fp = sum(1 for t, p in zip(y_true, y_pred) if t != c and p == c)
        fn = sum(1 for t, p in zip(y_true, y_pred) if t == c and p != c)
        sup = tp + fn
        prec = tp / (tp + fp) if (tp + fp) > 0 else 0.0
        rec = tp / sup if sup > 0 else 0.0
        f1 = (2 * prec * rec / (prec + rec)) if (prec + rec) > 0 else 0.0
        per_class[c] = {
            "support": sup,
            "precision": round(prec, 4),
            "recall": round(rec, 4),
            "f1": round(f1, 4),
        }
        if sup > 0:
            precisions.append(prec)
            recalls.append(rec)
            f1s.append(f1)
            supports.append(sup)

    macro_p = float(np.mean(precisions)) if precisions else 0.0
    macro_r = float(np.mean(recalls)) if recalls else 0.0
    macro_f1 = float(np.mean(f1s)) if f1s else 0.0
    weighted_f1 = float(np.average(f1s, weights=supports)) if supports else 0.0
    ece = compute_ece(np.array(confs, dtype=np.float64), correct)

    return {
        "samples": n,
        "top1_accuracy": round(top1, 4),
        "top3_accuracy": round(top3, 4) if top3 is not None else None,
        "macro_precision": round(macro_p, 4),
        "macro_recall": round(macro_r, 4),
        "macro_f1": round(macro_f1, 4),
        "weighted_f1": round(weighted_f1, 4),
        "ece_10bin": ece,
        "per_class": per_class,
    }


def main() -> None:
    rows = [
        json.loads(line)
        for line in MANIFEST_PATH.read_text(encoding="utf-8").splitlines()
        if line.strip()
    ]
    test_rows = [r for r in rows if r["split"] == "scraped_test"]
    print(f"Loaded {len(test_rows)} held-out scraped_test samples.")

    device = "cuda" if torch.cuda.is_available() else "cpu"
    processor = CLIPProcessor.from_pretrained(CLIP_MODEL_ID)
    model = CLIPModel.from_pretrained(CLIP_MODEL_ID).to(device)
    model.eval()

    ckpt = json.loads((MODELS_DIR / "best_checkpoint.json").read_text(encoding="utf-8"))
    product_head = MlpHead.from_dict(ckpt)
    attr_heads = {
        attr: MlpHead.from_dict(json.loads((MODELS_DIR / f"attr_head_{attr}.json").read_text(encoding="utf-8")))
        for attr in ALL_ATTRIBUTES
        if (MODELS_DIR / f"attr_head_{attr}.json").exists()
    }

    embeddings: list[np.ndarray] = []
    batch_size = 32
    t_start = time.perf_counter()

    for i in range(0, len(test_rows), batch_size):
        batch_rows = test_rows[i : i + batch_size]
        imgs = [ImageOps.exif_transpose(Image.open(DATA_DIR / r["file"])).convert("RGB") for r in batch_rows]
        inputs = processor(images=imgs, return_tensors="pt")
        inputs = {k: v.to(device) for k, v in inputs.items()}
        with torch.inference_mode():
            feats = model.get_image_features(**inputs)
            if not isinstance(feats, torch.Tensor):
                pooler = getattr(feats, "pooler_output", None)
                feats = pooler if pooler is not None else feats[0]
            feats = feats / feats.norm(dim=-1, keepdim=True)
            embeddings.append(feats.cpu().numpy().astype(np.float32))
        if (i // batch_size) % 5 == 0:
            print(f"  Encoded {min(i + batch_size, len(test_rows))}/{len(test_rows)}...")

    all_embs = np.vstack(embeddings)
    total_ms = (time.perf_counter() - t_start) * 1000.0
    mean_latency_ms = round(total_ms / len(test_rows), 2)

    # Evaluate product_type
    pt_true, pt_pred, pt_confs, pt_top3 = [], [], [], []
    supported_pt = set(product_head.classes)
    for row, emb in zip(test_rows, all_embs):
        gt = row.get("product_type")
        if gt not in supported_pt:
            continue
        ranked = product_head.predict(emb)
        pt_true.append(gt)
        pt_pred.append(ranked[0][0])
        pt_confs.append(ranked[0][1])
        pt_top3.append([x[0] for x in ranked[:3]])

    results: dict[str, Any] = {
        "dataset_version": "ds-20261203-v32",
        "split": "scraped_test",
        "total_test_images": len(test_rows),
        "device": device,
        "mean_batch_latency_ms_per_image": mean_latency_ms,
        "product_type": compute_classification_metrics(pt_true, pt_pred, product_head.classes, pt_confs, pt_top3),
        "attributes": {},
    }

    for attr, head in attr_heads.items():
        y_true, y_pred, confs = [], [], []
        supported = set(head.classes)
        for row, emb in zip(test_rows, all_embs):
            if attr == "gender":
                gt = row.get("department")
                if gt not in ("men", "women"):
                    gt = None
            elif attr == "color":
                cols = row.get("colors") or []
                gt = cols[0] if cols else None
            else:
                gt = row.get(attr)
                gt = str(gt) if gt is not None else None

            if gt is None or gt not in supported:
                continue
            ranked = head.predict(emb)
            y_true.append(gt)
            y_pred.append(ranked[0][0])
            confs.append(ranked[0][1])

        metrics = compute_classification_metrics(y_true, y_pred, head.classes, confs)
        metrics["threshold"] = DEFAULT_ATTR_THRESHOLDS.get(attr)
        results["attributes"][attr] = metrics

    OUTPUT_JSON.parent.mkdir(parents=True, exist_ok=True)
    OUTPUT_JSON.write_text(json.dumps(results, indent=2), encoding="utf-8")

    print("\n=== HELD-OUT SCRAPED_TEST BASELINE RESULTS ===")
    pt = results["product_type"]
    print(f"product_type (n={pt['samples']}): Top1={pt['top1_accuracy']}, Top3={pt['top3_accuracy']}, MacroF1={pt['macro_f1']}, WeightedF1={pt['weighted_f1']}, ECE={pt['ece_10bin']}")
    for attr, m in results["attributes"].items():
        print(f"  {attr:12s} (n={m['samples']:3d}): Top1={m['top1_accuracy']:.4f}, MacroF1={m['macro_f1']:.4f}, MacroRec={m['macro_recall']:.4f}, ECE={m['ece_10bin']:.4f}")


if __name__ == "__main__":
    main()
