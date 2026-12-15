const {spawn, execFileSync} = require('node:child_process');
const {readFile, readdir, mkdtemp, writeFile} = require('node:fs/promises');
const path = require('node:path');
const assert = require('node:assert/strict');
const sleep = ms => new Promise(r => setTimeout(r,ms));
const processes = [];
async function until(fn) {
  for (let i=0;i<100;i++) {
    try { const result=await fn(); if(result) return result; } catch {}
    await sleep(150);
  }
  throw Error('Timed out: '+fn);
}
async function main(){
  const data = await mkdtemp(path.join(require('node:os').tmpdir(), 'br-'));
  const logs = [];
  const api = spawn('python',['server.py','--host','127.0.0.1','--port','0','--dados',path.join(data,'data')]);
  processes.push(api);
  api.stdout.on('data', bytes=>logs.push(String(bytes)));
  api.stderr.on('data', bytes=>logs.push(String(bytes)));
  const url=await until(()=>logs.join('').match(/http:\/\/localhost:\d+\/#[-\w]+/)?.[0]);
  const edge=spawn((process.env.EDGE_PATH || path.join(process.env['ProgramFiles(x86)'] || process.env.ProgramFiles,'Microsoft/Edge/Application/msedge.exe')),[
    '--headless=new','--disable-gpu','--no-sandbox','--disable-gpu-compositing','--disable-backgrounding-occluded-windows','--disable-renderer-backgrounding','--disable-background-timer-throttling','--no-first-run','--use-fake-ui-for-media-stream',
    '--use-fake-device-for-media-stream','--remote-debugging-port=0',
    '--user-data-dir='+path.join(data,'edge'),url
  ]);
  processes.push(edge); edge.on("exit",(c,s)=>console.log("edge exit",c,s));
  const port=await until(async()=> (await readFile(path.join(data,'edge','DevToolsActivePort'),'utf8')).split(/\r?\n/)[0]);
  const debug='http://127.0.0.1:'+port;
  async function connect(target){
    const ws = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise((resolve,reject)=>{ws.onopen=resolve;ws.onerror=reject});
    let next=0;
    const callbacks=new Map();
    ws.onmessage=({data})=>{
      const result=JSON.parse(data);
      callbacks.get(result.id)?.(result);
    };
    return async (expression, method="Runtime.evaluate", options)=>{
      const id=++next;
      const result=await new Promise(resolve=>{
        callbacks.set(id,resolve); setTimeout(()=>resolve({result:{exceptionDetails:{timeout:expression}}}),10000).unref();
        ws.send(JSON.stringify({id,method,params:options || {expression,awaitPromise:true,returnByValue:true}}));
      });
      callbacks.delete(id);
      if(result.result?.exceptionDetails) throw Error(JSON.stringify(result.result.exceptionDetails));
      return method==="Runtime.evaluate" ? result.result?.result?.value : result.result;
    };
  }
  console.log("CDP", debug); const target=await until(async()=> (await (await fetch(debug+'/json/list')).json()).find(t=>t.type==='page')); const pc=await connect(target);
  const wait=(browser, expression)=>until(()=>browser(expression));
  await wait(pc, "$('connection').textContent === 'Connected'");
  const target2=await (await fetch(debug+'/json/new?about:blank',{method:'PUT'})).json();
  const mobile=await connect(target2);
  await mobile(null,'Emulation.setUserAgentOverride',{userAgent:'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/130.0 Mobile Safari/537.36'});
  await mobile(null,'Page.navigate',{url:url.replace('localhost','127.0.0.1')});
  await wait(mobile, "document.querySelector('#phoneRole')?.open && $('connection').textContent==='Connected'");
  await mobile("$('phoneAsControl').click()");
  await mobile("$('idPrefix').value='BR'; $('idPrefix').dispatchEvent(new Event('input')); $('idPrefix').dispatchEvent(new Event('change',{bubbles:true}))");
  await wait(pc,"$('idPrefix').value==='BR'");
  await mobile("$('pickAnalysis').click(); $('assaySearch').value='fear condition'; $('assaySearch').dispatchEvent(new Event('input')); $('assayResults').querySelector('button').click()");
  await wait(pc,"/Fear Conditioning/.test($('analysis').value)");
  assert.equal(await pc("assays.length"),79);
  assert.equal(await pc("Object.values(translations).every(s=>assays.every(a=>Boolean(s['assay'+a.code])))"),true);
  await mobile("$('plan').requestSubmit()");
  await wait(pc,"state.rows[0]?.id==='BR0001'");
  await mobile("window.gumCalls=0;const original=navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);navigator.mediaDevices.getUserMedia=async q=>{if(q.video && ++window.gumCalls<4) throw new DOMException('camera busy','NotReadableError');return original(q)}");
  await mobile("$('switchRole').click(); $('phoneAsCamera').click()");
  await wait(mobile,"document.body.dataset.phone==='camera' && state.source===client && !state.job");
  assert.equal(await mobile("getComputedStyle($('record')).display"),'none');
  await wait(pc,"!$('remotePreview').hidden && $('remotePreview').naturalWidth>0");
  await pc("post('capture',{sound:true,format:'mkv',mode:'24',zoom:125,sharpness:2,brightness:110,contrast:90,gain:2,saturation:80,left:20,right:10,top:25,bottom:5})");
  await wait(mobile,"state.capture.sound && $('mode').value==='24' && !cameraBusy && Boolean(stream)");
  await wait(mobile,"Math.abs(canvas.width/(video.videoWidth||1)-0.7)<0.01 && Math.abs(canvas.height/(video.videoHeight||1)-0.7)<0.01");
  const size=await mobile("[canvas.width,canvas.height]");
  await wait(pc, "!$('record').disabled");
  await pc("$('record').click()");
  await wait(mobile,"recorder?.state==='recording' && state.job?.status==='recording'");
  await wait(pc,"$('elapsed').textContent!=='00:00'");
  await wait(mobile,"$('elapsed').textContent!=='00:00'");
  await wait(pc, "!$('record').disabled");
  await pc("$('record').click()");
  await wait(pc,"state.rows[0].video?.endsWith('.mkv') && !state.job");
  const row=await pc("state.rows[0]");
  const info=JSON.parse(execFileSync('ffprobe',['-v','error','-show_streams','-show_format','-of','json',path.join(row.videoFolder,row.video)]));
  const picture=info.streams.find(s=>s.codec_type==='video');
  assert.deepEqual([picture.width,picture.height],size);
  assert.ok(info.streams.some(s=>s.codec_type==='audio'));
  assert.ok(row.duration>=1);
  await pc("$('exportMenu').click()");
  assert.deepEqual(await pc("Array.from($('exportDialog').querySelectorAll('[data-export]'),e=>e.textContent)"),['XLSX','CSV','TXT']);
  console.log('79 localized catalogue entries; two phone roles; draft, camera mode, filters and timers synchronized; controller preview received; Stop saved cropped MKV with sound at '+size.join('x')+'.');
}
main().then(()=>{for(const p of processes)p.kill();process.exit(0)}).catch(e=>{console.error(e);for(const p of processes)p.kill();process.exit(1)});
