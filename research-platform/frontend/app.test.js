"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { safeSourceUrl, parseRoute, validateAnalysis, createRequester, createAnalysisStore, mount } = require("./app.js");

function record(id = "analysis-1", caseId = "case-a") {
  return { id, caseId, createdAt: "2026-10-20T00:00:00Z", method: "RECORDED_EVIDENCE_REVIEW",
    recordedRunIds: [], sourceUrls: ["https://stackoverflow.com/questions/1"], finding: "No recorded model evidence is available.",
    limitations: ["Fixture only"], nextAction: "Run an authorized experiment.", liveModelRun: false, benchmarkStatus: "NOT_RUN" };
}
function memoryStorage() {
  const data = new Map();
  return { getItem: key => data.get(key) || null, setItem: (key, value) => data.set(key, value), removeItem: key => data.delete(key), data };
}
function deferred() { let resolve, reject; const promise = new Promise((a, b) => { resolve = a; reject = b; }); return { promise, resolve, reject }; }

test("source links allow exact HTTPS public hosts only", () => {
  for (const value of ["https://stackoverflow.com/questions/1", "https://techdocs.zebra.com/datawedge/8-2/", "https://techdocs.zebra.com:443/"]) assert.ok(safeSourceUrl(value));
  for (const value of ["javascript:alert(1)", "http://stackoverflow.com/questions/1", "//stackoverflow.com/questions/1", "https://stackoverflow.com.evil.example/", "https://evil.stackoverflow.com/", "https://name:pass@stackoverflow.com/", "https://stackoverflow.com:444/", "data:text/html,hello", null]) assert.equal(safeSourceUrl(value), null);
});
test("result links accept one bounded safe identifier", () => {
  assert.deepEqual(parseRoute("#analysis=saved_123"), { type: "analysis", id: "saved_123" });
  assert.deepEqual(parseRoute("#case=DW-SO-67463829"), { type: "case", id: "DW-SO-67463829" });
  assert.equal(parseRoute(""), null);
  for (const hash of ["#analysis=../secret", "#analysis=a&case=b", "#analysis=a&analysis=b", "#other=a", "#analysis=%3Cscript%3E"]) assert.throws(() => parseRoute(hash));
});
test("POST response alone never marks a result saved; exact independent GET is required", async () => {
  const readback = deferred(), calls = [], storage = memoryStorage();
  const store = createAnalysisStore({ newKey: () => "request-a-uuid", storage, request: async (url, options) => {
    calls.push({ url, options });
    return options ? { analysis: record(), reused: false } : readback.promise;
  } });
  const pending = store.create("case-a");
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(store.get("case-a").stage, "verifying");
  assert.equal(store.get("case-a").saved, null);
  assert.equal(calls.length, 2);
  assert.equal(calls[1].url, "/api/analyses/analysis-1");
  readback.resolve({ analysis: record() });
  assert.deepEqual(await pending, record());
  assert.equal(store.get("case-a").stage, "saved");
  assert.equal(storage.data.size, 0);
  assert.deepEqual(await store.create("case-a"), record());
  assert.equal(calls.length, 2, "repeat clicks after verification do not write again");
});
test("uncertain POST retries reuse the same key across store recreation", async () => {
  const storage = memoryStorage(), bodies = [];
  const first = createAnalysisStore({ storage, newKey: () => "request-a-uuid", request: async (_, options) => {
    bodies.push(JSON.parse(options.body)); throw new Error("connection lost after send");
  } });
  await assert.rejects(first.create("case-a"));
  const second = createAnalysisStore({ storage, newKey: () => { throw new Error("must not rotate key"); }, request: async (_, options) => {
    if (options) bodies.push(JSON.parse(options.body));
    return { analysis: record(), reused: true };
  } });
  await second.create("case-a");
  assert.equal(bodies.length, 2);
  assert.deepEqual(bodies[0], bodies[1]);
});
test("known created ID is retained in memory; same-tab retry is GET only", async () => {
  const storage = memoryStorage();
  let failRead = true;
  const calls = [];
  const first = createAnalysisStore({ storage, newKey: () => "request-a-uuid", request: async (url, options) => {
    calls.push([url, options]);
    if (options) return { analysis: record() };
    if (failRead) throw new Error("read interrupted");
    return { analysis: record() };
  } });
  await assert.rejects(first.create("case-a"));
  assert.equal(first.get("case-a").saved, null);
  assert.deepEqual([...storage.data.values()], ["request-a-uuid"], "storage contains only the request key, not records or evidence");
  failRead = false;
  await first.create("case-a");
  assert.equal(calls.length, 3);
  assert.deepEqual(calls[2], ["/api/analyses/analysis-1", undefined]);
});
test("independent record mismatch or wrong case never becomes saved", async () => {
  for (const alteration of [{ finding: "Different record" }, { caseId: "case-b" }, { id: "other-record" }]) {
    const store = createAnalysisStore({ newKey: () => "request-a-uuid", request: async (_, options) => ({ analysis: options ? record() : { ...record(), ...alteration } }) });
    await assert.rejects(store.create("case-a"));
    assert.equal(store.get("case-a").saved, null);
    assert.equal(store.get("case-a").key, "request-a-uuid");
  }
});
test("per-case state isolates in-flight writes; different cases get different keys", async () => {
  const a = deferred(), calls = []; let counter = 0;
  const store = createAnalysisStore({ newKey: () => "request-key-" + ++counter, request: async (url, options) => {
    if (options) { const body = JSON.parse(options.body); calls.push(body); return body.caseId === "case-a" ? a.promise : { analysis: record("analysis-b", "case-b") }; }
    return { analysis: url.endsWith("analysis-b") ? record("analysis-b", "case-b") : record() };
  } });
  const first = store.create("case-a"), repeated = store.create("case-a");
  assert.equal(first, repeated, "double click shares the same operation");
  await store.create("case-b");
  assert.equal(store.get("case-a").saved, null);
  assert.equal(store.get("case-b").saved.id, "analysis-b");
  a.resolve({ analysis: record() }); await first;
  assert.equal(calls.length, 2);
  assert.notEqual(calls[0].idempotencyKey, calls[1].idempotencyKey);
  assert.equal(store.get("case-b").saved.id, "analysis-b");
});
test("denied session storage still supports safe retries in the same tab", async () => {
  const storage = { getItem() { throw new Error("denied"); }, setItem() { throw new Error("denied"); } };
  const keys = []; let failed = false;
  const store = createAnalysisStore({ storage, newKey: () => "same-key-on-retry", request: async (_, options) => {
    if (options) { keys.push(JSON.parse(options.body).idempotencyKey); if (!failed) { failed = true; throw new Error("offline"); } }
    return { analysis: record() };
  } });
  await assert.rejects(store.create("case-a"));
  assert.equal(store.get("case-a").persisted, false);
  await store.create("case-a");
  assert.deepEqual(keys, ["same-key-on-retry", "same-key-on-retry"]);
});
test("analysis contract does not accept live or benchmark claims", () => {
  for (const alteration of [{ liveModelRun: true }, { benchmarkStatus: "PASSED" }, { method: "AI_ANSWER" }, { limitations: null }]) assert.throws(() => validateAnalysis({ ...record(), ...alteration }));
});
test("request errors remain plain strings and timeout/network errors are explicit", async () => {
  const request = createRequester(async () => ({ ok: false, status: 409, json: async () => ({ error: { code: "IDEMPOTENCY_CONFLICT", message: "<script>alert(1)</script>" } }) }));
  await assert.rejects(request("/api/analyses"), /<script>alert\(1\)<\/script> \(IDEMPOTENCY_CONFLICT\)/);
  await assert.rejects(createRequester(async () => { throw new TypeError("network error"); })("/api/cases"), /service could not be reached/);
  await assert.rejects(createRequester(async () => { const error = new Error("aborted"); error.name = "AbortError"; throw error; })("/api/cases"), /outcome is not yet confirmed/);
});
test("DOM source has no unsafe HTML insertion or inline handlers", () => {
  const code = fs.readFileSync(path.join(__dirname, "app.js"), "utf8");
  const html = fs.readFileSync(path.join(__dirname, "index.html"), "utf8");
  assert.doesNotMatch(code, /\.innerHTML|\.outerHTML|insertAdjacentHTML|document\.write\(/);
  assert.doesNotMatch(html, /\son\w+\s*=|<script[^>]*>\s*[^<\s]/);
});

// Minimal DOM doubles exercise the real controller without launching a browser.
class NodeDouble {
  constructor(tag) { this.tagName = tag; this.children = []; this.attributes = {}; this.listeners = {}; this._text = ""; this.hidden = false; this.disabled = false; }
  set textContent(value) { this._text = String(value); this.children = []; }
  get textContent() { return this._text + this.children.map(node => node.textContent).join(""); }
  append(...nodes) { this.children.push(...nodes); }
  replaceChildren(...nodes) { this._text = ""; this.children = nodes; }
  setAttribute(key, value) { this.attributes[key] = value; }
  removeAttribute(key) { delete this.attributes[key]; }
  focus() { this.focused = true; }
  scrollIntoView() { this.scrolled = true; }
  addEventListener(event, handler) { this.listeners[event] = handler; }
}
function detail(id = "case-a", question = "Fixture question A") {
  return { case: { id, question, sourceUrl: "https://stackoverflow.com/questions/1", reportedContext: { deviceModel: "Fixture device", androidVersion: null }, missingContext: ["androidVersion"], sourceObservedAt: null }, runs: [] };
}
function makeWindow(handler, initialHash = "#case=case-a") {
  const ids = [...fs.readFileSync(path.join(__dirname, "index.html"), "utf8").matchAll(/\bid="([^"]+)"/g)].map(match => match[1]);
  const nodes = Object.fromEntries(ids.map(id => [id, new NodeDouble("div")]));
  const listeners = {};
  const win = {
    document: { getElementById: id => nodes[id], createElement: tag => new NodeDouble(tag) },
    fetch: async (url, options) => { const payload = await handler(url, options); return { ok: true, json: async () => payload }; },
    sessionStorage: memoryStorage(), crypto: { randomUUID: () => "fixture-request-uuid" },
    location: { hash: initialHash },
    history: { replaceState(_, __, hash) { win.location.hash = hash; }, pushState(_, __, hash) { win.location.hash = hash; } },
    addEventListener(event, handler) { listeners[event] = handler; }
  };
  const navigate = async hash => { win.location.hash = hash; await listeners.hashchange(); };
  return { win, nodes, navigate };
}
const fixtureCatalog = { mode: "PERSISTENT_REVIEW", cases: [{ id: "case-a", question: "Fixture question A", recordedRunCount: 0 }, { id: "case-b", question: "Fixture question B", recordedRunCount: 0 }] };
const tick = () => new Promise(resolve => setImmediate(resolve));

test("DOM double: a slower previous question cannot overwrite the newer selection", async () => {
  const slow = deferred();
  const { win, nodes, navigate } = makeWindow(async url => {
    if (url === "/api/cases") return fixtureCatalog;
    if (url === "/api/cases/case-a") return slow.promise;
    return detail("case-b", "Newest question B");
  });
  const app = mount(win); await tick();
  await navigate("#case=case-b");
  slow.resolve(detail()); await tick();
  assert.equal(app.state.selectedId, "case-b");
  assert.equal(nodes["question-title"].textContent, "Newest question B");
});
test("DOM double: a completed write for an old selection cannot hijack the current view or hash", async () => {
  const write = deferred();
  const { win, nodes, navigate } = makeWindow(async (url, options) => {
    if (url === "/api/cases") return fixtureCatalog;
    if (url === "/api/cases/case-a") return detail();
    if (url === "/api/cases/case-b") return detail("case-b", "Question B");
    if (options.method === "POST") return write.promise;
    return { analysis: record() };
  });
  const app = mount(win); await tick();
  const pendingClick = nodes["create-analysis"].listeners.click(); await tick();
  await navigate("#case=case-b");
  write.resolve({ analysis: record() }); await pendingClick;
  assert.equal(app.state.selectedId, "case-b");
  assert.equal(win.location.hash, "#case=case-b");
  assert.equal(nodes["analysis-result"].hidden, true);
  await navigate("#case=case-a");
  assert.equal(nodes["analysis-result"].hidden, false);
  assert.match(nodes["analysis-result"].textContent, /analysis-1/);
});
test("DOM double: saved result link reload fetches record then case; failing route retains verified result", async () => {
  const calls = [];
  const { win, nodes, navigate } = makeWindow(async url => {
    calls.push(url);
    if (url === "/api/cases") return fixtureCatalog;
    if (url === "/api/analyses/analysis-1") return { analysis: record() };
    if (url === "/api/cases/case-a") return detail();
    throw new Error("Missing requested result");
  }, "#analysis=analysis-1");
  mount(win); await tick();
  assert.deepEqual(calls.slice(0, 3), ["/api/cases", "/api/analyses/analysis-1", "/api/cases/case-a"]);
  assert.equal(nodes["analysis-result"].hidden, false);
  assert.match(nodes["analysis-result"].textContent, /Saved · independently read back/);
  await navigate("#analysis=missing");
  assert.equal(nodes["analysis-result"].hidden, false);
  assert.match(nodes["page-message"].textContent, /previous question and any verified result remain below/);
});
test("DOM double: no-run question is honest and hostile content remains text", async () => {
  const injected = "<img src=x onerror=alert(1)>";
  const current = detail("case-a", injected);
  current.case.sourceUrl = "javascript:alert(1)";
  const { win, nodes } = makeWindow(async url => url === "/api/cases" ? fixtureCatalog : current);
  mount(win); await tick();
  assert.equal(nodes["question-title"].textContent, injected);
  assert.equal(nodes["question-title"].children.length, 0);
  assert.equal(nodes["question-source"].children[0].tagName, "span");
  assert.match(nodes["question-source"].textContent, /link withheld/);
  assert.match(nodes["evidence-summary"].textContent, /No recorded model evidence/);
  assert.match(nodes.context.textContent, /Not reported/);
});
test("DOM double: keyboard navigation nodes survive selection and skip link leaves the result hash intact", async () => {
  const { win, nodes, navigate } = makeWindow(async url => url === "/api/cases" ? fixtureCatalog : detail(url.endsWith("case-b") ? "case-b" : "case-a"));
  mount(win); await tick();
  const firstLink = nodes["question-list"].children[0].children[0];
  await navigate("#case=case-b");
  assert.equal(nodes["question-list"].children[0].children[0], firstLink);
  assert.equal(firstLink.attributes["aria-current"], undefined);
  assert.equal(nodes["question-list"].children[1].children[0].attributes["aria-current"], "page");
  let prevented = false;
  nodes["skip-to-question"].listeners.click({ preventDefault() { prevented = true; } });
  assert.equal(prevented, true);
  assert.equal(nodes.workspace.focused, true);
  assert.equal(win.location.hash, "#case=case-b");
});


test("shared UI copy does not assume local storage or promise unverified persistence", () => {
  const code = fs.readFileSync(path.join(__dirname, "app.js"), "utf8");
  const html = fs.readFileSync(path.join(__dirname, "index.html"), "utf8");
  assert.doesNotMatch(html, /Local reference implementation|local SQLite storage|not cloud persistence/);
  assert.doesNotMatch(code, /local server|local database|Open this local app/);
  assert.match(html, /Storage availability depends on this deployment/);
  assert.match(html, /independent API read-back is required/);
  assert.match(code, /Submitting the evidence review to the API/);
  assert.match(code, /Verifying through an independent GET before marking this record saved/);
});


test("requester uses only same-origin session credentials and retains redirect/cache boundaries", async () => {
  const calls = [];
  const request = createRequester(async (url, options) => {
    calls.push({ url, options });
    return { ok: true, json: async () => ({ fixture: true }) };
  });
  await request("/api/health", { credentials: "include", redirect: "follow", cache: "default" });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, "/api/health");
  assert.equal(calls[0].options.credentials, "same-origin");
  assert.equal(calls[0].options.redirect, "error");
  assert.equal(calls[0].options.cache, "no-store");
  for (const path of ["https://evil.example/api/cases", "//evil.example/api/cases", "http://localhost/api/cases",
    "api/cases", "/api/../external", "/api/cases/../../external", "/api/cases/%2f%2fevil.example",
    "/api/cases?next=https://evil.example", "/api/cases#fragment", "/api/cases\\evil", "/api/cases\n", null]) {
    await assert.rejects(request(path), /not a supported same-origin API route/);
  }
  assert.equal(calls.length, 1, "invalid paths never reach fetch");
  for (const path of ["/api/cases", "/api/cases/case-1", "/api/analyses", "/api/analyses/analysis_1"]) {
    await request(path);
  }
  assert.equal(calls.length, 5);
});

