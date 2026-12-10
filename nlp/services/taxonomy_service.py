"""
Taxonomy Service — Precomputed Vector Embeddings & Dynamic Matching
====================================================================
Generates and caches L2-normalized vector embeddings for canonical attribute
descriptions at boot. Uses vectorized dot products and generic fuzzy edit distance
for zero-shot semantic attribute extraction and confidence estimation.

STRICT RULE: Contains ZERO hardcoded keyword dictionaries, typo maps, or linguistic rules.
All matching is data-driven against the active product taxonomy.
"""

from typing import Dict, List, Any, Optional, Tuple
import numpy as np
import logging
import difflib

from config.attribute_taxonomy import ATTRIBUTE_TAXONOMY
from config.ranking_config import RankingConfig
from models.distilbert_loader import MiniLMLoader

logger = logging.getLogger(__name__)


class TaxonomyService:
    _instance: Optional['TaxonomyService'] = None

    def __new__(cls) -> 'TaxonomyService':
        if cls._instance is None:
            cls._instance = super().__new__(cls)
            cls._instance._initialized = False
        return cls._instance

    def __init__(self):
        if self._initialized:
            return

        self.loader = MiniLMLoader()
        self.taxonomy = ATTRIBUTE_TAXONOMY
        self.thresholds = RankingConfig.ATTRIBUTE_THRESHOLDS
        
        self.attr_key_map = {
            "COLOR": "color",
            "SLEEVE_LENGTH": "sleeveLength",
            "PATTERN": "pattern",
            "OCCASION": "occasion",
            "SEASON": "season",
            "GENDER": "gender",
            "CONDITION": "condition",
            "SIZE": "size",
            "MAIN_CATEGORY": "mainCategory"
        }

        self.cached_vectors: Dict[str, Dict[str, Any]] = {}
        self._precompute_attribute_embeddings()
        self._initialized = True

    def _precompute_attribute_embeddings(self) -> None:
        """Precompute and cache embeddings for canonical attribute descriptions."""
        logger.info("Precomputing taxonomy attribute embeddings...")

        for domain, values_dict in self.taxonomy.items():
            value_names = list(values_dict.keys())
            descriptions = [values_dict[v] for v in value_names]

            embeddings = self.loader.embed(descriptions)
            matrix = np.array(embeddings, dtype=np.float32)

            self.cached_vectors[domain] = {
                "values": value_names,
                "descriptions": descriptions,
                "matrix": matrix
            }

        logger.info(f"Taxonomy embeddings cached for {len(self.cached_vectors)} domains.")

    def _generic_fuzzy_match(self, query_str: str, domain_values: List[str]) -> Tuple[Optional[str], float]:
        """
        Generic unhardcoded SequenceMatcher fuzzy match against dynamic candidate vocabulary.
        Discovers typos like 'blak' -> 'black', 'forml' -> 'formal' dynamically.
        """
        if not query_str or not domain_values:
            return None, 0.0

        tokens = query_str.lower().split()
        best_match = None
        best_ratio = 0.0

        for token in tokens:
            if len(token) <= 2:
                continue
            matches = difflib.get_close_matches(token, domain_values, n=1, cutoff=0.68)
            if matches:
                matched_val = matches[0]
                ratio = difflib.SequenceMatcher(None, token, matched_val).ratio()
                if ratio > best_ratio:
                    best_ratio = ratio
                    best_match = matched_val

        return best_match, best_ratio

    def extract_attributes_from_vec(
        self,
        query_vec: np.ndarray,
        query_str: str = "",
        top_k: int = 5
    ) -> Dict[str, Any]:
        """
        Calculates similarity between query vector and cached attribute vectors,
        combining semantic vector proximity with generic sequence edit distance.
        """
        predictions: Dict[str, Any] = {}

        if query_vec is None or len(query_vec) == 0:
            return predictions

        norm_query_vec = query_vec / (np.linalg.norm(query_vec) + 1e-9)

        for domain, cache in self.cached_vectors.items():
            prop_name = self.attr_key_map.get(domain, domain.lower())
            value_names = cache["values"]
            matrix = cache["matrix"]

            # Vectorized dot product (cosine similarity)
            sem_scores = matrix.dot(norm_query_vec)

            # Generic fuzzy sequence match boost for noisy/typo tokens
            fuzzy_match, fuzzy_ratio = self._generic_fuzzy_match(query_str, value_names)

            combined_scores = np.copy(sem_scores)
            if fuzzy_match and fuzzy_match in value_names:
                idx = value_names.index(fuzzy_match)
                # Boost semantic score dynamically if generic fuzzy edit distance matches
                combined_scores[idx] += (fuzzy_ratio * 0.25)

            sorted_indices = np.argsort(combined_scores)[::-1]
            candidates = []

            for idx in sorted_indices[:top_k]:
                candidates.append({
                    "value": value_names[idx],
                    "confidence": float(combined_scores[idx]),
                    "semantic_score": float(sem_scores[idx])
                })

            top_candidate = candidates[0] if candidates else {"value": None, "confidence": 0.0}
            threshold = self.thresholds.get(prop_name, 0.40)

            is_match = top_candidate["confidence"] >= threshold
            constraint_type = "HARD" if is_match else ("SOFT" if top_candidate["confidence"] >= (threshold * 0.70) else "NONE")

            predictions[prop_name] = {
                "value": top_candidate["value"] if is_match else None,
                "confidence": top_candidate["confidence"],
                "candidates": candidates,
                "constraint_type": constraint_type,
                "threshold_applied": threshold
            }

        return predictions

    def match_dynamic_attribute(
        self,
        query_vec: np.ndarray,
        options: List[Dict[str, str]]
    ) -> List[Dict[str, Any]]:
        """Dynamically matches query vector against ad-hoc value list from database."""
        if not options:
            return []

        texts_to_embed = []
        item_names = []

        for item in options:
            if isinstance(item, dict):
                desc = item.get("description", "")
                name = item.get("name", "")
                text = f"{name} - {desc}" if desc and desc != name else name
            else:
                text = str(item)
                name = text
            texts_to_embed.append(text)
            item_names.append(name)

        embeddings = self.loader.embed(texts_to_embed)
        matrix = np.array(embeddings, dtype=np.float32)
        norm_query_vec = query_vec / (np.linalg.norm(query_vec) + 1e-9)

        scores = matrix.dot(norm_query_vec)

        results = [
            {"name": item_names[i], "score": float(scores[i])}
            for i in range(len(item_names))
        ]
        results.sort(key=lambda x: x["score"], reverse=True)
        return results

    def compute_attribute_compatibility(
        self,
        query_predictions: Dict[str, Any],
        product: Dict[str, Any]
    ) -> Tuple[float, float, Dict[str, float]]:
        """Evaluates attribute match & mismatch penalty dynamically against product attributes."""
        match_scores: List[float] = []
        penalties: List[float] = []
        details: Dict[str, float] = {}

        for prop_name, pred in query_predictions.items():
            conf = pred["confidence"]
            top_val = pred["candidates"][0]["value"] if pred["candidates"] else None
            threshold = pred["threshold_applied"]
            constraint = pred["constraint_type"]

            prod_val = product.get(prop_name)
            if not prod_val:
                if prop_name == "mainCategory":
                    prod_val = product.get("category")
                elif prop_name == "sleeveLength":
                    prod_val = product.get("sleeve")

            if not prod_val:
                continue

            prod_val_str = str(prod_val).lower().strip()

            if constraint == "HARD":
                if top_val and prod_val_str == top_val.lower():
                    details[f"{prop_name}Match"] = 1.0
                    match_scores.append(conf)
                else:
                    details[f"{prop_name}Match"] = 0.0
                    mismatch = (conf - threshold + 0.1) * RankingConfig.MISMATCH_PENALTY_FACTOR
                    penalties.append(mismatch)

            elif constraint == "SOFT":
                if top_val and prod_val_str == top_val.lower():
                    details[f"{prop_name}Match"] = 0.7
                    match_scores.append(conf * 0.7)

        avg_attr_score = float(np.mean(match_scores)) if match_scores else 0.0
        total_penalty = float(np.sum(penalties)) if penalties else 0.0

        return avg_attr_score, total_penalty, details
