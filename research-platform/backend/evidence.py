"""Pure deterministic evidence projection; caller supplies record identity/time."""

import hashlib
from .contracts import canonical_json

# Explicit, previously reviewed interpretations of the supplied recorded runs.
# These are not new model output or independent verification of a technical fix.
# Bind the entire case and run to the reviewed content, not just their IDs.
# Digests use canonical_json({"case": case, "run": run}) from the reviewed seed
# (raw seed SHA256 32948fbae07a16ab2c9088202894a98c64cedec1719a8afa22508444d9ae1408).
# A content change needs a separately reviewed mapping; it falls back to generic
# review here rather than silently inheriting an unrelated interpretation.
EXISTING_RECORDED_REVIEWS = {
    "DW-SO-67463829": {
        "run_id": "ZEBRA-20261020-PUBLIC-EXPLORATORY-01",
        "content_sha256": "948ecf032c939eebcde0cb75ce0778393697f028ab1965f56dc60b6b708db57b",
        "finding": (
            "Existing recorded-evidence review: The recorded guidance supports checking the "
            "registered broadcast receiver and configured action. Changing the data_string extra "
            "alone cannot explain a handler that never runs. The actual cause and fix remain unverified."
        ),
        "limitations": [
            "The first recorded answer made an unsupported presupposition that RegisterIntentAction "
            "registers a receiver; that behavior was not established.",
            "The recorded follow-up contained 209 words against a requested 180-word cap.",
        ],
        "next_action": (
            "Verify receiver registration, the configured action and the active profile using "
            "authorized runtime observations before attributing a product or documentation defect."
        ),
    },
    "DW-SO-76280041": {
        "run_id": "ZEBRA-20261020-PUBLIC-EXPLORATORY-02",
        "content_sha256": "036c5ff4c3c90f3b68065353b99bff31d64e3f7acf01a61ec898bab0c7e51902",
        "finding": (
            "Existing recorded-evidence review: The response preserves the installed-version unknown. "
            "DataWedge 15.0 Soft Scan Trigger evidence supports only a conditional direction for "
            "this MC33X case. Automatic or continuous behavior remains unverified, not established "
            "as unsupported."
        ),
        "limitations": [
            "The recorded response contained 190 whitespace-delimited words against a requested 180-word cap.",
        ],
        "next_action": (
            "Obtain the installed DataWedge and Android versions, application framework and active "
            "profile through authorized observations, then verify source applicability and intended "
            "single-trigger or continuous behavior."
        ),
    },
}


def build_analysis(case, runs, *, analysis_id, created_at):
    source_urls = list(dict.fromkeys([case["sourceUrl"]] + [
        source["url"] for run in runs for source in run["sources"]]))
    limitations = [
        "This is deterministic review of saved evidence, not a new live model answer.",
        "Recorded steps are selected excerpts and process notes, not complete raw model output.",
        "Exact backend model versions and Project-context isolation were not verified.",
        "No device test, confirmed diagnosis, documentation-defect attribution, or tested fix is established.",
        "No blinded benchmark, general accuracy estimate, representative sample, or customer acceptance is established.",
        "Source versions are preserved; applicability to a particular installation must be verified.",
        "Missing or unverified evidence is not proof that a feature is unsupported.",
    ]
    if case["missingContext"]:
        limitations.append("Missing reported context: " + ", ".join(case["missingContext"]) + ".")
    if runs:
        count = len(runs)
        finding = (f"{count} recorded exploratory run{'s are' if count != 1 else ' is'} available "
                   "for this public case. The displayed steps preserve selected response excerpts "
                   "and process notes for source review and clarification; the device outcome "
                   "remains unverified.")
        next_action = ("Review the associated sources and recorded excerpts, then verify missing "
                       "runtime context and device behavior in an authorized experiment before "
                       "claiming a diagnosis or fix.")
    else:
        finding = ("No recorded model evidence is available for this case. The public question "
                   "and its reported context can be reviewed, but no model response or technical "
                   "resolution is established.")
        next_action = ("Run an explicitly authorized experiment using version-matched sources "
                       "and verified runtime context; preserve the actual output and limitations.")
    existing_review = EXISTING_RECORDED_REVIEWS.get(case["id"])
    reviewed_content_matches = (
        existing_review is not None and len(runs) == 1
        and runs[0]["id"] == existing_review["run_id"]
        and hashlib.sha256(canonical_json({"case": case, "run": runs[0]}).encode("utf-8")).hexdigest()
        == existing_review["content_sha256"]
    )
    if reviewed_content_matches:
        finding = existing_review["finding"]
        next_action = existing_review["next_action"]
        limitations.extend(existing_review["limitations"])
    return {
        "id": analysis_id, "caseId": case["id"],
        "createdAt": created_at,
        "method": "RECORDED_EVIDENCE_REVIEW", "recordedRunIds": [run["id"] for run in runs],
        "sourceUrls": source_urls, "finding": finding, "limitations": limitations,
        "nextAction": next_action, "liveModelRun": False, "benchmarkStatus": "NOT_RUN",
    }
