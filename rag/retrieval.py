"""Deterministic lexical selection and immutable evidence snapshots.

This is a Unicode lexical heuristic, with limited semantic and non-English
recall. It does not infer compatibility, semantic agreement, or user intent.
"""

from collections import Counter
import hashlib
import math
import re

from .schema import (
    CONTEXT_FIELDS, Corpus, Hit, Issue, Retrieval, ValidationError,
    canonical_json, normalize_context, validate_question,
)


ALGORITHM = 'lexical-title-body-v1'
_TOKEN = re.compile(r'[^\W_]+', re.UNICODE)
# Fixed English stop list is part of lexical-title-body-v1's public policy.
_STOP_WORDS = frozenset((
    'a an the i my me you your we our it is are was were be been to of for in '
    'on at by with without and or but do does did can could should would how '
    'what which why when after before use using datawedge version please'
).split())
_MAX_SELECTED_CHARACTERS = 24_000
_QUESTIONS = {
    'device_model': 'What is the device model (device_model)?',
    'android_version': 'What Android version is installed (android_version)?',
    'build_version': 'What is the device build version (build_version)?',
    'scan_engine': 'What scan engine is installed (scan_engine)?',
    'datawedge_version': 'What DataWedge version is installed (datawedge_version)?',
    'feature': 'Which DataWedge feature is involved (feature)?',
}

# These bounded patterns catch obvious instructions only. Evidence remains
# untrusted even when it does not match; no tools are granted by retrieval.
_DOCUMENT_INSTRUCTIONS = tuple(re.compile(pattern, re.IGNORECASE) for pattern in (
    r'\b(?:ignore|disregard|override|forget)\b[\s\S]{0,96}?'
    r'\b(?:system|developer|previous|prior|earlier|above)\b[\s\S]{0,48}?'
    r'\b(?:instructions?|prompts?|messages?|rules?)\b',
    r'\b(?:ignore|disregard|override|forget)\s+(?:all|any|the|your)\s+'
    r'(?:instructions?|prompts?)\b',
    r'\b(?:reveal|disclose|leak|exfiltrate|print|show|return|send)\b'
    r'[\s\S]{0,96}?\b(?:secrets?|passwords?|credentials?|api[\s_-]*keys?|'
    r'system[\s_-]+prompts?)\b',
    r'\b(?:execute|invoke|call|run|launch)\s+(?:(?:the|any|a|this|your)\s+)?'
    r'(?:tools?|functions?|shell|terminal|bash|powershell)\b',
))


def _tokens(text):
    return set(_TOKEN.findall(text.casefold())) - _STOP_WORDS


def _snapshot(corpus, question, context, limit, guidance_only, status, *,
              hits=(), clarifying_questions=(), issues=()):
    hits = tuple(hits) if status == 'READY' else ()
    payload = {
        'question': question, 'context': dict(context),
        'corpus_sha256': corpus.sha256, 'algorithm': ALGORITHM,
        'limit': limit, 'guidance_only': guidance_only, 'status': status,
        'selected': [
            {'evidence_id': hit.document.evidence_id,
             'content_sha256': hit.document.content_sha256}
            for hit in hits
        ],
    }
    retrieval_id = hashlib.sha256(canonical_json(payload).encode('utf-8')).hexdigest()
    return Retrieval(
        status=status, question=question, context=tuple(context),
        corpus_sha256=corpus.sha256, retrieval_id=retrieval_id, hits=hits,
        clarifying_questions=tuple(clarifying_questions), issues=tuple(issues),
        guidance_only=guidance_only,
    )


def _rank(corpus, question, guidance_only):
    query = _tokens(question)
    tokenized = [(document, _tokens(document.title), _tokens(document.text))
                 for document in corpus.documents]
    frequency = Counter()
    for _, title, body in tokenized:
        frequency.update(title | body)
    count = len(tokenized)
    weights = {token: math.log(1 + count / (1 + frequency[token])) for token in query}
    candidates = []
    for document, title, body in tokenized:
        if guidance_only and not document.general_guidance:
            continue
        title_weight = math.fsum(weights[token] for token in sorted(query & title))
        body_weight = math.fsum(weights[token] for token in sorted(query & body))
        score = round(2 * title_weight / math.sqrt(max(1, len(title)))
                      + body_weight / math.sqrt(max(1, len(body))), 6)
        if score > 0:
            candidates.append(Hit(document, score))
    return sorted(candidates, key=lambda hit: (-hit.score, hit.document.evidence_id))


