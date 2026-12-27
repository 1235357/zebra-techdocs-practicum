"""Shared bounded API with local persistence and unavailable Preview preparation."""

from pathlib import Path
import hashlib
import os
import re
import stat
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
MAX_ORIGINAL_FILES = 256
MAX_ORIGINAL_FILE_BYTES = 4 * 1024 * 1024
MAX_ORIGINAL_TOTAL_BYTES = 30 * 1024 * 1024
MAX_ORIGINAL_MANIFEST_BYTES = 256 * 1024
ORIGINAL_MEDIA_TYPES = {
    ".html": "text/html", ".css": "text/css", ".js": "application/javascript",
    ".json": "application/json", ".png": "image/png", ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg", ".gif": "image/gif", ".svg": "image/svg+xml",
    ".webp": "image/webp", ".avif": "image/avif", ".ico": "image/x-icon",
    ".woff": "font/woff", ".woff2": "font/woff2", ".ttf": "font/ttf",
    ".otf": "font/otf", ".eot": "application/vnd.ms-fontobject",
}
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
# This snapshot feature may render only same-origin images/fonts. It does not
# enable remote resources, inline script/style, eval, frames, or form submission.
ORIGINAL_SECURITY_HEADERS = {
    **SECURITY_HEADERS,
    "Content-Security-Policy": SECURITY_HEADERS["Content-Security-Policy"].replace(
        "img-src 'none'; font-src 'none'", "img-src 'self'; font-src 'self'"),
}


class APIError(Exception):
    def __init__(self, status, code, message):
        self.status, self.code, self.message = status, code, message


def _error(status, code, message):
    return JSONResponse(status_code=status, content={"error": {"code": code, "message": message}})


def _configuration(db_path, frontend_dir, origin, *, allow_original_snapshot=False):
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
    return database, _frontend_assets(frontend, allow_original_snapshot=allow_original_snapshot)


def _frontend_assets(frontend_dir, *, allow_original_snapshot=False):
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
    if allow_original_snapshot is True:
        assets.update(_original_assets(frontend))
    return assets


def _read_original_file(root_fd, parts, limit):
    """Read a bounded regular file, without following any relative symlink.

    Directory descriptors pin the traversed directory even if a path is renamed
    during startup. No path supplied by an HTTP request reaches this function.
    """
    directories = []
    parent_fd = root_fd
    try:
        for part in parts[:-1]:
            parent_fd = os.open(part, os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW,
                                dir_fd=parent_fd)
            directories.append(parent_fd)
        descriptor = os.open(parts[-1], os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK,
                             dir_fd=parent_fd)
        try:
            metadata = os.fstat(descriptor)
            if not stat.S_ISREG(metadata.st_mode):
                raise StartupError("Original snapshot assets must be regular files")
            if metadata.st_size > limit:
                raise StartupError("Original snapshot file exceeds its byte limit")
            with os.fdopen(descriptor, "rb", closefd=False) as source:
                content = source.read(limit + 1)
            if len(content) > limit:
                raise StartupError("Original snapshot file exceeds its byte limit")
            return content
        finally:
            os.close(descriptor)
    finally:
        for descriptor in reversed(directories):
            os.close(descriptor)


def _original_assets(frontend):
    """Load an optional, strictly allowlisted immutable snapshot at construction.

    Manifest schema: {"files": [{"path", "sha256", "mediaType"}]}. Unlisted
    files (including the manifest itself) are never exposed. An absent directory
    or manifest leaves all existing routes unchanged; a present invalid manifest
    fails startup rather than partially publishing files.
    """
    root_fd = None
    try:
        try:
            root_fd = os.open(frontend / "original",
                              os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW)
        except FileNotFoundError:
            return {}
        try:
            raw_manifest = _read_original_file(
                root_fd, ["asset-manifest.json"], MAX_ORIGINAL_MANIFEST_BYTES)
        except FileNotFoundError:
            return {}
        manifest = strict_json(raw_manifest)
        if (type(manifest) is not dict or set(manifest) != {"files"}
                or type(manifest["files"]) is not list
                or len(manifest["files"]) > MAX_ORIGINAL_FILES):
            raise StartupError("Invalid original snapshot manifest schema or file count")
        assets, seen, components = {}, set(), {}
        total = 0
        for item in manifest["files"]:
            if type(item) is not dict or set(item) != {"path", "sha256", "mediaType"}:
                raise StartupError("Invalid original snapshot file fields")
            path, digest, media_type = item["path"], item["sha256"], item["mediaType"]
            if (type(path) is not str or len(path) > 512
                    or re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9._-]*(?:/[A-Za-z0-9][A-Za-z0-9._-]*)*", path) is None
                    or any(len(part) > 128 or part.endswith(".") for part in path.split("/"))
                    or path.casefold() == "asset-manifest.json"):
                raise StartupError("Invalid original snapshot relative path")
            if path.casefold() in seen:
                raise StartupError("Duplicate or case-colliding original snapshot path")
            seen.add(path.casefold())
            # Also reject A/one.js versus a/two.js: sibling directories cannot
            # acquire platform-dependent case aliases even with distinct files.
            parts = path.split("/")
            for index in range(len(parts)):
                prefix = "/".join(parts[:index + 1])
                prior = components.setdefault(prefix.casefold(), prefix)
                if prior != prefix:
                    raise StartupError("Case-colliding original snapshot path component")
            if (type(digest) is not str or re.fullmatch(r"[0-9a-f]{64}", digest) is None
                    or type(media_type) is not str
                    or ORIGINAL_MEDIA_TYPES.get(Path(path).suffix) != media_type):
                raise StartupError("Invalid original snapshot digest or media type")
            content = _read_original_file(
                root_fd, parts, min(MAX_ORIGINAL_FILE_BYTES, MAX_ORIGINAL_TOTAL_BYTES - total))
            total += len(content)
            if total > MAX_ORIGINAL_TOTAL_BYTES:
                raise StartupError("Original snapshot exceeds its total byte limit")
            if hashlib.sha256(content).hexdigest() != digest:
                raise StartupError("Original snapshot hash mismatch")
            assets["/original/" + path] = (content, media_type)
        if "/original/index.html" in assets:
            assets["/original/"] = assets["/original/index.html"]
        return assets
    except (OSError, ValueError, RecursionError) as exc:
        raise StartupError("Unable to load the original snapshot safely") from exc
    finally:
        if root_fd is not None:
            os.close(root_fd)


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


def create_app(db_path, seed_path, frontend_dir, origin, *, allow_original_snapshot=False):
    """Explicit local startup; construction validates and atomically initializes SQLite.

    The caller must bind only to loopback. This is not production authentication,
    a live model endpoint, or durable serverless/cloud storage.
    """
    database, assets = _configuration(db_path, frontend_dir, origin,
                                     allow_original_snapshot=allow_original_snapshot)
    seed = load_seed(seed_path)
    store = Store(database, seed)
    return _compose_app(store, assets, origin)


def create_preview_app(settings: PreviewSettings, frontend_dir, *, store=None,
                       allow_original_snapshot=False):
    """Preparation only: no DB access/migration or authentication implementation.

    Default persistence is unavailable (503), never SQLite or in-memory success.
    Injected stores are an internal testing/composition seam, not user input.
    Do not deploy until protected access and real persistence are verified.
    """
    if not isinstance(settings, PreviewSettings):
        raise StartupError("Explicit PreviewSettings are required")
    origin = validate_preview_origin(settings.origin)
    assets = _frontend_assets(frontend_dir, allow_original_snapshot=allow_original_snapshot)
    return _compose_app(UnavailablePreviewStore() if store is None else store, assets, origin)


def create_unavailable_preview_app(frontend_dir, *, allow_original_snapshot=False):
    """Render fixed UI, but deny all data operations without a trusted origin."""
    return _compose_app(UnavailablePreviewStore(), _frontend_assets(
        frontend_dir, allow_original_snapshot=allow_original_snapshot), None)


