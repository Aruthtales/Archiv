"use strict";
const invoke=window.__TAURI__.core.invoke;
const accountsEl=document.getElementById("accounts"),recentEl=document.getElementById("recent"),emptyEl=document.getElementById("empty");
function el(tag,cls,text){const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;return e;}
function dot(service){const d=el("span","svc"+(service==="telegram"?" telegram":""));d.setAttribute("aria-hidden","true");return d;}
function serviceName(service){return service==="telegram"?"Telegram":"WhatsApp";}
function badge(n){const count=Profiles.badgeText?Profiles.badgeText(n):(n>99?"99+":n>0?String(n):"");if(!count)return null;const b=el("span","badge",count);b.setAttribute("aria-hidden","true");return b;}
function formatTime(sec){try{return new Date(sec*1000).toLocaleTimeString([],{hour:"2-digit",minute:"2-digit"});}catch(e){return "";}}
function drawAccounts(list){
  accountsEl.replaceChildren();
  for(const a of list){
    const li=el("li"),b=el("button","row");b.type="button";
    b.append(dot(a.service),el("span","name",a.name));
    const count=badge(a.unread);if(count)b.appendChild(count);
    b.setAttribute("aria-label",t("Abrir {0}",[a.name]));
    b.onclick=()=>invoke("open_account",{id:a.id}).catch(()=>{});
    li.appendChild(b);accountsEl.appendChild(li);
  }
}
function drawRecent(list){
  recentEl.replaceChildren();
  emptyEl.hidden=list.length>0;
  for(const r of list){
    const li=el("li"),b=el("button","row item");b.type="button";
    const top=el("span","item-top");
    top.append(dot(r.service),el("span","item-title",r.title),el("span","item-time",formatTime(r.time)));
    b.append(top,el("span","item-body",r.body),el("span","item-account",r.account_name+" · "+serviceName(r.service)));
    b.onclick=()=>invoke("open_account",{id:r.account_id}).catch(()=>{});
    li.appendChild(b);recentEl.appendChild(li);
  }
}
window.refresh=async()=>{
  try{const data=await invoke("list_unified");drawAccounts(data.accounts||[]);drawRecent(data.recent||[]);}
  catch(e){}
};
document.getElementById("reload").onclick=()=>refresh();
document.getElementById("clear").onclick=()=>invoke("clear_unified").then(()=>refresh()).catch(()=>{});
window.addEventListener("focus",()=>refresh());
refresh();
