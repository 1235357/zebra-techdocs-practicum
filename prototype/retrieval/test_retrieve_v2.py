import unittest
from retrieve_v2 import retrieve

class Tests(unittest.TestCase):
    def row(self, q='reboot', e='status', url='https://example.test/a'):
        return {'question': q, 'evidence': e, 'url': url}
    def test_heading_priority(self):
        rows=[self.row('other', 'reboot '*100), self.row('reboot','status','https://example.test/b')]
        self.assertEqual(retrieve('reboot',rows)[0]['url'],rows[1]['url'])
    def test_repetition_invariant(self):
        self.assertEqual(retrieve('reboot',[self.row(e='reboot')])[0]['score'],retrieve('reboot',[self.row(e='reboot '*100)])[0]['score'])
    def test_empty(self):
        with self.assertRaises(ValueError):retrieve(' ',[])
    def test_nonstring(self):
        with self.assertRaises(ValueError):retrieve(None,[])
    def test_long(self):
        with self.assertRaises(ValueError):retrieve('a'*2001,[])
    def test_limits(self):
        for n in [0,-1,26,True,1.5]:
            with self.assertRaises(ValueError):retrieve('reboot',[],n)
    def test_corpus_bound(self):
        with self.assertRaises(ValueError):retrieve('reboot',[self.row()]*257)
    def test_no_overlap(self):self.assertEqual(retrieve('unrelated',[self.row()]),[])
    def test_empty_corpus(self):self.assertEqual(retrieve('reboot',[]),[])
    def test_tie_order(self):
        self.assertEqual(retrieve('reboot',[self.row(url='b'),self.row(url='a')])[0]['url'],'a')
    def test_no_mutation(self):
        r=self.row();retrieve('reboot',[r]);self.assertNotIn('score',r)
    def test_text_is_data(self):
        self.assertEqual(retrieve('$(touch /tmp/notexecuted)',[self.row()]),[])
if __name__=='__main__':unittest.main()
