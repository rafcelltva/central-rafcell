import zakkaCatalog from '../zakka-catalog.json' with {type:'json'};
import test from 'node:test';
import assert from 'node:assert/strict';
import {handleScreenQuote,priceWithFreight,sharedRepairCatalog,suggestedPrice,mercadoPart,parseMercadoShipping,parseX3Product,parseX3Shipping} from '../screen-quote-worker.js';

const x3Rates=[
  {name:'Loggi',price:19.85,deliveryTime:'12',msgErro:null},
  {name:'J&T Standard',price:19.92,deliveryTime:'7',msgErro:null},
  {name:'Cotação inválida',price:0,deliveryTime:'0',erro:1}
];
const mercadoRates={destination:{zip_code:'14720-190'},options:[
  {name:'Retirada',cost:0,currency_id:'BRL'},
  {name:'Normal',cost:15,currency_id:'BRL',estimated_delivery_time:{date:'2026-12-31T15:00:00-03:00'}},
  {name:'Expresso',cost:19,currency_id:'BRL',estimated_delivery_time:{date:'2026-12-29T15:00:00-03:00'}}
]};
const listing={id:'MLB123456789',title:'Frontal Samsung Galaxy S20 FE 5G G781 OLED Super Premium Com Aro',condition:'new',
  price:200,currency_id:'BRL',available_quantity:3,permalink:'https://produto.mercadolivre.com.br/MLB-123456789-frontal'};
const x3Page='<h1>Frontal Samsung S20 FE 5G G781 OLED Original Com Aro</h1><meta itemprop="price" content="200">'+
  '<meta itemprop="priceCurrency" content="BRL"><meta itemprop="availability" content="http://schema.org/InStock">'+
  '<meta itemprop="itemCondition" content="http://schema.org/NewCondition"><meta itemprop="sku" content="05533">'+
  '<div class="acoes-produto disponivel SKU-05533" data-produto-id="251297984"></div>'+
  '<div class="acoes-produto disponivel SKU-09999" data-produto-id="251297999"></div>';
