import test from 'node:test';
import assert from 'node:assert/strict';
import {screenColors,screenGroups,publicScreenGroups,assessAdminParts,
  maxScreenRows,loadMaxScreenStock,suggestedPrice,tierFor,serviceGroups} from '../screen-quote-worker.js';

const original='Original informada',z='Zakka Cell',x='X3 Distribuidora',m='Maxcell';
const part=(source,cost,desc,extra={})=>({tier:original,code:source+'-'+cost,source,cost,
  description:'FRONTAL SAMSUNG A54 5G '+desc,available:true,price:suggestedPrice(cost),...extra});
const group=(parts,external=false)=>screenGroups(parts,'samsung','Galaxy A54 5G',external);
const priceList=parts=>publicScreenGroups(parts,'samsung','Galaxy A54 5G');
const rows=[
  part(z,400,'ORIGINAL NACIONAL COM ARO',{supplierVariants:['Cor: ROXA','CORES: VERDE','COR: PRETO']}),
  part(x,335,'ORIGINAL COM ARO PRETO'),
  part(x,485,'ORIGINAL COM ARO VERDE'),
  part(z,305,'ORIGINAL SEM ARO'),
  part(m,375,'ORIGINAL COM ARO PRETO'),
  part(x,90,'ORIGINAL COM ARO ROXO',{available:false}),
  part(z,80,'ORIGINAL COM ARO VERDE',{versionUnconfirmed:true}),
  part(m,385,'ORIGINAL COM ARO VERDE',{remoteOnly:true}),
  part(m,350,'NACIONAL COM ARO ROXO',{label:'Nacional informada · confirmar originalidade'}),
  part(x,70,'ORIGINAL LCD COM ARO ROXO'),
  part(m,220,'WEFIX COM ARO',{tier:'Super Premium'}),
  part(m,190,'PREMIUM COM ARO',{tier:'Premium'}),
  part(x,105,'PREMIUM COM ARO',{tier:'Premium'}),
  part(m,110,'PRIMEIRA LINHA COM ARO',{tier:'Econômica'}),
  part(m,85,'COMPATIVEL COM ARO',{tier:'Compatível'})
];
test('uma linha por qualidade, menor custo de cada montagem e cor, Maxcell no empate',()=>{
  const result=group(rows);
  assert.deepEqual(result.map(g=>g.line),['Original','Super Premium','Premium','Econômica']);
  assert.deepEqual(result.map(g=>g.variants[0].index),[3,10,11,14]);
  assert.deepEqual(Object.fromEntries(result[0].variants.map(i=>[i.color,i.index])),{'':3,Preto:4,Roxo:8,Verde:7});
  const admin=assessAdminParts(rows,'screen','samsung','Galaxy A54 5G');
  assert.deepEqual(admin.screenGroups,result);
  assert.equal(admin.options.length,rows.length);
  assert.equal(admin.partnerGroups[0].variants.find(o=>o.color==='Preto').index,1);
  assert.equal(admin.partnerGroups[0].variants.find(o=>o.color==='Verde').index,0);
  assert.equal(admin.partnerGroups.length,1);
  assert.deepEqual(result[2].variants[0].matches,[11]);
  assert.equal(group(rows.filter(o=>o.source===x),true)[0].variants.length,2);
});
test('as cores de mesmo custo recebem identificadores próprios sem expor dados internos',async()=>{
  const samePrice=await priceList([rows[0]]);
  const colors=[samePrice[0],...samePrice[0].variants];
  assert.equal(new Set(colors.map(o=>o.quoteId)).size,3);
  assert.equal(new Set(colors.map(o=>o.price)).size,1);
  const choices=await priceList(rows);
  const variants=choices[0].variants;
  assert.equal(variants.length,3);
  assert.equal(new Set(variants.map(o=>o.quoteId)).size,3);
  assert.doesNotMatch(JSON.stringify(choices),/Zakka|X3|Maxcell|branches|locations|source|cost|supplier|matches|index|description|code|imageUrl/i);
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
    (s,i)=>part(m,200+i,s,{tier:'Premium'}));
  assert.equal(group(premium)[0].variants.length,4);
  assert.equal(group([rows[7]])[0].variants[0].index,0);
});
test('Depósito é Barretos, consulta direta prevalece, soma sem duplicar e mantém os outros estoques',async t=>{
  const html=(code,n,price=200)=>'<tr><td><button hx-get="/modalestoque/'+code+'?codfornecedor=M">'+code+'</button></td>'+
    '<td>FRONTAL SAMSUNG A54 COM ARO PRETO</td><td>R$ '+price+',00</td><td>'+n+'</td></tr>';
  const entries=maxScreenRows([{city:'Bebedouro',html:html('AA',0,210)+html('BB',2)+html('CC',0)},
    {city:'Barretos',html:html('AA',1,210)},{city:'Bebedouro',html:html('AA',0,210)}]);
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

test('Nacional da Maxcell concorre com as originais sem mudar de nome',async()=>{
  const national=part(m,320,'NACIONAL COM ARO PRETO',{label:'Nacional informada · confirmar originalidade'});
  assert.equal(tierFor(national),original);
  const catalog=[rows[0],part(x,380,'ORIGINAL COM ARO PRETO'),national,
    {...national,code:'outro',cost:340,price:suggestedPrice(340)},part(x,230,'ORIGINAL COM ARO PRETO',{available:false})];
  const black=group(catalog)[0].variants[0];
  assert.equal(black.index,2);
  assert.equal(black.color,'Preto');
  assert.deepEqual(black.matches,[2,3,1,0]);
  const [selected]=await priceList(catalog);
  assert.equal(selected.label,national.label);
  assert.equal(selected.price,suggestedPrice(320));
  assert.doesNotMatch(JSON.stringify(selected),/matches|source|cost|locations|index|Maxcell|Zakka|X3/);
  for(const source of [z,x]){
    assert.equal(group([...catalog,part(source,279.99,'ORIGINAL COM ARO PRETO')])[0].variants[0].index,5);
    assert.equal(group([...catalog,part(source,280,'ORIGINAL COM ARO PRETO')])[0].variants[0].index,2);
    assert.equal(group([...catalog,part(source,300,'ORIGINAL COM ARO PRETO')])[0].variants[0].index,2);
    assert.equal(group([...catalog,part(source,320,'ORIGINAL COM ARO PRETO')])[0].variants[0].index,2);
  }
  assert.deepEqual(group([{...national,cost:0},{...national,cost:null},{...national,versionUnconfirmed:true}]),[]);
});
test('preço menor vence e a proximidade da filial desempata',async()=>{
  const item=(city,cost,quantity=1)=>({city,cost,quantity});
  const cases=[
    [item('Franca',300),item('Bebedouro',320),item('Barretos',310)],
    [item('Barretos',300),item('Bebedouro',300)],
    [item('Matão',300),item('Barretos',300),item('Bebedouro',280,0)],
    [item('Bebedouro',320),item('Barretos',310)]
  ].map((locations,i)=>({version:{unconfirmed:false},code:'C'+i,locations}));
  await loadMaxScreenStock(cases);
  assert.deepEqual(cases.map(o=>[o.selectedCity,o.cost]),[['Franca',300],['Bebedouro',300],['Barretos',300],['Barretos',310]]);
  const tied=['Matão','Barretos','Bebedouro'].map(selectedCity=>part(m,320,'ORIGINAL COM ARO PRETO',{selectedCity}));
  assert.deepEqual(group(tied)[0].variants[0].matches,[2,1,0]);
});
test('somente Maxcell fornece as outras linhas, inclusive se uma delas faltar',()=>{
  for(const tier of ['Super Premium','Premium','Econômica','Compatível']){
    const list=[z,x].map(source=>part(source,100,tier,{tier}));
    assert.deepEqual(group(list),[]);
    assert.deepEqual(group([...list,part(m,200,tier,{tier})])[0].variants[0].matches,[2]);
  }
  const offers=(extra={})=>[part(x,99,''),part(z,80,''),part(m,80,'')].map(o=>({...o,...extra}));
  assert.deepEqual(serviceGroups(offers(),'battery'),[[2,1,0]]);
  assert.deepEqual(serviceGroups(offers({tier:'Premium'}),'battery'),[[2]]);
  assert.deepEqual(serviceGroups(offers({kind:'conector'}),'charge'),[[2]]);
  assert.deepEqual(serviceGroups(offers({kind:'conector',connectorOriginal:true}),'charge'),[[2,1,0]]);
  assert.deepEqual(serviceGroups(offers({kind:'subplaca-original'}),'charge'),[[2,1,0]]);
  assert.deepEqual(serviceGroups(offers({kind:'subplaca-paralela'}),'charge'),[[2]]);
});
