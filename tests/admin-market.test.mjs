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
  const excluded=['sem instalação','sem peça','somente mão de obra','apenas a peça'].map(note=>
    product('Troca de Tela S20 FE 5G (SM-G781B) Original '+note,'15000'));
  const screen=parseUpReferences([...rows,...excluded],'samsung',model,['SM-G781B'],'tela');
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

test('versão 5G usa preço da família apenas como referência indicativa',async t=>{
  const serviceOffer=JSON.stringify({'@type':'Service',serviceType:'Troca de tela',
    isRelatedTo:{model:'Samsung Galaxy A07'},offers:{name:'Troca de tela Vivid',price:'310.00',priceCurrency:'BRL'}});
  t.mock.method(globalThis,'fetch',async input=>{
    const url=new URL(input);
    if(url.hostname==='script.google.com')return Response.json({ok:true,duracoes:{'troca de tela':30}});
    if(url.hostname==='upehelp.com.br')return Response.json([
      product('Troca de Tela A07 5G (SM-A075M) Original','82095')
    ]);
    if(url.hostname==='consultaestoque.app.br')return new Response(
      '<table><tr><td>45837</td><td>FRONTAL SAMSUNG A07 5G SM A076M COM ARO WEFIX PLS LCD</td><td>R$ 110,00</td><td>1</td></tr></table>');
    if(url.pathname.endsWith('/troca-de-tela-samsung-a07'))
      return new Response('<script type="application/ld+json">'+serviceOffer+'</script>');
    return new Response('',{status:404});
  });
  const assets={ASSETS:{fetch:async req=>new URL(req.url).pathname==='/rafcell-config.js'
    ?new Response('{"agendaApi":"https://script.google.com/macros/s/test/exec"}')
    :Response.json({samsung:[['Galaxy A07 5G',['SM-A076M']]]})}};
  const request=new Request('https://rafcell.com.br/api/screen-review',{method:'POST',headers:{Origin:'https://rafcell.com.br'},
    body:JSON.stringify({token:'local-test-token-123',brand:'Samsung',model:'Galaxy A07 5G'})});
  const result=await (await handleScreenQuote(request,assets)).json();
  assert.equal(result.partGuide.factoryScreen.label,'PLS LCD');
  assert.deepEqual(result.marketReferences.map(r=>[r.source,r.price,r.versionUnconfirmed]),[['Conserto Mania',310,true]]);
  const wefix=result.options.find(o=>o.code==='45837');
  assert.equal(wefix.price,270);
  assert.equal(wefix.reference,null);
});

test('compara o preço da variante exata de tela e sinaliza aro ou variante diferentes', async()=>{
  const {screenMarketSelection}=await import('../screen-quote-worker.js');
  const prices=[
    {title:'OLED sem aro (P)',price:340},
    {title:'OLED sem aro (G)',price:460},
    {title:'Vivid',price:470,quality:'Premium'},
    {title:'Nacional',price:740,quality:'Super Premium'}
  ];
  const withFrame={description:'A17 4G OLED COM ARO',frame:true,tier:'Premium'};
  assert.equal(screenMarketSelection(withFrame,prices.slice(0,2)).fit,'frame');
  assert.equal(screenMarketSelection({description:'A17 4G OLED SEM ARO G'},prices.slice(0,1)).fit,'variant');
  const exactPrice={title:'OLED com aro Premium',price:540,quality:'Premium'};
  assert.deepEqual(screenMarketSelection(withFrame,[...prices,exactPrice]),{index:4,fit:'match'});
  assert.notEqual(screenMarketSelection(withFrame,prices).fit,'match');
  const colorPrices=['Verde','Roxo'].map(color=>({...exactPrice,title:exactPrice.title+' '+color}));
  assert.deepEqual(screenMarketSelection({...withFrame,color:'Roxo'},colorPrices),{index:1,fit:'match'});
  assert.equal(screenMarketSelection({...withFrame,color:'Preto'},colorPrices).fit,'color');
  assert.deepEqual(screenMarketSelection(withFrame,[{...exactPrice,startingAt:true,price:490},exactPrice]),
    {index:1,fit:'match'});
  assert.deepEqual(screenMarketSelection(withFrame,[{title:'Tela',price:300},prices[2]]),{index:1,fit:'unspecified'});
  assert.equal(screenMarketSelection(withFrame,[{...exactPrice,versionUnconfirmed:true}]).fit,'version');
});

test('marca como inicial somente o valor e a variante identificados na FAQ da fonte', async()=>{
  const {parseMarket}=await import('../screen-quote-worker.js');
  const offer=(variant,price)=>({name:'Troca de Tela Samsung S22 — '+variant,price,priceCurrency:'BRL'});
  const linkedData={'@graph':[
    {'@type':'Service',serviceType:'Troca de Tela',isRelatedTo:{model:'Samsung S22'},
      offers:[offer('Nacional',1530),offer('Vivid',1400),offer('OLED',1400)]},
    {'@type':'FAQPage',mainEntity:[{acceptedAnswer:{
      text:'O preço inicial para o modelo Samsung S22 é de R$ 1.400,00 com tela Vivid. A instalação faz parte do serviço.'
    }}]}
  ]};
  const html='<script type="application/ld+json">'+JSON.stringify(linkedData)+'</script>';
  assert.deepEqual(parseMarket(html,'samsung','Galaxy S22').map(o=>[o.variantTitle,o.price,!!o.initialOffer]),
    [['Nacional',1530,false],['Vivid',1400,true],['OLED',1400,false]]);
});
