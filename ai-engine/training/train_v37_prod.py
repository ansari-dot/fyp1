"""Train v37_prod_ensemble on cleaned ds-20261207-v37 with multi-view dupatta/trouser augmentations."""

from __future__ import annotations

import copy
import json
import random
import shutil
import sys
import time
from collections import Counter
from pathlib import Path
from typing import Any

import numpy as np
import torch
import torch.nn.functional as F
from transformers import CLIPModel, CLIPProcessor

AI_ENGINE_DIR = Path(__file__).resolve().parents[1]
WORKSPACE_DIR = AI_ENGINE_DIR.parent
sys.path.insert(0, str(AI_ENGINE_DIR))

from app.clip_analyzer import ClipZeroShotAnalyzer
from app.config import ALL_ATTRIBUTES, CLIP_MODEL_ID, MODELS_DIR
from app.predictor import MlpHead, ResMlpHead, SwiGLUResHead, WideBottleneckHead
from training.cache_v37_embeddings import _load_existing_embedding_maps
from training.eval_baseline import compute_classification_metrics
from training.train_full_heads import extract_clean_label
from training.train_v36_prod import _apply_temp, _eval_probs, _eval_torch_family, _fit_temperature, _train_cond_head

V33_DIR = MODELS_DIR / "finetuned" / "v33_cargo_hybrid"
OUT_DIR = MODELS_DIR / "finetuned" / "v37_prod_ensemble"
V37_MANIFEST = WORKSPACE_DIR / "rewearx-dataset-crawler" / "data" / "exports" / "ds-20261207-v37" / "manifest.jsonl"
V37_EXTRA_CACHE = AI_ENGINE_DIR / "training" / "cache" / "v37_extras_and_augs.npz"


def _load_v37_aligned_data() -> tuple[
    list[dict[str, Any]], np.ndarray, list[str],
    list[dict[str, Any]], np.ndarray, np.ndarray, np.ndarray,
    list[dict[str, Any]], np.ndarray, np.ndarray, np.ndarray,
]:
    rows = [json.loads(l) for l in V37_MANIFEST.read_text(encoding="utf-8").splitlines() if l.strip()]
    full_map, center_map, upper_map = _load_existing_embedding_maps()
    ext = np.load(V37_EXTRA_CACHE)

    for iid, emb in zip(ext["extra_full_ids"], ext["extra_full_emb"]):
        full_map[str(iid)] = emb.astype(np.float32)
    for iid, ce, ue in zip(ext["extra_mc_ids"], ext["extra_mc_center"], ext["extra_mc_upper"]):
        center_map[str(iid)] = ce.astype(np.float32)
        upper_map[str(iid)] = ue.astype(np.float32)

    tr_rows, tr_emb, tr_group = [], [], []
    va_rows, va_emb, va_c, va_u = [], [], [], []
    te_rows, te_emb, te_c, te_u = [], [], [], []

    for r in rows:
        iid = r["image_id"]
        if iid not in full_map:
            continue
        sp = r["split"]
        if sp == "train":
            tr_rows.append(r)
            tr_emb.append(full_map[iid])
            tr_group.append(str(iid))
        elif sp == "val":
            va_rows.append(r)
            va_emb.append(full_map[iid])
            va_c.append(center_map.get(iid, full_map[iid]))
            va_u.append(upper_map.get(iid, full_map[iid]))
        elif sp == "scraped_test":
            te_rows.append(r)
            te_emb.append(full_map[iid])
            te_c.append(center_map.get(iid, full_map[iid]))
            te_u.append(upper_map.get(iid, full_map[iid]))

    # Map parent image_id -> row metadata so crop/flip augmentations only append to product_type train
    tr_by_id = {r["image_id"]: r for r in tr_rows}
    aug_rows, aug_emb, aug_group = [], [], []
    for iid_np, pt_np, _tag, emb in zip(ext["aug_ids"], ext["aug_pts"], ext["aug_tags"], ext["aug_emb"]):
        iid = str(iid_np)
        parent = tr_by_id.get(iid)
        if parent is None:
            continue
        aug_rows.append({**parent, "product_type": str(pt_np), "_is_aug": True})
        aug_emb.append(emb.astype(np.float32))
        aug_group.append(iid)

    all_tr_rows = tr_rows + aug_rows
    all_tr_emb = np.vstack([np.vstack(tr_emb), np.vstack(aug_emb)]).astype(np.float32) if aug_emb else np.vstack(tr_emb).astype(np.float32)
    all_tr_groups = tr_group + aug_group

    return (
        all_tr_rows, all_tr_emb, all_tr_groups,
        va_rows, np.vstack(va_emb).astype(np.float32), np.vstack(va_c).astype(np.float32), np.vstack(va_u).astype(np.float32),
        te_rows, np.vstack(te_emb).astype(np.float32), np.vstack(te_c).astype(np.float32), np.vstack(te_u).astype(np.float32),
    )


