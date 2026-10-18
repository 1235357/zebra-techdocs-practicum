"""Closed input boundaries and immutable request-local data for module 04."""
from dataclasses import dataclass
from datetime import datetime
import hashlib
import json
import math
import re
from urllib.parse import urlsplit


MAX_BYTES = 2 * 1024 * 1024
CONTEXT_FIELDS = ('device_model', 'android_version', 'build_version',
                  'scan_engine', 'datawedge_version', 'feature')
UNKNOWN_VALUES = frozenset(('', 'unknown', 'n/a', 'not known', '?'))
UNBOUND_CASE_ID = 'unbound-preflight'
_ID = re.compile(r'[A-Za-z0-9][A-Za-z0-9_.-]{0,63}\Z')
_HASH = re.compile(r'[0-9a-f]{64}\Z')


class ValidationError(ValueError):
    """A stable error family with bounded details, without raw input echoes."""

    def __init__(self, code, message):
        self.code = code
        self.message = str(message)[:500]
        super().__init__(f'{code}: {self.message}')


def _valid_unicode(value):
    if '\x00' in value or any(0xD800 <= ord(c) <= 0xDFFF for c in value):
        raise ValidationError('INVALID_INPUT', 'NUL and surrogate characters are not accepted.')


def _json_value(value, depth=0):
    if depth > 24:
        raise ValidationError('INVALID_INPUT', 'JSON exceeds the depth limit of 24.')
    if value is None or type(value) in (bool, int):
        return
    if type(value) is float and math.isfinite(value):
        return
    if type(value) is str:
        _valid_unicode(value)
        return
    if type(value) is list:
        for item in value:
            _json_value(item, depth + 1)
        return
    if type(value) is dict:
        for key, item in value.items():
            if type(key) is not str:
                raise ValidationError('INVALID_INPUT', 'JSON object keys must be strings.')
            _valid_unicode(key)
            _json_value(item, depth + 1)
        return
    raise ValidationError('INVALID_INPUT', 'Only finite JSON values are accepted.')


def canonical_json(value):
    _json_value(value)
    try:
        return json.dumps(value, ensure_ascii=False, sort_keys=True,
                          separators=(',', ':'), allow_nan=False)
    except (ValueError, TypeError, RecursionError) as exc:
        raise ValidationError('INVALID_INPUT', 'JSON cannot be serialized.') from exc


def strict_json(raw, max_bytes=MAX_BYTES):
    """Reject duplicate keys and nonfinite numbers before any schema is used."""
    if type(raw) is str:
        _valid_unicode(raw)
        raw = raw.encode('utf-8')
    if type(raw) is not bytes or len(raw) > max_bytes:
        raise ValidationError('INVALID_INPUT', 'JSON must be bounded UTF-8 bytes or text.')

    def pairs(items):
        result = {}
        for key, value in items:
            if key in result:
                raise ValidationError('INVALID_INPUT', 'Duplicate JSON keys are not accepted.')
            result[key] = value
        return result

    def bad_constant(_):
        raise ValidationError('INVALID_INPUT', 'Nonfinite JSON numbers are not accepted.')

    try:
        result = json.loads(raw.decode('utf-8'), object_pairs_hook=pairs,
                            parse_constant=bad_constant)
        _json_value(result)
        return result
    except ValidationError:
        raise
    except (UnicodeDecodeError, ValueError, TypeError, RecursionError) as exc:
        raise ValidationError('INVALID_INPUT', 'Malformed or excessive JSON.') from exc


def require_text(value, label, maximum=2000):
    if type(value) is not str or not value.strip() or len(value) > maximum:
        raise ValidationError('INVALID_INPUT', f'{label} must be a nonblank string of at most {maximum} characters.')
    _valid_unicode(value)
    return value


def require_id(value, label):
    if type(value) is not str or not _ID.fullmatch(value):
        raise ValidationError('INVALID_INPUT', f'{label} must be a 1..64 character ASCII identifier.')
    return value


def require_hash(value, label):
    if type(value) is not str or not _HASH.fullmatch(value):
        raise ValidationError('HASH_MISMATCH', f'{label} must be a lowercase SHA-256 digest.')
    return value


def require_timestamp(value, label):
    require_text(value, label, 80)
    try:
        parsed = datetime.fromisoformat(value)
        if parsed.tzinfo is None or parsed.utcoffset() is None or 'T' not in value:
            raise ValueError('timezone missing')
    except (ValueError, OverflowError) as exc:
        raise ValidationError('INVALID_INPUT', f'{label} must be timezone-bearing ISO 8601.') from exc
    return value


def closed_object(value, keys, label):
    if type(value) is not dict or set(value) != set(keys):
        raise ValidationError('INVALID_INPUT', f'{label} must have exactly its documented fields.')
    return value


