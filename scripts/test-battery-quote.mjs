import assert from 'node:assert/strict';
import {suggestedBatteryPrice,batteryDeviceTier,isBatteryPart,parseMarket,handleScreenQuote,batteryAddonFor} from '../screen-quote-worker.js';
for(const [tier,expected] of [['basico',180],['intermediario',230],['avancado',280]])assert.equal(suggestedBatteryPrice(80,null,tier),expected);
assert.equal(suggestedBatteryPrice(79.90,null,'intermediario'),229.90);
assert.equal(suggestedBatteryPrice(60,null,'basico'),180);
assert.equal(suggestedBatteryPrice(70,null,'basico'),180);
assert.equal(suggestedBatteryPrice(80,null,'basico'),180);
assert.equal(suggestedBatteryPrice(81,null,'basico'),181);
assert.equal(suggestedBatteryPrice(120,null,'basico'),220);
assert.equal(suggestedBatteryPrice(59.90,null,'avancado'),259.90);
assert.equal(suggestedBatteryPrice(0,null,'basico'),null);
assert.equal(suggestedBatteryPrice(80,null,null),null);
for(const [brand,model,tier] of [
 ['samsung','Galaxy A34 5G','intermediario'],['samsung','Galaxy A14 5G','basico'],
 ['samsung','Galaxy S24 Ultra','avancado'],['samsung','Galaxy S23 FE','avancado'],
 ['samsung','Galaxy Mystery 99',null],['samsung','Galaxy Tab S9',null],
 ['motorola','Moto G15','basico'],['motorola','Moto G100','intermediario'],
 ['motorola','Edge 50 Pro','avancado'],['apple','iPhone 14 Pro','avancado'],
 ['poco','Poco F6','avancado'],['google','Pixel 9a','intermediario']
])assert.equal(batteryDeviceTier(brand,model),tier,brand+' '+model);
for(const model of ['iPhone XR','iPhone XS','iPhone XS Max','iPhone 11 Pro Max','iPhone 16e','iPhone 17','iPhone Air','iPhone SE (2020)','iPhone SE (2022)']) {
  assert.equal(batteryAddonFor('apple',model)?.price,150,model);
}
for(const model of ['iPhone X','iPhone 8','iPhone SE','iPhone SE (2016)','Galaxy S24'])assert.equal(batteryAddonFor('apple',model),null,model);
assert.equal(batteryAddonFor('samsung','iPhone XR'),null);
for(const s of ['BATERIA RL52 MOTO G05 G06 G15 ORIGINAL','BATERIA IPHONE 13'])assert.equal(isBatteryPart(s),true);
for(const s of ['FLEX BATERIA MOTO G15','TAMPA BATERIA MOTO G15','PLACA BATERIA MOTO G15','CARREGADOR BATERIA'])assert.equal(isBatteryPart(s),false);
const market='<script type="application/ld+json">'+JSON.stringify({'@graph':[{'@type':'Service',serviceType:'Troca de bateria',isRelatedTo:{model:'Motorola G15'},offers:{'@type':'Offer',price:'250.00',priceCurrency:'BRL'}}]})+'</script>';
assert.equal(parseMarket(market,'motorola','Moto G15','bateria')[0].price,250);
assert.equal(parseMarket(market,'motorola','Moto G15').length,0);
assert.equal(parseMarket(market,'motorola','Moto G15 Power','bateria').length,0);
const supplier='<tr><td>41812</td><td>BATERIA RL52 MOTO G05 G06 G15 ORIGINAL</td><td>R$ 70,00</td><td>2</td></tr><tr><td>41813</td><td>FLEX BATERIA MOTO G15</td><td>R$ 10,00</td><td>2</td></tr>';
const old=globalThis.fetch;
try {
  globalThis.fetch=async url=>new Response(String(url).includes('consultaestoque')?supplier:market,{status:200});
  const env={ASSETS:{fetch:async()=>Response.json({motorola:[['moto g15',['XT2521-3']]]})}};
  const response=await handleScreenQuote(new Request('https://rafcell.com.br/api/battery-quote?brand=Motorola&model=Moto%20G15'),env);
  const data=await response.json();
  assert.equal(data.state,'ok');assert.equal(data.marketStatus,'matched');assert.equal(data.options.length,1);
  assert.equal(data.options[0].price,180);assert.ok(data.options[0].quoteId);assert.equal(data.options[0].available,true);
  for(const key of ['cost','code','reference','description'])assert.equal(key in data.options[0],false);
  const iphoneSupplier='<tr><td>41814</td><td>BATERIA IPHONE XR PREMIUM</td><td>R$ 75,00</td><td>2</td></tr>';
  globalThis.fetch=async url=>new Response(String(url).includes('consultaestoque')?iphoneSupplier:market,{status:200});
  const xr=await (await handleScreenQuote(new Request('https://rafcell.com.br/api/battery-quote?brand=Apple&model=iPhone%20XR'),env)).json();
  assert.equal(xr.state,'ok');assert.equal(xr.options[0].price,275);
  assert.equal(xr.batteryAddon.price,150);assert.equal(xr.batteryAddon.id,'transferencia-flex');
  globalThis.fetch=async()=>{throw Error('network');};
  const unavailable=await (await handleScreenQuote(new Request('https://rafcell.com.br/api/battery-quote?brand=Apple&model=iPhone%20XR'),env)).json();
  assert.equal(unavailable.state,'supplier-unavailable');assert.equal(unavailable.batteryAddon.price,150);
} finally {globalThis.fetch=old;}
console.log('Testes de bateria concluídos.');
