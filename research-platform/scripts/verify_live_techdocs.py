#!/usr/bin/env python3
"""Live polite HTTP + #anchor + archive-redirect + wording verifier for techdocs.zebra.com.

Probes all targeted Deliverable 1 URL cohorts honestly with rate limiting,
HTTP redirect tracking, JavaScript techdocs-archive redirect stub detection
(zebra-techdocs-archive.netlify.app), exact HTML id=/name= anchor matching
(ignoring HTML comments via HTMLParser), and verbatim wording checks for all
9 Tab 2 Live Findings and the 10-edition Enterprise Browser useNativeFonts matrix.

When a techdocs.zebra.com URL returns a JS redirect stub pointing to
zebra-techdocs-archive.netlify.app, this script also probes that archive URL
once to report honest reachability and wording on the redirect destination.

Outputs pure UTF-8 LF JSON to:
  research-platform/frontend/document-reader/live-techdocs-check-20261225.json

Usage:
    python research-platform/scripts/verify_live_techdocs.py
"""

from __future__ import annotations

import datetime as dt
import html
import json
import pathlib
import re
import ssl
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from html.parser import HTMLParser
from typing import Any

CHECK_DATE = "2026-12-25"
SCRIPT_DIR = pathlib.Path(__file__).resolve().parent
RP_ROOT = SCRIPT_DIR.parent
DR_ROOT = RP_ROOT / "frontend" / "document-reader"
CORPUS_PATH = DR_ROOT / "corpus-v2.json"
OUT_JSON = DR_ROOT / "live-techdocs-check-20261225.json"

USER_AGENT = (
    "ZebraTechDocsPracticumAudit/1.0 "
    "(academic documentation consistency check; +https://1235357.github.io/zebra-public-site-archive/)"
)
REQUEST_DELAY_SEC = 0.22
TIMEOUT_SEC = 20

FORBIDDEN_DEV_TOKENS = (
    "192.168.",
    "c3dgx0",
    "127.0.0.1",
    "localhost",
    "northwestern.edu",
    "classic-harness.html",
)


class PageInspector(HTMLParser):
    """Extract title, headings, id/name anchors (excluding HTML comments), visible text, links, meta refresh."""

    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.anchors: list[str] = []
        self.anchor_set: set[str] = set()
        self.in_title = False
        self.title_parts: list[str] = []
        self.skip_depth = 0
        self.text_parts: list[str] = []
        self.links: list[str] = []
        self.meta_refresh: str | None = None
        self.h1_parts: list[str] = []
        self.in_h1 = False
        self.h2_parts: list[str] = []
        self.in_h2 = False

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        ad = {k.lower(): (v or "") for k, v in attrs}
        t = tag.lower()
        for ak in ("id", "name"):
            val = ad.get(ak, "").strip()
            if val and val not in self.anchor_set:
                self.anchor_set.add(val)
                self.anchors.append(val)
        if t == "title":
            self.in_title = True
        elif t == "h1":
            self.in_h1 = True
        elif t == "h2":
            self.in_h2 = True
        elif t in ("script", "style", "noscript", "svg"):
            self.skip_depth += 1
        elif t == "a" and ad.get("href"):
            self.links.append(ad["href"])
        elif t == "meta" and ad.get("http-equiv", "").lower() == "refresh":
            self.meta_refresh = ad.get("content", "")

    def handle_endtag(self, tag: str) -> None:
        t = tag.lower()
        if t == "title":
            self.in_title = False
        elif t == "h1":
            self.in_h1 = False
        elif t == "h2":
            self.in_h2 = False
        elif t in ("script", "style", "noscript", "svg") and self.skip_depth > 0:
            self.skip_depth -= 1
        elif t in ("p", "div", "li", "tr", "br", "h1", "h2", "h3", "h4", "td", "th", "pre"):
            if self.skip_depth == 0:
                self.text_parts.append(" ")

    def handle_data(self, data: str) -> None:
        if self.in_title:
            self.title_parts.append(data)
        if self.in_h1:
            self.h1_parts.append(data)
        if self.in_h2:
            self.h2_parts.append(data)
        if self.skip_depth == 0 and not self.in_title:
            self.text_parts.append(data)


def norm_ws(text: str) -> str:
    return re.sub(r"\s+", " ", html.unescape(text or "")).strip()


def snippet_around(text: str, pattern: str, before: int = 80, after: int = 240) -> str | None:
    m = re.search(pattern, text, re.I)
    if not m:
        return None
    start = max(0, m.start() - before)
    end = min(len(text), m.end() + after)
    return norm_ws(text[start:end])


def build_base_url(url: str) -> tuple[str, str]:
    parsed = urllib.parse.urlsplit(url.strip())
    base = urllib.parse.urlunsplit((parsed.scheme, parsed.netloc, parsed.path, parsed.query, ""))
    return base, parsed.fragment


def detect_archive_js_redirect(body: str, base_url: str) -> str | None:
    m = re.search(r'var\s+new_domain\s*=\s*["\'](zebra-techdocs-archive\.netlify\.app)["\']', body, re.I)
    if not m:
        return None
    parsed = urllib.parse.urlsplit(base_url)
    return urllib.parse.urlunsplit(("https", m.group(1), parsed.path, parsed.query, ""))


