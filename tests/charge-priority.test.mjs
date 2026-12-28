import test from 'node:test';
import assert from 'node:assert/strict';
import {chargePrice,chargeBoardPrice,handleChargeQuote,serviceGroups,priceWithFreight} from '../screen-quote-worker.js';

test('o conector V8 usa a peça e R$ 100 de serviço em todas as gamas',()=>{
  for(const tier of ['basico','intermediario','avancado']){
    assert.equal(chargePrice(10,tier,'V8'),110);
    assert.equal(chargePrice(10,tier,'Micro USB'),110);
    assert.equal(chargeBoardPrice(30,tier,'V8'),130);
  }
});

test('o Type-C respeita os mínimos e soma somente a peça usada no reparo',()=>{
  for(const [tier,low,high,board] of [['basico',150,180,185],['intermediario',200,230,235],['avancado',210,280,235]]){
    assert.equal(chargePrice(10,tier,'Type-C'),low);
    assert.equal(chargePrice(80,tier,'USB-C'),high);
    assert.equal(chargeBoardPrice(35,tier,'USB C'),board);
    for(const source of ['Zakka Cell','X3 Distribuidora']){
      const offer=priceWithFreight({source,cost:10,price:low,kind:'conector'});
      assert.equal(priceWithFreight(offer).price,low+60);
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
    assert.equal(pub.options[0].price??pub.options[0].startingPrice,150);
    assert.equal(!!pub.options[0].pending,stock!=='em estoque');
    assert.equal(pub.options[1].kind,'subplaca-paralela');
    assert.equal(pub.options[1].price,182);
    const [first,second]=admin.serviceGroups.map(([index])=>admin.options[index]);
    assert.equal(first.kind,'conector');
    assert.equal(first.price??first.startingPrice,150);
    assert.equal(second.price,182);
    assert.doesNotMatch(JSON.stringify(pub),/chargeTier|shipping|deliveredCost|source|Maxcell|Zakka|X3|branches/);
  });
}