test('usa a variante correta da X3 e respeita o CEP e os prazos devolvidos pelas lojas',()=>{
  assert.equal(parseX3Product(x3Page).shippingProductId,'251297984');
  assert.equal(parseX3Product(x3Page.replace('SKU-09999','SKU-05533')).shippingProductId,undefined);
  assert.equal(parseX3Shipping(x3Rates).lowest.price,19.85);
  assert.equal(parseX3Shipping(x3Rates).fastest.days,7);
  assert.deepEqual(parseX3Shipping([...x3Rates,{name:'Expresso',price:24.90,deliveryTime:'8'}])
    .quickest.map(rate=>[rate.name,rate.days]),[['J&T Standard',7],['Expresso',8]]);
  assert.equal(parseMercadoShipping(mercadoRates).lowest.price,15);
  assert.equal(parseMercadoShipping(mercadoRates).fastest.date,'2026-12-29');
  assert.equal(parseMercadoShipping({...mercadoRates,destination:{zip_code:'14000000'}}).status,'unavailable');
});
test('Mercado Livre filtra usados, anúncios de outra versão e publicação indisponível',()=>{
  const result=item=>mercadoPart(item,'screen','samsung','Galaxy S20 FE 5G',['SM-G781B'],[]);
  assert.equal(result(listing).tier,'Super Premium');
  assert.equal(result({...listing,condition:'used'}),null);
  assert.equal(result({...listing,available_quantity:0}),null);
  assert.equal(result({...listing,title:'Frontal Samsung S20 FE 4G G780 OLED Premium'}),null);
});
test('painel compara originais com frete privado e mantém anúncios de mercado apenas como referência',async t=>{
  const calls=[];
  const snapshot=zakkaCatalog.products;
  t.after(()=>{zakkaCatalog.products=snapshot;});
  zakkaCatalog.products=[];
  let allowMarket=true,hasStock=true;
  t.mock.method(globalThis,'fetch',async input=>{
    const url=new URL(input);
    calls.push(url);
    if(url.hostname==='script.google.com')return Response.json({ok:true,duracoes:{'troca de tela':30}});
    if(!hasStock&&['consultaestoque.app.br','www.x3distribuidoraloja.com.br'].includes(url.hostname))return new Response('<table></table>');
    if(url.hostname==='consultaestoque.app.br')return new Response(
      '<table><tr><td>12345</td><td>FRONTAL SAMSUNG S20 FE 5G G781 OLED NACIONAL COM ARO</td><td>R$ 209,90</td><td>2</td></tr></table>');
    if(url.hostname==='www.x3distribuidoraloja.com.br') {
      if(url.pathname==='/buscar')return new Response('<a class="produto-sobrepor" href="/produto/teste.html" title="Frontal Samsung S20 FE 5G G781 OLED Original Com Aro"></a>');
      if(url.pathname==='/carrinho/frete')return Response.json(x3Rates);
      return new Response(x3Page);
    }
    if(url.hostname==='api.mercadolibre.com') {
      if(!allowMarket)return new Response('',{status:403});
      return url.pathname.endsWith('/shipping_options')?Response.json(mercadoRates):Response.json({results:[listing]});
    }
    return new Response('',{status:404});
  });
  const env={MELI_ACCESS_TOKEN:'fixture-token',ASSETS:{fetch:async req=>new URL(req.url).pathname==='/rafcell-config.js'
    ?new Response('{"agendaApi":"https://script.google.com/macros/s/test/exec"}')
    :Response.json({samsung:[['Galaxy S20 FE 5G',['SM-G781B']]]})}};
  const request=(origin='https://rafcell.com.br')=>new Request(origin+'/api/screen-review',{method:'POST',headers:{Origin:origin},
    body:JSON.stringify({token:'local-test-token-123',brand:'Samsung',model:'Galaxy S20 FE 5G'})});
  const result=await (await handleScreenQuote(request(),env)).json();
  assert.equal(result.mercadoLivre.state,'not-needed');
  assert.equal(result.options.find(o=>o.source==='Maxcell').shipping.lowest.price,20);
  const x3=result.options.find(o=>o.source==='X3 Distribuidora');
  assert.deepEqual(x3.shipping,{status:'fixed',lowest:{price:60}});
  assert.equal(x3.deliveredCost,260);
  assert.equal(x3.price,suggestedPrice(200)+60);
  const max=result.options.find(o=>o.source==='Maxcell');
  assert.equal(max.deliveredCost,229.90);
  assert.equal(max.price,suggestedPrice(209.90));
  assert.equal(result.options[result.screenGroups[0].variants[0].index].source,'Maxcell');
  assert(!result.options.some(o=>o.source==='Mercado Livre'));
  assert.ok(result.options.every(o=>!('shippingProductId' in o)));
  assert.ok(!calls.some(u=>u.pathname==='/carrinho/frete'));
  hasStock=false;
  const noStock=await (await handleScreenQuote(request('https://sem-estoque.test'),env)).json();
  assert.equal(noStock.mercadoLivre.state,'matched');
  assert.equal(noStock.mercadoLivre.references[0].cost,200);
  assert.ok(!noStock.options.some(o=>o.source==='Mercado Livre'));
  assert.ok(!calls.some(u=>u.pathname.endsWith('/shipping_options')));
  allowMarket=false;
  const fallback=await (await handleScreenQuote(request('https://sem-acesso.test'),env)).json();
  assert.equal(fallback.mercadoLivre.state,'authorization-required');
  assert.match(fallback.mercadoLivre.searches[0].url,/^https:\/\/lista\.mercadolivre\.com\.br\//);
  const pub=await (await handleScreenQuote(new Request('https://rafcell.com.br/api/screen-quote?brand=Samsung&model=Galaxy+S20+FE+5G'),env)).json();
  assert.equal(pub.mercadoLivre,undefined);
  assert.equal(pub.options[0].price,max.price);
  assert.doesNotMatch(JSON.stringify(pub),/shipping|deliveredCost|source|freight|marketReferences|Maxcell|X3|Zakka/i);
});

test('o frete soma uma vez ao serviço e preserva a cotação da internet e o custo bruto',async()=>{
  for(const source of ['Zakka Cell','X3 Distribuidora']) {
    const item={source,cost:159.90,price:500,reference:510};
    const calculated=priceWithFreight(item);
    assert.deepEqual(calculated,{...item,price:560,deliveredCost:219.90});
    assert.deepEqual(priceWithFreight(calculated),calculated);
    assert.equal(item.price,500);
    const pending=priceWithFreight({...item,price:null,referencePrice:500,referenceRange:{min:400,max:500}});
    assert.equal(pending.price,null);
    assert.equal(pending.referencePrice,560);
    assert.deepEqual(pending.referenceRange,{min:460,max:560});
    assert.equal(priceWithFreight({...item,referenceOnly:true}).price,500);
    assert.equal(priceWithFreight({source,cost:null,price:null,startingPrice:150}).startingPrice,150);
    assert.equal(priceWithFreight({...item,source:'Maxcell'}).price,500);
    assert.equal(priceWithFreight({...item,source:'Mercado Livre'}).price,500);
    for(const kind of ['screen','battery','charge']) {
      let count=0;
      const read=()=>sharedRepairCatalog(kind,'samsung','A54',source,'https://frete.test',async()=>{
        count++;
        return {state:'ok',options:[item],marketReferences:[{price:530}]};
      });
      for(const data of await Promise.all([read(),read(),read()])) {
        assert.equal(data.options[0].price,560);
        assert.equal(data.marketReferences[0].price,530);
      }
      assert.equal(count,1);
    }
  }
});
