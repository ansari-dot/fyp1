"""Comprehensive dataset audit for ReWearX ds-20261207-v37."""

from __future__ import annotations

import json
from collections import Counter, defaultdict
from pathlib import Path
from typing import Any

MANIFEST_PATH = Path(__file__).resolve().parents[2] / "rewearx-dataset-crawler" / "data" / "exports" / "ds-20261207-v37" / "manifest.jsonl"
DATA_DIR = Path(__file__).resolve().parents[2] / "rewearx-dataset-crawler" / "data"
OUTPUT_JSON = Path(__file__).resolve().parents[1] / "reports" / "dataset_audit.json"

ATTRIBUTES = [
    "department",
    "gender",
    "colors",
    "pattern",
    "style",
    "fit",
    "occasion",
    "sleeve_type",
    "neckline",
    "length",
    "piece_count",
]


def _hamming_hex(a: str, b: str) -> int:
    return (int(a, 16) ^ int(b, 16)).bit_count()


def run_audit() -> dict[str, Any]:
    rows = [json.loads(line) for line in MANIFEST_PATH.read_text(encoding="utf-8").splitlines() if line.strip()]
    splits: dict[str, list[dict[str, Any]]] = defaultdict(list)
    label_statuses: Counter[str] = Counter()
    missing_files = 0

    for r in rows:
        splits[r["split"]].append(r)
        label_statuses[r.get("label_status", "unknown")] += 1
        if not (DATA_DIR / r["file"]).exists():
            missing_files += 1

    def _ids(split_name: str, key: str) -> set[Any]:
        return {r[key] for r in splits[split_name] if r.get(key) is not None}

    overlap = {
        "image_id": {
            "train_val": len(_ids("train", "image_id") & _ids("val", "image_id")),
            "train_test": len(_ids("train", "image_id") & _ids("scraped_test", "image_id")),
            "val_test": len(_ids("val", "image_id") & _ids("scraped_test", "image_id")),
        },
        "product_id": {
            "train_val": len(_ids("train", "product_id") & _ids("val", "product_id")),
            "train_test": len(_ids("train", "product_id") & _ids("scraped_test", "product_id")),
            "val_test": len(_ids("val", "product_id") & _ids("scraped_test", "product_id")),
        },
        "sha256": {
            "train_val": len(_ids("train", "sha256") & _ids("val", "sha256")),
            "train_test": len(_ids("train", "sha256") & _ids("scraped_test", "sha256")),
            "val_test": len(_ids("val", "sha256") & _ids("scraped_test", "sha256")),
        },
    }

    # Exact dhash overlap across splits
    overlap["dhash_exact"] = {
        "train_val": len(_ids("train", "dhash") & _ids("val", "dhash")),
        "train_test": len(_ids("train", "dhash") & _ids("scraped_test", "dhash")),
        "val_test": len(_ids("val", "dhash") & _ids("scraped_test", "dhash")),
    }

    # Per-attribute & product_type distribution across splits
    def _extract_attr(r: dict[str, Any], attr: str) -> str | None:
        if attr == "gender":
            d = r.get("department")
            return d if d in ("men", "women") else None
        if attr == "colors":
            cols = r.get("colors") or []
            return cols[0] if len(cols) > 0 else None
        val = r.get(attr)
        return str(val) if val is not None else None

    dist: dict[str, dict[str, dict[str, int]]] = {}
    for field in ["product_type"] + ATTRIBUTES:
        dist[field] = {}
        for sp in ("train", "val", "scraped_test"):
            c: Counter[str] = Counter()
            for r in splits[sp]:
                v = r.get("product_type") if field == "product_type" else _extract_attr(r, field)
                if v is not None:
                    c[v] += 1
            dist[field][sp] = dict(sorted(c.items(), key=lambda x: -x[1]))

    summary = {
        "dataset_version": "ds-20261207-v37",
        "total_rows": len(rows),
        "missing_files": missing_files,
        "split_counts": {k: len(v) for k, v in splits.items()},
        "label_statuses": dict(label_statuses),
        "split_overlap": overlap,
        "distributions": dist,
    }
    OUTPUT_JSON.parent.mkdir(parents=True, exist_ok=True)
    OUTPUT_JSON.write_text(json.dumps(summary, indent=2), encoding="utf-8")
    return summary


if __name__ == "__main__":
    res = run_audit()
    print("Total:", res["total_rows"], "Missing files:", res["missing_files"])
    print("Splits:", res["split_counts"])
    print("Label statuses:", res["label_statuses"])
    print("Overlaps:", res["split_overlap"])
    for k, v in res["distributions"].items():
        tr_tot = sum(v["train"].values())
        va_tot = sum(v["val"].values())
        te_tot = sum(v["scraped_test"].values())
        print(f"  {k:14s} -> train={tr_tot:5d}, val={va_tot:4d}, test={te_tot:4d}, classes(train)={len(v['train'])}")
