"""Vercel entrypoint: public read-only production or independently protected Preview."""
from backend.vercel_runtime import create_vercel_app

app = create_vercel_app()