class RedirectRecorder(urllib.request.HTTPRedirectHandler):
    def __init__(self) -> None:
        super().__init__()
        self.chain: list[dict[str, Any]] = []

    def redirect_request(self, req, fp, code, msg, headers, newurl):
        self.chain.append({"status": code, "from": req.full_url, "to": newurl})
        return super().redirect_request(req, fp, code, msg, headers, newurl)


def fetch_page(base_url: str, cache: dict[str, dict[str, Any]]) -> dict[str, Any]:
    if base_url in cache:
        return cache[base_url]

    time.sleep(REQUEST_DELAY_SEC)
    recorder = RedirectRecorder()
    ctx = ssl.create_default_context()
    opener = urllib.request.build_opener(
        recorder,
        urllib.request.HTTPSHandler(context=ctx),
    )
    req = urllib.request.Request(
        base_url,
        headers={
            "User-Agent": USER_AGENT,
            "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
            "Accept-Language": "en-US,en;q=0.9",
        },
        method="GET",
    )
    result: dict[str, Any] = {
        "baseUrl": base_url,
        "fetchedAtUtc": dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "httpStatus": None,
        "finalUrl": base_url,
        "redirected": False,
        "redirectChain": [],
        "contentType": "",
        "bytes": 0,
        "server": "",
        "title": "",
        "h1": "",
        "h2": "",
        "metaRefresh": None,
        "isArchiveStub": False,
        "archiveRedirectTarget": None,
        "stubSignals": [],
        "archiveBanner": None,
        "error": None,
        "_anchors": [],
        "_anchorSet": set(),
        "_text": "",
        "_links": [],
        "_html": "",
    }
    try:
        with opener.open(req, timeout=TIMEOUT_SEC) as resp:
            raw = resp.read()
            result["httpStatus"] = resp.status
            result["finalUrl"] = resp.geturl()
            result["redirected"] = resp.geturl().rstrip("/") != base_url.rstrip("/")
            result["redirectChain"] = recorder.chain
            result["contentType"] = resp.headers.get("Content-Type", "")
            result["server"] = resp.headers.get("Server", "")
            result["bytes"] = len(raw)
            body = raw.decode("utf-8", errors="replace")
    except urllib.error.HTTPError as err:
        raw = b""
        try:
            raw = err.read()
        except Exception:
            pass
        result["httpStatus"] = err.code
        result["finalUrl"] = err.geturl() or base_url
        result["redirected"] = result["finalUrl"].rstrip("/") != base_url.rstrip("/")
        result["redirectChain"] = recorder.chain
        result["contentType"] = err.headers.get("Content-Type", "") if err.headers else ""
        result["server"] = err.headers.get("Server", "") if err.headers else ""
        result["bytes"] = len(raw)
        result["error"] = f"HTTP {err.code}: {err.reason}"
        body = raw.decode("utf-8", errors="replace")
    except Exception as exc:
        result["error"] = f"{type(exc).__name__}: {exc}"
        cache[base_url] = result
        return result

    parser = PageInspector()
    try:
        parser.feed(body)
    except Exception:
        pass

    text = norm_ws(" ".join(parser.text_parts))
    title = norm_ws("".join(parser.title_parts))
    h1 = norm_ws("".join(parser.h1_parts))
    h2 = norm_ws("".join(parser.h2_parts))
    result["title"] = title
    result["h1"] = h1
    result["h2"] = h2
    result["metaRefresh"] = parser.meta_refresh
    result["_anchors"] = parser.anchors
    result["_anchorSet"] = parser.anchor_set
    result["_text"] = text
    result["_links"] = parser.links
    result["_html"] = body

    # Archive / Netlify / soft-404 / JS-redirect / anti-bot stub detection.
    low_body = body.lower()
    low_title = title.lower()
    low_text = text.lower()
    signals: list[str] = []

    if "netlify" in result["server"].lower() and result["httpStatus"] in (404, 410):
        signals.append("netlify_404")
    if "page not found" in low_title or low_title.strip() in ("404", "not found"):
        signals.append("title_404")
    if "broken link or entered a url that doesn't exist" in low_text:
        signals.append("netlify_broken_link_stub")
    if "cf-browser-verification" in low_body or "just a moment..." in low_title or "verify you are human" in low_text:
        signals.append("bot_challenge")
    if result["httpStatus"] == 200 and len(text) < 250 and parser.meta_refresh:
        signals.append("meta_refresh_stub")

    js_archive_target = detect_archive_js_redirect(body, base_url)
    if js_archive_target:
        signals.append("techdocs_archive_js_redirect")
        result["archiveRedirectTarget"] = js_archive_target
    if "redirecting to techdocs archive site" in low_text:
        signals.append("redirecting_to_archive_text")

    if "techdocs archive:" in low_text:
        result["archiveBanner"] = snippet_around(text, r"TECHDOCS ARCHIVE:", before=0, after=160)
    elif "a newer version of this product and documentation are available" in low_text:
        result["archiveBanner"] = snippet_around(
            text, r"A newer version of this product and documentation are available", before=0, after=120
        )

    is_stub = any(
        s in (
            "netlify_404",
            "title_404",
            "netlify_broken_link_stub",
            "meta_refresh_stub",
            "bot_challenge",
            "techdocs_archive_js_redirect",
            "redirecting_to_archive_text",
        )
        for s in signals
    ) or (result["httpStatus"] == 200 and len(text) < 120)
    result["isArchiveStub"] = is_stub
    result["stubSignals"] = signals

    cache[base_url] = result
    return result


