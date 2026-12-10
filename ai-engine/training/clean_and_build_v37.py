"""Clean mislabeled dataset folders, create leak-free ds-20261207-v37 export, and sync audit_dataset.py."""

from __future__ import annotations

import argparse
import hashlib
import json
import re
import shutil
import sys
from collections import Counter, defaultdict
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import numpy as np
import torch
from PIL import Image
from transformers import CLIPModel, CLIPProcessor

AI_ENGINE_DIR = Path(__file__).resolve().parents[1]
WORKSPACE_DIR = AI_ENGINE_DIR.parent
DATA_DIR = WORKSPACE_DIR / "rewearx-dataset-crawler" / "data"
EXPORTS_DIR = DATA_DIR / "exports"
sys.path.insert(0, str(AI_ENGINE_DIR))

from app.config import CLIP_MODEL_ID, TAXONOMY_PATH

CACHE_PATH = AI_ENGINE_DIR / "training" / "cache" / "clip_vit_b32_embeddings.npz"
NEW_CACHE_PATH = AI_ENGINE_DIR / "training" / "cache" / "new_crawled_embeddings.npz"
DUPATTA_SCORE_CACHE = AI_ENGINE_DIR / "training" / "cache" / "dupatta_standalone_scores_v37.json"

_RE_HOOD = re.compile(r"\b(hood|hooded)\b")
_RE_KEEP_JACKET = re.compile(
    r"\b(puffer|quilted|padded|down fill|down jacket|parka|trench|leather|faux leather|suede|fur|faux fur|shearling|denim|bomber|varsity|windbreaker|rain|anorak|blazer|wool|corduroy|sleeveless)\b"
)
_RE_HOODIE_CUE = re.compile(
    r"\b(fleece|sweatshirt|hoodie|athleisure|training|workouts|workout|drawstring|ribbed|piping|contrast stripes|sporty|breathable|cotton blend|zip up|zip through|zipper closure|zip-up|cosy|relaxed edge)\b"
)

AJ_PESHWAS_PIDS = {
    5238, 5239, 5240, 5244, 5245, 5246, 5247, 5250,
    5179, 5182, 5183, 5188, 5190, 5195, 5196, 5197, 5198, 5199, 5200,
}
AJ_SUIT_PIDS = {5243, 5248, 5249, 5187}


def _load_source_rows() -> tuple[dict[str, dict[str, Any]], set[Any], set[str], set[Any], set[str], set[Any]]:
    """Merge v32, v33, and ds-20261205-v1..v3 without losing v32 held-out boundary info."""
    by_id: dict[str, dict[str, Any]] = {}
    v32_rows = [
        json.loads(l)
        for l in (EXPORTS_DIR / "ds-20261203-v32" / "manifest.jsonl").read_text(encoding="utf-8").splitlines()
        if l.strip()
    ]
    v32_test_pids = {r["product_id"] for r in v32_rows if r["split"] == "scraped_test"}
    v32_test_shas = {r["sha256"] for r in v32_rows if r["split"] == "scraped_test"}
    v32_val_pids = {r["product_id"] for r in v32_rows if r["split"] == "val"}
    v32_val_shas = {r["sha256"] for r in v32_rows if r["split"] == "val"}
    v32_train_pids = {r["product_id"] for r in v32_rows if r["split"] == "train"}

    for exp in ("ds-20261203-v32", "ds-20261203-v33", "ds-20261205-v1", "ds-20261205-v2", "ds-20261205-v3"):
        p = EXPORTS_DIR / exp / "manifest.jsonl"
        if not p.exists():
            continue
        for line in p.read_text(encoding="utf-8").splitlines():
            if not line.strip():
                continue
            r = json.loads(line)
            # Prefer earlier accepted file paths if file actually exists, otherwise newest record
            prev = by_id.get(r["image_id"])
            if prev is None or (DATA_DIR / r["file"]).exists():
                by_id[r["image_id"]] = r

    return by_id, v32_test_pids, v32_test_shas, v32_val_pids, v32_val_shas, v32_train_pids


