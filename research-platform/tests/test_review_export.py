"""Offline HTML artifact checks; no semantic or device acceptance."""
import copy
from html.parser import HTMLParser
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest
from backend.contracts import StartupError
from backend.research_contracts import hash_text
from tools.render_selected_review import render_review

ROOT=Path(__file__).resolve().parents[1]
EVIDENCE=ROOT/'research-evidence/d1-20261025'

class Markup(HTMLParser):
    def __init__(self):super().__init__();self.tags=[];self.attrs=[];self.text=[]
    def handle_starttag(self,tag,attrs):self.tags.append(tag);self.attrs.append((tag,dict(attrs)))
    def handle_data(self,data):self.text.append(data)

class ReviewExportTests(unittest.TestCase):
    def setUp(self):
        self.data=json.loads((EVIDENCE/'selected-claim-reviews.json').read_text())
        self.projection=json.loads((EVIDENCE/'research_public.candidate.json').read_text())

    def test_actual_artifact_preserves_output_and_bounds(self):
        before=copy.deepcopy((self.data,self.projection))
        html=render_review(self.projection,self.data);p=Markup();p.feed(html)
        self.assertEqual(p.tags.count('article'),6)
        self.assertIn(self.projection['cases'][0]['runs'][0]['output']['publishedText'],''.join(p.text))
        for value in ('IN_REVIEW','NOT_ESTABLISHED','Hardware NOT_RUN','not the whole answer'):
            self.assertIn(value,html)
        self.assertEqual(before,(self.data,self.projection))

    def test_redacted_partial_metadata_is_not_hidden(self):
        run=self.projection['cases'][0]['runs'][0]
        run['output'].update(representation='REDACTED',completeness='PARTIAL',
                             originalOutputSha256='a'*64,redactionNote='Synthetic removal note')
        self.projection['executionReceipts'][0]['originalOutputSha256']='a'*64
        html=render_review(self.projection,self.data)
        self.assertIn('Representation: REDACTED',html)
        self.assertIn('Completeness: PARTIAL',html)
        self.assertIn('Synthetic removal note',html)
        self.assertNotIn('Unchanged visible model answer',html)
        self.assertNotIn('原始回答',html)
        self.assertIn('<h1>Zebra D1: recorded answer and selected evidence review</h1>',html)

    def test_no_active_content_or_automatic_external_resources(self):
        p=Markup();p.feed(render_review(self.projection,self.data))
        self.assertFalse(set(p.tags)&{'script','iframe','img','object','embed','form','link','audio','video'})
        for tag,attrs in p.attrs:
            self.assertFalse(any(k.startswith('on') for k in attrs))
            self.assertNotIn('src',attrs)
            if tag=='a':
                self.assertTrue(attrs['href'].startswith('https://techdocs.zebra.com/'))
                self.assertEqual(attrs['rel'],'noopener noreferrer')
        self.assertTrue(any(a.get('http-equiv')=='Content-Security-Policy' for _,a in p.attrs))

    def test_malicious_text_is_escaped_and_not_executed(self):
        payload='</pre><script>alert(1)</script><img src=x onerror=alert(2)>'
        self.data['claims'][0]['limitations']=payload
        self.data['claims'][0]['assessments'][0]['reason']=payload
        run=self.projection['cases'][0]['runs'][0]
        output=run['output']['publishedText']+'\n'+payload;h=hash_text(output)
        run['output'].update(publishedText=output,publishedTextSha256=h,originalOutputSha256=h)
        self.projection['executionReceipts'][0]['originalOutputSha256']=h
        self.projection['publicationReceipts'][-1]['artifactSha256s']=[h]
        self.data['outputSha256']=h
        html=render_review(self.projection,self.data);p=Markup();p.feed(html)
        self.assertNotIn('script',p.tags);self.assertNotIn('img',p.tags)
        self.assertIn(payload,''.join(p.text))

    def test_mismatch_or_unsafe_source_prevents_render(self):
        for key,value in [('outputSha256','0'*64),('modelInputSha256','0'*64)]:
            data=copy.deepcopy(self.data);data[key]=value
            with self.assertRaises(StartupError):render_review(self.projection,data)
        self.data['claims'][0]['sourceUrl']='javascript:alert(1)'
        with self.assertRaises(StartupError):render_review(self.projection,self.data)

    def test_disagreement_is_visible_not_pass(self):
        self.data['claims'][0]['assessments'][1]['verdict']='INSUFFICIENT_EVIDENCE'
        self.data['claims'][0]['rootAdjudication']['needed']=True
        html=render_review(self.projection,self.data)
        self.assertIn('UNRESOLVED · assessments disagree',html)
        self.assertIn('Unresolved selected statements: 1',html)

    def test_cli_new_output_and_no_overwrite(self):
        with tempfile.TemporaryDirectory() as td:
            target=Path(td)/'review.html'
            command=[sys.executable,'-B','-m','tools.render_selected_review',str(EVIDENCE/'selected-claim-reviews.json'),str(EVIDENCE/'research_public.candidate.json'),str(target)]
            r=subprocess.run(command,cwd=ROOT,capture_output=True,text=True,timeout=10)
            self.assertEqual(r.returncode,0,r.stderr);before=target.read_bytes()
            r=subprocess.run(command,cwd=ROOT,capture_output=True,text=True,timeout=10)
            self.assertEqual(r.returncode,1);self.assertEqual(before,target.read_bytes())

    def test_invalid_cli_input_leaves_no_output(self):
        with tempfile.TemporaryDirectory() as td:
            target=Path(td)/'review.html'
            r=subprocess.run([sys.executable,'-B','-m','tools.render_selected_review',str(EVIDENCE/'input.txt'),str(EVIDENCE/'research_public.candidate.json'),str(target)],cwd=ROOT,capture_output=True,text=True,timeout=10)
            self.assertEqual(r.returncode,1);self.assertFalse(target.exists())
