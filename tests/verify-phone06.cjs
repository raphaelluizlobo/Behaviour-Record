const {spawn, execFileSync} = require('node:child_process');
const {readFile, readdir, mkdtemp, writeFile} = require('node:fs/promises');
const path = require('node:path');
const assert = require('node:assert/strict');
const sleep = ms => new Promise(r => setTimeout(r,ms));
const processes = [];
const internetTest = process.argv.includes('--internet');
let stopInternet;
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
  const api = spawn('python',['server.py','--host','127.0.0.1','--port','0','--dados',path.join(data,'data'),...(internetTest ? ['--internet'] : [])]);
  processes.push(api);
  api.stdout.on('data', bytes=>logs.push(String(bytes)));
  api.stderr.on('data', bytes=>logs.push(String(bytes)));
  const url=await until(()=>logs.join('').match(/http:\/\/localhost:\d+\/#[-\w]+/)?.[0]);
  const edge=spawn((process.env.EDGE_PATH || path.join(process.env['ProgramFiles(x86)'] || process.env.ProgramFiles,'Microsoft/Edge/Application/msedge.exe')),[
    '--headless=new','--disable-gpu','--no-sandbox','--disable-gpu-compositing','--disable-backgrounding-occluded-windows','--disable-renderer-backgrounding','--disable-background-timer-throttling','--no-first-run','--use-fake-ui-for-media-stream',
    '--use-fake-device-for-media-stream','--remote-debugging-port=0','--no-proxy-server','--host-resolver-rules=MAP pan.test 127.0.0.1',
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
  let phoneURL = url.replace('localhost','127.0.0.1');
  if (internetTest) {
    stopInternet = () => fetch(new URL('/api/internet-stop', url), {method:'POST', body:'{}',
      headers:{Authorization:'Bearer '+new URL(url).hash.slice(1)}});
    const start = Date.now();
    const deadline = Date.now() + 85000;
    while (!await pc("!$('internetQR').hidden && $('internetQR').naturalWidth > 0")) {
      if (Date.now() > deadline) throw Error(await pc("$('internetNotice').textContent"));
      await sleep(500);
    }
    const image = await pc("var qrCanvas=document.createElement('canvas'); qrCanvas.width=qrCanvas.height=420; qrCanvas.getContext('2d').drawImage($('internetQR'),0,0,420,420); qrCanvas.toDataURL('image/png').split(',')[1]");
    const decoded = execFileSync('ffmpeg',['-v','error','-f','image2pipe','-i','pipe:0','-vf','quirc,metadata=mode=print:file=-','-f','null','-'],{input:Buffer.from(image,'base64')}).toString();
    const matched = decoded.match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com\/#[-\w]+/);
    assert.ok(matched, 'The Internet QR must decode to the public HTTPS phone link');
    phoneURL = matched[0];
    assert.notEqual(new URL(phoneURL).hash, new URL(url).hash);
    console.log('Automatic QR decoded before opening the panel, '+(Date.now()-start)+' ms after the desktop became usable.');
  }
  const agent = process.argv.includes('--iphone') ? 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Mobile Safari/537.36' :
    'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/130.0 Mobile Safari/537.36';
  await mobile(null,'Emulation.setUserAgentOverride',{userAgent:agent});
  await mobile(null,'Page.navigate',{url:phoneURL});
  await wait(mobile, "document.querySelector('#phoneRole')?.open && $('connection').textContent==='Connected'");
  if (internetTest) {
    assert.equal(await mobile("Boolean(isSecureContext && state.internetPhone && !state.links.length)"),true);
    await mobile(null,'Network.enable',{});
    const network = {latency:0, downloadThroughput:-1, uploadThroughput:-1};
    await mobile(null,'Network.emulateNetworkConditions',{...network, offline:true});
    await wait(mobile,"connectionState==='disconnected'");
    await mobile(null,'Network.emulateNetworkConditions',{...network, offline:false});
    await wait(mobile,"connectionState==='connected' && state.internetPhone");
  }
  await mobile("$('phoneAsControl').click()");
  await mobile(null,'Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
  assert.ok(await mobile("Math.abs($('studyMode').getBoundingClientRect().top-$('languageButton').getBoundingClientRect().top)<6 && $('studyMode').getBoundingClientRect().right <= $('languageButton').getBoundingClientRect().left"));
  async function checkTour(browser, mode, steps) {
    assert.equal(await browser("!$('tutorial').open && $('howToUse').previousElementSibling.contains($('studyMode'))"), true);
    const before = await browser("[window.scrollY, state.rows.length, state.job?.id || null]");
    await browser("$('howToUse').click()");
    for (const [index, body] of steps.entries()) {
      const step = await browser(`(() => {
        const card = $('tourCard').getBoundingClientRect();
        return [$('tutorial').open, $('tourMode').textContent, $('tourCount').textContent,
          $('tourBody').textContent === t(${JSON.stringify(body)}), Boolean($('tourArt').firstElementChild?.childElementCount),
          $('tourBack').disabled, $('tourNext').textContent, card.left >= 0 && card.top >= 0 &&
          card.right <= innerWidth && card.bottom <= innerHeight && $('tourSkip').offsetWidth > 0];
      })()`);
      assert.deepEqual(step, [true, mode, (index+1)+' / '+steps.length, true, true, index===0,
        index+1===steps.length ? 'Finish' : 'Next', true], body);
      await browser("$('tourNext').click()");
    }
    assert.deepEqual(await browser("[window.scrollY, state.rows.length, state.job?.id || null]"), before);
    assert.ok(await browser("!$('tutorial').open && document.activeElement === $('howToUse')"));
  }
  const simpleSteps = ['tourPlan','tourFolder','tourCamera','tourPhone','tourFraming','tourRecord','tourTrials','tourExport'];
  await checkTour(mobile, 'Simple', simpleSteps);
  await mobile("$('howToUse').click(); $('tourNext').click(); $('tourBack').click()");
  assert.equal(await mobile("$('tourBody').textContent === t('tourPlan')"),true);
  await mobile("$('tourSkip').click(); $('howToUse').click()");
  assert.equal(await mobile("$('tourCount').textContent"),'1 / 8');
  await mobile(null,'Input.dispatchKeyEvent',{type:'keyDown',key:'Escape',windowsVirtualKeyCode:27});
  await mobile(null,'Input.dispatchKeyEvent',{type:'keyUp',key:'Escape',windowsVirtualKeyCode:27});
  await wait(mobile,"!$('tutorial').open");
  await mobile("$('idPrefix').value='BR'; $('idPrefix').dispatchEvent(new Event('input')); $('idPrefix').dispatchEvent(new Event('change',{bubbles:true}))");
  await wait(pc,"$('idPrefix').value==='BR'");
  await mobile("$('pickAnalysis').click(); $('assaySearch').value='fear condition'; $('assaySearch').dispatchEvent(new Event('input')); $('assayResults').querySelector('button').click()");
  await wait(pc,"/Fear Conditioning/.test($('analysis').value)");
  assert.equal(await pc("assays.length"),79);
  assert.equal(await pc("Object.values(translations).every(s=>assays.every(a=>Boolean(s['assay'+a.code])))"),true);
  await mobile("$('plan').requestSubmit()");
  await wait(pc,"state.rows[0]?.id==='BR0001'");
  assert.ok(await pc("$('studyMode').value === 'simple' && $('studyStrip').hidden"));
  await pc("$('studyMode').value='arrive'; $('studyMode').dispatchEvent(new Event('change'))");
  await wait(mobile,"state.guided && !$('studyStrip').hidden");
  assert.ok(await mobile("$('studyAbout').hidden && $('studyAboutToggle').getAttribute('aria-expanded') === 'false'"));
  await mobile("$('studyAboutToggle').focus()");
  await mobile(null,'Input.dispatchKeyEvent',{type:'keyDown',key:' ',code:'Space',windowsVirtualKeyCode:32});
  await mobile(null,'Input.dispatchKeyEvent',{type:'keyUp',key:' ',code:'Space',windowsVirtualKeyCode:32});
  await wait(mobile,"!$('studyAbout').hidden");
  assert.ok(await pc("$('studyAbout').hidden"));
  await mobile("$('aboutTutorial').click(); $('tourSkip').click()");
  assert.ok(await mobile("!$('studyAbout').hidden && document.activeElement === $('aboutTutorial')"));
  await mobile("$('studyAboutToggle').click()");
  const arriveSteps = ['tourPlan','tourCriteria','tourUnits','tourOutcomes','tourCamera','tourRecord','tourMark','tourReview','tourDecision','tourReport'];
  await checkTour(pc, 'ARRIVE 2.0', arriveSteps);
  await checkTour(mobile, 'ARRIVE 2.0', arriveSteps);
  await pc("$('studyPlan').click()");
  await wait(pc,"$('studyDialog').open && $('studyItem').options.length===23");
  await pc("$('studyItem').value='3'; $('studyItem').dispatchEvent(new Event('change'))");
  await pc("$('studyText').value='Document loss of tracking'; $('studySave').click()");
  await wait(pc,"studyData.items['3']==='Document loss of tracking' && !studyPending");
  await pc("$('studyItem').value='outcomes'; $('studyItem').dispatchEvent(new Event('change'))");
  await pc("$('studyMeasures').value='Distance'; $('studySave').click()");
  await wait(pc,"studyData.outcomes[0]==='Distance' && !studyPending");
  await pc("$('studyClose').click()");
  await mobile("$('switchRole').click(); $('phoneAsCamera').click()");
  await wait(mobile,"document.body.dataset.phone==='camera' && state.source===client && !state.job");
  assert.equal(await mobile("getComputedStyle($('record')).display"),'none');
  await wait(pc,"!$('remotePreview').hidden && $('remotePreview').naturalWidth>0");
  await pc(`const slider=$('cap-brightness'); slider.value=113; slider.dispatchEvent(new Event('input'));`);
  await wait(mobile,"state.capture.brightness===113");
  await pc(`document.querySelector('[aria-controls="cropEditor"]').click()`);
  await wait(pc,"$('cropEditor').open && $('cropFrame').width===480");
  const bounds=await pc("$('cropStage').getBoundingClientRect().toJSON()");
  const point=(x,y)=>({x:bounds.x+bounds.width*x, y:bounds.y+bounds.height*y});
  await pc(null,'Input.dispatchMouseEvent',{type:'mousePressed',button:'left',clickCount:1,...point(.2,.1)});
  await pc(null,'Input.dispatchMouseEvent',{type:'mouseMoved',buttons:1,...point(.8,.9)});
  await pc(null,'Input.dispatchMouseEvent',{type:'mouseReleased',button:'left',...point(.8,.9)});
  assert.ok(await pc("Math.abs(cropDraft.left-20)<=1 && Math.abs(cropDraft.bottom-10)<=1"));
  await pc(`let edge=$('cap-left'); edge.value=12; edge.dispatchEvent(new Event('input')); $('cropClose').click()`);
  assert.equal(await pc("state.capture.left"),0);
  await pc(`document.querySelector('[aria-controls="cropEditor"]').click(); let margin=$('cap-right'); margin.value=15; margin.dispatchEvent(new Event('input')); $('cropApply').click()`);
  await wait(mobile,"state.capture.right===15");
  await pc("post('capture',{sound:true,format:'mkv',mode:'24',zoom:125,sharpness:2,brightness:110,contrast:90,gain:2,saturation:80,left:20,right:10,top:25,bottom:5})");
  await wait(mobile,"state.capture.sound && $('mode').value==='24' && !cameraBusy && Boolean(stream)");
  await wait(mobile,"Math.abs(canvas.width/(video.videoWidth||1)-0.7)<0.01 && Math.abs(canvas.height/(video.videoHeight||1)-0.7)<0.01");
  // Reconfiguration restarts camera warm-up before the desktop receives its status.
  await wait(mobile,"cameraReady && !cameraBusy && Boolean(stream)");
  const size=await mobile("[canvas.width,canvas.height]");
  await wait(pc, "!$('record').disabled");
  await pc("$('record').click()");
  await wait(mobile,"recorder?.state==='recording' && state.job?.status==='recording'");
  await wait(pc,"$('elapsed').textContent!=='00:00'");
  await wait(mobile,"$('elapsed').textContent!=='00:00'");
  await mobile("$('markMoment').click()");
  await wait(mobile,"$('momentReceipt').textContent.includes('Moment marked') && recorder.state==='recording'");
  await wait(pc, "!$('record').disabled");
  await pc("$('record').click()");
  await wait(pc,"state.rows[0].video?.endsWith('.mkv') && !state.job");
  await fetch(debug+'/json/activate/'+target.id);
  await pc("$('studyReview').click()");
  await wait(pc,"$('studyDialog').open && $('momentList').children.length===1 && $('studyPlayer').readyState>=1");
  await pc(`$('momentList').firstElementChild.click();
    $('reviewStatus').value='excluded'; $('reviewStatus').dispatchEvent(new Event('input',{bubbles:true}));
    $('reviewSave').click();`);
  assert.ok(await pc("document.activeElement === $('reviewReason') && !$('reviewReasonHint').hidden && !$('reviewReason').validity.valid"));
  await pc(`$('reviewReason').value='Camera moved'; $('reviewReason').dispatchEvent(new Event('input',{bubbles:true}));
    $('momentNote').value='Camera moved'; $('momentNote').dispatchEvent(new Event('input',{bubbles:true})); $('momentSave').click();`);
  await wait(pc,"Object.values(studyData.marks)[0].note==='Camera moved' && $('studyPlayer').currentTime>0.5 && !studyPending");
  assert.ok(await pc(`(() => {
    const original = window.confirm;
    let prompted = false;
    window.confirm = () => { prompted = true; return false; };
    try { $('studyClose').click(); } finally { window.confirm = original; }
    return prompted && $('studyDialog').open && $('reviewReason').value === 'Camera moved';
  })()`));
  await pc("$('reviewSave').click()");
  await wait(pc,"studyData.decisions['0/Distance']?.reason==='Camera moved' && !studyPending");
  await pc("$('reviewStatus').value='included'; $('reviewSave').click()");
  await wait(pc,"studyData.decisions['0/Distance']?.status==='included' && !studyPending");
  await mobile("$('studyAboutToggle').click()");
  await pc("$('momentNote').value='Draft before mode switch'; $('momentNote').dispatchEvent(new Event('input',{bubbles:true}))");
  await mobile("$('studyMode').value='simple'; $('studyMode').dispatchEvent(new Event('change'))");
  await wait(pc,"!state.guided && $('studyDialog').open && !$('studyDraftHint').hidden");
  assert.ok(await pc("$('momentNote').value==='Draft before mode switch' && $('momentNote').readOnly && $('momentSave').inert"));
  await pc(`(() => {
    const original = window.confirm;
    window.confirm = () => true;
    try { $('studyClose').click(); } finally { window.confirm = original; }
  })()`);
  await wait(pc,"!$('studyDialog').open");
  await wait(mobile,"!state.guided && $('studyStrip').hidden && $('studyAbout').hidden && $('studyAboutToggle').getAttribute('aria-expanded')==='false'");
  const row=await pc("state.rows[0]");
  const info=JSON.parse(execFileSync('ffprobe',['-v','error','-show_streams','-show_format','-of','json',path.join(row.videoFolder,row.video)]));
  const picture=info.streams.find(s=>s.codec_type==='video');
  assert.deepEqual([picture.width,picture.height],size);
  assert.ok(info.streams.some(s=>s.codec_type==='audio'));
  assert.ok(row.duration>=1);
  if (internetTest) {
    await pc("$('internetStop').click()");
    await wait(pc,"!state.internetLink && $('internetQR').hidden");
    console.log('Internet controller, live preview, cropped video with audio and disconnect passed.');
    return;
  }
  await pc("$('exportMenu').click()");
  assert.deepEqual(await pc("Array.from($('exportDialog').querySelectorAll('[data-export]'),e=>e.textContent)"),['XLSX','CSV','TXT']);
  await pc("$('exportDialog').close()");
  await pc(null, 'Browser.setDownloadBehavior', {behavior:'allow', downloadPath:data});
  for (const [profile, filename] of [['anymaze','ANY-maze.zip'], ['ethovision','EthoVision-Trial-List.xlsx'], ['boris','Behaviour-Record.boris']]) {
    await pc(`$('exportMenu').click(); document.querySelector('[data-profile="${profile}"]').click()`);
    const content = await until(() => readFile(path.join(data,filename)));
    if (profile === 'boris') assert.ok(JSON.parse(content).observations['Trial 00001']);
    else assert.equal(content.subarray(0,2).toString(),'PK');
    await wait(pc,"!$('exportDialog').open");
  }
  console.log('All three analysis files downloaded through the export dialog.');
  const fixture=path.join(data,'native.mov');
  execFileSync('ffmpeg',['-v','error','-f','lavfi','-i','testsrc2=size=160x120:rate=12','-t','1','-c:v','libx264',fixture]);
  await pc("post('capture',{format:'auto',sound:false,sharpness:0})");
  for (const agent of ['iPhone; CPU iPhone OS 18_0 like Mac OS X','Linux; Android 14']) {
    const tab=await (await fetch(debug+'/json/new?about:blank',{method:'PUT'})).json();
    const phone=await connect(tab);
    await phone(null,'Emulation.setUserAgentOverride',{userAgent:'Mozilla/5.0 ('+agent+') Mobile Safari/537.36'});
    await phone(null,'Page.navigate',{url:url.replace('localhost','pan.test')});
    await wait(phone,"$('phoneRole').open && $('connection').textContent==='Connected'");
    assert.equal(await phone('isSecureContext'),false);
    await phone("$('phoneAsCamera').click()");
    await wait(phone,"phoneMode==='native' && state.source===client");
    await wait(pc,"state.sourceDevice.native && !$('record').disabled");
    await pc("$('record').click()");
    await wait(phone,"!$('nativeCapture').hidden && state.job.native");
    const take=await phone("state.job.id");
    await phone(null,'Page.setInterceptFileChooserDialog',{enabled:true});
    await phone("$('openPhoneCamera').click()");
    const {root}=await phone(null,'DOM.getDocument',{});
    const {nodeId}=await phone(null,'DOM.querySelector',{nodeId:root.nodeId,selector:'#phoneClip'});
    await phone(null,'DOM.setFileInputFiles',{nodeId,files:[fixture]});
    await wait(pc,"!state.job && state.rows[0].takeId==="+JSON.stringify(take));
    await fetch(debug+'/json/close/'+tab.id);
  }
  console.log('Native phone camera file handoff, shared trial and PC save verified for two simulated phone profiles.');
  console.log('79 localized catalogue entries; two phone roles; draft, camera mode, filters and timers synchronized; controller preview received; Stop saved cropped MKV with sound at '+size.join('x')+'.');
}
main().catch(e=>{console.error(e);process.exitCode=1}).finally(async()=>{
  try { if (stopInternet) await stopInternet(); }
  finally { for(const p of processes)p.kill(); process.exit(process.exitCode || 0); }
});
