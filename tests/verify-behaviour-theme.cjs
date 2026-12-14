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
  const data = await mkdtemp(path.resolve('work/verification-'));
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
  await wait(pc,"document.querySelector('#connection').textContent === 'Connected'");
  assert.deepEqual(await pc("Array.from($('locale').options, o => o.value)"), ['en','pt-BR','pt-PT','es','fr','de','it','nl','zh-Hans','ja','ko','hi','ar','ru','bn','vi']);
  assert.equal(await pc("document.documentElement.lang"),'en');
  await pc("$('studyMode').value='arrive'; $('studyMode').dispatchEvent(new Event('change'))");
  await wait(pc,"state.guided && !$('studyStrip').hidden");
  await pc("$('studyAboutToggle').click()");
  const headings = ['Record trials','Gravação de ensaios','Gravar ensaios','Grabación de ensayos','Enregistrement des essais','Versuche aufzeichnen','Registrazione delle prove','Proeven opnemen','试次录制','試行の録画','시행 녹화','परीक्षण रिकॉर्ड करें','تسجيل المحاولات','Запись проб','ট্রায়াল রেকর্ড করুন','Ghi hình lượt thử'];
  for(const [i, lang] of ['en','pt-BR','pt-PT','es','fr','de','it','nl','zh-Hans','ja','ko','hi','ar','ru','bn','vi'].entries()){
    const actual=await pc(`$('locale').value=${JSON.stringify(lang)}; $('locale').dispatchEvent(new Event('change')); [document.documentElement.lang,document.querySelector('h1').textContent,localStorage.locale]`);
    assert.deepEqual(actual,[lang,headings[i],lang]);
    assert.ok(await pc(`[...$('studyStrip').querySelectorAll('[data-i18n]')].every(el =>
      Boolean(translations[locale][el.dataset.i18n]) && el.textContent === translations[locale][el.dataset.i18n])`), lang);
    await pc("$('howToUse').click()");
    assert.ok(await pc(`$('tourBody').textContent === translations[locale].tourPlan &&
      $('howToUse').textContent === translations[locale].tourHelp &&
      $('tourSkip').textContent === translations[locale].tourSkip`), lang);
    await pc("$('tourSkip').click()");
  }
  await pc("$('locale').value='en'; $('locale').dispatchEvent(new Event('change'));");
  await pc("$('studyMode').value='simple'; $('studyMode').dispatchEvent(new Event('change'))");
  await wait(pc,"!state.guided && $('studyAbout').hidden");
  assert.equal(await pc("document.documentElement.dataset.theme"),'light');
  await pc("$('theme').value='dark'; $('theme').dispatchEvent(new Event('change'));");
  assert.equal(await pc("getComputedStyle(document.documentElement).colorScheme"),'dark');
  await pc("$('locale').value='pt-PT'; $('locale').dispatchEvent(new Event('change'));");
  await pc("window.beforeThemeReload = true; setTimeout(() => location.reload(),0); true");
  await wait(pc,"!window.beforeThemeReload && typeof $ === 'function' && document.documentElement.dataset.theme === 'dark' && $('connection').textContent === 'Ligado'");
  assert.deepEqual(await pc("[localStorage.locale, $('languageName').textContent, $('languageFlag').getAttribute('src')]"),
    ['pt-PT', 'Português (Portugal)', '/flags/pt.svg']);
  assert.equal(await pc("$('theme').value"),'dark');
  await pc("$('locale').value='pt-BR'; $('locale').dispatchEvent(new Event('change'));");
  assert.equal(await pc("$('theme').selectedOptions[0].textContent"),'Escuro');
  await pc("$('locale').value='en'; $('locale').dispatchEvent(new Event('change'));");
  await pc("$('theme').value='light'; $('theme').dispatchEvent(new Event('change'));");
  assert.equal(await pc("getComputedStyle(document.documentElement).colorScheme"),'light');
  console.log("Sixteen languages and both persistent theme preferences checked");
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
  await pc(null,'Emulation.setDeviceMetricsOverride',{width:1280,height:900,deviceScaleFactor:1,mobile:false});
  await pc("$('animal-id-list').parentElement.open=true");
  await sleep(300);
  const desktop=await pc(null,'Page.captureScreenshot',{format:'png'});
  await writeFile('work/behaviour-build/ux-desktop-light.png', Buffer.from(desktop.data,'base64'));
  await pc(null,'Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
  await sleep(300);
  assert.equal(await pc('document.documentElement.scrollWidth'),390);
  await pc("$('theme').value='dark'; $('theme').dispatchEvent(new Event('change'));"); const mobile=await pc(null,'Page.captureScreenshot',{format:'png'});
  await writeFile('work/behaviour-build/ux-mobile-dark.png', Buffer.from(mobile.data,'base64'));
}
main().then(()=>{for(const p of processes) p.kill();process.exit(0);}).catch(e=>{console.error(e);for(const p of processes) p.kill();process.exit(1);});
