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

FILES += (('/document-reader/ehs28-6121303ede8c85ff.png', 'ehs28-6121303ede8c85ff.png', 'image/png'), ('/document-reader/ehs28-ea6597af1183bb0f.png', 'ehs28-ea6597af1183bb0f.png', 'image/png'), ('/document-reader/ehs28-a5b62dc4a19698a7.png', 'ehs28-a5b62dc4a19698a7.png', 'image/png'), ('/document-reader/ehs28-d21d6a9e761f47bf.png', 'ehs28-d21d6a9e761f47bf.png', 'image/png'), ('/document-reader/ehs28-dc5de4d73dc3e51f.png', 'ehs28-dc5de4d73dc3e51f.png', 'image/png'), ('/document-reader/ehs28-203e0dce336ba5c7.png', 'ehs28-203e0dce336ba5c7.png', 'image/png'), ('/document-reader/ehs28-1f9352ff639a615d.png', 'ehs28-1f9352ff639a615d.png', 'image/png'), ('/document-reader/ehs28-c6a3e6f926b59ca6.png', 'ehs28-c6a3e6f926b59ca6.png', 'image/png'), ('/document-reader/ehs28-6bc2469b8fd95113.png', 'ehs28-6bc2469b8fd95113.png', 'image/png'), ('/document-reader/ehs28-afbb00a95100dc1a.png', 'ehs28-afbb00a95100dc1a.png', 'image/png'), ('/document-reader/ehs28-e5a8e21e77d86511.png', 'ehs28-e5a8e21e77d86511.png', 'image/png'), ('/document-reader/ehs28-83169ea8afd40ad9.png', 'ehs28-83169ea8afd40ad9.png', 'image/png'), ('/document-reader/ehs28-71d8d2ccb1be57da.png', 'ehs28-71d8d2ccb1be57da.png', 'image/png'), ('/document-reader/ehs28-aa4f7cba7ed98e7f.png', 'ehs28-aa4f7cba7ed98e7f.png', 'image/png'), ('/document-reader/ehs28-456caba3a2676e5a.png', 'ehs28-456caba3a2676e5a.png', 'image/png'), ('/document-reader/ehs28-5a4bb2b5c270aa04.png', 'ehs28-5a4bb2b5c270aa04.png', 'image/png'), ('/document-reader/ehs28-d047fd3cfc2e9cb2.png', 'ehs28-d047fd3cfc2e9cb2.png', 'image/png'), ('/document-reader/ehs28-4e0aec49f99e94cb.png', 'ehs28-4e0aec49f99e94cb.png', 'image/png'), ('/document-reader/ehs28-37f5a348b71925ba.png', 'ehs28-37f5a348b71925ba.png', 'image/png'), ('/document-reader/ehs28-36d01782afe696c5.png', 'ehs28-36d01782afe696c5.png', 'image/png'), ('/document-reader/ehs28-76f9ea82d1e81725.png', 'ehs28-76f9ea82d1e81725.png', 'image/png'), ('/document-reader/ehs28-53da274acffe9cef.png', 'ehs28-53da274acffe9cef.png', 'image/png'), ('/document-reader/ehs28-20522257f0a14acd.png', 'ehs28-20522257f0a14acd.png', 'image/png'), ('/document-reader/ehs28-ed548c8663e4292a.png', 'ehs28-ed548c8663e4292a.png', 'image/png'), ('/document-reader/ehs28-31e36940058fab90.png', 'ehs28-31e36940058fab90.png', 'image/png'), ('/document-reader/ehs28-92418c84d9f8ad84.png', 'ehs28-92418c84d9f8ad84.png', 'image/png'), ('/document-reader/ehs28-6924306acb371722.png', 'ehs28-6924306acb371722.png', 'image/png'), ('/document-reader/ehs28-811824b28332a761.png', 'ehs28-811824b28332a761.png', 'image/png'), ('/document-reader/ehs28-1a8b6ffaff66bcc6.png', 'ehs28-1a8b6ffaff66bcc6.png', 'image/png'), ('/document-reader/ehs28-4a31843e12ac790a.png', 'ehs28-4a31843e12ac790a.png', 'image/png'), ('/document-reader/ehs28-af044e2f13724c9c.png', 'ehs28-af044e2f13724c9c.png', 'image/png'), ('/document-reader/ehs28-11751a368384e8d8.png', 'ehs28-11751a368384e8d8.png', 'image/png'), ('/document-reader/ehs28-bc12f723da85ba84.png', 'ehs28-bc12f723da85ba84.png', 'image/png'), ('/document-reader/ehs28-060c66f2b9f26c4a.png', 'ehs28-060c66f2b9f26c4a.png', 'image/png'), ('/document-reader/ehs28-5abf3ad0bc58b0ae.png', 'ehs28-5abf3ad0bc58b0ae.png', 'image/png'), ('/document-reader/ehs28-5777cc69756e9f9a.png', 'ehs28-5777cc69756e9f9a.png', 'image/png'), ('/document-reader/ehs28-bd671a77721c3f2d.png', 'ehs28-bd671a77721c3f2d.png', 'image/png'), ('/document-reader/ehs28-5a3ea28d08bc7606.png', 'ehs28-5a3ea28d08bc7606.png', 'image/png'), ('/document-reader/ehs28-3214b1d850fbee22.png', 'ehs28-3214b1d850fbee22.png', 'image/png'), ('/document-reader/ehs28-d47d4aa455d3f647.png', 'ehs28-d47d4aa455d3f647.png', 'image/png'), ('/document-reader/ehs28-3048946e9b15dbf8.png', 'ehs28-3048946e9b15dbf8.png', 'image/png'), ('/document-reader/ehs28-2f492bb5a783a060.png', 'ehs28-2f492bb5a783a060.png', 'image/png'), ('/document-reader/ehs28-08edc687b7afb70f.png', 'ehs28-08edc687b7afb70f.png', 'image/png'), ('/document-reader/ehs28-4aff5646c8485a17.png', 'ehs28-4aff5646c8485a17.png', 'image/png'), ('/document-reader/ehs28-87e8416f4cc54790.png', 'ehs28-87e8416f4cc54790.png', 'image/png'), ('/document-reader/ehs28-original.html', 'ehs28-original.html', 'text/html'), ('/document-reader/ehs28-revised.html', 'ehs28-revised.html', 'text/html'))

