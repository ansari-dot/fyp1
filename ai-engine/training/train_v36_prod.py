"""Train v36_prod_ensemble: 5-fold SwiGLU + Product-Conditioned heads + v35 Res/Wide + MultiCrop + Temp calibration."""

from __future__ import annotations

import copy
import json
import random
import re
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
sys.path.insert(0, str(AI_ENGINE_DIR))

from app.clip_analyzer import ClipZeroShotAnalyzer
from app.config import ALL_ATTRIBUTES, CLIP_MODEL_ID, MODELS_DIR
from app.predictor import MlpHead, ResMlpHead, SwiGLUResHead, WideBottleneckHead
from training.eval_baseline import compute_classification_metrics
from training.train_full_heads import extract_clean_label
from training.train_v35_prod import load_all_data

V33_DIR = MODELS_DIR / "finetuned" / "v33_cargo_hybrid"
V35_DIR = MODELS_DIR / "finetuned" / "v35_prod_ensemble"
OUT_DIR = MODELS_DIR / "finetuned" / "v36_prod_ensemble"
CACHE_PATH = AI_ENGINE_DIR / "training" / "cache" / "clip_vit_b32_embeddings.npz"
NEW_CACHE_PATH = AI_ENGINE_DIR / "training" / "cache" / "new_crawled_embeddings.npz"
CROP_CACHE_PATH = AI_ENGINE_DIR / "training" / "cache" / "val_test_multicrop_b32.npz"


_RE_HOOD = re.compile(r"\b(hood|hooded)\b")
_RE_KEEP_JACKET = re.compile(
    r"\b(puffer|quilted|padded|down fill|down jacket|parka|trench|leather|faux leather|suede|fur|faux fur|shearling|denim|bomber|varsity|windbreaker|rain|anorak|blazer|wool|corduroy|sleeveless)\b"
)
_RE_HOODIE_CUE = re.compile(
    r"\b(fleece|sweatshirt|hoodie|athleisure|training|workouts|workout|drawstring|ribbed|piping|contrast stripes|sporty|breathable|cotton blend|zip up|zip through|zipper closure|zip-up|cosy|relaxed edge)\b"
)


def clean_label_v36(row: dict[str, Any], task: str, is_train: bool) -> str | None:
    if is_train:
        cat = row.get("category")
        if task in ("neckline", "sleeve_type") and cat == "bottoms":
            return None
        if task == "color":
            cols = row.get("colors") or []
            return cols[0] if len(cols) == 1 else None
        if task == "product_type":
            pt = row.get("product_type")
            title = (row.get("title") or "").lower()
            if "cargo" in title and pt in ("jeans", "trousers"):
                return "cargo_pants"
            if pt == "jacket" and _RE_HOOD.search(title):
                body = f"{title} {(row.get('description_text') or '').lower()} {(row.get('fabric_text_raw') or '').lower()}".replace("-", " ")
                if not _RE_KEEP_JACKET.search(body) and _RE_HOODIE_CUE.search(body):
                    return "hoodie"
            return pt
    return extract_clean_label(row, task, is_train=is_train)


def _eval_probs(p: np.ndarray, gt: list[str], classes: list[str]) -> dict[str, Any]:
    yp = [classes[int(r.argmax())] for r in p]
    confs = [round(float(r.max()), 4) for r in p]
    return compute_classification_metrics(gt, yp, classes, confs)


def _train_5fold_swiglu(
    x_tr: np.ndarray,
    y_tr: np.ndarray,
    x_va: np.ndarray,
    x_te: np.ndarray,
    x_va_c: np.ndarray,
    x_va_u: np.ndarray,
    x_te_c: np.ndarray,
    x_te_u: np.ndarray,
    classes: list[str],
    cw_pow: float,
    epochs: int = 24,
) -> tuple[list[dict[str, Any]], np.ndarray, np.ndarray, np.ndarray, np.ndarray, np.ndarray, np.ndarray, np.ndarray]:
    rng = np.random.default_rng(42)
    fold_ids = np.zeros(len(x_tr), dtype=np.int64)
    for c_id in range(len(classes)):
        idxs = np.where(y_tr == c_id)[0]
        rng.shuffle(idxs)
        for pos, ix in enumerate(idxs):
            fold_ids[ix] = pos % 5

    n_cls = len(classes)
    oof_p = np.zeros((len(x_tr), n_cls), dtype=np.float64)
    va_p = np.zeros((len(x_va), n_cls), dtype=np.float64)
    te_p = np.zeros((len(x_te), n_cls), dtype=np.float64)
    va_pc = np.zeros_like(va_p)
    va_pu = np.zeros_like(va_p)
    te_pc = np.zeros_like(te_p)
    te_pu = np.zeros_like(te_p)

    x_tr_t = torch.from_numpy(x_tr)
    y_tr_t = torch.from_numpy(y_tr)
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

        torch.manual_seed(100 + fold)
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


