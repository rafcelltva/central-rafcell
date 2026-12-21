import assert from 'node:assert/strict';
import {parseRows,matchesModel,tierFor,isScreenPart,suggestedPrice,parseMarket,handleScreenQuote,supplierNames,supplierDevices} from '../screen-quote-worker.js';

const row=(code,desc,price,qty)=>`<tr><td><button>${code}</button></td><td><button>${desc}</button></td><td>R$ ${price}</td><td><span>${qty}</span></td></tr>`;
const supplier=row('M3155','FRONTAL MOTO G34 CA','75,00',10)+row('42506','FRONTAL MOTO G34 WEFIX','95,00',5)+row('38006','FRONTAL MOTO G34 COM ARO PREMIUM','90,00',0);
const market=(model,name,price)=>'<script type="application/ld+json">'+JSON.stringify({'@graph':[{'@type':'Service',serviceType:'Troca de tela',isRelatedTo:{model},offers:[{'@type':'Offer',name,price,priceCurrency:'BRL'}]}]})+'</script>';
assert.equal(parseRows(supplier).length,3);
assert.deepEqual(supplierDevices(parseRows(row('M1700','FRONTAL MOTO G17 COM ARO','75,00',1)+row('M1701','FRONTAL MOTO G17 POWER','95,00',1)),'G17').map(d=>d.label).sort(),['Moto G17','Moto G17 POWER'].sort());
assert.equal(supplierDevices(parseRows(row('A1700','FRONTAL SAMSUNG A17','75,00',1)),'A17')[0].brand,'Samsung');
for(const part of ['MODULO CAMP SAMSUNG S24 FE','CAM FRONTAL S24 FE','FLEX DISPLAY S24 FE','VIDRO TELA S24 FE','KIT TELA S24 FE'])assert.equal(isScreenPart(part),false);
for(const part of ['FRONTAL SAMSUNG S24 FE COM ARO','DISPLAY MOTO G04','MODULO OLED SAMSUNG S24'])assert.equal(isScreenPart(part),true);
assert.equal(tierFor(parseRows(supplier)[0]),'Premium');
assert.equal(tierFor(parseRows(supplier)[1]),'Super Premium');
assert.equal(tierFor({code:'12345',description:'FRONTAL MOTO G10 PRIMEIRA LINHA'}),'Econômica');
assert.equal(tierFor({code:'12346',description:'FRONTAL MOTO G10 COM ARO'}),'Compatível');
assert.equal(matchesModel('FRONTAL SAMSUNG A14 5G PREMIUM','Galaxy A14'),false);
assert.equal(matchesModel('FRONTAL IPHONE 14 PRO MAX','iPhone 14 Pro'),false);
assert.equal(matchesModel('FRONTAL MOTO G34 G45','G34'),false);
assert.equal(matchesModel('FRONTAL MOTO G04 G04S COM ARO WEFIX','Moto G04',[],true),true);
assert.equal(matchesModel('FRONTAL MOTO G05 G15 E15 G17 G18 G19 G20 G21 G22 G15 POWER','Moto G15',[],true),true);
assert.equal(matchesModel('FRONTAL MOTO G15 G15 POWER','Moto G15',[],true),true);
assert.equal(matchesModel('FRONTAL MOTO G15 POWER','Moto G15',[],true),false);
assert.equal(matchesModel('FRONTAL MOTO G15 5G','Moto G15',[],true),false);
assert.equal(matchesModel('FRONTAL MOTO G04S COM ARO','Moto G04'),false);
for(const variant of ['PLUS','FE','ULTRA']) {
  assert.equal(matchesModel('FRONTAL SAMSUNG S24 '+variant+' COM ARO','Galaxy S24'),false);
  assert.equal(matchesModel('FRONTAL SAMSUNG S24 '+variant+' COM ARO','Galaxy S24 '+variant),true);
}
assert.equal(matchesModel('FRONTAL SAMSUNG S24+ NACIONAL','Galaxy S24 Plus'),true);
assert.equal(matchesModel('FRONTAL SAMSUNG S24+ NACIONAL','Galaxy S24'),false);
assert.equal(matchesModel('FRONTAL MOTO G34 CA','G34'),true);
assert.equal(matchesModel('FRONTAL SAMSUNG A14 5G A146 COM ARO NACIONAL','Galaxy A14 5G',['SM-A146B','SM-A146M']),true);
assert.equal(matchesModel('FRONTAL SAMSUNG A14 5G M14 5G','Galaxy A14 5G',['SM-A146B']),false);
assert.equal(tierFor({code:'M2296',description:'FRONTAL SAMSUNG A14 5G A146 CA'}),'Compatível');
for(const [cost,price] of [[60,180],[70,180],[75,200],[95,240],[100,250],[250,550],[480,900]])assert.equal(suggestedPrice(cost),price);
assert.equal(suggestedPrice(480,450),null);
assert.equal(suggestedPrice(480,800),900);
assert.equal(parseMarket(market('Motorola G34','Troca de tela Motorola G34 — Nacional','320.00'),'motorola','moto g34').length,1);
assert.equal(parseMarket(market('Samsung A14 5G','Troca de tela Samsung A14 5G','250.00'),'samsung','Galaxy A14').length,0);

