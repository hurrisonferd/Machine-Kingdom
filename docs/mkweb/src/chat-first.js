import { approvedMembers, resolveMember } from "./core/members.js";
import { createCarrier, authorizationPlan, handoffText } from "./core/carrier-bridge.js";
const $=id=>document.getElementById(id);
const members=approvedMembers();
const preferred=["KYU","JOKER","PAIMON","LILITH","DIESEL","YORK","ATOM","MYSTRA"];
const ordered=[...preferred.map(id=>members.find(m=>m.member_id===id)).filter(Boolean),...members.filter(m=>!preferred.includes(m.member_id))];
const carrier=createCarrier(), conversations=new Map();
const pkceKey="mkweb:oauth:"+location.pathname;
const destinations=[["Chat","◫"],["Social","✦"],["Create","◇"],["Work","⚙"]];
let member=ordered[0],tab="Chat",query="",busy=false,notice="",draft="",pending=null,manualProvider="ChatGPT";
function node(tag,cls,text){const e=document.createElement(tag);if(cls)e.className=cls;if(text!=null)e.textContent=text;return e}
function btn(label,handler,cls=""){const e=node("button",cls,label);e.type="button";e.addEventListener("click",handler);return e}
function link(label,url){const a=node("a","action",label);a.href=url;a.target="_blank";a.rel="noopener noreferrer";return a}
function log(){if(!conversations.has(member.member_id))conversations.set(member.member_id,[]);return conversations.get(member.member_id)}
function mark(el,m=member){el.style.setProperty("--accent",m.presentation.color);return el}
function setNotice(s){notice=s;const n=$("notice");if(n)n.textContent=s;}
function select(m){if(busy)return;member=m;tab="Chat";draft="";pending=null;notice="";render();document.querySelector(".star[aria-pressed='true']")?.scrollIntoView({block:"nearest",inline:"center",behavior:"instant"});}
function renderRail(){
  const rail=$("rail"), previousScroll=rail.scrollLeft;rail.replaceChildren();
  const filtered=ordered.filter(m=>[m.canonical_name,...(m.aliases||[])].join(" ").toLowerCase().includes(query));
  $("rail-count").textContent=filtered.length+" / "+members.length;
  for(const m of filtered){const b=mark(btn("",()=>select(m),"star"),m);b.setAttribute("aria-pressed",String(m===member));b.setAttribute("aria-label",m.canonical_name);
    b.append(node("span","orb",m.presentation.symbol),node("span","star-name",m.canonical_name));rail.append(b);}
  rail.scrollLeft=previousScroll;
}
function renderNav(){
 const nav=$("destinations");nav.replaceChildren();
 for(const [label,icon]of destinations){const b=btn("",()=>{if(!busy){tab=label;render();}},"destination");b.setAttribute("aria-current",tab===label?"page":"false");b.append(node("span","dest-icon",icon),node("span",null,label));nav.append(b);}
}
function renderMessage(m){
 const e=node("article","bubble "+(m.role==="assistant"?"elf":"human"));mark(e);
 const label=node("div","bubble-label",m.role==="assistant"?member.presentation.symbol+" "+member.canonical_name:"RAVEN");
 e.append(label,node("div","bubble-text",m.content));
 if(m.role==="assistant")e.append(node("div","source",m.source==="LIVE_FREE_CARRIER"?"Live · "+m.model:"Pasted reply · "+m.model));
 return e;
}
function renderChat(){
 const root=mark(node("section","chat"));
 const top=mark(node("div","member-top"));top.append(node("span","member-emblem",member.presentation.symbol));const who=node("div","who");who.append(node("h2",null,member.canonical_name),node("p",null,member.council?.role||member.roles?.[0]||"Public MemberOS"));
 const mode=node("span","mode",carrier.connected()?"FREE ROUTE":"HANDOFF");top.append(who,mode);root.append(top);
 const history=node("div","conversation");history.id="chat-log";history.setAttribute("aria-live","polite");
 if(!log().length){const empty=node("div","empty");empty.append(node("span","empty-mark",member.presentation.symbol),node("h3",null,"Start a conversation"),node("p",null,carrier.connected()?"Messages go to your authorized free model.":"Connect a free model, or hand off to a carrier you already use."));history.append(empty);}
 for(const m of log())history.append(renderMessage(m));root.append(history);
 const tools=node("div","notice");tools.id="notice";tools.setAttribute("role","status");tools.textContent=notice;
 root.append(tools);
 const form=node("form","compose");const input=node("textarea","input");input.id="message";input.rows=2;input.maxLength=4000;input.placeholder="Message "+member.canonical_name+"…";input.value=draft;input.setAttribute("aria-label","Message");input.addEventListener("input",()=>draft=input.value);
 const send=node("button","send",busy?"Waiting…":carrier.connected()?"Send ↗":"Prepare handoff");send.type="submit";send.disabled=busy;
 form.append(input,send);form.addEventListener("submit",e=>{e.preventDefault();void submit(input.value);});input.addEventListener("keydown",e=>{if(e.key==="Enter"&&!e.shiftKey&&!e.isComposing){e.preventDefault();form.requestSubmit();}});root.append(form);
 if(pending){const box=node("div","handoff");box.append(node("p",null,"Handoff prepared for "+pending.member+". Copy the packet, then open your carrier. Paste its actual reply below."));
 const row=node("div","manual-actions");row.append(btn("Copy packet",()=>copy(pending.text),"primary"),link("ChatGPT","https://chatgpt.com/"),link("Claude","https://claude.ai/"),link("Gemini","https://gemini.google.com/"));box.append(row);const review=node("details","inspect");review.append(node("summary",null,"Review exact packet"));const packet=node("textarea","input");packet.value=pending.text;packet.readOnly=true;packet.rows=6;packet.setAttribute("aria-label","Prepared public-context packet");review.append(packet);box.append(review);
 const pick=node("select");pick.setAttribute("aria-label","Reply carrier");for(const p of ["ChatGPT","Claude","Gemini","Other carrier"]){const o=node("option",null,p);o.value=p;pick.append(o);}pick.value=manualProvider;pick.addEventListener("change",()=>manualProvider=pick.value);
 const reply=node("textarea","input");reply.placeholder="Paste the actual carrier reply";reply.maxLength=16000;reply.setAttribute("aria-label","Carrier reply");
 box.append(pick,reply,btn("Import reply",()=>{if(!reply.value.trim())return;log().push({role:"user",content:pending.input},{role:"assistant",content:reply.value.trim(),model:manualProvider,source:"MANUAL"});pending=null;draft="";notice="Reply imported, not independently verified.";render();},"primary"),btn("Cancel handoff",()=>{pending=null;render();},"quiet"));root.append(box);}
 const info=node("details","inspect");info.append(node("summary",null,"Inspect · session & sources"),node("p",null,"Public MemberOS only. Session conversation is temporary; copy it before leaving. No private archive or synced memory. No tool effects."),btn("Copy conversation",()=>copy(JSON.stringify({member:member.canonical_name,messages:log()},null,2))),btn("Open legacy authored demo",()=>location.href="./legacy.html"));root.append(info);
 $("main").replaceChildren(root);requestAnimationFrame(()=>{history.scrollTop=history.scrollHeight;});
}
async function copy(text){try{await navigator.clipboard.writeText(text);setNotice("Copied. Paste into your carrier or save locally.");}catch{const area=node("textarea","input");area.value=text;area.readOnly=true;area.setAttribute("aria-label","Copy this text");$("main").append(area);area.select();setNotice("Clipboard unavailable. Select and copy the text.");}}
async function submit(value){
 const message=value.trim();if(!message||busy)return;
 if(!carrier.connected()){pending={member:member.canonical_name,input:message,text:handoffText(member,log(),message)};notice="Nothing transmitted. Review the packet before sharing.";render();return;}
 // Sending is the explicit per-message opt-in. Only this public capsule, latest session turns and current text leave the device.
 const selected=member, history=log();busy=true;notice="Contacting authorized free carrier…";render();
 try{const result=await carrier.send(selected,history,message);history.push({role:"user",content:message},{role:"assistant",...result});draft="";notice="Live reply received.";}
 catch(e){notice=e?.name==="AbortError"?"Request cancelled or timed out. No fallback.":String(e.message||"Carrier unavailable; no fallback.");}
 finally{busy=false;render();}
}
function renderOther(){
 const page=node("section","workspace");page.append(node("h2",null,tab));
 if(tab==="Social"){page.append(node("p",null,"Choose any member in Nova Rail to open dialogue."));const grid=node("div","member-grid");for(const m of ordered){const b=mark(btn(m.presentation.symbol+" "+m.canonical_name,()=>select(m),"member-tile"),m);grid.append(b);}page.append(grid);}
 else {const items=tab==="Create"?["Explore an art direction","Develop a music brief","Brainstorm a new project"]:["Plan the next milestone","Review a technical decision","Prepare a handoff"];for(const text of items)page.append(btn(text,()=>{tab="Chat";draft=text+": ";render();$("message")?.focus();},"task"));page.append(link("Public Kingdom project registry","https://github.com/hurrisonferd/Machine-Kingdom/tree/main/Projects"));}
 $("main").replaceChildren(page);
}
function render(){mark(document.documentElement);$("connect").textContent=carrier.connected()?"Free carrier connected":"Connect carrier";renderNav();renderRail();if(tab==="Chat")renderChat();else renderOther();}
function showCarrier(){
 const c=$("carrier-content");c.replaceChildren(node("h2",null,"Carrier connection"),node("p",null,carrier.connected()?"Free route connected for this page session.":"No model connected. The existing ChatGPT, Claude and Gemini handoff needs no key."));
 c.append(node("p","privacy","OpenRouter sign-in enables only its free router, with zero price caps, no paid fallback and strict data-policy filtering. Requests send the selected public profile, up to eight recent session turns and your current message to OpenRouter and its selected model. Never include private information. Provider availability and privacy policies vary. Use only an unfunded account with no payment method, auto-recharge or paid account plugins: account settings may override request filters. This is not your ChatGPT subscription or chat history."));
 if(carrier.connected())c.append(btn("Disconnect",()=>{carrier.disconnect();$("carrier-dialog").close();setNotice("Disconnected. Revoke the temporary key in your OpenRouter account if desired.");render();},"primary"));
 else {
 const label=node("label","confirm");const check=node("input");check.type="checkbox";label.append(check,node("span",null,"I will use an unfunded account with paid plugins and billing disabled, and I consent to the described routing."));
 const authorize=btn("Authorize free carrier",async()=>{if(!check.checked)return;try{const callback=new URL("./",location.href).href;const plan=await authorizationPlan(callback);sessionStorage.setItem(pkceKey,JSON.stringify(plan));location.assign(plan.url);}catch(e){setNotice("Authorization unavailable. Use manual handoff.");$("carrier-dialog").close();}},"primary");authorize.disabled=true;check.addEventListener("change",()=>authorize.disabled=!check.checked);c.append(label,authorize);
 }
 c.append(link("OpenRouter account / revoke keys","https://openrouter.ai/settings/keys"));$("carrier-dialog").showModal();
}
$("connect").addEventListener("click",showCarrier);
$("rail-search-toggle").addEventListener("click",()=>{const x=$("rail-search");x.hidden=!x.hidden;if(!x.hidden)x.focus();else{x.value="";query="";renderRail();}});
$("rail-search").addEventListener("input",e=>{query=e.target.value.toLowerCase().trim();renderRail();});
let installPrompt=null;window.addEventListener("beforeinstallprompt",e=>{e.preventDefault();installPrompt=e;$("install").hidden=false;});
$("install").addEventListener("click",async()=>{const p=installPrompt;installPrompt=null;$("install").hidden=true;if(p)try{await p.prompt();}catch{}});
window.addEventListener("appinstalled",()=>{$("install").hidden=true;installPrompt=null;});
async function handleCallback(){
 const url=new URL(location.href),code=url.searchParams.get("code"),state=url.searchParams.get("state");
 if(!code)return;
 history.replaceState(null,"",url.pathname);
 let plan=null;try{plan=JSON.parse(sessionStorage.getItem(pkceKey)||"null");sessionStorage.removeItem(pkceKey);}catch{}
 try{await carrier.exchange(code,plan,state);notice="Free carrier authorized for this session. Send only what you intend to share.";}
 catch{notice="Authorization not completed; manual handoff remains available.";}
 render();
}
render();void handleCallback();
if("serviceWorker"in navigator)navigator.serviceWorker.register("./sw.js").catch(()=>{});
