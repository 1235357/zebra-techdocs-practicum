<div align="center">

<a href="https://zebra-techdocs-practicum.vercel.app/">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/assets/hero-banner-dark.svg" />
    <source media="(prefers-color-scheme: light)" srcset="docs/assets/hero-banner-light.svg" />
    <img alt="TechDocs Guide — Zebra Enterprise Mobile Computing Documentation Study and Zebra TechDocs Assistant v1.2.2" src="docs/assets/hero-banner-dark.svg" width="100%" />
  </picture>
</a>

<br />
<br />

<p>
  <a href="https://zebra-techdocs-practicum.vercel.app/"><img src="https://img.shields.io/badge/Live_Report-Vercel-059669?style=for-the-badge&logo=vercel&logoColor=white" alt="Live Report on Vercel" /></a>
  <a href="browser-harness/LOAD-UNPACKED.md"><img src="https://img.shields.io/badge/Chrome_%2B_Firefox-v1.2.2_Assistant-002FA7?style=for-the-badge&logo=googlechrome&logoColor=white" alt="Zebra TechDocs Assistant v1.2.2" /></a>
  <a href="research-platform/frontend/document-reader/Zebra_Executive_Brief_2p.pdf"><img src="https://img.shields.io/badge/Executive_Brief-2--Page_PDF-0F2940?style=for-the-badge&logo=adobeacrobatreader&logoColor=white" alt="Two-Page Executive Brief PDF" /></a>
  <a href="https://zebra-techdocs-practicum.vercel.app/privacy-policy"><img src="https://img.shields.io/badge/Privacy_Policy-HTTPS_Live-0D9488?style=for-the-badge&logo=shield&logoColor=white" alt="Privacy Policy" /></a>
</p>

</div>

# TechDocs Guide

**Fix the pattern, not fifty threads.**

Independent research study · Zebra Enterprise Mobile Computing software · Updated December 27, 2026 (`v1.2.2`).

