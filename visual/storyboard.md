# SET_CONFIG nesting — 75-second storyboard

**Case:** `DW-DEV-VISUAL-SETCONFIG-001` · development documentation example  
**Production status:** `NOT_RUN` · planned runtime: **75 seconds**  
**Language:** English · six scenes · twelve subtitle cues  
**Companion files:** [diagram.svg](diagram.svg), [subtitles.srt](subtitles.srt), [source-map.json](source-map.json), [source-brief.md](source-brief.md)

**Development question:** Where do BARCODE and INTENT parameter Bundles belong in a SET_CONFIG request, how does the structure differ between DataWedge 6.5 and 6.6+, and what does an API success result establish?

## Production direction

Use the editable diagram as the visual basis. Compose for a planned 1920 × 1080 frame with a clear title area, a generous diagram area, and a reserved two-line subtitle band. Final video framing and readable type size require a rendered production check; no video, audio, or measured playback exists yet. Narration below is an original draft. The SRT repeats it verbatim, apart from line breaks. Speak identifiers as words; show their exact, case-sensitive spelling on screen. Show fully qualified API strings as editable text rather than expecting the narrator to spell them aloud.

Use short opacity transitions and steady holds. A reveal changes the viewer's focus; it must not suggest processing order. Arrowheads always mean containment. Keep BARCODE and INTENT peers at the same visual level and use equal emphasis for both. Do not animate packets, travelling dots, scanner activity, success animations, or a fabricated device screen. Motion must stay within the assigned scene and cue boundaries.

Keep this footer visible throughout: **Containment only, not execution order. Incomplete, non-executable sketch.** The opening scope note also states: **No profile mode, parameter values, application association, or device-specific request.** The storyboard is a production plan and is not a third condition in the text-versus-diagram experiment.

## Frozen timeline

Times below are planned elapsed milliseconds, not measured playback. Each scene contains exactly the two cues listed. The internal boundaries are 5000, 17000, 31000, 45000, 58500, and 70000 ms respectively.

<!-- timeline:start -->
```json
[
  {"id":"scene-1","start_ms":0,"end_ms":10000,"cue_ids":[1,2],"claim_ids":[],"evidence_ids":[]},
  {"id":"scene-2","start_ms":10000,"end_ms":24000,"cue_ids":[3,4],"claim_ids":["C1"],"evidence_ids":["S1","S4"]},
  {"id":"scene-3","start_ms":24000,"end_ms":38000,"cue_ids":[5,6],"claim_ids":["C2","C3","C4"],"evidence_ids":["S1","S4"]},
  {"id":"scene-4","start_ms":38000,"end_ms":52000,"cue_ids":[7,8],"claim_ids":["C5","C6"],"evidence_ids":["S1","S4"]},
  {"id":"scene-5","start_ms":52000,"end_ms":65000,"cue_ids":[9,10],"claim_ids":["C7"],"evidence_ids":["S2","S3"]},
  {"id":"scene-6","start_ms":65000,"end_ms":75000,"cue_ids":[11,12],"claim_ids":["C8"],"evidence_ids":["S5"]}
]
```
<!-- timeline:end -->

## Scene 1 — Read the nesting, 00:00.000–00:10.000

**Purpose:** Establish the question and the meaning of the arrows. No technical claim IDs are assigned to this introduction.

**Visual:** Open on “Where do BARCODE and INTENT parameters belong?” Hold the containment legend and the scope note beneath it. Leave a quiet central area that the following scene can occupy. The footer distinguishes nesting from execution order before any technical edge appears.

| Cue | Planned interval | Narration / subtitle draft |
|---|---|---|
| 1 | 00:00.000–00:05.000 | Where do BARCODE and INTENT parameters belong in a SET_CONFIG request? |
| 2 | 00:05.000–00:10.000 | Follow the arrows for containment: they show nesting, not execution order. |

**References:** Claim IDs `[]`; evidence IDs `[]`. The legend and incompleteness disclosure follow the local [interface](interface.md), rather than adding a DataWedge claim.

## Scene 2 — Locate the main Bundle, 00:10.000–00:24.000

**Purpose:** Show the outer containment relationship.

**Visual:** Reveal **Request Intent** and **Main Bundle**, then hold E1. Above the Intent, show `com.symbol.datawedge.api.ACTION`. Beside E1, show the full extra key `com.symbol.datawedge.api.SET_CONFIG` and the evidence label **C1 · S1, S4**. The edge points from the Intent to the main Bundle. Narration uses the short name SET_CONFIG while the complete key remains readable on screen.

| Cue | Planned interval | Narration / subtitle draft |
|---|---|---|
| 3 | 00:10.000–00:17.000 | Start with the request Intent and the DataWedge API action shown above it. |
| 4 | 00:17.000–00:24.000 | Its SET_CONFIG extra contains the main Bundle: the outer container shown here. |