def check_anchor(page: dict[str, Any], fragment: str) -> dict[str, Any]:
    if not fragment:
        return {"requested": None, "found": None, "caseInsensitiveMatch": None, "suggestions": []}
    if page["httpStatus"] != 200:
        return {"requested": fragment, "found": False, "caseInsensitiveMatch": None, "suggestions": []}
    aset: set[str] = page["_anchorSet"]
    if fragment in aset:
        return {"requested": fragment, "found": True, "matched": fragment, "caseInsensitiveMatch": True, "suggestions": []}
    frag_low = fragment.lower()
    ci_matches = [a for a in page["_anchors"] if a.lower() == frag_low]
    if ci_matches:
        return {
            "requested": fragment,
            "found": False,
            "matched": None,
            "caseInsensitiveMatch": True,
            "caseMismatchAnchors": ci_matches[:5],
            "suggestions": ci_matches[:5],
        }
    tokens = [t for t in re.split(r"[-_]", frag_low) if len(t) >= 3]
    sug = []
    for a in page["_anchors"]:
        al = a.lower()
        if any(tok in al for tok in tokens) or (len(frag_low) >= 5 and frag_low[:5] in al):
            sug.append(a)
        if len(sug) >= 6:
            break
    return {"requested": fragment, "found": False, "matched": None, "caseInsensitiveMatch": False, "suggestions": sug}


def probe_archive_target(page: dict[str, Any], fragment: str, cache: dict[str, dict[str, Any]]) -> dict[str, Any] | None:
    target = page.get("archiveRedirectTarget")
    if not target:
        return None
    apg = fetch_page(target, cache)
    aanc = check_anchor(apg, fragment)
    return {
        "archiveUrl": target + (f"#{fragment}" if fragment else ""),
        "httpStatus": apg["httpStatus"],
        "finalUrl": apg["finalUrl"],
        "bytes": apg["bytes"],
        "title": apg["title"],
        "h1": apg["h1"],
        "anchorFound": aanc["found"],
        "anchorRequested": fragment or None,
        "error": apg["error"],
    }


