"""Configuration settings for the ReWearX AI Engine."""

from __future__ import annotations

import os
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent
MODELS_DIR = BASE_DIR / "models"
_CANDIDATE_PROD_DIRS = (
    MODELS_DIR / "finetuned" / "v37_prod_ensemble",
)
_DEFAULT_PROD_MODEL_DIR = next((d for d in _CANDIDATE_PROD_DIRS if d.exists()), MODELS_DIR)
ACTIVE_MODEL_DIR = Path(os.getenv("AI_MODEL_DIR", "").strip() or _DEFAULT_PROD_MODEL_DIR)
CONFIG_DIR = Path(os.getenv("AI_CONFIG_DIR", BASE_DIR / "config"))

TAXONOMY_PATH = Path(os.getenv("AI_TAXONOMY_PATH", CONFIG_DIR / "taxonomy.json"))
KEYWORDS_PATH = Path(os.getenv("AI_KEYWORDS_PATH", CONFIG_DIR / "keywords.yaml"))

# CLIP backbone: trained heads expect 512-d L2-normalized CLIP ViT-B/32 embeddings
CLIP_MODEL_ID = os.getenv("AI_CLIP_MODEL_ID", "openai/clip-vit-base-patch32")

# Optional fine-tuned PyTorch checkpoint path (leave empty for original baseline heads / rollback)
FINETUNED_CHECKPOINT_PATH = os.getenv("AI_FINETUNED_CHECKPOINT", "").strip()
ENABLE_TTA = os.getenv("AI_ENABLE_TTA", "false").strip().lower() in ("1", "true", "yes")

# Server settings
HOST = os.getenv("AI_HOST", "0.0.0.0")
PORT = int(os.getenv("AI_PORT", "8090"))
WAITRESS_THREADS = int(os.getenv("AI_THREADS", "4"))

# Security & request limits
MAX_CONTENT_LENGTH_BYTES = int(os.getenv("AI_MAX_IMAGE_BYTES", str(15 * 1024 * 1024)))
MAX_BATCH_SIZE = int(os.getenv("AI_MAX_BATCH_SIZE", "10"))
CORS_ORIGINS = os.getenv("AI_CORS_ORIGINS", "*")
API_KEY = os.getenv("AI_API_KEY", "").strip()

# Inference thresholds
MIN_PRODUCT_TYPE_CONFIDENCE = float(os.getenv("AI_MIN_CONFIDENCE", "0.45"))
DEFAULT_ATTR_MIN_CONFIDENCE = float(os.getenv("AI_ATTR_MIN_CONFIDENCE", "0.45"))
MIN_CLOTHING_CONFIDENCE = float(os.getenv("AI_MIN_CLOTHING_CONFIDENCE", "0.55"))

ALL_ATTRIBUTES = [
    "gender",
    "department",
    "color",
    "pattern",
    "style",
    "fit",
    "occasion",
    "sleeve_type",
    "neckline",
    "length",
    "piece_count",
]

DEFAULT_ATTR_THRESHOLDS: dict[str, float] = {
    "department": 0.55,
    "gender": 0.60,
    "color": 0.42,
    "pattern": 0.48,
    "style": 0.50,
    "fit": 0.45,
    "occasion": 0.48,
    "sleeve_type": 0.48,
    "neckline": 0.42,
    "length": 0.55,
    "piece_count": 0.60,
}

SELLER_ONLY_ATTRIBUTES = [
    "size",
    "fabric_composition",
    "condition",
    "measurements",
    "brand_authenticity",
]

# Garment-aware attribute applicability: prevent irrelevant dress-scale length/neckline/sleeve on bottoms
# and multi-piece 2/3 count on single-garment categories
NON_APPLICABLE_BY_CATEGORY: dict[str, set[str]] = {
    "bottoms": {"neckline", "sleeve_type", "length", "piece_count"},
    "outerwear": {"piece_count", "length"},
    "tops": {"piece_count", "length"},
    "dresses_gowns": {"piece_count"},
}

LENGTH_SCALES_BY_CATEGORY: dict[str, list[str]] = {
    "dresses_gowns": ["mini", "midi", "maxi"],
    "bottoms": ["cropped", "full_length", "shorts_length"],
}

ALLOWED_MIME_TYPES = {
    "image/jpeg",
    "image/jpg",
    "image/png",
    "image/webp",
}
