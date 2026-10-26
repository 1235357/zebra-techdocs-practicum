## Assessment

**The packet supports several components of an on-device solution, but it does not establish a complete implementation for all seven requirements.** Enterprise Browser has explicit evidence for receiving scanned data through a JavaScript callback and for writing files. These make it an evidence-supported candidate for further evaluation. The supplied excerpts do not establish a corresponding Chrome integration path; **Chrome-only feasibility remains unresolved, rather than documented as unsupported.** [D2DOC11 — Enterprise Browser 5.6; D2DOC09 — Enterprise Browser 5.6]

The goal is to choose a supported workflow that meets the requirements during normal operation without an external PC. All findings below use only the supplied technical excerpts. Their version labels identify the documentation, **not the software installed on the reported devices**. A documented component is not proof of a complete integration, and an omitted feature is not proof of an unsupported feature.

## 1. Receive barcode data and symbology without input focus

**Evidence-supported path — partial.** DataWedge Intent Output documents two string fields in **Single Decode Mode**:

- `com.symbol.datawedge.data_string`: acquired barcode characters.
- `com.symbol.datawedge.label_type`: barcode label type.

Enterprise Browser’s `IntentReceiver` settings allow scanned data to reach a JavaScript callback. Together, these identify an integration direction to evaluate: DataWedge Intent Output supplies scan information, and Enterprise Browser provides a JavaScript reception mechanism. The excerpts do not show the complete connection between these interfaces. [D2DOC05 — DataWedge 15.0; D2DOC11 — Enterprise Browser 5.6]

**Evidence-supported limitation.** The supplied field definitions are specifically scoped to Single Decode Mode. They cannot establish the payload format for other decode modes. No explicit restriction concerning input focus is stated in these excerpts. [D2DOC05 — DataWedge 15.0]

**Necessary clarification.** Does “without input focus” mean that no text field is selected while the page remains active, or that results must arrive while the application is inactive? Also clarify the required decode mode, chosen browser/runtime, and intended DataWedge output and receiver configuration.

**Insufficient evidence.** The packet does not explicitly establish focus-independent delivery, demonstrate that both named fields reach the EB JavaScript callback, or provide a Chrome mechanism for receiving these Android intents. The callback path is a candidate; the full “barcode plus symbology without focus” requirement remains unverified.

## 2. Start and stop scanning from on-screen buttons

**Evidence-supported path — partial.** DataWedge’s `SOFT_SCAN_TRIGGER` API is documented to start, stop, or toggle a software scanning trigger. This supplies the device-control operation that a page-button implementation would need to invoke. [D2DOC02 — DataWedge 15.0]

**Evidence-supported limitation.** The API functions only when **Barcode Input is enabled in the active Profile**. Separately, the DCP excerpt requires Barcode Input to be enabled and states that DCP does not appear when the scanner is disabled in the active Profile. These are necessary conditions; satisfying them alone does not establish a working page-button integration. [D2DOC02; D2DOC03 — DataWedge 15.0]

**Necessary clarification.** Identify the installed DataWedge version, active Profile, Barcode Input setting, scanner state, and the intended mechanism by which a button in the selected runtime would issue the command.

**Insufficient evidence.** The packet does not supply the JavaScript-to-command interface for either Chrome or EB, the complete request format, or command-result handling. D2DOC11 documents **receiving** scanned data through a callback; it does not establish a mechanism for **sending** scan-control commands. The DCP excerpts likewise do not establish its complete start/stop behavior or whether it can satisfy the specific requirement for buttons within the page. [D2DOC11 — Enterprise Browser 5.6; D2DOC03 — DataWedge 15.0]

## 3. Handle physical keys, including scanner triggers

**Evidence-supported path — partial.** The EB `captureTrigger()` section identifies an interface relevant to trigger handling. However, the supplied passage describes propagation behavior, not a complete callback or configuration procedure. It therefore supports investigating this interface for scanner triggers, while leaving general physical-key handling unresolved. [D2DOC10 — Enterprise Browser 5.6]

**Evidence-supported limitation.** Trigger presses **cannot be absorbed** through the behavior described in this section; all trigger presses propagate to Enterprise Browser. An implementation must not assume that capturing a trigger consumes it or prevents further processing. This restriction should not be generalized to every possible key-control mechanism. [D2DOC10 — Enterprise Browser 5.6]

