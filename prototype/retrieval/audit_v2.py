"""Audit saved development results; no network, model, or device execution.
Run: python audit_v2.py. Self-tests: python audit_v2.py --self-test.
This verifies reproducibility from the parsed cache, NOT the original HTML hash.
"""
import copy
import hashlib
import json
from pathlib import Path
import sys
import unittest
from retrieve_v2 import retrieve

ROOT = Path(__file__).resolve().parent

def audit(source, contract, result):
    errors = []
    cases = contract['cases']
    rows = result['results']
    if result.get('partition') != 'development_only_used_for_tuning_NOT_held_out':
        errors.append('Partition must disclose tuning contamination')
    for field in ('model_run_status', 'device_test_status'):
        if result.get(field) != 'NOT_RUN':
            errors.append(field + ': unsupported execution claim')
    if result.get('source_sha256') != source.get('sha256'):
        errors.append('Recorded source identifiers differ')
    expected_ids = [c['id'] for c in cases]
    if len(set(expected_ids)) != len(expected_ids):
        errors.append('Duplicate contract case IDs')
    if [r['case_id'] for r in rows] != expected_ids:
        errors.append('Missing, duplicate, extra, or reordered result cases')
    for case, row in zip(cases, rows):
        hits = retrieve(case['question'], source['records'])
        expected_hits = [{k: h[k] for k in ('question', 'url', 'score')} for h in hits]
        if row.get('hits') != expected_hits:
            errors.append(case['id'] + ': ranking does not replay')
        if row.get('expected_url') != case['source_url']:
            errors.append(case['id'] + ': expected evidence changed')
        expected_match = bool(hits and hits[0]['url'] == case['source_url'])
        if row.get('top1_matches_expected') is not expected_match:
            errors.append(case['id'] + ': incorrect success flag')
    return errors

def inputs():
    return [json.loads(p.read_text()) for p in (
        ROOT/'faq-cache.json', ROOT.parent.parent/'evaluation/pilot-case-contract.json',
        ROOT/'comparison_v2.json')]

class AuditTests(unittest.TestCase):
    def setUp(self):
        self.source, self.contract, self.result = inputs()
    def test_real_replay(self):
        self.assertEqual(audit(self.source,self.contract,self.result), [])
    def test_reject_missing_case(self):
        self.result['results'].pop()
        self.assertTrue(audit(self.source,self.contract,self.result))
    def test_reject_false_metric(self):
        self.result['results'][0]['top1_matches_expected'] = False
        self.assertTrue(audit(self.source,self.contract,self.result))
    def test_reject_changed_ranking(self):
        self.result['results'][0]['hits'][0]['score'] += 1
        self.assertTrue(audit(self.source,self.contract,self.result))
    def test_reject_heldout_claim(self):
        self.result['partition'] = 'held_out'
        self.assertTrue(audit(self.source,self.contract,self.result))
    def test_reject_model_claim(self):
        self.result['model_run_status'] = 'PASS'
        self.assertTrue(audit(self.source,self.contract,self.result))
    def test_reject_source_mismatch(self):
        self.result['source_sha256'] = '0'*64
        self.assertTrue(audit(self.source,self.contract,self.result))
    def test_no_mutation(self):
        before = copy.deepcopy((self.source,self.contract,self.result))
        audit(self.source,self.contract,self.result)
        self.assertEqual(before,(self.source,self.contract,self.result))

if __name__ == '__main__':
    if '--self-test' in sys.argv:
        unittest.main(argv=[sys.argv[0]], verbosity=2)
    else:
        errors = audit(*inputs())
        manifest = {p.name: hashlib.sha256(p.read_bytes()).hexdigest() for p in (
            ROOT/'faq-cache.json', ROOT/'retrieve_v2.py', ROOT/'comparison_v2.json',
            ROOT.parent.parent/'evaluation/pilot-case-contract.json')}
        print(json.dumps({'audit': 'FAIL' if errors else 'PASS', 'errors': errors,
            'local_input_sha256': manifest, 'scope': 'cached development replay only',
            'raw_html_integrity': 'NOT_VERIFIED', 'model': 'NOT_RUN',
            'device': 'NOT_RUN', 'customer_acceptance': 'PENDING'}, indent=2))
        sys.exit(bool(errors))
