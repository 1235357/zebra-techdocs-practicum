"""Run draw.io's JSON embed protocol for a single public diagram in an isolated CI browser."""
import base64
import contextlib
import hashlib
import http.server
import os
from pathlib import Path
import re
import shutil
import subprocess
import tempfile
import threading
import time
from urllib.parse import unquote_to_bytes
from xml.etree import ElementTree as ET
from importlib.machinery import SourceFileLoader
from importlib.util import spec_from_loader, module_from_spec

from sys import argv
util = SourceFileLoader('zebra_chrome', argv[1])
spec = spec_from_loader(util.name, util)
qa = module_from_spec(spec)
util.exec_module(qa)
root = Path(argv[2])
types = {'export.html':'text/html', 'render.mjs':'text/javascript','drawio-protocol.mjs':'text/javascript',
         'Zebra-CS338-Two-Questions.drawio':'application/xml'}
files = {x:(root/x).read_bytes() for x in types}
assert hashlib.sha256(files['Zebra-CS338-Two-Questions.drawio']).hexdigest() == '1a01ca90b34046a563ad969b41edc0c556aac58b5d4a4b2d6b03e71083c229e6'
class Handler(http.server.BaseHTTPRequestHandler):
    def do_GET(self):
        name=self.path[1:]
        if name not in types:
            self.send_error(404)
            return
        self.send_response(200)
        self.send_header('Content-Type',types[name])
        self.send_header('Content-Security-Policy', "default-src 'none'; script-src 'self'; connect-src 'self'; frame-src https://embed.diagrams.net")
        self.end_headers()
        self.wfile.write(files[name])
    def log_message(self,*_): pass

with http.server.ThreadingHTTPServer(('127.0.0.1',0),Handler) as server, tempfile.TemporaryDirectory() as directory:
    threading.Thread(target=server.serve_forever,daemon=True).start()
    log_path=Path(directory)/'driver.log'
    with log_path.open('wb') as log, subprocess.Popen([shutil.which('chromedriver'),'--port=0'],stdout=log,stderr=subprocess.STDOUT) as driver:
        session=None
        try:
            for _ in range(60):
                m=re.search(r'ChromeDriver was started successfully on port (\d+)',log_path.read_text(errors='replace'))
                if m and 0<int(m[1])<65536:
                    base=f'http://127.0.0.1:{m[1]}'
                    if qa.wd(base,'GET','/status').get('ready') is True:
                        break
                time.sleep(.1)
            else: raise RuntimeError('ChromeDriver unavailable')
            s=qa.wd(base,'POST','/session',{'capabilities':{'alwaysMatch':{'browserName':'chrome','goog:loggingPrefs':{'browser':'ALL'},'goog:chromeOptions':{
                'args':['--headless','--disable-background-networking','--disable-component-update','--no-first-run']}}}})
            session='/session/'+s['sessionId']
            def call(name,data): return qa.wd(base,'POST',session+name,data)
            call('/url',{'url':f'http://127.0.0.1:{server.server_port}/export.html'})
            for _ in range(100):
                status=call('/execute/sync',{'script':"return document.querySelector('#report')?.textContent", 'args':[]})
                if status=='Exported': break
                if status and status.startswith('Error:'):
                    events=call('/execute/sync',{'script':"return document.querySelector('#report').dataset.events || '[]'", 'args':[]})
                    print('Official embed events:',events,flush=True)
                    tree=call('/goog/cdp/execute',{'cmd':'Page.getFrameTree','params':{}})
                    for child in tree.get('frameTree',{}).get('childFrames',[]):
                        f=child['frame']
                        print('Frame URL scheme:',f.get('url','').split(':',1)[0],
                              'embed destination:', 'embed.diagrams.net' in (f.get('url','')+f.get('unreachableUrl','')),
                              'unreachable:', bool(f.get('unreachableUrl')),flush=True)
                    with contextlib.suppress(Exception):
                        for item in call('/se/log',{'type':'browser'}):
                            m=item.get('message','')
                            if 'embed.diagrams.net' in m or 'Content Security Policy' in m or 'frame-ancestors' in m:
                                print('Browser diagnostic:',m[:380],flush=True)
                    raise RuntimeError(status)
                time.sleep(.5)
            else: raise RuntimeError('No successful draw.io export event')
            uri=call('/execute/sync',{'script':"return document.querySelector('#report').dataset.svg",'args':[]})
            meta,data=uri.split(',',1)
            assert meta.startswith('data:image/svg+xml')
            content=base64.b64decode(data,validate=True) if ';base64' in meta else unquote_to_bytes(data)
            assert 1000<len(content)<200000
            assert b'<!DOCTYPE' not in content and b'<!ENTITY' not in content
            svg=ET.fromstring(content)
            assert svg.tag=='{http://www.w3.org/2000/svg}svg'
            for x in svg.iter():
                assert x.tag.rsplit('}',1)[-1] not in ('script','foreignObject','iframe','object','embed')
                assert not any(k.rsplit('}',1)[-1].startswith('on') or
                   k.rsplit('}',1)[-1]=='href' and not v.startswith('#') for k,v in x.attrib.items())
            all_text=' '.join(svg.itertext())
            assert all(n in all_text for n in ('Two questions. Two kinds of evidence.','Before someone posts','After someone posts'))
            print('Official draw.io export:',hashlib.sha256(content).hexdigest(),len(content),flush=True)
            for i in range(0,len(content),1500):
                print('ZEBRA_SVG_CHUNK',str(i//1500).zfill(4),base64.b64encode(content[i:i+1500]).decode(),flush=True)
        finally:
            if session:
                with contextlib.suppress(Exception): qa.wd(base,'DELETE',session)
            driver.terminate()
            server.shutdown()
