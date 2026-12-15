const {spawn, execFileSync} = require('node:child_process');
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
  const data = await mkdtemp(path.resolve('work/verification-'));
  const logs = [];
  const api = spawn('python',['server.py','--host','0.0.0.0','--port','0','--dados',path.join(data,'data')]);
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
  console.log("CDP", debug); const target=await until(async()=> (await (await fetch(debug+'/json/list')).json()).find(t=>t.type==='page')); const pc=await connect(target);
  const wait=(browser, expression)=>until(()=>browser(expression));
  await wait(pc,"document.querySelector('#connection').textContent === 'Connected'");
  assert.deepEqual(await pc("Array.from($('locale').options, o => o.value)"), ['en','pt-BR','pt-PT','es','fr','de','it','nl','zh-Hans','ja','ko','hi','ar','ru','bn','vi']);
  assert.equal(await pc("document.documentElement.lang"),'en');
  const headings = ['Record trials','Gravação de ensaios','Gravar ensaios','Grabación de ensayos','Enregistrement des essais','Versuche aufzeichnen','Registrazione delle prove','Proeven opnemen','试次录制','試行の録画','시행 녹화','परीक्षण रिकॉर्ड करें','تسجيل المحاولات','Запись проб','ট্রায়াল রেকর্ড করুন','Ghi hình lượt thử'];
  for(const [i, lang] of ['en','pt-BR','pt-PT','es','fr','de','it','nl','zh-Hans','ja','ko','hi','ar','ru','bn','vi'].entries()){
    const actual=await pc(`$('locale').value=${JSON.stringify(lang)}; $('locale').dispatchEvent(new Event('change')); [document.documentElement.lang,document.querySelector('h1').textContent,localStorage.locale]`);
    assert.deepEqual(actual,[lang,headings[i],lang]);
  }
  await pc("$('locale').value='en'; $('locale').dispatchEvent(new Event('change'));");

  await pc("$('openPairing').click()");
  assert.ok(await pc("!document.querySelector('.pair-options') && $('phonePanel').open"));
  assert.ok(await pc("$('trialTable').hidden && $('toggleTrials').getAttribute('aria-expanded')==='false'"));
  await pc("$('toggleTrials').click()");
  assert.ok(await pc("!$('trialTable').hidden"));
  await pc("$('languageButton').click()");
  await wait(pc,"$('languageDialog').open && [...$('languageChoices').querySelectorAll('img')].every(i=>i.complete && i.naturalWidth)");
  assert.equal(await pc("$('languageFlag').getAttribute('src')"), '/flags/us.svg');
  for (const [lang,flag] of [['pt-BR','br'],['pt-PT','pt'],['hi','in'],['ar','sa'],['ru','ru'],['bn','bd'],['vi','vn']]) {
    await pc(`if (!$('languageDialog').open) $('languageButton').click(); $('languageChoices').querySelector('[value=${lang}]').click()`);
    assert.deepEqual(await pc("[document.documentElement.lang, document.documentElement.dir, $('languageFlag').getAttribute('src')]"),
      [lang,lang === 'ar' ? 'rtl' : 'ltr','/flags/'+flag+'.svg']);
    assert.ok(await pc("Object.keys(translations.en).every(key => Boolean(translations[locale][key]))"));
  }
  await pc("$('languageButton').click(); $('languageChoices').querySelector('[value=en]').click(); $('phonePanel').open=false");

  assert.equal(await pc("$('id-example').textContent"),'R0001');
  assert.deepEqual(await pc("let p=$('idPrefix'); p.value='CP'; p.dispatchEvent(new Event('input')); [...$('animal-id-list').querySelectorAll('input')].map(i=>i.value)"),['CP0001','CP0002','CP0003','CP0004']);
  assert.deepEqual(await pc("let i=$('animal-id-list').querySelectorAll('input')[1]; i.value='CP0071'; i.dispatchEvent(new Event('input')); $('idPrefix').value='ID'; $('idPrefix').dispatchEvent(new Event('input')); [...$('animal-id-list').querySelectorAll('input')].map(x=>x.value)"),['ID0001','CP0071','ID0003','ID0004']);
  await pc("let dup=$('animal-id-list').querySelectorAll('input')[1]; dup.value='ID0001'; dup.dispatchEvent(new Event('input')); $('plan').requestSubmit()");
  await wait(pc,"$('message').textContent.includes('unique ID')");
  assert.equal(await pc('state.rows.length'),0);
  await pc("let custom=$('animal-id-list').querySelectorAll('input')[1]; custom.value='CP0071'; custom.dispatchEvent(new Event('input')); $('plan').requestSubmit()");
  await wait(pc,'state.rows.length === 24');
  assert.deepEqual(await pc('Array.from(new Set(state.rows.map(row=>row.id)))'), ['ID0001','CP0071','ID0003','ID0004']);
  assert.equal(await pc("document.querySelector('.current').getBoundingClientRect().top < document.querySelector('.monitor').getBoundingClientRect().top"),true);
  await pc("document.querySelector('#camera').click()");
  await wait(pc,'Boolean(state.clients[state.source])');
  const other=await (await fetch(debug+'/json/new?'+encodeURIComponent(url.replace('localhost','127.0.0.1')), {method:'PUT'})).json();
  const remote=await connect(other);
  await wait(remote,"state.rows.length === 24 && !$('record').disabled"); await fetch(debug+"/json/activate/"+target.id);
  if(await remote('!state.job')) {
    await remote("$('locale').value='ar'; $('locale').dispatchEvent(new Event('change'));");
  }
  await wait(remote, "!$('record').disabled");
  await remote("$('record').click()");
  await wait(pc,"recorder?.state === 'recording'");
  assert.equal(await pc('recordedJob.locale'),'ar');
  await wait(pc,"ctx.direction==='rtl' && ctx.textAlign==='start'");
  await sleep(1400);
  if(await remote('!state.job')) {
    await remote("$('locale').value='ja'; $('locale').dispatchEvent(new Event('change'));");
  }
  await wait(remote, "!$('record').disabled");
  await remote("$('record').click()");
  await wait(pc,'Boolean(state.rows[0].video)');
  const first=await pc('state.rows[0].video');
  await wait(remote, "Boolean(state.rows[0].video) && !$('camera').disabled");
  await pc("$('camera').click()");
  await wait(pc,"!state.clients[client]");
  await remote("$('camera').click()");
  await wait(remote,'Boolean(state.clients[client])');
  await wait(pc,'Object.keys(state.clients).some(key=>key!==client)');
  await pc("post('source',{source:Object.keys(state.clients).find(key=>key!==client)})");
  assert.ok(await pc("$('previousTrial').disabled"));
  await pc("$('next').click()");
  await wait(pc,'state.selected === 1'); await fetch(debug+"/json/activate/"+other.id);
  await wait(pc, "!$('record').disabled");
  await pc("$('record').click()");
  await wait(remote,"recorder?.state === 'recording'");
  await sleep(1400);
  await wait(pc, "!$('record').disabled");
  await pc("$('record').click()");
  await wait(pc,'Boolean(state.rows[1].video)');
  const second=await pc('state.rows[1].video');
  await pc("$('previousTrial').click()");
  await wait(pc,'state.selected===0');
  assert.equal(await pc("$('record').textContent"),'Record trial again');
  await wait(pc, "!$('record').disabled");
  await pc("$('record').click()");
  await wait(remote,"recorder?.state==='recording'");
  assert.equal(await pc("$('previousTrial').disabled && $('restartPlan').disabled"),true);
  await sleep(1450);
  await wait(pc, "!$('record').disabled");
  await pc("$('record').click()");
  await wait(pc,'state.rows[0].previousVideos?.length===1');
  assert.equal(await pc('state.rows[0].previousVideos[0]'),first);
  const third=await pc('state.rows[0].video');
  assert.doesNotMatch(first, /_[0-9a-f]{16}\./);
  assert.equal(third, first.replace(/(\.[^.]+)$/, ' (2)$1'));
  await pc("$('next').click()");
  await wait(pc,'state.selected===1');
  await pc("window.confirm=()=>false; $('restartPlan').click()");
  assert.equal(await pc('state.selected'),1);
  const before=await pc('state.planRevision');
  await pc("window.confirm=()=>true; $('restartPlan').click()");
  await wait(pc,"state.selected===0 && state.rows.every(r=>!r.video)");
  assert.equal(await pc('state.rows.length'),24);
  assert.deepEqual(await pc('state.rows[0].previousVideos'),[first,third]);
  assert.deepEqual(await remote("request('state').then(r=>r.json()).then(s=>s.rows[1].previousVideos)"),[second]);
  assert.equal(await pc("request('restart','POST',JSON.stringify({revision:"+before+"})).then(()=>false).catch(()=>true)"),true);
  console.log("Previous, retake, cancellation, full restart and stale reset verified.");
  const files=await readdir(path.join(data,'data','videos'));
  const videos=files.filter(file=>!file.endsWith('.json'));
  for (const file of videos) assert.ok(files.includes(file+'.json'));
  assert.deepEqual(videos.sort(),[first,second,third].sort()); for(const v of videos){const seconds=Number(execFileSync("ffprobe",["-v","error","-show_entries","format=duration","-of","csv=p=0",path.join(data,"data","videos",v)]).toString()); assert.ok(seconds>1,"Recorded duration: "+seconds);}
  const token=new URL(url).hash.slice(1);
  const base=new URL(url).origin;
  const headers={Authorization:'Bearer '+token};
  for(const ext of ['csv','txt','xlsx']){
    const response=await fetch(base+'/api/export/'+ext,{headers});
    assert.equal(response.status,200);
    const blob=await response.arrayBuffer();
    const imported=await fetch(base+'/api/import/'+ext,{method:'POST',headers,body:blob});
    assert.equal(imported.status,200,await imported.clone().text());
    assert.equal((await imported.json()).rows.length,24);
  }
  assert.equal((await fetch(base+'/api/state')).status,401);
  console.log(JSON.stringify({videos:videos.map(v=>path.join(data,'data','videos',v)),checks:'camera and remote control in both directions, 3 file formats, auth'}));
}
main().then(()=>{for(const p of processes) p.kill();process.exit(0);}).catch(e=>{console.error(e);for(const p of processes) p.kill();process.exit(1);});
