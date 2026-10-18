"""Validate pinned passage exports and detach them from mutable caller data."""

import hashlib
import posixpath
from urllib.parse import unquote, urlsplit

from .schema import (
    CONTEXT_FIELDS, MAX_BYTES, UNKNOWN_VALUES, Corpus, Document, ValidationError,
    canonical_json, closed_object, require_hash, require_id, require_text,
    require_timestamp, strict_json, string_list,
)


_ROOT_FIELDS = ('schema_version', 'corpus_id', 'kind', 'producer', 'documents')
_DOCUMENT_FIELDS = (
    'evidence_id', 'title', 'text', 'url', 'document_version', 'observed_at',
    'content_sha256', 'scope', 'applicability', 'requires_context',
    'general_guidance', 'claim_key', 'claim_value', 'uncertainty',
)
_MAX_DOCUMENTS = 256
_MAX_PASSAGE_CHARACTERS = 16_000


def _invalid(message):
    raise ValidationError('INVALID_CORPUS', message)


def _source_url(value, kind):
    """Apply the narrow host/path policy without retrieving the URL."""
    require_text(value, 'document.url', 2048)
    if '\\' in value or any(
        ord(character) < 32 or 127 <= ord(character) <= 159 or character.isspace()
        for character in value
    ):
        _invalid('Document URL contains forbidden characters.')
    try:
        parsed = urlsplit(value)
        allowed_host = ('techdocs.zebra.com' if kind == 'official_frozen'
                        else 'example.invalid')
        if (parsed.scheme != 'https' or parsed.hostname != allowed_host
                or parsed.netloc.casefold() != allowed_host
                or parsed.username is not None or parsed.password is not None
                or parsed.port is not None or not parsed.path.startswith('/')):
            _invalid('Document URL must use the allowed HTTPS host without userinfo or a port.')
        decoded_path = unquote(parsed.path)
        if '\\' in decoded_path or any(
            ord(character) < 32 or 127 <= ord(character) <= 159
            for character in decoded_path
        ):
            _invalid('Document URL path contains encoded forbidden characters.')
        if kind == 'official_frozen':
            resolved_path = posixpath.normpath(decoded_path)
            if (not parsed.path.startswith('/datawedge/')
                    or not (resolved_path == '/datawedge'
                            or resolved_path.startswith('/datawedge/'))):
                _invalid('Official passage URLs must remain under /datawedge/.')
    except ValueError as exc:
        if isinstance(exc, ValidationError):
            raise
        raise ValidationError('INVALID_CORPUS', 'Document URL has an invalid authority.') from exc
    return value


def _applicability(value):
    if type(value) is not dict or set(value) - set(CONTEXT_FIELDS):
        _invalid('Document applicability accepts only the six context fields.')
    result = []
    for field in CONTEXT_FIELDS:
        if field not in value:
            continue
        labels = value[field]
        if type(labels) is not list or not labels:
            _invalid('Each applicability restriction must contain a nonempty list.')
        copied_labels = []
        for label in labels:
            require_text(label, 'applicability label', 160)
            if label != label.strip() or label.casefold() in UNKNOWN_VALUES:
                _invalid('Applicability labels must already be stripped, nonmissing values.')
            copied_labels.append(label)
        result.append((field, tuple(copied_labels)))
    return tuple(result)


