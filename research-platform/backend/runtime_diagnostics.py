"""Fixed server-log stage codes only; never exception text or runtime values.

These codes locate a failure stage, not a root cause or deployment-success claim.
No public diagnostic API, SQL, connection attributes or exception metadata exist.
"""
import logging

LOGGER = logging.getLogger("zebra.runtime")
_CODES = frozenset({
    "ENVIRONMENT_REJECTED", "ORIGIN_REJECTED", "DATABASE_CONFIG_REJECTED",
    "MIGRATION_DIGEST_REJECTED", "SEED_REJECTED", "STORE_CONFIG_REJECTED",
    "DRIVER_IMPORT_FAILED", "CONNECT_TLS_FAILED", "TRANSACTION_BEGIN_FAILED",
    "SCHEMA_CONTRACT_FAILED", "OPERATION_FAILED", "COMMIT_FAILED", "CLOSE_FAILED",
    "TLS_TRUST_FAILED", "STARTUP_OPTIONS_REJECTED", "AUTHENTICATION_FAILED",
    "DIAGNOSTIC_UNKNOWN",
})


def report_stage(code):
    """Allowlist every emitted value; logging must not change request behavior."""
    safe_code = code if type(code) is str and code in _CODES else "DIAGNOSTIC_UNKNOWN"
    try:
        LOGGER.warning("ZEBRA_RUNTIME %s", safe_code, exc_info=None, stack_info=False)
    except Exception:
        pass  # Diagnostics are best effort, never a persistence success signal.


def connection_failure_code(error):
    """Consume known driver wording internally; return only a fixed category.

    No driver text, args, host, SQLSTATE or metadata is retained or emitted.
    Unknown/changed wording remains inconclusive. This never retries a login.
    """
    try:
        text = str(error).lower()
        # Authentication takes priority if a driver aggregates multiple failures.
        if "password authentication failed" in text:
            return "AUTHENTICATION_FAILED"
        if "root certificate file" in text or "certificate verify failed" in text:
            return "TLS_TRUST_FAILED"
        if "unsupported startup parameter" in text:
            return "STARTUP_OPTIONS_REJECTED"
    except Exception:
        pass
    return "CONNECT_TLS_FAILED"
