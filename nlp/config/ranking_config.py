"""
ReWearX Ranking & NLP Configuration
====================================
Centralized thresholds, weights, and scoring rules for hybrid ranking,
attribute extraction, negation handling, and model versioning.
"""

import os

class RankingConfig:
    # Model Metadata
    MODEL_NAME = os.getenv("MODEL_NAME", "sentence-transformers/all-MiniLM-L6-v2")
    EMBEDDING_VERSION = os.getenv("EMBEDDING_VERSION", "rewearx-minilm-v1")
    EMBEDDING_DIM = 384

    # Per-Attribute Confidence Thresholds for Semantic Extraction
    ATTRIBUTE_THRESHOLDS = {
        "color": float(os.getenv("THRESHOLD_COLOR", "0.42")),
        "sleeveLength": float(os.getenv("THRESHOLD_SLEEVE", "0.45")),
        "pattern": float(os.getenv("THRESHOLD_PATTERN", "0.45")),
        "occasion": float(os.getenv("THRESHOLD_OCCASION", "0.42")),
        "season": float(os.getenv("THRESHOLD_SEASON", "0.42")),
        "gender": float(os.getenv("THRESHOLD_GENDER", "0.50")),
        "condition": float(os.getenv("THRESHOLD_CONDITION", "0.50")),
        "size": float(os.getenv("THRESHOLD_SIZE", "0.55")),
        "mainCategory": float(os.getenv("THRESHOLD_CATEGORY", "0.45")),
    }

    # Hybrid Search Weights
    SEMANTIC_WEIGHT = float(os.getenv("WEIGHT_SEMANTIC", "0.45"))
    ATTRIBUTE_WEIGHT = float(os.getenv("WEIGHT_ATTRIBUTE", "0.25"))
    TITLE_WEIGHT = float(os.getenv("WEIGHT_TITLE", "0.15"))
    CATEGORY_WEIGHT = float(os.getenv("WEIGHT_CATEGORY", "0.10"))
    EXACT_MATCH_WEIGHT = float(os.getenv("WEIGHT_EXACT_MATCH", "0.05"))

    # Constraint Penalties
    NEGATION_PENALTY = float(os.getenv("PENALTY_NEGATION", "0.35"))
    MISMATCH_PENALTY_FACTOR = float(os.getenv("PENALTY_MISMATCH", "0.25"))

    # Top-K candidate preservation count per attribute
    TOP_K_CANDIDATES = int(os.getenv("TOP_K_CANDIDATES", "5"))
