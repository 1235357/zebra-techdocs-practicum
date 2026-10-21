"""Vercel FastAPI entrypoint: Preview only; import never connects or migrates."""
from backend.vercel_preview import create_vercel_preview_app

app = create_vercel_preview_app()
