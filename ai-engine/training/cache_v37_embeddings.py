"""Stream-encode and cache CLIP ViT-B/32 embeddings for ds-20261207-v37 + dupatta/trousers close-up augs."""

from __future__ import annotations

import json
import sys
import time
from pathlib import Path
from typing import Any, Callable

import numpy as np
import torch
from PIL import Image, ImageFile, ImageOps
from transformers import CLIPModel, CLIPProcessor

ImageFile.LOAD_TRUNCATED_IMAGES = True

AI_ENGINE_DIR = Path(__file__).resolve().parents[1]
WORKSPACE_DIR = AI_ENGINE_DIR.parent
DATA_DIR = WORKSPACE_DIR / "rewearx-dataset-crawler" / "data"
EXPORTS_DIR = DATA_DIR / "exports"
sys.path.insert(0, str(AI_ENGINE_DIR))

from app.config import CLIP_MODEL_ID

V32_MANIFEST = EXPORTS_DIR / "ds-20261203-v32" / "manifest.jsonl"
V37_MANIFEST = EXPORTS_DIR / "ds-20261207-v37" / "manifest.jsonl"
V32_CACHE = AI_ENGINE_DIR / "training" / "cache" / "clip_vit_b32_embeddings.npz"
NEW_CACHE = AI_ENGINE_DIR / "training" / "cache" / "new_crawled_embeddings.npz"
MC_CACHE = AI_ENGINE_DIR / "training" / "cache" / "val_test_multicrop_b32.npz"
OUT_CACHE = AI_ENGINE_DIR / "training" / "cache" / "v37_extras_and_augs.npz"


def _load_existing_embedding_maps() -> tuple[dict[str, np.ndarray], dict[str, np.ndarray], dict[str, np.ndarray]]:
    v32 = [json.loads(l) for l in V32_MANIFEST.read_text(encoding="utf-8").splitlines() if l.strip()]
    v32_tr = [r for r in v32 if r["split"] == "train"]
    v32_va = [r for r in v32 if r["split"] == "val"]
    v32_te = [r for r in v32 if r["split"] == "scraped_test"]

    c = np.load(V32_CACHE)
    mc = np.load(MC_CACHE)

    full_map: dict[str, np.ndarray] = {}
    center_map: dict[str, np.ndarray] = {}
    upper_map: dict[str, np.ndarray] = {}

    for i, r in enumerate(v32_tr):
        full_map[r["image_id"]] = c["train_emb"][i].astype(np.float32)
    for i, r in enumerate(v32_va):
        iid = r["image_id"]
        full_map[iid] = c["val_emb"][i].astype(np.float32)
        center_map[iid] = mc["va_c"][i].astype(np.float32)
        upper_map[iid] = mc["va_u"][i].astype(np.float32)
    for i, r in enumerate(v32_te):
        iid = r["image_id"]
        full_map[iid] = c["test_emb"][i].astype(np.float32)
        center_map[iid] = mc["te_c"][i].astype(np.float32)
        upper_map[iid] = mc["te_u"][i].astype(np.float32)

    v32_ids = {r["image_id"] for r in v32}
    test_pids = {r["product_id"] for r in v32_te}
    test_shas = {r["sha256"] for r in v32_te}
    new_by_id: dict[str, dict] = {}
    for exp in ("ds-20261205-v1", "ds-20261205-v2", "ds-20261205-v3"):
        p = EXPORTS_DIR / exp / "manifest.jsonl"
        if not p.exists():
            continue
        for line in p.read_text(encoding="utf-8").splitlines():
            if not line.strip():
                continue
            r = json.loads(line)
            if r["image_id"] in v32_ids or r["split"] == "scraped_test":
                continue
            if r["product_id"] in test_pids or r["sha256"] in test_shas:
                continue
            new_by_id[r["image_id"]] = r
    new_emb = np.load(NEW_CACHE)["emb"]
    for i, r in enumerate(new_by_id.values()):
        full_map[r["image_id"]] = new_emb[i].astype(np.float32)

    return full_map, center_map, upper_map


def _encode_stream(
    items: list[tuple[dict[str, Any], Callable[[Image.Image], Image.Image]]],
    processor: CLIPProcessor,
    model: CLIPModel,
    label: str,
) -> tuple[list[dict[str, Any]], np.ndarray]:
    """Open, transform, and encode in small streaming chunks to keep RAM tiny."""
    if not items:
        return [], np.zeros((0, 512), dtype=np.float32)
    kept_meta: list[dict[str, Any]] = []
    embs: list[np.ndarray] = []
    bs = 32
    t_s = time.perf_counter()
    for start in range(0, len(items), bs):
        batch_imgs: list[Image.Image] = []
        batch_meta: list[dict[str, Any]] = []
        for meta, tx_fn in items[start : start + bs]:
            try:
                with Image.open(DATA_DIR / meta["file"]) as raw_im:
                    im = ImageOps.exif_transpose(raw_im).convert("RGB")
                batch_imgs.append(tx_fn(im))
                batch_meta.append(meta)
            except Exception as exc:
                print(f"  WARN skipping corrupt image {meta.get('image_id')} ({meta.get('file')}): {exc}", flush=True)
        if not batch_imgs:
            continue
        inp = processor(images=batch_imgs, return_tensors="pt")
        with torch.inference_mode():
            f = model.get_image_features(**inp)
            if not isinstance(f, torch.Tensor):
                f = getattr(f, "pooler_output", f[0])
            f = f / f.norm(dim=-1, keepdim=True)
        embs.append(f.cpu().numpy().astype(np.float32))
        kept_meta.extend(batch_meta)
        batch_imgs.clear()
        done = min(start + bs, len(items))
        if done % 320 == 0 or done == len(items):
            print(f"  [{label}] {done}/{len(items)} ({time.perf_counter() - t_s:.1f}s)", flush=True)
    return kept_meta, (np.vstack(embs) if embs else np.zeros((0, 512), dtype=np.float32))


