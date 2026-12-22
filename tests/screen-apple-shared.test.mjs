import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {matchesModel,handleScreenQuote} from '../screen-quote-worker.js';

test('frontais iPhone compartilhadas reconhecem cada versão explícita',()=>{
  const description='FRONTAL IPHONE 12 12 PRO TROCA CI OLED PREMIUM';
  assert(matchesModel(description,'iPhone 12',[],true));
  assert(matchesModel(description,'iPhone 12 Pro',[],true));
  assert(!matchesModel(description,'iPhone 12 Pro Max',[],true));
  assert(!matchesModel(description,'iPhone 12 Mini',[],true));
  assert(!matchesModel('FRONTAL IPHONE 12 PRO MAX OLED','iPhone 12',[],true));
  assert(!matchesModel('FRONTAL IPHONE 12 PRO MAX OLED','iPhone 12 Pro',[],true));
  assert(matchesModel('FRONTAL IPHONE 11 / 11 PRO / 11 PRO MAX','iPhone 11 Pro Max',[],true));
  assert(matchesModel('FRONTAL IPHONE 13 PRO MAX OLED','iPhone 13 Pro Max',[],true));
  assert(matchesModel('FRONTAL IPHONE SE 2020','iPhone SE 2020',[],true));
  assert(matchesModel('FRONTAL IPHONE 8G 8G PLUS','iPhone 8 Plus',[],true));
});

test('cotação retorna frontal compartilhada do iPhone 12 e sinaliza confirmação',async t=>{
  const catalog=JSON.parse(await readFile(new URL('../device-catalog.json',import.meta.url),'utf8'));
  const html='<table><tr><td>40329</td><td>FRONTAL IPHONE 12 12 PRO TROCA CI OLED PREMIUM</td><td>R$ 259,90</td><td>5</td></tr></table>';
  t.mock.method(globalThis,'fetch',async url=>String(url).includes('consultaestoque.app.br')?new Response(html):new Response('',{status:404}));
  const env={ASSETS:{fetch:async()=>Response.json(catalog)}};
  const url=new URL('https://rafcell.com.br/api/screen-quote?brand=apple&model=iPhone%2012');
  const result=await (await handleScreenQuote(new Request(url),env)).json();
  assert.equal(result.state,'ok');
  assert.equal(result.options.length,1);
  assert(result.options[0].price>0&&result.options[0].shared);
});