const env={ASSETS:{fetch:async req=>new URL(req.url).pathname==='/device-catalog.json'
  ?Response.json({motorola:[['moto g34',['XT2363-4']]],samsung:[]})
  :new Response('window.RAFCELL_CONFIG = Object.freeze({"agendaApi":"https://script.google.com/macros/s/test_deployment/exec"});')}};
const original=globalThis.fetch;
let calls=0;
globalThis.fetch=async (url,opts)=>{
  const u=new URL(url);calls++;
  if(u.hostname==='consultaestoque.app.br')return new Response(supplier);
  if(u.hostname==='www.consertomania.com.br')return new Response(market('Motorola G34','Troca de tela Motorola G34 — Nacional','320.00'));
  if(u.hostname==='script.google.com')return Response.json(u.searchParams.get('action')==='adminList'
    ?{ok:true,eventos:[]}:{ok:true,duracoes:{}});
  throw Error('unexpected');
};
try {
  const request=new Request('https://rafcell.com.br/api/screen-quote?brand=Motorola&model=Moto%20G34');
  const pub=await (await handleScreenQuote(request,env)).json();
  assert.equal(pub.state,'ok');assert.equal(pub.options.length,2);
  assert.equal(pub.options[0].price,240);
  assert.match(pub.options[0].quoteId,/^[a-f0-9]{64}$/);
  assert.deepEqual(Object.keys(pub.options[0]).sort(),['available','frame','price','quoteId','shared','tier']);
  assert.equal(calls,2);
  await handleScreenQuote(request,env);assert.equal(calls,4,'consulta novamente em cada pedido');
  const normalFetch=globalThis.fetch;
  globalThis.fetch=async (url,opts)=>new URL(url).hostname==='consultaestoque.app.br'
    ?new Response(supplier.replace('42506','42507')):normalFetch(url,opts);
  const changed=await (await handleScreenQuote(request,env)).json();
  assert.notEqual(changed.options[0].quoteId,pub.options[0].quoteId,'mudança de peça invalida a seleção');
  globalThis.fetch=normalFetch;
  const bad=await handleScreenQuote(new Request('https://rafcell.com.br/api/screen-quote?brand=constructor&model=test'),env);
  assert.equal(bad.status,400);
  const admin=await handleScreenQuote(new Request('https://rafcell.com.br/api/screen-review',{method:'POST',headers:{Origin:'https://rafcell.com.br'},body:JSON.stringify({token:'a'.repeat(72),brand:'Motorola',model:'Moto G34'})}),env);
  const details=await admin.json();assert.equal(details.options[0].cost,95);assert.equal(details.options[0].reference,320);
  const forbidden=await handleScreenQuote(new Request('https://rafcell.com.br/api/screen-review',{method:'POST',headers:{Origin:'https://other.example'},body:'{}'}),env);
  assert.equal(forbidden.status,403);
  globalThis.fetch=async()=>{throw Error('offline')};
  const unavailable=await (await handleScreenQuote(request,env)).json();
  assert.equal(unavailable.state,'supplier-unavailable');assert.deepEqual(unavailable.options,[]);
} finally {globalThis.fetch=original;}

