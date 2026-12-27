#!/usr/bin/env python3
"""Deterministic stdlib builder for Deliverable 1 unified corpus-v2.json.

Joins five verified local Zebra research layers (plus separated historical SO
references) without double-counting canonical developer.zebra.com URLs,
emitting pure UTF-8 LF JSON with zero external runtime dependencies.

Usage:
    python research-platform/scripts/build_corpus_v2.py
"""

from __future__ import annotations

import collections
import csv
import html
import json
import pathlib
import re
from html.parser import HTMLParser
from typing import Any

# Fixed metadata dates for deterministic byte-for-byte rebuilds.
GENERATED_DATE_UTC = "2026-12-27"
GENERATED_DATE_CST = "2026-12-27"
SNAPSHOT_DATE = "2026-10-26"
LINK_CHECK_DATE = "2026-12-11"
LIVE_DEEP_AUDIT_DATE = "2026-12-27"
EXTENSION_VERSION = "1.2.0"
EXTENSION_CHECKS = 10
CWS_ITEM_ID = "fkjggallnfglobmgnmcjhhpbabpcdnbp"
CWS_STATUS = "Pending review (v1.1.0 submitted); v1.2.0 offline package available"
ARCHIVE_BASE_URL = "https://1235357.github.io/zebra-public-site-archive"

FORBIDDEN_DEV_TOKENS = (
    "192.168.",
    "c3dgx0",
    "127.0.0.1",
    "localhost",
    "northwestern.edu",
    "classic-harness.html",
    "cd293c1d",
    "v0.65.0",
    "sibling-page bleed",
    "507a69d5",
    "wavea",
    "waveb1",
    "waveb2",
    "timed_out_retry",
    "no_change_candidate",
    "doc-07ebc3",
    "adhoc-",
)

SCRIPT_DIR = pathlib.Path(__file__).resolve().parent
RP_ROOT = SCRIPT_DIR.parent
HANDOFF_ROOT = RP_ROOT.parent
PROJECTS_ROOT = HANDOFF_ROOT.parent

DR_ROOT = RP_ROOT / "frontend" / "document-reader"
ARCHIVE_DOCS = PROJECTS_ROOT / "zebra-public-site-archive" / "docs"
HARNESS_AUDIT_PATH = HANDOFF_ROOT / "browser-harness" / "deliverables" / "Zebra_EMC_Run_Audit.json"
LIVE_CHECK_20261225_PATH = DR_ROOT / "live-techdocs-check-20261225.json"
LIVE_BROWSE_PATH = DR_ROOT / "live-browse-20261225.json"
CENSUS_SUMMARY_PATH = DR_ROOT / "corpus-census-summary.json"

POLISHED_PLAIN_CAUSE: dict[str, str] = {
    "ZF-d19627eb162c4aee": "DW 15.0 Notify sample skips result-request extras, so silent failure goes unseen (device cause unverified).",
    "ZF-9654d98532d21b1d": "DW 15.0 Import Config example and result-mode reference need alignment; receiver logs are missing.",
    "ZF-152088f63120d0f2": "Guide blends profile updates, plug-in resets, and receiver delivery without a clear verification step.",
    "ZF-00924fd080651624": "Removing a User Mode web link is covered in EHS 2.8, but installed version was omitted — ask version first.",
    "ZF-fbf5a630bfcb9f4f": "Kiosk launch at enrollment does not confirm post-reboot autostart; active EHS/EB config logs are missing.",
    "ZF-2197faef96fad785": "Sample grants both OEMinfo URIs, but query helper output and device versions were omitted.",
    "ZF-309748b7f64d03ca": "Guide already covers rapid suspend/resume; IDLE has two meanings and exact build logs are missing.",
    "ZF-87952b19266547c4": "EMDK 9.0 docs heading looks like a NuGet version, even though the NuGet package version differs.",
    "ZF-5197f094a8e9da62": "Caller Signature describes the app signing cert, not the device serial returned by build_serial.",
    "ZF-d5d2e4ffa3039059": "Tutorial omits a direct link to BarcodeManager lifecycle guidance; reported restart lacks device logs.",
    "ZF-1307bb38010b04a6": "Upload File(s) Target URI describes a remote destination, yet its input rule says \"source file\" URI.",
    "ZF-45f9e198389d8613": "DW 15.0 API lists a numeric RSSI filter, while the UI separately exposes an unlisted RSSI reporting toggle.",
    "ZF-a597789314ce9ff8": "Intent Output guide covers foreground setup without linking runtime receiver registration to Android target SDK rules.",
    "ZF-da94f7a1a1234027": "Keystroke Output setup does not separate active profile selection from text-field focus readiness.",
    "ZF-9dd6c5f6ceed75ff": "EMDK Xamarin 7.0 sample page does not separate doc edition, NuGet package version, and device runtime.",
    "ZF-f88b249a64e3860e": "StageNow Wi-Fi docs scatter Use Proxy, global proxy, and saved-network steps without a clear verify path.",
    "ZF-1e2c193d04ab75cb": "Generic Enterprise Browser callback doc does not link to the matching-version DataWedge receiver example.",
    "ZF-24c525b3af05b146": "Two RFID controls share the name Memory Bank: one sets the read bank, the other sets the pre-filter bank.",
    "ZF-9fe30e9f30f923e6": "Supported-scanner list omits a link to scanner enumeration when a device is absent from the enum list.",
    "ZF-1abf2c254e87a197": "DW 11.2 Workflow Overview does not distinguish Free-Form Image Capture from later text-extraction features.",
    "ZF-1b034c8f202807a0": "DW 8.1 Licensing clearly states Professional-series requirements, but does not point to the renamed scan option.",
    "ZF-fe677d51f1b66bab": "SmartCradle Callback documents command status without separating it from power or physical-removal events.",
    "ZF-4009379678418b01": "RFID guide lists input settings without separating device eligibility, active profile state, and intent delivery.",
    "ZF-a5bafc4259ba6a5e": "OEMConfig Display Power uses string values that look numeric; reading back restrictions does not prove apply.",
    "ZF-2dd3a3d61dccff00": "Barcode sample conflates selecting HARD trigger with arming an async read (device behavior unverified).",
    "ZF-679c2e28308240c6": "\"On most devices\" contradicts the MC93-only limit right below it, and the 3.2 banner lags 3.3 / MX 9.0.",
    "ZF-9e956c2e5922f219": "Virtual Keyboard Show/Hide describes a Notifications Gear icon instead of the Android nav-bar keyboard picker.",
    "ZF-a23c848aff75ced3": "Guide covers command results and scanner status without advising developers to read them separately on suspend.",
    "ZF-518ea39222ae3e12": "Basic Scanning tutorial lacks a version preflight and links back to legacy EMDK 6.10 API docs.",
    "ZF-9c261a518e8eee8e": "Device-level physical keyboard setting is easily confused with per-field soft-keyboard visibility.",
    "ZF-a66938f00b7d3d57": "Printer App sample blends discovery by address, EB printer ID selection, and first-time Android pairing.",
    "ZF-5965f7a7e1cb97d0": "Touch-mode property table hides that values are static snapshots; that caveat sits far away in Notes.",
    "ZF-7e32105dc98575db": "OEMinfo WAN Info lists EID under two differently named provider fields without clarifying slot selection.",
    "ZF-87cd0654309e19d4": "RhoFile Remarks use an incomplete path and mix JS file migration with config-file deployment.",
    "ZF-b10b34b76b4276b9": "Syntax template uses uppercase ButtonBar1.method() across 50 pages; JavaScript requires lowercase buttonBar1.",
    "ZF-b0ecae85e7c986ea": "EHS 4.0 release notes say \"wireless settings,\" while the linked doc displays status info rather than Wi-Fi Settings.",
    "ZF-13bfdb2fe504ac65": "Xamarin tutorial lists Enable, GetConfig, and SetConfig in sequence without waiting for async enable completion.",
    "ZF-945d14c065e4c7d8": "RFID Xamarin tutorial mixes trigger-mode selection with barcode payload delivery.",
    "ZF-8b041d8405cdf023": "Multi-plug-in SET_CONFIG mentions nested bundles without showing the exact Parcelable array shape inline.",
    "ZF-c2d1cc81b9768388": "Scanner decoder note omits a direct link to the GET_CONFIG readback sample for verifying updates.",
    "ZF-dea1fcea2b5ca4c2": "Get Profiles List shows the result extra but omits the broadcast-receiver setup from the API overview.",
    "ZF-1c73a6736f146b60": "Archived EMDK 7.0 dependency snippet does not link readers to the newer Maven repository migration guide.",
    "ZF-3770a80e0022497f": "StageNow 5.6 Smart Profiles omits a link to the official KB for the Plus-button error (workstation cause unverified).",
    "ZF-945bde5ce6f81e9d": "EMDK 11.0 tutorial shows USB Debug runs without noting manifest/permission checks across release builds.",
    "ZF-aed80ec0a8b24d09": "EB 3.4 Battery icon example uses batteryStatus, and Method Access omits the required callback argument.",
    "ZF-a8878d4f279abf53": "EHS 8.0 guide clearly separates reduced Settings panels from disabling the Android Settings app itself.",
    "ZF-73c9a4ec9ed02888": "DW 8.2 Intent Output describes label_type without linking to decoder-specific GS1 rules in Barcode Input.",
    "ZF-d3fe7791128cec41": "EB Feature Demo Step 4 says Enable starts scanning, contradicting Step 5 (press Start for soft trigger).",
    "ZF-60c662336a299db8": "Xpert Mode troubleshooting only covers deleting imported plug-ins, not DSD validation errors on step selection.",
    "ZF-d9208525fc3832b8": "DW 11.3 Launcher guide omits how to verify the active profile when a home-screen app stops receiving scans.",
    "ZF-658907fdc73f4d4b": "MX 15.4 FileMgr footnote says SFTP is unsupported for deploy, while New Source URI lists SFTP with an MX gate.",
    "ZF-154b70722e6a1fe4": "Hosted JS instructions explain script placement without warning that browser tabs lack the EB native runtime.",
    "ZF-2d4d077ffd880919": "DW 6.2 Intent Output attributes the receiver filter to DataWedge's manifest and omits runtime-registered receivers.",
    "ZF-482d8537ce2474d1": "EHS 4.0 User Access mixes hiding home-screen icons, restricting Settings panels, and disabling system apps.",
}

OUT_CORPUS = DR_ROOT / "corpus-v2.json"
OUT_SUMMARY = DR_ROOT / "corpus-v2-summary.json"

PRIORITY_IDS = {
    "ZF-1307bb38010b04a6",
    "ZF-9e956c2e5922f219",
    "ZF-d3fe7791128cec41",
}

PATTERN_META = {
    "verification": {
        "name": "Missing verification step",
        "shortName": "Verification Gap",
        "colorToken": "--ok",
        "colorHex": "#155e4a",
        "softBg": "#eaf4f0",
        "writerCheck": (
            "Add one concrete verification signal per task (such as reading RESULT_INFO, "
            "querying GET_CONFIG, or inspecting the target device status screen)."
        ),
        "leaveAloneExample": {
            "title": "DataWedge 7.3 · Scanner Input Plug-in",
            "caseId": "ZF-a23c848aff75ced3",
            "url": "https://techdocs.zebra.com/datawedge/7-3/guide/api/scannerinputplugin/",
            "why": (
                "Already separates command result codes from SCANNER_STATUS notifications "
                "for SUSPEND_PLUGIN and RESUME_PLUGIN. Keep unchanged."
            ),
        },
        "cmsChecklist": [
            "Separate 'command sent' or 'profile saved' from confirmed device state.",
            "Show one concrete read-back check (RESULT_INFO, GET_CONFIG, XML response, or status screen).",
            "Note any asynchronous delay or prerequisite listener before telling readers a step failed.",
        ],
    },
    "scope": {
        "name": "Applicability unclear",
        "shortName": "Scope & Version",
        "colorToken": "--warn",
        "colorHex": "#8c5a18",
        "softBg": "#fbf4e4",
        "writerCheck": (
            "State doc edition, NuGet/package version, minimum patch build, and hardware limits "
            "in an explicit 'Applies to' note, and confirm the page banner matches its URL."
        ),
        "leaveAloneExample": {
            "title": "DataWedge 8.1 · MultiBarcode Licensing",
            "caseId": "ZF-1b034c8f202807a0",
            "url": "https://techdocs.zebra.com/datawedge/8-1/guide/licensing/#overview",
            "why": (
                "Already states which Professional-series features require a Mobility DNA "
                "Enterprise license. Keep the licensing guidance unchanged."
            ),
        },
        "cmsChecklist": [
            "Add an explicit 'Applies to' line with doc edition, OS/MX minimum, and hardware scope.",
            "Distinguish doc edition numbers (e.g. 9.0) from SDK/NuGet package numbers (e.g. 8.0.0.9).",
            "Pin cross-product links to explicit supported editions and match top banner version to URL.",
        ],
    },
    "findability": {
        "name": "Scattered instructions",
        "shortName": "Scattered Steps",
        "colorToken": "--violet",
        "colorHex": "#4e4480",
        "softBg": "#efedf7",
        "writerCheck": (
            "Add one short 'Before running this code' line right next to the copied snippet, "
            "linking the same-version setup guide and separating new projects from imported samples."
        ),
        "leaveAloneExample": {
            "title": "Enterprise Home Screen 2.8 · Removing a Web Link",
            "caseId": "ZF-00924fd080651624",
            "url": "https://techdocs.zebra.com/ehs/2-8/guide/settings/#linkremoval",
            "why": (
                "Documents the XML link-removal procedure inside one section for EHS 2.8. "
                "Retain unchanged when the installed edition matches."
            ),
        },
        "cmsChecklist": [
            "Place a one-line 'Before running this code' prerequisite link next to the snippet.",
            "Link receiver registration, lifecycle, and troubleshooting inside the same edition.",
            "Distinguish creating a new project from importing an existing sample.",
        ],
    },
    "clarity": {
        "name": "Wording conflicts",
        "shortName": "Wording Conflict",
        "colorToken": "--accent",
        "colorHex": "#002fa7",
        "softBg": "#ebf0fc",
        "writerCheck": (
            "Compare every parameter key, option description, casing, and return type in the table "
            "against the runnable sample code—and confirm actual behavior with engineering when they disagree."
        ),
        "leaveAloneExample": {
            "title": "DataWedge 15.0 · Get Active Profile",
            "caseId": "DW-LIVE-GETACTIVE",
            "url": "https://techdocs.zebra.com/datawedge/15-0/guide/api/getactiveprofile/",
            "why": (
                "Return key name (RESULT_ACTIVE_PROFILE) and String type match cleanly between "
                "the overview, parameter table, and sample code on the live page. Leave unchanged."
            ),
        },
        "cmsChecklist": [
            "Match parameter names, extra keys, and casing verbatim between prose, table, and code.",
            "Verify container and primitive return types match what sample code actually reads.",
            "Check source/destination direction words and copied descriptions across shared templates.",
        ],
    },
}