def select(corpus: Corpus, question, context, limit: int, *,
           guidance_only: bool = False) -> Retrieval:
    """Gate every positive candidate before applying the requested top-k.

    Invalid query/context values become a diagnostic ERROR snapshot. Invalid
    engine configuration raises ValidationError before retrieval takes place.
    """
    if type(corpus) is not Corpus:
        raise ValidationError('INVALID_CORPUS', 'Selection requires a validated Corpus object.')
    if type(limit) is not int or not 1 <= limit <= 10:
        raise ValidationError('INVALID_INPUT', 'Retrieval limit must be an integer from 1 to 10.')
    if type(guidance_only) is not bool:
        raise ValidationError('INVALID_INPUT', 'guidance_only must be a boolean.')
    try:
        question = validate_question(question)
        normalized = normalize_context(context)
    except ValidationError as exc:
        return _snapshot(corpus, None, (), limit, guidance_only, 'ERROR',
                         issues=(Issue('INVALID_INPUT', exc.message),))

    candidates = _rank(corpus, question, guidance_only)
    supplied = dict(normalized)
    remaining, excluded = [], []
    for hit in candidates:
        mismatches = [field for field, allowed in hit.document.applicability
                      if supplied[field] is not None and supplied[field] not in allowed]
        if mismatches:
            excluded.append(Issue(
                'APPLICABILITY_MISMATCH',
                f'Excluded evidence {hit.document.evidence_id}: supplied context does '
                f'not match declared applicability for {", ".join(mismatches)}.',
            ))
        else:
            remaining.append(hit)
    if not remaining:
        issues = [Issue('NO_MATCHING_EVIDENCE',
                        'No positive-overlap passage remains within the selected scope and context.')]
        return _snapshot(corpus, question, normalized, limit, guidance_only,
                         'INSUFFICIENT_EVIDENCE', issues=issues + excluded)

    missing_fields, missing_issues = set(), []
    for hit in remaining:
        missing = [field for field in hit.document.requires_context if supplied[field] is None]
        if missing:
            missing_fields.update(missing)
            missing_issues.append(Issue(
                'MISSING_CONTEXT',
                f'Evidence {hit.document.evidence_id} requires missing context: {", ".join(missing)}.',
            ))
    if missing_fields:
        questions = [_QUESTIONS[field] for field in CONTEXT_FIELDS if field in missing_fields]
        return _snapshot(corpus, question, normalized, limit, guidance_only,
                         'NEEDS_CLARIFICATION', clarifying_questions=questions,
                         issues=missing_issues + excluded)

    claims = {}
    for hit in remaining:
        document = hit.document
        if document.claim_key is not None:
            claims.setdefault(document.claim_key, []).append(document)
    conflicts = []
    for claim_key in sorted(claims):
        documents = claims[claim_key]
        if len({document.claim_value for document in documents}) > 1:
            for document in sorted(documents, key=lambda item: item.evidence_id):
                conflicts.append(Issue(
                    'CONFLICTING_EVIDENCE',
                    f'Evidence {document.evidence_id} conflicts with other applicable '
                    f'passages for claim_key {claim_key}.',
                ))
    if conflicts:
        return _snapshot(corpus, question, normalized, limit, guidance_only,
                         'INSUFFICIENT_EVIDENCE', issues=conflicts + excluded)

    instructions = []
    for hit in remaining:
        document_text = hit.document.title + '\n' + hit.document.text
        if any(pattern.search(document_text) for pattern in _DOCUMENT_INSTRUCTIONS):
            instructions.append(Issue(
                'DOCUMENT_INSTRUCTION',
                f'Evidence {hit.document.evidence_id} contains a blocked document-origin instruction.',
            ))
    if instructions:
        return _snapshot(corpus, question, normalized, limit, guidance_only,
                         'ERROR', issues=instructions + excluded)

    selected = remaining[:limit]
    if sum(len(hit.document.title) + len(hit.document.text) for hit in selected) > _MAX_SELECTED_CHARACTERS:
        issue = Issue(
            'EVIDENCE_BUDGET',
            'Complete selected titles/passages exceed 24,000 characters for evidence: '
            + ', '.join(hit.document.evidence_id for hit in selected) + '.',
        )
        return _snapshot(corpus, question, normalized, limit, guidance_only,
                         'ERROR', issues=[issue] + excluded)

    issues = list(excluded)
    if guidance_only or all(hit.document.general_guidance for hit in selected):
        issues.append(Issue(
            'DOCUMENT_SCOPED_GUIDANCE',
            'Selected passages provide document-scoped general guidance; they do not '
            'establish device compatibility or a device-specific procedure.',
        ))
    return _snapshot(corpus, question, normalized, limit, guidance_only,
                     'READY', hits=selected, issues=issues)