**References:** [C1](text-equivalent.md#c1); E1; S1 and S4, Function Prototype / MAIN BUNDLE. Evidence IDs resolve in [source-map.json](source-map.json).

## Scene 3 — Find the peer plugin Bundles, 00:24.000–00:38.000

**Purpose:** Establish the illustrated array form and equal-level members.

**Visual:** Show the badge **Illustrated multi-plugin form: DataWedge 6.6+**. Reveal **Plugin Bundle array** below the main Bundle, with E2 labelled `PLUGIN_CONFIG`. Bring in **BARCODE plugin Bundle** and **INTENT plugin Bundle** together at the same level, connected by E3 and E4. Display `PLUGIN_NAME=BARCODE` and `PLUGIN_NAME=INTENT` inside their respective nodes. Show **C2–C4 · S1, S4** beside the relevant relationships. Hold both branches equally; neither is shown inside the other. A small note says **This is the illustrated multi-plugin form; it does not prescribe an array for every one-plugin example.**

| Cue | Planned interval | Narration / subtitle draft |
|---|---|---|
| 5 | 00:24.000–00:31.000 | For this multi-plugin form, PLUGIN_CONFIG holds an array of plugin Bundles. |
| 6 | 00:31.000–00:38.000 | BARCODE and INTENT are peer members, each identified by its PLUGIN_NAME. |

**References:** [C2](text-equivalent.md#c2), [C3](text-equivalent.md#c3), [C4](text-equivalent.md#c4); E2–E4; S1 and S4, MAIN BUNDLE / PLUGIN_CONFIG BUNDLE.

## Scene 4 — Keep parameters with their plugin, 00:38.000–00:52.000

**Purpose:** Make each parameter Bundle's parent unambiguous.

**Visual:** Reveal **BARCODE parameter Bundle** under its BARCODE plugin and **INTENT parameter Bundle** under its INTENT plugin. Label both E5 and E6 `PARAM_LIST` and retain visible evidence labels **C5 · S1, S4** and **C6 · S1, S4**. Briefly emphasize the BARCODE pair during cue 7 and the INTENT pair during cue 8, without moving nodes or arrows. Retain the full hierarchy so the viewer can compare parent levels. There is no shared PARAM_LIST at the main or array level.

| Cue | Planned interval | Narration / subtitle draft |
|---|---|---|
| 7 | 00:38.000–00:45.000 | BARCODE's parameter Bundle belongs inside its plugin Bundle, under PARAM_LIST. |
| 8 | 00:45.000–00:52.000 | INTENT's parameter Bundle sits inside its own plugin, under PARAM_LIST. |

**References:** [C5](text-equivalent.md#c5), [C6](text-equivalent.md#c6); E5–E6; S1 and S4, plugin/parameter Bundle definitions.

## Scene 5 — Respect the version boundary, 00:52.000–01:05.000

**Purpose:** Prevent applying the illustrated multi-plugin shape to 6.5.

**Visual:** Keep a small, legible overview and show two text panels without extra technical arrows. The first reads **6.5: one plugin Bundle under PLUGIN_CONFIG per request**. The second reads **6.6: adds multiple plugins in one request**. Beneath them, hold **Both legacy requests use com.symbol.datawedge.api.ACTION**. Keep **C7 · S2, S3** visible, with S2 attached to the legacy form/action and S3 to the feature's introduction. Do not imply that S3 alone establishes the legacy action. Show no executable request or result-request syntax.

| Cue | Planned interval | Narration / subtitle draft |
|---|---|---|
| 9 | 00:52.000–00:58.500 | In six point five, use one plugin Bundle under PLUGIN_CONFIG per request. |
| 10 | 00:58.500–01:05.000 | Both requests use the same ACTION. Six point six adds multi-plugin requests. |

**References:** [C7](text-equivalent.md#c7); S2, Function Prototype / MAIN BUNDLE / Notes; S3, New in DataWedge 6.6. These sources jointly support the combined boundary claim.

## Scene 6 — Interpret success carefully, 01:05.000–01:15.000

**Purpose:** Close on the limit of the result and the next practical verification.

**Visual:** Hold **RESULT = operation success/failure**, then emphasize **Success alone does not verify individual scanner-input or intent-output parameters, or actual scanning/output behavior. Validate on the target device.** Place **C8 · S5** beside this note. Keep the incomplete-sketch footer and end with the final frame held through exactly 75 seconds. No simulated scan, output, success checkmark, or rendered-video claim appears.

| Cue | Planned interval | Narration / subtitle draft |
|---|---|---|
| 11 | 01:05.000–01:10.000 | RESULT reports success or failure of the configuration operation. |
| 12 | 01:10.000–01:15.000 | Success alone cannot verify input or output. Check actual device behavior. |

**References:** [C8](text-equivalent.md#c8); S5, Parameters (RESULT) / Comments. No stronger guarantee is inferred and no device behavior has been observed for this case.

## Production and evidence limits

The final cue ends at 75,000 ms. The planned pacing and two-line subtitle layout can be checked from text; actual voice delivery, transition readability, subtitle rendering, and audiovisual accessibility require a later production pass. Source IDs use the root-observed reference snapshot dated `2026-10-18T18:39:58Z`; that date is not a publication date. The public source brief contains the document versions, exact URLs, and locators. This storyboard uses those supplied summaries and performs no new source retrieval.

| Activity | Status |
|---|---|
| Video rendering and voice production | `NOT_RUN` |
| Human comprehension or learning study | `NOT_RUN` |
| Model baseline or VLM comparison | `NOT_RUN` |
| Target-device validation | `NOT_RUN` |
| Cross-module end-to-end test | `NOT_RUN` |
| Customer acceptance | `NOT_RUN` |
| Formal module02 case integration | `BLOCKED` |
