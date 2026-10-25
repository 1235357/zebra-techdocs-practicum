"""Offline integrity/format check, not semantic approval or a model invocation."""
from datetime import datetime
import hashlib
import json
from pathlib import Path
import re
import sys

ROOT = Path(__file__).resolve().parent
LIMIT = 65536

def require(value, message):
    if not value:
        raise ValueError(message)

def sha(raw):
    return hashlib.sha256(raw).hexdigest()

def strict_load(path):
    require(not path.is_symlink(), 'symlink input')
    with path.open('rb') as source:
        raw = source.read(2 * 1024 * 1024 + 1)
    require(len(raw) <= 2 * 1024 * 1024, 'file bound')
    def pairs(items):
        result = {}
        for key, value in items:
            require(key not in result, 'duplicate JSON key')
            result[key] = value
        return result
    def constant(_):
        raise ValueError('nonfinite JSON')
    data = json.loads(raw.decode('utf-8'), object_pairs_hook=pairs, parse_constant=constant)
    json.dumps(data, ensure_ascii=False, allow_nan=False).encode('utf-8')
    return data

def verify(root=ROOT):
    root = Path(root)
    docs = strict_load(root/'documents.json')
    meta = strict_load(root/'metadata.json')
    require(type(meta) is dict and type(meta.get('schemaVersion')) is int and meta['schemaVersion'] == 1 and type(meta.get('candidateRevision')) is int and meta['candidateRevision'] == 2, 'metadata revision')
    require(type(docs) is list and len(docs) == 14, 'document count')
    require(meta['status'] == 'LIMITED_SOURCE_CANDIDATE_NOT_MODEL_INPUT' and
            meta['modelSend'] == 'NOT_RUN' and meta['modelInputSha256'] is None and
            meta['authorization'] == 'PENDING_SPECIFIC_CONFIRMATION', 'readiness promotion')
    require(type(meta['sources']) is list and len(meta['sources']) == len(docs), 'metadata count')
    ids, urls, total = set(), set(), 0
    for doc, item in zip(docs, meta['sources']):
        require(set(doc) == {'id','url','documentVersion','observedAt','contentText','contentSha256','publicationReviewId'}, 'document fields')
        require(type(doc['id']) is str and re.fullmatch(r'D2DOC[0-9]{2}',doc['id']) and doc['id'] not in ids, 'ID')
        ids.add(doc['id'])
        require(type(doc['url']) is str and re.fullmatch(r'https://techdocs\.zebra\.com/[a-z0-9/-]+/',doc['url']) and doc['url'] not in urls and '/latest/' not in doc['url'] and '//' not in doc['url'][8:], 'source URL')
        urls.add(doc['url'])
        require(doc['id'] == item['documentId'] and doc['url'] == item['sourceUrl'] and doc['documentVersion'] == item['documentVersionObserved'] and doc['observedAt'] == item['observedAtUtc'], 'metadata binding')
        require(type(doc['documentVersion']) is str and doc['documentVersion'].strip(), 'version')
        require(type(doc['observedAt']) is str and re.fullmatch(r'[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}Z',doc['observedAt']), 'UTC format')
        datetime.strptime(doc['observedAt'],'%Y-%m-%dT%H:%M:%SZ')
        text = doc['contentText']
        require(type(text) is str and 0 < len(text.encode()) <= LIMIT and sha(text.encode()) == doc['contentSha256'], 'content digest/bound')
        require(doc['contentSha256'] == item['contentSha256'], 'reviewed content binding')
        prefix, separator, remainder = text.partition('\n\n[Excerpt ')
        lines = prefix.splitlines()
        require(separator and len(lines) in (2,3), 'editorial layout')
        require(lines[0] == 'EDITORIAL LAYOUT: bounded excerpts, not the complete page. Segments may be non-contiguous or reordered; omitted content is not evidence of absence.', 'scope label')
        require(lines[-1] == 'Source sections: ' + '; '.join(item['sectionNames']), 'section binding')
        if len(lines) == 3:
            require(lines[1].startswith('Document title (source metadata): ') and lines[1][34:].strip(), 'title metadata')
        body = '[Excerpt ' + remainder
        matches = list(re.finditer(r'\[Excerpt ([0-9]+)[^\n]*; label is editorial metadata\]\n(.*?)(?=\n\n\[Excerpt |\Z)',body,re.S))
        require(matches and '\n\n'.join(m.group(0) for m in matches) == body, 'excerpt coverage')
        require([m.group(1) for m in matches] == [str(i) for i in range(1,len(matches)+1)], 'excerpt layout')
        excerpts = [m.group(2) for m in matches]
        words = sum(len(value.split()) for value in excerpts)
        require(0 < words <= 25 and type(item['excerptWordCount']) is int and words == item['excerptWordCount'], 'quote budget')
        require(sha('\n\n'.join(excerpts).encode()) == item['excerptUtf8Sha256'], 'excerpt binding')
        require(doc['publicationReviewId'] is None, 'candidate cannot manufacture authorization')
        require(type(item['coverageLimitations']) is list and item['coverageLimitations'] and all(type(x) is str and x.strip() for x in item['coverageLimitations']), 'coverage limits')
        total += words
    size = len(json.dumps(docs, ensure_ascii=False, sort_keys=True, separators=(',',':')).encode())
    require(size < LIMIT, 'candidate packet bound')
    return {'status':'SOURCE_FORMAT_AND_BINDING_VALID_NOT_EXECUTABLE','documents':len(docs),
            'excerptWords':total,'candidateDocumentsJsonBytes':size,'modelSend':'NOT_RUN',
            'authorization':'PENDING_SPECIFIC_CONFIRMATION'}

def main():
    if len(sys.argv) != 1:
        print('Usage: python verify_candidate.py (reads its own candidate directory)', file=sys.stderr)
        return 2
    try:
        result = verify()
    except (OSError, ValueError, TypeError, KeyError, UnicodeError, RecursionError):
        print('Source candidate rejected; no model action performed.', file=sys.stderr)
        return 1
    print(json.dumps(result, sort_keys=True))
    return 0

if __name__ == '__main__':
    raise SystemExit(main())