def _clean_v37_label(row: dict[str, Any], task: str, is_train: bool) -> str | None:
    if task != "product_type" and row.get("_is_aug"):
        # Only use original full images for garment attribute heads (avoid corner crops hiding necklines/sleeves)
        return None
    if is_train and task == "color":
        cols = row.get("colors") or []
        return cols[0] if len(cols) == 1 else None
    return extract_clean_label(row, task, is_train=is_train)


def _fit_single_head(
    mod: torch.nn.Module,
    x_tr: np.ndarray,
    y_tr: np.ndarray,
    cw_pow: float,
    x_va: np.ndarray,
    va_gt: list[str],
    classes: list[str],
    lr: float,
    seed: int,
    epochs: int = 32,
) -> dict[str, Any]:
    counts = Counter(y_tr.tolist())
    cw = torch.tensor([1.0 / (max(counts.get(i, 1), 1) ** cw_pow) for i in range(len(classes))], dtype=torch.float32)
    cw = cw / cw.mean()
    torch.manual_seed(seed)
    opt = torch.optim.AdamW(mod.parameters(), lr=lr, weight_decay=1.5e-3)
    sched = torch.optim.lr_scheduler.CosineAnnealingLR(opt, T_max=epochs)
    xt, yt = torch.from_numpy(x_tr), torch.from_numpy(y_tr)
    xv = torch.from_numpy(x_va)
    best_sc, best_st = -1.0, copy.deepcopy(mod.state_dict())
    for _ in range(epochs):
        mod.train()
        perm = torch.randperm(len(xt))
        for i in range(0, len(xt), 256):
            idx = perm[i : i + 256]
            xb = xt[idx] + 0.01 * torch.randn_like(xt[idx])
            opt.zero_grad()
            loss = F.cross_entropy(mod(xb), yt[idx], weight=cw, label_smoothing=0.05)
            loss.backward()
            opt.step()
        sched.step()
        mod.eval()
        with torch.inference_mode():
            vp = F.softmax(mod(xv), dim=-1).numpy()
        m = _eval_probs(vp, va_gt, classes)
        sc = 0.5 * m["top1_accuracy"] + 0.5 * m["macro_f1"]
        if sc > best_sc:
            best_sc, best_st = sc, copy.deepcopy(mod.state_dict())
    mod.load_state_dict(best_st)
    mod.eval()
    return best_st


