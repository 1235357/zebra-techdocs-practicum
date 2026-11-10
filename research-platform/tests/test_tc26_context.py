from html.parser import HTMLParser
from pathlib import Path
import unittest

ROOT = Path(__file__).resolve().parents[1]
BASE = 'https://techdocs.zebra.com/emdk-for-xamarin/7-0/tutorial/barcodeapitutorial/'

class Structure(HTMLParser):
    def __init__(self):
        super().__init__()
        self.ids = []
        self.links = []
        self.active = []
        self.quotes = []
        self.in_quote = False
    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if 'id' in attrs:
            self.ids.append(attrs['id'])
        if tag == 'a':
            self.links.append(attrs.get('href', ''))
        if tag in ('script','iframe','form','input','img','object','embed') or any(k.startswith('on') for k in attrs):
            self.active.append(tag)
        if tag == 'blockquote':
            self.in_quote = True
    def handle_data(self, data):
        if self.in_quote and data.strip():
            self.quotes.append(data)
    def handle_endtag(self, tag):
        if tag == 'blockquote':
            self.in_quote = False

class TC26ContextTests(unittest.TestCase):
    def setUp(self):
        self.html = (ROOT/'frontend/mobile-evidence/tc26-comparison.html').read_text()
        self.p = Structure()
        self.p.feed(self.html)
    def test_internal_links_resolve_and_ids_are_unique(self):
        self.assertEqual(len(self.p.ids), len(set(self.p.ids)))
        for link in self.p.links:
            if link.startswith('#'):
                self.assertIn(link[1:], self.p.ids)
    def test_each_annotation_and_edit_has_reciprocal_link(self):
        for key in 'abc':
            for prefix in ('annotation', 'edit'):
                self.assertIn(f'id="{prefix}-{key}"', self.html)
                self.assertIn(f'href="#{prefix}-{key}"', self.html)
    def test_only_verified_official_fragments_and_no_invented_callback_anchor(self):
        self.assertEqual({link[len(BASE)+1:] for link in self.p.links if link.startswith(BASE+'#')},
                         {'initscanner','deinitscanner','scanner_statuseventhandler','regarding-emdk-barcode-scanning-apis'})
        self.assertIn('they have no separate heading anchor', self.html)
        self.assertIn('then continue to step 9', self.html)
    def test_short_quotes_remain_exact_and_no_automatic_external_content(self):
        self.assertEqual(self.p.quotes, ['scanner.Enable();','scanner.Read();'])
        self.assertEqual(self.p.active, [])
        css = (ROOT/'frontend/mobile-evidence/tc26-comparison.css').read_text()
        self.assertNotIn('@import', css)
        self.assertNotIn('url(', css)
    def test_proposal_version_and_capture_limits_are_explicit(self):
        for text in ('Other sections are omitted','not a reproduced page or a historical snapshot',
                     'Suggested placement:', 'not the reporter\'s installed EMDK version',
                     'not a demonstrated repair', 'No measured improvement is claimed',
                     '6 November 2026', '10 November 2026', 'Full-page reproduction rights have not been verified',
                     'Model run: NOT_RUN', 'Device run: NOT_RUN', 'Reader evaluation: NOT_RUN', 'Zebra approval: NONE'):
            self.assertIn(text, self.html)
    def test_accessibility_structure_and_case_report_link(self):
        self.assertIn('class="skip" href="#main"', self.html)
        self.assertIn('<caption>', self.html)
        self.assertEqual(self.html.count('scope="col"'), 2)
        self.assertEqual(self.html.count('scope="row"'), 3)
        self.assertIn('/mobile-evidence/#ZF-13bfdb2fe504ac65', self.p.links)

if __name__ == '__main__':
    unittest.main()