CORE_DISPOSITION_MAP = {
    "Candidate edit": "candidate_edit",
    "Keep the guide": "keep_guide",
    "Need more evidence": "needs_evidence",
    "Draft-note correction": "draft_note_fix",
}

PILOT_DECISION_MAP = {
    "Direct, scoped": "direct_scoped",
    "Conditional": "conditional",
    "Hold": "hold",
}

TITLE_DECISION_MAP = {
    "Direct, scoped": "direct_scoped",
    "Conditional": "conditional",
    "Hold": "hold",
    "Excluded": "excluded",
    "Eligibility unknown": "eligibility_unknown",
}

TARGETED_DECISION_MAP = {
    "Scoped": "direct_scoped",
    "Clarify": "clarify",
    "Hold": "hold",
    "Excluded": "excluded",
}


def norm_url(url: str | None) -> str:
    if not url:
        return ""
    u = url.strip().lower()
    u = re.sub(r"^http://", "https://", u)
    u = u.split("#", 1)[0].split("?", 1)[0].rstrip("/")
    return u


def clean_ws(text: str | None) -> str:
    if not text:
        return ""
    return re.sub(r"\s+", " ", html.unescape(text)).strip()


def clip(text: str, limit: int = 240) -> str:
    s = clean_ws(text)
    if len(s) <= limit:
        return s
    cut = s[: limit - 1].rsplit(" ", 1)[0].rstrip(" ,;:-")
    return f"{cut}…"


def read_csv(path: pathlib.Path) -> list[dict[str, str]]:
    with path.open("r", encoding="utf-8-sig", newline="") as fh:
        return list(csv.DictReader(fh))


def normalize_product_family(raw_product: str) -> str:
    """Group API sub-names into canonical Zebra Mobile Computing product families for UI filters."""
    p = (raw_product or "").strip()
    low = p.lower()
    if p in ("Notify", "Import Config", "SET_CONFIG", "Scanner Input Plug-in", "Soft Scan Trigger") or "datawedge" in low:
        return "DataWedge"
    if "emdk" in low or "xamarin" in low or "maui" in low:
        return "EMDK / Xamarin"
    if "stagenow" in low:
        return "StageNow"
    if "enterprise browser" in low:
        return "Enterprise Browser"
    if p == "EHS" or "enterprise home screen" in low:
        return "Enterprise Home Screen"
    if "oeminfo" in low or "oemconfig" in low:
        return "OEMinfo / OEMConfig"
    if p == "MX" or "filemgr" in low:
        return "MX"
    if "rfid" in low:
        return "RFID"
    return p or "DataWedge"


def build_forum_footprint() -> dict[str, Any]:
    """Return verified Mobile Computing forum footprint from the Oct 26 archived forum snapshot.

    Note: Product and developer-pain counts are non-exclusive multi-label counts because a single
    forum post often references more than one product (e.g., DataWedge + EMDK) or friction topic.
    """
    return {
        "snapshotDate": SNAPSHOT_DATE,
        "sourceArchive": "zebra-public-site-archive/Zebra_Forum_Backup_2026-10-26/offline-structured-forum-20261027-v3/MANIFEST.json",
        "totalArchivedThreads": 2922,
        "mobileComputingThreads": 634,
        "multiLabelNote": (
            "Counts are non-exclusive because a single thread often mentions multiple Zebra tools "
            "or friction topics (for example, configuring DataWedge via StageNow on Android 14)."
        ),
        "liveObservation": (
            "Interactive-session / archived forum note (Dec 26, 2026): the 6 newest discussions recorded on "
            "developer.zebra.com/latest-discussions — including a DataWedge 15.0.109 PS30J snapshot thread — "
            "all had 0 replies. Automated re-verification on Dec 27, 2026 hit Akamai EdgeSuite HTTP 403 Access Denied; "
            "no anti-bot bypass was attempted."
        ),
        "products": [
            {"name": "EMDK (Android / Xamarin / MAUI)", "threads": 274},
            {"name": "DataWedge", "threads": 244},
            {"name": "StageNow / MX", "threads": 116},
            {"name": "Enterprise Browser", "threads": 99},
            {"name": "Enterprise Home Screen (EHS)", "threads": 46},
            {"name": "OEMConfig / OEMinfo", "threads": 28},
        ],
        "painTopics": [
            {"name": "Scanner trigger, soft scan, keys & beeps", "threads": 302, "sharePct": 47.6},
            {"name": "Profiles, XML, StageNow & MDM deployment", "threads": 248, "sharePct": 39.1},
            {"name": "Android OS upgrades, SDK & NuGet versions", "threads": 243, "sharePct": 38.3},
            {"name": "Silent failures, missing callbacks & device state", "threads": 153, "sharePct": 24.1},
            {"name": "Intent & BroadcastReceiver setup", "threads": 104, "sharePct": 16.4},
            {"name": "Permissions, Access Manager & caller signatures", "threads": 74, "sharePct": 11.7},
        ],
    }


def canonical_product(raw: str) -> str:
    low = (raw or "").lower()
    if "oemconfig" in low:
        return "OEMConfig"
    if "oeminfo" in low:
        return "OEMinfo"
    if "stage" in low or "stagenow" in low:
        return "StageNow"
    if "enterprise browser" in low or re.search(r"\beb\b", low):
        return "Enterprise Browser"
    if "enterprise home screen" in low or "ehs" in low:
        return "EHS"
    if "datawedge" in low or re.search(r"\bdw\b", low):
        return "DataWedge"
    if "xamarin" in low or "maui" in low:
        return "EMDK (Xamarin/MAUI)"
    if "emdk" in low:
        return "EMDK"
    if "rfid" in low or "rfd" in low:
        return "RFID"
    if re.search(r"\bmx\b", low) or "filemgr" in low:
        return "MX"
    first = (raw or "General").split(",")[0].split(";")[0].split("·")[0].strip()
    return first or "General"


def infer_edition(docs_url: str, raw_edition: str = "", fallback_text: str = "") -> str:
    raw = clean_ws(raw_edition)
    if (
        raw
        and raw.lower() not in ("none", "n/a", "null", "-", "unknown")
        and len(raw) <= 32
        and "not established" not in raw.lower()
        and "not reported" not in raw.lower()
        and "unspecified" not in raw.lower()
    ):
        return raw
    if docs_url:
        m = re.search(
            r"techdocs\.zebra\.com/(?:dcs/rfid/)?([a-z0-9-]+)/([0-9]+(?:-[0-9]+)*|latest)/",
            docs_url.lower(),
        )
        if m:
            slug, ver = m.group(1), m.group(2).replace("-", ".")
            names = {
                "datawedge": "DataWedge",
                "stagenow": "StageNow",
                "enterprise-browser": "EB",
                "ehs": "EHS",
                "emdk-for-android": "EMDK Android",
                "emdk-for-xamarin": "EMDK Xamarin",
                "oemconfig": "OEMConfig",
                "android": "RFID Android",
                "xamarin": "RFID Xamarin",
            }
            label = names.get(slug, slug.replace("-", " ").title())
            return f"{label} {ver}"
        if "techdocs.zebra.com/oeminfo/" in docs_url.lower():
            return "OEMinfo 9.0.1.894" if "9.0.1.894" in raw else "OEMinfo"
        if "techdocs.zebra.com/mx/filemgr" in docs_url.lower():
            return "MX FileMgr"
    m2 = re.search(
        r"\b(DataWedge|StageNow|EHS|Enterprise Browser|EB|EMDK(?: for (?:Android|Xamarin|MAUI))?|MX|OEMConfig)\s+v?(\d+(?:\.\d+){0,2})\b",
        f"{raw} {fallback_text}",
        re.I,
    )
    if m2:
        return f"{m2.group(1)} {m2.group(2)}"
    return "Unspecified"


def short_title_from_slug(url: str, fallback: str, support_hint: str = "") -> str:
    fb = clean_ws(fallback)
    generic_names = {
        "enterprise browser", "eb", "ehs", "enterprise home screen",
        "datawedge", "stagenow", "emdk", "emdk (xamarin/maui)", "rfid", "mx",
        "general", "oeminfo", "oemconfig",
    }
    if fb and fb.lower() not in generic_names and len(fb) <= 90 and not fb.startswith("A developer "):
        return fb.rstrip("?")
    if url:
        m = re.search(r"/content/([^/?#]+)", url)
        if m:
            slug = m.group(1).replace("-", " ").strip()
            return clip(slug[:1].upper() + slug[1:], 84)
        m2 = re.search(r"/(thread|forum)/(\d+)", url)
        if m2 and support_hint:
            sent = re.split(r"(?<=[.!?])\s+", clean_ws(support_hint), maxsplit=1)[0].rstrip(".")
            prefix = f"{fb} · " if fb and fb.lower() in generic_names else ""
            return clip(f"{prefix}{sent}", 82)
        if m2:
            label = f"Forum {m2.group(1)} {m2.group(2)}"
            return f"{fb} ({label})" if fb and len(fb) <= 58 else label
    return clip(fb or support_hint, 84)


def polish_forum_title(title: str) -> str:
    """Lightly polish raw URL-slug titles for readability without altering factual meaning."""
    s = clean_ws(title)
    repls = [
        (r"\bpauseresume\b", "pause/resume"),
        (r"\bdatawedge\b", "DataWedge"),
        (r"\btc21\b", "TC21"),
        (r"\btc26\b", "TC26"),
        (r"\btc52\b", "TC52"),
        (r"\btc53\b", "TC53"),
        (r"\btc57\b", "TC57"),
        (r"\bemdk\b", "EMDK"),
        (r"\brfid\b", "RFID"),
        (r"\behs\b", "EHS"),
        (r"\boeminfo\b", "OEMinfo"),
        (r"\boemconfig\b", "OEMConfig"),
        (r"\bapi\b", "API"),
        (r"\bsdk\b", "SDK"),
        (r"\bxml\b", "XML"),
        (r"\bpdf\b", "PDF"),
        (r"\burl\b", "URL"),
        (r"\bui\b", "UI"),
        (r"\bbluetooth\b", "Bluetooth"),
        (r"\bwifi\b", "Wi-Fi"),
        (r"\bwi fi\b", "Wi-Fi"),
        (r"\bandroid\b", "Android"),
        (r"\bjavascript\b", "JavaScript"),
        (r"\bstagenow\b", "StageNow"),
        (r"\bcordova\b", "Cordova"),
        (r"\bmaui\b", "MAUI"),
        (r"\bxamarin\b", "Xamarin"),
    ]
    for pat, rep in repls:
        s = re.sub(pat, rep, s, flags=re.I)
    return s


def clean_core_title(feature_comp: str, forum_url: str, question: str) -> str:
    fc = clean_ws(feature_comp)
    fc = re.sub(r"\s*·\s*Complete(?: archived)? page\s*$", "", fc, flags=re.I)
    fc = re.sub(r"\s+configuration$", " config", fc, flags=re.I)
    if fc.lower() in ("set_config", "scanner input plug-in", "notify", "import config"):
        slug_title = short_title_from_slug(forum_url, "")
        if slug_title and not slug_title.startswith("Forum "):
            return polish_forum_title(f"{fc} — {clip(slug_title, 56)}")
    return polish_forum_title(clip(fc or short_title_from_slug(forum_url, question), 78))


def extract_anchor_label(docs_url: str) -> str:
    if not docs_url:
        return "the cited official TechDocs guide"
    if "#" in docs_url:
        frag = docs_url.split("#", 1)[1].strip()
        if frag and len(frag) <= 42 and "iclass" not in frag.lower():
            return f"#{frag}"
    m = re.search(r"techdocs\.zebra\.com/(.+?)/?$", docs_url)
    if m:
        parts = [p for p in m.group(1).split("/") if p]
        return "/" + "/".join(parts[-2:]) if len(parts) >= 2 else "/" + parts[-1]
    return docs_url


def needs_version_prompt(edition: str, raw_edition: str, text_hint: str) -> bool:
    combined = f"{edition} {raw_edition} {text_hint}".lower()
    if any(
        tok in combined
        for tok in (
            "unspecified",
            "unknown",
            "not reported",
            "not stated",
            "missing",
            "not established",
            "not given",
            "latest",
            "earlier cross-reference",
        )
    ):
        return True
    return edition == "Unspecified"


def sanitize_reply_text(text: str) -> str:
    """Strip internal audit phrasing so copyable forum replies read naturally to developers."""
    s = clean_ws(text)
    s = re.sub(r";?\s*the archived report does not establish[^.;]*\.?", "", s, flags=re.I)
    s = re.sub(r";?\s*archived report does not establish[^.;]*\.?", "", s, flags=re.I)
    s = re.sub(r";?\s*this archived post does not establish[^.;]*\.?", "", s, flags=re.I)
    s = re.sub(r"\barchived report\b", "post", s, flags=re.I)
    s = re.sub(r"\bthe report\b", "your post", s, flags=re.I)
    return clean_ws(s).rstrip(".,;:")


