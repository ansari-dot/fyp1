"""
Recommendation / Ranking Routes
=================================
POST /api/query/attributes  — context-aware dynamic & canonical attribute extraction
POST /api/rank              — rank candidate items against query embedding using hybrid search
POST /api/embed-item        — generate + return product embedding with version metadata
"""

from flask import Blueprint, request, jsonify
import logging

from services.nlp_service import NLService
from services.similarity_service import SimilarityService
from config.ranking_config import RankingConfig

logger = logging.getLogger(__name__)
recommendation_bp = Blueprint('recommendation', __name__)

_nlp = NLService()
_sim = SimilarityService()


# ─────────────────────────────────────────────────────────────────────────────
# Attribute extraction
# ─────────────────────────────────────────────────────────────────────────────

@recommendation_bp.route('/api/query/attributes', methods=['POST'])
def extract_query_attributes():
    """
    Extract structured attributes (category, color, sleeveLength, pattern, occasion,
    season, gender, condition, size) from a natural language query using semantic similarity.

    Supports:
      1. Zero-shot canonical taxonomy extraction (when only 'query' is sent).
      2. Dynamic value list matching (for backward compatibility when lists are sent).
    """
    data = request.get_json(silent=True)

    if not data or 'query' not in data:
        return jsonify({"error": "Missing 'query' field"}), 400

    query = data['query']
    if not query or not isinstance(query, str) or not query.strip():
        return jsonify({"error": "Query must be a non-empty string"}), 400

    categories = data.get('categories', [])
    colors     = data.get('colors', [])
    conditions = data.get('conditions', [])
    genders    = data.get('genders', [])
    seasons    = data.get('seasons', [])
    occasions  = data.get('occasions', [])

    # Dynamic value list path (backward compatibility)
    if any([categories, colors, conditions, genders, seasons, occasions]):
        threshold = float(data.get('threshold', 0.75))
        result = {}

        if categories:
            matches = _nlp.match_attribute(query, categories)
            result['category'] = [{'name': m['name'], 'score': round(m['score'], 4)} for m in matches[:5]]

        if colors:
            matches = _nlp.match_attribute(query, colors)
            result['color'] = [{'name': m['name'], 'score': round(m['score'], 4)} for m in matches if m['score'] >= threshold]

        if conditions:
            matches = _nlp.match_attribute(query, conditions)
            result['condition'] = [{'name': m['name'], 'score': round(m['score'], 4)} for m in matches if m['score'] >= threshold]

        if genders:
            matches = _nlp.match_attribute(query, genders)
            result['gender'] = [{'name': m['name'], 'score': round(m['score'], 4)} for m in matches if m['score'] >= threshold]

        if seasons:
            matches = _nlp.match_attribute(query, seasons)
            result['season'] = [{'name': m['name'], 'score': round(m['score'], 4)} for m in matches if m['score'] >= threshold]

        if occasions:
            matches = _nlp.match_attribute(query, occasions)
            result['occasion'] = [{'name': m['name'], 'score': round(m['score'], 4)} for m in matches if m['score'] >= threshold]

        return jsonify(result)

    # Canonical taxonomy attribute extraction path
    try:
        extracted = _nlp.extract_attributes(query.strip())
        return jsonify(extracted)
    except Exception as e:
        logger.error(f"[EXTRACT-ATTRIBUTES] Failed: {e}")
        return jsonify({"error": str(e)}), 500


# ─────────────────────────────────────────────────────────────────────────────
# Ranking
# ─────────────────────────────────────────────────────────────────────────────

@recommendation_bp.route('/api/rank', methods=['POST'])
def rank_items():
    """
    Rank candidate items against a pre-computed query embedding using multi-signal hybrid scoring.
    """
    data = request.get_json(silent=True)

    if not data or 'query_embedding' not in data or 'items' not in data:
        return jsonify({"error": "Missing required fields: query_embedding, items"}), 400

    query_embedding = data['query_embedding']
    items           = data['items']
    top_n           = data.get('top_n')
    query_text      = data.get('query_text')
    include_exp     = data.get('include_explanation', True)

    if not isinstance(query_embedding, list) or not items:
        return jsonify({"error": "Invalid input format"}), 400

    try:
        rankings = _sim.rank_items(
            query_embedding,
            items,
            top_n=top_n,
            query_text=query_text,
            include_explanation=include_exp
        )
        return jsonify({
            "rankings": rankings,
            "model_metadata": {
                "name": RankingConfig.MODEL_NAME,
                "version": RankingConfig.EMBEDDING_VERSION
            }
        })
    except Exception as e:
        logger.error(f"[RANK] Failed: {e}")
        return jsonify({"error": str(e)}), 500


# ─────────────────────────────────────────────────────────────────────────────
# Product embedding generation
# ─────────────────────────────────────────────────────────────────────────────

@recommendation_bp.route('/api/embed-item', methods=['POST'])
def embed_item():
    """
    Generate a MiniLM embedding for a product's semantic text or item attributes dictionary.
    """
    data = request.get_json(silent=True)
    if not data:
        return jsonify({"error": "Missing request payload"}), 400

    text = data.get('semantic_text')
    item_dict = data.get('item')

    if not text and item_dict and isinstance(item_dict, dict):
        text = _nlp.build_semantic_text(item_dict)

    if not text or not isinstance(text, str) or not text.strip():
        return jsonify({"error": "semantic_text or item object must be provided"}), 400

    try:
        embedding = _nlp.generate_embedding(text.strip())
        return jsonify({
            "embedding": embedding,
            "dimensions": len(embedding),
            "model_name": RankingConfig.MODEL_NAME,
            "embedding_version": RankingConfig.EMBEDDING_VERSION
        })
    except Exception as e:
        logger.error(f"[EMBED-ITEM] Failed: {e}")
        return jsonify({"error": str(e)}), 500