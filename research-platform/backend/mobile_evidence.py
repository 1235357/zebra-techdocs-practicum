"""Fixed review-only evidence page, separate from the question/model workspace."""
import os
from pathlib import Path

from fastapi.responses import Response

from .app import _compose_app, _frontend_assets, _read_original_file
from .contracts import StartupError, load_seed
from .public_demo import PublicEvidence

ROOT = Path(__file__).resolve().parents[1]
# No request path or external URL is ever used to select a file.
REPORT_FILES = (
    ("/documentation-proposals/ehs-lifecycle/", "ehs-lifecycle.html", "text/html"),
    ("/documentation-proposals/ehs-lifecycle/evidence.json", "ehs-lifecycle.json", "application/json"),
    ("/documentation-proposals/ehs-lifecycle/question-only.json", "ehs-lifecycle-questions.json", "application/json"),
    ("/documentation-proposals/device-readiness/", "device-readiness.html", "text/html"),
    ("/documentation-proposals/device-readiness/evidence.json", "device-readiness.json", "application/json"),
    ("/documentation-proposals/device-readiness/question-only.json", "device-readiness-questions.json", "application/json"),
    ("/documentation-proposals/android-integration/", "android-integration.html", "text/html"),
    ("/documentation-proposals/android-integration/evidence.json", "android-integration.json", "application/json"),
    ("/documentation-proposals/android-integration/question-only.json", "android-integration-questions.json", "application/json"),
    ("/documentation-proposals/scanner-state/", "scanner-state.html", "text/html"),
    ("/research-cases/", "research-cases.html", "text/html"),
    ("/research-cases/evidence.json", "research-cases.json", "application/json"),
    ("/research-cases/question-only.json", "research-questions.json", "application/json"),
    ("/method-comparison/tc75/", "tc75-pair.html", "text/html"),
    ("/method-comparison/tc75/evidence.json", "tc75-pair.json", "application/json"),
    ("/method-comparison/tc75/style.css", "tc75-pair.css", "text/css"),
    ("/documentation-proposals/enterprise-browser-listener/", "enterprise-browser-listener.html", "text/html"),
    ("/documentation-proposals/enterprise-browser-listener/evidence.json", "enterprise-browser-listener.json", "application/json"),
    ("/method-analysis/", "method-analysis.html", "text/html"),
    ("/method-analysis/evidence.json", "method-analysis.json", "application/json"),
    ("/method-analysis/observations.json", "method-observations.json", "application/json"),
    ("/method-analysis/style.css", "method-analysis.css", "text/css"),
    ("/documentation-proposals/", "documentation-proposals.html", "text/html"),
    ("/mobile-evidence/", "index.html", "text/html"),
    ("/mobile-evidence/datawedge-comparison/", "datawedge-comparison.html", "text/html"),
    ("/mobile-evidence/datawedge-comparison.css", "datawedge-comparison.css", "text/css"),
    ("/mobile-evidence/tc26-comparison/", "tc26-comparison.html", "text/html"),
    ("/mobile-evidence/tc26-comparison.css", "tc26-comparison.css", "text/css"),
    ("/mobile-evidence/style.css", "style.css", "text/css"),
    ("/mobile-evidence/question-only.json", "question-only.json", "application/json"),
)
BATCH_REVIEW_FILES = (
    ("/batch-review/", "index.html", "text/html"),
    ("/batch-review/data.json", "data.json", "application/json"),
    ("/batch-review/app.js", "app.js", "text/javascript"),
    ("/batch-review/style.css", "style.css", "text/css"),
)
REPORT_FILE_LIMIT = 256 * 1024
HOME_MARKER = b'  <p id="deployment-mode"'
HOME_LINK = b'''  <section class="tour-bar" aria-label="New mobile software evidence report"><div><p class="eyebrow">New / two public-source cases</p><h2>TC26 scanner lifecycle &amp; DataWedge MultiBarcode</h2><p>Read the question, historical replies, official documentation and unresolved version checks separately. Neither case is a verified fix. No model or device run.</p><p><a href="/documentation-proposals/#case-index">Review the software documentation proposals</a> &middot; <a href="/method-analysis/">Read the overall method analysis</a> &middot; <a href="/documentation-proposals/android-integration/">New: OEMConfig and EMDK documentation revisions</a> &middot; <a href="/documentation-proposals/device-readiness/">New: OEMinfo and MX readiness revisions</a> &middot; <a href="/documentation-proposals/ehs-lifecycle/">New: two questions, one shared EHS lifecycle revision</a></p></div><a href="/mobile-evidence/">Open the two-case evidence report &rarr;</a></section>\n'''

