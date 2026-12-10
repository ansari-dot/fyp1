from __future__ import annotations

import csv
import json
import sys
import tempfile
import unittest
from pathlib import Path

AI_ENGINE_DIR = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(AI_ENGINE_DIR))

from training.audit_dataset_versions import (
    _write_new_file,
    audit_exports,
    hamming_distance,
)


class TestDatasetVersionAudit(unittest.TestCase):
    def test_hamming_distance_rejects_invalid_hashes(self) -> None:
        self.assertEqual(hamming_distance("0000000000000000", "0000000000000003"), 2)
        self.assertIsNone(hamming_distance("not-a-hash", "0000000000000000"))

    def test_output_writer_never_overwrites_existing_reports(self) -> None:
        with tempfile.TemporaryDirectory() as temporary:
            target = Path(temporary) / "existing.json"
            target.write_text("original", encoding="utf-8")
            with self.assertRaises(FileExistsError):
                _write_new_file(target, "replacement")
            self.assertEqual(target.read_text(encoding="utf-8"), "original")

    def test_audit_reports_integrity_leakage_and_unverified_clearance_read_only(self) -> None:
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            data_dir = root / "data"
            version_dir = root / "exports" / "ds-20261205-v1"
            version_dir.mkdir(parents=True)
            (data_dir / "images").mkdir(parents=True)

            payloads = {
                "images/train-a.jpg": b"identical-image",
                "images/val-a.jpg": b"independent-image",
                "images/test-a.jpg": b"identical-image",
                "images/train-b.jpg": b"near-duplicate-image",
            }
            for relative_path, payload in payloads.items():
                target = data_dir / relative_path
                target.parent.mkdir(parents=True, exist_ok=True)
                target.write_bytes(payload)

            rows = [
                {
                    "image_id": "im-train-a",
                    "product_id": "p-shared",
                    "file": "images/train-a.jpg",
                    "split": "train",
                    "product_type": "jeans",
                    "colors": ["olive"],
                    "source_site": "example",
                    "dhash": "0000000000000000",
                    "sha256": "0" * 64,
                    "label_status": "auto_from_metadata",
                },
                {
                    "image_id": "im-val-a",
                    "product_id": "p-shared",
                    "file": "images/val-a.jpg",
                    "split": "val",
                    "product_type": "jeans",
                    "colors": ["olive"],
                    "source_site": "example",
                    "dhash": "ffffffffffffffff",
                    "label_status": "auto_from_metadata",
                },
                {
                    "image_id": "im-test-a",
                    "product_id": "p-test",
                    "file": "images/test-a.jpg",
                    "split": "scraped_test",
                    "product_type": "trousers",
                    "colors": ["silver"],
                    "source_site": "example",
                    "dhash": "0000000000000001",
                    "label_status": "auto_from_metadata",
                },
                {
                    "image_id": "im-train-b",
                    "product_id": "p-near",
                    "file": "images/train-b.jpg",
                    "split": "train",
                    "product_type": "trousers",
                    "colors": ["silver"],
                    "source_site": "example",
                    "dhash": "0000000000000002",
                    "label_status": "auto_from_metadata",
                },
                {
                    "image_id": "im-unsafe",
                    "product_id": "p-unsafe",
                    "file": "../outside.jpg",
                    "split": "train",
                    "product_type": "top",
                    "source_site": "example",
                },
                {
                    "image_id": "im-missing",
                    "product_id": "p-missing",
                    "file": "images/not-found.jpg",
                    "split": "val",
                    "product_type": "top",
                    "source_site": "example",
                },
            ]
            manifest_path = version_dir / "manifest.jsonl"
            manifest_path.write_text(
                "".join(json.dumps(row) + "\n" for row in rows),
                encoding="utf-8",
            )
            card_path = version_dir / "dataset_card.json"
            card_path.write_text(
                json.dumps({"counts": {"total": len(rows)}}),
                encoding="utf-8",
            )
            source_register_path = root / "sources.csv"
            with source_register_path.open("w", encoding="utf-8", newline="") as stream:
                writer = csv.DictWriter(
                    stream,
                    fieldnames=[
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
                    ],
                )
                writer.writeheader()
                writer.writerow({
                    "source_name": "example",
                    "source_url": "https://example.invalid",
                    "license_status": "unverified",
                    "permission_status": "permission_confirmed",
                    "permission_scope": "commercial training",
                    "commercial_training_allowed": "true",
                    "owner_or_contact": "",
                    "evidence_documentation_reference": "permission-record.pdf",
                    "robots_status": "partial",
                    "last_reviewed_at": "2026-12-05",
                    "reviewer": "automated_audit_only",
                })

            original_manifest = manifest_path.read_bytes()
            original_card = card_path.read_bytes()
            report = audit_exports(
                exports_dir=version_dir.parent,
                data_dir=data_dir,
                source_register_path=source_register_path,
            )
            version = report["versions"][0]

            self.assertEqual(version["file_records_checked"], 4)
            self.assertEqual(len(version["invalid_paths"]), 1)
            self.assertEqual(len(version["missing_files"]), 1)
            self.assertEqual(len(version["manifest_sha256_mismatches"]), 1)
            self.assertEqual(version["split_overlaps"]["product_id"]["train_val"], 1)
            self.assertEqual(version["split_overlaps"]["sha256"]["train_scraped_test"], 1)
            self.assertEqual(len(version["duplicate_sha256_groups"]), 1)
            self.assertGreaterEqual(len(version["near_duplicate_candidates"]), 1)
            self.assertFalse(
                version["source_clearance"]["example"]["commercial_training_clearance"]
            )
            blockers = version["source_clearance"]["example"]["clearance_blockers"]
            self.assertIn("source_owner_or_contact_missing", blockers)
            self.assertIn("human_permission_reviewer_missing", blockers)
            self.assertEqual(version["attribute_counts_by_split"]["colors"]["train"]["olive"], 1)
            self.assertEqual(manifest_path.read_bytes(), original_manifest)
            self.assertEqual(card_path.read_bytes(), original_card)

            with source_register_path.open("w", encoding="utf-8", newline="") as stream:
                writer = csv.DictWriter(
                    stream,
                    fieldnames=[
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
                    ],
                )
                writer.writeheader()
                writer.writerow({
                    "source_name": "example",
                    "source_url": "https://example.invalid",
                    "license_status": "written_permission",
                    "permission_status": "permission_confirmed",
                    "permission_scope": "commercial training use",
                    "commercial_training_allowed": "true",
                    "owner_or_contact": "rights@example.invalid",
                    "evidence_documentation_reference": "signed permission record",
                    "robots_status": "compliant",
                    "last_reviewed_at": "2026-12-05",
                    "reviewer": "human-reviewer",
                })
            cleared_report = audit_exports(
                exports_dir=version_dir.parent,
                data_dir=data_dir,
                source_register_path=source_register_path,
            )
            self.assertTrue(
                cleared_report["versions"][0]["source_clearance"]["example"]["commercial_training_clearance"]
            )


if __name__ == "__main__":
    unittest.main()
