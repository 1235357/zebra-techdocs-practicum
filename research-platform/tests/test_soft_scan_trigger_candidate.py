import json
import re
import unittest
from pathlib import Path
from unittest.mock import patch

from fastapi.testclient import TestClient
from backend.vercel_runtime import create_vercel_app, PUBLIC_HOST

ROOT = Path(__file__).resolve().parents[1]
PFX = '/document-reader/soft-scan-trigger15/'
HTML = ('index.html','clean.html','original.html','provenance.html')
MAIN = {'VERCEL_ENV':'production','VERCEL_PROJECT_PRODUCTION_URL':PUBLIC_HOST,'VERCEL_GIT_COMMIT_REF':'main'}

class SoftScanTriggerRouteTests(unittest.TestCase):
    def test_exact_routes_csp_and_scope(self):
        with TestClient(create_vercel_app(MAIN)) as client:
            home=client.get('/')
            self.assertEqual(home.status_code,200)
            corpus=client.get('/document-reader/corpus-v2.json')
            self.assertEqual(corpus.status_code,200)
            matches=[x for x in corpus.json()['cases'] if x['id']=='DW-SO-76280041']
            self.assertEqual(len(matches),1)
            self.assertEqual(matches[0]['revisionUrl'],PFX+'index.html#resultcodes')
            for name in (*HTML,'review.css'):
                with self.subTest(route=name):
                    res=client.get(PFX+name)
                    self.assertEqual(res.status_code,200)
                    self.assertEqual(res.content,(ROOT/'frontend/document-reader/soft-scan-trigger15'/name).read_bytes())
                    self.assertIn("connect-src 'none'",res.headers['content-security-policy'])
                    self.assertNotIn('unsafe-inline',res.headers['content-security-policy'])
                    self.assertEqual(client.post(PFX+name).status_code,404)
            for name in ('','other.html','index.html/'):
                self.assertEqual(client.get(PFX+name).status_code,404)
        for mode in ({}, {**MAIN,'VERCEL_GIT_COMMIT_REF':'other'}):
            with TestClient(create_vercel_app(mode)) as client:
                for name in (*HTML,'review.css'):
                    self.assertEqual(client.get(PFX+name).status_code,404)

    def test_original_clean_marked_exact_body_and_report_scope(self):
        directory=ROOT/'frontend/document-reader/soft-scan-trigger15'
        variants=[(directory/name).read_text() for name in HTML[:3]]
        marked,clean,original=(re.search(r'<main>(.*?)</main>',s,re.S)[1] for s in variants)
        self.assertIn('href="#example"',original)
        self.assertEqual(clean,original.replace('href="#example"','href="#generateandreceiveresults"',1))
        self.assertEqual(marked.count('<del '),1)
        self.assertEqual(marked.count('<ins>'),1)
        self.assertIn('href="#generateandreceiveresults"',marked)
        self.assertIn('This is a documentation navigation change',marked)
        regex=r'<pre><code>.*?</code></pre>'
        code=re.findall(regex,original,re.S)
        self.assertEqual(len(code),6)
        for variant in variants:
            self.assertEqual(re.findall(regex,variant,re.S),code)
            self.assertIn('id="resultcodes"',variant)
            self.assertIn('id="generateandreceiveresults"',variant)
            self.assertIn('href="/#case-table"',variant)
            self.assertNotRegex(variant,r'<(?:script|style|form|iframe)\b')
        provenance=(directory/'provenance.html').read_text()
        self.assertIn('not an application or device fix',provenance)
        self.assertIn('does not report this bad link',provenance)

    def test_exact_ninth_preservation_and_inventory_guards(self):
        import test_ehs_lifecycle as history
        t=history.SOFT_SCAN_TRIGGER_TRANSITIONS
        before={path:original for path,original,_ in t}
        after={path:replacement for path,_,replacement in t}
        self.assertEqual(history.apply_soft_scan_trigger_transition(before),after)
        for path in before:
            with self.assertRaisesRegex(ValueError,'Soft Scan Trigger transition mismatch: '+path):
                history.apply_soft_scan_trigger_transition(dict(before,**{path:'0'*40}))
        fixture={f'historic/{i}' for i in range(460)}
        files=history.SOFT_SCAN_TRIGGER_FILES
        with patch.object(history,'validate_emdk_setup_inventory') as prior:
            history.validate_soft_scan_trigger_inventory(fixture|files)
            prior.assert_called_once_with(fixture)
            for wrong in ((fixture|files)-{next(iter(files))},(fixture|files)|{'extra'},
                          [*fixture,*files,next(iter(files))]):
                with self.assertRaisesRegex(ValueError,'Exact Soft Scan Trigger inventory required'):
                    history.validate_soft_scan_trigger_inventory(wrong)
