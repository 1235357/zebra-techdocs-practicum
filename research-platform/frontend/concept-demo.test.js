"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const api = require("./concept-demo.js");
class NodeDouble {
  constructor(tag) { this.tagName = tag; this.children = []; this.attributes = {}; this.listeners = {}; this._text = ""; this.classList = { add() {} }; }
  set textContent(value) { this._text = String(value); this.children = []; }
  get textContent() { return this._text + this.children.map(n => n.textContent).join(""); }
  append(...nodes) { this.children.push(...nodes); }
  replaceChildren(...nodes) { this._text = ""; this.children = nodes; }
  setAttribute(key, value) { this.attributes[key] = value; }
  removeAttribute(key) { delete this.attributes[key]; }
  addEventListener(type, fn) { (this.listeners[type] ||= []).push(fn); }
  activate() { if (!this.disabled) for (const fn of this.listeners.click || []) fn({}); }
  keyboardActivate(key) { assert.ok(["Enter", " "].includes(key)); assert.equal(this.tagName, "button"); this.activate(); }
  change(value) { this.value = value; for (const fn of this.listeners.change || []) fn({}); }
}
function all(node) { return [node, ...node.children.flatMap(all)]; }
function harness() {
  const node = new NodeDouble("section"), listeners = {};
  const win = { document: { getElementById: id => id === "concept-demo" ? node : null, createElement: tag => new NodeDouble(tag) },
    location: { hash: "#case=" + api.CASE_ID },
    addEventListener: (name, fn) => (listeners[name] ||= []).push(fn),
    fetch() { throw new Error("No network allowed"); },
    get localStorage() { throw new Error("No storage allowed"); }, get sessionStorage() { throw new Error("No storage allowed"); }
  };
  const controller = api.mount(win);
  return { node, win, controller, listeners, select: label => all(node).find(n => n.attributes["aria-label"] === label),
    button: text => all(node).find(n => n.tagName === "button" && n.textContent === text),
    event: id => listeners["zebra-case-selected"].forEach(fn => fn({ detail: { caseId: id } })) };
}
test("fixed case/source contracts exactly match public seed", () => {
  const seed = JSON.parse(fs.readFileSync(path.join(__dirname, "../data/seed.json"), "utf8"));
  assert.deepEqual([...api.CASE_IDS].sort(), [...seed.cases.map(c => c.id), "ZF-TC52X-MAUI-SERIAL", "ZF-WEB-INTEGRATION"].sort());
  assert.ok(seed.runs.some(r => r.caseId === api.CASE_ID && r.sources.some(s => s.url === api.SOURCE_URL)));
  assert.equal(seed.cases.find(c => c.id === api.CASE_ID).reportedContext.installedDataWedgeVersion, null);
});
test("all twelve condition combinations preserve NOT_RUN and unknown/disabled checks", () => {
  for (const installedVersion of api.CHOICES.installedVersion) for (const activeProfile of api.CHOICES.activeProfile) for (const barcodeInput of api.CHOICES.barcodeInput) {
    const result = api.outcome({ installedVersion, activeProfile, barcodeInput });
    assert.match(result.status, /hardware behavior NOT_RUN/);
    const inspected = installedVersion === "KNOWN" && activeProfile === "CHECKED" && barcodeInput === "ENABLED";
    assert.equal(result.checks.length === 0, inspected);
    assert.equal(result.status.startsWith("Prerequisites inspected"), inspected);
    assert.match(result.boundary, /No Android Intent is sent/);
  }
});
test("invalid values never become inspected prerequisites", () => {
  for (const value of [null, {}, "", { ...api.initialConditions(), barcodeInput: "<img onerror=alert(1)>" }, { ...api.initialConditions(), extra: true }]) {
    assert.equal(api.validConditions(value), false); assert.throws(() => api.outcome(value));
  }
});
test("mount ignores route, starts disabled, supports native keyboard activation and bounds", () => {
  const h = harness(), next = h.button("Next diagram step"), previous = h.button("Previous diagram step");
  assert.equal(h.controller.state.caseId, null); assert.equal(next.disabled, true);
  assert.deepEqual(h.controller.state.conditions, api.initialConditions());
  h.event(api.CASE_ID); assert.equal(next.disabled, false); assert.equal(previous.disabled, true);
  next.keyboardActivate("Enter"); assert.equal(h.controller.state.step, 1);
  next.keyboardActivate(" "); next.keyboardActivate("Enter"); next.keyboardActivate("Enter");
  assert.equal(h.controller.state.step, 3); assert.equal(next.disabled, true);
  assert.match(h.node.textContent, /no hardware response has been observed/);
  previous.keyboardActivate("Enter"); assert.equal(h.controller.state.step, 2);
  assert.equal(all(h.node).filter(n => n.attributes["aria-current"] === "step").length, 1);
});
test("clear, unknown and other-case events cannot relabel or activate MC33X evidence", () => {
  const h = harness(); h.event(api.CASE_ID);
  h.select("Installed DataWedge version").change("KNOWN"); h.select("Active Profile").change("CHECKED"); h.select("Barcode Input").change("ENABLED");
  assert.match(h.node.textContent, /Prerequisites inspected; hardware behavior NOT_RUN/);
  h.event("<script>bad</script>"); assert.equal(h.controller.state.caseId, api.CASE_ID); assert.ok(!h.node.textContent.includes("<script>"));
  h.event(null); assert.equal(h.select("Barcode Input").disabled, true);
  h.select("Barcode Input").change("DISABLED"); assert.equal(h.controller.state.conditions.barcodeInput, "ENABLED");
  h.event("DW-SO-67463829"); assert.match(h.node.textContent, /belongs only to the MC33X public case/);
  assert.equal(h.button("Next diagram step").disabled, true);
  h.event(api.CASE_ID); assert.equal(h.select("Barcode Input").value, "ENABLED");
  h.select("Barcode Input").change("<script>"); assert.equal(h.controller.state.conditions.barcodeInput, "ENABLED");
});
test("repeated mounting is idempotent, all external links fixed and reduced motion explicit", () => {
  const h = harness(); assert.equal(api.mount(h.win), h.controller); assert.equal(h.listeners["zebra-case-selected"].length, 1);
  const links = all(h.node).filter(n => n.tagName === "a");
  assert.deepEqual(links.map(n => n.href), ["#case=" + api.CASE_ID, api.SOURCE_URL]);
  assert.equal(links[1].rel, "noopener noreferrer");
  assert.match(fs.readFileSync(path.join(__dirname, "concept-demo.css"), "utf8"), /prefers-reduced-motion: reduce/);
});
