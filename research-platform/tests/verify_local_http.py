"""Bounded real loopback HTTP/database smoke check; no model or external network."""
from pathlib import Path
import json
import tempfile
import threading
import time
import urllib.error
import urllib.request
import uvicorn
from backend.app import create_app

ROOT = Path(__file__).resolve().parents[1]
ORIGIN = 'http://127.0.0.1:8765'

def require(condition, message):
    if not condition:
        raise RuntimeError(message)

def request(path, payload=None):
    headers = {'Accept':'application/json'}
    data = None
    if payload is not None:
        data = json.dumps(payload).encode()
        headers.update({'Content-Type':'application/json','Origin':ORIGIN})
    with urllib.request.urlopen(urllib.request.Request(ORIGIN+path, data=data, headers=headers),timeout=5) as response:
        return json.loads(response.read())

def start(database):
    app = create_app(db_path=database, seed_path=str(ROOT/'data/seed.json'),frontend_dir=str(ROOT/'frontend'),origin=ORIGIN)
    server = uvicorn.Server(uvicorn.Config(app,host='127.0.0.1',port=8765,log_level='error',access_log=False))
    thread = threading.Thread(target=server.run,daemon=True)
    thread.start()
    deadline = time.monotonic()+5
    while not server.started:
        if not thread.is_alive() or time.monotonic()>deadline:
            server.should_exit=True
            raise RuntimeError('Bounded loopback server startup failed')
        time.sleep(.02)
    return server,thread

def stop(server,thread):
    server.should_exit=True
    thread.join(5)
    if thread.is_alive():
        raise RuntimeError('Loopback server did not stop within bound')

def main():
    with tempfile.TemporaryDirectory(prefix='zebra-http-real-seed-') as tmp:
        database=str(Path(tmp)/'research.sqlite3')
        server,thread=start(database)
        try:
            require(request('/api/health')['storage']=='sqlite-local', 'Health storage is not sqlite-local')
            require(len(request('/api/cases')['cases'])==5, 'Expected five public seed cases')
            result=request('/api/analyses',{'caseId':'DW-SO-67463829','idempotencyKey':'http-smoke-20261020'})
            saved=result['analysis']
            require(request('/api/analyses/'+saved['id'])['analysis']==saved, 'Independent analysis readback differs')
            require(not saved['liveModelRun'], 'Smoke check unexpectedly claims a live model run')
            require(request('/api/analyses',{'caseId':'DW-SO-67463829','idempotencyKey':'http-smoke-20261020'})['reused'], 'Idempotent analysis request was not reused')
            with urllib.request.urlopen(ORIGIN+'/',timeout=5) as page:
                body = page.read()
                require('<title>Forum maintenance agent demo · Zebra research prototype</title>'.encode('utf-8') in body, 'Demo page title differs')
                require(b'id="question-detail"' in body, 'Demo question detail is missing')
                require(b'id="evidence"' in body, 'Demo evidence view is missing')
        finally:
            stop(server,thread)
        server,thread=start(database)
        try:
            require(request('/api/analyses/'+saved['id'])['analysis']==saved, 'Analysis did not persist across restart')
        finally:
            stop(server,thread)
        print(json.dumps({'realLocalHTTP':'PASS','seedCases':5,'independentReadback':'PASS','restartPersistence':'PASS','idempotency':'PASS','browser':'NOT_RUN','cloudDatabase':'NOT_CONFIGURED','newModelExecution':False}))

if __name__=='__main__':main()
