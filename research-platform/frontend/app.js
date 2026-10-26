/* Dependency-free client. Exported pure/state helpers are exercised by node --test. */
(function (root, factory) {
  "use strict";
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  if (root.document) api.mount(root);
})(typeof window !== "undefined" ? window : globalThis, function () {
  "use strict";
  const SOURCE_HOSTS = new Set(["stackoverflow.com", "techdocs.zebra.com", "developer.zebra.com"]);
  const STORAGE_PREFIX = "question-analysis.pending.v1.";
  const FIELD_LABELS = {
    deviceModel: "Device", androidVersion: "Android version",
    enterpriseBrowserVersion: "Enterprise Browser version", licensing: "Required feature licenses", integrationNeeds: "Requested capabilities", operatingConstraint: "Operating constraint", mxVersion: "MX version", oemInfoVersion: "OEMinfo version", symptoms: "Reported symptoms", futureRequirement: "Requested applicability", sourceProvenance: "Source provenance", resolutionStatus: "Resolution status",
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
    if (entries.length !== 1 || !["case", "analysis"].includes(entries[0][0]) ||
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
      if (typeof path !== "string" || !/^\/api\/(?:health|cases(?:\/[A-Za-z0-9_-]{1,120})?|analyses(?:\/[A-Za-z0-9_-]{1,120})?)$/.test(path)) {
        throw new Error("The request path is not a supported same-origin API route.");
      }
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

  function mount(win) {
    const doc = win.document;
    const byId = id => doc.getElementById(id);
    const request = createRequester(win.fetch.bind(win));
    let sessionStore = null;
    try { sessionStore = win.sessionStorage; } catch (_) { /* Private browser mode. */ }
    const state = { mode: null, cases: [], selectedId: null, detail: null, analysis: null, epoch: 0, loading: false };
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
      {id:"ZF-WEB-INTEGRATION",label:"Meeting case · Web integration",purpose:"Support the forum responder: seven requirements, missing versions, versioned evidence, and a reviewed unsent reply."},
      { id: "ZF-TC52X-MAUI-SERIAL", label: "Start · Zebra forum", purpose: "Help a forum maintainer inspect a real question, separate missing version context from failure evidence, and prepare an unsent reply for human review." },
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
        "ZF-WEB-INTEGRATION": ["Confirm exact device identifiers, installed Android/DataWedge/Enterprise Browser/MX versions and OCR licensing before device-specific guidance.", "For each requirement, distinguish the original question, versioned official evidence and an untested integration path; draft a bounded clarification instead of assuming Chrome and Enterprise Browser are equivalent."],
        "ZF-TC52X-MAUI-SERIAL": [
          "Confirm installed Android, MX and OEMinfo versions; Android 13+ is a requested compatibility check, not a reported installed version.",
          "Compare the exact OEMinfo service URI, caller package and signing certificate with the authorization result before proposing a fix; keep the reply conditional until device behavior is tested."
        ],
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
      const isForum = item.id === "ZF-TC52X-MAUI-SERIAL";
      const isWeb = item.id === "ZF-WEB-INTEGRATION";
      const installed = isForum ? item.reportedContext.oemInfoVersion : item.reportedContext.installedDataWedgeVersion;
      const versionLabel = isForum ? "Installed OEMinfo: " : "Installed DataWedge: ";
      byId("version-guidance").textContent = detail.sourceReview ?
        versionLabel + (installed || "not reported") + ". Reviewed documentation: " + detail.sourceReview.documentVersion + ". " + detail.sourceReview.condition :
        versionLabel + (installed || "not reported") + ". No supplementary official-source applicability review is available for this case. Do not infer compatibility from another case.";
      if (isWeb) byId("version-guidance").textContent = "Device and software choices are not finalized. Match each requirement to the relevant official product/version; no historical forum reply or model response proves compatibility.";
      renderTour();
      const runs = detail.runs;
      const reviewPanel = byId("source-review"); reviewPanel.replaceChildren();
      const review = detail.sourceReview;
      if (review) {
        reviewPanel.append(element("h3", "Official documentation research"),
          sourceLink(review.title + (isForum ? " · " : " · DataWedge ") + review.documentVersion, review.url),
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
      byId("workspace").focus();
      byId("workspace").scrollIntoView({ block: "start" });
    });
    byId("view-source").addEventListener("click", () => { enhancedView = false; applyView(); });
    byId("view-enhanced").addEventListener("click", () => { enhancedView = true; applyView(); });
    applyView();
    win.addEventListener("hashchange", loadRoute);
    loadCatalog();
    return { state, store, loadRoute };
  }
  return { safeSourceUrl, parseRoute, routeHash, validateAnalysis, canonical, createRequester, createAnalysisStore, mount };
});