def _document(raw, kind):
    closed_object(raw, _DOCUMENT_FIELDS, 'document')
    evidence_id = require_id(raw['evidence_id'], 'evidence_id')
    title = require_text(raw['title'], 'document.title', 500)
    text = require_text(raw['text'], 'document.text', _MAX_PASSAGE_CHARACTERS)
    url = _source_url(raw['url'], kind)
    version = require_text(raw['document_version'], 'document_version', 160)
    observed_at = require_timestamp(raw['observed_at'], 'document.observed_at')
    content_hash = require_hash(raw['content_sha256'], 'content_sha256')
    if hashlib.sha256(text.encode('utf-8')).hexdigest() != content_hash:
        raise ValidationError('HASH_MISMATCH', 'Passage text differs from its content_sha256.')
    if raw['scope'] != 'datawedge_mobile':
        _invalid('Document scope must be datawedge_mobile.')
    if type(raw['general_guidance']) is not bool:
        _invalid('general_guidance must be a boolean.')

    applicability = _applicability(raw['applicability'])
    requirements = string_list(raw['requires_context'], 'requires_context', 6, 160)
    if (len(set(requirements)) != len(requirements)
            or set(requirements) - set(CONTEXT_FIELDS)):
        _invalid('requires_context must contain unique allowed context fields.')
    if set(requirements) != {field for field, _ in applicability}:
        _invalid('requires_context must equal the applicability field set.')
    if not raw['general_guidance'] and 'datawedge_version' not in requirements:
        _invalid('Nongeneral passages must restrict and require datawedge_version.')

    claim_key, claim_value = raw['claim_key'], raw['claim_value']
    if claim_key is None and claim_value is None:
        pass
    elif claim_key is None or claim_value is None:
        _invalid('claim_key and claim_value must both be nonempty strings or both null.')
    else:
        require_text(claim_key, 'claim_key', 160)
        require_text(claim_value, 'claim_value', 160)
    uncertainty = string_list(raw['uncertainty'], 'document.uncertainty', 20, 2000)
    return Document(
        evidence_id=evidence_id, title=title, text=text, url=url,
        document_version=version, observed_at=observed_at,
        content_sha256=content_hash, scope='datawedge_mobile',
        applicability=applicability, requires_context=requirements,
        general_guidance=raw['general_guidance'], claim_key=claim_key,
        claim_value=claim_value, uncertainty=uncertainty,
    )


def load_corpus(data: dict, *, expected_sha256: str | None = None,
                allow_fixtures: bool = False) -> Corpus:
    """Load a closed export; official exports require a matching canonical pin.

    The pin attests only to the supplied bytes' canonical identity. Host checks
    neither authenticate an export's producer nor establish passage accuracy.
    Empty document arrays are valid and produce explicit no-evidence retrieval.
    """
    try:
        if type(allow_fixtures) is not bool:
            _invalid('allow_fixtures must be a boolean.')
        closed_object(data, _ROOT_FIELDS, 'corpus')
        if type(data['documents']) is not list or len(data['documents']) > _MAX_DOCUMENTS:
            _invalid('Corpus documents must be an array of at most 256 passages.')

        encoded = canonical_json(data).encode('utf-8')
        if len(encoded) > MAX_BYTES:
            _invalid('Canonical corpus exceeds the 2 MiB bound.')
        # Parse this bounded serialization so metadata and its hash share one
        # detached snapshot even if caller-owned dictionaries later change.
        snapshot = strict_json(encoded)
        if type(snapshot['schema_version']) is not int or snapshot['schema_version'] != 1:
            _invalid('Corpus schema_version must be the integer 1.')
        corpus_id = require_id(snapshot['corpus_id'], 'corpus_id')
        kind = snapshot['kind']
        if kind not in ('official_frozen', 'synthetic_fixture'):
            _invalid('Unknown corpus kind.')
        producer = 'module02' if kind == 'official_frozen' else 'module04_fixture'
        if snapshot['producer'] != producer:
            _invalid('Corpus producer is incompatible with its kind.')
        if kind == 'synthetic_fixture' and not allow_fixtures:
            _invalid('Synthetic corpora require explicit allow_fixtures=True.')
        if kind == 'official_frozen' and expected_sha256 is None:
            _invalid('Official corpora require an externally supplied canonical SHA-256 pin.')
        if expected_sha256 is not None:
            require_hash(expected_sha256, 'corpus pin')

        documents, seen_ids = [], set()
        for raw in snapshot['documents']:
            document = _document(raw, kind)
            if document.evidence_id in seen_ids:
                _invalid('Corpus evidence IDs must be unique.')
            seen_ids.add(document.evidence_id)
            documents.append(document)
        corpus_hash = hashlib.sha256(encoded).hexdigest()
        if expected_sha256 is not None and expected_sha256 != corpus_hash:
            raise ValidationError('HASH_MISMATCH', 'Canonical corpus differs from the expected pin.')
        return Corpus(corpus_id, kind, producer, corpus_hash, tuple(documents))
    except ValidationError as exc:
        if exc.code in ('INVALID_CORPUS', 'HASH_MISMATCH'):
            raise
        raise ValidationError('INVALID_CORPUS', exc.message) from exc