def classify_live_finding(fid: str, cache: dict[str, dict[str, Any]]) -> dict[str, Any]:
    if fid == "live-finding-1":
        sn = cache.get("https://techdocs.zebra.com/stagenow/5-14/csp/file/")
        mx = cache.get("https://techdocs.zebra.com/mx/filemgr/")
        sn_txt = sn["_text"] if sn and sn["httpStatus"] == 200 else ""
        mx_txt = mx["_text"] if mx and mx["httpStatus"] == 200 else ""
        sn_snip = snippet_around(sn_txt, r"Target URI", before=20, after=560)
        mx_snip = snippet_around(mx_txt, r"Target URI", before=20, after=560)
        sn_source_hit = bool(sn_snip and re.search(r"URI of the source file", sn_snip, re.I))
        sn_dest_hit = bool(sn_snip and re.search(r"destination URI", sn_snip, re.I))
        mx_source_hit = bool(mx_snip and re.search(r"URI of the source file", mx_snip, re.I))
        if sn and sn["httpStatus"] == 200:
            if sn_source_hit and not sn_dest_hit:
                status = "STILL_BROKEN_LIVE"
            elif sn_dest_hit and not sn_source_hit:
                status = "FIXED_LIVE"
            else:
                status = "MANUAL_CHECK_NEEDED"
        else:
            status = "ARCHIVE_STUB" if (sn and sn["isArchiveStub"]) else f"HTTP_{sn['httpStatus'] if sn else 'ERR'}"
        return {
            "findingId": fid,
            "liveFindingStatus": status,
            "stagenow514Status": sn["httpStatus"] if sn else None,
            "stagenow514HasSourceFileRule": sn_source_hit,
            "stagenow514HasDestinationRule": sn_dest_hit,
            "mxFileMgrStatus": mx["httpStatus"] if mx else None,
            "mxFileMgrHasSourceFileRule": mx_source_hit,
            "evidenceSnippet": sn_snip,
            "mxSnippet": mx_snip,
        }

    if fid == "live-finding-2":
        eb_lat = cache.get("https://techdocs.zebra.com/enterprise-browser/latest/guide/featuredemo/")
        eb_33 = cache.get("https://techdocs.zebra.com/enterprise-browser/3-3/guide/featuredemo/")
        lat_txt = eb_lat["_text"] if eb_lat and eb_lat["httpStatus"] == 200 else ""
        e33_txt = eb_33["_text"] if eb_33 and eb_33["httpStatus"] == 200 else ""
        pat = r"click\s+enable\s*\.?\s*this\s+will\s+start\s+the\s+chosen\s+scanner"
        lat_conflated = bool(re.search(pat, lat_txt, re.I))
        e33_conflated = bool(re.search(pat, e33_txt, re.I))
        lat_dw50 = any("datawedge/5-0" in l.lower() for l in (eb_lat["_links"] if eb_lat else []))
        e33_dw50 = any("datawedge/5-0" in l.lower() for l in (eb_33["_links"] if eb_33 else []))
        status = "STILL_BROKEN_LIVE" if (lat_conflated or e33_conflated) else ("FIXED_LIVE" if (lat_txt or e33_txt) else "HTTP_ERROR")
        return {
            "findingId": fid,
            "liveFindingStatus": status,
            "ebLatestConflatedEnableStart": lat_conflated,
            "eb33ConflatedEnableStart": e33_conflated,
            "ebLatestLinksDataWedge50": lat_dw50,
            "eb33LinksDataWedge50": e33_dw50,
            "evidenceSnippet": snippet_around(lat_txt, r"click\s+enable", before=80, after=180),
            "eb33Snippet": snippet_around(e33_txt, r"click\s+enable", before=80, after=180),
        }

    if fid == "live-finding-3":
        bb = cache.get("https://techdocs.zebra.com/enterprise-browser/latest/api/re2x/buttonbar/buttonbar1/")
        txt = bb["_text"] if bb and bb["httpStatus"] == 200 else ""
        upper_hit = bool(re.search(r"ButtonBar1\.method\(\)", txt))
        lower_example = bool(re.search(r"buttonBar1\s*\.show\(\)", txt))
        lower_method = bool(re.search(r"buttonBar1\.method\(\)", txt))
        status = "STILL_BROKEN_LIVE" if upper_hit else ("FIXED_LIVE" if lower_method else "MANUAL_CHECK_NEEDED")
        return {
            "findingId": fid,
            "liveFindingStatus": status,
            "hasUppercaseButtonBar1Method": upper_hit,
            "hasLowercaseButtonBar1Show": lower_example,
            "hasLowercaseButtonBar1Method": lower_method,
            "evidenceSnippet": snippet_around(txt, r"ButtonBar1\.method", before=120, after=120),
        }

    if fid == "live-finding-4":
        gc = cache.get("https://techdocs.zebra.com/datawedge/15-0/guide/api/getconfig/")
        txt = gc["_text"] if gc and gc["httpStatus"] == 200 else ""
        has_get_config_result = "GET_CONFIG_RESULT" in txt
        has_result_get_config = "RESULT_GET_CONFIG" in txt
        status = "STILL_BROKEN_LIVE" if (has_get_config_result and has_result_get_config) else ("FIXED_LIVE" if txt else "HTTP_ERROR")
        return {
            "findingId": fid,
            "liveFindingStatus": status,
            "hasGET_CONFIG_RESULT": has_get_config_result,
            "hasRESULT_GET_CONFIG": has_result_get_config,
            "evidenceSnippet": snippet_around(txt, r"GET_CONFIG_RESULT", before=90, after=130),
            "sampleSnippet": snippet_around(txt, r"RESULT_GET_CONFIG", before=90, after=130),
        }

    if fid == "live-finding-5":
        gs = cache.get("https://techdocs.zebra.com/datawedge/15-0/guide/api/getscannerstatus/")
        txt = gs["_text"] if gs and gs["httpStatus"] == 200 else ""
        has_active_profile_bug = bool(re.search(r"Returns a String of the name of the active DataWedge Profile", txt, re.I))
        has_result_scanner_status = "RESULT_SCANNER_STATUS" in txt
        status = "STILL_BROKEN_LIVE" if has_active_profile_bug else ("FIXED_LIVE" if txt else "HTTP_ERROR")
        return {
            "findingId": fid,
            "liveFindingStatus": status,
            "hasCopiedActiveProfileSentence": has_active_profile_bug,
            "hasRESULT_SCANNER_STATUS": has_result_scanner_status,
            "evidenceSnippet": snippet_around(txt, r"Returns a String of the name", before=50, after=180),
        }

    if fid == "live-finding-6":
        gd = cache.get("https://techdocs.zebra.com/datawedge/15-0/guide/api/getdatawedgestatus/")
        txt = gd["_text"] if gd and gd["httpStatus"] == 200 else ""
        has_string_prose = bool(re.search(r"as a string extra", txt, re.I))
        has_bundle_type = bool(re.search(r"EXTRA TYPE[:\s]*Bundle", txt, re.I))
        has_get_string_extra = "getStringExtra" in txt
        status = "STILL_BROKEN_LIVE" if (has_bundle_type and (has_string_prose or has_get_string_extra)) else ("FIXED_LIVE" if txt else "HTTP_ERROR")
        return {
            "findingId": fid,
            "liveFindingStatus": status,
            "hasAsAStringExtra": has_string_prose,
            "hasExtraTypeBundle": has_bundle_type,
            "hasGetStringExtra": has_get_string_extra,
            "evidenceSnippet": snippet_around(txt, r"EXTRA TYPE", before=120, after=100),
            "sampleSnippet": snippet_around(txt, r"getStringExtra", before=90, after=90),
        }

    if fid == "live-finding-7":
        es = cache.get("https://techdocs.zebra.com/datawedge/15-0/guide/api/enumeratescanners/")
        txt = es["_text"] if es and es["httpStatus"] == 200 else ""
        has_string_array = bool(re.search(r"string array", txt, re.I))
        has_arraylist_bundle = bool(re.search(r"ArrayList<\s*Bundle\s*>", txt, re.I))
        has_index_string = bool(re.search(r"SCANNER_INDEX\s*\[?\s*String\s*\]?", txt, re.I))
        has_conn_string = bool(re.search(r"SCANNER_CONNECTION_STATE\s*\[?\s*String\s*\]?", txt, re.I))
        has_get_int = "getInt(" in txt
        has_get_bool = "getBoolean(" in txt
        still = has_arraylist_bundle and (has_string_array or has_index_string or has_conn_string)
        status = "STILL_BROKEN_LIVE" if still else ("FIXED_LIVE" if txt else "HTTP_ERROR")
        return {
            "findingId": fid,
            "liveFindingStatus": status,
            "hasStringArrayProse": has_string_array,
            "hasArrayListBundleSample": has_arraylist_bundle,
            "hasScannerIndexString": has_index_string,
            "hasScannerConnStateString": has_conn_string,
            "hasGetInt": has_get_int,
            "hasGetBoolean": has_get_bool,
            "evidenceSnippet": snippet_around(txt, r"string array", before=90, after=190),
            "sampleSnippet": snippet_around(txt, r"ArrayList<\s*Bundle\s*>", before=80, after=120),
        }

    if fid == "live-finding-8":
        rn = cache.get("https://techdocs.zebra.com/datawedge/15-0/guide/api/registerfornotification/")
        gv = cache.get("https://techdocs.zebra.com/datawedge/15-0/guide/api/getversioninfo/")
        rn_txt = rn["_text"] if rn and rn["httpStatus"] == 200 else ""
        gv_txt = gv["_text"] if gv and gv["httpStatus"] == 200 else ""
        rn_hits = len(re.findall(r"PROFILE_ENABLED", rn_txt))
        gv_hits = len(re.findall(r"SCANNER_FIRMWARE", gv_txt))
        rn_ret_snip = snippet_around(rn_txt, r"Return Values", before=20, after=400)
        gv_ret_snip = snippet_around(gv_txt, r"Return Values", before=20, after=400)
        rn_omitted = rn_hits > 0 and not (rn_ret_snip and "PROFILE_ENABLED" in rn_ret_snip)
        gv_omitted = gv_hits > 0 and not (gv_ret_snip and "SCANNER_FIRMWARE" in gv_ret_snip)
        status = "STILL_BROKEN_LIVE" if (rn_omitted or gv_omitted) else ("FIXED_LIVE" if (rn_txt or gv_txt) else "HTTP_ERROR")
        return {
            "findingId": fid,
            "liveFindingStatus": status,
            "registerForNotificationProfileEnabledCount": rn_hits,
            "registerForNotificationOmittedFromReturnValues": rn_omitted,
            "getVersionInfoScannerFirmwareCount": gv_hits,
            "getVersionInfoOmittedFromReturnValues": gv_omitted,
            "evidenceSnippet": snippet_around(rn_txt, r"PROFILE_ENABLED", before=90, after=90),
            "versionInfoSnippet": snippet_around(gv_txt, r"SCANNER_FIRMWARE", before=90, after=90),
        }

    if fid == "live-finding-9":
        ehs = cache.get("https://techdocs.zebra.com/ehs/8-0/guide/about/")
        emdk = cache.get("https://techdocs.zebra.com/emdk-for-android/3-1/guide/setup/")
        ehs_links_latest = any("emdk-for-android/latest" in l.lower() for l in (ehs["_links"] if ehs else []))
        emdk_txt = emdk["_text"] if emdk and emdk["httpStatus"] == 200 else ""
        emdk_wrong_banner = bool(re.search(r"EMDK\s+For\s+Android\s+2\.3", emdk_txt, re.I))
        status = "STILL_BROKEN_LIVE" if (ehs_links_latest or emdk_wrong_banner) else ("FIXED_LIVE" if (ehs and ehs["httpStatus"] == 200) else "HTTP_ERROR")
        return {
            "findingId": fid,
            "liveFindingStatus": status,
            "ehs80LinksEmdkLatest": ehs_links_latest,
            "emdk31ShowsBanner23": emdk_wrong_banner,
            "emdk31ArchiveBanner": emdk["archiveBanner"] if emdk else None,
            "evidenceSnippet": snippet_around(emdk_txt, r"EMDK\s+For\s+Android\s+2\.3", before=40, after=120),
        }

    return {"findingId": fid, "liveFindingStatus": "UNKNOWN"}


