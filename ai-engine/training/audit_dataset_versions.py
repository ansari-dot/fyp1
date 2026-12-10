"""Read-only integrity audit for versioned ReWearX dataset exports."""

from __future__ import annotations

import argparse
import csv
import hashlib
import json
import re
import sys
from collections import Counter, defaultdict
from datetime import datetime, timezone
from pathlib import Path
from typing import Any


AI_ENGINE_DIR = Path(__file__).resolve().parents[1]
WORKSPACE_DIR = AI_ENGINE_DIR.parent
DEFAULT_DATA_DIR = WORKSPACE_DIR / "rewearx-dataset-crawler" / "data"
DEFAULT_EXPORTS_DIR = DEFAULT_DATA_DIR / "exports"
DEFAULT_SOURCE_REGISTER = AI_ENGINE_DIR / "reports" / "source_clearance_register.csv"
DEFAULT_NEAR_DHASH_DISTANCE = 6
SPLITS = ("train", "val", "scraped_test")
ATTRIBUTES = (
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
)


class AuditInputError(ValueError):
    """Raised when an audit input cannot be parsed safely."""


def sha256_file(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as stream:
        for block in iter(lambda: stream.read(1024 * 1024), b""):
            digest.update(block)
    return digest.hexdigest()


def hamming_distance(left: str, right: str) -> int | None:
    if not isinstance(left, str) or not isinstance(right, str):
        return None
    if len(left) != 16 or len(right) != 16:
        return None
    try:
        return (int(left, 16) ^ int(right, 16)).bit_count()
    except ValueError:
        return None


class _BKNode:
    def __init__(self, value: int, row: dict[str, Any]) -> None:
        self.value = value
        self.rows = [row]
        self.children: dict[int, _BKNode] = {}


class _BKTree:
    def __init__(self) -> None:
        self.root: _BKNode | None = None

    def add(self, value: int, row: dict[str, Any]) -> None:
        if self.root is None:
            self.root = _BKNode(value, row)
            return
        node = self.root
        while True:
            distance = (value ^ node.value).bit_count()
            if distance == 0:
                node.rows.append(row)
                return
            child = node.children.get(distance)
            if child is None:
                node.children[distance] = _BKNode(value, row)
                return
            node = child

    def search(self, value: int, radius: int) -> list[tuple[int, dict[str, Any]]]:
        matches: list[tuple[int, dict[str, Any]]] = []
        if self.root is None:
            return matches
        pending = [self.root]
        while pending:
            node = pending.pop()
            distance = (value ^ node.value).bit_count()
            if distance <= radius:
                matches.extend((distance, row) for row in node.rows)
            low = distance - radius
            high = distance + radius
            pending.extend(
                child
                for edge_distance, child in node.children.items()
                if low <= edge_distance <= high
            )
        return matches


def _read_jsonl(path: Path) -> tuple[list[dict[str, Any]], list[dict[str, Any]]]:
    rows: list[dict[str, Any]] = []
    issues: list[dict[str, Any]] = []
    with path.open("r", encoding="utf-8") as stream:
        for line_number, line in enumerate(stream, start=1):
            if not line.strip():
                continue
            try:
                value = json.loads(line)
            except json.JSONDecodeError as exc:
                issues.append({
                    "kind": "invalid_jsonl",
                    "line": line_number,
                    "message": str(exc),
                })
                continue
            if not isinstance(value, dict):
                issues.append({
                    "kind": "invalid_manifest_row",
                    "line": line_number,
                    "message": "Manifest row must be a JSON object.",
                })
                continue
            value["_manifest_line"] = line_number
            rows.append(value)
    return rows, issues


def _load_source_register(path: Path | None) -> tuple[dict[str, dict[str, str]], list[dict[str, Any]]]:
    if path is None or not path.is_file():
        return {}, [{
            "kind": "source_register_missing",
            "path": str(path) if path else None,
            "message": "No source-clearance register was available; no source is commercially cleared.",
        }]

    register: dict[str, dict[str, str]] = {}
    issues: list[dict[str, Any]] = []
    with path.open("r", encoding="utf-8-sig", newline="") as stream:
        reader = csv.DictReader(stream)
        required = {
            "source_name",
            "source_url",
            "license_status",
            "permission_status",
            "permission_scope",
            "commercial_training_allowed",
            "owner_or_contact",
            "evidence_documentation_reference",
            "robots_status",
            "last_reviewed_at",
            "reviewer",
        }
        missing_columns = required - set(reader.fieldnames or [])
        if missing_columns:
            return {}, [{
                "kind": "source_register_schema_invalid",
                "missing_columns": sorted(missing_columns),
            }]
        for row in reader:
            name = (row.get("source_name") or "").strip()
            if not name:
                issues.append({
                    "kind": "source_register_row_invalid",
                    "line": reader.line_num,
                    "message": "Source name is required.",
                })
                continue
            if name in register:
                issues.append({
                    "kind": "source_register_duplicate",
                    "source_name": name,
                })
                continue
            register[name] = {key: (value or "").strip() for key, value in row.items()}
    return register, issues


def _safe_data_path(data_dir: Path, relative_path: Any) -> Path | None:
    if not isinstance(relative_path, str) or not relative_path.strip():
        return None
    candidate_part = Path(relative_path)
    if candidate_part.is_absolute():
        return None
    data_root = data_dir.resolve()
    candidate = (data_root / candidate_part).resolve()
    try:
        candidate.relative_to(data_root)
    except ValueError:
        return None
    return candidate


def _split_overlap(rows: list[dict[str, Any]], key: str) -> dict[str, int]:
    by_split: dict[str, set[Any]] = {split: set() for split in SPLITS}
    for row in rows:
        split = row.get("split")
        value = row.get(key)
        if split in by_split and value is not None:
            by_split[split].add(value)
    return {
        f"{left}_{right}": len(by_split[left] & by_split[right])
        for left, right in (
            ("train", "val"),
            ("train", "scraped_test"),
            ("val", "scraped_test"),
        )
    }


def _attribute_value(row: dict[str, Any], attribute: str) -> str | None:
    if attribute == "gender":
        value = row.get("department")
        return str(value) if value in ("men", "women") else None
    if attribute == "colors":
        values = row.get("colors") or []
        return str(values[0]) if isinstance(values, list) and values else None
    value = row.get(attribute)
    return str(value) if value is not None else None


def _near_duplicate_candidates(
    rows: list[dict[str, Any]],
    max_distance: int,
) -> list[dict[str, Any]]:
    by_split: dict[str, list[dict[str, Any]]] = {
        split: [
            row for row in rows
            if row.get("split") == split and hamming_distance(row.get("dhash"), row.get("dhash")) is not None
        ]
        for split in SPLITS
    }
    candidates: list[dict[str, Any]] = []
    for index, left_split in enumerate(SPLITS):
        for right_split in SPLITS[index + 1:]:
            tree = _BKTree()
            for row in by_split[left_split]:
                tree.add(int(row["dhash"], 16), row)
            for right_row in by_split[right_split]:
                for distance, left_row in tree.search(int(right_row["dhash"], 16), max_distance):
                    if left_row.get("_actual_sha256") == right_row.get("_actual_sha256"):
                        continue
                    candidates.append({
                        "left": {
                            "image_id": left_row.get("image_id"),
                            "product_id": left_row.get("product_id"),
                            "split": left_row.get("split"),
                            "file": left_row.get("file"),
                        },
                        "right": {
                            "image_id": right_row.get("image_id"),
                            "product_id": right_row.get("product_id"),
                            "split": right_row.get("split"),
                            "file": right_row.get("file"),
                        },
                        "dhash_distance": distance,
                        "review_required": True,
                    })
    return candidates


def _audit_one_version(
    version_dir: Path,
    data_dir: Path,
    actual_hash_cache: dict[str, str],
    clearance: dict[str, dict[str, str]],
    near_distance: int,
) -> tuple[dict[str, Any], list[dict[str, Any]], list[dict[str, Any]]]:
    version = version_dir.name
    manifest_path = version_dir / "manifest.jsonl"
    rows, issues = _read_jsonl(manifest_path)
    for row in rows:
        row["_dataset_version"] = version

    file_records: list[dict[str, Any]] = []
    missing_files: list[dict[str, Any]] = []
    invalid_paths: list[dict[str, Any]] = []
    hash_mismatches: list[dict[str, Any]] = []
    missing_fields: list[dict[str, Any]] = []

    for row_index, row in enumerate(rows):
        line = row.get("_manifest_line", row_index + 1)
        for field in ("image_id", "product_id", "file", "product_type", "split", "source_site"):
            if row.get(field) is None:
                missing_fields.append({"line": line, "field": field, "image_id": row.get("image_id")})

        split = row.get("split")
        if split not in SPLITS:
            issues.append({
                "kind": "invalid_split",
                "line": line,
                "image_id": row.get("image_id"),
                "split": split,
            })

        file_path = _safe_data_path(data_dir, row.get("file"))
        if file_path is None:
            invalid_paths.append({
                "line": line,
                "image_id": row.get("image_id"),
                "file": row.get("file"),
            })
            continue
        if not file_path.is_file():
            missing_files.append({
                "line": line,
                "image_id": row.get("image_id"),
                "file": row.get("file"),
            })
            continue

        cache_key = str(file_path)
        actual_hash = actual_hash_cache.get(cache_key)
        if actual_hash is None:
            actual_hash = sha256_file(file_path)
            actual_hash_cache[cache_key] = actual_hash
        expected_hash = row.get("sha256")
        if expected_hash and actual_hash.lower() != str(expected_hash).lower():
            hash_mismatches.append({
                "line": line,
                "image_id": row.get("image_id"),
                "expected_sha256": expected_hash,
                "actual_sha256": actual_hash,
            })
        row["_actual_sha256"] = actual_hash
        file_records.append(row)

    card_path = version_dir / "dataset_card.json"
    card: dict[str, Any] | None = None
    if card_path.is_file():
        try:
            loaded_card = json.loads(card_path.read_text(encoding="utf-8"))
            card = loaded_card if isinstance(loaded_card, dict) else None
        except (json.JSONDecodeError, OSError) as exc:
            issues.append({"kind": "invalid_dataset_card", "message": str(exc)})
    else:
        issues.append({"kind": "dataset_card_missing"})

    type_counts: dict[str, Counter[str]] = defaultdict(Counter)
    color_counts: dict[str, Counter[str]] = defaultdict(Counter)
    attribute_counts: dict[str, dict[str, Counter[str]]] = {
        attribute: defaultdict(Counter) for attribute in ATTRIBUTES
    }
    label_status_counts: dict[str, Counter[str]] = defaultdict(Counter)
    site_counts: Counter[str] = Counter()
    split_counts: Counter[str] = Counter()
    by_hash: dict[str, list[dict[str, Any]]] = defaultdict(list)
    for row in rows:
        split = row.get("split") or "UNKNOWN"
        product_type = row.get("product_type")
        if product_type:
            type_counts[split][str(product_type)] += 1
        for attribute in ATTRIBUTES:
            value = _attribute_value(row, attribute)
            if value is not None:
                attribute_counts[attribute][split][value] += 1
        colors = row.get("colors") or []
        if isinstance(colors, list):
            for color in colors:
                if color is not None:
                    color_counts[split][str(color)] += 1
        label_status_counts[split][str(row.get("label_status") or "unknown")] += 1
        site_counts[str(row.get("source_site") or "UNKNOWN")] += 1
        split_counts[split] += 1
    for row in file_records:
        actual_hash = row.get("_actual_sha256")
        if actual_hash:
            by_hash[actual_hash].append(row)

    duplicate_groups = [
        {
            "sha256": image_hash,
            "records": [
                {
                    "image_id": row.get("image_id"),
                    "product_id": row.get("product_id"),
                    "split": row.get("split"),
                    "file": row.get("file"),
                }
                for row in group
            ],
        }
        for image_hash, group in by_hash.items()
        if len(group) > 1
    ]

    source_status: dict[str, dict[str, Any]] = {}
    for site, count in site_counts.items():
        entry = clearance.get(site)
        reasons: list[str] = []
        if not entry:
            reasons.append("source_missing_from_clearance_register")
        else:
            if entry.get("permission_status", "").lower() != "permission_confirmed":
                reasons.append("permission_status_not_confirmed")
            if entry.get("license_status", "").lower() in ("", "unknown", "unverified", "not_cleared"):
                reasons.append("license_status_unverified")
            if entry.get("robots_status", "").lower() not in ("clear", "allowed", "permitted", "compliant"):
                reasons.append("robots_status_not_cleared")
            if entry.get("commercial_training_allowed", "").lower() not in ("true", "yes", "allowed"):
                reasons.append("commercial_training_not_explicitly_allowed")
            scope = entry.get("permission_scope", "").lower()
            if "commercial" not in scope or "training" not in scope:
                reasons.append("commercial_training_scope_not_documented")
            if not entry.get("evidence_documentation_reference"):
                reasons.append("permission_evidence_reference_missing")
            if not entry.get("owner_or_contact"):
                reasons.append("source_owner_or_contact_missing")
            if not entry.get("last_reviewed_at"):
                reasons.append("review_date_missing")
            reviewer = entry.get("reviewer", "").lower()
            if not reviewer or reviewer == "automated_audit_only":
                reasons.append("human_permission_reviewer_missing")
        confirmed = not reasons
        source_status[site] = {
            "manifest_rows": count,
            "license_status": entry.get("license_status", "unknown") if entry else "unknown",
            "permission_status": entry.get("permission_status", "unknown") if entry else "unknown",
            "robots_status": entry.get("robots_status", "unknown") if entry else "unknown",
            "commercial_training_allowed": entry.get("commercial_training_allowed", "unknown") if entry else "unknown",
            "permission_scope": entry.get("permission_scope", "unknown") if entry else "unknown",
            "evidence_reference_present": bool(entry and entry.get("evidence_documentation_reference")),
            "commercial_training_clearance": confirmed,
            "clearance_blockers": reasons,
        }

    card_counts = (card or {}).get("counts")
    card_total = card_counts.get("total") if isinstance(card_counts, dict) else None
    audit = {
        "version": version,
        "manifest_path": str(manifest_path),
        "manifest_sha256": sha256_file(manifest_path),
        "dataset_card_sha256": sha256_file(card_path) if card_path.is_file() else None,
        "manifest_rows": len(rows),
        "dataset_card_total": card_total,
        "card_total_matches_manifest": card_total == len(rows) if card else False,
        "split_counts": dict(sorted(split_counts.items())),
        "product_type_counts_by_split": {
            split: dict(sorted(counter.items())) for split, counter in sorted(type_counts.items())
        },
        "attribute_counts_by_split": {
            attribute: {
                split: dict(sorted(counter.items()))
                for split, counter in sorted(split_counts_for_attribute.items())
            }
            for attribute, split_counts_for_attribute in sorted(attribute_counts.items())
        },
        "color_counts_by_split": {
            split: dict(sorted(counter.items())) for split, counter in sorted(color_counts.items())
        },
        "label_status_counts_by_split": {
            split: dict(sorted(counter.items()))
            for split, counter in sorted(label_status_counts.items())
        },
        "source_site_counts": dict(sorted(site_counts.items())),
        "source_clearance": source_status,
        "file_records_checked": len(file_records),
        "unique_actual_sha256_count": len(by_hash),
        "exact_duplicate_extra_rows": sum(max(0, len(group) - 1) for group in by_hash.values()),
        "missing_files": missing_files,
        "invalid_paths": invalid_paths,
        "manifest_sha256_mismatches": hash_mismatches,
        "missing_required_fields": missing_fields,
        "invalid_rows": issues,
        "duplicate_sha256_groups": duplicate_groups,
        "split_overlaps": {
            "product_id": _split_overlap(rows, "product_id"),
            "image_id": _split_overlap(rows, "image_id"),
            "sha256": _split_overlap(file_records, "_actual_sha256"),
        },
        "near_duplicate_candidates": _near_duplicate_candidates(file_records, near_distance),
    }
    return audit, rows, file_records


def _intersections(
    left: list[dict[str, Any]],
    right: list[dict[str, Any]],
    *,
    use_actual_hash: bool = True,
) -> dict[str, int]:
    output: dict[str, int] = {}
    for key in ("product_id", "image_id"):
        left_values = {row.get(key) for row in left if row.get(key) is not None}
        right_values = {row.get(key) for row in right if row.get(key) is not None}
        output[key] = len(left_values & right_values)
    hash_key = "_actual_sha256" if use_actual_hash else "sha256"
    left_hashes = {row.get(hash_key) for row in left if row.get(hash_key)}
    right_hashes = {row.get(hash_key) for row in right if row.get(hash_key)}
    output["sha256"] = len(left_hashes & right_hashes)
    return output


def _combined_overlap(
    rows: list[dict[str, Any]],
) -> dict[str, dict[str, int]]:
    by_split = {
        split: [row for row in rows if row.get("split") == split]
        for split in SPLITS
    }
    return {
        f"{left}_{right}": _intersections(by_split[left], by_split[right])
        for left, right in (
            ("train", "val"),
            ("train", "scraped_test"),
            ("val", "scraped_test"),
        )
    }


def _version_sort_key(path: Path) -> tuple[str, int, str]:
    match = re.fullmatch(r"ds-(\d{8})-v(\d+)", path.name)
    if match:
        return match.group(1), int(match.group(2)), path.name
    return "", -1, path.name


def audit_exports(
    exports_dir: Path = DEFAULT_EXPORTS_DIR,
    data_dir: Path = DEFAULT_DATA_DIR,
    source_register_path: Path | None = DEFAULT_SOURCE_REGISTER,
    near_distance: int = DEFAULT_NEAR_DHASH_DISTANCE,
) -> dict[str, Any]:
    exports_dir = Path(exports_dir)
    data_dir = Path(data_dir)
    if not exports_dir.is_dir() or not data_dir.is_dir():
        raise AuditInputError("Dataset exports and data directories must exist.")
    if near_distance < 0:
        raise AuditInputError("Near-duplicate distance must be zero or greater.")

    clearance, register_issues = _load_source_register(source_register_path)
    version_dirs = sorted(
        (path for path in exports_dir.glob("ds-*") if path.is_dir()),
        key=_version_sort_key,
    )
    actual_hash_cache: dict[str, str] = {}
    version_reports: list[dict[str, Any]] = []
    rows_by_version: dict[str, list[dict[str, Any]]] = {}
    valid_rows_by_version: dict[str, list[dict[str, Any]]] = {}

    for version_dir in version_dirs:
        manifest = version_dir / "manifest.jsonl"
        if not manifest.is_file():
            version_reports.append({
                "version": version_dir.name,
                "manifest_path": str(manifest),
                "manifest_rows": 0,
                "invalid_rows": [{"kind": "manifest_missing"}],
            })
            continue
        report, rows, valid_rows = _audit_one_version(
            version_dir,
            data_dir,
            actual_hash_cache,
            clearance,
            near_distance,
        )
        version_reports.append(report)
        rows_by_version[version_dir.name] = rows
        valid_rows_by_version[version_dir.name] = valid_rows

    baseline_name = "ds-20261203-v32"
    recent_names = ("ds-20261205-v1", "ds-20261205-v2", "ds-20261205-v3")
    combined_report: dict[str, Any] = {
        "baseline_version": baseline_name,
        "recent_versions": list(recent_names),
        "available": baseline_name in valid_rows_by_version
        and all(name in valid_rows_by_version for name in recent_names),
    }
    if combined_report["available"]:
        baseline_rows = valid_rows_by_version[baseline_name]
        recent_rows = [row for name in recent_names for row in valid_rows_by_version[name]]
        merged_rows = baseline_rows + recent_rows
        base_test = [row for row in baseline_rows if row.get("split") == "scraped_test"]
        base_test_hashes = {row.get("_actual_sha256") for row in base_test if row.get("_actual_sha256")}
        exact_test_matches = [
            {
                "version": row.get("_dataset_version"),
                "image_id": row.get("image_id"),
                "product_id": row.get("product_id"),
                "source_site": row.get("source_site"),
                "split": row.get("split"),
                "file": row.get("file"),
            }
            for row in recent_rows
            if row.get("_actual_sha256") in base_test_hashes
        ]
        combined_report.update({
            "cross_split_overlaps": _combined_overlap(merged_rows),
            "baseline_to_recent_by_split": {
                f"v32_{left}_vs_recent_{right}": _intersections(
                    [row for row in baseline_rows if row.get("split") == left],
                    [row for row in recent_rows if row.get("split") == right],
                )
                for left in SPLITS
                for right in SPLITS
                if any(_intersections(
                    [row for row in baseline_rows if row.get("split") == left],
                    [row for row in recent_rows if row.get("split") == right],
                ).values())
            },
            "exact_matches_to_baseline_scraped_test": exact_test_matches,
            "baseline_scraped_test_exact_match_count": len(exact_test_matches),
            "recent_versions_may_be_combined_without_quarantine": False
            if any(
                count
                for overlap in _combined_overlap(merged_rows).values()
                for count in overlap.values()
            )
            else True,
        })

    clearance_by_source = {
        source: details
        for version in version_reports
        for source, details in (version.get("source_clearance") or {}).items()
    }
    report = {
        "audit_version": 2,
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "read_only": True,
        "data_dir": str(data_dir.resolve()),
        "exports_dir": str(exports_dir.resolve()),
        "source_register_path": str(source_register_path) if source_register_path else None,
        "near_duplicate_hamming_distance_max": near_distance,
        "dataset_version_count": len(version_dirs),
        "unique_file_paths_hashed": len(actual_hash_cache),
        "source_register_issues": register_issues,
        "source_clearance_summary": {
            source: {
                "license_status": details["license_status"],
                "permission_status": details["permission_status"],
                "robots_status": details["robots_status"],
                "commercial_training_allowed": details["commercial_training_allowed"],
                "permission_scope": details["permission_scope"],
                "evidence_reference_present": details["evidence_reference_present"],
                "commercial_training_clearance": details["commercial_training_clearance"],
                "clearance_blockers": details["clearance_blockers"],
            }
            for source, details in sorted(clearance_by_source.items())
        },
        "versions": version_reports,
        "baseline_plus_recent": combined_report,
    }
    return report


def render_markdown(report: dict[str, Any]) -> str:
    lines = [
        "# ReWearX Read-Only Dataset Integrity Audit",
        "",
        f"Generated: `{report['generated_at']}`",
        "",
        f"- Dataset versions inspected: **{report['dataset_version_count']}**",
        f"- Unique file paths hashed: **{report['unique_file_paths_hashed']}**",
        f"- Near-duplicate review threshold: **{report['near_duplicate_hamming_distance_max']} dhash bits**",
        "- Dataset manifests, images, checkpoints, and crawler database were not modified.",
        "",
        "## Version summary",
        "",
        "| Version | Rows | Train | Val | Test | Missing files | SHA mismatches | Exact duplicate rows | Cross-split SHA overlaps | Near-duplicate candidates | Clearance gate |",
        "|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---|",
    ]
    for version in report["versions"]:
        splits = version.get("split_counts", {})
        overlaps = version.get("split_overlaps", {}).get("sha256", {})
        overlap_count = sum(overlaps.values())
        sources = list((version.get("source_clearance") or {}).values())
        if not sources:
            gate = "unknown"
        elif any(not source.get("commercial_training_clearance") for source in sources):
            gate = "blocked"
        else:
            gate = "cleared"
        duplicate_rows = sum(
            max(0, len(group.get("records", [])) - 1)
            for group in version.get("duplicate_sha256_groups", [])
        )
        lines.append(
            "| `{}` | {} | {} | {} | {} | {} | {} | {} | {} | {} | {} |".format(
                version.get("version", "unknown"),
                version.get("manifest_rows", 0),
                splits.get("train", 0),
                splits.get("val", 0),
                splits.get("scraped_test", 0),
                len(version.get("missing_files", [])),
                len(version.get("manifest_sha256_mismatches", [])),
                duplicate_rows,
                overlap_count,
                len(version.get("near_duplicate_candidates", [])),
                gate,
            )
        )
    lines.extend(["", "## Combined baseline and recent exports", ""])
    combined = report.get("baseline_plus_recent", {})
    if not combined.get("available"):
        lines.append("Required baseline/recent manifests were not all available.")
    else:
        for split_pair, values in combined.get("cross_split_overlaps", {}).items():
            lines.append(
                f"- `{split_pair}` overlaps: product IDs={values['product_id']}, "
                f"image IDs={values['image_id']}, SHA-256={values['sha256']}."
            )
        lines.append(
            "- Exact matches against the baseline scraped-test split: "
            f"**{combined.get('baseline_scraped_test_exact_match_count', 0)}**."
        )
        lines.append(
            "- Safe to combine without quarantine: "
            f"**{combined.get('recent_versions_may_be_combined_without_quarantine', False)}**."
        )
    lines.extend([
        "",
        "## Source clearance",
        "",
        "A source is considered cleared only when its register status is "
        "`permission_confirmed`, commercial training is explicitly allowed, the "
        "license and robots statuses are cleared, the scope explicitly covers "
        "commercial training, and a human-reviewed evidence record is present. "
        "Crawler `approved` flags are not treated as commercial-training permission.",
        "",
        "| Source | License | Permission | Robots | Commercial training allowed | Scope | Evidence reference | Clearance |",
        "|---|---|---|---|---|---|---|---|",
    ])
    for source, details in report.get("source_clearance_summary", {}).items():
        lines.append(
            f"| `{source}` | `{details['license_status']}` | `{details['permission_status']}` | "
            f"`{details['robots_status']}` | `{details['commercial_training_allowed']}` | "
            f"`{details['permission_scope']}` | {details['evidence_reference_present']} | "
            f"{details['commercial_training_clearance']} |"
        )
    lines.append("")
    return "\n".join(lines)


def _write_new_file(path: Path, content: str) -> None:
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    try:
        with path.open("x", encoding="utf-8", newline="\n") as stream:
            stream.write(content)
    except FileExistsError as exc:
        raise FileExistsError(
            f"Refusing to overwrite existing audit output: {path}"
        ) from exc


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--data-dir", type=Path, default=DEFAULT_DATA_DIR)
    parser.add_argument("--exports-dir", type=Path, default=DEFAULT_EXPORTS_DIR)
    parser.add_argument("--source-register", type=Path, default=DEFAULT_SOURCE_REGISTER)
    parser.add_argument("--near-distance", type=int, default=DEFAULT_NEAR_DHASH_DISTANCE)
    parser.add_argument(
        "--json-out",
        type=Path,
        default=AI_ENGINE_DIR / "reports" / "phase4_dataset_integrity_audit.json",
    )
    parser.add_argument(
        "--markdown-out",
        type=Path,
        default=AI_ENGINE_DIR / "reports" / "phase4_dataset_integrity_audit.md",
    )
    args = parser.parse_args(argv)
    report = audit_exports(
        exports_dir=args.exports_dir,
        data_dir=args.data_dir,
        source_register_path=args.source_register,
        near_distance=args.near_distance,
    )
    output_paths = (args.json_out.resolve(), args.markdown_out.resolve())
    if output_paths[0] == output_paths[1]:
        raise AuditInputError("JSON and Markdown outputs must use different paths.")
    existing_outputs = [str(path) for path in output_paths if path.exists()]
    if existing_outputs:
        raise FileExistsError(
            "Refusing to overwrite existing audit output(s): " + ", ".join(existing_outputs)
        )
    _write_new_file(args.json_out, json.dumps(report, indent=2, ensure_ascii=False) + "\n")
    _write_new_file(args.markdown_out, render_markdown(report))
    print(
        f"Audited {report['dataset_version_count']} versions and hashed "
        f"{report['unique_file_paths_hashed']} unique files. "
        f"Wrote {args.json_out} and {args.markdown_out}."
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())