def _compute_dupatta_margins(rows: list[dict[str, Any]]) -> dict[str, float]:
    """Compute CLIP zero-shot standalone-dupatta margin for itokri/baroque/nishatlinen dupatta images."""
    if DUPATTA_SCORE_CACHE.exists():
        cached = json.loads(DUPATTA_SCORE_CACHE.read_text(encoding="utf-8"))
        if all(r["image_id"] in cached for r in rows):
            return cached

    processor = CLIPProcessor.from_pretrained(CLIP_MODEL_ID, local_files_only=True)
    clip_model = CLIPModel.from_pretrained(CLIP_MODEL_ID, local_files_only=True)
    clip_model.eval()

    prompts = [
        "a close-up detail photo of scarf or dupatta textile fabric border with tassels without a person wearing a suit",
        "a folded or hanging standalone dupatta scarf on plain background",
        "a patterned dupatta draped on a headless dress form mannequin wearing a plain white inner shift",
        "a woman model wearing a full-body shalwar kameez, kurti outfit, or velvet anarkali gown with a scarf",
    ]
    inp = processor(text=prompts, return_tensors="pt", padding=True, truncation=True)
    with torch.inference_mode():
        tf = clip_model.get_text_features(**inp)
        if not isinstance(tf, torch.Tensor):
            tf = getattr(tf, "pooler_output", tf[0])
        tf = (tf / tf.norm(dim=-1, keepdim=True)).cpu().numpy()

    scores: dict[str, float] = {}
    if DUPATTA_SCORE_CACHE.exists():
        scores = json.loads(DUPATTA_SCORE_CACHE.read_text(encoding="utf-8"))

    pending = [r for r in rows if r["image_id"] not in scores]
    for i in range(0, len(pending), 32):
        batch = pending[i : i + 32]
        imgs = [Image.open(DATA_DIR / r["file"]).convert("RGB") for r in batch]
        iin = processor(images=imgs, return_tensors="pt")
        with torch.inference_mode():
            imf = clip_model.get_image_features(**iin)
            if not isinstance(imf, torch.Tensor):
                imf = getattr(imf, "pooler_output", imf[0])
            imf = (imf / imf.norm(dim=-1, keepdim=True)).cpu().numpy()
        sims = imf @ tf.T
        for j, r in enumerate(batch):
            margin = float(np.max(sims[j, :3]) - sims[j, 3])
            scores[r["image_id"]] = round(margin, 5)

    DUPATTA_SCORE_CACHE.parent.mkdir(parents=True, exist_ok=True)
    DUPATTA_SCORE_CACHE.write_text(json.dumps(scores, indent=2), encoding="utf-8")
    return scores


