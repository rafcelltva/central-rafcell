import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {classifyX3Part,handleScreenQuote,handleChargeQuote,suggestedPrice} from '../screen-quote-worker.js';

const catalog=JSON.parse(await readFile(new URL('../device-catalog.json',import.meta.url),'utf8'));
const env={ASSETS:{fetch:async()=>Response.json(catalog)}};
const products=[
  ['Frontal iPhone 12 OLED Premium',120],
  ['Frontal iPhone 12 Pro Max OLED Premium',180],
  ['Frontal iPhone 12 Incell',60],
  ['Bateria iPhone 12 Premium',90],
  ['Placa de carga iPhone 12 Paralela',45],
  ['Placa de carga iPhone 12 Original',180]
];
const escape=s=>s.replace(/&/g,'&amp;').replace(/"/g,'&quot;');
function mockSources(t,max='') {
  const calls=[];
  t.mock.method(globalThis,'fetch',async input=>{
    const url=new URL(String(input));calls.push(url);
    if(url.hostname==='consultaestoque.app.br')return new Response('<table>'+max+'</table>');
    if(url.hostname!=='www.x3distribuidoraloja.com.br')return new Response('',{status:404});
    if(url.pathname==='/buscar')return new Response(products.map(([title],i)=>
      '<a class="produto-sobrepor" title="'+escape(title)+'" href="https://www.x3distribuidoraloja.com.br/product-'+i+'"></a>').join(''));
    const item=products[Number(url.pathname.replace('/product-',''))];
    if(!item)return new Response('',{status:404});
    const [title,cost]=item;
    return new Response('<h1>'+escape(title)+'</h1>'+
      '<meta itemprop="price" content="'+cost+'"><meta itemprop="priceCurrency" content="BRL">'+
      '<meta itemprop="availability" content="https://schema.org/InStock">'+
      '<meta itemprop="itemCondition" content="https://schema.org/NewCondition">');
  });
  return calls;
}
function request(path){return new Request('https://rafcell.com.br/api/'+path+'?brand=apple&model=iPhone%2012');}

test('Maxcell tem prioridade na mesma qualidade; X3 complementa as ausentes',async t=>{
  mockSources(t,'<tr><td>40329</td><td>FRONTAL IPHONE 12 PREMIUM</td><td>R$ 259,90</td><td>5</td></tr>');
  const result=await (await handleScreenQuote(request('screen-quote'),env)).json();
  assert.equal(result.state,'ok');
  assert.equal(result.options.find(x=>x.tier==='Premium').price,suggestedPrice(259.90));
  assert.equal(result.options.find(x=>x.label==='INCELL').price,suggestedPrice(60));
  assert(!result.options.some(x=>'cost' in x||'source' in x));
});
test('X3 distingue linha, tecnologia e versão da peça',async t=>{
  assert.equal(classifyX3Part('screen','Frontal iPhone 12 Incell Diamonds').tier,'Compatível');
  assert.equal(classifyX3Part('screen','Frontal iPhone 12 OLED Premium').tier,'Premium');
  mockSources(t);
  const result=await (await handleScreenQuote(request('screen-quote'),env)).json();
  assert.equal(result.options.find(x=>x.tier==='Premium').price,suggestedPrice(120));
  assert(!result.options.some(x=>x.price===suggestedPrice(180)));
});
test('X3 complementa bateria e subplacas sem confundir as categorias',async t=>{
  mockSources(t);
  const battery=await (await handleScreenQuote(request('battery-quote'),env)).json();
  assert(battery.options.some(x=>x.tier==='Premium'&&x.price===290));
  const charge=await (await handleChargeQuote(request('charge-quote'),env)).json();
  assert(charge.options.some(x=>x.kind==='subplaca-paralela'&&x.price===245));
  assert(charge.options.some(x=>x.kind==='subplaca-original'&&x.price===380));
  assert(!charge.options.some(x=>x.kind==='conector'&&x.price===245));
});
