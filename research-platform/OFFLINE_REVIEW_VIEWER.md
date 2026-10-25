# Offline selected-review viewer

Goal: let the owner inspect the unchanged D1 model answer beside the six selected post-run reviews without activating the public application or changing frozen model inputs.

The delivery ZIP contains `Zebra_D1_Review_v1.3.html`. Open it in a browser after extracting the ZIP. Viewing this static file needs no Python or installed project dependencies. There is no JavaScript, tracking, automatic source retrieval or model call. Source links are manually opened external official pages. Details panels let the reader expand/collapse the original public model input and answer.

To regenerate using the existing project Python environment from research-platform:

    python -B -m tools.render_selected_review research-evidence/d1-20261025/selected-claim-reviews.json research-evidence/d1-20261025/research_public.candidate.json NEW_OUTPUT.html

The renderer reuses validated objects, escapes every data-derived text field, permits only validator-approved source links, includes a restrictive CSP, and refuses to overwrite an existing output path. It is an offline artifact exporter, not a server or publication endpoint. Existing FastAPI/Starlette dependencies are imported through backend package initialization. No dependencies are installed by the renderer.

Visible states remain COMPLETED observational run, full review IN_REVIEW, semantic accuracy NOT_ESTABLISHED and hardware NOT_RUN. Six selected narrow reviews are not whole-answer grading or completed seven-requirement outcomes. Reasons are root summaries; source evidence is versioned URLs only, without captured source snapshots. No private Chat URL or raw client material is rendered.

The shared timestamp helper now requires ASCII digits throughout UTC timestamps. Calendar validation and nullable semantics remain unchanged. Regression fixtures cover all14 numeric positions, two Unicode digit alphabets and receipt/run/document call sites. Sidecar-specific ASCII guards remain defense in depth. The source fix does not rewrite historical records or auto-correct invalid timestamps.

Verification boundary: unit/structural/escaping and generated-byte checks are executable. Current cloud visual acceptance is NOT_RUN: local Chromium launch failed on sandbox socket creation; supported escalation failed during environment setup; cloud browser rejected the data: protocol. No security restriction was bypassed or alternate publishing target created. Do not infer screenshot/mobile/keyboard acceptance from structural tests. Default application projection, API routes and hosting configuration remain unchanged.
