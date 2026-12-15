import http.client, json, socket, sys, tempfile, threading
from pathlib import Path
sys.path.insert(0,str(Path.cwd()))
import server

payload=Path('validation016/raw/source.mp4').read_bytes()
with tempfile.TemporaryDirectory() as data, server.create_server('127.0.0.1',0,Path(data)) as app:
    threading.Thread(target=app.serve_forever,daemon=True).start()
    def post(route,body,headers=None,cut=False):
        conn=http.client.HTTPConnection('127.0.0.1',app.server_port,timeout=8)
        request=body if isinstance(body,bytes) else json.dumps(body).encode()
        conn.request('POST','/api/'+route,request,{'Authorization':'Bearer '+server.TOKEN,**(headers or {})})
        if cut:
            conn.sock.shutdown(socket.SHUT_WR)
        response=conn.getresponse()
        content=response.read()
        conn.close()
        print(route,response.status)
        if cut:
            assert response.status==400
            return
        assert response.status==200
        return json.loads(content)
    post('plan',{'rows':[dict(analise='test',id='sample',stage='test',trial=1,dia=1)]})
    post('heartbeat',dict(client='mobile',label='phone',ready=True))
    job=post('start',{})['job']['id']
    headers={'X-Job':job,'X-Client':'mobile','Content-Type':'video/mp4','X-Duration-Ms':'1000'}
    post('video',payload[:40],{**headers,'Content-Length':str(len(payload))},True)
    folder=Path(data)/'videos'
    assert not list(folder.iterdir()) and not server.STATE['rows'][0].get('video')
    post('video',payload,headers)
    files=list(folder.glob('*.mp4'))
    assert len(files)==1 and files[0].read_bytes()==payload
    print('PASS: loopback premature EOF, no partial file, same-job retry byte identical')
    app.shutdown()
