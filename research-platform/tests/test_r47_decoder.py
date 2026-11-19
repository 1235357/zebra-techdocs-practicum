from pathlib import Path
from unittest import TestCase
import json
from lxml import html
from fastapi.testclient import TestClient
from backend.vercel_runtime import create_vercel_app

D=Path(__file__).resolve().parent.parent/'frontend/document-reader'
CID='ZF-c2d1cc81b9768388'
SITE='zebra-techdocs-practicum.vercel.app'
class DecoderReadback(TestCase):
    def test_same_section_and_fidelity(self):
        original,marked,clean=[html.fromstring((D/n).read_bytes()) for n in
          ('sc13-original.html','sc13-revised.html','sc13-wt5400-clean.html')]
        def visible(tree, expression):
            return [e.text_content() for e in tree.xpath(expression)]
        for v in (marked,clean):
            p=v.get_element_by_id('verify-decoder-settings')
            self.assertEqual(p.xpath('preceding-sibling::h2[1]')[0].get('id'),'scannerinputparameters')
            self.assertIn('case sensitive',p.getprevious().text_content())
            self.assertIn('Support for decode parameters',p.getprevious().getprevious().text_content())
            for expr in ('//pre','//table','//blockquote'):
                self.assertEqual(visible(original,expr),visible(v,expr))
            self.assertFalse(v.xpath('//script|//iframe|//form'))
        self.assertTrue(marked.get_element_by_id('verify-decoder-settings').xpath('.//ins'))
        self.assertFalse(clean.xpath('//ins|//*[@id="set-config-multiple-plugin-bundles"]'))
        self.assertTrue(marked.get_element_by_id('set-config-multiple-plugin-bundles') is not None)

    def test_case_and_production_routes(self):
        t=json.loads((D/'table-data.json').read_bytes())
        r,=[r for r in t['rows'] if r[0]==CID]
        self.assertTrue(r[9].endswith('sc13-revised.html#verify-decoder-settings'))
        with TestClient(create_vercel_app({'VERCEL_ENV':'production','VERCEL_PROJECT_PRODUCTION_URL':SITE,'VERCEL_GIT_COMMIT_REF':'main'})) as c:
            for n in ('sc13-wt5400-clean.html','sc13-wt5400-evidence.html','sc13-revised.html'):
                u=c.get('/document-reader/'+n)
                self.assertEqual((u.status_code,u.content),(200,(D/n).read_bytes()))
            self.assertEqual(c.get('/document-reader/sc13-wt5400-other.html').status_code,404)