**Necessary clarification.** List the exact physical keys and the desired behavior for each: observe the press, assign an application action, suppress an existing action, or control scanning. Identify the actual device and its key configuration.

**Insufficient evidence.** The packet does not establish handling of arbitrary physical keys, available keycodes, remapping, press/release behavior, ordinary browser keyboard-event behavior, or a Chrome equivalent. It also does not establish whether a propagated trigger press will start scanning under the eventual configuration.

## 4. Save application files on Android 13 or later

**Evidence-supported path — partial.** EB documents `EB.RhoFile.OPEN_FOR_APPEND`: it opens a file for output at its end and creates the file if it does not already exist. This establishes a file-writing operation in the EB API. [D2DOC09 — Enterprise Browser 5.6]

**Evidence-supported limitation or condition.** When an EMM client or another third-party application needs access to EB-created files, the supplied guidance says to store those files in `/enterprise/`. This is conditional guidance for that access requirement. It does not establish that every third-party application automatically receives access merely because a file is placed there. [D2DOC13 — Enterprise Browser 5.6]

**Necessary clarification.** Establish the exact Android release/build and EB version, the intended destination, whether files should be appended to or replaced, which applications must read them, and the required persistence behavior.

**Insufficient evidence.** These excerpts do not establish compatibility across Android 13 and all later versions, the applicable permissions, every writable directory, or the complete file lifecycle. They also provide no Chrome file-saving mechanism. The existence of an append operation and a directory recommendation does not establish the entire Android 13+ storage requirement.

## 5. Hide or disable navigation controls and restore them safely

**Evidence-supported path — partial.** Enterprise Home Screen documents programmatic control of Kiosk Mode from an Android application using Android intents. This identifies a candidate device-management component for the requirement. [D2DOC08 — Enterprise Home Screen 8.0]

**Evidence-supported limitation.** The supplied support statement specifically concerns control from an **Android application**. It does not establish a direct web-page interface. No explicit limitation identifying which navigation controls can or cannot be hidden or disabled is supplied. [D2DOC08 — Enterprise Home Screen 8.0]

**Necessary clarification.** Specify the controls involved: application navigation, browser controls, Android navigation buttons or gestures, or another system interface. Distinguish hiding a control from preventing its action. Define who may restore access and what recovery must work after page closure, an application crash, reboot, or loss of connectivity.

**Insufficient evidence.** The packet does not map Kiosk Mode to the requested individual controls, supply the controlling intent details, or document a recovery procedure. **Safe restoration remains unverified.** A generic statement that Kiosk Mode can be controlled is insufficient to prescribe a complete disable-and-restore sequence.

## 6. Transfer configured settings between devices

**Evidence-supported path — partial.** DataWedge documents importing a Config file. This establishes a destination-side import operation that could form part of a transfer workflow. It does not establish the entire transfer process. [D2DOC07 — DataWedge 15.0]

**Evidence-supported limitation.** Importing a Config file **overwrites all DataWedge settings and Profiles previously stored on the destination device**. It must not be represented as a merge or as an operation that preserves existing destination Profiles. [D2DOC07 — DataWedge 15.0]

**Necessary clarification.** Determine whether “settings” means DataWedge settings and Profiles, EB configuration, EHS configuration, or broader device configuration. Record the source and destination device/software versions, whether overwriting destination settings is acceptable, and what must be preserved or recoverable.

**Insufficient evidence.** The packet does not document the source export procedure, file transport, import location, compatibility across models or software versions, selective import, or rollback. It also does not establish transfer procedures for EB or EHS settings, or a completely PC-free settings-transfer workflow. The StageNow client-support statement does not fill those procedural gaps. [D2DOC14 — StageNow 5.22 displayed]

## 7. Switch between OCR and barcode scanning from one page

**Evidence-supported path — partial.** The DataWedge Set Config excerpt identifies **Picklist Mode**, parameter `picklist_mode`, in module `MlKitExModule`, with this mapping:

| Value | Documented meaning |
|---|---|
| `0` | OCR or Barcode — default |
| `1` | OCR Only |
| `2` | Barcode Only |

This provides a documented configuration basis for selecting modes within the **Picklist+OCR** context. It does not, by itself, establish live switching from a web page. [D2DOC01 — DataWedge 15.0]

