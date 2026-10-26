"""Closed, bounded offline research projection. Attestations are not proof of truth."""
from datetime import datetime
from hashlib import sha256
from pathlib import Path
import re
from urllib.parse import urlsplit
from .contracts import StartupError, strict_json, canonical_json

MAX_BYTES = 2 * 1024 * 1024
CONTEXT_KEYS = ('deviceModels', 'androidVersion', 'mxVersion', 'dataWedgeVersion', 'enterpriseBrowserVersion', 'scannerHardware', 'ocrTypeAndLicense', 'managementPolicy', 'operatingConstraint')
VERDICTS = {'SUPPORTED', 'CONTRADICTED', 'INSUFFICIENT_EVIDENCE', 'NOT_APPLICABLE'}

def require(ok, message):
    if not ok:
        raise StartupError('Research projection: ' + message)

def fields(obj, names):
    require(type(obj) is dict and set(obj) == set(names.split()), 'closed fields: ' + names)

def text(value, nullable=False, limit=65536):
    require((nullable and value is None) or (type(value) is str and bool(value.strip()) and len(value.encode('utf-8')) <= limit), 'invalid text')

def identifier(value):
    require(type(value) is str and re.fullmatch(r'[A-Za-z0-9_-]{1,120}', value) is not None, 'invalid ID')

def digest(value):
    require(type(value) is str and re.fullmatch(r'[0-9a-f]{64}', value) is not None, 'invalid SHA256')

def hash_text(value):
    return sha256(value.encode('utf-8')).hexdigest()

def timestamp(value, nullable=False):
    if nullable and value is None:
        return
    require(type(value) is str and re.fullmatch(r'[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}Z', value) is not None, 'invalid UTC time')
    try:
        datetime.strptime(value, '%Y-%m-%dT%H:%M:%SZ')
    except ValueError as exc:
        raise StartupError('Research projection: invalid date') from exc

def array(value, limit=200):
    require(type(value) is list and len(value) <= limit, 'invalid array bound')

def indexed(value, limit=200):
    array(value, limit)
    result = {}
    for obj in value:
        require(type(obj) is dict and 'id' in obj, 'missing object ID')
        identifier(obj['id'])
        require(obj['id'] not in result, 'duplicate ID')
        result[obj['id']] = obj
    return result

def refs(value, registry):
    array(value)
    require(all(type(v) is str for v in value) and len(set(value)) == len(value), 'duplicate/invalid reference')
    require(all(v in registry for v in value), 'dangling reference')

def assemble_model_input(question, instructions, documents):
    return instructions + '\n\nQUESTION (PUBLIC PARAPHRASE)\n' + question + '\n\nOFFICIAL DOCUMENT PACKET\n' + canonical_json(documents)

def _budget(value):
    stack, count = [(value, 0)], 0
    while stack:
        node, depth = stack.pop()
        count += 1
        require(depth <= 16 and count <= 10000, 'depth/node budget exceeded')
        if type(node) is dict:
            for key, item in node.items():
                text(key)
                stack.append((item, depth + 1))
        elif type(node) is list:
            array(node)
            stack.extend((item, depth + 1) for item in node)
        elif type(node) is str:
            require(len(node.encode('utf-8')) <= 65536, 'text budget exceeded')
        else:
            require(node is None or type(node) in (bool, int), 'invalid scalar')

