"""Auditable pattern dataset cleaning, CLIP embedding caching, and visual-only retraining."""

from __future__ import annotations

import json
import sys
import time
from collections import Counter, defaultdict
from pathlib import Path

import numpy as np
import torch
import torch.nn as nn
import torch.nn.functional as F
from PIL import Image
from torch.utils.data import DataLoader, TensorDataset

AI_ENGINE_DIR = Path(__file__).resolve().parents[1]
WORKSPACE_DIR = AI_ENGINE_DIR.parent
if str(AI_ENGINE_DIR) not in sys.path:
    sys.path.insert(0, str(AI_ENGINE_DIR))

from app.clip_analyzer import ClipZeroShotAnalyzer
from app.predictor import ClothingPredictor, ResMlpHead

MANIFEST_PATH = WORKSPACE_DIR / "rewearx-dataset-crawler" / "data" / "exports" / "ds-20261207-v37" / "manifest.jsonl"
DATA_ROOT = WORKSPACE_DIR / "rewearx-dataset-crawler" / "data"
CACHE_PATH = AI_ENGINE_DIR / "training" / "cache" / "pattern_v37_clip_b32.npz"
OUT_DIR = AI_ENGINE_DIR / "models" / "finetuned" / "v37_prod_ensemble"
REPORTS_DIR = AI_ENGINE_DIR / "reports"

PATTERN_CLASSES = ["checked", "embroidered", "floral", "printed", "solid", "striped"]
PATTERN_PROMPTS = [
    "checked plaid gingham tartan clothing",
    "thread embroidered needlework clothing",
    "floral flower printed clothing",
    "graphic printed patterned clothing",
    "plain solid unpatterned single color clothing",
    "striped horizontal vertical stripes clothing",
]


def load_manifest_rows() -> list[dict]:
    rows = []
    with open(MANIFEST_PATH, encoding="utf-8") as f:
        for line in f:
            r = json.loads(line)
            if r.get("pattern") in PATTERN_CLASSES and r.get("split") in ("train", "val", "scraped_test"):
                img_path = DATA_ROOT / r["file"]
                if img_path.exists():
                    r["_img_path"] = str(img_path)
                    rows.append(r)
    return rows


def encode_or_load_embeddings(rows: list[dict], predictor: ClothingPredictor) -> np.ndarray:
    if CACHE_PATH.exists():
        data = np.load(CACHE_PATH, allow_pickle=False)
        if len(data["image_ids"]) == len(rows):
            print(f"Loaded cached embeddings from {CACHE_PATH} ({len(rows)} rows)", flush=True)
            return data["emb"].astype(np.float32)

    print(f"Encoding {len(rows)} images with CLIP ViT-B/32...", flush=True)
    t0 = time.perf_counter()
    embs = np.zeros((len(rows), 512), dtype=np.float32)
    batch_imgs = []
    batch_idxs = []
    batch_size = 64

    for idx, r in enumerate(rows):
        try:
            img = Image.open(r["_img_path"]).convert("RGB")
            batch_imgs.append(img)
            batch_idxs.append(idx)
        except Exception:
            continue

        if len(batch_imgs) == batch_size or idx == len(rows) - 1:
            inputs = predictor._clip_processor(images=batch_imgs, return_tensors="pt", padding=True).to(predictor.device)
            with torch.no_grad():
                feats = predictor._clip_model.get_image_features(**inputs)
                if not isinstance(feats, torch.Tensor):
                    feats = feats.pooler_output
                feats = F.normalize(feats, p=2, dim=-1).cpu().numpy().astype(np.float32)
            for b_i, row_i in enumerate(batch_idxs):
                embs[row_i] = feats[b_i]
            batch_imgs.clear()
            batch_idxs.clear()
            if (idx + 1) % 1000 == 0 or idx == len(rows) - 1:
                print(f"  encoded {idx + 1}/{len(rows)} in {time.perf_counter() - t0:.1f}s", flush=True)

    CACHE_PATH.parent.mkdir(parents=True, exist_ok=True)
    np.savez_compressed(
        CACHE_PATH,
        image_ids=np.array([r["image_id"] for r in rows]),
        emb=embs,
    )
    print(f"Saved embedding cache to {CACHE_PATH}", flush=True)
    return embs


