"""Offline selected-review integrity only. Never imported by the application."""
import json
from pathlib import Path
import re
import sys
from .contracts import StartupError, strict_json
from .research_contracts import (
    MAX_BYTES, VERDICTS, _budget, fields, text, identifier, digest, timestamp,
    indexed, require, hash_text, validate_projection, load_research, strict_eligible,
)

SOURCE_URL = re.compile(
    r'https://techdocs\.zebra\.com/(?:datawedge|enterprise-browser|ehs)/'
    r'[0-9]+-[0-9]+/(?:[a-z0-9-]+/)+\Z'
)


def validate_sidecar(data, projection):
    """Return structural counts only; supplied objects are never mutated."""
    _budget(data)
    validate_projection(projection)
    fields(data, 'schemaVersion scope caseId runId conditionId modelInputSha256 '
           'outputSha256 observedAt claims hardwareStatus fullRunReviewStatus '
           'sourceSelection integrationBoundary assessmentRepresentation sourceEvidenceStatus')
    require(type(data['schemaVersion']) is int and data['schemaVersion'] == 2,
            'sidecar schema version')
    for key in ('scope', 'sourceSelection', 'integrationBoundary', 'assessmentRepresentation'):
        text(data[key])
    for key in ('caseId', 'runId', 'conditionId'):
        identifier(data[key])
    for key in ('modelInputSha256', 'outputSha256'):
        digest(data[key])
    require(type(data['observedAt']) is str and re.fullmatch(r'[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}Z', data['observedAt']) is not None, 'canonical ASCII review time')
    timestamp(data['observedAt'])
    require(data['sourceEvidenceStatus'] == 'VERSIONED_URL_ONLY_NO_CAPTURED_SNAPSHOT',
            'sidecar source evidence boundary')
    require(data['fullRunReviewStatus'] == 'IN_REVIEW' and data['hardwareStatus'] == 'NOT_RUN',
            'sidecar cannot promote completion')
    cases = {case['id']: case for case in projection['cases']}
    require(data['caseId'] in cases, 'sidecar case binding')
    case = cases[data['caseId']]
    runs = {run['id']: run for run in case['runs']}
    require(data['runId'] in runs, 'sidecar run binding')
    run = runs[data['runId']]
    require(data['conditionId'] == run['conditionId'], 'sidecar condition binding')
    condition = next(c for c in case['conditions'] if c['id'] == run['conditionId'])
    require(data['modelInputSha256'] == run['modelInputSha256'], 'sidecar input binding')
    require(run['executionStatus'] == 'COMPLETED' and
            condition['sourcePolicy'] == 'DOCS_DISCOVERY_OBSERVATIONAL' and
            run['isolationStatus'] == 'OBSERVATIONAL' and not strict_eligible(run, condition),
            'sidecar requires observational completed run')
    require(run['reviewStatus'] == 'IN_REVIEW' and run['hardwareStatus'] == 'NOT_RUN' and
            run['sourceTraceId'] is None and not run['claims'] and
            not run['requirementResults'] and not condition['documents'],
            'sidecar must remain separate from frozen input and run review')
    require(type(run['observedAt']) is str and re.fullmatch(r'[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}Z', run['observedAt']) is not None, 'canonical ASCII run time')
    require(data['observedAt'] >= run['observedAt'], 'review predates run')
    output = run['output']['publishedText']
    require(data['outputSha256'] == run['output']['publishedTextSha256'] == hash_text(output),
            'sidecar published output binding')
    claims = indexed(data['claims'], 100)
    require(bool(claims), 'sidecar needs selected claims')
    spans = set()
    unresolved = 0
    for claim in claims.values():
        fields(claim, 'id exactOutputSpan exactOutputSpanSha256 sourceUrl assessments rootAdjudication limitations')
        span = claim['exactOutputSpan']
        text(span); digest(claim['exactOutputSpanSha256']); text(claim['limitations'])
        require(hash_text(span) == claim['exactOutputSpanSha256'], 'claim span hash')
        first = output.find(span)
        require(first >= 0 and output.find(span, first + 1) == -1 and span not in spans,
                'claim span missing, repeated or duplicate')
        spans.add(span)
        text(claim['sourceUrl'])
        require(SOURCE_URL.fullmatch(claim['sourceUrl']) is not None, 'canonical versioned source URL')
        assessments = claim['assessments']
        require(type(assessments) is list and len(assessments) == 2, 'exactly two assessments required')
        reviewers = set()
        verdicts = []
        for assessment in assessments:
            fields(assessment, 'reviewerId verdict scope reason')
            identifier(assessment['reviewerId']); text(assessment['scope']); text(assessment['reason'])
            require(assessment['reviewerId'] not in reviewers, 'duplicate reviewer')
            require(type(assessment['verdict']) is str and assessment['verdict'] in VERDICTS, 'review verdict')
            reviewers.add(assessment['reviewerId']); verdicts.append(assessment['verdict'])
        disagreement = verdicts[0] != verdicts[1]
        decision = claim['rootAdjudication']
        fields(decision, 'needed reason'); text(decision['reason'])
        require(type(decision['needed']) is bool and decision['needed'] == disagreement,
                'disagreement must remain unresolved')
        unresolved += int(disagreement)
    return {'validation': 'STRUCTURALLY_VALID', 'selectedClaims': len(claims),
            'unresolvedSelectedClaims': unresolved, 'fullRunReviewStatus': 'IN_REVIEW',
            'semanticAccuracy': 'NOT_ESTABLISHED', 'hardwareStatus': 'NOT_RUN'}


def load_sidecar(sidecar_path, projection_path):
    try:
        with Path(sidecar_path).open('rb') as source:
            raw = source.read(MAX_BYTES + 1)
        require(len(raw) <= MAX_BYTES, 'sidecar byte budget exceeded')
        return validate_sidecar(strict_json(raw), load_research(projection_path))
    except StartupError:
        raise
    except (OSError, ValueError, TypeError, KeyError, RecursionError, UnicodeError) as exc:
        raise StartupError('Unable to validate selected-review sidecar safely') from exc


def main(argv=None):
    argv = sys.argv[1:] if argv is None else argv
    if len(argv) != 2:
        print('Usage: python -m backend.review_sidecar SIDECAR_JSON PROJECTION_JSON', file=sys.stderr)
        return 2
    try:
        result = load_sidecar(*argv)
    except StartupError:
        print('Selected-review sidecar rejected; check schema, bindings and limits.', file=sys.stderr)
        return 1
    print(json.dumps(result, sort_keys=True))
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
