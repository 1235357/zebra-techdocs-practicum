import copy
import hashlib
import json
import unittest
import prepare as p


class PreparationTests(unittest.TestCase):
    def setUp(self):
        self.case = dict(case_id='test', kind='forum_real', partition='development', verification_status='VERIFIED', question='Question fixture?', question_version_context={'version': None}, source_url='https://example.com/question', source_observed_at='2026-10-19T00:00:00Z', missing_facts=['NEVER_SEND_THIS'])
        self.ex = dict(evidence_id='e1', case_id='test', url='https://techdocs.zebra.com/datawedge/6-4/guide/api/setconfig/', document_version='6.4', observed_at='2026-10-19T00:00:00Z', excerpt='Synthetic test text', content_sha256=hashlib.sha256(b'Synthetic test text').hexdigest())

    def run_prepare(self, case=None, condition=p.b.A, evidence=None):
        raw = json.dumps(case or self.case)+'\n'
        eraw = None if evidence is None else json.dumps(evidence)+'\n'
        return p.prepare(raw, hashlib.sha256(raw.encode()).hexdigest(), 'test', condition, eraw, None if eraw is None else hashlib.sha256(eraw.encode()).hexdigest())

    def test_a_is_question_only(self):
        out=self.run_prepare()
        self.assertNotIn('NEVER_SEND_THIS', json.dumps(out['messages']))
        self.assertNotIn('source_url',json.dumps(out['messages']))
        self.assertFalse(out['holdout_eligible'])
        self.assertEqual(out['model_status'],'NOT_RUN')

    def test_b_exact_excerpt(self):
        out=self.run_prepare(condition=p.b.B,evidence=self.ex)
        self.assertIn('Synthetic test text',out['messages'][1]['content'])

    def test_a_rejects_evidence(self):
        with self.assertRaises(Exception): self.run_prepare(evidence=self.ex)

    def test_b_missing_evidence(self):
        with self.assertRaises(Exception): self.run_prepare(condition=p.b.B)

    def test_no_holdout_relabel(self):
        c=copy.deepcopy(self.case);c['partition']='pilot_holdout'
        with self.assertRaises(Exception): self.run_prepare(c)

    def test_no_faq_promotion(self):
        c=copy.deepcopy(self.case);c['kind']='official_faq_dev'
        with self.assertRaises(Exception): self.run_prepare(c)

    def test_excerpt_tamper(self):
        e=copy.deepcopy(self.ex);e['excerpt']='tampered'
        with self.assertRaises(Exception): self.run_prepare(condition=p.b.B,evidence=e)

    def test_no_cross_case_evidence(self):
        e=copy.deepcopy(self.ex);e['case_id']='other'
        with self.assertRaises(Exception): self.run_prepare(condition=p.b.B,evidence=e)

    def test_case_digest(self):
        with self.assertRaises(Exception):p.prepare(json.dumps(self.case),'0'*64,'test',p.b.A)

    def test_rejects_gold_metadata(self):
        c=copy.deepcopy(self.case);c['question_version_context']['reference_answer']='no'
        with self.assertRaises(Exception):self.run_prepare(c)

    def test_original_recorder_gate_unchanged(self):
        with self.assertRaises(Exception):p.b.validate_cases(json.dumps(self.case),False)

if __name__=='__main__':unittest.main()
