const {spawn} = require('node:child_process');
const {readFile, readdir, mkdtemp} = require('node:fs/promises');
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
  const seconds = Number(process.argv[2]);
  assert.ok([10,60,300].includes(seconds));
  const data = path.resolve('work',process.argv[4]);
  const logs = [];
  const api = spawn('python',['server.py','--host','127.0.0.1','--port','0','--dados',path.join(data,'data')]);
  processes.push(api);
  api.stdout.on('data', bytes=>logs.push(String(bytes)));
  api.stderr.on('data', bytes=>logs.push(String(bytes)));
  const url=await until(()=>logs.join('').match(/http:\/\/localhost:\d+\/#[-\w]+/)?.[0]);
  const edge=spawn((process.env.EDGE_PATH || path.join(process.env['ProgramFiles(x86)'] || process.env.ProgramFiles,'Microsoft/Edge/Application/msedge.exe')),[
    '--headless=new','--no-sandbox','--disable-backgrounding-occluded-windows','--disable-renderer-backgrounding','--disable-background-timer-throttling','--no-first-run','--use-fake-ui-for-media-stream',
    '--remote-debugging-port=0',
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
    return async expression=>{
      const id=++next;
      const result=await new Promise(resolve=>{
        callbacks.set(id,resolve); setTimeout(()=>resolve({result:{exceptionDetails:{timeout:expression}}}),10000).unref();
        ws.send(JSON.stringify({id,method:'Runtime.evaluate',params:{expression,awaitPromise:true,returnByValue:true}}));
      });
      callbacks.delete(id);
      if(result.result?.exceptionDetails) throw Error(JSON.stringify(result.result.exceptionDetails));
      return result.result?.result?.value;
    };
  }
  console.log("CDP", debug); const pc=await connect(await until(async()=> (await (await fetch(debug+'/json/list')).json()).find(t=>t.type==='page')));
  const wait=(browser, expression)=>until(()=>browser(expression));
  await wait(pc,"document.querySelector('#connection').textContent === 'Connected'");

  await pc("window.ticks=[];const tr=CanvasCaptureMediaStreamTrack.prototype, realRequest=tr.requestFrame;tr.requestFrame=function(){ticks.push(performance.now());return realRequest.call(this)};true");
  if(process.argv[4].includes('avc')) await pc("const supported=MediaRecorder.isTypeSupported.bind(MediaRecorder);MediaRecorder.isTypeSupported=t=>t.startsWith('video/mp4')&&supported(t);true");
  await pc("post('plan',{rows:["+Number(process.argv[3])+"].map(h=>({analise:'Pilot',id:'Target',stage:'p'+h,trial:1,dia:1}))}).then(()=>true)");
  for (const [index,height] of [Number(process.argv[3])].entries()){
    const mode=height===720?'720p30':'30';
    await pc("post('select',{index:"+index+"}).then(()=>true)");
    await pc("post('capture',{mode:'"+mode+"'}).then(()=>true)");
    if (!index) await pc("$('camera').click()");
    await sleep(1500);
    console.log('Warm up',await pc("[$('actual').textContent,$('record').disabled]"));
    await wait(pc,"video.videoHeight==="+height+" && cameraReady && !$('record').disabled");
    console.log(await pc("$('actual').textContent"));
    const bright=await pc("(()=>{const c=document.createElement('canvas').getContext('2d');c.drawImage(video,0,0,64,36);return c.getImageData(0,0,64,36).data.filter((v,i)=>i%4===1).reduce((a,b)=>a+b,0)/2304})()");
    console.log('Preview green mean',bright);
    if(bright<5) throw Error('Dark preview');
    console.log(await pc("[video.videoWidth,video.videoHeight,stream.getVideoTracks()[0].getSettings().frameRate,state.capture.sound]"));
    if(await pc("state.capture.sound")) throw Error('audio');
    await pc("$('record').click()");
    await wait(pc,"recorder?.state==='recording'");
    console.log('Recording',new Date());
    console.log('manual',await pc('Boolean(manualTrack)'));
    const deadline=performance.now()+seconds*1000;
    while(performance.now()<deadline){
      await sleep(Math.min(30000,Math.max(0,deadline-performance.now())));
      if(performance.now()>=deadline) break;

      console.log(new Date(),await pc("[$('actual').textContent,recorder?.state]"));
    }
    await pc("$('record').click()");
    for(let i=0;i<240;i++){
      if(await pc("Boolean(state.rows["+index+"].video)")) break;
      await sleep(500);
    }
    assert.ok(await pc("Boolean(state.rows["+index+"].video)"));
    console.log(await pc("state.rows["+index+"].video"));
  }
  require('node:fs').writeFileSync(path.join(data,'ticks.json'),JSON.stringify(await pc("ticks")));
  await pc("closeCamera()");
}
main().then(()=>{for(const p of processes) p.kill();process.exit(0);}).catch(e=>{console.error(e);for(const p of processes) p.kill();process.exit(1);});