def main() -> None:
    t0 = time.perf_counter()
    v37_rows = [json.loads(l) for l in V37_MANIFEST.read_text(encoding="utf-8").splitlines() if l.strip()]
    full_map, center_map, upper_map = _load_existing_embedding_maps()

    processor = CLIPProcessor.from_pretrained(CLIP_MODEL_ID, local_files_only=True)
    clip_model = CLIPModel.from_pretrained(CLIP_MODEL_ID, local_files_only=True)
    clip_model.eval()

    # Encode all missing val/test rows + targeted uncached train classes
    # (Skip already huge >1k-sample classes like shalwar_kameez extra men's, jeans, t_shirt, joggers, abaya)
    target_train_classes = {
        "dupatta", "trousers", "hoodie", "cargo_pants", "saree",
        "kurti", "kurta", "tunic", "skirt", "formal_pants",
        "lehenga", "cardigan", "coat", "sweatshirt", "traditional_waistcoat",
    }

    extra_full_items: list[tuple[dict[str, Any], Callable[[Image.Image], Image.Image]]] = []
    extra_mc_rows: list[dict[str, Any]] = []
    ident = lambda im: im

    for r in v37_rows:
        iid = r["image_id"]
        if r["split"] in ("val", "scraped_test"):
            if iid not in full_map:
                extra_full_items.append((r, ident))
            if iid not in center_map or iid not in upper_map:
                extra_mc_rows.append(r)
        elif iid not in full_map and r["product_type"] in target_train_classes:
            extra_full_items.append((r, ident))

    print(f"Streaming {len(extra_full_items)} uncached full images and {len(extra_mc_rows)} val/test multicrops...", flush=True)
    kept_full, extra_full_embs = _encode_stream(extra_full_items, processor, clip_model, "extra_full")

    def _crop_center(im: Image.Image) -> Image.Image:
        w, h = im.size
        return im.crop((int(w * 0.175), int(h * 0.175), int(w * 0.825), int(h * 0.825)))

    def _crop_upper(im: Image.Image) -> Image.Image:
        w, h = im.size
        return im.crop((int(w * 0.175), int(h * 0.05), int(w * 0.825), int(h * 0.58)))

    def _crop_dup_center(im: Image.Image) -> Image.Image:
        w, h = im.size
        return im.crop((int(w * 0.16), int(h * 0.16), int(w * 0.84), int(h * 0.84)))

    def _crop_dup_lower(im: Image.Image) -> Image.Image:
        w, h = im.size
        return im.crop((int(w * 0.14), int(h * 0.42), int(w * 0.86), int(h * 0.98)))

    kept_mcc, mc_center_embs = _encode_stream([(r, _crop_center) for r in extra_mc_rows], processor, clip_model, "mc_center")
    kept_mcu, mc_upper_embs = _encode_stream([(r, _crop_upper) for r in extra_mc_rows], processor, clip_model, "mc_upper")
    # Align to min intersection if any corrupt
    valid_mc = min(len(kept_mcc), len(kept_mcu))

    # Multi-view augmentations strictly for train dupatta & real trousers/cargo_pants
    aug_items: list[tuple[dict[str, Any], Callable[[Image.Image], Image.Image]]] = []
    for r in v37_rows:
        if r["split"] != "train":
            continue
        if r["product_type"] == "dupatta":
            aug_items.append(({**r, "_aug": "center"}, _crop_dup_center))
            aug_items.append(({**r, "_aug": "lower"}, _crop_dup_lower))
            aug_items.append(({**r, "_aug": "flip"}, ImageOps.mirror))
        elif r["product_type"] in ("trousers", "cargo_pants"):
            aug_items.append(({**r, "_aug": "flip"}, ImageOps.mirror))

    print(f"Streaming {len(aug_items)} train crop/flip augmentations (dupatta/trousers/cargo_pants)...", flush=True)
    kept_aug, aug_embs = _encode_stream(aug_items, processor, clip_model, "aug")

    OUT_CACHE.parent.mkdir(parents=True, exist_ok=True)
    np.savez_compressed(
        OUT_CACHE,
        extra_full_ids=np.array([r["image_id"] for r in kept_full]),
        extra_full_emb=extra_full_embs,
        extra_mc_ids=np.array([r["image_id"] for r in kept_mcc[:valid_mc]]),
        extra_mc_center=mc_center_embs[:valid_mc],
        extra_mc_upper=mc_upper_embs[:valid_mc],
        aug_ids=np.array([r["image_id"] for r in kept_aug]),
        aug_pts=np.array([r["product_type"] for r in kept_aug]),
        aug_tags=np.array([r["_aug"] for r in kept_aug]),
        aug_emb=aug_embs,
    )
    print(f"Saved {OUT_CACHE} in {time.perf_counter() - t0:.1f}s", flush=True)


if __name__ == "__main__":
    main()
