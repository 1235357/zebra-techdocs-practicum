"use strict";
(function () {
  /* =========================================================================
   * 1. Shared CSP-Safe Helpers (Pure DOM, Zero Inline Styles, Zero Network)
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
    const rawWords = String(text || "").replace(/\s+/g, " ").trim().split(" ").filter(Boolean);
    const words = [];
    rawWords.forEach((w) => {
      if (w.length <= maxChars) {
        words.push(w);
        return;
      }
      let rem = w;
      while (rem.length > maxChars) {
        const slice = rem.slice(0, maxChars);
        const primary = Math.max(slice.lastIndexOf("."), slice.lastIndexOf("/"));
        const sep = primary >= 8 ? primary : slice.lastIndexOf("_");
        const cut = sep >= 8 ? sep + 1 : maxChars;
        words.push(rem.slice(0, cut));
        rem = rem.slice(cut);
      }
      if (rem) words.push(rem);
    });
    const lines = [];
    let current = "";
    let truncated = false;
    for (let i = 0; i < words.length; i++) {
      const w = words[i];
      const candidate = current ? current + " " + w : w;
      if (candidate.length <= maxChars || !current) {
        current = candidate;
      } else {
        if (lines.length >= maxLines - 1) {
          truncated = true;
          break;
        }
        lines.push(current);
        current = w;
      }
    }
    if (current && lines.length < maxLines) lines.push(current);
    if (truncated && lines.length) {
      let last = lines[lines.length - 1];
      if (last.length > maxChars - 1) {
        const cut = last.slice(0, maxChars - 1);
        const sp = cut.lastIndexOf(" ");
        last = sp > 8 ? cut.slice(0, sp) : cut;
      }
      last = last.replace(/[\s,.;:\-]+$/, "").replace(/\s+\b(?:the|a|an|of|to|for|with|and|or|in|on|at|by|is|are|that|this)$/i, "");
      lines[lines.length - 1] = last + "\u2026";
    }
    return lines;
  }

  function svgTextBlock(x, y, text, opts) {
    const o = opts || {};
    const lines = wrapSvgLines(text, o.maxChars || 32, o.maxLines || 3);
    const g = svgEl("g");
    lines.forEach((line, i) => {
      g.appendChild(
        svgEl("text", {
          x,
          y: y + i * (o.lineHeight || 16),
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
    const vb = (clone.getAttribute("viewBox") || "").trim().split(/\s+/);
    if (vb.length === 4 && !clone.hasAttribute("width")) {
      clone.setAttribute("width", vb[2]);
      clone.setAttribute("height", vb[3]);
    }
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
    }, 2000);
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
        }, 1600);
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
      } catch {}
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
    } catch {}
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
   * 2. Opt-In Browser Audio Brief Engine (Web Speech API — Zero Network)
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
        activeButton.textContent = activeDefaultLabel || "\uD83D\uDD0A Listen";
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
      if (!supported) return;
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
        utter.onend = () => { if (activeId === id) resetActive(); };
        utter.onerror = () => { if (activeId === id) resetActive(); };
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
   * 3. Real-Time Vector SVG Diagram Generators (Crisp & Downloadable)
   * ========================================================================= */
  function buildComparisonSvg(spec) {
    const svg = svgEl("svg", {
      viewBox: "0 0 720 222",
      class: "zux-live-svg",
      role: "img",
      "aria-label": spec.ariaLabel || spec.title,
    });
    svg.appendChild(svgEl("rect", { x: 0, y: 0, width: 720, height: 222, fill: "#faf9f7" }));
    svg.appendChild(svgEl("rect", { x: 1, y: 1, width: 718, height: 220, fill: "none", stroke: "#d4dcd8", "stroke-width": 1 }));
    svg.appendChild(svgEl("rect", { x: 1, y: 1, width: 718, height: 32, fill: "#ecece9" }));
    svg.appendChild(svgEl("text", { x: 16, y: 21, fill: "#202324", "font-family": "Arial, Helvetica, sans-serif", "font-size": 12, "font-weight": "700", text: spec.title }));
    svg.appendChild(svgEl("text", { x: 704, y: 21, fill: "#515759", "font-family": "Arial, Helvetica, sans-serif", "font-size": 11, "text-anchor": "end", text: spec.badge || "Live SVG" }));

    const tone = spec.tone || "conflict";
    const leftStroke = tone === "keep" ? "#238756" : "#c25e00";
    const leftFill = tone === "keep" ? "#eff8f3" : "#fff7f2";
    const rightStroke = tone === "hold" ? "#d97706" : "#164ea4";
    const rightFill = tone === "hold" ? "#fffaf0" : "#eef4fc";
    const midColor = tone === "keep" ? "#146c43" : tone === "hold" ? "#9a4d00" : "#b42318";

    svg.appendChild(svgEl("rect", { x: 20, y: 46, width: 276, height: 120, fill: leftFill, stroke: leftStroke, "stroke-width": 1.5 }));
    svg.appendChild(svgEl("text", { x: 32, y: 65, fill: leftStroke, "font-family": "Arial, Helvetica, sans-serif", "font-size": 10, "font-weight": "700", text: (spec.leftKicker || "CURRENT LIVE PAGE").toUpperCase() }));
    svg.appendChild(svgTextBlock(32, 85, spec.leftText, { maxChars: spec.leftMono ? 34 : 37, maxLines: 4, size: 11.5, lineHeight: 16.5, mono: Boolean(spec.leftMono) }));

    const relText = spec.relation || "DISAGREES";
    const pillW = Math.max(96, Math.min(118, Math.round(relText.length * 6.8 + 18)));
    const lineAttrs = { x1: 298, y1: 106, x2: 422, y2: 106, stroke: midColor, "stroke-width": 2 };
    if (tone !== "keep") lineAttrs["stroke-dasharray"] = "5 4";
    svg.appendChild(svgEl("line", lineAttrs));
    svg.appendChild(svgEl("polygon", { points: "422,106 413,101 413,111", fill: midColor }));
    svg.appendChild(svgEl("rect", { x: Math.round(360 - pillW / 2), y: 95, width: pillW, height: 22, fill: "#ffffff", stroke: midColor, "stroke-width": 1.2 }));
    svg.appendChild(svgEl("text", { x: 360, y: 110, fill: midColor, "font-family": "Arial, Helvetica, sans-serif", "font-size": 9.5, "font-weight": "700", "text-anchor": "middle", text: relText }));

    svg.appendChild(svgEl("rect", { x: 424, y: 46, width: 276, height: 120, fill: rightFill, stroke: rightStroke, "stroke-width": 1.5 }));
    svg.appendChild(svgEl("text", { x: 436, y: 65, fill: rightStroke, "font-family": "Arial, Helvetica, sans-serif", "font-size": 10, "font-weight": "700", text: (spec.rightKicker || "EXPECTED / CHECK").toUpperCase() }));
    svg.appendChild(svgTextBlock(436, 85, spec.rightText, { maxChars: spec.rightMono ? 34 : 37, maxLines: 4, size: 11.5, lineHeight: 16.5, mono: Boolean(spec.rightMono) }));

    svg.appendChild(svgEl("rect", { x: 20, y: 180, width: 680, height: 28, fill: "#ffffff", stroke: "#d4dcd8", "stroke-width": 1 }));
    svg.appendChild(svgEl("text", { x: 32, y: 198, fill: "#202324", "font-family": "Arial, Helvetica, sans-serif", "font-size": 11.5, "font-weight": "600", text: wrapSvgLines(spec.footer || "", 102, 1)[0] || "" }));
    return svg;
  }

  function buildContractMapSvg(analysis) {
    const entries = [];
    let extraFlags = 0;
    analysis.mismatches.slice(0, 3).forEach((m) =>
      entries.push({ left: m.proseKey, right: m.codeKey, status: m.reason || "MISMATCH", color: "#b42318", bg: "#fff5f5" })
    );
    (analysis.checks || []).forEach((c) => {
      if (c.status !== "flag") return;
      if (c.check.indexOf("Check 2") === 0) {
        extraFlags++;
        if (c.title.includes("Target URI")) {
          entries.push({ left: 'Target URI: "source file"', right: "Remote upload destination", status: "REVERSED", color: "#b42318", bg: "#fff5f5" });
        } else if (c.detail.includes("Bundle")) {
          entries.push({ left: "EXTRA TYPE: Bundle", right: "intent.getStringExtra(...)", status: "TYPE DIFF", color: "#b42318", bg: "#fff5f5" });
        } else if (c.detail.includes("ArrayList")) {
          entries.push({ left: "EXTRA TYPE: string array", right: "ArrayList<Bundle>", status: "TYPE DIFF", color: "#b42318", bg: "#fff5f5" });
        }
      } else if (c.check.indexOf("Check 3") === 0 && entries.length < 4) {
        extraFlags++;
        entries.push({ left: "techdocs.zebra.com/.../latest/", right: "Pin explicit /X-Y/ edition", status: "UNPINNED", color: "#b42318", bg: "#fff5f5" });
      }
    });
    analysis.matched.slice(0, 3).forEach((k) =>
      entries.push({ left: k, right: k, status: "MATCHED", color: "#146c43", bg: "#eff8f3" })
    );
    analysis.proseOnly.slice(0, 2).forEach((k) =>
      entries.push({ left: k, right: "(not in sample)", status: "PROSE ONLY", color: "#9a4d00", bg: "#fffaf0" })
    );
    analysis.codeOnly.slice(0, 2).forEach((k) =>
      entries.push({ left: "(not in prose)", right: k, status: "CODE ONLY", color: "#9a4d00", bg: "#fffaf0" })
    );

    const totalConflicts = analysis.mismatches.length + extraFlags;
    const rowCount = Math.max(1, Math.min(5, entries.length));
    const height = Math.max(124, 86 + rowCount * 28);
    const svg = svgEl("svg", {
      viewBox: "0 0 720 " + height,
      class: "zux-live-svg",
      role: "img",
      "aria-label": "Real-time prose versus code identifier map",
    });

    svg.appendChild(svgEl("rect", { x: 0, y: 0, width: 720, height, fill: "#faf9f7" }));
    svg.appendChild(svgEl("rect", { x: 1, y: 1, width: 718, height: height - 2, fill: "none", stroke: "#d4dcd8", "stroke-width": 1 }));
    svg.appendChild(svgEl("rect", { x: 1, y: 1, width: 718, height: 32, fill: "#ecece9" }));
    svg.appendChild(svgEl("text", { x: 16, y: 21, fill: "#202324", "font-family": "Arial, Helvetica, sans-serif", "font-size": 12, "font-weight": "700", text: "Live Prose \u2194 Code Contract Map" }));
    svg.appendChild(svgEl("text", { x: 704, y: 21, fill: "#515759", "font-family": "Arial, Helvetica, sans-serif", "font-size": 11, "text-anchor": "end", text: analysis.matched.length + " matched \u00b7 " + totalConflicts + (totalConflicts === 1 ? " conflict" : " conflicts") }));

    svg.appendChild(svgEl("text", { x: 22, y: 52, fill: "#515759", "font-family": "Arial, Helvetica, sans-serif", "font-size": 10, "font-weight": "700", text: "PROSE IDENTIFIERS" }));
    svg.appendChild(svgEl("text", { x: 360, y: 52, fill: "#515759", "font-family": "Arial, Helvetica, sans-serif", "font-size": 10, "font-weight": "700", "text-anchor": "middle", text: "CONTRACT STATUS" }));
    svg.appendChild(svgEl("text", { x: 454, y: 52, fill: "#515759", "font-family": "Arial, Helvetica, sans-serif", "font-size": 10, "font-weight": "700", text: "CODE IDENTIFIERS" }));

    if (!entries.length) {
      svg.appendChild(svgEl("text", { x: 360, y: 108, fill: "#515759", "font-family": "Arial, Helvetica, sans-serif", "font-size": 12.5, "text-anchor": "middle", text: "Paste prose and code containing API keys, XML parms, or method names to map them live." }));
      return svg;
    }

    const trimKey = (k) => {
      if (k.length <= 31) return k;
      const parts = k.split(".");
      if (parts.length > 2) {
        let tail = parts[parts.length - 1];
        for (let i = parts.length - 2; i >= 0; i--) {
          const candidate = parts[i] + "." + tail;
          if (candidate.length + 1 <= 31) tail = candidate;
          else break;
        }
        if (tail.length + 1 <= 31) return "\u2026" + tail;
      }
      return "\u2026" + k.slice(-30);
    };
    entries.slice(0, 5).forEach((row, idx) => {
      const y = 64 + idx * 28;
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

  const openWorkbenchTab = (tabName, extra) => {
    window.dispatchEvent(new CustomEvent("zebra:open-wb", { detail: Object.assign({ tab: tabName }, extra || {}) }));
    if (window.location.hash !== "#agent-progress") window.location.hash = "#agent-progress";
    window.setTimeout(() => {
      const wb = document.getElementById("guided-workbench");
      if (wb) wb.scrollIntoView({ block: "start" });
    }, 65);
  };

  /* =========================================================================
   * 4. Tab 3: Simplified Case Finder (Natural-Language Search + Quick Read)
   *    Hides duplicate dropdown; 1 crisp "Quick Read" button per row;
   *    supports pasting full Zebra forum questions directly into search!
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

    const stopWords = new Set([
      "a", "an", "the", "i", "my", "we", "you", "do", "does", "did", "how", "what", "why",
      "can", "could", "should", "would", "is", "are", "was", "were", "be", "been", "from",
      "in", "on", "of", "to", "for", "with", "when", "after", "before", "and", "or", "but",
      "not", "no", "it", "this", "that", "there", "here", "our", "their", "using", "use",
    ]);
    const aliases = {
      ehs: "enterprise home screen",
      eb: "enterprise browser",
      dw: "datawedge",
      delete: "remov",
      deleted: "remov",
      remove: "remov",
      removal: "remov",
      removing: "remov",
      removed: "remov",
      shortcut: "link",
      shortcuts: "link",
      wifi: "wi-fi",
      wlan: "wi-fi",
      scan: "scanner",
      scanning: "scanner",
    };

    const normalize = (v) => String(v || "").toLowerCase().replace(/[_\u2010-\u2015\u2212]/g, "-");
    const extractQueryTerms = (raw) => {
      const tokens = normalize(raw).match(/[a-z0-9][a-z0-9.-]*/g) || [];
      const meaningful = tokens
        .filter((t) => t.length >= 2 && !stopWords.has(t))
        .map((t) => aliases[t] || t);
      return meaningful.length ? meaningful : tokens;
    };

    const controls = el("div", { className: "zux-search-bar" });
    const label = el("label", { for: "case-query", className: "zux-search-label", text: "Search or paste a question" });
    const query = el("input", {
      id: "case-query",
      type: "search",
      className: "zux-search-input",
      placeholder: "Type a keyword (Target URI) or paste a full Zebra question...",
    });
    const reset = el("button", { type: "button", className: "zux-btn-subtle", text: "Reset" });
    const shareViewBtn = el("button", {
      type: "button",
      className: "zux-btn-subtle",
      text: "Copy view link",
      onClick: () => {
        const shareUrl = buildShareUrl();
        copyWithFeedback(shareUrl, shareViewBtn, "Copy view link", "Copied shareable link to this view.");
      },
    });
    controls.append(label, query, reset, shareViewBtn);

    const productDefs = [
      { key: "all", label: "All products", match: null },
      { key: "datawedge", label: "DataWedge", match: /datawedge|set_config|get_config|soft scan|scanner input|rfid/i },
      { key: "stagenow", label: "StageNow / MX", match: /stagenow|filemgr|file manager|mx /i },
      { key: "eb", label: "Enterprise Browser", match: /enterprise browser|buttonbar|rhofile|feature demo/i },
      { key: "ehs", label: "EHS", match: /enterprise home screen|\behs\b/i },
      { key: "emdk", label: "EMDK / Xamarin", match: /emdk|xamarin|maui/i },
      { key: "oeminfo", label: "OEMinfo / Config", match: /oeminfo|oemconfig/i },
    ];
    const productRow = el("div", { className: "zux-chip-row zux-product-row", role: "group", "aria-label": "Filter by product" }, [
      el("span", { className: "zux-filter-eyebrow", text: "Product" }),
    ]);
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

    const chipRow = el("div", { className: "zux-chip-row", role: "group", "aria-label": "Filter by decision" }, [
      el("span", { className: "zux-filter-eyebrow", text: "Decision" }),
    ]);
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

    const spotlight = el("section", {
      id: "zux-case-spotlight",
      className: "zux-spotlight",
      hidden: true,
      "aria-label": "Case Quick Read",
    });

    const tryExamples = [
      { label: "Target URI upload", q: "Target URI upload" },
      { label: "EHS 2.8 remove link", q: "EHS 2.8 link removal" },
      { label: "TC21 Wi-Fi MAC", q: "TC21 Android 10 OEMinfo serial works wifi mac" },
    ];
    const tryRow = el("div", { className: "zux-try-row" }, [
      el("span", { className: "zux-try-label", text: "Try:" }),
      ...tryExamples.map((ex) =>
        el("button", {
          type: "button",
          className: "zux-try-link",
          text: ex.label,
          onClick: () => {
            activeProduct = "all";
            select.value = "all";
            query.value = ex.q;
            update();
            const top = bestMatchRec && !bestMatchRec.row.hidden ? bestMatchRec : rowRecords.find((r) => !r.row.hidden && r.caseId);
            if (top) openSpotlight(top);
          },
        })
      ),
    ]);

    const reviewControls = select.closest(".review-controls");
    if (reviewControls) {
      const toolbarShell = el("div", { className: "zux-cases-toolbar" }, [controls, tryRow, productRow, chipRow]);
      reviewControls.before(toolbarShell, spotlight);
      // Hide redundant native dropdown visually (still synced for screen readers & tests)
      reviewControls.classList.add("zux-controls-slim");
    }

    function humanNextStep(rec) {
      if (rec.group === "existing") return "Answer from the existing guide (no doc edit needed)";
      if (rec.group === "hold") return "Ask customer for installed version & runtime logs before editing";
      if (rec.group === "historical") return "Archived external reference — verify against current TechDocs";
      if (rec.group === "correction") return "Review corrected draft note, then confirm with engineering";
      if (/priority/i.test(rec.decision || "")) return "Priority doc fix — confirm with engineering, then edit";
      return "Candidate doc edit — confirm with engineering before editing";
    }

    const groupMeta = {
      candidate: { label: "Editorial Candidate", tone: "conflict", relation: "REVIEW EDIT" },
      existing: { label: "Existing Guidance Sufficient", tone: "keep", relation: "KEEP DOC" },
      hold: { label: "More Evidence Needed", tone: "hold", relation: "HOLD / TRIAGE" },
      historical: { label: "Historical Reference", tone: "hold", relation: "ARCHIVED" },
      correction: { label: "Internal Draft Note Fix", tone: "hold", relation: "NOTE FIX" },
    };

    const rowRecords = rows.map((row, origIdx) => {
      const idLink = row.cells[0]?.querySelector("a");
      const forumLink = row.cells[0]?.querySelector("a.forum-source");
      const officialLink = row.cells[3]?.querySelector('a[href^="https://"]');
      const actionCell = row.cells[row.cells.length - 1];
      const officialHref = officialLink?.href || "";
      const previewHref = idLink?.getAttribute("href") || "";
      const forumHref = forumLink?.href || "";
      const forumSlug = forumHref.replace(/wifimac/gi, "wi-fi mac").replace(/sdcard/gi, "sd card").replace(/onscreen/gi, "on screen");
      const urlVersions = (officialHref + " " + previewHref + " " + forumSlug).replace(/\/(\d+)-(\d+)\//g, " $1.$2 $1-$2 ");
      const rawText = Array.from(row.cells, (c) => c.textContent).join(" ");
      return {
        row,
        origIdx,
        rawText,
        normText: normalize(rawText + " " + officialHref + " " + forumHref + " " + urlVersions),
        group: row.dataset.reviewGroup || "candidate",
        caseId: idLink?.textContent?.trim() || "",
        previewHref,
        forumHref,
        officialHref,
        component: row.cells[1]?.textContent?.trim() || "",
        finding: row.cells[2]?.textContent?.trim() || "",
        evidence: row.cells[4]?.textContent?.trim() || "",
        decision: actionCell?.querySelector(".current-action")?.textContent?.trim() || "",
      };
    });
    const tbody = rows[0]?.parentElement || null;
    const tableScroll = document.querySelector("#cases .table-scroll");
    const emptyState = el("div", { className: "zux-empty-state", hidden: true }, [
      el("p", { text: "No reviewed cases match your current search or filter." }),
      el("button", { type: "button", className: "zux-btn-subtle", text: "Reset all filters", onClick: () => reset.click() }),
    ]);
    if (tableScroll) tableScroll.after(emptyState);

    const browseLink = document.querySelector('#agent-progress a[href="#case-review-title"]');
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

    let activeSpotRec = null;

    function buildShareUrl(explicitCaseId) {
      const url = new URL(window.location.href);
      const qVal = query.value.trim();
      if (qVal) url.searchParams.set("q", qVal);
      else url.searchParams.delete("q");
      if (activeProduct && activeProduct !== "all") url.searchParams.set("product", activeProduct);
      else url.searchParams.delete("product");
      if (select.value && select.value !== "all") url.searchParams.set("group", select.value);
      else url.searchParams.delete("group");
      const cid = explicitCaseId || (activeSpotRec ? activeSpotRec.caseId : "");
      if (cid) url.searchParams.set("case", cid);
      else url.searchParams.delete("case");
      url.hash = "#cases";
      return url.toString();
    }

    function syncUrlParams() {
      try {
        if (window.location.hash !== "#cases" && window.location.hash !== "#case-review-title") return;
        window.history.replaceState(null, "", buildShareUrl());
      } catch {}
    }

    function closeSpotlight() {
      spotlight.hidden = true;
      activeSpotRec = null;
      rows.forEach((r) => r.classList.remove("is-spotlight-active"));
      AudioBrief.stop();
      syncUrlParams();
    }

    function openSpotlight(rec) {
      activeSpotRec = rec;
      rows.forEach((r) => r.classList.toggle("is-spotlight-active", r === rec.row));
      const visibleRecs = rowRecords.filter((r) => !r.row.hidden);
      const pos = visibleRecs.indexOf(rec);
      const gm = groupMeta[rec.group] || groupMeta.candidate;

      const plainNext = humanNextStep(rec);

      const svgNode = buildComparisonSvg({
        title: rec.caseId + " \u00b7 " + rec.component,
        badge: gm.label,
        tone: gm.tone,
        leftKicker: "EVIDENCE & FINDING",
        leftText: rec.finding + (rec.evidence ? " \u2014 " + rec.evidence : ""),
        relation: gm.relation,
        rightKicker: "RECOMMENDED NEXT STEP",
        rightText: plainNext,
        footer: "Quick-read diagram generated locally for " + rec.caseId + ".",
      });

      const listenBtn = AudioBrief.supported
        ? el("button", {
            type: "button",
            className: "zux-mini-util",
            text: "\uD83D\uDD0A Listen (15s)",
            "aria-pressed": "false",
            onClick: () => {
              const spoken =
                rec.component + ". " + gm.label + ". Finding: " + rec.finding + ". Evidence: " + rec.evidence + ". Next step: " + plainNext;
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
        text: "Copy note",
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
          copyWithFeedback(summary, copyBtn, "Copy note", "Copied note for " + rec.caseId);
        },
      });

      const draftReplyBtn = el("button", {
        type: "button",
        className: "zux-btn-subtle",
        text: "Draft reply \u2192",
        onClick: () => {
          const tpl =
            rec.group === "existing"
              ? "cited"
              : rec.group === "hold" || rec.group === "historical"
              ? "triage"
              : "escalate";
          const verMatch = (rec.officialHref || "").match(/\/(\d+-\d+)\//) || (rec.component || "").match(/\b(\d+\.\d+)\b/);
          const ver = verMatch ? verMatch[1].replace("-", ".") : "";
          const rawProd = (rec.component || "Zebra TechDocs")
            .split("\u00b7")[0]
            .replace(/\s+(?:consuming data|configuration|complete archived page|complete page|setup|scanner input plug-in)$/i, "")
            .trim();
          const cleanProduct = (ver ? rawProd.replace(new RegExp("\\s+" + ver.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "$", "i"), "") : rawProd).trim() || "Zebra TechDocs";
          const cleanEvidence = (rec.evidence || "")
            .replace(/\s*Installed versions remain unverified\.?/gi, "")
            .replace(/\s*No runtime cause is established\.?/gi, "")
            .replace(/\.+$/, "")
            .trim();
          const detailText =
            tpl === "cited"
              ? "Please follow the version-matched steps in the guide linked above." +
                (cleanEvidence ? " Key note: " + cleanEvidence + "." : "") +
                " If your device is on a different edition, share the exact installed version so we can point you to the matching page."
              : rec.group === "historical"
              ? [
                  "1. Your exact installed " + cleanProduct + " version and Android OS / LifeGuard build.",
                  "2. Whether this still reproduces on the current versioned guide linked above.",
                  "3. Your exact code snippet and observed runtime response or logcat output.",
                  "\nNote: " + rec.caseId + " is a historical external reference (excluded from formal evaluation); confirm against your current edition before making changes.",
                ].join("\n")
              : tpl === "triage"
              ? [
                  "1. Your exact installed " + cleanProduct + " version and OS / LifeGuard build.",
                  "2. The exact code snippet, configuration, or parameters you are sending.",
                  "3. The exact runtime response, logcat error, or observed device output.",
                  cleanEvidence ? "\nContext from your post: " + cleanEvidence + "." : "",
                ]
                  .filter(Boolean)
                  .join("\n")
              : [
                  (rec.group === "correction" ? "Draft action correction pending approval \u2014 " : "") +
                    (rec.finding ? rec.finding + " (" + rec.caseId + ", " + rec.component + ")." : rec.caseId + " (" + rec.component + ")."),
                  cleanEvidence ? "Evidence: " + cleanEvidence + "." : "",
                ]
                  .filter(Boolean)
                  .join("\n");
          openWorkbenchTab("composer", {
            reply: {
              template: tpl,
              product: cleanProduct,
              version: ver,
              url: rec.officialHref || "https://techdocs.zebra.com/",
              detail: detailText,
              caseId: rec.caseId,
            },
          });
        },
      });

      const prevBtn = el("button", {
        type: "button",
        className: "zux-mini-util",
        text: "\u2190 Prev",
        disabled: pos <= 0,
        onClick: () => { if (pos > 0) openSpotlight(visibleRecs[pos - 1]); },
      });
      const nextBtn = el("button", {
        type: "button",
        className: "zux-mini-util",
        text: "Next \u2192",
        disabled: pos < 0 || pos >= visibleRecs.length - 1,
        onClick: () => { if (pos >= 0 && pos < visibleRecs.length - 1) openSpotlight(visibleRecs[pos + 1]); },
      });
      const closeBtn = el("button", {
        type: "button",
        className: "zux-mini-util",
        text: "Close \u00d7",
        "aria-label": "Close Quick Read",
        onClick: closeSpotlight,
      });

      spotlight.replaceChildren(
        el("div", { className: "zux-spot-head" }, [
          el("div", { className: "zux-spot-title-wrap" }, [
            el("span", { className: "zux-wb-tag is-" + (gm.tone === "conflict" ? "edit" : gm.tone), text: gm.label }),
            el("strong", { className: "zux-spot-title", text: rec.component + " (" + rec.caseId + ")" }),
            pos >= 0 ? el("span", { className: "zux-spot-pos", text: pos + 1 + " / " + visibleRecs.length }) : null,
          ]),
          el("div", { className: "zux-util-btns" }, [prevBtn, nextBtn, closeBtn]),
        ]),
        el("div", { className: "zux-spot-grid" }, [
          el("div", { className: "zux-spot-col" }, [
            el("p", { className: "zux-wb-label", text: "1. Documentation finding" }),
            el("p", { className: "zux-spot-text", text: rec.finding }),
            el("p", { className: "zux-wb-label", text: "2. Source evidence" }),
            el("p", { className: "zux-spot-text", text: rec.evidence }),
            el("p", { className: "zux-wb-label", text: "3. Next step" }),
            el("p", { className: "zux-spot-text is-strong", text: plainNext }),
          ]),
          el("div", { className: "zux-spot-visual" }, [svgNode]),
        ]),
        el("div", { className: "zux-spot-actions" }, [
          rec.previewHref ? el("a", { className: "zux-btn-primary-sm", href: rec.previewHref, text: "Open full side-by-side view \u2192" }) : null,
          draftReplyBtn,
          rec.officialHref ? el("a", { className: "zux-btn-subtle", href: rec.officialHref, target: "_blank", rel: "noopener noreferrer", text: "Official TechDocs \u2197" }) : null,
          rec.forumHref ? el("a", { className: "zux-btn-subtle", href: rec.forumHref, target: "_blank", rel: "noopener noreferrer", text: "Forum post \u2197" }) : null,
          listenBtn,
          dlSvgBtn,
          copyBtn,
        ])
      );
      spotlight.hidden = false;
      if (document.activeElement === query) query.blur();
      syncUrlParams();
      spotlight.scrollIntoView({ block: "nearest" });
    }

    // Keyboard ergonomics: Escape closes; Left/Right steps through filtered cases when not typing in an input
    document.addEventListener("keydown", (evt) => {
      if (spotlight.hidden) return;
      const tag = document.activeElement?.tagName;
      if (evt.key === "Escape") {
        closeSpotlight();
        return;
      }
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (evt.key === "ArrowLeft" || evt.key === "ArrowRight") {
        const visibleRecs = rowRecords.filter((r) => !r.row.hidden);
        const pos = visibleRecs.indexOf(activeSpotRec);
        if (evt.key === "ArrowLeft" && pos > 0) {
          evt.preventDefault();
          openSpotlight(visibleRecs[pos - 1]);
        } else if (evt.key === "ArrowRight" && pos >= 0 && pos < visibleRecs.length - 1) {
          evt.preventDefault();
          openSpotlight(visibleRecs[pos + 1]);
        }
      }
    });

    // Only 1 clean "Quick Read" button per row (zero button clutter in the table!)
    rowRecords.forEach((rec) => {
      const actionCell = rec.row.cells[rec.row.cells.length - 1];
      if (!actionCell || !rec.caseId) return;
      actionCell.appendChild(
        el("div", { className: "zux-row-actions" }, [
          el("button", { type: "button", className: "zux-mini-read", text: "Quick Read", onClick: () => openSpotlight(rec) }),
        ])
      );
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

    let bestMatchRec = null;

    function update() {
      const terms = extractQueryTerms(query.value);
      const isLongQuestion = terms.length >= 4;
      const activeProdDef = productDefs.find((d) => d.key === activeProduct);
      const candidates = rowRecords.map((rec) => {
        const dispOk = select.value === "all" || rec.group === select.value;
        const prodOk = !activeProdDef || !activeProdDef.match || activeProdDef.match.test(rec.rawText);
        const hits = terms.length ? terms.filter((t) => rec.normText.includes(t)).length : 0;
        return { rec, dispOk, prodOk, hits };
      });

      let maxHits = 0;
      candidates.forEach((c) => {
        if (c.dispOk && c.prodOk && c.hits > maxHits) maxHits = c.hits;
      });

      let minHits = terms.length;
      if (isLongQuestion) {
        minHits = maxHits >= 3 ? Math.max(2, maxHits - 1) : 2;
      }

      if (tbody) {
        const ordered = terms.length
          ? candidates.slice().sort((a, b) => (b.hits - a.hits) || (a.rec.origIdx - b.rec.origIdx))
          : candidates.slice().sort((a, b) => a.rec.origIdx - b.rec.origIdx);
        ordered.forEach((c) => tbody.appendChild(c.rec.row));
      }

      let visible = 0;
      let topHits = -1;
      bestMatchRec = null;
      candidates.forEach((c) => {
        const queryOk = !terms.length || c.hits >= minHits;
        c.rec.row.hidden = !(c.dispOk && c.prodOk && queryOk);
        if (!c.rec.row.hidden) {
          visible++;
          if (c.rec.caseId && c.hits > topHits) {
            topHits = c.hits;
            bestMatchRec = c.rec;
          }
        }
      });

      if (tableScroll) tableScroll.hidden = visible === 0;
      emptyState.hidden = visible > 0;

      if (activeSpotRec && activeSpotRec.row.hidden) {
        spotlight.hidden = true;
        activeSpotRec = null;
        rows.forEach((r) => r.classList.remove("is-spotlight-active"));
        AudioBrief.stop();
      }
      status.textContent = visible
        ? visible + (visible === 1 ? " case shown" : " cases shown") + (isLongQuestion ? " (matched to your pasted question)" : "")
        : "No matching cases. Try a product name or reset filters.";
      syncChips();
      if (browseLink) {
        browseLink.textContent =
          visible === rows.length
            ? "browse the " + visible + " reviewed entries"
            : visible === 0
            ? "adjust your case filters (no matches)"
            : "return to your filtered list (" + visible + " of " + rows.length + ")";
      }
      syncUrlParams();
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

    // Desktop speed: Enter opens Quick Read on highest-scoring matching case; '/' focuses search
    query.addEventListener("keydown", (evt) => {
      if (evt.key === "Enter") {
        const targetRec = (bestMatchRec && !bestMatchRec.row.hidden) ? bestMatchRec : rowRecords.find((r) => !r.row.hidden && r.caseId);
        if (targetRec) {
          evt.preventDefault();
          openSpotlight(targetRec);
        }
      }
    });

    document.addEventListener("keydown", (evt) => {
      if (evt.key !== "/" || evt.ctrlKey || evt.metaKey || evt.altKey) return;
      const tag = document.activeElement?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      const casesSec = document.getElementById("cases");
      if (!casesSec || casesSec.hidden || casesSec.offsetParent === null) return;
      evt.preventDefault();
      query.focus();
      query.select();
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

    let initialCaseId = "";
    try {
      const sp = new URLSearchParams(window.location.search);
      const urlQ = sp.get("q");
      const urlGroup = sp.get("group");
      const urlProd = sp.get("product");
      initialCaseId = sp.get("case") || "";

      query.value = urlQ !== null ? urlQ : sessionStorage.getItem(queryKey) || "";
      const chosenGroup = urlGroup || sessionStorage.getItem(key);
      if (Array.from(select.options).some((option) => option.value === chosenGroup)) select.value = chosenGroup;
      const chosenProd = urlProd || sessionStorage.getItem(productKey);
      if (productDefs.some((d) => d.key === chosenProd)) activeProduct = chosenProd;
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
    if (initialCaseId) {
      const targetRec = rowRecords.find((r) => r.caseId.toLowerCase() === initialCaseId.toLowerCase());
      if (targetRec) {
        if (targetRec.row.hidden) {
          query.value = "";
          activeProduct = "all";
          select.value = "all";
          update();
        }
        openSpotlight(targetRec);
      }
    }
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
          const target = direction > 0 ? starts.find((v) => v > x + 2) : starts.reverse().find((v) => v < x - 2);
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
    if (typeof ResizeObserver !== "undefined") new ResizeObserver(refresh).observe(pane);
    refresh();
  })();

  /* =========================================================================
   * 5. Tab 1: Ultra-Clean Single Action Bar (Zero Redundant Role Card!)
   * ========================================================================= */
  (function initFindingsCleanActions() {
    const decisionBox = document.getElementById("decision");
    if (decisionBox) {
      const audioBtn = AudioBrief.supported
        ? el("button", {
            type: "button",
            className: "zux-audio-btn",
            text: "\uD83D\uDD0A Listen (20s brief)",
            "aria-pressed": "false",
            onClick: () =>
              AudioBrief.toggle(
                "tab1-brief",
                "Executive summary for Zebra TechDocs. Start with documentation consistency on StageNow Target URI and DataWedge return contracts, then pilot doc-cited support replies when existing versioned guides already answer the question. Open Document Review for the nine live quick wins, or Guided Example to test the live diagram checker and reply composer.",
                audioBtn,
                "\uD83D\uDD0A Listen (20s brief)"
              ),
          })
        : null;

      decisionBox.appendChild(
        el("div", { className: "zux-quick-actions" }, [
          el("a", { className: "zux-action-cta", href: "#live-techdocs-audit", text: "Fix 9 live TechDocs bugs \u2192" }),
          el("button", {
            type: "button",
            className: "zux-action-link",
            text: "Search a customer question \u2192",
            onClick: () => {
              if (window.location.hash !== "#cases") window.location.hash = "#cases";
              window.setTimeout(() => {
                const qInput = document.getElementById("case-query");
                if (qInput) {
                  qInput.scrollIntoView({ block: "center" });
                  qInput.focus();
                }
              }, 80);
            },
          }),
          el("button", {
            type: "button",
            className: "zux-action-link",
            text: "3-case live demo \u2192",
            onClick: () => openWorkbenchTab("tour"),
          }),
          audioBtn,
        ])
      );
    }

    // Make the two lower-fold Outcome cards directly actionable (1 quiet link each, zero extra boxes)
    const outcomeCards = document.querySelectorAll("#findings .outcome-card");
    if (outcomeCards.length >= 2) {
      outcomeCards[0].appendChild(
        el("a", { className: "zux-outcome-link", href: "#live-techdocs-audit", text: "See the 9 live template findings \u2192" })
      );
      outcomeCards[1].appendChild(
        el("button", {
          type: "button",
          className: "zux-outcome-link",
          text: "Try drafting a cited reply \u2192",
          onClick: () => openWorkbenchTab("composer"),
        })
      );
    }

    // Single clean "Copy 4-check PR template" button on #patterns (zero per-card checkbox bloat)
    const patternsDetails = document.getElementById("patterns");
    const intro = patternsDetails?.querySelector(".section-intro");
    if (intro) {
      const copyChecklistBtn = el("button", {
        type: "button",
        className: "zux-btn-subtle",
        text: "Copy 4-check PR checklist",
        onClick: () => {
          const md = [
            "## Zebra TechDocs Pre-Release Writer Checks",
            "- [ ] **1. Prose vs. Code Agreement**: Every parameter key, option label, and return type in tables agrees with runnable sample code.",
            "- [ ] **2. Inline Prerequisites**: Add a short 'Before running this code' link to same-version setup right next to copyable snippets.",
            "- [ ] **3. Explicit Version & Hardware Scope**: State doc edition, NuGet/package version, minimum patch build, and hardware limits; verify header banner matches URL.",
            "- [ ] **4. Concrete Verification Step**: Include one observable success signal (RESULT_INFO, GET_CONFIG, or on-device status screen).",
          ].join("\n");
          copyWithFeedback(md, copyChecklistBtn, "Copy 4-check PR checklist", "Copied 4-check PR checklist.");
        },
      });
      intro.after(
        el("div", { className: "zux-inline-tools" }, [
          el("button", { type: "button", className: "zux-btn-primary-sm", text: "Check a draft live \u2192", onClick: () => openWorkbenchTab("checker") }),
          copyChecklistBtn,
        ])
      );
    }

    // Outcome 2: 1-Click Copy Draft Reply buttons on the two worked support examples
    const outcome2Heading = document.getElementById("outcome2-proof-heading");
    const pair = outcome2Heading?.parentElement?.querySelector(".example-pair");
    const boxes = pair ? Array.from(pair.querySelectorAll(".example-box")) : [];
    const replyDrafts = [
      {
        label: "Copy cited reply",
        toast: "Copied EHS 2.8 cited reply.",
        text: [
          "Hi \u2014 please first confirm which Enterprise Home Screen (EHS) version is installed on the device.",
          "",
          "For EHS 2.8 in User Mode, removing a default web link is documented here:",
          "https://techdocs.zebra.com/ehs/2-8/guide/settings/#linkremoval",
          "",
          "1. Open enterprisehomescreen.xml.",
          "2. Under <applications>, find the <link ... /> entry matching the unwanted shortcut label.",
          "3. Remove only that complete <link ... /> tag and redeploy the file.",
        ].join("\n"),
      },
      {
        label: "Copy triage reply",
        toast: "Copied TC21 OEMinfo triage reply.",
        text: [
          "Hi \u2014 per the OEMinfo Consuming Data guide (https://techdocs.zebra.com/oeminfo/consume/), your posted AccessMgr snippet already grants both build_serial and wifi_mac URIs.",
          "",
          "Could you share three runtime details before we diagnose further?",
          "1. The exact helper code querying the wifi_mac ContentProvider URI.",
          "2. Whether the cursor is null, empty, or throwing a SecurityException in logcat.",
          "3. Your installed OEMinfo version and TC21 Android 10 LifeGuard build.",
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
  })();

  /* =========================================================================
   * 6. Tab 2: Lightweight 9-Finding Review (Cut 8 controls/card -> 4 clean!)
   *    1-click Reviewed toggle + On-demand Live SVG Diagram + Audio + Copy Ticket
   * ========================================================================= */
  (function initLiveAuditWorkbench() {
    const auditSection = document.getElementById("live-techdocs-audit");
    const fixList = auditSection?.querySelector(".fix-list");
    const items = fixList ? Array.from(fixList.querySelectorAll(".fix-item")) : [];
    if (!items.length) return;

    const snapshots = [
      {
        id: "fix-1-stagenow-target-uri",
        cat: "wording",
        leftLabel: "Live page rule (5.4\u20135.14)",
        leftVal: '"String containing the URI of the source file"',
        rightLabel: "Proposed direction",
        rightVal: "Clarify Target URI as remote upload destination; confirm syntax w/ eng",
        diagram: {
          title: "StageNow 5.4\u20135.14 & MX File Manager \u00b7 Upload Direction",
          badge: "Wording Conflict",
          tone: "conflict",
          leftKicker: "CURRENT RULE ON LIVE PAGE",
          leftText: 'Target URI says: "String containing the URI of the source file"',
          relation: "REVERSED",
          rightKicker: "REMOTE UPLOAD DESTINATION",
          rightText: "Proposed: String containing the remote destination URI for the upload.",
          footer: "Confirm upload URI syntax with engineering and update the shared FileMgr template.",
        },
      },
      {
        id: "fix-2-eb-feature-demo",
        cat: "wording",
        leftLabel: "Live Step 4 vs. Step 5",
        leftVal: 'Step 4: "Enable... will start" \u2192 Step 5: "Press start"',
        rightLabel: "Proposed direction",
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
          footer: "Clarify hardware vs. soft trigger wording and pin the DataWedge link on EB 3.3.",
        },
      },
      {
        id: "fix-3-eb-buttonbar-50",
        cat: "wording",
        leftLabel: "Live syntax (50 pages)",
        leftVal: "ButtonBar1.method() ... ButtonBar50.method()",
        rightLabel: "Proposed direction",
        rightVal: "Fix casing once in shared template \u2192 lowercase buttonBar1..50",
        diagram: {
          title: "Enterprise Browser Latest \u00b7 50-Page Generator Template",
          badge: "50 Live Pages",
          tone: "conflict",
          leftKicker: "GENERATED SYNTAX (50/50)",
          leftText: "ButtonBar1.method() ... ButtonBar50.method()",
          leftMono: true,
          relation: "1 TEMPLATE",
          rightKicker: "JAVASCRIPT OBJECT",
          rightText: "buttonBar1.method() ... buttonBar50.method()",
          rightMono: true,
          footer: "One template fix updates all 50 numbered ButtonBar pages together.",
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
          relation: "REVERSED",
          rightKicker: "BROADCAST RECEIVER SAMPLE",
          rightText: "com.symbol.datawedge.api.RESULT_GET_CONFIG",
          rightMono: true,
          footer: "Confirm actual runtime key with engineering once, then align shared template.",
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
          title: "DataWedge 15.0 \u00b7 Get Scanner Status Return Prose",
          badge: "Copied Prose",
          tone: "conflict",
          leftKicker: "OPENING SENTENCE",
          leftText: '"Returns a String of the name of the active DataWedge Profile"',
          relation: "WRONG TOPIC",
          rightKicker: "ACTUAL EXTRA BELOW",
          rightText: "RESULT_SCANNER_STATUS (WAITING, SCANNING, IDLE)",
          rightMono: true,
          footer: "Replace the copied active-profile sentence with scanner-status wording.",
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
          title: "DataWedge 8.0\u201315.0 \u00b7 Get DataWedge Status Type",
          badge: "Type Mismatch",
          tone: "conflict",
          leftKicker: "SPEC LINE",
          leftText: "EXTRA TYPE: Bundle",
          leftMono: true,
          relation: "CONFLICTS",
          rightKicker: "PROSE & SAMPLE",
          rightText: 'String ("enabled" / "disabled") via getStringExtra(...)',
          rightMono: true,
          footer: "Confirm runtime String extra with engineering and update EXTRA TYPE.",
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
          title: "DataWedge 8.0\u201315.0 \u00b7 Enumerate Scanners Payload",
          badge: "Type Drift",
          tone: "conflict",
          leftKicker: "RETURN PROSE",
          leftText: "string array; SCANNER_INDEX [String]; CONNECTION_STATE [String]",
          relation: "TYPE DRIFT",
          rightKicker: "JAVA SAMPLE",
          rightText: "ArrayList<Bundle>; getInt('SCANNER_INDEX'); getBoolean('...STATE')",
          rightMono: true,
          footer: "Confirm runtime container & bundle types with engineering and reconcile prose.",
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
          title: "DataWedge 15.0 \u00b7 Omitted Return Fields",
          badge: "Missing Spec",
          tone: "hold",
          leftKicker: "SPEC LIST",
          leftText: "Omits PROFILE_ENABLED and conditional SCANNER_FIRMWARE",
          relation: "OMITTED",
          rightKicker: "CODE SAMPLES",
          rightText: 'b.getBoolean("PROFILE_ENABLED") & SCANNER_FIRMWARE',
          rightMono: true,
          footer: "Confirm conditional return rules with engineering and list all fields used in samples.",
        },
      },
      {
        id: "fix-9-ehs-legacy-hygiene",
        cat: "hygiene",
        leftLabel: "Live EHS 8.0 & retired pages",
        leftVal: "Unpinned /latest link; EMDK 3.1 banner shows 2.3",
        rightLabel: "Proposed direction",
        rightVal: "Pin active cross-links; add archive banner on retired pages",
        diagram: {
          title: "Cross-Link Pinning & Retired Page Banner Hygiene",
          badge: "Hygiene",
          tone: "hold",
          leftKicker: "ACTIVE & RETIRED PAGES",
          leftText: "ehs/8-0 links to emdk/latest; retired EMDK 3.1 banner says 2.3",
          relation: "PIN & LABEL",
          rightKicker: "LOW-EFFORT RULE",
          rightText: "Pin active links; label retired search-indexed pages clearly.",
          footer: "No need to rewrite retired docs — pin active guides and banner archived ones.",
        },
      },
    ];

    const storageKey = "zebra.portal.fixReviewed.v2";
    const reviewedState = readJsonStorage(storageKey, {});
    let activeCategory = "all";

    const tracker = el("div", { className: "zux-triage-bar", "aria-label": "Quick-win review tracker" });
    const progressTitle = el("p", { className: "zux-progress-title", role: "status", "aria-live": "polite" });
    const progressBar = el("progress", { className: "zux-progress-native", max: String(items.length), value: "0", "aria-label": "Reviewed findings progress" });

    const copySummaryBtn = el("button", {
      type: "button",
      className: "zux-btn-primary-sm",
      text: "Copy summary",
      onClick: () => {
        const label = copySummaryBtn.dataset.baseLabel || "Copy summary";
        copyWithFeedback(buildActionPackMarkdown(), copySummaryBtn, label, "Copied Zebra review summary.");
      },
    });
    const downloadPackBtn = el("button", {
      type: "button",
      className: "zux-btn-subtle",
      text: "Download .md",
      onClick: () => downloadTextFile("zebra-techdocs-review-pack.md", buildActionPackMarkdown(), "text/markdown;charset=utf-8"),
    });
    const resetBtn = el("button", {
      type: "button",
      className: "zux-btn-ghost",
      text: "Reset",
      onClick: () => {
        Object.keys(reviewedState).forEach((k) => delete reviewedState[k]);
        writeJsonStorage(storageKey, reviewedState);
        renderAllCards();
      },
    });

    const catDefinitions = [
      { key: "all", label: "All (9)" },
      { key: "wording", label: "Wording & templates (3)" },
      { key: "contract", label: "DataWedge APIs (5)" },
      { key: "hygiene", label: "Links & banners (1)" },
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

    tracker.append(
      el("div", { className: "zux-triage-top" }, [
        el("div", { className: "zux-progress-wrap" }, [progressTitle, progressBar]),
        el("div", { className: "zux-export-group" }, [copySummaryBtn, downloadPackBtn, resetBtn]),
      ]),
      catRow
    );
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

    function buildActionPackMarkdown() {
      const metas = items.map(extractItemMeta);
      const checked = metas.filter((m) => Boolean(reviewedState[m.id]));
      const chosen = checked.length ? checked : metas;
      const lines = [
        "# Zebra TechDocs Review Summary",
        "",
        checked.length ? "Reviewed items: **" + checked.length + " / " + metas.length + "**" : "All **" + metas.length + "** verified live TechDocs findings:",
        "",
      ];
      chosen.forEach((m) => {
        lines.push("## " + m.num + ". " + m.title);
        if (m.primaryUrl) lines.push("- **Live URL:** " + m.primaryUrl);
        if (m.whatSays) lines.push("- " + m.whatSays);
        if (m.action) lines.push("- " + m.action);
        lines.push("");
      });
      return lines.join("\n");
    }

    function updateTrackerSummary() {
      const done = snapshots.filter((s) => Boolean(reviewedState[s.id])).length;
      progressBar.value = done;
      progressBar.setAttribute("value", String(done));
      resetBtn.hidden = done === 0;
      tracker.classList.toggle("is-complete", done === items.length);

      const label = done === 0 ? "Copy all 9" : "Copy reviewed (" + done + ")";
      copySummaryBtn.dataset.baseLabel = label;
      if (!copySummaryBtn.classList.contains("is-copied")) copySummaryBtn.textContent = label;
      updateTabBadge("fixes", done > 0 ? done + "/9" : "", done === items.length);

      progressTitle.textContent =
        done === 0
          ? "0 / " + items.length + " reviewed \u00b7 Check off items as you go"
          : done === items.length
          ? "\u2713 All " + items.length + " live findings reviewed"
          : done + " / " + items.length + " live findings reviewed";
    }

    items.forEach((item, idx) => {
      const snap = snapshots[idx];
      const meta = extractItemMeta(item, idx);
      const fixBody = item.querySelector(".fix-body");
      if (!fixBody || !snap) return;

      fixBody.prepend(
        el("div", { className: "zux-diff-strip" }, [
          el("div", { className: "zux-diff-cell is-before" }, [
            el("span", { className: "zux-diff-kicker", text: snap.leftLabel }),
            el("code", { text: snap.leftVal }),
          ]),
          el("div", { className: "zux-diff-arrow", "aria-hidden": "true", text: "\u2192" }),
          el("div", { className: "zux-diff-cell is-after" }, [
            el("span", { className: "zux-diff-kicker", text: snap.rightLabel }),
            el("span", { className: "zux-diff-val", text: snap.rightVal }),
          ]),
        ])
      );

      const diagramDrawer = el("div", { className: "zux-diagram-drawer", hidden: true });
      let diagramBuilt = false;

      const reviewBtn = el("button", {
        type: "button",
        className: "zux-triage-btn is-writer",
        "aria-pressed": "false",
        onClick: () => {
          if (reviewedState[snap.id]) delete reviewedState[snap.id];
          else reviewedState[snap.id] = true;
          writeJsonStorage(storageKey, reviewedState);
          syncCard();
          updateTrackerSummary();
        },
      });

      const checkerPresets = {
        "fix-1-stagenow-target-uri": { sampleIdx: 1 },
        "fix-3-eb-buttonbar-50": { sampleIdx: 2 },
        "fix-4-dw-getconfig": { sampleIdx: 0 },
        "fix-6-dw-status-type": {
          checker: {
            label: "DataWedge Get Status",
            prose: 'Return Values\nEXTRA NAME: "com.symbol.datawedge.api.RESULT_GET_DATAWEDGE_STATUS"\nEXTRA TYPE: Bundle\nReturns "enabled" or "disabled" as a String.',
            code: 'if (intent.hasExtra("com.symbol.datawedge.api.RESULT_GET_DATAWEDGE_STATUS")) {\n  String status = intent.getStringExtra("com.symbol.datawedge.api.RESULT_GET_DATAWEDGE_STATUS");\n}',
          },
        },
        "fix-7-dw-enumerate": {
          checker: {
            label: "DataWedge Enumerate Scanners",
            prose: 'Return Values\nEXTRA NAME: "com.symbol.datawedge.api.RESULT_ENUMERATE_SCANNERS"\nEXTRA TYPE: string array\nSCANNER_INDEX [String], CONNECTION_STATE [String]',
            code: 'ArrayList<Bundle> list = intent.getParcelableArrayListExtra("com.symbol.datawedge.api.RESULT_ENUMERATE_SCANNERS");\nint idx = b.getInt("SCANNER_INDEX");\nboolean conn = b.getBoolean("CONNECTION_STATE");',
          },
        },
        "fix-9-ehs-legacy-hygiene": {
          checker: {
            label: "EHS 8.0 Unpinned Link",
            prose: "EHS 8.0 Enterprise Home Screen guide links to https://techdocs.zebra.com/emdk-for-android/latest/guide/about/ instead of a pinned version.",
            code: "// Active guides should link to a version-pinned TechDocs URL rather than /latest/.",
          },
        },
      };
      const checkerPayload = checkerPresets[snap.id] || null;

      const diagramBtn = el("button", {
        type: "button",
        className: "zux-mini-util",
        text: "Diagram",
        "aria-expanded": "false",
        onClick: () => {
          if (!diagramBuilt) {
            const svgNode = buildComparisonSvg(snap.diagram);
            const headBtns = [
              checkerPayload
                ? el("button", {
                    type: "button",
                    className: "zux-mini-util",
                    text: "Test in Doc Checker \u2192",
                    onClick: () => openWorkbenchTab("checker", checkerPayload),
                  })
                : null,
              el("button", {
                type: "button",
                className: "zux-mini-copy",
                text: "Download SVG",
                onClick: () => downloadTextFile(snap.id + "-diagram.svg", serializeSvg(svgNode), "image/svg+xml;charset=utf-8"),
              }),
            ];
            diagramDrawer.append(
              el("div", { className: "zux-diagram-head" }, [
                el("span", { className: "zux-wb-label", text: "Live generated diagram" }),
                el("div", { className: "zux-util-btns" }, headBtns),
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
            onClick: () =>
              AudioBrief.toggle(
                snap.id,
                "Finding " + meta.num + ": " + meta.title + ". " + meta.whatSays + " " + meta.action,
                listenBtn,
                "\uD83D\uDD0A Listen"
              ),
          })
        : null;

      const copyTicketBtn = el("button", {
        type: "button",
        className: "zux-mini-copy",
        text: "Copy ticket",
        onClick: () => {
          const isProposed = /^Proposed/i.test(snap.rightLabel || "");
          const observedLine = isProposed
            ? "Observed (" + snap.leftLabel + "): " + snap.leftVal
            : "Observed conflict: [" + snap.leftLabel + "] " + snap.leftVal + " vs. [" + snap.rightLabel + "] " + snap.rightVal;
          const ticket = [
            "[TechDocs Review] " + meta.title,
            meta.primaryUrl ? "Live Page: " + meta.primaryUrl : "",
            observedLine,
            meta.action,
          ]
            .filter(Boolean)
            .join("\n");
          copyWithFeedback(ticket, copyTicketBtn, "Copy ticket", "Copied ticket for Finding " + meta.num + ".");
        },
      });

      fixBody.append(
        diagramDrawer,
        el("div", { className: "zux-card-toolbar" }, [
          reviewBtn,
          el("div", { className: "zux-util-btns" }, [diagramBtn, listenBtn, copyTicketBtn]),
        ])
      );

      function syncCard() {
        const done = Boolean(reviewedState[snap.id]);
        item.dataset.triageStatus = done ? "writer" : "";
        reviewBtn.classList.toggle("is-selected", done);
        reviewBtn.setAttribute("aria-pressed", String(done));
        reviewBtn.textContent = done ? "\u2713 Reviewed" : "Mark reviewed";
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
   * 7. Broad, Honest Local Identifier & Link Audit Engine
   * ========================================================================= */
  function analyzeDocSnippet(proseText, codeText) {
    const prose = String(proseText || "").trim();
    const code = String(codeText || "").trim();
    const combined = prose + "\n" + code;

    const extractIdentifiers = (str) => {
      const set = new Set();
      const re = /(?:com\.symbol\.[A-Za-z0-9_.]*[A-Za-z0-9_]|[A-Z][A-Z0-9]*(?:_[A-Z0-9]+){1,}|\b[A-Za-z][a-z]+[A-Z][A-Za-z0-9]*\b)/g;
      const ignore = new Set([
        "DataWedge", "StageNow", "JavaScript", "ArrayList", "BroadcastReceiver", "ContentProvider",
        "FileMgr", "LifeGuard", "TechDocs", "Android", "hasExtra", "getBundleExtra", "getStringExtra",
        "getInt", "getBoolean", "getString", "getParcelableArrayListExtra", "getSerializableExtra",
        "sendBroadcast", "putExtra", "onReceive", "getAction", "getIntent", "setAction",
      ]);
      let m;
      while ((m = re.exec(str)) !== null) {
        if (m[0].length >= 5 && !ignore.has(m[0])) set.add(m[0]);
      }
      return Array.from(set);
    };

    const tailOf = (key) => key.split(".").pop();
    const tailTokens = (key) => tailOf(key).split("_").filter(Boolean).sort().join("_");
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
      const pkTail = tailOf(pk);
      const qualifiedMatch = codeIds.find((ck) => ck !== pk && tailOf(ck) === pkTail);
      if (qualifiedMatch) {
        matched.push(pk);
        matchedCodeSet.add(qualifiedMatch);
        return;
      }
      const caseMatch = codeIds.find((ck) => ck.toLowerCase() === pk.toLowerCase() && ck !== pk);
      if (caseMatch) {
        mismatches.push({ proseKey: pk, codeKey: caseMatch, reason: "CASE DIFF" });
        matchedCodeSet.add(caseMatch);
        return;
      }
      if (pk.includes("_")) {
        const norm = tailTokens(pk);
        const swapped = codeIds.find((ck) => ck.includes("_") && tailOf(ck) !== pkTail && tailTokens(ck) === norm);
        if (swapped) {
          mismatches.push({ proseKey: pk, codeKey: swapped, reason: "REVERSED" });
          matchedCodeSet.add(swapped);
        }
      }
    });

    const mismatchedProse = new Set(mismatches.map((m) => m.proseKey));
    const proseOnly = proseIds.filter((k) => !matched.includes(k) && !mismatchedProse.has(k));
    const codeOnly = codeIds.filter((k) => !matchedCodeSet.has(k));
    const checks = [];

    if (mismatches.length) {
      checks.push({
        status: "flag",
        check: "Check 1 \u00b7 Prose vs. Code",
        title: mismatches.length + " mismatched key or casing pair(s)",
        detail: mismatches.map((m) => '"' + m.proseKey + '" vs. "' + m.codeKey + '" (' + m.reason.toLowerCase() + "). Confirm runtime value with engineering.").join(" "),
      });
    } else if (proseOnly.length && code) {
      checks.push({
        status: "warn",
        check: "Check 1 \u00b7 Prose vs. Code",
        title: proseOnly.length + " prose identifier(s) absent from code",
        detail: "Prose-only: " + proseOnly.slice(0, 4).map((k) => '"' + k + '"').join(", ") + ".",
      });
    } else {
      checks.push({
        status: "pass",
        check: "Check 1 \u00b7 Prose vs. Code",
        title: prose && code ? "No key or casing conflicts (" + matched.length + " matched)" : "Paste both prose and code to compare",
        detail: prose && code ? "Compared " + proseIds.length + " prose vs. " + codeIds.length + " code identifiers." : "Add both sides for automated mapping.",
      });
    }

    const hasUploadTarget = /\btarget\s*uri\b/i.test(prose) && /\bupload|remote\s+(?:server|system|destination)/i.test(prose);
    const callsItSource = /\b(?:uri\s+of\s+the\s+source\s+file|source\s+file\s+uri)\b/i.test(prose);
    const hasBundleSpec = /EXTRA\s+TYPE\s*:\s*Bundle/i.test(prose) && /getStringExtra\s*\(/i.test(code);
    const hasStringArraySpec = /string\s+array/i.test(prose) && /ArrayList\s*<\s*Bundle\s*>/i.test(code);
    if (hasUploadTarget && callsItSource) {
      checks.push({ status: "flag", check: "Check 2 \u00b7 Direction & Types", title: "Target URI upload direction contradiction", detail: "Describes remote upload destination but rule calls it 'source file'." });
    } else if (hasBundleSpec || hasStringArraySpec) {
      checks.push({ status: "flag", check: "Check 2 \u00b7 Direction & Types", title: "Return type in prose disagrees with code", detail: hasBundleSpec ? 'EXTRA TYPE: Bundle vs. getStringExtra(...).' : 'string array vs. ArrayList<Bundle>.' });
    } else {
      checks.push({ status: "pass", check: "Check 2 \u00b7 Direction & Types", title: "No direction or Bundle/String type conflict flagged", detail: "Checked upload wording and Bundle/String/ArrayList pairs." });
    }

    const latestLinks = combined.match(/https?:\/\/techdocs\.zebra\.com\/[a-z0-9-]+\/latest\/[^\s)"'<]*/gi) || [];
    const httpLinks = combined.match(/http:\/\/techdocs\.zebra\.com\/[^\s)"'<]*/gi) || [];
    if (latestLinks.length || httpLinks.length) {
      checks.push({
        status: "flag",
        check: "Check 3 \u00b7 Links & Scope",
        title: (latestLinks.length ? latestLinks.length + " unpinned /latest/ link(s)" : "") + (latestLinks.length && httpLinks.length ? " \u00b7 " : "") + (httpLinks.length ? httpLinks.length + " http:// link(s)" : ""),
        detail: "Pin TechDocs links to an explicit HTTPS edition (e.g., /15-0/).",
      });
    } else {
      checks.push({ status: "pass", check: "Check 3 \u00b7 Links & Scope", title: "No unpinned /latest/ or http:// links detected", detail: "Confirm version banners match the URL." });
    }

    const dispatches = /\b(?:sendBroadcast|FileAction|SET_CONFIG|NOTIFY|IMPORT_CONFIG|SUSPEND_PLUGIN)\b/.test(combined);
    const verifies = /\b(?:SEND_RESULT|RESULT_INFO|COMMAND_IDENTIFIER|GET_CONFIG|SCANNER_STATUS|onReceive|verify|confirm|status\s+screen)\b/i.test(combined);
    if (dispatches && !verifies) {
      checks.push({ status: "warn", check: "Check 4 \u00b7 Verification Signal", title: "Action shown without a verification step", detail: "Add one observable check (RESULT_INFO, GET_CONFIG, or on-device state)." });
    } else {
      checks.push({ status: "pass", check: "Check 4 \u00b7 Verification Signal", title: dispatches ? "Verification signal referenced" : "No unverified command dispatch flagged", detail: "Keep 'command sent' distinct from 'change applied'." });
    }

    return { matched, mismatches, proseOnly, codeOnly, checks };
  }

  /* =========================================================================
   * 8. Tab 4: Flat 3-Tab Workspace (1-Screen Live Demo | Doc Checker | Composer)
   * ========================================================================= */
  (function initGuidedWorkbench() {
    const agentSection = document.getElementById("agent-progress");
    const legacyBox = agentSection?.querySelector(".bottom-line-box");
    if (!legacyBox) return;

    const eyebrowEl = agentSection.querySelector(".eyebrow-tag");
    const h2El = agentSection.querySelector("h2");
    const introEl = agentSection.querySelector(".section-intro");
    if (eyebrowEl) eyebrowEl.textContent = "INTERACTIVE LIVE DEMO \u00b7 NO INSTALL OR AI KEY REQUIRED";
    if (h2El) h2El.textContent = "See how TechDocs review works \u2014 3 real cases, live checker & v0.65.0 extension";
    if (introEl) {
      introEl.textContent = "Inspect all three review outcomes side by side on one screen, test your own TechDocs draft in the live diagram checker, or get the optional Chrome & Firefox extension below.";
    }

    const scenarios = [
      {
        id: "stagenow-upload",
        tabLabel: "Case 1 \u00b7 Doc Conflict \u2192 Fix",
        outcomeTag: "Outcome 1 \u00b7 Candidate Doc Edit",
        outcomeTone: "is-edit",
        patternTag: "Pattern: Reversed Field Direction",
        step2Heading: "TechDocs Proof (Before \u2192 After)",
        product: "StageNow 5.4\u20135.14 \u00b7 File Manager (Target URI)",
        question: "A developer wants to upload a log file from a Zebra device to a computer and asks how to set Target URI.",
        trapNote: "The forum reply shows download syntax and explicitly notes upload was not tested.",
        forumUrl: "https://developer.zebra.com/content/using-stagenow-filemgr-copytransfer-device-computer",
        docsUrl: "https://techdocs.zebra.com/stagenow/5-14/csp/file/#target-uri",
        previewUrl: "/document-reader/stagenow-filemgr54/index.html#target-uri",
        checkerSampleIdx: 1,
        evidenceModeA: {
          label: "Live TechDocs (5.4 & 5.14)",
          quoteLabel: "Current TechDocs (conflict):",
          quoteBefore: "Used to copy from the device to a remote server. Input rule: ",
          highlight: '"String containing the URI of the source file"',
          highlightTone: "is-conflict",
          explanation: "Opening sentence describes uploading to a remote server, but the rule calls Target URI the source file.",
        },
        evidenceModeB: {
          label: "Proposed Clarification",
          quoteLabel: "Proposed fix (approval pending):",
          quoteBefore: "Input rule: ",
          highlight: '"String containing the remote destination URI for the upload."',
          highlightTone: "is-fix",
          explanation: "Direction matches Source Path and File Spec; upload syntax remains marked for engineering verification.",
        },
        verdictTitle: "Fix the shared FileMgr guide template",
        verdictSummary: "Ask engineering to validate one complete upload example, then update the shared FileMgr template.",
        preventionRule: "Run a direction check whenever a parameter describes source vs. target across upload and download modes.",
        draftLabel: "Writer & Engineering Ticket",
        draftText: [
          "[TechDocs Candidate Edit] StageNow File Manager \u2014 Target URI (5.4 / 5.14 / MX FileMgr)",
          "Live URL: https://techdocs.zebra.com/stagenow/5-14/csp/file/#target-uri",
          "Observed: Target URI describes a remote upload destination, but input rule says 'URI of the source file'.",
          "Action: Clarify destination wording and validate one complete upload example with engineering.",
        ].join("\n"),
      },
      {
        id: "ehs-link-removal",
        tabLabel: "Case 2 \u00b7 Already in Docs \u2192 Cite",
        outcomeTag: "Outcome 2 \u00b7 Cited Reply (Zero Edit)",
        outcomeTone: "is-keep",
        patternTag: "Pattern: Solvable From Guide",
        step2Heading: "Verified Live TechDocs (No Edit)",
        product: "Enterprise Home Screen 2.8 (#linkremoval)",
        question: "How can the default Zebra web link icon be removed from Enterprise Home Screen User Mode?",
        trapNote: "A forum post does not mean docs are broken \u2014 check the matching versioned guide first.",
        forumUrl: "https://developer.zebra.com/thread/32937",
        docsUrl: "https://techdocs.zebra.com/ehs/2-8/guide/settings/#linkremoval",
        previewUrl: "/document-reader/ehs28-revised.html#linkremoval",
        evidenceModeA: {
          label: "Existing Guide (EHS 2.8)",
          quoteLabel: "Verified live section:",
          quoteBefore: "Under <applications> in enterprisehomescreen.xml, ",
          highlight: "remove the matching <link ... /> entry and redeploy",
          highlightTone: "is-fix",
          explanation: "Answer already exists cleanly. Cite EHS 2.8 conditionally and confirm the customer's installed edition.",
        },
        evidenceModeB: {
          label: "Why No Doc Edit",
          quoteLabel: "Editorial guardrail:",
          quoteBefore: "Link removal is already clear. ",
          highlight: "Keep TechDocs unchanged \u2014 send the cited #linkremoval link.",
          highlightTone: "is-fix",
          explanation: "Saves writer time by routing solvable questions to cited support replies.",
        },
        verdictTitle: "Leave TechDocs unchanged \u2014 send cited reply",
        verdictSummary: "EHS 2.8 already answers the question cleanly. Confirm the customer's installed version and send the draft below.",
        preventionRule: "Always pin the versioned anchor URL (avoid /latest/) and verify installed version before proposing a doc edit.",
        draftLabel: "Doc-Cited Support Reply",
        draftText: [
          "Hi \u2014 please confirm your installed Enterprise Home Screen (EHS) version first.",
          "",
          "For EHS 2.8 in User Mode, see: https://techdocs.zebra.com/ehs/2-8/guide/settings/#linkremoval",
          "1. Open enterprisehomescreen.xml.",
          "2. Under <applications>, remove only the unwanted <link ... /> tag and redeploy.",
        ].join("\n"),
      },
      {
        id: "oeminfo-wifi-mac",
        tabLabel: "Case 3 \u00b7 Missing Facts \u2192 Hold",
        outcomeTag: "Outcome 2 \u00b7 Hold Edit & Triage",
        outcomeTone: "is-hold",
        patternTag: "Pattern: Incomplete Runtime Context",
        step2Heading: "Evidence Boundary (Confirmed vs. Missing)",
        product: "OEMinfo \u00b7 TC21 Android 10 (Wi-Fi MAC)",
        question: "On TC21 Android 10, serial retrieval works but Wi-Fi MAC returns no value even though AccessMgr grants both URIs.",
        trapNote: "The post omits the query helper code, cursor error/null status, and installed LifeGuard build.",
        forumUrl: "https://developer.zebra.com/content/tc21-android-10-oeminfo-can-return-serialbuild-cant-wifimac",
        docsUrl: "https://techdocs.zebra.com/oeminfo/consume/",
        previewUrl: "/#doc=oeminfo-complete",
        evidenceModeA: {
          label: "Confirmed vs. Missing",
          quoteLabel: "Evidence boundary:",
          quoteBefore: "AccessMgr grants both build_serial and wifi_mac URIs, but ",
          highlight: "query helper code, cursor outcome, and LifeGuard build are missing",
          highlightTone: "is-conflict",
          explanation: "Do not guess a doc defect or Android 10 workaround without runtime query evidence.",
        },
        evidenceModeB: {
          label: "3-Question Triage",
          quoteLabel: "Exact facts to request:",
          quoteBefore: "Ask for: ",
          highlight: "(1) wifi_mac query helper, (2) cursor status/logcat, (3) OEMinfo & LifeGuard build",
          highlightTone: "is-fix",
          explanation: "Gives the developer a crisp next step without speculative doc edits.",
        },
        verdictTitle: "Hold doc edit \u2014 request 3 missing runtime facts",
        verdictSummary: "Confirms what the developer already configured correctly and asks for the 3 facts needed to diagnose.",
        preventionRule: "Never publish speculative doc workarounds when runtime code, error logs, or OS build versions are missing.",
        draftLabel: "Targeted Triage Reply",
        draftText: [
          "Hi \u2014 your posted AccessMgr profiles already grant both build_serial and wifi_mac URIs (https://techdocs.zebra.com/oeminfo/consume/).",
          "",
          "Could you share:",
          "1. The helper code querying the wifi_mac ContentProvider URI.",
          "2. Whether the cursor is null, empty, or throwing a SecurityException in logcat.",
          "3. Your TC21 Android 10 LifeGuard update and installed OEMinfo version.",
        ].join("\n"),
      },
    ];

    const exploredKey = "zebra.portal.guidedExplored.v1";
    const explored = readJsonStorage(exploredKey, {});
    let activeWbTab = "tour";
    let activeScenarioIdx = 0;

    const workbench = el("div", { id: "guided-workbench", className: "zux-workbench" });
    const topTabs = el("div", { className: "zux-wb-top-tabs", role: "tablist", "aria-label": "Interactive workspace" });
    const tourPane = el("div", { className: "zux-mode-pane" });
    const checkerPane = el("div", { className: "zux-mode-pane", hidden: true });
    const composerPane = el("div", { className: "zux-mode-pane", hidden: true });

    // --- Pane 1: 1-Screen 3-Case Live Demo ---
    const exploredBadge = el("span", { className: "zux-wb-progress", role: "status", "aria-live": "polite" });
    const scenarioTabs = el("div", { className: "zux-wb-scenarios", role: "tablist", "aria-label": "Choose a demo case" });
    const stage = el("div", { className: "zux-wb-stage" });
    const celebration = el("div", { className: "zux-wb-complete", hidden: true });
    tourPane.append(
      el("div", { className: "zux-wb-header" }, [
        el("h3", { className: "zux-wb-title", text: "One-screen walkthrough: Question \u2192 TechDocs proof \u2192 Action & prevention" }),
        exploredBadge,
      ]),
      scenarioTabs,
      stage,
      celebration
    );

    // --- Pane 2: Doc Checker + Live SVG Contract Map ---
    const checkerSamples = [
      {
        label: "DataWedge Get Config",
        prose: 'Return Values\nEXTRA NAME: "com.symbol.datawedge.api.GET_CONFIG_RESULT"\nEXTRA TYPE: Bundle\nSee https://techdocs.zebra.com/datawedge/latest/guide/api/resultinfo/',
        code: 'if (intent.hasExtra("com.symbol.datawedge.api.RESULT_GET_CONFIG")) {\n  Bundle result = intent.getBundleExtra("com.symbol.datawedge.api.RESULT_GET_CONFIG");\n}',
      },
      {
        label: "StageNow Target URI",
        prose: 'Target URI\nUsed to copy from the device to a remote server.\nFileAction: Upload File(s)\nParm value input rules: String containing the URI of the source file\nRequires: MX 10.1+',
        code: '<parm name="FileAction" value="2"/>\n<parm name="TargetURI" value="ftps://user:pass@192.168.0.100/uploads/"/>',
      },
      {
        label: "ButtonBar Casing",
        prose: "Enterprise Browser Latest Syntax:\nButtonBar1.show();\nButtonBar1.hide();",
        code: "buttonBar1.show();\nbuttonBar1.hide();",
      },
      {
        label: "Clean Page",
        prose: 'DataWedge 15.0 Get Active Profile\nEXTRA NAME: "com.symbol.datawedge.api.RESULT_GET_ACTIVE_PROFILE"\nEXTRA TYPE: String\nVerify the broadcast in onReceive() and confirm the returned profile.',
        code: 'public void onReceive(Context c, Intent intent) {\n  if (intent.hasExtra("com.symbol.datawedge.api.RESULT_GET_ACTIVE_PROFILE")) {\n    String activeProfile = intent.getStringExtra("com.symbol.datawedge.api.RESULT_GET_ACTIVE_PROFILE");\n  }\n}',
      },
    ];

    const proseArea = el("textarea", { id: "zux-checker-prose", className: "zux-textarea", rows: "3", placeholder: "Paste TechDocs specification text..." });
    const codeArea = el("textarea", { id: "zux-checker-code", className: "zux-textarea zux-textarea-code", rows: "3", placeholder: "Paste paired Java / XML / JS sample..." });
    const checkerResults = el("div", { className: "zux-checker-results", role: "region", "aria-live": "polite" });

    function renderCheckerResults() {
      const hasInput = Boolean(proseArea.value.trim() || codeArea.value.trim());
      const analysis = analyzeDocSnippet(proseArea.value, codeArea.value);
      const flags = analysis.checks.filter((r) => r.status === "flag").length;
      const warns = analysis.checks.filter((r) => r.status === "warn").length;
      const liveSvg = buildContractMapSvg(analysis);

      if (!hasInput) {
        const emptyBanner = el("div", { className: "zux-check-summary has-warns" }, [
          el("strong", { text: "Ready \u2014 paste TechDocs prose and/or sample code above (or pick a sample) to run the 4 checks." }),
        ]);
        checkerResults.replaceChildren(emptyBanner, el("div", { className: "zux-diagram-drawer" }, [liveSvg]));
        return;
      }

      const spokenSummary =
        flags > 0
          ? "Local check flagged " + flags + " potential conflict. " + analysis.checks.filter((c) => c.status === "flag").map((c) => c.title).join(". ")
          : warns > 0
          ? "Zero conflicts flagged, with " + warns + " advisory check."
          : "No pattern flags triggered in these four checks. Human and engineering review is still required.";

      const listenCheckBtn = AudioBrief.supported
        ? el("button", { type: "button", className: "zux-mini-util", text: "\uD83D\uDD0A Listen", "aria-pressed": "false", onClick: () => AudioBrief.toggle("checker-summary", spokenSummary, listenCheckBtn, "\uD83D\uDD0A Listen") })
        : null;
      const dlSvgBtn = el("button", { type: "button", className: "zux-mini-copy", text: "Download SVG", onClick: () => downloadTextFile("techdocs-contract-map.svg", serializeSvg(liveSvg), "image/svg+xml;charset=utf-8") });
      const copyRepBtn = el("button", {
        type: "button",
        className: "zux-mini-copy",
        text: "Copy report",
        onClick: () => {
          const report = [
            "## Zebra TechDocs Local Pattern Check",
            ...analysis.checks.map((r) => "- [" + r.status.toUpperCase() + "] " + r.check + ": " + r.title + " \u2014 " + r.detail),
            "(Deterministic browser pattern check; human & engineering review still required.)",
          ].join("\n");
          copyWithFeedback(report, copyRepBtn, "Copy report", "Copied check report.");
        },
      });

      const summaryBanner = el(
        "div",
        { className: "zux-check-summary " + (flags > 0 ? "has-flags" : warns > 0 ? "has-warns" : "is-clean") },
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
            el("span", { className: "zux-status-dot is-" + r.status, text: r.status === "flag" ? "FLAG" : r.status === "warn" ? "CHECK" : "CLEAR" }),
            el("strong", { text: r.check + " \u2014 " + r.title }),
          ]),
          el("p", { text: r.detail }),
        ])
      );

      checkerResults.replaceChildren(summaryBanner, el("div", { className: "zux-diagram-drawer" }, [liveSvg]), ...cards);
    }

    proseArea.addEventListener("input", renderCheckerResults);
    codeArea.addEventListener("input", renderCheckerResults);

    checkerPane.append(
      el("div", { className: "zux-chip-row", role: "group", "aria-label": "Samples" }, [
        el("span", { className: "zux-filter-eyebrow", text: "Samples" }),
        ...checkerSamples.map((s) =>
          el("button", {
            type: "button",
            className: "zux-chip",
            text: s.label,
            onClick: () => { proseArea.value = s.prose; codeArea.value = s.code; renderCheckerResults(); },
          })
        ),
        el("button", { type: "button", className: "zux-btn-ghost", text: "Clear", onClick: () => { proseArea.value = ""; codeArea.value = ""; renderCheckerResults(); proseArea.focus(); } }),
      ]),
      el("div", { className: "zux-checker-grid" }, [
        el("div", { className: "zux-field" }, [el("label", { for: "zux-checker-prose", className: "zux-wb-label", text: "Specification / Parameter Prose" }), proseArea]),
        el("div", { className: "zux-field" }, [el("label", { for: "zux-checker-code", className: "zux-wb-label", text: "Paired Sample Code" }), codeArea]),
      ]),
      checkerResults
    );
    proseArea.value = checkerSamples[0].prose;
    codeArea.value = checkerSamples[0].code;
    renderCheckerResults();

    // --- Pane 3: Guardrailed Support Reply Composer ---
    const composerPresets = [
      { label: "EHS 2.8 Cited Reply", template: "cited", product: "Enterprise Home Screen", version: "2.8", url: "https://techdocs.zebra.com/ehs/2-8/guide/settings/#linkremoval", detail: "Locate the unwanted <link ... /> entry under <applications> in enterprisehomescreen.xml, remove only that tag, and redeploy." },
      { label: "TC21 OEMinfo Triage", template: "triage", product: "OEMinfo", version: "Android 10 (build unreported)", url: "https://techdocs.zebra.com/oeminfo/consume/", detail: "1. Exact wifi_mac query helper code\n2. Returned cursor status or logcat SecurityException\n3. Installed OEMinfo and LifeGuard update build" },
      { label: "StageNow Ticket", template: "escalate", product: "StageNow File Manager", version: "5.14", url: "https://techdocs.zebra.com/stagenow/5-14/csp/file/#target-uri", detail: "Target URI describes a remote upload destination, but its input rule says 'URI of the source file'." },
    ];

    const compTemplate = el("select", { id: "zux-comp-type", className: "zux-input" }, [
      el("option", { value: "cited", text: "Outcome 2A \u00b7 Answer already in TechDocs (Cited Reply)" }),
      el("option", { value: "triage", text: "Outcome 2B \u00b7 Missing runtime facts (Triage)" }),
      el("option", { value: "escalate", text: "Outcome 1 \u00b7 Doc conflict (Writer / Eng Ticket)" }),
    ]);
    const compProduct = el("input", { id: "zux-comp-product", type: "text", className: "zux-input", placeholder: "e.g. DataWedge, StageNow, EHS" });
    const compVersion = el("input", { id: "zux-comp-version", type: "text", className: "zux-input", placeholder: "e.g. 15.0, 2.8, or leave blank" });
    const compUrl = el("input", { id: "zux-comp-url", type: "url", className: "zux-input", placeholder: "https://techdocs.zebra.com/..." });
    const compDetail = el("textarea", { id: "zux-comp-detail", className: "zux-textarea", rows: "4", placeholder: "Verified step, missing facts, or observed conflict..." });
    const compGuardrails = el("div", { className: "zux-guardrail-row" });
    const compPreview = el("pre", { className: "zux-draft-pre" });
    const compCopyBtn = el("button", { type: "button", className: "zux-btn-primary-sm", text: "Copy draft", onClick: () => copyWithFeedback(compPreview.textContent, compCopyBtn, "Copy draft", "Copied guardrailed draft.") });

    function buildComposedDraft() {
      const mode = compTemplate.value;
      const prod = compProduct.value.trim() || "[Zebra Product]";
      const ver = compVersion.value.trim();
      const prodHasVer = Boolean(ver) && new RegExp("\\b" + ver.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\\b", "i").test(prod);
      const prodWithVer = ver && !prodHasVer ? prod + " " + ver : prod;
      const url = compUrl.value.trim() || "https://techdocs.zebra.com/...";
      const detail = compDetail.value.trim() || "[Add verified step or missing fact]";
      compPreview.textContent =
        mode === "cited"
          ? [
              "Hi \u2014 " + (ver ? "please confirm your device is running " + prodWithVer + "." : "please confirm which " + prod + " version is installed."),
              "",
              "Official guide: " + url,
              "",
              detail,
            ].join("\n")
          : mode === "triage"
          ? [
              "Hi \u2014 referencing " + prod + (ver && !prodHasVer ? " (" + ver + ")" : "") + " (" + url + "), could you share these runtime details so we don't guess?",
              "",
              detail,
            ].join("\n")
          : [
              "[TechDocs Candidate Review] " + prodWithVer,
              "Live TechDocs URL: " + url,
              "Observed Issue: " + detail,
              "Next Step: Confirm actual behavior with engineering before editing.",
            ].join("\n");

      const isTechDocs = /^https:\/\/techdocs\.zebra\.com\//.test(url);
      const hasLatest = /\/latest\//.test(url);
      const isPinned = isTechDocs && !hasLatest;
      const urlGuardLabel = isPinned
        ? "Version-pinned URL"
        : hasLatest
        ? "Pin URL (avoid /latest/)"
        : "Use a versioned techdocs.zebra.com URL";
      compGuardrails.replaceChildren(
        ...[
          { ok: Boolean(ver), label: ver ? "Edition named (" + ver + ")" : "Asks version conditionally" },
          { ok: isPinned, label: urlGuardLabel },
          { ok: compDetail.value.trim().length >= 12, label: "Specific evidence included" },
        ].map((c) => el("span", { className: "zux-guard-pill " + (c.ok ? "is-ok" : "is-warn"), text: (c.ok ? "\u2713 " : "! ") + c.label }))
      );
    }

    [compTemplate, compProduct, compVersion, compUrl, compDetail].forEach((c) => {
      c.addEventListener("input", buildComposedDraft);
      c.addEventListener("change", buildComposedDraft);
    });

    composerPane.append(
      el("div", { className: "zux-chip-row", role: "group", "aria-label": "Presets" }, [
        el("span", { className: "zux-filter-eyebrow", text: "Presets" }),
        ...composerPresets.map((p) =>
          el("button", {
            type: "button",
            className: "zux-chip",
            text: p.label,
            onClick: () => { compTemplate.value = p.template; compProduct.value = p.product; compVersion.value = p.version; compUrl.value = p.url; compDetail.value = p.detail; buildComposedDraft(); },
          })
        ),
      ]),
      el("div", { className: "zux-form-grid" }, [
        el("div", { className: "zux-field" }, [el("label", { for: "zux-comp-type", className: "zux-wb-label", text: "Reply / Ticket Type" }), compTemplate]),
        el("div", { className: "zux-field" }, [el("label", { for: "zux-comp-product", className: "zux-wb-label", text: "Zebra Product" }), compProduct]),
        el("div", { className: "zux-field" }, [el("label", { for: "zux-comp-version", className: "zux-wb-label", text: "Installed Version" }), compVersion]),
        el("div", { className: "zux-field" }, [el("label", { for: "zux-comp-url", className: "zux-wb-label", text: "Version-Pinned TechDocs URL" }), compUrl]),
      ]),
      el("div", { className: "zux-field" }, [el("label", { for: "zux-comp-detail", className: "zux-wb-label", text: "Key Verified Step, Missing Facts, or Conflict" }), compDetail]),
      compGuardrails,
      el("div", { className: "zux-draft-card" }, [
        el("div", { className: "zux-draft-head" }, [el("span", { className: "zux-wb-label", text: "Live Guardrailed Draft" }), compCopyBtn]),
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
    const extBanner = el("div", { className: "zux-ext-banner" }, [
      el("div", { className: "zux-ext-copy" }, [
        el("strong", { text: "Zebra TechDocs Assistant v0.65.0 (Chrome & Firefox)" }),
        el("p", { text: "Optional browser extension with an 8-rule zero-key Quick Guide Check, 6 verified sample cases, interactive 3D Knowledge Map, and side-by-side wording diffs." }),
      ]),
      el("a", {
        className: "zux-btn-primary-sm",
        href: "https://1235357.github.io/zebra-public-site-archive/extension.html",
        target: "_blank",
        rel: "noopener noreferrer",
        text: "Get v0.65.0 Extension \u2197",
      }),
    ]);
    const staticDetails = el("details", { className: "research-detail zux-fallback-details" }, [
      el("summary", { text: "Read the text-only StageNow walkthrough & pilot readiness notes" }),
    ]);
    legacyBox.before(workbench);
    legacyBox.before(extBanner);
    legacyBox.before(staticDetails);
    staticDetails.appendChild(legacyBox);

    function markExplored(id) {
      if (!explored[id]) {
        explored[id] = true;
        writeJsonStorage(exploredKey, explored);
      }
    }

    function renderTopTabs() {
      const defs = [
        { key: "tour", label: "1 \u00b7 3-Case Live Demo" },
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
            onClick: () => { activeWbTab = d.key; renderTopTabs(); },
          })
        )
      );
      tourPane.hidden = activeWbTab !== "tour";
      checkerPane.hidden = activeWbTab !== "checker";
      composerPane.hidden = activeWbTab !== "composer";
    }

    window.addEventListener("zebra:open-wb", (evt) => {
      const detail = evt.detail || {};
      const t = detail.tab;
      if (t === "tour" || t === "checker" || t === "composer") {
        activeWbTab = t;
        renderTopTabs();
        if (t === "tour") renderWorkbench(true);
      }
      if (typeof detail.sampleIdx === "number" && checkerSamples[detail.sampleIdx]) {
        const s = checkerSamples[detail.sampleIdx];
        proseArea.value = s.prose;
        codeArea.value = s.code;
        renderCheckerResults();
        showToast("Loaded " + s.label + " into Doc Checker.");
      } else if (detail.checker) {
        proseArea.value = detail.checker.prose || "";
        codeArea.value = detail.checker.code || "";
        renderCheckerResults();
        showToast("Loaded " + (detail.checker.label || "live finding") + " into Doc Checker.");
      }
      if (detail.reply) {
        const r = detail.reply;
        if (r.template) compTemplate.value = r.template;
        compProduct.value = r.product || "";
        compVersion.value = r.version || "";
        compUrl.value = r.url || "";
        compDetail.value = r.detail || "";
        buildComposedDraft();
        showToast("Loaded " + (r.caseId || r.product || "case") + " into Reply Composer.");
      }
    });

    function renderWorkbench(recordView = false) {
      const sc = scenarios[activeScenarioIdx];
      if (recordView) markExplored(sc.id);
      const exploredCount = scenarios.filter((s) => Boolean(explored[s.id])).length;
      exploredBadge.textContent = exploredCount === scenarios.length ? "\u2713 3 / 3 demo cases viewed" : exploredCount + " / 3 demo cases viewed";
      exploredBadge.classList.toggle("is-complete", exploredCount === scenarios.length);
      updateTabBadge("tool", exploredCount > 0 ? exploredCount + "/3" : "", exploredCount === scenarios.length);

      scenarioTabs.replaceChildren(
        ...scenarios.map((item, idx) =>
          el("button", {
            type: "button",
            role: "tab",
            "aria-selected": String(idx === activeScenarioIdx),
            className: "zux-wb-tab" + (idx === activeScenarioIdx ? " is-active" : "") + (explored[item.id] ? " is-done" : ""),
            text: (explored[item.id] ? "\u2713 " : "") + item.tabLabel,
            onClick: () => { activeScenarioIdx = idx; renderWorkbench(true); },
          })
        )
      );

      stage.replaceChildren();
      const listenBtn = AudioBrief.supported
        ? el("button", {
            type: "button",
            className: "zux-mini-util zux-meta-audio",
            text: "\uD83D\uDD0A Listen (15s demo)",
            "aria-pressed": "false",
            onClick: () =>
              AudioBrief.toggle(
                "tour-" + sc.id,
                sc.product + ". Step 1, Developer question: " + sc.question + " Step 2, TechDocs proof: " + sc.evidenceModeA.explanation + " Step 3, Verdict and prevention: " + sc.verdictTitle + ". " + sc.preventionRule,
                listenBtn,
                "\uD83D\uDD0A Listen (15s demo)"
              ),
          })
        : null;

      stage.appendChild(
        el("div", { className: "zux-wb-meta" }, [
          el("span", { className: "zux-wb-tag " + sc.outcomeTone, text: sc.outcomeTag }),
          el("span", { className: "zux-demo-pattern", text: sc.patternTag }),
          el("strong", { text: sc.product }),
          listenBtn,
        ])
      );

      const step1Card = el("section", { className: "zux-demo-step" }, [
        el("div", { className: "zux-demo-step-head" }, [
          el("span", { className: "zux-demo-step-num", text: "1" }),
          el("span", { className: "zux-wb-label", text: "Developer Question" }),
        ]),
        el("p", { className: "zux-demo-main", text: sc.question }),
        el("p", { className: "zux-demo-sub", text: sc.trapNote }),
        el("div", { className: "zux-demo-step-foot" }, [
          el("a", { className: "zux-demo-link", href: sc.forumUrl, target: "_blank", rel: "noopener noreferrer", text: "Forum post \u2197" }),
        ]),
      ]);

      const step2Card = el("section", { className: "zux-demo-step" }, [
        el("div", { className: "zux-demo-step-head" }, [
          el("span", { className: "zux-demo-step-num", text: "2" }),
          el("span", { className: "zux-wb-label", text: sc.step2Heading }),
        ]),
        el("div", { className: "zux-demo-quote-box" }, [
          el("span", { className: "zux-demo-kicker", text: sc.evidenceModeA.quoteLabel }),
          el("p", { className: "zux-demo-quote" }, [sc.evidenceModeA.quoteBefore, el("mark", { className: "zux-hl " + sc.evidenceModeA.highlightTone, text: sc.evidenceModeA.highlight })]),
        ]),
        el("div", { className: "zux-demo-quote-box is-after" }, [
          el("span", { className: "zux-demo-kicker", text: sc.evidenceModeB.quoteLabel }),
          el("p", { className: "zux-demo-quote" }, [sc.evidenceModeB.quoteBefore, el("mark", { className: "zux-hl " + sc.evidenceModeB.highlightTone, text: sc.evidenceModeB.highlight })]),
        ]),
        el("div", { className: "zux-demo-step-foot" }, [
          el("a", { className: "zux-demo-link", href: sc.docsUrl, target: "_blank", rel: "noopener noreferrer", text: "Live TechDocs \u2197" }),
        ]),
      ]);

      const step3Card = el("section", { className: "zux-demo-step is-verdict " + sc.outcomeTone }, [
        el("div", { className: "zux-demo-step-head" }, [
          el("span", { className: "zux-demo-step-num", text: "3" }),
          el("span", { className: "zux-wb-label", text: "Decision & Prevention" }),
        ]),
        el("p", { className: "zux-demo-verdict-title", text: "\u2713 " + sc.verdictTitle }),
        el("p", { className: "zux-demo-sub", text: sc.verdictSummary }),
        el("div", { className: "zux-demo-prevent" }, [
          el("strong", { text: "Prevent future cases:" }),
          el("span", { text: " " + sc.preventionRule }),
        ]),
        el("div", { className: "zux-demo-step-foot" }, [
          el("a", { className: "zux-demo-link", href: sc.previewUrl, text: "Full side-by-side doc \u2192" }),
        ]),
      ]);

      const copyBtn = el("button", {
        type: "button",
        className: "zux-btn-primary-sm",
        text: "Copy draft",
        onClick: () => copyWithFeedback(sc.draftText, copyBtn, "Copy draft", "Copied draft for " + sc.product),
      });
      const dlSvgBtn = el("button", {
        type: "button",
        className: "zux-btn-subtle",
        text: "Download visual SVG",
        onClick: () => {
          const tone = sc.outcomeTone === "is-edit" ? "edit" : sc.outcomeTone === "is-keep" ? "keep" : "hold";
          const svgNode = buildComparisonSvg({
            title: sc.product,
            badge: sc.patternTag,
            tone,
            leftKicker: "1. QUESTION & TECHDOCS PROOF",
            leftText: sc.question + " " + sc.evidenceModeA.highlight,
            relation: "DECISION",
            rightKicker: "2. ACTION & FUTURE PREVENTION",
            rightText: sc.verdictTitle + ". " + sc.preventionRule,
            footer: sc.outcomeTag + " \u00b7 Verified public evidence",
          });
          downloadTextFile("zebra-demo-" + sc.id + ".svg", serializeSvg(svgNode), "image/svg+xml;charset=utf-8");
        },
      });
      const tryCheckerBtn =
        typeof sc.checkerSampleIdx === "number"
          ? el("button", {
              type: "button",
              className: "zux-btn-subtle",
              text: "Test in Doc Checker \u2192",
              onClick: () => openWorkbenchTab("checker", { sampleIdx: sc.checkerSampleIdx }),
            })
          : null;
      const nextIdx = (activeScenarioIdx + 1) % scenarios.length;

      stage.append(
        el("div", { className: "zux-demo-grid" }, [step1Card, step2Card, step3Card]),
        el("div", { className: "zux-draft-card zux-demo-draft" }, [
          el("div", { className: "zux-draft-head" }, [el("span", { className: "zux-wb-label", text: "Ready-to-Send " + sc.draftLabel }), copyBtn]),
          el("pre", { className: "zux-draft-pre", text: sc.draftText }),
        ]),
        el("div", { className: "zux-wb-actions" }, [
          el("button", {
            type: "button",
            className: "zux-btn-primary-sm",
            text: "Next demo: " + scenarios[nextIdx].tabLabel + " \u2192",
            onClick: () => { activeScenarioIdx = nextIdx; renderWorkbench(true); },
          }),
          tryCheckerBtn,
          dlSvgBtn,
        ])
      );

      const allExplored = scenarios.every((s) => Boolean(explored[s.id]));
      celebration.hidden = !allExplored;
      if (allExplored) {
        celebration.replaceChildren(
          el("strong", { text: "\u2713 All 3 demo cases reviewed." }),
          el("button", { type: "button", className: "zux-action-cta", text: "Try Doc Checker & Live Diagram \u2192", onClick: () => { activeWbTab = "checker"; renderTopTabs(); } })
        );
      }
    }

    const syncTab4Visit = () => {
      if (window.location.hash === "#agent-progress" && activeWbTab === "tour") {
        renderWorkbench(true);
      }
    };
    window.addEventListener("hashchange", syncTab4Visit);
    document.querySelectorAll('.portal-tab[href="#agent-progress"]').forEach((tabEl) => {
      tabEl.addEventListener("click", () => {
        if (activeWbTab === "tour") renderWorkbench(true);
      });
    });

    renderTopTabs();
    renderWorkbench(window.location.hash === "#agent-progress");
  })();

  /* =========================================================================
   * 9. Document Reader (#reader-workspace): Live Per-Doc SVG & Audio Brief
   * ========================================================================= */
  (function initReaderLiveMediaBar() {
    const readerMain = document.getElementById("document");
    const docScope = document.getElementById("document-scope");
    if (!readerMain || !docScope) return;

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
            AudioBrief.toggle("reader-doc", title + ". Question: " + question + ". Scope: " + limits, listenBtn, "\uD83D\uDD0A Listen to doc brief");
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
            footer: "Live diagram generated locally from the opened document.",
          });
          diagramHost.replaceChildren(
            el("div", { className: "zux-diagram-head" }, [
              el("span", { className: "zux-wb-label", text: "Live document evidence diagram" }),
              el("button", { type: "button", className: "zux-mini-copy", text: "Download SVG", onClick: () => downloadTextFile("zebra-doc-evidence-map.svg", serializeSvg(svgNode), "image/svg+xml;charset=utf-8") }),
            ]),
            svgNode
          );
        }
        diagramHost.hidden = !nextOpen;
        diagramBtn.setAttribute("aria-expanded", String(nextOpen));
        diagramBtn.textContent = nextOpen ? "Hide evidence diagram" : "Show live evidence diagram";
        if (nextOpen) diagramHost.scrollIntoView({ block: "nearest" });
      },
    });

    docScope.after(el("div", { id: "zux-reader-media", className: "zux-reader-media" }, [diagramBtn, listenBtn]), diagramHost);
    const resetReaderView = () => {
      diagramHost.hidden = true;
      diagramBtn.setAttribute("aria-expanded", "false");
      diagramBtn.textContent = "Show live evidence diagram";
      if (/^#doc=[a-z-]{1,40}$/.test(window.location.hash || "")) {
        window.requestAnimationFrame(() => window.scrollTo({ top: 0, behavior: "instant" }));
      }
    };
    window.addEventListener("hashchange", resetReaderView);
    resetReaderView();
  })();
})();
