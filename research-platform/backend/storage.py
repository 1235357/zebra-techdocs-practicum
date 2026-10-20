"""Storage boundary only: no connection, migration or fallback side effects."""
from typing import Protocol

class NotFoundError(LookupError):
    pass

class IdempotencyConflictError(ValueError):
    pass

class StorageUnavailableError(RuntimeError):
    pass

class AnalysisStore(Protocol):
    def readiness(self) -> dict: ...
    def list_cases(self) -> list: ...
    def get_case(self, case_id: str) -> dict: ...
    def get_analysis(self, analysis_id: str) -> dict: ...
    def create_analysis(self, case_id: str, idempotency_key: str) -> dict: ...

class UnavailablePreviewStore:
    """No credentials, connections, initialization or fake successful data."""
    def readiness(self):
        raise StorageUnavailableError("Preview persistence is not configured")
    def list_cases(self):
        raise StorageUnavailableError("Preview persistence is not configured")
    def get_case(self, case_id):
        raise StorageUnavailableError("Preview persistence is not configured")
    def get_analysis(self, analysis_id):
        raise StorageUnavailableError("Preview persistence is not configured")
    def create_analysis(self, case_id, idempotency_key):
        raise StorageUnavailableError("Preview persistence is not configured")
