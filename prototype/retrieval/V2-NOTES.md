# Retrieval v2: a small, measured development change

2026-10-18 UTC. Public DataWedge 15.0 FAQ was independently read again in the cloud browser. Its NFC, reboot and DWDemo sections remain present. This is not a test on a Zebra device.

## What changed
v0 and v1 combined headings and answer bodies. Long, broad answers could outrank the directly relevant question. v2 uses separate title/body token sets, square-root length normalization and a fixed 2:1 title weight. Repeating a word cannot raise its score. This is our experimental heuristic, not a Zebra-prescribed algorithm. It still cannot understand negation, synonyms, device compatibility or whether a citation entails a generated claim.

## Actual result
The same three development cases now retrieve the expected FAQ section at rank 1: 3/3, versus 2/3 for each previous version. Both old versions and their failures are retained. The change was designed after inspecting those failures: 3/3 is NOT held-out accuracy, customer success, LLM answer accuracy or evidence of generalization. Do not select a production method from this result.

18 isolated tests passed: 6 earlier tests plus 12 v2 tests covering heading priority, repetition invariance, invalid/oversized inputs, bounded result/corpus size, empty corpus, no overlap, deterministic ties, input preservation and inert input text. Synthetic fixtures test implementation only. The inert-text check is not a comprehensive prompt-injection test.

## Reproduce
From prototype/retrieval, using existing Python standard library:

    python retrieve.py --refresh-public
    python -m unittest -v test_retrieve test_retrieve_v2
    python run_v2.py

The cache stays local; the source hash in comparison_v2.json identifies the actual corpus used. A later refresh may change its hash and ranking. Scores are ranking heuristics, not confidence probabilities. The runner stores citations/ranks, never fabricates a generated answer.

## Still needed
Freeze a separate evaluation set and relevance judgments before further tuning; obtain authorized real questions and expert review. Actual model generation, supported browser UI acceptance, hardware testing, client acceptance and course acceptance remain NOT RUN / pending. No production deployment, customer posting or course submission occurred.

Official source: https://techdocs.zebra.com/datawedge/15-0/guide/faq/