def clean_labels_auditably(rows: list[dict], embs: np.ndarray, analyzer: ClipZeroShotAnalyzer) -> tuple[list[str], dict]:
    text_embs = analyzer._encode_texts(PATTERN_PROMPTS)  # (6, 512)
    sims = embs @ text_embs.T  # (N, 6)
    solid_idx = PATTERN_CLASSES.index("solid")
    emb_idx = PATTERN_CLASSES.index("embroidered")
    chk_idx = PATTERN_CLASSES.index("checked")

    cleaned_labels = []
    audit_counts = Counter()
    examples = defaultdict(list)

    for i, r in enumerate(rows):
        orig = r["pattern"]
        split = r["split"]
        if split == "scraped_test":
            cleaned_labels.append(orig)
            continue

        desc = (r.get("description_text") or "").lower()
        title = (r.get("title") or "").lower()
        new_label = orig

        # 1. Care-instruction boilerplate falsely triggering 'embroidered'
        if orig == "embroidered" and ("embroidery/embellishments" in desc or "do not iron directly" in desc):
            if sims[i, solid_idx] > sims[i, emb_idx]:
                new_label = "solid"
                audit_counts["care_text_embroidered_to_solid"] += 1
                if len(examples["care_text_embroidered_to_solid"]) < 5:
                    examples["care_text_embroidered_to_solid"].append(r["image_id"])

        # 2. Abaya metadata falsely triggering 'checked'
        elif orig == "checked" and r.get("product_type") == "abaya":
            if not any(k in title or k in desc for k in ("check", "plaid", "gingham", "tartan")):
                if sims[i, solid_idx] > sims[i, chk_idx]:
                    new_label = "solid"
                    audit_counts["abaya_checked_to_solid"] += 1
                    if len(examples["abaya_checked_to_solid"]) < 5:
                        examples["abaya_checked_to_solid"].append(r["image_id"])

        cleaned_labels.append(new_label)

    audit_report = {
        "total_rows": len(rows),
        "relabeled_counts": dict(audit_counts),
        "examples": dict(examples),
    }
    return cleaned_labels, audit_report


def compute_metrics(y_true: np.ndarray, y_pred: np.ndarray, classes: list[str]) -> dict:
    per_class = {}
    f1s = []
    for c_idx, cname in enumerate(classes):
        tp = int(((y_true == c_idx) & (y_pred == c_idx)).sum())
        fp = int(((y_true != c_idx) & (y_pred == c_idx)).sum())
        fn = int(((y_true == c_idx) & (y_pred != c_idx)).sum())
        prec = tp / (tp + fp) if (tp + fp) > 0 else 0.0
        rec = tp / (tp + fn) if (tp + fn) > 0 else 0.0
        f1 = 2 * prec * rec / (prec + rec) if (prec + rec) > 0 else 0.0
        per_class[cname] = {
            "support": int((y_true == c_idx).sum()),
            "precision": round(prec, 4),
            "recall": round(rec, 4),
            "f1": round(f1, 4),
        }
        f1s.append(f1)
    cm = np.zeros((len(classes), len(classes)), dtype=int)
    for t, p in zip(y_true, y_pred):
        cm[t, p] += 1
    return {
        "top1_accuracy": round(float((y_true == y_pred).mean()), 4),
        "macro_f1": round(float(np.mean(f1s)), 4),
        "per_class": per_class,
        "confusion_matrix": cm.tolist(),
    }


