# Test correction: actual JSON decoder recursion exhaustion

## Preserved initial result

The root's initial command was:

```bash
python -m unittest discover -s review/tests -v
```

It ran 57 methods on CPython 3.12.14 and exited 1 with one failing subtest: the 5,001-character token containing 2,500 nested arrays did not cause validate_bundle to raise ValidationError. The initial logs were not modified by this correction.

| Initial evidence | SHA-256 observed during correction |
|---|---|
| unittest-initial.stderr.log | ac68b351effaf3c6a8984db5ba3299ab71640a2c328b1518684a985afc88c833 |
| unittest-initial.stdout.log | e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855 |
| unittest-initial.json | ee546094250efbee6219149362872ec78d22c6454990c5161e448b46132b9640 |

## Diagnosis against the frozen contract

The contract requires rejection of **actual decoder recursion exhaustion**. It defines a 256-character JSON number-token limit, file/aggregate byte limits, and error-envelope requirements, but no fixed maximum JSON nesting depth.

Independent stdlib-only probes, without reading validator source, observed:

- Interpreter: /opt/codex/runtimes/codex-primary-runtime/dependencies/python/bin/python, CPython 3.12.14.
- sys.getrecursionlimit() initially returned 1000.
- The active scanner was <class '_json.Scanner'>.
- That C decoder accepted arrays nested to depth 2500 and 4000.
- After temporarily setting the Python recursion limit to 256, the C decoder still accepted depth 320.
- The stdlib Python fallback scanner, json.scanner.py_make_scanner, under that same temporary limit of 256, raised RecursionError with “maximum recursion depth exceeded” at depth 320.
- The Python recursion limit was restored to 1000 after each controlled probe.

Therefore, the original subtest assumed an unpublished depth cap and did not establish its intended exhaustion precondition. Its failure did not demonstrate mishandling of RecursionError by the validator.

## Correction

Only review/tests/test_validate.py was changed:

1. Removed the fixed-depth token from the unconditional malformed-number/token rejection list.
2. Kept all declared nonfinite, numeric-overflow and 256-character number-token boundary expectations.
3. Added a controlled exhaustion check within the same existing test method. It uses the real stdlib Python fallback scanner with recursion limit 256 and depth 320, and first asserts that json.loads of the constructed payload actually raises RecursionError.
4. Under that identical scanner/budget, asserts validate_bundle raises the public ValidationError.
5. Executes the actual CLI entrypoint through runpy in an isolated subprocess configured with the same scanner and budget. The wrapper independently verifies exhaustion before entering the CLI. The existing assertions require exit 2, the exact FAIL/error envelope, nonblank diagnostics and no traceback or partial report.
6. Restores scanner, cached default decoder and recursion-limit state. The API test explicitly checks restoration; the subprocess restores them in finally before exit.

This does not impose a new production nesting cap. Acceptance of otherwise valid deep JSON by the active C decoder remains unconstrained. The scanner substitution is explicitly a controlled parser-exhaustion test, not evidence that the default C decoder fails at that depth.

No validator, rubric, intake contract or design file was edited. Validator source was not read to author this correction.

## Targeted verification

Working directory: /workspace/scratch/cff78252f7f0/module07

```bash
python -m unittest review.tests.test_validate.ValidateContractTests.test_nonfinite_overflow_oversized_numbers_and_decoder_recursion_are_input_errors -v
```

Observed exit code: 0. Combined tool-returned command output:

```text
test_nonfinite_overflow_oversized_numbers_and_decoder_recursion_are_input_errors (review.tests.test_validate.ValidateContractTests.test_nonfinite_overflow_oversized_numbers_and_decoder_recursion_are_input_errors) ... ok

----------------------------------------------------------------------
Ran 1 test in 0.390s

OK
```

The test method count remains 57. The full corrected suite has not been rerun by this worker; root will perform and preserve that final run. All inputs remain invented structural fixtures, not real model-evaluation records.