def _train_cond_head(
    x_tr_c: np.ndarray,
    y_tr: np.ndarray,
    x_va_c: np.ndarray,
    va_gt: list[str],
    x_te_c: np.ndarray,
    x_va_cc: np.ndarray,
    x_va_cu: np.ndarray,
    x_te_cc: np.ndarray,
    x_te_cu: np.ndarray,
    classes: list[str],
    cw_pow: float,
) -> tuple[dict[str, Any], np.ndarray, np.ndarray, np.ndarray, np.ndarray, np.ndarray, np.ndarray]:
    n_cls = len(classes)
    in_dim = x_tr_c.shape[1]
    cnt = Counter(y_tr.tolist())
    cw = torch.tensor([1.0 / (max(cnt.get(i, 1), 1) ** cw_pow) for i in range(n_cls)], dtype=torch.float32)
    cw = cw / cw.mean()

    torch.manual_seed(77)
    mod = ResMlpHead(in_dim, 384, n_cls, dropout=0.35)
    opt = torch.optim.AdamW(mod.parameters(), lr=2e-3, weight_decay=2e-3)
    sched = torch.optim.lr_scheduler.CosineAnnealingLR(opt, T_max=30)
    best_sc, best_st = -1.0, copy.deepcopy(mod.state_dict())
    xt = torch.from_numpy(x_tr_c)
    yt = torch.from_numpy(y_tr)
    xv = torch.from_numpy(x_va_c)

    for _ in range(30):
        mod.train()
        perm = torch.randperm(len(xt))
        for i in range(0, len(xt), 256):
            idx = perm[i : i + 256]
            opt.zero_grad()
            loss = F.cross_entropy(mod(xt[idx]), yt[idx], weight=cw, label_smoothing=0.05)
            loss.backward()
            opt.step()
        sched.step()
        mod.eval()
        with torch.inference_mode():
            vp = F.softmax(mod(xv), dim=-1).numpy()
        m = _eval_probs(vp, va_gt, classes)
        sc = 0.5 * m["top1_accuracy"] + 0.5 * m["macro_f1"]
        if sc > best_sc:
            best_sc = sc
            best_st = copy.deepcopy(mod.state_dict())

    mod.load_state_dict(best_st)
    mod.eval()
    spec = {"in_dim": in_dim, "hidden_dim": 384, "out_dim": n_cls, "state_dict": best_st}
    with torch.inference_mode():
        return (
            spec,
            F.softmax(mod(xv), dim=-1).numpy(),
            F.softmax(mod(torch.from_numpy(x_te_c)), dim=-1).numpy(),
            F.softmax(mod(torch.from_numpy(x_va_cc)), dim=-1).numpy(),
            F.softmax(mod(torch.from_numpy(x_va_cu)), dim=-1).numpy(),
            F.softmax(mod(torch.from_numpy(x_te_cc)), dim=-1).numpy(),
            F.softmax(mod(torch.from_numpy(x_te_cu)), dim=-1).numpy(),
        )


def _eval_torch_family(mod: torch.nn.Module, *arrs: np.ndarray) -> list[np.ndarray]:
    mod.eval()
    outs = []
    with torch.inference_mode():
        for a in arrs:
            outs.append(F.softmax(mod(torch.from_numpy(a)), dim=-1).numpy())
    return outs


