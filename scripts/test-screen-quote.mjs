import assert from 'node:assert/strict';
import {parseRows,matchesModel,tierFor,suggestedPrice,parseMarket,handleScreenQuote} from '../screen-quote-worker.js';

const row=(code,desc,price,qty)=>`<tr><td><button>${code}</button></td><td><button>${desc}</button></td><td>R$ ${price}</td><td><span>${qty}</span></td></tr>`;
const supplier=row('M3155','FRONTAL MOTO G34 CA','75,00',10)+row('42506','FRONTAL MOTO G34 WEFIX','95,00',5)+row('38006','FRONTAL MOTO G34 COM ARO PREMIUM','90,00',0);
const market=(model,name,price)=>'<script type="application/ld+json">'+JSON.stringify({'@graph':[{'@type':'Service',serviceType:'Troca de tela',isRelatedTo:{model},offers:[{'@type':'Offer',name,price,priceCurrency:'BRL'}]}]})+'</script>';
assert.equal(parseRows(supplier).length,3);
assert.equal(tierFor(parseRows(supplier)[0]),'Premium');
assert.equal(tierFor(parseRows(supplier)[1]),'Super Premium');
assert.equal(matchesModel('FRONTAL SAMSUNG A14 5G PREMIUM','Galaxy A14'),false);
assert.equal(matchesModel('FRONTAL IPHONE 14 PRO MAX','iPhone 14 Pro'),false);
assert.equal(matchesModel('FRONTAL MOTO G34 G45','G34'),false);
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
  assert.deepEqual(Object.keys(pub.options[0]).sort(),['available','frame','price','tier']);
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
console.log('Testes de orçamento de telas concluídos.');
