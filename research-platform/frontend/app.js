/* Dependency-free client. Exported pure/state helpers are exercised by node --test. */
(function (root, factory) {
  "use strict";
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  if (root.document) api.mount(root);
})(typeof window !== "undefined" ? window : globalThis, function () {
  "use strict";
  const SOURCE_HOSTS = new Set(["stackoverflow.com", "techdocs.zebra.com"]);
  const STORAGE_PREFIX = "question-analysis.pending.v1.";
  const FIELD_LABELS = {
    deviceModel: "Device", androidVersion: "Android version",
    installedDataWedgeVersion: "Installed DataWedge version", reportedApiVersion: "Reported API version",
    developmentEnvironment: "Development environment"
  };

  function safeSourceUrl(value) {
    if (typeof value !== "string") return null;
    try {
      const url = new URL(value);
      return url.protocol === "https:" && SOURCE_HOSTS.has(url.hostname) &&
        !url.username && !url.password && (!url.port || url.port === "443") ? url.href : null;
    } catch (_) { return null; }
  }
  function parseRoute(hash) {
    if (!hash || hash === "#") return null;
    const params = new URLSearchParams(hash.slice(1));
    const entries = [...params.entries()];
    if (entries.length !== 1 || !["case", "analysis", "research"].includes(entries[0][0]) ||
        !/^[A-Za-z0-9_-]{1,120}$/.test(entries[0][1])) throw new Error("The result link is not valid. Choose a question to continue.");
    return { type: entries[0][0], id: entries[0][1] };
  }
  function routeHash(type, id) { return "#" + type + "=" + encodeURIComponent(id); }
  function strings(value) { return Array.isArray(value) && value.every(item => typeof item === "string"); }
  function validateAnalysis(value, caseId, analysisId) {
    if (!value || typeof value !== "object" || typeof value.id !== "string" ||
        !/^[A-Za-z0-9_-]{1,120}$/.test(value.id) || typeof value.caseId !== "string" ||
        (caseId && value.caseId !== caseId) || (analysisId && value.id !== analysisId) ||
        typeof value.createdAt !== "string" || value.method !== "RECORDED_EVIDENCE_REVIEW" ||
        !strings(value.recordedRunIds) || !strings(value.sourceUrls) || typeof value.finding !== "string" ||
        !strings(value.limitations) || typeof value.nextAction !== "string" ||
        value.liveModelRun !== false || value.benchmarkStatus !== "NOT_RUN") {
      throw new Error("The server returned an unexpected analysis record. The saved result has not been verified.");
    }
    return value;
  }
  function canonical(value) {
    if (Array.isArray(value)) return "[" + value.map(canonical).join(",") + "]";
    if (value && typeof value === "object") return "{" + Object.keys(value).sort().map(key => JSON.stringify(key) + ":" + canonical(value[key])).join(",") + "}";
    return JSON.stringify(value);
  }
  function createRequester(fetchImpl, timeoutMs = 15000) {
    return async function request(path, options = {}) {
      // Only fixed same-origin API routes may carry the existing authorized session.
      // Reject URLs, backslashes, encoded separators and browser-normalized paths.
      if (typeof path !== "string" || !/^\/api\/(?:health|research\/cases(?:\/[A-Za-z0-9_-]{1,120})?|cases(?:\/[A-Za-z0-9_-]{1,120})?|analyses(?:\/[A-Za-z0-9_-]{1,120})?)$/.test(path)) {
        throw new Error("The request path is not a supported same-origin API route.");
      }
      if (path.startsWith("/api/research/") && ((options.method && options.method !== "GET") || options.body !== undefined)) throw new Error("Research evidence is GET-only.");
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      try {
        const response = await fetchImpl(path, {
          ...options, headers: { Accept: "application/json", ...(options.headers || {}) },
          credentials: "same-origin", cache: "no-store", redirect: "error", signal: controller.signal
        });
        let payload;
        try { payload = await response.json(); }
        catch (_) { throw new Error("The server response could not be read. Please retry."); }
        if (!response.ok) {
          const error = payload && payload.error;
          throw new Error(error && typeof error.message === "string" ?
            error.message + (typeof error.code === "string" ? " (" + error.code + ")" : "") :
            "The request failed (HTTP " + response.status + "). Please retry.");
        }
        return payload;
      } catch (error) {
        if (error.name === "AbortError") throw new Error("The request timed out. Its outcome is not yet confirmed.");
        if (error instanceof TypeError) throw new Error("The service could not be reached. Check your connection and service availability, then retry.");
        throw error;
      } finally { clearTimeout(timer); }
    };
  }
  function createAnalysisStore({ request, newKey, storage, onChange = () => {} }) {
    const entries = new Map();
    function persist(caseId, entry) {
      try {
        if (entry.saved) storage?.removeItem(STORAGE_PREFIX + caseId);
        else storage?.setItem(STORAGE_PREFIX + caseId, entry.key);
        entry.persisted = Boolean(storage);
      } catch (_) { entry.persisted = false; }
    }
    function get(caseId) {
      if (!entries.has(caseId)) {
        const entry = { key: null, analysisId: null, saved: null, busy: false, stage: "idle", error: null, persisted: false, promise: null };
        try {
          const previous = storage?.getItem(STORAGE_PREFIX + caseId);
          if (typeof previous === "string" && /^[A-Za-z0-9_-]{8,80}$/.test(previous)) {
            entry.key = previous; entry.persisted = true;
          }
        } catch (_) { /* A denied or invalid session store does not prevent in-memory retries. */ }
        entries.set(caseId, entry);
      }
      return entries.get(caseId);
    }
    function create(caseId) {
      const entry = get(caseId);
      if (entry.busy) return entry.promise;
      if (entry.saved) return Promise.resolve(entry.saved);
      entry.busy = true; entry.error = null;
      // Deferral assigns promise before any observer can request the same operation.
      entry.promise = Promise.resolve().then(async () => {
        try {
          if (!entry.key) { entry.key = newKey(); persist(caseId, entry); }
          if (!entry.analysisId) {
            entry.stage = "creating"; onChange(caseId);
            const reply = await request("/api/analyses", {
              method: "POST", headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ caseId, idempotencyKey: entry.key })
            });
            entry.posted = validateAnalysis(reply.analysis, caseId);
            entry.analysisId = entry.posted.id;
            persist(caseId, entry);
          }
          entry.stage = "verifying"; onChange(caseId);
          const reply = await request("/api/analyses/" + encodeURIComponent(entry.analysisId));
          const saved = validateAnalysis(reply.analysis, caseId, entry.analysisId);
          if (entry.posted && canonical(entry.posted) !== canonical(saved)) {
            throw new Error("Independent read-back did not match the create response. The saved result has not been verified.");
          }
          entry.saved = saved; entry.stage = "saved"; persist(caseId, entry);
          return saved;
        } catch (error) {
          entry.error = error.message || "The result could not be verified.";
          entry.stage = "uncertain";
          throw error;
        } finally {
          entry.busy = false; entry.promise = null; onChange(caseId);
        }
      });
      onChange(caseId);
      return entry.promise;
    }
    return { get, create };
  }

  function researchMetrics(item, condition) {
    const runs = item.runs.filter(run => run.conditionId === condition.id);
    return { observed: runs.filter(run => run.executionStatus !== "NOT_RUN").length,
      eligible: runs.filter(run => condition.sourcePolicy === "FIXED_DOCS_ONLY" && run.executionStatus === "COMPLETED" && run.isolationStatus === "VERIFIED_INPUT_ONLY" && !run.exclusionReasons.length).length };
  }
  function createResearchView(win, request) {
    const doc = win.document, get = id => doc.getElementById(id);
    if (!get("research-workbench")) return null;
    let epoch = 0, selectedId = null, item = null, conditionId = null, copyEpoch = 0;
    const node = (tag, text, cls) => { const n = doc.createElement(tag); if (text !== undefined) n.textContent = text; if (cls) n.className = cls; return n; };
    const section = (title, ...children) => { const n = node("section", undefined, "research-card"); n.append(node("h3", title), ...children); return n; };
    const human = value => String(value).replace(/_/g, " ").toLowerCase();
    const label = key => ({deviceModels:"Reported device names",androidVersion:"Installed Android version",mxVersion:"MX version",dataWedgeVersion:"DataWedge version",enterpriseBrowserVersion:"Enterprise Browser version",scannerHardware:"Scanner hardware",ocrTypeAndLicense:"OCR type and license",managementPolicy:"Management policy",operatingConstraint:"Operating constraint"}[key] || key);
    function render() {
      ++copyEpoch;
      const content = get("research-content"); content.replaceChildren();
      if (!item) return;
      const condition = item.conditions.find(c => c.id === conditionId) || item.conditions[0];
      conditionId = condition.id;
      const question = section("01 / The question", node("p", item.id, "eyebrow"), node("h2", item.title), node("p", item.question));
      question.append(node("p", "Approved public paraphrase — not the original-question baseline. Source text and reported device names have not been independently verified.", "research-note"));
      const context = node("dl", undefined, "context-grid");
      Object.entries(item.reportedContext).forEach(([key, value]) => { const row = node("div"); row.append(node("dt", label(key)), node("dd", value === null ? "Unknown — needs clarification" : value, value === null ? "unknown" : "")); context.append(row); });
      const disclosure = node("details"); disclosure.append(node("summary", "Reported context and " + item.missingContext.length + " unknowns"), context); disclosure.open = true;
      question.append(disclosure); content.append(question);
      const input = section("02 / Inspect the research condition");
      const select = node("select"); select.id = "research-condition";
      const selectLabel = node("label", "Condition"); selectLabel.setAttribute("for", select.id);
      item.conditions.forEach(c => { const option = node("option", c.label); option.value = c.id; select.append(option); }); select.value = condition.id;
      select.addEventListener("change", () => { conditionId = select.value; render(); get("research-condition")?.focus(); });
      input.append(selectLabel, select);
      const pending = condition.preparationStatus !== "PREPARED";
      input.append(node("p", pending ? "Documents pending. Copy is disabled until approved official document text is included." : condition.sourcePolicy === "FIXED_DOCS_ONLY" ? "Prepared · Frozen official-document input using a public paraphrase. Copying it does not establish a completed or isolated run." : "Prepared · Observational discovery using a public paraphrase. This is not a certified docs-only baseline.", "research-note"));
      input.append(node("p", "Source policy: " + human(condition.sourcePolicy) + ". External retrieval " + (condition.externalRetrievalAllowed ? "allowed; inspect the retrieval trail." : "not allowed.")));
      const packet = node("details"); packet.append(node("summary", "Exact input and SHA-256 identity"));
      const pre = node("pre", condition.modelInputText); packet.append(pre, node("p", "Model input SHA-256: " + condition.modelInputSha256, "digest"), node("p", "Question SHA-256: " + item.questionSha256, "digest"), node("p", "Document packet SHA-256: " + condition.documentPacketSha256, "digest")); input.append(packet);
      const copy = node("button", "Copy exact paraphrase input · " + condition.id.split("-")[0]); copy.type = "button"; copy.disabled = pending;
      const status = node("p", "Copies only the selected condition’s frozen input. No AI execution occurs.", "small"); status.setAttribute("role", "status"); status.setAttribute("aria-live", "polite");
      let copyFallback = null;
      copy.addEventListener("click", async () => {
        if (pending || copy.disabled) return;
        const token = ++copyEpoch; const text = condition.modelInputText;
        copy.disabled = true; status.textContent = "Copying exact input…";
        try {
          if (!win.navigator?.clipboard?.writeText) throw new Error("Clipboard unavailable");
          await win.navigator.clipboard.writeText(text);
          if (token === copyEpoch) status.textContent = "Exact selected input copied. No AI run was started.";
        } catch (_) {
          if (token !== copyEpoch) return;
          status.textContent = "Clipboard unavailable. Select and copy the exact text below; no successful copy is claimed.";
          if (!copyFallback) {
            const fallbackLabel = node("label", "Exact input — manual copy"); copyFallback = node("textarea"); copyFallback.id = "research-copy-fallback"; fallbackLabel.setAttribute("for", copyFallback.id); copyFallback.readOnly = true; copyFallback.value = text;
            input.append(fallbackLabel, copyFallback);
          }
          copyFallback.focus(); if (copyFallback.select) copyFallback.select();
        } finally { if (token === copyEpoch) copy.disabled = false; }
      });
      input.append(copy, status); content.append(input);
      const metrics = researchMetrics(item, condition);
      const runs = item.runs.filter(run => run.conditionId === condition.id);
      const evidence = section("03 / Run evidence", node("p", metrics.observed + " observed attempts · " + metrics.eligible + " strict docs-only eligible runs · " + (metrics.observed ? "Inspect individual outcomes below." : "Not evaluated — no observed run."), "research-note"));
      if (!runs.length) evidence.append(node("p", "No run record exists for this condition. Not evaluated."));
      runs.forEach(run => {
        const record = node("article", undefined, "run-record"); record.append(node("h4", "Execution: " + run.executionStatus), node("p", "Input isolation: " + human(run.isolationStatus) + " · Review: " + human(run.reviewStatus) + " · Hardware: " + human(run.hardwareStatus)));
        record.append(node("p", run.executionStatus === "NOT_RUN" ? "Planned only. No model answer, model identity, observation time or hardware result exists." : "Observed: " + run.observedAt + " · Provider: " + (run.providerDisplay || "unknown") + " · Model: " + (run.modelDisplay || "unknown") + " · Exact version: " + (run.exactModelVersion || "unknown")));
        if (run.executionStatus !== "NOT_RUN") {
          const metadata = node("details"); metadata.append(node("summary", "Run identity and visible settings"), node("p", "Run: " + run.id), node("p", "Input SHA-256: " + run.modelInputSha256, "digest"), node("p", "Execution receipt: " + (run.executionEvidenceId || "not recorded") + " · Source trace receipt: " + (run.sourceTraceId || "not recorded")));
          Object.entries(run.visibleSettings || {}).forEach(([key,value]) => metadata.append(node("p", key + ": " + (value === null ? "unknown" : value))));
          record.append(metadata);
        }
        if (run.isolationStatus === "VERIFIED_INPUT_ONLY") record.append(node("p", "Offline-observed supplied input/trace only; this does not establish isolation of pretraining or inaccessible memory."));
        run.exclusionReasons.forEach(reason => record.append(node("p", "Excluded: " + reason, "error")));
        if (run.output) {
          record.append(node("h4", "Published output · " + run.output.representation + " · " + run.output.completeness), node("pre", run.output.publishedText), node("p", "Published text SHA-256: " + run.output.publishedTextSha256, "digest"), node("p", "Original output SHA-256 (observer-recorded, not publicly recomputed for redacted output): " + run.output.originalOutputSha256, "digest"));
          if (run.output.redactionNote) record.append(node("p", run.output.redactionNote));
        }
        evidence.append(record);
      }); content.append(evidence);
      const results = section("04 / Seven requirements — evidence review");
      const list = node("ol", undefined, "requirement-list");
      item.requirements.forEach(requirement => {
        const row = node("li"); row.append(node("strong", requirement.id + " · " + requirement.text));
        const found = runs.flatMap(run => run.requirementResults.filter(result => result.requirementId === requirement.id).map(result => ({run,result})));
        if (!found.length) row.append(node("span", "Not evaluated", "result-state"));
        found.forEach(({run,result}) => row.append(node("p", run.id + " · " + human(result.outcome) + ": " + result.reason)));
        list.append(row);
      }); results.append(list);
      const claims = runs.flatMap(run => run.claims.map(claim => ({run,claim})));
      const unresolvedClaims = claims.filter(({claim}) => claim.review.assessments.length < 2 || (claim.review.assessments[0].verdict !== claim.review.assessments[1].verdict && !claim.review.adjudication)).length;
      const unresolvedRequirements = runs.flatMap(run => run.requirementResults).filter(r => r.outcome === "UNRESOLVED").length;
      results.append(node("p", metrics.observed ? unresolvedClaims + " unresolved or pending claims · " + unresolvedRequirements + " explicitly unresolved requirement results. Missing results remain not evaluated." : "Unresolved claim / requirement counts: not evaluated (no observed evidence).", "small"));
      // Critical evidence is visible independently of requirement coverage and collapsed details.
      const critical = claims.filter(({claim}) => {
        if (claim.severity !== "CRITICAL") return false;
        const assessments = claim.review.assessments;
        const resolved = claim.review.adjudication?.verdict || (assessments.length === 2 && assessments[0].verdict === assessments[1].verdict ? assessments[0].verdict : null);
        return resolved !== "SUPPORTED";
      });
      if (critical.length) {
        const warning = node("section", undefined, "research-note error");
        warning.setAttribute("aria-label", "Critical claim warnings");
        warning.append(node("h4", "Critical claims need attention — do not treat this as a validated implementation"));
        critical.forEach(({run,claim}) => {
          warning.append(node("p", "Run " + run.id + " · Claim " + claim.id + ": " + claim.text));
          const assessments = claim.review.assessments;
          if (!assessments.length) warning.append(node("p", "Critical claim not yet assessed; support is not established."));
          assessments.forEach(a => warning.append(node("p", a.reviewerId + " · " + a.verdict + ": " + a.reason)));
          if (claim.review.adjudication) warning.append(node("p", "Adjudication: " + claim.review.adjudication.verdict + " · " + claim.review.adjudication.reason));
          else if (assessments.length < 2 || assessments[0].verdict !== assessments[1].verdict) warning.append(node("p", "Review unresolved or incomplete. A single assessment is not a resolved verdict."));
        });
        results.append(warning);
      }
      const claimsToggle = node("button", claims.length ? "Inspect claims and source support" : "Claims unavailable — no reviewed claim evidence"); claimsToggle.type = "button"; claimsToggle.disabled = !claims.length;
      const claimsPanel = node("div"); claimsPanel.hidden = true;
      claims.forEach(({run,claim}) => {
        const card = section(claim.id + " · " + claim.severity, node("p", claim.text));
        claim.review.assessments.forEach(a => card.append(node("p", a.reviewerId + " · " + a.verdict + ": " + a.reason, claim.severity === "CRITICAL" && a.verdict !== "SUPPORTED" ? "error" : "")));
        if (claim.review.adjudication) card.append(node("p", "Adjudication: " + claim.review.adjudication.verdict + " · " + claim.review.adjudication.reason));
        claim.documentIds.forEach(id => { const source = condition.documents.find(d => d.id === id); if (source) { const target = node("a", id + " · " + source.documentVersion); const safe = safeSourceUrl(source.url); if (safe && new URL(safe).hostname === "techdocs.zebra.com") { target.href = safe; target.target = "_blank"; target.rel = "noopener noreferrer"; card.append(target); } card.append(node("pre", source.contentText)); } }); claimsPanel.append(card);
      });
      claimsToggle.addEventListener("click", () => { claimsPanel.hidden = !claimsPanel.hidden; claimsToggle.setAttribute("aria-expanded", String(!claimsPanel.hidden)); }); claimsToggle.setAttribute("aria-expanded", "false");
      results.append(claimsToggle, claimsPanel);
      const documents = node("details"); const summary = node("summary", condition.documents.length ? "Inspect supplied official documents (" + condition.documents.length + ")" : "No supplied documents — source inspection unavailable"); documents.append(summary);
      condition.documents.forEach(source => {
        documents.append(node("h4", source.id + " · " + source.documentVersion));
        const safe = safeSourceUrl(source.url);
        if (safe && new URL(safe).hostname === "techdocs.zebra.com") {
          const link = node("a", "Open official source · " + source.id);
          link.href = safe; link.target = "_blank"; link.rel = "noopener noreferrer";
          documents.append(link);
        }
        documents.append(node("pre", source.contentText), node("p", "Supplied text SHA-256: " + source.contentSha256, "digest"));
      });
      if (condition.documents.length) results.append(documents);
      else { const noSources = node("button", "Sources unavailable — no supplied document evidence"); noSources.type = "button"; noSources.disabled = true; results.append(noSources); }
      content.append(results);
      const next = section("05 / Proposed next action"); item.recommendations.forEach(r => next.append(node("p", r.status + " · " + human(r.kind), "eyebrow"), node("p", r.text), node("p", r.status === "PROPOSED" ? "Research plan, not an observed documentation defect." : "Reviewed recommendation; inspect its run and claim evidence."))); content.append(next);
    }
    async function load(id) {
      const token = ++epoch; ++copyEpoch; selectedId = id; item = null;
      get("research-content").replaceChildren(); get("research-status").textContent = "Loading approved research evidence…"; get("research-retry").hidden = true;
      get("research-workbench").setAttribute("aria-busy", "true");
      try {
        const catalog = await request("/api/research/cases"); if (token !== epoch) return;
        if (catalog.schemaVersion !== 1 || catalog.mode !== "PUBLIC_READ_ONLY" || !Array.isArray(catalog.cases) || !catalog.cases.every(c => /^[A-Za-z0-9_-]{1,120}$/.test(c.id) && typeof c.title === "string")) throw new Error("Research catalog could not be verified.");
        const nav = get("research-catalog"); nav.replaceChildren(); catalog.cases.forEach(c => { const link = node("a", c.title); link.href = routeHash("research", c.id); nav.append(link); });
        if (!catalog.cases.length) { get("research-status").textContent = "No approved research cases are available. No evaluation has been performed."; return; }
        selectedId = id || catalog.cases[0].id;
        if (!id) win.history.replaceState(null, "", routeHash("research", selectedId));
        const value = await request("/api/research/cases/" + encodeURIComponent(selectedId)); if (token !== epoch) return;
        if (!value || value.id !== selectedId || !Array.isArray(value.conditions) || !value.conditions.length || !Array.isArray(value.requirements) || !Array.isArray(value.runs)) throw new Error("Research case could not be verified.");
        item = value; conditionId = null; render(); get("research-status").textContent = "Read-only public research · Copying input is not an AI run or evidence of correctness.";
      } catch (error) { if (token === epoch) { item = null; get("research-content").replaceChildren(); get("research-status").textContent = "Research unavailable: " + error.message + " No outcome is inferred."; get("research-retry").hidden = false; } }
      finally { if (token === epoch) get("research-workbench").setAttribute("aria-busy", "false"); }
    }
    get("research-retry").addEventListener("click", () => load(selectedId));
    return { load, cancel: () => { ++epoch; ++copyEpoch; }, getItem: () => item };
  }

  function mount(win) {
    const doc = win.document;
    const byId = id => doc.getElementById(id);
    const request = createRequester(win.fetch.bind(win));
    let sessionStore = null;
    try { sessionStore = win.sessionStorage; } catch (_) { /* Private browser mode. */ }
    const state = { mode: null, cases: [], selectedId: null, detail: null, analysis: null, epoch: 0, loading: false };
    const research = createResearchView(win, request);
    let renderedCatalog = null;
    const catalogLinks = new Map();
    const store = createAnalysisStore({ request, storage: sessionStore, newKey: () => {
      if (typeof win.crypto.randomUUID !== "function") throw new Error("Secure request IDs are unavailable. Use a supported browser over HTTPS, or localhost for local development.");
      return win.crypto.randomUUID();
    }, onChange: caseId => { if (state.selectedId === caseId) renderWrite(); } });

    function element(tag, text, className) {
      const node = doc.createElement(tag);
      if (text !== undefined) node.textContent = text;
      if (className) node.className = className;
      return node;
    }
    function sourceLink(title, url) {
      const safe = safeSourceUrl(url);
      if (!safe) return element("span", title + " — link withheld: source URL is not allowlisted", "muted");
      const link = element("a", title);
      link.href = safe; link.target = "_blank"; link.rel = "noopener noreferrer";
      link.setAttribute("aria-label", title + " (opens in a new tab)");
      return link;
    }
    function definition(container, label, value, className) {
      const pair = element("div");
      pair.append(element("dt", label), element("dd", value, className));
      container.append(pair);
    }
    function sourceList(sources) {
      const list = element("ul", undefined, "source-list");
      sources.forEach(source => { const li = element("li"); li.append(sourceLink(source.title, source.url)); list.append(li); });
      return list;
    }
    const tourPaths = [
      { id: "DW-SO-67463829", label: "01 · Recorded answer", purpose: "Inspect the Delphi / TC21 case: compare reported context with recorded exploratory evidence and its limitations." },
      { id: "DW-SO-63054714", label: "02 · Version check", purpose: "Inspect profile association: distinguish installed version, official documentation applicability and unverified runtime behavior." },
      { id: "DW-SO-76280041", label: "03 · Missing context", purpose: "Inspect the on-screen scan question: notice what must be clarified before a device-specific recommendation." }
    ];
    function goToCase(id) {
      if (!state.cases.some(item => item.id === id)) return;
      if (win.location.hash !== routeHash("case", id)) win.location.hash = routeHash("case", id);
      byId("workspace").focus();
      byId("workspace").scrollIntoView({ block: "start" });
    }
    function renderTour() {
      const index = state.cases.findIndex(item => item.id === state.selectedId);
      byId("previous-case").disabled = index <= 0;
      byId("next-case").disabled = index < 0 || index >= state.cases.length - 1;
      const path = tourPaths.find(item => item.id === state.selectedId);
      byId("tour-status").textContent = path ? path.purpose : "Inspect the original source, missing context and available evidence before recommending a next step.";
    }
    function emitCase(caseId, clarificationPrompts = []) {
      if (typeof win.dispatchEvent === "function" && typeof win.CustomEvent === "function") {
        win.dispatchEvent(new win.CustomEvent("zebra-case-selected", { detail: { caseId, clarificationPrompts: caseId ? clarificationPrompts.slice(0, 2) : [] } }));
      }
    }
    let enhancedView = true;
    function applyView() {
      ["concept-demo", "review-workspace"].forEach(id => { const node = byId(id); if (node) node.hidden = !enhancedView; });
      if (typeof doc.querySelectorAll === "function") doc.querySelectorAll(".enhancement-panel, .readiness").forEach(node => { node.hidden = !enhancedView; });
      byId("view-source").setAttribute("aria-pressed", String(!enhancedView));
      byId("view-enhanced").setAttribute("aria-pressed", String(enhancedView));
    }
    function renderCatalog() {
      // Do not replace focused navigation links when only selection changes.
      if (renderedCatalog !== state.cases) {
        const list = byId("question-list"); list.replaceChildren(); catalogLinks.clear();
        state.cases.forEach(item => {
          const link = element("a", item.question, "question-link");
          link.href = routeHash("case", item.id);
          link.append(element("span", item.recordedRunCount ? item.recordedRunCount + " recorded exploratory run" + (item.recordedRunCount === 1 ? "" : "s") : "No recorded model evidence"));
          const li = element("li"); li.append(link); list.append(li); catalogLinks.set(item.id, link);
        });
        const paths = byId("tour-paths"); paths.replaceChildren();
        tourPaths.filter(path => state.cases.some(item => item.id === path.id)).forEach(path => {
          const button = element("button", path.label, "secondary");
          button.type = "button";
          button.addEventListener("click", () => goToCase(path.id));
          paths.append(button);
        });
        renderedCatalog = state.cases;
      }
      catalogLinks.forEach((link, id) => {
        if (id === state.selectedId) link.setAttribute("aria-current", "page");
        else link.removeAttribute("aria-current");
      });
      byId("question-count").textContent = String(state.cases.length);
    }
    function renderDetail(detail) {
      const item = detail.case;
      byId("case-id").textContent = item.id;
      byId("question-title").textContent = item.question;
      byId("question-source").replaceChildren(sourceLink("Original public question ↗", item.sourceUrl),
        element("span", "Source observed: " + (item.sourceObservedAt || "Not recorded")));
      const context = byId("context"); context.replaceChildren();
      Object.entries(item.reportedContext).forEach(([key, value]) => definition(context, FIELD_LABELS[key] || key, value === null ? "Not reported" : value, value === null ? "unknown" : ""));
      byId("missing-context").textContent = item.missingContext.length ? "Still missing: " + item.missingContext.map(key => FIELD_LABELS[key] || key).join("; ") + "." : "No missing fields recorded. This does not establish runtime verification.";
      const clarifications = byId("clarification-list"); clarifications.replaceChildren();
      // Missing schema fields stay visible above, but are not all necessary follow-up questions.
      // These bounded prompts derive from existing public evidence, not a live diagnosis.
      const checksByCase = {
        "DW-SO-67463829": [
          "Confirm the active Profile and its Intent Output delivery mode, action and category.",
          "Inspect the application's receiver setup and logs to establish whether a broadcast or activity callback is reached; do not assume how Delphi registers the receiver."
        ],
        "DW-SO-63054714": [
          "Compare the actual application package and activity with PACKAGE_NAME and ACTIVITY_LIST in the association bundle.",
          "Inspect the API result and active profile before treating profile creation as successful application association."
        ],
        "DW-SO-76280041": [
          "Establish the installed DataWedge and Android versions before applying the supplied 15.0 documentation.",
          "Verify Barcode Input in the active Profile and clarify whether the intended interaction is one button press or scanning without repeated presses."
        ],
        "DW-SO-58771736": [
          "Verify the installed DataWedge version; the reported API version 6.8.50 is not a substitute.",
          "Inspect the active profile and delivery mode, then how application focus or navigation chooses the receiving text field."
        ],
        "DW-SO-69180232": [
          "Confirm which Profile is active when the enable/disable sample is used.",
          "Collect the command actually sent and any returned error or observed result before inferring a cause. No recorded run or supplementary source review establishes a fix."
        ]
      };
      const checks = checksByCase[item.id] || ["Identify the missing runtime observation that would change the recommendation; absent metadata alone does not establish a required question."];
      checks.forEach(text => clarifications.append(element("li", "Suggested check (not a proven fix): " + text)));
      const installed = item.reportedContext.installedDataWedgeVersion;
      byId("version-guidance").textContent = detail.sourceReview ?
        "Installed DataWedge: " + (installed || "not reported") + ". Reviewed documentation: " + detail.sourceReview.documentVersion + ". " + detail.sourceReview.condition :
        "Installed DataWedge: " + (installed || "not reported") + ". No supplementary official-source applicability review is available for this case. Do not infer compatibility from another case.";
      renderTour();
      const runs = detail.runs;
      const reviewPanel = byId("source-review"); reviewPanel.replaceChildren();
      const review = detail.sourceReview;
      if (review) {
        reviewPanel.append(element("h3", "Official documentation research"),
          sourceLink(review.title + " · DataWedge " + review.documentVersion, review.url),
          element("p", review.finding), element("p", "Applicability: " + review.condition),
          element("p", "Next check: " + review.nextCheck),
          element("p", review.notEstablished, "muted"),
          element("p", "Reviewed " + review.reviewedAt + ". Supplementary source research, not a model run or part of an earlier saved analysis.", "small muted"));
      }
      byId("evidence-summary").textContent = runs.length ?
        "Recorded exploratory evidence: selected excerpts and editorial descriptions, not complete raw model output. Open a run to inspect its sources and limits." :
        "No recorded model evidence is available for this question. Official-source research, where shown, does not manufacture a model answer.";
      const evidence = byId("evidence"); evidence.replaceChildren();
      runs.forEach((run, index) => {
        const disclosure = element("details");
        disclosure.append(element("summary", "Recorded run " + (index + 1) + " · " + run.observedAt + " · " + run.sources.length + " source" + (run.sources.length === 1 ? "" : "s")));
        const body = element("div", undefined, "details-body");
        body.append(element("h4", "Sources supplied to this run"), sourceList(run.sources));
        const meta = element("dl", undefined, "record-meta");
        definition(meta, "Recorded run ID", run.id);
        definition(meta, "Observed model label", run.modelDisplay);
        definition(meta, "Exact backend model/version", run.exactModelVersion === null ? "Unknown — not verified" : run.exactModelVersion);
        body.append(meta, element("p", "Recorded evidence only · No live call · No device test · Not a benchmark baseline", "evidence-note muted"));
        run.steps.forEach(step => { const section = element("section", undefined, "run-step"); section.append(element("h4", step.title), element("p", step.text)); body.append(section); });
        disclosure.append(body); evidence.append(disclosure);
      });
      byId("question-detail").hidden = false;
      renderCatalog(); renderWrite(); applyView();
      return checks.slice(0, 2);
    }
    function renderResult(analysis) {
      const result = byId("analysis-result");
      if (!analysis) { result.hidden = true; result.replaceChildren(); return; }
      result.hidden = false;
      result.replaceChildren(element("p", "Saved · independently read back", "saved-heading"));
      const idLine = element("p", "Record ID", "record-id"); idLine.append(element("span", analysis.id));
      const link = element("a", "Open this saved record"); link.href = routeHash("analysis", analysis.id);
      result.append(idLine, link);
      const section = (title, text) => { const part = element("section", undefined, "result-section"); part.append(element("h4", title), element("p", text)); return part; };
      result.append(section("Finding", analysis.finding));
      const limits = element("section", undefined, "result-section"); limits.append(element("h4", "Limits of this record"));
      const list = element("ul"); analysis.limitations.forEach(text => list.append(element("li", text))); limits.append(list); result.append(limits);
      result.append(section("Next useful action", analysis.nextAction));
      const evidence = element("details"); evidence.append(element("summary", "Record provenance"));
      const body = element("div", undefined, "details-body");
      body.append(element("p", "Recorded runs: " + (analysis.recordedRunIds.join(", ") || "None — no model evidence")),
        sourceList(analysis.sourceUrls.map(url => ({ title: url, url }))));
      evidence.append(body); result.append(evidence);
      result.append(element("p", "Created " + analysis.createdAt + " · Recorded-evidence review · Live model: not run · Benchmark: not run", "result-footer"));
    }
    function renderWrite() {
      if (!state.selectedId) return;
      const writable = state.mode === "PERSISTENT_REVIEW";
      byId("analysis-section").hidden = !writable;
      if (!writable) {
        byId("create-analysis").disabled = true;
        renderResult(null);
        return;
      }
      const entry = store.get(state.selectedId);
      const result = state.analysis || entry.saved;
      const button = byId("create-analysis");
      button.disabled = state.loading || entry.busy || Boolean(result);
      button.textContent = result ? "Analysis saved" : entry.busy ?
        (entry.stage === "verifying" ? "Reading back saved record…" : "Creating analysis…") :
        entry.analysisId ? "Retry saved-record verification" : entry.key ? "Retry analysis with the same request key" : "Create analysis from recorded evidence";
      const status = byId("write-status");
      status.className = entry.error ? "small error" : "small muted";
      if (entry.error && !result) status.textContent = entry.error + " No saved state is claimed. " +
        (entry.analysisId ? "Retry will read record " + entry.analysisId + "; it will not create another record." :
          entry.key ? "Retry will reuse the same request key to avoid duplicate records." : "No write was sent.") +
        (entry.key && !entry.persisted ? " Keep this tab open: the browser could not retain the retry key across reloads." : "");
      else if (entry.busy) status.textContent = entry.stage === "verifying" ? "Create response received. Verifying through an independent GET before marking this record saved." : "Submitting the evidence review to the API…";
      else if (entry.key && !result) status.textContent = "An unfinished request was retained. Retry safely to establish its outcome.";
      else status.textContent = result ? "This record was fetched from the API. Reopening its link requires the same service and stored record to remain available." : "Only the reported context and existing evidence are reviewed.";
      renderResult(result);
    }
    function validDetail(value, id) {
      const review = value && value.sourceReview;
      if (review != null && (review.kind !== "OFFICIAL_SOURCE_REVIEW" || review.modelRun !== false ||
          review.deviceTested !== false || !["title", "url", "documentVersion", "applicability", "finding", "condition", "nextCheck", "notEstablished", "reviewedAt", "caseSha256"].every(key => typeof review[key] === "string") ||
          !safeSourceUrl(review.url))) throw new Error("The supplementary source review did not match its contract.");
      if (!value || !value.case || value.case.id !== id || typeof value.case.question !== "string" ||
          !value.case.reportedContext || Array.isArray(value.case.reportedContext) || typeof value.case.reportedContext !== "object" ||
          !Object.values(value.case.reportedContext).every(item => item === null || typeof item === "string") ||
          !strings(value.case.missingContext) || !Array.isArray(value.runs) ||
          !value.runs.every(run => run.caseId === id && typeof run.id === "string" && run.kind === "RECORDED_EXPLORATORY" &&
            run.live === false && run.baselineEligible === false && run.deviceTested === false && typeof run.modelDisplay === "string" &&
            (run.exactModelVersion === null || typeof run.exactModelVersion === "string") && typeof run.observedAt === "string" &&
            Array.isArray(run.steps) && run.steps.every(step => typeof step.title === "string" && typeof step.text === "string") &&
            Array.isArray(run.sources) && run.sources.every(source => typeof source.title === "string" && typeof source.url === "string"))) {
        throw new Error("The question evidence did not match the expected data contract.");
      }
      return value;
    }
    async function loadRoute() {
      const epoch = ++state.epoch;
      emitCase(null);
      state.loading = true; renderWrite();
      byId("page-message").className = "muted";
      byId("page-message").textContent = "Loading question evidence…";
      byId("retry-route").hidden = true;
      byId("workspace").setAttribute("aria-busy", "true");
      try {
        let route = parseRoute(win.location.hash);
        if (research && (!route || route.type === "research")) {
          byId("historical-archive").hidden = true;
          byId("research-workbench").hidden = false;
          await research.load(route && route.id);
          return;
        }
        if (research) {
          research.cancel();
          byId("historical-archive").hidden = false;
          byId("research-workbench").hidden = true;
        }
        if (!state.mode) { await loadCatalog(); return; }
        if (!route) {
          if (!state.cases.length) throw new Error("No public questions are available.");
          route = { type: "case", id: state.cases[0].id };
          win.history.replaceState(null, "", routeHash(route.type, route.id));
        }
        let analysis = null;
        let caseId = route.id;
        if (route.type === "analysis") {
          if (state.mode !== "PERSISTENT_REVIEW") throw new Error("Saved analyses are unavailable in this public read-only demo. Choose a public question.");
          const reply = await request("/api/analyses/" + encodeURIComponent(route.id));
          analysis = validateAnalysis(reply.analysis, null, route.id);
          caseId = analysis.caseId;
        }
        if (epoch !== state.epoch) return;
        const detail = validDetail(await request("/api/cases/" + encodeURIComponent(caseId)), caseId);
        if (epoch !== state.epoch) return;
        state.selectedId = caseId; state.detail = detail; state.analysis = analysis; state.loading = false;
        const clarificationPrompts = renderDetail(detail);
        emitCase(route.type === "case" ? caseId : null, clarificationPrompts);
        byId("page-message").textContent = "";
      } catch (error) {
        if (epoch !== state.epoch) return;
        if (research && !byId("research-workbench").hidden) {
          research.cancel();
          byId("research-content").replaceChildren();
          byId("research-status").textContent = error.message + " Choose a valid research case or historical evidence link.";
        }
        byId("page-message").className = "error";
        byId("page-message").textContent = error.message + (state.detail ? " The previous question and any verified result remain below." : "");
        byId("retry-route").hidden = false;
      } finally {
        if (epoch === state.epoch) { state.loading = false; byId("workspace").setAttribute("aria-busy", "false"); renderWrite(); }
      }
    }
    async function loadCatalog() {
      byId("retry-catalog").hidden = true;
      byId("catalog-message").className = "muted";
      byId("catalog-message").textContent = "Loading questions…";
      try {
        const payload = await request("/api/cases");
        if (!Array.isArray(payload.cases) || !payload.cases.every(item => typeof item.id === "string" && /^[A-Za-z0-9_-]{1,120}$/.test(item.id) && typeof item.question === "string" && Number.isInteger(item.recordedRunCount) && item.recordedRunCount >= 0)) throw new Error("The question list did not match the expected data contract.");
        if (!["PUBLIC_READ_ONLY", "PERSISTENT_REVIEW"].includes(payload.mode)) throw new Error("Deployment capabilities could not be verified; saving remains disabled.");
        state.mode = payload.mode;
        byId("deployment-mode").textContent = state.mode === "PUBLIC_READ_ONLY" ?
          "Public read-only demo · Public questions, recorded exploratory runs and official-source research only. No saved analyses, database access or live model calls." :
          "Persistent review workspace · Creating a record requires independent API read-back. No live model or device test is run.";
        byId("analysis-section").hidden = state.mode !== "PERSISTENT_REVIEW";
        state.cases = payload.cases; renderCatalog();
        byId("catalog-message").textContent = state.cases.length ? "" : "No questions are available.";
        await loadRoute();
      } catch (error) {
        byId("catalog-message").className = "error";
        byId("catalog-message").textContent = error.message;
        byId("retry-catalog").hidden = false;
      }
    }
    byId("create-analysis").addEventListener("click", async () => {
      if (state.mode !== "PERSISTENT_REVIEW" || state.loading || !state.selectedId || state.analysis) return;
      const caseId = state.selectedId, epoch = state.epoch;
      try {
        const saved = await store.create(caseId);
        if (state.epoch !== epoch || state.selectedId !== caseId || state.loading) return;
        state.analysis = saved;
        win.history.pushState(null, "", routeHash("analysis", saved.id));
        renderWrite();
      } catch (_) { /* Store renders the explicit retry state; do not create a new key. */ }
    });
    byId("previous-case").addEventListener("click", () => {
      const index = state.cases.findIndex(item => item.id === state.selectedId);
      if (index > 0) goToCase(state.cases[index - 1].id);
    });
    byId("next-case").addEventListener("click", () => {
      const index = state.cases.findIndex(item => item.id === state.selectedId);
      if (index >= 0 && index < state.cases.length - 1) goToCase(state.cases[index + 1].id);
    });
    byId("retry-catalog").addEventListener("click", loadCatalog);
    byId("retry-route").addEventListener("click", loadRoute);
    byId("skip-to-question").addEventListener("click", event => {
      event.preventDefault();
      const target = research && !byId("research-workbench").hidden ? byId("research-workbench") : byId("workspace");
      target.focus(); target.scrollIntoView({ block: "start" });
    });
    byId("view-source").addEventListener("click", () => { enhancedView = false; applyView(); });
    byId("view-enhanced").addEventListener("click", () => { enhancedView = true; applyView(); });
    applyView();
    win.addEventListener("hashchange", loadRoute);
    if (research && (!win.location.hash || win.location.hash.startsWith("#research="))) loadRoute();
    else loadCatalog();
    return { state, store, loadRoute, research };
  }
  return { safeSourceUrl, parseRoute, routeHash, validateAnalysis, canonical, createRequester, createAnalysisStore, createResearchView, researchMetrics, mount };
});
