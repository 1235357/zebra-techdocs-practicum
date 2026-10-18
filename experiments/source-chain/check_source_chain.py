"""Bounded live check of four observed public TechDocs URLs; no crawling."""
import hashlib, json, urllib.request, urllib.error
from datetime import datetime, timezone
from pathlib import Path
URLS = [
'https://techdocs.zebra.com/datawedge/15-0/guide/faq/',
'https://techdocs.zebra.com/datawedge/15-0/guide/samples/tutorial-ReceiveScannedData',
'https://techdocs.zebra.com/datawedge/15-0/guide/samples/',
'https://techdocs.zebra.com/datawedge/15-0/guide/samples/multi-activity/',
]
class SameHost(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        from urllib.parse import urlparse
        u = urlparse(newurl)
        if u.scheme != 'https' or u.hostname != 'techdocs.zebra.com':
            raise ValueError('Unexpected redirect stopped: '+newurl)
        return super().redirect_request(req, fp, code, msg, headers, newurl)
def main():
    out=[]; opener=urllib.request.build_opener(SameHost())
    for url in URLS:
        item={'requested_url':url,'checked_at_utc':datetime.now(timezone.utc).isoformat()}
        try:
            try: response=opener.open(url,timeout=20)
            except urllib.error.HTTPError as e: response=e
            with response:
                body=response.read(2*1024*1024+1)
                if len(body)>2*1024*1024: raise ValueError('2 MiB limit exceeded')
                item.update(http_status=response.code,final_url=response.url,bytes_read=len(body),sha256=hashlib.sha256(body).hexdigest())
                text=body.decode('utf-8',errors='replace')
                item['page_not_found_marker']='Page not found' in text
                if url.endswith('/faq/'):
                    item['contains_tutorial_ReceiveScannedData_link']='tutorial-ReceiveScannedData' in text
        except Exception as e: item['error']=type(e).__name__+': '+str(e)
        out.append(item)
    result={'kind':'live_public_document_link_check','model_evaluation':False,'device_test':'NOT_RUN','checks':out}
    Path(__file__).with_name('live_source_chain_results.json').write_text(json.dumps(result,indent=2))
    print(json.dumps(result,indent=2))
if __name__=='__main__': main()
