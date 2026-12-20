import assert from 'node:assert/strict';
import vm from 'node:vm';
import fs from 'node:fs';
const page=fs.readFileSync(new URL('../index.html',import.meta.url),'utf8');
const start=page.indexOf('const local={'),end=page.indexOf('</script>',start);
assert.ok(start>=0&&end>start);
const source='(()=>{\n'+page.slice(start,end);
const catalog=JSON.parse(fs.readFileSync(new URL('../device-catalog.json',import.meta.url),'utf8'));
const brands=['Samsung','Motorola','Apple','Xiaomi / Redmi','POCO','Realme','Nokia','LG','Asus','Honor','Huawei','Oppo','Vivo','Infinix','Tecno','Hotwav','Blackview','Doogee','Multilaser / Multi','Positivo','Google','Sony','Outra'];
class Ev{constructor(type){this.type=type;this.defaultPrevented=false;}preventDefault(){this.defaultPrevented=true;}stopImmediatePropagation(){this.stopped=true;}}
class El{
 constructor(opts=null){this.options=opts?.map(value=>({value}))||null;this._value='';this.children=[];this.listeners={};this.hidden=false;this.validity='';}
 get value(){return this._value;}set value(v){this._value=this.options&&!this.options.some(o=>o.value===v)?'':v;}
 addEventListener(t,f){(this.listeners[t]??=[]).push(f);}
 dispatchEvent(e){for(const f of this.listeners[e.type]||[]){f(e);if(e.stopped)break;}return !e.defaultPrevented;}
 replaceChildren(){this.children=[];}append(x){this.children.push(x);}setCustomValidity(v){this.validity=v;}reportValidity(){return !this.validity;}focus(){}
 click(){if(this.onclick)this.onclick();this.dispatchEvent(new Ev('click'));}
}
const els={brand:new El(['',...brands]),model:new El(),modelResults:new El(),catalogStatus:new El(),manualModel:new El(),details:new El()};
const doc=new El();doc.createElement=()=>new El();
const win={};const ctx={window:win,document:doc,Event:Ev,$:id=>els[id],saveDraft:()=>{},setTimeout,clearTimeout,
 fetch:async url=>({ok:true,json:async()=>String(url).includes('device-catalog')?catalog:{models:[],devices:[]}}),Date,Map,Set,Array,String,console,AbortController,URLSearchParams};
vm.runInNewContext(source,ctx);
const type=(value,model=els.model)=>{model.value=value;model.dispatchEvent(new Ev('input'));};
type('G15');assert.equal(els.brand.value,'','G15 exige seleção');
assert.ok(els.modelResults.children.some(x=>/Moto G15$/i.test(x.textContent)));
assert.ok(els.modelResults.children.some(x=>/Moto G15 Power$/i.test(x.textContent)));
assert.equal(win.RafcellDeviceCatalog.mountPicker===undefined,false);
els.modelResults.children.find(x=>/Moto G15 Power$/i.test(x.textContent)).click();
assert.equal(els.brand.value,'Motorola');assert.match(els.model.value,/G15 Power/i);
type('G17');assert.equal(els.brand.value,'');
assert.ok(els.modelResults.children.some(x=>/Moto G17$/i.test(x.textContent)));
assert.ok(els.modelResults.children.some(x=>/Moto G17 Power$/i.test(x.textContent)));
els.modelResults.children.find(x=>/Moto G17 Power$/i.test(x.textContent)).click();
assert.equal(els.brand.value,'Motorola');assert.match(els.model.value,/G17 Power/i);
type('iPhone 11');assert.equal(els.brand.value,'');
els.modelResults.children.find(x=>/iPhone 11$/i.test(x.textContent)).click();
assert.equal(els.brand.value,'Apple');
type('Galaxy A14');assert.equal(els.brand.value,'','A14 exige versão');assert.ok(els.modelResults.children.some(x=>/4G/.test(x.textContent)));assert.ok(els.modelResults.children.some(x=>/5G/.test(x.textContent)));
els.modelResults.children.find(x=>/5G/.test(x.textContent)).click();assert.equal(els.brand.value,'Samsung');assert.match(els.model.value,/5G/);
type('modelo desconhecido');assert.equal(els.brand.value,'');els.manualModel.click();type('Meizu 20');assert.equal(els.brand.value,'Outra');
const second={brand:new El(['',...brands]),model:new El(),results:new El(),status:new El(),manualButton:new El()};
const picker=win.RafcellDeviceCatalog.mountPicker(second);type('Moto G15',second.model);assert.equal(second.brand.value,'');assert.equal(picker.validate(),false);
second.results.children.find(x=>/Moto G15$/i.test(x.textContent)).click();
assert.equal(second.brand.value,'Motorola');assert.equal(picker.validate(),true);
await new Promise(r=>setTimeout(r,25));
type('SM-A146M');assert.ok(els.brand.value==='Samsung'||els.modelResults.children.some(x=>/Samsung/.test(x.textContent)));
console.log('Seleção automática validada.');

