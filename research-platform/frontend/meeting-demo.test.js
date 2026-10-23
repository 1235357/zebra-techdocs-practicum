"use strict";
// Bounded offline DOM/controller tests, not an actual browser/layout acceptance.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { mount } = require("./app.js");
const read = name => fs.readFileSync(path.join(__dirname, name), "utf8");
const seed = JSON.parse(read("../data/seed.json"));
const reviews = JSON.parse(read("../backend/source_review_data.json"));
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
const tick = () => new Promise(resolve => setImmediate(resolve));
function harness(id, transform = x => x, empty = false) {
  const nodes = Object.fromEntries([...read("index.html").matchAll(/\bid="([^"]+)"/g)].map(m => [m[1], new NodeDouble("div")]));
  if (empty) delete nodes["research-workbench"]; // Exercise the retained historical empty-catalog branch.
  const calls = [], listeners = {};
  const win = {
    document: { getElementById: id => nodes[id], createElement: tag => new NodeDouble(tag) },
    crypto: { randomUUID() { throw new Error("Public demo must not generate write keys"); } },
    location: { hash: empty ? "" : "#case=" + (id || seed.cases[0].id) },
    history: { replaceState(_, __, hash) { win.location.hash = hash; }, pushState(_, __, hash) { win.location.hash = hash; } },
    addEventListener(event, handler) { listeners[event] = handler; },
    fetch: async (url, options) => {
      calls.push({ url, options });
      assert.equal(options.method, undefined, "public interactions never send writes");
      let payload;
      if (url === "/api/cases") payload = { mode: "PUBLIC_READ_ONLY", cases: empty ? [] : seed.cases.map(c => ({ id: c.id, question: c.question, recordedRunCount: seed.runs.filter(r => r.caseId === c.id).length })) };
      else {
        const item = seed.cases.find(c => url === "/api/cases/" + c.id);
        assert.ok(item, "only known same-origin case detail endpoints");
        payload = transform(JSON.parse(JSON.stringify({ case: item, runs: seed.runs.filter(r => r.caseId === item.id), ...(reviews[item.id] ? { sourceReview: reviews[item.id] } : {}) })));
      }
      return { ok: true, json: async () => payload };
    }
  };
  const app = mount(win);
  return { win, nodes, calls, app, navigate: async hash => { win.location.hash = hash; await listeners.hashchange(); } };
}
function descendants(node) { return [node, ...node.children.flatMap(descendants)]; }

test("all canonical deep links replay every original excerpt and correct source, never a live answer", async () => {
  for (const item of seed.cases) {
    const { nodes, calls, win } = harness(item.id); await tick();
    assert.equal(nodes["question-title"].textContent, item.question);
    assert.equal(win.location.hash, "#case=" + item.id);
    assert.equal(nodes["analysis-section"].hidden, true);
    assert.equal(nodes["create-analysis"].disabled, true);
    assert.equal(nodes["question-source"].children[0].href, item.sourceUrl);
    for (const run of seed.runs.filter(r => r.caseId === item.id)) {
      const evidence = nodes.evidence.textContent;
      assert.ok(evidence.includes(run.id));
      assert.ok(evidence.includes(run.modelDisplay));
      for (const step of run.steps) assert.ok(evidence.includes(step.text), "preserves full recorded step, including failures");
      assert.match(evidence, /No live call.*No device test.*Not a benchmark baseline/);
      for (const source of run.sources) assert.ok(descendants(nodes.evidence).some(n => n.href === source.url));
    }
    if (reviews[item.id]) {
      for (const field of ["finding", "condition", "nextCheck", "notEstablished"]) assert.ok(nodes["source-review"].textContent.includes(reviews[item.id][field]));
    }
    for (const node of Object.values(nodes).flatMap(descendants).filter(n => n.target === "_blank")) assert.equal(node.rel, "noopener noreferrer");
    assert.deepEqual(calls.map(c => c.url), ["/api/cases", "/api/cases/" + item.id]);
  }
});

test("long hostile and unknown context remain literal text, not guessed applicability", async () => {
  const hostile = '<img src="https://evil.example/track" onerror="alert(1)">' + "文".repeat(12000);
  const { nodes } = harness("DW-SO-58771736", detail => {
    detail.case.question = hostile;
    detail.case.reportedContext.developmentEnvironment = hostile;
    detail.sourceReview.finding = hostile;
    return detail;
  }); await tick();
  assert.equal(nodes["question-title"].textContent, hostile);
  assert.equal(nodes["question-title"].children.length, 0);
  assert.ok(nodes.context.textContent.includes(hostile));
  assert.match(nodes.context.textContent, /Installed DataWedge versionNot reported/);
  assert.match(nodes.context.textContent, /Reported API version6\.8\.50/);
  assert.match(nodes["evidence-summary"].textContent, /No recorded model evidence/);
  assert.ok(nodes["source-review"].textContent.includes(hostile));
  assert.ok(Object.values(nodes).flatMap(descendants).every(n => !["img", "script", "iframe"].includes(n.tagName)));
});

test("empty catalog and invalid deep link do not manufacture case or analysis", async () => {
  const empty = harness(null, x => x, true); await tick();
  assert.match(empty.nodes["catalog-message"].textContent, /No questions/);
  assert.equal(empty.app.state.detail, null);
  const current = harness("DW-SO-58771736"); await tick();
  const count = current.calls.length;
  await current.navigate("#case=DW-SO-58771736&view=mirror");
  assert.match(current.nodes["page-message"].textContent, /not valid/);
  await current.navigate("#analysis=private-record");
  assert.match(current.nodes["page-message"].textContent, /Saved analyses are unavailable/);
  await current.nodes["create-analysis"].listeners.click();
  assert.equal(current.calls.length, count);
});

test("assets contain no remote cloning, tracking, forms, HTML injection or external executable resources", () => {
  const html = read("index.html"), code = read("app.js"), css = read("style.css");
  assert.doesNotMatch(html, /<(?:iframe|object|embed|form|img|base)\b/i);
  assert.doesNotMatch(html, /\b(?:src|action|ping)\s*=\s*["'](?:https?:)?\/\//i);
  assert.doesNotMatch(html, /\bon\w+\s*=/i);
  assert.doesNotMatch(css, /@import|url\s*\(/i);
  assert.doesNotMatch(code, /sendBeacon|WebSocket|EventSource|serviceWorker|new\s+Image|\.innerHTML|\.outerHTML|insertAdjacentHTML|eval\s*\(|document\.write/);
  assert.match(html, /name="viewport"/);
});

test("meeting tour uses existing cases, preserves keyboard focus and bounds previous/next", async () => {
  const h = harness(seed.cases[0].id); await tick();
  assert.equal(h.nodes["previous-case"].disabled, true);
  const catalogNode = h.nodes["question-list"].children[0];
  const paths = h.nodes["tour-paths"].children;
  assert.equal(paths.length, 3);
  const expected = ["DW-SO-67463829", "DW-SO-63054714", "DW-SO-76280041"];
  for (let i = 0; i < paths.length; i++) {
    assert.equal(paths[i].tagName, "button");
    assert.equal(paths[i].type, "button");
    paths[i].listeners.click();
    assert.equal(h.win.location.hash, "#case=" + expected[i]);
    await h.navigate(h.win.location.hash); // browser hashchange is emulated explicitly
    assert.equal(h.app.state.selectedId, expected[i]);
    assert.equal(h.nodes.workspace.focused, true);
    assert.ok(h.nodes["tour-status"].textContent.length > 20);
    assert.equal(h.nodes["question-list"].children[0], catalogNode);
  }
  h.nodes["next-case"].listeners.click(); await h.navigate(h.win.location.hash);
  assert.equal(h.app.state.selectedId, seed.cases.at(-1).id);
  assert.equal(h.nodes["next-case"].disabled, true);
  const count = h.calls.length;
  h.nodes["next-case"].listeners.click();
  assert.equal(h.calls.length, count);
  h.nodes["previous-case"].listeners.click(); await h.navigate(h.win.location.hash);
  assert.equal(h.app.state.selectedId, "DW-SO-76280041");
  assert.ok(h.calls.every(c => c.url.startsWith("/api/cases")));
});

test("meeting status copy distinguishes prototype, recorded evidence and planned validation", () => {
  const html = read("index.html");
  for (const phrase of ["Independent student prototype", "Not official Zebra support", "Original-source context", "Our enhancement", "Prototype capability", "Recorded exploration", "NOT_RUN / NOT_VERIFIED", "Planned only — NOT_RUN", "No private customer tickets"]) assert.ok(html.includes(phrase), phrase);
  assert.match(html, /not evidence of improvement, customer approval, or a production release/);
  assert.match(html, /No scores or expected winners/);
  assert.match(html, /No response is submitted or saved/);
});

test("clarification and version guidance retain unknown installation versus reported API", async () => {
  const h = harness("DW-SO-58771736"); await tick();
  assert.match(h.nodes["version-guidance"].textContent, /Installed DataWedge: not reported/);
  assert.match(h.nodes["version-guidance"].textContent, /Reviewed documentation: 6\.8/);
  assert.match(h.nodes["version-guidance"].textContent, /API version.*installed DataWedge version remains unknown/);
  assert.match(h.nodes["clarification-list"].textContent, /installed DataWedge version/i);
  await h.navigate("#case=DW-SO-63054714");
  assert.match(h.nodes["version-guidance"].textContent, /Installed DataWedge: 7\.0\.4/);
  assert.match(h.nodes["version-guidance"].textContent, /not a test of that patch or device/);
});


test("suggested checks are bounded and case-specific, not mandatory nullable-field completion", async () => {
  for (const item of seed.cases) {
    const h = harness(item.id); await tick();
    const list = h.nodes["clarification-list"];
    assert.ok(list.children.length > 0 && list.children.length <= 2, item.id + " has at most two essential checks");
    for (const check of list.children) assert.match(check.textContent, /^Suggested check \(not a proven fix\): /);
    if (item.id === "DW-SO-67463829") {
      assert.doesNotMatch(list.textContent, /reported api version|separate api version/i);
      assert.match(list.textContent, /profile/i);
      assert.match(list.textContent, /receiver|broadcast|delivery/i);
      assert.match(h.nodes.context.textContent, /Installed DataWedge version8\.2\.60/);
    }
    if (item.id === "DW-SO-76280041") {
      assert.match(list.textContent, /installed.*version/i);
      assert.match(list.textContent, /active.*profile/i);
    }
    if (item.id === "DW-SO-58771736") {
      assert.match(list.textContent, /installed DataWedge version/i);
      assert.match(list.textContent, /API/i);
      assert.match(h.nodes.context.textContent, /Installed DataWedge versionNot reported/);
      assert.match(h.nodes.context.textContent, /Reported API version6\.8\.50/);
    }
  }
});