FILES += (("/document-reader/ehs28-style.css", "ehs28-style.css", "text/css"),)

FILES += (('/document-reader/sc13-nested_bundles_labelled.png', 'sc13-nested_bundles_labelled.png', 'image/png'), ('/document-reader/sc13-setconfig_nested.jpg', 'sc13-setconfig_nested.jpg', 'image/jpeg'), ('/document-reader/sc13-original.html', 'sc13-original.html', 'text/html'), ('/document-reader/sc13-revised.html', 'sc13-revised.html', 'text/html'))

FILES += (('/document-reader/eb18-ehs_kiosk.png', 'eb18-ehs_kiosk.png', 'image/png'), ('/document-reader/eb18-ehs_applications.png', 'eb18-ehs_applications.png', 'image/png'), ('/document-reader/eb18-original.html', 'eb18-original.html', 'text/html'), ('/document-reader/eb18-revised.html', 'eb18-revised.html', 'text/html'))

FILES += (('/document-reader/si11-original.html', 'si11-original.html', 'text/html'), ('/document-reader/si11-revised.html', 'si11-revised.html', 'text/html'))

FILES += (('/document-reader/emdk-setup9/index.html', 'emdk-setup9/index.html', 'text/html'), ('/document-reader/emdk-setup9/clean.html', 'emdk-setup9/clean.html', 'text/html'), ('/document-reader/emdk-setup9/original.html', 'emdk-setup9/original.html', 'text/html'), ('/document-reader/emdk-setup9/provenance.md', 'emdk-setup9/provenance.md', 'text/plain'), ('/document-reader/emdk-setup9/assets/Mac_install_01.png', 'emdk-setup9/assets/Mac_install_01.png', 'image/png'), ('/document-reader/emdk-setup9/assets/Mac_install_02.png', 'emdk-setup9/assets/Mac_install_02.png', 'image/png'), ('/document-reader/emdk-setup9/assets/Mac_install_03.png', 'emdk-setup9/assets/Mac_install_03.png', 'image/png'), ('/document-reader/emdk-setup9/assets/Mac_install_04.png', 'emdk-setup9/assets/Mac_install_04.png', 'image/png'), ('/document-reader/emdk-setup9/assets/emdk-x_5_vs2019.png', 'emdk-setup9/assets/emdk-x_5_vs2019.png', 'image/png'), ('/document-reader/emdk-setup9/assets/mac_uninstall.png', 'emdk-setup9/assets/mac_uninstall.png', 'image/png'), ('/document-reader/emdk-setup9/assets/remove-package-win.jpg', 'emdk-setup9/assets/remove-package-win.jpg', 'image/jpeg'), ('/document-reader/emdk-setup9/assets/setup_01.png', 'emdk-setup9/assets/setup_01.png', 'image/png'), ('/document-reader/emdk-setup9/assets/setup_02.png', 'emdk-setup9/assets/setup_02.png', 'image/png'), ('/document-reader/emdk-setup9/assets/setup_03.png', 'emdk-setup9/assets/setup_03.png', 'image/png'), ('/document-reader/emdk-setup9/assets/setup_05.png', 'emdk-setup9/assets/setup_05.png', 'image/png'))

