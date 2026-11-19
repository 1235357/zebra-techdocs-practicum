from pathlib import Path
from unittest import TestCase
from lxml import html
D=Path(__file__).resolve().parent.parent/'frontend/document-reader/emdk-scanning11'
class SharedPageReleaseVariant(TestCase):
 def test_second_anchor_in_place_and_no_code_change(self):
  o,m,c=[html.fromstring((D/f).read_bytes()) for f in ('original.html','index.html','clean.html')]
  a='debug-vs-release-scanner-startup'
  self.assertFalse(o.xpath(f'//*[@id="{a}"]'))
  for x in (m,c):
   n=x.get_element_by_id(a)
   self.assertEqual(n.getparent().getparent().getprevious().get('id'),'runningtheapplication')
   self.assertEqual(n.getparent().xpath('.//img/@src'),['assets/home_screen.png'])
   self.assertIn('https://developer.android.com/build/manage-manifests',n.xpath('.//a/@href'))
   self.assertIn('#enableandroidpermissions',n.xpath('.//a/@href'))
   self.assertEqual([e.text_content() for e in o.xpath('//pre')],[e.text_content() for e in x.xpath('//pre')])
   self.assertTrue(x.xpath('//*[@id="barcode-lifecycle-reference"]'))
  ev=html.fromstring((D/'provenance.html').read_bytes())
  self.assertIn('NOT_RUN',ev.get_element_by_id('release-variant-evidence').text_content())
