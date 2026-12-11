"""Automated test suite for ReWearX AI Engine (dataset, training pipeline, inference, API)."""

from __future__ import annotations

import base64
import hashlib
import io
import json
import sys
import tempfile
import unittest
from pathlib import Path

import torch
from PIL import Image, ImageDraw

AI_ENGINE_DIR = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(AI_ENGINE_DIR))

from app.config import ACTIVE_MODEL_DIR, ALL_ATTRIBUTES, MODELS_DIR
from app.predictor import ClothingPredictor
from app.server import create_app
from training.audit_dataset import MANIFEST_PATH, run_audit
from training.train_finetune import (
    ReWearXMultiTaskModel,
    load_task_classes,
    validate_split_integrity,
    validate_training_rows,
)


def _make_dummy_jpeg() -> bytes:
    img = Image.new("RGB", (224, 224), color=(30, 40, 50))
    buf = io.BytesIO()
    img.save(buf, format="JPEG")
    return buf.getvalue()


def _make_laptop_jpeg() -> bytes:
    img = Image.new("RGB", (300, 300), (240, 240, 240))
    d = ImageDraw.Draw(img)
    d.rectangle([30, 50, 270, 200], fill=(30, 30, 35))
    d.rectangle([45, 65, 255, 185], fill=(60, 120, 200))
    d.polygon([(30, 200), (270, 200), (290, 260), (10, 260)], fill=(180, 185, 190))
    buf = io.BytesIO()
    img.save(buf, format="JPEG")
    return buf.getvalue()


