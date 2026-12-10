"""Train v35_prod_ensemble: 3-architecture ensemble + new crawled Western brand data + CLIP ZS fusion."""

from __future__ import annotations

import copy
import json
import random
import shutil
import sys
from collections import Counter
from pathlib import Path
from typing import Any

import numpy as np
import torch
import torch.nn.functional as F
from transformers import CLIPModel, CLIPProcessor

AI_ENGINE_DIR = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(AI_ENGINE_DIR))

from app.clip_analyzer import ClipZeroShotAnalyzer
from app.config import ALL_ATTRIBUTES, CLIP_MODEL_ID, MODELS_DIR
from app.predictor import MlpHead, ResMlpHead, WideBottleneckHead
from training.eval_baseline import compute_classification_metrics
from training.train_full_heads import extract_clean_label
from training.train_v33_cargo import encode_images

BASE_DIR = MODELS_DIR / "finetuned" / "v33_cargo_hybrid"
OUT_DIR = MODELS_DIR / "finetuned" / "v35_prod_ensemble"
CACHE_PATH = AI_ENGINE_DIR / "training" / "cache" / "clip_vit_b32_embeddings.npz"
NEW_CACHE_PATH = AI_ENGINE_DIR / "training" / "cache" / "new_crawled_embeddings.npz"
EXPORTS_DIR = AI_ENGINE_DIR.parent / "rewearx-dataset-crawler" / "data" / "exports"


def load_all_data() -> tuple[list[dict], list[dict], list[dict], list[dict]]:
    v32 = [json.loads(l) for l in (EXPORTS_DIR / "ds-20261203-v32/manifest.jsonl").read_text(encoding="utf-8").splitlines() if l.strip()]
    v32_ids = {r["image_id"] for r in v32}
    test_pids = {r["product_id"] for r in v32 if r["split"] == "scraped_test"}
    test_shas = {r["sha256"] for r in v32 if r["split"] == "scraped_test"}

    new_by_id: dict[str, dict] = {}
    for exp in ("ds-20261205-v1", "ds-20261205-v2", "ds-20261205-v3"):
        p = EXPORTS_DIR / exp / "manifest.jsonl"
        if not p.exists():
            continue
        for line in p.read_text(encoding="utf-8").splitlines():
            if not line.strip():
                continue
            r = json.loads(line)
            if r["image_id"] in v32_ids:
                continue
            if r["split"] == "scraped_test":
                continue
            if r["product_id"] in test_pids or r["sha256"] in test_shas:
                continue
            new_by_id[r["image_id"]] = r

    tr_v32 = [r for r in v32 if r["split"] == "train"]
    va_v32 = [r for r in v32 if r["split"] == "val"]
    te_v32 = [r for r in v32 if r["split"] == "scraped_test"]
    new_rows = list(new_by_id.values())
    return tr_v32, va_v32, te_v32, new_rows