def build_reply_draft(
    *,
    title: str,
    edition: str,
    raw_edition: str,
    docs_url: str,
    support_text: str,
    next_text: str,
    link_health: dict[str, Any],
    live_state_25: str | None = None,
    live_http_25: int | None = None,
    live_anchor_found_25: bool | None = None,
    live_archive_target_25: str | None = None,
    live_checked_at: str | None = None,
) -> tuple[str, dict[str, Any]]:
    """Build a clean, paste-ready forum reply draft PLUS separate internal review metadata.

    IMPORTANT: Internal audit notes (HTTP 403/404/archive redirects, Dec 11/Dec 25 check notes,
    and suggested internal follow-up checks) live strictly inside replyMeta — NEVER inside
    the copyable replyDraft sent to a Zebra developer.
    """
    anchor = extract_anchor_label(docs_url)
    ask_ver = needs_version_prompt(edition, raw_edition, f"{support_text} {next_text}")
    docs_http_11 = link_health.get("docsHttp")
    anchor_status_11 = link_health.get("anchorStatus")
    forum_http = link_health.get("forumHttp")

    caveats: list[str] = []
    dec25_status_label = None
    if live_checked_at:
        if live_state_25 == "LIVE_200":
            if docs_http_11 == 404:
                dec25_status_label = "Recovered Live 200 (Dec 25)"
            else:
                dec25_status_label = "Live 200 (Dec 25)"
            if live_anchor_found_25 is True:
                dec25_status_label += " · #anchor verified"
            elif live_anchor_found_25 is False:
                caveats.append(f"Live page returned HTTP 200 on Dec 25, but section anchor {anchor} was missing — verify heading before posting.")
                dec25_status_label += " · #anchor missing"
        elif live_state_25 == "ARCHIVE_STUB":
            if live_http_25 == 404 and not live_archive_target_25:
                caveats.append("Docs URL returned HTTP 404 with no archive redirect on Dec 25 — locate current edition before posting.")
                dec25_status_label = "HTTP 404 (no archive · Dec 25)"
            else:
                caveats.append("URL redirects to Zebra's archive site on Dec 25 (no live #anchor guarantee) — check whether a newer edition applies.")
                dec25_status_label = "Archive stub (Dec 25)"
    else:
        if docs_http_11 == 404:
            caveats.append("Docs URL returned HTTP 404 in the Dec 11 check — verify current URL before posting.")
        elif anchor_status_11 == "not_found":
            caveats.append(f"Section anchor {anchor} was not found in the Dec 11 check — re-check heading before posting.")
        elif docs_http_11 is None:
            caveats.append("TechDocs URL was not part of the Dec 25 live probe — open once to confirm it resolves before posting.")
        else:
            dec25_status_label = "HTTP 200 (Dec 11; not re-probed Dec 25)"

    forum_bot_blocked = forum_http == 403
    if forum_bot_blocked:
        caveats.append("Forum URL blocked automated fetches (bot protection / HTTP 403) — open manually or review archived context.")

    has_archive_caveat = bool(caveats)
    lead_edition = edition if edition != "Unspecified" else "the matching official edition"
    summary = sanitize_reply_text(clip(support_text, 230))
    step_hint = sanitize_reply_text(clip(next_text, 190))
    title_clean = polish_forum_title(title).rstrip(".,;:")

    lines = [
        f"Hi — regarding {title_clean} ({lead_edition}), the official Zebra documentation covers this here: {summary}.",
        "",
        f"Guide: {docs_url or 'Official TechDocs (match your installed edition)'}"
        + (f" (section {anchor})" if docs_url and anchor.startswith("#") else ""),
    ]
    if ask_ver:
        lines.append("")
        lines.append(
            "Could you confirm your exact Zebra device model, Android/OS build, and installed product version "
            "so we can make sure these steps match your setup?"
        )

    meta = {
        "needsVersionPrompt": ask_ver,
        "hasArchiveCaveat": has_archive_caveat,
        "caveatReasons": caveats,
        "nextStep": f"{step_hint}." if step_hint else None,
        "dec25CheckedAt": live_checked_at,
        "dec25LiveState": live_state_25,
        "dec25AnchorFound": live_anchor_found_25,
        "dec25StatusLabel": dec25_status_label,
        "forumBotBlocked": forum_bot_blocked,
        "targetAnchor": anchor if docs_url and anchor.startswith("#") else None,
    }
    return "\n".join(lines), meta


class LiveFindingsParser(HTMLParser):
    """Extract the 9 <article class='fix-item'> entries from document-reader/index.html."""

    def __init__(self) -> None:
        super().__init__()
        self.in_fixes = False
        self.fixes_depth = 0
        self.in_item = False
        self.item_depth = 0
        self.current: dict[str, Any] | None = None
        self.capture_tag: str | None = None
        self.capture_class = ""
        self.buf: list[str] = []
        self.links: list[dict[str, str]] = []
        self.cur_href: str | None = None
        self.cur_link_text: list[str] = []
        self.items: list[dict[str, Any]] = []

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        attr = dict(attrs)
        cls = attr.get("class") or ""
        if tag == "div" and attr.get("id") == "tab-panel-fixes":
            self.in_fixes = True
            self.fixes_depth = 1
            return
        if self.in_fixes:
            if tag == "div":
                self.fixes_depth += 1
            if tag == "article" and "fix-item" in cls.split():
                self.in_item = True
                self.item_depth = 1
                self.current = {"badge": "", "title": "", "links": [], "paragraphs": []}
                return
        if not self.in_item or self.current is None:
            return
        if tag == "article":
            self.item_depth += 1
        if tag in ("span", "h3", "p") and self.capture_tag is None:
            if tag == "span" and "badge-fix" in cls:
                self.capture_tag = "badge"
                self.buf = []
            elif tag == "h3":
                self.capture_tag = "title"
                self.buf = []
            elif tag == "p" and "fix-links" not in cls:
                self.capture_tag = "paragraph"
                self.buf = []
        if tag == "a" and attr.get("href"):
            self.cur_href = attr["href"]
            self.cur_link_text = []

    def handle_data(self, data: str) -> None:
        if self.capture_tag is not None:
            self.buf.append(data)
        if self.cur_href is not None:
            self.cur_link_text.append(data)

    def handle_endtag(self, tag: str) -> None:
        if tag == "a" and self.cur_href is not None and self.current is not None:
            label = clean_ws("".join(self.cur_link_text)).replace("↗", "").strip()
            href = self.cur_href.strip()
            if self.capture_tag != "paragraph":
                self.current["links"].append({"label": label, "url": href})
            self.cur_href = None
            self.cur_link_text = []
        if self.capture_tag == "badge" and tag == "span" and self.current is not None:
            self.current["badge"] = clean_ws("".join(self.buf))
            self.capture_tag = None
        elif self.capture_tag == "title" and tag == "h3" and self.current is not None:
            self.current["title"] = clean_ws("".join(self.buf))
            self.capture_tag = None
        elif self.capture_tag == "paragraph" and tag == "p" and self.current is not None:
            text = clean_ws("".join(self.buf))
            if text:
                self.current["paragraphs"].append(text)
            self.capture_tag = None
        if self.in_item and tag == "article":
            self.item_depth -= 1
            if self.item_depth == 0 and self.current is not None:
                self.items.append(self.current)
                self.current = None
                self.in_item = False
        if self.in_fixes and tag == "div":
            self.fixes_depth -= 1
            if self.fixes_depth == 0:
                self.in_fixes = False


LIVE_FINDING_DIFFS: dict[int, dict[str, Any]] = {
    1: {
        "id": "live-finding-1",
        "patternKey": "clarity",
        "product": "StageNow",
        "editions": "StageNow 5.4–5.14 · MX FileMgr",
        "affectedCount": 3,
        "engConfirmNeeded": True,
        "relatedCaseIds": ["ZF-1307bb38010b04a6", "ZF-658907fdc73f4d4b"],
        "previewUrl": "/document-reader/stagenow-filemgr54/index.html#target-uri",
        "diff": {
            "section": "File Manager · Upload File(s) · Target URI",
            "original": 'Target URI: "String containing the URI of the source file"',
            "marked": 'Target URI: "String containing the [-URI of the source file-]{+remote destination URI for the upload+}."',
            "clean": 'Target URI: "String containing the remote destination URI for the upload."',
            "note": "Confirm exact remote upload URI syntax and file-name pattern behavior with StageNow/MX engineering.",
        },
    },
    2: {
        "id": "live-finding-2",
        "patternKey": "clarity",
        "product": "Enterprise Browser",
        "editions": "EB 3.3–Latest",
        "affectedCount": 2,
        "engConfirmNeeded": False,
        "relatedCaseIds": ["ZF-d3fe7791128cec41"],
        "previewUrl": "/document-reader/eb33-featuredemo/index.html#enable-versus-start",
        "diff": {
            "section": "Feature Demo · Barcode Scanning · Step 4",
            "original": "After selecting a scanner, click Enable. This will start the chosen scanner on the device.",
            "marked": "After selecting a scanner, click Enable. [-This will start the chosen scanner on the device.-]{+Press the hardware scan trigger to test scanning, or continue to step 5 to test the soft trigger.+}",
            "clean": "After selecting a scanner, click Enable. Press the hardware scan trigger to test scanning, or continue to step 5 to test the soft trigger.",
            "note": "EB 3.3 links to legacy datawedge/5-0, and EB latest (/enterprise-browser/latest/guide/featuredemo/) still links to 2016 /datawedge/5-6/guide/about/.",
        },
    },
    3: {
        "id": "live-finding-3",
        "patternKey": "clarity",
        "product": "Enterprise Browser",
        "editions": "EB 1.7–Latest (50 active pages)",
        "affectedCount": 50,
        "engConfirmNeeded": False,
        "relatedCaseIds": ["ZF-b10b34b76b4276b9"],
        "previewUrl": "/document-reader/eb17-buttonbar/index.html#buttonbar1-javascript-case",
        "diff": {
            "section": "ButtonBar1–ButtonBar50 · JavaScript Object Syntax",
            "original": "ButtonBar1.method() ; e.g. buttonBar1.show();",
            "marked": "[-ButtonBar1-]{+buttonBar1+}.method() ; e.g. buttonBar1.show();",
            "clean": "buttonBar1.method() ; e.g. buttonBar1.show();",
            "note": "Template multiplier: 1 edit in the shared ButtonBar generator updates all 50 active module pages.",
        },
    },
    4: {
        "id": "live-finding-4",
        "patternKey": "clarity",
        "product": "DataWedge",
        "editions": "DataWedge 7.3–15.0",
        "affectedCount": 1,
        "engConfirmNeeded": True,
        "relatedCaseIds": [],
        "previewUrl": None,
        "diff": {
            "section": "Get Config · Return Values vs. Sample Code",
            "original": 'Spec EXTRA NAME: "com.symbol.datawedge.api.GET_CONFIG_RESULT"  |  Sample: intent.hasExtra("com.symbol.datawedge.api.RESULT_GET_CONFIG")',
            "marked": 'Spec: "[-GET_CONFIG_RESULT-]{+[confirm runtime extra key]+}"  |  Sample: intent.hasExtra("[confirm runtime extra key]")',
            "clean": "Align Return Values EXTRA NAME and BroadcastReceiver sample code to the single runtime extra string confirmed by DataWedge engineering.",
            "note": "Do not publish a guessed key name — engineering must confirm which string ships in 7.3–15.0.",
        },
    },
    5: {
        "id": "live-finding-5",
        "patternKey": "clarity",
        "product": "DataWedge",
        "editions": "DataWedge 15.0",
        "affectedCount": 2,
        "engConfirmNeeded": False,
        "relatedCaseIds": [],
        "previewUrl": None,
        "diff": {
            "section": "Get Scanner Status · Return Values",
            "original": '"Returns a String of the name of the active DataWedge Profile" (above EXTRA NAME: RESULT_SCANNER_STATUS)',
            "marked": 'Returns a String [-of the name of the active DataWedge Profile-]{+indicating the status of the default scanner (e.g. WAITING, SCANNING, IDLE, DISABLED)+}.',
            "clean": "Returns a String indicating the status of the default scanner (e.g. WAITING, SCANNING, IDLE, DISABLED).",
            "note": "Copied active-profile sentence also appears on Set Ignore Disabled Profiles (#returnvalues).",
        },
    },
    6: {
        "id": "live-finding-6",
        "patternKey": "clarity",
        "product": "DataWedge",
        "editions": "DataWedge 8.0–15.0",
        "affectedCount": 1,
        "engConfirmNeeded": True,
        "relatedCaseIds": [],
        "previewUrl": None,
        "diff": {
            "section": "Get DataWedge Status · Return Values",
            "original": 'Prose: "as a string extra"  |  Spec: EXTRA TYPE: Bundle  |  Sample: intent.getStringExtra(...)',
            "marked": 'Prose: "as a string extra"  |  Spec: EXTRA TYPE: [-Bundle-]{+String+}  |  Sample: intent.getStringExtra(...)',
            "clean": 'EXTRA TYPE: String  (confirm runtime type with DataWedge engineering before editing 8.0–15.0).',
            "note": "Engineering confirmation required across inherited 8.0–15.0 editions.",
        },
    },
    7: {
        "id": "live-finding-7",
        "patternKey": "clarity",
        "product": "DataWedge",
        "editions": "DataWedge 8.0–15.0",
        "affectedCount": 1,
        "engConfirmNeeded": True,
        "relatedCaseIds": [],
        "previewUrl": None,
        "diff": {
            "section": "Enumerate Scanners · Return Values",
            "original": 'Prose: "string array", SCANNER_INDEX [String], SCANNER_CONNECTION_STATE [String]  |  Sample: ArrayList<Bundle>, getInt(), getBoolean()',
            "marked": 'Prose: "[-string array-]{+ArrayList<Bundle>+}", SCANNER_INDEX [[-String-]{+int+}], SCANNER_CONNECTION_STATE [[-String-]{+boolean+}]',
            "clean": "Confirm runtime container and property types with engineering, then align Return Values prose with the ArrayList<Bundle> sample.",
            "note": "Same parameter-type mismatch check catches both DataWedge Enumerate Scanners and Get DataWedge Status across 8.0–15.0.",
        },
    },
    8: {
        "id": "live-finding-8",
        "patternKey": "verification",
        "product": "DataWedge",
        "editions": "DataWedge 6.7–15.0",
        "affectedCount": 2,
        "engConfirmNeeded": True,
        "relatedCaseIds": [],
        "previewUrl": None,
        "diff": {
            "section": "Register for Notification & Get Version Info · Return Values",
            "original": 'Samples read PROFILE_ENABLED (boolean) and conditional SCANNER_FIRMWARE (array), both omitted from Return Values lists.',
            "marked": 'Return Values: {+Document PROFILE_ENABLED [boolean] for PROFILE_SWITCH and conditional SCANNER_FIRMWARE [array] (after engineering check).+}',
            "clean": "List every conditional field read by official sample code alongside its exact type and version applicability.",
            "note": "Verify conditional emission rules with DataWedge engineering before editing.",
        },
    },
    9: {
        "id": "live-finding-9",
        "patternKey": "scope",
        "product": "EHS / StageNow / EMDK",
        "editions": "EHS 8.0 · SN 3.2 · EMDK 3.1",
        "affectedCount": 3,
        "engConfirmNeeded": False,
        "relatedCaseIds": ["ZF-9e956c2e5922f219", "ZF-679c2e28308240c6"],
        "previewUrl": "/document-reader/stagenow32-lki/index.html#keyboard-visibility-vs-picker",
        "diff": {
            "section": "Cross-Link Pinning & Retired Search-Indexed Banners",
            "original": 'ehs/8-0/guide/about/ → emdk-for-android/latest | SN 3.2 Virtual Keyboard: "Shows/Hides the Gear icon in the Notifications panel" | EMDK 3.1 banner: "EMDK For Android 2.3"',
            "marked": 'Pin EHS 8.0 → [-latest-]{+explicit supported EMDK edition+} | Add {+archive/superseded banner+} on retired SN 3.2 & EMDK 3.1 pages.',
            "clean": "Pin active cross-product links to explicit supported editions and place lightweight archive banners on search-indexed retired docs.",
            "note": "StageNow 5.14 and 5.23 already describe Virtual Keyboard Show/Hide correctly; do not rewrite retired releases.",
        },
    },
}


