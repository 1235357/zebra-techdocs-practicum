"""Checks captured evidence integrity, not model accuracy or hardware behavior."""
import copy
import hashlib
import json
from pathlib import Path
import re
import unittest
from backend.contracts import StartupError, canonical_json
from backend.research_contracts import assemble_model_input, load_research, validate_projection

ROOT=Path(__file__).resolve().parents[1]
E=ROOT/'research-evidence'/'d2-20261026'
sha=lambda s:hashlib.sha256(s.encode()).hexdigest()

def load(name):
    return json.loads((E/name).read_text())

class D2ObservationArtifact(unittest.TestCase):
    def setUp(self):
        self.prompt=(E/'input.txt').read_text()
        self.output=(E/'response-original.md').read_text()
        self.docs=json.loads(self.prompt.split('\n\nOFFICIAL DOCUMENT PACKET\n')[1])
        self.provenance=load('provenance.json')

    def test_manifest_bytes_and_hashes(self):
        for row in load('manifest.json')['files']:
            raw=(E/row['path']).read_bytes()
            self.assertEqual(len(raw),row['bytes'])
            self.assertEqual(hashlib.sha256(raw).hexdigest(),row['sha256'])

    def test_frozen_input_output_binding(self):
        self.assertEqual(sha(self.prompt),self.provenance['inputSha256'])
        self.assertEqual(sha(self.output),self.provenance['outputSha256'])
        self.assertEqual(self.provenance['attemptCount'],1)
        self.assertEqual(self.provenance['executionStatus'],'COMPLETED')

    def test_document_content_hashes_and_bounds(self):
        self.assertEqual(len(self.docs),14)
        self.assertEqual(len({d['id'] for d in self.docs}),14)
        self.assertLessEqual(len(self.prompt.encode()),16384)
        for d in self.docs:
            self.assertEqual(sha(d['contentText']),d['contentSha256'])
            self.assertTrue(d['url'].startswith('https://techdocs.zebra.com/'))
            self.assertIsNone(d['publicationReviewId'])

    def test_source_excerpt_word_limits(self):
        total=0
        for d in self.docs:
            blocks=re.findall(r'\[Excerpt[^\n]*\]\n(.*?)(?=\n\n\[Excerpt|$)',d['contentText'],re.S)
            words=sum(len(b.split()) for b in blocks)
            self.assertTrue(blocks)
            self.assertLessEqual(words,25)
            total+=words
        self.assertEqual(total,267)

    def test_seven_selected_spans_not_full_scoring(self):
        review=load('root-review.json')
        self.assertEqual(review['outputSha256'],sha(self.output))
        self.assertEqual({x['requirementId'] for x in review['selectedChecks']},{'S'+str(i) for i in range(1,8)})
        for row in review['selectedChecks']:
            self.assertIn(row['exactOutputSpan'],self.output)
            self.assertEqual(row['wholeRequirementImplementation'],'UNVERIFIED')
        self.assertEqual(self.provenance['reviewStatus'],'IN_REVIEW')

    def test_no_strict_isolation_or_hardware_claim(self):
        self.assertFalse(self.provenance['strictDocsOnlyEligible'])
        self.assertEqual(self.provenance['sourceIsolation'],'NOT_VERIFIED')
        self.assertEqual(self.provenance['hardwareStatus'],'NOT_RUN')
        self.assertIsNone(self.provenance['exactModelVersion'])
        self.assertIsNone(self.provenance['cost'])

    def test_default_projection_unchanged_and_not_activated(self):
        baseline=load_research(ROOT/'data'/'research_public.json')
        self.assertTrue(all(r['executionStatus']=='NOT_RUN' for r in baseline['cases'][0]['runs']))
        self.assertFalse(self.provenance['runtimeProjectionActivated'])

    def test_raw_input_reconstructs_but_null_receipts_still_rejected(self):
        baseline=copy.deepcopy(load_research(ROOT/'data'/'research_public.json'))
        case=baseline['cases'][0]
        c=next(c for c in case['conditions'] if c['id']=='D2-PARAPHRASE-FIXED-DOCS')
        self.assertEqual(assemble_model_input(case['question'],c['neutralInstructions'],self.docs),self.prompt)
        c.update(documents=self.docs,documentPacketSha256=sha(canonical_json(self.docs)),modelInputText=self.prompt,modelInputSha256=sha(self.prompt),preparationStatus='PREPARED')
        with self.assertRaisesRegex(StartupError,'invalid ID'):
            validate_projection(baseline)

    def test_modified_output_breaks_bound_hash(self):
        self.assertNotEqual(sha(self.output+'\nModified'),self.provenance['outputSha256'])

if __name__=='__main__':
    unittest.main()
