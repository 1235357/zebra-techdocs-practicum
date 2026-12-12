// Bounded replay of one public case in deliverables/Zebra_EMC_Run_Audit.json.
// The current gate reconstructs the exact archived excerpts, not a new model reply.
// No author identifiers, full audit, provider metadata, credentials, or network requests.
import {buildEvidenceAnswer,EVIDENCE_ANSWER_PROVENANCE,readEvidenceAnswer} from './domain-skills.mjs';

const RECORDED_CASE = {
  "id": "F-9d205db051f7",
  "title": "Debugging Enterprise Browser 1.4 on TC8000 with Chrome",
  "forum_url": "https://developer.zebra.com/thread/32127",
  "edition": "Reported enterprise browser 1.4",
  "questionSha256": "c6989eb0783d18d73be60eabc05e821edc61c6496415e78cce63ac3cbe830c55",
  "reportedProduct": "enterprise browser",
  "reportedVersion": "1.4",
  "answerability": "PARTIAL",
  "finalDisposition": "NO_CHANGE_CANDIDATE",
  "primaryTheme": "NO_DOCUMENTATION_CHANGE_NEEDED",
  "humanFindApply": "DIRECT_AND_COMPLETE",
  "hasExactEditionEvidence": true,
  "ambiguousPlatform": false,
  "evidence": [
    {
      "id": "E1",
      "sourceScope": "EXACT_EDITION_CANDIDATE",
      "url": "https://techdocs.zebra.com/enterprise-browser/1-4/guide/debuggingjs/#usingremotedebuginspector",
      "facts": "The Remote Debug Inspector tool is for debugging apps running on Zebra Windows Mobile/CE devices"
    },
    {
      "id": "E2",
      "sourceScope": "EXACT_EDITION_CANDIDATE",
      "url": "https://techdocs.zebra.com/enterprise-browser/1-4/guide/debuggingjs/#overview",
      "facts": "This guide includes instructions for enabling debugging on an Android device"
    },
    {
      "id": "E3",
      "sourceScope": "EXACT_EDITION_CANDIDATE",
      "url": "https://techdocs.zebra.com/enterprise-browser/1-4/guide/debuggingjs/#debuggingwithweinre",
      "facts": "Weinre is a must-have developer tool for testing and debugging JavaScript Enterprise Browser application."
    }
  ],
  "verifiedClaims": [
    {
      "quotesValid": true,
      "criticVerdict": "SUPPORTED",
      "citations": [
        {
          "evidenceId": "E1",
          "valid": true,
          "sourceScope": "EXACT_EDITION_CANDIDATE",
          "url": "https://techdocs.zebra.com/enterprise-browser/1-4/guide/debuggingjs/#usingremotedebuginspector",
          "quote": "The Remote Debug Inspector tool is for debugging apps running on Zebra Windows Mobile/CE devices",
          "factsRawStart": 0,
          "factsRawEnd": 96
        }
      ]
    },
    {
      "quotesValid": true,
      "criticVerdict": "SUPPORTED",
      "citations": [
        {
          "evidenceId": "E2",
          "valid": true,
          "sourceScope": "EXACT_EDITION_CANDIDATE",
          "url": "https://techdocs.zebra.com/enterprise-browser/1-4/guide/debuggingjs/#overview",
          "quote": "This guide includes instructions for enabling debugging on an Android device",
          "factsRawStart": 0,
          "factsRawEnd": 76
        }
      ]
    },
    {
      "quotesValid": true,
      "criticVerdict": "SUPPORTED",
      "citations": [
        {
          "evidenceId": "E3",
          "valid": true,
          "sourceScope": "EXACT_EDITION_CANDIDATE",
          "url": "https://techdocs.zebra.com/enterprise-browser/1-4/guide/debuggingjs/#debuggingwithweinre",
          "quote": "Weinre is a must-have developer tool for testing and debugging JavaScript Enterprise Browser application.",
          "factsRawStart": 0,
          "factsRawEnd": 105
        }
      ]
    }
  ]
};

export function makeRecordedExample() {
  const entry=JSON.parse(JSON.stringify(RECORDED_CASE));
  entry.cautiousAnswer=[...buildEvidenceAnswer(entry).keys()].join('\n\n');
  entry.cautiousAnswerProvenance=EVIDENCE_ANSWER_PROVENANCE;
  if(!readEvidenceAnswer(entry)) throw Error('Recorded evidence replay failed');
  return {status:'COMPLETED_PENDING_HUMAN_REVIEW',caseLedger:[entry],humanReviews:[],skippedCases:[]};
}
