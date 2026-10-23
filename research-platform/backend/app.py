"""Shared bounded API with local persistence and unavailable Preview preparation."""

from pathlib import Path
import re
from urllib.parse import urlsplit

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse, Response
from starlette.concurrency import run_in_threadpool
from starlette.exceptions import HTTPException

from .contracts import StartupError, load_seed, strict_json
from .store import Store
from .storage import (AnalysisStore, IdempotencyConflictError, NotFoundError,
                      StorageUnavailableError, UnavailablePreviewStore)
from .preview_config import PreviewSettings, validate_preview_origin


MAX_BODY_BYTES = 20 * 1024
SECURITY_HEADERS = {
    "Content-Security-Policy": "default-src 'none'; script-src 'self'; style-src 'self'; "
                               "connect-src 'self'; img-src 'none'; font-src 'none'; "
                               "object-src 'none'; base-uri 'none'; form-action 'none'; "
                               "frame-ancestors 'none'",
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "no-referrer",
    "Cache-Control": "no-store",
    "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
}


class APIError(Exception):
    def __init__(self, status, code, message):
        self.status, self.code, self.message = status, code, message


def _error(status, code, message):
    return JSONResponse(status_code=status, content={"error": {"code": code, "message": message}})


def _configuration(db_path, frontend_dir, origin):
    if not isinstance(origin, str):
        raise StartupError("An exact loopback origin must be configured")
    try:
        parsed = urlsplit(origin)
        if (parsed.scheme not in {"http", "https"}
                or parsed.hostname not in {"127.0.0.1", "localhost", "::1"}
                or parsed.username is not None or parsed.password is not None
                or parsed.path or parsed.query or parsed.fragment
                or parsed.port is None
                or origin != f"{parsed.scheme}://{parsed.netloc}"):
            raise ValueError("Not an exact loopback origin with port")
    except ValueError as exc:
        raise StartupError("An exact loopback origin with explicit port must be configured") from exc
    frontend = Path(frontend_dir).resolve()
    source_root = Path(__file__).resolve().parents[1]
    repository = next((parent for parent in (source_root, *source_root.parents)
                       if (parent / ".git").exists()), source_root)
    raw_db = Path(db_path)
    if not raw_db.is_absolute():
        raise StartupError("Database path must be explicit and absolute")
    database = raw_db.resolve()
    if any(database.is_relative_to(root) for root in (source_root, repository, frontend)):
        raise StartupError("Database must be outside source, repository and published frontend")
    if not database.parent.is_dir() or (database.exists() and not database.is_file()):
        raise StartupError("Database parent must exist and database path must be a regular file")
    return database, _frontend_assets(frontend)


def _frontend_assets(frontend_dir):
    frontend = Path(frontend_dir).resolve()
    if not frontend.is_dir():
        raise StartupError("Configured frontend directory is unavailable")
    assets = {}
    for route, filename, media_type in (
            ("/", "index.html", "text/html"),
            ("/app.js", "app.js", "application/javascript"),
            ("/style.css", "style.css", "text/css"),
            ("/concept-demo.js", "concept-demo.js", "application/javascript"),
            ("/concept-demo.css", "concept-demo.css", "text/css"),
            ("/review-workspace.js", "review-workspace.js", "application/javascript"),
            ("/review-workspace.css", "review-workspace.css", "text/css")):
        asset = (frontend / filename).resolve()
        if not asset.is_relative_to(frontend) or not asset.is_file():
            raise StartupError(f"Required fixed frontend asset is unavailable: {filename}")
        # Snapshot only these fixed assets; never serve an arbitrary filesystem path.
        assets[route] = (asset.read_bytes(), media_type)
    return assets


async def _read_request(request, origin):
    if origin is None:
        raise APIError(503, "STORAGE_UNAVAILABLE", "Persistent storage is unavailable.")
    origins = request.headers.getlist("origin")
    if origins != [origin]:
        raise APIError(403, "ORIGIN_DENIED", "Request origin is not allowed.")
    content_types = request.headers.getlist("content-type")
    if (len(content_types) != 1
            or content_types[0].split(";", 1)[0].strip().lower() != "application/json"
            or request.headers.get("content-encoding", "identity").lower() != "identity"):
        raise APIError(415, "UNSUPPORTED_MEDIA_TYPE", "Use application/json with UTF-8 encoding.")
    lengths = request.headers.getlist("content-length")
    if lengths:
        if len(lengths) != 1 or not re.fullmatch(r"[0-9]{1,20}", lengths[0]):
            raise APIError(400, "BAD_JSON", "Invalid request body metadata.")
        if int(lengths[0]) > MAX_BODY_BYTES:
            raise APIError(413, "BODY_TOO_LARGE", "JSON body exceeds 20 KiB.")
    body = bytearray()
    async for chunk in request.stream():
        if len(body) + len(chunk) > MAX_BODY_BYTES:
            raise APIError(413, "BODY_TOO_LARGE", "JSON body exceeds 20 KiB.")
        body.extend(chunk)
    try:
        data = strict_json(body)
    except (ValueError, RecursionError):
        raise APIError(400, "BAD_JSON", "Body must be valid strict UTF-8 JSON.") from None
    if (type(data) is not dict or set(data) != {"caseId", "idempotencyKey"}
            or type(data["caseId"]) is not str or not data["caseId"]
            or type(data["idempotencyKey"]) is not str
            or re.fullmatch(r"[A-Za-z0-9_-]{8,80}", data["idempotencyKey"]) is None):
        raise APIError(422, "INVALID_REQUEST", "Expected caseId and a valid idempotencyKey only.")
    return data


