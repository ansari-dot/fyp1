"""Production Flask REST API server for the ReWearX AI Engine."""

from __future__ import annotations

import base64
import binascii
import hashlib
import logging
import time
from pathlib import Path
from typing import Any

from flask import Flask, Response, jsonify, request, send_from_directory
from flask_cors import CORS
from PIL import UnidentifiedImageError

from .config import (
    ALLOWED_MIME_TYPES,
    API_KEY,
    CORS_ORIGINS,
    MAX_BATCH_SIZE,
    MAX_CONTENT_LENGTH_BYTES,
)
from .predictor import ClothingPredictor

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
)
logger = logging.getLogger("rewearx.ai_engine")


class ApiError(Exception):
    """Structured HTTP API error."""

    def __init__(self, status_code: int, code: str, message: str) -> None:
        super().__init__(message)
        self.status_code = status_code
        self.code = code
        self.message = message


def _has_valid_image_magic(buf: bytes) -> bool:
    if not buf or len(buf) < 12:
        return False
    if buf[0] == 0xFF and buf[1] == 0xD8 and buf[2] == 0xFF:  # JPEG
        return True
    if buf[:4] == b"\x89PNG":  # PNG
        return True
    if buf[:4] == b"RIFF" and buf[8:12] == b"WEBP":  # WebP
        return True
    return False


def _decode_base64_image(raw_b64: str) -> bytes:
    if not isinstance(raw_b64, str) or not raw_b64.strip():
        raise ApiError(400, "INVALID_REQUEST", "Empty image_base64 payload.")
    payload = raw_b64.strip()
    if payload.startswith("data:") and "," in payload:
        payload = payload.split(",", 1)[1]
    try:
        img_bytes = base64.b64decode(payload, validate=True)
    except (binascii.Error, ValueError) as exc:
        raise ApiError(400, "INVALID_BASE64", f"Invalid base64 image data: {exc}") from exc
    if len(img_bytes) > MAX_CONTENT_LENGTH_BYTES:
        raise ApiError(413, "FILE_TOO_LARGE", "Decoded image exceeds max size limit.")
    if not _has_valid_image_magic(img_bytes):
        raise ApiError(422, "INVALID_IMAGE", "Decoded payload is not a valid JPEG, PNG, or WEBP image.")
    return img_bytes


def _extract_single_image_bytes() -> bytes:
    content_type = (request.content_type or "").split(";")[0].strip().lower()

    if content_type == "multipart/form-data":
        file_obj = request.files.get("image") or request.files.get("file")
        if file_obj is None:
            raise ApiError(400, "INVALID_REQUEST", "Missing 'image' or 'file' in multipart form data.")
        img_bytes = file_obj.read()
        if not img_bytes:
            raise ApiError(400, "INVALID_REQUEST", "Uploaded image file is empty.")
        if not _has_valid_image_magic(img_bytes):
            raise ApiError(422, "INVALID_IMAGE", "Uploaded file is not a valid JPEG, PNG, or WEBP image.")
        return img_bytes

    if content_type == "application/json":
        body = request.get_json(silent=True)
        if not isinstance(body, dict) or "image_base64" not in body:
            raise ApiError(400, "INVALID_REQUEST", "JSON body must include 'image_base64'.")
        return _decode_base64_image(body["image_base64"])

    if content_type in ALLOWED_MIME_TYPES:
        img_bytes = request.get_data()
        if not _has_valid_image_magic(img_bytes):
            raise ApiError(422, "INVALID_IMAGE", "Request body is not a valid JPEG, PNG, or WEBP image.")
        return img_bytes

    raise ApiError(
        415,
        "UNSUPPORTED_MEDIA_TYPE",
        "Use multipart/form-data ('image'), application/json ('image_base64'), or raw image/jpeg|png|webp.",
    )


def _check_api_key() -> None:
    if not API_KEY:
        return
    header_key = request.headers.get("X-API-Key", "").strip()
    auth_header = request.headers.get("Authorization", "").strip()
    bearer_key = auth_header[7:].strip() if auth_header.lower().startswith("bearer ") else ""
    if header_key != API_KEY and bearer_key != API_KEY:
        raise ApiError(401, "UNAUTHORIZED", "Invalid or missing API key.")


