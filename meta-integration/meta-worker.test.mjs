import test from "node:test";
import assert from "node:assert/strict";
import {handleMeta} from "./meta-worker.js";
function fixture() {
  const state=new Map();
  return {META_STATE:{get:async k=>state.get(k)??null,put:async(k,v)=>state.set(k,v)},
    META_APP_ID:"123",META_APP_SECRET:"test-secret",META_REDIRECT_URI:"https://rafcell.com.br/api/meta/callback",
    META_ALLOWED_USER_ID:"456",META_ALLOWED_USERNAME:"rafcellcelulares",META_VAULT_KEY:"v".repeat(32),META_CONTROL_KEY:"c".repeat(32),
    META_GRAPH_VERSION:"v27.0",META_MEDIA_ORIGINS:"https://rafcell.com.br",META_PUBLISH_ENABLED:"true"};
}
const req=(path, opts={})=>new Request("https://rafcell.com.br/api/meta/"+path,opts);
const auth={authorization:"Bearer "+"c".repeat(32)};
test("disabled without configuration and rejects foreign origin",async()=>{
  assert.equal((await handleMeta(req("connect"),{})).status,503);
  assert.equal((await handleMeta(new Request("https://evil.example/api/meta/connect"),fixture())).status,400);
});
test("OAuth redirect has state and minimum scopes; invalid callback rejected",async()=>{
  const e=fixture(), res=await handleMeta(req("connect"),e);
  assert.equal(res.status,302);
  const u=new URL(res.headers.get("location"));
  assert.equal(u.hostname,"www.instagram.com");
  assert.equal(u.searchParams.get("scope"),"instagram_business_basic,instagram_business_content_publish");
  assert.match(res.headers.get("set-cookie"),/HttpOnly/);
  assert.equal((await handleMeta(req("callback?code=bad&state=wrong"),e)).status,400);
  assert.equal((await handleMeta(req("status"),e)).status,401);
  assert.equal((await handleMeta(req("status",{headers:auth}),e)).status,409);
});
test("callback validates identity and stores encrypted token; publish and finish",async()=>{
  const e=fixture(), previous=globalThis.fetch, calls=[];
  globalThis.fetch=async (url,opts={})=>{
    const u=new URL(url); calls.push(u.pathname);
    let body;
    if(u.hostname==="api.instagram.com") body={data:[{access_token:"short",user_id:"456",permissions:"instagram_business_basic,instagram_business_content_publish"}]};
    else if(u.pathname==="/access_token") body={access_token:"long-secret-token",expires_in:5184000};
    else if(u.pathname.endsWith("/me")) body={data:[{user_id:"456",username:"rafcellcelulares"}]};
    else if(u.pathname.endsWith("/media")) body={id:"789"};
    else if(u.pathname.endsWith("/789")) body={status_code:"FINISHED"};
    else if(u.pathname.endsWith("/media_publish")) body={id:"101"};
    else throw Error("unexpected");
    return Response.json(body);
  };
  try {
    const start=await handleMeta(req("connect"),e), state=new URL(start.headers.get("location")).searchParams.get("state");
    const cb=await handleMeta(req("callback?code=ok&state="+state,{headers:{cookie:"__Host-meta_state="+state}}),e);
    assert.equal(cb.status,303);
    assert.ok(!(await e.META_STATE.get("instagram-token")).includes("long-secret-token"));
    assert.equal((await handleMeta(req("status",{headers:auth}),e)).status,200);
    const post=(path,data)=>handleMeta(req(path,{method:"POST",headers:auth,body:JSON.stringify(data)}),e);
    assert.equal((await post("publish",{key:"test_key_01",type:"REELS",format:"video",url:"https://evil.example/x.mp4"})).status,400);
    assert.equal((await post("publish",{key:"test_key_01",type:"REELS",format:"video",url:"https://rafcell.com.br/test.mp4",caption:"Teste"})).status,200);
    assert.equal((await post("publish",{key:"test_key_01",type:"REELS",format:"video",url:"https://rafcell.com.br/test.mp4"})).status,409);
    assert.equal((await (await post("finish",{key:"test_key_01"})).json()).state,"published");
    assert.equal((await (await post("finish",{key:"test_key_01"})).json()).state,"published");
    assert.equal(calls.filter(p=>p.endsWith("/media_publish")).length,1);
  } finally {globalThis.fetch=previous;}
});
