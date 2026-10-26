/* An offline, illustrative diagram. Never sends a device command. */
(function (root, factory) {
  "use strict";
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  if (root.document) {
    if (root.document.readyState === "loading") root.document.addEventListener("DOMContentLoaded", () => api.mount(root), { once: true });
    else api.mount(root);
  }
})(typeof window !== "undefined" ? window : globalThis, function () {
  "use strict";
  const CASE_ID = "DW-SO-76280041";
  const CASE_IDS = Object.freeze(["ZF-WEB-INTEGRATION", "ZF-TC52X-MAUI-SERIAL", "DW-SO-69180232", "DW-SO-67463829", "DW-SO-63054714", CASE_ID, "DW-SO-58771736"]);
  const SOURCE_URL = "https://techdocs.zebra.com/datawedge/15-0/guide/api/softscantrigger/";
  const STEPS = Object.freeze([
    "User button intention",
    "Software-trigger Intent request",
    "Active Profile / Barcode Input prerequisites",
    "Unexecuted device response boundary"
  ]);
  const CHOICES = Object.freeze({
    installedVersion: Object.freeze(["UNKNOWN", "KNOWN"]),
    activeProfile: Object.freeze(["UNKNOWN", "CHECKED"]),
    barcodeInput: Object.freeze(["UNKNOWN", "ENABLED", "DISABLED"])
  });
  function initialConditions() { return { installedVersion: "UNKNOWN", activeProfile: "UNKNOWN", barcodeInput: "UNKNOWN" }; }
  function validConditions(value) {
    return Boolean(value && typeof value === "object" && Object.keys(value).length === 3 &&
      Object.keys(CHOICES).every(key => Object.prototype.hasOwnProperty.call(value, key) && CHOICES[key].includes(value[key])));
  }
  function outcome(conditions) {
    if (!validConditions(conditions)) throw new Error("Invalid illustrative conditions");
    const checks = [];
    if (conditions.installedVersion === "UNKNOWN") checks.push("Establish the installed DataWedge version and check applicability of the 15.0 documentation.");
    if (conditions.activeProfile === "UNKNOWN") checks.push("Check which Profile is active for the application.");
    if (conditions.barcodeInput === "UNKNOWN") checks.push("Check whether Barcode Input is enabled in the active Profile.");
    if (conditions.barcodeInput === "DISABLED") checks.push("Barcode Input is disabled in this illustration; verify the required configuration before considering a software trigger.");
    return {
      status: checks.length ? "Next check required; hardware behavior NOT_RUN" : "Prerequisites inspected; hardware behavior NOT_RUN",
      checks,
      boundary: "Known or checked selections are hypothetical, not verified device facts. No Android Intent is sent. Scanner availability, command handling and continuous scanning remain unverified."
    };
  }
  const mounted = new WeakMap();
  function mount(win) {
    const doc = win.document, container = doc.getElementById("concept-demo");
    if (!container) return null;
    if (mounted.has(container)) return mounted.get(container);
    const state = { caseId: null, step: 0, conditions: initialConditions() };
    function el(tag, text, className) {
      const node = doc.createElement(tag);
      if (text !== undefined) node.textContent = text;
      if (className) node.className = className;
      return node;
    }
    container.classList.add("concept-demo");
    const title = el("h2", "Explore a concept · MC33X software scan");
    const warning = el("p", "Illustrative diagram only — not a live model answer, Android command, scanner test or customer acceptance.", "concept-warning");
    const context = el("p", "Waiting for a validated public case.");
    const invitation = el("a", "Open the MC33X public case"); invitation.href = "#case=" + CASE_ID; invitation.hidden = true;
    const controls = el("fieldset"); controls.append(el("legend", "Hypothetical prerequisites · not reported device facts"));
    const selects = {};
    const labels = { installedVersion: "Installed DataWedge version", activeProfile: "Active Profile", barcodeInput: "Barcode Input" };
    const words = { UNKNOWN: "Unknown", KNOWN: "Known (still not device-verified)", CHECKED: "Checked (illustrative)", ENABLED: "Enabled (illustrative)", DISABLED: "Disabled (illustrative)" };
    Object.keys(CHOICES).forEach(key => {
      const label = el("label", labels[key]); const select = el("select");
      select.setAttribute("aria-label", labels[key]);
      CHOICES[key].forEach(choice => { const option = el("option", words[choice]); option.value = choice; select.append(option); });
      select.value = "UNKNOWN";
      select.addEventListener("change", () => {
        if (state.caseId !== CASE_ID || !CHOICES[key].includes(select.value)) { select.value = state.conditions[key]; return; }
        state.conditions = { ...state.conditions, [key]: select.value }; render();
      });
      label.append(select); controls.append(label); selects[key] = select;
    });
    const flow = el("ol", undefined, "concept-flow");
    flow.setAttribute("aria-label", "Illustrative software-scan flow");
    const steps = STEPS.map(text => { const item = el("li", text); flow.append(item); return item; });
    const detail = el("p"); detail.setAttribute("aria-live", "polite");
    const previous = el("button", "Previous diagram step"), next = el("button", "Next diagram step");
    previous.type = next.type = "button";
    const navigation = el("div", undefined, "concept-navigation"); navigation.append(previous, next);
    function move(delta) { if (state.caseId !== CASE_ID) return; state.step = Math.max(0, Math.min(STEPS.length - 1, state.step + delta)); render(); }
    // Native button Enter/Space activation supplies keyboard operation without overriding browser keys.
    previous.addEventListener("click", () => move(-1)); next.addEventListener("click", () => move(1));
    const status = el("p", undefined, "concept-status"); status.setAttribute("role", "status");
    const checks = el("ul"), boundary = el("p", outcome(state.conditions).boundary);
    const source = el("a", "DataWedge 15.0: Soft Scan Trigger · installed version unknown; applicability not verified (opens in a new tab)");
    source.href = SOURCE_URL; source.target = "_blank"; source.rel = "noopener noreferrer";
    const sourceNote = el("p", "Source belongs to this MC33X public-case illustration. Selecting a hypothetical version does not change the original case, whose installed version remains unknown.");
    container.replaceChildren(title, warning, context, invitation, controls, flow, detail, navigation, status, checks, boundary, source, sourceNote);
    function render() {
      const active = state.caseId === CASE_ID;
      context.textContent = active ? "Illustrating public case " + CASE_ID + ". Step controls explore a diagram only." :
        state.caseId ? "This illustration belongs only to the MC33X public case, not the currently selected case " + state.caseId + "." : "Waiting for a validated public case; diagram controls are disabled.";
      invitation.hidden = active || !state.caseId;
      controls.disabled = !active;
      Object.keys(selects).forEach(key => { selects[key].disabled = !active; selects[key].value = state.conditions[key]; });
      previous.disabled = !active || state.step === 0; next.disabled = !active || state.step === STEPS.length - 1;
      steps.forEach((item, index) => { if (index === state.step) item.setAttribute("aria-current", "step"); else item.removeAttribute("aria-current"); });
      const descriptions = [
        "A user intends to start scanning with an on-screen button. This diagram button does not operate a scanner.",
        "Conceptually, application code would request a software trigger through an Android Intent. No Intent is constructed or sent here.",
        "Inspect version applicability and the active Profile's Barcode Input setting. Unknown or disabled prerequisites require another check.",
        "Stop at the device boundary: no hardware response has been observed, and no barcode result is produced."
      ];
      detail.textContent = "Step " + (state.step + 1) + " of 4: " + descriptions[state.step];
      const result = outcome(state.conditions);
      status.textContent = result.status; checks.replaceChildren(...result.checks.map(text => el("li", text)));
    }
    win.addEventListener("zebra-case-selected", event => {
      const id = event && event.detail && event.detail.caseId;
      if (id !== null && !CASE_IDS.includes(id)) return;
      state.caseId = id; render();
    });
    const api = { state, render }; mounted.set(container, api); render(); return api;
  }
  return { CASE_ID, CASE_IDS, SOURCE_URL, STEPS, CHOICES, initialConditions, validConditions, outcome, mount };
});
