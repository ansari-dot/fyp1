import sys
import os
os.environ["HF_HOME"] = os.getenv("HF_HOME", os.path.expanduser("~/.cache/huggingface"))

from flask import Flask, jsonify
from flask_cors import CORS
from flask_restx import Api, Resource, fields
import logging

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from config import Config
from config.ranking_config import RankingConfig
from models.distilbert_loader import MiniLMLoader
from services.nlp_service import NLService
from services.similarity_service import SimilarityService
from services.taxonomy_service import TaxonomyService

os.makedirs(Config.LOG_DIR, exist_ok=True)

logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s',
    handlers=[
        logging.FileHandler(Config.LOG_FILE),
        logging.StreamHandler(sys.stdout)
    ]
)
logger = logging.getLogger(__name__)

# ── Eager model & taxonomy warm-up ─────────────────────────────────────────
logger.info("=" * 60)
logger.info("ReWearX AI Service starting...")
logger.info(f"Configured model    : {Config.MODEL_NAME}")
logger.info(f"Embedding version   : {RankingConfig.EMBEDDING_VERSION}")
try:
    _loader = MiniLMLoader()
    _test   = _loader.embed_one("warm up")
    logger.info(f"Model loaded OK — embedding dimension: {len(_test)}")
    _taxonomy = TaxonomyService()
    logger.info("Taxonomy embeddings warm-up complete!")
except Exception as _e:
    logger.error(f"Service warm-up FAILED: {_e}")
logger.info("=" * 60)


def create_app():
    app = Flask(__name__)
    CORS(app)
    
    api = Api(
        app,
        version='5.0.0',
        title='ReWearX Advanced AI/NLP Search API',
        doc='/api/docs'
    )
    
    health_ns = api.namespace('health', description='Health check')
    
    @health_ns.route('/')
    class HealthCheck(Resource):
        def get(self):
            return {
                "status": "running",
                "model_name": Config.MODEL_NAME,
                "embedding_version": RankingConfig.EMBEDDING_VERSION,
                "embedding_dim": Config.EMBEDDING_DIM
            }
    
    query_ns = api.namespace('query', description='Dynamic and taxonomy attribute extraction')
    
    query_request = query_ns.model('QueryRequest', {
        'query': fields.String(required=True),
        'categories': fields.List(fields.Raw),
        'colors': fields.List(fields.Raw),
        'conditions': fields.List(fields.Raw),
        'genders': fields.List(fields.Raw),
        'seasons': fields.List(fields.Raw),
        'occasions': fields.List(fields.Raw),
        'threshold': fields.Float(default=0.45)
    })
    
    @query_ns.route('/attributes')
    class QueryAttributesResource(Resource):
        @query_ns.expect(query_request, validate=True)
        @query_ns.response(200, 'Success')
        @query_ns.response(400, 'Validation Error')
        def post(self):
            data = query_ns.payload
            query = data['query']
            categories = data.get('categories', [])
            colors = data.get('colors', [])
            conditions = data.get('conditions', [])
            genders = data.get('genders', [])
            seasons = data.get('seasons', [])
            occasions = data.get('occasions', [])
            
            nlp_service = NLService()
            
            if any([categories, colors, conditions, genders, seasons, occasions]):
                result = {}
                threshold = data.get('threshold', 0.45)
                if categories:
                    matches = nlp_service.match_attribute(query, categories)
                    result['category'] = [{'name': m['name'], 'score': m['score']} for m in matches if m['score'] >= threshold]
                if colors:
                    matches = nlp_service.match_attribute(query, colors)
                    result['color'] = [{'name': m['name'], 'score': m['score']} for m in matches if m['score'] >= threshold]
                if conditions:
                    matches = nlp_service.match_attribute(query, conditions)
                    result['condition'] = [{'name': m['name'], 'score': m['score']} for m in matches if m['score'] >= threshold]
                if genders:
                    matches = nlp_service.match_attribute(query, genders)
                    result['gender'] = [{'name': m['name'], 'score': m['score']} for m in matches if m['score'] >= threshold]
                if seasons:
                    matches = nlp_service.match_attribute(query, seasons)
                    result['season'] = [{'name': m['name'], 'score': m['score']} for m in matches if m['score'] >= threshold]
                if occasions:
                    matches = nlp_service.match_attribute(query, occasions)
                    result['occasion'] = [{'name': m['name'], 'score': m['score']} for m in matches if m['score'] >= threshold]
                return result
            
            return nlp_service.extract_attributes(query)
    
    from routes.health import health_bp
    from routes.extract import extract_bp
    from routes.similarity import similarity_bp
    from routes.recommendation import recommendation_bp
    
    app.register_blueprint(health_bp)
    app.register_blueprint(extract_bp)
    app.register_blueprint(similarity_bp)
    app.register_blueprint(recommendation_bp)
    
    @app.route('/')
    def ai_root_index():
        return jsonify({
            "status": "running",
            "service": "ReWearX AI/NLP Microservice",
            "docs": "/api/docs",
            "health": "/health/"
        })

    return app

app = create_app()

if __name__ == '__main__':
    logger.info(f"Starting ReWearX AI Service with {Config.MODEL_NAME}...")
    app.run(host=Config.HOST, port=Config.PORT, debug=False)