[**Read the 2-page Executive Brief PDF**](research-platform/frontend/document-reader/Zebra_Executive_Brief_2p.pdf) · [Explore the live report](https://zebra-techdocs-practicum.vercel.app/) · [Public archive](https://1235357.github.io/zebra-public-site-archive/)

## Verified December 27, 2026 snapshot

| Metric | Verified Count | Scope & Notes |
| --- | ---: | --- |
| **Unique Zebra forum threads** | **682** | **599** confirmed Mobile Computing SW + 50 AI out-of-scope + 33 RFID-only (plus 3 redacted no-URL rows and 3 historical Stack Overflow references kept separate) |
| **Core 54 deep-reviewed** | **54** | **31** candidate edits (3 priority) · **1** separate draft-note fix (never merged into 32) · **14** keep guide unchanged · **8** need more facts |
| **Cited draft replies** | **53** | **39** curated + **14** Pass-2 AI-Screened (require human review before posting) |
| **Systemic engineering patterns** | **7** (`p1–p7`) | Mapped to Monday-morning owners (`CI / Publishing`, `SDK / API`, `Tech Writers`, `Release Ops`, `Workflow UX`, `Support Ops`, `Web / SEO`) |
| **Infected live TechDocs portals** | **14** of 46 (complete) | **180** exact unique canonical `/latest/`+root conflict pages · **5,361** raw `<<<<<<< HEAD` markers (all 14 crawls 100% complete incl. `dcs/rfid` 1,176 URLs -> exact 3 pages / 13 markers; 100% commit `02dae315`; 185 pages / 5,384 markers incl. 5 linked `/oemconfig/11-5/*` pages) |
| **Broken inline JavaScript & `<head>`** | **103 / 180** JS · **13** `<head>` | **1,661** conflict markers inside inline `var mxJSON` `<script>` blocks (live Chromium `SyntaxError`), **19** pages (221 markers) corrupting HTML tables, and **13** `<head>` conflict pages (23 markers across 7 portals) |
| **EB `re2x` & DataWedge 15.0 sweep** | **70** EB `re2x` · **41** DW15 | **70** live Enterprise Browser `re2x` JS casing mismatches (`50` `ButtonBar1–50` + `1` `ButtonBarLayout` + `19` non-ButtonBar APIs); **41** unique DW 15.0 API URLs (`0 / 39` `sendBroadcast()` samples mention `sendOrderedBroadcast()` for Android 14+; `16 / 41` broken `#example` vs `id="examplecode"`, `23` broken `#anchor` pages across DW15 + EB + EMDK; `getconfig` `//TODO`; `importconfig` missing Scoped Storage note) |
| **SEO / crawl / 404 hygiene** | **104** live 404s | **59** `dcs/rfid` + **28** highlighted utility/nav 404s (both EB -> `/datawedge/5-6/` links 404); `robots.txt` -> staging `https://zebra-stage.github.io/`; `sitemap.xml` covers **4 / 46** portals (2,248 URLs) + `/test.html`; `/lifeguard/` wrong `<title>`; `MX 16.0 vs 15.4`; EMDK `15.2` `jcenter()` + Win 7 / macOS 10.10.5 / AS 2.2 |
| **Verification & delivery artifacts** | **55**-link PDF · **326** JS tests | `Zebra_Executive_Brief_2p.pdf` (**1,210,600** B, exact 2 pages US Letter, **55** clickable URI links); **226 / 226** Browser Harness unit tests + **120 / 120** Portal JS unit tests PASS |

## Two outcomes at a glance

| Prevent future questions (Outcome 1) | Answer from existing docs (Outcome 2) |
| --- | --- |
| Resolve the two-era release-branch collision (`2022–23 HEAD` vs `2026 02dae315`) across **14 complete portals** (**180** exact pages, **5,361** raw markers, **103** JS-broken, **13** `<head>`), deploy a publish-time conflict and inline-JS check, fix **70** Enterprise Browser `re2x` JS casing mismatches (`50` ButtonBar + `1` Layout + `19` other modules), and propagate Android 14+ `sendOrderedBroadcast()` guidance across **39** DataWedge 15.0 API samples. | Pilot **53 cited draft replies** (**39** curated + **14** Pass-2 AI-Screened) without rewriting clear guides, and add OS/device/SDK intake fields because **56.4% (338 / 599)** of Mobile Computing posts omit version details. |
| [Inspect 7 systemic patterns & live fixes](https://zebra-techdocs-practicum.vercel.app/#live-techdocs-audit) | [Review 682/599 evidence & replies](https://zebra-techdocs-practicum.vercel.app/#cases) |

## Seven systemic engineering patterns (`p1–p7`)

1. **`P1` · Branch Collision & JS SyntaxError** (*CI / Publishing*, `P0`): `14` complete portals, `180` exact canonical conflict pages, `5,361` raw markers (`02dae315`), `103/180` broken `var mxJSON` `<script>` blocks, `19` corrupted HTML tables, `13` `<head>` conflict pages, `70` EB `re2x` JS object casing mismatches (`50` ButtonBar + `1` Layout + `19` non-ButtonBar modules).
2. **`P2` · API-Index-to-Sample Propagation Drift** (*SDK / API*, `P0`): `41` unique DW `15.0` API URLs (`0/39` `sendOrderedBroadcast()`, `16/41` broken `#example`, `23` broken `#anchor` pages across DW15 + EB + EMDK, `2` copied descriptions, `4` return-type contradictions, `getconfig` `//TODO`, `importconfig` Scoped Storage) + `5` runtime API checks (`live-finding-4..8`, separate from `3` template/workflow + `1` cross-link/banner checks).
3. **`P3` · Open-Loop Workflows** (*Tech Writers*, `P1`): `19/54` Core 54 (`55/599`, `9.2%`) omit a read-back verification step.
4. **`P4` · Rolling `/latest/` & Lifecycle Drift** (*Release Ops*, `P1`): `14/54` Core 54 (`30/599`, `5.0%`), `OEMConfig 11.5 vs 15.4`, `EMDK-MAUI 9.0 vs 11.2`, `MX 16.0 vs 15.4`, both EB -> `/datawedge/5-6/` links returning HTTP 404, `EMDK-Android 15.2` `jcenter()` tutorials & Win 7 / macOS 10.10.5 / AS 2.2 setup page.
5. **`P5` · Multi-Tool Prerequisite Splits** (*Workflow UX*, `P1`): `11/54` Core 54 (`126/599`, `21.0%`), plus `EMDK-MAUI 11.2` NuGet guide still listing Windows 7 / VS 2017–2019.
6. **`P6` · Unstructured Intake & Queue Decay** (*Support Ops*, `P1`): `338/599` (`56.4%`) omit OS/device/SDK; interactive-session forum note recorded `14` post-Oct-26 threads (`6/6` newest at 0 replies; automated re-fetch blocked by Akamai EdgeSuite `403`).
7. **`P7` · Search, Crawl & Portal-Index Governance** (*Web / SEO*, `P2`): `robots.txt -> https://zebra-stage.github.io/`, `sitemap.xml` `4/46` portals + `/test.html`, `/lifeguard/` wrong `<title>`, `/zebradna/` wrong `<meta title>`, `/news/` frozen at `©2023`, `104` live 404s (`59` `dcs/rfid`, `28` highlighted utility/nav routes).

## Visual previews

<table>
  <tr>
    <td width="50%" align="center">
      <a href="https://zebra-techdocs-practicum.vercel.app/">
        <img src="docs/assets/vercel-portal-hero.png" alt="Live TechDocs Guide report portal on Vercel" width="100%" />
      </a>
      <br />
      <sub><strong>Live Report Portal</strong> · Plain-English findings, 7 systemic patterns, 9 live TechDocs disagreements (5 DW API + 3 template + 1 link), and interactive case explorer.</sub>
    </td>
    <td width="50%" align="center">
      <a href="browser-harness/README.md">
        <img src="browser-harness/cws-release/store-assets/screenshot-2-zero-url-scout-1280x800.png" alt="Zebra TechDocs Assistant Knowledge Map observatory" width="100%" />
      </a>
      <br />
      <sub><strong>Zebra TechDocs Assistant (<code>v1.2.2</code>)</strong> · Optional browser workspace with <strong>10 offline checks</strong> (&lt;560 ms, no API key), 1:1 Google Native <code>/swarm</code> replay graph, 3D Knowledge Map, and inline diffs.</sub>
    </td>
  </tr>
</table>

## Deliverables

- [Two-page Executive Brief PDF](research-platform/frontend/document-reader/Zebra_Executive_Brief_2p.pdf): `1,210,600` B, `55` clickable live URI links, 14-portal collision chart, all 7 product families (`N = 599`), DW15 sweep chart, and 7-pattern owner table.
- [Full case register and draft revisions](https://zebra-techdocs-practicum.vercel.app/#cases): Core 57 exports (CSV/XLSX) + 682/599 corpus explorer.
- [Live TechDocs audit JSON](research-platform/frontend/document-reader/live-browse-20261225.json): retains backward-compatible filename; contains full Dec 27, 2026 verified 14-portal complete sweep (`180` exact pages, `5,361` raw markers, `103` JS-broken, `13` `<head>`), `70` EB `re2x` casing mismatches, `41` DW15 APIs, and `104` live 404s.
- [Historical exhibition materials](https://github.com/1235357/zebra-public-site-archive/releases/tag/forge-2026-exhibition): frozen exhibition archive and provenance.
- [Methods and research scope](https://zebra-techdocs-practicum.vercel.app/document-reader/methods.html): evidence boundaries and limitations.

## Optional browser research tool (`Zebra TechDocs Assistant v1.2.2`)

The extension is optional and not needed to read the report. **Zebra TechDocs Assistant (`v1.2.2`)** runs zero-database local browser checks (**10 deterministic offline checks** without any API key in `<560 ms`, including unresolved conflict markers, inline `mxJSON` JS crashes, broken `#anchor` links, and missing `sendOrderedBroadcast()` notices), plus a **1:1 Google Native `/swarm` replay graph** and fast deterministic-hybrid live Swarm (verified local-model E2E: single-question completed in **`47 s / 6 calls`**, `20.2k` tokens, `1` diff; 3-case batch **`112 s / 11 calls`**).

- **Chrome Web Store Listing:** [`fkjggallnfglobmgnmcjhhpbabpcdnbp`](https://chromewebstore.google.com/detail/techdocs-research-harness/fkjggallnfglobmgnmcjhhpbabpcdnbp) (v1.2.0 Published · v1.2.1 in review · v1.2.2 on GitHub Release)
- **Chrome `v1.2.2` Offline Package:** `browser-harness/cws-release/techdocs-research-harness-v1.2.2-cws.zip` (`964,355` B; verify checksums in [`browser-harness/cws-release/SHA256SUMS`](browser-harness/cws-release/SHA256SUMS))
- **Firefox `v1.2.2` Offline Package:** `browser-harness/cws-release/techdocs-research-harness-v1.2.2-firefox.zip` (`964,438` B)
- **Local Install Guide:** [`browser-harness/LOAD-UNPACKED.md`](browser-harness/LOAD-UNPACKED.md)
- **Privacy Policy:** [zebra-techdocs-practicum.vercel.app/privacy-policy](https://zebra-techdocs-practicum.vercel.app/privacy-policy)

<!-- historical-cws-receipt:start -->
> **Historical v0.56.0 Submission Receipt (2026-12-07):** Initial CWS submission (`techdocs-research-harness-v0.56.0-cws.zip`, status `Pending review`, `Public`, `All regions`, `Free of charge`, extension item ID `fkjggallnfglobmgnmcjhhpbabpcdnbp`).
<!-- historical-cws-receipt:end -->

## Repository map

| Path | Purpose |
| --- | --- |
| [research-platform/](research-platform/) | Live customer report (`120/120` Portal JS tests), unified `corpus-v2.json` builder, 2-page PDF builder (`55` links, `1,108,135` B), and exports |
| [browser-harness/](browser-harness/) | Optional browser tool (`v1.2.2`, `10` offline checks, `226/226` unit tests), 1:1 `/swarm` UI, and Chrome/Firefox packaging |
| [docs/](docs/) | Repository documentation and visual assets |

## Verification & honest limits

- **Forum access boundary:** `techdocs.zebra.com` serves HTTP `200` directly. Automated HTTP and headless Chromium checks of `developer.zebra.com` receive **Akamai EdgeSuite HTTP `403 Access Denied`**; no anti-bot bypass was attempted. Post-Oct-26 thread counts (`14` threads, `6/6` newest at 0 replies) are attributed strictly to an interactive-session / archived snapshot from December 26, 2026.
- **No unverified claims:** Zero internal Zebra SPR tickets, zero Zebra-approved edits, and `0 / 57` hardware device tests are claimed. Automated screening (`14` Pass-2 AI-Screened draft replies) remains clearly separated from Core 54 manual review.
- **Independent research:** Proposes changes for Zebra's review; does not alter official Zebra documentation.