// Nomes exatos têm precedência sobre aliases e variantes não são misturadas.
const variants={motorola:[['moto g04',['moto g04']],['moto g04s',['moto g04','moto g04s']]],
  samsung:[['Galaxy S24',['SM-S921B']],['Galaxy S24+',['SM-S926B']],
    ['Galaxy S24 FE',['SM-S721B']],['Galaxy S24 Ultra',['SM-S928B']]]};
const env2={ASSETS:{fetch:async()=>Response.json(variants)}};
globalThis.fetch=async url=>new URL(url).hostname==='consultaestoque.app.br'
  ?new Response(row('38401','FRONTAL MOTO G04 G04S COM ARO WEFIX','115,00',5)+
    row('11111','FRONTAL SAMSUNG S24 COM ARO NACIONAL','100,00',2)+
    row('22222','FRONTAL SAMSUNG S24 PLUS COM ARO NACIONAL','150,00',2)+
    row('33333','FRONTAL SAMSUNG S24 FE COM ARO NACIONAL','200,00',2)+
    row('44444','FRONTAL SAMSUNG S24 ULTRA COM ARO NACIONAL','300,00',2))
  :new Response('',{status:404});
try {
  const lookup=async(brand,model)=>await (await handleScreenQuote(new Request(
    'https://rafcell.com.br/api/screen-quote?'+new URLSearchParams({brand,model})),env2)).json();
  const g=await lookup('Motorola','Moto G04');assert.equal(g.state,'ok');assert.equal(g.options[0].shared,true);
  for(const [model,price] of [['Galaxy S24',250],['Galaxy S24 Plus',350],['Galaxy S24 FE',450],['Galaxy S24 Ultra',630]]) {
    const result=await lookup('Samsung',model);assert.equal(result.state,'ok');assert.equal(result.options[0].price,price);
  }
} finally {globalThis.fetch=original;}
// A busca ampla encontra descrições sem 5G, sem aceitar outras versões.
const g35Rows=row('44003','FRONTAL MOTO G35 COM ARO WEFIX','120,00',1)+
  row('M3169','FRONTAL MOTO G35 CA','85,00',1)+
  row('47327','FRONTAL MOTO G35 PREMIUM','75,00',0)+
  row('47057','FRONTAL MOTO G35 5G COM ARO NACIONAL','110,00',0)+
  row('99999','FRONTAL MOTO G35 4G PREMIUM','50,00',1);
