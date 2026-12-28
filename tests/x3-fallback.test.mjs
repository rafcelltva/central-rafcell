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
  ['Placa de carga iPhone 12 Original',180],
  ['Bateria iPhone 12 Original',110],
  ['Frontal iPhone 12 Original',330],
  ['Conector carga iPhone 12 Original',24],
  ['Conector carga iPhone 12 tipo original',5],
  ['Frontal iPhone 12 original premium',90]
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
function request(path,origin='https://rafcell.com.br'){return new Request(origin+'/api/'+path+'?brand=apple&model=iPhone%2012');}

test('tela X3 só entra na faixa original, mesmo se a Premium for mais barata',async t=>{
  const calls=mockSources(t,'<tr><td>40329</td><td>FRONTAL IPHONE 12 PREMIUM</td><td>R$ 259,90</td><td>5</td></tr>');
  const result=await (await handleScreenQuote(request('screen-quote'),env)).json();
  assert.equal(result.state,'ok');
  assert.equal(result.options.find(x=>x.tier==='Premium').price,suggestedPrice(259.90));
  assert.equal(result.options.find(x=>x.tier==='Original informada').price,suggestedPrice(330)+60);
  assert(!result.options.some(x=>x.label==='INCELL'||'cost' in x||'source' in x));
  assert.deepEqual(calls.filter(u=>u.pathname.startsWith('/product-')).map(u=>u.pathname),['/product-7']);
});
test('sem Maxcell, a busca não completa com telas paralelas da X3',async t=>{
  assert.equal(classifyX3Part('screen','Frontal iPhone 12 Incell Diamonds').tier,'Compatível');
  assert.equal(classifyX3Part('screen','Frontal iPhone 12 OLED Premium').tier,'Premium');
  mockSources(t);
  const result=await (await handleScreenQuote(request('screen-quote','https://sem-maxcell.test'),env)).json();
  assert(result.options.length&&result.options.every(o=>o.tier==='Original informada'));
});
test('X3 só complementa bateria, placa e conector explicitamente originais',async t=>{
  const calls=mockSources(t);
  const battery=await (await handleScreenQuote(request('battery-quote'),env)).json();
  assert(battery.options.length&&battery.options.every(o=>o.tier==='Original informada'));
  const charge=await (await handleChargeQuote(request('charge-quote'),env)).json();
  assert(!charge.options.some(x=>x.kind==='subplaca-paralela'&&x.available));
  assert(charge.options.some(x=>x.kind==='subplaca-original'&&x.price===380+60));
  assert.equal(charge.options[0].kind,'conector');
  assert.equal(charge.options[0].startingPrice,250);
  assert.equal(charge.options[0].price,null);
  assert.equal(charge.options.filter(x=>x.kind==='conector').length,1);
  assert(!calls.some(u=>['/product-3','/product-4','/product-9'].includes(u.pathname)));
  assert.doesNotMatch(JSON.stringify(charge),/Maxcell|X3|Zakka|source|matches|branches|stockStatus|cost/);
});

test('fonte registrada por peça na consulta administrativa', async t => {
  const rows = [
    ['40329','FRONTAL IPHONE 12 PREMIUM','259,90'],
    ['40333','BATERIA IPHONE 12 ORIGINAL','125,00'],
    ['40334','CONECTOR CARGA IPHONE 12 ORIGINAL','28,00'],
    ['40335','CONECTOR CARGA IPHONE 12','12,00'],
    ['40330','BATERIA IPHONE 12 PREMIUM','95,00'],
    ['40331','PLACA CARGA IPHONE 12 PARALELA','50,00'],
    ['40332','PLACA CARGA IPHONE 12 ORIGINAL','120,00'],
  ].map(([code,title,cost]) => `<tr><td>${code}</td><td>${title}</td><td>R$ ${cost}</td><td>5</td></tr>`).join('');
  mockSources(t, rows);
  const suppliers = globalThis.fetch;
  globalThis.fetch = async (input, init) => {
    const host = new URL(String(input)).hostname;
    if(host === 'script.google.com') {
      assert.equal(init.method,'POST');
      assert.equal(init.redirect,'manual');
      assert.equal(JSON.parse(init.body).action,'adminDurationsGet');
      return Response.redirect('https://script.googleusercontent.com/test',302);
    }
    if(host === 'script.googleusercontent.com') return Response.json({ok:true,duracoes:{'troca de tela':30}});
    return suppliers(input);
  };
  const assets = {ASSETS: {fetch: async request => new URL(request.url).pathname === '/rafcell-config.js'
    ? new Response('{"agendaApi":"https://script.google.com/macros/s/test/exec"}')
    : Response.json(catalog)}};
  const origin = 'https://painel-teste.rafcell.com.br';
  const auth = path => new Request(origin+'/api/' + path, {method:'POST',
    headers:{Origin:origin,'Content-Type':'application/json'},
    body:JSON.stringify({token:'local-test-token-123',brand:'apple',model:'iPhone 12'})});
  const screen = await (await handleScreenQuote(auth('screen-review'),assets)).json();
  assert(screen.options.some(x=>x.tier==='Premium'&&x.source==='Maxcell'));
  assert(screen.options.some(x=>x.tier==='Original informada'&&x.source==='X3 Distribuidora'));
  assert(!screen.options.some(x=>x.tier!=='Original informada'&&x.source!=='Maxcell'));
  const battery = await (await handleScreenQuote(auth('battery-review'),assets)).json();
  assert(battery.options.some(x=>x.tier==='Premium'&&x.source==='Maxcell'));
  const charge = await (await handleChargeQuote(auth('charge-review'),assets,true)).json();
  assert(charge.options.some(x=>x.kind==='subplaca-paralela'&&x.source==='Maxcell'));
  assert(charge.options.some(x=>x.kind==='subplaca-original'&&x.source==='Maxcell'));
  assert(charge.options.filter(x=>x.code.endsWith('sob-consulta')).every(x=>!x.source));
  const selected=review=>review.serviceGroups.map(([i])=>review.options[i]);
  assert.deepEqual(selected(battery).filter(o=>o.tier==='Original informada').map(o=>o.cost),[125]);
  assert.deepEqual(selected(charge).filter(o=>o.kind==='subplaca-original').map(o=>o.cost),[120]);
  assert.deepEqual(selected(charge).filter(o=>o.kind==='conector').map(o=>o.startingPrice),[250]);
  assert.deepEqual(charge.connectorListings.filter(o=>o.source==='Maxcell').map(o=>o.cost).sort((a,b)=>a-b),[12,28]);
  assert(charge.connectorListings.some(o=>o.source==='X3 Distribuidora'&&o.cost===24&&o.deliveredCost===84));
  assert(!charge.connectorListings.some(o=>o.cost===5));
  for(const o of [...battery.options,...charge.options].filter(o=>o.source&&o.source!=='Maxcell'))
    assert.ok(o.tier==='Original informada'||o.connectorOriginal);
  for (const [path,handler] of [['screen-quote',handleScreenQuote],['battery-quote',handleScreenQuote],['charge-quote',handleChargeQuote]]) {
    const response = await (await handler(request(path,origin),env)).json();
    assert.equal(response.state,'ok');
    assert(response.options.every(x=>!('source' in x)));
  }
});

