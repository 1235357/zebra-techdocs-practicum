"""Fixed public evidence projection: no persistence, private records or network I/O."""
from copy import deepcopy
from pathlib import Path

from .app import _compose_app, _frontend_assets
from .contracts import load_seed
from .storage import NotFoundError
from .forum_case import forum_case, FORUM_CASE_ID, web_case, WEB_CASE_ID

ROOT = Path(__file__).resolve().parents[1]


class PublicEvidence:
    def __init__(self, seed):
        self._seed = deepcopy(seed)

    def readiness(self):
        return {"status": "ok", "mode": "PUBLIC_READ_ONLY", "persistentStorage": False}

    def list_cases(self):
        return [{"id": case["id"], "question": case["question"],
                 "recordedRunCount": sum(run["caseId"] == case["id"] for run in self._seed["runs"])}
                for case in [web_case(), forum_case(), *sorted(self._seed["cases"], key=lambda case: case["id"])]]

    def get_case(self, case_id):
        if case_id == WEB_CASE_ID:
            return {"case": web_case(), "runs": []}
        if case_id == FORUM_CASE_ID:
            return {"case": forum_case(), "runs": []}
        case = next((case for case in self._seed["cases"] if case["id"] == case_id), None)
        if case is None:
            raise NotFoundError("Public question not found")
        return deepcopy({"case": case, "runs": sorted(
            [run for run in self._seed["runs"] if run["caseId"] == case_id], key=lambda run: run["id"])})


def create_public_demo_app(*, enable_original_snapshot=False):
    # Deliberately no configurable store, URL, filesystem path or database fallback.
    store = PublicEvidence(load_seed(ROOT / "data" / "seed.json"))
    assets = _frontend_assets(ROOT / "frontend", allow_original_snapshot=enable_original_snapshot)
    return _compose_app(store, assets, None, public_read_only=True)
