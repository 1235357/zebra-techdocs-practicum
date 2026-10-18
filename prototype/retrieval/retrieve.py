"""Dependency-free development retrieval baseline. NOT an LLM or customer benchmark."""
import argparse, collections, datetime, hashlib, html.parser, json, math, re, urllib.request
from pathlib import Path
URL='https://techdocs.zebra.com/datawedge/15-0/guide/faq/'
class FAQParser(html.parser.HTMLParser):
    def __init__(self):
        super().__init__();self.rows=[];self.current=None;self.heading=False;self.skip=0
    def handle_starttag(self,tag,attrs):
        if tag in ('script','style'):self.skip+=1
        if tag=='h3':
            a=dict(attrs);self.current={'anchor':a.get('id',''),'question':'','evidence':''};self.rows.append(self.current);self.heading=True
        if tag in ('h2','footer'): self.current=None
    def handle_endtag(self,tag):
        if tag in ('script','style'):self.skip=max(0,self.skip-1)
        if tag=='h3':self.heading=False
    def handle_data(self,data):
        if self.current is not None and not self.skip:
            self.current['question' if self.heading else 'evidence']+=' '+data
    def records(self):
        for row in self.rows:
            row={k:re.sub(r'\s+',' ',v).strip() for k,v in row.items()}
            if row['question'] and row['evidence']:
                row['url']=URL+'#'+row['anchor'];yield row

STOP=set('a an the i my me you your we our it is are was were be been to of for in on at by with without and or but not do does did can could should would how what which why when just after before use using datawedge q'.split())
def tokens(text):return [t for t in re.findall(r'[a-z0-9]+',text.lower()) if t not in STOP]
def retrieve(query,rows,limit=3):
    if not query.strip():raise ValueError('empty question')
    if len(query)>2000:raise ValueError('question exceeds 2000 characters')
    q=set(tokens(query));docs=[tokens(r['question']+' '+r['evidence']) for r in rows]
    df=collections.Counter(t for d in docs for t in set(d));scores=[]
    for row,d in zip(rows,docs):
        tf=collections.Counter(d);score=sum(math.log(1+len(docs)/(1+df[t]))*tf[t]/(tf[t]+1) for t in q if tf[t])
        if score:scores.append({**row,'score':round(score,6)})
    return sorted(scores,key=lambda r:(-r['score'],r['url']))[:limit]
def main():
    a=argparse.ArgumentParser();a.add_argument('--refresh-public',action='store_true');a.add_argument('--question');a.add_argument('--cache',default='faq-cache.json');a.add_argument('--output',default='retrieval-run.json');args=a.parse_args()
    cache=Path(args.cache)
    if args.refresh_public:
        with urllib.request.urlopen(URL,timeout=20) as r:
            if r.geturl()!=URL:raise ValueError('unexpected final URL')
            body=r.read(2*1024*1024+1)
            if len(body)>2*1024*1024:raise ValueError('source exceeds bound')
        p=FAQParser();p.feed(body.decode('utf-8'));rows=list(p.records())
        if not rows:raise ValueError('no FAQ records parsed; no cache written')
        cache.write_text(json.dumps({'source':URL,'fetched_at_utc':datetime.datetime.now(datetime.timezone.utc).isoformat(),'sha256':hashlib.sha256(body).hexdigest(),'records':rows},indent=2))
    if args.question:
        source=json.loads(cache.read_text());hits=retrieve(args.question,source['records'])
        run={'question':args.question,'method':'lexical_public_FAQ_stopwords_v1','source_sha256':source['sha256'],'run_at_utc':datetime.datetime.now(datetime.timezone.utc).isoformat(),'retrieved':hits,'answer':None,'model_run_status':'NOT_RUN','device_test_status':'NOT_RUN','evaluation_partition':'development_only_answer_containing_FAQ','warning':'Top lexical match is not proof of a correct answer.'}
        Path(args.output).write_text(json.dumps(run,indent=2));print(json.dumps({'hits':[{k:h[k] for k in ['question','url','score']} for h in hits],'model_run_status':'NOT_RUN'},indent=2))
if __name__=='__main__':main()
