# Public FAQ retrieval experiment (not a completed AI assistant)

This runnable standard-library baseline indexes 15 FAQ entries from the pinned DataWedge 15.0 public page. It retrieves evidence, not generated answers. No credentials, new packages, client documents, or device access are needed.

From this directory:

    python retrieve.py --refresh-public --question "DWDemo receives scans but my app does not."
    python -m unittest -v test_retrieve
    python run_comparison.py

The comparison script expects the repository's existing evaluation/pilot-case-contract.json two levels above this directory. Keep the fetched faq-cache.json local. Do not upload customer data or secrets.

Actual 2026-10-18 development results:
- v0: correct expected top result for DW-FAQ-001 and DW-FAQ-003; NFC case missed the top three.
- v1 removes common words: NFC rises to rank 1, but reboot case drops to rank 2. Overall top-1 remains 2/3. This is a regression, not a general improvement.
- Six isolated parser/ranking/input tests passed. These do not establish retrieval quality.

Both runs use the same three known, answer-containing FAQ development cases. They are NOT held-out customer tests and cannot estimate production answer accuracy. The v1 stopword adjustment was made after inspecting v0 failures. Both methods/results are preserved; neither is accepted as the final method.

Next: add a title-aware or length-normalized retrieval baseline and evaluate on a separately chosen development partition before touching held-out cases. Integrate a specifically authorized model channel, then log model inputs/outputs and compare answers with expert criteria. Model generation, browser UI acceptance, device testing, client acceptance and course acceptance remain unverified.