def string_list(value, label, maximum_items=20, maximum_length=2000):
    if type(value) is not list or len(value) > maximum_items:
        raise ValidationError('INVALID_INPUT', f'{label} must be a list of at most {maximum_items} strings.')
    return tuple(require_text(v, label, maximum_length) for v in value)


def validate_question(question):
    return require_text(question, 'question', 2000)


def normalize_context(context):
    if type(context) is not dict or set(context) - set(CONTEXT_FIELDS):
        raise ValidationError('INVALID_INPUT', 'Context accepts only the six documented fields.')
    pairs = []
    for field in CONTEXT_FIELDS:
        value = context.get(field)
        if value is not None:
            if type(value) is not str or len(value) > 160:
                raise ValidationError('INVALID_INPUT', 'Context values must be strings of at most 160 characters or null.')
            _valid_unicode(value)
            value = value.strip()
            if value.casefold() in UNKNOWN_VALUES:
                value = None
        pairs.append((field, value))
    return tuple(pairs)


@dataclass(frozen=True)
class Issue:
    code: str
    detail: str

    def to_dict(self):
        return {'code': self.code, 'detail': self.detail}


@dataclass(frozen=True)
class Document:
    evidence_id: str
    title: str
    text: str
    url: str
    document_version: str
    observed_at: str
    content_sha256: str
    scope: str
    applicability: tuple
    requires_context: tuple
    general_guidance: bool
    claim_key: str | None
    claim_value: str | None
    uncertainty: tuple

    def to_dict(self):
        return {
            'evidence_id': self.evidence_id, 'title': self.title, 'text': self.text,
            'url': self.url, 'document_version': self.document_version,
            'observed_at': self.observed_at, 'content_sha256': self.content_sha256,
            'scope': self.scope, 'applicability': {k: list(v) for k, v in self.applicability},
            'requires_context': list(self.requires_context),
            'general_guidance': self.general_guidance, 'claim_key': self.claim_key,
            'claim_value': self.claim_value, 'uncertainty': list(self.uncertainty),
        }


@dataclass(frozen=True)
class Corpus:
    corpus_id: str
    kind: str
    producer: str
    sha256: str
    documents: tuple


@dataclass(frozen=True)
class Hit:
    document: Document
    score: float

    def to_dict(self):
        return {**self.document.to_dict(), 'score': self.score}


@dataclass(frozen=True)
class Retrieval:
    status: str
    question: str | None
    context: tuple
    corpus_sha256: str
    retrieval_id: str
    hits: tuple
    clarifying_questions: tuple
    issues: tuple
    guidance_only: bool

    def to_dict(self):
        return {
            'status': self.status, 'retrieval_id': self.retrieval_id,
            'corpus_sha256': self.corpus_sha256, 'hits': [h.to_dict() for h in self.hits],
            'clarifying_questions': list(self.clarifying_questions),
            'issues': [i.to_dict() for i in self.issues], 'context': dict(self.context),
        }


_CASE_FIELDS = ('case_id', 'kind', 'question', 'source_url', 'source_observed_at',
                'question_version_context', 'verification_status', 'partition', 'missing_facts')


def _case_url(value):
    require_text(value, 'source_url', 2048)
    if any(ord(c) < 32 or 127 <= ord(c) <= 159 or c.isspace() for c in value) or '\\' in value:
        raise ValidationError('INVALID_CASE_SET', 'source_url contains forbidden characters.')
    try:
        url = urlsplit(value)
        if url.scheme not in ('http', 'https') or not url.hostname or url.username is not None or url.password is not None:
            raise ValueError('scheme or authority')
        _ = url.port
    except ValueError as exc:
        raise ValidationError('INVALID_CASE_SET', 'source_url must be an absolute HTTP(S) reference without userinfo.') from exc


