# TechDocs Guide — prototype quick start

**Development preview 0.53.1 | 6 December 2026**

**Purpose:** help documentation and support teams investigate public developer questions, identify evidence gaps, and prepare high-level writer review. The prototype does not publish document changes or certify device behavior.

## 1. Set up the local workspace

- Use desktop Chromium or Chrome (version 120 or later).
- For a supervised development demonstration, open the browser's extension management page, enable Developer mode, select **Load unpacked**, and choose the supplied extension folder. Your organization may restrict unpacked extensions; use its approved distribution process rather than changing managed security policies.
- Select the extension's toolbar icon to open the research control panel.

No separate database, account, or local model server is required for the basic capture, review, and export functions. The browser stores the working data locally. Export important research records before clearing browser data or uninstalling the extension.

## 2. Research a public question

1. In **Versioned official document workspace**, collect the relevant official TechDocs URLs or import a prepared archive of official HTML pages. Verify that the page's visible edition matches the requested edition. Mismatches stay in the audit workspace, outside the answer evidence.
2. In **Forum author intake and evidence routing**, collect an exact public forum topic or import an author-only archive. The original question is retained separately from any replies. Choose **Prepare next unreviewed batch** to avoid repeating earlier attempts, or use the explicit all-cases option if a repeat is intentional.
3. Preview the actual prepared public questions and excerpts. Confirm the data scope and select **Run prepared research**. The configured model evaluates the batch, independently cold-reads it, verifies claims, and requests corrections or abstains. The control panel saves the stages as they occur.
4. Route further evidence and review the writer input before selecting **Generate writer guidance**. Open **Readable candidate report** to inspect or download Markdown. Select **Download case table (CSV)** for the customer-compatible case columns, including public source, reported edition, disposition, evidence scope and run ID. Public forum identifiers are explicitly not internal SPRs. Use the model review export for detailed JSON evidence and receipts.

Keep the research panel and browser open during an active run. Closing the browser does not guarantee that a provider request stops. When reopened, completed results are retained and an interrupted model request is marked unknown rather than replayed automatically.

An absent citation, an unknown product/patch, a failed model request, or insufficient evidence remains unresolved. A repeated inference on the same question is not independent evidence.

## 3. Model connection and cost

The current model integration is a university development endpoint for authorized campus-network users only; it is not an offered Zebra production service. The browser may request permission to contact the exact approved host. Do not send confidential customer records, credentials or internal tickets to this development endpoint. If it is inaccessible, continue using the local evidence workspace; the model stage remains unverified or blocked. Do not bypass network restrictions.

In **Review & report → Model connection status**, select **Check model availability** to make a read-only model-list request. Listing a model does not confirm that an inference request succeeds. Campus-model inference has been independently exercised over an authorized development connection, while the extension's browser-native inference is not yet verified.

The local prototype has no separate database server to operate. A production provider may incur inference, hosting, security, maintenance, and review costs. Before adoption, choose an approved provider, data-retention and access policy, distribution channel, and support owner. Technical writers retain approval of any proposed documentation changes.

## 4. Acceptance

- **Developer self-service:** test whether a developer can find and apply the existing or revised guide, using task success, navigation steps and time.
- **AI-assisted answers:** test independently selected questions, version-correct sources, accurate citations, supported answers and appropriate abstention.
- **Writer recommendations:** review concrete recurring barriers and counterexamples, not just model agreement or question counts.

Current status: development prototype only. Version 0.53.1 passed 140 local tests and an isolated native Chromium CSV export and independent CSV readback with historical public model evidence; browser recovery was verified in 0.53.0. No fresh model inference occurred in those browser checks. No customer installation, production deployment, customer-ready private model service, or verified support-volume reduction is claimed.
