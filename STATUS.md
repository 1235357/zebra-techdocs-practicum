# Current delivery status

Updated 2026-10-18 06:15 UTC. This is a development project, not a customer-accepted release.

## Run what exists

- `prototype/diagnostic/index.html`: self-contained deterministic UI scaffold. Open locally; isolated JS flow tests: `node prototype/diagnostic/test_flow.cjs`. Real browser UI acceptance remains incomplete.
- `prototype/retrieval`: executable public FAQ lexical retrieval and v0/v1 comparison. Follow its README. Six parser/ranking tests pass. On three known development cases both methods return the expected top result for 2/3; v1 fixes NFC ranking but regresses the reboot case.
- `experiments/source-chain/check_source_chain.py`: bounded live public link check. Recorded FAQ tutorial URL returns HTTP404; FAQ, Samples index and multi-activity page return HTTP200.

## Not completed

- Independent LLM answer experiments: not run; an explicitly authorized model channel is not yet verified. Do not treat retrieval results as model answer accuracy.
- End-to-end browser UI acceptance: not run successfully. Local preview connection refused; disallowed data URL stopped without bypass.
- Actual Zebra hardware/Android app execution: not run. No hardware connection established.
- Customer ticket evaluation: no authorized customer dataset loaded. Public FAQ development cases contain their answers and cannot be treated as held-out cases.
- Client approval, professor assessment, production deployment: not claimed.

## Next implementation gates

1. Resolve supported private preview and test actual user flow without bypassing browser restrictions.
2. Add auditable model input/output capture only through a confirmed authorized channel.
3. Preserve all baseline failures. Test title-aware or length-normalized retrieval without claiming generalization from tuned cases.
4. Obtain approved real cases and expert criteria before held-out customer evaluation.

No customer transcripts, private agreements, credentials or personal data are included in these development artifacts. Existing unrelated repository files are preserved.
