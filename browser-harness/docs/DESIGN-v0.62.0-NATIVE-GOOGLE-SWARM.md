# Zebra TechDocs Assistant v0.62.0 — Native Google Antigravity Swarm Engine & 4-Tab Swarm UI

> **Self-Contained Design Specification — Revision 3 (`DESIGN-v0.62.0-NATIVE-GOOGLE-SWARM.md`)**
> Strictly conforms to the 4-part EGM structure (**1. Problem**, **2. Technical Plan**, **3. Alternatives Considered**, **4. Implementation Plan**). Pure vanilla ES modules, zero external dependencies, strict MV3 CSP compliance, zero inline styles, zero `.innerHTML`, $0/month local-first browser architecture.

---

## 1. Problem

`Zebra TechDocs Assistant v0.61.0` runs a sequential, single-lane 9-stage pipeline (`PLANNER` → `COLLECTOR` → `TECHDOCS_SCOUT` → `RETRIEVER` → `ANALYST` → `GOLDFISH_REVIEWER` → `QUALITY_GATE` → `PATTERN_ANALYST` → `WRITER`) whose internal collaboration is opaque, non-steerable mid-run, and lacks iterative peer review on contested findings:

1. **No Shared-Board Multi-Agent Runtime**: Users cannot inspect a live `#seq` message board, view isolated worker transcripts, switch a worker's model while keeping its conversation, message one worker privately outside the board, pause/resume/kill individual workers, or scrub a weighted `@mention` interaction graph.
2. **Two Verified Live `c3dgx0` Accuracy Residuals (`v0.61.0`, `nvidia/Qwen3.8-Flash-Next-FP4-Local`)**:
   - **`ADHOC-real-eb-btnbar1`**: `E1.facts` is `"e.g. buttonBar1.show();"` (23 chars). `isSubstantiveQuote()` (`domain-skills.mjs:741`) tokenizes with `/[A-Za-z0-9_./:-]{2,}/g`, yielding only `["e.g.", "buttonBar1.show"]` (2 tokens < 3). That rejected `C1`, `G1` (even though `G1`'s second citation `E3` was 114 chars, 8 tokens, and marked `SUPPORTED` by `5B_CLAIM_CRITIC`), and `G2` (`rejectedClaimCount: 3`), leaving the independent reviewer with zero surviving citations (`agent-orchestrator.mjs:1779` drops any claim where `!vc.quotesValid`) and blocking promotion even though both roles agreed `REVIEW_CANDIDATE`.
   - **`ADHOC-real-dw-getstatus`**: `E3.facts` leads with `"Returns a String of the name of the active DataWedge Profile"` above `EXTRA NAME: "com.symbol.datawedge.api.RESULT_SCANNER_STATUS"` and scanner states (`WAITING`, `SCANNING`, `IDLE`, `DISABLED`, `CONNECTED`, `DISCONNECTED`). The deterministic linter (`doc-linter.mjs:657`) already detects `copy-pasted-return-mismatch` (`HIGH`), yet `agent-orchestrator.mjs` never feeds linter findings into analyst/reviewer prompts, so working Java send/receive snippets overshadowed the wrong Return Values prose and both roles returned `NO_CHANGE`.
3. **No Per-Worker Quota Pause, Turn Guard, or Stall Watchdog**: HTTP `429`/quota responses currently cannot cleanly pause one worker without retry risk, and there is no `park_guard` preventing a worker from ending its turn while unread `@mentions` await it.
4. **No Portable Swarm Trace / Replay Surface**: Users without an AI API key cannot step, play, filter, or inspect a real multi-agent run across Overview, Board, Members, and Graph views.

**Goals for `v0.62.0`**:
- Implement a faithful local **1:1 Google Antigravity Swarm engine** (`extension/swarm/`) mirroring the 4-tool contract (`swarm`, `post_message`, `read_board`, `swarm_wait`), 4-way `Sees()` visibility, `MentionsIn()`, strict `catchUp` wake engine, `park_guard` (`maxParkBlocked=3`), non-retrying `quota_pause`, `RateLimiter` (`10/s`, burst `600`), and exact 4-file export/import schema (`swarm.json`, `board.jsonl`, `members.json`, `plan.json`).
- Resolve both `v0.61.0` accuracy residuals through **deterministic citation/linter hardening plus native `@case-<k>` ↔ `@verifier` board peer review**, without weakening verbatim quote integrity or negative-control restraint.
- Ship the **4-tab 1:1 Swarm UI** (`Overview | Board <N> | Members <M> | Graph`) inside a new 5th primary tab (`Swarm`) matching Sunlit Paper 2.0 / Midnight Ink 2.0 across all 8 `(theme, scheme)` modes and `1280px` / `760px` / `380px` / `360px` widths with zero `.innerHTML`, zero inline styles, and zero banned-jargon leaks.
- Bridge completed Swarm runs losslessly into `zebra-egm-harness-run/v1` so `Knowledge Map`, `Report & Replies`, `Exports`, and human adjudication continue working unchanged.

**Non-Goals**: No server/Spanner backend ($0/mo constraint), no OS git worktrees inside MV3, no modification of historical `research-platform/` 54-case reports/PDFs/spreadsheets, and no modification of the historical Dec 7 PDF (`build_final_vercel_portal.py:317`).

---

## 2. Technical Plan

### 2.1 Architecture, Module Layout & Acyclic Dependency Graph

`v0.62.0` adds exactly **7 zero-dependency runtime files** under `browser-harness/extension/swarm/`, growing both CWS Pure and Firefox MV3 ZIPs from **`46` → `53` exact entries** (verified: 37 traced JS + 9 static = 46; + 6 `.mjs` + `swarm/swarm.css` = 53):

```text
domain-skills.mjs / doc-linter.mjs / harness-hooks.mjs / official-document-*.mjs / llm-provider.mjs / harness-run-store.mjs
          ▲                                                                              ▲
          │                                                                              │
  swarm-board.mjs ◄── swarm-wake.mjs ◄── swarm-tools.mjs ◄── swarm-runtime.mjs ◄── agent-orchestrator.mjs
          ▲                                                          ▲                      ▲
          └──────────────── swarm-ui.mjs ◄── swarm-recorded-run.mjs  └─── console-ui.mjs ───┘
```

*(Strictly acyclic: `swarm-board.mjs` has zero sibling imports — URL validators are injected via `ctx`; `swarm-wake.mjs` imports only `swarm-board.mjs`; `swarm-tools.mjs` imports `swarm-board.mjs` + `swarm-wake.mjs` + `llm-provider.mjs` presets — `sharedDataBoundaryRule` is injected via `ctx`; `swarm-runtime.mjs` imports `swarm-board/wake/tools` + existing repo modules; `swarm-ui.mjs` imports read-only helpers from `swarm-board.mjs`, `universe-model.mjs`, `studio-art.mjs`, and `swarm-recorded-run.mjs`; `console-ui.mjs` wires `agent-orchestrator.mjs`, `swarm-runtime.mjs`, and `swarm-ui.mjs`.)*

| File | Responsibility |
| --- | --- |
| `extension/swarm/swarm-board.mjs` | Pure schemas, `Sees()` 4-way visibility, `MentionsIn()`, `ChannelsAt()`, validators, `RateLimiter`, IDB (`7` stores incl. `meta` + `by_request_id` index), single-tx writer mutex, `recoverInterruptedSwarms()`, 4-file bundle I/O |
| `extension/swarm/swarm-wake.mjs` | 3 orthogonal states, `EVENT_ROSTER_CHANGED` (2) / `EVENT_MESSAGES_APPENDED` (1), deadlock-free `evaluateLocked`, strict `catchUp` excluding `isFirstBriefTarget`, `pendingRing` + coalesced flush, `park_guard` (`PARK_GUARD_CAP`), non-retrying `quota_pause` |
| `extension/swarm/swarm-tools.mjs` | Exact 4-tool contract (`swarm` w/ 8 actions, `post_message`, `read_board`, `swarm_wait`), JSON-action fallback parser, `SHARED_DATA_BOUNDARY_RULE` + prompt-injection escaping |
| `extension/swarm/swarm-runtime.mjs` | Deterministic `@coordinator` driver + `@scout`, `@docs`, `@case-<k>`, `@verifier` (cross-model, `fork` banned!), `@patterns`, `@monitor` watchdog, `plan.json` Overview v2, `runRecord` bridge |
| `extension/swarm/swarm-ui.mjs` | 4-tab 1:1 Swarm UI (`Overview`, `Board <N>`, `Members <M>`, `Graph`), `Raw` toggle, steering composer, model switcher, DM modal, transcript drawer, ARIA SVG graph + replay scrubber, scoped keyboard shortcuts |
| `extension/swarm/swarm.css` | Scoped `@layer components` Sunlit Paper 2.0 / Midnight Ink 2.0 styles across 8 `(theme, scheme)` modes, `1280/760/380/360px`, forced-colors, reduced-motion |
| `extension/swarm/swarm-recorded-run.mjs` | Real-run bundle slot for `Preview Recorded Swarm` (`RECORDED_SWARM_AVAILABLE = false` until Wave 2 records live `c3dgx0` trace with dev tokens redacted to `local_lab_redacted`) |

### 2.2 Complete Cross-Wave Exported API Contracts (Result Envelope)

All mutating kernel/tool/runtime calls return a consistent result envelope or throw only on programmer misuse/corrupt state (explicitly marked below):
```ts
type Result<T> = { ok: true; data: T } | { ok: false; errorCode: string; error: string };
```

#### 2.2.1 `extension/swarm/swarm-board.mjs`
- Constants:
  - `SWARM_DB_NAME = 'zebra-egm-swarm-v1'`, `SWARM_DB_VERSION = 1`
  - `MAX_BRIEF_BYTES = 262144`, `MAX_POST_BYTES = 65536`, `DEFAULT_READ_LIMIT = 20`
  - `MAX_BUNDLE_BYTES = 10_000_000`, `MAX_BUNDLE_MESSAGES = 5000`, `MAX_BUNDLE_MEMBERS = 200`, `MAX_BUNDLE_TASKS = 500`
  - `DEFAULT_LIVE_WORKER_CAP = 12`, `DEFAULT_HELPER_CAP = 2`
- Pure helpers:
  - `validateWorkerName(name, { allowCoordinator = false } = {})` → `{ ok, normalized, errorCode, error }`: length `1..24`, `/^[a-z0-9][a-z0-9_-]*$/`, reserves `'all'`, `'user'`, `'coordinator'` (allowed iff `allowCoordinator === true`), and prefix `/^coordinator-/`. Enforced identically at tool and board layers.
  - `validateChannelName(name)` → `{ ok, normalized, errorCode, error }`: length `1..24`, `/^[a-z][a-z0-9-]{0,23}$/`, reserves `'main'`, `'all'`, `'here'`.
  - `expandWorkerNames(baseName, n = 0, tasks = null)` → `Result<string[]>`: `n === 0` derives `tasks?.length || 1`; if both `n >= 1` and `tasks` supplied, requires `n === tasks.length`; single worker returns `[baseName]`; group returns `[`${baseName}-1`, ..., `${baseName}-${count}`]`; re-runs `validateWorkerName()` on every name.
  - `formatLocalTimestamp(date = new Date())` → `'YYYY-MM-DD HH:MM:SS'`.
  - `parseMentions(text)` → `{ ok, memberMentions: string[], channelMentions: string[], mentionsAll: boolean, errorCode?, error? }`: skips fenced (` ``` ` / `~~~`) and matching-length inline backtick spans; requires word boundary (start or prev char not `[A-Za-z0-9_-]`); case-insensitive; `@#main` returns `{ ok: false, errorCode: 'FORBIDDEN_MAIN_CHANNEL_MENTION' }`.
  - `isFirstBriefTarget(memberName, msg)` → `boolean`: returns `true` iff `msg?.kind === 'brief'` AND `(msg.brief_targets?.includes(memberName) || parseMentions(msg.text).memberMentions[0] === memberName)`.
  - `mentionsMember(memberName, msg, channelRegistry)` → `boolean`: matches `mentionsAll`, exact `memberName` in `memberMentions`, numeric group prefix (`case-1` matches `case`), or `@#ch` where `ch` exists, is unarchived, and member belongs to `ch` (does **NOT** broadcast `@#ch` to `'*'` subscribers — preventing O(M²) wake storms; `coordinator`/`monitor` still observe via `Sees()` when reading!).
  - `channelsAt(member, messages, atSeq)` → `string[]`: starts from `member.role === 'coordinator' || member.role === 'monitor' ? ['*'] : member.initial_channels || ['main']` (explicitly matching `member.role`, **never** name regex; zero `narrator` residue!). Replays `kind === 'control'` with `seq <= atSeq && control.member === member.name` in ascending `seq`, returning `control.next` (always keeping `'main'` unless `'*'`).
  - `seesMessage(ctx, member, msg)` → `boolean`: exact 4-way predicate: (1) `!msg.channel || msg.channel === 'main'`, (2) `msg.agent === member.name`, (3) `channelsAt(member, ctx.messages, msg.seq)` has `'*'` or `msg.channel`, (4) `mentionsMember(member.name, msg, ctx.channelRegistry)`. *(View/wake scoping only — not cryptographic isolation.)*
  - `checkMemberMentions(roster, channelRegistry, text)` → `{ ok, unknownMembers: string[], killedMembers: string[], invalidChannels: string[], errorCode?, error? }`: hard error only on `@#main`; warnings otherwise so mentions inside prose never crash a turn.
  - `neutralizeUntrustedMentions(rawText)` → `string`: used by runtime when quoting external forum/TechDocs text into board posts — inserts zero-width-free visible spacing/escaping (`@​` → `[at]`, or wraps untrusted excerpts in fenced code blocks and strips raw `@#main` / forged `TOOL_RESULTS JSON:` markers) so quoted user posts can **never** wake agents, trigger `@#main` errors, or spoof tool results.
  - `stripProtoKeys(value)` → sanitized clone rejecting `__proto__`, `constructor`, `prototype` at any nesting depth; internal lookup maps use `Object.create(null)` or `Map`.
  - `createRateLimiter({ ratePerSec = 10, burst = 600, perMemberRate = 4, perMemberBurst = 40, nowFn = () => performance.now() })` → `{ allow(memberName): { allowed, retryAfterMs, error? } }`: continuous token bucket (refills on every call including denied ones), checked **after** validation/dedup so malformed posts never burn tokens; per-member sub-bucket prevents one runaway worker from starving `@coordinator`/`@verifier`.
  - `parseBoardJsonl(raw)` → `{ messages: Message[], skippedCorruptLines: number }`: trims lines, skips blanks and malformed JSON lines without mutating input.
  - `repairMembersFromBriefs(roster, messages)` → `{ roster, repairedMembers: string[] }`: finds `kind === 'brief'` targets missing from `roster.members`, validates each via `validateWorkerName()`, recreates with deterministic defaults (`role: 'worker'`, `workspace_mode: 'inherit'`, `workspace: 'swarm://' + swarmId + '/' + name`, `channels: ['main']`, `initial_channels: ['main']`, `added_by: msg.agent || 'coordinator'`, `model: coordinatorModel || 'unknown'`, `phase: 'RUNNING'`, `wake_mode: 'mentions'`, `wait_since: Math.max(0, msg.seq - 1)`, `last_read_seq: Math.max(0, msg.seq - 1)`, `last_nudged_seq: 0`, `last_post_seq: 0`, `last_park_blocked_seq: 0`, `brief_seq: msg.seq`).
- Store & Bundle I/O:
  - `createSwarmStore({ indexedDB = globalThis.indexedDB, locks = globalThis.navigator?.locks, inMemory = false } = {})` → returns:
    - `createSwarm({ swarmId?, title, goal, linkedRunId?, coordinatorModel, providerPreset, baseUrl })` → `Promise<Result<SwarmAnchor>>`
    - `getSnapshot(swarmId)` → `Promise<SwarmSnapshot | null>` (`{ anchor, title, messages, members, plan, meta, readOnly }`)
    - `listSwarms()` → `Promise<SwarmSummary[]>`
    - `appendMessage(swarmId, msgInput, { rateLimiter, validate? })` → `Promise<Result<{ message: Message; deduplicated: boolean }>>` — single readwrite tx across `['swarms', 'messages', 'members', 'meta']`, **O(1)** `by_request_id` index lookup BEFORE rate-limit/seq increment, preserves caller-supplied `request_id` across retries!
    - `transact(swarmId, storeNames, syncMutator)` → `Promise<any>` — serialized via Web Lock `'zebra-egm-swarm-lock-v1'` (aligned cleanly alongside `HARNESS_LOCK_NAME = 'zebra-egm-harness-lock-v1'` in `harness-run-store.mjs:17` — never nested!) + in-process promise mutex; strictly synchronous mutations inside open IDB `{ durability: 'strict' }` tx (zero non-IDB awaits inside tx!).
    - `appendTranscriptTurn(swarmId, memberName, turn)` / `getTranscript(swarmId, memberName)`
    - `putScratchpad(swarmId, memberName, data)` / `getScratchpad(swarmId, memberName)` / `deleteScratchpad(swarmId, memberName)`
    - `setMeta(swarmId, key, value)` / `getMeta(swarmId, key)`
    - `recoverInterruptedSwarms({ locks })` → `Promise<{ skippedActiveLock: boolean; recovered: Array<{ swarmId: string; pausedMembers: string[] }> }>` — mirrors `recoverInterruptedRuns()` (`harness-run-store.mjs:341`): on reload, transitions orphaned `wake_mode === 'working'` / `phase === 'RUNNING'` members in unlocked active swarms to `stopped_reason: 'RECOVERED_AFTER_RELOAD'`, `wake_mode: 'mentions'`.
    - `deleteSwarm(swarmId)` / `close()`
  - `exportSwarmBundle(snapshot)` → `{ schema: 'zebra-swarm-bundle/v1', files: { 'swarm.json': string, 'board.jsonl': string, 'members.json': string, 'plan.json': string } }` (zero API keys ever exported; note `members.json` includes optional `provider_preset` and validated `base_url` — omitting any credential!).
  - `importSwarmBundle(bundleFiles, { store, sanitizeDevTokens = false, urlValidators = null, isPermittedEndpoint = null, allowedPresets = null })` → `Promise<Result<{ swarmId: string; skippedCorruptLines: number; repairedMembers: string[] }>>`:
    - Enforces `MAX_BUNDLE_BYTES` (10 MB), `MAX_BUNDLE_MESSAGES` (5,000), `MAX_BUNDLE_MEMBERS` (200), `MAX_BUNDLE_TASKS` (500).
    - Runs `stripProtoKeys()` on every parsed object **and** strips credential-like keys (`apiKey`, `api_key`, `authorization`, `token`, `secret`) across all 4 files.
    - Throws/rejects on malformed `members.json` / `swarm.json` / `plan.json` (while `parseBoardJsonl` skips corrupt lines with visible warning count); enforces every `board.jsonl` `seq` is a **unique positive safe integer** (`Number.isSafeInteger(seq) && seq >= 1`).
    - Refuses `swarm_id` collision (never overwrites an existing local swarm unless caller explicitly deletes first, matching silent non-overwrite semantics at `harness-run-store.mjs:626-636`).
    - Re-validates every member name via `validateWorkerName()` (only root coordinator uses `{ allowCoordinator: true }`), validates `members.json` `base_url` via injected `isPermittedEndpoint` (wired to `isPermittedEndpointUrl()` from `llm-provider.mjs`), allowlists `provider_preset` against `allowedPresets` (plus `'local_lab_redacted'` for read-only recorded previews), validates `workspace` matches `/^swarm:\/\/[A-Za-z0-9_-]{1,64}\/[a-z0-9_-]{1,24}$/` (zero `..` traversal!), validates `control.{op,member,prev,next}` (non-coordinator members cannot inject `'*'`, `'main'` cannot be removed), and validates structured URL fields (`plan.tasks[].targetUrl` / `sourceUrl`) using injected `urlValidators` (wired in `swarm-runtime.mjs` to `officialLocator` from `official-document-intake.mjs:10`, `normalizeForumUrl` from `forum-author-intake.mjs:23`, and `isAdHocSourceUrl` from `domain-skills.mjs:157`, **stripping any safe `#fragment` before calling `officialLocator()`**!) — **without** blocking legitimate doc-quoted prose URIs (like `http://schemas.android.com` or `content://`) or `supportcommunity.zebra.com` inside message text!
    - Marks imported swarm `read_only: true` with empty `transcripts`.
    - When `sanitizeDevTokens = true`, scrubs **all 6 `FORBIDDEN_DEV_TOKENS`** (`192.168.`, `c3dgx0`, `127.0.0.1`, `localhost`, `northwestern.edu`, `classic-harness.html`) across **all 4 serialized files** (`swarm.json`, `board.jsonl`, `members.json`, `plan.json`), mapping internal presets like `campus_c3dgx0` → `local_lab_redacted`.

#### 2.2.2 IndexedDB Schema (`zebra-egm-swarm-v1`, **7 Object Stores**)

1. `swarms` (`keyPath: 'swarm_id'`): anchor (`version: 1, backend: 'local', swarm_id, created_at`), `title`, `updated_at`, `head_seq`, `status`, `linked_run_id`, `read_only`.
2. `messages` (`keyPath: ['swarm_id', 'seq']`, indexes: `by_swarm` on `'swarm_id'`, unique `by_request_id` on `['swarm_id', 'request_id']`).
3. `members` (`keyPath: ['swarm_id', 'name']`, index `by_swarm` on `'swarm_id'`).
4. `plans` (`keyPath: 'swarm_id'`).
5. `transcripts` (`keyPath: ['swarm_id', 'member', 'turn_seq']`, index `by_member` on `['swarm_id', 'member']`).
6. `scratchpads` (`keyPath: ['swarm_id', 'member']`).
7. `meta` (`keyPath: ['swarm_id', 'key']`): persists **`channelRegistry`**, **`quotaPauseAnchors`** (`{ [member]: { pausedAtSeq, pausedModel, reason, retryAfterMs, pausedAt } }`), **`parkBlockedCounts`** (`{ [member]: number }`), and **`lastNonMonitorSeq`** (`number`) across reloads!

#### 2.2.3 `control` Message Schema (Explicit MV3 Adaptation)
```json
{"seq":3,"agent":"coordinator","text":"Subscribed case-1 to #cases","time":"2026-12-24 04:15:20","kind":"control","request_id":"<uuid>","channel":"cases","control":{"op":"subscribe","member":"case-1","prev":["main"],"next":["main","cases"]}}
```
- `op`: `'create' | 'archive' | 'subscribe' | 'unsubscribe'`.
- Channel `create`/`archive` posts to `main` (with `member: ""`, `prev: []`, `next: []`); `subscribe`/`unsubscribe` rejects `'main'` removal and rejects `'*'` injection by non-coordinators.

#### 2.2.4 `extension/swarm/swarm-wake.mjs`
- `EVENT_MESSAGES_APPENDED = 1`, `EVENT_ROSTER_CHANGED = 2`, `DEFAULT_MAX_PARK_BLOCKED = 3`.
- `stateOf(member)` → `'killed' | 'stopped' | 'waiting' | 'working'`:
  - `phase === 'KILLED'` → `'killed'`
  - else `Boolean(member.stopped_reason)` (e.g., `'USER_PAUSED'`, `'QUOTA_EXHAUSTED'`, `'PARK_GUARD_CAP'`, `'RECOVERED_AFTER_RELOAD'`, `'ERROR'`) → `'stopped'`
  - else `wake_mode === 'mentions' || wake_mode === 'anything'` → `'waiting'`
  - else `'working'`.
- `createWakeEngine({ getState, mutateState, idleProbe, ringFunc, persistParkBlockedCounts, loadParkBlockedCounts, localNodeId = 'browser-local', flushDelayMs = 25, maxParkBlocked = 3, nudgeWhileWorking = false, onDiagnostic = () => {} })` → `{ onEvent, park, checkStop, pauseMember, wakeMember, flushNow, dispose }`:
  - **`reachable(m)`**: `m.phase !== 'KILLED' && (m.phase === 'RUNNING' || !m.phase) && !m.stopped_reason && !m.paused_for_quota && (!m.node_id || !localNodeId || m.node_id === localNodeId)`.
  - **`onEvent(ev)`**:
    - If `ev.kind === EVENT_ROSTER_CHANGED`: refreshes internal roster snapshot only (does not evaluate wake).
    - If `ev.kind !== EVENT_MESSAGES_APPENDED`: returns. Dedup via `lastSeq` (`msg.seq <= lastSeq` skipped).
    - Strictly processes `addMembers()` emitting `EVENT_ROSTER_CHANGED` **before** `EVENT_MESSAGES_APPENDED`.
  - **5-Step `evaluateLocked(msg)` (Deadlock-Free!)**:
    1. Dedup `lastSeq`.
    2. Compute `reachable(m)`.
    3. **Author** (if reachable): strict `catchUp(author, msg.seq)` (`cursor === seq - 1` only). On `msg.kind === 'brief'`, run `catchUp` on reachable non-authors **EXCLUDING** `isFirstBriefTarget(m.name, msg)` (preventing brief self-swallowing!). Newly spawned workers initialize `wait_since = brief_seq - 1`, `last_read_seq = brief_seq - 1`. On `msg.kind === 'control'`, run `catchUp` on all reachable non-authors and return (never wakes).
    4. For each reachable non-author `m`: if `!seesMessage(ctx, m, msg)`, run `catchUp(m, msg.seq)` and skip. Evaluate `concernedBy(m, msg)`:
       - `wake_mode === 'anything'`: `m.wait_since < msg.seq` (already passed `seesMessage`).
       - `wake_mode === 'mentions'`: `m.wait_since < msg.seq && (msg.kind === 'brief' ? isFirstBriefTarget(m.name, msg) : mentionsMember(m.name, msg, ctx.channelRegistry))`.
       - `wake_mode === 'working'`: returns `false` (logs diagnostic if `nudgeWhileWorking && mentionsMember(...)`).
    5. **Pending-Ring Dispatch (No Lost Wakeups!)**: Do **NOT** flip `m.wake_mode = 'working'` during `evaluateLocked()`. Instead enqueue `{ member: m.name, seq: msg.seq, reason }` in `pendingRing` (`Map<memberName, Doorbell[]>`), advance `m.last_nudged_seq = Math.max(m.last_nudged_seq, msg.seq)`, and arm coalescing `flushDelayMs` timer. During `flush()`, **re-check `reachable(m)` FIRST** (if killed, paused, or quota-paused during the debounce window, drop its pending rings immediately without ringing!) and then call `idleProbe(memberName)`:
       - If `idleProbe === true`: pop batch, **atomically flip `m.wake_mode = 'working'`**, and invoke `ringFunc(memberName, batch)`.
       - If `idleProbe === false`: **keep** batch in `pendingRing` and re-arm flush timer (worker finishes its current turn, then gets rung cleanly!).
  - **`park(memberName, { since, mentionsOnly = true })`**: Sets `wake_mode = mentionsOnly ? 'mentions' : 'anything'`; if caller supplies a valid integer `since >= 0`, sets `wait_since = Math.min(since, headSeq)` (never silently skips unprocessed mentions!); else keeps `Math.min(m.last_read_seq, headSeq)`.
  - **`checkStop(memberName)` (`park_guard`)**: Checks for unread matching posts (`seq > m.wait_since` if parked, or unread mention if working). If found and `parkBlockedCount < maxParkBlocked` (3), increments `parkBlockedCount` (persisted via `persistParkBlockedCounts()` into `meta`), sets `last_park_blocked_seq = headSeq`, returns `{ allow: false, blockedSeq: headSeq, prompt }`. When `parkBlockedCount >= maxParkBlocked`: resets counter, parks worker cleanly at `wait_since = headSeq`, sets `wake_mode = 'mentions'`, `stopped_reason = 'PARK_GUARD_CAP'`, drops pending rings, emits `[stall]` escalation to `@coordinator`, and returns `{ allow: true, bypassedByCap: true }`. Successful `read_board` resets `parkBlockedCount = 0` and persists via `persistParkBlockedCounts()`.
  - **`pauseMember(memberName, reason = 'USER_PAUSED')`**: Sets `stopped_reason = reason`, `wake_mode = 'mentions'`, **drops pending auto-rings** for that member. Manual pauses ignore `@mentions` until explicit `wakeMember()`.
  - **`wakeMember(memberName, { clearQuota = false, trigger = 'manual', resumeSeq = null })`**: Clears `stopped_reason` (if `paused_for_quota`, requires `clearQuota === true` from `user_dm` or `model_switch`), sets `wake_mode = 'mentions'`, and queues an immediate ring if unread mentions exist **OR** if `resumeSeq !== null` and the member's owned `plan.json` task is still `'running'` (recovering mid-turn `429` pauses where `last_read_seq` already advanced!).
- `createQuotaPauseTracker({ loadAnchors, saveAnchors })`:
  - `pauseOnQuota(memberName, { pausedAtSeq, pausedModel, pausedBaseUrl, reason, retryAfterMs })` → persists anchor in `meta`, sets `paused_for_quota = true`, `stopped_reason = 'QUOTA_EXHAUSTED'`, and drops all `pendingRing` entries for that member.
  - `canResume(memberName, { trigger, newModel, newBaseUrl })` → **`true` strictly iff `trigger === 'user_dm' || (trigger === 'model_switch' && (newModel !== anchor.pausedModel || (newBaseUrl && newBaseUrl !== anchor.pausedBaseUrl)))`**. Unrelated board posts and `@monitor` `[stall]` messages **NEVER** resume a quota-paused worker!
  - `clearPause(memberName)` → removes anchor from `meta`.

#### 2.2.5 `extension/swarm/swarm-tools.mjs`
- `SWARM_ACTIONS = Object.freeze(['add', 'kill', 'status', 'title', 'model', 'models', 'channel', 'join'])`.
- `SWARM_TOOL_DEFINITIONS`: OpenAI function-tool JSON schemas for `swarm`, `post_message`, `read_board`, `swarm_wait`.
- `executeSwarmTool(ctx, toolName, args)` → `Promise<Result<any>>`:
  - **`swarm`**:
    - `add`: `{ name, brief, n?, tasks?, fork? (string member name ONLY — strictly **banned** when target role is `'verifier'` or cold reviewer!), workspace? ('inherit'|'share'|'branch'), model?, providerPreset?, baseUrl?, channels?, role? }`. Enforces `DEFAULT_HELPER_CAP = 2` per worker and `DEFAULT_LIVE_WORKER_CAP = 12` (excluding coordinator & `KILLED`). `fork` copies at most the last `6` non-system turns of the named member's transcript.
      - **`workspace` semantics (Honest MV3 Adaptation)**:
        - `'inherit'`: read-only view of shared corpus/run data (`scratchpads` not created).
        - `'share'`: isolated mutable draft scratchpad keyed `[swarmId, name]`; merged into coordinator's approved set on `@verifier` sign-off. Once merged, later `kill` removes only the scratchpad row, **never** already-merged coordinator findings!
        - `'branch'`: isolated snapshot clone of assigned case input + evidence (detached from subsequent edits); purged permanently on `kill`.
      - Emits `EVENT_ROSTER_CHANGED` (2), writes **1 public `kind: 'brief'` message per added member** (for `n > 1`, each gets its own targeted brief with `brief_targets: [memberName]`, each `<= 262144` bytes), emits `EVENT_MESSAGES_APPENDED` (1).
    - `kill`: `{ name, reason? }`: refuses killing `'coordinator'`; coordinator kills any worker, worker kills only helpers where `added_by === caller`. Sets `phase = 'KILLED'`, `wake_mode = 'working'`, `stopped_reason = null`, deletes `scratchpads` row (never deletes merged output!), marks any `running`/`pending` `plan.json` task owned by `name` as `'stopped'`. Cannot be revived.
    - `status`: `{}` → full roster + `head_seq` + `title` + `read_only`.
    - `title`: `{ title }` (coordinator only, `1..120` chars).
    - `model`: `{ name, model, providerPreset?, baseUrl? }`: accepts exact worker, group prefix, `'all'`, or self; **refuses** `'working'` or `'killed'` targets (returns `TARGET_BUSY` / `TARGET_KILLED`). Validates `{ providerPreset, baseUrl, model }` via `validateProviderConfig()`; **never** forwards an API key across mismatched providers (`canSendApiKeyToEndpoint()` + same-origin check + `chrome.permissions.contains` check if cross-origin!). Persists unified `provider_preset` + `base_url` + `desired_model` + `applied_model` while preserving isolated transcript; triggers `quotaPauseTracker` resume iff model changed!
    - `models`: `{}` → returns allowlisted models from `PROVIDER_PRESETS` (plus live `/models` list if already probed).
    - `channel`: `{ op, channel, member? }` → validates channel name, updates `meta.channelRegistry`, appends `kind: 'control'` message.
    - `join`: `{ bundle }` → delegates to `importSwarmBundle(..., { readOnly: true })`.
  - **`post_message`**: `{ text, channel?, request_id? }` — rejects non-empty `kind`, validates UTF-8 `<= 65536` bytes, checks `channel` exists/unarchived, runs `checkMemberMentions()` (rejects `@#main`), checks `request_id` dedup (O(1) index!), runs `RateLimiter.allow(caller)` **after** validation/dedup, appends, emits `EVENT_MESSAGES_APPENDED`.
  - **`read_board`**: `{ since?, limit = 20, seqs?, channel?, byteBudget? }` — `byteBudget`: default `0` (unlimited); when `> 0`, effective budget is `Math.max(byteBudget - 256, 1)` UTF-8 bytes of serialized `JSON.stringify(msg)`, excluding whole trailing messages and returning `{ messages, truncated, nextSince, continuationHint }`. **Both** `since` and `seqs` **enforce `seesMessage()`** (no visibility bypass!). Explicit `channel` reads historical posts of that channel if channel exists and member belongs or holds `'*'`. Advances `last_read_seq` monotonically on contiguous reads and resets `parkBlockedCount = 0`.
  - **`swarm_wait`**: `{ since, mentions_only = true }` — calls `wakeEngine.park(...)`.
- **`buildFallbackToolPrompt()` & `parseFallbackToolCalls(rawText)`**:
  - Strips optional `<think>...</think>` **AND** optional surrounding ```` ```json ... ``` ```` fence (handles both together!), validates JSON `{ tool_calls: [{ name, args }] }`, caps at `8` calls/turn, returns `Result<ToolCall[]>`.
  - Wraps all board messages handed to LLMs with `ctx.sharedDataBoundaryRule` (injected from `domain-skills.mjs:373` by `swarm-runtime.mjs` — zero hidden Wave 1A → 1B import!) and strips forged `TOOL_RESULTS JSON:` markers.

#### 2.2.6 `extension/swarm/swarm-runtime.mjs`, `llm-provider.mjs` & `agent-orchestrator.mjs`
- **`invokeChatCompletion()` (`llm-provider.mjs:349`) Additive Contract**:
  - Accepts optional `messages` (`Array<{ role: 'system'|'user'|'assistant'|'tool', content: string|null, tool_calls?, tool_call_id? }>`), `tools`, `toolChoice` (`'auto' | 'none' | { type: 'function', function: { name: string } }`), and `modelOverride` (still validated via `validateProviderConfig()`, `temperature <= 0.2`, `readBoundedUtf8(response, 180000)` at `:431`). When `messages` is supplied, relaxes the `typeof systemPrompt === 'string' && typeof userPrompt === 'string'` check at `llm-provider.mjs:364` and validates each `messages[]` entry instead.
  - Handles `finish_reason === 'tool_calls'` even when `choice.message.content === null`, returning additive `toolCalls: Array<{ id, name, args }>` (never throws on null content when `toolCalls.length > 0`).
  - Updates `matchesExpectedModel()` (`llm-provider.mjs:247`) to strip an optional leading `^models/` prefix on **both** `actualModel` and `configuredModel` (handling Gemini OpenAI-compatible responses cleanly).
  - **Disjoint HTTP `400`/`422` Retry Logic** (`:412`): Tracks `{ stripQwenKwargs, stripTools }` independently — retries once dropping `chat_template_kwargs` if error mentions `chat_template_kwargs`/`unknown`, and switches **only that single request** to JSON-action fallback if HTTP `400`/`422` rejects `tools`. **Never** permanently downgrades an endpoint merely because one reply emitted plain JSON text without `tool_calls`!
  - **Bounded Non-2xx Error Body Parsing** (`:416`): Reads up to `4096` bytes via `readBoundedUtf8`, extracts `error.code` / `error.type` / `error.message` + `Retry-After` header (parsing numeric seconds OR HTTP-date into `retryAfterMs`, defaulting to `null` when invalid), setting `errorCode: 'QUOTA_EXHAUSTED'` when HTTP `429` or body matches `/insufficient_quota|rate_limit_exceeded|quota/i`.
- **`createSwarmRuntime({ store, wakeEngine, fetchFn, providerConfig, apiKey, verifierProviderConfig = null, verifierApiKey = '', doc, officialStore, forumStore, auditStore, onUpdate, hooks })`** → returns:
  - `startAuditSwarm({ goal, productScope, forumUrls, officialUrls, adHocQuestions, resolvedForumVersionsByUrl, snapshotInputs, budget, explicitConsent, autoScoutTechDocs, allowRepeatRuns, hookConfig, verifierModelOverride, verifierProviderConfig = null, verifierApiKey = '' })` → `Promise<Result<{ swarmId: string; runRecord: object }>>` *(enforces strict same-origin key isolation: never forwards the primary `apiKey` to a different verifier origin!)*
  - `sendUserMessage({ swarmId, text, channel = 'main' })` → posts as `agent: 'user'` (never collides with worker names).
  - `sendDirectMessage({ swarmId, memberName, text })` → scrubs secrets (including arbitrary active `apiKey`!), appends to `transcripts` only (off-board!), wakes member if `USER_PAUSED` or `paused_for_quota` (`trigger: 'user_dm'`, passing `resumeSeq: anchor?.pausedAtSeq`).
  - `switchMemberModel({ swarmId, name, model, providerPreset, baseUrl, apiKeyForNewPreset? })` *(passes `resumeSeq: anchor?.pausedAtSeq` when resuming mid-turn `429`!)*
  - `pauseSwarm(swarmId)` / `resumeSwarm(swarmId)` / `cancelSwarm(swarmId)` (wired to `AbortController`, cleans up `@monitor` timer)
  - `pauseMember(swarmId, name)` / `wakeMember(swarmId, name)` / `killMember(swarmId, name)`
  - `buildSwarmPlanSnapshot(swarmSnapshot)` → exact `plan.json` v2 object
  - `bridgeSwarmToRunRecord(swarmSnapshot, baseMeta)` → complete `zebra-egm-harness-run/v1` object containing **all required fields**: `schema`, `provenance`, `runId`, `goal`, `productScope`, `allowRepeatRuns`, `autoScoutTechDocs`, `hookConfig`, `hookLedger`, `hookStats`, `providerSnapshot`, `skillCatalogVersion`, `skillCatalogSha256`, `budget`, `inputs`, `resolvedAdHocEditions`, `status`, `pauseReason`, `currentStage: 'DONE'`, `stages` (all 9 keys populated cleanly), `plannerSummary: null`, `collectorSummary: null`, `scoutSummary: null`, `batch`, `skippedCases`, `targetedTermsByCaseId: {}`, `llmLedger`, `caseLedger` (incl. `questionSha256`, `verifiedClaims`, `rejectedClaimCount`, `rejectedCitations`), `patterns`, `writerReport`, `humanReviews: []`, `events`, `createdAt`, `updatedAt`, and additive `swarmSummary: { swarmId, title, headSeq, memberCount, verifiedByCrossModel, bundleAvailable }` (`bundleAvailable` computed dynamically from live IDB presence — **never** hardcoded `true` on exported JSON!).
- **Runtime Loop Bounds & Liveness Guarantees**:
  - **Concurrency**: Derived strictly from `validatedProvider.isExternalCloud ? 3 : 2` (zero literal dev hostnames in runtime code!).
  - **`maxTurnsPerWake = 6`**, **`turnTimeoutMs = 90000`**, **`maxMalformedJsonRetries = 2`**, **`maxPeerRounds = 2`**.
  - **Deterministic `@coordinator`**: Manages `plan.json`, spawns workers, merges `@verifier`-approved `share` scratchpads, releases any `killed`, `QUOTA_EXHAUSTED`, **`PARK_GUARD_CAP`**, **`ERROR`**, or **`RECOVERED_AFTER_RELOAD`** `@case-<k>` explicitly as `UNRESOLVED` (so the run never deadlocks!), writes `[done]` summary starting literally with `"[done] "`.
  - **Deterministic `@monitor`**: Browser `setTimeout` watchdog (0 LLM tokens when healthy; default `15s` active interval, configurable `15..180s`). Tracks `meta.lastNonMonitorSeq` (ignoring its own `[stall]` posts AND no-op `@coordinator` `"still waiting"` replies, capping consecutive non-progress replies at `2`!). Emits `[stall]` addressed explicitly to **`@coordinator`** only when `runningTasks > 0`, zero task workers are `'working'`, and `lastNonMonitorSeq` is unchanged for `3` ticks; max `3` unanswered `[stall]` alerts; auto-stops strictly on `msg.agent === 'coordinator' && msg.text.startsWith('[done]')` (never substring!).
  - **Secret Scrubbing**: Applies `redactQuestionForLlm()` (`domain-skills.mjs:638`) **AND** `scrubSensitiveText()` (`harness-hooks.mjs:143`, returns `{ cleaned, redactions }`) **AND** literal replacement of any active session `apiKey` (length >= 8) across briefs, board posts, and DM transcripts before persistence.
  - **`agent-orchestrator.mjs` Integration**: Adds optional `engine: 'swarm' | 'pipeline'` on `startRun()` (default `'swarm'` in Studio batch UI; `'pipeline'` default inside `createHarnessOrchestrator().startRun()` so all existing `orchestrator-v58.test.mjs` callers stay 100% unchanged!).

#### 2.2.7 `v0.61.0` Residual Fixes — Exact Contracts (`eb-btnbar1` & `dw-getstatus`)

1. **`verifyCaseClaimsAgainstEvidence()` (`domain-skills.mjs:749`) & `isSubstantiveQuote()` (`domain-skills.mjs:741`)**:
   - `isSubstantiveQuote(quoteText)`: keeps `16..600` chars and `METADATA_BAN`. Passes if `(alphaNumTokens >= 3)` OR `(quoteText.length >= 16 && /[A-Za-z_$][A-Za-z0-9_$]*\.[A-Za-z_$][A-Za-z0-9_$]*\s*\(/.test(quoteText))` (measured against the **full** verbatim quote — so `"e.g. buttonBar1.show();"` [23 chars, contains `buttonBar1.show(`] **passes**, while `"buttonBar1.show("` alone stays valid at 16 chars and trivial prose stays blocked!). Note: `verifyProposedRevisionDraft()` (`domain-skills.mjs:1327`) inherits this exact fix safely.
   - **Per-Citation Survival (Partial-Failure Contract — Preserves `tests/domain-skills.test.mjs:118`!)**:
     - Top-level `ok` **remains `verifiedClaims.every(x => x.quotesValid)`** (matching existing `domain-skills.mjs:852`!). Thus:
       - A claim with **0 surviving valid citations** (e.g., `'ViewportEnabled'` in `domain-skills.test.mjs:115-118`) returns `quotesValid: false` and top-level **`ok: false`** — zero regression!
       - A claim with **>=1 valid exact-edition citation AND >=1 invalid sibling citation** (e.g., `G1` citing valid `E3` + invalid sibling) returns `quotesValid: true`, `rejectedCitations: [...]`, and top-level **`ok: true`**.
     - Stage 6B (`agent-orchestrator.mjs:1748-1753`) tightens its check to `if (!vCheck.ok || vCheck.verifiedClaims.some(vc => vc.rejectedCitations.length > 0)) continue;` so a `6B_FRESH_CORRECTION` candidate carrying any fabricated sibling citation is strictly rejected!
     - Each claim entry returns:
       `{ id, text, citations, validCitations, rejectedCitations, quotesValid, hasExactEditionCitation, hasAdjudicableCitation, scopeFlags }`.
     - `rejectedCitations[]` preserves every failed citation with `{ evidenceId, quote, reason }`; `rejectedClaimCount` counts claims with `validCitations.length === 0`, while additive `rejectedCitationCount` counts dropped individual citations (note: `console-ui.mjs:3235` continues filtering `x.valid` cleanly!).
     - **Critic Timing & Isolation Accuracy**: Pipeline `5B_CLAIM_CRITIC` (`agent-orchestrator.mjs:1318-1370`) executes in Stage 5 *before* Stage 6 `verifyCaseClaimsAgainstEvidence()` and sees only de-attributed claim text + `evidence[]` (never `citations[]`). By contrast, Swarm **`@verifier`** runs *after* `verifyCaseClaimsAgainstEvidence()` and evaluates each claim **strictly against surviving `validCitations[]` only** — a fabricated sibling citation can never smuggle support!
   - `@case-<k>` ↔ `@verifier` board protocol: if one role lacks a surviving citation, `@verifier` posts the exact rejected citation reason and wakes `@case-<k>` to re-quote verbatim (up to `maxPeerRounds = 2`).
2. **`@docs` Linter Reconstruction & `dw-getstatus` Contradiction Check**:
   - **Cached Doc Reconstruction Honesty**: `OfficialDocumentStore` (`official-document-store.mjs:8`) stores `blocks: [{ tag, anchor, text }]` + `editionMarker` (no raw HTML or `<a>` hrefs). Because `doc-linter.mjs:491-502` sets `hasStructuredContext = true` whenever `url`/`bannerEdition`/`links`/`archiveCheck` is non-empty, `@docs` **MUST omit `url`, `bannerEdition`, `links`, `linkRecords`, and `archiveCheck`** when calling `lintOfficialGuideText({ bodyText, hasHtmlSource: false })` on cached receipts (joining `PRE`/`LI` blocks with `\n` so `COPY_PASTE_RETURN_RE` at `doc-linter.mjs:56` matches cleanly!). Freshly fetched HTML pages pass `hasHtmlSource: true` + full metadata for all 8 rules!
   - **Section Mapping**: For each `HIGH`/`MEDIUM` linter finding, `@docs` maps `finding.verbatimEvidence` onto the case's retrieved `E1..E8` blocks via `mapNormalizedQuoteToRawOffsets()` so it attaches `{ ruleId, severity, evidenceId, sectionHeading, verbatimEvidence }` directly onto the advisory posted to **`#cases`** (keeping `read_board({ seqs })` strictly inside `seesMessage()` visibility!). Advisories chunk cleanly under `MAX_POST_BYTES = 65536`.
   - **Deterministic Contradiction Validation (`dw-getstatus`)**: When a case carries a `HIGH` linter finding mapped to an exact-edition evidence block (`E3: Return Values`, etc.), `@verifier` **cannot** rubber-stamp `NO_CHANGE` by pointing to working Java send/receive snippets. Refuting a mapped `HIGH` finding requires a structured `linterResponses: [{ ruleId, evidenceId, verdict: 'CONFIRMED_DEFECT' | 'NOT_APPLICABLE', refutationQuote }]` where `NOT_APPLICABLE` is accepted **only if** `refutationQuote` maps verbatim inside the **same** `evidenceId` block (never a different snippet section!) and explicitly resolves the mismatch. Otherwise `@verifier` rejects `NO_CHANGE` and challenges `@case-<k>` on `#cases`, converging on `DOCUMENTATION_REVIEW_CANDIDATE` (`CONTRACT_TERMINOLOGY_CONSISTENCY`).
   - `pipeline` mode remains unchanged unless explicitly opted into `includeLinterAdvisories: true` (default `true` in Swarm mode only, preventing unexpected baseline churn in `orchestrator-v58.test.mjs`).

### 2.3 Exact 4-Tab 1:1 Swarm UI, ARIA & Navigation (`swarm-ui.mjs` + `swarm.css`)

- **Primary Navigation (`harness.html`)**: 5 concise tabs (`VALID_VIEWS = ['console', 'swarm', 'universe', 'reports', 'settings']`):
  `Ask & Audit` | **`Swarm`** | `Knowledge Map` | `Report & Replies` | `Settings`
  - `extension/studio-art.mjs:110` adds `'swarm'` to `ICON_PATHS` (distinct clean hex/node-mesh SVG path).
  - Compact Side Panel (`console.css:2750` — **NOT** `:414`!): updates `.app-nav` to `repeat(5, minmax(0, 1fr))` with `font-size: 0.65rem`, `padding: 5px 2px`, `gap: 2px`, `overflow-wrap: anywhere` so `360px` / `380px` render **0px** horizontal overflow!
- **Swarm Pane Header** (wraps cleanly to 2 compact rows below `640px`):
  - Title + status pill (`• Live` / `• Paused` / `• Replay` / `• Ready`) + actions (`Preview Recorded Swarm` [disabled with tooltip when `RECORDED_SWARM_AVAILABLE === false`], `Import Bundle`, `Export 4-File Bundle`).
  - 4 sub-tabs (`role="tablist"`, each button carries `role="tab"` + `aria-selected` + `aria-controls`, paired with `role="tabpanel"` panes): **`Overview`** | **`Board <N>`** (`N` = total messages on board) | **`Members <M>`** (`M` = active + standing by + coordinator, matching `Show watchdog` toggle; default ON) | **`Graph`**.
- **Exact Sub-Tab Components (Sunlit Paper 2.0 / Midnight Ink 2.0, zero `.innerHTML`, zero inline `style=""`)**:
  - **`Overview`**: `GOAL` card, `Running <k>` card, `X of Y tasks done` SVG ring (`· <s> stopped`), `Threads` segmented bars (`Now <status>`), `The team` strip (`Coordinator` + clickable avatar chips). Empty state shows **`Start Live Swarm Audit`** (switches to `Ask & Audit` if no key/questions configured!) and **`Preview Recorded Swarm`**.
  - **`Board <N>`**: `#seq` feed, `Brief`/`Control` badges, **`New` unread divider** (`role="separator"`, placed immediately before the first visible message with `seq > viewer.last_read_seq`; hidden when `last_read_seq >= head_seq` or empty), Search + Member + Channel filters, `Viewing as`, `Follow` toggle, **`Raw` toggle** (off by default → sanitized plain-English badges; on → exact canonical enums/rule IDs for engineers!), expandable posts, `#seq` jump links, steering composer (`@coordinator`, `@all`, `@worker`, channel picker; disabled cleanly when `read_only === true`!).
  - **`Members <M>`**: `Coordinator`, `Active`, `Standing by`, collapsible `Retired` (`<details>`), `Show watchdog` toggle (default ON). Plain-English labels for writers (`Working` / `Standing by` / `Paused` / `Retired`, `Shared Workspace` / `Isolated Copy` / `Read-Only View`, `Read #X · Posted #Y`, `Paused: Rate Limit`). Actions (disabled on `read_only`): inline **Switch Model** (lists `PROVIDER_PRESETS` + probed `/models`, disabled while `Working`/`Retired`), **Inspect Isolated Transcript**, **Direct Message** (private off-board modal), **Pause / Wake**, **Kill** (confirm prompt; hidden for `Coordinator`).
  - **`Graph`**: Responsive SVG weighted directed `@mention` graph; focusable nodes (`role="button"`, `tabindex="0"`, `Enter`/`Space`). **Replay Scrubber**: `Prev`, `Play/Pause` (`aria-pressed`), `Next`, range `<input>` (`aria-label="Replay post sequence"`, `aria-valuemin="1"`, `aria-valuemax`, `aria-valuenow`, `aria-valuetext`), `Live` (`aria-pressed`), `aria-live="polite"` active-post snippet line. When `head_seq === 0`, scrubber disables cleanly with empty hint.
- **Scoped Keyboard Shortcuts** (with `?` legend popover; active **only** when `state.activeView === 'swarm'`, no modal/theater open, and focus is NOT in `INPUT`/`TEXTAREA`/`SELECT`/`isContentEditable`; `Space` skips `BUTTON`/`A`; registered with `uiLifecycleController.signal`):
  - `j`/`k`/`↓`/`↑`, `g`/`G`, `f`, `p`, `Space`, `[`/`]`, `?`, and `Esc` routed through `handleGlobalEscapeKey()` (`console-ui.mjs:557` — handles `'swarm-drawer'` and `'swarm-filter'` with `preventDefault` order: modal → Swarm drawer/popover → Swarm filter → theater → search!). Call Swarm UI `dispose()` / `@monitor` timer cleanup inside `resetStudioStateForTest()` (`console-ui.mjs:4182`).
- **`AC-NO-JARGON` Precision**:
  - `sanitizeVisibleDisplayText()` is applied **strictly** to Swarm chrome/enum/stage badges — **NEVER** to raw URLs, code spans, or verbatim TechDocs quotes inside `Board` posts or transcripts (prevents corrupting `https://techdocs.zebra.com/enterprise-browser/...` or `FileMgr CSP`!). Mark verbatim evidence/raw-toggle blocks with `data-raw-evidence="true"` so `AC-NO-JARGON` checks (`studio-ui-v59.test.mjs:512`) audit all Swarm chrome, badges, and empty states without flagging quoted official TechDocs text or URLs.
  - Zero `KB` in Swarm chrome (`BANNED_CHROME_ABBREVIATIONS` at `universe-model.mjs:106`).
- **MockDOM Compatibility**: `console-ui.mjs` null-guards `#nav-swarm`/`#view-swarm` and uses defensive `classList` helpers so existing `studio-ui-v58/v59/v60/v61` MockDOM harnesses stay green.
- **Exported UI Contract**:
  - `createSwarmUiController({ rootEl, store, runtime, onJumpToReports, onStartNewAudit, lifecycleSignal })` → `{ setSnapshot(snapshot), setReadOnly(bool), selectSubTab(tab), focusMember(name), applyFilter(filter), reset(), dispose() }`.
  - `computeMentionGraphEdges(messages, members, upToSeq)` → `{ nodes, edges, activePost }`.
  - `formatSwarmDisplayText(text, { raw = false })` → `string`.
  - `cloneRecordedSwarmBundle()` → `SwarmBundle | null`.

### 2.4 Packaging, Line Citations & CWS 5-Screenshot Plan

Exact verified edits for `browser-harness/scripts/build_cws_release.py`:
- `:1-38`: add `import posixpath` (not currently imported).
- `:571-588` (`trace_minimal_js_closure`): fix `imp_re` (`:574`) to match `(\.{1,2}/[^'"]+)` and replace `lstrip("./")` (`:585`) with `posixpath.normpath(posixpath.join(posixpath.dirname(rel), m.group(1)))` plus `..` / `/` traversal rejection.
- `:615`: extend `required_member` check to require all 7 `swarm/*` files.
- `:618`: bump `len(names) != 46` → `len(names) != 53`.
- `:700`: append `"swarm/swarm.css"` to `runtime_files`.
- `:421` (`patch_cws_provider_defaults`): also verify/assert `swarm/swarm-recorded-run.mjs` contains zero `FORBIDDEN_DEV_TOKENS` across all 4 serialized files (already pre-redacted to `local_lab_redacted` before commit — matching the `:638` archive scan!).
- `:898-916` + docstrings / `--store-assets-only` wording: update Screenshot 3 capture to navigate `#nav-swarm` (4-tab Swarm view).
- **CWS 5-Screenshot Slot Plan (strict CWS max 5 `1280x800` RGB PNGs)**:
  1. `Ask & Audit` + Quick Guide Check + mini 3D map
  2. `Knowledge Map` 3D Observatory + inline diff
  3. **`Swarm` 4-Tab Overview/Board/Graph view** *(replaces 2nd Report screenshot!)*
  4. `Report & Replies` executive summary + charts + diffs
  5. Quote Provenance Inspector modal

---

## 3. Alternatives Considered

| Alternative | Why Rejected |
| --- | --- |
| Cosmetic Swarm tab replaying sequential `events[]` | Lacks real board, `Sees()`, `park_guard`, `quota_pause`, isolated transcripts, model hot-switch, and `@case-<k>` ↔ `@verifier` peer review. |
| External Node/Python sidecar server | Violates $0/mo standalone Chrome Web Store MV3 invariant. |
| Overview v1 (`narrator` LLM worker) | Wastes LLM quota and diverges from the Overview v2 (`plan.json`) layout and 255-post field trace. |
| LLM-polled `@monitor` cron | Wastes quota on healthy runs; deterministic browser timer achieves identical anti-spam rules at 0 tokens when healthy. |
| Global `movedSince` resuming `quota_pause` | `@monitor` `[stall]` or sibling posts immediately bounce `429`-paused workers back into `429`. |
| Flat `board.jsonl` rewrite inside IDB | O(n²) write cost; composite `[swarm_id, seq]` + `by_request_id` index gives O(1) append/dedup while export emits exact `board.jsonl`. |
| Raw `sanitizeVisibleDisplayText()` across whole posts | Breaks `enterprise-browser` URLs and verbatim `CSP` quotes; badge-only sanitization + `Raw` toggle stays honest and jargon-free. |

---

## 4. Implementation Plan (Sequenced Contracts, Disjoint Parallel Waves)

**Phase Gate**: Wave 1A defines the pinned `swarm-board`/`wake`/`tools` contract above; Waves 1A, 1B, and 1C have **zero overlapping files** and build strictly against §2.2 signatures. Wave 2 runs **strictly after** Waves 1A + 1B + 1C merge.

### Wave 1A — Pure Swarm Kernel (Owner: `swarm-kernel-v62`)
- **Owned Files**: `extension/swarm/swarm-board.mjs`, `extension/swarm/swarm-wake.mjs`, `extension/swarm/swarm-tools.mjs`, `tests/swarm-core-v62.test.mjs`.
- **Gate**: Full unit coverage for validators (incl. `'user'`, `allowCoordinator`), code-skipping `MentionsIn`, `@#main` reject, 4-way `Sees` + `control.{op,member}`, `by_request_id` O(1) dedup before per-member `RateLimiter`, `EventKind=2` before `1`, brief target exclusion from `catchUp`, `pendingRing` + `idleProbe=false` retry, `PARK_GUARD_CAP`, `quota_pause` ignoring unrelated posts/`[stall]` and resuming only on `user_dm`/`model_switch`, `meta` store persistence, `recoverInterruptedSwarms()`, `join` bounds/proto/traversal/collision checks, `fork` ban on `verifier`, and `parseFallbackToolCalls` (`<think>` + ```` ```json ````).

### Wave 1B — Swarm Engine, Residual Fixes & Bridge (Owner: `swarm-engine-v62`)
- **Owned Files**: `extension/swarm/swarm-runtime.mjs`, `extension/domain-skills.mjs`, `extension/llm-provider.mjs`, `extension/harness-run-store.mjs`, `extension/agent-orchestrator.mjs`, `tests/swarm-runtime-v62.test.mjs`.
- **Gate**: Deterministic tests proving `eb-btnbar1` (`"e.g. buttonBar1.show();"` + `E3` partial-survival isolated from invalid sibling), `dw-getstatus` (`@docs` `hasHtmlSource: false` + `copy-pasted-return-mismatch:HIGH` + deterministic `refutationQuote` check blocking blind `NO_CHANGE`), clean negative control stays `NO_CHANGE_CANDIDATE`, `invokeChatCompletion` `messages[]`/`toolCalls`/`400`/`422`/`429` body parsing, cross-model `@verifier` key isolation, `@monitor` `lastNonMonitorSeq` + strict `[done]`, `killed`/`QUOTA_EXHAUSTED` release to `UNRESOLVED`, `bridgeSwarmToRunRecord()` complete field set, and zero regressions in existing `domain-skills.test.mjs` / `core-accuracy-v61.test.mjs` / `orchestrator-v58.test.mjs`.

### Wave 1C — 4-Tab Swarm UI & 5-Tab Nav (Owner: `swarm-ui-v62`)
- **Owned Files**: `extension/swarm/swarm-ui.mjs`, `extension/swarm/swarm.css`, `extension/swarm/swarm-recorded-run.mjs`, `extension/studio-art.mjs` (`'swarm'` icon), `extension/harness.html`, `extension/console-ui.mjs`, `extension/console.css` (`:2750` compact 5-tab nav — NOT `:414`!), `tests/swarm-ui-v62.test.mjs`.
- **Version Marker Rule**: Wave 1C keeps existing `0.61.0` strings in `harness.html`, `console-ui.mjs`, and `console.css`; Wave 2 bumps all version strings atomically to `0.62.0`.
- **Gate**: 0 `.innerHTML`, 0 inline `style=""`, 0 `KB` in chrome, 0 `AC-NO-JARGON` hits across all 4 sub-tabs (URLs/quotes preserved inside `[data-raw-evidence]`), `Raw` toggle, ARIA tabs/replay scrubber (`head_seq === 0` disabled), `Board` `New` `role="separator"`, scoped shortcuts + `handleGlobalEscapeKey()` + `resetStudioStateForTest()` cleanup, MockDOM null-guards, `0px` overflow at `360/380/760/1280px`.

### Wave 2 — Live `c3dgx0` Proof, Version Parity `0.62.0`, Packaging & 3-Repo Sync (Sequential Post-1C)
**Explicitly Owned Impacted Files**:
- **Live Benchmark**: run 10 real Zebra cases on unpacked `extension/` against campus endpoint; record **real** bundle scrubbing **all 6 `FORBIDDEN_DEV_TOKENS`** (`192.168.`, `c3dgx0`, `127.0.0.1`, `localhost`, `northwestern.edu`, `classic-harness.html`) across all 4 serialized files (`local_lab_redacted`) into `extension/swarm/swarm-recorded-run.mjs`.
- **Packaging & CI**: `extension/manifest.json`, `scripts/build_cws_release.py` (`import posixpath`, `:421,:571-588,:615,:618,:700,:898-916`, `VERSION = "0.62.0"`, 5 screenshots), `scripts/check_version_parity.py` (`:150` extend `retired_pat` to `0.61.(?:0|x)`, `:178` default `"0.62.0"`), `.github/workflows/browser-harness-tests.yml` (`:43-70`), `scripts/build_final_vercel_portal.py` (`:621,:634-637`; **leave historical Dec 7 PDF `:317` untouched!**).
- **Version Marker & Existing Test Bumps**: `extension/doc-linter.mjs` (`:1,:7`), `extension/showcase-run.mjs` (`:1`), `extension/universe-canvas.mjs` (`:1`), `extension/universe-model.mjs` (`:2`), `tests/cws-pure.test.mjs` (`:73` `46`→`53` + 7 `swarm/*` checks), `tests/baseline-compat.test.mjs` (extend inline-style/`.innerHTML` scan to `extension/swarm/*`), `tests/orchestrator-v58.test.mjs`, `tests/studio-ui-v58.test.mjs` (add null-safe `#view-swarm` / version bumps), `tests/studio-ui-v59.test.mjs` (`:512` add `#view-swarm` chrome-only `AC-NO-JARGON`, skipping `[data-raw-evidence]`), `tests/studio-ui-v60.test.mjs` (version bumps + extend ASCII `->` lint to `extension/swarm/*.mjs`), `tests/studio-ui-v61.test.mjs`, `tests/universe-model.test.mjs`, `tests/e2e_chrome_campus.py` (`:39,:74` add `760px`, `:124,:260-263` add `#nav-swarm` / 4 sub-tabs / Replay Scrubber).
- **Docs & Repo 1 Preservation**: `README.md`, `STATUS.md`, `SECURITY.md`, `CHANGELOG.md`, `.github/ISSUE_TEMPLATE/bug_report.yml`, `browser-harness/README.md`, `LOAD-UNPACKED.md`, `CWS_SUBMISSION_GUIDE.md`, `Zebra_Customer_Findings_and_Cost_Report.md`, `docs/assets/hero-banner-{dark,light}.svg`, `research-platform/frontend/document-reader/index.html` (Tab 4), `research-platform/REVIEW_MANIFEST.json`, `research-platform/tests/test_ehs_lifecycle.py` (append `HARNESS_V062_*` and update `:1245-1246,:1807-1811,:2311,:2327`; prior layers 100% immutable!).
- **Final Verification**: `check_version_parity.py --expected 0.62.0`, byte-identical rebuild of both 53-entry ZIPs, full Node suite + `zebra-rp-venv` pytest + real Chromium E2E + blind visual cold read (Light/Dark/`380px`/`Graph` replay), `CODE-LEDGER-v0.62.0.json`, and 3-repo sync.
