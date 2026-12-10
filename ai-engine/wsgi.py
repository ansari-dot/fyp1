"""Production WSGI entry point using Waitress (Windows/cross-platform)."""

from __future__ import annotations

from waitress import serve

from app.config import HOST, PORT, WAITRESS_THREADS
from app.server import create_app

app = create_app()

if __name__ == "__main__":
    print(f"Starting ReWearX AI Engine (Waitress) on http://{HOST}:{PORT} with {WAITRESS_THREADS} threads...")
    serve(app, host=HOST, port=PORT, threads=WAITRESS_THREADS)
