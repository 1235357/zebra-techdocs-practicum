# Loading Zebra TechDocs Assistant (`v0.61.0`) Locally

Use this guide to load **Zebra TechDocs Assistant (`v0.61.0`)** locally in Google Chrome / Microsoft Edge / Brave or Mozilla Firefox (`140+`) without waiting for store review.

---

## 1. Keyboard Shortcuts & Multi-Surface Entry

| Action | Shortcut (Windows / Linux / macOS) | Behavior |
|---|---|---|
| Open Zebra TechDocs Assistant Quick Launcher Popup (Chrome / Firefox) | `Alt+Shift+Y` | Opens the lightweight toolbar popup (`Quick Check Open Guide`, `Ask 1 Question`, `Open Side Panel`, `↗ Full Tab`). |
| Open Zebra TechDocs Assistant in a Full Browser Tab | `Alt+Shift+H` | Launches `harness.html` directly in a dedicated full-width browser tab (also accessible via **`↗ Full Tab`** in the top bar). |
| Extension Options Page | Right-click toolbar icon → **Options** | Opens `harness.html` in a full tab (`options_ui.open_in_tab: true`). |

*(Shortcuts use `Alt+Shift+Y` and `Alt+Shift+H` to avoid colliding with Firefox `Ctrl+Shift+Y` Downloads and `Ctrl+Shift+H` History shortcuts.)*

---

## 2. Option A — Chrome / Edge / Brave (CWS Pure Package — Recommended for Stakeholders)

The `--cws-pure` build (`browser-harness/cws-release/techdocs-research-harness-v0.61.0-cws.zip`) contains strictly HTTPS Google Gemini and OpenAI presets, zero install-time host permissions, and zero campus/loopback development endpoints.

1. Unzip `browser-harness/cws-release/techdocs-research-harness-v0.61.0-cws.zip` to a local folder (verify its SHA-256 against `browser-harness/cws-release/SHA256SUMS` if desired).
2. Open `chrome://extensions` (or `edge://extensions`) and enable **Developer mode**.
3. Click **Load unpacked** and select the extracted folder containing `manifest.json`.
4. Click the extension toolbar icon (or press `Alt+Shift+Y`) to open **Zebra TechDocs Assistant (`v0.61.0`)**.

---

## 3. Option B — Chrome Developer Unpacked Build (Includes Campus / Localhost Presets)

1. Open `chrome://extensions` and enable **Developer mode**.
2. Click **Load unpacked** and select `browser-harness/extension` directly from this repository.
3. Click the extension toolbar icon to open the Quick Launcher Popup (then Side Panel), or click **`↗ Full Tab`** (or press `Alt+Shift+H`) for a Full Tab.
4. Open **Settings** → **AI Model Connection** to select **Google Gemini (Recommended)**, **OpenAI (GPT)**, or your local/campus OpenAI-compatible endpoint (`http://c3dgx0.cs.northwestern.edu:8000/v1` or `http://127.0.0.1:8000/v1`), click **Test Connection**, and return to **Ask & Audit** to answer a single question or audit public forum posts.

---

## 4. Option C — Mozilla Firefox (`140+` Temporary Add-on via `about:debugging`)

The `--firefox` MV3 archive (`browser-harness/cws-release/techdocs-research-harness-v0.61.0-firefox.zip`) packages `background.scripts` (`type: "module"`), `sidebar_action`, and `browser_specific_settings.gecko` (`strict_min_version: "140.0"`, `data_collection_permissions.required: ["none"]`).

1. Open `about:debugging#/runtime/this-firefox` in Firefox `140+`.
2. Click **Load Temporary Add-on...**.
3. Select `browser-harness/cws-release/techdocs-research-harness-v0.61.0-firefox.zip` (or the `manifest.json` inside an unzipped copy).
4. Click the toolbar icon (or open the Firefox sidebar / press `Alt+Shift+H`) to launch **Zebra TechDocs Assistant (`v0.61.0`)**.

---

## 5. Rebuilding Store Packages Locally

```bash
# Build byte-deterministic Chrome Web Store Pure ZIP + SHA256SUMS
python browser-harness/scripts/build_cws_release.py --cws-pure

# Build byte-deterministic Firefox 140+ MV3 ZIP (preserves SHA256SUMS)
python browser-harness/scripts/build_cws_release.py --firefox

# Verify repository-wide v0.61.0 version parity
python browser-harness/scripts/check_version_parity.py --expected 0.61.0
```