**Evidence-supported limitation.** For **Zebra Professional-series devices**, the packet states that Free-Form OCR, Picklist+OCR, and NextGen SimulScan Plus require a **Mobility DNA Enterprise license**. Whether that condition applies to any reported device remains unknown because its identity and product series are unverified. The excerpt does not establish licensing requirements for every other device category. [D2DOC04 — DataWedge 15.0]

**Necessary clarification.** Identify the intended OCR workflow—particularly whether it is Picklist+OCR—the actual scanner/imaging hardware, installed software, feature availability, and applicable license status. Specify whether the page must select exclusive modes, use the default “OCR or Barcode” mode, and change modes without a reload or other interruption.

**Insufficient evidence.** The packet does not establish the web-to-configuration call path, when a change takes effect, any required reinitialization, command acknowledgment, OCR result delivery, or compatibility with the target hardware. Value `0` must not be described as guaranteed simultaneous OCR-and-barcode output. Also, `SOFT_SCAN_TRIGGER` is expressly conditioned on Barcode Input; the supplied passage does not establish its use for controlling OCR. [D2DOC01; D2DOC02 — DataWedge 15.0]

## Minimum information required before implementation selection

### A. Confirm device identity and the installed software inventory

Treat **TC22, TC201, and TC501 exactly as unverified reported identifiers**. Do not silently correct them, assign them to a product series, or infer scanner hardware or compatibility from their names.

For each target device, obtain the following inventory:

| Minimum information | Decision it enables |
|---|---|
| Verified product identity, model/SKU, and relevant scanner/imaging hardware | Determines which device and hardware support must actually be established. |
| Exact Android release and build | Defines the environment for storage, key handling, and device-control verification. |
| Installed DataWedge and Chrome versions | Allows evaluation against the intended runtime and the DataWedge documentation actually available. |
| EB and EHS versions, if proposed | Identifies whether the cited EB 5.6 and EHS 8.0 excerpts apply to the proposed deployment. |
| MX version and intent-API access-control configuration, if that feature is used | Determines applicability of the specific access-control prerequisite. |
| Applicable license status and License Manager version | Establishes whether the proposed licensed features can be deployed and activated. |

The packet contains no device compatibility matrix resolving these questions. Matching a documentation version alone would not prove that a particular device/software combination supports the complete workflow.

### B. Keep the MX prerequisite specific to access control

DataWedge provides an administrative option to control access to its intent APIs. The supplied **MX 10.1.1 or later** prerequisite belongs to that **access-control feature**. It must not be presented as the universal minimum MX version for every DataWedge intent API. Clarify whether the feature is enabled and what access is permitted under the actual configuration. [D2DOC06 — DataWedge 15.0 displayed]

### C. Separate the two licensing questions

The packet establishes distinct conditions:

- **Enterprise Browser:** commercial deployment requires an end-user license **for each device**. The Android license-activation requirements list **License Manager 15.0.4 or later pre-installed on supported devices**. Neither an activated license nor device support can be inferred from the existence of this requirement. [D2DOC12 — Enterprise Browser 5.6; supplied page update label September 18, 2026]
- **Specified DataWedge workflow features:** the Mobility DNA Enterprise requirement is conditional on the device being in the **Professional series** and using the named features. That classification and the relevant license status must be established separately. [D2DOC04 — DataWedge 15.0]

### D. Define where the “no external PC” condition applies

The StageNow installation excerpt lists a PC running **Windows 7, 10, or 11** for the desktop installation. Separately, it states that the on-device StageNow client supports Zebra devices running **Android KitKat or higher**. [D2DOC14 — StageNow 5.22 displayed]

These statements distinguish desktop setup from the on-device client. They **do not establish a need to keep a Windows PC present during routine scanning**, and they also **do not prove that provisioning, activation, configuration transfer, and recovery can all be completed without one**. The broad client-support statement does not establish support for every requested feature.

Clarify whether the prohibition applies only to normal operation, as stated, or also to initial setup and later administration.

### E. Resolve the missing integration evidence

Before choosing the implementation, the remaining evidence must establish that the selected runtime can issue the required commands, receive the required data, write files at the intended location, and restore navigation safely on the confirmed devices.

For Chrome, clarify whether an on-device native companion or bridge is acceptable; the packet does not document such an implementation. For EB, the documented reception callback and file API provide concrete starting points, but the missing command interfaces, combined behavior, device compatibility, and recovery procedure still require evidence. **The packet supports identifying these candidates and constraints; it does not yet support declaring either runtime a complete solution.**