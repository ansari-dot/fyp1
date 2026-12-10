"""
Hybrid Search & Ranking Engine
==============================
Implements multi-signal hybrid scoring combining:
  - Vector semantic similarity
  - Semantic attribute compatibility & candidate matching
  - Title & Category alignment
  - Exact token match boost
  - Negative constraint penalties
  - Attribute mismatch penalties
  - Explainable scoring breakdown
"""

from typing import List, Dict, Any, Optional
import numpy as np
import logging
import re

from models.distilbert_loader import MiniLMLoader
from config.ranking_config import RankingConfig
from services.taxonomy_service import TaxonomyService
from services.nlp_service import NLService
from utils.text_normalizer import TextNormalizer

logger = logging.getLogger(__name__)


class SimilarityService:
    def __init__(self):
        self.loader = MiniLMLoader()
        self.taxonomy_service = TaxonomyService()
        self.nlp_service = NLService()

    def rank_items(
        self,
        query_embedding: List[float],
        items: List[Dict[str, Any]],
        top_n: Optional[int] = None,
        query_text: Optional[str] = None,
        include_explanation: bool = True
    ) -> List[Dict[str, Any]]:
        """
        Ranks candidate items using multi-signal hybrid scoring.

        Supports:
          - Precomputed item embeddings (item["embedding"] or item["text_vector"])
          - Raw text embeddings (item["text"])
          - Structured attribute evaluation
          - Negation penalty & controlled attribute mismatch penalty
          - Detailed explainability breakdown
        """
        if not items:
            return []

        query_vec = np.array(query_embedding, dtype=np.float32)
        norm_query_vec = query_vec / (np.linalg.norm(query_vec) + 1e-9)

        # Extract semantic attribute predictions from query vector
        query_predictions = self.taxonomy_service.extract_attributes_from_vec(
            norm_query_vec, top_k=RankingConfig.TOP_K_CANDIDATES
        )

        # Parse negated terms if raw query text is provided
        positive_query, negated_terms = ("", [])
        if query_text:
            positive_query, negated_terms = TextNormalizer.extract_negations(query_text)

        query_tokens = set(t for t in re.split(r'[\s,.-]+', positive_query.lower()) if len(t) > 2)

        # Pre-process candidate product vectors
        item_vecs = []
        for item in items:
            vec = item.get("embedding") or item.get("text_vector")
            if not vec:
                # Build rich semantic text on the fly
                sem_text = item.get("text")
                if not sem_text:
                    sem_text = self.nlp_service.build_semantic_text(item)
                vec = self.loader.embed_one(sem_text)
            item_vecs.append(vec)

        item_matrix = np.array(item_vecs, dtype=np.float32)
        # Cosine similarity (dot product on normalized vectors)
        semantic_scores = item_matrix.dot(norm_query_vec)

        rankings = []
        for idx, item in enumerate(items):
            pid = item.get("id")
            sem_score = float(max(0.0, semantic_scores[idx]))

            # 1. Attribute compatibility & mismatch penalty
            attr_score, mismatch_pen, attr_details = self.taxonomy_service.compute_attribute_compatibility(
                query_predictions, item
            )

            # 2. Title match score
            title = str(item.get("title", "")).lower()
            title_tokens = set(t for t in re.split(r'[\s,.-]+', title) if len(t) > 2)
            title_overlap = len(query_tokens & title_tokens) / len(query_tokens) if query_tokens else 0.0

            # 3. Category match score
            cat = str(item.get("mainCategory") or item.get("category", "")).lower()
            top_cat_pred = query_predictions.get("mainCategory", {})
            top_cat_val = top_cat_pred.get("candidates", [{}])[0].get("value")
            category_match = 1.0 if (top_cat_val and cat and top_cat_val.lower() in cat) else 0.0

            # 4. Exact match score across full text
            full_text = str(item.get("text") or self.nlp_service.build_semantic_text(item)).lower()
            text_tokens = set(t for t in re.split(r'[\s,.-]+', full_text) if len(t) > 2)
            exact_overlap = len(query_tokens & text_tokens) / len(query_tokens) if query_tokens else 0.0

            # 5. Negation penalty calculation
            negation_pen = 0.0
            if negated_terms:
                for neg_term in negated_terms:
                    if neg_term.lower() in full_text:
                        negation_pen += RankingConfig.NEGATION_PENALTY

            # Weighted Hybrid Score Formula
            final_score = (
                (sem_score * RankingConfig.SEMANTIC_WEIGHT) +
                (attr_score * RankingConfig.ATTRIBUTE_WEIGHT) +
                (title_overlap * RankingConfig.TITLE_WEIGHT) +
                (category_match * RankingConfig.CATEGORY_WEIGHT) +
                (exact_overlap * RankingConfig.EXACT_MATCH_WEIGHT) -
                mismatch_pen -
                negation_pen
            )

            final_score = float(np.clip(final_score, 0.0, 1.0))

            res_entry = {
                "id": pid,
                "score": round(final_score, 4),
                "semantic_score": round(sem_score, 4)
            }

            if include_explanation:
                res_entry["explanation"] = {
                    "semantic": round(sem_score, 4),
                    "attributeMatch": round(attr_score, 4),
                    "titleMatch": round(title_overlap, 4),
                    "categoryMatch": round(category_match, 4),
                    "exactMatch": round(exact_overlap, 4),
                    "mismatchPenalty": round(mismatch_pen, 4),
                    "negationPenalty": round(negation_pen, 4),
                    **attr_details
                }

            rankings.append(res_entry)

        rankings.sort(key=lambda x: x["score"], reverse=True)
        if top_n is not None and top_n > 0:
            rankings = rankings[:top_n]

        return rankings

    def compute_similarity(
        self,
        query: str,
        items: List[Dict[str, Any]]
    ) -> List[Dict[str, Any]]:
        """
        Ranks candidate items given a raw natural language query string.
        Automatically generates query embedding and invokes hybrid search.
        """
        if not items:
            return []

        positive_query, _ = TextNormalizer.extract_negations(query)
        query_emb = self.nlp_service.generate_embedding(positive_query if positive_query else query)
        return self.rank_items(query_emb, items, query_text=query, include_explanation=True)
