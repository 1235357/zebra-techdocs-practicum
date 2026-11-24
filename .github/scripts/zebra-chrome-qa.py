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
    'project-shift.html': '563c7faaa7733a6a36d6a95b9816b89f5d0d483f136d58c6c1524640b6851e38',
    'project-shift.css': '226f96c8f32d1ccb16ab4e684b56609f01ff1c4acef2c2f60b6da6788ae93151',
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
            if self.path not in ('/document-reader/project-shift.html', '/document-reader/project-shift.css'):
                self.send_error(404)
                return
            name = self.path.rsplit('/',1)[1]
            self.send_response(200)
            self.send_header('Content-Type', 'text/html; charset=utf-8' if name.endswith('.html') else 'text/css')
            self.send_header('Content-Security-Policy', "default-src 'none'; style-src 'self'")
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
                for width in (1200,320):
                    call('/goog/cdp/execute',{'cmd':'Emulation.setDeviceMetricsOverride','params':{'width':width,'height':900,'deviceScaleFactor':1,'mobile':False}})
                    call('/url',{'url':f'http://127.0.0.1:{server.server_port}/document-reader/project-shift.html'})
                    assert evaluate("return [...document.styleSheets].some(x=>x.href?.endsWith('/project-shift.css'))")
                    assert evaluate("return getComputedStyle(document.querySelector('.comparison')).display") == 'grid'
                    assert evaluate("return innerWidth") == width
                    metrics=evaluate("return {viewport:innerWidth,client:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth}")
                    print(width,'px dimensions',json.dumps(metrics),flush=True)
                    assert metrics['viewport']==width and metrics['scroll']==metrics['client'], metrics
                    assert evaluate("return document.querySelector('#writer-pattern').open") is False
                    for _ in range(30):
                        key('\ue004')
                        if evaluate("return document.activeElement.matches('#writer-pattern > summary')"):
                            break
                    else: raise AssertionError('Keyboard focus did not reach the writer pattern')
                    assert evaluate("const s=getComputedStyle(document.activeElement); return s.outlineStyle==='solid' && parseFloat(s.outlineWidth)>0;")
                    assert evaluate("return getComputedStyle(document.querySelector('.comparison')).gridTemplateColumns.trim().split(/\\s+/).length") == (1 if width==320 else 2)
                    key('\ue007')
                    assert evaluate("return document.querySelector('#writer-pattern').open") is True
                    metrics=evaluate("return {viewport:innerWidth,client:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth}")
                    print(width,'px dimensions',json.dumps(metrics),flush=True)
                    assert metrics['viewport']==width and metrics['scroll']==metrics['client'], metrics
                    assert evaluate("return document.querySelectorAll('#writer-pattern li a').length") == 2
                    for index in range(2):
                        key('\ue004')
                        assert evaluate("return [...document.querySelectorAll('#writer-pattern li a')].indexOf(document.activeElement)") == index
                    for _ in range(2):
                        call('/actions',{'actions':[{'type':'key','id':'keyboard','actions':[
                            {'type':'keyDown','value':'\ue008'},{'type':'keyDown','value':'\ue004'},
                            {'type':'keyUp','value':'\ue004'},{'type':'keyUp','value':'\ue008'}]}]})
                    assert evaluate("return document.activeElement.matches('#writer-pattern > summary')")
                    key('\ue00d')
                    assert evaluate("return document.querySelector('#writer-pattern').open") is False
                    print(width,'px: keyboard focus, Enter open, Space close, 2 source links, no horizontal overflow')
            finally:
                if session:
                    with contextlib.suppress(Exception): wd(base,'DELETE',session)
                driver.terminate()
                server.shutdown()


if __name__=='__main__':
    run(Path(sys.argv[1]))
