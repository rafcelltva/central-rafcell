import * as m from '../screen-quote-worker.js';
import assert from 'node:assert/strict';
const origin='https://rafcell.com.br';
const token='a'.repeat(64);
const config='const cfg={"agendaApi":"https://script.google.com/macros/s/test/exec"};';
const catalog={samsung:[['Galaxy A15 5G',['SM-A156M']]]};
const env={ASSETS:{fetch:async req=>new URL(req.url).pathname==='/rafcell-config.js'?new Response(config):Response.json(catalog)}};
const originalFetch=globalThis.fetch;
let authCalls=0;
globalThis.fetch=async (input,init)=>{
 const url=new URL(input instanceof Request?input.url:input);
 if(url.hostname==='script.google.com'){authCalls++;return Response.json({ok:JSON.parse(init.body).token===token,duracoes:{}});}
 if(url.hostname==='consultaestoque.app.br')return new Response('<table><tr><td>CC15</td><td>CONECTOR CARGA SAMSUNG A15 5G USB C</td><td>R$ 12,00</td><td>5</td></tr><tr><td>SP15</td><td>SUBPLACA CARGA SAMSUNG A15 5G USB C PARALELA</td><td>R$ 25,00</td><td>4</td></tr></table>');
 return new Response('',{status:404});
};
const request=(body,headers={Origin:origin})=>new Request(origin+'/api/charge-review',{method:'POST',headers:{'Content-Type':'application/json',...headers},body:JSON.stringify(body)});
try {
 let r=await m.handleChargeQuote(request({token,brand:'Samsung',model:'Galaxy A15 5G'},{Origin:'https://example.com'}),env,true);assert.equal(r.status,403);
 r=await m.handleChargeQuote(request({token:'bad',brand:'Samsung',model:'A15'}),env,true);assert.equal(r.status,401);
 r=await m.handleChargeQuote(request({token,brand:'Samsung',model:'Galaxy A15 5G'}),env,true);const data=await r.json();assert.equal(data.state,'ok');assert.equal(data.options[0].kind,'conector');assert.equal(data.options[0].price,150);assert.equal(data.options[0].cost,undefined);assert(data.options.some(o=>o.kind==='subplaca-paralela'));assert.equal(data.options.at(-1).kind,'subplaca-original');
 assert.equal(data.options[0].deliveredCost,undefined);
 assert.equal(data.options[0].shipping,undefined);
 assert.equal(data.connectorListings[0].cost,12);
 assert.equal(data.connectorListings[0].deliveredCost,32);
 assert.equal(data.connectorListings[0].shipping.lowest.price,20);
 r=await m.handleChargeQuote(new Request(origin+'/api/charge-quote?brand=Samsung&model=Galaxy%20A15%205G'),env);const pub=await r.json();assert.equal(pub.state,'ok');assert.equal(pub.connectorListings,undefined);assert(pub.options.every(o=>!('cost' in o)&&!('deliveredCost' in o)&&!('shipping' in o)&&!('code' in o)&&!('description' in o)));
 r=await m.handleChargeQuote(new Request(origin+'/api/charge-review'),env,true);assert.equal(r.status,405);
 console.log('PASS: origem, autenticação, consulta administrativa, subplaca e privacidade pública');
}finally{globalThis.fetch=originalFetch}
