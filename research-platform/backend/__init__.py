"""Local research API. Importing this package does not create a database."""

from .app import create_app

__all__ = ["create_app"]
