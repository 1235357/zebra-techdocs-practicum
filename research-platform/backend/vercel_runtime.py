"""Explicit public/Preview separation; unknown environments remain unavailable."""
import os
from pathlib import Path

from .app import create_unavailable_preview_app
from .contracts import StartupError

ROOT = Path(__file__).resolve().parents[1]
PUBLIC_HOST = "zebra-techdocs-practicum.vercel.app"
MEETING_DEMO_BRANCH = "dev/client-meeting-demo-20261023"
SOURCE_REVIEW_BRANCH = "dev/tc75-source-review-20261023"
RESEARCH_DEMO_BRANCH = "dev/docs-adequacy-20261023"
OBSERVATIONAL_DEMO_BRANCH = "dev/d2-external-approval-bindings-20261026"


def create_vercel_app(values=None):
    values = os.environ if values is None else values
    environment = values.get("VERCEL_ENV")
    if environment == "preview" and values.get("VERCEL_GIT_COMMIT_REF") == OBSERVATIONAL_DEMO_BRANCH:
        if values.get("VERCEL_PROJECT_PRODUCTION_URL") != PUBLIC_HOST:
            return create_unavailable_preview_app(ROOT / "frontend")
        try:
            from .public_demo import create_observational_demo_app
            return create_observational_demo_app(build_commit=values.get("VERCEL_GIT_COMMIT_SHA"))
        except (StartupError, OSError):
            return create_unavailable_preview_app(ROOT / "frontend")
    if (environment == "preview" and
            values.get("VERCEL_GIT_COMMIT_REF") in (MEETING_DEMO_BRANCH, SOURCE_REVIEW_BRANCH, RESEARCH_DEMO_BRANCH)):
        # Fixed public evidence only; no database configuration, migration or writes.
        try:
            from .public_demo import create_public_demo_app
            return create_public_demo_app(enable_original_snapshot=True)
        except (StartupError, OSError):
            return create_unavailable_preview_app(ROOT / "frontend")
    if environment == "preview":
        from .vercel_preview import create_vercel_preview_app
        return create_vercel_preview_app(values)
    if (environment == "production" and
            values.get("VERCEL_PROJECT_PRODUCTION_URL") == PUBLIC_HOST):
        # DATABASE_URL is neither read nor validated in the public branch.
        try:
            from .public_demo import create_public_demo_app
            # The approved forum showcase is limited to this exact main target.
            return create_public_demo_app(
                enable_original_snapshot=values.get("VERCEL_GIT_COMMIT_REF") == "main")
        except (StartupError, OSError):
            pass
    return create_unavailable_preview_app(ROOT / "frontend")