def train_res_head(x_tr: np.ndarray, y_tr: np.ndarray, x_va: np.ndarray, y_va: np.ndarray, n_classes: int) -> ResMlpHead:
    counts = np.bincount(y_tr, minlength=n_classes).astype(np.float32)
    weights = 1.0 / np.sqrt(np.maximum(counts, 1.0))
    weights = weights / weights.mean()
    weight_t = torch.tensor(weights, dtype=torch.float32)

    model = ResMlpHead(512, 256, n_classes, dropout=0.2)
    opt = torch.optim.AdamW(model.parameters(), lr=1e-3, weight_decay=1e-2)
    loader = DataLoader(TensorDataset(torch.tensor(x_tr), torch.tensor(y_tr, dtype=torch.long)), batch_size=128, shuffle=True)

    best_f1 = -1.0
    best_state = None
    for epoch in range(25):
        model.train()
        for xb, yb in loader:
            opt.zero_grad()
            logits = model(xb)
            loss = F.cross_entropy(logits, yb, weight=weight_t)
            loss.backward()
            opt.step()

        model.eval()
        with torch.no_grad():
            va_logits = model(torch.tensor(x_va))
            va_pred = va_logits.argmax(dim=-1).numpy()
            m = compute_metrics(y_va, va_pred, PATTERN_CLASSES)
            if m["macro_f1"] > best_f1:
                best_f1 = m["macro_f1"]
                best_state = {k: v.clone() for k, v in model.state_dict().items()}

    if best_state is not None:
        model.load_state_dict(best_state)
    model.eval()
    return model


def main() -> None:
    predictor = ClothingPredictor()
    analyzer = predictor._analyzer
    rows = load_manifest_rows()
    embs = encode_or_load_embeddings(rows, predictor)
    cleaned_labels, audit_report = clean_labels_auditably(rows, embs, analyzer)

    REPORTS_DIR.mkdir(parents=True, exist_ok=True)
    with open(REPORTS_DIR / "pattern_cleaning_audit.json", "w", encoding="utf-8") as f:
        json.dump(audit_report, f, indent=2)
    print("Cleaning audit:", audit_report["relabeled_counts"], flush=True)

    c2i = {c: i for i, c in enumerate(PATTERN_CLASSES)}
    tr_idx = [i for i, r in enumerate(rows) if r["split"] == "train"]
    va_idx = [i for i, r in enumerate(rows) if r["split"] == "val"]
    te_idx = [i for i, r in enumerate(rows) if r["split"] == "scraped_test"]

    y_all = np.array([c2i[l] for l in cleaned_labels], dtype=np.int64)
    x_tr, y_tr = embs[tr_idx], y_all[tr_idx]
    x_va, y_va = embs[va_idx], y_all[va_idx]
    x_te, y_te = embs[te_idx], y_all[te_idx]

    res_head = train_res_head(x_tr, y_tr, x_va, y_va, len(PATTERN_CLASSES))

    # Calibrate temperature on val
    with torch.no_grad():
        va_probs = res_head.predict_probs(x_va)
        te_probs = res_head.predict_probs(x_te)

    te_pred = te_probs.argmax(axis=-1)
    te_metrics = compute_metrics(y_te, te_pred, PATTERN_CLASSES)
    print("Test metrics (raw scraped_test):", json.dumps(te_metrics, indent=2), flush=True)

    # Update res_ensemble.pt with visual-only pattern head (cond_alpha = 0.0)
    res_path = OUT_DIR / "res_ensemble.pt"
    bundle = torch.load(res_path, map_location="cpu", weights_only=False)
    bundle["heads"]["pattern"] = {
        "in_dim": 512,
        "hidden_dim": 256,
        "out_dim": len(PATTERN_CLASSES),
        "classes": PATTERN_CLASSES,
        "state_dict": res_head.state_dict(),
    }
    bundle["alphas"]["pattern"] = 0.85
    bundle["wide_alphas"]["pattern"] = 0.0
    bundle["swiglu_alphas"]["pattern"] = 0.0
    bundle["cond_alphas"]["pattern"] = 0.0
    bundle["zs_alphas"]["pattern"] = 0.15
    bundle["temps"]["pattern"] = 1.0
    torch.save(bundle, res_path)

    with open(REPORTS_DIR / "pattern_retrain_report.json", "w", encoding="utf-8") as f:
        json.dump({"audit": audit_report, "scraped_test": te_metrics}, f, indent=2)
    print("Updated res_ensemble.pt and saved pattern_retrain_report.json", flush=True)


if __name__ == "__main__":
    main()