def _compose_app(store: AnalysisStore, assets, origin, *, public_read_only=False):
    app = FastAPI(title="Question analysis", version="0.2.0-dev", docs_url=None,
                  redoc_url=None, openapi_url=None, redirect_slashes=False)
    app.state.store = store
    original_enabled = any(route.startswith("/original/") for route in assets)
    reader_paths = frozenset(("/document-reader/corpus-v2.json", "/document-reader/corpus-v2-summary.json", "/document-reader/corpus-census-summary.json", "/document-reader/corpus-census-rows.json", "/document-reader/live-browse-20261225.json", "/document-reader/live-techdocs-check-20261225.json", "/document-reader/demo-poster-v100.png", "/document-reader/Zebra_Executive_Brief_2p.pdf", "/document-reader/portal-v2.js", "/document-reader/knowledge-universe.js", "/document-reader/fonts/newsreader-normal.woff2", "/document-reader/fonts/newsreader-italic.woff2", "/document-reader/fonts/AtkinsonHyperlegibleNext-Variable.woff2", "/document-reader/fonts/AtkinsonHyperlegibleNext-Italic-Variable.woff2", "/document-reader/fonts/AtkinsonHyperlegibleMono-Variable.woff2", "/document-reader/integrated-findings-20261130.html", "/document-reader/integrated-findings-20261130.css", "/document-reader/Zebra_Integrated_Findings_20261130.pdf", "/document-reader/coverage-review.html", "/document-reader/coverage-review.css", "/document-reader/review-queue.html", "/document-reader/review-queue.js", '/document-reader/ehs40-settings-access/assets/prefs_1.png', '/document-reader/ehs40-settings-access/assets/prefs_2.png', '/document-reader/ehs40-settings-access/assets/prefs_3.png', '/document-reader/ehs40-settings-access/assets/prefs_admin_menu.png', '/document-reader/ehs40-settings-access/clean.html', '/document-reader/ehs40-settings-access/index.html', '/document-reader/ehs40-settings-access/original.html', '/document-reader/ehs40-settings-access/provenance.html', '/document-reader/ehs40-settings-access/review.css', '/document-reader/dw62-intent-receiver/assets/intent-output.png', '/document-reader/dw62-intent-receiver/clean.html', '/document-reader/dw62-intent-receiver/index.html', '/document-reader/dw62-intent-receiver/original.html', '/document-reader/dw62-intent-receiver/provenance.html', '/document-reader/dw62-intent-receiver/review.css', '/document-reader/eb56-api-runtime/clean.html', '/document-reader/eb56-api-runtime/index.html', '/document-reader/eb56-api-runtime/original.html', '/document-reader/eb56-api-runtime/provenance.html', '/document-reader/eb56-api-runtime/review.css', '/document-reader/mx154-filemgr/clean.html', '/document-reader/mx154-filemgr/index.html', '/document-reader/mx154-filemgr/original.html', '/document-reader/mx154-filemgr/provenance.html', '/document-reader/mx154-filemgr/review.css', '/document-reader/dw113-launcher/assets/dw-profile-diagram.png', '/document-reader/dw113-launcher/clean.html', '/document-reader/dw113-launcher/index.html', '/document-reader/dw113-launcher/original.html', '/document-reader/dw113-launcher/provenance.html', '/document-reader/dw113-launcher/review.css', '/document-reader/stagenow58-dsd/assets/csp-library-review.png', '/document-reader/stagenow58-dsd/clean.html', '/document-reader/stagenow58-dsd/index.html', '/document-reader/stagenow58-dsd/original.html', '/document-reader/stagenow58-dsd/provenance.html', '/document-reader/stagenow58-dsd/review.css', '/document-reader/eb33-featuredemo/assets/feature-demo-barcode.png', '/document-reader/eb33-featuredemo/clean.html', '/document-reader/eb33-featuredemo/index.html', '/document-reader/eb33-featuredemo/original.html', '/document-reader/eb33-featuredemo/provenance.html', '/document-reader/eb33-featuredemo/review.css', '/document-reader/dw82-gs1-intent/clean.html', '/document-reader/dw82-gs1-intent/index.html', '/document-reader/dw82-gs1-intent/original.html', '/document-reader/dw82-gs1-intent/provenance.html', '/document-reader/dw82-gs1-intent/review.css', '/document-reader/ehs8-settings/assets/settings-scope.png', '/document-reader/ehs8-settings/clean.html', '/document-reader/ehs8-settings/index.html', '/document-reader/ehs8-settings/original.html', '/document-reader/ehs8-settings/provenance.html', '/document-reader/ehs8-settings/review.css', '/document-reader/eb34-battery/assets/indicator-1.png', '/document-reader/eb34-battery/assets/indicator-2.png', '/document-reader/eb34-battery/assets/indicator-3.png', '/document-reader/eb34-battery/assets/indicator-4.png', '/document-reader/eb34-battery/clean.html', '/document-reader/eb34-battery/index.html', '/document-reader/eb34-battery/original.html', '/document-reader/eb34-battery/provenance.html', '/document-reader/eb34-battery/review.css', '/document-reader/stagenow56-smartprofiles/assets/sn50_smartprofile_02.png', '/document-reader/stagenow56-smartprofiles/assets/sn50_smartprofile_03.png', '/document-reader/stagenow56-smartprofiles/assets/sn50_smartprofile_04.png', '/document-reader/stagenow56-smartprofiles/assets/sn50_smartprofile_06.png', '/document-reader/stagenow56-smartprofiles/assets/sn5_01.png', '/document-reader/stagenow56-smartprofiles/assets/sn5_02.png', '/document-reader/stagenow56-smartprofiles/assets/sn5_03.png', '/document-reader/stagenow56-smartprofiles/assets/sn5_05.png', '/document-reader/stagenow56-smartprofiles/assets/sn5_06.png', '/document-reader/stagenow56-smartprofiles/assets/sn5_07.png', '/document-reader/stagenow56-smartprofiles/assets/sn5_08.png', '/document-reader/stagenow56-smartprofiles/assets/sn5_09.png', '/document-reader/stagenow56-smartprofiles/assets/sn5_10.png', '/document-reader/stagenow56-smartprofiles/assets/sn5_11.png', '/document-reader/stagenow56-smartprofiles/assets/sn5_12.png', '/document-reader/stagenow56-smartprofiles/clean.html', '/document-reader/stagenow56-smartprofiles/index.html', '/document-reader/stagenow56-smartprofiles/original.html', '/document-reader/stagenow56-smartprofiles/provenance.html', '/document-reader/stagenow56-smartprofiles/review.css', '/document-reader/emdk70-dependency/assets/browse_repos_01.png', '/document-reader/emdk70-dependency/assets/gradle_01.png', '/document-reader/emdk70-dependency/assets/install_plugin_01.png', '/document-reader/emdk70-dependency/assets/install_plugin_02.png', '/document-reader/emdk70-dependency/assets/install_plugin_03.png', '/document-reader/emdk70-dependency/assets/install_plugin_05.png', '/document-reader/emdk70-dependency/assets/uninstall_02.png', '/document-reader/emdk70-dependency/assets/uninstall_03.png', '/document-reader/emdk70-dependency/clean.html', '/document-reader/emdk70-dependency/index.html', '/document-reader/emdk70-dependency/original.html', '/document-reader/emdk70-dependency/provenance.html', '/document-reader/emdk70-dependency/review.css', '/document-reader/dw15-profiles-list/clean.html', '/document-reader/dw15-profiles-list/index.html', '/document-reader/dw15-profiles-list/original.html', '/document-reader/dw15-profiles-list/provenance.html', '/document-reader/dw15-profiles-list/review.css', '/document-reader/sc13-wt5400-clean.html', '/document-reader/sc13-wt5400-evidence.html', '/document-reader/rfid-xamarin-trigger/clean.html', '/document-reader/rfid-xamarin-trigger/index.html', '/document-reader/rfid-xamarin-trigger/original.html', '/document-reader/rfid-xamarin-trigger/provenance.html', '/document-reader/rfid-xamarin-trigger/review.css', '/document-reader/sc13-multiplugin-clean.html', '/document-reader/sc13-multiplugin-evidence.html', '/document-reader/xamarin70-scanner/clean.html', '/document-reader/xamarin70-scanner/index.html', '/document-reader/xamarin70-scanner/original.html', '/document-reader/xamarin70-scanner/provenance.html', '/document-reader/xamarin70-scanner/review.css', '/document-reader/ehs40-wireless/assets/homePrompt.png', '/document-reader/ehs40-wireless/clean.html', '/document-reader/ehs40-wireless/index.html', '/document-reader/ehs40-wireless/original.html', '/document-reader/ehs40-wireless/provenance.html', '/document-reader/ehs40-wireless/review.css', '/document-reader/eb17-buttonbar/clean.html', '/document-reader/eb17-buttonbar/index.html', '/document-reader/eb17-buttonbar/original.html', '/document-reader/eb17-buttonbar/provenance.html', '/document-reader/eb17-buttonbar/review.css', '/document-reader/stagenow522-nav/assets/mx131_activity.png', '/document-reader/stagenow522-nav/clean.html', '/document-reader/stagenow522-nav/index.html', '/document-reader/stagenow522-nav/original.html', '/document-reader/stagenow522-nav/review.css', '/document-reader/dw15-switch-profile/clean.html', '/document-reader/dw15-switch-profile/index.html', '/document-reader/dw15-switch-profile/original.html', '/document-reader/dw15-switch-profile/review.css', '/document-reader/eb56-rhofile/clean.html', '/document-reader/eb56-rhofile/index.html', '/document-reader/eb56-rhofile/original.html', '/document-reader/eb56-rhofile/provenance.html', '/document-reader/eb56-rhofile/review.css', '/document-reader/oeminfo-properties/clean.html', '/document-reader/oeminfo-properties/index.html', '/document-reader/oeminfo-properties/original.html', '/document-reader/oeminfo-properties/provenance.html', '/document-reader/oeminfo-properties/review.css', '/document-reader/eb16-printer/assets/camera_source.png', '/document-reader/eb16-printer/assets/right-click_view_source.png', '/document-reader/eb16-printer/clean.html', '/document-reader/eb16-printer/index.html', '/document-reader/eb16-printer/original.html', '/document-reader/eb16-printer/provenance.html', '/document-reader/eb16-printer/review.css', '/document-reader/xamarin80-uimgr/assets/mx131_activity.png', '/document-reader/xamarin80-uimgr/clean.html', '/document-reader/xamarin80-uimgr/index.html', '/document-reader/xamarin80-uimgr/original.html', '/document-reader/xamarin80-uimgr/provenance.html', '/document-reader/xamarin80-uimgr/review.css', '/document-reader/emdk13-et51ce/clean.html', '/document-reader/emdk13-et51ce/index.html', '/document-reader/emdk13-et51ce/original.html', '/document-reader/emdk13-et51ce/provenance.html', '/document-reader/emdk13-et51ce/review.css', '/document-reader/dw73-suspend/clean.html', '/document-reader/dw73-suspend/index.html', '/document-reader/dw73-suspend/original.html', '/document-reader/dw73-suspend/provenance.html', '/document-reader/dw73-suspend/review.css', '/document-reader/stagenow32-lki/clean.html', '/document-reader/stagenow32-lki/index.html', '/document-reader/stagenow32-lki/original.html', '/document-reader/stagenow32-lki/provenance.html', '/document-reader/stagenow32-lki/review.css', '/document-reader/emdk73-barcode/assets/Barcode.jpg', '/document-reader/emdk73-barcode/assets/Barcode_data-review.png', '/document-reader/emdk73-barcode/assets/Barcode_scanner_list.jpg', '/document-reader/emdk73-barcode/clean.html', '/document-reader/emdk73-barcode/index.html', '/document-reader/emdk73-barcode/original.html', '/document-reader/emdk73-barcode/provenance.html', '/document-reader/emdk73-barcode/review.css', '/document-reader/oemconfig135-power/clean.html', '/document-reader/oemconfig135-power/index.html', '/document-reader/oemconfig135-power/original.html', '/document-reader/oemconfig135-power/provenance.html', '/document-reader/oemconfig135-power/review.css', '/document-reader/dw82-rfid/assets/profile-rwdemo.jpg', '/document-reader/dw82-rfid/clean.html', '/document-reader/dw82-rfid/index.html', '/document-reader/dw82-rfid/original.html', '/document-reader/dw82-rfid/provenance.html', '/document-reader/dw82-rfid/review.css', '/document-reader/emdk74-cradle/clean.html', '/document-reader/emdk74-cradle/index.html', '/document-reader/emdk74-cradle/original.html', '/document-reader/emdk74-cradle/provenance.html', '/document-reader/emdk74-cradle/review.css', '/document-reader/dw81-licensing/assets/license_required.png', '/document-reader/dw81-licensing/clean.html', '/document-reader/dw81-licensing/index.html', '/document-reader/dw81-licensing/original.html', '/document-reader/dw81-licensing/provenance.html', '/document-reader/dw81-licensing/review.css', '/document-reader/dw112-workflow/assets/free-form-capture-params.png', '/document-reader/dw112-workflow/assets/free-form-capture.png', '/document-reader/dw112-workflow/assets/id-doc-params.png', '/document-reader/dw112-workflow/assets/id-icon.png', '/document-reader/dw112-workflow/assets/license-plate-icon.png', '/document-reader/dw112-workflow/assets/license-plate-params.png', '/document-reader/dw112-workflow/assets/license-plate.png', '/document-reader/dw112-workflow/assets/meter-icon.png', '/document-reader/dw112-workflow/assets/meter-params.png', '/document-reader/dw112-workflow/assets/meter.png', '/document-reader/dw112-workflow/assets/ocr-feedback-params.png', '/document-reader/dw112-workflow/assets/tin-icon.png', '/document-reader/dw112-workflow/assets/tin-params.png', '/document-reader/dw112-workflow/assets/tin.png', '/document-reader/dw112-workflow/assets/vin-icon.png', '/document-reader/dw112-workflow/assets/vin-params.png', '/document-reader/dw112-workflow/assets/vin.png', '/document-reader/dw112-workflow/assets/workflow-input.png', '/document-reader/dw112-workflow/clean.html', '/document-reader/dw112-workflow/index.html', '/document-reader/dw112-workflow/original.html', '/document-reader/dw112-workflow/provenance.html', '/document-reader/dw112-workflow/review.css', '/document-reader/emdk11-rs6100/clean.html', '/document-reader/emdk11-rs6100/index.html', '/document-reader/emdk11-rs6100/original.html', '/document-reader/emdk11-rs6100/provenance.html', '/document-reader/emdk11-rs6100/review.css', '/document-reader/dw14-rfid/assets/profile-rwdemo.jpg', '/document-reader/dw14-rfid/assets/rfid-input.jpg', '/document-reader/dw14-rfid/clean.html', '/document-reader/dw14-rfid/index.html', '/document-reader/dw14-rfid/original.html', '/document-reader/dw14-rfid/provenance.html', '/document-reader/dw14-rfid/review.css', '/document-reader/dw11-result/clean.html', '/document-reader/dw11-result/index.html', '/document-reader/dw11-result/original.html', '/document-reader/dw11-result/provenance.html', '/document-reader/dw11-result/review.css', '/document-reader/dw15-faq/assets/version_selector.png', '/document-reader/dw15-faq/clean.html', '/document-reader/dw15-faq/index.html', '/document-reader/dw15-faq/original.html', '/document-reader/dw15-faq/provenance.html', '/document-reader/dw15-faq/review.css', '/document-reader/eb-intent30/clean.html', '/document-reader/eb-intent30/index.html', '/document-reader/eb-intent30/original.html', '/document-reader/eb-intent30/provenance.html', '/document-reader/eb-intent30/review.css', '/document-reader/stagenow-wifi511/clean.html', '/document-reader/stagenow-wifi511/index.html', '/document-reader/stagenow-wifi511/original.html', '/document-reader/stagenow-wifi511/provenance.html', '/document-reader/stagenow-wifi511/review.css', '/document-reader/emdk-xamarin-sam7/assets/SamSample1.png', '/document-reader/emdk-xamarin-sam7/assets/logo.png', '/document-reader/emdk-xamarin-sam7/clean.html', '/document-reader/emdk-xamarin-sam7/index.html', '/document-reader/emdk-xamarin-sam7/original.html', '/document-reader/emdk-xamarin-sam7/provenance.html', '/document-reader/emdk-xamarin-sam7/review.css', '/document-reader/datawedge-keystroke13/assets/data-formatting-ordering.png', '/document-reader/datawedge-keystroke13/assets/digital-link.png', '/document-reader/datawedge-keystroke13/assets/dw_6.7_data_formatting_and_ordering.jpg', '/document-reader/datawedge-keystroke13/assets/dw_6.7_data_separating.jpg', '/document-reader/datawedge-keystroke13/assets/dw_keystroke_advanced_data_formatting.png', '/document-reader/datawedge-keystroke13/assets/dw_keystroke_enter_string_tab.png', '/document-reader/datawedge-keystroke13/assets/dw_keystroke_find_string.png', '/document-reader/datawedge-keystroke13/assets/dw_keystroke_replace_plus.png', '/document-reader/datawedge-keystroke13/assets/dw_keystroke_replace_string.png', '/document-reader/datawedge-keystroke13/assets/dw_keystroke_replace_string_2.png', '/document-reader/datawedge-keystroke13/assets/dw_keystroke_rule0_actions.png', '/document-reader/datawedge-keystroke13/assets/dw_keystroke_rule0_actions_2.png', '/document-reader/datawedge-keystroke13/assets/dw_keystroke_rule0_actions_3.png', '/document-reader/datawedge-keystroke13/assets/dw_keystroke_rule0_actions_new_action.png', '/document-reader/datawedge-keystroke13/assets/dw_keystroke_rules.png', '/document-reader/datawedge-keystroke13/assets/dw_keystroke_tap_advanced_data_formatting.png', '/document-reader/datawedge-keystroke13/assets/gs1-data-format-1.png', '/document-reader/datawedge-keystroke13/assets/gs1-data-format-2.png', '/document-reader/datawedge-keystroke13/assets/keystroke_output.png', '/document-reader/datawedge-keystroke13/assets/send-tokens.png', '/document-reader/datawedge-keystroke13/assets/separator.jpg', '/document-reader/datawedge-keystroke13/assets/token-separator.png', '/document-reader/datawedge-keystroke13/assets/token_order.jpg', '/document-reader/datawedge-keystroke13/assets/token_selector.jpg', '/document-reader/datawedge-keystroke13/assets/workflow-data-separator.png', '/document-reader/datawedge-keystroke13/assets/workflow-specific.png', '/document-reader/datawedge-keystroke13/clean.html', '/document-reader/datawedge-keystroke13/index.html', '/document-reader/datawedge-keystroke13/original.html', '/document-reader/datawedge-keystroke13/provenance.html', '/document-reader/datawedge-keystroke13/review.css', '/document-reader/datawedge-intent15/assets/app_signature.png', '/document-reader/datawedge-intent15/assets/component_info.png', '/document-reader/datawedge-intent15/assets/component_info_list.png', '/document-reader/datawedge-intent15/assets/content_provider.png', '/document-reader/datawedge-intent15/assets/intent_output.png', '/document-reader/datawedge-intent15/assets/new_component.png', '/document-reader/datawedge-intent15/assets/select_app.png', '/document-reader/datawedge-intent15/clean.html', '/document-reader/datawedge-intent15/index.html', '/document-reader/datawedge-intent15/original.html', '/document-reader/datawedge-intent15/provenance.html', '/document-reader/datawedge-intent15/review.css', '/document-reader/datawedge-rfid15/assets/nested_bundles_labelled.png', '/document-reader/datawedge-rfid15/assets/setconfig_nested.jpg', '/document-reader/datawedge-rfid15/clean.html', '/document-reader/datawedge-rfid15/index.html', '/document-reader/datawedge-rfid15/original.html', '/document-reader/datawedge-rfid15/provenance.html', '/document-reader/datawedge-rfid15/review.css', '/document-reader/stagenow-filemgr54/clean.html', '/document-reader/stagenow-filemgr54/index.html', '/document-reader/stagenow-filemgr54/original.html', '/document-reader/stagenow-filemgr54/provenance.html', '/document-reader/stagenow-filemgr54/review.css', '/document-reader/emdk-scanning11/assets/home_screen.png', '/document-reader/emdk-scanning11/assets/status_idle.png', '/document-reader/emdk-scanning11/assets/status_scanning.png', '/document-reader/emdk-scanning11/clean.html', '/document-reader/emdk-scanning11/index.html', '/document-reader/emdk-scanning11/original.html', '/document-reader/emdk-scanning11/provenance.html', '/document-reader/emdk-scanning11/review.css', '/document-reader/soft-scan-trigger15/index.html', '/document-reader/soft-scan-trigger15/clean.html', '/document-reader/soft-scan-trigger15/original.html', '/document-reader/soft-scan-trigger15/provenance.html', '/document-reader/soft-scan-trigger15/review.css', '/document-reader/emdk-setup9/assets/Mac_install_01.png', '/document-reader/emdk-setup9/assets/Mac_install_02.png', '/document-reader/emdk-setup9/assets/Mac_install_03.png', '/document-reader/emdk-setup9/assets/Mac_install_04.png', '/document-reader/emdk-setup9/assets/emdk-x_5_vs2019.png', '/document-reader/emdk-setup9/assets/mac_uninstall.png', '/document-reader/emdk-setup9/assets/remove-package-win.jpg', '/document-reader/emdk-setup9/assets/setup_01.png', '/document-reader/emdk-setup9/assets/setup_02.png', '/document-reader/emdk-setup9/assets/setup_03.png', '/document-reader/emdk-setup9/assets/setup_05.png', '/document-reader/emdk-setup9/clean.html', '/document-reader/emdk-setup9/index.html', '/document-reader/emdk-setup9/original.html', '/document-reader/emdk-setup9/provenance.md', '/document-reader/emdk-setup9/review.css', "/document-reader/si11-revised.html", "/document-reader/si11-original.html", "/document-reader/eb18-revised.html", "/document-reader/eb18-original.html", "/document-reader/sc13-revised.html", "/document-reader/sc13-original.html", "/document-reader/ehs28-revised.html", "/document-reader/ehs28-original.html", "/document-reader/ehs28-style.css", "/document-reader/methods.html", "/privacy-policy", "/document-reader/privacy-policy.html", "/document-reader/project-shift.html", "/document-reader/project-shift.css", "/", "/document-reader/engine.js", "/document-reader/page.js", "/document-reader/fixture.js", "/document-reader/style.css", "/document-reader/favicon.svg", "/document-reader/newsreader-normal.woff2", "/document-reader/AtkinsonHyperlegibleNext-Variable.woff2", "/document-reader/AtkinsonHyperlegibleMono-Variable.woff2")) if public_read_only and "/document-reader/engine.js" in assets else frozenset()

    @app.middleware("http")
    async def secure_errors_and_headers(request, call_next):
        try:
            response = await call_next(request)
        except Exception:
            response = _error(500, "INTERNAL_ERROR", "The local service could not complete the request.")
        headers = (ORIGINAL_SECURITY_HEADERS if original_enabled and request.url.path.startswith("/original/")
                   else SECURITY_HEADERS)
        if request.url.path in reader_paths:
            if request.url.path == "/":
                headers = {
                    **headers,
                    "Content-Security-Policy": (
                        "default-src 'none'; script-src 'self'; style-src 'self'; "
                        "connect-src 'self'; img-src 'self' data: https://1235357.github.io; "
                        "media-src 'self' https://1235357.github.io; "
                        "font-src 'self'; frame-src 'self'; object-src 'none'; "
                        "base-uri 'none'; form-action 'none'; frame-ancestors 'none'"
                    ),
                }
            elif request.url.path == "/document-reader/Zebra_Executive_Brief_2p.pdf":
                headers = {
                    **headers,
                    "X-Frame-Options": "SAMEORIGIN",
                    "Content-Security-Policy": (
                        headers["Content-Security-Policy"]
                        .replace("connect-src 'self'", "connect-src 'none'")
                        .replace("img-src 'none'", "img-src 'self'")
                        .replace("font-src 'none'", "font-src 'self'")
                        .replace("frame-ancestors 'none'", "frame-ancestors 'self'")
                    ),
                }
            else:
                headers = {
                    **headers,
                    "Content-Security-Policy": (
                        headers["Content-Security-Policy"]
                        .replace("connect-src 'self'", "connect-src 'none'")
                        .replace("img-src 'none'", "img-src 'self'")
                        .replace("font-src 'none'", "font-src 'self'")
                    ),
                }
        response.headers.update(headers)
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
    @app.get("/case-review/")
    @app.get('/document-reader/ehs28-6121303ede8c85ff.png')
    @app.get('/document-reader/ehs28-ea6597af1183bb0f.png')
    @app.get('/document-reader/ehs28-a5b62dc4a19698a7.png')
    @app.get('/document-reader/ehs28-d21d6a9e761f47bf.png')
    @app.get('/document-reader/ehs28-dc5de4d73dc3e51f.png')
    @app.get('/document-reader/ehs28-203e0dce336ba5c7.png')
    @app.get('/document-reader/ehs28-1f9352ff639a615d.png')
    @app.get('/document-reader/ehs28-c6a3e6f926b59ca6.png')
    @app.get('/document-reader/ehs28-6bc2469b8fd95113.png')
    @app.get('/document-reader/ehs28-afbb00a95100dc1a.png')
    @app.get('/document-reader/ehs28-e5a8e21e77d86511.png')
    @app.get('/document-reader/ehs28-83169ea8afd40ad9.png')
    @app.get('/document-reader/ehs28-71d8d2ccb1be57da.png')
    @app.get('/document-reader/ehs28-aa4f7cba7ed98e7f.png')
    @app.get('/document-reader/ehs28-456caba3a2676e5a.png')
    @app.get('/document-reader/ehs28-5a4bb2b5c270aa04.png')
    @app.get('/document-reader/ehs28-d047fd3cfc2e9cb2.png')
    @app.get('/document-reader/ehs28-4e0aec49f99e94cb.png')
    @app.get('/document-reader/ehs28-37f5a348b71925ba.png')
    @app.get('/document-reader/ehs28-36d01782afe696c5.png')
    @app.get('/document-reader/ehs28-76f9ea82d1e81725.png')
    @app.get('/document-reader/ehs28-53da274acffe9cef.png')
    @app.get('/document-reader/ehs28-20522257f0a14acd.png')
    @app.get('/document-reader/ehs28-ed548c8663e4292a.png')
    @app.get('/document-reader/ehs28-31e36940058fab90.png')
    @app.get('/document-reader/ehs28-92418c84d9f8ad84.png')
    @app.get('/document-reader/ehs28-6924306acb371722.png')
    @app.get('/document-reader/ehs28-811824b28332a761.png')
    @app.get('/document-reader/ehs28-1a8b6ffaff66bcc6.png')
    @app.get('/document-reader/ehs28-4a31843e12ac790a.png')
    @app.get('/document-reader/ehs28-af044e2f13724c9c.png')
    @app.get('/document-reader/ehs28-11751a368384e8d8.png')
    @app.get('/document-reader/ehs28-bc12f723da85ba84.png')
    @app.get('/document-reader/ehs28-060c66f2b9f26c4a.png')
    @app.get('/document-reader/ehs28-5abf3ad0bc58b0ae.png')
    @app.get('/document-reader/ehs28-5777cc69756e9f9a.png')
    @app.get('/document-reader/ehs28-bd671a77721c3f2d.png')
    @app.get('/document-reader/ehs28-5a3ea28d08bc7606.png')
    @app.get('/document-reader/ehs28-3214b1d850fbee22.png')
    @app.get('/document-reader/ehs28-d47d4aa455d3f647.png')
    @app.get('/document-reader/ehs28-3048946e9b15dbf8.png')
    @app.get('/document-reader/ehs28-2f492bb5a783a060.png')
    @app.get('/document-reader/ehs28-08edc687b7afb70f.png')
    @app.get('/document-reader/ehs28-4aff5646c8485a17.png')
    @app.get('/document-reader/ehs28-87e8416f4cc54790.png')
    @app.get('/document-reader/ehs28-original.html')
    @app.get('/document-reader/ehs28-revised.html')
    @app.get("/document-reader/ehs28-style.css")
    @app.get('/document-reader/sc13-nested_bundles_labelled.png')
    @app.get('/document-reader/sc13-setconfig_nested.jpg')
    @app.get('/document-reader/sc13-original.html')
    @app.get('/document-reader/sc13-revised.html')
    @app.get('/document-reader/eb18-ehs_kiosk.png')
    @app.get('/document-reader/eb18-ehs_applications.png')
    @app.get('/document-reader/eb18-original.html')
    @app.get('/document-reader/eb18-revised.html')
    @app.get('/document-reader/si11-original.html')
    @app.get('/document-reader/si11-revised.html')
    @app.get('/document-reader/emdk-setup9/assets/Mac_install_01.png')
    @app.get('/document-reader/emdk-setup9/assets/Mac_install_02.png')
    @app.get('/document-reader/emdk-setup9/assets/Mac_install_03.png')
    @app.get('/document-reader/emdk-setup9/assets/Mac_install_04.png')
    @app.get('/document-reader/emdk-setup9/assets/emdk-x_5_vs2019.png')
    @app.get('/document-reader/emdk-setup9/assets/mac_uninstall.png')
    @app.get('/document-reader/emdk-setup9/assets/remove-package-win.jpg')
    @app.get('/document-reader/emdk-setup9/assets/setup_01.png')
    @app.get('/document-reader/emdk-setup9/assets/setup_02.png')
    @app.get('/document-reader/emdk-setup9/assets/setup_03.png')
    @app.get('/document-reader/emdk-setup9/assets/setup_05.png')
    @app.get('/document-reader/emdk-setup9/clean.html')
    @app.get('/document-reader/emdk-setup9/index.html')
    @app.get('/document-reader/emdk-setup9/original.html')
    @app.get('/document-reader/emdk-setup9/provenance.md')
    @app.get('/document-reader/emdk-setup9/review.css')
    @app.get('/document-reader/soft-scan-trigger15/index.html')
    @app.get('/document-reader/soft-scan-trigger15/clean.html')
    @app.get('/document-reader/soft-scan-trigger15/original.html')
    @app.get('/document-reader/soft-scan-trigger15/provenance.html')
    @app.get('/document-reader/soft-scan-trigger15/review.css')
    @app.get('/document-reader/emdk-scanning11/assets/home_screen.png')
    @app.get('/document-reader/emdk-scanning11/assets/status_idle.png')
    @app.get('/document-reader/emdk-scanning11/assets/status_scanning.png')
    @app.get('/document-reader/emdk-scanning11/clean.html')
    @app.get('/document-reader/emdk-scanning11/index.html')
    @app.get('/document-reader/emdk-scanning11/original.html')
    @app.get('/document-reader/emdk-scanning11/provenance.html')
    @app.get('/document-reader/emdk-scanning11/review.css')
    @app.get('/document-reader/stagenow-filemgr54/clean.html')
    @app.get('/document-reader/stagenow-filemgr54/index.html')
    @app.get('/document-reader/stagenow-filemgr54/original.html')
    @app.get('/document-reader/stagenow-filemgr54/provenance.html')
    @app.get('/document-reader/stagenow-filemgr54/review.css')
    @app.get('/document-reader/datawedge-rfid15/assets/nested_bundles_labelled.png')
    @app.get('/document-reader/datawedge-rfid15/assets/setconfig_nested.jpg')
    @app.get('/document-reader/datawedge-rfid15/clean.html')
    @app.get('/document-reader/datawedge-rfid15/index.html')
    @app.get('/document-reader/datawedge-rfid15/original.html')
    @app.get('/document-reader/datawedge-rfid15/provenance.html')
    @app.get('/document-reader/datawedge-rfid15/review.css')
    @app.get('/document-reader/datawedge-intent15/assets/app_signature.png')
    @app.get('/document-reader/datawedge-intent15/assets/component_info.png')
    @app.get('/document-reader/datawedge-intent15/assets/component_info_list.png')
    @app.get('/document-reader/datawedge-intent15/assets/content_provider.png')
    @app.get('/document-reader/datawedge-intent15/assets/intent_output.png')
    @app.get('/document-reader/datawedge-intent15/assets/new_component.png')
    @app.get('/document-reader/datawedge-intent15/assets/select_app.png')
    @app.get('/document-reader/datawedge-intent15/clean.html')
    @app.get('/document-reader/datawedge-intent15/index.html')
    @app.get('/document-reader/datawedge-intent15/original.html')
    @app.get('/document-reader/datawedge-intent15/provenance.html')
    @app.get('/document-reader/datawedge-intent15/review.css')
    @app.get('/document-reader/datawedge-keystroke13/assets/data-formatting-ordering.png')
    @app.get('/document-reader/datawedge-keystroke13/assets/digital-link.png')
    @app.get('/document-reader/datawedge-keystroke13/assets/dw_6.7_data_formatting_and_ordering.jpg')
    @app.get('/document-reader/datawedge-keystroke13/assets/dw_6.7_data_separating.jpg')
    @app.get('/document-reader/datawedge-keystroke13/assets/dw_keystroke_advanced_data_formatting.png')
    @app.get('/document-reader/datawedge-keystroke13/assets/dw_keystroke_enter_string_tab.png')
    @app.get('/document-reader/datawedge-keystroke13/assets/dw_keystroke_find_string.png')
    @app.get('/document-reader/datawedge-keystroke13/assets/dw_keystroke_replace_plus.png')
    @app.get('/document-reader/datawedge-keystroke13/assets/dw_keystroke_replace_string.png')
    @app.get('/document-reader/datawedge-keystroke13/assets/dw_keystroke_replace_string_2.png')
    @app.get('/document-reader/datawedge-keystroke13/assets/dw_keystroke_rule0_actions.png')
    @app.get('/document-reader/datawedge-keystroke13/assets/dw_keystroke_rule0_actions_2.png')
    @app.get('/document-reader/datawedge-keystroke13/assets/dw_keystroke_rule0_actions_3.png')
    @app.get('/document-reader/datawedge-keystroke13/assets/dw_keystroke_rule0_actions_new_action.png')
    @app.get('/document-reader/datawedge-keystroke13/assets/dw_keystroke_rules.png')
    @app.get('/document-reader/datawedge-keystroke13/assets/dw_keystroke_tap_advanced_data_formatting.png')
    @app.get('/document-reader/datawedge-keystroke13/assets/gs1-data-format-1.png')
    @app.get('/document-reader/datawedge-keystroke13/assets/gs1-data-format-2.png')
    @app.get('/document-reader/datawedge-keystroke13/assets/keystroke_output.png')
    @app.get('/document-reader/datawedge-keystroke13/assets/send-tokens.png')
    @app.get('/document-reader/datawedge-keystroke13/assets/separator.jpg')
    @app.get('/document-reader/datawedge-keystroke13/assets/token-separator.png')
    @app.get('/document-reader/datawedge-keystroke13/assets/token_order.jpg')
    @app.get('/document-reader/datawedge-keystroke13/assets/token_selector.jpg')
    @app.get('/document-reader/datawedge-keystroke13/assets/workflow-data-separator.png')
    @app.get('/document-reader/datawedge-keystroke13/assets/workflow-specific.png')
    @app.get('/document-reader/datawedge-keystroke13/clean.html')
    @app.get('/document-reader/datawedge-keystroke13/index.html')
    @app.get('/document-reader/datawedge-keystroke13/original.html')
    @app.get('/document-reader/datawedge-keystroke13/provenance.html')
    @app.get('/document-reader/datawedge-keystroke13/review.css')
    @app.get('/document-reader/emdk-xamarin-sam7/assets/SamSample1.png')
    @app.get('/document-reader/emdk-xamarin-sam7/assets/logo.png')
    @app.get('/document-reader/emdk-xamarin-sam7/clean.html')
    @app.get('/document-reader/emdk-xamarin-sam7/index.html')
    @app.get('/document-reader/emdk-xamarin-sam7/original.html')
    @app.get('/document-reader/emdk-xamarin-sam7/provenance.html')
    @app.get('/document-reader/emdk-xamarin-sam7/review.css')
    @app.get('/document-reader/stagenow-wifi511/clean.html')
    @app.get('/document-reader/stagenow-wifi511/index.html')
    @app.get('/document-reader/stagenow-wifi511/original.html')
    @app.get('/document-reader/stagenow-wifi511/provenance.html')
    @app.get('/document-reader/stagenow-wifi511/review.css')
    @app.get('/document-reader/eb-intent30/clean.html')
    @app.get('/document-reader/eb-intent30/index.html')
    @app.get('/document-reader/eb-intent30/original.html')
    @app.get('/document-reader/eb-intent30/provenance.html')
    @app.get('/document-reader/eb-intent30/review.css')
    @app.get('/document-reader/dw15-faq/assets/version_selector.png')
    @app.get('/document-reader/dw15-faq/clean.html')
    @app.get('/document-reader/dw15-faq/index.html')
    @app.get('/document-reader/dw15-faq/original.html')
    @app.get('/document-reader/dw15-faq/provenance.html')
    @app.get('/document-reader/dw15-faq/review.css')
    @app.get('/document-reader/dw11-result/clean.html')
    @app.get('/document-reader/dw11-result/index.html')
    @app.get('/document-reader/dw11-result/original.html')
    @app.get('/document-reader/dw11-result/provenance.html')
    @app.get('/document-reader/dw11-result/review.css')
    @app.get('/document-reader/dw14-rfid/assets/profile-rwdemo.jpg')
    @app.get('/document-reader/dw14-rfid/assets/rfid-input.jpg')
    @app.get('/document-reader/dw14-rfid/clean.html')
    @app.get('/document-reader/dw14-rfid/index.html')
    @app.get('/document-reader/dw14-rfid/original.html')
    @app.get('/document-reader/dw14-rfid/provenance.html')
    @app.get('/document-reader/dw14-rfid/review.css')
    @app.get('/document-reader/emdk11-rs6100/clean.html')
    @app.get('/document-reader/emdk11-rs6100/index.html')
    @app.get('/document-reader/emdk11-rs6100/original.html')
    @app.get('/document-reader/emdk11-rs6100/provenance.html')
    @app.get('/document-reader/emdk11-rs6100/review.css')
    @app.get('/document-reader/dw112-workflow/assets/free-form-capture-params.png')
    @app.get('/document-reader/dw112-workflow/assets/free-form-capture.png')
    @app.get('/document-reader/dw112-workflow/assets/id-doc-params.png')
    @app.get('/document-reader/dw112-workflow/assets/id-icon.png')
    @app.get('/document-reader/dw112-workflow/assets/license-plate-icon.png')
    @app.get('/document-reader/dw112-workflow/assets/license-plate-params.png')
    @app.get('/document-reader/dw112-workflow/assets/license-plate.png')
    @app.get('/document-reader/dw112-workflow/assets/meter-icon.png')
    @app.get('/document-reader/dw112-workflow/assets/meter-params.png')
    @app.get('/document-reader/dw112-workflow/assets/meter.png')
    @app.get('/document-reader/dw112-workflow/assets/ocr-feedback-params.png')
    @app.get('/document-reader/dw112-workflow/assets/tin-icon.png')
    @app.get('/document-reader/dw112-workflow/assets/tin-params.png')
    @app.get('/document-reader/dw112-workflow/assets/tin.png')
    @app.get('/document-reader/dw112-workflow/assets/vin-icon.png')
    @app.get('/document-reader/dw112-workflow/assets/vin-params.png')
    @app.get('/document-reader/dw112-workflow/assets/vin.png')
    @app.get('/document-reader/dw112-workflow/assets/workflow-input.png')
    @app.get('/document-reader/dw112-workflow/clean.html')
    @app.get('/document-reader/dw112-workflow/index.html')
    @app.get('/document-reader/dw112-workflow/original.html')
    @app.get('/document-reader/dw112-workflow/provenance.html')
    @app.get('/document-reader/dw112-workflow/review.css')
    @app.get('/document-reader/dw81-licensing/assets/license_required.png')
    @app.get('/document-reader/dw81-licensing/clean.html')
    @app.get('/document-reader/dw81-licensing/index.html')
    @app.get('/document-reader/dw81-licensing/original.html')
    @app.get('/document-reader/dw81-licensing/provenance.html')
    @app.get('/document-reader/dw81-licensing/review.css')
    @app.get('/document-reader/emdk74-cradle/clean.html')
    @app.get('/document-reader/emdk74-cradle/index.html')
    @app.get('/document-reader/emdk74-cradle/original.html')
    @app.get('/document-reader/emdk74-cradle/provenance.html')
    @app.get('/document-reader/emdk74-cradle/review.css')
    @app.get('/document-reader/dw82-rfid/assets/profile-rwdemo.jpg')
    @app.get('/document-reader/dw82-rfid/clean.html')
    @app.get('/document-reader/dw82-rfid/index.html')
    @app.get('/document-reader/dw82-rfid/original.html')
    @app.get('/document-reader/dw82-rfid/provenance.html')
    @app.get('/document-reader/dw82-rfid/review.css')
    @app.get('/document-reader/oemconfig135-power/clean.html')
    @app.get('/document-reader/oemconfig135-power/index.html')
    @app.get('/document-reader/oemconfig135-power/original.html')
    @app.get('/document-reader/oemconfig135-power/provenance.html')
    @app.get('/document-reader/oemconfig135-power/review.css')
    @app.get('/document-reader/emdk73-barcode/assets/Barcode.jpg')
    @app.get('/document-reader/emdk73-barcode/assets/Barcode_data-review.png')
    @app.get('/document-reader/emdk73-barcode/assets/Barcode_scanner_list.jpg')
    @app.get('/document-reader/emdk73-barcode/clean.html')
    @app.get('/document-reader/emdk73-barcode/index.html')
    @app.get('/document-reader/emdk73-barcode/original.html')
    @app.get('/document-reader/emdk73-barcode/provenance.html')
    @app.get('/document-reader/emdk73-barcode/review.css')
    @app.get('/document-reader/stagenow32-lki/clean.html')
    @app.get('/document-reader/stagenow32-lki/index.html')
    @app.get('/document-reader/stagenow32-lki/original.html')
    @app.get('/document-reader/stagenow32-lki/provenance.html')
    @app.get('/document-reader/stagenow32-lki/review.css')
    @app.get('/document-reader/dw73-suspend/clean.html')
    @app.get('/document-reader/dw73-suspend/index.html')
    @app.get('/document-reader/dw73-suspend/original.html')
    @app.get('/document-reader/dw73-suspend/provenance.html')
    @app.get('/document-reader/dw73-suspend/review.css')
    @app.get('/document-reader/emdk13-et51ce/clean.html')
    @app.get('/document-reader/emdk13-et51ce/index.html')
    @app.get('/document-reader/emdk13-et51ce/original.html')
    @app.get('/document-reader/emdk13-et51ce/provenance.html')
    @app.get('/document-reader/emdk13-et51ce/review.css')
    @app.get('/document-reader/xamarin80-uimgr/assets/mx131_activity.png')
    @app.get('/document-reader/xamarin80-uimgr/clean.html')
    @app.get('/document-reader/xamarin80-uimgr/index.html')
    @app.get('/document-reader/xamarin80-uimgr/original.html')
    @app.get('/document-reader/xamarin80-uimgr/provenance.html')
    @app.get('/document-reader/xamarin80-uimgr/review.css')
    @app.get('/document-reader/eb16-printer/assets/camera_source.png')
    @app.get('/document-reader/eb16-printer/assets/right-click_view_source.png')
    @app.get('/document-reader/eb16-printer/clean.html')
    @app.get('/document-reader/eb16-printer/index.html')
    @app.get('/document-reader/eb16-printer/original.html')
    @app.get('/document-reader/eb16-printer/provenance.html')
    @app.get('/document-reader/eb16-printer/review.css')
    @app.get('/document-reader/oeminfo-properties/clean.html')
    @app.get('/document-reader/oeminfo-properties/index.html')
    @app.get('/document-reader/oeminfo-properties/original.html')
    @app.get('/document-reader/oeminfo-properties/provenance.html')
    @app.get('/document-reader/oeminfo-properties/review.css')
    @app.get('/document-reader/eb56-rhofile/clean.html')
    @app.get('/document-reader/eb56-rhofile/index.html')
    @app.get('/document-reader/eb56-rhofile/original.html')
    @app.get('/document-reader/eb56-rhofile/provenance.html')
    @app.get('/document-reader/eb56-rhofile/review.css')
    @app.get('/document-reader/dw15-switch-profile/clean.html')
    @app.get('/document-reader/dw15-switch-profile/index.html')
    @app.get('/document-reader/dw15-switch-profile/original.html')
    @app.get('/document-reader/dw15-switch-profile/review.css')
    @app.get('/document-reader/stagenow522-nav/assets/mx131_activity.png')
    @app.get('/document-reader/stagenow522-nav/clean.html')
    @app.get('/document-reader/stagenow522-nav/index.html')
    @app.get('/document-reader/stagenow522-nav/original.html')
    @app.get('/document-reader/stagenow522-nav/review.css')
    @app.get('/document-reader/eb34-battery/assets/indicator-1.png')
    @app.get('/document-reader/eb34-battery/assets/indicator-2.png')
    @app.get('/document-reader/eb34-battery/assets/indicator-3.png')
    @app.get('/document-reader/eb34-battery/assets/indicator-4.png')
    @app.get('/document-reader/eb34-battery/clean.html')
    @app.get('/document-reader/eb34-battery/index.html')
    @app.get('/document-reader/eb34-battery/original.html')
    @app.get('/document-reader/eb34-battery/provenance.html')
    @app.get('/document-reader/eb34-battery/review.css')
    @app.get('/document-reader/ehs8-settings/assets/settings-scope.png')
    @app.get('/document-reader/ehs8-settings/clean.html')
    @app.get('/document-reader/ehs8-settings/index.html')
    @app.get('/document-reader/ehs8-settings/original.html')
    @app.get('/document-reader/ehs8-settings/provenance.html')
    @app.get('/document-reader/ehs8-settings/review.css')
    @app.get('/document-reader/dw82-gs1-intent/clean.html')
    @app.get('/document-reader/dw82-gs1-intent/index.html')
    @app.get('/document-reader/dw82-gs1-intent/original.html')
    @app.get('/document-reader/dw82-gs1-intent/provenance.html')
    @app.get('/document-reader/dw82-gs1-intent/review.css')
    @app.get('/document-reader/eb33-featuredemo/assets/feature-demo-barcode.png')
    @app.get('/document-reader/eb33-featuredemo/clean.html')
    @app.get('/document-reader/eb33-featuredemo/index.html')
    @app.get('/document-reader/eb33-featuredemo/original.html')
    @app.get('/document-reader/eb33-featuredemo/provenance.html')
    @app.get('/document-reader/eb33-featuredemo/review.css')
    @app.get('/document-reader/stagenow58-dsd/assets/csp-library-review.png')
    @app.get('/document-reader/stagenow58-dsd/clean.html')
    @app.get('/document-reader/stagenow58-dsd/index.html')
    @app.get('/document-reader/stagenow58-dsd/original.html')
    @app.get('/document-reader/stagenow58-dsd/provenance.html')
    @app.get('/document-reader/stagenow58-dsd/review.css')
    @app.get('/document-reader/dw113-launcher/assets/dw-profile-diagram.png')
    @app.get('/document-reader/dw113-launcher/clean.html')
    @app.get('/document-reader/dw113-launcher/index.html')
    @app.get('/document-reader/dw113-launcher/original.html')
    @app.get('/document-reader/dw113-launcher/provenance.html')
    @app.get('/document-reader/dw113-launcher/review.css')
    @app.get('/document-reader/mx154-filemgr/clean.html')
    @app.get('/document-reader/mx154-filemgr/index.html')
    @app.get('/document-reader/mx154-filemgr/original.html')
    @app.get('/document-reader/mx154-filemgr/provenance.html')
    @app.get('/document-reader/mx154-filemgr/review.css')
    @app.get('/document-reader/eb56-api-runtime/clean.html')
    @app.get('/document-reader/eb56-api-runtime/index.html')
    @app.get('/document-reader/eb56-api-runtime/original.html')
    @app.get('/document-reader/eb56-api-runtime/provenance.html')
    @app.get('/document-reader/eb56-api-runtime/review.css')
    @app.get('/document-reader/dw62-intent-receiver/assets/intent-output.png')
    @app.get('/document-reader/dw62-intent-receiver/clean.html')
    @app.get('/document-reader/dw62-intent-receiver/index.html')
    @app.get('/document-reader/dw62-intent-receiver/original.html')
    @app.get('/document-reader/dw62-intent-receiver/provenance.html')
    @app.get('/document-reader/dw62-intent-receiver/review.css')
    @app.get('/document-reader/ehs40-settings-access/assets/prefs_1.png')
    @app.get('/document-reader/ehs40-settings-access/assets/prefs_2.png')
    @app.get('/document-reader/ehs40-settings-access/assets/prefs_3.png')
    @app.get('/document-reader/ehs40-settings-access/assets/prefs_admin_menu.png')
    @app.get('/document-reader/ehs40-settings-access/clean.html')
    @app.get('/document-reader/ehs40-settings-access/index.html')
    @app.get('/document-reader/ehs40-settings-access/original.html')
    @app.get('/document-reader/ehs40-settings-access/provenance.html')
    @app.get('/document-reader/ehs40-settings-access/review.css')
    @app.get('/document-reader/eb17-buttonbar/clean.html')
    @app.get('/document-reader/eb17-buttonbar/index.html')
    @app.get('/document-reader/eb17-buttonbar/original.html')
    @app.get('/document-reader/eb17-buttonbar/provenance.html')
    @app.get('/document-reader/eb17-buttonbar/review.css')
    @app.get('/document-reader/ehs40-wireless/assets/homePrompt.png')
    @app.get('/document-reader/ehs40-wireless/clean.html')
    @app.get('/document-reader/ehs40-wireless/index.html')
    @app.get('/document-reader/ehs40-wireless/original.html')
    @app.get('/document-reader/ehs40-wireless/provenance.html')
    @app.get('/document-reader/ehs40-wireless/review.css')
    @app.get('/document-reader/xamarin70-scanner/clean.html')
    @app.get('/document-reader/xamarin70-scanner/index.html')
    @app.get('/document-reader/xamarin70-scanner/original.html')
    @app.get('/document-reader/xamarin70-scanner/provenance.html')
    @app.get('/document-reader/xamarin70-scanner/review.css')
    @app.get('/document-reader/rfid-xamarin-trigger/clean.html')
    @app.get('/document-reader/rfid-xamarin-trigger/index.html')
    @app.get('/document-reader/rfid-xamarin-trigger/original.html')
    @app.get('/document-reader/rfid-xamarin-trigger/provenance.html')
    @app.get('/document-reader/rfid-xamarin-trigger/review.css')
    @app.get('/document-reader/sc13-multiplugin-clean.html')
    @app.get('/document-reader/sc13-multiplugin-evidence.html')
    @app.get('/document-reader/sc13-wt5400-clean.html')
    @app.get('/document-reader/sc13-wt5400-evidence.html')
    @app.get('/document-reader/dw15-profiles-list/clean.html')
    @app.get('/document-reader/dw15-profiles-list/index.html')
    @app.get('/document-reader/dw15-profiles-list/original.html')
    @app.get('/document-reader/dw15-profiles-list/provenance.html')
    @app.get('/document-reader/dw15-profiles-list/review.css')
    @app.get('/document-reader/emdk70-dependency/assets/browse_repos_01.png')
    @app.get('/document-reader/emdk70-dependency/assets/gradle_01.png')
    @app.get('/document-reader/emdk70-dependency/assets/install_plugin_01.png')
    @app.get('/document-reader/emdk70-dependency/assets/install_plugin_02.png')
    @app.get('/document-reader/emdk70-dependency/assets/install_plugin_03.png')
    @app.get('/document-reader/emdk70-dependency/assets/install_plugin_05.png')
    @app.get('/document-reader/emdk70-dependency/assets/uninstall_02.png')
    @app.get('/document-reader/emdk70-dependency/assets/uninstall_03.png')
    @app.get('/document-reader/emdk70-dependency/clean.html')
    @app.get('/document-reader/emdk70-dependency/index.html')
    @app.get('/document-reader/emdk70-dependency/original.html')
    @app.get('/document-reader/emdk70-dependency/provenance.html')
    @app.get('/document-reader/emdk70-dependency/review.css')
    @app.get('/document-reader/stagenow56-smartprofiles/assets/sn50_smartprofile_02.png')
    @app.get('/document-reader/stagenow56-smartprofiles/assets/sn50_smartprofile_03.png')
    @app.get('/document-reader/stagenow56-smartprofiles/assets/sn50_smartprofile_04.png')
    @app.get('/document-reader/stagenow56-smartprofiles/assets/sn50_smartprofile_06.png')
    @app.get('/document-reader/stagenow56-smartprofiles/assets/sn5_01.png')
    @app.get('/document-reader/stagenow56-smartprofiles/assets/sn5_02.png')
    @app.get('/document-reader/stagenow56-smartprofiles/assets/sn5_03.png')
    @app.get('/document-reader/stagenow56-smartprofiles/assets/sn5_05.png')
    @app.get('/document-reader/stagenow56-smartprofiles/assets/sn5_06.png')
    @app.get('/document-reader/stagenow56-smartprofiles/assets/sn5_07.png')
    @app.get('/document-reader/stagenow56-smartprofiles/assets/sn5_08.png')
    @app.get('/document-reader/stagenow56-smartprofiles/assets/sn5_09.png')
    @app.get('/document-reader/stagenow56-smartprofiles/assets/sn5_10.png')
    @app.get('/document-reader/stagenow56-smartprofiles/assets/sn5_11.png')
    @app.get('/document-reader/stagenow56-smartprofiles/assets/sn5_12.png')
    @app.get('/document-reader/stagenow56-smartprofiles/clean.html')
    @app.get('/document-reader/stagenow56-smartprofiles/index.html')
    @app.get('/document-reader/stagenow56-smartprofiles/original.html')
    @app.get('/document-reader/stagenow56-smartprofiles/provenance.html')
    @app.get('/document-reader/stagenow56-smartprofiles/review.css')
    @app.get("/document-reader/coverage-review.html")
    @app.get("/document-reader/coverage-review.css")
    @app.get("/document-reader/review-queue.html")
    @app.get("/document-reader/review-queue.js")
    @app.get("/document-reader/project-shift.html")
    @app.get("/document-reader/project-shift.css")
    @app.get("/document-reader/project-shift-comparison.svg")
    @app.get("/document-reader/integrated-findings-20261130.html")
    @app.get("/document-reader/integrated-findings-20261130.css")
    @app.get("/document-reader/Zebra_Integrated_Findings_20261130.pdf")
    @app.get("/document-reader/Zebra_Final_Findings_20261207.pdf")
    @app.get("/document-reader/privacy-policy.html")
    @app.get("/privacy-policy")
    @app.get("/document-reader/prospective-harness-workbook.xlsx")
    @app.get("/document-reader/prospective-harness-matrix.csv")
    @app.get("/document-reader/harness-console-topology.png")
    @app.get("/document-reader/harness-analytics-outcome-b.png")
    @app.get("/document-reader/demo-poster-v100.png")
    @app.get("/document-reader/live-techdocs-check-20261225.json")
    @app.get("/document-reader/favicon.svg")
    @app.get("/document-reader/newsreader-normal.woff2")
    @app.get("/document-reader/AtkinsonHyperlegibleNext-Variable.woff2")
    @app.get("/document-reader/AtkinsonHyperlegibleMono-Variable.woff2")
    @app.get("/document-reader/corpus-v2.json")
    @app.get("/document-reader/corpus-v2-summary.json")
    @app.get("/document-reader/corpus-census-summary.json")
    @app.get("/document-reader/corpus-census-rows.json")
    @app.get("/document-reader/live-browse-20261225.json")
    @app.get("/document-reader/Zebra_Executive_Brief_2p.pdf")
    @app.get("/document-reader/portal-v2.js")
    @app.get("/document-reader/knowledge-universe.js")
    @app.get("/document-reader/fonts/newsreader-normal.woff2")
    @app.get("/document-reader/fonts/newsreader-italic.woff2")
    @app.get("/document-reader/fonts/AtkinsonHyperlegibleNext-Variable.woff2")
    @app.get("/document-reader/fonts/AtkinsonHyperlegibleNext-Italic-Variable.woff2")
    @app.get("/document-reader/fonts/AtkinsonHyperlegibleMono-Variable.woff2")
    @app.get("/document-reader/methods.html")
    @app.get("/document-reader/engine.js")
    @app.get("/document-reader/page.js")
    @app.get("/document-reader/fixture.js")
    @app.get("/document-reader/style.css")
    @app.get("/document-reader/oeminfo-stagenow_access_mgr.png")
    @app.get("/document-reader/oeminfo-oeminfo_coding.jpg")
    @app.get("/document-reader/zebra-cases.csv")
    @app.get("/document-reader/zebra-cases.xlsx")
    @app.get("/document-reader/priority-cases.csv")
    @app.get("/document-reader/priority-cases.xlsx")
    @app.get("/app.js")
    @app.get("/style.css")
    @app.get("/concept-demo.js")
    @app.get("/concept-demo.css")
    @app.get("/review-workspace.js")
    @app.get("/review-workspace.css")
    def frontend(request: Request):
        asset = assets.get(request.url.path)
        if asset is None:
            raise APIError(404, "NOT_FOUND", "Requested route was not found.")
        content, media_type = asset
        return Response(content=content, media_type=media_type)

    @app.get("/original/")
    @app.get("/original/{path:path}")
    def original_frontend(request: Request):
        asset = assets.get(request.url.path)
        if asset is None:
            raise APIError(404, "NOT_FOUND", "Requested route was not found.")
        content, media_type = asset
        return Response(content=content, media_type=media_type)

    return app