def summarize_entry(
    *,
    entry_id: str,
    group: str,
    url: str,
    page: dict[str, Any],
    cache: dict[str, dict[str, Any]],
    extra: dict[str, Any] | None = None,
) -> dict[str, Any]:
    base_url, fragment = build_base_url(url)
    anc = check_anchor(page, fragment)
    archive_probe = probe_archive_target(page, fragment, cache) if page.get("archiveRedirectTarget") else None

    rec: dict[str, Any] = {
        "id": entry_id,
        "group": group,
        "url": url,
        "baseUrl": base_url,
        "fragment": fragment or None,
        "httpStatus": page["httpStatus"],
        "finalUrl": page["finalUrl"],
        "redirected": page["redirected"],
        "redirectChain": page["redirectChain"],
        "bytes": page["bytes"],
        "title": page["title"],
        "h1": page["h1"],
        "h2": page["h2"],
        "isArchiveStub": page["isArchiveStub"],
        "archiveRedirectTarget": page["archiveRedirectTarget"],
        "stubSignals": page["stubSignals"],
        "archiveBanner": page["archiveBanner"],
        "archiveProbe": archive_probe,
        "anchor": anc,
        "error": page["error"],
    }
    if page["isArchiveStub"]:
        rec["liveState"] = "ARCHIVE_STUB"
    elif page["httpStatus"] == 200:
        if fragment and anc["found"] is False:
            rec["liveState"] = "LIVE_200_ANCHOR_MISSING"
        else:
            rec["liveState"] = "LIVE_200"
    elif page["httpStatus"] == 404:
        rec["liveState"] = "HTTP_404"
    elif page["httpStatus"] == 403:
        rec["liveState"] = "HTTP_403"
    else:
        rec["liveState"] = f"HTTP_{page['httpStatus']}" if page["httpStatus"] else "ERROR"
    if extra:
        rec.update(extra)
    return rec


