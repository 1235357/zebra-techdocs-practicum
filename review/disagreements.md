# First-review preservation and disagreement procedure

**Current state: NOT_RUN.** There are no genuine review pairs, disagreements, adjudications or expert confirmations in this delivery. An empty register is not evidence of reviewer agreement.

## Freeze before disclosure

The custodian prepares an opaque packet and records the actual information supplied to each rater. Default citation obligations reveal part of the condition, so the one-pass protocol records PARTIAL. A rater who sees the full mapping or other ratings records OPEN. Being in a fresh Chat does not itself establish experimental blindness or expert qualification.

For every first assessment, preserve its shared review row and complete 07 notes with `reviewed_at`, rubric hash binding and the required first-review receipt described in `intake-contract.md`. Store the exact first packet as an immutable private archive with a manifest of raw file hashes. Record a custody entry with `assessment_id`, run/reviewer IDs, frozen timestamp, rubric hash, archive hash/storage reference, known full-disclosure timestamp or explicit unknown, and exposure limits. This is operator evidence for inspection, not cryptographic proof of truthful timing.

Each bundle contains first assessments only, unique by run/reviewer. Do not replace an original score, rationale, expert state or critical flag when a later opinion changes. Receipt hashes bind the original review and notes. The tool checks those bindings and timestamps; it cannot prove that a rater had not previously seen another answer or score.

## Compare and adjudicate

1. Collect independently prepared first packets before sharing verdicts. Compare each dimension and the critical flag, rather than averaging or voting. A sole agent-assisted assessment stays PENDING and cannot establish inter-rater agreement.
2. For every difference, record a disagreement ID, case/run IDs, first-assessment IDs and archive hashes, disputed dimensions/critical flag, the exact original values/reasons, relevant output and source spans, and the unresolved issue. A source/version conflict and a difference in rubric interpretation are distinct causes.
3. Ask a named qualified human to adjudicate from the preserved evidence. Record their actual role, time, decision, rationale, applicable source version and remaining unknowns. No person, role, review or approval is invented. Model suggestions remain auxiliary.
4. Append a decision to the custody/disagreement register: decision ID, links to original assessments and prior decisions, adjudicator identity/role, decided_at, affected dimensions, upheld/revised/unresolved values, critical-error disposition, supporting evidence and reason. Keep the original first packets unchanged. If no qualified review or adequate evidence is available, leave the issue PENDING.
5. A changed rubric or reference criterion requires a separately versioned review bundle with its reason, affected cases, new rubric/source hashes and a `supersedes_assessment_id` link in the custody register. It does not retroactively turn a disputed first judgment into an undisputed one. A later expert's own shared row may be added under that expert's identity with truthful OPEN/PARTIAL limits and a real attestation; it does not mutate an agent's first PENDING row.

The manual case report presents the decision and links both the original disagreement and any resolution. Original critical flags remain visible even when an adjudicator overturns one with evidence. The validator's critical and score counts describe preserved first-review rows, not the final adjudicated outcome. Counts over several raters must not be represented as independent case counts or model accuracy.

## Release and ownership

Custody archives, answer-bearing references and real score records remain private until baseline generation is frozen and the coordinator authorizes release. Preserve the mapping separately from the rater packet. The public first-wave ledgers are empty; the procedure above is ready for later intake. The coordinator retains independent source/test/interface review and merge acceptance.