def _fit_temperature(probs: np.ndarray, gt: list[str], classes: list[str]) -> float:
    c2i = {c: i for i, c in enumerate(classes)}
    y_idx = np.array([c2i[g] for g in gt], dtype=np.int64)
    best_t, best_nll = 1.0, float("inf")
    clipped = np.clip(probs, 1e-12, 1.0)
    for t in (0.65, 0.8, 0.9, 1.0, 1.15, 1.3, 1.5, 1.8):
        p = np.power(clipped, 1.0 / t)
        p /= p.sum(axis=1, keepdims=True)
        nll = -float(np.log(np.clip(p[np.arange(len(y_idx)), y_idx], 1e-12, 1.0)).mean())
        if nll < best_nll - 1e-4:
            best_nll, best_t = nll, t
    return best_t


def _apply_temp(probs: np.ndarray, temp: float) -> np.ndarray:
    if abs(temp - 1.0) <= 1e-4:
        return probs
    p = np.power(np.clip(probs, 1e-12, 1.0), 1.0 / max(temp, 0.25))
    return p / p.sum(axis=1, keepdims=True)


def main() -> None:
    t_start = time.perf_counter()
    random.seed(42)
    np.random.seed(42)
    torch.manual_seed(42)

    tr_v32, va_v32, te_v32, new_rows = load_all_data()
    all_tr_rows = tr_v32 + new_rows
    print(f"Loaded dev train={len(all_tr_rows)} (v32={len(tr_v32)} + new={len(new_rows)}), val={len(va_v32)}, test={len(te_v32)}")

    cache = np.load(CACHE_PATH)
    new_emb = np.load(NEW_CACHE_PATH)["emb"]
    all_tr_emb = np.vstack([cache["train_emb"], new_emb]).astype(np.float32)
    va_emb = cache["val_emb"].astype(np.float32)
    te_emb = cache["test_emb"].astype(np.float32)

    crop = np.load(CROP_CACHE_PATH)
    va_c, va_u = crop["va_c"].astype(np.float32), crop["va_u"].astype(np.float32)
    te_c, te_u = crop["te_c"].astype(np.float32), crop["te_u"].astype(np.float32)

    processor = CLIPProcessor.from_pretrained(CLIP_MODEL_ID, local_files_only=True)
    clip_model = CLIPModel.from_pretrained(CLIP_MODEL_ID, local_files_only=True)
    clip_model.eval()
    analyzer = ClipZeroShotAnalyzer(
        clip_model,
        processor,
        "cpu",
        ["black", "white", "grey", "beige", "brown", "red", "maroon", "pink", "orange", "yellow", "green", "olive", "teal", "blue", "navy", "purple", "gold", "silver"],
    )

    v35_bundle = torch.load(V35_DIR / "res_ensemble.pt", map_location="cpu")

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
        "product_type": 0.35,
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

    # Global product_type probability matrices aligned to full train, val, and test rows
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

        tr_idx = [i for i, r in enumerate(all_tr_rows) if clean_label_v36(r, task, True) in c2i]
        tr_y = np.array([c2i[clean_label_v36(all_tr_rows[i], task, True)] for i in tr_idx], dtype=np.int64)
        va_idx = [i for i, r in enumerate(va_v32) if extract_clean_label(r, task, False) in c2i]
        va_gt = [extract_clean_label(va_v32[i], task, False) for i in va_idx]
        te_idx = [i for i, r in enumerate(te_v32) if extract_clean_label(r, task, False) in c2i]
        te_gt = [extract_clean_label(te_v32[i], task, False) for i in te_idx]

        # Collect views across candidate families
        def _stack_base(emb_arr: np.ndarray, indices: list[int]) -> np.ndarray:
            return np.vstack([orig_head.predict_probs(emb_arr[i]) for i in indices])

        b_va, b_vac, b_vau = _stack_base(va_emb, va_idx), _stack_base(va_c, va_idx), _stack_base(va_u, va_idx)
        b_te, b_tec, b_teu = _stack_base(te_emb, te_idx), _stack_base(te_c, te_idx), _stack_base(te_u, te_idx)

        # v35 ResMlp & WideBottleneck if stored
        res_spec = v35_bundle.get("heads", {}).get(task)
        if res_spec is not None:
            r_mod = ResMlpHead(res_spec["in_dim"], res_spec["hidden_dim"], res_spec["out_dim"])
            r_mod.load_state_dict(res_spec["state_dict"])
            r_va, r_vac, r_vau, r_te, r_tec, r_teu = _eval_torch_family(
                r_mod, va_emb[va_idx], va_c[va_idx], va_u[va_idx], te_emb[te_idx], te_c[te_idx], te_u[te_idx]
            )
        else:
            r_va = r_vac = r_vau = r_te = r_tec = r_teu = None

        wide_spec = v35_bundle.get("wide_heads", {}).get(task)
        if wide_spec is not None:
            w_mod = WideBottleneckHead(wide_spec["in_dim"], wide_spec["wide_dim"], wide_spec["bottleneck_dim"], wide_spec["out_dim"])
            w_mod.load_state_dict(wide_spec["state_dict"])
            w_va, w_vac, w_vau, w_te, w_tec, w_teu = _eval_torch_family(
                w_mod, va_emb[va_idx], va_c[va_idx], va_u[va_idx], te_emb[te_idx], te_c[te_idx], te_u[te_idx]
            )
        else:
            w_va = w_vac = w_vau = w_te = w_tec = w_teu = None

        # Train 5-fold SwiGLUResHead on cleaned dev rows
        swi_specs, oof_p, s_va, s_te, s_vac, s_vau, s_tec, s_teu = _train_5fold_swiglu(
            all_tr_emb[tr_idx], tr_y,
            va_emb[va_idx], te_emb[te_idx],
            va_c[va_idx], va_u[va_idx], te_c[te_idx], te_u[te_idx],
            classes, cw_pows[task], epochs=24,
        )

        # Product-conditioned ResMlpHead for attribute tasks using OOF product_type probs on train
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

        # Assemble active candidate families and search simplex weights on VAL (step 0.2)
        fams = [("base", b_va, b_vac, b_vau, b_te, b_tec, b_teu)]
        if r_va is not None:
            fams.append(("res", r_va, r_vac, r_vau, r_te, r_tec, r_teu))
        if w_va is not None:
            fams.append(("wide", w_va, w_vac, w_vau, w_te, w_tec, w_teu))
        fams.append(("swiglu", s_va, s_vac, s_vau, s_te, s_tec, s_teu))
        if c_va is not None:
            fams.append(("cond", c_va, c_vac, c_vau, c_te, c_tec, c_teu))

        best_w_vec = None
        best_sc = -1.0
        n_f = len(fams)

        def _gen_weights(k: int, rem: int, cur: list[int]):
            if k == n_f - 1:
                yield tuple((x / 5.0) for x in (cur + [rem]))
                return
            for val_step in range(rem + 1):
                yield from _gen_weights(k + 1, rem - val_step, cur + [val_step])

        for w_tup in _gen_weights(0, 5, []):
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

        # Multi-crop blend strictly on VAL (require >= +0.002 gain over full view)
        best_crop = (1.0, 0.0, 0.0)
        base_va_sc = best_sc
        best_crop_sc = base_va_sc
        for wc, wu in ((0.2, 0.0), (0.3, 0.0), (0.2, 0.2), (0.25, 0.25), (0.0, 0.2), (0.0, 0.35)):
            wf = round(1.0 - wc - wu, 4)
            cand_v = wf * pv_full + wc * pv_center + wu * pv_upper
            m = _eval_probs(cand_v, va_gt, classes)
            sc = 0.5 * m["top1_accuracy"] + 0.5 * m["macro_f1"]
            if sc > best_crop_sc and (sc - base_va_sc) >= 0.002:
                best_crop_sc = sc
                best_crop = (wf, wc, wu)

        wf, wc, wu = best_crop
        pv_view = wf * pv_full + wc * pv_center + wu * pv_upper
        pt_view = wf * pt_full_t + wc * pt_center_t + wu * pt_upper_t

        # Optional ZS blend strictly on VAL
        best_zs = (0.0, 50.0)
        if task in ("product_type", "pattern", "style"):
            best_zsc = best_crop_sc
            for zt in (35.0, 75.0, 100.0):
                if task == "product_type":
                    zv = np.vstack([analyzer.zero_shot_probs_for_classes(va_emb[i], classes, temp=zt) for i in va_idx])
                else:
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

        # Save selected components
        res_alphas[task] = float(w_map.get("res", 0.0))
        wide_alphas[task] = float(w_map.get("wide", 0.0))
        swiglu_alphas[task] = float(w_map.get("swiglu", 0.0))
        cond_alphas[task] = float(w_map.get("cond", 0.0))
        zs_alphas[task] = float(wz)
        zs_temps[task] = float(zt)
        crop_weights[task] = [float(wf), float(wc), float(wu)]
        temps[task] = float(temp_cal)

        if res_alphas[task] > 0.0 and res_spec is not None:
            res_heads[task] = res_spec
        if wide_alphas[task] > 0.0 and wide_spec is not None:
            wide_heads[task] = wide_spec
        if swiglu_alphas[task] > 0.0:
            swiglu_heads[task] = swi_specs
        if cond_alphas[task] > 0.0 and c_spec is not None:
            cond_heads[task] = c_spec

        # If task is product_type, compute full-row matrices aligned cleanly to all_tr_rows, va_v32, and te_v32
        if task == "product_type":
            pt_oof_full = np.zeros((len(all_tr_rows), len(classes)), dtype=np.float32)
            for pos, orig_i in enumerate(tr_idx):
                pt_oof_full[orig_i] = oof_p[pos]
            rem_tr = [i for i in range(len(all_tr_rows)) if i not in set(tr_idx)]
            if rem_tr:
                pt_oof_full[rem_tr] = _stack_base(all_tr_emb, rem_tr).astype(np.float32)

            pt_va_full = np.zeros((len(va_v32), len(classes)), dtype=np.float32)
            for pos, orig_i in enumerate(va_idx):
                pt_va_full[orig_i] = pv_final[pos]
            rem_va = [i for i in range(len(va_v32)) if i not in set(va_idx)]
            if rem_va:
                pt_va_full[rem_va] = _stack_base(va_emb, rem_va).astype(np.float32)

            pt_te_full = np.zeros((len(te_v32), len(classes)), dtype=np.float32)
            for pos, orig_i in enumerate(te_idx):
                pt_te_full[orig_i] = pt_final[pos]
            rem_te = [i for i in range(len(te_v32)) if i not in set(te_idx)]
            if rem_te:
                pt_te_full[rem_te] = _stack_base(te_emb, rem_te).astype(np.float32)

        fin_yp = [classes[int(r.argmax())] for r in pt_final]
        fin_top3 = [[classes[int(k)] for k in np.argsort(-r)[:3]] for r in pt_final]
        m_fin = compute_classification_metrics(
            te_gt,
            fin_yp,
            classes,
            [round(float(r.max()), 4) for r in pt_final],
            top3_preds=fin_top3 if task == "product_type" else None,
        )
        m_base = _eval_probs(b_te, te_gt, classes)
        eval_summary[task] = {
            "weights": {
                "base": round(float(w_map.get("base", 0.0)), 2),
                "res": round(res_alphas[task], 2),
                "wide": round(wide_alphas[task], 2),
                "swiglu": round(swiglu_alphas[task], 2),
                "cond": round(cond_alphas[task], 2),
                "zs": float(wz),
                "crop": crop_weights[task],
                "temp": float(temp_cal),
            },
            "base": m_base,
            "v36": m_fin,
        }
        print(
            f"{task:12s} | T1={m_fin['top1_accuracy']:.4f} MF1={m_fin['macro_f1']:.4f} ECE={m_fin['ece_10bin']:.4f} "
            f"| w={eval_summary[task]['weights']}"
        )

    use_mc = any(cw[1] > 0.0 or cw[2] > 0.0 for cw in crop_weights.values())
    torch.save(
        {
            "version": "ds-20261206-v36-prod-ensemble",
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
    (OUT_DIR / "v36_eval_summary.json").write_text(json.dumps(eval_summary, indent=2), encoding="utf-8")
    print(f"Saved v36_prod_ensemble to {OUT_DIR} in {time.perf_counter() - t_start:.1f}s (use_multicrop={use_mc})")


if __name__ == "__main__":
    main()
