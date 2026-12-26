import test from 'node:test';
import assert from 'node:assert/strict';
import {handleScreenQuote,parseUpReferences,parseX3Product,parseRows} from '../screen-quote-worker.js';

const product=(name,price, extra={})=>({
  name,type:'simple',permalink:'https://upehelp.com.br/produto/reparo/',
  is_in_stock:true,prices:{currency_code:'BRL',currency_minor_unit:2,price},...extra
});
const catalog={samsung:[['Galaxy S20 FE',['SM-G780']],['Galaxy S20 FE 5G',['SM-G781B']]]};
const model='Galaxy S20 FE 5G';
const rows=[
  product('Troca de Tela S20 FE 5G (SM-G781B) Original','84200',{type:'variable'}),
  product('Troca de Tela S20 FE 4G (SM-G780F) Original','70000'),
  product('Troca de Bateria S20 FE 5G (SM-G781B) Original','42095'),
  product('Tela avulsa Samsung S20 FE 5G','20000'),
  product('Troca de Tela S20 FE 5G (SM-G781B) Original','50000',{is_in_stock:false}),
  product('Troca de Tela S20 FE 5G (SM-G781B) Original','50000',{permalink:'https://example.org/produto/aparelho/'})
];
test('referência de serviço exige modelo, versão, disponibilidade, moeda e origem',()=>{
  const screen=parseUpReferences(rows,'samsung',model,['SM-G781B'],'tela');
  assert.deepEqual(screen.map(r=>[r.price,r.startingAt,r.quality]),[[842,true,'Original informada']]);
  assert.deepEqual(parseUpReferences(rows,'samsung',model,['SM-G781B'],'bateria').map(r=>r.price),[420.95]);
  assert.deepEqual(parseUpReferences(rows,'samsung',model,['SM-G781B'],'carga'),[]);
});
test('fotos vêm da ficha da peça ou da linha do seu código no catálogo',()=>{
  const html='<tr><td>35692</td><td>FRONTAL SAMSUNG S20 FE 5G PREMIUM <img src="/static/img/35692_1.webp"></td><td>R$ 209,90</td><td>1</td></tr>';
  assert.equal(parseRows(html)[0].imageUrl,'https://consultaestoque.app.br/static/img/35692_1.webp');
  assert.equal(parseRows(html.replace('35692_1','1234_1'))[0].imageUrl,undefined);
  const image='https://cdn.awsli.com.br/800x800/2504/produto/123/bateria.webp';
  const doc='<meta property="og:image" content="'+image+'"><h1>Bateria Samsung S20 FE</h1>'+
    '<meta itemprop="price" content="75"><meta itemprop="priceCurrency" content="BRL">'+
    '<meta itemprop="availability" content="https://schema.org/InStock"><meta itemprop="itemCondition" content="https://schema.org/NewCondition">';
  assert.equal(parseX3Product(doc).imageUrl,image);
  assert.equal(parseX3Product(doc.replace('cdn.awsli.com.br','example.org')).imageUrl,undefined);
});
test('referências extras e fotos estão disponíveis somente na consulta administrativa',async t=>{
  t.mock.method(globalThis,'fetch',async input=>{
    const url=new URL(input);
    if(url.hostname==='script.google.com')return Response.json({ok:true,duracoes:{'troca de tela':30}});
    if(url.hostname==='upehelp.com.br')return Response.json(rows);
    if(url.hostname==='consultaestoque.app.br')return new Response(
      '<table><tr><td>35692</td><td>FRONTAL SAMSUNG S20 FE 5G PREMIUM <img src="/static/img/35692_1.webp"></td><td>R$ 209,90</td><td>1</td></tr></table>');
    return new Response('',{status:404});
  });
  const env={ASSETS:{fetch:async r=>new URL(r.url).pathname==='/rafcell-config.js'
    ?new Response('{"agendaApi":"https://script.google.com/macros/s/test/exec"}'):Response.json(catalog)}};
  const req=new Request('https://rafcell.com.br/api/screen-review',{method:'POST',headers:{Origin:'https://rafcell.com.br'},
    body:JSON.stringify({token:'local-test-token-123',brand:'Samsung',model})});
  const admin=await (await handleScreenQuote(req,env)).json();
  assert.equal(admin.state,'ok');
  assert.equal(admin.marketReferences[0].price,842);
  assert.equal(admin.options[0].price,470);
  assert.ok(admin.options[0].imageUrl);
  const request=new Request('https://rafcell.com.br/api/screen-quote?'+new URLSearchParams({brand:'Samsung',model}));
  const pub=await (await handleScreenQuote(request,env)).json();
  assert.equal(pub.marketReferences,undefined);
  assert.equal(pub.options[0].imageUrl,undefined);
});