def _train_grouped_5fold_swiglu(
    x_tr: np.ndarray,
    y_tr: np.ndarray,
    groups: list[str],
    x_va: np.ndarray,
    x_te: np.ndarray,
    x_va_c: np.ndarray,
    x_va_u: np.ndarray,
    x_te_c: np.ndarray,
    x_te_u: np.ndarray,
    classes: list[str],
    cw_pow: float,
    epochs: int = 25,
) -> tuple[list[dict[str, Any]], np.ndarray, np.ndarray, np.ndarray, np.ndarray, np.ndarray, np.ndarray, np.ndarray]:
    """Stratified 5-fold SwiGLU grouped by image_id so augmented crops stay strictly in the same fold."""
    rng = np.random.default_rng(42)
    group_to_indices: dict[str, list[int]] = {}
    group_class: dict[str, int] = {}
    for idx, (g, y_id) in enumerate(zip(groups, y_tr.tolist())):
        group_to_indices.setdefault(g, []).append(idx)
        group_class[g] = y_id

    fold_ids = np.zeros(len(x_tr), dtype=np.int64)
    for c_id in range(len(classes)):
        c_groups = [g for g, cls_v in group_class.items() if cls_v == c_id]
        rng.shuffle(c_groups)
        for pos, g in enumerate(c_groups):
            f_id = pos % 5
            for idx in group_to_indices[g]:
                fold_ids[idx] = f_id

    n_cls = len(classes)
    oof_p = np.zeros((len(x_tr), n_cls), dtype=np.float64)
    va_p = np.zeros((len(x_va), n_cls), dtype=np.float64)
    te_p = np.zeros((len(x_te), n_cls), dtype=np.float64)
    va_pc, va_pu = np.zeros_like(va_p), np.zeros_like(va_p)
    te_pc, te_pu = np.zeros_like(te_p), np.zeros_like(te_p)

    x_tr_t, y_tr_t = torch.from_numpy(x_tr), torch.from_numpy(y_tr)
    in_dim = x_tr.shape[1]
    fold_specs: list[dict[str, Any]] = []

    for fold in range(5):
        m_val = fold_ids == fold
        m_trn = ~m_val
        xk, yk = x_tr_t[m_trn], y_tr_t[m_trn]
        xok = x_tr_t[m_val]
        yok_lbl = [classes[int(i)] for i in y_tr[m_val]]

        cnt = Counter(y_tr[m_trn].tolist())
        cw = torch.tensor([1.0 / (max(cnt.get(i, 1), 1) ** cw_pow) for i in range(n_cls)], dtype=torch.float32)
        cw = cw / cw.mean()

        torch.manual_seed(200 + fold)
        mod = SwiGLUResHead(in_dim, 384, n_cls, dropout=0.35)
        opt = torch.optim.AdamW(mod.parameters(), lr=2.5e-3, weight_decay=2e-3)
        sched = torch.optim.lr_scheduler.CosineAnnealingLR(opt, T_max=epochs)
        best_sc, best_st = -1.0, copy.deepcopy(mod.state_dict())

        for _ in range(epochs):
            mod.train()
            perm = torch.randperm(len(xk))
            for i in range(0, len(xk), 256):
                idx = perm[i : i + 256]
                xb = xk[idx] + 0.015 * torch.randn_like(xk[idx])
                opt.zero_grad()
                loss = F.cross_entropy(mod(xb), yk[idx], weight=cw, label_smoothing=0.05)
                loss.backward()
                opt.step()
            sched.step()
            mod.eval()
            with torch.inference_mode():
                op = F.softmax(mod(xok), dim=-1).numpy()
            m = _eval_probs(op, yok_lbl, classes)
            sc = 0.5 * m["top1_accuracy"] + 0.5 * m["macro_f1"]
            if sc > best_sc:
                best_sc = sc
                best_st = copy.deepcopy(mod.state_dict())

        mod.load_state_dict(best_st)
        mod.eval()
        fold_specs.append({"in_dim": in_dim, "hidden_dim": 384, "out_dim": n_cls, "state_dict": best_st})
        with torch.inference_mode():
            oof_p[m_val] = F.softmax(mod(xok), dim=-1).numpy()
            va_p += F.softmax(mod(torch.from_numpy(x_va)), dim=-1).numpy() / 5.0
            te_p += F.softmax(mod(torch.from_numpy(x_te)), dim=-1).numpy() / 5.0
            va_pc += F.softmax(mod(torch.from_numpy(x_va_c)), dim=-1).numpy() / 5.0
            va_pu += F.softmax(mod(torch.from_numpy(x_va_u)), dim=-1).numpy() / 5.0
            te_pc += F.softmax(mod(torch.from_numpy(x_te_c)), dim=-1).numpy() / 5.0
            te_pu += F.softmax(mod(torch.from_numpy(x_te_u)), dim=-1).numpy() / 5.0

    return fold_specs, oof_p, va_p, te_p, va_pc, va_pu, te_pc, te_pu


