"""Public authored reader only. Imported user packets never reach this server."""
import os
from pathlib import Path
from .app import _read_original_file
from .contracts import StartupError
ROOT = Path(__file__).resolve().parents[1]
FILES = (("/document-reader/methods.html", "methods.html", "text/html"),
         ("/document-reader/oeminfo-stagenow_access_mgr.png", "oeminfo-stagenow_access_mgr.png", "image/png"),
         ("/document-reader/oeminfo-oeminfo_coding.jpg", "oeminfo-oeminfo_coding.jpg", "image/jpeg"),
         ("/", "index.html", "text/html"),
         ("/document-reader/engine.js", "engine.js", "application/javascript"),
         ("/document-reader/page.js", "page.js", "application/javascript"),
         ("/document-reader/fixture.js", "fixture.js", "application/javascript"),
         ("/document-reader/style.css", "style.css", "text/css"),
         ("/document-reader/zebra-cases.csv", "zebra-cases.csv", "text/csv"),
         ("/document-reader/zebra-cases.xlsx", "zebra-cases.xlsx", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"))

def attach_public_reader(assets):
    """Add only the explicitly listed bounded regular files; retain the prior homepage."""
    if "/" not in assets or "/case-review/" in assets:
        raise StartupError("Invalid reader asset base")
    root = ROOT / "frontend" / "document-reader"
    fd = None
    try:
        fd = os.open(root, os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW)
        loaded = {route: (_read_original_file(fd, [name], 256 * 1024), media)
                  for route, name, media in FILES}
    except (OSError, ValueError) as exc:
        raise StartupError("Public reader assets unavailable") from exc
    finally:
        if fd is not None:
            os.close(fd)
    result = dict(assets)
    result["/case-review/"] = result["/"]
    result.update(loaded)
    return result