def validate_projection(data):
    _budget(data)
    require(type(data) is dict, 'projection object')
    version = data.get('schemaVersion')
    require(type(version) is int and version in (1, 2), 'schema version')
    root_fields = 'schemaVersion publicationReceipts executionReceipts sourceTraceReceipts cases'
    fields(data, root_fields + (' documentPublicationBindings' if version == 2 else ''))
    publications = indexed(data['publicationReceipts'])
    executions = indexed(data['executionReceipts'])
    traces = indexed(data['sourceTraceReceipts'])
    cases = indexed(data['cases'], 20)
    for receipt in publications.values():
        fields(receipt, 'id status scope artifactSha256s authorityBasis')
        require(receipt['status'] == 'APPROVED' and receipt['scope'] in {'PUBLIC_PARAPHRASE', 'PUBLIC_DOCUMENT', 'PUBLIC_OUTPUT'}, 'publication approval')
        text(receipt['authorityBasis'])
        hashes = receipt['artifactSha256s']
        array(hashes)
        for h in hashes:
            digest(h)
        require(bool(hashes) and len(set(hashes)) == len(hashes), 'publication hash list')
    def published(ref, scope, hashes):
        identifier(ref)
        require(ref in publications, 'missing publication receipt')
        receipt = publications[ref]
        require(receipt['scope'] == scope and set(hashes) <= set(receipt['artifactSha256s']), 'publication scope/hash mismatch')
    bindings = {}
    consumed_bindings = set()
    if version == 2:
        records = indexed(data['documentPublicationBindings'])
        require(bool(records), 'external bindings must not be empty')
        for binding in records.values():
            fields(binding, 'id caseId conditionId documentId contentSha256 documentSnapshotSha256 publicationReviewId')
            for key in ('caseId', 'conditionId', 'documentId'):
                identifier(binding[key])
            digest(binding['contentSha256']); digest(binding['documentSnapshotSha256'])
            target = (binding['caseId'], binding['conditionId'], binding['documentId'])
            require(target not in bindings, 'duplicate document binding target')
            published(binding['publicationReviewId'], 'PUBLIC_DOCUMENT',
                      [binding['contentSha256'], binding['documentSnapshotSha256']])
            bindings[target] = binding
    for receipt in executions.values():
        fields(receipt, 'id caseId conditionId modelInputSha256 originalOutputSha256 observedAt reviewerId recordStatus')
        for key in ('caseId', 'conditionId', 'reviewerId'):
            identifier(receipt[key])
        digest(receipt['modelInputSha256'])
        if receipt['originalOutputSha256'] is not None:
            digest(receipt['originalOutputSha256'])
        timestamp(receipt['observedAt'])
        require(receipt['recordStatus'] == 'OFFLINE_REVIEWED', 'execution attestation')
    for trace in traces.values():
        fields(trace, 'id executionEvidenceId sourcePolicy reviewerId traceStatus')
        identifier(trace['reviewerId'])
        require(trace['executionEvidenceId'] in executions, 'dangling trace execution')
        require(trace['sourcePolicy'] in {'FIXED_DOCS_ONLY', 'DOCS_DISCOVERY_OBSERVATIONAL'}, 'trace policy')
        require(trace['traceStatus'] in {'NO_EXTERNAL_RETRIEVAL_OBSERVED', 'DISCOVERY_OBSERVATIONAL', 'CONTAMINATED'}, 'trace status')
    for case in cases.values():
        fields(case, 'id title question questionSha256 questionRepresentation sourceKind sourceVerification sourceObservedAt requirements reportedContext missingContext conditions runs recommendations publicationReviewId')
        text(case['title']); text(case['question']); digest(case['questionSha256'])
        require(case['questionSha256'] == hash_text(case['question']), 'question hash')
        require(case['questionRepresentation'] == 'PUBLIC_PARAPHRASE' and case['sourceKind'] == 'USER_PROVIDED_PUBLIC_FORUM_TEXT' and case['sourceVerification'] == 'NOT_INDEPENDENTLY_VERIFIED' and case['sourceObservedAt'] is None, 'source classification')
        requirements = indexed(case['requirements'], 7)
        require(set(requirements) == {'S1', 'S2', 'S3', 'S4', 'S5', 'S6', 'S7'}, 'seven requirements required')
        for req in requirements.values():
            fields(req, 'id text'); text(req['text'])
        fields(case['reportedContext'], ' '.join(CONTEXT_KEYS))
        for value in case['reportedContext'].values():
            text(value, nullable=True, limit=500)
        require(case['missingContext'] == [k for k in CONTEXT_KEYS if case['reportedContext'][k] is None], 'missing context order')
        conditions = indexed(case['conditions'], 20)
        runs = indexed(case['runs'], 20)
        for condition in conditions.values():
            fields(condition, 'id label questionSha256 sourcePolicy externalRetrievalAllowed neutralInstructions documents documentPacketSha256 modelInputText modelInputSha256 preparationStatus')
            text(condition['label']); text(condition['neutralInstructions']); text(condition['modelInputText'])
            require(condition['questionSha256'] == case['questionSha256'], 'condition question binding')
            policy = condition['sourcePolicy']
            require(policy in {'FIXED_DOCS_ONLY', 'DOCS_DISCOVERY_OBSERVATIONAL'}, 'source policy')
            require(condition['externalRetrievalAllowed'] is (policy == 'DOCS_DISCOVERY_OBSERVATIONAL'), 'retrieval policy')
            documents = indexed(condition['documents'], 100)
            for doc in documents.values():
                fields(doc, 'id url documentVersion observedAt contentText contentSha256 publicationReviewId')
                for key in ('url', 'documentVersion', 'contentText'):
                    text(doc[key])
                url = doc['url']; parsed = urlsplit(url)
                require(not any(c.isspace() or ord(c) < 32 for c in url) and '\\' not in url and parsed.scheme == 'https' and parsed.hostname == 'techdocs.zebra.com' and parsed.username is None and parsed.password is None and parsed.port in (None, 443), 'unapproved source URL')
                timestamp(doc['observedAt']); digest(doc['contentSha256'])
                require(doc['contentSha256'] == hash_text(doc['contentText']), 'document hash')
                target = (case['id'], condition['id'], doc['id'])
                if version == 1 or doc['publicationReviewId'] is not None:
                    require(target not in bindings, 'inline document cannot have external binding')
                    published(doc['publicationReviewId'], 'PUBLIC_DOCUMENT', [doc['contentSha256']])
                else:
                    require(version == 2 and target in bindings, 'missing external document binding')
                    binding = bindings[target]
                    require(binding['contentSha256'] == doc['contentSha256'] and
                            binding['documentSnapshotSha256'] == hash_text(canonical_json(doc)),
                            'external document snapshot/hash mismatch')
                    consumed_bindings.add(target)
            require(condition['documentPacketSha256'] == hash_text(canonical_json(condition['documents'])), 'document packet hash')
            assembled = assemble_model_input(case['question'], condition['neutralInstructions'], condition['documents'])
            require(condition['modelInputText'] == assembled and condition['modelInputSha256'] == hash_text(assembled), 'model input assembly/hash')
            require(condition['preparationStatus'] == ('DOCUMENTS_PENDING' if policy == 'FIXED_DOCS_ONLY' and not documents else 'PREPARED'), 'preparation status')
        published(case['publicationReviewId'], 'PUBLIC_PARAPHRASE', [case['questionSha256']] + [c['modelInputSha256'] for c in conditions.values()])
        for run in runs.values():
            _validate_run(run, case, conditions, requirements, executions, traces, published)
        for recommendation in indexed(case['recommendations']).values():
            fields(recommendation, 'id kind text basisRunIds basisClaimIds status')
            text(recommendation['text'])
            require(recommendation['kind'] in {'DOC_DISCOVERY', 'DOC_CLARITY', 'MISSING_EVIDENCE', 'MODEL_BEHAVIOR', 'RUNTIME_CHECK'} and recommendation['status'] in {'PROPOSED', 'REVIEWED'}, 'recommendation enum')
            refs(recommendation['basisRunIds'], runs)
            array(recommendation['basisClaimIds'])
            seen = set()
            for basis in recommendation['basisClaimIds']:
                fields(basis, 'runId claimId')
                require(basis['runId'] in runs, 'recommendation run')
                claim_map = {c['id']: c for c in runs[basis['runId']]['claims']}
                require(basis['claimId'] in claim_map, 'recommendation claim')
                pair = (basis['runId'], basis['claimId'])
                require(pair not in seen, 'duplicate recommendation basis'); seen.add(pair)
                if recommendation['status'] == 'REVIEWED':
                    require(basis['runId'] in recommendation['basisRunIds'] and effective_verdict(claim_map[basis['claimId']]) is not None, 'unresolved recommendation basis')
            if recommendation['status'] == 'REVIEWED':
                require(bool(recommendation['basisRunIds']) and bool(seen) and all(runs[r]['executionStatus'] == 'COMPLETED' for r in recommendation['basisRunIds']), 'reviewed recommendation needs completed evidence')
    require(consumed_bindings == set(bindings), 'unconsumed document bindings')
    for receipt in executions.values():
        require(receipt['caseId'] in cases, 'execution case reference')
        conditions = {c['id']: c for c in cases[receipt['caseId']]['conditions']}
        require(receipt['conditionId'] in conditions and receipt['modelInputSha256'] == conditions[receipt['conditionId']]['modelInputSha256'], 'execution condition binding')
    for trace in traces.values():
        receipt = executions[trace['executionEvidenceId']]
        condition = next(c for c in cases[receipt['caseId']]['conditions'] if c['id'] == receipt['conditionId'])
        require(trace['sourcePolicy'] == condition['sourcePolicy'], 'trace receipt policy binding')
    return data