const env35={ASSETS:{fetch:async()=>Response.json({motorola:[['moto g35 5G',['moto g35 5G']]]})}};
globalThis.fetch=async url=>{
  const u=new URL(url);
  if(u.hostname==='consultaestoque.app.br') {assert.equal(u.searchParams.get('pesquisa'),'G35');return new Response(g35Rows);}
  return new Response('',{status:404});
};
try {
  for(const model of ['Moto G35','Moto G35 5G']) {
    const r=await (await handleScreenQuote(new Request('https://rafcell.com.br/api/screen-quote?'+new URLSearchParams({brand:'Motorola',model})),env35)).json();
    assert.equal(r.state,'ok');
    assert.deepEqual(r.options.map(o=>[o.tier,o.price,o.available,o.frame]),[
      ['Super Premium',290,true,true],['Compatível',220,true,true],['Premium',200,false,false]]);
  }
} finally {globalThis.fetch=original;}
const envNetwork={ASSETS:{fetch:async()=>Response.json({samsung:[
  ['Galaxy A14',['SM-A145M']],['Galaxy A14 5G',['SM-A146M']]
]})}};
globalThis.fetch=async url=>{
  const u=new URL(url);
  if(u.hostname==='consultaestoque.app.br') {
    assert.equal(u.searchParams.get('pesquisa'),'A14');
    return new Response(row('11111','FRONTAL SAMSUNG A14 4G NACIONAL','150,00',3)+
      row('22222','FRONTAL SAMSUNG A14 5G COM ARO WEFIX','120,00',2)+
      row('33333','FRONTAL SAMSUNG A14 PREMIUM','80,00',1));
  }
  return new Response('',{status:404});
};
try {
  const r=await (await handleScreenQuote(new Request('https://rafcell.com.br/api/screen-quote?'+new URLSearchParams({brand:'Samsung',model:'Galaxy A14 5G'})),envNetwork)).json();
  assert.deepEqual(r.options.map(o=>[o.tier,o.shared,o.price]),[['Super Premium',false,290],['Premium',true,null]]);
  assert.ok(!r.options.some(o=>o.price===350),'não deve incluir a tela explicitamente 4G');
} finally {globalThis.fetch=original;}
assert.deepEqual(supplierNames('FRONTAL MOTO G10 G20 G30 CA','motorola','G10'),['G10']);
assert.deepEqual(supplierNames('FRONTAL SAMSUNG A17 4G 5G OLED PREM','samsung','A17'),['A17 4G','A17 5G']);
assert.deepEqual(supplierNames('FRONTAL MOTO G100','motorola','G10'),[]);
assert.deepEqual(supplierNames('PLACA CARGA SAMSUNG A17 5G','samsung','A17'),[]);
const envMissing={ASSETS:{fetch:async()=>Response.json({motorola:[['moto g10 power',['XT2117']]],samsung:[['Galaxy A17',['SM-A175F']],['Galaxy A17 5G',['SM-A176B']]]})}};
globalThis.fetch=async url=>{
  const u=new URL(url);
  if(u.hostname!=='consultaestoque.app.br')return new Response('',{status:404});
  const q=u.searchParams.get('pesquisa');
  if(q==='MOTO G10')return new Response(row('M3045','FRONTAL MOTO G10 G20 G30 CA','65,00',7));
  if(q==='A17')return new Response(row('45924','FRONTAL SAMSUNG A17 4G COM ARO OLED PREMIUM','210,00',2)+
    row('45815','FRONTAL SAMSUNG A17 5G COM ARO NACIONAL WEFIX','350,00',1));
  return new Response('');
};
try {
  const lookup=async(brand,model)=>await (await handleScreenQuote(new Request('https://rafcell.com.br/api/screen-quote?'+new URLSearchParams({brand,model})),envMissing)).json();
  const g=await lookup('Motorola','Moto G10');assert.equal(g.state,'ok');assert.equal(g.options[0].shared,true);
  const a=await lookup('Samsung','Galaxy A17 4G (SM-A175F)');assert.equal(a.options[0].tier,'Premium');assert.equal(a.options[0].price,470);
  const b=await lookup('Samsung','Galaxy A17 5G (SM-A176B)');assert.equal(b.options[0].tier,'Super Premium');
  const search=await (await handleScreenQuote(new Request('https://rafcell.com.br/api/device-search?brand=Samsung&q=A17'),envMissing)).json();
  assert.deepEqual(search.models,['Galaxy A17 4G','Galaxy A17 5G']);
} finally {globalThis.fetch=original;}
// Frontais OLED e Premium sem tecnologia informada devem permanecer distintas.
const a56Rows=row('42771','FRONTAL SAMSUNG A56 COM ARO OLED PREMIUM','255,90',1)+
  row('47553','FRONTAL SAMSUNG A56 COM ARO PREMIUM','130,00',1)+
  row('42953','FRONTAL SAMSUNG A56 A566 COM ARO AMOLED NACIONAL','580,00',0)+
  row('46767','FRONTAL SAMSUNG A56 5G A566 OLED COM ARO PRIME','230,00',0);
