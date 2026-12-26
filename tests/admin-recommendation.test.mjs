import test from 'node:test';
import assert from 'node:assert/strict';
import {assessAdminParts,classifyX3Part,factoryScreenFor,handleScreenQuote} from '../screen-quote-worker.js';
const offer=(description,overrides={})=>({description,tier:'Super Premium',available:true,price:400,source:'Maxcell',...overrides});

test('recomenda a família da tela de fábrica com versão e estoque confirmados',()=>{
  const result=assessAdminParts([
    offer('Frontal Incell',{tier:'Super Premium',price:220}),
    offer('Frontal OLED',{source:'X3 Distribuidora',tier:'Premium',price:470}),
    offer('Frontal AMOLED',{tier:'Original informada',available:false}),
    offer('Frontal OLED',{versionUnconfirmed:true}),
    offer('Frontal Super Premium'),
    offer('Frontal Soft OLED',{source:'X3 Distribuidora',tier:'Compatível',price:365}),
    offer('Frontal OLED INCELL',{tier:'Original informada'}),
  ],'screen','samsung','Galaxy S20 FE 5G');
  assert.equal(result.partGuide.factoryScreen.label,'Super AMOLED');
  assert.deepEqual(result.options.map(o=>o.recommendation),['alternative','best','review','review','review','alternative','review']);
  assert.deepEqual(result.options.map(o=>o.technologyFit),['different','same','same','same','unknown','same','conflicting']);
});
test('original tem primeira prioridade, seguida de Super Premium e Premium',()=>{
  const options=[
    offer('Frontal OLED',{tier:'Premium',price:400}),
    offer('Frontal OLED',{tier:'Super Premium',price:500}),
    offer('Frontal original',{tier:'Original informada',price:650,source:'X3 Distribuidora'})
  ];
  const current=assessAdminParts(options,'screen','samsung','Galaxy S20 FE 5G');
  assert.deepEqual(current.options.map(o=>[o.qualityPriority,o.recommendation]),[[3,'alternative'],[2,'alternative'],[1,'best']]);
  const withoutOriginal=assessAdminParts(options.slice(0,2),'screen','samsung','Galaxy S20 FE 5G');
  assert.equal(withoutOriginal.options.find(o=>o.qualityPriority===2).recommendation,'best');
});
test('distingue LCD de OLED em Samsung, Motorola e Apple e mantém modelo desconhecido em conferência',()=>{
  assert.equal(factoryScreenFor('samsung','Galaxy A14 5G').family,'LCD');
  assert.equal(factoryScreenFor('samsung','Galaxy A17 5G').family,'OLED');
  assert.equal(factoryScreenFor('motorola','Moto G34 5G').family,'LCD');
  assert.equal(factoryScreenFor('motorola','Moto G84 5G').family,'OLED');
  assert.equal(factoryScreenFor('apple','iPhone 11').family,'LCD');
  assert.equal(factoryScreenFor('apple','iPhone 11 Pro').family,'OLED');
  assert.equal(factoryScreenFor('apple','iPhone 16e').family,'OLED');
  assert.equal(factoryScreenFor('samsung','Galaxy A99'),null);
  assert.equal(assessAdminParts([offer('Frontal OLED')],'screen','samsung','Galaxy A99').options[0].recommendation,'review');
  const lcd=assessAdminParts([offer('Frontal OLED'),offer('Frontal IPS LCD')],'screen','apple','iPhone 11');
  assert.deepEqual(lcd.options.map(o=>o.recommendation),['alternative','best']);
});
test('bateria prioriza a linha confirmada e carga mantém o diagnóstico por tipo de peça',()=>{
  assert.equal(classifyX3Part('battery','Bateria Galaxy A14 padrão original').tier,'Compatível');
  assert.equal(classifyX3Part('battery','Bateria Galaxy A14 premium original').tier,'Premium');
  const battery=assessAdminParts([
    offer('Bateria original',{tier:'Original informada',versionUnconfirmed:true}),
    offer('Bateria premium',{tier:'Premium',source:'X3 Distribuidora'}),
    offer('Bateria premium',{tier:'Premium',source:'Maxcell'}),
  ],'battery','samsung','Galaxy A14');
  assert.deepEqual(battery.options.map(o=>o.recommendation),['review','alternative','best']);
  const charge=assessAdminParts([
    offer('Conector USB C',{kind:'conector',tier:'Conector'}),
    offer('Subplaca original',{kind:'subplaca-original',tier:'Original informada',marking:'M16'}),
    offer('Subplaca paralela',{kind:'subplaca-paralela',tier:'Paralela'}),
    offer('Subplaca paralela',{kind:'subplaca-paralela',tier:'Paralela',pending:true}),
  ],'charge','samsung','Galaxy A14');
  assert.deepEqual(charge.options.map(o=>o.recommendation),['connector','review','board','review']);
});
test('avalia OLED e LCD da mesma categoria e mantém o guia na rota administrativa',async t=>{
  t.mock.method(globalThis,'fetch',async input=>{
    const url=new URL(input);
    if(url.hostname==='script.google.com')return Response.json({ok:true,duracoes:{'troca de tela':30}});
    if(url.hostname==='consultaestoque.app.br')return new Response(`<table>
      <tr><td>12345</td><td>FRONTAL SAMSUNG S20 FE 5G G781 OLED NACIONAL COM ARO</td><td>R$ 209,90</td><td>1</td></tr>
      <tr><td>12346</td><td>FRONTAL SAMSUNG S20 FE 5G G781 LCD NACIONAL COM ARO</td><td>R$ 109,90</td><td>2</td></tr>
      </table>`);
    return new Response('',{status:404});
  });
  const env={ASSETS:{fetch:async req=>new URL(req.url).pathname==='/rafcell-config.js'
    ?new Response('{"agendaApi":"https://script.google.com/macros/s/test/exec"}')
    :Response.json({samsung:[['Galaxy S20 FE 5G',['SM-G781B']]]})}};
  const adminRequest=new Request('https://rafcell.com.br/api/screen-review',{method:'POST',headers:{Origin:'https://rafcell.com.br'},
    body:JSON.stringify({token:'local-test-token-123',brand:'Samsung',model:'Galaxy S20 FE 5G'})});
  const admin=await (await handleScreenQuote(adminRequest,env)).json();
  assert.equal(admin.options.find(o=>o.code==='12345').recommendation,'best');
  assert.equal(admin.options.find(o=>o.code==='12346').recommendation,'alternative');
  const publicRequest=new Request('https://rafcell.com.br/api/screen-quote?brand=Samsung&model=Galaxy+S20+FE+5G');
  const pub=await (await handleScreenQuote(publicRequest,env)).json();
  assert.equal(pub.partGuide,undefined);
  assert.ok(pub.options.every(o=>!('recommendation' in o)));
});
