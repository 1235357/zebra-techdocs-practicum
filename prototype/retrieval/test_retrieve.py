import unittest
from retrieve import FAQParser,retrieve
class Tests(unittest.TestCase):
 def test_parse(self):
  p=FAQParser();p.feed('<h3 id="q">Question NFC?</h3><p>No NFC.</p><script>bad</script><h2>Next</h2><p>Exclude</p>');r=list(p.records());self.assertEqual(len(r),1);self.assertEqual(r[0]['evidence'],'No NFC.');self.assertTrue(r[0]['url'].endswith('#q'))
 def test_empty(self):
  with self.assertRaises(ValueError):retrieve(' ',[])
 def test_long(self):
  with self.assertRaises(ValueError):retrieve('x'*2001,[])
 def test_no_overlap(self):self.assertEqual(retrieve('bananas',[{'question':'NFC','evidence':'No','url':'x'}]),[])
 def test_relevant(self):self.assertEqual(retrieve('NFC',[{'question':'NFC','evidence':'No','url':'a'},{'question':'Profile','evidence':'App','url':'b'}])[0]['url'],'a')
 def test_tie(self):self.assertEqual(retrieve('NFC',[{'question':'NFC','evidence':'No','url':'b'},{'question':'NFC','evidence':'No','url':'a'}])[0]['url'],'a')
if __name__=='__main__':unittest.main()
