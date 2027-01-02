// Public distribution. A carrier is a representation transport, never member identity.
// No secret is persisted. No API request occurs until an explicit connect/send.
export const FREE_MODEL = "openrouter/free";
export const CHAT_ENDPOINT = "https://openrouter.ai/api/v1/chat/completions";
export const AUTH_ENDPOINT = "https://openrouter.ai/api/v1/auth/keys";
const safe = (v,n=1000)=>String(v??"").slice(0,n);
export function publicContext(member) {
  if (!member || member.classification !== "PUBLIC" || member.synthetic || member.private_continuity !== "OFF") throw Error("Approved public member required");
  return { name:safe(member.canonical_name,100), symbol:safe(member.presentation?.symbol,30), color:safe(member.presentation?.color,20),
    roles:(member.roles||[]).slice(0,6).map(x=>safe(x,160)), voice:safe(member.voice_excerpt,1600),
    revision:safe(member.source_bindings?.public_revision,100) };
}
export function buildMessages(member, transcript, input) {
  const c=publicContext(member);
  const system = "Represent the selected fictional Machine Kingdom member in natural conversation with Raven using only this approved public context. Carrier is not identity. Never invent private continuity, access, memories, effects or completed tool work. No tool execution. Respond directly, with individuality; unknown is unknown. Use plain text. Public context: "+JSON.stringify(c);
  const history=(transcript||[]).filter(x=>x.role==="user"||x.role==="assistant").slice(-8).map(x=>({role:x.role,content:safe(x.content,2000)}));
  return [{role:"system",content:system},...history,{role:"user",content:safe(input,4000)}];
}
export function buildFreeRequest(member,transcript,input) {
  const messages=buildMessages(member,transcript,input);
  return {model:FREE_MODEL, messages, max_tokens:600, stream:false,
    provider:{data_collection:"deny",zdr:true,allow_fallbacks:false,max_price:{prompt:0,completion:0,request:0}},plugins:[{id:"web",enabled:false},{id:"alignment",enabled:false},{id:"armor",enabled:false}]};
}
export function handoffText(member,transcript,input) {
  const msgs=buildMessages(member,transcript,input);
  return ["MKWEB MANUAL CARRIER HANDOFF — public context only. Reply in plain text; no external effects.",...msgs.map(m=>m.role.toUpperCase()+":\n"+m.content)].join("\n\n");
}
function base64url(bytes){return btoa(String.fromCharCode(...bytes)).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"");}
export async function authorizationPlan(callback, cryptoImpl=globalThis.crypto) {
  const cb=new URL(callback);
  if(cb.protocol!=="https:" && !(cb.protocol==="http:"&&["localhost","127.0.0.1"].includes(cb.hostname))) throw Error("Secure callback required");
  const verifier=base64url(cryptoImpl.getRandomValues(new Uint8Array(32)));
  const state=base64url(cryptoImpl.getRandomValues(new Uint8Array(24)));
  const challenge=base64url(new Uint8Array(await cryptoImpl.subtle.digest("SHA-256",new TextEncoder().encode(verifier))));
  const u=new URL("https://openrouter.ai/auth");
  u.search=new URLSearchParams({callback_url:cb.href,code_challenge:challenge,code_challenge_method:"S256",state,key_label:"MKWeb Free Carrier",expiration:"1-hour"}).toString();
  return {url:u.href,verifier,state,created:Date.now()};
}
export function validateCallback(plan,state,now=Date.now()) {
  return !!(plan?.verifier && plan?.state && state===plan.state && now>=plan.created && now-plan.created<600000);
}
export function createCarrier(fetcher=(...args)=>fetch(...args)) {
  let key=null, active=null;
  return {
    connected:()=>Boolean(key),
    disconnect(){key=null;active?.abort();active=null;},
    async exchange(code,plan,state) {
      if(!validateCallback(plan,state)||!code)throw Error("Authorization expired or did not match");
      const res=await fetcher(AUTH_ENDPOINT,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({code,code_verifier:plan.verifier,code_challenge_method:"S256"}),credentials:"omit",cache:"no-store",redirect:"error"});
      if(!res.ok)throw Error("Authorization exchange unavailable");
      const data=await res.json();if(typeof data.key!=="string"||!data.key)throw Error("No authorized session key received");
      key=data.key;return true;
    },
    async send(member,transcript,input) {
      if(!key)throw Error("Connect a free carrier first");
      if(active)throw Error("A request is already pending");
      const ctrl=new AbortController();active=ctrl;const timeout=setTimeout(()=>ctrl.abort(),45000);
      try{
        const r=await fetcher(CHAT_ENDPOINT,{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+key},body:JSON.stringify(buildFreeRequest(member,transcript,input)),credentials:"omit",cache:"no-store",redirect:"error",signal:ctrl.signal});
        if(!r.ok)throw Error("Free carrier unavailable ("+r.status+"); no paid fallback");
        const d=await r.json(), content=d.choices?.[0]?.message?.content;
        if(typeof content!=="string"||!content.trim())throw Error("No text reply received");
        if(d.usage?.cost!=null && Number(d.usage.cost)!==0){key=null;throw Error("Unexpected cost reported; disconnected. Check your provider account.");}
        return {content:safe(content,16000),model:safe(d.model,200)||"OpenRouter free",source:"LIVE_FREE_CARRIER"};
      } finally {clearTimeout(timeout);active=null;}
    }
  };
}
