import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const source=readFileSync(new URL('../iphone-repair-guide.js',import.meta.url),'utf8');
class Field {
  constructor(){this.value='';this.hidden=false;this.disabled=false;this.events={};this.classes=new Set();
    this.classList={toggle:(name,on)=>on?this.classes.add(name):this.classes.delete(name)};}
  get validity(){const n=Number(this.value);return {valid:this.value===''||Number.isInteger(n)&&n>=0&&n<=100};}
  addEventListener(name,fn){(this.events[name]??=[]).push(fn);}
  fire(name){for(const fn of this.events[name]||[])fn();}
}
const ids=['rafcell-iphone-guide','iphoneHistory','iphoneBatteryHistoryLabel','iphoneBatteryHistory','iphoneBatteryHealthPanel','iphoneBatteryHealth','iphoneBatteryHealthWarning','iphoneGuidePrompt','services','brand','model'];
const fields=Object.fromEntries(ids.map(id=>[id,new Field()]));
fields.brand.value='Apple';fields.model.value='iPhone 13';
let saves=0;const ctx={document:{getElementById:id=>fields[id]},window:{addEventListener(){}},service:'Troca de bateria',saveDraft(){saves++;}};
vm.runInNewContext(source,ctx);
assert.equal(fields.iphoneBatteryHealthPanel.hidden,false);
assert.equal(fields.iphoneBatteryHealth.disabled,false);
assert.match(fields.iphoneBatteryHealthWarning.textContent,/pode permanecer/);
fields.iphoneBatteryHealth.value='77';fields.iphoneBatteryHealth.fire('input');
assert.ok(fields.iphoneBatteryHealthWarning.classes.has('is-low'));
assert.match(fields.iphoneBatteryHealthWarning.textContent,/abaixo de 78%/);
fields.iphoneBatteryHealth.value='78';fields.iphoneBatteryHealth.fire('input');
assert.equal(fields.iphoneBatteryHealthWarning.classes.has('is-low'),false);
assert.match(fields.iphoneBatteryHealthWarning.textContent,/pode permanecer/);
fields.iphoneBatteryHealth.value='';fields.iphoneBatteryHealth.fire('input');
assert.equal(fields.iphoneBatteryHealthWarning.classes.has('is-low'),false);
fields.iphoneBatteryHealth.value='76';fields.model.value='iPhone 14';fields.model.fire('change');
assert.equal(fields.iphoneBatteryHealth.value,'');assert.ok(saves>0);
ctx.service='Troca de tela';fields.services.fire('click');
assert.equal(fields.iphoneBatteryHealthPanel.hidden,true);assert.equal(fields.iphoneBatteryHealth.disabled,true);
fields.brand.value='Samsung';fields.brand.fire('change');assert.equal(fields['rafcell-iphone-guide'].hidden,true);
console.log('Orientação de saúde da bateria validada.');