def effective_verdict(claim):
    review = claim['review']; assessments = review['assessments']
    if len(assessments) != 2:
        return None
    if assessments[0]['verdict'] == assessments[1]['verdict']:
        return assessments[0]['verdict']
    return review['adjudication']['verdict'] if review['adjudication'] else None

def strict_eligible(run, condition):
    return condition['sourcePolicy'] == 'FIXED_DOCS_ONLY' and run['executionStatus'] == 'COMPLETED' and run['isolationStatus'] == 'VERIFIED_INPUT_ONLY' and not run['exclusionReasons']

def _validate_run(run, case, conditions, requirements, executions, traces, published):
    fields(run, 'id caseId conditionId modelInputSha256 executionStatus isolationStatus reviewStatus hardwareStatus observedAt providerDisplay modelDisplay exactModelVersion visibleSettings output executionEvidenceId sourceTraceId claims requirementResults exclusionReasons')
    require(run['caseId'] == case['id'] and run['conditionId'] in conditions, 'run case/condition')
    condition = conditions[run['conditionId']]
    require(run['modelInputSha256'] == condition['modelInputSha256'], 'run input binding')
    status = run['executionStatus']
    require(status in {'NOT_RUN', 'COMPLETED', 'ACCESS_BLOCKED', 'ERROR', 'CANCELLED'}, 'execution status')
    require(run['isolationStatus'] in {'NOT_AUDITED', 'VERIFIED_INPUT_ONLY', 'OBSERVATIONAL', 'CONTAMINATED'} and run['reviewStatus'] in {'NOT_REVIEWED', 'IN_REVIEW', 'REVIEWED', 'UNRESOLVED'} and run['hardwareStatus'] == 'NOT_RUN', 'run state enum')
    fields(run['visibleSettings'], 'temperature seed tools historyIsolation')
    for value in run['visibleSettings'].values():
        text(value, nullable=True)
    for key in ('providerDisplay', 'modelDisplay', 'exactModelVersion'):
        text(run[key], nullable=True)
    array(run['exclusionReasons'])
    for reason in run['exclusionReasons']:
        text(reason)
    claims = indexed(run['claims'], 100)
    array(run['requirementResults'], 7)
    if status == 'NOT_RUN':
        require(all(run[k] is None for k in ('observedAt', 'providerDisplay', 'modelDisplay', 'exactModelVersion', 'output', 'executionEvidenceId', 'sourceTraceId')) and all(v is None for v in run['visibleSettings'].values()) and not claims and not run['requirementResults'] and not run['exclusionReasons'] and run['isolationStatus'] == 'NOT_AUDITED' and run['reviewStatus'] == 'NOT_REVIEWED', 'NOT_RUN cannot contain observations')
        return
    timestamp(run['observedAt'])
    require(condition['preparationStatus'] == 'PREPARED', 'cannot execute pending condition')
    if status == 'COMPLETED':
        text(run['providerDisplay']); text(run['modelDisplay'])
        output = run['output']
        fields(output, 'publishedText publishedTextSha256 originalOutputSha256 representation completeness redactionNote publicationReviewId')
        text(output['publishedText']); digest(output['publishedTextSha256']); digest(output['originalOutputSha256'])
        require(output['publishedTextSha256'] == hash_text(output['publishedText']), 'output hash')
        require(output['representation'] in {'VERBATIM', 'REDACTED'} and output['completeness'] in {'COMPLETE', 'PARTIAL'}, 'output enum')
        if output['representation'] == 'VERBATIM':
            require(output['originalOutputSha256'] == output['publishedTextSha256'] and output['redactionNote'] is None, 'verbatim original mismatch')
        else:
            text(output['redactionNote'])
        published(output['publicationReviewId'], 'PUBLIC_OUTPUT', [output['publishedTextSha256']])
        require(run['executionEvidenceId'] is not None, 'completed execution receipt required')
    else:
        require(run['output'] is None and not claims and not run['requirementResults'] and run['reviewStatus'] == 'NOT_REVIEWED' and bool(run['exclusionReasons']), 'failed/cancelled attempt state')
    receipt_id = run['executionEvidenceId']
    if receipt_id is not None:
        require(receipt_id in executions, 'execution receipt reference')
        receipt = executions[receipt_id]
        require(all(receipt[k] == run[k] for k in ('caseId', 'conditionId', 'modelInputSha256', 'observedAt')), 'execution receipt identity/time')
        require(receipt['originalOutputSha256'] == (run['output']['originalOutputSha256'] if run['output'] else None), 'execution original hash')
    trace_id = run['sourceTraceId']
    trace = None
    if trace_id is not None:
        require(trace_id in traces and receipt_id is not None, 'trace reference')
        trace = traces[trace_id]
        require(trace['executionEvidenceId'] == receipt_id and trace['sourcePolicy'] == condition['sourcePolicy'], 'trace belongs to different execution/policy')
        if trace['traceStatus'] == 'CONTAMINATED':
            require(run['isolationStatus'] == 'CONTAMINATED' and bool(run['exclusionReasons']), 'contamination exclusion required')
    if run['isolationStatus'] == 'CONTAMINATED':
        require(bool(run['exclusionReasons']), 'contaminated exclusion required')
    if run['isolationStatus'] == 'VERIFIED_INPUT_ONLY':
        require(trace is not None and condition['sourcePolicy'] == 'FIXED_DOCS_ONLY' and trace['traceStatus'] == 'NO_EXTERNAL_RETRIEVAL_OBSERVED', 'verified input trace required')
    if condition['sourcePolicy'] == 'DOCS_DISCOVERY_OBSERVATIONAL':
        require(run['isolationStatus'] in {'OBSERVATIONAL', 'CONTAMINATED'}, 'discovery cannot certify isolation')
    documents = {d['id']: d for d in condition['documents']}
    disagreements = set()
    for claim in claims.values():
        fields(claim, 'id text documentIds severity review'); text(claim['text']); refs(claim['documentIds'], documents)
        require(claim['severity'] in {'NORMAL', 'CRITICAL'}, 'claim severity')
        review = claim['review']; fields(review, 'assessments adjudication'); array(review['assessments'], 2)
        reviewers = set()
        for assessment in review['assessments']:
            fields(assessment, 'reviewerId verdict reason documentIds')
            identifier(assessment['reviewerId']); text(assessment['reason']); refs(assessment['documentIds'], documents)
            require(assessment['reviewerId'] not in reviewers and assessment['verdict'] in VERDICTS, 'assessment reviewer/verdict')
            reviewers.add(assessment['reviewerId'])
            if assessment['verdict'] in {'SUPPORTED', 'CONTRADICTED'}:
                require(bool(assessment['documentIds']) and bool(claim['documentIds']), 'evidence verdict requires documents')
        differing = len(review['assessments']) == 2 and review['assessments'][0]['verdict'] != review['assessments'][1]['verdict']
        if review['adjudication'] is not None:
            adjudication = review['adjudication']; fields(adjudication, 'reviewerId verdict reason')
            identifier(adjudication['reviewerId']); text(adjudication['reason'])
            require(differing and adjudication['reviewerId'] not in reviewers and adjudication['verdict'] in VERDICTS, 'invalid adjudication')
            if adjudication['verdict'] in {'SUPPORTED', 'CONTRADICTED'}:
                require(bool(claim['documentIds']), 'adjudication needs documents')
        elif differing:
            disagreements.add(claim['id'])
    seen = set()
    for result in run['requirementResults']:
        fields(result, 'requirementId outcome claimIds reason'); text(result['reason']); refs(result['claimIds'], claims)
        require(result['requirementId'] in requirements and result['requirementId'] not in seen, 'requirement reference/duplicate'); seen.add(result['requirementId'])
        require(result['outcome'] in {'EVIDENCED_PATH', 'EVIDENCED_LIMITATION', 'NEEDS_CLARIFICATION', 'UNRESOLVED', 'ERROR'}, 'requirement outcome')
        if set(result['claimIds']) & disagreements:
            require(result['outcome'] == 'UNRESOLVED', 'disagreement must remain unresolved')
        if result['outcome'] in {'EVIDENCED_PATH', 'EVIDENCED_LIMITATION'}:
            require(bool(result['claimIds']) and all(effective_verdict(claims[c]) == 'SUPPORTED' for c in result['claimIds']), 'evidenced outcome requires resolved support')
        if result['outcome'] == 'ERROR':
            require(any(effective_verdict(claims[c]) == 'CONTRADICTED' for c in result['claimIds']), 'error requires resolved contradiction')
    if disagreements:
        require(run['reviewStatus'] == 'UNRESOLVED', 'review disagreement state')
    if run['reviewStatus'] == 'NOT_REVIEWED':
        require(not claims and not seen, 'not reviewed cannot have judgments')
    if run['reviewStatus'] == 'REVIEWED':
        require(seen == set(requirements) and all(effective_verdict(c) is not None for c in claims.values()), 'review completion')

def load_research(path):
    try:
        with Path(path).open('rb') as source:
            raw = source.read(MAX_BYTES + 1)
        require(len(raw) <= MAX_BYTES, 'file byte budget exceeded')
        return validate_projection(strict_json(raw))
    except StartupError:
        raise
    except (OSError, ValueError, TypeError, KeyError, RecursionError, UnicodeError) as exc:
        raise StartupError('Unable to load research projection safely') from exc
