from html.parser import HTMLParser
import unittest
from test_mobile_evidence_view import ROOT

class Structure(HTMLParser):
    def __init__(self):
        super().__init__(); self.ids=[]; self.links=[]; self.active=[]; self.headings=[]
    def handle_starttag(self, tag, attrs):
        a=dict(attrs)
        if 'id' in a:self.ids.append(a['id'])
        if tag=='a':self.links.append(a.get('href',''))
        if tag in ('script','iframe','form','input','img','object','embed') or any(k.startswith('on') for k in a):self.active.append(tag)

class ContextTests(unittest.TestCase):
    def setUp(self):
        self.html=(ROOT/'frontend/mobile-evidence/datawedge-comparison.html').read_text()
        self.p=Structure();self.p.feed(self.html)
    def test_internal_links_resolve_and_ids_are_unique(self):
        self.assertEqual(len(self.p.ids),len(set(self.p.ids)))
        for h in self.p.links:
            if h.startswith('#'):self.assertIn(h[1:],self.p.ids)
    def test_each_annotation_and_edit_has_reciprocal_link(self):
        for key in 'abc':
            self.assertIn(f'id="annotation-{key}"',self.html)
            self.assertIn(f'href="#edit-{key}"',self.html)
            self.assertIn(f'id="edit-{key}"',self.html)
            self.assertIn(f'href="#annotation-{key}"',self.html)
    def test_only_observed_official_section_fragments(self):
        base='https://techdocs.zebra.com/datawedge/8-1/guide/about/#'
        self.assertEqual({h[len(base):] for h in self.p.links if h.startswith(base)}, {'overview','newindatawedge81','whichversionisinstalled'})
    def test_no_automatic_external_content_or_interaction(self):
        self.assertEqual(self.p.active,[])
        css=(ROOT/'frontend/mobile-evidence/datawedge-comparison.css').read_text()
        self.assertNotIn('@import',css);self.assertNotIn('url(',css)
    def test_scope_placement_and_existing_instructions_are_explicit(self):
        for text in ('Other sections are omitted','not a reproduced page or a historical snapshot','Suggested placement:','Full-page reproduction rights have not been verified','already includes a version lookup procedure','10 November 2026'):
            self.assertIn(text,self.html)
    def test_keyboard_and_table_structure(self):
        self.assertIn('class="skip" href="#main"',self.html)
        self.assertIn('<caption>',self.html)
        self.assertEqual(self.html.count('scope="col"'),2)
        self.assertEqual(self.html.count('scope="row"'),5)

if __name__=='__main__':unittest.main()
