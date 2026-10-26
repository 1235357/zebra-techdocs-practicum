"""Fixed public forum paraphrase; no fetch, expert-answer leakage or private inputs."""
from copy import deepcopy

FORUM_CASE_ID = 'ZF-TC52X-MAUI-SERIAL'
_CASE = {'id': 'ZF-TC52X-MAUI-SERIAL', 'question': 'Retrieve a TC52x serial number from a MAUI app when AccessMgr authorization fails.', 'sourceUrl': 'https://developer.zebra.com/content/retrieve-serial-number-zebra-device-0', 'reportedContext': {'deviceModel': 'TC52x (reported, not independently verified)', 'androidVersion': None, 'mxVersion': None, 'oemInfoVersion': None, 'developmentEnvironment': 'MAUI; AccessMgr configuration from inside the app', 'symptoms': 'Empty content-provider cursor; reported Access Manager Status=false and unauthorized-user log', 'futureRequirement': 'Asks about Android 13+; installed Android version is not reported', 'sourceProvenance': 'Public-post paraphrase from user-provided forum screenshots, received 2026-10-23. Live page returned Access Denied on 2026-10-26; no bypass.', 'resolutionStatus': 'Historical expert reply exists; successful resolution and device execution not verified'}, 'missingContext': ['androidVersion', 'mxVersion', 'oemInfoVersion'], 'sourceObservedAt': None}

def forum_case():
    return deepcopy(_CASE)
