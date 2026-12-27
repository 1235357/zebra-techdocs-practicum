"""Build full-population Mobile Computing Software census JSONs from checkpointed 2-pass LLM outputs.

Outputs (pure UTF-8 LF, zero dev host tokens, zero CJK):
  - frontend/document-reader/corpus-census-summary.json (< 80 KB)
  - frontend/document-reader/corpus-census-rows.json    (< 750 KB, net-new screened threads only)

Does NOT modify corpus-v2.json, archive folders, or frontend source files.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import pathlib
import re
from collections import Counter, defaultdict
from urllib.parse import urlparse, urlunparse

FAMILIES = [
    "EMDK / Xamarin / MAUI",
    "DataWedge",
    "StageNow / MX",
    "Enterprise Browser",
    "Enterprise Home Screen",
    "OEMinfo / OEMConfig",
    "Mobility DNA / Other MC SW",
]
PATTERNS = [
    "verification",
    "scope",
    "findability",
    "clarity",
    "no_doc_gap",
    "insufficient_info",
]
DOC_GAP_PATTERNS = ["verification", "scope", "findability", "clarity"]

BANNED_TOKEN_RE = re.compile(
    r"(c3dgx0|192\.168\.|127\.0\.0\.1|localhost|northwestern\.edu)",
    re.I,
)
CJK_RE = re.compile(r"[\u4e00-\u9fff\u3040-\u30ff\uac00-\ud7af]")


def canon_td_base(u: str | None) -> str:
    if not u:
        return ""
    u = re.sub(r"^http://", "https://", u.strip(), flags=re.I)
    p = urlparse(u)
    if "techdocs.zebra.com" not in p.netloc.lower():
        return ""
    path = re.sub(r"/+", "/", p.path).rstrip("/").lower()
    return urlunparse(("https", "techdocs.zebra.com", path, "", "", ""))


def product_from_td_url(u: str) -> str:
    p = urlparse(u)
    segs = [s for s in p.path.strip("/").split("/") if s]
    return segs[0].lower() if segs else "home"


def map_cv2_family(raw_family: str | None) -> str:
    f = (raw_family or "").strip()
    if f in ("EMDK / Xamarin", "EMDK"):
        return "EMDK / Xamarin / MAUI"
    if f in ("StageNow", "MX"):
        return "StageNow / MX"
    if f in FAMILIES:
        return f
    return "Mobility DNA / Other MC SW"


def scrub_text(s: str | None, max_len: int = 240) -> str | None:
    if not isinstance(s, str):
        return None
    s = re.sub(r"\s+", " ", s).strip()
    s = CJK_RE.sub("", s).strip()
    if not s or BANNED_TOKEN_RE.search(s):
        return None
    if len(s) > max_len:
        s = s[: max_len - 1].rsplit(" ", 1)[0].rstrip(" ,;:-") + "..."
    return s or None


def make_census_id(canon_url: str) -> str:
    return "AC-" + hashlib.sha256(canon_url.encode("utf-8")).hexdigest()[:10]


def clean_title_for_td(url: str, fallback: str | None) -> str:
    if fallback:
        t = re.sub(r"\s*[-|]\s*(?:Zebra Technologies(?:\s+TechDocs)?|TechDocs)\s*$", "", fallback, flags=re.I).strip()
        t = CJK_RE.sub("", t).strip()
        if t and len(t) >= 3:
            return t[:90]
    segs = [s for s in urlparse(url).path.strip("/").split("/") if s]
    return " / ".join(segs[-2:]) if len(segs) >= 2 else (segs[-1] if segs else "TechDocs page")


def assert_clean_json(label: str, text: str, max_bytes: int) -> None:
    b = text.encode("utf-8")
    if len(b) > max_bytes:
        raise ValueError(f"{label} exceeded size budget: {len(b):,} > {max_bytes:,} bytes")
    if "\r" in text:
        raise ValueError(f"{label} contains CR characters (must be pure LF)")
    if BANNED_TOKEN_RE.search(text):
        m = BANNED_TOKEN_RE.search(text)
        raise ValueError(f"{label} leaked banned token: {m.group(0)}")
    if CJK_RE.search(text):
        m = CJK_RE.search(text)
        raise ValueError(f"{label} contains CJK char: {m.group(0)}")


def build_final_record(p1_rec: dict, p2_rec: dict | None) -> dict:
    p1 = p1_rec["pass1"]
    p1_outcome = p1["outcome"]
    final_outcome = p1_outcome
    verified_p2 = None
    downgraded_reason = None
    reply_draft = p1.get("replyDraft")

    if p1_outcome in ("candidate_edit", "keep_guide"):
        if p2_rec is not None:
            if p2_rec["verdict"] == "PASS":
                verified_p2 = True
            else:
                verified_p2 = False
                final_outcome = "needs_evidence"
                downgraded_reason = scrub_text(p2_rec.get("downgradedReason"), 160) or "Unsupported by matched snippet."
                reply_draft = None
        else:
            verified_p2 = False
            final_outcome = "needs_evidence"
            downgraded_reason = "No independent Pass-2 check recorded; downgraded conservatively."
            reply_draft = None

    if final_outcome != "keep_guide":
        reply_draft = None

    mdi = p1.get("matchedDocIndex")
    direct_doc = False
    if mdi in (1, 2, 3) and mdi <= len(p1_rec.get("candidates", [])):
        direct_doc = bool(p1_rec["candidates"][mdi - 1].get("directCitation"))

    return {
        "id": make_census_id(p1_rec["canonUrl"]),
        "tier": "ai_census",
        "title": scrub_text(p1_rec["title"], 140) or "Untitled thread",
        "forumUrl": p1_rec["url"],
        "canonUrl": p1_rec["canonUrl"],
        "inCorpusV2": bool(p1_rec.get("inCorpusV2")),
        "corpusV2Id": p1_rec.get("corpusV2Id"),
        "corpusV2Cohort": p1_rec.get("corpusV2Cohort"),
        "discoverySource": p1_rec.get("discoverySource"),
        "productFamily": p1["productFamily"],
        "editionStated": scrub_text(p1.get("editionStated"), 48),
        "patternKey": p1["patternKey"] if final_outcome != "out_of_scope" else "out_of_scope",
        "outcome": final_outcome,
        "pass1Outcome": p1_outcome,
        "verifiedPass2": verified_p2,
        "downgradedReason": downgraded_reason,
        "matchedDocsUrl": p1.get("matchedDocsUrl"),
        "matchedDocsTitle": scrub_text(p1.get("matchedDocsTitle"), 100),
        "directDocCitation": direct_doc,
        "plainCause": scrub_text(p1.get("plainCause"), 220) or "Insufficient detail in the post to isolate a confirmed gap.",
        "suggestedAction": scrub_text(p1.get("suggestedAction"), 180) or "Ask for device model, OS, and version.",
        "devTerm": scrub_text(p1.get("devTerm"), 48),
        "officialTerm": scrub_text(p1.get("officialTerm"), 48),
        "replyDraft": scrub_text(reply_draft, 520) if reply_draft else None,
        "replyCount": int(p1_rec.get("replyCount") or 0),
    }


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--work-dir", required=True, help="Directory holding funnel_step1.json, pass1_checkpoint.jsonl, pass2_checkpoint.jsonl, live_check_top20.json")
    ap.add_argument("--corpus-v2", default="frontend/document-reader/corpus-v2.json")
    ap.add_argument("--live-dec25", default="frontend/document-reader/live-techdocs-check-20261225.json")
    ap.add_argument("--out-dir", default="frontend/document-reader")
    args = ap.parse_args()

    wd = pathlib.Path(args.work_dir)
    out_dir = pathlib.Path(args.out_dir)

    funnel_step1 = json.loads((wd / "funnel_step1.json").read_text(encoding="utf-8"))
    run_stats = json.loads((wd / "census_run_stats.json").read_text(encoding="utf-8"))
    cv2 = json.loads(pathlib.Path(args.corpus_v2).read_text(encoding="utf-8"))
    live_dec25_path = pathlib.Path(args.live_dec25)
    live_dec25_map = {}
    if live_dec25_path.exists():
        ld = json.loads(live_dec25_path.read_text(encoding="utf-8"))
        for key in ("uncheckedDec11", "broken404Dec11", "brokenAnchorsDec11", "liveFindings", "companionChecks", "samplePilot50Title107"):
            if isinstance(ld.get(key), list):
                for row in ld[key]:
                    u = canon_td_base(row.get("url") or row.get("baseUrl") or "")
                    if u:
                        anchor_obj = row.get("anchor")
                        live_dec25_map[u] = {
                            "url": row.get("url") or row.get("baseUrl"),
                            "httpStatus": row.get("httpStatus"),
                            "liveState": row.get("liveState"),
                            "isArchiveStub": bool(row.get("isArchiveStub")),
                            "archiveTarget": row.get("archiveRedirectTarget"),
                            "anchorFound": anchor_obj.get("found") if isinstance(anchor_obj, dict) else None,
                        }

    live_top20 = []
    lt_path = wd / "live_check_top20.json"
    if lt_path.exists():
        live_top20 = json.loads(lt_path.read_text(encoding="utf-8"))
    live_top20_map = {canon_td_base(r["url"]): r for r in live_top20 if canon_td_base(r.get("url"))}

    p1_records = {}
    for line in (wd / "pass1_checkpoint.jsonl").read_text(encoding="utf-8").splitlines():
        if line.strip():
            r = json.loads(line)
            p1_records[r["canonUrl"]] = r

    p2_records = {}
    p2_file = wd / "pass2_checkpoint.jsonl"
    if p2_file.exists():
        for line in p2_file.read_text(encoding="utf-8").splitlines():
            if line.strip():
                r = json.loads(line)
                p2_records[r["canonUrl"]] = r

    # Build final records for all AI-screened threads (net-new + non-Core54 MC SW overlay)
    ai_all = [build_final_record(r, p2_records.get(u)) for u, r in p1_records.items()]
    ai_net_new = [x for x in ai_all if not x["inCorpusV2"]]
    ai_overlay = [x for x in ai_all if x["inCorpusV2"]]

    # Sort net-new rows cleanly: candidate_edit -> keep_guide -> needs_evidence -> out_of_scope, then family, then title
    oc_rank = {"candidate_edit": 0, "keep_guide": 1, "needs_evidence": 2, "out_of_scope": 3}
    ai_net_new.sort(key=lambda x: (oc_rank.get(x["outcome"], 9), x["productFamily"], x["title"].lower()))

    # Core 54 authoritative records (from corpus-v2.json — untouched!)
    core54 = [c for c in cv2["cases"] if c.get("cohort") == "core54"]
    combined_in_scope = []
    for c in core54:
        combined_in_scope.append({
            "id": c["id"],
            "sourceTier": "core54",
            "productFamily": map_cv2_family(c.get("productFamily")),
            "patternKey": c.get("patternKey") or "insufficient_info",
            "outcome": "candidate_edit" if c.get("outcome") in ("candidate_edit", "draft_note_fix") else c.get("outcome"),
            "docsBase": canon_td_base(c.get("docsUrl")),
            "docsUrl": c.get("docsUrl"),
            "docsTitle": clean_title_for_td(c.get("docsUrl") or "", c.get("product")),
            "vocabTerms": [],
        })

    ai_out_of_scope = 0
    for x in ai_all:
        if x["outcome"] == "out_of_scope":
            ai_out_of_scope += 1
            continue
        combined_in_scope.append({
            "id": x["corpusV2Id"] or x["id"],
            "sourceTier": "ai_overlay" if x["inCorpusV2"] else "ai_census",
            "productFamily": x["productFamily"] if x["productFamily"] in FAMILIES else "Mobility DNA / Other MC SW",
            "patternKey": x["patternKey"] if x["patternKey"] in PATTERNS else "insufficient_info",
            "outcome": x["outcome"],
            "docsBase": canon_td_base(x.get("matchedDocsUrl")),
            "docsUrl": x.get("matchedDocsUrl"),
            "docsTitle": clean_title_for_td(x.get("matchedDocsUrl") or "", x.get("matchedDocsTitle")),
            "vocabTerms": [{"dev": x["devTerm"], "official": x["officialTerm"]}] if (x["devTerm"] and x["officialTerm"]) else [],
        })

    n_in_scope = len(combined_in_scope)

    # Product x Pattern Matrix (Full In-Scope N)
    matrix_rows = []
    col_totals = Counter()
    for fam in FAMILIES:
        sub = [r for r in combined_in_scope if r["productFamily"] == fam]
        pc = Counter(r["patternKey"] for r in sub)
        oc = Counter(r["outcome"] for r in sub)
        tot = len(sub)
        for pk in PATTERNS:
            col_totals[pk] += pc[pk]
        matrix_rows.append({
            "productFamily": fam,
            "total": tot,
            "sharePct": round(100.0 * tot / max(1, n_in_scope), 1),
            "patterns": {pk: pc[pk] for pk in PATTERNS},
            "patternPct": {pk: round(100.0 * pc[pk] / max(1, tot), 1) for pk in PATTERNS},
            "outcomes": {
                "candidate_edit": oc["candidate_edit"],
                "keep_guide": oc["keep_guide"],
                "needs_evidence": oc["needs_evidence"],
            },
        })

    # Core 54 vs Full N comparison
    c54_pc = Counter(r["patternKey"] for r in combined_in_scope if r["sourceTier"] == "core54")
    c54_doc_gap_sum = sum(c54_pc[k] for k in DOC_GAP_PATTERNS)
    full_doc_gap_sum = sum(col_totals[k] for k in DOC_GAP_PATTERNS)
    comparison = []
    for pk in PATTERNS:
        c54_n = c54_pc[pk]
        full_n = col_totals[pk]
        c54_pct = round(100.0 * c54_n / max(1, len(core54)), 1)
        full_pct = round(100.0 * full_n / max(1, n_in_scope), 1)
        row = {
            "patternKey": pk,
            "core54Count": c54_n,
            "core54Pct": c54_pct,
            "fullCount": full_n,
            "fullPct": full_pct,
            "deltaPctPoints": round(full_pct - c54_pct, 1),
        }
        if pk in DOC_GAP_PATTERNS:
            c54_share4 = round(100.0 * c54_n / max(1, c54_doc_gap_sum), 1)
            full_share4 = round(100.0 * full_n / max(1, full_doc_gap_sum), 1)
            row["core54ShareAmong4GapPct"] = c54_share4
            row["fullShareAmong4GapPct"] = full_share4
            row["deltaAmong4GapPts"] = round(full_share4 - c54_share4, 1)
        comparison.append(row)

    # Outcome Breakdown
    def oc_stats(rows):
        c = Counter(r["outcome"] for r in rows)
        n = len(rows) or 1
        return {k: {"count": c[k], "pct": round(100.0 * c[k] / n, 1)} for k in ("candidate_edit", "keep_guide", "needs_evidence", "out_of_scope")}

    outcome_breakdown = {
        "core54": oc_stats([r for r in combined_in_scope if r["sourceTier"] == "core54"]),
        "existingOtherMcSwAiOverlay": oc_stats(ai_overlay),
        "netNewAiCensus": oc_stats(ai_net_new),
        "fullInScopeCombined": oc_stats(combined_in_scope),
    }

    # Pass-2 downgrade details
    p2_downgrades = [r for r in p2_records.values() if r["verdict"] == "DOWNGRADE"]
    p2_passed = sum(1 for r in p2_records.values() if r["verdict"] == "PASS")
    dg_reasons = Counter(scrub_text(r.get("downgradedReason"), 100) for r in p2_downgrades if r.get("downgradedReason"))

    # Kapa.ai-style Coverage Gap Leaderboard (Top 15 TechDocs base URLs across ALL in-scope threads!)
    td_buckets = defaultdict(lambda: {"total": 0, "candidate_edit": 0, "keep_guide": 0, "needs_evidence": 0, "core54": 0, "net_new": 0, "overlay": 0, "titles": Counter(), "ids": []})
    matched_doc_threads = 0
    for r in combined_in_scope:
        base_u = r["docsBase"]
        if not base_u:
            continue
        matched_doc_threads += 1
        b = td_buckets[base_u]
        b["total"] += 1
        if r["outcome"] in ("candidate_edit", "keep_guide", "needs_evidence"):
            b[r["outcome"]] += 1
        if r["sourceTier"] == "core54":
            b["core54"] += 1
        elif r["sourceTier"] == "ai_census":
            b["net_new"] += 1
        else:
            b["overlay"] += 1
        b["titles"][r["docsTitle"]] += 1
        if len(b["ids"]) < 4:
            b["ids"].append(r["id"])

    ranked_td = sorted(td_buckets.items(), key=lambda kv: (-kv[1]["total"], -kv[1]["candidate_edit"], kv[0]))
    leaderboard = []
    top15_sum = 0
    for u, b in ranked_td[:15]:
        top15_sum += b["total"]
        live_info = live_top20_map.get(u) or live_dec25_map.get(u) or {}
        best_title = b["titles"].most_common(1)[0][0]
        leaderboard.append({
            "url": u,
            "title": best_title,
            "product": product_from_td_url(u),
            "totalThreads": b["total"],
            "shareOfInScopePct": round(100.0 * b["total"] / max(1, n_in_scope), 1),
            "shareOfMatchedPct": round(100.0 * b["total"] / max(1, matched_doc_threads), 1),
            "candidateEdit": b["candidate_edit"],
            "keepGuide": b["keep_guide"],
            "needsEvidence": b["needs_evidence"],
            "core54Count": b["core54"],
            "netNewCount": b["net_new"],
            "overlayCount": b["overlay"],
            "liveState": live_info.get("liveState") or ("NOT_CHECKED"),
            "liveHttpStatus": live_info.get("httpStatus"),
            "isArchiveStub": bool(live_info.get("isArchiveStub")),
            "anchorVerified": live_info.get("anchorFound"),
            "exampleCaseIds": b["ids"],
        })

    # Ranked Developer -> Official Vocabulary Table across full population
    # Seed with human-curated Core 54 vocabGlossary + aggregate all AI-screened devTerm -> officialTerm pairs
    vocab_agg = defaultdict(lambda: {"dev": "", "official": "", "count": 0, "families": Counter(), "ids": [], "sources": set()})
    for vg in cv2.get("vocabGlossary") or []:
        d = scrub_text(vg.get("devTerm"), 56)
        o = scrub_text(vg.get("officialTerm"), 56)
        if not d or not o:
            continue
        key = (d.lower(), o.lower())
        va = vocab_agg[key]
        va["dev"] = d
        va["official"] = o
        cids = vg.get("caseIds") or []
        va["count"] += max(1, len(cids))
        va["families"][map_cv2_family(vg.get("product"))] += max(1, len(cids))
        va["sources"].add("core54_glossary")
        for cid in cids[:4]:
            if cid not in va["ids"] and len(va["ids"]) < 4:
                va["ids"].append(cid)
    for r in combined_in_scope:
        for vt in r["vocabTerms"]:
            if not isinstance(vt, dict):
                continue
            d = scrub_text(vt.get("dev") or vt.get("developer") or vt.get("developerTerm"), 48)
            o = scrub_text(vt.get("official") or vt.get("techdocs") or vt.get("officialTerm"), 48)
            if not d or not o or d.lower() == o.lower():
                continue
            key = (d.lower(), o.lower())
            va = vocab_agg[key]
            va["dev"] = va["dev"] or d
            va["official"] = va["official"] or o
            va["count"] += 1
            va["families"][r["productFamily"]] += 1
            va["sources"].add("ai_census")
            if len(va["ids"]) < 4 and r["id"] not in va["ids"]:
                va["ids"].append(r["id"])

    ranked_vocab = [
        {
            "devTerm": v["dev"],
            "officialTerm": v["official"],
            "count": v["count"],
            "productFamily": v["families"].most_common(1)[0][0],
            "source": "both" if len(v["sources"]) > 1 else next(iter(v["sources"])),
            "exampleCaseIds": v["ids"],
        }
        for v in sorted(vocab_agg.values(), key=lambda x: (-x["count"], x["dev"].lower()))[:40]
    ]

    # Live check summary
    lc_states = Counter(r.get("liveState") for r in live_top20)
    live_check_summary = {
        "checkedDate": "2026-12-25",
        "totalChecked": len(live_top20),
        "countsByState": dict(lc_states),
        "entries": [
            {
                "url": r["url"],
                "httpStatus": r.get("httpStatus"),
                "liveState": r.get("liveState"),
                "isArchiveStub": bool(r.get("isArchiveStub")),
                "archiveTarget": r.get("archiveTarget"),
                "anchorFound": r.get("anchorFound"),
            }
            for r in live_top20
        ],
    }

    # Compact net-new rows JSON (drop canonUrl and internal fields to keep file lean!)
    rows_out = []
    for x in ai_net_new:
        row = {
            "id": x["id"],
            "tier": "ai_census",
            "title": x["title"],
            "forumUrl": x["forumUrl"],
            "productFamily": x["productFamily"],
            "editionStated": x["editionStated"],
            "patternKey": x["patternKey"],
            "outcome": x["outcome"],
            "pass1Outcome": x["pass1Outcome"],
            "verifiedPass2": x["verifiedPass2"],
            "downgradedReason": x["downgradedReason"],
            "matchedDocsUrl": x["matchedDocsUrl"],
            "matchedDocsTitle": x["matchedDocsTitle"],
            "directDocCitation": x["directDocCitation"],
            "discoverySource": x["discoverySource"],
            "plainCause": x["plainCause"],
            "suggestedAction": x["suggestedAction"],
            "devTerm": x["devTerm"],
            "officialTerm": x["officialTerm"],
            "replyDraft": x["replyDraft"],
            "replyCount": x["replyCount"],
        }
        rows_out.append(row)

    summary = {
        "schema": "zebra-techdocs-census/v1",
        "generatedDateUtc": "2026-12-25",
        "snapshotDate": "2026-10-26",
        "modelProvenance": "local OpenAI-compatible model (Qwen3.8-Flash-Next-FP4)",
        "tierLegend": {
            "core54": "Core 54 (Deep Audited — human-reviewed evidence packets; 0 Zebra-approved edits)",
            "existingOtherMcSw": "Existing Corpus-v2 Non-Core (Pilot 50 / Title 107 / Targeted 7 / Harness 7 — AI pattern overlay only; original dispositions preserved in corpus-v2.json)",
            "ai_census": "Full-Scope AI Screening (not manually reviewed by Zebra)",
        },
        "funnel": {
            "baselineCaptureFunnel": {
                "readerPages": 2922,
                "readerExclusions": 40,
                "captureRecords": 2886,
                "readableArticles": 2870,
                "captureGaps": 16,
                "uniqueQuestionIds": 2852,
                "distinctBodyHashes": 2850,
            },
            "censusReaderReconciliation": {
                "readerPages": funnel_step1["readerPages"],
                "readerExclusions": funnel_step1["readerExclusions"],
                "uniqueCanonUrls": funnel_step1["readerUniqueCanonUrls"],
                "distinctBodyThreads": funnel_step1["readerBodyDedup"],
                "bodyDuplicatesCollapsed": funnel_step1["bodyDuplicatesCollapsed"],
                "preScreenedExcluded": funnel_step1["excludedTotal"],
                "preScreenedExcludedBreakdown": funnel_step1["excludedBreakdown"],
                "inScopeCandidates": funnel_step1["inScopeTotalCandidates"],
                "inScopeCore6Unique": funnel_step1["inScopeCore6Unique"],
                "inScopeExtendedOnly": funnel_step1["inScopeExtendedOnly"],
                "discoverySource": funnel_step1["discoverySource"],
                "core6MultiLabel": funnel_step1["core6MultiLabel"],
                "aiOutOfScope": ai_out_of_scope,
                "finalInScopeConfirmed": n_in_scope,
            },
        },
        "reconciliation": {
            "corpusV2TotalZebraUrls": funnel_step1["corpusV2TotalZebraUrls"],
            "corpusV2McSwInCensus": funnel_step1["corpusV2InCensus"],
            "corpusV2McSwByCohort": funnel_step1["corpusV2InCensusByCohort"],
            "existingOverlayAiOutOfScope": sum(1 for x in ai_overlay if x["outcome"] == "out_of_scope"),
            "corpusV2RfidOutsideMcSw": funnel_step1["corpusV2NotInCensus"],
            "corpusV2RfidByFamily": funnel_step1["corpusV2NotInCensusByFamily"],
            "netNewThreadsScreened": len(ai_net_new),
            "netNewInScopeConfirmed": sum(1 for x in ai_net_new if x["outcome"] != "out_of_scope"),
            "netNewAiOutOfScope": sum(1 for x in ai_net_new if x["outcome"] == "out_of_scope"),
            "combinedUniqueZebraThreads": funnel_step1["corpusV2TotalZebraUrls"] + len(ai_net_new),
        },
        "passStats": {
            "threadsEvaluatedByModel": len(ai_all),
            "netNewEvaluated": len(ai_net_new),
            "existingOverlayEvaluated": len(ai_overlay),
            "pass1Outcomes": dict(Counter(r["pass1"]["outcome"] for r in p1_records.values())),
            "pass1Errors": run_stats.get("pass1Errors", 0),
            "pass2Checked": len(p2_records),
            "pass2Passed": p2_passed,
            "pass2Downgraded": len(p2_downgrades),
            "pass2DowngradeRatePct": round(100.0 * len(p2_downgrades) / max(1, len(p2_records)), 1),
            "topDowngradeReasons": [{"reason": k, "count": v} for k, v in dg_reasons.most_common(8)],
            "totalTokens": run_stats.get("totalTokens", 0),
            "elapsedSec": run_stats.get("elapsedSecTotal", 0),
            "localTechDocsIndexed": 490,
            "localTechDocsTotalQueued": 3603,
        },
        "productPatternMatrix": {
            "totalInScope": n_in_scope,
            "core54Authoritative": len(core54),
            "aiScreenedInScope": n_in_scope - len(core54),
            "columnTotals": {pk: col_totals[pk] for pk in PATTERNS},
            "columnPct": {pk: round(100.0 * col_totals[pk] / max(1, n_in_scope), 1) for pk in PATTERNS},
            "rows": matrix_rows,
        },
        "core54VsFullComparison": {
            "core54DocGapTotal": c54_doc_gap_sum,
            "fullDocGapTotal": full_doc_gap_sum,
            "patterns": comparison,
        },
        "outcomeBreakdown": outcome_breakdown,
        "coverageGapLeaderboard": {
            "matchedDocThreads": matched_doc_threads,
            "unmatchedDocThreads": n_in_scope - matched_doc_threads,
            "uniqueTechDocsPagesMatched": len(ranked_td),
            "top15TotalThreads": top15_sum,
            "top15ShareOfMatchedPct": round(100.0 * top15_sum / max(1, matched_doc_threads), 1),
            "top15ShareOfInScopePct": round(100.0 * top15_sum / max(1, n_in_scope), 1),
            "pages": leaderboard,
        },
        "liveCheckTop20": live_check_summary,
        "rankedVocabulary": ranked_vocab,
        "honestLimits": [
            "All 457 net-new threads (and 138 pattern overlays on non-Core-54 corpus-v2 threads) are automated AI screening outputs ('Full-Scope AI Screening'), NOT manually audited by Zebra engineers.",
            "0 Zebra-approved edits and 0 hardware-tested fixes; every candidate_edit and keep_guide draft requires human engineering verification before publishing.",
            "Only the developer's first post was sent to the model (zero reply leakage). Threads marked core6_reply_mention_only (137) were routed because a reply named a Core 6 SDK, then judged strictly from the first post.",
            "Local retrieval covers 490 unique non-redirect TechDocs pages from the 3,603-page crawl queue; missing local pages can cause genuine gaps to fall into needs_evidence.",
            "Versions are extracted only when explicitly stated in the thread title or first post; never inferred or guessed.",
        ],
    }

    rows_payload = {
        "schema": "zebra-techdocs-census-rows/v1",
        "generatedDateUtc": "2026-12-25",
        "tier": "ai_census",
        "tierLabel": "Full-Scope AI Screening (not manually reviewed by Zebra)",
        "modelProvenance": "local OpenAI-compatible model (Qwen3.8-Flash-Next-FP4)",
        "totalRows": len(rows_out),
        "rows": rows_out,
    }

    sum_txt = json.dumps(summary, indent=2, ensure_ascii=False) + "\n"
    rows_txt = json.dumps(rows_payload, separators=(",", ":"), ensure_ascii=False) + "\n"

    assert_clean_json("corpus-census-summary.json", sum_txt, 80_000)
    assert_clean_json("corpus-census-rows.json", rows_txt, 750_000)

    sum_path = out_dir / "corpus-census-summary.json"
    rows_path = out_dir / "corpus-census-rows.json"
    sum_path.write_bytes(sum_txt.encode("utf-8"))
    rows_path.write_bytes(rows_txt.encode("utf-8"))

    print(f"Wrote {sum_path} ({len(sum_txt.encode('utf-8')):,} B)")
    print(f"Wrote {rows_path} ({len(rows_txt.encode('utf-8')):,} B, {len(rows_out)} rows)")
    print(f"Final in-scope: {n_in_scope} (Core 54 + {n_in_scope - len(core54)} AI-screened; {ai_out_of_scope} AI out_of_scope)")
    print(f"Pass 2: checked={len(p2_records)}, passed={p2_passed}, downgraded={len(p2_downgrades)} ({summary['passStats']['pass2DowngradeRatePct']}%)")
    print(f"Top 15 TechDocs pages cover {top15_sum}/{matched_doc_threads} matched ({summary['coverageGapLeaderboard']['top15ShareOfMatchedPct']}%)")


if __name__ == "__main__":
    main()
