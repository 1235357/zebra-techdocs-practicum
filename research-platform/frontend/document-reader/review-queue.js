"use strict";
(function () {
  /* =========================================================================
   * 1. Shared CSP-Safe DOM, Audio (Web Speech), SVG Builder & Export Helpers
   *    Pure DOM node builders, zero inline style attributes, zero network calls.
   * ========================================================================= */
  const SVG_NS = "http://www.w3.org/2000/svg";

  function el(tag, attrs, children) {
    const node = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach((k) => {
        const v = attrs[k];
        if (v === null || v === undefined || v === false) return;
        if (k === "className") node.className = v;
        else if (k === "text") node.textContent = v;
        else if (k === "value") node.value = String(v);
        else if (k === "dataset") {
          Object.keys(v).forEach((dk) => {
            node.dataset[dk] = v[dk];
          });
        } else if (k.startsWith("on") && typeof v === "function") {
          node.addEventListener(k.slice(2).toLowerCase(), v);
        } else if (v === true) {
          node.setAttribute(k, "");
        } else {
          node.setAttribute(k, String(v));
        }
      });
    }
    if (children) {
      (Array.isArray(children) ? children : [children]).forEach((child) => {
        if (child === null || child === undefined || child === false) return;
        node.append(typeof child === "string" ? document.createTextNode(child) : child);
      });
    }
    return node;
  }

  function svgEl(tag, attrs, children) {
    const node = document.createElementNS(SVG_NS, tag);
    if (attrs) {
      Object.keys(attrs).forEach((k) => {
        const v = attrs[k];
        if (v === null || v === undefined || v === false) return;
        if (k === "text") node.textContent = String(v);
        else node.setAttribute(k, String(v));
      });
    }
    if (children) {
      (Array.isArray(children) ? children : [children]).forEach((c) => {
        if (c) node.appendChild(c);
      });
    }
    return node;
  }

  function wrapSvgLines(text, maxChars, maxLines) {
    const words = String(text || "").trim().split(/\s+/).filter(Boolean);
    const lines = [];
    let current = "";
    words.forEach((w) => {
      const candidate = current ? current + " " + w : w;
      if (candidate.length <= maxChars || !current) {
        current = candidate;
      } else {
        lines.push(current);
        current = w;
      }
    });
    if (current) lines.push(current);
    if (lines.length > maxLines) {
      const trimmed = lines.slice(0, maxLines);
      trimmed[maxLines - 1] = trimmed[maxLines - 1].slice(0, Math.max(4, maxChars - 1)) + "\u2026";
      return trimmed;
    }
    return lines;
  }

  function svgTextBlock(x, y, text, opts) {
    const o = opts || {};
    const lines = wrapSvgLines(text, o.maxChars || 28, o.maxLines || 3);
    const lineHeight = o.lineHeight || 16;
    const g = svgEl("g");
    lines.forEach((line, i) => {
      g.appendChild(
        svgEl("text", {
          x,
          y: y + i * lineHeight,
          fill: o.fill || "#202324",
          "font-family": o.mono ? "Consolas, ui-monospace, monospace" : "Arial, Helvetica, sans-serif",
          "font-size": o.size || 12,
          "font-weight": o.weight || "400",
          "text-anchor": o.anchor || "start",
          text: line,
        })
      );
    });
    return g;
  }

  function serializeSvg(svgNode) {
    const clone = svgNode.cloneNode(true);
    clone.setAttribute("xmlns", SVG_NS);
    return '<?xml version="1.0" encoding="UTF-8"?>\n' + new XMLSerializer().serializeToString(clone);
  }

  let toastTimer = null;
  let toastNode = null;
  function showToast(message) {
    if (!toastNode) {
      toastNode = el("div", {
        id: "zebra-feedback-toast",
        className: "zux-toast",
        role: "status",
        "aria-live": "polite",
        "aria-atomic": "true",
      });
      document.body.appendChild(toastNode);
    }
    toastNode.textContent = "\u2713 " + message;
    toastNode.classList.add("is-visible");
    if (toastTimer) window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => {
      if (toastNode) toastNode.classList.remove("is-visible");
    }, 2100);
  }

  function updateTabBadge(tabKey, text, complete) {
    const tab = document.querySelector('#portal-tabs [data-portal-tab="' + tabKey + '"]');
    if (!tab) return;
    let badge = tab.querySelector(".zux-tab-progress");
    if (!text) {
      if (badge) badge.remove();
      return;
    }
    if (!badge) {
      badge = el("span", { className: "zux-tab-progress" });
      tab.appendChild(badge);
    }
    badge.textContent = text;
    badge.classList.toggle("is-complete", Boolean(complete));
  }

  function copyWithFeedback(text, button, defaultLabel, toastMessage) {
    const finish = () => {
      if (button) {
        button.textContent = "Copied \u2713";
        button.classList.add("is-copied");
        window.setTimeout(() => {
          button.textContent = button.dataset.baseLabel || defaultLabel;
          button.classList.remove("is-copied");
        }, 1700);
      }
      if (toastMessage) showToast(toastMessage);
    };
    const fallback = () => {
      const ta = el("textarea", { readonly: true, className: "zux-offscreen" });
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      try {
        document.execCommand("copy");
        finish();
      } catch {
        showToast("Copy unavailable in this browser.");
      }
      ta.remove();
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(finish).catch(fallback);
    } else {
      fallback();
    }
  }

  function downloadTextFile(filename, content, mimeType) {
    try {
      const blob = new Blob([content], { type: mimeType || "text/markdown;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = el("a", { href: url, download: filename, hidden: true });
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      showToast("Saved " + filename);
    } catch {
      showToast("Download unavailable in this browser.");
    }
  }

  function readJsonStorage(storageKey, fallback) {
    try {
      const raw = window.localStorage.getItem(storageKey);
      if (!raw) return fallback;
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === "object" ? parsed : fallback;
    } catch {
      return fallback;
    }
  }

  function writeJsonStorage(storageKey, value) {
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(value));
    } catch {}
  }

  /* =========================================================================
   * 2. Real-Time Local Audio Briefing Engine (Web Speech API — Zero Network)
   *    Strictly opt-in on click; auto-stops on navigation or switching items.
   * ========================================================================= */
  const AudioBrief = (function () {
    const supported =
      typeof window !== "undefined" &&
      "speechSynthesis" in window &&
      typeof window.SpeechSynthesisUtterance === "function";
    let activeButton = null;
    let activeDefaultLabel = "";
    let activeId = null;

    function resetActive() {
      if (activeButton) {
        activeButton.textContent = activeDefaultLabel || "Listen";
        activeButton.classList.remove("is-speaking");
        activeButton.setAttribute("aria-pressed", "false");
      }
      activeButton = null;
      activeDefaultLabel = "";
      activeId = null;
    }

    function stop() {
      if (supported) {
        try {
          window.speechSynthesis.cancel();
        } catch {}
      }
      resetActive();
    }

    function toggle(id, spokenText, button, defaultLabel) {
      if (!supported) {
        showToast("Browser speech synthesis is unavailable here.");
        return;
      }
      const wasSame = activeId === id;
      stop();
      if (wasSame) return;

      try {
        const utter = new window.SpeechSynthesisUtterance(spokenText);
        utter.lang = "en-US";
        utter.rate = 1.04;
        activeId = id;
        activeButton = button;
        activeDefaultLabel = defaultLabel;
        button.textContent = "Stop audio";
        button.classList.add("is-speaking");
        button.setAttribute("aria-pressed", "true");
        utter.onend = () => {
          if (activeId === id) resetActive();
        };
        utter.onerror = () => {
          if (activeId === id) resetActive();
        };
        window.speechSynthesis.speak(utter);
      } catch {
        resetActive();
      }
    }

    window.addEventListener("hashchange", stop);
    window.addEventListener("beforeunload", stop);

    return { supported, toggle, stop };
  })();

  /* =========================================================================
   * 3. Real-Time Vector Diagram Generators (Pure DOM SVG — Crisp & Exportable)
   * ========================================================================= */
  function buildComparisonSvg(spec) {
    // Clean 720x208 Swiss-editorial diagram: Left -> Center Status -> Right + Bottom Action Note
    const svg = svgEl("svg", {
      viewBox: "0 0 720 210",
      class: "zux-live-svg",
      role: "img",
      "aria-label": spec.ariaLabel || spec.title,
    });

    svg.appendChild(svgEl("rect", { x: 0, y: 0, width: 720, height: 210, fill: "#faf9f7" }));
    svg.appendChild(svgEl("rect", { x: 1, y: 1, width: 718, height: 208, fill: "none", stroke: "#d4dcd8", "stroke-width": 1 }));

    // Header strip
    svg.appendChild(svgEl("rect", { x: 1, y: 1, width: 718, height: 32, fill: "#ecece9" }));
    svg.appendChild(
      svgEl("text", {
        x: 16,
        y: 21,
        fill: "#202324",
        "font-family": "Arial, Helvetica, sans-serif",
        "font-size": 12,
        "font-weight": "700",
        text: spec.title,
      })
    );
    svg.appendChild(
      svgEl("text", {
        x: 704,
        y: 21,
        fill: "#515759",
        "font-family": "Arial, Helvetica, sans-serif",
        "font-size": 11,
        "text-anchor": "end",
        text: spec.badge || "Live SVG",
      })
    );

    const tone = spec.tone || "conflict"; // "conflict" | "keep" | "hold" | "fanout"
    const leftStroke = tone === "keep" ? "#238756" : "#c25e00";
    const leftFill = tone === "keep" ? "#eff8f3" : "#fff7f2";
    const rightStroke = tone === "hold" ? "#d97706" : "#164ea4";
    const rightFill = tone === "hold" ? "#fffaf0" : "#eef4fc";
    const midColor = tone === "keep" ? "#146c43" : tone === "hold" ? "#9a4d00" : "#b42318";

    // Left Box
    svg.appendChild(svgEl("rect", { x: 20, y: 50, width: 276, height: 102, fill: leftFill, stroke: leftStroke, "stroke-width": 1.5 }));
    svg.appendChild(
      svgEl("text", {
        x: 32,
        y: 69,
        fill: leftStroke,
        "font-family": "Arial, Helvetica, sans-serif",
        "font-size": 10,
        "font-weight": "700",
        text: (spec.leftKicker || "CURRENT LIVE PAGE").toUpperCase(),
      })
    );
    svg.appendChild(svgTextBlock(32, 90, spec.leftText, { maxChars: 34, maxLines: 3, size: 12, mono: Boolean(spec.leftMono) }));

    // Center connector
    const lineAttrs = {
      x1: 298,
      y1: 101,
      x2: 422,
      y2: 101,
      stroke: midColor,
      "stroke-width": 2,
    };
    if (tone === "conflict" || tone === "hold") lineAttrs["stroke-dasharray"] = "5 4";
    svg.appendChild(svgEl("line", lineAttrs));
    svg.appendChild(svgEl("polygon", { points: "422,101 413,96 413,106", fill: midColor }));
    svg.appendChild(svgEl("rect", { x: 312, y: 84, width: 96, height: 22, fill: "#ffffff", stroke: midColor, "stroke-width": 1.2 }));
    svg.appendChild(
      svgEl("text", {
        x: 360,
        y: 99,
        fill: midColor,
        "font-family": "Arial, Helvetica, sans-serif",
        "font-size": 10,
        "font-weight": "700",
        "text-anchor": "middle",
        text: spec.relation || (tone === "keep" ? "MATCHES" : tone === "hold" ? "MISSING FACTS" : "DISAGREES"),
      })
    );

    // Right Box
    svg.appendChild(svgEl("rect", { x: 424, y: 50, width: 276, height: 102, fill: rightFill, stroke: rightStroke, "stroke-width": 1.5 }));
    svg.appendChild(
      svgEl("text", {
        x: 436,
        y: 69,
        fill: rightStroke,
        "font-family": "Arial, Helvetica, sans-serif",
        "font-size": 10,
        "font-weight": "700",
        text: (spec.rightKicker || "EXPECTED / CHECK").toUpperCase(),
      })
    );
    svg.appendChild(svgTextBlock(436, 90, spec.rightText, { maxChars: 34, maxLines: 3, size: 12, mono: Boolean(spec.rightMono) }));

    // Bottom takeaway strip
    svg.appendChild(svgEl("rect", { x: 20, y: 166, width: 680, height: 30, fill: "#ffffff", stroke: "#d4dcd8", "stroke-width": 1 }));
    svg.appendChild(
      svgEl("text", {
        x: 32,
        y: 185,
        fill: "#202324",
        "font-family": "Arial, Helvetica, sans-serif",
        "font-size": 11.5,
        "font-weight": "600",
        text: wrapSvgLines(spec.footer || "", 102, 1)[0] || "",
      })
    );

    return svg;
  }

  function buildContractMapSvg(analysis) {
    // Live SVG generated directly from whatever prose + code the writer pasted
    const rows = Math.max(1, Math.min(5, Math.max(analysis.matched.length + analysis.mismatches.length + analysis.proseOnly.length, analysis.codeOnly.length)));
    const height = Math.max(195, 96 + rows * 28);
    const svg = svgEl("svg", {
      viewBox: "0 0 720 " + height,
      class: "zux-live-svg",
      role: "img",
      "aria-label": "Real-time prose versus code identifier map",
    });

    svg.appendChild(svgEl("rect", { x: 0, y: 0, width: 720, height, fill: "#faf9f7" }));
    svg.appendChild(svgEl("rect", { x: 1, y: 1, width: 718, height: height - 2, fill: "none", stroke: "#d4dcd8", "stroke-width": 1 }));
    svg.appendChild(svgEl("rect", { x: 1, y: 1, width: 718, height: 32, fill: "#ecece9" }));
    svg.appendChild(
      svgEl("text", {
        x: 16,
        y: 21,
        fill: "#202324",
        "font-family": "Arial, Helvetica, sans-serif",
        "font-size": 12,
        "font-weight": "700",
        text: "Live Prose \u2194 Code Contract Map (generated from your text)",
      })
    );
    svg.appendChild(
      svgEl("text", {
        x: 704,
        y: 21,
        fill: "#515759",
        "font-family": "Arial, Helvetica, sans-serif",
        "font-size": 11,
        "text-anchor": "end",
        text: analysis.matched.length + " matched \u00b7 " + analysis.mismatches.length + " conflict",
      })
    );

    // Column titles
    svg.appendChild(svgEl("text", { x: 22, y: 54, fill: "#515759", "font-family": "Arial, Helvetica, sans-serif", "font-size": 10, "font-weight": "700", text: "PROSE IDENTIFIERS" }));
    svg.appendChild(svgEl("text", { x: 360, y: 54, fill: "#515759", "font-family": "Arial, Helvetica, sans-serif", "font-size": 10, "font-weight": "700", "text-anchor": "middle", text: "CONTRACT STATUS" }));
    svg.appendChild(svgEl("text", { x: 454, y: 54, fill: "#515759", "font-family": "Arial, Helvetica, sans-serif", "font-size": 10, "font-weight": "700", text: "CODE IDENTIFIERS" }));

    const entries = [];
    analysis.mismatches.slice(0, 3).forEach((m) =>
      entries.push({ left: m.proseKey, right: m.codeKey, status: m.reason || "MISMATCH", color: "#b42318", bg: "#fff5f5" })
    );
    analysis.matched.slice(0, 3).forEach((k) =>
      entries.push({ left: k, right: k, status: "MATCHED", color: "#146c43", bg: "#eff8f3" })
    );
    analysis.proseOnly.slice(0, 2).forEach((k) =>
      entries.push({ left: k, right: "(not in sample)", status: "PROSE ONLY", color: "#9a4d00", bg: "#fffaf0" })
    );
    analysis.codeOnly.slice(0, 2).forEach((k) =>
      entries.push({ left: "(not in prose)", right: k, status: "CODE ONLY", color: "#9a4d00", bg: "#fffaf0" })
    );

    if (!entries.length) {
      svg.appendChild(
        svgEl("text", {
          x: 360,
          y: 112,
          fill: "#515759",
          "font-family": "Arial, Helvetica, sans-serif",
          "font-size": 12.5,
          "text-anchor": "middle",
          text: "Paste prose and code containing API keys, XML parms, or method names to map them live.",
        })
      );
      return svg;
    }

    const trimKey = (k) => (k.length > 31 ? "\u2026" + k.slice(-30) : k);
    entries.slice(0, 5).forEach((row, idx) => {
      const y = 66 + idx * 28;
      svg.appendChild(svgEl("rect", { x: 20, y, width: 256, height: 22, fill: row.bg, stroke: row.color, "stroke-width": 1 }));
      svg.appendChild(svgEl("text", { x: 28, y: y + 15, fill: "#202324", "font-family": "Consolas, monospace", "font-size": 10.5, text: trimKey(row.left) }));

      const lineOpts = { x1: 276, y1: y + 11, x2: 452, y2: y + 11, stroke: row.color, "stroke-width": 1.5 };
      if (row.status !== "MATCHED") lineOpts["stroke-dasharray"] = "4 3";
      svg.appendChild(svgEl("line", lineOpts));
      svg.appendChild(svgEl("rect", { x: 316, y: y + 2, width: 88, height: 18, fill: "#ffffff", stroke: row.color, "stroke-width": 1 }));
      svg.appendChild(svgEl("text", { x: 360, y: y + 14, fill: row.color, "font-family": "Arial, Helvetica, sans-serif", "font-size": 9.5, "font-weight": "700", "text-anchor": "middle", text: row.status }));

      svg.appendChild(svgEl("rect", { x: 452, y, width: 248, height: 22, fill: row.bg, stroke: row.color, "stroke-width": 1 }));
      svg.appendChild(svgEl("text", { x: 460, y: y + 15, fill: "#202324", "font-family": "Consolas, monospace", "font-size": 10.5, text: trimKey(row.right) }));
    });

    return svg;
  }

  // Event bus so Role Lens on Tab 1 jumps straight into any Tab 4 panel
  const openWorkbenchTab = (tabName) => {
    window.dispatchEvent(new CustomEvent("zebra:open-wb", { detail: { tab: tabName } }));
    window.location.hash = "#agent-progress";
  };

  /* =========================================================================
   * 4. Tab 3 Case Evidence Table (Product Chips, Disposition Chips, Search)
   * ========================================================================= */
  (function initCaseTableQueue() {
    const select = document.getElementById("review-group");
    const status = document.getElementById("review-count");
    const rows = Array.from(document.querySelectorAll("tr[data-review-group]"));
    if (!select || !status || !rows.length) return;

    const key = "zebra.review.disposition";
    const queryKey = "zebra.review.query";
    const productKey = "zebra.review.product";
    let activeProduct = "all";

    const controls = el("div", { className: "zux-search-bar" });
    const label = el("label", { for: "case-query", className: "zux-search-label", text: "Search cases" });
    const query = el("input", {
      id: "case-query",
      type: "search",
      className: "zux-search-input",
      placeholder: "Keyword, API name, or Case ID (e.g. Target URI, GET_CONFIG, EHS)",
    });
    const reset = el("button", {
      type: "button",
      className: "zux-btn-subtle",
      text: "Reset all filters",
    });
    controls.append(label, query, reset);

    const productDefs = [
      { key: "all", label: "All products", match: null },
      { key: "datawedge", label: "DataWedge", match: /datawedge|set_config|get_config|soft scan|scanner input|rfid/i },
      { key: "stagenow", label: "StageNow / MX", match: /stagenow|filemgr|file manager|mx /i },
      { key: "eb", label: "Enterprise Browser", match: /enterprise browser|buttonbar|rhofile|feature demo/i },
      { key: "ehs", label: "Enterprise Home Screen", match: /enterprise home screen|\behs\b/i },
      { key: "emdk", label: "EMDK / Xamarin", match: /emdk|xamarin|maui/i },
      { key: "oeminfo", label: "OEMinfo / OEMConfig", match: /oeminfo|oemconfig/i },
    ];
    const productRow = el("div", {
      className: "zux-chip-row zux-product-row",
      role: "group",
      "aria-label": "Filter by Zebra product",
    });
    productRow.appendChild(el("span", { className: "zux-filter-eyebrow", text: "Product:" }));
    const productChips = productDefs.map((def) => {
      const chip = el("button", {
        type: "button",
        className: "zux-chip zux-chip-product" + (def.key === "all" ? " is-active" : ""),
        text: def.label,
        dataset: { product: def.key },
        "aria-pressed": String(def.key === "all"),
        onClick: () => {
          activeProduct = def.key;
          try {
            if (activeProduct === "all") sessionStorage.removeItem(productKey);
            else sessionStorage.setItem(productKey, activeProduct);
          } catch {}
          update();
          document.querySelector("#cases .table-scroll")?.scrollTo({ top: 0, left: 0, behavior: "instant" });
        },
      });
      productRow.appendChild(chip);
      return chip;
    });

    const chipRow = el("div", {
      className: "zux-chip-row",
      role: "group",
      "aria-label": "Quick disposition filters",
    });
    chipRow.appendChild(el("span", { className: "zux-filter-eyebrow", text: "Decision:" }));
    const chips = Array.from(select.options).map((opt) => {
      const chip = el("button", {
        type: "button",
        className: "zux-chip",
        text: opt.textContent.trim(),
        dataset: { value: opt.value },
        "aria-pressed": String(select.value === opt.value),
        onClick: () => {
          select.value = opt.value;
          select.dispatchEvent(new Event("change"));
        },
      });
      chipRow.appendChild(chip);
      return chip;
    });

    // Quick Read Multimodal Spotlight Card (plain-English breakdown + live SVG + audio for ALL 57 cases!)
    const spotlight = el("section", {
      id: "zux-case-spotlight",
      className: "zux-spotlight",
      hidden: true,
      "aria-label": "Case Quick Read",
    });

    const reviewControls = select.closest(".review-controls");
    if (reviewControls) {
      const toolbarShell = el("div", { className: "zux-cases-toolbar" }, [controls, productRow, chipRow]);
      reviewControls.before(toolbarShell, spotlight);
      reviewControls.classList.add("zux-controls-compact");
    }

    const searchText = (value) => value.toLowerCase().replace(/[_\u2010-\u2015\u2212]/g, "-");
    const rawTexts = rows.map((row) => Array.from(row.cells, (c) => c.textContent).join(" "));
    const texts = rawTexts.map((t) => searchText(t));
    const browseLink = document.querySelector('#agent-progress a[href="#case-review-title"]');

    const groupMeta = {
      candidate: { label: "Editorial Candidate", tone: "conflict", relation: "REVIEW EDIT" },
      existing: { label: "Existing Guidance Sufficient", tone: "keep", relation: "KEEP DOC" },
      hold: { label: "More Evidence Needed", tone: "hold", relation: "HOLD / TRIAGE" },
      historical: { label: "Historical Reference", tone: "hold", relation: "ARCHIVED" },
      correction: { label: "Internal Draft Note Fix", tone: "hold", relation: "NOTE FIX" },
    };

    const rowRecords = rows.map((row) => {
      const idLink = row.cells[0]?.querySelector("a");
      const forumLink = row.cells[0]?.querySelector("a.forum-source");
      const officialLink = row.cells[3]?.querySelector('a[href^="https://"]');
      const actionCell = row.cells[row.cells.length - 1];
      return {
        row,
        group: row.dataset.reviewGroup || "candidate",
        caseId: idLink?.textContent?.trim() || "",
        previewHref: idLink?.getAttribute("href") || "",
        forumHref: forumLink?.href || "",
        officialHref: officialLink?.href || "",
        component: row.cells[1]?.textContent?.trim() || "",
        finding: row.cells[2]?.textContent?.trim() || "",
        evidence: row.cells[4]?.textContent?.trim() || "",
        decision: actionCell?.querySelector(".current-action")?.textContent?.trim() || "",
        fullAction: actionCell?.textContent?.trim() || "",
      };
    });

    let activeSpotlightRow = null;

    function openSpotlight(rec) {
      activeSpotlightRow = rec.row;
      rows.forEach((r) => r.classList.toggle("is-spotlight-active", r === rec.row));
      const visibleRecs = rowRecords.filter((r) => !r.row.hidden);
      const pos = visibleRecs.indexOf(rec);
      const gm = groupMeta[rec.group] || groupMeta.candidate;

      const svgNode = buildComparisonSvg({
        title: rec.caseId + " \u00b7 " + rec.component,
        badge: gm.label,
        tone: gm.tone,
        leftKicker: "EVIDENCE & FINDING",
        leftText: rec.finding + (rec.evidence ? " \u2014 " + rec.evidence : ""),
        relation: gm.relation,
        rightKicker: "RECOMMENDED NEXT STEP",
        rightText: rec.decision || rec.fullAction,
        footer: "Quick-read visual summary generated locally from case " + rec.caseId + ".",
      });

      const listenBtn = AudioBrief.supported
        ? el("button", {
            type: "button",
            className: "zux-mini-util",
            text: "\uD83D\uDD0A Listen (15s)",
            "aria-pressed": "false",
            onClick: () => {
              const spoken =
                rec.component +
                ". Status: " +
                gm.label +
                ". Finding: " +
                rec.finding +
                ". Evidence: " +
                rec.evidence +
                ". Next step: " +
                rec.decision;
              AudioBrief.toggle("spot-" + rec.caseId, spoken, listenBtn, "\uD83D\uDD0A Listen (15s)");
            },
          })
        : null;

      const dlSvgBtn = el("button", {
        type: "button",
        className: "zux-mini-util",
        text: "Download SVG",
        onClick: () => downloadTextFile(rec.caseId.toLowerCase() + "-summary.svg", serializeSvg(svgNode), "image/svg+xml;charset=utf-8"),
      });

      const copyBtn = el("button", {
        type: "button",
        className: "zux-mini-copy",
        text: "Copy case note",
        onClick: () => {
          const summary = [
            "Case Ref: " + rec.caseId + (rec.component ? " \u2014 " + rec.component : ""),
            "Status: " + gm.label,
            rec.finding ? "Finding: " + rec.finding : "",
            rec.evidence ? "Evidence: " + rec.evidence : "",
            rec.decision ? "Decision: " + rec.decision : "",
            rec.officialHref ? "Official TechDocs: " + rec.officialHref : "",
          ]
            .filter(Boolean)
            .join("\n");
          copyWithFeedback(summary, copyBtn, "Copy case note", "Copied note for " + rec.caseId);
        },
      });

      const prevBtn = el("button", {
        type: "button",
        className: "zux-mini-util",
        text: "\u2190 Prev",
        disabled: pos <= 0,
        onClick: () => {
          if (pos > 0) openSpotlight(visibleRecs[pos - 1]);
        },
      });
      const nextBtn = el("button", {
        type: "button",
        className: "zux-mini-util",
        text: "Next \u2192",
        disabled: pos < 0 || pos >= visibleRecs.length - 1,
        onClick: () => {
          if (pos >= 0 && pos < visibleRecs.length - 1) openSpotlight(visibleRecs[pos + 1]);
        },
      });
      const closeBtn = el("button", {
        type: "button",
        className: "zux-mini-util",
        text: "Close \u00d7",
        "aria-label": "Close Quick Read",
        onClick: () => {
          spotlight.hidden = true;
          activeSpotlightRow = null;
          rows.forEach((r) => r.classList.remove("is-spotlight-active"));
          AudioBrief.stop();
        },
      });

      const headerBar = el("div", { className: "zux-spot-head" }, [
        el("div", { className: "zux-spot-title-wrap" }, [
          el("span", { className: "zux-wb-tag is-" + (gm.tone === "conflict" ? "edit" : gm.tone), text: gm.label }),
          el("strong", { className: "zux-spot-title", text: rec.component + " (" + rec.caseId + ")" }),
          pos >= 0 ? el("span", { className: "zux-spot-pos", text: pos + 1 + " / " + visibleRecs.length }) : null,
        ]),
        el("div", { className: "zux-util-btns" }, [prevBtn, nextBtn, closeBtn]),
      ]);

      const grid = el("div", { className: "zux-spot-grid" }, [
        el("div", { className: "zux-spot-col" }, [
          el("p", { className: "zux-wb-label", text: "1. What is the documentation finding?" }),
          el("p", { className: "zux-spot-text", text: rec.finding }),
          el("p", { className: "zux-wb-label", text: "2. What we observed in the sources" }),
          el("p", { className: "zux-spot-text", text: rec.evidence }),
          el("p", { className: "zux-wb-label", text: "3. Recommended next step" }),
          el("p", { className: "zux-spot-text is-strong", text: rec.decision }),
        ]),
        el("div", { className: "zux-spot-visual" }, [svgNode]),
      ]);

      const linkRow = el("div", { className: "zux-spot-actions" }, [
        rec.previewHref
          ? el("a", { className: "zux-btn-primary-sm", href: rec.previewHref, text: "Open full side-by-side view \u2192" })
          : null,
        rec.officialHref
          ? el("a", { className: "zux-btn-subtle", href: rec.officialHref, target: "_blank", rel: "noopener noreferrer", text: "Official TechDocs \u2197" })
          : null,
        rec.forumHref
          ? el("a", { className: "zux-btn-subtle", href: rec.forumHref, target: "_blank", rel: "noopener noreferrer", text: "Forum post \u2197" })
          : null,
        listenBtn,
        dlSvgBtn,
        copyBtn,
      ]);

      spotlight.replaceChildren(headerBar, grid, linkRow);
      spotlight.hidden = false;
      spotlight.scrollIntoView({ block: "nearest" });
    }

    document.addEventListener("keydown", (evt) => {
      if (evt.key === "Escape" && !spotlight.hidden) {
        spotlight.hidden = true;
        activeSpotlightRow = null;
        rows.forEach((r) => r.classList.remove("is-spotlight-active"));
        AudioBrief.stop();
      }
    });

    if (browseLink) {
      browseLink.addEventListener("click", (event) => {
        if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || event.button !== 0) return;
        const empty = rows.every((row) => row.hidden);
        window.addEventListener(
          "hashchange",
          () => {
            if (location.hash !== "#case-review-title") return;
            requestAnimationFrame(() => {
              if (location.hash !== "#case-review-title") return;
              const target = empty ? query : document.getElementById("case-review-title");
              target?.focus({ preventScroll: true });
            });
          },
          { once: true }
        );
      });
    }

    rowRecords.forEach((rec) => {
      const actionCell = rec.row.cells[rec.row.cells.length - 1];
      if (!actionCell || !rec.caseId) return;
      const quickReadBtn = el("button", {
        type: "button",
        className: "zux-mini-read",
        text: "Quick Read",
        onClick: () => openSpotlight(rec),
      });
      const copyBtn = el("button", {
        type: "button",
        className: "zux-mini-copy",
        text: "Copy note",
        onClick: () => {
          const summary = [
            "Case Ref: " + rec.caseId + (rec.component ? " \u2014 " + rec.component : ""),
            rec.finding ? "Finding: " + rec.finding : "",
            rec.decision ? "Review Status: " + rec.decision : "",
            rec.officialHref ? "Official TechDocs: " + rec.officialHref : "",
            rec.previewHref ? "Evidence View: " + new URL(rec.previewHref, window.location.href).href : "",
          ]
            .filter(Boolean)
            .join("\n");
          copyWithFeedback(summary, copyBtn, "Copy note", "Copied note for " + rec.caseId);
        },
      });
      actionCell.appendChild(el("div", { className: "zux-row-actions" }, [quickReadBtn, copyBtn]));
    });

    function syncChips() {
      chips.forEach((chip) => {
        const active = chip.dataset.value === select.value;
        chip.classList.toggle("is-active", active);
        chip.setAttribute("aria-pressed", String(active));
      });
      productChips.forEach((chip) => {
        const active = chip.dataset.product === activeProduct;
        chip.classList.toggle("is-active", active);
        chip.setAttribute("aria-pressed", String(active));
      });
    }

    function update() {
      const rawTerms = searchText(query.value).trim();
      const terms = rawTerms ? rawTerms.split(/\s+/) : [];
      const activeProdDef = productDefs.find((d) => d.key === activeProduct);
      let visible = 0;
      rows.forEach((row, i) => {
        const dispOk = select.value === "all" || row.dataset.reviewGroup === select.value;
        const prodOk = !activeProdDef || !activeProdDef.match || activeProdDef.match.test(rawTexts[i]);
        const queryOk = terms.every((term) => texts[i].includes(term));
        row.hidden = !(dispOk && prodOk && queryOk);
        if (!row.hidden) visible++;
      });
      status.textContent = visible
        ? visible + (visible === 1 ? " case shown" : " cases shown")
        : "No matching cases. Try another keyword or reset filters.";
      syncChips();
      if (browseLink) {
        browseLink.textContent =
          visible === rows.length
            ? "browse the " + visible + " reviewed entries"
            : visible === 0
            ? "adjust your case filters (no matches)"
            : "return to your filtered list (" + visible + " of " + rows.length + ")";
      }
    }

    function rememberQuery() {
      try {
        if (query.value.trim()) sessionStorage.setItem(queryKey, query.value);
        else sessionStorage.removeItem(queryKey);
      } catch {}
    }

    query.addEventListener("input", () => {
      rememberQuery();
      update();
      document.querySelector("#cases .table-scroll")?.scrollTo({ top: 0, left: 0, behavior: "instant" });
    });

    reset.addEventListener("click", () => {
      query.value = "";
      activeProduct = "all";
      rememberQuery();
      try {
        sessionStorage.removeItem(productKey);
      } catch {}
      select.value = "all";
      select.dispatchEvent(new Event("change"));
      query.focus();
    });

    try {
      query.value = sessionStorage.getItem(queryKey) || "";
      const saved = sessionStorage.getItem(key);
      if (Array.from(select.options).some((option) => option.value === saved)) select.value = saved;
      const savedProd = sessionStorage.getItem(productKey);
      if (productDefs.some((d) => d.key === savedProd)) activeProduct = savedProd;
    } catch {}

    select.addEventListener("change", () => {
      update();
      const results = document.querySelector("#cases .table-scroll");
      if (results) results.scrollTo({ top: 0, left: 0, behavior: "instant" });
      try {
        if (select.value === "all") sessionStorage.removeItem(key);
        else sessionStorage.setItem(key, select.value);
      } catch {}
    });

    update();
  })();

  /* Horizontal table scroll controls */
  (function initTableColumnScroll() {
    const pane = document.querySelector("#cases .table-scroll");
    if (!pane) return;
    const bar = el("div", { className: "zux-col-scroll-bar" });
    const buttons = [-1, 1].map((direction) => {
      const button = el("button", {
        type: "button",
        className: "zux-btn-subtle",
        text: direction < 0 ? "\u2190 Previous" : "More columns \u2192",
        "aria-label": direction < 0 ? "Previous columns" : "More columns",
        onClick: () => {
          const cells = Array.from(pane.querySelectorAll("thead th"));
          let left = 0;
          const starts = cells.map((cell) => {
            const start = left;
            left += cell.getBoundingClientRect().width;
            return start;
          });
          const x = pane.scrollLeft;
          const target =
            direction > 0 ? starts.find((v) => v > x + 2) : starts.reverse().find((v) => v < x - 2);
          pane.scrollTo({ left: target ?? (direction > 0 ? pane.scrollWidth : 0), behavior: "instant" });
        },
      });
      bar.append(button);
      return button;
    });
    pane.before(bar);

    function refresh() {
      const limit = pane.scrollWidth - pane.clientWidth;
      bar.hidden = limit <= 1;
      buttons[0].disabled = pane.scrollLeft < 1;
      buttons[1].disabled = pane.scrollLeft >= limit - 1;
    }
    pane.addEventListener("scroll", refresh, { passive: true });
    if (typeof ResizeObserver !== "undefined") {
      new ResizeObserver(refresh).observe(pane);
    }
    refresh();
  })();

  /* =========================================================================
   * 5. Tab 1: ONE Clean Role Lens (No Duplicate CTA Box!) + Writer Checklist
   * ========================================================================= */
  (function initFindingsPositiveFeedback() {
    const decisionBox = document.getElementById("decision");
    if (decisionBox) {
      const roleKey = "zebra.portal.roleLens.v1";
      const roles = [
        {
          key: "writer",
          label: "Technical Writer",
          headline: "Check a draft before publishing & fix shared templates",
          summary:
            "Compare prose identifiers against sample code in real time (with a downloadable contract SVG diagram), or inspect the 9 live template quick wins.",
          primaryText: "Open Doc Checker & Live Diagram \u2192",
          primaryAction: () => openWorkbenchTab("checker"),
          secondaryText: "Inspect 9 live findings \u2192",
          secondaryHref: "#live-techdocs-audit",
        },
        {
          key: "support",
          label: "Developer Support",
          headline: "Answer from existing docs fast \u2014 or ask for missing facts",
          summary:
            "Draft version-pinned TechDocs replies (like EHS 2.8 Link Removal) or respectful 3-question triage replies (like TC21 OEMinfo) in seconds with live guardrails.",
          primaryText: "Open Support Reply Composer \u2192",
          primaryAction: () => openWorkbenchTab("composer"),
          secondaryText: "Try 30-sec guided tour \u2192",
          secondaryAction: () => openWorkbenchTab("tour"),
        },
        {
          key: "manager",
          label: "Doc / Engineering Manager",
          headline: "Triage 9 live quick wins & export a team handoff pack",
          summary:
            "Review each verified live finding with on-demand audio summaries and SVG diagrams, assign statuses, and copy a Slack/Email digest or Markdown pack.",
          primaryText: "Triage 9 live findings \u2192",
          primaryHref: "#live-techdocs-audit",
          secondaryText: "Try 30-sec guided tour \u2192",
          secondaryAction: () => openWorkbenchTab("tour"),
        },
      ];

      let activeRole = "writer";
      try {
        const saved = window.localStorage.getItem(roleKey);
        if (roles.some((r) => r.key === saved)) activeRole = saved;
      } catch {}

      const lensCard = el("section", { className: "zux-role-lens", "aria-label": "Choose your role" });
      const lensTop = el("div", { className: "zux-role-top" });
      const lensTitle = el("span", { className: "zux-role-kicker", text: "Start by role" });
      const roleTabs = el("div", { className: "zux-role-pills", role: "tablist", "aria-label": "Role view" });
      lensTop.append(lensTitle, roleTabs);
      const lensBody = el("div", { className: "zux-role-body" });
      lensCard.append(lensTop, lensBody);

      function renderRoleLens() {
        const role = roles.find((r) => r.key === activeRole) || roles[0];
        roleTabs.replaceChildren(
          ...roles.map((r) =>
            el("button", {
              type: "button",
              role: "tab",
              "aria-selected": String(r.key === activeRole),
              className: "zux-role-pill" + (r.key === activeRole ? " is-active" : ""),
              text: r.label,
              onClick: () => {
                activeRole = r.key;
                try {
                  window.localStorage.setItem(roleKey, activeRole);
                } catch {}
                renderRoleLens();
              },
            })
          )
        );
        const primaryCtrl = role.primaryAction
          ? el("button", { type: "button", className: "zux-action-cta", text: role.primaryText, onClick: role.primaryAction })
          : el("a", { className: "zux-action-cta", href: role.primaryHref, text: role.primaryText });
        const secondaryCtrl = role.secondaryAction
          ? el("button", { type: "button", className: "zux-action-link", text: role.secondaryText, onClick: role.secondaryAction })
          : el("a", { className: "zux-action-link", href: role.secondaryHref, text: role.secondaryText });

        const audioBtn = AudioBrief.supported
          ? el("button", {
              type: "button",
              className: "zux-audio-btn",
              text: "\uD83D\uDD0A Listen (20s summary)",
              "aria-pressed": "false",
              onClick: () =>
                AudioBrief.toggle(
                  "tab1-brief",
                  "Executive summary for Zebra TechDocs. Start with documentation consistency on StageNow Target URI and DataWedge return contracts, then pilot doc-cited support replies when existing versioned guides already answer the question. You can test the interactive walkthrough, run the local document checker, or triage all nine live findings right in this browser.",
                  audioBtn,
                  "\uD83D\uDD0A Listen (20s summary)"
                ),
            })
          : null;

        lensBody.replaceChildren(
          el("strong", { className: "zux-role-headline", text: role.headline }),
          el("p", { className: "zux-role-summary", text: role.summary }),
          el("div", { className: "zux-role-actions" }, [primaryCtrl, secondaryCtrl, audioBtn])
        );
      }

      renderRoleLens();
      // Place Role Lens cleanly ABOVE #decision, and keep #decision quiet without duplicate CTA buttons
      decisionBox.before(lensCard);
      decisionBox.classList.add("zux-decision-quiet");

      // Add a single calm "Expand all report sections" toggle above Tab 1's collapsed <details>
      const tab1Panel = document.getElementById("tab-panel-findings");
      const tab1Details = tab1Panel ? Array.from(tab1Panel.querySelectorAll("details.research-detail")) : [];
      if (tab1Details.length >= 2) {
        const expandAllBtn = el("button", {
          type: "button",
          className: "zux-btn-subtle",
          text: "Expand all report sections (" + tab1Details.length + ")",
          onClick: () => {
            const allOpen = tab1Details.every((d) => d.open);
            tab1Details.forEach((d) => {
              d.open = !allOpen;
            });
            syncExpandAll();
          },
        });
        function syncExpandAll() {
          const allOpen = tab1Details.every((d) => d.open);
          expandAllBtn.textContent = allOpen
            ? "Collapse all report sections"
            : "Expand all report sections (" + tab1Details.length + ")";
        }
        tab1Details.forEach((d) => d.addEventListener("toggle", syncExpandAll));
        const firstDet = tab1Details[0];
        const bar = el("div", { className: "zux-expand-all-bar" }, [
          el("span", { className: "zux-filter-eyebrow", text: "Deep-dive evidence sections" }),
          expandAllBtn,
        ]);
        firstDet.before(bar);
      }
    }

    // Interactive 4-Check Writer Pre-Release Checklist inside #patterns
    const patternsDetails = document.getElementById("patterns");
    if (patternsDetails) {
      const cards = Array.from(patternsDetails.querySelectorAll(".playbook-card"));
      if (cards.length) {
        const checkKey = "zebra.portal.writerChecks.v1";
        const state = readJsonStorage(checkKey, {});
        const summaryBar = el("div", { className: "zux-checklist-bar" });
        const progressText = el("span", { className: "zux-checklist-progress", role: "status" });
        const copyChecklistBtn = el("button", {
          type: "button",
          className: "zux-btn-subtle",
          text: "Copy 4-check PR template",
          onClick: () => {
            const md = [
              "## Zebra TechDocs Pre-Release Writer Checks",
              "- [ ] **1. Prose vs. Code Agreement**: Every parameter key, option label, and return type in tables agrees with runnable sample code (confirm with engineering on any conflict).",
              "- [ ] **2. Inline Prerequisites**: Add a short 'Before running this code' link to same-version setup/receiver registration right next to copyable snippets.",
              "- [ ] **3. Explicit Version & Hardware Scope**: State doc edition, NuGet/package version, minimum patch build, and hardware limits at point of use; verify page header banner matches URL.",
              "- [ ] **4. Concrete Verification Step**: Include one observable success signal (e.g., RESULT_INFO, GET_CONFIG, or on-device status screen) separate from command dispatch.",
            ].join("\n");
            copyWithFeedback(md, copyChecklistBtn, "Copy 4-check PR template", "Copied 4-check Markdown checklist.");
          },
        });
        const runCheckerBtn = el("button", {
          type: "button",
          className: "zux-btn-primary-sm",
          text: "Run on your draft \u2192",
          onClick: () => openWorkbenchTab("checker"),
        });
        summaryBar.append(progressText, el("div", { className: "zux-export-group" }, [runCheckerBtn, copyChecklistBtn]));
        const intro = patternsDetails.querySelector(".section-intro");
        if (intro) intro.after(summaryBar);

        const updateChecklistProgress = () => {
          const checkedCount = cards.filter((_, idx) => Boolean(state["c" + idx])).length;
          progressText.textContent =
            checkedCount === cards.length
              ? "\u2713 All " + cards.length + " writer checks selected"
              : checkedCount + " / " + cards.length + " checks selected";
          summaryBar.classList.toggle("is-complete", checkedCount === cards.length);
        };

        cards.forEach((card, idx) => {
          const cid = "c" + idx;
          const isChecked = Boolean(state[cid]);
          card.classList.toggle("is-checked", isChecked);
          const head = card.querySelector(".playbook-head");
          if (!head) return;
          const toggleBtn = el("button", {
            type: "button",
            className: "zux-check-toggle" + (isChecked ? " is-active" : ""),
            "aria-pressed": String(isChecked),
            text: isChecked ? "\u2713 In checklist" : "Add to checklist",
            onClick: () => {
              state[cid] = !state[cid];
              writeJsonStorage(checkKey, state);
              const active = Boolean(state[cid]);
              card.classList.toggle("is-checked", active);
              toggleBtn.classList.toggle("is-active", active);
              toggleBtn.setAttribute("aria-pressed", String(active));
              toggleBtn.textContent = active ? "\u2713 In checklist" : "Add to checklist";
              updateChecklistProgress();
            },
          });
          head.appendChild(toggleBtn);
        });
        updateChecklistProgress();
      }
    }

    // Outcome 2: 1-Click Copy Draft Reply buttons
    const outcome2Heading = document.getElementById("outcome2-proof-heading");
    if (outcome2Heading) {
      const pair = outcome2Heading.parentElement?.querySelector(".example-pair");
      const boxes = pair ? Array.from(pair.querySelectorAll(".example-box")) : [];
      const replyDrafts = [
        {
          label: "Copy cited support reply",
          toast: "Copied EHS 2.8 doc-cited reply draft.",
          text: [
            "Hi \u2014 please first confirm which Enterprise Home Screen (EHS) version is installed on the device.",
            "",
            "For EHS 2.8 in User Mode, removing a default web link is already documented in the official Advanced Settings guide:",
            "https://techdocs.zebra.com/ehs/2-8/guide/settings/#linkremoval",
            "",
            "1. Open your active enterprisehomescreen.xml file.",
            "2. Under <applications>, locate the specific <link ... /> entry matching the unwanted shortcut label.",
            "3. Remove only that complete <link ... /> tag and redeploy enterprisehomescreen.xml to the device.",
            "4. Confirm the unwanted shortcut no longer appears while your other shortcuts remain intact.",
          ].join("\n"),
        },
        {
          label: "Copy triage reply draft",
          toast: "Copied TC21 OEMinfo triage reply draft.",
          text: [
            "Hi \u2014 based on the official OEMinfo Consuming Data guide (https://techdocs.zebra.com/oeminfo/consume/), your posted StageNow AccessMgr snippet already grants both build_serial and wifi_mac service URIs.",
            "",
            "Before recommending any documentation or code change, could you share three runtime details?",
            "1. The exact Java/Kotlin helper method querying the wifi_mac ContentProvider URI.",
            "2. The returned cursor status (null cursor, empty cursor, or SecurityException/error message in logcat).",
            "3. The installed OEMinfo version and TC21 Android 10 LifeGuard update build number.",
          ].join("\n"),
        },
      ];
      boxes.forEach((box, idx) => {
        const draft = replyDrafts[idx];
        if (!draft) return;
        const btn = el("button", {
          type: "button",
          className: "zux-btn-copy-reply",
          text: draft.label,
          onClick: () => copyWithFeedback(draft.text, btn, draft.label, draft.toast),
        });
        box.appendChild(el("div", { className: "zux-box-actions" }, btn));
      });
    }
  })();

  /* =========================================================================
   * 6. Tab 2: Quiet-by-Default 9-Finding Triage + Live SVG Diagrams + Audio
   * ========================================================================= */
  (function initLiveAuditWorkbench() {
    const auditSection = document.getElementById("live-techdocs-audit");
    if (!auditSection) return;
    const fixList = auditSection.querySelector(".fix-list");
    const items = fixList ? Array.from(fixList.querySelectorAll(".fix-item")) : [];
    if (!items.length) return;

    const snapshots = [
      {
        id: "fix-1-stagenow-target-uri",
        cat: "wording",
        leftLabel: "Live page rule (5.4\u20135.14)",
        leftVal: '"String containing the URI of the source file"',
        rightLabel: "Check / Proposed direction",
        rightVal: "Clarify Target URI as remote upload destination; confirm syntax w/ eng",
        diagram: {
          title: "StageNow 5.4\u20135.14 & MX File Manager \u00b7 Upload Direction",
          badge: "Wording Conflict",
          tone: "conflict",
          leftKicker: "ON-DEVICE SOURCE (SourcePathAndFileSpec)",
          leftText: 'Current Target URI rule says: "String containing the URI of the source file"',
          relation: "REVERSED",
          rightKicker: "REMOTE DESTINATION (TargetURI)",
          rightText: "Proposed rule: String containing the remote destination URI for the upload.",
          footer: "Writer action: Clarify destination wording & ask engineering to validate one complete upload URI example.",
        },
      },
      {
        id: "fix-2-eb-feature-demo",
        cat: "wording",
        leftLabel: "Live Step 4 vs. Step 5",
        leftVal: 'Step 4: "Enable... will start" \u2192 Step 5: "Press start"',
        rightLabel: "Check / Proposed direction",
        rightVal: "Separate hardware trigger (Enable) from soft trigger (Start)",
        diagram: {
          title: "Enterprise Browser 3.3\u2013Latest \u00b7 Barcode Scanning Steps",
          badge: "Step Ambiguity",
          tone: "conflict",
          leftKicker: "STEP 4 CURRENT TEXT",
          leftText: 'Click Enable. "This will start the chosen scanner on the device."',
          relation: "OVERLAPS",
          rightKicker: "CLEAR TRIGGER SPLIT",
          rightText: "Step 4: Enable arms hardware trigger. Step 5: Start fires soft trigger.",
          footer: "Writer action: Clarify hardware vs. soft trigger wording and pin the DataWedge link on EB 3.3.",
        },
      },
      {
        id: "fix-3-eb-buttonbar-50",
        cat: "wording",
        leftLabel: "Live syntax (50 pages)",
        leftVal: "ButtonBar1.method() ... ButtonBar50.method()",
        rightLabel: "Check / Proposed direction",
        rightVal: "Fix casing once in shared template \u2192 lowercase buttonBar1..50",
        diagram: {
          title: "Enterprise Browser Latest \u00b7 50-Page Generator Template",
          badge: "50 Live Pages",
          tone: "conflict",
          leftKicker: "CURRENT GENERATED SYNTAX (50/50)",
          leftText: "ButtonBar1.method() ... ButtonBar50.method() (uppercase)",
          leftMono: true,
          relation: "1 TEMPLATE",
          rightKicker: "JAVASCRIPT RUNTIME OBJECT",
          rightText: "buttonBar1.method() ... buttonBar50.method() (lowercase)",
          rightMono: true,
          footer: "High-leverage fix: Updating casing once in the shared generator corrects all 50 numbered pages.",
        },
      },
      {
        id: "fix-4-dw-getconfig",
        cat: "contract",
        leftLabel: "Return Values spec",
        leftVal: "com.symbol.datawedge.api.GET_CONFIG_RESULT",
        rightLabel: "Java receiver sample below",
        rightVal: "com.symbol.datawedge.api.RESULT_GET_CONFIG (words reversed)",
        diagram: {
          title: "DataWedge 7.3\u201315.0 \u00b7 Get Config Extra Key Contract",
          badge: "Key Mismatch",
          tone: "conflict",
          leftKicker: "RETURN VALUES TABLE",
          leftText: "com.symbol.datawedge.api.GET_CONFIG_RESULT",
          leftMono: true,
          relation: "KEY REVERSED",
          rightKicker: "BROADCAST RECEIVER SAMPLE",
          rightText: "com.symbol.datawedge.api.RESULT_GET_CONFIG",
          rightMono: true,
          footer: "Confirm the actual runtime extra key with DataWedge engineering once, then align shared template.",
        },
      },
      {
        id: "fix-5-dw-scanner-status",
        cat: "contract",
        leftLabel: "Copied Return Values prose",
        leftVal: '"Returns a String of the name of the active DataWedge Profile"',
        rightLabel: "Actual extra directly below",
        rightVal: "RESULT_SCANNER_STATUS (WAITING, SCANNING, ...)",
        diagram: {
          title: "DataWedge 15.0 \u00b7 Get Scanner Status Return Description",
          badge: "Copied Prose",
          tone: "conflict",
          leftKicker: "RETURN VALUES OPENING LINE",
          leftText: '"Returns a String of the name of the active DataWedge Profile"',
          relation: "WRONG TOPIC",
          rightKicker: "EXTRA NAME DIRECTLY BELOW",
          rightText: "RESULT_SCANNER_STATUS (WAITING, SCANNING, IDLE, DISABLED)",
          rightMono: true,
          footer: "Replace the copied active-profile sentence with scanner-status return phrasing.",
        },
      },
      {
        id: "fix-6-dw-status-type",
        cat: "contract",
        leftLabel: "Spec line (8.0\u201315.0)",
        leftVal: "EXTRA TYPE: Bundle",
        rightLabel: "Prose & Java sample",
        rightVal: "String extra via intent.getStringExtra(...)",
        diagram: {
          title: "DataWedge 8.0\u201315.0 \u00b7 Get DataWedge Status Extra Type",
          badge: "Type Mismatch",
          tone: "conflict",
          leftKicker: "SPEC LINE IN RETURN VALUES",
          leftText: "EXTRA TYPE: Bundle",
          leftMono: true,
          relation: "CONFLICTS",
          rightKicker: "PROSE + JAVA CODE SAMPLE",
          rightText: 'String ("enabled" / "disabled") via intent.getStringExtra(...)',
          rightMono: true,
          footer: "Confirm runtime extra type (String) with engineering and update EXTRA TYPE across active editions.",
        },
      },
      {
        id: "fix-7-dw-enumerate",
        cat: "contract",
        leftLabel: "Return Values prose",
        leftVal: "string array; SCANNER_INDEX [String]",
        rightLabel: "Java sample code",
        rightVal: "ArrayList<Bundle>; getInt / getBoolean",
        diagram: {
          title: "DataWedge 8.0\u201315.0 \u00b7 Enumerate Scanners Payload Contract",
          badge: "Container Mismatch",
          tone: "conflict",
          leftKicker: "RETURN VALUES PROSE",
          leftText: "string array; SCANNER_INDEX [String]; CONNECTION_STATE [String]",
          relation: "TYPE DRIFT",
          rightKicker: "OFFICIAL JAVA SAMPLE",
          rightText: "ArrayList<Bundle>; getInt('SCANNER_INDEX'); getBoolean('...STATE')",
          rightMono: true,
          footer: "Confirm runtime payload container & property types with engineering and reconcile prose.",
        },
      },
      {
        id: "fix-8-dw-omitted-fields",
        cat: "contract",
        leftLabel: "Return Values table",
        leftVal: "Omits PROFILE_ENABLED & SCANNER_FIRMWARE",
        rightLabel: "Official Java samples",
        rightVal: 'Read b.getBoolean("PROFILE_ENABLED") & SCANNER_FIRMWARE',
        diagram: {
          title: "DataWedge 15.0 \u00b7 Omitted Return Fields vs. Sample Code",
          badge: "Missing Spec",
          tone: "hold",
          leftKicker: "RETURN VALUES SPEC LIST",
          leftText: "Does not list PROFILE_ENABLED or conditional SCANNER_FIRMWARE",
          relation: "OMITTED",
          rightKicker: "CODE SAMPLES ON SAME PAGES",
          rightText: 'b.getBoolean("PROFILE_ENABLED") & SCANNER_FIRMWARE array',
          rightMono: true,
          footer: "Confirm conditional return rules with engineering and document every field read in official samples.",
        },
      },
      {
        id: "fix-9-ehs-legacy-hygiene",
        cat: "hygiene",
        leftLabel: "Live EHS 8.0 & archived pages",
        leftVal: "Unpinned /latest link; EMDK 3.1 header shows 2.3",
        rightLabel: "Check / Proposed direction",
        rightVal: "Pin active cross-links; add archive banner on retired pages",
        diagram: {
          title: "Cross-Link Pinning & Retired Page Banner Hygiene",
          badge: "Scope Hygiene",
          tone: "hold",
          leftKicker: "ACTIVE & SEARCH-INDEXED PAGES",
          leftText: "ehs/8-0 links to emdk/latest; retired EMDK 3.1 banner says 2.3",
          relation: "PIN & LABEL",
          rightKicker: "LOW-EFFORT HYGIENE RULE",
          rightText: "Pin active links to explicit versions; add archive banner on retired pages.",
          footer: "Avoid rewriting retired docs: pin active guides and label retired pages clearly for search visitors.",
        },
      },
    ];

    const storageKey = "zebra.portal.fixTriage.v1";
    const notesKey = "zebra.portal.fixNotes.v1";
    const triageState = readJsonStorage(storageKey, {});
    const noteState = readJsonStorage(notesKey, {});
    let activeCategory = "all";

    const statusOptions = [
      { key: "writer", label: "Ready for writer", badge: "Writer edit" },
      { key: "eng", label: "Confirm with eng", badge: "Needs eng check" },
      { key: "defer", label: "Defer / archive", badge: "Deferred" },
    ];

    const tracker = el("div", { className: "zux-triage-bar", "aria-label": "Quick-win review tracker" });
    const topRow = el("div", { className: "zux-triage-top" });
    const progressWrap = el("div", { className: "zux-progress-wrap" });
    const progressTitle = el("p", { className: "zux-progress-title", role: "status", "aria-live": "polite" });
    const progressBar = el("progress", {
      className: "zux-progress-native",
      max: String(items.length),
      value: "0",
      "aria-label": "Triaged findings progress",
    });
    progressWrap.append(progressTitle, progressBar);

    const exportGroup = el("div", { className: "zux-export-group" });
    const copySummaryBtn = el("button", {
      type: "button",
      className: "zux-btn-primary-sm",
      text: "Copy all 9 findings",
      onClick: () => {
        const md = buildActionPackMarkdown();
        const label = copySummaryBtn.dataset.baseLabel || "Copy all 9 findings";
        copyWithFeedback(md, copySummaryBtn, label, "Copied Zebra TechDocs action summary.");
      },
    });
    const copySlackBtn = el("button", {
      type: "button",
      className: "zux-btn-subtle",
      text: "Copy Slack / Email brief",
      onClick: () => {
        copyWithFeedback(buildCompactDigest(), copySlackBtn, "Copy Slack / Email brief", "Copied Slack / Email digest.");
      },
    });
    const downloadPackBtn = el("button", {
      type: "button",
      className: "zux-btn-subtle",
      text: "Download .md",
      onClick: () => {
        downloadTextFile("zebra-techdocs-review-action-pack.md", buildActionPackMarkdown(), "text/markdown;charset=utf-8");
      },
    });
    const resetBtn = el("button", {
      type: "button",
      className: "zux-btn-ghost",
      text: "Reset",
      onClick: () => {
        Object.keys(triageState).forEach((k) => delete triageState[k]);
        Object.keys(noteState).forEach((k) => delete noteState[k]);
        writeJsonStorage(storageKey, triageState);
        writeJsonStorage(notesKey, noteState);
        renderAllCards();
        showToast("Cleared local triage selections.");
      },
    });
    exportGroup.append(copySummaryBtn, copySlackBtn, downloadPackBtn, resetBtn);
    topRow.append(progressWrap, exportGroup);

    const catDefinitions = [
      { key: "all", label: "All findings (9)" },
      { key: "wording", label: "Wording & templates (3)" },
      { key: "contract", label: "DataWedge API contracts (5)" },
      { key: "hygiene", label: "Cross-links & banners (1)" },
    ];
    const catRow = el("div", { className: "zux-chip-row", role: "group", "aria-label": "Filter live findings" });
    const catButtons = catDefinitions.map((def) => {
      const btn = el("button", {
        type: "button",
        className: "zux-chip" + (def.key === "all" ? " is-active" : ""),
        text: def.label,
        "aria-pressed": String(def.key === "all"),
        onClick: () => {
          activeCategory = def.key;
          catButtons.forEach((b, i) => {
            const on = catDefinitions[i].key === activeCategory;
            b.classList.toggle("is-active", on);
            b.setAttribute("aria-pressed", String(on));
          });
          items.forEach((item, idx) => {
            const meta = snapshots[idx];
            item.hidden = activeCategory !== "all" && meta && meta.cat !== activeCategory;
          });
        },
      });
      catRow.appendChild(btn);
      return btn;
    });

    tracker.append(topRow, catRow);
    fixList.before(tracker);

    const cardUpdaters = [];

    function extractItemMeta(item, idx) {
      const title = item.querySelector("h3")?.textContent?.trim() || "Finding " + (idx + 1);
      const primaryUrl = item.querySelector('.fix-links a[href^="https://"]')?.href || "";
      const bodyParas = Array.from(item.querySelectorAll(".fix-body p")).map((p) => p.textContent.trim());
      return {
        num: idx + 1,
        id: snapshots[idx]?.id || "fix-" + (idx + 1),
        title,
        primaryUrl,
        whatSays: bodyParas[0] || "",
        action: bodyParas[1] || "",
      };
    }

    function buildCompactDigest() {
      const metas = items.map(extractItemMeta);
      const triaged = metas.filter((m) => Boolean(triageState[m.id]));
      const chosen = triaged.length ? triaged : metas;
      const tagMap = { writer: "[Writer]", eng: "[Eng Check]", defer: "[Defer]" };
      const lines = [
        "Zebra TechDocs Quick-Win Digest (" +
          (triaged.length ? triaged.length + " triaged" : "all " + metas.length + " live findings") +
          "):",
      ];
      chosen.forEach((m) => {
        const tag = tagMap[triageState[m.id]] || "[Review]";
        const note = (noteState[m.id] || "").trim();
        lines.push(
          "\u2022 " +
            tag +
            " " +
            m.title +
            (note ? " \u2014 Note: " + note : "") +
            (m.primaryUrl ? " (" + m.primaryUrl + ")" : "")
        );
      });
      lines.push("(Document observations for review; confirm runtime behavior with engineering before editing.)");
      return lines.join("\n");
    }

    function buildActionPackMarkdown() {
      const metas = items.map(extractItemMeta);
      const triaged = metas.filter((m) => Boolean(triageState[m.id]));
      const chosen = triaged.length ? triaged : metas;
      const labelMap = {
        writer: "Ready for Technical Writer",
        eng: "Confirm with Engineering First",
        defer: "Defer / Archive",
      };
      const lines = [
        "# Zebra TechDocs Review Action Pack",
        "",
        triaged.length
          ? "Selected findings triaged in browser: **" + triaged.length + " / " + metas.length + "**"
          : "All **" + metas.length + "** verified live TechDocs quick-win findings.",
        "",
      ];
      chosen.forEach((m) => {
        const status = labelMap[triageState[m.id]] || "Pending Triage";
        const note = (noteState[m.id] || "").trim();
        lines.push("## " + m.num + ". " + m.title);
        lines.push("- **Triage Status:** " + status);
        if (note) lines.push("- **Owner / Sprint Note:** " + note);
        if (m.primaryUrl) lines.push("- **Live TechDocs URL:** " + m.primaryUrl);
        if (m.whatSays) lines.push("- " + m.whatSays);
        if (m.action) lines.push("- " + m.action);
        lines.push("- **Scope note:** Document observation for Zebra review; confirm runtime behavior with engineering before editing.");
        lines.push("");
      });
      return lines.join("\n");
    }

    function updateTrackerSummary() {
      let writerCount = 0;
      let engCount = 0;
      let deferCount = 0;
      snapshots.forEach((s) => {
        const val = triageState[s.id];
        if (val === "writer") writerCount++;
        else if (val === "eng") engCount++;
        else if (val === "defer") deferCount++;
      });
      const totalDone = writerCount + engCount + deferCount;
      const hasNotes = Object.values(noteState).some((v) => String(v || "").trim().length > 0);
      progressBar.value = totalDone;
      progressBar.setAttribute("value", String(totalDone));
      resetBtn.hidden = totalDone === 0 && !hasNotes;
      tracker.classList.toggle("is-complete", totalDone === items.length);

      const dynamicCopyLabel =
        totalDone === 0 ? "Copy all 9 findings" : "Copy action summary (" + totalDone + " triaged)";
      copySummaryBtn.dataset.baseLabel = dynamicCopyLabel;
      if (!copySummaryBtn.classList.contains("is-copied")) {
        copySummaryBtn.textContent = dynamicCopyLabel;
      }
      updateTabBadge("fixes", totalDone > 0 ? totalDone + "/9" : "", totalDone === items.length);

      if (totalDone === 0) {
        progressTitle.textContent = "0 / " + items.length + " triaged \u00b7 Mark findings below to build your Zebra action pack";
      } else if (totalDone === items.length) {
        progressTitle.textContent =
          "\u2713 All " + items.length + " triaged (" + writerCount + " writer \u00b7 " + engCount + " eng \u00b7 " + deferCount + " defer)";
      } else {
        progressTitle.textContent =
          totalDone + " / " + items.length + " triaged (" + writerCount + " writer \u00b7 " + engCount + " eng \u00b7 " + deferCount + " defer)";
      }
    }

    items.forEach((item, idx) => {
      const snap = snapshots[idx];
      const meta = extractItemMeta(item, idx);
      const fixBody = item.querySelector(".fix-body");
      if (!fixBody || !snap) return;

      const diffStrip = el("div", { className: "zux-diff-strip" }, [
        el("div", { className: "zux-diff-cell is-before" }, [
          el("span", { className: "zux-diff-kicker", text: snap.leftLabel }),
          el("code", { text: snap.leftVal }),
        ]),
        el("div", { className: "zux-diff-arrow", "aria-hidden": "true", text: "\u2192" }),
        el("div", { className: "zux-diff-cell is-after" }, [
          el("span", { className: "zux-diff-kicker", text: snap.rightLabel }),
          el("span", { className: "zux-diff-val", text: snap.rightVal }),
        ]),
      ]);
      fixBody.prepend(diffStrip);

      // Quiet-by-default on-demand Diagram drawer (generated live via SVG DOM on first open!)
      const diagramDrawer = el("div", { className: "zux-diagram-drawer", hidden: true });
      let diagramBuilt = false;

      // Quiet-by-default note row (only shown when triaged, already has a note, or user clicks "+ Note")
      let noteManuallyOpened = false;
      const noteInput = el("input", {
        type: "text",
        className: "zux-note-input",
        value: noteState[snap.id] || "",
        placeholder: "Owner or sprint note (saved locally & included in exports)...",
        "aria-label": "Owner or sprint note for " + meta.title,
        onInput: () => {
          const val = noteInput.value.trim();
          if (val) noteState[snap.id] = val;
          else delete noteState[snap.id];
          writeJsonStorage(notesKey, noteState);
          updateTrackerSummary();
        },
      });
      const noteRow = el("div", { className: "zux-note-row", hidden: true }, noteInput);

      const actionBar = el("div", { className: "zux-card-toolbar" });
      const btnGroup = el("div", {
        className: "zux-triage-btns",
        role: "group",
        "aria-label": "Triage status for " + meta.title,
      });

      const statusBtns = statusOptions.map((opt) => {
        const b = el("button", {
          type: "button",
          className: "zux-triage-btn is-" + opt.key,
          text: opt.label,
          "aria-pressed": "false",
          onClick: () => {
            if (triageState[snap.id] === opt.key) {
              delete triageState[snap.id];
            } else {
              triageState[snap.id] = opt.key;
            }
            writeJsonStorage(storageKey, triageState);
            syncCard();
            updateTrackerSummary();
          },
        });
        btnGroup.appendChild(b);
        return { key: opt.key, el: b, label: opt.label };
      });

      const utilGroup = el("div", { className: "zux-util-btns" });

      const diagramBtn = el("button", {
        type: "button",
        className: "zux-mini-util",
        text: "Diagram",
        "aria-expanded": "false",
        onClick: () => {
          if (!diagramBuilt) {
            const svgNode = buildComparisonSvg(snap.diagram);
            const dlSvgBtn = el("button", {
              type: "button",
              className: "zux-mini-copy",
              text: "Download SVG",
              onClick: () => downloadTextFile(snap.id + "-diagram.svg", serializeSvg(svgNode), "image/svg+xml;charset=utf-8"),
            });
            diagramDrawer.append(
              el("div", { className: "zux-diagram-head" }, [
                el("span", { className: "zux-wb-label", text: "Real-time generated diagram" }),
                dlSvgBtn,
              ]),
              svgNode
            );
            diagramBuilt = true;
          }
          const nextOpen = diagramDrawer.hidden;
          diagramDrawer.hidden = !nextOpen;
          diagramBtn.setAttribute("aria-expanded", String(nextOpen));
          diagramBtn.classList.toggle("is-active", nextOpen);
          diagramBtn.textContent = nextOpen ? "Hide diagram" : "Diagram";
        },
      });

      const listenBtn = AudioBrief.supported
        ? el("button", {
            type: "button",
            className: "zux-mini-util",
            text: "\uD83D\uDD0A Listen",
            "aria-pressed": "false",
            onClick: () => {
              const script =
                "Finding " +
                meta.num +
                ": " +
                meta.title +
                ". " +
                meta.whatSays +
                " " +
                meta.action;
              AudioBrief.toggle(snap.id, script, listenBtn, "\uD83D\uDD0A Listen");
            },
          })
        : null;

      const addNoteBtn = el("button", {
        type: "button",
        className: "zux-mini-util",
        text: "+ Note",
        onClick: () => {
          noteManuallyOpened = true;
          noteRow.hidden = false;
          addNoteBtn.hidden = true;
          noteInput.focus();
        },
      });

      const copyTicketBtn = el("button", {
        type: "button",
        className: "zux-mini-copy",
        text: "Copy ticket",
        onClick: () => {
          const note = (noteState[snap.id] || "").trim();
          const ticket = [
            "[TechDocs Review] " + meta.title,
            meta.primaryUrl ? "Live Page: " + meta.primaryUrl : "",
            note ? "Owner / Sprint Note: " + note : "",
            "Observed on Live Page: " + snap.leftVal + " vs. " + snap.rightVal,
            meta.whatSays,
            meta.action,
            "Verification Note: Confirm runtime behavior with engineering before editing; document observation only.",
          ]
            .filter(Boolean)
            .join("\n");
          copyWithFeedback(ticket, copyTicketBtn, "Copy ticket", "Copied ticket for Finding " + meta.num + ".");
        },
      });

      utilGroup.append(diagramBtn, listenBtn, addNoteBtn, copyTicketBtn);
      actionBar.append(btnGroup, utilGroup);
      fixBody.append(diagramDrawer, actionBar, noteRow);

      const fixMeta = item.querySelector(".fix-meta");
      const statusPill = el("span", { className: "zux-card-status-pill", hidden: true });
      if (fixMeta) fixMeta.appendChild(statusPill);

      function syncCard() {
        const current = triageState[snap.id] || "";
        const hasNote = Boolean((noteState[snap.id] || "").trim());
        item.dataset.triageStatus = current;
        noteInput.value = noteState[snap.id] || "";
        const showNote = Boolean(current) || hasNote || noteManuallyOpened;
        noteRow.hidden = !showNote;
        addNoteBtn.hidden = showNote;

        const optMatch = statusOptions.find((o) => o.key === current);
        if (optMatch) {
          statusPill.hidden = false;
          statusPill.className = "zux-card-status-pill is-" + optMatch.key;
          statusPill.textContent = "\u2713 " + optMatch.badge;
        } else {
          statusPill.hidden = true;
        }
        statusBtns.forEach((entry) => {
          const active = entry.key === current;
          entry.el.classList.toggle("is-selected", active);
          entry.el.setAttribute("aria-pressed", String(active));
          entry.el.textContent = active ? "\u2713 " + entry.label : entry.label;
        });
      }

      cardUpdaters.push(syncCard);
      syncCard();
    });

    function renderAllCards() {
      cardUpdaters.forEach((fn) => fn());
      updateTrackerSummary();
    }

    updateTrackerSummary();
  })();

  /* =========================================================================
   * 7. Broad, Honest Local Identifier & Link Audit Engine (Works on ANY Doc!)
   * ========================================================================= */
  function analyzeDocSnippet(proseText, codeText) {
    const prose = String(proseText || "").trim();
    const code = String(codeText || "").trim();
    const combined = prose + "\n" + code;

    const extractIdentifiers = (str) => {
      const set = new Set();
      // Matches com.symbol.* extras, UPPER_SNAKE_CASE constants, and camelCase/PascalCase API names (e.g. ButtonBar1, TargetURI)
      const re = /(?:com\.symbol\.[a-z0-9_.]+|[A-Z][A-Z0-9]*(?:_[A-Z0-9]+){1,}|\b[A-Za-z][a-z]+[A-Z][A-Za-z0-9]*\b)/g;
      const ignore = new Set(["DataWedge", "StageNow", "JavaScript", "ArrayList", "BroadcastReceiver", "ContentProvider", "FileMgr", "LifeGuard", "TechDocs", "Android"]);
      let m;
      while ((m = re.exec(str)) !== null) {
        const tok = m[0];
        if (tok.length >= 5 && !ignore.has(tok)) set.add(tok);
      }
      return Array.from(set);
    };

    const tailTokens = (key) =>
      key
        .split(".")
        .pop()
        .split("_")
        .filter(Boolean)
        .sort()
        .join("_");

    const proseIds = extractIdentifiers(prose);
    const codeIds = extractIdentifiers(code);
    const matched = [];
    const mismatches = [];
    const matchedCodeSet = new Set();

    proseIds.forEach((pk) => {
      if (codeIds.includes(pk)) {
        matched.push(pk);
        matchedCodeSet.add(pk);
        return;
      }
      // Check case-only mismatch (e.g. ButtonBar1 vs buttonBar1)
      const caseMatch = codeIds.find((ck) => ck.toLowerCase() === pk.toLowerCase() && ck !== pk);
      if (caseMatch) {
        mismatches.push({ proseKey: pk, codeKey: caseMatch, reason: "CASE DIFF" });
        matchedCodeSet.add(caseMatch);
        return;
      }
      // Check reversed snake-case tokens (e.g. GET_CONFIG_RESULT vs RESULT_GET_CONFIG)
      if (pk.includes("_")) {
        const norm = tailTokens(pk);
        const swapped = codeIds.find((ck) => ck.includes("_") && ck !== pk && tailTokens(ck) === norm);
        if (swapped) {
          mismatches.push({ proseKey: pk, codeKey: swapped, reason: "REVERSED" });
          matchedCodeSet.add(swapped);
          return;
        }
      }
    });

    const mismatchedProse = new Set(mismatches.map((m) => m.proseKey));
    const proseOnly = proseIds.filter((k) => !matched.includes(k) && !mismatchedProse.has(k));
    const codeOnly = codeIds.filter((k) => !matchedCodeSet.has(k));

    const checks = [];

    // Check 1: Prose vs Code identifier comparison
    if (mismatches.length) {
      checks.push({
        status: "flag",
        check: "Check 1 \u00b7 Prose vs. Code Identifiers",
        title: mismatches.length + " mismatched key or casing pair(s) between prose and code",
        detail: mismatches
          .map((m) => "`" + m.proseKey + "` in prose vs. `" + m.codeKey + "` in code (" + m.reason.toLowerCase() + "). Confirm runtime value with engineering.")
          .join(" "),
      });
    } else if (proseOnly.length && code) {
      checks.push({
        status: "warn",
        check: "Check 1 \u00b7 Prose vs. Code Identifiers",
        title: proseOnly.length + " identifier(s) appear in prose but not in the paired code",
        detail: "Prose-only: " + proseOnly.slice(0, 4).map((k) => "`" + k + "`").join(", ") + ". Check if the sample omits a documented parameter.",
      });
    } else {
      checks.push({
        status: "pass",
        check: "Check 1 \u00b7 Prose vs. Code Identifiers",
        title: prose && code ? "No key or casing conflicts found (" + matched.length + " matched)" : "Paste both prose and code to compare identifiers",
        detail: prose && code
          ? "Compared " + proseIds.length + " prose identifier(s) against " + codeIds.length + " code identifier(s)."
          : "Add both specification prose and a sample snippet for live comparison.",
      });
    }

    // Check 2: Transfer direction & type consistency
    const hasUploadTarget = /\btarget\s*uri\b/i.test(prose) && /\bupload|remote\s+(?:server|system|destination)/i.test(prose);
    const callsItSource = /\b(?:uri\s+of\s+the\s+source\s+file|source\s+file\s+uri)\b/i.test(prose);
    const hasBundleSpec = /EXTRA\s+TYPE\s*:\s*Bundle/i.test(prose) && /getStringExtra\s*\(/i.test(code);
    const hasStringArraySpec = /string\s+array/i.test(prose) && /ArrayList\s*<\s*Bundle\s*>/i.test(code);
    if (hasUploadTarget && callsItSource) {
      checks.push({
        status: "flag",
        check: "Check 2 \u00b7 Action & Type Consistency",
        title: "Transfer direction contradiction: Target URI is labeled as a source file",
        detail: "The section describes uploading to a remote server, but the rule calls Target URI the source file.",
      });
    } else if (hasBundleSpec || hasStringArraySpec) {
      checks.push({
        status: "flag",
        check: "Check 2 \u00b7 Action & Type Consistency",
        title: "Return type in prose disagrees with the Java sample",
        detail: hasBundleSpec
          ? "Prose specifies `EXTRA TYPE: Bundle` while the code calls `getStringExtra(...)`."
          : "Prose describes `string array` while the code reads `ArrayList<Bundle>`.",
      });
    } else {
      checks.push({
        status: "pass",
        check: "Check 2 \u00b7 Action & Type Consistency",
        title: "No direction or Bundle/String type conflict flagged",
        detail: "Checked upload direction wording and common Bundle/String/ArrayList mismatches.",
      });
    }

    // Check 3: Unpinned /latest/ links & insecure http:// links
    const latestLinks = combined.match(/https?:\/\/techdocs\.zebra\.com\/[a-z0-9-]+\/latest\/[^\s)"'<]*/gi) || [];
    const httpLinks = combined.match(/http:\/\/techdocs\.zebra\.com\/[^\s)"'<]*/gi) || [];
    if (latestLinks.length || httpLinks.length) {
      checks.push({
        status: "flag",
        check: "Check 3 \u00b7 Version Pinning & Links",
        title:
          (latestLinks.length ? latestLinks.length + " unpinned /latest/ link(s)" : "") +
          (latestLinks.length && httpLinks.length ? " \u00b7 " : "") +
          (httpLinks.length ? httpLinks.length + " plaintext http:// link(s)" : ""),
        detail:
          "Pin TechDocs cross-links to an explicit HTTPS edition (e.g., `https://techdocs.zebra.com/.../15-0/...`) so guides do not drift silently.",
      });
    } else {
      checks.push({
        status: "pass",
        check: "Check 3 \u00b7 Version Pinning & Links",
        title: "No unpinned /latest/ or plaintext http:// TechDocs links detected",
        detail: "Verify that any version numbers stated in prose match the page's header banner.",
      });
    }

    // Check 4: Observable verification step
    const dispatchesCommand = /\b(?:sendBroadcast|FileAction|SET_CONFIG|NOTIFY|IMPORT_CONFIG|SUSPEND_PLUGIN)\b/.test(combined);
    const hasVerification = /\b(?:SEND_RESULT|RESULT_INFO|COMMAND_IDENTIFIER|GET_CONFIG|SCANNER_STATUS|onReceive|verify|confirm|status\s+screen)\b/i.test(combined);
    if (dispatchesCommand && !hasVerification) {
      checks.push({
        status: "warn",
        check: "Check 4 \u00b7 Observable Verification Signal",
        title: "Action shown without a concrete verification signal",
        detail: "Consider adding one observable check (e.g., `SEND_RESULT` + `RESULT_INFO`, `GET_CONFIG`, or an on-device check) so developers know the change applied.",
      });
    } else {
      checks.push({
        status: "pass",
        check: "Check 4 \u00b7 Observable Verification Signal",
        title: dispatchesCommand ? "Verification signal referenced alongside command" : "No unverified command dispatch flagged",
        detail: "Always separate 'command sent' from 'change took effect'.",
      });
    }

    return { matched, mismatches, proseOnly, codeOnly, checks };
  }

  /* =========================================================================
   * 8. Tab 4: Flat 3-Tab Workspace (No 4-Layer Nesting!)
   *    [1. 30-Sec Tour] | [2. Doc Checker & Live Diagram] | [3. Support Composer]
   * ========================================================================= */
  (function initGuidedWorkbench() {
    const agentSection = document.getElementById("agent-progress");
    if (!agentSection) return;
    const legacyBox = agentSection.querySelector(".bottom-line-box");
    if (!legacyBox) return;

    const scenarios = [
      {
        id: "stagenow-upload",
        tabLabel: "1 \u00b7 Wording Conflict (Edit)",
        outcomeTag: "Outcome 1 \u00b7 Candidate Doc Edit",
        outcomeTone: "is-edit",
        product: "StageNow 5.4\u20135.14 \u00b7 File Manager (Target URI)",
        question:
          "A developer wants to upload a log file from a Zebra device to a computer. They ask whether an IP address is enough for Target URI and where to place the destination folder.",
        trapNote: "Forum reply caveat: The existing forum reply shows download syntax and explicitly notes upload was not tested.",
        forumUrl: "https://developer.zebra.com/content/using-stagenow-filemgr-copytransfer-device-computer",
        docsUrl: "https://techdocs.zebra.com/stagenow/5-14/csp/file/#target-uri",
        previewUrl: "/document-reader/stagenow-filemgr54/index.html#target-uri",
        evidenceModeA: {
          label: "Current Live TechDocs (5.4 & 5.14)",
          quoteLabel: "Verbatim parameter rule under Target URI (Upload File(s)):",
          quoteBefore:
            "Target URI: Used to enter the location (URI) of the file to copy from the device to a remote server. Parm value input rules: ",
          highlight: '"String containing the URI of the source file"',
          highlightTone: "is-conflict",
          explanation:
            "Contradiction spotted: The opening sentence describes uploading to a remote server, but the input rule calls Target URI the source file.",
        },
        evidenceModeB: {
          label: "Proposed Clarification (StageNow 5.4 Preview)",
          quoteLabel: "Proposed wording change (approval pending):",
          quoteBefore: "Parm value input rules: ",
          highlight: '"String containing the remote destination URI for the upload."',
          highlightTone: "is-fix",
          explanation:
            "Direction is now consistent with Source Path and File Spec. Accepted upload URI syntax remains marked for engineering verification.",
        },
        verdictTitle: "Priority documentation correction candidate (approval pending)",
        verdictSummary:
          "Caught a recurring wording contradiction still live in StageNow 5.14 and MX FileMgr. Ask engineering to verify one complete upload example, then update the shared template.",
        draftLabel: "Ready-to-paste Writer & Engineering Ticket",
        draftText: [
          "[TechDocs Candidate Edit] StageNow File Manager \u2014 Target URI (5.4 / 5.14 / MX FileMgr)",
          "Live URL: https://techdocs.zebra.com/stagenow/5-14/csp/file/#target-uri",
          "Observed contradiction: Under Upload File(s), Target URI describes the remote upload destination, but Parm value input rules says 'String containing the URI of the source file'.",
          "Proposed writer action: Clarify Target URI as the remote destination URI and ask engineering to validate one complete device-to-server upload example.",
          "Boundary: Document observation only; no device behavior verified.",
        ].join("\n"),
      },
      {
        id: "ehs-link-removal",
        tabLabel: "2 \u00b7 Already in Docs (Cite)",
        outcomeTag: "Outcome 2 \u00b7 Cited Support Reply (Zero Doc Edit)",
        outcomeTone: "is-keep",
        product: "Enterprise Home Screen 2.8 \u00b7 Advanced Settings (#linkremoval)",
        question:
          "How can the default Zebra web link icon be removed from Enterprise Home Screen User Mode when holding the icon prompts to install a browser?",
        trapNote:
          "Avoiding unnecessary edits: A forum post does not automatically mean TechDocs is broken. Check whether the version-matched guide already answers it.",
        forumUrl: "https://developer.zebra.com/thread/32937",
        docsUrl: "https://techdocs.zebra.com/ehs/2-8/guide/settings/#linkremoval",
        previewUrl: "/document-reader/ehs28-revised.html#linkremoval",
        evidenceModeA: {
          label: "Existing Official Guide (EHS 2.8)",
          quoteLabel: "Verified section already on techdocs.zebra.com:",
          quoteBefore:
            "EHS 2.8 Advanced Settings (#linkremoval) explains how to locate the shortcut under <applications> in enterprisehomescreen.xml and ",
          highlight: "remove the matching <link ... /> entry and redeploy the XML",
          highlightTone: "is-fix",
          explanation:
            "Answer already exists cleanly in one section. Because the forum post omitted the installed EHS version, support should cite EHS 2.8 conditionally and confirm the version.",
        },
        evidenceModeB: {
          label: "Editorial Guardrail Check",
          quoteLabel: "Why we recommend NO documentation edit:",
          quoteBefore:
            "Removing a User Mode web link is already clearly separated from browser installation and kiosk startup. ",
          highlight: "Keep TechDocs unchanged \u2014 reply with the exact #linkremoval anchor.",
          highlightTone: "is-fix",
          explanation:
            "Saves technical writer capacity by routing solvable questions to cited support replies instead of opening unnecessary doc tickets.",
        },
        verdictTitle: "Provisional retain \u2014 leave TechDocs unchanged, send cited reply",
        verdictSummary:
          "The official EHS 2.8 guide already answers the question cleanly. Support can send the cited draft below after confirming the customer's installed EHS edition.",
        draftLabel: "Ready-to-paste Doc-Cited Forum Reply Draft",
        draftText: [
          "Hi \u2014 please first confirm which Enterprise Home Screen (EHS) version is installed on your device.",
          "",
          "For EHS 2.8 in User Mode, removing a default web link is documented here:",
          "https://techdocs.zebra.com/ehs/2-8/guide/settings/#linkremoval",
          "",
          "1. Open enterprisehomescreen.xml.",
          "2. Under <applications>, find the <link ... /> entry matching the unwanted shortcut label.",
          "3. Remove only that complete <link ... /> tag and redeploy the updated XML file.",
          "4. Verify the unwanted web link is removed while your other shortcuts remain.",
        ].join("\n"),
      },
      {
        id: "oeminfo-wifi-mac",
        tabLabel: "3 \u00b7 Missing Facts (Triage)",
        outcomeTag: "Outcome 2 \u00b7 Evidence Hold & Triage Reply",
        outcomeTone: "is-hold",
        product: "OEMinfo Consuming Data \u00b7 TC21 Android 10 (Wi-Fi MAC)",
        question:
          "A TC21 Android 10 developer reports serial number retrieval works, but Wi-Fi MAC returns no value even though their posted AccessMgr profiles grant both URIs.",
        trapNote:
          "Avoiding speculation: The posted code omits the actual query helper, cursor error/null status, and installed OEMinfo/LifeGuard build.",
        forumUrl: "https://developer.zebra.com/content/tc21-android-10-oeminfo-can-return-serialbuild-cant-wifimac",
        docsUrl: "https://techdocs.zebra.com/oeminfo/consume/",
        previewUrl: "/#doc=oeminfo-complete",
        evidenceModeA: {
          label: "Verified From Post + TechDocs",
          quoteLabel: "What is confirmed vs. missing:",
          quoteBefore:
            "The posted StageNow AccessMgr profiles already grant both build_serial and wifi_mac URIs per OEMinfo Consume Data, but ",
          highlight: "retrieval helper code, cursor outcome, and LifeGuard build are missing",
          highlightTone: "is-conflict",
          explanation:
            "Guessing a doc defect or Android 10 workaround without the cursor result risks giving the developer wrong advice.",
        },
        evidenceModeB: {
          label: "Targeted 3-Fact Triage Checklist",
          quoteLabel: "Exact facts requested before editing docs or diagnosing:",
          quoteBefore: "Ask for: ",
          highlight: "(1) wifi_mac query helper code, (2) cursor null/empty/logcat error, (3) OEMinfo & LifeGuard build",
          highlightTone: "is-fix",
          explanation:
            "Gives the developer a respectful, concrete next step in 30 seconds while protecting TechDocs from speculative edits.",
        },
        verdictTitle: "Hold doc edit \u2014 request 3 missing runtime facts first",
        verdictSummary:
          "Demonstrates disciplined evidence boundaries: confirms what the developer already got right, avoids guessing, and gives support a crisp 3-question triage draft.",
        draftLabel: "Ready-to-paste Targeted Triage Reply Draft",
        draftText: [
          "Hi \u2014 your posted StageNow AccessMgr profiles already grant both build_serial and wifi_mac URIs per the OEMinfo Consuming Data guide (https://techdocs.zebra.com/oeminfo/consume/).",
          "",
          "To pinpoint why wifi_mac is not returning a value without guessing, could you share:",
          "1. The exact helper code querying the wifi_mac ContentProvider URI.",
          "2. Whether the cursor is null, empty, or throwing a SecurityException in logcat.",
          "3. Your TC21 Android 10 LifeGuard update and installed OEMinfo version.",
        ].join("\n"),
      },
    ];

    const exploredKey = "zebra.portal.guidedExplored.v1";
    const explored = readJsonStorage(exploredKey, {});
    let activeWbTab = "tour"; // Flat 3 tabs: "tour" | "checker" | "composer"
    let activeScenarioIdx = 0;
    let activeStep = 1;
    let evidenceMode = "A";

    const workbench = el("div", { id: "guided-workbench", className: "zux-workbench" });
    const topTabs = el("div", {
      className: "zux-wb-top-tabs",
      role: "tablist",
      "aria-label": "Interactive workspace views",
    });

    const tourPane = el("div", { className: "zux-mode-pane" });
    const checkerPane = el("div", { className: "zux-mode-pane", hidden: true });
    const composerPane = el("div", { className: "zux-mode-pane", hidden: true });

    // --- Pane 1: 30-Sec Guided Tour ---
    const tourHead = el("div", { className: "zux-wb-header" });
    const tourHeadLeft = el("div", null, [
      el("p", { className: "zux-wb-kicker", text: "30-Second Interactive Tour \u00b7 Zero Install" }),
      el("h3", { className: "zux-wb-title", text: "Walk through all three review outcomes locally" }),
    ]);
    const exploredBadge = el("span", { className: "zux-wb-progress", role: "status", "aria-live": "polite" });
    tourHead.append(tourHeadLeft, exploredBadge);

    const scenarioTabs = el("div", { className: "zux-wb-scenarios", role: "tablist", "aria-label": "Choose a guided Zebra case" });
    const stepper = el("div", { className: "zux-wb-stepper", role: "group", "aria-label": "Walkthrough steps" });
    const stage = el("div", { className: "zux-wb-stage" });
    const celebration = el("div", { className: "zux-wb-complete", hidden: true });
    tourPane.append(tourHead, scenarioTabs, stepper, stage, celebration);

    // --- Pane 2: Compact Above-the-Fold Doc Checker + Live SVG Contract Diagram + Audio ---
    const checkerSamples = [
      {
        label: "DataWedge Get Config",
        prose:
          'Return Values\nEXTRA NAME: "com.symbol.datawedge.api.GET_CONFIG_RESULT"\nEXTRA TYPE: Bundle\nSee https://techdocs.zebra.com/datawedge/latest/guide/api/resultinfo/',
        code:
          'if (intent.hasExtra("com.symbol.datawedge.api.RESULT_GET_CONFIG")) {\n  Bundle result = intent.getBundleExtra("com.symbol.datawedge.api.RESULT_GET_CONFIG");\n}',
      },
      {
        label: "StageNow Target URI",
        prose:
          'Target URI\nUsed to enter the location (URI) of the file to copy from the device to a remote server.\nFileAction: Upload File(s)\nParm value input rules: String containing the URI of the source file\nRequires: MX 10.1+',
        code:
          '<parm name="FileAction" value="2"/>\n<parm name="TargetURI" value="ftps://user:pass@192.168.0.100/uploads/"/>',
      },
      {
        label: "ButtonBar Casing",
        prose: "Enterprise Browser Latest Syntax:\nButtonBar1.show();\nButtonBar1.hide();",
        code: "buttonBar1.show();\nbuttonBar1.hide();",
      },
      {
        label: "Clean Page",
        prose:
          'DataWedge 15.0 Get Active Profile\nEXTRA NAME: "com.symbol.datawedge.api.RESULT_GET_ACTIVE_PROFILE"\nEXTRA TYPE: String\nVerify the broadcast in onReceive() and confirm the returned profile.',
        code:
          'public void onReceive(Context c, Intent intent) {\n  if (intent.hasExtra("com.symbol.datawedge.api.RESULT_GET_ACTIVE_PROFILE")) {\n    String activeProfile = intent.getStringExtra("com.symbol.datawedge.api.RESULT_GET_ACTIVE_PROFILE");\n  }\n}',
      },
    ];

    const proseArea = el("textarea", {
      id: "zux-checker-prose",
      className: "zux-textarea",
      rows: "3",
      placeholder: "Paste TechDocs specification text, parameter rules, or links...",
    });
    const codeArea = el("textarea", {
      id: "zux-checker-code",
      className: "zux-textarea zux-textarea-code",
      rows: "3",
      placeholder: "Paste paired Java / XML / JS sample snippet from the same page...",
    });
    const checkerResults = el("div", { className: "zux-checker-results", role: "region", "aria-live": "polite" });

    function renderCheckerResults() {
      const analysis = analyzeDocSnippet(proseArea.value, codeArea.value);
      const flags = analysis.checks.filter((r) => r.status === "flag").length;
      const warns = analysis.checks.filter((r) => r.status === "warn").length;
      const liveSvg = buildContractMapSvg(analysis);

      const spokenSummary =
        flags > 0
          ? "Local check flagged " + flags + " potential contradiction. " + analysis.checks.filter((c) => c.status === "flag").map((c) => c.title).join(". ")
          : warns > 0
          ? "Zero contradictions flagged, with " + warns + " advisory check to verify manually."
          : "No pattern flags triggered in these four automated checks. Human and engineering review is still required.";

      const listenCheckBtn = AudioBrief.supported
        ? el("button", {
            type: "button",
            className: "zux-mini-util",
            text: "\uD83D\uDD0A Listen",
            "aria-pressed": "false",
            onClick: () => AudioBrief.toggle("checker-summary", spokenSummary, listenCheckBtn, "\uD83D\uDD0A Listen"),
          })
        : null;

      const dlSvgBtn = el("button", {
        type: "button",
        className: "zux-mini-copy",
        text: "Download SVG",
        onClick: () => downloadTextFile("techdocs-contract-map.svg", serializeSvg(liveSvg), "image/svg+xml;charset=utf-8"),
      });

      const copyRepBtn = el("button", {
        type: "button",
        className: "zux-mini-copy",
        text: "Copy report",
        onClick: () => {
          const report = [
            "## Zebra TechDocs Local Pattern Check",
            ...analysis.checks.map((r) => "- [" + r.status.toUpperCase() + "] " + r.check + ": " + r.title + " \u2014 " + r.detail),
            "",
            "Matched identifiers: " + (analysis.matched.join(", ") || "none"),
            "Prose-only identifiers: " + (analysis.proseOnly.join(", ") || "none"),
            "Code-only identifiers: " + (analysis.codeOnly.join(", ") || "none"),
            "(Deterministic browser pattern check; human & engineering verification still required.)",
          ].join("\n");
          copyWithFeedback(report, copyRepBtn, "Copy report", "Copied local check report.");
        },
      });

      const summaryBanner = el(
        "div",
        {
          className: "zux-check-summary " + (flags > 0 ? "has-flags" : warns > 0 ? "has-warns" : "is-clean"),
        },
        [
          el("strong", {
            text:
              flags > 0
                ? flags + " pattern conflict(s) flagged" + (warns ? " \u00b7 " + warns + " advisory" : "")
                : warns > 0
                ? "0 conflicts \u00b7 " + warns + " advisory check(s)"
                : "0 flags in these 4 automated checks (human & eng review still required)",
          }),
          el("div", { className: "zux-util-btns" }, [listenCheckBtn, dlSvgBtn, copyRepBtn]),
        ]
      );

      const cards = analysis.checks.map((r) =>
        el("div", { className: "zux-check-item is-" + r.status }, [
          el("div", { className: "zux-check-item-head" }, [
            el("span", {
              className: "zux-status-dot is-" + r.status,
              text: r.status === "flag" ? "FLAG" : r.status === "warn" ? "CHECK" : "CLEAR",
            }),
            el("strong", { text: r.check + " \u2014 " + r.title }),
          ]),
          el("p", { text: r.detail }),
        ])
      );

      const svgCard = el("div", { className: "zux-diagram-drawer" }, [liveSvg]);
      checkerResults.replaceChildren(summaryBanner, svgCard, ...cards);
    }

    const sampleBar = el(
      "div",
      { className: "zux-chip-row", role: "group", "aria-label": "Load sample TechDocs snippet" },
      [
        el("span", { className: "zux-filter-eyebrow", text: "Samples:" }),
        ...checkerSamples.map((s) =>
          el("button", {
            type: "button",
            className: "zux-chip",
            text: s.label,
            onClick: () => {
              proseArea.value = s.prose;
              codeArea.value = s.code;
              renderCheckerResults();
            },
          })
        ),
        el("button", {
          type: "button",
          className: "zux-btn-ghost",
          text: "Clear",
          onClick: () => {
            proseArea.value = "";
            codeArea.value = "";
            renderCheckerResults();
            proseArea.focus();
          },
        }),
      ]
    );

    // Live updates automatically as user types/pastes — zero extra click friction!
    proseArea.addEventListener("input", renderCheckerResults);
    codeArea.addEventListener("input", renderCheckerResults);

    checkerPane.append(
      sampleBar,
      el("div", { className: "zux-checker-grid" }, [
        el("div", { className: "zux-field" }, [
          el("label", { for: "zux-checker-prose", className: "zux-wb-label", text: "Specification / Parameter Prose" }),
          proseArea,
        ]),
        el("div", { className: "zux-field" }, [
          el("label", { for: "zux-checker-code", className: "zux-wb-label", text: "Paired Sample Code (Java / XML / JS)" }),
          codeArea,
        ]),
      ]),
      checkerResults
    );

    proseArea.value = checkerSamples[0].prose;
    codeArea.value = checkerSamples[0].code;
    renderCheckerResults();

    // --- Pane 3: Guardrailed Support Reply Composer ---
    const composerPresets = [
      {
        label: "EHS 2.8 Cited Reply",
        template: "cited",
        product: "Enterprise Home Screen",
        version: "2.8",
        url: "https://techdocs.zebra.com/ehs/2-8/guide/settings/#linkremoval",
        detail: "Locate the unwanted <link ... /> entry under <applications> in enterprisehomescreen.xml, remove only that tag, and redeploy.",
      },
      {
        label: "TC21 OEMinfo Triage",
        template: "triage",
        product: "OEMinfo",
        version: "Android 10 (build unreported)",
        url: "https://techdocs.zebra.com/oeminfo/consume/",
        detail:
          "1. Exact wifi_mac ContentProvider query helper code\n2. Returned cursor status (null, empty, or SecurityException in logcat)\n3. Installed OEMinfo and LifeGuard update build",
      },
      {
        label: "StageNow Target URI Ticket",
        template: "escalate",
        product: "StageNow File Manager",
        version: "5.14",
        url: "https://techdocs.zebra.com/stagenow/5-14/csp/file/#target-uri",
        detail:
          "Target URI describes a remote upload destination, but its input rule says 'URI of the source file'. Confirm accepted upload URI format with engineering.",
      },
    ];

    const compTemplate = el("select", { id: "zux-comp-type", className: "zux-input" }, [
      el("option", { value: "cited", text: "Outcome 2A \u00b7 Answer already in TechDocs (Cited Reply)" }),
      el("option", { value: "triage", text: "Outcome 2B \u00b7 Missing runtime facts (Respectful Triage)" }),
      el("option", { value: "escalate", text: "Outcome 1 \u00b7 Doc conflict spotted (Writer / Eng Ticket)" }),
    ]);
    const compProduct = el("input", { id: "zux-comp-product", type: "text", className: "zux-input", placeholder: "e.g. DataWedge, StageNow, EHS" });
    const compVersion = el("input", { id: "zux-comp-version", type: "text", className: "zux-input", placeholder: "e.g. 15.0, 2.8, or leave blank" });
    const compUrl = el("input", { id: "zux-comp-url", type: "url", className: "zux-input", placeholder: "https://techdocs.zebra.com/..." });
    const compDetail = el("textarea", { id: "zux-comp-detail", className: "zux-textarea", rows: "2", placeholder: "Verified step, missing facts, or observed conflict..." });
    const compGuardrails = el("div", { className: "zux-guardrail-row" });
    const compPreview = el("pre", { className: "zux-draft-pre" });
    const compCopyBtn = el("button", {
      type: "button",
      className: "zux-btn-primary-sm",
      text: "Copy draft",
      onClick: () => copyWithFeedback(compPreview.textContent, compCopyBtn, "Copy draft", "Copied guardrailed draft."),
    });

    function buildComposedDraft() {
      const mode = compTemplate.value;
      const prod = compProduct.value.trim() || "[Zebra Product]";
      const ver = compVersion.value.trim();
      const url = compUrl.value.trim() || "https://techdocs.zebra.com/...";
      const detail = compDetail.value.trim() || "[Add verified step or missing fact here]";

      let text = "";
      if (mode === "cited") {
        text = [
          "Hi \u2014 " +
            (ver
              ? "please confirm that your device is running " + prod + " " + ver + " before applying these steps."
              : "please first confirm which " + prod + " edition is installed on your device."),
          "",
          "This task is documented in the official " + prod + (ver ? " " + ver : "") + " TechDocs guide:",
          url,
          "",
          "Key documented step:",
          detail,
          "",
          "If your installed version differs, please share the exact build so we can verify the matching guide.",
        ].join("\n");
      } else if (mode === "triage") {
        text = [
          "Hi \u2014 referencing the official " + prod + (ver ? " (" + ver + ")" : "") + " guide (" + url + "), we want to avoid guessing without the full runtime picture.",
          "",
          "Could you share the following details so we can point to the exact applicable step?",
          detail,
        ].join("\n");
      } else {
        text = [
          "[TechDocs Candidate Review] " + prod + (ver ? " " + ver : ""),
          "Live TechDocs URL: " + url,
          "Observed Wording / Example Issue: " + detail,
          "Next Step: Confirm actual product behavior with engineering before editing; update shared template if repeated across editions.",
        ].join("\n");
      }

      compPreview.textContent = text;
      const isPinnedUrl = /^https:\/\/techdocs\.zebra\.com\//.test(url) && !/\/latest\//.test(url);
      const checks = [
        { ok: Boolean(ver), label: ver ? "Edition named (" + ver + ")" : "Version unreported (asks conditionally)" },
        { ok: isPinnedUrl, label: isPinnedUrl ? "Version-pinned TechDocs URL" : "Pin TechDocs URL (avoid /latest/)" },
        { ok: compDetail.value.trim().length >= 12, label: "Specific step / evidence included" },
      ];
      compGuardrails.replaceChildren(
        ...checks.map((c) =>
          el("span", { className: "zux-guard-pill " + (c.ok ? "is-ok" : "is-warn"), text: (c.ok ? "\u2713 " : "! ") + c.label })
        )
      );
    }

    [compTemplate, compProduct, compVersion, compUrl, compDetail].forEach((ctrl) => {
      ctrl.addEventListener("input", buildComposedDraft);
      ctrl.addEventListener("change", buildComposedDraft);
    });

    const presetBar = el(
      "div",
      { className: "zux-chip-row", role: "group", "aria-label": "Load support reply preset" },
      [
        el("span", { className: "zux-filter-eyebrow", text: "Presets:" }),
        ...composerPresets.map((p) =>
          el("button", {
            type: "button",
            className: "zux-chip",
            text: p.label,
            onClick: () => {
              compTemplate.value = p.template;
              compProduct.value = p.product;
              compVersion.value = p.version;
              compUrl.value = p.url;
              compDetail.value = p.detail;
              buildComposedDraft();
            },
          })
        ),
      ]
    );

    composerPane.append(
      presetBar,
      el("div", { className: "zux-form-grid" }, [
        el("div", { className: "zux-field" }, [el("label", { for: "zux-comp-type", className: "zux-wb-label", text: "Reply / Ticket Type" }), compTemplate]),
        el("div", { className: "zux-field" }, [el("label", { for: "zux-comp-product", className: "zux-wb-label", text: "Zebra Product" }), compProduct]),
        el("div", { className: "zux-field" }, [el("label", { for: "zux-comp-version", className: "zux-wb-label", text: "Installed Version (optional)" }), compVersion]),
        el("div", { className: "zux-field" }, [el("label", { for: "zux-comp-url", className: "zux-wb-label", text: "Version-Pinned TechDocs URL" }), compUrl]),
      ]),
      el("div", { className: "zux-field" }, [el("label", { for: "zux-comp-detail", className: "zux-wb-label", text: "Key Verified Step, Missing Facts, or Conflict" }), compDetail]),
      compGuardrails,
      el("div", { className: "zux-draft-card" }, [
        el("div", { className: "zux-draft-head" }, [
          el("span", { className: "zux-wb-label", text: "Live Guardrailed Draft" }),
          compCopyBtn,
        ]),
        compPreview,
      ])
    );

    compTemplate.value = composerPresets[0].template;
    compProduct.value = composerPresets[0].product;
    compVersion.value = composerPresets[0].version;
    compUrl.value = composerPresets[0].url;
    compDetail.value = composerPresets[0].detail;
    buildComposedDraft();

    workbench.append(topTabs, tourPane, checkerPane, composerPane);

    const staticDetails = el("details", { className: "research-detail zux-fallback-details" }, [
      el("summary", { text: "Read the text-only StageNow walkthrough & pilot readiness notes" }),
    ]);
    legacyBox.before(workbench);
    legacyBox.before(staticDetails);
    staticDetails.appendChild(legacyBox);

    function markExplored(scenarioId) {
      if (!explored[scenarioId]) {
        explored[scenarioId] = true;
        writeJsonStorage(exploredKey, explored);
      }
    }

    function renderTopTabs() {
      const defs = [
        { key: "tour", label: "1 \u00b7 30-Sec Guided Tour" },
        { key: "checker", label: "2 \u00b7 Doc Checker & Live Diagram" },
        { key: "composer", label: "3 \u00b7 Support Reply Composer" },
      ];
      topTabs.replaceChildren(
        ...defs.map((d) =>
          el("button", {
            type: "button",
            role: "tab",
            "aria-selected": String(activeWbTab === d.key),
            className: "zux-mode-btn" + (activeWbTab === d.key ? " is-active" : ""),
            text: d.label,
            onClick: () => {
              activeWbTab = d.key;
              renderTopTabs();
            },
          })
        )
      );
      tourPane.hidden = activeWbTab !== "tour";
      checkerPane.hidden = activeWbTab !== "checker";
      composerPane.hidden = activeWbTab !== "composer";
    }

    window.addEventListener("zebra:open-wb", (evt) => {
      const t = evt.detail?.tab;
      if (t === "tour" || t === "checker" || t === "composer") {
        activeWbTab = t;
        renderTopTabs();
      }
    });

    function renderWorkbench() {
      const sc = scenarios[activeScenarioIdx];
      const exploredCount = scenarios.filter((s) => Boolean(explored[s.id])).length;
      exploredBadge.textContent =
        exploredCount === scenarios.length
          ? "\u2713 3 / 3 outcomes explored"
          : exploredCount + " / " + scenarios.length + " outcomes explored";
      exploredBadge.classList.toggle("is-complete", exploredCount === scenarios.length);
      updateTabBadge("tool", exploredCount > 0 ? exploredCount + "/3" : "", exploredCount === scenarios.length);

      scenarioTabs.replaceChildren(
        ...scenarios.map((item, idx) => {
          const isDone = Boolean(explored[item.id]);
          const isCurrent = idx === activeScenarioIdx;
          return el("button", {
            type: "button",
            role: "tab",
            "aria-selected": String(isCurrent),
            className: "zux-wb-tab" + (isCurrent ? " is-active" : "") + (isDone ? " is-done" : ""),
            text: (isDone ? "\u2713 " : "") + item.tabLabel,
            onClick: () => {
              activeScenarioIdx = idx;
              activeStep = 1;
              evidenceMode = "A";
              renderWorkbench();
            },
          });
        })
      );

      const stepLabels = [
        { num: 1, label: "1. Developer Question" },
        { num: 2, label: "2. TechDocs Evidence" },
        { num: 3, label: "3. Verdict & Copyable Draft" },
      ];
      stepper.replaceChildren(
        ...stepLabels.map((st) =>
          el("button", {
            type: "button",
            className: "zux-step-pill" + (activeStep === st.num ? " is-current" : activeStep > st.num ? " is-done" : ""),
            "aria-current": activeStep === st.num ? "step" : null,
            text: (activeStep > st.num ? "\u2713 " : "") + st.label,
            onClick: () => {
              activeStep = st.num;
              if (activeStep === 3) markExplored(sc.id);
              renderWorkbench();
            },
          })
        )
      );

      stage.replaceChildren();
      const listenCaseBtn = AudioBrief.supported
        ? el("button", {
            type: "button",
            className: "zux-mini-util zux-meta-audio",
            text: "\uD83D\uDD0A Listen",
            "aria-pressed": "false",
            onClick: () =>
              AudioBrief.toggle(
                "tour-" + sc.id,
                sc.product + ". Question: " + sc.question + " Verdict: " + sc.verdictTitle + ". " + sc.verdictSummary,
                listenCaseBtn,
                "\uD83D\uDD0A Listen"
              ),
          })
        : null;

      stage.appendChild(
        el("div", { className: "zux-wb-meta" }, [
          el("span", { className: "zux-wb-tag " + sc.outcomeTone, text: sc.outcomeTag }),
          el("strong", { text: sc.product }),
          listenCaseBtn,
        ])
      );

      if (activeStep === 1) {
        stage.append(
          el("div", { className: "zux-wb-panel" }, [
            el("p", { className: "zux-wb-label", text: "What the developer asked on developer.zebra.com" }),
            el("p", { className: "zux-wb-quote", text: sc.question }),
            el("p", { className: "zux-wb-note", text: sc.trapNote }),
            el("div", { className: "zux-wb-actions" }, [
              el("button", {
                type: "button",
                className: "zux-btn-primary-sm",
                text: "Step 2: Inspect official TechDocs evidence \u2192",
                onClick: () => {
                  activeStep = 2;
                  evidenceMode = "A";
                  renderWorkbench();
                },
              }),
              el("a", { className: "zux-btn-subtle", href: sc.forumUrl, target: "_blank", rel: "noopener noreferrer", text: "Open original forum post \u2197" }),
            ]),
          ])
        );
      } else if (activeStep === 2) {
        const modeObj = evidenceMode === "A" ? sc.evidenceModeA : sc.evidenceModeB;
        const toggleBar = el("div", { className: "zux-toggle-pair", role: "group", "aria-label": "Compare evidence views" }, [
          el("button", {
            type: "button",
            className: "zux-toggle-btn" + (evidenceMode === "A" ? " is-active" : ""),
            "aria-pressed": String(evidenceMode === "A"),
            text: sc.evidenceModeA.label,
            onClick: () => {
              evidenceMode = "A";
              renderWorkbench();
            },
          }),
          el("button", {
            type: "button",
            className: "zux-toggle-btn" + (evidenceMode === "B" ? " is-active" : ""),
            "aria-pressed": String(evidenceMode === "B"),
            text: sc.evidenceModeB.label,
            onClick: () => {
              evidenceMode = "B";
              renderWorkbench();
            },
          }),
        ]);

        const excerptBox = el("div", { className: "zux-evidence-excerpt" }, [
          el("p", { className: "zux-wb-label", text: modeObj.quoteLabel }),
          el("p", { className: "zux-wb-quote" }, [
            modeObj.quoteBefore,
            el("mark", { className: "zux-hl " + modeObj.highlightTone, text: modeObj.highlight }),
          ]),
          el("p", { className: "zux-wb-note", text: modeObj.explanation }),
        ]);

        stage.append(
          el("div", { className: "zux-wb-panel" }, [
            toggleBar,
            excerptBox,
            el("div", { className: "zux-wb-actions" }, [
              el("button", {
                type: "button",
                className: "zux-btn-subtle",
                text: "\u2190 Back",
                onClick: () => {
                  activeStep = 1;
                  renderWorkbench();
                },
              }),
              el("button", {
                type: "button",
                className: "zux-btn-primary-sm",
                text: "Step 3: View decision & ready-to-use draft \u2192",
                onClick: () => {
                  activeStep = 3;
                  markExplored(sc.id);
                  renderWorkbench();
                },
              }),
              el("a", { className: "zux-btn-subtle", href: sc.docsUrl, target: "_blank", rel: "noopener noreferrer", text: "Open live TechDocs \u2197" }),
              el("a", { className: "zux-btn-subtle", href: sc.previewUrl, text: "Full side-by-side view" }),
            ]),
          ])
        );
      } else {
        const copyDraftBtn = el("button", {
          type: "button",
          className: "zux-btn-primary-sm",
          text: "Copy draft to clipboard",
          onClick: () => copyWithFeedback(sc.draftText, copyDraftBtn, "Copy draft to clipboard", "Copied draft for " + sc.product),
        });
        const inlineCopyBtn = el("button", {
          type: "button",
          className: "zux-mini-copy",
          text: "Copy",
          onClick: () => copyWithFeedback(sc.draftText, inlineCopyBtn, "Copy", "Copied draft for " + sc.product),
        });
        const nextIdx = (activeScenarioIdx + 1) % scenarios.length;
        const nextBtn = el("button", {
          type: "button",
          className: "zux-btn-subtle",
          text: "Next scenario: " + scenarios[nextIdx].tabLabel + " \u2192",
          onClick: () => {
            activeScenarioIdx = nextIdx;
            activeStep = 1;
            evidenceMode = "A";
            renderWorkbench();
          },
        });

        stage.append(
          el("div", { className: "zux-wb-panel" }, [
            el("div", { className: "zux-verdict-banner " + sc.outcomeTone }, [
              el("strong", { text: "\u2713 " + sc.verdictTitle }),
              el("p", { text: sc.verdictSummary }),
            ]),
            el("div", { className: "zux-draft-card" }, [
              el("div", { className: "zux-draft-head" }, [
                el("span", { className: "zux-wb-label", text: sc.draftLabel }),
                inlineCopyBtn,
              ]),
              el("pre", { className: "zux-draft-pre", text: sc.draftText }),
            ]),
            el("div", { className: "zux-wb-actions" }, [
              el("button", {
                type: "button",
                className: "zux-btn-subtle",
                text: "\u2190 Back",
                onClick: () => {
                  activeStep = 2;
                  renderWorkbench();
                },
              }),
              copyDraftBtn,
              nextBtn,
              el("a", { className: "zux-btn-ghost", href: sc.previewUrl, text: "Inspect full evidence page" }),
            ]),
          ])
        );
      }

      const allExplored = scenarios.every((s) => Boolean(explored[s.id]));
      celebration.hidden = !allExplored;
      if (allExplored) {
        celebration.replaceChildren(
          el("strong", { text: "\u2713 All 3 workflow outcomes explored (Candidate Edit \u00b7 Cited Reply \u00b7 Evidence Hold)." }),
          el("div", { className: "zux-export-group" }, [
            el("button", {
              type: "button",
              className: "zux-action-cta",
              text: "Try Doc Checker & Live Diagram \u2192",
              onClick: () => {
                activeWbTab = "checker";
                renderTopTabs();
              },
            }),
            el("a", { className: "zux-action-link", href: "#live-techdocs-audit", text: "Triage 9 live findings \u2192" }),
          ])
        );
      }
    }

    renderTopTabs();
    renderWorkbench();
  })();

  /* =========================================================================
   * 9. Document Reader (#reader-workspace): Live Per-Document Audio & SVG Brief
   * ========================================================================= */
  (function initReaderLiveMediaBar() {
    const readerMain = document.getElementById("document");
    const docScope = document.getElementById("document-scope");
    if (!readerMain || !docScope) return;

    const mediaBar = el("div", { id: "zux-reader-media", className: "zux-reader-media" });
    const diagramHost = el("div", { className: "zux-diagram-drawer", hidden: true });

    const listenBtn = AudioBrief.supported
      ? el("button", {
          type: "button",
          className: "zux-audio-btn",
          text: "\uD83D\uDD0A Listen to doc brief",
          "aria-pressed": "false",
          onClick: () => {
            const title = document.getElementById("document-title")?.textContent?.trim() || "Document review";
            const question = document.getElementById("question-body")?.textContent?.trim()?.slice(0, 260) || "";
            const limits = document.getElementById("document-limits")?.textContent?.trim()?.slice(0, 220) || "";
            const spoken = title + ". Developer question: " + question + ". Scope and boundary: " + limits;
            AudioBrief.toggle("reader-doc", spoken, listenBtn, "\uD83D\uDD0A Listen to doc brief");
          },
        })
      : null;

    const diagramBtn = el("button", {
      type: "button",
      className: "zux-btn-subtle",
      text: "Show live evidence diagram",
      "aria-expanded": "false",
      onClick: () => {
        const nextOpen = diagramHost.hidden;
        if (nextOpen) {
          const title = document.getElementById("document-title")?.textContent?.trim() || "Document Review";
          const question = document.getElementById("question-body")?.textContent?.trim() || "Public developer question";
          const limits = document.getElementById("document-limits")?.textContent?.trim() || "Review boundary preserved";
          const breadcrumb = document.getElementById("breadcrumb")?.textContent?.trim() || "Zebra TechDocs";
          const svgNode = buildComparisonSvg({
            title: title + " \u00b7 Evidence Flow",
            badge: breadcrumb,
            tone: "hold",
            leftKicker: "DEVELOPER QUESTION",
            leftText: question,
            relation: "CHECKED AGAINST",
            rightKicker: "EVIDENCE & SCOPE BOUNDARY",
            rightText: limits,
            footer: "Live document evidence map generated from the currently opened case.",
          });
          const dlBtn = el("button", {
            type: "button",
            className: "zux-mini-copy",
            text: "Download SVG",
            onClick: () => downloadTextFile("zebra-doc-evidence-map.svg", serializeSvg(svgNode), "image/svg+xml;charset=utf-8"),
          });
          diagramHost.replaceChildren(
            el("div", { className: "zux-diagram-head" }, [
              el("span", { className: "zux-wb-label", text: "Real-time document evidence diagram" }),
              dlBtn,
            ]),
            svgNode
          );
        }
        diagramHost.hidden = !nextOpen;
        diagramBtn.setAttribute("aria-expanded", String(nextOpen));
        diagramBtn.textContent = nextOpen ? "Hide evidence diagram" : "Show live evidence diagram";
      },
    });

    mediaBar.append(diagramBtn, listenBtn);
    docScope.after(mediaBar, diagramHost);

    // Reset diagram drawer cleanly when switching documents
    window.addEventListener("hashchange", () => {
      diagramHost.hidden = true;
      diagramBtn.setAttribute("aria-expanded", "false");
      diagramBtn.textContent = "Show live evidence diagram";
    });
  })();
})();
