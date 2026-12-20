import assert from 'node:assert/strict';
import {parseRows,matchesModel,tierFor,isScreenPart,suggestedPrice,parseMarket,handleScreenQuote} from '../screen-quote-worker.js';

const row=(code,desc,price,qty)=>`<tr><td><button>${code}</button></td><td><button>${desc}</button></td><td>R$ ${price}</td><td><span>${qty}</span></td></tr>`;
const supplier=row('M3155','FRONTAL MOTO G34 CA','75,00',10)+row('42506','FRONTAL MOTO G34 WEFIX','95,00',5)+row('38006','FRONTAL MOTO G34 COM ARO PREMIUM','90,00',0);
const market=(model,name,price)=>'<script type="application/ld+json">'+JSON.stringify({'@graph':[{'@type':'Service',serviceType:'Troca de tela',isRelatedTo:{model},offers:[{'@type':'Offer',name,price,priceCurrency:'BRL'}]}]})+'</script>';
assert.equal(parseRows(supplier).length,3);
for(const part of ['MODULO CAMP SAMSUNG S24 FE','CAM FRONTAL S24 FE','FLEX DISPLAY S24 FE','VIDRO TELA S24 FE','KIT TELA S24 FE'])assert.equal(isScreenPart(part),false);
for(const part of ['FRONTAL SAMSUNG S24 FE COM ARO','DISPLAY MOTO G04','MODULO OLED SAMSUNG S24'])assert.equal(isScreenPart(part),true);
assert.equal(tierFor(parseRows(supplier)[0]),'Premium');
assert.equal(tierFor(parseRows(supplier)[1]),'Super Premium');
assert.equal(matchesModel('FRONTAL SAMSUNG A14 5G PREMIUM','Galaxy A14'),false);
assert.equal(matchesModel('FRONTAL IPHONE 14 PRO MAX','iPhone 14 Pro'),false);
assert.equal(matchesModel('FRONTAL MOTO G34 G45','G34'),false);
assert.equal(matchesModel('FRONTAL MOTO G04 G04S COM ARO WEFIX','Moto G04',[],true),true);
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
  if(u.hostname==='script.google.com')return Response.json({ok:true,duracoes:{}});
  throw Error('unexpected');
};
try {
  const request=new Request('https://rafcell.com.br/api/screen-quote?brand=Motorola&model=Moto%20G34');
  const pub=await (await handleScreenQuote(request,env)).json();
  assert.equal(pub.state,'ok');assert.equal(pub.options.length,2);
  assert.equal(pub.options[0].price,240);
  assert.deepEqual(Object.keys(pub.options[0]).sort(),['available','frame','price','shared','tier']);
  assert.equal(calls,2);
  await handleScreenQuote(request,env);assert.equal(calls,4,'consulta novamente em cada pedido');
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
console.log('Testes de orçamento de telas concluídos.');