test("supplementary source review remains separate from missing model evidence", async () => {
  const current = detail();
  current.sourceReview = {kind:"OFFICIAL_SOURCE_REVIEW",modelRun:false,deviceTested:false,title:"Official source",url:"https://techdocs.zebra.com/datawedge/6-8/guide/output/keystroke/",documentVersion:"6.8",applicability:"INSTALLED_VERSION_UNKNOWN",finding:"<script>fixture</script>",condition:"Installed version unknown",nextCheck:"Verify active profile",notEstablished:"No device test",reviewedAt:"2026-10-21",caseSha256:"fixture"};
  const {win,nodes}=makeWindow(async url => url==="/api/cases"?fixtureCatalog:current);
  mount(win); await tick();
  assert.match(nodes["source-review"].textContent,/Installed version unknown/);
  assert.match(nodes["source-review"].textContent,/not a model run or part of an earlier saved analysis/);
  assert.match(nodes["evidence-summary"].textContent,/No recorded model evidence/);
  assert.equal(nodes["source-review"].children[2].children.length,0);
});
test("supplementary review rejects live claims and disallowed source URLs", async () => {
  for(const bad of [{modelRun:true},{url:"https://evil.example"}]) {
    const current=detail(); current.sourceReview={kind:"OFFICIAL_SOURCE_REVIEW",modelRun:false,deviceTested:false,...bad};
    const {win,nodes}=makeWindow(async url=>url==="/api/cases"?fixtureCatalog:current);
    mount(win);await tick();
    assert.match(nodes["page-message"].textContent,/supplementary source review/);
    assert.equal(nodes["source-review"].children.length,0);
  }
});

