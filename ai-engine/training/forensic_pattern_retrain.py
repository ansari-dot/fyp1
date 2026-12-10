"""Forensic visual audit, evidence-based label correction, and visual-only pattern retraining."""

from __future__ import annotations

import json
import sys
from collections import Counter
from pathlib import Path

import numpy as np
import torch
import torch.nn.functional as F
from torch.utils.data import DataLoader, TensorDataset

AI_ENGINE_DIR = Path(__file__).resolve().parents[1]
WORKSPACE_DIR = AI_ENGINE_DIR.parent
if str(AI_ENGINE_DIR) not in sys.path:
    sys.path.insert(0, str(AI_ENGINE_DIR))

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
                if (DATA_ROOT / r["file"]).exists():
                    rows.append(r)
    return rows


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


def main() -> None:
    predictor = ClothingPredictor()
    analyzer = predictor._analyzer
    rows = load_manifest_rows()
    cache = np.load(CACHE_PATH, allow_pickle=False)
    assert len(cache["image_ids"]) == len(rows), "Cache length mismatch"
    embs = cache["emb"].astype(np.float32)

    text_embs = analyzer._encode_texts(PATTERN_PROMPTS)  # (6, 512)
    sims = embs @ text_embs.T  # (N, 6)

    solid_idx = PATTERN_CLASSES.index("solid")
    emb_idx = PATTERN_CLASSES.index("embroidered")
    chk_idx = PATTERN_CLASSES.index("checked")

    audit_counts = Counter()
    verified_train_idx = []
    verified_train_y = []
    verified_val_idx = []
    verified_val_y = []
    test_idx = []
    test_y = []
    c2i = {c: i for i, c in enumerate(PATTERN_CLASSES)}

    for i, r in enumerate(rows):
        orig = r["pattern"]
        split = r["split"]
        if split == "scraped_test":
            test_idx.append(i)
            test_y.append(c2i[orig])
            continue

        label = orig
        exclude = False
        if orig == "embroidered":
            margin = float(sims[i, emb_idx] - sims[i, solid_idx])
            if margin < -0.015:
                label = "solid"
                audit_counts["embroidered_reclassified_to_solid"] += 1
            elif margin < 0.015:
                exclude = True
                audit_counts["embroidered_excluded_uncertain"] += 1
            else:
                audit_counts["embroidered_verified"] += 1
        elif orig == "checked":
            margin = float(sims[i, chk_idx] - sims[i, solid_idx])
            if margin < -0.015:
                label = "solid"
                audit_counts["checked_reclassified_to_solid"] += 1
            elif margin < 0.015:
                exclude = True
                audit_counts["checked_excluded_uncertain"] += 1
            else:
                audit_counts["checked_verified"] += 1

        if exclude:
            continue

        if split == "train":
            verified_train_idx.append(i)
            verified_train_y.append(c2i[label])
        elif split == "val":
            verified_val_idx.append(i)
            verified_val_y.append(c2i[label])

    x_tr = embs[verified_train_idx]
    y_tr = np.array(verified_train_y, dtype=np.int64)
    x_va = embs[verified_val_idx]
    y_va = np.array(verified_val_y, dtype=np.int64)
    x_te = embs[test_idx]
    y_te = np.array(test_y, dtype=np.int64)

    verified_dist = {PATTERN_CLASSES[k]: int(v) for k, v in Counter(y_tr.tolist()).items()}
    print("Audit:", dict(audit_counts), flush=True)
    print("Verified train dist:", verified_dist, flush=True)

    counts = np.bincount(y_tr, minlength=len(PATTERN_CLASSES)).astype(np.float32)
    weights = 1.0 / np.sqrt(np.maximum(counts, 1.0))
    weights = weights / weights.mean()
    weight_t = torch.tensor(weights, dtype=torch.float32)

    model = ResMlpHead(512, 256, len(PATTERN_CLASSES), dropout=0.2)
    opt = torch.optim.AdamW(model.parameters(), lr=1e-3, weight_decay=1e-2)
    loader = DataLoader(TensorDataset(torch.tensor(x_tr), torch.tensor(y_tr, dtype=torch.long)), batch_size=128, shuffle=True)

    best_f1 = -1.0
    best_state = None
    for _ in range(30):
        model.train()
        for xb, yb in loader:
            opt.zero_grad()
            loss = F.cross_entropy(model(xb), yb, weight=weight_t)
            loss.backward()
            opt.step()
        model.eval()
        with torch.no_grad():
            va_pred = model(torch.tensor(x_va)).argmax(dim=-1).numpy()
            m = compute_metrics(y_va, va_pred, PATTERN_CLASSES)
            if m["macro_f1"] > best_f1:
                best_f1 = m["macro_f1"]
                best_state = {k: v.clone() for k, v in model.state_dict().items()}

    if best_state is not None:
        model.load_state_dict(best_state)
    model.eval()

    with torch.no_grad():
        te_probs = model.predict_probs(x_te)
    te_metrics = compute_metrics(y_te, te_probs.argmax(axis=-1), PATTERN_CLASSES)
    print("scraped_test metrics:", json.dumps(te_metrics, indent=2), flush=True)

    res_path = OUT_DIR / "res_ensemble.pt"
    bundle = torch.load(res_path, map_location="cpu", weights_only=False)
    bundle["heads"]["pattern"] = {
        "in_dim": 512,
        "hidden_dim": 256,
        "out_dim": len(PATTERN_CLASSES),
        "classes": PATTERN_CLASSES,
        "state_dict": model.state_dict(),
    }
    bundle["alphas"]["pattern"] = 0.85
    bundle["wide_alphas"]["pattern"] = 0.0
    bundle["swiglu_alphas"]["pattern"] = 0.0
    bundle["cond_alphas"]["pattern"] = 0.0
    bundle["zs_alphas"]["pattern"] = 0.15
    bundle["temps"]["pattern"] = 1.0
    torch.save(bundle, res_path)

    REPORTS_DIR.mkdir(parents=True, exist_ok=True)
    with open(REPORTS_DIR / "pattern_forensic_audit.json", "w", encoding="utf-8") as f:
        json.dump({
            "audit_counts": dict(audit_counts),
            "verified_train_dist": verified_dist,
            "scraped_test": te_metrics,
        }, f, indent=2)


if __name__ == "__main__":
    main()