class TestAiEngine(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls.predictor = ClothingPredictor()
        cls.app = create_app(predictor=cls.predictor)
        cls.client = cls.app.test_client()
        cls.sample_jpeg = _make_dummy_jpeg()

    def test_checkpoints_present_and_valid(self) -> None:
        # Updated: the original base checkpoint in models/ was replaced by the
        # deployed v37 ensemble (ACTIVE_MODEL_DIR); same checks, current model.
        self.assertTrue((ACTIVE_MODEL_DIR / "best_checkpoint.json").exists())
        for attr in ALL_ATTRIBUTES:
            self.assertTrue((ACTIVE_MODEL_DIR / f"attr_head_{attr}.json").exists(), f"Missing {attr}")

    def test_finetuned_full_13k_heads_loading_and_inference(self) -> None:
        # Updated: the full_13k_heads checkpoint is no longer shipped; the same
        # loading/inference checks now run against the deployed model.
        ft_dir = ACTIVE_MODEL_DIR
        self.assertTrue((ft_dir / "best_checkpoint.json").exists())
        ft_pred = ClothingPredictor(model_dir=ft_dir)
        res = ft_pred.predict_bytes(self.sample_jpeg)
        self.assertIn(res["status"], {"predicted", "uncertain", "needs_review", "rejected"})
        self.assertTrue(res["validation"]["schema_valid"])
        self.assertEqual(len(res["attributes"]), len(ALL_ATTRIBUTES))

    def test_dataset_integrity_if_present(self) -> None:
        if not MANIFEST_PATH.exists():
            self.skipTest("Dataset manifest not present in this environment")
        audit = run_audit()
        self.assertEqual(audit["missing_files"], 0)
        for key, ov in audit["split_overlap"].items():
            self.assertEqual(ov["train_val"], 0, f"Leakage in {key} train_val")
            self.assertEqual(ov["train_test"], 0, f"Leakage in {key} train_test")
            self.assertEqual(ov["val_test"], 0, f"Leakage in {key} val_test")

    def test_finetune_model_gradient_update(self) -> None:
        task_classes = load_task_classes(ACTIVE_MODEL_DIR)
        model = ReWearXMultiTaskModel(
            "openai/clip-vit-base-patch32",
            task_classes,
            init_from_dir=ACTIVE_MODEL_DIR,
            unfreeze_vision_blocks=1,
        )
        trainable = [p for p in model.parameters() if p.requires_grad]
        self.assertGreater(len(trainable), 0)
        opt = torch.optim.SGD(trainable, lr=1e-3)
        x = torch.randn(2, 3, 224, 224)
        out = model(x)
        loss = out["product_type"].sum() + out["gender"].sum()
        before = model.heads["gender"].fc2.weight.clone().detach()
        opt.zero_grad()
        loss.backward()
        opt.step()
        after = model.heads["gender"].fc2.weight.detach()
        self.assertFalse(torch.equal(before, after), "Optimizer step did not update weights")

    def test_prediction_schema(self) -> None:
        res = self.predictor.predict_bytes(self.sample_jpeg)
        for key in ("model_version", "status", "product_type", "confidence", "top3", "attributes", "latency_ms"):
            self.assertIn(key, res)
        self.assertIn("validation", res)
        self.assertTrue(res["validation"]["schema_valid"])
        self.assertIn("detection", res)
        for attr in ALL_ATTRIBUTES:
            self.assertIn(attr, res["attributes"])
            self.assertIn("value", res["attributes"][attr])
            self.assertIn("confidence", res["attributes"][attr])

    def test_repeated_and_different_images_are_independent(self) -> None:
        red = Image.new("RGB", (224, 224), color=(220, 30, 30))
        blue = Image.new("RGB", (224, 224), color=(30, 30, 220))
        for image, name in ((red, "red"), (blue, "blue")):
            buf = io.BytesIO()
            image.save(buf, format="JPEG")
            setattr(self, f"{name}_jpeg", buf.getvalue())

        first = self.predictor.predict_bytes(self.red_jpeg)
        repeated = self.predictor.predict_bytes(self.red_jpeg)
        second = self.predictor.predict_bytes(self.blue_jpeg)

        self.assertEqual(first["confidence"], repeated["confidence"])
        self.assertEqual(first["product_type"], repeated["product_type"])
        self.assertNotEqual(
            hashlib.sha256(self.red_jpeg).hexdigest(),
            hashlib.sha256(self.blue_jpeg).hexdigest(),
        )
        self.assertNotEqual(
            first["detection"]["confidence"],
            second["detection"]["confidence"],
        )

    def test_rejected_image_has_no_garment_attributes(self) -> None:
        res = self.predictor.predict_bytes(self.sample_jpeg)
        if res["status"] in {"rejected", "needs_review"}:
            self.assertEqual(res["top3"], [])
            self.assertEqual(res["top_k"], [])
            for attr in ALL_ATTRIBUTES:
                self.assertEqual(res["attributes"][attr]["value"], "unknown")
                self.assertEqual(res["attributes"][attr]["recommended_status"], "needs_review")

    def test_training_gate_requires_rights_and_verified_labels(self) -> None:
        columns = (
            "source_name,license_status,permission_status,permission_scope,"
            "commercial_training_allowed,owner_or_contact,evidence_documentation_reference,"
            "robots_status,last_reviewed_at,reviewer\n"
        )
        approved_source = (
            "approved,permitted,permission_confirmed,commercial training,yes,owner,"
            "evidence.pdf,allowed,2026-12-06,human_reviewer\n"
        )
        row = {
            "source_site": "approved",
            "label_status": "human_verified",
            "product_type": "jeans",
            "sha256": "a" * 64,
            "image_id": "img-1",
            "product_id": 1,
            "split": "train",
        }
        with tempfile.TemporaryDirectory() as temp_dir:
            register = Path(temp_dir) / "clearance.csv"
            register.write_text(columns + approved_source, encoding="utf-8")
            eligible, details = validate_training_rows([row], register)
            self.assertEqual(len(eligible), 1)
            self.assertEqual(details["eligible_rows"], 1)

            row["label_status"] = "auto_from_metadata"
            eligible, details = validate_training_rows([row], register)
            self.assertEqual(eligible, [])
            self.assertEqual(details["blockers"]["label_not_human_verified"], 1)

            register.write_text(columns + approved_source.replace("permitted", "unverified"), encoding="utf-8")
            eligible, details = validate_training_rows([row], register)
            self.assertEqual(eligible, [])
            self.assertEqual(details["blockers"]["source_not_cleared_for_commercial_training"], 1)

    def test_training_split_leakage_is_rejected(self) -> None:
        rows = [
            {"split": "train", "image_id": "img-1", "product_id": 1, "sha256": "a"},
            {"split": "scraped_test", "image_id": "img-2", "product_id": 1, "sha256": "b"},
        ]
        with self.assertRaisesRegex(ValueError, "Dataset leakage"):
            validate_split_integrity(rows)

    def test_api_endpoints(self) -> None:
        self.assertEqual(self.client.get("/v1/health").status_code, 200)
        self.assertEqual(self.client.get("/v1/metadata").status_code, 200)
        self.assertEqual(self.client.get("/ui").status_code, 200)

        r_mp = self.client.post(
            "/v1/predict",
            data={"image": (io.BytesIO(self.sample_jpeg), "test.jpg")},
            content_type="multipart/form-data",
        )
        self.assertEqual(r_mp.status_code, 200)

        b64 = base64.b64encode(self.sample_jpeg).decode("ascii")
        r_json = self.client.post("/v1/predict", json={"image_base64": b64})
        self.assertEqual(r_json.status_code, 200)

        r_batch = self.client.post("/v1/predict/batch", json={"images": [b64]})
        self.assertEqual(r_batch.status_code, 200)
        self.assertEqual(r_batch.get_json()["count"], 1)

        self.assertEqual(self.client.post("/v1/predict", data=b"bad", content_type="image/jpeg").status_code, 422)
        self.assertEqual(self.client.post("/v1/predict", data=b"bad", content_type="text/plain").status_code, 415)

    def test_taxonomy_cargo_pants_and_bottoms_applicability(self) -> None:
        meta = self.predictor.get_metadata()
        expected_types = 36 if (MODELS_DIR / "finetuned" / "v37_prod_ensemble").exists() else 35
        self.assertEqual(len(meta["supported_types"]), expected_types)
        self.assertEqual(meta["type_to_category"].get("cargo_pants"), "bottoms")

        data_dir = AI_ENGINE_DIR.parent / "rewearx-dataset-crawler" / "data"
        pants_img = data_dir / "accepted/bottoms/formal_pants/rw_023135.jpg"
        dress_img = data_dir / "accepted/dresses_gowns/mini_dress/rw_016945.jpg"
        kurti_img = data_dir / "accepted/traditional_clothing/kurti/rw_003758.jpg"
        if not (pants_img.exists() and dress_img.exists() and kurti_img.exists()):
            self.skipTest("Sample dataset images not present")

        p_res = self.predictor.predict_bytes(pants_img.read_bytes())
        self.assertEqual(p_res["canonical_category"], "bottoms")
        for attr in ("neckline", "sleeve_type", "length"):
            self.assertEqual(p_res["attributes"][attr]["value"], "not_applicable")
            self.assertEqual(p_res["attributes"][attr]["recommended_status"], "not_applicable")
            self.assertFalse(p_res["attributes"][attr]["applicable"])

        d_res = self.predictor.predict_bytes(dress_img.read_bytes())
        self.assertEqual(d_res["canonical_category"], "dresses_gowns")
        self.assertTrue(d_res["attributes"]["length"]["applicable"])

        k_res = self.predictor.predict_bytes(kurti_img.read_bytes())
        self.assertEqual(k_res["canonical_category"], "traditional_clothing")
        self.assertTrue(k_res["attributes"]["neckline"]["applicable"])
        self.assertTrue(k_res["is_clothing"])
        self.assertIsNotNone(k_res["visual_analysis"])

    def test_non_clothing_rejection_and_v33_cargo_hybrid(self) -> None:
        laptop_res = self.predictor.predict_bytes(_make_laptop_jpeg())
        self.assertFalse(laptop_res["is_clothing"])
        self.assertEqual(laptop_res["status"], "rejected")
        self.assertEqual(laptop_res["product_type"], "unknown")
        self.assertIsNotNone(laptop_res["detection"]["detected_object"])

        v34_dir = MODELS_DIR / "finetuned" / "v34_res_ensemble"
        if v34_dir.exists():
            v34_pred = ClothingPredictor(model_dir=v34_dir)
            self.assertIn("cargo_pants", v34_pred.supported_types)
            self.assertEqual(len(v34_pred.supported_types), 36)
            self.assertGreater(len(v34_pred._res_heads), 0)

        v35_dir = MODELS_DIR / "finetuned" / "v35_prod_ensemble"
        if v35_dir.exists():
            v35_pred = ClothingPredictor(model_dir=v35_dir)
            self.assertIn("cargo_pants", v35_pred.supported_types)
            self.assertEqual(len(v35_pred.supported_types), 36)
            self.assertEqual(v35_pred.model_version, "ds-20261206-v35-prod-ensemble")
            self.assertGreater(len(v35_pred._res_heads), 0)
            self.assertGreater(len(v35_pred._wide_heads), 0)
            res = v35_pred.predict_bytes(self.sample_jpeg)
            self.assertTrue(res["validation"]["schema_valid"])
            self.assertEqual(len(res["attributes"]), len(ALL_ATTRIBUTES))

        v36_dir = MODELS_DIR / "finetuned" / "v36_prod_ensemble"
        if v36_dir.exists():
            v36_pred = ClothingPredictor(model_dir=v36_dir)
            self.assertIn("cargo_pants", v36_pred.supported_types)
            self.assertEqual(len(v36_pred.supported_types), 36)
            self.assertEqual(v36_pred.model_version, "ds-20261206-v36-prod-ensemble")
            self.assertTrue(v36_pred._use_multicrop)
            self.assertGreater(len(v36_pred._res_heads), 0)
            self.assertGreater(len(v36_pred._swiglu_heads), 0)
            self.assertGreater(len(v36_pred._cond_heads), 0)
            res36 = v36_pred.predict_bytes(self.sample_jpeg)
            self.assertTrue(res36["validation"]["schema_valid"])
            self.assertEqual(len(res36["attributes"]), len(ALL_ATTRIBUTES))

        v37_dir = MODELS_DIR / "finetuned" / "v37_prod_ensemble"
        if v37_dir.exists():
            v37_pred = ClothingPredictor(model_dir=v37_dir)
            self.assertIn("cargo_pants", v37_pred.supported_types)
            self.assertEqual(len(v37_pred.supported_types), 36)
            self.assertEqual(v37_pred.model_version, "ds-20261207-v37-prod-ensemble")
            self.assertTrue(v37_pred._use_multicrop)
            res37 = v37_pred.predict_bytes(self.sample_jpeg)
            self.assertTrue(res37["validation"]["schema_valid"])
            self.assertEqual(len(res37["attributes"]), len(ALL_ATTRIBUTES))

        # Updated: the legacy 35-type base model is no longer shipped; the
        # deployed model must expose all 36 product types.
        active_pred = ClothingPredictor(model_dir=ACTIVE_MODEL_DIR)
        self.assertEqual(len(active_pred.supported_types), 36)


if __name__ == "__main__":
    unittest.main()