def create_app(db_path, seed_path, frontend_dir, origin):
    """Explicit local startup; construction validates and atomically initializes SQLite.

    The caller must bind only to loopback. This is not production authentication,
    a live model endpoint, or durable serverless/cloud storage.
    """
    database, assets = _configuration(db_path, frontend_dir, origin)
    seed = load_seed(seed_path)
    store = Store(database, seed)
    return _compose_app(store, assets, origin)


def create_preview_app(settings: PreviewSettings, frontend_dir, *, store=None):
    """Preparation only: no DB access/migration or authentication implementation.

    Default persistence is unavailable (503), never SQLite or in-memory success.
    Injected stores are an internal testing/composition seam, not user input.
    Do not deploy until protected access and real persistence are verified.
    """
    if not isinstance(settings, PreviewSettings):
        raise StartupError("Explicit PreviewSettings are required")
    origin = validate_preview_origin(settings.origin)
    assets = _frontend_assets(frontend_dir)
    return _compose_app(UnavailablePreviewStore() if store is None else store, assets, origin)


def create_unavailable_preview_app(frontend_dir):
    """Render fixed UI, but deny all data operations without a trusted origin."""
    return _compose_app(UnavailablePreviewStore(), _frontend_assets(frontend_dir), None)


def _compose_app(store: AnalysisStore, assets, origin, *, public_read_only=False):
    app = FastAPI(title="Question analysis", version="0.2.0-dev", docs_url=None,
                  redoc_url=None, openapi_url=None, redirect_slashes=False)
    app.state.store = store

    @app.middleware("http")
    async def secure_errors_and_headers(request, call_next):
        try:
            response = await call_next(request)
        except Exception:
            response = _error(500, "INTERNAL_ERROR", "The local service could not complete the request.")
        response.headers.update(SECURITY_HEADERS)
        return response

    @app.exception_handler(APIError)
    async def api_error_handler(_request, exc):
        return _error(exc.status, exc.code, exc.message)

    @app.exception_handler(StorageUnavailableError)
    async def unavailable_handler(_request, _exc):
        return _error(503, "STORAGE_UNAVAILABLE", "Persistent storage is unavailable.")

    @app.exception_handler(NotFoundError)
    async def not_found_handler(_request, _exc):
        return _error(404, "NOT_FOUND", "Requested record was not found.")

    @app.exception_handler(IdempotencyConflictError)
    async def conflict_handler(_request, _exc):
        return _error(409, "IDEMPOTENCY_CONFLICT", "Idempotency key belongs to a different request.")

    @app.exception_handler(RequestValidationError)
    async def validation_handler(_request, _exc):
        return _error(422, "INVALID_REQUEST", "Request does not match the supported interface.")

    @app.exception_handler(HTTPException)
    async def http_error_handler(_request, exc):
        if exc.status_code in {404, 405}:
            return _error(404, "NOT_FOUND", "Requested route was not found.")
        return _error(500, "INTERNAL_ERROR", "The local service could not complete the request.")

    @app.get("/api/health")
    def health():
        return store.readiness()

    @app.get("/api/cases")
    def cases():
        return {"cases": store.list_cases(), "mode": "PUBLIC_READ_ONLY" if public_read_only else "PERSISTENT_REVIEW"}

    @app.get("/api/cases/{case_id}")
    def case_detail(case_id: str):
        from .source_review import source_review
        detail = store.get_case(case_id)
        review = source_review(detail["case"])
        return {**detail, "sourceReview": review} if review else detail

    @app.post("/api/analyses")
    async def create_analysis(request: Request):
        if public_read_only:
            raise APIError(403, "PUBLIC_READ_ONLY", "This public demo is read-only; saved analyses are unavailable.")
        data = await _read_request(request, origin)
        return await run_in_threadpool(store.create_analysis, data["caseId"], data["idempotencyKey"])

    @app.get("/api/analyses/{analysis_id}")
    def analysis_detail(analysis_id: str):
        if public_read_only:
            raise APIError(403, "PUBLIC_READ_ONLY", "This public demo is read-only; saved analyses are unavailable.")
        return {"analysis": store.get_analysis(analysis_id)}

    @app.get("/")
    @app.get("/app.js")
    @app.get("/style.css")
    @app.get("/concept-demo.js")
    @app.get("/concept-demo.css")
    @app.get("/review-workspace.js")
    @app.get("/review-workspace.css")
    def frontend(request: Request):
        content, media_type = assets[request.url.path]
        return Response(content=content, media_type=media_type)

    return app