FILES += (('/document-reader/emdk-setup9/review.css', 'emdk-setup9/review.css', 'text/css'),)

FILES += (('/document-reader/soft-scan-trigger15/index.html', 'soft-scan-trigger15/index.html', 'text/html'), ('/document-reader/soft-scan-trigger15/clean.html', 'soft-scan-trigger15/clean.html', 'text/html'), ('/document-reader/soft-scan-trigger15/original.html', 'soft-scan-trigger15/original.html', 'text/html'), ('/document-reader/soft-scan-trigger15/provenance.html', 'soft-scan-trigger15/provenance.html', 'text/html'), ('/document-reader/soft-scan-trigger15/review.css', 'soft-scan-trigger15/review.css', 'text/css'))

FILES += (('/document-reader/emdk-scanning11/assets/home_screen.png', 'emdk-scanning11/assets/home_screen.png', 'image/png'), ('/document-reader/emdk-scanning11/assets/status_idle.png', 'emdk-scanning11/assets/status_idle.png', 'image/png'), ('/document-reader/emdk-scanning11/assets/status_scanning.png', 'emdk-scanning11/assets/status_scanning.png', 'image/png'), ('/document-reader/emdk-scanning11/clean.html', 'emdk-scanning11/clean.html', 'text/html'), ('/document-reader/emdk-scanning11/index.html', 'emdk-scanning11/index.html', 'text/html'), ('/document-reader/emdk-scanning11/original.html', 'emdk-scanning11/original.html', 'text/html'), ('/document-reader/emdk-scanning11/provenance.html', 'emdk-scanning11/provenance.html', 'text/html'), ('/document-reader/emdk-scanning11/review.css', 'emdk-scanning11/review.css', 'text/css'))

FILES += (('/document-reader/stagenow-filemgr54/clean.html', 'stagenow-filemgr54/clean.html', 'text/html'), ('/document-reader/stagenow-filemgr54/index.html', 'stagenow-filemgr54/index.html', 'text/html'), ('/document-reader/stagenow-filemgr54/original.html', 'stagenow-filemgr54/original.html', 'text/html'), ('/document-reader/stagenow-filemgr54/provenance.html', 'stagenow-filemgr54/provenance.html', 'text/html'), ('/document-reader/stagenow-filemgr54/review.css', 'stagenow-filemgr54/review.css', 'text/css'))

FILES += (('/document-reader/datawedge-rfid15/assets/nested_bundles_labelled.png', 'datawedge-rfid15/assets/nested_bundles_labelled.png', 'image/png'), ('/document-reader/datawedge-rfid15/assets/setconfig_nested.jpg', 'datawedge-rfid15/assets/setconfig_nested.jpg', 'image/jpeg'), ('/document-reader/datawedge-rfid15/clean.html', 'datawedge-rfid15/clean.html', 'text/html'), ('/document-reader/datawedge-rfid15/index.html', 'datawedge-rfid15/index.html', 'text/html'), ('/document-reader/datawedge-rfid15/original.html', 'datawedge-rfid15/original.html', 'text/html'), ('/document-reader/datawedge-rfid15/provenance.html', 'datawedge-rfid15/provenance.html', 'text/html'), ('/document-reader/datawedge-rfid15/review.css', 'datawedge-rfid15/review.css', 'text/css'))

def attach_public_reader(assets):
    """Add only the explicitly listed bounded regular files; retain the prior homepage."""
    if "/" not in assets or "/case-review/" in assets:
        raise StartupError("Invalid reader asset base")
    root = ROOT / "frontend" / "document-reader"
    fd = None
    try:
        fd = os.open(root, os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW)
        loaded = {route: (_read_original_file(fd, name.split("/"), (2 * 1024 * 1024 if name.startswith("emdk-setup9/assets/") else (4 * 1024 * 1024 if name.startswith("ehs28-") and media == "image/png" else 256 * 1024))), media)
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