@dataclass(frozen=True)
class RunContext:
    case_id: str
    question: str
    context: tuple
    case_set_sha256: str
    kind: str
    partition: str
    verification_status: str
    model_context_json: str | None = None

    @classmethod
    def from_case_set(cls, raw_bytes, *, expected_sha256, case_id, allow_fixtures=False, case_format="json-array"):
        try:
            if type(allow_fixtures) is not bool:
                raise ValidationError('INVALID_CASE_SET', 'allow_fixtures must be a boolean.')
            if type(raw_bytes) is not bytes or len(raw_bytes) > MAX_BYTES:
                raise ValidationError('INVALID_CASE_SET', 'Case-set bytes exceed the 2 MiB bound or have the wrong type.')
            require_hash(expected_sha256, 'case-set pin')
            actual_hash = hashlib.sha256(raw_bytes).hexdigest()
            if actual_hash != expected_sha256:
                raise ValidationError('HASH_MISMATCH', 'Case-set bytes differ from the expected pin.')
            require_id(case_id, 'selected case_id')
            if case_format == "module01-jsonl":
                lines = raw_bytes.splitlines()
                if not lines or len(lines) > 1000 or any(not line.strip() for line in lines):
                    raise ValidationError('INVALID_CASE_SET', 'JSONL requires 1..1000 nonblank records.')
                rows = [strict_json(line) for line in lines]
            elif case_format == "json-array":
                rows = strict_json(raw_bytes)
            else:
                raise ValidationError('INVALID_CASE_SET', 'Unsupported explicit case format.')
            if type(rows) is not list or not 1 <= len(rows) <= 1000:
                raise ValidationError('INVALID_CASE_SET', 'Case set must contain 1..1000 cases.')
            ids, fixture_flags, selected = set(), set(), None
            for row in rows:
                closed_object(row, _CASE_FIELDS, 'case')
                identity = require_id(row['case_id'], 'case_id')
                if identity == UNBOUND_CASE_ID or identity in ids:
                    raise ValidationError('INVALID_CASE_SET', 'Case ID is duplicate or reserved.')
                ids.add(identity)
                kind = row['kind']
                if kind not in ('forum_real', 'official_faq_dev', 'synthetic_fixture'):
                    raise ValidationError('INVALID_CASE_SET', 'Unknown case kind.')
                fixture_flags.add(kind == 'synthetic_fixture')
                question = validate_question(row['question'])
                original_context = row['question_version_context']
                if case_format == "module01-jsonl":
                    context = module01_applicability_context(original_context)
                    model_context_json = canonical_json(original_context)
                else:
                    context = normalize_context(original_context)
                    model_context_json = None
                if row['source_url'] is not None:
                    _case_url(row['source_url'])
                if row['source_observed_at'] is not None:
                    require_timestamp(row['source_observed_at'], 'source_observed_at')
                if row['verification_status'] not in ('VERIFIED', 'PENDING', 'BLOCKED'):
                    raise ValidationError('INVALID_CASE_SET', 'Unknown case verification status.')
                if row['partition'] not in ('development', 'pilot_holdout'):
                    raise ValidationError('INVALID_CASE_SET', 'Unknown case partition.')
                string_list(row['missing_facts'], 'missing_facts', 20, 160)
                if identity == case_id:
                    selected = cls(identity, question, context, actual_hash, kind,
                                   row['partition'], row['verification_status'], model_context_json)
            if len(fixture_flags) != 1 or (True in fixture_flags and not allow_fixtures):
                raise ValidationError('INVALID_CASE_SET', 'Fixture cases require explicit opt-in and an unmixed case set.')
            if selected is None:
                raise ValidationError('INVALID_CASE_SET', 'Selected case_id is absent from the pinned set.')
            return selected
        except ValidationError as exc:
            if exc.code in ('HASH_MISMATCH', 'INVALID_CASE_SET'):
                raise
            raise ValidationError('INVALID_CASE_SET', exc.message) from exc


def module01_applicability_context(value):
    """Separate matching fields from losslessly retained model input. No inference."""
    keys = ('device_model', 'android_version', 'datawedge_version',
            'reported_datawedge_api_version', 'development_environment',
            'profile_configuration', 'intent_configuration', 'code_facts',
            'input_representation', 'collector_omissions')
    closed_object(value, keys, 'module01 context')
    for key in ('device_model','android_version','development_environment',
                'profile_configuration','intent_configuration'):
        if value[key] is not None:
            require_text(value[key], key)
    for key in ('datawedge_version','reported_datawedge_api_version'):
        v = value[key]
        if v is not None:
            closed_object(v, ('source_label','value'), key)
            require_text(v['source_label'], key + '.source_label', 160)
            require_text(v['value'], key + '.value', 160)
            if key == 'datawedge_version' and re.search(r'\bapi\b',v['source_label'],re.I):
                raise ValidationError('INVALID_CASE_SET','API label cannot identify installed version.')
            if key == 'reported_datawedge_api_version' and v['source_label'] != 'DataWedge API version':
                raise ValidationError('INVALID_CASE_SET','Expected original API-version label.')
    string_list(value['code_facts'],'code_facts')
    omissions = string_list(value['collector_omissions'],'collector_omissions',4,80)
    if len(set(omissions)) != len(omissions) or set(omissions) - {'full_inline_code','linked_code','screenshot','revision_history'}:
        raise ValidationError('INVALID_CASE_SET','Unknown or duplicated collection omission.')
    if value['input_representation'] != 'concise_paraphrase':
        raise ValidationError('INVALID_CASE_SET','Unsupported question representation.')
    installed = value['datawedge_version']
    return normalize_context({'device_model':value['device_model'],
                              'android_version':value['android_version'],
                              'datawedge_version':installed['value'] if installed else None})