test('mostra estimativas no painel mesmo com versão ou disponibilidade pendente', async t => {
  const max=[
    ['35692','FRONTAL SAMSUNG S20 FE CLOUD NAVY COM ARO OLED PREMIUM','209,90',0],
    ['M2370','FRONTAL SAMSUNG S20 FE PRETO AZUL ESCURO CA','119,90',1],
    ['47921','BATERIA SAMSUNG S20 FE G781 WEFIX','71,90',0],
    ['16593','PLACA CARGA SAMSUNG S20 FE 5G G781 03A PREMI','60,00',0],
  ].map(([code,title,cost,stock])=>`<tr><td><button hx-get="/modalestoque/${code}?codfornecedor=${code}">${code}</button></td><td>${title}</td><td>R$ ${cost}</td><td>${stock}</td></tr>`).join('');
  const urlOrigin='https://www.x3distribuidoraloja.com.br', product='/produto/bateria-s20-fe-eb-bg781aby.html';
  t.mock.method(globalThis,'fetch',async input=>{
    const url=new URL(input);
    if(url.hostname==='script.google.com')return Response.json({ok:true,duracoes:{'troca de tela':30}});
    if(url.hostname==='consultaestoque.app.br') {
      if(url.pathname.startsWith('/modalestoque/'))return new Response('<p>Bebedouro: 0</p><p>Franca: 3</p>');
      return new Response('<table>'+max+'</table>');
    }
    if(url.origin===urlOrigin&&url.pathname==='/buscar')return new Response(`<a class="produto-sobrepor" title="Bateria Samsung A52 / S20FE Original" href="${product}"></a>`);
    if(url.origin===urlOrigin&&url.pathname===product)return new Response('<h1>Bateria Samsung A52 / S20FE Original</h1><meta itemprop="price" content="289"><meta itemprop="priceCurrency" content="BRL"><meta itemprop="availability" content="https://schema.org/InStock"><meta itemprop="itemCondition" content="https://schema.org/NewCondition">');
    return new Response('',{status:404});
  });
  const assets={ASSETS:{fetch:async r=>new URL(r.url).pathname==='/rafcell-config.js'
    ?new Response('{"agendaApi":"https://script.google.com/macros/s/test/exec"}')
    :Response.json({...catalog,samsung:[['Galaxy S20 FE 4G',['SM-G780']],['Galaxy S20 FE 5G',['SM-G781']]]})}};
  const auth=path=>new Request('https://rafcell.com.br/api/'+path,{method:'POST',headers:{Origin:'https://rafcell.com.br'},
    body:JSON.stringify({token:'local-test-token-123',brand:'Samsung',model:'Galaxy S20 FE 5G'})});
  const screen=await (await handleScreenQuote(auth('screen-review'),assets)).json();
  assert.equal(screen.options.find(x=>x.code==='35692').referencePrice,470);
  assert.equal(screen.options.find(x=>x.code==='35692').price,null);
  assert.equal(screen.options.find(x=>x.code==='M2370').referencePrice,290);
  assert.deepEqual(screen.options.find(x=>x.code==='35692').branches,['Franca']);
  const battery=await (await handleScreenQuote(auth('battery-review'),assets)).json();
  assert.equal(battery.options.find(x=>x.code==='47921').price,271.9);
  assert(battery.options.some(x=>x.source==='X3 Distribuidora'&&x.price===489+60));
  const charge=await (await handleChargeQuote(auth('charge-review'),assets,true)).json();
  assert(charge.options.some(x=>x.code==='16593'&&x.available&&x.price>0));
  const publicScreen=await (await handleScreenQuote(new Request('https://rafcell.com.br/api/screen-quote?brand=Samsung&model=Galaxy+S20+FE+5G'),assets)).json();
  assert(publicScreen.options.every(x=>!('source' in x)&&!('referencePrice' in x)&&x.price===null));
});
