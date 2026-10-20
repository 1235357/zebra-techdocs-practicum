export const caseCards = [
  {
    "id": "DW-SO-69180232",
    "sourceURL": "https://stackoverflow.com/questions/69180232/zebra-datawedge-6-2-24-enable-disable-not-working-on-zebra-tc75",
    "sourceKind": "PUBLIC_STACK_OVERFLOW",
    "partition": "development",
    "role": "UNKNOWN",
    "taskSummary": "Enable or disable scanning using the sample on a TC75.",
    "reportedContext": {
      "deviceModel": "TC75",
      "androidVersion": "5.1.1",
      "installedDataWedgeVersion": "6.2.24",
      "reportedApiVersion": null,
      "developmentEnvironment": null
    },
    "expected": "Control scanning through the sample application.",
    "actual": "The enable/disable sample and profile creation API reportedly do not work.",
    "collectionOmissions": [
      "linked_code",
      "revision_history"
    ],
    "missingContext": [
      "reportedApiVersion",
      "developmentEnvironment"
    ],
    "attribution": "Task-level paraphrase of a public Stack Overflow question; follow the source link for the original.",
    "provenance": {
      "sourceCaseSetVersion": "dw-public-dev-2026-10-18-v1",
      "sourceObservedAt": "2026-10-18T17:52:52.000Z",
      "summaryType": "TASK_LEVEL_PARAPHRASE",
      "populationAcceptance": "PENDING"
    }
  },
  {
    "id": "DW-SO-67463829",
    "sourceURL": "https://stackoverflow.com/questions/67463829/how-to-receive-android-intent-from-zebra-tc21-scanner-in-delphi-10-4-1-applicati",
    "sourceKind": "PUBLIC_STACK_OVERFLOW",
    "partition": "development",
    "role": "UNKNOWN",
    "taskSummary": "Receive scan results in a Delphi application on a TC21.",
    "reportedContext": {
      "deviceModel": "TC21",
      "androidVersion": "10",
      "installedDataWedgeVersion": "8.2.60",
      "reportedApiVersion": null,
      "developmentEnvironment": "Delphi 10.4.1"
    },
    "expected": "Invoke the application handler with scanned data.",
    "actual": "The scanner beeps, but the application handler reportedly does not run.",
    "collectionOmissions": [
      "full_inline_code",
      "revision_history"
    ],
    "missingContext": [
      "reportedApiVersion"
    ],
    "attribution": "Task-level paraphrase of a public Stack Overflow question; follow the source link for the original.",
    "provenance": {
      "sourceCaseSetVersion": "dw-public-dev-2026-10-18-v1",
      "sourceObservedAt": "2026-10-18T17:52:52.000Z",
      "summaryType": "TASK_LEVEL_PARAPHRASE",
      "populationAcceptance": "PENDING"
    }
  },
  {
    "id": "DW-SO-63054714",
    "sourceURL": "https://stackoverflow.com/questions/63054714/profile-is-created-but-there-are-no-apps-associated-in-datawedge-zebra-tc25",
    "sourceKind": "PUBLIC_STACK_OVERFLOW",
    "partition": "development",
    "role": "UNKNOWN",
    "taskSummary": "Associate an application with a programmatically created DataWedge profile.",
    "reportedContext": {
      "deviceModel": "TC25",
      "androidVersion": null,
      "installedDataWedgeVersion": "7.0.4",
      "reportedApiVersion": null,
      "developmentEnvironment": "Kotlin"
    },
    "expected": "Create a profile that sends scans to the application.",
    "actual": "The created profile reportedly has no app association; manual association changes the behavior.",
    "collectionOmissions": [
      "full_inline_code",
      "linked_code",
      "screenshot",
      "revision_history"
    ],
    "missingContext": [
      "androidVersion",
      "reportedApiVersion"
    ],
    "attribution": "Task-level paraphrase of a public Stack Overflow question; follow the source link for the original.",
    "provenance": {
      "sourceCaseSetVersion": "dw-public-dev-2026-10-18-v1",
      "sourceObservedAt": "2026-10-18T17:52:52.000Z",
      "summaryType": "TASK_LEVEL_PARAPHRASE",
      "populationAcceptance": "PENDING"
    }
  },
  {
    "id": "DW-SO-76280041",
    "sourceURL": "https://stackoverflow.com/questions/76280041/zebra-datawedge-how-to-trigger-a-scan-from-code",
    "sourceKind": "PUBLIC_STACK_OVERFLOW",
    "partition": "development",
    "role": "UNKNOWN",
    "taskSummary": "Start scanning from an on-screen button on an MC33X.",
    "reportedContext": {
      "deviceModel": "MC33X",
      "androidVersion": null,
      "installedDataWedgeVersion": null,
      "reportedApiVersion": null,
      "developmentEnvironment": null
    },
    "expected": "Explore button-triggered and automatic or continuous scanning.",
    "actual": "The physical trigger reportedly works; software-trigger behavior is not established.",
    "collectionOmissions": [
      "revision_history"
    ],
    "missingContext": [
      "androidVersion",
      "installedDataWedgeVersion",
      "reportedApiVersion",
      "developmentEnvironment"
    ],
    "attribution": "Task-level paraphrase of a public Stack Overflow question; follow the source link for the original.",
    "provenance": {
      "sourceCaseSetVersion": "dw-public-dev-2026-10-18-v1",
      "sourceObservedAt": "2026-10-18T17:52:52.000Z",
      "summaryType": "TASK_LEVEL_PARAPHRASE",
      "populationAcceptance": "PENDING"
    }
  },
  {
    "id": "DW-SO-58771736",
    "sourceURL": "https://stackoverflow.com/questions/58771736/how-to-disable-keystroke-output-in-zebra-tc51",
    "sourceKind": "PUBLIC_STACK_OVERFLOW",
    "partition": "development",
    "role": "UNKNOWN",
    "taskSummary": "Route successive scans into different application text fields.",
    "reportedContext": {
      "deviceModel": "TC51",
      "androidVersion": null,
      "installedDataWedgeVersion": null,
      "reportedApiVersion": "6.8.50",
      "developmentEnvironment": "Java syntax in posted snippet"
    },
    "expected": "Control scan destinations instead of using the focused field.",
    "actual": "Scans reportedly enter the focused field and the attempt to disable keystroke output has no effect.",
    "collectionOmissions": [
      "full_inline_code",
      "revision_history"
    ],
    "missingContext": [
      "androidVersion",
      "installedDataWedgeVersion"
    ],
    "attribution": "Task-level paraphrase of a public Stack Overflow question; follow the source link for the original.",
    "provenance": {
      "sourceCaseSetVersion": "dw-public-dev-2026-10-18-v1",
      "sourceObservedAt": "2026-10-18T17:52:52.000Z",
      "summaryType": "TASK_LEVEL_PARAPHRASE",
      "populationAcceptance": "PENDING"
    }
  }
];
export const experimentState = {
  "asOf": "2026-10-20T17:34:00.000Z",
  "scope": "PUBLIC_DEVELOPMENT_PREVIEW",
  "conditions": {
    "A_question_only": {
      "status": "NOT_RUN"
    },
    "B_given_evidence": {
      "status": "NOT_RUN"
    },
    "C_retrieval": {
      "status": "NOT_RUN"
    }
  },
  "metrics": {
    "effectSize": null,
    "accuracy": null,
    "latencyMs": null,
    "cost": null,
    "scores": null
  }
};
