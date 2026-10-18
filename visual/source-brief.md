# Public evidence brief, observed 2026-10-18T18:39:58Z (UTC)

The timestamp records the completed source-reference retrieval in this session, including refreshed parameter passages; it is not a publication date. Earlier Comments and version-announcement passages were also read in this session. These are root-checked official text passages, summarized rather than copied. They support a development illustration, not observed device behavior. Raw HTML was not captured; content_sha256=null.

| ID | Version and URL | Locator | Supported scope |
|---|---|---|---|
| S1 | 6.6 — https://techdocs.zebra.com/datawedge/6-6/guide/api/setconfig/ | Function Prototype; MAIN BUNDLE; PLUGIN_CONFIG BUNDLE; PARAM_LIST BUNDLE | SET_CONFIG extra contains the main Bundle; main PLUGIN_CONFIG is a Bundle array; plugin name selects BARCODE or INTENT; each plugin owns its PARAM_LIST. |
| S2 | 6.5 — https://techdocs.zebra.com/datawedge/6-5/guide/api/setconfig/ | Function Prototype; MAIN BUNDLE; Notes | PLUGIN_CONFIG is a single Bundle. Each plugin configuration requires a separate request. The action string remains com.symbol.datawedge.api.ACTION. |
| S3 | 6.6 — https://techdocs.zebra.com/datawedge/6-6/guide/about/ | New in DataWedge 6.6 | This version adds configuration of multiple plugins in a single intent. |
| S4 | 15.0 — https://techdocs.zebra.com/datawedge/15-0/guide/api/setconfig/ | SET_CONFIG; Function Prototype; MAIN BUNDLE; PLUGIN_CONFIG BUNDLE | The modern parameter contract retains the nesting and plugin Bundle array. Plugin names are case-sensitive. This figure does not prescribe parameter values, CONFIG_MODE, RESET_CONFIG, APP_LIST or complete profile setup. |
| S5 | 15.0 — https://techdocs.zebra.com/datawedge/15-0/guide/api/resultinfo/ | Parameters (RESULT); Comments | RESULT reports operation success/failure. Result intents do not validate individual scanner-input or intent-output parameters; an invalid value can fall back to its default when the Profile loads. Thus a success result alone is insufficient to establish actual scanning/output behavior. |

Uncertainty: documentation may evolve; installed device version is unknown. The 6.5 and 6.6 SET_CONFIG Result Codes paragraphs mention RECEIVE_RESULT whereas their examples and current ResultInfo use SEND_RESULT. The diagram excludes result-request syntax rather than treating the inconsistent older paragraph as an executable contract. No code or device experiment resolves that historical discrepancy here.
