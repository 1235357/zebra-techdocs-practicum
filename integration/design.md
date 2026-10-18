# Module 08: integration intake and evidence preparation

Design version: 1.2. Scope: integration/ only. Shared data contract: 1.0.
Baseline: 072c98ba01698c0bbbe7d34227e46ef51fded37e.

## 1. Problem

Several independently produced modules must eventually support one reproducible TechDocs question-answering demonstration. An intact result archive, a passing unit test, an actual model answer, and an approved delivery represent different evidence. At this snapshot no upstream result handoff or frozen real-case set has been received. Module 08 will deliver executable input checks and a reproducible evidence structure now, and report the missing dependencies explicitly.

The current repository contains development FAQ retrieval, a context-completeness helper, and a deterministic diagnostic page. These are not the new module 04/05 deliveries. The supplied seed diagnostic snapshot also differs from main. This increment does not build a replacement assistant, collect questions, generate model answers, score them, post to forums, deploy, or merge a PR.

## 2. Technical plan

Build a Python standard-library CLI that inspects only explicitly supplied local result directories or ZIP files. It never extracts an archive, imports submitted code, executes submitted commands, follows URLs, or writes files. JSON reports go to stdout; callers choose whether to redirect that output.

The CLI pins the exact shared contract bytes, known base commits, expected module ownership and input hashes using an integration-specific configuration. The configuration is a receiver policy, not an amendment to the shared data contract. Unknown ownership and the unreceived frozen case-set identity remain null and produce BLOCKED. Do not infer module directories from their names.

Validate archive/directory safety, manifest membership and hashes, required handoff fields, contract version, base identity, input pins, and the declared changed paths. Preserve producer run status as a claim. Record the exact supplied package identity and separately record local checker observations. A complete valid package set permits manual content review; it never proves a real end-to-end run.

The required text-flow module IDs are 01, 02, 03, 04, 05 and 07. Module 06 is optional. A supplied optional bundle is still checked and rejected if invalid; omit it when it is not part of the proposed text integration. Required modules cannot be disabled by configuration.

No HTTP endpoint or model SDK is chosen here. The shared contract defines case, evidence, answer, run and review data, not a wire protocol. Actual adapter and UI commands remain dependencies on 04 and 05.

## 3. Alternatives

- Automatically import all files or cherry-pick other PRs: rejected because ownership, provenance, interface compatibility and permissions need review. This checker reads inputs without applying them.
- Build absent modules or call a new model API: rejected because 08 only owns integration and no new credentials, model costs or replacement implementation were authorized.
- Treat all PASS fields alike: rejected because submitted metadata cannot establish local execution or client approval.
- Hard-code guessed upstream ownership: rejected because this task package does not contain the other TASK.md files.
- Use a web service or a dependency-heavy schema framework: unnecessary for a small offline receiver. Standard-library Python is sufficient.
- Implement the optional EGM executable gate: out of scope for the product. Current work uses fresh artifact review as an autonomous adaptation and does not claim complete EGM source adoption or a passing EGM runtime certificate.

## 4. Detailed implementation

### Files and ownership

Create these files in integration/ only:

