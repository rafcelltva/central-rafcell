import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import '../apple-device-search.js';
import {handleScreenQuote, handleChargeQuote} from '../screen-quote-worker.js';

const catalog=JSON.parse(await readFile(new URL('../device-catalog.json',import.meta.url),'utf8'));
const search=globalThis.RafcellAppleSearch;
const env={ASSETS:{fetch:async()=>Response.json(catalog)}};

test('iPhone lists every catalog entry and distinguishes versions',()=>{
  assert.equal(search.search('iPhone',catalog.apple).length,catalog.apple.length);
  assert.deepEqual(search.search('iPhone 11 Pro',catalog.apple).map(d=>d.label).sort(),
    ['iPhone 11 Pro','iPhone 11 Pro Max'].sort());
  assert.equal(search.resolve('iPhone SE (2ª geração)',catalog.apple),'iPhone SE 2020');
  assert.equal(search.resolve('A2220',catalog.apple),'iPhone 11 Pro Max');
  assert.equal(search.search('Galaxy A15',catalog.apple),null);
});

test('every iPhone is accepted by search and by the three service routes',async t=>{
  t.mock.method(globalThis,'fetch',async()=>{throw Error('offline')});
  for(const [model] of catalog.apple) {
    const searchUrl=new URL('https://rafcell.com.br/api/device-search');
    searchUrl.search=new URLSearchParams({brand:'auto',q:model,kind:'any'});
    const devices=(await (await handleScreenQuote(new Request(searchUrl),env)).json()).devices;
    assert(devices.some(d=>d.label===model),model);
    for(const route of ['screen-quote','battery-quote','charge-quote']) {
      const url=new URL('https://rafcell.com.br/api/'+route);
      url.search=new URLSearchParams({brand:'Apple',model});
      const handler=route==='charge-quote'?handleChargeQuote:handleScreenQuote;
      const result=await (await handler(new Request(url),env)).json();
      assert.notEqual(result.state,'model-unverified',model+' '+route);
    }
  }
});
