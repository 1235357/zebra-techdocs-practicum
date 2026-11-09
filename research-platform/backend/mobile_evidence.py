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
    ("/mobile-evidence/", "index.html", "text/html"),
    ("/mobile-evidence/datawedge-comparison/", "datawedge-comparison.html", "text/html"),
    ("/mobile-evidence/datawedge-comparison.css", "datawedge-comparison.css", "text/css"),
    ("/mobile-evidence/tc26-comparison/", "tc26-comparison.html", "text/html"),
    ("/mobile-evidence/tc26-comparison.css", "tc26-comparison.css", "text/css"),
    ("/mobile-evidence/style.css", "style.css", "text/css"),
    ("/mobile-evidence/question-only.json", "question-only.json", "application/json"),
)
REPORT_FILE_LIMIT = 256 * 1024
HOME_MARKER = b'  <p id="deployment-mode"'
HOME_LINK = b'''  <section class="tour-bar" aria-label="New mobile software evidence report"><div><p class="eyebrow">New / two public-source cases</p><h2>TC26 scanner lifecycle &amp; DataWedge MultiBarcode</h2><p>Read the question, historical replies, official documentation and unresolved version checks separately. Neither case is a verified fix. No model or device run.</p></div><a href="/mobile-evidence/">Open the two-case evidence report &rarr;</a></section>\n'''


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


def create_mobile_evidence_app(*, enable_original_snapshot=False):
    # Public-only fixed data. No Preview configuration, driver, model, or I/O service.
    assets = _frontend_assets(ROOT / "frontend", allow_original_snapshot=enable_original_snapshot)
    report_assets = _report_assets()
    home, media_type = assets["/"]
    if home.count(HOME_MARKER) != 1:
        raise StartupError("Fixed homepage report insertion point is unavailable")
    assets["/"] = (home.replace(HOME_MARKER, HOME_LINK + HOME_MARKER, 1), media_type)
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
