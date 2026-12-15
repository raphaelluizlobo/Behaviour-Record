const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const app = fs.readFileSync('app.js', 'utf8');
const actual = {style:{}};
let now = 0;
let tick;
let level = 0;
const pixels = {
  drawImage() {},
  getImageData: () => ({data:new Uint8Array(64*36*4).fill(level)})
};
const context = vm.createContext({
  document:{createElement:()=>({getContext:()=>pixels})},
  video:{videoWidth:1280,videoHeight:720},canvas:{},
  performance:{now:()=>now},setInterval:fn=>{tick=fn},
  $:()=>actual,t:key=>key
});
vm.runInContext(app.slice(app.indexOf('let cameraReady'),app.indexOf('function schedulePaint')),context);
vm.runInContext('frameRateTarget=30; monitorCamera()', context);
function simulate(seconds,signal) {
  for(let i=0;i<seconds*4;i++){
    now+=250;
    level=signal(i);
    vm.runInContext('previewFrames+=8',context);
    tick();
  }
  return vm.runInContext('cameraReady',context);
}
assert.equal(simulate(4,i=>100+i),false);
assert.equal(simulate(2,i=>100+i),true);
assert.equal(simulate(1,()=>0),false);
assert.match(actual.textContent,/darkFrame/);
assert.equal(simulate(2,i=>120+i),true);
assert.equal(simulate(3,()=>125),false);
assert.match(actual.textContent,/stillFrame/);
assert.equal(simulate(2,i=>110+i),true);
console.log('Warmup, darkness, frozen frames and recovery passed');
