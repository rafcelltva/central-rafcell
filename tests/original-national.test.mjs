import test from 'node:test';
import assert from 'node:assert/strict';
import {parseX3Search,zakkaProduct,classifyX3Part,handleScreenQuote,assessAdminParts,
  serviceGroups,screenGroups} from '../screen-quote-worker.js';

const scenarios=[
  ['screen','Frontal Samsung A54 5G A546 com aro','Original informada'],
  ['battery','Bateria Samsung A54 5G A546','Original informada'],
  ['charge','Placa Sub Conector de Carga Samsung A54 5G A546','subplaca-original'],
  ['charge','Conector de carga Samsung A54 5G A546','conector-original']
];
const model='Galaxy A54 5G',codes=['SM-A546B'],rows=[[model,codes]];
const zk=(kind,name)=>zakkaProduct({name,type:'simple',is_in_stock:true,is_purchasable:true,id:1,
  prices:{price:'10000',currency_code:'BRL',currency_minor_unit:2},
  permalink:'https://zakkacell.com/produto/exemplo/'},kind,'samsung',model,codes,rows);
for(const [kind,title,key] of scenarios){
  test(title+' aceita Original e Original Nacional na mesma faixa de comparação',()=>{
    for(const suffix of ['Original Nacional','Original','Nacional Original','ORIG. NACIONAL']){
      const desc=title+' '+suffix;
      const zakka=zk(kind,desc);
      const loose=key==='conector-original';
      assert.equal(zakka?.key,loose?'subplaca-original':key);
      if(loose){
        assert.equal(zakka.fromConnectorTitle,true);
        assert.equal(zakka.kind,'subplaca-original');
        assert.equal(zakka.connectorOriginal,undefined);
      }
      const x3=classifyX3Part(kind,desc);
      assert.equal(x3?.key,key);
      const cheaper={...x3,description:desc,cost:95,source:'X3 Distribuidora',available:true,price:240};
      const max={...x3,description:title+' Original',cost:99,source:'Maxcell',available:true,price:250};
      if(loose){
        // O avulso dos outros fornecedores não compete com a placa da Zakka.
        assert.deepEqual(serviceGroups([{...zakka,price:260},max,cheaper],kind),[[1,2],[0]]);
      }
      const list=[{...zakka,price:260},max,cheaper];
      const admin=assessAdminParts(list,kind,'samsung',model);
      const isNational=suffix.includes('Nacional')||suffix.includes('NACIONAL');
      assert.deepEqual(admin.options.map(o=>!!o.originalNational),[isNational,false,isNational]);
      const matches=kind==='screen'?screenGroups(list,'samsung',model)[0].variants[0].matches:serviceGroups(list,kind)[0];
      // Maxcell 99 + 20, X3 95 + 60, Zakka 100 + 60.
      assert.deepEqual(matches,loose?[1,2]:[1,2,0]);
      max.cost=140;
      const other=kind==='screen'?screenGroups(list,'samsung',model)[0].variants[0].matches:serviceGroups(list,kind)[0];
      assert.deepEqual(other,loose?[2,1]:[2,1,0]);
    }
    for(const suffix of ['Nacional','Premium','Tipo Original Nacional','Original Nacional (Retirada)','Original Nacional Premium']){
      const desc=title+' '+suffix;
      assert.notEqual(classifyX3Part(kind,desc)?.key,key);
      assert.equal(zk(kind,desc),null);
    }
  });
}
const productTitle='Frontal Tela Display Samsung A54 5G A546 com Aro Original Nacional';
const card=(path,title=productTitle)=>'<a href="'+path+'" title="'+title+'" class="produto-sobrepor"></a>';
test('reconhece os formatos de link da X3 sem aceitar anúncios de outros domínios',()=>{
  const items=parseX3Search(['/produto/frontal-nacional','/produto/frontal-nacional.html','/frontal-nacional',
    '/produto/frontal-nacional?var=2','https://outra.test/produto/item','/categoria/frontal.html'].map(p=>card(p)).join(''));
  assert.deepEqual(items.map(p=>new URL(p.url).pathname),['/produto/frontal-nacional','/produto/frontal-nacional.html','/frontal-nacional']);
});
test('consulta dirigida da X3 acha a Original Nacional fora dos primeiros resultados e revalida a ficha',async t=>{
  const origin='https://consulta-exemplo.test';
  const searches=[];
  t.mock.method(globalThis,'fetch',async input=>{
    const url=new URL(input);
    if(url.hostname==='script.google.com')return Response.json({ok:true,duracoes:{}});
    if(url.hostname!=='www.x3distribuidoraloja.com.br')return new Response('',{status:404});
    if(url.pathname==='/buscar'){
      const query=url.searchParams.get('q');searches.push(query);
      if(query.includes('original nacional'))return new Response(card('/produto/frontal-nacional')+card('/produto/titulo-divergente'));
      return new Response(Array.from({length:4},(_,i)=>card('/outra-'+i,productTitle.replace(' Nacional',''))).join(''));
    }
    const isNational=url.pathname==='/produto/frontal-nacional',bad=url.pathname==='/produto/titulo-divergente';
    const title=bad?productTitle+' Premium':isNational?productTitle:productTitle.replace(' Nacional','');
    return new Response('<h1>'+title+'</h1><meta itemprop="price" content="'+(bad?50:isNational?200:300)+'">'+
      '<meta itemprop="priceCurrency" content="BRL"><meta itemprop="availability" content="https://schema.org/InStock">'+
      '<meta itemprop="itemCondition" content="https://schema.org/NewCondition">');
  });
  const env={ASSETS:{fetch:async req=>new URL(req.url).pathname==='/rafcell-config.js'?
    new Response('{"agendaApi":"https://script.google.com/macros/s/test/exec"}'):Response.json({samsung:rows})}};
  const data=await (await handleScreenQuote(new Request(origin+'/api/screen-review',{method:'POST',headers:{Origin:origin},
    body:JSON.stringify({token:'local-fixture-test-only',brand:'samsung',model})}),env)).json();
  const x3=data.options.filter(o=>o.source==='X3 Distribuidora');
  assert.ok(searches.length<=8&&searches.some(q=>q.includes('original nacional')));
  assert.equal(x3.length,5);
  assert.ok(x3.some(o=>o.originalNational&&o.cost===200));
  assert.ok(x3.every(o=>o.cost>=200));
  const pub=await (await handleScreenQuote(new Request(origin+'/api/screen-quote?brand=samsung&model=Galaxy+A54+5G'),env)).json();
  assert.doesNotMatch(JSON.stringify(pub),/originalNational|X3 Distribuidora|Zakka Cell|Maxcell|cost|matches/);
});
