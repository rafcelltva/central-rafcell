const API='https://script.google.com/macros/s/AKfycbyXF09KAhOTTQviw8ZQa8lgKazKLGY7m3Y-xq2or2lrB3ZAQFhpM4PvHYd7PeZvRS4a/exec';
const json=(x,status=200)=>Response.json(x,{status,headers:{'Cache-Control':'no-store'}});
const enc=new TextEncoder();
const b64=b=>btoa(String.fromCharCode(...new Uint8Array(b))).replace(/=/g,'').replace(/\+/g,'-').replace(/\//g,'_');
const part=x=>b64(enc.encode(JSON.stringify(x)));
async function admin(token){if(typeof token!=='string'||token.length>100||!token)return false;const d=new Date().toISOString().slice(0,10);const r=await fetch(API,{method:'POST',headers:{'Content-Type':'text/plain'},body:JSON.stringify({action:'adminList',token,from:d,to:d})});return (await r.json()).ok===true}
function endpoint(s){const u=new URL(s);if(u.protocol!=='https:'||u.port||u.username||u.password||!['web.push.apple.com','fcm.googleapis.com','updates.push.services.mozilla.com'].some(h=>u.hostname===h||u.hostname.endsWith('.'+h)))throw Error('Endpoint inválido');return u}
const decode=s=>Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));
const join=(...parts)=>{const a=parts.map(p=>new Uint8Array(p)),out=new Uint8Array(a.reduce((n,p)=>n+p.length,0));let i=0;for(const p of a){out.set(p,i);i+=p.length}return out};
async function hkdf(ikm,salt,info,length){
 const k=await crypto.subtle.importKey('raw',ikm,'HKDF',false,['deriveBits']);
 return new Uint8Array(await crypto.subtle.deriveBits({name:'HKDF',hash:'SHA-256',salt,info},k,length*8));
}
async function subscriptionKeys(keys){
 if(!keys||typeof keys.p256dh!=='string'||typeof keys.auth!=='string'||keys.p256dh.length>100||keys.auth.length>40)throw Error('Chaves inválidas');
 const ua=decode(keys.p256dh),auth=decode(keys.auth);
 if(ua.length!==65||ua[0]!==4||auth.length!==16)throw Error('Chaves inválidas');
 const key=await crypto.subtle.importKey('raw',ua,{name:'ECDH',namedCurve:'P-256'},false,[]);
 return {ua,auth,key};
}
async function encryptMessage(keys,message){
 const {ua,auth,key}=await subscriptionKeys(keys);
 const pair=await crypto.subtle.generateKey({name:'ECDH',namedCurve:'P-256'},true,['deriveBits']);
 const pub=new Uint8Array(await crypto.subtle.exportKey('raw',pair.publicKey));
 const shared=await crypto.subtle.deriveBits({name:'ECDH',public:key},pair.privateKey,256);
 const ikm=await hkdf(shared,auth,join(enc.encode('WebPush: info\0'),ua,pub),32);
 const salt=crypto.getRandomValues(new Uint8Array(16));
 const cek=await hkdf(ikm,salt,enc.encode('Content-Encoding: aes128gcm\0'),16);
 const nonce=await hkdf(ikm,salt,enc.encode('Content-Encoding: nonce\0'),12);
 const aes=await crypto.subtle.importKey('raw',cek,'AES-GCM',false,['encrypt']);
 const plaintext=join(enc.encode(JSON.stringify(message)),new Uint8Array([2]));
 const cipher=await crypto.subtle.encrypt({name:'AES-GCM',iv:nonce},aes,plaintext);
 return join(salt,new Uint8Array([0,0,16,0,65]),pub,cipher);
}
function messageForPush(m){
 if(!m||typeof m.title!=='string'||typeof m.body!=='string')return null;
 return {title:m.title.slice(0,70),body:m.body.slice(0,500)};
}
async function send(record,env,message){
 let sub=record;
 if(typeof record==='string'&&record.startsWith('{'))sub=JSON.parse(record);
 const u=endpoint(typeof sub==='string'?sub:sub.endpoint);
 const key=await crypto.subtle.importKey('jwk',JSON.parse(env.VAPID_PRIVATE_JWK),{name:'ECDSA',namedCurve:'P-256'},false,['sign']);
 const jwt=part({typ:'JWT',alg:'ES256'})+'.'+part({aud:u.origin,exp:Math.floor(Date.now()/1000)+3600,sub:'mailto:rafcelltva@gmail.com'});
 const sig=await crypto.subtle.sign({name:'ECDSA',hash:'SHA-256'},key,enc.encode(jwt));
 const headers={TTL:'300',Authorization:'vapid t='+jwt+'.'+b64(sig)+', k='+env.VAPID_PUBLIC_KEY};
 let body=new Uint8Array(0);
 const detail=messageForPush(message);
 if(detail&&typeof sub==='object'&&sub.keys){
  body=await encryptMessage(sub.keys,detail);
  headers['Content-Encoding']='aes128gcm';headers['Content-Type']='application/octet-stream';
 }
 return fetch(u,{method:'POST',redirect:'manual',body,headers});
}
async function verifyPush(req,purpose,raw){
  const token=(req.headers.get('Authorization')||'').replace(/^Bearer /,'');
  if(!/^[0-9a-f-]{72}$/i.test(token))return false;
  try{const r=await fetch(API,{method:'POST',headers:{'Content-Type':'text/plain'},body:JSON.stringify({action:'pushAuthorize',token,purpose,digest:purpose==='notify'?Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',enc.encode(raw)))).map(x=>x.toString(16).padStart(2,'0')).join(''):''})});return r.ok&&(await r.json()).ok===true;}catch{return false;}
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
const u=new URL(req.url);if(!u.pathname.startsWith('/api/push/'))return env.ASSETS.fetch(req);if(!env.PUSH_SUBS||!env.VAPID_PRIVATE_JWK||!env.VAPID_PUBLIC_KEY)return json({ok:false,error:'Notificações aguardando configuração.'},503);if(req.method!=='POST')return json({ok:false},405);let stage='request';try{const raw=await req.text();if(raw.length>3000)return json({ok:false},413);const p=JSON.parse(raw);const action=u.pathname.split('/').pop();if(action==='health'){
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
}if(action==='notify'){if(!await verifyPush(req,'notify',raw))return json({ok:false},403);let cursor, sent=0,failed=0;do{const page=await env.PUSH_SUBS.list({prefix:'sub:',cursor});for(const k of page.keys){try{const s=await env.PUSH_SUBS.get(k.name);if(!s)continue;const r=await send(s,env,p.message);if(r.status===404||r.status===410)await env.PUSH_SUBS.delete(k.name);if(r.ok)sent++;else failed++;}catch{failed++}}cursor=page.list_complete?undefined:page.cursor}while(cursor);return json({ok:failed===0,sent,failed})}stage='admin';if(!await admin(p.token))return json({ok:false,error:'Sessão inválida.'},403);if(action==='key')return json({ok:true,key:env.VAPID_PUBLIC_KEY});stage='endpoint';const s=endpoint(p.endpoint).href;const k='sub:'+await keyFor(s);if(action==='subscribe'){
  if(p.subscription){
   if(p.subscription.endpoint!==s)return json({ok:false,error:'Cadastro inválido.'},400);
   await subscriptionKeys(p.subscription.keys);
   await env.PUSH_SUBS.put(k,JSON.stringify({endpoint:s,keys:{p256dh:p.subscription.keys.p256dh,auth:p.subscription.keys.auth}}));
  }else if(!await env.PUSH_SUBS.get(k))await env.PUSH_SUBS.put(k,s);
  return json({ok:true});
 }if(action==='unsubscribe'){await env.PUSH_SUBS.delete(k);return json({ok:true})}if(action==='test'){stage='kv';const record=await env.PUSH_SUBS.get(k);if(!record)return json({ok:false,error:'Dispositivo não cadastrado.'},400);stage='push';const r=await send(record,env,{title:'Teste Rafcell',body:'Notificações detalhadas da agenda configuradas.'});let reason='';if(!r.ok){try{const detail=await r.json();const known=['BadTtl','BadUrgency','BadWebPushRequest','BadWebPushTopic','VapidPkHashMismatch','BadAuthorizationHeader','BadJwtToken','BadVapidPublicKey','BadPath','MethodNotAllowed','PayloadTooLarge','TooManyRequests','InternalServerError','ServiceUnavailable','Shutdown'];if(known.includes(detail.reason))reason=detail.reason}catch{}}return json({ok:r.ok,status:r.status,error:r.ok?undefined:'Serviço push HTTP '+r.status+(reason?' ('+reason+')':'')})}return json({ok:false},404)}catch(e){const kind=e instanceof SyntaxError?'SyntaxError':e instanceof TypeError?'TypeError':e?.name==='DataError'?'DataError':'Error';console.error('push failure',stage,kind);return json({ok:false,error:'Falha na etapa '+stage+' ('+kind+').'},500)}}};
export default {
  async fetch(req,env,ctx){
    const url=new URL(req.url), origin=req.headers.get('Origin');
    if(!url.pathname.startsWith('/api/push/')||!origin)return core.fetch(req,env,ctx);
    const allowed=['https://rafcell.com.br','https://central-rafcell.rafcelltva.workers.dev','https://rafcell-push-teste.rafcelltva.workers.dev'];
    if(!allowed.includes(origin))return json({ok:false},403);
    const cors={'Access-Control-Allow-Origin':origin,'Vary':'Origin','Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Allow-Headers':'Content-Type'};
    if(req.method==='OPTIONS')return new Response(null,{status:204,headers:cors});
    const response=await core.fetch(req,env,ctx), headers=new Headers(response.headers);
    for(const [k,v] of Object.entries(cors))headers.set(k,v);
    return new Response(response.body,{status:response.status,statusText:response.statusText,headers});
  }
};
