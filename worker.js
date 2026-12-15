const API='https://script.google.com/macros/s/AKfycbyXF09KAhOTTQviw8ZQa8lgKazKLGY7m3Y-xq2or2lrB3ZAQFhpM4PvHYd7PeZvRS4a/exec';
const json=(x,status=200)=>Response.json(x,{status,headers:{'Cache-Control':'no-store'}});
const enc=new TextEncoder();
const b64=b=>btoa(String.fromCharCode(...new Uint8Array(b))).replace(/=/g,'').replace(/\+/g,'-').replace(/\//g,'_');
const part=x=>b64(enc.encode(JSON.stringify(x)));
async function admin(token){if(typeof token!=='string'||token.length>100||!token)return false;const d=new Date().toISOString().slice(0,10);const r=await fetch(API,{method:'POST',headers:{'Content-Type':'text/plain'},body:JSON.stringify({action:'adminList',token,from:d,to:d})});return (await r.json()).ok===true}
function endpoint(s){const u=new URL(s);if(u.protocol!=='https:'||u.port||u.username||u.password||!['web.push.apple.com','fcm.googleapis.com','updates.push.services.mozilla.com'].some(h=>u.hostname===h||u.hostname.endsWith('.'+h)))throw Error('Endpoint inválido');return u}
async function send(s,env){const u=endpoint(s);const key=await crypto.subtle.importKey('jwk',JSON.parse(env.VAPID_PRIVATE_JWK),{name:'ECDSA',namedCurve:'P-256'},false,['sign']);const jwt=part({typ:'JWT',alg:'ES256'})+'.'+part({aud:u.origin,exp:Math.floor(Date.now()/1000)+3600,sub:'mailto:rafcelltva@gmail.com'});const sig=await crypto.subtle.sign({name:'ECDSA',hash:'SHA-256'},key,enc.encode(jwt));return fetch(u,{method:'POST',redirect:'manual',body:new Uint8Array(0),headers:{TTL:'300',Authorization:'vapid t='+jwt+'.'+b64(sig)+', k='+env.VAPID_PUBLIC_KEY}})}
async function verifyPush(req,purpose){
  const token=(req.headers.get('Authorization')||'').replace(/^Bearer /,'');
  if(!/^[0-9a-f-]{72}$/i.test(token))return false;
  try{const r=await fetch(API,{method:'POST',headers:{'Content-Type':'text/plain'},body:JSON.stringify({action:'pushAuthorize',token,purpose})});return r.ok&&(await r.json()).ok===true;}catch{return false;}
}
async function keyFor(s){return b64(await crypto.subtle.digest('SHA-256',enc.encode(s)))}
const core = {async fetch(req,env){
  // Derive the public VAPID key from the existing private JWK when no separate key is configured.
  if (!env.VAPID_PUBLIC_KEY && env.VAPID_PRIVATE_JWK) {
    try {
      const jwk = JSON.parse(env.VAPID_PRIVATE_JWK);
      if (jwk.kty === 'EC' && jwk.crv === 'P-256' && jwk.x && jwk.y) {
        const decode = v => atob(v.replace(/-/g,'+').replace(/_/g,'/'));
        const key = btoa(String.fromCharCode(4) + decode(jwk.x) + decode(jwk.y))
          .replace(/=/g,'').replace(/\+/g,'-').replace(/\//g,'_');
        env = Object.create(env, { VAPID_PUBLIC_KEY: { value: key } });
      }
    } catch {}
  }
const u=new URL(req.url);if(!u.pathname.startsWith('/api/push/'))return env.ASSETS.fetch(req);if(!env.PUSH_SUBS||!env.VAPID_PRIVATE_JWK||!env.VAPID_PUBLIC_KEY)return json({ok:false,error:'Notificações aguardando configuração.'},503);if(req.method!=='POST')return json({ok:false},405);let stage='request';try{const p=await req.json();const action=u.pathname.split('/').pop();if(action==='health'){
  if(!await verifyPush(req,'health'))return json({ok:false},403);
  try {
    const jwk=JSON.parse(env.VAPID_PRIVATE_JWK);
    await crypto.subtle.importKey('jwk',jwk,{name:'ECDSA',namedCurve:'P-256'},false,['sign']);
    const decode=v=>atob(v.replace(/-/g,'+').replace(/_/g,'/'));
    const expected=btoa(String.fromCharCode(4)+decode(jwk.x)+decode(jwk.y)).replace(/=/g,'').replace(/\+/g,'-').replace(/\//g,'_');
    if(expected!==env.VAPID_PUBLIC_KEY.replace(/=+$/,''))return json({ok:false,reason:'vapid_mismatch'},503);
    const page=await env.PUSH_SUBS.list({prefix:'sub:',limit:1});
    return json({ok:true,hasSubscribers:page.keys.length>0});
  }catch{return json({ok:false,reason:'configuration'},503)}
}if(action==='notify'){if(!await verifyPush(req,'notify'))return json({ok:false},403);let cursor, sent=0,failed=0;do{const page=await env.PUSH_SUBS.list({prefix:'sub:',cursor});for(const k of page.keys){try{const s=await env.PUSH_SUBS.get(k.name);if(!s)continue;const r=await send(s,env);if(r.status===404||r.status===410)await env.PUSH_SUBS.delete(k.name);if(r.ok)sent++;else failed++;}catch{failed++}}cursor=page.list_complete?undefined:page.cursor}while(cursor);return json({ok:failed===0,sent,failed})}stage='admin';if(!await admin(p.token))return json({ok:false,error:'Sessão inválida.'},403);if(action==='key')return json({ok:true,key:env.VAPID_PUBLIC_KEY});stage='endpoint';const s=endpoint(p.endpoint).href;const k='sub:'+await keyFor(s);if(action==='subscribe'){await env.PUSH_SUBS.put(k,s);return json({ok:true})}if(action==='unsubscribe'){await env.PUSH_SUBS.delete(k);return json({ok:true})}if(action==='test'){stage='kv';if(!await env.PUSH_SUBS.get(k))return json({ok:false,error:'Dispositivo não cadastrado.'},400);stage='push';const r=await send(s,env);let reason='';if(!r.ok){try{const detail=await r.json();const known=['BadTtl','BadUrgency','BadWebPushRequest','BadWebPushTopic','VapidPkHashMismatch','BadAuthorizationHeader','BadJwtToken','BadVapidPublicKey','BadPath','MethodNotAllowed','PayloadTooLarge','TooManyRequests','InternalServerError','ServiceUnavailable','Shutdown'];if(known.includes(detail.reason))reason=detail.reason}catch{}}return json({ok:r.ok,status:r.status,error:r.ok?undefined:'Serviço push HTTP '+r.status+(reason?' ('+reason+')':'')})}return json({ok:false},404)}catch(e){const kind=e instanceof SyntaxError?'SyntaxError':e instanceof TypeError?'TypeError':e?.name==='DataError'?'DataError':'Error';console.error('push failure',stage,kind);return json({ok:false,error:'Falha na etapa '+stage+' ('+kind+').'},500)}}};
export default {
  async fetch(req,env,ctx){
    const url=new URL(req.url), origin=req.headers.get('Origin');
    if(!url.pathname.startsWith('/api/push/')||!origin)return core.fetch(req,env,ctx);
    const allowed=['https://central-rafcell.rafcelltva.workers.dev','https://rafcell-push-teste.rafcelltva.workers.dev'];
    if(!allowed.includes(origin))return json({ok:false},403);
    const cors={'Access-Control-Allow-Origin':origin,'Vary':'Origin','Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Allow-Headers':'Content-Type'};
    if(req.method==='OPTIONS')return new Response(null,{status:204,headers:cors});
    const response=await core.fetch(req,env,ctx), headers=new Headers(response.headers);
    for(const [k,v] of Object.entries(cors))headers.set(k,v);
    return new Response(response.body,{status:response.status,statusText:response.statusText,headers});
  }
};
