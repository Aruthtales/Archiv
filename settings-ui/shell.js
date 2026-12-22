"use strict";
const invoke=window.__TAURI__.core.invoke;
const tabs=document.getElementById("tabs"),cards=document.getElementById("cards");
let busy=false,activeId=null;
function el(tag,cls,text){const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;return e;}
function plusIcon(){const svg=document.createElementNS("http://www.w3.org/2000/svg","svg"),path=document.createElementNS("http://www.w3.org/2000/svg","path");svg.setAttribute("viewBox","0 0 24 24");svg.setAttribute("aria-hidden","true");path.setAttribute("d","M12 5v14 M5 12h14");svg.appendChild(path);return svg;}
function serviceName(a){return a.service==="telegram"?"Telegram":"WhatsApp";}
// Chrome-like tab strip: one tab per account, service colour dot, unread badge,
// and a "+" that opens Settings where accounts are added.
function drawTabs(list,current){
  tabs.replaceChildren();
  for(const a of Profiles.sorted(list)){
    const svc=serviceName(a),count=Profiles.badgeText(a.unread);
    const b=el("button","tab");b.type="button";b.dataset.id=a.id;b.setAttribute("role","tab");
    b.setAttribute("aria-selected",String(a.id===current));
    b.title=svc+" · "+a.name+(count?" · "+a.unread+" "+t("conversas não lidas"):"");
    b.setAttribute("aria-label",t("Abrir {0}",[a.name])+(count?" · "+a.unread+" "+t("conversas não lidas"):""));
    const dot=el("span","svc"+(a.service==="telegram"?" telegram":""));dot.setAttribute("aria-hidden","true");
    b.append(dot,el("span","tab-name",a.name));
    if(count){const badge=el("span","tab-badge",count);badge.setAttribute("aria-hidden","true");b.appendChild(badge);}
    b.onclick=()=>invoke("open_account",{id:a.id}).catch(()=>refresh());
    tabs.appendChild(b);
  }
  const add=el("button","tab-add");add.type="button";add.title=t("Adicionar conta");add.setAttribute("aria-label",t("Adicionar conta"));
  add.appendChild(plusIcon());add.onclick=()=>invoke("open_app_panel");tabs.appendChild(add);
}
// One card per account (photo or initial, name, unread badge) plus an "add" card
// that opens Settings, where accounts are created. The grid wraps.
function drawCards(list,current){
  cards.replaceChildren();
  const multi=list.some(a=>a.service!==list[0]?.service);
  for(const a of Profiles.sorted(list)){
    const li=el("li"),b=el("button","card");b.type="button";b.dataset.id=a.id;
    if(a.id===current)b.setAttribute("aria-current","true");
    const avatar=el("span","avatar");
    if(a.photo){const img=el("img");img.src=a.photo;img.alt="";avatar.appendChild(img);}else avatar.textContent=Profiles.initial(a.name);
    b.append(avatar,el("span","card-name",a.name));
    const svc=serviceName(a);
    if(a.name!==svc&&(a.service==="telegram"||multi))b.appendChild(el("span","card-sub",svc));
    if(a.is_default)b.appendChild(el("span","card-sub","Conta inicial"));
    const count=Profiles.badgeText(a.unread);
    if(count){const badge=el("span","count",count);badge.setAttribute("aria-hidden","true");b.appendChild(badge);}
    b.setAttribute("aria-label",a.name+(count?" · "+a.unread+" "+t("conversas não lidas"):""));
    b.onclick=()=>invoke("open_account",{id:a.id}).catch(()=>refresh());
    li.appendChild(b);cards.appendChild(li);
  }
  const li=el("li"),add=el("button","card add");add.type="button";
  const avatar=el("span","avatar");avatar.appendChild(plusIcon());
  add.append(avatar,el("span","card-name","Adicionar conta"));
  add.onclick=()=>invoke("open_app_panel");
  li.appendChild(add);cards.appendChild(li);
}
window.refresh=async(currentId)=>{
  if(currentId!==undefined)activeId=currentId;
  if(busy)return;busy=true;
  try{
    const list=await invoke("list_accounts");
    const chosen=activeId||list.find(a=>a.is_default)?.id;
    drawTabs(list,chosen);
    drawCards(list,activeId);
  }catch{}finally{busy=false;}
};
document.getElementById("settings").onclick=()=>invoke("open_app_panel");
document.getElementById("logo").onclick=()=>{
  const first=tabs.querySelector(".tab");
  if(first)first.focus();
};
document.addEventListener("keydown",e=>{
  if(e.defaultPrevented||e.altKey||!(e.ctrlKey||e.metaKey))return;
  const key=String(e.key||"");
  if(/^[1-9]$/.test(key)){e.preventDefault();invoke("switch_tab",{index:Number(key)-1});}
  else if(key==="Tab"){e.preventDefault();invoke("switch_tab",{delta:e.shiftKey?-1:1});}
});
refresh();
