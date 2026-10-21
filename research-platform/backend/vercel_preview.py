"""Preview-only composition; no credentials logged, connections or schema writes.

Environment is read only by the explicit factory/root ASGI entrypoint. Deployment
Protection and target isolation must be independently verified before deployment.
"""
import os
import re
from pathlib import Path
from urllib.parse import parse_qsl, urlencode, urlsplit

from .app import create_preview_app, create_unavailable_preview_app
from .contracts import StartupError, load_seed
from .postgres_schema import migration_sha256
from .postgres_store import PostgresStore, validate_database_url
from .preview_config import PreviewSettings, validate_preview_origin
from .runtime_diagnostics import report_stage

ROOT = Path(__file__).resolve().parents[1]
REVIEWED_MIGRATION_SHA256 = "1cb50906fefccead59c7373c7c0c5066881a5e7cb3c07073d21244fe40e4fcc8"


def preview_origin(values):
    """Prefer the stable branch UI; never infer trust from request headers."""
    if values.get("VERCEL_ENV") != "preview":
        raise StartupError("Preview runtime is unavailable")
    # A supplied but malformed branch URL is an error, not a fallback signal.
    host = values.get("VERCEL_BRANCH_URL")
    if host is None or host == "":
        host = values.get("VERCEL_URL")
    if type(host) is not str:
        raise StartupError("Preview runtime is unavailable")
    return validate_preview_origin("https://" + host)


def verified_database_url(value):
    """Strengthen provider require TLS locally; never modify stored environment.

    Keep the adapter's strict option allowlist. No libpq service, custom CA,
    additional options, insecure TLS modes or loopback targets are accepted.
    """
    try:
        if (type(value) is not str or not value.isascii()
                or any(c.isspace() for c in value) or "\\" in value or "#" in value
                or re.search(r"%(?![0-9a-fA-F]{2})", value)):
            raise ValueError
        parsed = urlsplit(value)
        pairs = parse_qsl(parsed.query, strict_parsing=True)
        params = dict(pairs)
        if (len(pairs) != len(params)
                or set(params) - {"sslmode", "sslrootcert", "channel_binding"}
                or params.get("sslmode") not in {"require", "verify-full"}
                or params.get("sslrootcert", "system") != "system"):
            raise ValueError
        validate_preview_origin("https://" + (parsed.hostname or ""))
        params.update(sslmode="verify-full", sslrootcert="system")
        return validate_database_url(parsed._replace(query=urlencode(params)).geturl())
    except (ValueError, TypeError, StartupError):
        raise StartupError("Preview runtime is unavailable") from None


def create_vercel_preview_app(values=None):
    """Snapshot configuration and fixed local assets; defer all DB I/O to requests.

    Missing/invalid configuration and non-Preview deployment remain unavailable,
    while the frontend loads its ordinary persistent-storage-unavailable state.
    """
    values = os.environ if values is None else values
    stage = "ENVIRONMENT_REJECTED"
    try:
        if values.get("VERCEL_ENV") != "preview":
            raise StartupError("Preview runtime is unavailable")
        stage = "ORIGIN_REJECTED"
        settings = PreviewSettings(preview_origin(values))
        stage = "DATABASE_CONFIG_REJECTED"
        database_url = verified_database_url(values.get("DATABASE_URL"))
        stage = "MIGRATION_DIGEST_REJECTED"
        if migration_sha256() != REVIEWED_MIGRATION_SHA256:
            raise StartupError("Preview runtime is unavailable")
        stage = "SEED_REJECTED"
        seed = load_seed(ROOT / "data" / "seed.json")
        stage = "STORE_CONFIG_REJECTED"
        store = PostgresStore(database_url, seed,
                              migration_sha256=REVIEWED_MIGRATION_SHA256)
    except (StartupError, OSError):
        report_stage(stage)
        # No exception diagnostics, environment values or secret-bearing reprs.
        return create_unavailable_preview_app(ROOT / "frontend")
    return create_preview_app(settings, ROOT / "frontend", store=store)
