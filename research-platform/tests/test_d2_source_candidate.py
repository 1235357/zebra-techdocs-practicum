"""Local structural fixtures, not source truth or model evaluation."""
import importlib.util
import json
from pathlib import Path
import tempfile
import unittest

SOURCE=Path(__file__).resolve().parents[1]/'research-evidence/d2-source-candidate'
spec=importlib.util.spec_from_file_location('d2_source_check',SOURCE/'verify_candidate.py')
checker=importlib.util.module_from_spec(spec);spec.loader.exec_module(checker)

class D2SourceCandidateTests(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory();self.root=Path(self.tmp.name)
        for name in ['documents.json','metadata.json']:(self.root/name).write_bytes((SOURCE/name).read_bytes())
    def tearDown(self):self.tmp.cleanup()
    def mutate(self, name, fn):
        p=self.root/name;data=json.loads(p.read_text());fn(data);p.write_text(json.dumps(data,ensure_ascii=False))
    def reject(self):
        with self.assertRaises(ValueError):checker.verify(self.root)
    def test_valid_candidate_and_nonmutation(self):
        before={p.name:p.read_bytes() for p in self.root.iterdir()}
        result=checker.verify(self.root)
        self.assertEqual(result['documents'],14);self.assertEqual(result['excerptWords'],267)
        self.assertEqual(result['status'],'SOURCE_FORMAT_AND_BINDING_VALID_NOT_EXECUTABLE')
        self.assertEqual(before,{p.name:p.read_bytes() for p in self.root.iterdir()})
    def test_modified_text_rejected(self):
        self.mutate('documents.json',lambda d:d[0].update(contentText=d[0]['contentText']+'changed'));self.reject()
    def test_authorization_promotion_rejected(self):
        self.mutate('documents.json',lambda d:d[0].update(publicationReviewId='APPROVED'));self.reject()
    def test_send_status_promotion_rejected(self):
        self.mutate('metadata.json',lambda d:d.update(modelSend='COMPLETED'));self.reject()
    def test_duplicate_source_rejected_even_when_metadata_matches(self):
        self.mutate('documents.json',lambda d:d[1].update(url=d[0]['url']))
        self.mutate('metadata.json',lambda d:d['sources'][1].update(sourceUrl=d['sources'][0]['sourceUrl']));self.reject()
    def test_rehashed_quote_edit_still_fails_parent_excerpt_digest(self):
        def change(d):
            d[0]['contentText']=d[0]['contentText'].replace('Picklist Mode','Wrong Mode')
            d[0]['contentSha256']=checker.sha(d[0]['contentText'].encode())
        self.mutate('documents.json',change)
        updated=json.loads((self.root/'documents.json').read_text())[0]['contentSha256']
        self.mutate('metadata.json',lambda d:d['sources'][0].update(contentSha256=updated))
        self.reject()
    def test_unparsed_malformed_excerpt_cannot_hide_extra_text(self):
        def change(d):
            d[0]['contentText']=d[0]['contentText'].replace('[Excerpt 1','[Excerpt malformed]\n'+'payload '*100+'\n\n[Excerpt 1',1)
            d[0]['contentSha256']=checker.sha(d[0]['contentText'].encode())
        self.mutate('documents.json',change)
        updated=json.loads((self.root/'documents.json').read_text())[0]['contentSha256']
        self.mutate('metadata.json',lambda d:d['sources'][0].update(contentSha256=updated))
        with self.assertRaisesRegex(ValueError,'excerpt coverage'):checker.verify(self.root)
    def test_reviewed_body_digest_is_checked(self):
        self.mutate('metadata.json',lambda d:d['sources'][0].update(contentSha256='0'*64));self.reject()
    def test_unicode_timestamp_rejected_consistently(self):
        value='２０２６-10-25T12:03:29Z'
        self.mutate('documents.json',lambda d:d[0].update(observedAt=value))
        self.mutate('metadata.json',lambda d:d['sources'][0].update(observedAtUtc=value));self.reject()
    def test_duplicate_json_key_rejected(self):
        p=self.root/'metadata.json';p.write_text('{"modelSend":"NOT_RUN","modelSend":"COMPLETED"}');self.reject()

if __name__=='__main__':unittest.main()
