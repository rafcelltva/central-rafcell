import test from 'node:test';
import assert from 'node:assert/strict';
import {screenColors,screenGroups,publicScreenGroups,assessAdminParts,
  maxScreenRows,loadMaxScreenStock,suggestedPrice} from '../screen-quote-worker.js';

const original='Original informada',z='Zakka Cell',x='X3 Distribuidora',m='Maxcell';
const part=(source,cost,desc,extra={})=>({tier:original,code:source+'-'+cost,source,cost,
  description:'FRONTAL SAMSUNG A54 5G '+desc,available:true,price:suggestedPrice(cost),...extra});
const group=(parts,external=false)=>screenGroups(parts,'samsung','Galaxy A54 5G',external);
const priceList=parts=>publicScreenGroups(parts,'samsung','Galaxy A54 5G');
const rows=[
  part(z,400,'ORIGINAL NACIONAL COM ARO',{supplierVariants:['Cor: ROXA','CORES: VERDE','COR: PRETO']}),
  part(x,375,'ORIGINAL COM ARO PRETO'),
  part(x,485,'ORIGINAL COM ARO VERDE'),
  part(z,315,'ORIGINAL SEM ARO'),
  part(m,375,'ORIGINAL COM ARO PRETO'),
  part(x,90,'ORIGINAL COM ARO ROXO',{available:false}),
  part(z,80,'ORIGINAL COM ARO VERDE',{versionUnconfirmed:true}),
  part(m,85,'ORIGINAL COM ARO VERDE',{remoteOnly:true}),
  part(m,90,'ORIGINAL COM ARO ROXO',{label:'Nacional informada · confirmar originalidade'}),
  part(x,70,'ORIGINAL LCD COM ARO ROXO'),
  part(m,220,'WEFIX COM ARO',{tier:'Super Premium'}),
  part(z,190,'PREMIUM COM ARO',{tier:'Premium'}),
  part(x,215,'PREMIUM COM ARO',{tier:'Premium'}),
  part(m,110,'PRIMEIRA LINHA COM ARO',{tier:'Econômica'}),
  part(m,85,'COMPATIVEL COM ARO',{tier:'Compatível'})
];
test('uma linha por qualidade, menor custo de cada montagem e cor, Maxcell no empate',()=>{
  const result=group(rows);
  assert.deepEqual(result.map(g=>g.line),['Original','Super Premium','Premium','Econômica']);
  assert.deepEqual(result.map(g=>g.variants[0].index),[3,10,11,14]);
  assert.deepEqual(Object.fromEntries(result[0].variants.map(i=>[i.color,i.index])),{'':3,Preto:4,Roxo:0,Verde:0});
  const admin=assessAdminParts(rows,'screen','samsung','Galaxy A54 5G');
  assert.deepEqual(admin.screenGroups,result);
  assert.equal(admin.options.length,rows.length);
  assert.equal(admin.partnerGroups[0].variants.find(o=>o.color==='Preto').index,1);
  assert.equal(admin.partnerGroups[0].variants.find(o=>o.color==='Verde').index,0);
  assert.equal(admin.partnerGroups[1].variants[0].index,11);
  assert.equal(group(rows.filter(o=>o.source===x),true)[0].variants.length,2);
});
test('as cores de mesmo custo recebem identificadores próprios sem expor dados internos',async()=>{
  const choices=await priceList(rows);
  const variants=choices[0].variants;
  assert.equal(variants.length,3);
  assert.equal(new Set(variants.map(o=>o.quoteId)).size,3);
  assert.doesNotMatch(JSON.stringify(choices),/Zakka|X3|Maxcell|branches|locations|source|cost|supplier|index|description|code|imageUrl/i);
  assert.deepEqual((await priceList(rows.slice().reverse())),choices);
  const removed=await priceList([{...rows[0],supplierVariants:['Cor: VERDE']}]);
  assert.ok(!JSON.stringify(removed).includes(variants.find(o=>o.color==='Roxo').quoteId));
});
test('não inventa cor, disponibilidade nem versão e não mistura tecnologia ou tamanho',async()=>{
  assert.deepEqual(screenColors({supplierVariants:['Cores: PRETA','COR: LILAS','Cor: AZUL ESCURO','Cor: estoque interno']}),['Preto','Lilás','Azul escuro']);
  assert.deepEqual(screenColors({description:'DISPLAY SAMSUNG A54 COM ARO'}),[]);
  assert.deepEqual(screenColors({description:'FRONTAL VERDE / ROXO'}),[]);
  assert.deepEqual(await priceList([rows[5],rows[6],rows[9]]),[]);
  const premium=['COM ARO P OLED','COM ARO G OLED','COM ARO P LCD','SEM ARO LCD'].map(
    (s,i)=>part(x,200+i,s,{tier:'Premium'}));
  assert.equal(group(premium)[0].variants.length,4);
  assert.equal(group([rows[7]])[0].variants[0].index,0);
});
test('Depósito é Barretos, consulta direta prevalece, soma sem duplicar e mantém os outros estoques',async t=>{
  const html=(code,n,price=200)=>'<tr><td><button hx-get="/modalestoque/'+code+'?codfornecedor=M">'+code+'</button></td>'+
    '<td>FRONTAL SAMSUNG A54 COM ARO PRETO</td><td>R$ '+price+',00</td><td>'+n+'</td></tr>';
  const entries=maxScreenRows([{city:'Bebedouro',html:html('AA',0)+html('BB',2)+html('CC',0)},
    {city:'Barretos',html:html('AA',1,210)},{city:'Bebedouro',html:html('AA',0)}]);
  t.mock.method(globalThis,'fetch',async input=>String(input).includes('/CC?')?new Response('',{status:503}):
    new Response('<p>Depósito: 4</p><p>Matão: 2</p><p>Franca: 1</p><p>RP Centro: 2</p><p>Olímpia: 2</p>'));
  const parts=entries.map(o=>({...o,version:{unconfirmed:false}}));
  await loadMaxScreenStock(parts);
  assert.equal(parts.length,3);
  assert.deepEqual(parts.map(o=>o.stock),[8,13,0]);
  assert.deepEqual(parts.map(o=>o.selectedCity),['Barretos','Bebedouro',undefined]);
  assert.equal(parts[0].cost,210);
  assert.equal(parts[0].branches.length,5);
  assert.equal(parts[1].locations.find(l=>l.city==='Barretos').quantity,4);
  assert.equal(parts[2].otherStockChecked,false);
  assert.equal(parts[2].locations.length,1);
});