const env56={ASSETS:{fetch:async()=>Response.json({samsung:[['Galaxy A56 5G',['SM-A566E']]]})}};
globalThis.fetch=async url=>new URL(url).hostname==='consultaestoque.app.br'?new Response(a56Rows):new Response('',{status:404});
try {
  const r=await (await handleScreenQuote(new Request('https://rafcell.com.br/api/screen-quote?brand=Samsung&model=Galaxy%20A56%205G'),env56)).json();
  assert.deepEqual(r.options.map(o=>[o.label||o.tier,o.price,o.available]),[
    ['Super Premium',1060,false],['Premium OLED',560,true],['Premium',310,true]]);
} finally {globalThis.fetch=original;}
console.log('Testes de orçamento de telas concluídos.');

// Galaxy A03 do catálogo não é A03 Core ou A03S. Preferir a referência exata à compartilhada.
const a03Rows=row('M2013','FRONTAL SAMSUNG A035F A03 CA','70,00',7)+
 row('32486','FRONTAL SAMSUNG A02S A03S A03 A035F WEFIX','75,00',1)+
 row('32290','FRONTAL SAMSUNG A03 A035F COM ARO WEFIX','110,00',0)+
 row('30743','FRONTAL SAMSUNG A03 CORE A032F COM ARO PREMIUM','85,00',0)+
 row('45039','FRONTAL SAMSUNG A03 CORE PREMIUM PREDADOR','65,00',0)+
 row('31360','FRONTAL SAMSUNG A03 A035F CA','75,00',0);
const envA03={ASSETS:{fetch:async()=>Response.json({samsung:[['Galaxy A03',['SM-A035F','SM-A035G','SM-A035M']],['Galaxy A03 Core',['SM-A032F','SM-A032M']]]})}};
assert.equal(matchesModel('FRONTAL SAMSUNG A03 CORE A032F COM ARO PREMIUM','Galaxy A03',['SM-A035F'],true),false);
assert.equal(matchesModel('FRONTAL SAMSUNG A03 CORE A032F COM ARO PREMIUM','Galaxy A03 Core',['SM-A032F'],true),true);
globalThis.fetch=async url=>new URL(url).hostname==='consultaestoque.app.br'?new Response(a03Rows):new Response('',{status:404});
try {
 const r=await (await handleScreenQuote(new Request('https://rafcell.com.br/api/screen-quote?brand=Samsung&model=Galaxy%20A03'),envA03)).json();
 assert.equal(r.state,'ok');
 assert.match(r.options[0].quoteId,/^[a-f0-9]{64}$/,'referência sem estoque permanece estimativa');
 assert.deepEqual(r.options.map(o=>[o.tier,o.price,o.available,o.shared]),[['Super Premium',200,true,true],['Compatível',180,true,false]]);
} finally {globalThis.fetch=original;}

// G15: a descrição pode listar G05, G15 e E15 juntos. Mostrar a referência
// com aviso de compatibilidade, sem confundir G15 Power ou 5G com o G15.
const g15Rows=row('11111','FRONTAL MOTO G05 G15 E15 COM ARO WEFIX','105,00',3)+
 row('22222','FRONTAL MOTO G15 COM ARO WEFIX','100,00',0)+
 row('33333','FRONTAL MOTO G05 G15 PREMIUM','75,00',0)+
 row('44444','FRONTAL MOTO G05 G15 E15 CA','75,00',8)+
 row('55555','FRONTAL MOTO G15 5G G05 5G COM ARO NACIONAL','105,00',12)+
 row('66666','FRONTAL MOTO G05 G15 E15 G15 POWER','65,00',10);
const env15={ASSETS:{fetch:async()=>Response.json({motorola:[['Moto G15',['XT9999']]]})}};
globalThis.fetch=async url=>new URL(url).hostname==='consultaestoque.app.br'?new Response(g15Rows):new Response('',{status:404});
try {
 const r=await (await handleScreenQuote(new Request('https://rafcell.com.br/api/screen-quote?brand=Motorola&model=Moto%20G15'),env15)).json();
 assert.equal(r.state,'ok');
 assert.deepEqual(r.options.map(o=>[o.tier,o.price,o.available,o.shared]),[
  ['Super Premium',260,true,true],['Premium',200,false,true],['Compatível',200,true,true]]);
 for(const o of r.options)assert.match(o.quoteId,/^[a-f0-9]{64}$/);
} finally {globalThis.fetch=original;}

