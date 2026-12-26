// Instagram Login integration for a single, explicitly configured business account.
const enc = new TextEncoder();
const dec = new TextDecoder();
const fail = (status, message) => new Response(JSON.stringify({error: message}), {
  status, headers: {"content-type":"application/json", "cache-control":"no-store", "referrer-policy":"no-referrer"}
});
const json = data => new Response(JSON.stringify(data), {
  headers: {"content-type":"application/json", "cache-control":"no-store", "referrer-policy":"no-referrer"}
});
const b64 = bytes => btoa(Array.from(bytes, x => String.fromCharCode(x)).join(""));
const unb64 = s => Uint8Array.from(atob(s), x => x.charCodeAt(0));
const random = () => b64(crypto.getRandomValues(new Uint8Array(32))).replace(/[/+=]/g, "_");
async function equal(a, b) {
  if (typeof a !== "string" || typeof b !== "string" || !a || !b) return false;
  const [x,y] = await Promise.all([a,b].map(v=>crypto.subtle.digest("SHA-256",enc.encode(v))));
  const u=new Uint8Array(x), v=new Uint8Array(y);
  let d=0; for(let i=0;i<u.length;i++) d |= u[i]^v[i]; return d===0;
}
async function key(secret) {
  const hash = await crypto.subtle.digest("SHA-256", enc.encode(secret));
  return crypto.subtle.importKey("raw",hash,"AES-GCM",false,["encrypt","decrypt"]);
}
async function seal(value, secret) {
  const iv=crypto.getRandomValues(new Uint8Array(12));
  const bytes=await crypto.subtle.encrypt({name:"AES-GCM",iv},await key(secret),enc.encode(JSON.stringify(value)));
  return b64(iv)+"."+b64(new Uint8Array(bytes));
}
async function unseal(value, secret) {
  const [a,b]=value.split(".");
  return JSON.parse(dec.decode(await crypto.subtle.decrypt({name:"AES-GCM",iv:unb64(a)},await key(secret),unb64(b))));
}
function configured(e) {
  return !!(e.META_STATE && e.META_APP_ID && e.META_APP_SECRET &&
    e.META_REDIRECT_URI && e.META_ALLOWED_USERNAME && e.META_VAULT_KEY?.length >= 32 &&
    e.META_CONTROL_KEY?.length >= 32 && /^v\d+\.\d+$/.test(e.META_GRAPH_VERSION || ""));
}
function redirectUri(e) {
  const u=new URL(e.META_REDIRECT_URI);
  if(u.protocol!=="https:" || u.pathname!=="/api/meta/callback" || u.search || u.hash) throw Error("config");
  return u;
}
function cookie(request) {
  return (request.headers.get("cookie") || "").split(";").map(v=>v.trim()).find(v=>v.startsWith("__Host-meta_state="))?.slice(18) || "";
}
async function api(url, init={}) {
  const r=await fetch(url, {...init, redirect:"error"});
  const body=await r.json().catch(()=>null);
  if(!r.ok || !body || body.error || body.error_type || Number(body.code)>=400) throw Error("meta_api");
  return body;
}
function graph(e, path) { return "https://graph.instagram.com/"+e.META_GRAPH_VERSION+"/"+path; }
async function readToken(e) {
  const raw=await e.META_STATE.get("instagram-token");
  return raw ? unseal(raw,e.META_VAULT_KEY) : null;
}
async function saveToken(e, token) {
  await e.META_STATE.put("instagram-token",await seal(token,e.META_VAULT_KEY));
}
async function authorized(request,e) {
  const h=request.headers.get("authorization") || "";
  return equal(h.startsWith("Bearer ")?h.slice(7):"",e.META_CONTROL_KEY);
}
function mediaUrl(value,e) {
  try {
    const u=new URL(value);
    const allowed=(e.META_MEDIA_ORIGINS || "").split(",").map(s=>s.trim()).filter(Boolean);
    return u.protocol==="https:" && !u.username && !u.password && !u.hash && allowed.includes(u.origin) ? u.href : null;
  } catch { return null; }
}
export async function handleMeta(request,e) {
  try {
    if(!configured(e)) return fail(503,"Integração Meta ainda não configurada.");
    const u=new URL(request.url), callback=redirectUri(e);
    if(u.origin!==callback.origin) return fail(400,"Origem inválida.");
    if(u.pathname==="/api/meta/connect" && request.method==="GET") {
      const state=random(), dest=new URL("https://www.instagram.com/oauth/authorize");
      dest.search=new URLSearchParams({client_id:e.META_APP_ID,redirect_uri:callback.href,
        response_type:"code",scope:"instagram_business_basic,instagram_business_content_publish",state}).toString();
      return new Response(null,{status:302,headers:{location:dest.href,
        "set-cookie":"__Host-meta_state="+state+"; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=600",
        "cache-control":"no-store","referrer-policy":"no-referrer"}});
    }
    if(u.pathname==="/api/meta/callback" && request.method==="GET") {
      if(!await equal(u.searchParams.get("state"),cookie(request))) return fail(400,"Sessão de autorização inválida.");
      const code=u.searchParams.get("code");
      if(!code || u.searchParams.has("error")) return fail(400,"Autorização cancelada.");
      const form=new FormData();
      for(const [k,v] of Object.entries({client_id:e.META_APP_ID,client_secret:e.META_APP_SECRET,
        grant_type:"authorization_code",redirect_uri:callback.href,code})) form.append(k,v);
      const shortResponse=await api("https://api.instagram.com/oauth/access_token",{method:"POST",body:form});
      const short=shortResponse.data?.[0] || shortResponse;
      if(!short.access_token || !short.user_id) throw Error("token");
      if(short.permissions && !["instagram_business_basic","instagram_business_content_publish"].every(p=>String(short.permissions).includes(p))) return fail(403,"Permissões necessárias não concedidas.");
      const exchange=new URL("https://graph.instagram.com/access_token");
      exchange.search=new URLSearchParams({grant_type:"ig_exchange_token",client_secret:e.META_APP_SECRET,access_token:short.access_token}).toString();
      const long=await api(exchange);
      const identityResponse=await api(graph(e,"me?fields=user_id,username"),{headers:{authorization:"Bearer "+long.access_token}});
      const identity=identityResponse.data?.[0] || identityResponse;
      if(!identity.user_id || !long.access_token || !Number.isFinite(Number(long.expires_in)) || Number(long.expires_in)<=0) throw Error("identity");
      if(String(identity.username || "").toLowerCase()!==String(e.META_ALLOWED_USERNAME).toLowerCase() ||
        (e.META_ALLOWED_USER_ID && String(identity.user_id)!==String(e.META_ALLOWED_USER_ID))) return fail(403,"Conta Instagram não autorizada.");
      await saveToken(e,{access_token:long.access_token,username:identity.username,user_id:String(identity.user_id),
        expires_at:Date.now()+Number(long.expires_in)*1000,issued_at:Date.now()});
      return new Response(null,{status:303,headers:{location:callback.origin+"/api/meta/connected",
        "set-cookie":"__Host-meta_state=; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=0",
        "cache-control":"no-store","referrer-policy":"no-referrer"}});
    }
    if(u.pathname==="/api/meta/connected" && request.method==="GET")
      return new Response("Autorização recebida. Verifique o estado da integração no painel administrativo.",{
        headers:{"content-type":"text/plain; charset=utf-8","cache-control":"no-store","referrer-policy":"no-referrer"}});
    if(!await authorized(request,e)) return fail(401,"Acesso negado.");
    const token=await readToken(e);
    if(!token || String(token.username || "").toLowerCase()!==String(e.META_ALLOWED_USERNAME).toLowerCase() ||
      (e.META_ALLOWED_USER_ID && token.user_id!==String(e.META_ALLOWED_USER_ID))) return fail(409,"Instagram não conectado.");
    if(u.pathname==="/api/meta/status" && request.method==="GET") {
      const identityResponse=await api(graph(e,"me?fields=user_id,username"),{headers:{authorization:"Bearer "+token.access_token}});
      const identity=identityResponse.data?.[0] || identityResponse;
      return json({connected:true,username:identity.username,expires_at:token.expires_at});
    }
    if(u.pathname==="/api/meta/refresh" && request.method==="POST") {
      if(Date.now()-token.issued_at<86400000 || Date.now()>=token.expires_at) return fail(409,"Token ainda não renovável ou expirado.");
      const endpoint=new URL("https://graph.instagram.com/refresh_access_token");
      endpoint.search=new URLSearchParams({grant_type:"ig_refresh_token",access_token:token.access_token}).toString();
      const fresh=await api(endpoint);
      await saveToken(e,{...token,access_token:fresh.access_token,expires_at:Date.now()+Number(fresh.expires_in)*1000,issued_at:Date.now()});
      return json({refreshed:true});
    }
    if(u.pathname==="/api/meta/publish" && request.method==="POST") {
      if(e.META_PUBLISH_ENABLED!=="true") return fail(503,"Publicação desativada.");
      const size=Number(request.headers.get("content-length") || 0);
      if(size>12000) return fail(413,"Pedido muito grande.");
      const raw=await request.text(); if(raw.length>12000) return fail(413,"Pedido muito grande.");
      let p; try {p=JSON.parse(raw);} catch {return fail(400,"JSON inválido.");}
      if(!p || !["REELS","STORIES","IMAGE"].includes(p.type) || !/^[a-zA-Z0-9_-]{8,80}$/.test(p.key || ""))
        return fail(400,"Tipo ou identificador inválido.");
      const url=mediaUrl(p.url,e);
      if(!url || !["image","video"].includes(p.format) || (p.type==="REELS" && p.format!=="video") ||
        (p.type==="IMAGE" && p.format!=="image") || (p.caption && (typeof p.caption!=="string" || p.caption.length>2200)) ||
        (p.type==="STORIES" && p.caption)) return fail(400,"Mídia ou legenda inválida.");
      const jobKey="publish:"+p.key;
      if(await e.META_STATE.get(jobKey)) return fail(409,"Identificador já utilizado. Confira o estado antes de repetir.");
      // KV is eventually consistent. The caller must serialize requests and never retry an uncertain publish.
      await e.META_STATE.put(jobKey,JSON.stringify({state:"starting"}));
      const params=new URLSearchParams();
      params.set(p.format==="video"?"video_url":"image_url",url);
      if(p.type!=="IMAGE") params.set("media_type",p.type);
      if(p.type==="REELS") params.set("share_to_feed","true");
      if(p.caption && p.type!=="STORIES") params.set("caption",p.caption);
      const result=await api(graph(e,token.user_id+"/media"),{method:"POST",headers:{authorization:"Bearer "+token.access_token},body:params});
      await e.META_STATE.put(jobKey,JSON.stringify({state:"processing",container_id:result.id}));
      return json({state:"processing",key:p.key});
    }
    if(u.pathname==="/api/meta/finish" && request.method==="POST") {
      if(e.META_PUBLISH_ENABLED!=="true") return fail(503,"Publicação desativada.");
      const p=await request.json();
      if(!p || !/^[a-zA-Z0-9_-]{8,80}$/.test(p.key || "")) return fail(400,"Identificador inválido.");
      const jobKey="publish:"+p.key, raw=await e.META_STATE.get(jobKey);
      if(!raw) return fail(404,"Publicação não encontrada.");
      const job=JSON.parse(raw);
      if(job.state==="published") return json(job);
      if(job.state!=="processing" || !/^\d+$/.test(job.container_id || "")) return fail(409,"Estado incerto. Confira no Instagram.");
      const status=await api(graph(e,job.container_id+"?fields=status_code"),{headers:{authorization:"Bearer "+token.access_token}});
      if(status.status_code!=="FINISHED") return json({state:status.status_code || "UNKNOWN"});
      await e.META_STATE.put(jobKey,JSON.stringify({...job,state:"publishing"}));
      const result=await api(graph(e,token.user_id+"/media_publish"),{method:"POST",
        headers:{authorization:"Bearer "+token.access_token},body:new URLSearchParams({creation_id:job.container_id})});
      const done={state:"published",media_id:result.id};
      await e.META_STATE.put(jobKey,JSON.stringify(done)); return json(done);
    }
    return fail(404,"Rota não encontrada.");
  } catch { return fail(502,"Não foi possível concluir a operação Meta. Verifique a configuração e o estado antes de repetir."); }
}
