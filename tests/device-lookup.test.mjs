import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {handleScreenQuote} from '../screen-quote-worker.js';
import '../apple-device-search.js';

const catalog=JSON.parse(await readFile(new URL('../device-catalog.json',import.meta.url),'utf8'));
const env={ASSETS:{fetch:async()=>Response.json(catalog)}};
async function search(q) {
  const u=new URL('https://rafcell.com.br/api/device-search');
  u.search=new URLSearchParams({brand:'auto',q});
  return (await handleScreenQuote(new Request(u),env)).json();
}
test('marca informada limita a busca e preserva as versões',async t=>{
  t.mock.method(globalThis,'fetch',async()=>new Response('<table></table>'));
  const samsung=(await search('Galaxy A16')).devices;
  assert(samsung.length>=2);
  assert(samsung.every(d=>d.brand==='Samsung'));
  assert(samsung.some(d=>d.label==='Galaxy A16 4G'));
  assert(samsung.some(d=>d.label==='Galaxy A16 5G'));
  const redmi=(await search('Redmi 15')).devices;
  assert(redmi.length>=2);
  assert(redmi.every(d=>d.brand==='Xiaomi / Redmi'&&/^Redmi /i.test(d.label)));
  const moto=(await search('Moto G15')).devices;
  assert(moto.every(d=>d.brand==='Motorola'));
  const code=(await search('SM-A176B')).devices;
  assert(code.some(d=>d.brand==='Samsung'&&/A17 5G/.test(d.label)));
});
test('busca peças por nome do fornecedor quando o catálogo não tem o modelo',async t=>{
  const html='<table><tr><td>12345</td><td>FRONTAL SAMSUNG A99 5G</td><td>R$ 80,00</td><td>2</td></tr></table>';
  t.mock.method(globalThis,'fetch',async()=>new Response(html));
  const devices=(await search('Galaxy A99')).devices;
  assert(devices.some(d=>d.brand==='Samsung'&&/A99 5G/.test(d.label)));
});
test('frontal que lista explicitamente ambas as redes permite estimativa com confirmação',async t=>{
  const html='<table><tr><td>12345</td><td>FRONTAL SAMSUNG A16 4G A16 5G OLED PREMIUM</td><td>R$ 80,00</td><td>2</td></tr></table>';
  t.mock.method(globalThis,'fetch',async url=>String(url).includes('consultaestoque.app.br')?
    new Response(html):new Response('',{status:404}));
  for(const version of ['4G','5G']){
    const u=new URL('https://rafcell.com.br/api/screen-quote');
    u.search=new URLSearchParams({brand:'samsung',model:'Galaxy A16 '+version});
    const data=await (await handleScreenQuote(new Request(u),env)).json();
    assert(data.options.some(o=>o.price>0&&o.shared));
  }
});
test('ordena gerações de iPhone por número',()=>{
  const found=globalThis.RafcellAppleSearch.search('iPhone',catalog.apple);
  assert(found.findIndex(d=>d.label==='iPhone 15')<found.findIndex(d=>d.label==='iPhone 8'));
});

test('X3 tenta anúncios posteriores quando os primeiros não têm estoque',async t=>{
  const titles=['Frontal Samsung A55 5G A556 Premium','Frontal Samsung A55 5G A556 Premium',
    'Frontal A55 5G A556 Premium'];
  const cards=titles.map((title,i)=>'<a class="produto-sobrepor" title="'+title+
    '" href="https://www.x3distribuidoraloja.com.br/produto-'+i+'"></a>').join('');
  t.mock.method(globalThis,'fetch',async input=>{
    const u=new URL(String(input));
    if(u.hostname==='consultaestoque.app.br')return new Response('',{status:503});
    if(u.hostname!=='www.x3distribuidoraloja.com.br')return new Response('',{status:404});
    if(u.pathname==='/buscar')return new Response(cards);
    const i=Number(u.pathname.split('-').at(-1));
    return new Response('<h1>'+titles[i]+'</h1><meta itemprop="price" content="100">'+
      '<meta itemprop="priceCurrency" content="BRL"><meta itemprop="availability" content="https://schema.org/'+
      (i===2?'InStock':'OutOfStock')+'"><meta itemprop="itemCondition" content="https://schema.org/NewCondition">');
  });
  const u=new URL('https://rafcell.com.br/api/screen-quote');
  u.search=new URLSearchParams({brand:'samsung',model:'Galaxy A55 5G'});
  const data=await (await handleScreenQuote(new Request(u),env)).json();
  assert(data.options.some(o=>o.price>0&&o.available));
});