def main() -> None:
    t0 = time.perf_counter()
    random.seed(42)
    np.random.seed(42)
    torch.manual_seed(42)

    (
        all_tr_rows, all_tr_emb, all_tr_groups,
        va_rows, va_emb, va_c, va_u,
        te_rows, te_emb, te_c, te_u,
    ) = _load_v37_aligned_data()

    orig_tr_n = sum(1 for r in all_tr_rows if not r.get("_is_aug"))
    aug_n = len(all_tr_rows) - orig_tr_n
    print(f"Loaded v37 aligned -> train={orig_tr_n} (+{aug_n} aug views), val={len(va_rows)}, test={len(te_rows)}")

    processor = CLIPProcessor.from_pretrained(CLIP_MODEL_ID, local_files_only=True)
    clip_model = CLIPModel.from_pretrained(CLIP_MODEL_ID, local_files_only=True)
    clip_model.eval()
    analyzer = ClipZeroShotAnalyzer(
        clip_model,
        processor,
        "cpu",
        ["black", "white", "grey", "beige", "brown", "red", "maroon", "pink", "orange", "yellow", "green", "olive", "teal", "blue", "navy", "purple", "gold", "silver"],
    )

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    for f in V33_DIR.glob("*.json"):
        shutil.copy2(f, OUT_DIR / f.name)

    res_heads: dict[str, Any] = {}
    wide_heads: dict[str, Any] = {}
    swiglu_heads: dict[str, Any] = {}
    cond_heads: dict[str, Any] = {}

    res_alphas: dict[str, float] = {}
    wide_alphas: dict[str, float] = {}
    swiglu_alphas: dict[str, float] = {}
    cond_alphas: dict[str, float] = {}
    zs_alphas: dict[str, float] = {}
    zs_temps: dict[str, float] = {}
    crop_weights: dict[str, list[float]] = {}
    temps: dict[str, float] = {}
    eval_summary: dict[str, Any] = {}

    cw_pows = {
        "product_type": 0.40,
        "gender": 0.15,
        "department": 0.15,
        "color": 0.25,
        "pattern": 0.25,
        "style": 0.30,
        "fit": 0.25,
        "occasion": 0.30,
        "sleeve_type": 0.30,
        "neckline": 0.30,
        "length": 0.25,
        "piece_count": 0.25,
    }

    pt_oof_full: np.ndarray | None = None
    pt_va_full: np.ndarray | None = None
    pt_te_full: np.ndarray | None = None

    tasks = ["product_type"] + ALL_ATTRIBUTES
    for task in tasks:
        fname = "best_checkpoint.json" if task == "product_type" else f"attr_head_{task}.json"
        orig_data = json.loads((V33_DIR / fname).read_text(encoding="utf-8"))
        orig_head = MlpHead.from_dict(orig_data)
        classes = orig_head.classes
        c2i = {c: i for i, c in enumerate(classes)}

        tr_idx = [i for i, r in enumerate(all_tr_rows) if _clean_v37_label(r, task, True) in c2i]
        tr_gt = [_clean_v37_label(all_tr_rows[i], task, True) for i in tr_idx]
        tr_y = np.array([c2i[g] for g in tr_gt], dtype=np.int64)
        tr_grp = [all_tr_groups[i] for i in tr_idx]

        va_idx = [i for i, r in enumerate(va_rows) if _clean_v37_label(r, task, False) in c2i]
        va_gt = [_clean_v37_label(va_rows[i], task, False) for i in va_idx]
        te_idx = [i for i, r in enumerate(te_rows) if _clean_v37_label(r, task, False) in c2i]
        te_gt = [_clean_v37_label(te_rows[i], task, False) for i in te_idx]

        # Fresh ResMlpHead
        r_mod = ResMlpHead(512, 384, len(classes), dropout=0.35)
        r_st = _fit_single_head(r_mod, all_tr_emb[tr_idx], tr_y, cw_pows[task], va_emb[va_idx], va_gt, classes, 2e-3, 42)
        r_spec = {"in_dim": 512, "hidden_dim": 384, "out_dim": len(classes), "state_dict": r_st}
        r_va, r_vac, r_vau, r_te, r_tec, r_teu = _eval_torch_family(
            r_mod, va_emb[va_idx], va_c[va_idx], va_u[va_idx], te_emb[te_idx], te_c[te_idx], te_u[te_idx]
        )

        # Fresh WideBottleneckHead
        w_mod = WideBottleneckHead(512, 512, 128, len(classes), dropout=0.40)
        w_st = _fit_single_head(w_mod, all_tr_emb[tr_idx], tr_y, min(0.50, cw_pows[task] + 0.08), va_emb[va_idx], va_gt, classes, 1.5e-3, 1337)
        w_spec = {"in_dim": 512, "wide_dim": 512, "bottleneck_dim": 128, "out_dim": len(classes), "state_dict": w_st}
        w_va, w_vac, w_vau, w_te, w_tec, w_teu = _eval_torch_family(
            w_mod, va_emb[va_idx], va_c[va_idx], va_u[va_idx], te_emb[te_idx], te_c[te_idx], te_u[te_idx]
        )

        # Fresh grouped 5-fold SwiGLUResHead
        swi_specs, oof_p, s_va, s_te, s_vac, s_vau, s_tec, s_teu = _train_grouped_5fold_swiglu(
            all_tr_emb[tr_idx], tr_y, tr_grp,
            va_emb[va_idx], te_emb[te_idx],
            va_c[va_idx], va_u[va_idx], te_c[te_idx], te_u[te_idx],
            classes, cw_pows[task], epochs=25,
        )

        # Product-conditioned head for attribute tasks using clean OOF product_type probs
        if task != "product_type" and pt_oof_full is not None and pt_va_full is not None and pt_te_full is not None:
            c_spec, c_va, c_te, c_vac, c_vau, c_tec, c_teu = _train_cond_head(
                np.hstack([all_tr_emb[tr_idx], pt_oof_full[tr_idx]]).astype(np.float32),
                tr_y,
                np.hstack([va_emb[va_idx], pt_va_full[va_idx]]).astype(np.float32),
                va_gt,
                np.hstack([te_emb[te_idx], pt_te_full[te_idx]]).astype(np.float32),
                np.hstack([va_c[va_idx], pt_va_full[va_idx]]).astype(np.float32),
                np.hstack([va_u[va_idx], pt_va_full[va_idx]]).astype(np.float32),
                np.hstack([te_c[te_idx], pt_te_full[te_idx]]).astype(np.float32),
                np.hstack([te_u[te_idx], pt_te_full[te_idx]]).astype(np.float32),
                classes,
                cw_pows[task],
            )
        else:
            c_spec = c_va = c_te = c_vac = c_vau = c_tec = c_teu = None

        fams = [
            ("res", r_va, r_vac, r_vau, r_te, r_tec, r_teu),
            ("wide", w_va, w_vac, w_vau, w_te, w_tec, w_teu),
            ("swiglu", s_va, s_vac, s_vau, s_te, s_tec, s_teu),
        ]
        if c_va is not None:
            fams.append(("cond", c_va, c_vac, c_vau, c_te, c_tec, c_teu))

        n_f = len(fams)
        def _gen_w(k: int, rem: int, cur: list[int]):
            if k == n_f - 1:
                yield tuple(x / 5.0 for x in (cur + [rem]))
                return
            for s in range(rem + 1):
                yield from _gen_w(k + 1, rem - s, cur + [s])

        best_w_vec = None
        best_sc = -1.0
        for w_tup in _gen_w(0, 5, []):
            pv = sum(w * fams[j][1] for j, w in enumerate(w_tup) if w > 0.0)
            m = _eval_probs(pv, va_gt, classes)
            sc = 0.5 * m["top1_accuracy"] + 0.5 * m["macro_f1"]
            if sc > best_sc + 1e-4:
                best_sc = sc
                best_w_vec = w_tup

        w_map = {fams[j][0]: best_w_vec[j] for j in range(n_f)}
        pv_full = sum(w * fams[j][1] for j, w in enumerate(best_w_vec) if w > 0.0)
        pv_center = sum(w * fams[j][2] for j, w in enumerate(best_w_vec) if w > 0.0)
        pv_upper = sum(w * fams[j][3] for j, w in enumerate(best_w_vec) if w > 0.0)
        pt_full_t = sum(w * fams[j][4] for j, w in enumerate(best_w_vec) if w > 0.0)
        pt_center_t = sum(w * fams[j][5] for j, w in enumerate(best_w_vec) if w > 0.0)
        pt_upper_t = sum(w * fams[j][6] for j, w in enumerate(best_w_vec) if w > 0.0)

        best_crop = (1.0, 0.0, 0.0)
        best_crop_sc = best_sc
        for wc, wu in ((0.2, 0.0), (0.3, 0.0), (0.2, 0.2), (0.25, 0.25), (0.0, 0.2), (0.0, 0.35)):
            wf = round(1.0 - wc - wu, 4)
            cand = wf * pv_full + wc * pv_center + wu * pv_upper
            m = _eval_probs(cand, va_gt, classes)
            sc = 0.5 * m["top1_accuracy"] + 0.5 * m["macro_f1"]
            if sc > best_crop_sc and (sc - best_sc) >= 0.0015:
                best_crop_sc = sc
                best_crop = (wf, wc, wu)

        wf, wc, wu = best_crop
        pv_view = wf * pv_full + wc * pv_center + wu * pv_upper
        pt_view = wf * pt_full_t + wc * pt_center_t + wu * pt_upper_t

        # CLIP Zero-Shot fusion on product_type, pattern, and style
        best_zs = (0.0, 65.0)
        if task == "product_type":
            best_zsc = best_crop_sc
            for zt in (45.0, 65.0, 85.0):
                zv = np.vstack([analyzer.zero_shot_probs_for_classes(va_emb[i], classes, temp=zt) for i in va_idx])
                for wz in (0.10, 0.15):
                    m = _eval_probs((1.0 - wz) * pv_view + wz * zv, va_gt, classes)
                    sc = 0.5 * m["top1_accuracy"] + 0.5 * m["macro_f1"]
                    # Keep semantic ZS anchoring whenever neutral-or-better on closed-set val
                    if sc >= best_crop_sc - 0.0015 and (sc > best_zsc or best_zs[0] == 0.0):
                        best_zsc = sc
                        best_zs = (wz, zt)
        elif task in ("pattern", "style"):
            best_zsc = best_crop_sc
            for zt in (45.0, 75.0, 100.0):
                zv = np.vstack([analyzer.zero_shot_probs_for_attribute(va_emb[i], task, classes, temp=zt) for i in va_idx])
                for wz in (0.05, 0.10, 0.15):
                    m = _eval_probs((1.0 - wz) * pv_view + wz * zv, va_gt, classes)
                    sc = 0.5 * m["top1_accuracy"] + 0.5 * m["macro_f1"]
                    if sc > best_zsc + 0.001:
                        best_zsc = sc
                        best_zs = (wz, zt)

        wz, zt = best_zs
        if wz > 0.0:
            if task == "product_type":
                zv = np.vstack([analyzer.zero_shot_probs_for_classes(va_emb[i], classes, temp=zt) for i in va_idx])
                zte = np.vstack([analyzer.zero_shot_probs_for_classes(te_emb[i], classes, temp=zt) for i in te_idx])
            else:
                zv = np.vstack([analyzer.zero_shot_probs_for_attribute(va_emb[i], task, classes, temp=zt) for i in va_idx])
                zte = np.vstack([analyzer.zero_shot_probs_for_attribute(te_emb[i], task, classes, temp=zt) for i in te_idx])
            pv_final = (1.0 - wz) * pv_view + wz * zv
            pt_final = (1.0 - wz) * pt_view + wz * zte
        else:
            pv_final, pt_final = pv_view, pt_view

        temp_cal = _fit_temperature(pv_final, va_gt, classes)
        pv_final = _apply_temp(pv_final, temp_cal)
        pt_final = _apply_temp(pt_final, temp_cal)

        res_alphas[task] = float(w_map.get("res", 0.0))
        wide_alphas[task] = float(w_map.get("wide", 0.0))
        swiglu_alphas[task] = float(w_map.get("swiglu", 0.0))
        cond_alphas[task] = float(w_map.get("cond", 0.0))
        zs_alphas[task] = float(wz)
        zs_temps[task] = float(zt)
        crop_weights[task] = [float(wf), float(wc), float(wu)]
        temps[task] = float(temp_cal)

        if res_alphas[task] > 0.0:
            res_heads[task] = r_spec
        if wide_alphas[task] > 0.0:
            wide_heads[task] = w_spec
        if swiglu_alphas[task] > 0.0:
            swiglu_heads[task] = swi_specs
        if cond_alphas[task] > 0.0 and c_spec is not None:
            cond_heads[task] = c_spec

        if task == "product_type":
            pt_oof_full = np.zeros((len(all_tr_rows), len(classes)), dtype=np.float32)
            for pos, orig_i in enumerate(tr_idx):
                pt_oof_full[orig_i] = oof_p[pos]
            rem_tr = [i for i in range(len(all_tr_rows)) if i not in set(tr_idx)]
            if rem_tr:
                with torch.inference_mode():
                    pt_oof_full[rem_tr] = F.softmax(r_mod(torch.from_numpy(all_tr_emb[rem_tr])), dim=-1).numpy()

            pt_va_full = np.zeros((len(va_rows), len(classes)), dtype=np.float32)
            for pos, orig_i in enumerate(va_idx):
                pt_va_full[orig_i] = pv_final[pos]
            rem_va = [i for i in range(len(va_rows)) if i not in set(va_idx)]
            if rem_va:
                with torch.inference_mode():
                    pt_va_full[rem_va] = F.softmax(r_mod(torch.from_numpy(va_emb[rem_va])), dim=-1).numpy()

            pt_te_full = np.zeros((len(te_rows), len(classes)), dtype=np.float32)
            for pos, orig_i in enumerate(te_idx):
                pt_te_full[orig_i] = pt_final[pos]
            rem_te = [i for i in range(len(te_rows)) if i not in set(te_idx)]
            if rem_te:
                with torch.inference_mode():
                    pt_te_full[rem_te] = F.softmax(r_mod(torch.from_numpy(te_emb[rem_te])), dim=-1).numpy()

        fin_yp = [classes[int(r.argmax())] for r in pt_final]
        fin_top3 = [[classes[int(k)] for k in np.argsort(-r)[:3]] for r in pt_final]
        m_fin = compute_classification_metrics(
            te_gt, fin_yp, classes, [round(float(r.max()), 4) for r in pt_final],
            top3_preds=fin_top3 if task == "product_type" else None,
        )
        eval_summary[task] = {
            "weights": {
                "base": 0.0,
                "res": round(res_alphas[task], 2),
                "wide": round(wide_alphas[task], 2),
                "swiglu": round(swiglu_alphas[task], 2),
                "cond": round(cond_alphas[task], 2),
                "zs": float(wz),
                "crop": crop_weights[task],
                "temp": float(temp_cal),
            },
            "v37": m_fin,
        }
        print(
            f"{task:12s} | T1={m_fin['top1_accuracy']:.4f} MF1={m_fin['macro_f1']:.4f} ECE={m_fin['ece_10bin']:.4f} "
            f"| w={eval_summary[task]['weights']}"
        )

    # Update best_checkpoint.json dataset_version metadata cleanly
    ckpt_meta = json.loads((OUT_DIR / "best_checkpoint.json").read_text(encoding="utf-8"))
    ckpt_meta["dataset_version"] = "ds-20261207-v37"
    (OUT_DIR / "best_checkpoint.json").write_text(json.dumps(ckpt_meta), encoding="utf-8")

    use_mc = any(cw[1] > 0.0 or cw[2] > 0.0 for cw in crop_weights.values())
    torch.save(
        {
            "version": "ds-20261207-v37-prod-ensemble",
            "use_multicrop": use_mc,
            "alphas": res_alphas,
            "wide_alphas": wide_alphas,
            "swiglu_alphas": swiglu_alphas,
            "cond_alphas": cond_alphas,
            "zs_alphas": zs_alphas,
            "zs_temps": zs_temps,
            "crop_weights": crop_weights,
            "temps": temps,
            "heads": res_heads,
            "wide_heads": wide_heads,
            "swiglu_heads": swiglu_heads,
            "cond_heads": cond_heads,
        },
        OUT_DIR / "res_ensemble.pt",
    )
    (OUT_DIR / "v37_eval_summary.json").write_text(json.dumps(eval_summary, indent=2), encoding="utf-8")
    print(f"\nSaved v37_prod_ensemble to {OUT_DIR} in {time.perf_counter() - t0:.1f}s (use_multicrop={use_mc})")


if __name__ == "__main__":
    main()
