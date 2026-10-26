"""Fixed public evidence projection: no persistence, private records or network I/O."""
from copy import deepcopy
from pathlib import Path
import re

from .app import _compose_app, _frontend_assets
from .contracts import load_seed
from .storage import NotFoundError
from .research_public import PublicResearch

ROOT = Path(__file__).resolve().parents[1]


class PublicEvidence:
    def __init__(self, seed):
        self._seed = deepcopy(seed)

    def readiness(self):
        return {"status": "ok", "mode": "PUBLIC_READ_ONLY", "persistentStorage": False}

    def list_cases(self):
        return [{"id": case["id"], "question": case["question"],
                 "recordedRunCount": sum(run["caseId"] == case["id"] for run in self._seed["runs"])}
                for case in sorted(self._seed["cases"], key=lambda case: case["id"])]

    def get_case(self, case_id):
        case = next((case for case in self._seed["cases"] if case["id"] == case_id), None)
        if case is None:
            raise NotFoundError("Public question not found")
        return deepcopy({"case": case, "runs": sorted(
            [run for run in self._seed["runs"] if run["caseId"] == case_id], key=lambda run: run["id"])})


def create_public_demo_app(*, enable_original_snapshot=False):
    # Deliberately no configurable store, URL, filesystem path or database fallback.
    store = PublicEvidence(load_seed(ROOT / "data" / "seed.json"))
    assets = _frontend_assets(ROOT / "frontend", allow_original_snapshot=enable_original_snapshot)
    return _compose_app(store, assets, None, public_read_only=True,
                        research_store=PublicResearch(ROOT / "data" / "research_public.json"))


class ObservationalPublicEvidence(PublicEvidence):
    def __init__(self, seed, projection_digest, build_commit):
        super().__init__(seed)
        self._projection_digest = projection_digest
        self._build_commit = build_commit if type(build_commit) is str and re.fullmatch(r'[0-9a-f]{40}', build_commit) else None

    def readiness(self):
        result = super().readiness()
        result.update(release='observational-review-v1', buildCommit=self._build_commit,
                      projectionCanonicalSha256=self._projection_digest)
        return result


def create_observational_demo_app(*, build_commit=None):
    # Fixed reviewed public-only artifact, no configurable path, DB or import API.
    research = PublicResearch(ROOT / 'research-evidence/d2-20261026/research_public.preview.json')
    store = ObservationalPublicEvidence(load_seed(ROOT / 'data/seed.json'),
                                       research.projection_digest, build_commit)
    assets = _frontend_assets(ROOT / 'frontend', allow_original_snapshot=False)
    return _compose_app(store, assets, None, public_read_only=True, research_store=research)
