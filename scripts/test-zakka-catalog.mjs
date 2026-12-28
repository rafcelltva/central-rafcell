import fs from 'node:fs';
import assert from 'node:assert/strict';
import {handleScreenQuote,handleChargeQuote,zakkaProduct,assessAdminParts} from '../screen-quote-worker.js';
const catalog=fs.readFileSync(new URL('../device-catalog.json',import.meta.url),'utf8');
const env={ASSETS:{fetch:async req=>{
 const path=new URL(req.url).pathname;
 if(path==='/device-catalog.json')return new Response(catalog);
 if(path==='/rafcell-config.js')return new Response('{"agendaApi":"https://script.google.com/macros/s/test/exec"}');
 return new Response('',{status:404});
}}};
globalThis.fetch=async (url,options)=>{
 if(String(url).startsWith('https://script.google.com/'))return Response.json({ok:true,duracoes:{}});
 return new Response('',{status:503});
};
const cases=[
 ['samsung','A54 5G','screen'],['motorola','G3','battery'],['motorola','G22','charge'],
 ['samsung','A17 4G','screen'],['samsung','A17 5G','screen'],['samsung','A20','charge'],
 ['motorola','G8 Power','battery'],['motorola','E7 Plus','screen'],
 ['apple','iPhone XS','screen'],['apple','iPhone 11','charge'],
 ['xiaomi / redmi','Redmi 7','screen'],['realme','C11','screen'],['samsung','S20','battery']
];
let passed=0;
for(const [brand,model,kind] of cases){
 const path=kind==='charge'?'/api/charge-review':kind==='battery'?'/api/battery-review':'/api/screen-review';
 const req=new Request('https://rafcell.com.br'+path,{method:'POST',headers:{Origin:'https://rafcell.com.br','Content-Type':'application/json'},body:JSON.stringify({token:'test-session-token-123456',brand,model})});
 const response=kind==='charge'?await handleChargeQuote(req,env,true):await handleScreenQuote(req,env);
 const data=await response.json();
 const found=(data.options||[]).filter(o=>o.source==='Zakka Cell');
 for(const o of found){
  assert.deepEqual(o.shipping,{status:'fixed',lowest:{price:60}});
  assert.equal(o.deliveredCost,Math.round((o.cost+60)*100)/100);
  assert.equal(o.available,true,brand+' '+model);
  assert.equal(o.tier,'Original informada',o.description);
  if(kind==='charge'){
   assert.equal(o.kind,'subplaca-original');
   if(/^CONECTOR /.test(o.description))assert.equal(o.fromConnectorTitle,true);
  }
  assert.ok(o.price>0||o.referencePrice>0||o.referenceRange||o.pending,brand+' '+model+' sem valor');
  passed++;
 }
 console.log(brand,model,kind,data.state,found.map(o=>[o.label||o.tier,o.price,o.referencePrice,o.versionUnconfirmed||false]));
}
assert.ok(passed>=7,'Poucas opções verificadas: '+passed);
console.log('Opções Zakka verificadas:',passed);
