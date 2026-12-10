"""Explicit public/Preview separation; unknown environments remain unavailable."""
import os
from pathlib import Path

from .app import create_unavailable_preview_app
from .contracts import StartupError

ROOT = Path(__file__).resolve().parents[1]
PUBLIC_HOST = "zebra-techdocs-practicum.vercel.app"
MEETING_DEMO_BRANCH = "dev/client-meeting-demo-20261023"
MIRROR_BRANCH = "dev/forum-mirror-overlay-20261026"
FORUM_MAINTAINER_BRANCH = "dev/forum-maintainer-case-20261026"
SOURCE_REVIEW_BRANCH = "dev/tc75-source-review-20261023"
MAIN_ROUTING_REVIEW_BRANCH = "dev/main-mobile-evidence-local-20261109"
MOBILE_EVIDENCE_BRANCH = "dev/mobile-evidence-view-20261106"
SOURCE_CONTEXT_BRANCH = "dev/datawedge-source-context-20261110"
READ_ONLY_REVIEW_BRANCHES = (
    "dev/http-smoke-guard-20261106",
    "dev/mobile-software-evidence-20261106",
)


def _unavailable_review_app():
    # No fixed assets are reopened on a failed or mismatched review deployment.
    from fastapi import FastAPI
    from .app import SECURITY_HEADERS, _error
    app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)

    @app.middleware("http")
    async def unavailable(_request, _call_next):
        response = _error(503, "STORAGE_UNAVAILABLE", "Review preview is unavailable.")
        response.headers.update(SECURITY_HEADERS)
        return response

    return app


def create_vercel_app(values=None):
    values = os.environ if values is None else values
    # This review branch never serves evidence or reads persistence configuration.
    if values.get("VERCEL_GIT_COMMIT_REF") == MAIN_ROUTING_REVIEW_BRANCH:
        return _unavailable_review_app()
    environment = values.get("VERCEL_ENV")
    if (environment == "preview" and
            values.get("VERCEL_GIT_COMMIT_REF") in (*READ_ONLY_REVIEW_BRANCHES, MOBILE_EVIDENCE_BRANCH, SOURCE_CONTEXT_BRANCH)):
        # These exact review branches must never read Preview database config,
        # even if project metadata is missing, incorrect, or asset loading fails.
        if values.get("VERCEL_PROJECT_PRODUCTION_URL") != PUBLIC_HOST:
            return _unavailable_review_app()
        try:
            if values.get("VERCEL_GIT_COMMIT_REF") in (MOBILE_EVIDENCE_BRANCH, SOURCE_CONTEXT_BRANCH):
                from .mobile_evidence import create_mobile_evidence_app
                return create_mobile_evidence_app()
            from .public_demo import create_public_demo_app
            return create_public_demo_app(enable_original_snapshot=False)
        except (StartupError, OSError):
            return _unavailable_review_app()
    if (environment == "preview" and
            values.get("VERCEL_GIT_COMMIT_REF") in (MEETING_DEMO_BRANCH, SOURCE_REVIEW_BRANCH, FORUM_MAINTAINER_BRANCH, MIRROR_BRANCH)):
        # Fixed public evidence only; no database configuration, migration or writes.
        try:
            from .public_demo import create_public_demo_app
            return create_public_demo_app(enable_original_snapshot=True)
        except (StartupError, OSError):
            return create_unavailable_preview_app(ROOT / "frontend")
    if (environment == "preview" and
            values.get("VERCEL_GIT_COMMIT_REF") in ("dev/zebra-inline-figure-20261124", "dev/customer-report-swiss-preview-20261209", "dev/customer-no-install-walkthrough-20261209")):
        # This existing presentation branch is a public, read-only review only.
        # Never initialize persistent Preview storage on this branch.
        if values.get("VERCEL_PROJECT_PRODUCTION_URL") != PUBLIC_HOST:
            return _unavailable_review_app()
        try:
            from .mobile_evidence import create_mobile_evidence_app
            return create_mobile_evidence_app(enable_original_snapshot=True, enable_workflow_coverage=True, enable_public_reader=True)
        except (StartupError, OSError):
            return _unavailable_review_app()
    if environment == "preview":
        from .vercel_preview import create_vercel_preview_app
        return create_vercel_preview_app(values)
    if (environment == "production" and
            values.get("VERCEL_PROJECT_PRODUCTION_URL") == PUBLIC_HOST):
        # DATABASE_URL is neither read nor validated in the public branch.
        try:
            if values.get("VERCEL_GIT_COMMIT_REF") == "main":
                from .mobile_evidence import create_mobile_evidence_app
                return create_mobile_evidence_app(enable_original_snapshot=True, enable_workflow_coverage=True, enable_public_reader=True)
            from .public_demo import create_public_demo_app
            return create_public_demo_app(enable_original_snapshot=False)
        except (StartupError, OSError):
            pass
    return create_unavailable_preview_app(ROOT / "frontend")
