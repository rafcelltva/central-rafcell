import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {matchBattery,handleScreenQuote,batteryDeviceTier,suggestedBatteryPrice,supplierDevices,parseRows} from '../screen-quote-worker.js';

const catalog=JSON.parse(readFileSync(new URL('../device-catalog.json',import.meta.url)));
const samsung=catalog.samsung;
const codes=model=>samsung.find(([name])=>name===model)?.[1]||[];
const row=(id,description,price,qty)=>'<tr><td><button>'+id+'</button></td><td><button>'+description+'</button></td><td>R$ '+price+'</td><td><span>'+qty+'</span></td></tr>';
const rows=[
  ['46611','BATERIA A155 A156 SAMSUNG A15 4G 5G DEJI','60,00',5],
  ['43586','BATERIA SAMSUNG A25 A256 PREMIUM','65,00',1],
  ['47919','BATERIA SAMSUNG A25 A34 A35 A54 5G WEFIX','70,00',0],
  ['45216','BATERIA SAMSUNG A16 A17 A26 ORIGINAL','99,90',0],
  ['44837','BATERIA A556 A55 5G A25 A35 DEJI','65,00',0],
  ['44355','BATERIA A546 A346 SAMSUNG A34 A54 DEJI','65,00',3],
  ['99999','BATERIA OPPO A55 5G PREMIUM','35,00',9],
  ['99998','FLEX BATERIA SAMSUNG A15','10,00',9],
  ['99997','BATERIA SAMSUNG A15 5G PREMIUM','70,00',1],
];
const testMatch=(description,model)=>matchBattery(description,'samsung',model,codes(model),samsung);
assert.equal(testMatch(rows[0][1],'Galaxy A15').unconfirmed,false);
assert.equal(testMatch(rows[0][1],'Galaxy A15 5G').unconfirmed,false);
assert.equal(testMatch(rows[3][1],'Galaxy A26 5G').unconfirmed,false);
assert.equal(testMatch(rows[4][1],'Galaxy A55 5G').unconfirmed,false);
assert.equal(testMatch(rows[4][1],'Galaxy A25 5G').unconfirmed,false);
assert.equal(testMatch(rows[5][1],'Galaxy A34 5G').unconfirmed,false);
assert.equal(testMatch(rows[6][1],'Galaxy A55 5G'),null);
assert.equal(testMatch(rows[7][1],'Galaxy A15'),null);
assert.equal(testMatch(rows[8][1],'Galaxy A15'),null);
assert.equal(testMatch('BATERIA SAMSUNG A15 PREMIUM','Galaxy A15 5G').unconfirmed,true);
assert.equal(testMatch('BATERIA SAMSUNG A15 4G PREMIUM','Galaxy A15 5G'),null);
assert.equal(testMatch('BATERIA SAMSUNG S24 PLUS PREMIUM','Galaxy S24'),null);
assert.equal(testMatch('BATERIA SAMSUNG A03 CORE','Galaxy A03'),null);
assert.equal(matchBattery('BATERIA MOTO G10G20 DEJI','motorola','Moto G20',[],catalog.motorola).unconfirmed,false);
assert.equal(batteryDeviceTier('samsung','Galaxy A15'),'basico');
assert.equal(batteryDeviceTier('samsung','Galaxy A26 5G'),'intermediario');
assert.equal(suggestedBatteryPrice(60,null,'basico'),180);
assert.equal(suggestedBatteryPrice(65,null,'intermediario'),215);
assert.equal(suggestedBatteryPrice(99.9,null,'intermediario'),249.9);
assert.equal(suggestedBatteryPrice(100,null,'avancado'),300);
assert.equal(suggestedBatteryPrice(60,null,null),null);
// Percorre as famílias de celulares mais usadas para detectar regressões de
// reconhecimento e de classificação ao atualizar o catálogo.
let covered=0;
for(const brand of ['samsung','motorola'])for(const [model,deviceCodes] of catalog[brand]){
  const common=brand==='samsung'?/^Galaxy (?:A\d{2}[A-Za-z]?|S\d{2}|M\d{2})(?: |$)/i
    :/^moto (?:g\d{2,3}[a-z]?|e\d{1,2})(?: |$)/i;
  if(!common.test(model))continue;
  const description='BATERIA '+(brand==='samsung'?'SAMSUNG ':'MOTO ')+model+' '+(deviceCodes[0]||'');
  assert.ok(matchBattery(description,brand,model,deviceCodes,catalog[brand]),'Modelo não reconhecido: '+model);
  assert.ok(batteryDeviceTier(brand,model),'Gama ausente: '+model);
  covered++;
}
assert.ok(covered>200);
assert.ok(supplierDevices(parseRows(row('12345','BATERIA SAMSUNG A25 5G','65,00',1)),'A25','battery').length);
const env={ASSETS:{fetch:async()=>Response.json(catalog)}};
const original=globalThis.fetch;
let queries=[];
globalThis.fetch=async url=>{
  const u=new URL(url);
  if(u.hostname==='consultaestoque.app.br'){
    queries.push(u.searchParams.get('pesquisa'));
    return new Response('<table>'+rows.map(r=>row(...r)).join('')+'</table>');
  }
  return new Response('',{status:404});
};
try {
  for(const [model,price,available] of [
    ['Galaxy A15',180,true],['Galaxy A15 5G',180,true],
    ['Galaxy A25 5G',215,true],['Galaxy A26 5G',249.9,false],['Galaxy A55 5G',215,false]
  ]){
    const req=new Request('https://rafcell.com.br/api/battery-quote?'+new URLSearchParams({brand:'Samsung',model}));
    const result=await (await handleScreenQuote(req,env)).json();
    assert.equal(result.state,'ok',model);
    assert.ok(result.options.some(o=>o.price===price&&o.available===available&&o.quoteId),model);
    assert.ok(result.options.every(o=>!('cost' in o)&&!('code' in o)),model);
  }
  assert.ok(queries.some(q=>q==='BATERIA A15'));
  assert.ok(queries.some(q=>q==='BATERIA A556'));
  globalThis.fetch=async()=>{throw Error('offline')};
  const failed=await (await handleScreenQuote(new Request('https://rafcell.com.br/api/battery-quote?brand=samsung&model=Galaxy%20A15'),env)).json();
  assert.equal(failed.state,'supplier-unavailable');
  assert.deepEqual(failed.options,[]);
} finally {globalThis.fetch=original;}
console.log('Testes de baterias concluídos.');