def build_vocab_glossary() -> list[dict[str, Any]]:
    """Return strictly grounded Developer -> Official terminology entries."""
    return [
        {
            "devTerm": "upload destination / Target URI for upload",
            "officialTerm": 'Target URI (rule says "source file")',
            "product": "StageNow / MX",
            "edition": "StageNow 5.4–5.14 · MX FileMgr",
            "issueType": "Direction wording conflict",
            "caseIds": ["ZF-1307bb38010b04a6", "ZF-658907fdc73f4d4b"],
        },
        {
            "devTerm": "Get Config result extra key",
            "officialTerm": "GET_CONFIG_RESULT vs RESULT_GET_CONFIG",
            "product": "DataWedge",
            "edition": "DataWedge 7.3–15.0",
            "issueType": "Table vs code key mismatch",
            "caseIds": ["live-finding-4"],
        },
        {
            "devTerm": "Enable button starts scanning",
            "officialTerm": "Enable (hardware trigger) vs Start (soft trigger)",
            "product": "Enterprise Browser",
            "edition": "EB 3.3–Latest",
            "issueType": "Conflated control actions",
            "caseIds": ["ZF-d3fe7791128cec41"],
        },
        {
            "devTerm": "ButtonBar1.method() JavaScript call",
            "officialTerm": "buttonBar1.method() (lowercase JS object)",
            "product": "Enterprise Browser",
            "edition": "EB 1.7–Latest (50 pages)",
            "issueType": "Identifier casing mismatch",
            "caseIds": ["ZF-b10b34b76b4276b9", "live-finding-3"],
        },
        {
            "devTerm": "Get Scanner Status return value",
            "officialTerm": "RESULT_SCANNER_STATUS (not active profile name)",
            "product": "DataWedge",
            "edition": "DataWedge 15.0",
            "issueType": "Copied return description",
            "caseIds": ["live-finding-5"],
        },
        {
            "devTerm": "DataWedge status extra type",
            "officialTerm": "String extra vs. EXTRA TYPE: Bundle (confirm with eng)",
            "product": "DataWedge",
            "edition": "DataWedge 8.0–15.0",
            "issueType": "Type declaration mismatch",
            "caseIds": ["live-finding-6"],
        },
        {
            "devTerm": "Enumerated scanner list payload",
            "officialTerm": "ArrayList<Bundle> w/ int & boolean (prose says String[])",
            "product": "DataWedge",
            "edition": "DataWedge 8.0–15.0",
            "issueType": "Container & field type mismatch",
            "caseIds": ["live-finding-7"],
        },
        {
            "devTerm": "PROFILE_ENABLED / SCANNER_FIRMWARE fields",
            "officialTerm": "Fields read in sample code, omitted from Return Values",
            "product": "DataWedge",
            "edition": "DataWedge 6.7–15.0",
            "issueType": "Undocumented sample fields",
            "caseIds": ["live-finding-8"],
        },
        {
            "devTerm": "hide keyboard picker icon (nav bar)",
            "officialTerm": "Virtual Keyboard Show/Hide (soft KB; SN 3.2 said Gear icon)",
            "product": "StageNow",
            "edition": "StageNow 3.2 (fixed in 5.14)",
            "issueType": "Wrong control described",
            "caseIds": ["ZF-9e956c2e5922f219", "ZF-679c2e28308240c6"],
        },
        {
            "devTerm": "EMDK 9.0 NuGet package",
            "officialTerm": "Symbol.XamarinEMDK 8.0.0.9 (doc edition ≠ NuGet version)",
            "product": "EMDK (Xamarin/MAUI)",
            "edition": "EMDK for MAUI/Xamarin 9.0",
            "issueType": "Edition vs package numbering",
            "caseIds": ["ZF-87952b19266547c4"],
        },
        {
            "devTerm": "RFID Memory bank (TID read)",
            "officialTerm": "Read Memory bank vs Pre-filter Memory bank",
            "product": "DataWedge",
            "edition": "DataWedge 14.0",
            "issueType": "Duplicate UI label",
            "caseIds": ["ZF-24c525b3af05b146"],
        },
        {
            "devTerm": "RSSI Tag Reporting toggle",
            "officialTerm": "Profile editor toggle vs numeric RSSI post-filter API",
            "product": "DataWedge",
            "edition": "DataWedge 15.0",
            "issueType": "UI vs API naming gap",
            "caseIds": ["ZF-45f9e198389d8613"],
        },
        {
            "devTerm": "Free-Form OCR in DataWedge 11.2",
            "officialTerm": "Free-Form Image Capture (11.2) vs Free-Form OCR (11.4)",
            "product": "DataWedge",
            "edition": "DataWedge 11.2 / 11.4",
            "issueType": "Feature name boundary",
            "caseIds": ["ZF-1abf2c254e87a197"],
        },
        {
            "devTerm": "Caller Signature returns serial number",
            "officialTerm": "Caller Signature credential vs build_serial query",
            "product": "OEMinfo",
            "edition": "OEMinfo 9.0.1.894",
            "issueType": "Credential vs data query",
            "caseIds": ["ZF-5197f094a8e9da62"],
        },
        {
            "devTerm": "RS6100 named scanner enum",
            "officialTerm": "ScannerInfo enumeration workflow (not a named enum)",
            "product": "EMDK",
            "edition": "EMDK for Android 11.0",
            "issueType": "Missing workflow link",
            "caseIds": ["ZF-9fe30e9f30f923e6"],
        },
        {
            "devTerm": "Notify API beep on handheld TC21",
            "officialTerm": "Bluetooth scanner Notify (DS3678/RS5100/RS6000/RS6100)",
            "product": "DataWedge",
            "edition": "DataWedge 15.0",
            "issueType": "Hardware scope mismatch",
            "caseIds": ["ZF-d19627eb162c4aee"],
        },
        {
            "devTerm": "profile update vs plugin reset",
            "officialTerm": "CONFIG_MODE vs RESET_CONFIG",
            "product": "DataWedge",
            "edition": "DataWedge 13.0",
            "issueType": "Update semantics confusion",
            "caseIds": ["ZF-152088f63120d0f2"],
        },
        {
            "devTerm": "useNativeFonts value 1",
            "officialTerm": "Device font engine (prose) vs FreeType font library (list)",
            "product": "Enterprise Browser",
            "edition": "EB 1.4–5.6 (10 editions)",
            "issueType": "Cross-edition contradiction",
            "caseIds": ["eb-font-matrix"],
        },
        {
            "devTerm": "remove Wi-Fi proxy for one network",
            "officialTerm": "Use Proxy (per-network) vs global proxy & MX query limit",
            "product": "StageNow",
            "edition": "StageNow 5.11",
            "issueType": "Scope ambiguity",
            "caseIds": ["ZF-f88b249a64e3860e"],
        },
        {
            "devTerm": "Get Active Profile receiver read",
            "officialTerm": "Broadcast intent vs Activity getIntent() (key and type agree)",
            "product": "DataWedge",
            "edition": "DataWedge 15.0",
            "issueType": "Sample intent source check",
            "caseIds": ["DW-LIVE-GETACTIVE"],
        },
        {
            "devTerm": "Locking SmartCradle removal event",
            "officialTerm": "Callback command status ≠ physical removal / power event",
            "product": "EMDK",
            "edition": "EMDK for Android 7.4",
            "issueType": "Event scope boundary",
            "caseIds": ["ZF-fe677d51f1b66bab"],
        },
        {
            "devTerm": "connect EB Database API to SQL Server",
            "officialTerm": "EB Database API is local SQLite only",
            "product": "Enterprise Browser",
            "edition": "EB 1.5",
            "issueType": "Local vs remote scope",
            "caseIds": ["NEW-5a0338928a"],
        },
        {
            "devTerm": "CheckXml failed/succeeded verdict",
            "officialTerm": "CheckXml XML response (check parameter/characteristic errors)",
            "product": "EMDK (Xamarin/MAUI)",
            "edition": "EMDK for Xamarin 2.1",
            "issueType": "Response semantics",
            "caseIds": ["NEW-34f54055d6"],
        },
        {
            "devTerm": "turn off USB power via USB Mgr",
            "officialTerm": "Host-peripheral communication block (power may remain on)",
            "product": "EMDK",
            "edition": "EMDK for Android 14.0",
            "issueType": "Control vs power boundary",
            "caseIds": ["BODY-04be2cdb9a"],
        },
    ]


def build_storylines() -> list[dict[str, Any]]:
    return [
        {
            "id": "writer-fix",
            "title": "From Question to Fix",
            "subtitle": "See how one wording conflict traces from a real developer question to a proposed diff.",
            "steps": [
                {"label": "Developer Question", "nodeId": "ZF-1307bb38010b04a6", "caption": "A developer asks how to upload logs from a Zebra device to a server with StageNow File Manager."},
                {"label": "Shared MX Page", "nodeId": "ZF-658907fdc73f4d4b", "caption": "The same Target URI rule also appears on the shared MX File Manager guide (verified live Dec 25)."},
                {"label": "Writer Pattern", "nodeId": "pattern:clarity", "caption": "Grouped under Wording conflicts (10 deep-reviewed cases), giving writers a reusable pre-release rule."},
                {"label": "Proposed Diff", "nodeId": "live-finding-1", "caption": "Target URI currently says 'source file'; the proposed edit clarifies 'remote destination URI'."},
                {"label": "Same Check Elsewhere", "nodeId": "live-finding-4", "caption": "Applying the exact same check catches the DataWedge Get Config key mismatch awaiting engineering confirmation."},
            ],
        },
        {
            "id": "template-multiplier",
            "title": "1 Fix → 50 Pages",
            "subtitle": "Repairing one shared template fixes 50 active Enterprise Browser pages at once.",
            "steps": [
                {"label": "Developer Issue", "nodeId": "ZF-b10b34b76b4276b9", "caption": "ButtonBar1 syntax shows uppercase ButtonBar1.method() while JavaScript requires lowercase buttonBar1."},
                {"label": "50 Live Pages", "nodeId": "live-finding-3", "caption": "All 50 generated module pages (buttonbar1 through buttonbar50) repeat the same casing error."},
                {"label": "Scope Pattern", "nodeId": "pattern:scope", "caption": "Shared templates carry small wording mistakes across every inherited release branch."},
                {"label": "10 EB Editions", "nodeId": "eb-font-matrix", "caption": "Similarly, useNativeFonts = 1 conflicts between prose and allowed values across 10 EB editions (1.4–5.6)."},
                {"label": "Archive Hygiene", "nodeId": "live-finding-9", "caption": "Pin active cross-product links and add lightweight archive banners to retired search-indexed pages."},
            ],
        },
        {
            "id": "answer-without-editing",
            "title": "Answer Without Editing",
            "subtitle": "When today's guide is already clear, send a cited reply instead of rewriting good docs.",
            "steps": [
                {"label": "Forum Question", "nodeId": "ZF-00924fd080651624", "caption": "A developer asks how to remove the default web link icon from Enterprise Home Screen User Mode."},
                {"label": "Guide Already Clear", "nodeId": "pattern:findability", "caption": "EHS 2.8 Advanced Settings (#linkremoval) already gives the complete XML steps in one place."},
                {"label": "Ask Before Guessing", "nodeId": "ZF-2197faef96fad785", "caption": "When device build or query logs are missing (OEMinfo Wi-Fi MAC), ask clarifying questions first."},
                {"label": "39 Draft Replies", "nodeId": "NEW-074b6c4b13", "caption": "Across our 225-thread audit, 39 developer questions already have direct, cited draft replies on TechDocs."},
                {"label": "Safe Hold", "nodeId": "NEW-343cc2bf88", "caption": "Device crashes and unverified runtime issues stay on Hold until logs arrive—zero guesswork."},
            ],
        },
        {
            "id": "blind-spot-audit",
            "title": "Wider 225-Thread Audit",
            "subtitle": "Expand beyond obvious keyword searches to see how patterns hold across 225 unique Zebra threads.",
            "steps": [
                {"label": "Deep Review (54)", "nodeId": "pattern:verification", "caption": "54 deep-reviewed forum threads establish the 4 recurring pre-release writer checks."},
                {"label": "Original-Docs Check", "nodeId": "NEW-0261a9941d", "caption": "Testing 50 additional fresh threads against unchanged TechDocs checks answerability before editing."},
                {"label": "Broad Coverage", "nodeId": "BODY-070d581b67", "caption": "107 additional threads broaden coverage across titles that hide product terms inside post bodies."},
                {"label": "Scoped Replies", "nodeId": "BODY-09bd0331c1", "caption": "20 of those broader threads can be answered immediately with direct TechDocs citations."},
                {"label": "Zero Double-Counting", "nodeId": "ZF-309748b7f64d03ca", "caption": "Overlapping threads across audit passes are cross-linked by URL so every Zebra thread counts once."},
            ],
        },
    ]


