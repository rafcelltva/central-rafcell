import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {handleChargeQuote,handleScreenQuote,isChargeBoard,isLooseChargeConnector} from '../screen-quote-worker.js';

const catalog=JSON.parse(await readFile(new URL('../device-catalog.json',import.meta.url),'utf8'));
const env={ASSETS:{fetch:async()=>Response.json(catalog)}};
const row=(code,name,price,stock)=>`<tr><td>${code}</td><td>${name}</td><td>R$ ${price},00</td><td>${stock}</td></tr>`;
const fixtures={
  A05:row('10009','PLACA CARGA SAMSUNG A05 PREMIUM',25,2),
  G22:row('10010','PLACA CARGA MOTO G22 PREMIUM',25,2),
  A06:row('10001','PLACA CARGA SAMSUNG A06 WEFIX',35,2)+
    row('10002','PLACA CARGA SAMSUNG A06 5G A066 PREMIUM',30,0)+
    row('10003','PLACA CARGA SAMSUNG A06 A065 PREMIUM',30,0)+
    row('10004','CONECTOR CARGA SAMSUNG A06',5,2),
  A16:row('10005','PLACA CARGA SAMSUNG A17 5G A16 5G WEFIX',45,2)+
    row('10006','PLACA CARGA SAMSUNG A16 PREMIUM',35,1)+
    row('10007','PLACA CARGA SAMSUNG A16 VERSAO B 5G PREMIUM',30,1)+
    row('10008','PLACA CARGA SAMSUNG A16 4G WEFIX',40,1),
  A17:row('46102','PLACA CARGA SAMSUNG A17 5G A16 5G WEFIX',45,2)+
    row('47050','PLACA CARGA SAMSUNG A17 5G PREMIUM',32,1)+
    row('48446','PLACA CARGA SAMSUNG A17 4G PREMIUM',30,0)
};
assert.equal(isChargeBoard('PLACA CARGA SAMSUNG A17 5G PREMIUM'),true);
assert.equal(isLooseChargeConnector('PLACA CARGA SAMSUNG A17 5G PREMIUM'),false);
assert.equal(isLooseChargeConnector('CONECTOR CARGA SAMSUNG A17'),true);
const original=globalThis.fetch;
globalThis.fetch=async url=>{
  const u=new URL(url);
  if(u.hostname!=='consultaestoque.app.br')return new Response('',{status:404});
  const q=u.searchParams.get('pesquisa')||'';
  const stem=Object.keys(fixtures).find(k=>q.split(' ').includes(k));
  return new Response('<table>'+(stem?fixtures[stem]:'')+'</table>');
};
try {
  const quote=async model=>(await handleChargeQuote(new Request(
    'https://rafcell.com.br/api/charge-quote?'+new URLSearchParams({brand:'samsung',model})),env)).json();
  for(const model of ['Galaxy A06','Galaxy A16','Galaxy A17']) {
    assert.equal((await quote(model)).state,'model-unverified',model+' exige a versão');
    const search=await (await handleScreenQuote(new Request(
      'https://rafcell.com.br/api/device-search?'+new URLSearchParams({brand:'Samsung',q:model})),env)).json();
    assert.ok(search.models.includes(model+' 4G'),model+' 4G na busca');
    assert.ok(search.models.includes(model+' 5G'),model+' 5G na busca');
  }
  const a17=await quote('Galaxy A17 5G');
  assert.equal(a17.state,'ok');assert.equal(a17.portType,'usb-c');
  assert.equal(a17.options.find(o=>o.kind==='conector').price,150);
  assert.equal(a17.options.find(o=>o.kind==='subplaca-paralela').price,182);
  assert.ok(!JSON.stringify(a17).includes('cost'));
  const a174g=await quote('Galaxy A17 4G');
  assert.equal(a174g.options.find(o=>o.kind==='subplaca-paralela').referencePrice,180);
  const a16=await quote('Galaxy A16 5G');
  assert.ok(a16.options.some(o=>o.kind==='subplaca-paralela'&&o.price===180));
  assert.ok(a16.options.some(o=>o.kind==='subplaca-paralela'&&o.price===195));
  const a06=await quote('Galaxy A06 4G');
  assert.ok(a06.options.some(o=>o.kind==='subplaca-paralela'&&o.referencePrice===180));
  assert.ok(!a06.options.some(o=>o.kind==='subplaca-paralela'&&o.versionUnconfirmed));
  const a065g=await quote('Galaxy A06 5G');
  assert.ok(a065g.options.some(o=>o.kind==='subplaca-paralela'&&o.referencePrice===180));
  const a05=await quote('Galaxy A05');
  assert.equal(a05.portType,'usb-c');
  assert.equal(a05.options.find(o=>o.kind==='conector').price,150);
  assert.equal(a05.options.find(o=>o.kind==='subplaca-paralela').price,175);
  const g22=await (await handleChargeQuote(new Request(
    'https://rafcell.com.br/api/charge-quote?'+new URLSearchParams({brand:'motorola',model:'Moto G22'})),env)).json();
  const connector=g22.options.find(o=>o.kind==='conector');
  // O frete da Zakka entra na troca da placa completa, uma única vez.
  assert.equal(connector.price,150);
  const original=g22.options.find(o=>o.kind==='subplaca-original');
  assert.equal(original.price??original.referencePrice,150+40+60);
  assert.equal(original.pulled,true);
  const a15lte=await quote('Galaxy A15 4G'),a15nr=await quote('Galaxy A15 5G');
  assert.ok(!a15lte.options.some(o=>o.marking==='A156'));
  assert.ok(a15nr.options.some(o=>o.marking==='A156'&&o.kind==='subplaca-original'));
  assert.equal(g22.options.filter(o=>o.kind==='conector').length,1);
  assert.equal(g22.options.find(o=>o.kind==='subplaca-paralela').price,175);
  for(const [model,marks] of [['Galaxy A10s',['M15','M16']],['Galaxy A20s',['M12','M14']],
      ['Galaxy A12',['A125','A127']],['Galaxy S20 FE 4G',['A','D']]]){
    const publicData=await quote(model);
    const versions=publicData.options.filter(o=>o.kind==='subplaca-original'&&o.marking);
    assert.deepEqual(versions.map(o=>o.marking).sort(),marks,model);
    assert.equal(new Set(versions.map(o=>o.quoteId)).size,2);
    assert.ok(versions.every(o=>o.price||o.referencePrice));
    assert.equal(publicData.options[0].kind,'conector');
    assert.equal(publicData.options.filter(o=>o.kind==='conector').length,1);
  }
  console.log('Testes de placas de carga concluídos.');
} finally {globalThis.fetch=original;}
