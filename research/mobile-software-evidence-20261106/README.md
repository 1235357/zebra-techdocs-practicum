# Two mobile-software questions with version-bounded evidence

This development snapshot contains two real questions from a supplied October 26, 2026 Zebra Developer Forum archive. It adds question paraphrases, current captures of the cited official documentation, analysis boundaries, and a portable offline validator. It is not a live forum crawl, verified repair, training-ready answer set, representative sample, or model evaluation.

## Cases

- **TC26 / EMDK for Xamarin:** the question reports scanner inactivity after obtaining BarcodeManager. The linked 7.0 tutorial describes a longer scanner lifecycle. Missing surrounding code and installed versions prevent a root-cause or successful-fix conclusion. [Question](https://developer.zebra.com/content/zebra-tc26-scanner-does-not-scan-when-config-changed-code-xamarin) · [Versioned tutorial](https://techdocs.zebra.com/emdk-for-xamarin/7-0/tutorial/barcodeapitutorial/)
- **DataWedge MultiBarcode:** the author reports 8.1.39. The current 8.1 page separately identifies some UI changes under 8.1.45 and a licensing condition for Professional-series devices. Device and entitlement details remain missing, so the absent option is not established as a licensing defect. [Question](https://developer.zebra.com/forum/25681) · [Versioned documentation](https://techdocs.zebra.com/datawedge/8-1/guide/about/)

Independent source review supported these two paraphrases and version boundaries on November 6, 2026. That review is not domain-expert signoff, device reproduction, or proof of an answer. All such states remain explicit in the dataset. Independent RFID SDK/reader questions are excluded even if they run on a TC26/Android host.

## Files

- `dataset.json`: two in-scope preliminary analyses, evidence joins, version roles, missing evidence, and source digests.
- `question-only.json`: deterministic question paraphrases and question-reported facts only, frozen by a separate reviewed content digest. It excludes replies, analysis, and the documentation-derived 8.1.45 threshold. These are not original verbatim question bytes or blind-holdout material.
- `sources.json`: two successful November 6 official-source acquisition receipts. Current versioned URLs do not reconstruct the historical page at the time of each question.
- `validate.py` and `tests/`: standard-library checks for the fixed snapshot, conservative scope, evidence bindings, question-only separation, and source-file integrity.
- `MANIFEST.json`: digests of this directory's regular source files. The GitHub workflow is bound separately by the commit and publication package manifest.

From the repository root, run:

    python -B research/mobile-software-evidence-20261106/validate.py
    python -B -m unittest discover -s research/mobile-software-evidence-20261106/tests -p 'test_*.py' -v

Repeat with `python -B -O` to check that optimization does not disable guards. The exact source-file allowlist rejects unlisted files, including nested manifests and bytecode-directory contents; use the documented `-B` commands. No installation, network, credentials, source execution, database, model call or hardware is required. The workflow uses read-only permissions and the same pinned official actions already used by this repository; it has no deployment or publication step.

The validator proves only consistency of this declared snapshot. It cannot authenticate the publisher, reconstruct omitted source files, establish licensing on a device, or decide answer correctness. Complete raw forum captures and official HTML are not redistributed. Short official quotes remain within 25 words per source; SHA-256 and source URLs preserve the acquisition boundary without copying full content.

This directory is independent of the app runtime and does not alter the demo's seed, existing case contracts, application routes, main branch, production configuration or current model results. It does not activate a hosted UI. Any deployment, merge or customer delivery is a separately verified step.