def build_systemic_patterns(live_browse: dict[str, Any], census: dict[str, Any]) -> list[dict[str, Any]]:
    mc = live_browse["liveMergeConflicts"]
    ctx = mc["htmlContextBreakdown157"]
    ctx_all = mc.get("htmlContextBreakdownAll180") or ctx
    oem115 = mc.get("oemconfigLinked115") or {"pages": 0, "rawMarkers": 0}
    api = live_browse["liveApiAndPrereqSweep"]
    ee = live_browse.get("ebAndEmdkLiveSweep") or {}
    seo = live_browse["seoAndCrawlGovernance"]
    pulse = live_browse["postOct26ForumPulse"]
    mat = census["productPatternMatrix"]
    n_in = mat["totalInScope"]
    ver_n = mat["columnTotals"]["verification"]
    scope_n = mat["columnTotals"]["scope"]
    find_n = mat["columnTotals"]["findability"]
    miss_n = mat["columnTotals"]["insufficient_info"]
    miss_pct = mat["columnPct"]["insufficient_info"]
    short_commit = mc["rootCauseCommit"][:8]
    eb_js_tot = ee.get("ebJsCasingMismatchesTotal", 70)
    eb_js_beyond = ee.get("ebJsCasingBeyondButtonBarCount", 20)
    eb_emdk_ba = (
        ee.get("ebApiBrokenAnchorPagesCount", 2)
        + ee.get("ebGuideBrokenAnchorPagesCount", 4)
        + ee.get("emdkBrokenAnchorPagesCount", 1)
    )
    rfid_404 = seo.get("dcsRfid404Count", 59)
    tot_404 = seo.get("totalUnique404sAcrossWave1Crawl", seo["live404UtilityNavRoutesCount"])
    return [
        {
            "id": "p1",
            "number": 1,
            "title": "Branch Collision & JS SyntaxError",
            "owner": "CI / Publishing",
            "severity": "P0",
            "headlineMetric": (
                f"{mc['affectedProductsCount']} portals · {mc['totalConflictPages']} exact /latest/ pages "
                f"({mc['totalRawMarkers']:,} markers) · {ctx_all['mxjsonScriptPages']}/{mc['totalConflictPages']} broken JS · {eb_js_tot} EB casing"
            ),
            "summary": (
                f"Two-era release-branch collision (2022–23 HEAD vs 2026 commit {short_commit}) across all "
                f"{mc['affectedProductsCount']} infected portals — now 100% crawled including full dcs/rfid "
                f"({mc.get('dcsRfidPagesChecked', 1176):,} URLs, 0 queued = 3p/13m), plus {oem115['pages']} linked "
                f"/oemconfig/11-5/* pages ({oem115['rawMarkers']} extra markers). Breaks {ctx_all['mxjsonScriptPages']}/{mc['totalConflictPages']} "
                f"({ctx_all['mxjsonSharePct']}%; {ctx['mxjsonScriptPages']}/157 core) inline var mxJSON <script> blocks "
                f"({ctx_all['mxjsonScriptMarkers']:,} markers, live JS SyntaxError), {ctx_all['tableConflictPages']} HTML tables "
                f"({ctx_all['tableConflictMarkers']} markers), {ctx_all['headConflictPages']} <head> sections "
                f"({ctx_all['headConflictMarkers']} markers), and {eb_js_tot} Enterprise Browser re2x JS casing templates "
                f"(50 ButtonBar1..50 + ButtonBarLayout + {eb_js_beyond - 1} other re2x modules)."
            ),
            "fix": "Resolve commit 02dae315 once, add an automated CI publish gate blocking conflict markers and invalid inline JS, and fix JS object casing across all 70 EB re2x templates.",
            "evidenceUrls": [
                "https://techdocs.zebra.com/stagenow/latest/csp/file/",
                "https://techdocs.zebra.com/emdk-for-xamarin/latest/mx/wifi/",
                "https://techdocs.zebra.com/oemconfig/latest/",
                "https://techdocs.zebra.com/enterprise-browser/latest/api/re2x/AudioCapture/",
            ],
        },
        {
            "id": "p2",
            "number": 2,
            "title": "API-Index-to-Sample Propagation Drift",
            "owner": "SDK / API",
            "severity": "P0",
            "headlineMetric": (
                f"0/{api['sendBroadcastOnlyPagesNoWarning']} DW15 ordered · {api['brokenExampleAnchorCount']}/{api['dataWedge15ApiPagesChecked']} #example · "
                f"{eb_js_tot} EB re2x casing · {eb_emdk_ba} EB/EMDK anchors"
            ),
            "summary": (
                f"Across all {api['dataWedge15ApiPagesChecked']} unique DataWedge 15.0 API URLs (not 42), the /api/ index warns Android 14 "
                f"delays sendBroadcast() and recommends sendOrderedBroadcast(), yet 0/{api['sendBroadcastOnlyPagesNoWarning']} code-bearing "
                f"individual pages carry that warning. {api['brokenExampleAnchorCount']}/{api['dataWedge15ApiPagesChecked']} (39.0%) link "
                f"href=\"#example\" instead of id=\"examplecode\"; 2 copy active-profile prose (getscannerstatus, setignoredisabledprofiles); "
                f"4 contradict return types; getconfig ships //TODO; importconfig omits Scoped Storage. Wave 1 EB/EMDK sweeps also caught "
                f"{eb_js_beyond} more re2x JS casing mismatches beyond ButtonBar1..50 and {eb_emdk_ba} EB/EMDK pages with broken internal #anchors."
            ),
            "fix": "Single-source API samples from runtime contracts, propagate Android 14+ advisories into every snippet, align JS object casing across all 70 EB re2x pages, and add a CI anchor validator.",
            "evidenceUrls": [
                "https://techdocs.zebra.com/datawedge/15-0/guide/api/",
                "https://techdocs.zebra.com/datawedge/15-0/guide/api/setconfig/",
                "https://techdocs.zebra.com/enterprise-browser/latest/api/Intent/",
            ],
        },
        {
            "id": "p3",
            "number": 3,
            "title": "Open-Loop Workflows",
            "owner": "Tech Writers",
            "severity": "P1",
            "headlineMetric": f"19/54 Core 54 · {ver_n}/{n_in} ({mat['columnPct']['verification']}%) screened MC SW",
            "summary": "Guides stop at sending an intent or saving a profile without showing one read-back check (RESULT_INFO, GET_CONFIG, or status screen) to confirm device state.",
            "fix": "Add one concrete verification step per task template and keep already-complete guides (e.g., DW 7.3 Scanner Input Plug-in) unchanged.",
            "evidenceUrls": [
                "https://techdocs.zebra.com/datawedge/15-0/guide/api/notify/#resultcodes",
                "https://techdocs.zebra.com/datawedge/7-3/guide/api/scannerinputplugin/",
            ],
        },
        {
            "id": "p4",
            "number": 4,
            "title": "Rolling /latest/ & Lifecycle Drift",
            "owner": "Release Ops",
            "severity": "P1",
            "headlineMetric": f"14/54 Core 54 · {scope_n}/{n_in} ({mat['columnPct']['scope']}%) · EB→DW 5.6 (404) · EMDK→7.3/11.0/13.0",
            "summary": (
                "Rolling /latest/ pointers split across release eras: OEMConfig /latest/ (11.5 vs 11.9, linking 5 infected /11-5/* pages) vs /about/ (15.4); "
                "EMDK-MAUI /latest/ (9.0, ©2024) vs /guide/about/ (11.2, ©2026); MX /overview/ (16.0) vs /compatibility/ (15.4, /mx/16-0/ 404); "
                "EB latest /featuredemo/ & /guide/datawedge/ link to 2016 /datawedge/5-6/ URLs that return HTTP 404; EMDK-Android /latest/ links to HTTP 404 /7-3/guide/about/, "
                "10 /13-0/* URLs, and 66 /11-0/ sample links; tutBasicScanningAPI still links /6-10/api and instructs jcenter()."
            ),
            "fix": "Enforce atomic /latest/ flips, pin cross-product links to live supported editions, remove HTTP 404 DW 5.6 / EMDK 7.3 links, and retire JCenter body prose.",
            "evidenceUrls": [
                "https://techdocs.zebra.com/oemconfig/latest/about/",
                "https://techdocs.zebra.com/enterprise-browser/latest/guide/featuredemo/",
                "https://techdocs.zebra.com/emdk-for-android/15-2/tutorial/tutBasicScanningAPI/",
            ],
        },
        {
            "id": "p5",
            "number": 5,
            "title": "Multi-Tool Prerequisite Splits",
            "owner": "Workflow UX",
            "severity": "P1",
            "headlineMetric": f"11/54 Core 54 · {find_n}/{n_in} ({mat['columnPct']['findability']}%) · Win7 / Yosemite / AS 2.2 / jcenter()",
            "summary": (
                "Setup steps scatter across StageNow, MX, EMDK, and DataWedge with missing same-version links; "
                "EMDK-MAUI 11.2 /guide/nuget/ still lists Windows 7 and VS 2017/2019, while EMDK-Android /latest/guide/setup/ "
                "still lists Windows 7, macOS 10.10.5 Yosemite, and Android Studio 2.2 (with broken #installemdkplugin)."
            ),
            "fix": "Place a one-line 'Before running this code' prerequisite link next to copy-paste snippets and prune EOL OS/IDE/repository lists.",
            "evidenceUrls": [
                "https://techdocs.zebra.com/emdk-for-xamarin/11-2/guide/nuget/",
                "https://techdocs.zebra.com/emdk-for-android/latest/guide/setup/",
            ],
        },
        {
            "id": "p6",
            "number": 6,
            "title": "Unstructured Intake & Queue Decay",
            "owner": "Support Ops",
            "severity": "P1",
            "headlineMetric": f"{miss_n}/{n_in} ({miss_pct:.1f}%) omit OS/device/SDK · {pulse['zeroReplyTopThreads']}/6 newest 0 replies*",
            "summary": (
                f"Across {n_in} screened Mobile Computing threads, {miss_n} ({miss_pct:.1f}%) omit device, OS, or SDK versions. "
                f"*Interactive-session forum snapshot (Dec 26) recorded {pulse['newThreadsAllProducts']} post-Oct-26 threads "
                f"({pulse['zeroReplyTopThreads']}/6 newest at 0 replies; automated fetch blocked by Akamai EdgeSuite 403)."
            ),
            "fix": "Add structured device/Android/SDK intake fields to the forum form and pilot version-checked cited replies (39 curated + 14 Pass-2 AI-Screened).",
            "evidenceUrls": [
                "https://developer.zebra.com/latest-discussions",
            ],
        },
        {
            "id": "p7",
            "number": 7,
            "title": "Search, Crawl & Portal-Index Governance",
            "owner": "Web / SEO",
            "severity": "P2",
            "headlineMetric": f"sitemap {seo['sitemapXmlPortalsCovered']}/{seo['topLevelPortalsTotal']} portals · {tot_404} live 404s ({rfid_404} dcs/rfid) · staging robots.txt",
            "summary": (
                f"robots.txt declares Sitemap: {seo['robotsTxtSitemap']} (staging host via {seo['robotsTxtGenerator']}); "
                f"sitemap.xml covers {seo['sitemapXmlPortalsCovered']}/{seo['topLevelPortalsTotal']} portals ({seo['sitemapXmlTotalUrls']:,} URLs) "
                f"while indexing /test.html ('{seo['testHtmlIndexed']['typo']}'); /lifeguard/ renders <title> '{seo['lifeguardWrongTitle']['title']}'; "
                f"/zebradna/ carries wrong <meta title>; iOS RFID page renders 'RFID SDK Manual for Android'; /news/ is frozen at ©{seo['newsFrozenCopyright']}; "
                f"{tot_404} unique live 404 routes ({rfid_404} in completed dcs/rfid + {seo['live404UtilityNavRoutesCount']} highlighted utility/nav 404s)."
            ),
            "fix": "Generate robots.txt and sitemap.xml in CI from deployed routes, block staging hosts, validate unique <title> tags, and enforce zero internal 404s.",
            "evidenceUrls": [
                "https://techdocs.zebra.com/robots.txt",
                "https://techdocs.zebra.com/sitemap.xml",
                "https://techdocs.zebra.com/lifeguard/",
            ],
        },
    ]


def check_no_dev_tokens(serialized: str, label: str) -> None:
    low = serialized.lower()
    for tok in FORBIDDEN_DEV_TOKENS:
        if tok in low:
            raise AssertionError(f"Forbidden dev token '{tok}' leaked into {label}")
    if "\ufffd" in serialized:
        raise AssertionError(f"Replacement character U+FFFD leaked into {label}")
    if "omitted ?" in low:
        raise AssertionError(f"Mojibake 'omitted ?' leaked into {label}")
    if re.search(r"[\u3400-\u9fff]", serialized):
        raise AssertionError(f"CJK character leaked into {label}")
    if "\r\n" in serialized:
        raise AssertionError(f"CRLF newline leaked into {label}")


def write_utf8_lf(path: pathlib.Path, data: Any, *, indent: int | None = None) -> int:
    text = json.dumps(data, ensure_ascii=False, indent=indent, separators=(",", ":") if indent is None else None) + "\n"
    check_no_dev_tokens(text, path.name)
    encoded = text.encode("utf-8")
    with path.open("wb") as fh:
        fh.write(encoded)
    return len(encoded)


