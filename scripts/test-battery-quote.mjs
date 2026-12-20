import assert from 'node:assert/strict';
import {suggestedBatteryPrice,isBatteryPart,parseMarket,handleScreenQuote} from '../screen-quote-worker.js';
assert.equal(suggestedBatteryPrice(60),180);
assert.equal(suggestedBatteryPrice(100),250);
assert.equal(suggestedBatteryPrice(500),1000);
assert.equal(suggestedBatteryPrice(100,100),null);
assert.equal(suggestedBatteryPrice(100,170),250);
assert.equal(suggestedBatteryPrice(0),null);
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
  assert.equal(data.options[0].price,190);assert.ok(data.options[0].quoteId);assert.equal(data.options[0].available,true);
  for(const key of ['cost','code','reference','description'])assert.equal(key in data.options[0],false);
} finally {globalThis.fetch=old;}
console.log('Testes de bateria concluídos.');