def _clean_product_type(row: dict[str, Any], dup_scores: dict[str, float]) -> tuple[str | None, str | None]:
    """Return (clean_product_type, rejection_reason). rejection_reason != None means exclude from accepted."""
    pt = row["product_type"]
    site = row.get("source_site")
    pid = row.get("product_id")
    t = (row.get("title") or "").lower()
    d = (row.get("description_text") or "").lower()
    fab = (row.get("fabric_text_raw") or "").lower()

    # 1. Cargo pants inside jeans/trousers -> cargo_pants
    if "cargo" in t and pt in ("jeans", "trousers"):
        return "cargo_pants", None

    # 2. Fleece/athleisure hooded zip-up jackets -> hoodie
    if pt == "jacket" and _RE_HOOD.search(t):
        body = f"{t} {d} {fab}".replace("-", " ")
        if not _RE_KEEP_JACKET.search(body) and _RE_HOODIE_CUE.search(body):
            return "hoodie", None

    # 3. Bonanza Satrangi 1pc/2pc/3pc suits mistakenly filed under trousers -> shalwar_kameez
    if pt == "trousers" and site == "bonanzasatrangi":
        if row.get("piece_count") in ("2", "3", 2, 3) or any(
            w in f"{t} {d}" for w in ("2 piece", "3 piece", "1 piece", "suit", "shirt:")
        ):
            return "shalwar_kameez", None

    # 4. Dupatta cleanup: suits -> shalwar_kameez; full-outfit model shoots -> rejected/non_standalone_dupatta
    if pt == "dupatta":
        if site in ("alkaram", "beechtree"):
            return "shalwar_kameez", None
        if site == "bonanzasatrangi":
            if row.get("piece_count") in ("2", "3", 2, 3) or "2 piece" in t or "3 piece" in t or "suit" in d:
                return "shalwar_kameez", None
            return None, "non_standalone_dupatta"
        if site == "nishatlinen":
            return None, "non_standalone_dupatta"
        if site == "junaidjamshed":
            return "dupatta", None
        if site == "baroque":
            margin = dup_scores.get(row["image_id"], -1.0)
            return ("dupatta", None) if margin >= 0.0 else (None, "non_standalone_dupatta")
        if site == "itokri":
            margin = dup_scores.get(row["image_id"], 1.0)
            return ("dupatta", None) if margin > -0.005 else (None, "non_standalone_dupatta")
        return "dupatta", None

    # 5. Asim Jofa non-sarees in saree & non-lehengas in lehenga
    if pt == "saree" and site == "asimjofa":
        if pid in AJ_PESHWAS_PIDS or "peshwas" in d or "princess-cut" in d:
            return "anarkali", None
        if pid in AJ_SUIT_PIDS:
            return "shalwar_kameez", None
    if pt == "lehenga" and site == "asimjofa":
        if pid in AJ_PESHWAS_PIDS or "peshwas" in d:
            return "anarkali", None
        if pid in AJ_SUIT_PIDS or "long shirt" in d:
            return "shalwar_kameez", None

    # 6. Libas explicit single kurta vs kurti swap
    if pt == "kurta" and site == "libas" and "kurti" in t and "kurta" not in t:
        return "kurti", None
    if pt == "kurti" and site == "libas" and re.search(r"\bkurta\b", t) and "kurti" not in t:
        return "kurta", None

    return pt, None