def main() -> None:
    # Load authoritative inputs.
    table_data = json.loads((DR_ROOT / "table-data.json").read_text(encoding="utf-8"))
    zpc_rows = read_csv(ARCHIVE_DOCS / "zebra-public-cases.csv")
    pattern_index = json.loads((ARCHIVE_DOCS / "pattern-index.json").read_text(encoding="utf-8"))
    evidence_sources = json.loads((ARCHIVE_DOCS / "evidence-sources.json").read_text(encoding="utf-8"))
    csc_rows = read_csv(ARCHIVE_DOCS / "case-source-check.csv")
    pilot_rows = read_csv(ARCHIVE_DOCS / "original-docs-pilot.csv")
    title_rows = read_csv(ARCHIVE_DOCS / "title-coverage-audit.csv")
    targeted_rows = read_csv(ARCHIVE_DOCS / "targeted-eb-ehs.csv")
    font_rows = read_csv(ARCHIVE_DOCS / "font-edition-check.csv")
    emc_audit = json.loads(HARNESS_AUDIT_PATH.read_text(encoding="utf-8"))
    live_check_25 = json.loads(LIVE_CHECK_20261225_PATH.read_text(encoding="utf-8")) if LIVE_CHECK_20261225_PATH.exists() else None
    live_browse = json.loads(LIVE_BROWSE_PATH.read_text(encoding="utf-8"))
    census_summary = json.loads(CENSUS_SUMMARY_PATH.read_text(encoding="utf-8"))

    # Parse 9 live findings from index.html, or reuse existing corpus-v2.json when portal-v2 renders dynamically.
    index_html = (DR_ROOT / "index.html").read_text(encoding="utf-8")
    lf_parser = LiveFindingsParser()
    lf_parser.feed(index_html)
    fallback_live_items: list[dict[str, Any]] = []
    if len(lf_parser.items) != 9:
        if OUT_CORPUS.exists():
            prev_corpus = json.loads(OUT_CORPUS.read_text(encoding="utf-8"))
            prev_lf = prev_corpus.get("liveFindings") or []
            if len(prev_lf) == 9:
                fallback_live_items = [
                    {
                        "badge": x["badge"],
                        "title": x["title"],
                        "links": x["links"],
                        "paragraphs": [x["observed"], x["recommendedAction"]],
                    }
                    for x in prev_lf
                ]
        if len(fallback_live_items) != 9:
            raise RuntimeError(f"Expected 9 live findings in index.html or existing corpus-v2.json, got {len(lf_parser.items)}")
    parsed_live_items = lf_parser.items if len(lf_parser.items) == 9 else fallback_live_items

    # Lookup tables for Layer A enrichment.
    zpc_by_id = {r["Case ID"].strip(): r for r in zpc_rows}
    pattern_by_case: dict[str, str] = {}
    for pkey, pval in pattern_index["patterns"].items():
        for cid in pval["case_ids"]:
            pattern_by_case[cid] = pkey

    csc_by_case: dict[str, dict[str, dict[str, str]]] = collections.defaultdict(dict)
    for r in csc_rows:
        csc_by_case[r["Case ID"].strip()][r["Source type"].strip()] = r

    vocab_glossary = build_vocab_glossary()
    vocab_by_case: dict[str, list[str]] = collections.defaultdict(list)
    for entry in vocab_glossary:
        for cid in entry["caseIds"]:
            vocab_by_case[cid].append(entry["devTerm"])

    cases: list[dict[str, Any]] = []
    seen_url_to_idx: dict[str, int] = {}

    # ------------------------------------------------------------------
    # Layer A: core54 + separated historicalSO (3 Stack Overflow refs)
    # ------------------------------------------------------------------
    fields = table_data["fields"]
    idx_map = {name: i for i, name in enumerate(fields)}
    core_count = 0
    hist_count = 0

    for row in table_data["rows"]:
        cid = row[idx_map["Case ID"]].strip()
        source_type = row[idx_map["Source type"]].strip()
        forum_url = row[idx_map["Source URL"]].strip()
        docs_url = row[idx_map["Target TechDocs Page / Section"]].strip()
        rev_url = row[idx_map["Revision URL"]].strip()
        if rev_url.startswith("https://zebra-techdocs-practicum.vercel.app"):
            rev_url = rev_url.replace("https://zebra-techdocs-practicum.vercel.app", "")
        feature_comp = row[idx_map["Feature / Component"]].strip()
        finding = row[idx_map["Documentation Finding"]].strip()
        evidence = row[idx_map["Evidence & Missing Content"]].strip()
        action = row[idx_map["Recommended TechDocs Action"]].strip()
        question = row[idx_map["Question"]].strip()
        raw_ed = row[idx_map["Documentation version"]].strip()

        is_hist = "Historical" in source_type or "developer.zebra.com" not in forum_url
        if is_hist:
            hist_count += 1
            cases.append({
                "id": cid,
                "cohort": "historicalSO",
                "title": clean_core_title(feature_comp, forum_url, question),
                "product": canonical_product(feature_comp),
                "edition": infer_edition(docs_url, raw_ed, feature_comp),
                "patternKey": None,
                "outcome": "historical",
                "priority": False,
                "plainCause": clip(evidence, 220),
                "suggestedAction": clip(action, 200),
                "questionSummary": clip(question, 220),
                "forumUrl": forum_url,
                "docsUrl": docs_url,
                "revisionUrl": rev_url or None,
                "linkHealth": {
                    "docsHttp": None,
                    "anchorStatus": "not_checked",
                    "forumHttp": None,
                    "archiveFallback": False,
                    "checkedDate": None,
                },
                "screenshots": None,
                "deviceValidation": "NOT_RUN",
                "vocabTerms": vocab_by_case.get(cid, []),
                "replyDraft": None,
                "replyMeta": None,
                "redactedNoUrl": False,
                "harnessCrossRef": [],
                "alsoInCohort": [],
            })
            continue

        zpc = zpc_by_id[cid]
        disp_raw = zpc["Disposition"].strip()
        outcome = CORE_DISPOSITION_MAP[disp_raw]
        pkey = pattern_by_case[cid]
        core_docs_url = zpc["Official TechDocs URL"].strip() or docs_url
        core_ed_raw = zpc["TechDocs edition"].strip() or raw_ed
        edition = infer_edition(core_docs_url, core_ed_raw, feature_comp)

        d_chk = csc_by_case[cid].get("docs", {})
        f_chk = csc_by_case[cid].get("forum", {})
        docs_http = int(d_chk["HTTP status"]) if (d_chk.get("HTTP status") or "").isdigit() else None
        forum_http = int(f_chk["HTTP status"]) if (f_chk.get("HTTP status") or "").isdigit() else None
        anc_raw = (d_chk.get("Section anchor") or "").strip().lower()
        anchor_status = {
            "found": "found",
            "not found": "not_found",
            "not requested": "not_requested",
        }.get(anc_raw, "not_checked")

        link_health = {
            "docsHttp": docs_http,
            "anchorStatus": anchor_status,
            "forumHttp": forum_http,
            "archiveFallback": bool(forum_http == 403 or docs_http == 404 or docs_http is None),
            "checkedDate": LINK_CHECK_DATE,
        }

        ev = evidence_sources[cid]
        screenshots = {
            "forum": f"{ARCHIVE_BASE_URL}/{ev['forum']['asset']}",
            "docs": f"{ARCHIVE_BASE_URL}/{ev['docs']['asset']}",
            "forumReading": f"{ARCHIVE_BASE_URL}/{ev['forum']['reading_view']['asset']}",
            "docsReading": f"{ARCHIVE_BASE_URL}/{ev['docs']['reading_view']['asset']}",
            "forumHighlighted": bool(ev["forum"]["reading_view"]["highlighted"]),
            "docsHighlighted": bool(ev["docs"]["reading_view"]["highlighted"]),
        }

        title = clean_core_title(feature_comp, forum_url, question)
        # replyDraft/replyMeta are regenerated after the Dec 25 live merge below.
        is_reply_candidate = outcome == "keep_guide"

        rec = {
            "id": cid,
            "cohort": "core54",
            "title": title,
            "product": canonical_product(feature_comp),
            "edition": edition,
            "patternKey": pkey,
            "outcome": outcome,
            "priority": cid in PRIORITY_IDS,
            "plainCause": POLISHED_PLAIN_CAUSE.get(cid, clip(evidence or finding, 220)),
            "suggestedAction": clip(action, 200),
            "questionSummary": clip(question, 210),
            "forumUrl": forum_url,
            "docsUrl": core_docs_url,
            "revisionUrl": rev_url or None,
            "linkHealth": link_health,
            "screenshots": screenshots,
            "deviceValidation": "NOT_RUN",
            "vocabTerms": vocab_by_case.get(cid, []),
            "replyDraft": None,
            "replyMeta": None,
            "_replyRaw": (
                {"rawEdition": core_ed_raw, "supportText": evidence or finding, "nextText": action}
                if is_reply_candidate
                else None
            ),
            "redactedNoUrl": False,
            "harnessCrossRef": [],
            "alsoInCohort": [],
        }
        seen_url_to_idx[norm_url(forum_url)] = len(cases)
        cases.append(rec)
        core_count += 1

    # ------------------------------------------------------------------
    # Layer B: pilot50 (50 net-new unique Zebra URLs)
    # ------------------------------------------------------------------
    pilot_added = 0
    for r in pilot_rows:
        cid = r["Case ID"].strip()
        furl = r["Public opening post"].strip()
        nf = norm_url(furl)
        if nf in seen_url_to_idx:
            cases[seen_url_to_idx[nf]]["alsoInCohort"].append("pilot50")
            continue
        durl = r["Official guide checked"].strip()
        dec = PILOT_DECISION_MAP[r["Existing-doc decision"].strip()]
        sig = r["Review signal"].strip()
        support = r["What the guide supports"].strip()
        nxt = r["What to do next"].strip()
        prod = canonical_product(r["Product title group"])
        ed = infer_edition(durl, "", f"{sig} {support}")
        title = polish_forum_title(short_title_from_slug(furl, f"{prod}: {sig}" if sig and sig != "None" else prod, support))
        lh = {
            "docsHttp": None,
            "anchorStatus": "not_checked",
            "forumHttp": None,
            "archiveFallback": True,
            "checkedDate": None,
        }
        seen_url_to_idx[nf] = len(cases)
        cases.append({
            "id": cid,
            "cohort": "pilot50",
            "title": title,
            "product": prod,
            "edition": ed,
            "patternKey": None,
            "outcome": dec,
            "priority": False,
            "plainCause": clip(support, 220),
            "suggestedAction": clip(nxt, 200),
            "questionSummary": clip(f"{prod} · {r['Sample']} sample · Signal: {sig}", 180),
            "forumUrl": furl,
            "docsUrl": durl or None,
            "revisionUrl": None,
            "linkHealth": lh,
            "screenshots": None,
            "deviceValidation": "NOT_RUN",
            "vocabTerms": vocab_by_case.get(cid, []),
            "replyDraft": None,
            "replyMeta": None,
            "_replyRaw": (
                {"rawEdition": sig, "supportText": support, "nextText": nxt}
                if dec == "direct_scoped"
                else None
            ),
            "redactedNoUrl": False,
            "harnessCrossRef": [],
            "alsoInCohort": [],
        })
        pilot_added += 1

    # ------------------------------------------------------------------
    # Layer C: title107 (110 rows -> 107 unique URLs + 3 redacted no-URL)
    # ------------------------------------------------------------------
    title_url_added = 0
    title_redacted_added = 0
    for r in title_rows:
        cid = r["Case ID"].strip()
        furl = r["Forum URL"].strip()
        nf = norm_url(furl)
        redacted = not bool(nf)
        if not redacted and nf in seen_url_to_idx:
            cases[seen_url_to_idx[nf]]["alsoInCohort"].append("title107")
            continue
        durl = r["Official guide checked"].strip()
        dec = TITLE_DECISION_MAP[r["Eligibility or reply decision"].strip()]
        sig = r["Review signal"].strip()
        support = r["What the guide supports"].strip()
        nxt = r["Next action"].strip()
        prod = canonical_product(r["Product named in opening post"])
        ed = infer_edition(durl, "", f"{sig} {support}")
        title = polish_forum_title(short_title_from_slug(furl, f"{prod}: {sig}" if sig else prod, support))
        lh = {
            "docsHttp": None,
            "anchorStatus": "not_checked",
            "forumHttp": None,
            "archiveFallback": True,
            "checkedDate": None,
        }
        rec = {
            "id": cid,
            "cohort": "title107",
            "title": title,
            "product": prod,
            "edition": ed,
            "patternKey": None,
            "outcome": dec,
            "priority": False,
            "plainCause": clip(support, 220),
            "suggestedAction": clip(nxt, 200),
            "questionSummary": clip(sig or support, 180),
            "forumUrl": furl or None,
            "docsUrl": durl or None,
            "revisionUrl": None,
            "linkHealth": lh,
            "screenshots": None,
            "deviceValidation": "NOT_RUN",
            "vocabTerms": vocab_by_case.get(cid, []),
            "replyDraft": None,
            "replyMeta": None,
            "_replyRaw": (
                {"rawEdition": sig, "supportText": support, "nextText": nxt}
                if dec == "direct_scoped"
                else None
            ),
            "redactedNoUrl": redacted,
            "harnessCrossRef": [],
            "alsoInCohort": [],
        }
        if not redacted:
            seen_url_to_idx[nf] = len(cases)
            title_url_added += 1
        else:
            title_redacted_added += 1
        cases.append(rec)

    # ------------------------------------------------------------------
    # Layer D: targeted7 (10 rows -> 7 net-new, 3 overlap w/ Layer C)
    # ------------------------------------------------------------------
    targeted_added = 0
    targeted_overlaps: list[dict[str, str]] = []
    for r in targeted_rows:
        cid = r["Case ID"].strip()
        furl = r["Forum source"].strip()
        nf = norm_url(furl)
        if nf in seen_url_to_idx:
            existing = cases[seen_url_to_idx[nf]]
            if "targeted7" not in existing["alsoInCohort"]:
                existing["alsoInCohort"].append("targeted7")
            if r["Question"].strip() and existing["title"].startswith(("Enterprise Browser:", "EHS:", "Forum ")):
                existing["title"] = clip(r["Question"].strip(), 84)
            targeted_overlaps.append({"targetedId": cid, "canonicalId": existing["id"], "forumUrl": furl})
            continue
        durl = r["TechDocs source"].strip()
        dec = TARGETED_DECISION_MAP[r["Decision"].strip()]
        q = r["Question"].strip()
        support = r["What unchanged docs support"].strip()
        nxt = r["What to check next"].strip()
        prod = canonical_product(r["Product mentions"])
        ed = infer_edition(durl, "", f"{q} {support}")
        lh = {
            "docsHttp": None,
            "anchorStatus": "not_checked",
            "forumHttp": None,
            "archiveFallback": True,
            "checkedDate": None,
        }
        seen_url_to_idx[nf] = len(cases)
        cases.append({
            "id": cid,
            "cohort": "targeted7",
            "title": clip(q, 84),
            "product": prod,
            "edition": ed,
            "patternKey": None,
            "outcome": dec,
            "priority": False,
            "plainCause": clip(support, 220),
            "suggestedAction": clip(nxt, 200),
            "questionSummary": clip(q, 190),
            "forumUrl": furl,
            "docsUrl": durl or None,
            "revisionUrl": None,
            "linkHealth": lh,
            "screenshots": None,
            "deviceValidation": "NOT_RUN",
            "vocabTerms": vocab_by_case.get(cid, []),
            "replyDraft": None,
            "replyMeta": None,
            "redactedNoUrl": False,
            "harnessCrossRef": [],
            "alsoInCohort": [],
        })
        targeted_added += 1

    # ------------------------------------------------------------------
    # Layer E: harness9 (9 audited rows -> 7 net-new, 2 overlap w/ A & B)
    # ------------------------------------------------------------------
    analyst_out = emc_audit.get("stages", {}).get("ANALYST", {}).get("outputs", {})
    harness_added = 0
    harness_overlaps: list[dict[str, str]] = []
    for c in emc_audit["caseLedger"]:
        cid = c["id"].strip()
        furl = c["forum_url"].strip()
        nf = norm_url(furl)
        ao = analyst_out.get(cid, {})
        primary_theme = (ao.get("primaryTheme") or c.get("primaryTheme") or "").strip()
        outcome = "no_change" if "NO_DOCUMENTATION_CHANGE" in primary_theme else "unresolved"
        if nf in seen_url_to_idx:
            existing = cases[seen_url_to_idx[nf]]
            if "harness9" not in existing["alsoInCohort"]:
                existing["alsoInCohort"].append("harness9")
            existing["harnessCrossRef"].append(cid)
            harness_overlaps.append({
                "harnessId": cid,
                "canonicalId": existing["id"],
                "canonicalCohort": existing["cohort"],
                "forumUrl": furl,
            })
            continue
        docs_url = ""
        ev_list = c.get("evidence") or []
        if ev_list and isinstance(ev_list[0], dict):
            docs_url = (ev_list[0].get("url") or "").strip()
        prod = canonical_product(c.get("reportedProduct") or c.get("title") or "")
        ed = infer_edition(docs_url, c.get("edition") or "", c.get("title") or "")
        cautious = clean_ws(ao.get("cautiousAnswer") or "")
        missing = clean_ws(ao.get("missingContext") or "")
        title = clip(c.get("title") or short_title_from_slug(furl, ""), 84)
        q_raw = clean_ws((c.get("question") or "").replace("[SIGNATURE OMITTED]", ""))
        seen_url_to_idx[nf] = len(cases)
        cases.append({
            "id": cid,
            "cohort": "harness9",
            "title": title,
            "product": prod,
            "edition": ed,
            "patternKey": None,
            "outcome": outcome,
            "priority": False,
            "plainCause": clip(cautious or missing or "Unresolved in Dec 7 multi-agent audit run.", 220),
            "suggestedAction": clip(missing or "Collect exact runtime logs/edition before drafting doc changes.", 200),
            "questionSummary": clip(q_raw, 190),
            "forumUrl": furl,
            "docsUrl": docs_url or None,
            "revisionUrl": None,
            "linkHealth": {
                "docsHttp": None,
                "anchorStatus": "not_checked",
                "forumHttp": None,
                "archiveFallback": True,
                "checkedDate": "2026-12-07",
            },
            "screenshots": None,
            "deviceValidation": "NOT_RUN",
            "vocabTerms": vocab_by_case.get(cid, []),
            "replyDraft": None,
            "replyMeta": None,
            "redactedNoUrl": False,
            "harnessCrossRef": [cid],
            "alsoInCohort": [],
        })
        harness_added += 1

    # Sanity-assert exact counts (reply candidates counted after Dec 25 merge below).
    unique_zebra_urls = len({norm_url(c["forumUrl"]) for c in cases if c["cohort"] != "historicalSO" and c["forumUrl"]})
    assert core_count == 54, f"core54 expected 54, got {core_count}"
    assert hist_count == 3, f"historicalSO expected 3, got {hist_count}"
    assert pilot_added == 50, f"pilot50 expected 50, got {pilot_added}"
    assert title_url_added == 107, f"title107 URL rows expected 107, got {title_url_added}"
    assert title_redacted_added == 3, f"title107 redacted rows expected 3, got {title_redacted_added}"
    assert targeted_added == 7, f"targeted7 net-new expected 7, got {targeted_added}"
    assert harness_added == 7, f"harness9 net-new expected 7, got {harness_added}"
    assert len(harness_overlaps) == 2, f"harness9 overlaps expected 2, got {len(harness_overlaps)}"
    assert unique_zebra_urls == 225, f"unique zebra URLs expected 225, got {unique_zebra_urls}"

    # Build 4 pattern cards with live disposition counts.
    patterns: list[dict[str, Any]] = []
    for pkey in ("verification", "scope", "findability", "clarity"):
        p_raw = pattern_index["patterns"][pkey]
        p_meta = PATTERN_META[pkey]
        p_cases = [c for c in cases if c["cohort"] == "core54" and c["patternKey"] == pkey]
        counts = collections.Counter(c["outcome"] for c in p_cases)
        patterns.append({
            "key": pkey,
            "name": p_raw["name"],
            "shortName": p_meta["shortName"],
            "definition": p_raw["definition"],
            "colorToken": p_meta["colorToken"],
            "colorHex": p_meta["colorHex"],
            "softBg": p_meta["softBg"],
            "total": len(p_cases),
            "outcomes": {
                "candidate_edit": counts["candidate_edit"],
                "keep_guide": counts["keep_guide"],
                "needs_evidence": counts["needs_evidence"],
                "draft_note_fix": counts["draft_note_fix"],
            },
            "writerCheck": p_meta["writerCheck"],
            "leaveAloneExample": p_meta["leaveAloneExample"],
            "cmsChecklist": p_meta["cmsChecklist"],
            "caseIds": list(p_raw["case_ids"]),
        })

    # Merge live Dec 25, 2026 verification onto probed cases, liveFindings, and ebFontMatrix.
    live_case_map: dict[str, dict[str, Any]] = {}
    live_finding_map: dict[str, dict[str, Any]] = {}
    live_font_map: dict[str, dict[str, Any]] = {}
    if live_check_25:
        for grp in ("uncheckedDec11", "broken404Dec11", "brokenAnchorsDec11", "samplePilot50Title107"):
            for entry in live_check_25.get(grp, []):
                live_case_map[entry["id"]] = entry
        for entry in live_check_25.get("liveFindings", []):
            live_finding_map[entry["id"]] = entry
        for entry in live_check_25.get("ebFontMatrix", []):
            live_font_map[str(entry.get("edition"))] = entry

    for c in cases:
        c["productFamily"] = normalize_product_family(c.get("product", ""))
        lc = live_case_map.get(c["id"])
        if lc:
            c["liveCheckedAt"] = live_check_25["checkedDate"]
            c["liveState20261225"] = lc.get("liveState")
            c["liveHttp20261225"] = lc.get("httpStatus")
            c["liveAnchorFound20261225"] = (lc.get("anchor") or {}).get("found")
            c["liveArchiveRedirectTarget20261225"] = lc.get("archiveRedirectTarget")
            c["liveIsArchiveStub20261225"] = bool(lc.get("isArchiveStub"))
            if lc.get("successorProbes"):
                c["liveSuccessorUrls20261225"] = [
                    sp["url"] for sp in lc["successorProbes"] if sp.get("httpStatus") == 200 and not sp.get("isArchiveStub")
                ]

    # Build clean copy-pasteable replyDraft + separate replyMeta AFTER the Dec 25 live merge.
    for c in cases:
        raw_reply = c.pop("_replyRaw", None)
        if not raw_reply:
            continue
        draft, meta = build_reply_draft(
            title=c["title"],
            edition=c["edition"],
            raw_edition=raw_reply["rawEdition"],
            docs_url=c.get("docsUrl") or "",
            support_text=raw_reply["supportText"],
            next_text=raw_reply["nextText"],
            link_health=c["linkHealth"],
            live_state_25=c.get("liveState20261225"),
            live_http_25=c.get("liveHttp20261225"),
            live_anchor_found_25=c.get("liveAnchorFound20261225"),
            live_archive_target_25=c.get("liveArchiveRedirectTarget20261225"),
            live_checked_at=c.get("liveCheckedAt"),
        )
        c["replyDraft"] = draft
        c["replyMeta"] = meta

    reply_candidates = [c for c in cases if c["replyDraft"]]
    assert len(reply_candidates) == 39, f"reply candidates expected 39, got {len(reply_candidates)}"
    for rc in reply_candidates:
        for banned in ("Dec 11", "HTTP 403", "Suggested next check", "archived report", "Review note", "(Draft reply"):
            assert banned.lower() not in rc["replyDraft"].lower(), (
                f"Internal audit phrase '{banned}' leaked into replyDraft for {rc['id']}"
            )

    # Build 9 liveFindings.
    live_findings: list[dict[str, Any]] = []
    for idx, raw_item in enumerate(parsed_live_items, start=1):
        meta = LIVE_FINDING_DIFFS[idx]
        paras = raw_item["paragraphs"]
        observed = paras[0].replace("What the live pages say today:", "").replace("What the live page says today:", "").replace("What the live pages show today:", "").strip() if paras else ""
        rec_action = paras[1].replace("Recommended action:", "").strip() if len(paras) > 1 else ""
        lf_live = live_finding_map.get(meta["id"], {})
        live_findings.append({
            "number": idx,
            "id": meta["id"],
            "badge": raw_item["badge"],
            "title": raw_item["title"],
            "product": meta["product"],
            "editions": meta["editions"],
            "patternKey": meta["patternKey"],
            "affectedCount": meta["affectedCount"],
            "engConfirmNeeded": meta["engConfirmNeeded"],
            "observed": observed,
            "recommendedAction": rec_action,
            "links": raw_item["links"],
            "previewUrl": meta["previewUrl"],
            "relatedCaseIds": meta["relatedCaseIds"],
            "diff": meta["diff"],
            "liveCheckedAt": live_check_25["checkedDate"] if lf_live else None,
            "liveFindingStatus": lf_live.get("liveFindingStatus") if lf_live else None,
        })

    # Build 10-edition EB font matrix.
    eb_font_matrix = []
    for r in font_rows:
        ed = r["Enterprise Browser edition"].strip()
        ef_live = live_font_map.get(ed, {})
        eb_font_matrix.append({
            "edition": ed,
            "docsUrl": r["Versioned Zebra TechDocs"].strip(),
            "scope": r["Documented scope"].strip(),
            "descriptionValue1": r["Value 1 in description"].strip(),
            "allowedListValue1": r["Value 1 in allowed-values list"].strip(),
            "status": r["Status"].strip(),
            "liveCheckedAt": live_check_25["checkedDate"] if ef_live else None,
            "liveState20261225": ef_live.get("liveState") if ef_live else None,
            "fontConflictStatus": ef_live.get("fontConflictStatus") if ef_live else None,
            "archiveRedirectTarget": ef_live.get("archiveRedirectTarget") if ef_live else None,
        })

    # Exact Dec 11 link-health summary across core54.
    core_cases = [c for c in cases if c["cohort"] == "core54"]
    broken_404 = [
        {"id": c["id"], "title": c["title"], "docsUrl": c["docsUrl"]}
        for c in core_cases
        if c["linkHealth"]["docsHttp"] == 404
    ]
    broken_anchors = [
        {"id": c["id"], "title": c["title"], "docsUrl": c["docsUrl"]}
        for c in core_cases
        if c["linkHealth"]["anchorStatus"] == "not_found"
    ]
    unchecked_dec11 = [
        {"id": c["id"], "title": c["title"], "docsUrl": c["docsUrl"]}
        for c in core_cases
        if c["linkHealth"]["docsHttp"] is None
    ]

    link_health_summary = {
        "docsHttp200": sum(1 for c in core_cases if c["linkHealth"]["docsHttp"] == 200),
        "docsHttp404": len(broken_404),
        "docsUnchecked": len(unchecked_dec11),
        "docsAnchorFound": sum(1 for c in core_cases if c["linkHealth"]["anchorStatus"] == "found"),
        "docsAnchorNotFound": len(broken_anchors),
        "docsAnchorNotRequested": sum(1 for c in core_cases if c["linkHealth"]["anchorStatus"] == "not_requested"),
        "docsAnchorBlank": sum(1 for c in core_cases if c["linkHealth"]["anchorStatus"] == "not_checked"),
        "forumHttp403": sum(1 for c in core_cases if c["linkHealth"]["forumHttp"] == 403),
        "forumUnchecked": sum(1 for c in core_cases if c["linkHealth"]["forumHttp"] is None),
        "docsScreenshotsHighlighted": sum(1 for c in core_cases if c["screenshots"]["docsHighlighted"]),
        "forumScreenshotsHighlighted": sum(1 for c in core_cases if c["screenshots"]["forumHighlighted"]),
    }

    systemic_patterns = build_systemic_patterns(live_browse, census_summary)
    live_findings_breakdown = {
        "total": len(live_findings),
        "dataWedgeRuntimeApiChecks": 5,
        "templateAndWorkflowChecks": 3,
        "crossLinkAndBannerChecks": 1,
        "note": "5 of 9 liveFindings (#4–#8) are DataWedge runtime API checks; separate from the 41 unique DW 15.0 API URLs swept on Dec 27.",
    }

    corpus = {
        "schema": "zebra-techdocs-corpus/v2",
        "generatedDateUtc": GENERATED_DATE_UTC,
        "generatedDateLocal": GENERATED_DATE_CST,
        "snapshotDate": SNAPSHOT_DATE,
        "linkCheckDate": LINK_CHECK_DATE,
        "liveDeepAuditDate": LIVE_DEEP_AUDIT_DATE,
        "extensionVersion": EXTENSION_VERSION,
        "extensionChecks": EXTENSION_CHECKS,
        "cwsItemId": CWS_ITEM_ID,
        "cwsStatus": CWS_STATUS,
        "archiveBaseUrl": ARCHIVE_BASE_URL,
        "totals": {
            "uniqueZebraUrls": unique_zebra_urls,
            "redactedNoUrlRows": title_redacted_added,
            "historicalSO": hist_count,
            "totalDistinctCases": len(cases),
            "replyCandidates": len(reply_candidates),
            "aiReplyDraftsCount": census_summary["passStats"]["cleanAiReplyDrafts"],
            "aiReplyDraftsLabel": "Pass-2 AI-Screened (14)",
            "replyBreakdown": {
                "core54_keep_guide": sum(1 for c in reply_candidates if c["cohort"] == "core54"),
                "pilot50_direct_scoped": sum(1 for c in reply_candidates if c["cohort"] == "pilot50"),
                "title107_direct_scoped": sum(1 for c in reply_candidates if c["cohort"] == "title107"),
            },
            "rawLayerRows": {
                "core54": len(zpc_rows),
                "pilot50": len(pilot_rows),
                "title107": len(title_rows),
                "targeted7": len(targeted_rows),
                "harness9": len(emc_audit["caseLedger"]),
                "historicalSO": hist_count,
            },
            "netNewCounts": {
                "core54": core_count,
                "pilot50": pilot_added,
                "title107_urls": title_url_added,
                "title107_redacted": title_redacted_added,
                "targeted7": targeted_added,
                "harness9": harness_added,
                "historicalSO": hist_count,
            },
            "overlapsDeduplicated": {
                "targetedInTitle107": targeted_overlaps,
                "harnessInPriorLayers": harness_overlaps,
            },
            "deduplicationNote": (
                "Raw layers contain 233 Zebra rows + 3 historical Stack Overflow refs. "
                "Deduplicating by canonical developer.zebra.com URL yields 225 strictly unique public Zebra URLs "
                "(54 core + 50 pilot + 107 title-audit + 7 targeted + 7 net-new harness), plus 3 redacted/omitted-URL "
                "title-audit rows (BODY-25920a0f27, BODY-5ff25e09ad, BODY-695116814a), 3 separated historical Stack Overflow "
                "references, and 2 cross-layer harness re-runs linked onto ZF-309748b7f64d03ca and NEW-343cc2bf88. "
                "Zero URLs are double-counted; no public ID is an internal Zebra SPR ticket."
            ),
            "liveFindings": len(live_findings),
            "liveFindingsBreakdown": live_findings_breakdown,
            "systemicPatterns": len(systemic_patterns),
            "ebFontEditions": len(eb_font_matrix),
            "vocabGlossary": len(vocab_glossary),
            "storylines": 4,
            "coreDispositions": dict(collections.Counter(c["outcome"] for c in core_cases)),
            "pilotDispositions": dict(collections.Counter(c["outcome"] for c in cases if c["cohort"] == "pilot50")),
            "titleDispositions": dict(collections.Counter(c["outcome"] for c in cases if c["cohort"] == "title107")),
        },
        "cohorts": [
            {
                "key": "core54",
                "label": "Core 54",
                "count": 54,
                "defaultVisible": True,
                "description": "Reviewed public Zebra forum posts mapped to 4 recurring patterns and 54 paired archived screenshots.",
            },
            {
                "key": "pilot50",
                "label": "+50 Pilot",
                "count": 50,
                "defaultVisible": False,
                "description": "Original-docs pilot across 6 product families (24 Hold, 21 Conditional, 5 Direct scoped).",
            },
            {
                "key": "title107",
                "label": "+107 Title Audit",
                "count": 107,
                "extraRedacted": 3,
                "defaultVisible": False,
                "description": "Blind-spot title-screen audit (110 rows of 260 flagged: 107 unique URLs + 3 redacted no-URL rows).",
            },
            {
                "key": "targeted7",
                "label": "+7 Targeted EB/EHS",
                "count": 7,
                "overlapCount": 3,
                "defaultVisible": False,
                "description": "Targeted Enterprise Browser & EHS sample (10 rows; 3 shared with Title Audit linked, not doubled).",
            },
            {
                "key": "harness9",
                "label": "+7 Harness Audit",
                "count": 7,
                "overlapCount": 2,
                "rawCount": 9,
                "defaultVisible": False,
                "description": "Dec 7 multi-agent audit run (9 rows: 7 net-new URLs + 2 cross-layer re-runs linked to core/pilot).",
            },
            {
                "key": "historicalSO",
                "label": "3 Historical SO",
                "count": 3,
                "defaultVisible": False,
                "description": "Separated Stack Overflow references; never mixed into Zebra forum counts.",
            },
        ],
        "forumFootprint": build_forum_footprint(),
        "liveSwarmHighlight": {
            "sourceRunId": "zebra-pilot-20case-v100",
            "extensionVersion": EXTENSION_VERSION,
            "extensionChecks": EXTENSION_CHECKS,
            "cwsItemId": CWS_ITEM_ID,
            "cwsStatus": CWS_STATUS,
            "sourceRunExtensionVersion": "v1.0.0",
            "sourceRunNote": "Historical 20-case replay recorded on v1.0.0 (8 checks; upgraded to 10 checks in v1.1.0, now v1.2.0 offline package with native /swarm UI while v1.1.0 is pending CWS review).",
            "note": (
                "Independent 20-question pilot run recorded in Zebra TechDocs Assistant v1.0.0 using a "
                "local OpenAI-compatible model (counted separately from the 225-thread study above)."
            ),
            "curatedCases": 20,
            "breakdown": "12 public forum threads + 8 direct TechDocs API audits run in 5 batches",
            "evaluatedCases": 20,
            "skippedCases": 0,
            "skippedReason": "0 skipped; 2 checks timed out and were flagged cleanly for retry rather than guessed",
            "verifiedDrafts": 9,
            "quarantinedDrafts": 0,
            "noChangeControls": 5,
            "needsDeviceInfo": 3,
            "timedOutRetry": 2,
            "executionSpans": 696,
            "boardPosts": 320,
            "totalTokens": 7493652,
            "tokensPer10Cases": 3746826,
            "wireCalls": 696,
            "httpErrors": 0,
            "independentCrossCasePatterns": 3,
            "templateLineagePatterns": 2,
            "templateLineageInflation": 0,
            "patternFindings": [
                {"pattern": "Copied return descriptions", "kind": "INDEPENDENT_CROSS_CASE", "cases": 2, "drafted": 2, "examples": ["DataWedge 15.0 Get Scanner Status", "DataWedge 15.0 Enumerate Scanners"]},
                {"pattern": "Parameter & return type mismatches", "kind": "INDEPENDENT_CROSS_CASE", "cases": 2, "drafted": 2, "examples": ["DataWedge 15.0 Get Profiles List", "DataWedge 15.0 Get Profiles"]},
                {"pattern": "Edition vs. package version mismatches", "kind": "INDEPENDENT_CROSS_CASE", "scope": "CROSS_PRODUCT", "cases": 2, "drafted": 1, "examples": ["EMDK for Xamarin 9.0 NuGet", "Enterprise Browser edition scope"]},
                {"pattern": "Table vs. sample key name conflicts", "kind": "TEMPLATE_LINEAGE_SPREAD", "cases": 2, "drafted": 2, "examples": ["DataWedge 15.0 Get Config", "DataWedge 15.0 Cordova Intent"]},
                {"pattern": "Upload vs. source field wording", "kind": "TEMPLATE_LINEAGE_SPREAD", "cases": 2, "drafted": 2, "examples": ["StageNow 5.14 File Manager Target URI", "StageNow 5.14 SFTP Download"]},
            ],
            "honestCorrection": (
                "5 already-clear guides were honestly kept unchanged (including DataWedge Soft Scan "
                "Trigger after our review caught a false-positive citation from a neighboring API page "
                "and cleared its draft). 3 questions were held for missing device or OS details, and 2 "
                "timed out cleanly for retry."
            ),
        },
        "honestLimits": {
            "snapshotDate": SNAPSHOT_DATE,
            "techDocsCaptured": 691,
            "techDocsQueued": 3603,
            "techDocsPending": 2871,
            "techDocsFailed": 39,
            "techDocsPolicyRefused": 2,
            "forumUrlsCaptured": 2886,
            "forumArticlesOk": 2870,
            "forumScreened": 2852,
            "forumReaderPages": 2922,
            "forumReaderExclusions": 40,
            "forumDistinctBodyHashes": 2850,
            "forumFunnelNote": (
                "Oct 26 offline forum reader saved 2,922 topic pages (40 exclusions logged separately); "
                "Nov 26 strict extraction checked 2,886 capture records (2,870 OK articles, 16 capture failures) "
                "and admitted 2,852 unique author-question IDs (2,850 distinct body hashes; 16 no unique body, 1 empty, 1 duplicate)."
            ),
            "deviceValidation": "NOT_RUN",
            "hardwareTestedLabel": "0 / 57 hardware-tested",
            "outcomeA": "NOT_RUN",
            "outcomeB": "NOT_RUN",
            "linkCheckDate": LINK_CHECK_DATE,
            "dec11LinkCheck": {
                "checkedDate": LINK_CHECK_DATE,
                "summary": link_health_summary,
                "brokenDocs404Count": len(broken_404),
                "brokenAnchorsCount": len(broken_anchors),
                "uncheckedCount": len(unchecked_dec11),
            },
            "dec25LiveCheck": (
                {
                    "checkedDate": live_check_25["checkedDate"],
                    "checkedAtUtc": live_check_25["checkedAtUtc"],
                    "uniqueBasePagesFetched": live_check_25["uniqueBasePagesFetched"],
                    "sourceFile": "/document-reader/live-techdocs-check-20261225.json",
                    "summary": live_check_25["summary"],
                    "recovered404Ids": [
                        x["id"] for x in live_check_25.get("broken404Dec11", []) if x.get("liveState") == "LIVE_200"
                    ],
                    "persistent404Ids": [
                        x["id"] for x in live_check_25.get("broken404Dec11", []) if x.get("httpStatus") == 404
                    ],
                    "emdk73Successors": [
                        sp["url"]
                        for x in live_check_25.get("broken404Dec11", [])
                        if x["id"] == "ZF-2dd3a3d61dccff00"
                        for sp in x.get("successorProbes", [])
                        if sp.get("httpStatus") == 200 and not sp.get("isArchiveStub")
                    ],
                    "archiveStubNote": (
                        "Older TechDocs URLs returning HTTP 200 on techdocs.zebra.com now emit a JavaScript "
                        "redirect stub to zebra-techdocs-archive.netlify.app (detected and probed separately)."
                    ),
                }
                if live_check_25
                else None
            ),
            "dec27LiveDeepAudit": {
                "checkedDate": live_browse["checkedAt"],
                "sweepWindowUtc": live_browse["sweepWindowUtc"],
                "sourceFile": "/document-reader/live-browse-20261225.json",
                "infectedPortals": live_browse["liveMergeConflicts"]["affectedProductsCount"],
                "dcsRfidCrawlComplete": live_browse["liveMergeConflicts"].get("dcsRfidCrawlComplete", True),
                "dcsRfidPagesChecked": live_browse["liveMergeConflicts"].get("dcsRfidPagesChecked", 1176),
                "dcsRfidConflictPagesExact": live_browse["liveMergeConflicts"].get("dcsRfidConflictPagesExact", 3),
                "dcsRfidRawMarkersExact": live_browse["liveMergeConflicts"].get("dcsRfidRawMarkersExact", 13),
                "uniqueConflictPagesExact": live_browse["liveMergeConflicts"]["totalConflictPages"],
                "rawHeadMarkersExact": live_browse["liveMergeConflicts"]["totalRawMarkers"],
                "uniqueConflictPagesLowerBound": live_browse["liveMergeConflicts"]["totalConflictPages"],
                "rawHeadMarkersLowerBound": live_browse["liveMergeConflicts"]["totalRawMarkers"],
                "oemconfigLinked115Pages": (live_browse["liveMergeConflicts"].get("oemconfigLinked115") or {}).get("pages", 5),
                "oemconfigLinked115Markers": (live_browse["liveMergeConflicts"].get("oemconfigLinked115") or {}).get("rawMarkers", 23),
                "mxjsonBrokenScriptPagesIn157": live_browse["liveMergeConflicts"]["htmlContextBreakdown157"]["mxjsonScriptPages"],
                "mxjsonScriptMarkersIn157": live_browse["liveMergeConflicts"]["htmlContextBreakdown157"]["mxjsonScriptMarkers"],
                "mxjsonBrokenScriptPagesAll180": (live_browse["liveMergeConflicts"].get("htmlContextBreakdownAll180") or live_browse["liveMergeConflicts"]["htmlContextBreakdown157"])["mxjsonScriptPages"],
                "mxjsonScriptMarkersAll180": (live_browse["liveMergeConflicts"].get("htmlContextBreakdownAll180") or live_browse["liveMergeConflicts"]["htmlContextBreakdown157"])["mxjsonScriptMarkers"],
                "headConflictPagesAll180": (live_browse["liveMergeConflicts"].get("htmlContextBreakdownAll180") or {}).get("headConflictPages", 13),
                "tableConflictPagesIn157": live_browse["liveMergeConflicts"]["htmlContextBreakdown157"]["tableConflictPages"],
                "tableConflictMarkersIn157": live_browse["liveMergeConflicts"]["htmlContextBreakdown157"]["tableConflictMarkers"],
                "dw15UniqueApiUrls": live_browse["liveApiAndPrereqSweep"]["dataWedge15ApiPagesChecked"],
                "dw15SendBroadcastOnlyNoWarning": live_browse["liveApiAndPrereqSweep"]["sendBroadcastOnlyPagesNoWarning"],
                "dw15BrokenExampleAnchors": live_browse["liveApiAndPrereqSweep"]["brokenExampleAnchorCount"],
                "ebJsCasingMismatchesTotal": (live_browse.get("ebAndEmdkLiveSweep") or {}).get("ebJsCasingMismatchesTotal", 70),
                "ebJsCasingBeyondButtonBarCount": (live_browse.get("ebAndEmdkLiveSweep") or {}).get("ebJsCasingBeyondButtonBarCount", 20),
                "ebStaleDw56Links404Count": 2,
                "ebBrokenInternalAnchorPages": live_browse["liveApiAndPrereqSweep"].get("ebBrokenInternalAnchorPages", 6),
                "emdkBrokenInternalAnchorPages": live_browse["liveApiAndPrereqSweep"].get("emdkBrokenInternalAnchorPages", 1),
                "live404UtilityNavRoutes": live_browse["seoAndCrawlGovernance"]["live404UtilityNavRoutesCount"],
                "totalUnique404sAcrossWave1Crawl": live_browse["seoAndCrawlGovernance"].get("totalUnique404sAcrossWave1Crawl", 104),
                "robotsTxtSitemapLeak": live_browse["seoAndCrawlGovernance"]["robotsTxtSitemap"],
                "forumAutomatedStatus": live_browse["postOct26ForumPulse"]["automatedFetchStatus"],
                "cwsItemId": CWS_ITEM_ID,
                "cwsStatus": CWS_STATUS,
            },
            "linkHealthSummary": link_health_summary,
            "brokenDocs404": broken_404,
            "brokenAnchors": broken_anchors,
            "uncheckedDec11": unchecked_dec11,
            "notOfficialZebra": True,
            "notSprTickets": True,
            "clientApprovedEdits": 0,
        },
        "patterns": patterns,
        "systemicPatterns": systemic_patterns,
        "liveFindings": live_findings,
        "liveFindingsBreakdown": live_findings_breakdown,
        "ebFontMatrix": eb_font_matrix,
        "vocabGlossary": vocab_glossary,
        "storylines": build_storylines(),
        "cases": cases,
    }

    summary = {
        "schema": "zebra-techdocs-corpus-summary/v2",
        "generatedDateUtc": GENERATED_DATE_UTC,
        "snapshotDate": SNAPSHOT_DATE,
        "linkCheckDate": LINK_CHECK_DATE,
        "liveDeepAuditDate": LIVE_DEEP_AUDIT_DATE,
        "extensionVersion": EXTENSION_VERSION,
        "extensionChecks": EXTENSION_CHECKS,
        "cwsItemId": CWS_ITEM_ID,
        "cwsStatus": CWS_STATUS,
        "totals": corpus["totals"],
        "cohorts": corpus["cohorts"],
        "forumFootprint": corpus["forumFootprint"],
        "liveSwarmHighlight": corpus["liveSwarmHighlight"],
        "honestLimits": corpus["honestLimits"],
        "patterns": [
            {k: p[k] for k in ("key", "name", "shortName", "colorHex", "total", "outcomes")}
            for p in patterns
        ],
        "systemicPatterns": [
            {k: p[k] for k in ("id", "number", "title", "owner", "severity", "headlineMetric")}
            for p in systemic_patterns
        ],
        "liveFindingsBreakdown": live_findings_breakdown,
    }

    corpus_bytes = write_utf8_lf(OUT_CORPUS, corpus, indent=None)
    summary_bytes = write_utf8_lf(OUT_SUMMARY, summary, indent=2)

    print(f"WROTE {OUT_CORPUS} ({corpus_bytes:,} bytes, {corpus_bytes / 1024:.1f} KB)")
    print(f"WROTE {OUT_SUMMARY} ({summary_bytes:,} bytes, {summary_bytes / 1024:.1f} KB)")
    print(f"COUNTS uniqueZebraUrls={unique_zebra_urls} redactedNoUrl={title_redacted_added} historicalSO={hist_count} totalDistinct={len(cases)}")
    print(f"COHORTS core={core_count} pilot={pilot_added} titleUrls={title_url_added} titleRedacted={title_redacted_added} targeted={targeted_added} harnessNetNew={harness_added} harnessOverlaps={len(harness_overlaps)}")
    print(f"PATTERNS { {p['key']: p['total'] for p in patterns} }")
    print(f"REPLIES total={len(reply_candidates)} breakdown={corpus['totals']['replyBreakdown']}")
    print(f"LIVE_FINDINGS={len(live_findings)} EB_FONTS={len(eb_font_matrix)} GLOSSARY={len(vocab_glossary)}")
    print(f"LINK_HEALTH={link_health_summary}")


if __name__ == "__main__":
    main()
