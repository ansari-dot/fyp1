"""
NLP Service — Advanced MiniLM Semantic Search & Dynamic Attribute Understanding
================================================================================
Handles query embeddings, structured product document representation,
negation extraction, dynamic attribute matching, and zero-shot
taxonomy candidate predictions.

STRICT RULE: Contains ZERO hardcoded keyword dictionaries, typo maps, or linguistic rules.
"""

from typing import List, Dict, Any, Tuple
import numpy as np
import logging

from models.distilbert_loader import MiniLMLoader
from config.ranking_config import RankingConfig
from utils.text_normalizer import TextNormalizer
from services.taxonomy_service import TaxonomyService

logger = logging.getLogger(__name__)


class NLService:
    def __init__(self):
        self.loader = MiniLMLoader()
        self.taxonomy_service = TaxonomyService()

    # ------------------------------------------------------------------ #
    #  Single & Batch Embeddings                                         #
    # ------------------------------------------------------------------ #

    def generate_embedding(self, text: str) -> List[float]:
        """Encode a single text string into a 384-dim L2-normalized float list."""
        if not text or not isinstance(text, str):
            raise ValueError("Text must be a non-empty string")
        norm_text = TextNormalizer.normalize(text)
        return self.loader.embed_one(norm_text if norm_text else text.strip())

    def generate_embeddings(self, texts: List[str]) -> List[List[float]]:
        """Encode a list of text strings into 384-dim L2-normalized float lists."""
        if not texts:
            return []
        cleaned = [TextNormalizer.normalize(t) if t else "" for t in texts]
        return self.loader.embed(cleaned)

    # ------------------------------------------------------------------ #
    #  Structured Product Semantic Document Generator                    #
    # ------------------------------------------------------------------ #

    def build_semantic_text(self, item: Dict[str, Any]) -> str:
        """
        Converts a product's structured attributes, title, and description into
        a rich semantic document for optimal transformer embedding.
        """
        title = item.get("title", "")
        cat = item.get("mainCategory") or item.get("category", "")
        brand = item.get("brand", "")
        color = item.get("color", "")
        sleeve = item.get("sleeveLength") or item.get("sleeve", "")
        pattern = item.get("pattern", "")
        occasion = item.get("occasion", "")
        season = item.get("season", "")
        gender = item.get("gender", "")
        condition = item.get("condition", "")
        desc = item.get("description", "")
        loc = item.get("location", "")

        parts = ["Clothing item."]
        if title:
            parts.append(f"Title: {title}.")
        if cat:
            parts.append(f"Category: {cat}.")
        if brand:
            parts.append(f"Brand: {brand}.")
        if color:
            parts.append(f"Color: {color}.")
        if sleeve:
            parts.append(f"Sleeve length: {sleeve}.")
        if pattern:
            parts.append(f"Pattern: {pattern}.")
        if occasion:
            parts.append(f"Suitable occasion: {occasion}.")
        if season:
            parts.append(f"Season: {season}.")
        if gender:
            parts.append(f"Gender: {gender}.")
        if condition:
            cond_str = str(condition).replace('_', ' ')
            parts.append(f"Condition: {cond_str}.")
        if loc:
            parts.append(f"Location: {loc}.")
        if desc:
            parts.append(f"Description: {desc}.")

        return " ".join(parts)

    # ------------------------------------------------------------------ #
    #  Context-Aware Attribute Extraction & Negation Detection           #
    # ------------------------------------------------------------------ #

    def extract_attributes(self, query: str) -> Dict[str, Any]:
        """
        Extracts structured attribute candidates, confidence scores, constraint types,
        and negated terms from a natural language search query.
        """
        if not query or not isinstance(query, str):
            return {"attributes": {}, "negated_terms": [], "positive_query": ""}

        positive_query, negated_terms = TextNormalizer.extract_negations(query)
        query_vec = np.array(self.generate_embedding(positive_query), dtype=np.float32)

        attribute_predictions = self.taxonomy_service.extract_attributes_from_vec(
            query_vec, query_str=positive_query, top_k=RankingConfig.TOP_K_CANDIDATES
        )

        return {
            "attributes": attribute_predictions,
            "negated_terms": negated_terms,
            "positive_query": positive_query,
            "query_embedding": query_vec.tolist(),
            "model_metadata": {
                "name": RankingConfig.MODEL_NAME,
                "version": RankingConfig.EMBEDDING_VERSION,
                "dimensions": RankingConfig.EMBEDDING_DIM
            }
        }

    # ------------------------------------------------------------------ #
    #  Dynamic Attribute Matcher (Backward Compatibility)                #
    # ------------------------------------------------------------------ #

    def match_attribute(
        self,
        query: str,
        values: List[Dict[str, str]]
    ) -> List[Dict[str, Any]]:
        """
        Matches query against a list of dynamic attribute option dicts.
        Maintains complete API compatibility for existing POST /api/query/attributes.
        """
        if not query or not values:
            return []

        positive_query, _ = TextNormalizer.extract_negations(query)
        query_vec = np.array(self.generate_embedding(positive_query), dtype=np.float32)
        return self.taxonomy_service.match_dynamic_attribute(query_vec, values)
