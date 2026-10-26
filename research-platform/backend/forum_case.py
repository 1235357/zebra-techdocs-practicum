"""Fixed public forum paraphrase; no fetch, expert-answer leakage or private inputs."""
from copy import deepcopy

FORUM_CASE_ID = 'ZF-TC52X-MAUI-SERIAL'
_CASE = {'id': 'ZF-TC52X-MAUI-SERIAL', 'question': 'Retrieve a TC52x serial number from a MAUI app when AccessMgr authorization fails.', 'sourceUrl': 'https://developer.zebra.com/content/retrieve-serial-number-zebra-device-0', 'reportedContext': {'deviceModel': 'TC52x (reported, not independently verified)', 'androidVersion': None, 'mxVersion': None, 'oemInfoVersion': None, 'developmentEnvironment': 'MAUI; AccessMgr configuration from inside the app', 'symptoms': 'Empty content-provider cursor; reported Access Manager Status=false and unauthorized-user log', 'futureRequirement': 'Asks about Android 13+; installed Android version is not reported', 'sourceProvenance': 'Public-post paraphrase from user-provided forum screenshots, received 2026-10-23. Live page returned Access Denied on 2026-10-26; no bypass.', 'resolutionStatus': 'Historical expert reply exists; successful resolution and device execution not verified'}, 'missingContext': ['androidVersion', 'mxVersion', 'oemInfoVersion'], 'sourceObservedAt': None}

def forum_case():
    return deepcopy(_CASE)

WEB_CASE_ID = 'ZF-WEB-INTEGRATION'
_WEB_CASE = {'id': 'ZF-WEB-INTEGRATION', 'question': 'Assess a Zebra Android web app: Chrome or Enterprise Browser for seven device-integration requirements.', 'sourceUrl': 'https://developer.zebra.com/content/zebra-android-web-application-development-datawedge-and-enterprise-browser-integration-1', 'reportedContext': {'deviceModel': 'TC22, TC201, TC501 as written; identifiers and compatibility not verified', 'androidVersion': None, 'developmentEnvironment': 'Standard Android Chrome preferred; Enterprise Browser considered', 'integrationNeeds': 'Scan data and symbology without focus; on-screen scan controls; physical keys; file access; navigation controls; configuration transfer; OCR/barcode switching', 'operatingConstraint': 'Normal device operation should not require an external PC or Windows application', 'sourceProvenance': 'User supplied complete rendered public-thread export on 2026-10-26. Original post and three historical replies are preserved separately; replies are not model results or validated solutions.', 'resolutionStatus': 'No independent device test, customer acceptance or verified final resolution'}, 'missingContext': ['androidVersion', 'installedDataWedgeVersion', 'enterpriseBrowserVersion', 'mxVersion', 'licensing'], 'sourceObservedAt': None}

def web_case():
    return deepcopy(_WEB_CASE)