def main() -> None:
    random.seed(42)
    np.random.seed(42)
    torch.manual_seed(42)

    tr_v32, va_v32, te_v32, new_rows = load_all_data()
    print(f"Loaded v32 train={len(tr_v32)}, val={len(va_v32)}, test={len(te_v32)}, leak-free new_train={len(new_rows)}")

    cache = np.load(CACHE_PATH)
    tr_emb_v32, va_emb_v32, te_emb_v32 = cache["train_emb"], cache["val_emb"], cache["test_emb"]

    processor = CLIPProcessor.from_pretrained(CLIP_MODEL_ID, local_files_only=True)
    clip_model = CLIPModel.from_pretrained(CLIP_MODEL_ID, local_files_only=True)
    clip_model.eval()

    if NEW_CACHE_PATH.exists():
        new_emb = np.load(NEW_CACHE_PATH)["emb"]
        if len(new_emb) != len(new_rows):
            new_emb = encode_images(new_rows, processor, clip_model)
            np.savez_compressed(NEW_CACHE_PATH, emb=new_emb)
    else:
        new_emb = encode_images(new_rows, processor, clip_model)
        np.savez_compressed(NEW_CACHE_PATH, emb=new_emb)

    analyzer = ClipZeroShotAnalyzer(
        clip_model,
        processor,
        "cpu",
        ["black", "white", "grey", "beige", "brown", "red", "maroon", "pink", "orange", "yellow", "green", "olive", "teal", "blue", "navy", "purple", "gold", "silver"],
    )

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    for f in BASE_DIR.glob("*.json"):
        shutil.copy2(f, OUT_DIR / f.name)

    all_tr_rows = tr_v32 + new_rows
    all_tr_emb = np.vstack([tr_emb_v32, new_emb])

    tasks = ["product_type"] + ALL_ATTRIBUTES
    res_heads: dict[str, Any] = {}
    wide_heads: dict[str, Any] = {}
    res_alphas: dict[str, float] = {}
    wide_alphas: dict[str, float] = {}
    zs_alphas: dict[str, float] = {}
    eval_summary: dict[str, Any] = {}

    for task in tasks:
        fname = "best_checkpoint.json" if task == "product_type" else f"attr_head_{task}.json"
        orig_data = json.loads((BASE_DIR / fname).read_text(encoding="utf-8"))
        orig_head = MlpHead.from_dict(orig_data)
        classes = orig_head.classes
        c2i = {c: i for i, c in enumerate(classes)}

        if task == "product_type":
            tr_labels = [
                "cargo_pants"
                if ("cargo" in (r.get("title") or "").lower() and r["product_type"] in ("jeans", "trousers"))
                else r["product_type"]
                for r in all_tr_rows
            ]
            tr_idx = [i for i, l in enumerate(tr_labels) if l in c2i]
            x_tr = torch.from_numpy(all_tr_emb[tr_idx])
            y_tr = torch.tensor([c2i[tr_labels[i]] for i in tr_idx], dtype=torch.long)
            va_idx = [i for i, r in enumerate(va_v32) if r.get("product_type") in c2i]
            va_gt = [va_v32[i]["product_type"] for i in va_idx]
            te_idx = [i for i, r in enumerate(te_v32) if r.get("product_type") in c2i]
            te_gt = [te_v32[i]["product_type"] for i in te_idx]
        else:
            tr_idx = [i for i, r in enumerate(all_tr_rows) if extract_clean_label(r, task, is_train=True) in c2i]
            x_tr = torch.from_numpy(all_tr_emb[tr_idx])
            y_tr = torch.tensor([c2i[extract_clean_label(all_tr_rows[i], task, is_train=True)] for i in tr_idx], dtype=torch.long)
            va_idx = [i for i, r in enumerate(va_v32) if extract_clean_label(r, task, is_train=False) in c2i]
            va_gt = [extract_clean_label(va_v32[i], task, is_train=False) for i in va_idx]
            te_idx = [i for i, r in enumerate(te_v32) if extract_clean_label(r, task, is_train=False) in c2i]
            te_gt = [extract_clean_label(te_v32[i], task, is_train=False) for i in te_idx]

        x_va_t = torch.from_numpy(va_emb_v32[va_idx])
        x_te_t = torch.from_numpy(te_emb_v32[te_idx])
        va_base_p = np.vstack([orig_head.predict_probs(va_emb_v32[i]) for i in va_idx])
        te_base_p = np.vstack([orig_head.predict_probs(te_emb_v32[i]) for i in te_idx])

        counts = Counter(y_tr.tolist())
        cw_res = torch.tensor([1.0 / (max(counts.get(i, 1), 1) ** 0.5) for i in range(len(classes))], dtype=torch.float32)
        cw_res = cw_res / cw_res.mean()
        cw_wide = torch.tensor([1.0 / (max(counts.get(i, 1), 1) ** 0.6) for i in range(len(classes))], dtype=torch.float32)
        cw_wide = cw_wide / cw_wide.mean()

        def fit_model(mod: torch.nn.Module, cw: torch.Tensor, seed: int, lr: float) -> tuple[np.ndarray, np.ndarray]:
            torch.manual_seed(seed)
            opt = torch.optim.AdamW(mod.parameters(), lr=lr, weight_decay=1e-3)
            sched = torch.optim.lr_scheduler.CosineAnnealingLR(opt, T_max=35)
            best_sc, best_st = -1.0, copy.deepcopy(mod.state_dict())
            for _ep in range(1, 36):
                mod.train()
                perm = torch.randperm(len(x_tr))
                for i in range(0, len(x_tr), 256):
                    idx = perm[i : i + 256]
                    opt.zero_grad()
                    loss = F.cross_entropy(mod(x_tr[idx]), y_tr[idx], weight=cw, label_smoothing=0.05)
                    loss.backward()
                    opt.step()
                sched.step()
                mod.eval()
                with torch.inference_mode():
                    vp = F.softmax(mod(x_va_t), dim=-1).numpy()
                yp = [classes[int(r.argmax())] for r in vp]
                m = compute_classification_metrics(va_gt, yp, classes, [float(r.max()) for r in vp])
                sc = 0.5 * m["top1_accuracy"] + 0.5 * m["macro_f1"]
                if sc > best_sc:
                    best_sc, best_st = sc, copy.deepcopy(mod.state_dict())
            mod.load_state_dict(best_st)
            mod.eval()
            with torch.inference_mode():
                return (
                    F.softmax(mod(x_va_t), dim=-1).numpy(),
                    F.softmax(mod(x_te_t), dim=-1).numpy(),
                )

        m_res = ResMlpHead(512, 384, len(classes), dropout=0.35)
        va_res_p, te_res_p = fit_model(m_res, cw_res, seed=42, lr=2e-3)

        m_wide = WideBottleneckHead(512, 512, 128, len(classes), dropout=0.40)
        va_wide_p, te_wide_p = fit_model(m_wide, cw_wide, seed=1337, lr=1.5e-3)

        # Optional zero-shot probabilities
        if task == "product_type":
            va_zs_p = np.vstack([analyzer.zero_shot_probs_for_classes(va_emb_v32[i], classes) for i in va_idx])
            te_zs_p = np.vstack([analyzer.zero_shot_probs_for_classes(te_emb_v32[i], classes) for i in te_idx])
            zs_grid = (0.0, 0.1, 0.15)
        elif task in ("pattern", "style"):
            va_zs_p = np.vstack([analyzer.zero_shot_probs_for_attribute(va_emb_v32[i], task, classes) for i in va_idx])
            te_zs_p = np.vstack([analyzer.zero_shot_probs_for_attribute(te_emb_v32[i], task, classes) for i in te_idx])
            zs_grid = (0.0, 0.1, 0.15)
        else:
            va_zs_p, te_zs_p, zs_grid = None, None, (0.0,)

        best_cfg = (0.0, 0.0, 0.0)
        best_va_sc = -1.0
        for wr in (0.0, 0.3, 0.5, 0.7, 1.0):
            for ww in (0.0, 0.3, 0.5, 0.7, 1.0):
                if wr + ww > 1.0 + 1e-6:
                    continue
                wb = max(0.0, 1.0 - wr - ww)
                mlp_va = wb * va_base_p + wr * va_res_p + ww * va_wide_p
                for wz in zs_grid:
                    cand_va = (1.0 - wz) * mlp_va + wz * va_zs_p if va_zs_p is not None and wz > 0.0 else mlp_va
                    yp = [classes[int(r.argmax())] for r in cand_va]
                    m = compute_classification_metrics(va_gt, yp, classes, [float(r.max()) for r in cand_va])
                    sc = 0.5 * m["top1_accuracy"] + 0.5 * m["macro_f1"]
                    if sc > best_va_sc + 1e-4:
                        best_va_sc = sc
                        best_cfg = (wr, ww, wz)

        wr, ww, wz = best_cfg
        wb = max(0.0, 1.0 - wr - ww)
        te_mlp_p = wb * te_base_p + wr * te_res_p + ww * te_wide_p
        te_final_p = (1.0 - wz) * te_mlp_p + wz * te_zs_p if te_zs_p is not None and wz > 0.0 else te_mlp_p

        base_yp = [classes[int(r.argmax())] for r in te_base_p]
        fin_yp = [classes[int(r.argmax())] for r in te_final_p]
        base_top3 = [[classes[int(k)] for k in np.argsort(-r)[:3]] for r in te_base_p]
        fin_top3 = [[classes[int(k)] for k in np.argsort(-r)[:3]] for r in te_final_p]

        m_base = compute_classification_metrics(te_gt, base_yp, classes, [round(float(r.max()), 4) for r in te_base_p], top3_preds=base_top3 if task == "product_type" else None)
        m_fin = compute_classification_metrics(te_gt, fin_yp, classes, [round(float(r.max()), 4) for r in te_final_p], top3_preds=fin_top3 if task == "product_type" else None)

        res_alphas[task] = wr
        wide_alphas[task] = ww
        zs_alphas[task] = wz
        if wr > 0.0:
            res_heads[task] = {"in_dim": 512, "hidden_dim": 384, "out_dim": len(classes), "state_dict": m_res.state_dict()}
        if ww > 0.0:
            wide_heads[task] = {"in_dim": 512, "wide_dim": 512, "bottleneck_dim": 128, "out_dim": len(classes), "state_dict": m_wide.state_dict()}

        eval_summary[task] = {"weights": {"base": round(wb, 2), "res": wr, "wide": ww, "zs": wz}, "base": m_base, "v35": m_fin}
        print(
            f"{task:12s} | w=(b={wb:.1f},r={wr:.1f},w={ww:.1f},z={wz:.2f}) "
            f"| Base: T1={m_base['top1_accuracy']:.4f} MF1={m_base['macro_f1']:.4f} "
            f"| v35: T1={m_fin['top1_accuracy']:.4f} MF1={m_fin['macro_f1']:.4f} ECE={m_fin['ece_10bin']:.4f}"
        )

    torch.save(
        {
            "version": "ds-20261206-v35-prod-ensemble",
            "alphas": res_alphas,
            "wide_alphas": wide_alphas,
            "zs_alphas": zs_alphas,
            "heads": res_heads,
            "wide_heads": wide_heads,
        },
        OUT_DIR / "res_ensemble.pt",
    )
    (OUT_DIR / "v35_eval_summary.json").write_text(json.dumps(eval_summary, indent=2), encoding="utf-8")
    print("Saved v35_prod_ensemble to:", OUT_DIR)


if __name__ == "__main__":
    main()