def main() -> int:
    corpus = json.loads(CORPUS_PATH.read_text(encoding="utf-8"))
    cache: dict[str, dict[str, Any]] = {}

    def get(u: str) -> dict[str, Any]:
        b, _ = build_base_url(u)
        return fetch_page(b, cache)

    # 1. 9 unchecked Dec 11 core54 URLs
    unchecked_entries: list[dict[str, Any]] = []
    for x in corpus["honestLimits"]["uncheckedDec11"]:
        pg = get(x["docsUrl"])
        extra: dict[str, Any] = {}
        _, frag = build_base_url(x["docsUrl"])
        if x["id"] == "ZF-9e956c2e5922f219" and pg.get("archiveRedirectTarget"):
            apg = get(pg["archiveRedirectTarget"])
            extra["wordingCheck"] = {
                "checkedOn": "archive_redirect_target",
                "hasGearIcon": bool(re.search(r"gear icon", apg["_text"], re.I)),
                "snippet": snippet_around(apg["_text"], r"Virtual Keyboard Show/Hide", before=20, after=220),
            }
        elif x["id"] == "ZF-1307bb38010b04a6" and pg.get("archiveRedirectTarget"):
            apg = get(pg["archiveRedirectTarget"])
            tsnip = snippet_around(apg["_text"], r"Target URI", before=20, after=520)
            extra["wordingCheck"] = {
                "checkedOn": "archive_redirect_target",
                "hasSourceFileRule": bool(tsnip and re.search(r"URI of the source file", tsnip, re.I)),
                "snippet": tsnip,
            }
        elif x["id"] == "ZF-d3fe7791128cec41":
            extra["wordingCheck"] = {
                "checkedOn": "live_techdocs",
                "hasEnableStartConflation": bool(re.search(r"click\s+enable\s*\.?\s*this\s+will\s+start", pg["_text"], re.I)),
                "snippet": snippet_around(pg["_text"], r"click\s+enable", before=80, after=160),
            }
        elif x["id"] == "ZF-d19627eb162c4aee":
            extra["wordingCheck"] = {
                "checkedOn": "live_techdocs",
                "hasBluetoothRsm": bool(re.search(r"bluetooth scanner with rsm", pg["_text"], re.I)),
                "snippet": snippet_around(pg["_text"], r"bluetooth scanner with rsm", before=60, after=120),
            }
        elif x["id"] == "ZF-87952b19266547c4":
            extra["wordingCheck"] = {
                "checkedOn": "live_techdocs",
                "hasSymbolXamarinEmdk": "Symbol.XamarinEMDK" in pg["_text"],
                "snippet": snippet_around(pg["_text"], r"Symbol\.XamarinEMDK", before=80, after=120),
            }
        unchecked_entries.append(summarize_entry(entry_id=x["id"], group="unchecked_dec11", url=x["docsUrl"], page=pg, cache=cache, extra=extra))

    # 2. 2 HTTP 404 Dec 11 URLs + successor URL probes
    successor_candidates = {
        "ZF-2dd3a3d61dccff00": [
            "https://techdocs.zebra.com/emdk-for-android/7-3/samples/",
            "https://techdocs.zebra.com/emdk-for-android/latest/samples/",
            "https://techdocs.zebra.com/emdk-for-android/latest/samples/barcode/",
            "https://techdocs.zebra.com/emdk-for-android/13-0/samples/barcodesample1/",
        ],
        "ZF-658907fdc73f4d4b": [
            "https://techdocs.zebra.com/mx/filemgr/",
            "https://techdocs.zebra.com/mx/15-4/filemgr/",
            "https://techdocs.zebra.com/stagenow/5-14/csp/file/",
            "https://techdocs.zebra.com/mx/",
        ],
    }
    broken_404_entries: list[dict[str, Any]] = []
    for x in corpus["honestLimits"]["brokenDocs404"]:
        pg = get(x["docsUrl"])
        succ_results = []
        for su in successor_candidates.get(x["id"], []):
            spg = get(su)
            succ_results.append({
                "url": su,
                "httpStatus": spg["httpStatus"],
                "finalUrl": spg["finalUrl"],
                "isArchiveStub": spg["isArchiveStub"],
                "title": spg["title"],
            })
        broken_404_entries.append(
            summarize_entry(
                entry_id=x["id"],
                group="broken_404_dec11",
                url=x["docsUrl"],
                page=pg,
                cache=cache,
                extra={"successorProbes": succ_results},
            )
        )

    # 3. 5 broken-#anchor Dec 11 URLs
    broken_anchor_entries: list[dict[str, Any]] = []
    for x in corpus["honestLimits"]["brokenAnchors"]:
        pg = get(x["docsUrl"])
        broken_anchor_entries.append(summarize_entry(entry_id=x["id"], group="broken_anchor_dec11", url=x["docsUrl"], page=pg, cache=cache))

    # 4. All 9 Tab 2 Live Findings
    live_finding_entries: list[dict[str, Any]] = []
    for lf in corpus["liveFindings"]:
        tech_links = [l for l in lf["links"] if "techdocs.zebra.com" in l["url"]]
        link_checks = []
        for l in tech_links:
            pg = get(l["url"])
            link_checks.append(summarize_entry(entry_id=f"{lf['id']}:{l['label']}", group="live_finding_link", url=l["url"], page=pg, cache=cache))
        verdict = classify_live_finding(lf["id"], cache)
        live_finding_entries.append({
            "findingNumber": lf["number"],
            "id": lf["id"],
            "title": lf["title"],
            "liveFindingStatus": verdict["liveFindingStatus"],
            "wordingVerdict": verdict,
            "linksChecked": link_checks,
        })

    # Companion checks
    companion_urls = [
        ("stagenow-5-14-ui-vkb", "https://techdocs.zebra.com/stagenow/5-14/csp/ui/#virtual-keyboard-showhide"),
        ("stagenow-5-23-ui-vkb", "https://techdocs.zebra.com/stagenow/5-23/csp/ui/#virtual-keyboard-showhide"),
        ("datawedge-15-0-notify", "https://techdocs.zebra.com/datawedge/15-0/guide/api/notify/"),
    ]
    companion_checks: list[dict[str, Any]] = []
    for cid, curl in companion_urls:
        pg = get(curl)
        extra_c: dict[str, Any] = {}
        if "stagenow" in cid:
            vsnip = snippet_around(pg["_text"], r"Virtual Keyboard Show/Hide", before=20, after=220)
            extra_c["vkbHasGearIcon"] = bool(vsnip and re.search(r"gear icon", vsnip, re.I))
            extra_c["snippet"] = vsnip
        elif "notify" in cid:
            extra_c["hasResultCodesHeading"] = "resultcodes" in pg["_anchorSet"] or "result codes" in pg["_text"].lower()
            extra_c["snippet"] = snippet_around(pg["_text"], r"bluetooth scanner with rsm", before=60, after=120)
        companion_checks.append(summarize_entry(entry_id=cid, group="companion_check", url=curl, page=pg, cache=cache, extra=extra_c))

    # 5. All 10 Enterprise Browser useNativeFonts edition URLs (1.4 - 5.6)
    eb_font_entries: list[dict[str, Any]] = []
    for row in corpus["ebFontMatrix"]:
        pg = get(row["docsUrl"])
        txt = pg["_text"] if pg["httpStatus"] == 200 else ""
        snip = snippet_around(txt, r"UseNativeFonts", before=20, after=1250)
        has_native_engine = bool(snip and re.search(r"native font engine", snip, re.I))
        has_list_freetype = bool(snip and re.search(r"1\s*[-–:]\s*(?:use\s+)?(?:the\s+)?freetype", snip, re.I))
        has_freetype_any = bool(snip and re.search(r"freetype", snip, re.I))
        if pg["isArchiveStub"]:
            font_status = "ARCHIVE_STUB"
        elif pg["httpStatus"] == 200:
            if has_native_engine and has_list_freetype:
                font_status = "STILL_BROKEN_LIVE"
            elif has_native_engine and has_freetype_any:
                font_status = "MANUAL_CHECK_NEEDED"
            else:
                font_status = "MANUAL_CHECK_NEEDED"
        else:
            font_status = f"HTTP_{pg['httpStatus']}"
        # Keep snippet compact around the allowed-values contradiction too
        allowed_snip = snippet_around(snip or "", r"Possible Values", before=10, after=220) if snip else None
        eb_font_entries.append(
            summarize_entry(
                entry_id=f"eb-font-{row['edition']}",
                group="eb_font_matrix",
                url=row["docsUrl"],
                page=pg,
                cache=cache,
                extra={
                    "edition": row["edition"],
                    "fontConflictStatus": font_status,
                    "hasNativeFontEngineInProse": has_native_engine,
                    "hasFreeTypeInAllowedList": has_list_freetype,
                    "proseSnippet": snippet_around(snip or "", r"When set to", before=10, after=180),
                    "allowedValuesSnippet": allowed_snip,
                },
            )
        )

    # 6. 20 sample pilot50 (10) + title107 (10) unique TechDocs URLs
    pilot_urls: list[tuple[str, str, str]] = []
    title_urls: list[tuple[str, str, str]] = []
    seen_sample: set[str] = set()
    for c in corpus["cases"]:
        u = c.get("docsUrl") or ""
        if "techdocs.zebra.com" not in u:
            continue
        bu, _ = build_base_url(u)
        if bu in seen_sample:
            continue
        if c["cohort"] == "pilot50" and len(pilot_urls) < 10:
            seen_sample.add(bu)
            pilot_urls.append((c["id"], "pilot50", u))
        elif c["cohort"] == "title107" and len(title_urls) < 10:
            seen_sample.add(bu)
            title_urls.append((c["id"], "title107", u))
        if len(pilot_urls) >= 10 and len(title_urls) >= 10:
            break

    sample_entries: list[dict[str, Any]] = []
    for cid, cohort, u in pilot_urls + title_urls:
        pg = get(u)
        sample_entries.append(summarize_entry(entry_id=cid, group=f"sample_{cohort}", url=u, page=pg, cache=cache))

    def count_states(items: list[dict[str, Any]], field: str = "liveState") -> dict[str, int]:
        out: dict[str, int] = {}
        for it in items:
            k = str(it.get(field) or "UNKNOWN")
            out[k] = out.get(k, 0) + 1
        return dict(sorted(out.items()))

    payload = {
        "schema": "zebra-techdocs-live-check/v1",
        "checkedDate": CHECK_DATE,
        "checkedAtUtc": dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "userAgent": USER_AGENT,
        "uniqueBasePagesFetched": len(cache),
        "requestDelaySec": REQUEST_DELAY_SEC,
        "methodNote": (
            "Polite rate-limited HTTP GET requests to live techdocs.zebra.com on 2026-12-25. "
            "Detects Netlify 404 stubs AND JavaScript redirect stubs to zebra-techdocs-archive.netlify.app "
            "(also probing those archive destinations separately). Checks exact HTML id=/name= anchors "
            "(ignoring HTML comments) and verbatim text snippets around disputed contract wording. "
            "No hardware device test performed."
        ),
        "summary": {
            "uncheckedDec11": {
                "count": len(unchecked_entries),
                "states": count_states(unchecked_entries),
            },
            "broken404Dec11": {
                "count": len(broken_404_entries),
                "states": count_states(broken_404_entries),
            },
            "brokenAnchorsDec11": {
                "count": len(broken_anchor_entries),
                "states": count_states(broken_anchor_entries),
            },
            "liveFindings": {
                "count": len(live_finding_entries),
                "statuses": count_states(live_finding_entries, "liveFindingStatus"),
            },
            "ebFontMatrix": {
                "count": len(eb_font_entries),
                "liveStates": count_states(eb_font_entries),
                "fontConflictStatuses": count_states(eb_font_entries, "fontConflictStatus"),
            },
            "samplePilot50Title107": {
                "count": len(sample_entries),
                "pilot50Count": len(pilot_urls),
                "title107Count": len(title_urls),
                "states": count_states(sample_entries),
            },
        },
        "uncheckedDec11": unchecked_entries,
        "broken404Dec11": broken_404_entries,
        "brokenAnchorsDec11": broken_anchor_entries,
        "liveFindings": live_finding_entries,
        "companionChecks": companion_checks,
        "ebFontMatrix": eb_font_entries,
        "samplePilot50Title107": sample_entries,
    }

    text = json.dumps(payload, ensure_ascii=False, indent=2) + "\n"
    low = text.lower()
    for tok in FORBIDDEN_DEV_TOKENS:
        if tok in low:
            raise AssertionError(f"Forbidden dev token '{tok}' found in output JSON")
    OUT_JSON.write_bytes(text.encode("utf-8"))

    print(f"WROTE {OUT_JSON} ({len(text.encode('utf-8')):,} bytes)")
    print(f"UNIQUE_BASE_PAGES_FETCHED={len(cache)}")
    print(json.dumps(payload["summary"], indent=2))
    return 0


if __name__ == "__main__":
    sys.exit(main())
