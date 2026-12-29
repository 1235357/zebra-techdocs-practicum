# Loading Zebra TechDocs Assistant (`v1.2.1`) Locally

Use this guide to load **Zebra TechDocs Assistant (`v1.2.1`)** in **Google Chrome**, **Microsoft Edge**, **Brave**, or **Mozilla Firefox (`140+`)** for immediate local testing—no backend server, database, or store review wait required.

---

## 1. Quick 3-Step First-Run Guide

1. **Try the built-in samples (no AI key needed):** Open the extension from the toolbar icon (or press **`Alt+Shift+Y`**) to check an open TechDocs guide with **Quick Guide Check** (`10` deterministic checks), or open the full workspace (**`Alt+Shift+H`**) to explore the **6-Case Sample Study** and **`Preview 20-Case Team Audit`**.
2. **Optional site access:** Only when you want to read live pages on `techdocs.zebra.com` or `developer.zebra.com` will the browser prompt for permission to access those public sites.
3. **Optional personal AI key:** To run new AI reviews on fresh questions, open **Settings** and select **Google Gemini** or **OpenAI**. Your API key stays strictly in temporary browser memory (`chrome.storage.session`) and clears automatically when the browser closes.

---

## 2. Keyboard Shortcuts & Multi-Surface Entry

| Action | Shortcut (Windows / Linux / macOS) | Behavior |
|---|---|---|
| Open Quick Launcher Popup | `Alt+Shift+Y` | Opens the calm status-hero popup (Quick Guide Check, Ask a Question, Side Panel, Full Tab, and **`Auto` / `Light` / `Dark`** color-scheme switcher; **Forest Ink**, **Sunlit Paper 2.0**, and **Midnight Ink** are available inside the Studio topbar **`Display ▾`** menu). |
| Open Full Browser Tab | `Alt+Shift+H` | Opens `harness.html` in a full browser tab (also available from **`↗ Full Tab`** in the top bar). |
| Toggle Swarm / Board Pane | `Alt+S` | Shows or collapses the Swarm workspace pane while inside the Studio. |
| Maximize Active Pane | `z` | Expands the active workspace panel to full width (`Esc` restores). |
| Extension Options | Right-click toolbar icon → **Options** | Opens `harness.html` in a full tab (`options_ui.open_in_tab: true`). |

*(Shortcuts use `Alt+Shift+Y` and `Alt+Shift+H` so they never collide with Firefox's `Ctrl+Shift+Y` Downloads or `Ctrl+Shift+H` History shortcuts.)*

---

## 3. Option A — Chrome / Edge / Brave (Recommended Store Package — Zero Dev Endpoints)

The `--cws-pure` archive (`browser-harness/cws-release/techdocs-research-harness-v1.2.1-cws.zip`) contains 61 self-contained files (including offline typography and locales), defaults cleanly to **No AI Key (Quick Guide Check)** with HTTPS-only **Google Gemini** and **OpenAI** presets, requests zero install-time host permissions, and contains zero campus or localhost endpoints.

1. Unzip `browser-harness/cws-release/techdocs-research-harness-v1.2.1-cws.zip` to a local folder (optionally verify its SHA-256 against `browser-harness/cws-release/SHA256SUMS`).
2. Open `chrome://extensions` (Chrome), `edge://extensions` (Edge), or `brave://extensions` (Brave) and turn on **Developer mode**.
3. Click **Load unpacked** and choose the extracted folder containing `manifest.json`.
4. Pin **Zebra TechDocs Assistant** to the toolbar and click its icon (or press `Alt+Shift+Y`).

---

## 4. Option B — Chrome Developer Unpacked Build (Includes Custom / Local Endpoints)

Use this option only if you are testing against a local or academic OpenAI-compatible server:

1. Open `chrome://extensions` and turn on **Developer mode**.
2. Click **Load unpacked** and select `browser-harness/extension` directly from this repository.
3. Click the toolbar icon (`Alt+Shift+Y`) or open a Full Tab (`Alt+Shift+H`).
4. In **Settings → AI Model Connection**, stay on **No AI Key (Quick Guide Check)**, pick **Google Gemini** / **OpenAI**, or expand **`Academic / Custom Server URL`** (**`Custom HTTPS Model Settings`** in the store package) to configure a custom endpoint and run **`Run Endpoint Diagnostics`**, then click **Test Connection**.

---

## 5. Option C — Mozilla Firefox (`140+` Temporary Add-on)

The `--firefox` MV3 archive (`browser-harness/cws-release/techdocs-research-harness-v1.2.1-firefox.zip`) includes Firefox `background.scripts` (`type: "module"`), `sidebar_action`, `default_locale: "en"`, and `browser_specific_settings.gecko` (`strict_min_version: "140.0"`, `data_collection_permissions.required: ["none"]`).

1. Open `about:debugging#/runtime/this-firefox` in Firefox `140+`.
2. Click **Load Temporary Add-on...**.
3. Select `browser-harness/cws-release/techdocs-research-harness-v1.2.1-firefox.zip` (or the `manifest.json` inside an extracted copy).
4. Click the toolbar icon, open the Firefox sidebar, or press `Alt+Shift+H` to launch **Zebra TechDocs Assistant (`v1.2.1`)**.

---

## 6. Rebuilding & Verifying Store Packages Locally

```bash
# Build byte-deterministic 61-entry Chrome Web Store Pure ZIP + SHA256SUMS
python browser-harness/scripts/build_cws_release.py --cws-pure

# Build byte-deterministic 61-entry Firefox 140+ MV3 ZIP (preserves SHA256SUMS)
python browser-harness/scripts/build_cws_release.py --firefox

# Verify repository-wide v1.2.1 version parity
python browser-harness/scripts/check_version_parity.py --expected 1.2.1
```
