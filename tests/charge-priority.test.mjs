import test from 'node:test';
import assert from 'node:assert/strict';
import {chargePrice,chargeBoardPrice,handleChargeQuote,serviceGroups,priceWithFreight} from '../screen-quote-worker.js';

test('o reparo V8 custa R$ 100 em qualquer gama, com ou sem preço de peça',()=>{
  for(const tier of ['basico','intermediario','avancado',null]){
    assert.equal(chargePrice(10,tier,'V8'),100);
    assert.equal(chargePrice(null,tier,'Micro USB'),100);
    assert.equal(chargeBoardPrice(30,tier,'V8'),130);
  }
});

test('a tarifa da troca do conector independe do custo do avulso e do frete',()=>{
  for(const [tier,rate,board] of [['basico',150,185],['intermediario',200,235],['avancado',250,235]]){
    for(const cost of [10,80,null])assert.equal(chargePrice(cost,tier,'Type-C'),rate);
    assert.equal(chargeBoardPrice(35,tier,'USB C'),board);
    for(const source of ['Zakka Cell','X3 Distribuidora']){
      const service=priceWithFreight({source,cost:10,price:rate,kind:'conector'});
      assert.equal(priceWithFreight(service).price,rate);
      const installed=priceWithFreight({source,cost:35,price:board,kind:'subplaca-original'});
      assert.equal(priceWithFreight(installed).price,board+60);
    }
  }
});

const ready=(kind,cost,extra={})=>({kind,available:true,price:150+cost,cost,source:'Maxcell',...extra});
const boards=[ready('subplaca-paralela',25),ready('subplaca-original',40)];
test('o reparo só do conector vem antes de ambas as subplacas inclusive com faixa de preço',()=>{
  for(const estimate of [{startingPrice:150},{serviceRange:{min:100,max:150}},{referenceRange:{min:110,max:150}}]){
    const connector={kind:'conector',price:null,available:false,pending:true,...estimate};
    assert.deepEqual(serviceGroups([...boards,connector],'charge'),[[2],[1],[0]]);
    const original=ready('conector',12,{connectorOriginal:true});
    assert.deepEqual(serviceGroups([...boards,connector,original],'charge'),[[3],[2],[1],[0]]);
  }
});

const env={ASSETS:{fetch:async request=>new URL(request.url).pathname==='/rafcell-config.js'
  ?new Response('{"agendaApi":"https://script.google.com/macros/s/test/exec"}')
  :Response.json({samsung:[['Galaxy A17 5G',['SM-A176B']],['Galaxy A17 4G',['SM-A175F']]]})}};
for(const stock of ['sem anúncio','sem estoque','em estoque']){
  test('A17 5G com subplaca disponível e conector '+stock+' no painel e no site',async t=>{
    const tr=(id,name,price,qty)=>'<tr><td>'+id+'</td><td>'+name+'</td><td>R$ '+price+',00</td><td>'+qty+'</td></tr>';
    const board=tr(10001,'PLACA CARGA SAMSUNG A17 5G PREMIUM',32,1);
    const connector=stock==='sem anúncio'?'':tr(10002,'CONECTOR CARGA SAMSUNG A17 5G TYPE C',15,stock==='em estoque'?1:0);
    t.mock.method(globalThis,'fetch',async input=>{
      const host=new URL(input).hostname;
      if(host==='script.google.com')return Response.json({ok:true,duracoes:{}});
      if(host==='consultaestoque.app.br')return new Response('<table>'+board+connector+'</table>');
      return new Response('',{status:404});
    });
    const origin='https://carga-'+(connector?stock==='em estoque'?1:0:2)+'.test';
    const model='Galaxy A17 5G',brand='samsung';
    const pub=await (await handleChargeQuote(new Request(origin+'/api/charge-quote?'+new URLSearchParams({brand,model})),env)).json();
    const admin=await (await handleChargeQuote(new Request(origin+'/api/charge-review',{method:'POST',headers:{Origin:origin},
      body:JSON.stringify({token:'fixture-token-local-123',brand,model})}),env,true)).json();
    assert.equal(admin.chargeTier,'basico');
    assert.equal(pub.portType,'usb-c');
    assert.equal(pub.options[0].kind,'conector');
    assert.equal(pub.options[0].price,150);
    assert.equal(!!pub.options[0].pending,false);
    assert.equal(pub.options.filter(o=>o.kind==='conector').length,1);
    assert.ok(pub.options[0].quoteId);
    assert.equal(admin.options.filter(o=>o.serviceOnly).length,1);
    assert.equal(pub.options[1].kind,'subplaca-paralela');
    assert.equal(pub.options[1].price,182);
    const [first,second]=admin.serviceGroups.map(([index])=>admin.options[index]);
    assert.equal(first.kind,'conector');
    assert.equal(first.price,150);
    assert.equal(first.recommendation,'connector');
    assert.equal(first.cost,undefined);
    assert.equal(first.deliveredCost,undefined);
    assert.equal(second.price,182);
    assert.doesNotMatch(JSON.stringify(pub),/chargeTier|shipping|deliveredCost|source|Maxcell|Zakka|X3|branches|connectorListings|serviceOnly/);
  });
}

test('o serviço continua com tarifa e recomendação mesmo com fornecedores fora do ar',async t=>{
  const models=[['Galaxy A10s',100],['Galaxy A05',150],['Galaxy A34 5G',200],['Galaxy S24',250]];
  const config={ASSETS:{fetch:async request=>new URL(request.url).pathname==='/rafcell-config.js'
    ?env.ASSETS.fetch(request):Response.json({samsung:models.map(([name])=>[name,[]])})}};
  t.mock.method(globalThis,'fetch',async input=>{
    if(new URL(input).hostname==='script.google.com')return Response.json({ok:true,duracoes:{}});
    throw new Error('sem conexão');
  });
  const origin='https://servico-independente.test';
  for(const [model,rate] of models){
    const q={model,brand:'samsung'};
    const pub=await (await handleChargeQuote(new Request(origin+'/api/charge-quote?'+new URLSearchParams(q)),config)).json();
    const adm=await (await handleChargeQuote(new Request(origin+'/api/charge-review',{method:'POST',headers:{Origin:origin},
      body:JSON.stringify({...q,token:'fixture-token-local-123'})}),config,true)).json();
    assert.equal(pub.state,'ok');
    const service=pub.options[0];
    assert.equal(service.kind,'conector');
    assert.equal(adm.options[0].recommendation,'connector');
    assert.equal(service.price,rate===250?null:rate);
    assert.equal(service.startingPrice,rate===250?250:undefined);
    assert.equal(!!service.pending,rate===250);
    assert.ok(service.quoteId);
    assert.equal(pub.options.filter(x=>x.kind==='conector').length,1);
  }
});