test("public read-only mode shows evidence but never sends or retrieves saved analysis", async () => {
  const calls = [];
  const { win, nodes, navigate } = makeWindow(async url => {
    calls.push(url);
    if (url === "/api/cases") return { ...fixtureCatalog, mode: "PUBLIC_READ_ONLY" };
    if (url === "/api/cases/case-a") return detail();
    throw new Error("Unexpected private endpoint");
  });
  mount(win); await tick();
  assert.equal(nodes["question-title"].textContent, "Fixture question A");
  assert.equal(nodes["analysis-section"].hidden, true);
  assert.equal(nodes["create-analysis"].disabled, true);
  assert.match(nodes["deployment-mode"].textContent, /Public read-only demo/);
  await nodes["create-analysis"].listeners.click();
  await navigate("#analysis=private-analysis");
  assert.match(nodes["page-message"].textContent, /Saved analyses are unavailable/);
  assert.deepEqual(calls, ["/api/cases", "/api/cases/case-a"]);
  await navigate("#case=case-a");
  assert.equal(nodes["analysis-section"].hidden, true);
});

test("unknown capability never enables writes", async () => {
  const calls = [];
  const { win, nodes } = makeWindow(async url => { calls.push(url); return { ...fixtureCatalog, mode: undefined }; });
  mount(win); await tick();
  await nodes["create-analysis"].listeners.click();
  assert.match(nodes["catalog-message"].textContent, /capabilities could not be verified/);
  assert.deepEqual(calls, ["/api/cases"]);
});
