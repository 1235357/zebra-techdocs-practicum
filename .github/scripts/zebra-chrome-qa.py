"""Test the exact local Zebra HTML/CSS offline using ChromeDriver (W3C WebDriver)."""
import contextlib
import hashlib
import http.server
import json
import re
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import threading
import time
from urllib.request import ProxyHandler, Request, build_opener

PINS = {
    'project-shift.html': 'ee730626a2bf3747e84d0fe612d485b565ead67a5804b1788825a52c3baa849d',
    'project-shift-comparison.svg': '999972251ae33889531226c3febcad0f66b5d9d128df8c5bd093deb88671ae91',
    'project-shift.css': 'fc5546e95b1de6c838416af08604c64ca19a13dae0cfe2a258854c18d75e412b',
}
NO_PROXY = build_opener(ProxyHandler({}))


def wd(base, method, path, data=None):
    body = None if data is None else json.dumps(data).encode()
    with NO_PROXY.open(Request(base + path, data=body, method=method,
                         headers={'Content-Type':'application/json'}), timeout=45 if path=='/session' else 12) as r:
        return json.load(r)['value']


def run(reader_dir):
    files = {name:(reader_dir/name).read_bytes() for name in PINS}
    assert all(hashlib.sha256(value).hexdigest() == PINS[name] for name,value in files.items())
    class Handler(http.server.BaseHTTPRequestHandler):
        def do_GET(self):
            if self.path not in {'/document-reader/'+name for name in PINS}:
                self.send_error(404)
                return
            name = self.path.rsplit('/',1)[1]
            self.send_response(200)
            self.send_header('Content-Type', 'text/html; charset=utf-8' if name.endswith('.html') else ('image/svg+xml' if name.endswith('.svg') else 'text/css'))
            self.send_header('Content-Security-Policy', "default-src 'none'; style-src 'self'; img-src 'self'")
            self.end_headers()
            self.wfile.write(files[name])
        def log_message(self,*args): pass

    driver_path = shutil.which('chromedriver')
    assert driver_path, 'ChromeDriver not available on this runner'
    with http.server.ThreadingHTTPServer(('127.0.0.1',0),Handler) as server, tempfile.TemporaryDirectory() as temp:
        t=threading.Thread(target=server.serve_forever,daemon=True)
        t.start()
        driver_log = Path(temp) / 'driver.log'
        with driver_log.open('wb') as log, subprocess.Popen([driver_path,'--port=0'],stdout=log,stderr=subprocess.STDOUT) as driver:
            session=None
            try:
                for _ in range(40):
                    if driver.poll() is not None:
                        raise RuntimeError('ChromeDriver terminated')
                    m=re.search(r'ChromeDriver was started successfully on port (\d+)',driver_log.read_text(errors='replace'))
                    if m and 0 < int(m[1]) < 65536:
                        base=f'http://127.0.0.1:{m[1]}'
                        if wd(base,'GET','/status').get('ready') is True:
                            break
                    time.sleep(.1)
                else: raise RuntimeError('Own ChromeDriver did not become ready')
                ans=wd(base,'POST','/session',{'capabilities':{'alwaysMatch':{'browserName':'chrome',
                     'goog:chromeOptions':{'args':['--headless','--disable-background-networking','--disable-component-update','--no-first-run']}}}})
                session='/session/'+ans['sessionId']
                print('Browser:',ans['capabilities'].get('browserVersion'))
                def call(cmd,data): return wd(base,'POST',session+cmd,data)
                def evaluate(code): return call('/execute/sync',{'script':code,'args':[]})
                def key(code):
                    call('/actions',{'actions':[{'type':'key','id':'keyboard','actions':[{'type':'keyDown','value':code},{'type':'keyUp','value':code}]}]})
                for width in (1440,768,320):
                    call('/goog/cdp/execute',{'cmd':'Emulation.setDeviceMetricsOverride','params':{'width':width,'height':900,'deviceScaleFactor':1,'mobile':False}})
                    call('/url',{'url':f'http://127.0.0.1:{server.server_port}/document-reader/project-shift.html'})
                    assert evaluate("return [...document.styleSheets].some(x=>x.href?.endsWith('/project-shift.css'))")
                    assert evaluate("return getComputedStyle(document.querySelector('.comparison')).display") == 'grid'
                    assert evaluate("return innerWidth") == width
                    metrics=evaluate("return {viewport:innerWidth,client:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth}")
                    print(width,'px dimensions',json.dumps(metrics),flush=True)
                    assert metrics['viewport']==width and metrics['scroll']==metrics['client'], metrics
                    assert evaluate("return document.querySelectorAll('.comparison').length") == 3
                    cols=evaluate("return [...document.querySelectorAll('.comparison')].map(x=>getComputedStyle(x).gridTemplateColumns.trim().split(/\\s+/).length)")
                    assert cols == ([1,1,1] if width<=704 else [2,2,2]), cols
                    assert evaluate("return [...document.querySelectorAll('.comparison article')].slice(0,4).every(x=>x.querySelectorAll(':scope > p').length >= 4)")
                    assert evaluate("return document.querySelector('#writer-pattern').open") is True
                    target='#response-datawedge-8139-instant'
                    assert evaluate(f"return document.querySelector('{target}').open") is False
                    for _ in range(35):
                        key('\ue004')
                        if evaluate(f"return document.activeElement.matches('{target} > summary')"):
                            break
                    else: raise AssertionError('Keyboard focus missed the saved answer')
                    assert evaluate("const s=getComputedStyle(document.activeElement); return s.outlineStyle==='solid' && parseFloat(s.outlineWidth)>0;")
                    key('\ue007')
                    assert evaluate(f"return document.querySelector('{target}').open") is True
                    assert evaluate(f"return document.querySelector('{target} .raw-answer').innerText.includes('8.1.39')")
                    metrics=evaluate("return {viewport:innerWidth,client:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth}")
                    print(width,'px answer expanded:',json.dumps(metrics),flush=True)
                    assert metrics['viewport']==width and metrics['scroll']==metrics['client'], metrics
                    key('\ue00d')
                    assert evaluate(f"return document.querySelector('{target}').open") is False
                    assert evaluate("return ['progress','example','instant-title','next','speaker-notes'].every(x=>document.getElementById(x))")
                    print(width,'px: all three comparisons, visible keyboard focus, full answer opens/closes, route landmarks preserved',flush=True)

                    assert evaluate("const i=document.querySelector('figure img[src$=\"project-shift-comparison.svg\"]'); return !!(i?.complete&&i.naturalWidth===1080&&i.naturalHeight===540&&i.alt.trim()&&i.closest('figure').querySelector('figcaption'))")
                    assert evaluate("return !document.querySelector('a[href*=\"viewer.diagrams.net\"]')")
                    assert evaluate("return document.documentElement.lang === 'en'")
                    assert evaluate("return document.querySelectorAll('#action-wording-example').length===1")
                    for _ in range(40):
                        key('\ue004')
                        if evaluate("return document.activeElement.matches('#writer-pattern > summary')"):
                            break
                    else: raise AssertionError('Keyboard focus missed the writing rule')
                    assert evaluate("return getComputedStyle(document.activeElement).outlineStyle==='solid'")
                    key('\ue007')
                    assert evaluate("return document.querySelector('#writer-pattern').open") is False
                    key('\ue00d')
                    assert evaluate("return document.querySelector('#writer-pattern').open") is True
                    assert evaluate("return document.documentElement.scrollWidth === document.documentElement.clientWidth")
                    print(width,'px: candidate writing disclosure and inline figure verified',flush=True)

            finally:
                if session:
                    with contextlib.suppress(Exception): wd(base,'DELETE',session)
                driver.terminate()
                server.shutdown()


if __name__=='__main__':
    run(Path(__file__).resolve().parents[1] / 'zebra-qa-candidate')