# Fixed aggregate-only snapshot. No queue files or operator input are read.
WORKFLOW_COVERAGE = b'<section class="tour-bar" id="workflow-coverage" aria-labelledby="workflow-coverage-title"><div><p class="eyebrow">Snapshot: 10 November 2026</p><h2 id="workflow-coverage-title">Local review queue: all records pending</h2><p>2,854 records have entered the local offline review workflow. This is not a count of all Zebra forum questions or completed analyses. All 2,854 records remain pending.</p><p>21 records have candidate documentation leads. Another 1,394 need documentation discovery. Both groups await human scope and source review; they do not cover all records in the queue.</p><p>The 143 batches are technical groups of up to 20 records, not completed review batches.</p><p>This workflow has produced 0 additional completed reviews. It does not change the status of the existing case reports. No new verified fix, official documentation edit, model evaluation, or device test is claimed.</p><p>Only aggregate counts are shown here. The underlying records and review history are not published through this section. This is a dated snapshot, not a live progress feed.</p></div></section>\n'


def _report_assets():
    descriptor = None
    try:
        descriptor = os.open(ROOT / "frontend" / "mobile-evidence",
                             os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW)
        return {route: (_read_original_file(descriptor, [filename], REPORT_FILE_LIMIT), media_type)
                for route, filename, media_type in REPORT_FILES}
    except OSError as exc:
        raise StartupError("Fixed mobile evidence assets are unavailable") from exc
    finally:
        if descriptor is not None:
            os.close(descriptor)


def _batch_review_assets():
    # Separately fixed public directory. No private planner/source input is imported.
    descriptor = None
    try:
        descriptor = os.open(ROOT / "frontend" / "batch-review",
                             os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW)
        return {route: (_read_original_file(descriptor, [filename], REPORT_FILE_LIMIT), media_type)
                for route, filename, media_type in BATCH_REVIEW_FILES}
    except OSError as exc:
        raise StartupError("Fixed batch-review assets are unavailable") from exc
    finally:
        if descriptor is not None:
            os.close(descriptor)


def create_mobile_evidence_app(*, enable_original_snapshot=False, enable_workflow_coverage=False, enable_public_reader=False):
    # Public-only fixed data. No Preview configuration, driver, model, or I/O service.
    assets = _frontend_assets(ROOT / "frontend", allow_original_snapshot=enable_original_snapshot)
    report_assets = {**_report_assets(), **_batch_review_assets()}
    home, media_type = assets["/"]
    if home.count(HOME_MARKER) != 1:
        raise StartupError("Fixed homepage report insertion point is unavailable")
    coverage = WORKFLOW_COVERAGE if enable_workflow_coverage else b""
    assets["/"] = (home.replace(HOME_MARKER, HOME_LINK + coverage + HOME_MARKER, 1), media_type)
    if enable_public_reader:
        from .document_reader import attach_public_reader
        assets = attach_public_reader(assets)
    app = _compose_app(PublicEvidence(load_seed(ROOT / "data" / "seed.json")),
                       assets, None, public_read_only=True)

    def response_for(content, media_type):
        def fixed_asset():
            return Response(content=content, media_type=media_type)
        return fixed_asset

    for route, (content, media_type) in report_assets.items():
        app.add_api_route(route, response_for(content, media_type), methods=["GET"],
                          include_in_schema=False)
    return app