| File | Purpose |
| --- | --- |
| README.md | Current outcome, reproduction commands, exact status boundaries, intake instructions and file map. |
| design.md | This four-section design, including any reconciled revision. |
| contract-v1.reference.json | Byte-identical reference copy of the provided CONTRACT.json; no shared-interface edit. |
| module-ownership.json | Receiver configuration with unconfirmed ownership and case hash kept null. |
| check_readiness.py | Read-only bounded intake CLI and importable validation functions. |
| tests/test_readiness.py | Synthetic filesystem/archive tests of observable receiver behavior; no model evaluation. |
| tests/results.json | Actual command, cwd, environment, timestamp, exit code and log locations. |
| tests/logs/* | Raw locally observed test output; no invented execution. |
| acceptance.json | Current module preparation, upstream, E2E and approval states, with explicit blockers. |
| evidence-index.json | Exact hashes, producer/observation class, claims supported and limits of local evidence. |
| demo-script.md | Three real-case demo slots, startup dependencies, evidence capture and stop conditions. |
| release-checklist.md | Dot review and integration checklist; client/course approval remain separate. |
| review-packet.md | A short client/professor review structure with findings, evidence, failures and limitations. |
| reviews/* | Concise fresh artifact/code review results and reconciliation, without private sources or conversation. |

The complete isolated checker source satisfies the task's source-or-patch requirement for the current preparation increment. A result ZIP additionally contains a fixed-base patch, RESULT.md, handoff.json and MANIFEST.json. Only integration/ goes to the repository. The external handoff records the eventual exact commit SHA and PR URL; avoid embedding a self-referential commit identity inside that same commit.

### Command and Python interface

    python integration/check_readiness.py --config integration/module-ownership.json --contract integration/contract-v1.reference.json [--upstream 01=/absolute/result.zip ...]

Functions: inspect_bundle(path) returns a frozen in-memory file mapping plus package identity; validate_intake(config_path, contract_path, upstream_paths) returns a JSON-serializable report; main(argv=None) returns the process exit code. Exact internal helper names are a harmless implementation freedom.

Reject repeated --upstream IDs, unknown IDs, empty paths and malformed arguments. Do not discover sibling workspaces, read unstated inputs, or accept URLs. Relative explicit paths resolve against the caller's working directory. Filesystem inputs must be existing regular ZIP files or directories and must not themselves be symlinks.

Exit codes: 0 = package/pin checks passed and manual content review remains required; 1 = invalid provided package/contract; 2 = malformed CLI/configuration; 3 = missing required modules or unresolved pins. A FAIL takes precedence over BLOCKED. No exit code establishes final delivery approval.

### Configuration, version integration-intake-1

Top-level required fields:
- schema_version: string integration-intake-1.
- repository: exactly 1235357/zebra-techdocs-practicum.
- contract_version: string 1.0.
- contract_sha256: lowercase 64-hex SHA-256.
- accepted_base_commits: nonempty unique array of lowercase 40-hex commits.
- case_set_sha256: null until frozen, otherwise lowercase 64-hex.
- modules: object with exactly keys 01 through 07. Each value has allowed_prefixes (null or a nonempty unique list of relative directory prefixes ending in /), case_set_hash_key (null or a nonempty string), required_input_hashes (object mapping exact handoff input-hash keys to 64-hex hashes).
The required module IDs and resource bounds are constants, not user-disableable flags.

Unknown fields in this receiver config are errors. Case-set hash and each included module's case_set_hash_key must be pinned before intake passes. The global case hash must match the corresponding handoff.input_hashes entry. required_input_hashes keys must exist and match exactly; do not guess aliases or normalize source bytes. Missing pins or missing expected hash keys are BLOCKED; an actual mismatch is FAIL. A syntactically valid but unaccepted base is BLOCKED for manual reconciliation, not automatically rewritten.

### Safe bounded bundle reading

Bounds: at most 512 total entries, 8 MiB per uncompressed file, 32 MiB combined uncompressed content, 64 MiB ZIP source bytes, and 32 path components. Reject encrypted/unsupported archives or malformed ZIP data with a bounded diagnostic. Only stored and deflated ZIP compression are supported.

Use ZIP entry metadata and streamed bounded reads. Never call extract/extractall. Reject duplicate entry names, casefold collisions, file-versus-directory ancestor conflicts, symlinks and special Unix modes. Harmless directory entries are permitted. One enclosing directory is accepted only when all content belongs to it and its immediate contents have a MANIFEST.json; never search recursively for a convenient manifest or choose among multiple roots.

For directory inputs, walk without following links, enforce bounds incrementally and inspect lstat before opening. Reject symlinks, special files, files with multiple hard links, and casefold/file-ancestor collisions. Inspect each ancestor from the supplied root through the file. Use before/after file identity, size and mtime checks to detect cooperative edits during capture. This is not a hostile concurrent-filesystem sandbox. Do not claim cryptographic proof of origin.

Bundle-relative names must be nonempty POSIX paths: reject leading /, drive/UNC forms, backslash, colon, . or .. components, empty components, NUL/control characters and trailing space/dot components. Casefold uniqueness makes the intake portable to case-insensitive systems. These receiver path checks do not redefine shared application fields.

### Manifest and transport layout

Supported MANIFEST.json forms:
1. files object: {path: {bytes: integer, sha256: hash}}.
2. files array: [{path: string, bytes: integer, sha256: hash}].
Top-level descriptive metadata may be retained/ignored; file entries require the listed fields and reject malformed types. Reject duplicate JSON keys, NaN/Infinity, duplicate paths, boolean byte counts and non-UTF-8 JSON.

The manifest covers every regular file except MANIFEST.json itself. Compare exact membership, byte counts and hashes. Record the actual manifest hash separately. Required transport files: RESULT.md, handoff.json and tests/results.json. The latter must be valid JSON, but its format is producer-specific; record it as upstream_reported and do not invent a common test schema or promote it to local execution.

The declared changed_files must be unique canonical repository-relative file paths. Full-file payloads must be present at the same paths inside the bundle before intake can pass. Classification has this precedence: a manifest-declared file missing from the captured bundle, or any membership/byte/hash error, is FAIL; an otherwise intact manifest whose changed_files names absent full-file payloads is BLOCKED (FULL_PAYLOAD_MISSING), whether or not patches/ contains a patch. An empty changed_files array is valid metadata but BLOCKED (NO_CHANGED_FILES). This checker cannot infer deletion/rename intent or semantics from changed_files or opaque patches. A present renamed destination is treated as a proposed full-file addition/replacement, with deletion/rename semantics left to manual Git diff review. No operation discriminator is added to the shared contract. Each declared changed path is still ownership checked even if its bytes are absent. Across all included modules, exact equality, casefold equality and file-ancestor collisions (including casefolded ancestors) are FAIL. Overlapping ownership prefixes are allowed; conflicting declared files are not.

Files outside changed_files may only be the three transport metadata files, MANIFEST.json, or under tests/ and patches/. Other undeclared files produce BLOCKED pending classification. A patch under patches/ is opaque transport evidence; it is never treated as checked/applied code. Anything under tests/ is likewise transport material, not automatically exported. Results state precisely that only declared changed paths were scope-checked.

### Handoff checks

Require the existing delivery fields:
module_id, contract_version, base_commit, input_hashes, changed_files, run_status, blockers, proposed_branch, commit_sha, PR_url, customer_data_included.

Types: module_id is the exact two-digit string; versions match; base/commit SHAs use 40 lowercase hex; commit_sha and PR_url may be null. input_hashes is a string-to-64-hex object. changed_files is a unique string array; an empty array has the explicit BLOCKED classification above. run_status is PASS, FAIL, NOT_RUN or BLOCKED; blockers is a string array; proposed_branch is nonempty and cannot be main or refs/heads/main. customer_data_included must be the boolean false, described explicitly as a producer declaration rather than a content/privacy certification. Extra descriptive fields may be preserved without using them as authority.

A nonnull PR URL must identify HTTPS github.com/1235357/zebra-techdocs-practicum/pull/<positive integer>, with no userinfo, query or fragment. A claimed PR requires a nonnull commit SHA. Offline checking does not verify a remote commit, approval or linked account. Record producer blockers and non-PASS run status as BLOCKED for proposed integration readiness.

### Output invariants

Report schema integration-intake-report-1 contains:
- observed_at_utc, config_sha256, contract_sha256 and baseline policy.
- intake_status and missing_required_modules.
- per-module packaging_status, pin_status, reported_run_status, input identity, changed_files, checks and unresolved items.
- overall checks with explicit PASS/FAIL/BLOCKED/NOT_RUN.
- e2e.status always NOT_RUN with an explanation that this command only inspects inputs.
- dot_review.status always PENDING; customer_acceptance and course_acceptance always NOT_RUN.
- deliverable always false; suggested_next_action points to missing inputs or manual content review.
Do not let any producer fields override these invariants. Hash verification demonstrates consistent bytes, not correct answers, clean data, blind evaluation or real execution.

### Actual baseline checks and evidence

Inspect and run only the already retrieved immutable baseline/seed test code in fresh temporary copies. Record baseline and seed independently:
- main retrieval: test_retrieve + test_retrieve_v2 (18 tests).
- main context_check.py (6 tests).
- main diagnostic DOM stub (6 checks).
- supplied seed retrieval/context have matching test sources; seed diagnostic has distinct bytes and 10 checks.
A routine overlap may be reported once if exact shared inputs are proven identical; otherwise keep both commands. Never call these browser/device/model tests.

The checker’s tests run via:
    python -m unittest discover -s integration/tests -p 'test_*.py' -v
This is authorized local execution of our own reviewed test code, not of submitted bundles. Use temporary inputs and explicit synthetic labels. Raw failure output is retained when a test exposes a defect.

### Acceptance cases

A1: No upstream arguments and null case-set pin => BLOCKED/exit 3, six required IDs listed; real E2E NOT_RUN and deliverable false.
A2: Valid fully pinned synthetic directories for all six required modules => intake PASS/exit 0, absent optional 06 does not block, E2E still NOT_RUN and deliverable false.
A3: Equivalent ZIP and one-wrapper ZIP => same checks as directory, with exact archive/manifest identity.
A4: Changed/missing/unlisted bytes, duplicate JSON keys, malformed hashes/integers or wrong contract => FAIL.
A5: Unknown ownership, unknown case hash, missing hash key or unaccepted base => BLOCKED; wrong known input hash => FAIL.
A6: Path traversal, duplicate/casefold/ancestor collisions, links/special files, oversize inputs => FAIL before any extraction or submitted execution.
A7: Changed paths outside allowed ownership or conflicting across modules (casefold and ancestor included) => FAIL; manifest-valid missing full payloads, empty changed_files or undeclared nontransport files => BLOCKED. A manifest-declared absent file is FAIL regardless of patches. No rename/deletion inference is promised.
A8: Handoff PASS plus arbitrary submitted test code => code remains inert, no marker is created, and E2E/approval invariants stay unchanged.
A9: Producer BLOCKED/FAIL/NOT_RUN or nonempty blockers => integration intake BLOCKED even when package integrity passes.
A10: Valid missing-data demo script has three unfilled real-case slots and explicit constraints; no fabricated case/run IDs or model outputs.
A11: Own tests and inspected baseline tests have exact commands, environment, exit codes and raw logs; no unexecuted result is PASS.
A12: Final Git diff stays under integration/; ZIP manifest validates; independent branch/PR head is read back; no merge or production release.

### Review and stop conditions

Freeze this design, exact shared contract copy, receiver config and neutral review protocol before fresh comprehension, criticism and readiness review. Independent parallel review is an explicit scheduling adaptation; reports remain provisional until comprehension is reconciled. Implementation starts only after material design issues are resolved. New decisions that change these interfaces require a revised design and fresh relevant review.

Fresh code review uses current code and raw execution evidence, not the author’s assurances. Reconcile findings by concrete evidence. Final human dot review is separate and pending.

Deliver the independent preparation increment as a draft PR plus result ZIP when checks support it. Do not wait indefinitely or search other Chat workspaces for upstream work. Missing real cases, model access or accepted modules keep real integration unfinished and explicitly blocked. Access refusals are reported without switching channels to bypass them.

### Version 1.1 interface and capture clarifications

These definitions reconcile the fresh v1.0 comprehension, criticism and readiness findings; they govern ambiguous earlier prose.

Public Python types: inspect_bundle(path: str | os.PathLike) returns a frozen BundleSnapshot with files: Mapping[str, bytes] (read-only MappingProxyType) and identity: Mapping[str, JSON value] (read-only at the top level). It raises BundleError(ValueError) with a bounded diagnostic for invalid/unreadable inputs. validate_intake(config_path, contract_path, upstream_paths: Mapping[str, str | os.PathLike]) returns the report below for expected input/IO/JSON/ZIP errors. It does not execute or mutate any input. main(argv: list[str] | None) emits exactly one JSON object plus newline for validation and argument errors and returns report.exit_code. --help may print conventional help and exit 0. CLI duplicate IDs are rejected before conversion to the mapping; API keys must be 01–07.

The report has these mandatory fields (extra future fields must not weaken invariants):
- schema_version: integration-intake-report-1; observed_at_utc: ISO 8601 UTC string.
- config_sha256, contract_sha256: lowercase SHA256 or null when bytes could not be captured.
- baseline_policy: null when config invalid, otherwise {accepted_base_commits: string[], case_set_sha256: string|null}.
- intake_status: PASS|FAIL|BLOCKED; exit_code: 0|1|2|3. Invalid CLI/config => FAIL/2; invalid contract/bundle => FAIL/1; unresolved inputs => BLOCKED/3; otherwise PASS/0. FAIL precedes BLOCKED, configuration errors precede bundle checks.
- missing_required_modules: sorted string[]; modules: object keyed by supplied module ID.
- Each module: packaging_status and pin_status (PASS|FAIL|BLOCKED|NOT_RUN), reported_run_status (PASS|FAIL|BLOCKED|NOT_RUN|null), input_identity (object below or null), changed_files: string[], checks: check[], unresolved: string[] of non-PASS check codes. Packaging status concerns capture, metadata and full payload representation; pin status concerns receiver ownership, base and input identities. Producer run claims remain a separate check.
- checks: overall check[]; every check is {code: nonempty string, stage: packaging|pins|producer|policy, status: PASS|FAIL|BLOCKED|NOT_RUN, detail: string}. Each detail is bounded to 800 characters; no input file contents are copied into it.
- e2e: {status: NOT_RUN, reason: string}; dot_review: {status: PENDING}; customer_acceptance and course_acceptance: {status: NOT_RUN}; deliverable: false; suggested_next_action: string. All fields appear even on configuration/argument errors.

Bundle identity: {source_kind: zip|directory, archive_sha256: hash|null, content_sha256: hash, manifest_sha256: hash|null, file_count: integer, total_bytes: integer, wrapper_root: string|null}. Archive digest covers the exact ZIP bytes; directory archive_sha256 is null. Content identity covers all captured regular files including MANIFEST.json after the optional wrapper is stripped: sorted records [{path,bytes,sha256}, ...], serialized with json.dumps(records, sort_keys=True, ensure_ascii=True, separators=(",", ":")), UTF-8 encoded, then SHA256. This is a captured-byte identity, not proof of stable origin. A directory and corresponding ZIP have the same content_sha256 when their logical contents match, while archive identities differ. Invalid capture has null identity rather than an invented partial identity.

All resource counts and depths are measured on raw paths before wrapper stripping, and explicit directory entries count toward 512. For directory entries/prefixes only, permit and remove exactly one trailing slash before validating components; all other empty components remain invalid. Validate raw names before choosing a wrapper. Apply casefold checks to every explicit and implied directory spelling as well as files. Directory input may also have one wrapper with the same rule. Empty/unrelated directories prevent wrapper selection unless under that one root.

Before parsing config/contract, read at most 256 KiB each from a regular non-symlink file. Use the same duplicate-key, UTF-8 and finite-number rules as bundle JSON; handle excessive nesting/number conversion as input errors. The exact current contract bytes must match the configured SHA256 and contract_version.

ZIP metadata is preflighted before ZipFile construction: capture no more than 64 MiB source bytes, locate a conventional EOCD with its comment ending exactly at EOF, reject multidisk and ZIP64, bound directory entry count to 512 and central directory bytes to 2 MiB, and walk the central directory headers with a 512-entry cap before allowing Python's zipfile parser to construct member objects. Reject malformed or inconsistent record counts/sizes. ZIP64 is an explicit first-version limitation; with the stated small file bounds it is unnecessary. Inspect orig_filename as well as filename to reject NUL truncation. Use bounded member reads and reject declared sizes that disagree with actual bytes.

A11 source identity is recorded before execution in tests/baseline-results.json: main at the fixed commit and the task ZIP at its actual archive SHA256, plus SHA256 of every executed source/input. Sources live in the authorized local work/base and task08-input/seed captures during this session; reproduction uses an isolated checkout or copy. The review packet's predicted test counts are not execution evidence. Unavailable runtimes/sources are BLOCKED and never fabricated.

Implementation precision from behavioral checks: JSON nesting is limited to 128 object/array levels before parsing (brackets in strings do not count). URL-shaped upstream arguments are malformed arguments, FAIL with exit 2, before any filesystem access. These make the already specified bounded-JSON and no-URL policies explicit.

### Version 1.2 bounded-stream and metadata refinement

A confirmed code-review counterexample showed that ZipExtFile can truncate to an understated declared length. The implementation must validate actual stored length or the entire bounded raw DEFLATE stream, require its EOF with no trailing/unconsumed compressed bytes, and compare actual decoded length and CRC with the declaration. Opening through ZipFile may validate names/overlaps; its capped read is not sufficient evidence of actual size. This implements the existing declared/actual-size requirement.

To prevent the measured path-prefix allocation amplification before registry construction, the path registry stores component nodes without cumulative-prefix copies; each canonical raw or declared path is limited to 4096 UTF-8 bytes and each handoff changed_files array to 512 paths. These are explicit receiver limits; unsupported oversized paths fail intake. They do not alter shared case/evidence/run objects. This refinement receives current independent review with the code and regression evidence.

Implementation reference: Python 3.12 zlib documentation describes max_length, eof, unused_data and unconsumed_tail: https://docs.python.org/3.12/library/zlib.html . These APIs support bounded full-stream checks; the actual receiver behavior is established by the included test evidence.