def _resolve_existing_file(row: dict[str, Any]) -> Path | None:
    p = DATA_DIR / row["file"]
    if p.exists():
        return p
    # Fallback search by image_id filename in accepted/ or rejected/
    name = Path(row["file"]).name
    for hit in (DATA_DIR / "accepted").rglob(name):
        return hit
    for hit in (DATA_DIR / "rejected").rglob(name):
        return hit
    return None


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--apply", action="store_true", help="Move files on disk and write ds-20261207-v37")
    args = parser.parse_args()

    tax = json.loads(TAXONOMY_PATH.read_text(encoding="utf-8"))
    type_to_cat = {t["code"]: t["category"] for t in tax.get("types", [])}

    by_id, v32_test_pids, v32_test_shas, v32_val_pids, v32_val_shas, v32_train_pids = _load_source_rows()
    all_rows = list(by_id.values())

    dup_cand = [r for r in all_rows if r["product_type"] == "dupatta" and r.get("source_site") in ("itokri", "baroque", "nishatlinen")]
    print(f"Scoring {len(dup_cand)} dupatta candidates for standalone vs full-outfit separation...")
    dup_scores = _compute_dupatta_margins(dup_cand)

    # First pass: classify & resolve physical source paths
    kept: list[dict[str, Any]] = []
    rejected: list[dict[str, Any]] = []
    moves_preview: Counter[tuple[str, str]] = Counter()
    missing_src = 0

    for r in sorted(all_rows, key=lambda x: x["image_id"]):
        src = _resolve_existing_file(r)
        if src is None:
            missing_src += 1
            continue
        new_pt, rej_reason = _clean_product_type(r, dup_scores)
        if rej_reason is not None:
            rejected.append({**r, "_src": src, "_rej_reason": rej_reason})
            moves_preview[(r["product_type"], f"REJECT:{rej_reason}")] += 1
            continue
        new_cat = type_to_cat.get(new_pt, r["category"])
        old_pt = r["product_type"]
        if new_pt != old_pt:
            moves_preview[(old_pt, new_pt)] += 1
        rec = copy_row = dict(r)
        rec["product_type"] = new_pt
        rec["category"] = new_cat
        rec["dataset_version"] = "ds-20261207-v37"
        rec["_src"] = src
        kept.append(rec)

    print(f"Missing src files: {missing_src}, Kept clean rows: {len(kept)}, Rejected non-standalone: {len(rejected)}")
    print("Changes summary:")
    for (o, n), c in sorted(moves_preview.items(), key=lambda x: -x[1]):
        print(f"  {o:18s} -> {n:28s}: {c}")

    # Assign strict product/sha-disjoint splits
    # Protect EVERY existing v32 val & test product/sha, and carve out clean val/test for new v33-only trousers & hoodies
    val_shas = set(v32_val_shas)
    test_shas = set(v32_test_shas)

    # Select brand-new non-v32_train product_ids for trousers & hoodie val/test eval coverage
    new_trouser_pids = sorted({
        r["product_id"] for r in kept
        if r["product_type"] == "trousers" and r["product_id"] not in v32_train_pids
        and r["product_id"] not in v32_val_pids and r["product_id"] not in v32_test_pids
        and r["sha256"] not in val_shas and r["sha256"] not in test_shas
    })
    new_hoodie_pids = sorted({
        r["product_id"] for r in kept
        if r["product_type"] == "hoodie" and r["product_id"] not in v32_train_pids
        and r["product_id"] not in v32_val_pids and r["product_id"] not in v32_test_pids
        and r["sha256"] not in val_shas and r["sha256"] not in test_shas
    })
    new_cargo_pids = sorted({
        r["product_id"] for r in kept
        if r["product_type"] == "cargo_pants" and r["product_id"] not in v32_train_pids
        and r["product_id"] not in v32_val_pids and r["product_id"] not in v32_test_pids
        and r["sha256"] not in val_shas and r["sha256"] not in test_shas
    })

    extra_val_pids: set[Any] = set()
    extra_test_pids: set[Any] = set()
    for idx, pid in enumerate(new_trouser_pids):
        if idx % 2 == 0:
            extra_val_pids.add(pid)
        else:
            extra_test_pids.add(pid)
    # Use ~24 of the 32 brand-new hoodie pids for balanced val/test (12 val + 12 test)
    for idx, pid in enumerate(new_hoodie_pids[:24]):
        if idx % 2 == 0:
            extra_val_pids.add(pid)
        else:
            extra_test_pids.add(pid)
    # Hold out 4 brand-new cargo_pants pids (2 val + 2 test) from ds-20261205
    for idx, pid in enumerate(new_cargo_pids[:4]):
        if idx % 2 == 0:
            extra_val_pids.add(pid)
        else:
            extra_test_pids.add(pid)

    # Track SHA assignment per split to prevent cross-split SHA duplicates (excluding them deterministically)
    pid_to_split: dict[Any, str] = {}
    for r in kept:
        pid = r["product_id"]
        sha = r["sha256"]
        if pid in v32_test_pids or pid in extra_test_pids or sha in test_shas:
            pid_to_split[pid] = "scraped_test"
        elif pid in v32_val_pids or pid in extra_val_pids or sha in val_shas:
            if pid_to_split.get(pid) != "scraped_test":
                pid_to_split[pid] = "val"

    final_kept: list[dict[str, Any]] = []
    seen_shas_by_split: dict[str, set[str]] = defaultdict(set)
    seen_dhash_by_split: dict[str, set[str]] = defaultdict(set)
    # First assign split to every row
    for r in kept:
        pid = r["product_id"]
        sp = pid_to_split.get(pid, "train")
        r["split"] = sp
        seen_shas_by_split[sp].add(r["sha256"])
        if r.get("dhash"):
            seen_dhash_by_split[sp].add(r["dhash"])

    # Drop any cross-split sha or exact dhash duplicate rows prioritizing scraped_test > val > train
    dropped_leak = 0
    for r in kept:
        sp = r["split"]
        sha = r["sha256"]
        dh = r.get("dhash")
        if sp == "train" and (
            sha in seen_shas_by_split["scraped_test"]
            or sha in seen_shas_by_split["val"]
            or (dh and (dh in seen_dhash_by_split["scraped_test"] or dh in seen_dhash_by_split["val"]))
        ):
            dropped_leak += 1
            rejected.append({**r, "_rej_reason": "cross_split_sha_dedupe"})
            continue
        if sp == "val" and (sha in seen_shas_by_split["scraped_test"] or (dh and dh in seen_dhash_by_split["scraped_test"])):
            dropped_leak += 1
            rejected.append({**r, "_rej_reason": "cross_split_sha_dedupe"})
            continue
        final_kept.append(r)

    print(f"Final clean kept={len(final_kept)} (dropped_leak={dropped_leak})")
    for pt in ("dupatta", "shalwar_kameez", "trousers", "saree", "anarkali", "kurta", "kurti", "hoodie", "jacket", "cargo_pants", "lehenga"):
        sc = Counter(r["split"] for r in final_kept if r["product_type"] == pt)
        print(f"  {pt:16s}: {dict(sc)}")

    if not args.apply:
        print("\nDry run complete. Pass --apply to move files, clean folders, and export ds-20261207-v37.")
        return

    # Execute physical file moves and manifest generation
    moved = 0
    for r in rejected:
        src: Path = r["_src"]
        dst = DATA_DIR / "rejected" / r["_rej_reason"] / src.name
        dst.parent.mkdir(parents=True, exist_ok=True)
        if src.resolve() != dst.resolve() and src.exists():
            if dst.exists():
                src.unlink()
            else:
                shutil.move(str(src), str(dst))
            moved += 1

    manifest_lines = []
    counts = {"total": 0, "by_type": Counter(), "by_site": Counter(), "by_split": Counter()}
    for r in final_kept:
        src: Path = r.pop("_src")
        ext = src.suffix or ".jpg"
        rel_new = f"accepted/{r['category']}/{r['product_type']}/{r['image_id']}{ext}"
        dst = DATA_DIR / rel_new
        dst.parent.mkdir(parents=True, exist_ok=True)
        if src.resolve() != dst.resolve() and src.exists():
            if dst.exists():
                src.unlink()
            else:
                shutil.move(str(src), str(dst))
            moved += 1
        r["file"] = rel_new
        manifest_lines.append(json.dumps(r, ensure_ascii=False))
        counts["total"] += 1
        counts["by_type"][r["product_type"]] += 1
        counts["by_site"][r["source_site"]] += 1
        counts["by_split"][r["split"]] += 1

    # Remove empty dirs left behind in accepted/ (e.g. windbreaker if empty)
    for d in sorted((DATA_DIR / "accepted").rglob("*"), reverse=True):
        if d.is_dir():
            try:
                d.rmdir()
            except OSError:
                pass

    out_dir = EXPORTS_DIR / "ds-20261207-v37"
    out_dir.mkdir(parents=True, exist_ok=True)
    (out_dir / "manifest.jsonl").write_text("\n".join(manifest_lines) + "\n", encoding="utf-8")
    card = {
        "dataset_version": "ds-20261207-v37",
        "created_at": datetime.now(timezone.utc).isoformat(),
        "taxonomy_version": tax.get("taxonomy_version", "2026-01"),
        "counts": {
            "total": counts["total"],
            "by_type": dict(counts["by_type"]),
            "by_site": dict(counts["by_site"]),
            "by_split": dict(counts["by_split"]),
        },
        "cleanup_summary": {f"{o}->{n}": int(c) for (o, n), c in moves_preview.items()},
    }
    (out_dir / "dataset_card.json").write_text(json.dumps(card, indent=2), encoding="utf-8")
    print(f"\nAPPLIED: moved/quarantined {moved} files, wrote {len(manifest_lines)} rows to {out_dir / 'manifest.jsonl'}")


if __name__ == "__main__":
    main()