def create_app(predictor: ClothingPredictor | None = None) -> Flask:
    """Create and configure the production Flask application."""
    app = Flask(__name__)
    app.config["MAX_CONTENT_LENGTH"] = MAX_CONTENT_LENGTH_BYTES

    origins: Any = "*" if CORS_ORIGINS == "*" else [o.strip() for o in CORS_ORIGINS.split(",") if o.strip()]
    CORS(app, resources={r"/*": {"origins": origins}})

    started_at = time.time()
    engine = predictor if predictor is not None else ClothingPredictor()
    logger.info(
        "Loaded ReWearX AI Engine (%s) on %s with %d product types and %d attribute heads",
        engine.model_version,
        engine.device,
        len(engine.supported_types),
        len(engine.trained_attributes),
    )

    @app.errorhandler(ApiError)
    def handle_api_error(err: ApiError) -> tuple[Response, int]:
        return jsonify({"error": err.code, "message": err.message}), err.status_code

    @app.errorhandler(413)
    def handle_too_large(_err: Any) -> tuple[Response, int]:
        return jsonify({"error": "FILE_TOO_LARGE", "message": "Payload exceeds maximum allowed size."}), 413

    @app.errorhandler(404)
    def handle_not_found(_err: Any) -> tuple[Response, int]:
        return jsonify({"error": "NOT_FOUND", "message": "Endpoint not found."}), 404

    @app.errorhandler(Exception)
    def handle_unexpected(err: Exception) -> tuple[Response, int]:
        logger.exception("Unhandled server error: %s", err)
        return jsonify({"error": "INTERNAL_ERROR", "message": "Internal inference error."}), 500

    @app.get("/")
    def index() -> Any:
        if "text/html" in request.headers.get("Accept", ""):
            return send_from_directory(Path(__file__).parent / "static", "index.html")
        return jsonify({
            "service": "rewearx-ai-engine",
            "status": "ok",
            "model_version": engine.model_version,
            "endpoints": {
                "ui": "GET /ui",
                "health": "GET /v1/health",
                "metadata": "GET /v1/metadata",
                "predict": "POST /v1/predict",
                "predict_batch": "POST /v1/predict/batch",
            },
        }), 200

    @app.get("/ui")
    @app.get("/test")
    def test_ui() -> Response:
        return send_from_directory(Path(__file__).parent / "static", "index.html")

    @app.get("/health")
    @app.get("/v1/health")
    def health() -> tuple[Response, int]:
        return jsonify({
            "status": "ok",
            "model_version": engine.model_version,
            "dataset_version": engine.dataset_version,
            "checkpoint_sha256": engine.checkpoint_sha256,
            "device": engine.device,
            "supported_types_count": len(engine.supported_types),
            "trained_attributes": engine.trained_attributes,
            "uptime_seconds": round(time.time() - started_at, 2),
        }), 200

    @app.get("/v1/classes")
    @app.get("/v1/metadata")
    def metadata() -> tuple[Response, int]:
        _check_api_key()
        return jsonify(engine.get_metadata()), 200

    @app.post("/predict")
    @app.post("/v1/predict")
    def predict() -> tuple[Response, int]:
        _check_api_key()
        img_bytes = _extract_single_image_bytes()
        image_sha256 = hashlib.sha256(img_bytes).hexdigest()
        try:
            result = engine.predict_bytes(img_bytes)
        except (UnidentifiedImageError, OSError) as exc:
            raise ApiError(422, "INVALID_IMAGE", f"Could not decode image: {exc}") from exc
        result["image_id"] = image_sha256
        result["image_sha256"] = image_sha256
        return jsonify(result), 200

    @app.post("/v1/predict/batch")
    def predict_batch() -> tuple[Response, int]:
        _check_api_key()
        content_type = (request.content_type or "").split(";")[0].strip().lower()
        items: list[tuple[int, bytes]] = []

        if content_type == "multipart/form-data":
            files = request.files.getlist("images") or request.files.getlist("files")
            if not files:
                raise ApiError(400, "INVALID_REQUEST", "Provide 'images' or 'files' in multipart form data.")
            if len(files) > MAX_BATCH_SIZE:
                raise ApiError(400, "BATCH_TOO_LARGE", f"Maximum batch size is {MAX_BATCH_SIZE} images.")
            for idx, f in enumerate(files):
                items.append((idx, f.read()))
        elif content_type == "application/json":
            body = request.get_json(silent=True)
            if not isinstance(body, dict) or not isinstance(body.get("images"), list) or not body["images"]:
                raise ApiError(400, "INVALID_REQUEST", "JSON body must include a non-empty 'images' array.")
            if len(body["images"]) > MAX_BATCH_SIZE:
                raise ApiError(400, "BATCH_TOO_LARGE", f"Maximum batch size is {MAX_BATCH_SIZE} images.")
            for idx, b64 in enumerate(body["images"]):
                items.append((idx, _decode_base64_image(b64)))
        else:
            raise ApiError(415, "UNSUPPORTED_MEDIA_TYPE", "Batch endpoint accepts multipart/form-data or application/json.")

        results: list[dict[str, Any]] = []
        for idx, img_bytes in items:
            if not _has_valid_image_magic(img_bytes):
                results.append({"index": idx, "error": "INVALID_IMAGE", "message": "Invalid JPEG, PNG, or WEBP image."})
                continue
            try:
                pred = engine.predict_bytes(img_bytes)
                pred["image_id"] = hashlib.sha256(img_bytes).hexdigest()
                pred["index"] = idx
                pred["image_sha256"] = hashlib.sha256(img_bytes).hexdigest()
                results.append(pred)
            except (UnidentifiedImageError, OSError) as exc:
                results.append({"index": idx, "error": "INVALID_IMAGE", "message": f"Could not decode image: {exc}"})

        return jsonify({"count": len(results), "results": results}), 200

    return app
