(function(){
const M3_COOKIE_7="polygon(94.8% 50.0%,97.1% 53.5%,98.4% 57.3%,98.4% 61.0%,96.8% 64.4%,93.9% 67.2%,90.4% 69.4%,86.7% 71.2%,83.6% 72.9%,81.3% 74.9%,79.8% 77.6%,78.8% 81.1%,77.9% 85.0%,76.6% 89.0%,74.5% 92.4%,71.5% 94.7%,67.9% 95.6%,63.9% 95.1%,60.0% 93.7%,56.3% 91.9%,53.0% 90.5%,50.0% 90.0%,47.0% 90.5%,43.7% 91.9%,40.0% 93.7%,36.1% 95.1%,32.1% 95.6%,28.5% 94.7%,25.5% 92.4%,23.4% 89.0%,22.1% 85.0%,21.2% 81.1%,20.2% 77.6%,18.7% 74.9%,16.4% 72.9%,13.3% 71.2%,9.6% 69.4%,6.1% 67.2%,3.2% 64.4%,1.6% 61.0%,1.6% 57.3%,2.9% 53.5%,5.2% 50.0%,7.7% 46.8%,9.8% 43.9%,11.0% 41.1%,11.2% 38.0%,10.5% 34.5%,9.6% 30.6%,9.1% 26.4%,9.5% 22.4%,11.2% 19.1%,14.1% 16.7%,17.9% 15.4%,22.1% 15.0%,26.1% 15.0%,29.7% 14.8%,32.6% 14.0%,35.2% 12.2%,37.5% 9.5%,40.0% 6.3%,43.0% 3.3%,46.3% 1.2%,50.0% 0.4%,53.7% 1.2%,57.0% 3.3%,60.0% 6.3%,62.5% 9.5%,64.8% 12.2%,67.4% 14.0%,70.3% 14.8%,73.9% 15.0%,77.9% 15.0%,82.1% 15.4%,85.9% 16.7%,88.8% 19.1%,90.5% 22.4%,90.9% 26.4%,90.4% 30.6%,89.5% 34.5%,88.8% 38.0%,89.0% 41.1%,90.2% 43.9%,92.3% 46.8%)";
const css=`
@font-face{font-family:"Material Symbols Rounded";font-style:normal;font-weight:400;font-display:block;src:url(/fonts/material-symbols-rounded.woff2) format("woff2")}
.ms{width:1em;height:1em;overflow:hidden;font-family:'Material Symbols Rounded';font-weight:400;font-style:normal;font-size:24px;line-height:1;display:inline-block;vertical-align:middle;letter-spacing:normal;text-transform:none;white-space:nowrap;font-feature-settings:'liga';-webkit-font-smoothing:antialiased;font-variation-settings:'FILL' 0;transition:transform .22s cubic-bezier(.2,.9,.3,1.1)}
.on>.ms,.ms.fill{font-variation-settings:'FILL' 1}
:root{--sbw:248px;--sbh:0px}
@keyframes wtPageIn{from{opacity:0;transform:translateY(8px) scale(.992)}to{opacity:1;transform:none}}
@keyframes wtMenuPop{from{opacity:0;transform:translateY(8px) scale(.95)}to{opacity:1;transform:none}}
body.has-sb #feed,body.has-sb #app,body.has-sb #landing,body.has-sb main{animation:wtPageIn .26s cubic-bezier(.2,.9,.3,1.1);transition:opacity .16s ease,transform .16s ease}
body.wt-leaving #feed,body.wt-leaving #app,body.wt-leaving #landing,body.wt-leaving main{opacity:0;transform:translateY(-6px) scale(.99)}
#sb{position:fixed;left:0;top:0;bottom:0;width:var(--sbw);z-index:30;display:flex;flex-direction:column;gap:4px;padding:16px 12px;background:var(--md-sys-color-surface-container-low,var(--bg));border-right:1px solid var(--md-sys-color-outline-variant,var(--surface));overflow-y:auto}
#sb .brand{display:flex;align-items:center;gap:10px;font-size:22px;font-weight:700;letter-spacing:-.2px;color:var(--text);text-decoration:none;padding:6px 12px 14px;transition:transform .22s var(--md-sys-motion-spring-spatial,cubic-bezier(.34,1.56,.64,1))}
#sb .brand:active{transform:scale(.96)}
#sb .brand img{width:28px;height:28px;image-rendering:auto;border-radius:8px}
#sb .srch-wrap{position:relative;margin-bottom:10px}
#sb .srch{display:flex;align-items:center;gap:8px;background:var(--md-sys-color-surface-container-high,var(--surface));border-radius:9999px;padding:0 14px;transition:box-shadow .18s,background .18s}
#sb .srch:focus-within{box-shadow:0 0 0 2px var(--primary);background:var(--md-sys-color-surface-container-highest,var(--surface))}
#sb .srch input{flex:1;min-width:0;background:none;border:0;color:var(--text);font:inherit;padding:12px 0;outline:0}
#sb .srch-res{position:absolute;left:0;right:0;top:calc(100% + 6px);background:var(--md-sys-color-surface-container-high,var(--card));border:1px solid var(--md-sys-color-outline-variant,transparent);border-radius:24px;padding:6px;box-shadow:0 8px 28px rgba(0,0,0,.18);z-index:40;max-height:300px;overflow-y:auto;animation:wtMenuPop .2s var(--md-sys-motion-spring-spatial,cubic-bezier(.34,1.56,.64,1))}
#sb .srch-res.hidden,#sb .hidden{display:none}
#sb .srch-it{display:flex;align-items:center;gap:10px;width:100%;padding:8px 10px;border-radius:16px;border:0;background:none;color:var(--text);font:inherit;cursor:pointer;text-align:left;text-decoration:none;transition:background .15s,transform .15s}
#sb .srch-it:hover{background:color-mix(in srgb,var(--text) 8%,transparent);transform:translateX(2px)}
#sb .srch-av{width:32px;height:32px;clip-path:${M3_COOKIE_7};background:var(--primary);color:var(--on-primary);display:grid;place-items:center;font-size:13px;font-weight:700;background-size:cover;background-position:center;flex-shrink:0}
#sb .srch-meta{min-width:0;flex:1}
#sb .srch-meta b{display:block;font-size:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#sb .srch-meta small{display:block;font-size:12px;color:var(--muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#sb .it{display:flex;align-items:center;gap:14px;min-height:48px;padding:10px 16px;border-radius:9999px;color:var(--md-sys-color-on-surface-variant,var(--text));text-decoration:none;font-weight:600;font-size:14px;background:none;border:0;font-family:inherit;cursor:pointer;width:100%;text-align:left;transition:background .18s,color .18s,transform .22s var(--md-sys-motion-spring-spatial,cubic-bezier(.34,1.56,.64,1))}
#sb .it:hover{background:color-mix(in srgb,var(--text) 8%,transparent);color:var(--text);transform:translateX(2px)}
#sb .it:active{transform:scale(.96)}
#sb .it.act{color:var(--md-sys-color-on-secondary-container,var(--primary));background:var(--md-sys-color-secondary-container,var(--surface));font-weight:700}
#sb .it.act:hover{background:color-mix(in srgb,var(--md-sys-color-on-secondary-container,var(--primary)) 8%,var(--md-sys-color-secondary-container,var(--surface)))}
#sb .it.act .ms{font-variation-settings:'FILL' 1;transform:scale(1.1)}
#sb .it{position:relative}
#sb .msg-dot{width:9px;height:9px;border-radius:50%;background:var(--primary,#d0bcff);box-shadow:0 0 0 3px color-mix(in srgb,var(--primary,#d0bcff) 25%,transparent);margin-left:auto;flex-shrink:0}
#sb .msg-dot.hidden{display:none}
@media(max-width:800px){#sb .msg-dot{position:absolute;top:8px;right:8px;margin:0}}
#sb .menu{position:fixed;bottom:72px;left:12px;width:224px;background:var(--md-sys-color-surface-container-high,var(--card));border:1px solid var(--md-sys-color-outline-variant,transparent);border-radius:28px;padding:8px;box-shadow:0 12px 32px rgba(0,0,0,.22);display:none;z-index:45}
#sb .menu.open{display:block;animation:wtMenuPop .18s cubic-bezier(.2,.9,.3,1.1)}
body.has-sb #feed,body.has-sb #landing{left:var(--sbw);bottom:var(--sbh)}
body.has-sb #bar{display:none!important}
#wt-mob-topbar,#sb-mob-menu-btn,#sb-mob-backdrop,#sb-mob-drawer{display:none}
#sb-mob-drawer .hidden{display:none!important}
@media(max-width:800px){:root{--sbw:0px;--sbh:62px}
 #sb{top:auto;width:100%;height:var(--sbh);flex-direction:row;justify-content:space-around;align-items:center;padding:0 6px;border-right:0;border-top:1px solid var(--surface);overflow:visible}
 #sb .brand,#sb .srch-wrap,#sb .lbl{display:none}#sb .it{width:auto;padding:12px}#sb .it:hover{transform:none}#sb .menu{bottom:70px;left:auto;right:8px;width:220px}}
@media(prefers-reduced-motion:reduce){body.has-sb #feed,body.has-sb #app,body.has-sb #landing,body.has-sb main,#sb *{animation:none!important;transition:none!important}}`;
document.head.insertAdjacentHTML("beforeend","<style>"+css+"</style>");
const items=[
  ["fyp","auto_awesome","For You","/scroll#fyp"],
  ["explore","explore","Explore","/scroll"],
  ["following","person_check","Following","/scroll#following"],
  ["friends","group","Friends","/scroll#friends"],
  ["live","sensors","Live","/live"],
  ["upload","add_box","Upload","/upload"],
  ["games","sports_esports","Games","/games"],
  ["activity","notifications","Activity","/activity"],
  ["messages","chat_bubble","Messages","/messages"],
  ["servers","hub","Servers","/servers"],
  ["profile","account_circle","Profile","/profile"]
];
const page=document.body.dataset.page||"home";
const nav=document.createElement("nav");nav.id="sb";
nav.innerHTML=`<a class="brand" href="/"><img src="/images/logo.png" alt=""><span>Web Tok</span></a>
<div class="srch-wrap">
  <form class="srch" id="sbq"><span class="ms">search</span><input placeholder="Search users or videos" aria-label="Search"></form>
  <div class="srch-res hidden" id="sbq-res"></div>
</div>`+
items.map(([id,ic,l,h])=>h?`<a class="it" data-id="${id}" href="${h}"><span class="ms">${ic}</span><span class="lbl">${l}</span>${id==="messages"?'<span class="msg-dot hidden" id="sb-msg-dot"></span>':""}</a>`:`<button class="it" data-id="${id}"><span class="ms">${ic}</span><span class="lbl">${l}</span></button>`).join("")+
`<button class="it" id="sb-mob-menu-btn" aria-label="Menu"><span class="ms">menu</span><span class="lbl">Menu</span></button>`+
`<button class="it" id="sbmore"><span class="ms">more_horiz</span><span class="lbl">More</span></button>
<div class="menu" id="sbmenu">
  <a class="it" href="/webify"><span class="ms">music_note</span>Webify</a>
  <a class="it" href="/profile"><span class="ms">palette</span>Theme &amp; settings</a>
  <a class="it" href="/developer"><span class="ms">code</span>Developer Studio</a>
  <a class="it hidden" id="sbadmin" href="/admin"><span class="ms">admin_panel_settings</span>Admin panel</a>
  <a class="it" href="/privacy"><span class="ms">privacy_tip</span>Privacy Policy</a>
  <a class="it" href="/terms"><span class="ms">description</span>Terms of Service</a>
  <button class="it" id="sbout"><span class="ms">logout</span>Sign out</button>
</div>`;
document.body.appendChild(nav);document.body.classList.add("has-sb");

const mobTop=document.createElement("a");
mobTop.id="wt-mob-topbar";
mobTop.href="/";
mobTop.innerHTML=`<img src="/images/logo.png" alt=""><span class="wt-mob-title">Web Tok</span><span class="wt-mob-sub">WebTok Mobile</span>`;
document.body.appendChild(mobTop);

const mobBackdrop=document.createElement("div");
mobBackdrop.id="sb-mob-backdrop";
document.body.appendChild(mobBackdrop);

const mobDrawer=document.createElement("aside");
mobDrawer.id="sb-mob-drawer";
mobDrawer.setAttribute("aria-label","Mobile navigation menu");
mobDrawer.innerHTML=`
  <div class="sb-mob-head">
    <div class="sb-mob-brand">
      <img src="/images/logo.png" alt="" width="24" height="24" style="border-radius:7px">
      <span>Web Tok</span>
      <span class="wt-mob-badge">WebTok Mobile</span>
    </div>
    <button type="button" class="sb-mob-close" id="sb-mob-close" aria-label="Close menu"><span class="ms">close</span></button>
  </div>
  <form class="sb-mob-srch" id="sb-mob-q"><span class="ms" style="font-size:20px;color:var(--muted)">search</span><input placeholder="Search users or videos" aria-label="Search"></form>
  <div class="sb-mob-sres hidden" id="sb-mob-sres"></div>
  <div class="sb-mob-sec">Feeds</div>
  <a class="mob-it" href="/scroll#fyp"><span class="ms">auto_awesome</span>For You</a>
  <a class="mob-it" href="/scroll"><span class="ms">explore</span>Explore</a>
  <a class="mob-it" href="/scroll#following"><span class="ms">person_check</span>Following</a>
  <a class="mob-it" href="/scroll#friends"><span class="ms">group</span>Friends</a>
  <div class="sb-mob-sec">Apps</div>
  <a class="mob-it" href="/games"><span class="ms">sports_esports</span>Games</a>
  <a class="mob-it" href="/live"><span class="ms" style="color:#f43f5e">sensors</span>Live Streams</a>
  <a class="mob-it" href="/activity"><span class="ms">notifications</span>Activity</a>
  <a class="mob-it" href="/messages"><span class="ms">chat_bubble</span>Messages</a>
  <a class="mob-it" href="/servers"><span class="ms">hub</span>Servers</a>
  <button type="button" class="mob-it" id="mob-chat-room"><span class="ms">public</span>Chat Room</button>
  <button type="button" class="mob-it" id="mob-quests"><span class="ms" style="color:#fbbf24">local_fire_department</span>Streaks &amp; Quests</button>
  <a class="mob-it" href="/shop"><span class="ms">storefront</span>Tok Shop</a>
  <a class="mob-it" href="/sounds"><span class="ms">music_note</span>Sounds</a>
  <a class="mob-it" href="/webify"><span class="ms">library_music</span>Webify</a>
  <a class="mob-it" href="/developer"><span class="ms">code</span>Developer Studio</a>
  <div class="sb-mob-sec">Account</div>
  <a class="mob-it" href="/profile"><span class="ms">account_circle</span>Profile &amp; Upload</a>
  <a class="mob-it" href="/upload"><span class="ms">add_box</span>Upload Videos</a>
  <a class="mob-it" href="/profile"><span class="ms">palette</span>Theme &amp; settings</a>
  <a class="mob-it hidden" id="sbadmin-mob" href="/admin"><span class="ms">admin_panel_settings</span>Admin panel</a>
  <a class="mob-it" href="/privacy"><span class="ms">privacy_tip</span>Privacy Policy</a>
  <a class="mob-it" href="/terms"><span class="ms">description</span>Terms of Service</a>
  <button type="button" class="mob-it" id="sbout-mob"><span class="ms">logout</span>Sign out</button>
`;
document.body.appendChild(mobDrawer);

function closeMobDrawer(){mobBackdrop.classList.remove("open");mobDrawer.classList.remove("open");}
function openMobDrawer(){
  if(document.getElementById("sbadmin-mob")?.classList.contains("hidden")) checkStaffAndUnread();
  mobBackdrop.classList.add("open");mobDrawer.classList.add("open");
}
nav.querySelector("#sb-mob-menu-btn").onclick=e=>{e.stopPropagation();if(mobDrawer.classList.contains("open"))closeMobDrawer();else openMobDrawer();};
mobBackdrop.onclick=closeMobDrawer;
mobDrawer.querySelector("#sb-mob-close").onclick=closeMobDrawer;
mobDrawer.querySelector("#mob-chat-room").onclick=()=>{closeMobDrawer();if(typeof window.wtOpenGlobalChat==="function")window.wtOpenGlobalChat();else location.href="/messages";};
mobDrawer.querySelector("#mob-quests").onclick=()=>{closeMobDrawer();if(typeof window.wtOpenQuests==="function")window.wtOpenQuests();else location.href="/scroll#fyp";};
mobDrawer.querySelector("#sbout-mob").onclick=async()=>{try{await getSb().auth.signOut()}catch(e){}location.href="/";};
mobDrawer.addEventListener("click",e=>{if(e.target.closest("a[href]"))closeMobDrawer();});

function mark(){const h=location.hash;let id=(page==="home"||page==="scroll")?(h==="#fyp"?"fyp":h==="#following"?"following":h==="#friends"?"friends":"explore"):page;
 nav.querySelectorAll(".it[data-id]").forEach(e=>e.classList.toggle("act",e.dataset.id===id))}
mark();addEventListener("hashchange",mark);

nav.addEventListener("click",e=>{
  const a=e.target.closest("a[href]");
  if(!a || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  const url=new URL(a.href,location.href);
  if(url.origin!==location.origin) return;
  if(url.pathname===location.pathname) return;
  e.preventDefault();
  document.body.classList.add("wt-leaving");
  setTimeout(()=>{location.href=a.href;},160);
});

/* Live user search + video search */
const esc=s=>String(s||"").replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
let _sbClient=null, _sTimer=null, _sSeq=0;
function getSb(){
  if(window.sb) return window.sb;
  if(!_sbClient&&window.supabase&&window.WT_CONFIG) _sbClient=supabase.createClient(WT_CONFIG.SUPABASE_URL,WT_CONFIG.SUPABASE_ANON_KEY);
  return _sbClient;
}
async function checkStaffAndUnread(){
  try{
    let sess=null;
    const c=getSb();
    if(c?.auth?.getSession){
      const {data}=await c.auth.getSession();
      sess=data?.session||null;
    }
    if(!sess){
      try{sess=JSON.parse(localStorage.getItem("wt_session")||"null");}catch{}
    }
    const uid=sess?.user?.id; if(!uid) return;
    const tok=sess?.access_token;
    let role=null;
    if(tok){
      try{
        const ar=await fetch("/api/admin/me",{headers:{Authorization:"Bearer "+tok}});
        const aj=await ar.json().catch(()=>({}));
        role=aj?.data?.role||aj?.role||null;
      }catch{}
    }
    if(!role){
      const r=await fetch("/api/profiles/"+encodeURIComponent(uid)+"/badge");
      const j=await r.json().catch(()=>({}));
      role=j?.data?.role||j?.role;
    }
    if(["moderator","admin","co_owner","owner"].includes(role)){
      nav.querySelector("#sbadmin")?.classList.remove("hidden");
      document.getElementById("sbadmin-mob")?.classList.remove("hidden");
    }
    if(tok){
      const ur=await fetch("/api/messages/unread",{headers:{Authorization:"Bearer "+tok}});
      const uj=await ur.json().catch(()=>({}));
      if(typeof window.wtSetUnreadDot==="function") window.wtSetUnreadDot((uj?.data?.count||0)>0);
    }
  }catch{}
}
checkStaffAndUnread();
if(document.readyState==="loading") document.addEventListener("DOMContentLoaded",checkStaffAndUnread);
window.wtSetUnreadDot=function(on){
  const d=document.getElementById("sb-msg-dot");
  if(d) d.classList.toggle("hidden",!on);
};
const sInput=nav.querySelector("#sbq input"), sRes=nav.querySelector("#sbq-res");
sInput.addEventListener("input",()=>{
  clearTimeout(_sTimer);
  const q=sInput.value.trim();
  if(!q){sRes.classList.add("hidden");sRes.innerHTML="";return;}
  const my=++_sSeq;
  _sTimer=setTimeout(async()=>{
    const client=getSb();
    let users=[];
    if(client){
      try{
        const clean=q.replace(/[%_]/g,"");
        const {data}=await client.from("profiles").select("id,username,display_name,avatar_url").or(`username.ilike.%${clean}%,display_name.ilike.%${clean}%`).limit(6);
        users=data||[];
      }catch{}
    }
    if(my!==_sSeq) return;
    sRes.innerHTML="";
    users.forEach(u=>{
      const a=document.createElement("a");
      a.className="srch-it";
      a.href="/profile?u="+encodeURIComponent(u.username);
      const init=esc((u.display_name||u.username||"U")[0].toUpperCase());
      const av=u.avatar_url?`style="background-image:url(${esc(u.avatar_url)})"`:"";
      a.innerHTML=`<span class="srch-av" ${av}>${u.avatar_url?"":init}</span><span class="srch-meta"><b>${esc(u.display_name||u.username)}</b><small>@${esc(u.username)}</small></span>`;
      a.onclick=()=>sRes.classList.add("hidden");
      sRes.appendChild(a);
    });
    const vidBtn=document.createElement("button");
    vidBtn.type="button";
    vidBtn.className="srch-it";
    vidBtn.innerHTML=`<span class="ms" style="font-size:20px;color:var(--primary)">search</span><span class="srch-meta"><b>Search videos for “${esc(q)}”</b></span>`;
    vidBtn.onclick=()=>{sRes.classList.add("hidden");location.href="/scroll#search="+encodeURIComponent(q);};
    sRes.appendChild(vidBtn);
    sRes.classList.remove("hidden");
  },250);
});
document.addEventListener("click",e=>{
  if(!nav.querySelector(".srch-wrap").contains(e.target)) sRes.classList.add("hidden");
  if(!nav.querySelector("#sbmenu").contains(e.target)&&e.target!==nav.querySelector("#sbmore")&&!nav.querySelector("#sbmore").contains(e.target)) nav.querySelector("#sbmenu").classList.remove("open");
});
nav.querySelector("#sbq").onsubmit=e=>{e.preventDefault();const q=sInput.value.trim();sRes.classList.add("hidden");if(q)location.href="/scroll#search="+encodeURIComponent(q)};

const mobIn=mobDrawer.querySelector("#sb-mob-q input"), mobRes=mobDrawer.querySelector("#sb-mob-sres");
let _mTimer=null, _mSeq=0;
mobIn.addEventListener("input",()=>{
  clearTimeout(_mTimer);
  const q=mobIn.value.trim();
  if(!q){mobRes.classList.add("hidden");mobRes.innerHTML="";return;}
  const my=++_mSeq;
  _mTimer=setTimeout(async()=>{
    const client=getSb();
    let users=[];
    if(client){
      try{
        const clean=q.replace(/[%_]/g,"");
        const {data}=await client.from("profiles").select("id,username,display_name,avatar_url").or(`username.ilike.%${clean}%,display_name.ilike.%${clean}%`).limit(6);
        users=data||[];
      }catch{}
    }
    if(my!==_mSeq) return;
    mobRes.innerHTML="";
    users.forEach(u=>{
      const a=document.createElement("a");
      a.className="srch-it";
      a.href="/profile?u="+encodeURIComponent(u.username);
      const init=esc((u.display_name||u.username||"U")[0].toUpperCase());
      const av=u.avatar_url?`style="background-image:url(${esc(u.avatar_url)})"`:"";
      a.innerHTML=`<span class="srch-av" ${av}>${u.avatar_url?"":init}</span><span class="srch-meta"><b>${esc(u.display_name||u.username)}</b><small>@${esc(u.username)}</small></span>`;
      a.onclick=()=>closeMobDrawer();
      mobRes.appendChild(a);
    });
    const vidBtn=document.createElement("button");
    vidBtn.type="button";
    vidBtn.className="srch-it";
    vidBtn.innerHTML=`<span class="ms" style="font-size:20px;color:var(--primary)">search</span><span class="srch-meta"><b>Search videos for “${esc(q)}”</b></span>`;
    vidBtn.onclick=()=>{closeMobDrawer();location.href="/scroll#search="+encodeURIComponent(q);};
    mobRes.appendChild(vidBtn);
    mobRes.classList.remove("hidden");
  },250);
});
mobDrawer.querySelector("#sb-mob-q").onsubmit=e=>{e.preventDefault();const q=mobIn.value.trim();if(q){closeMobDrawer();location.href="/scroll#search="+encodeURIComponent(q);}};

nav.querySelector("#sbmore").onclick=e=>{e.stopPropagation();if(nav.querySelector("#sbadmin")?.classList.contains("hidden"))checkStaffAndUnread();nav.querySelector("#sbmenu").classList.toggle("open");};

/* Mini side-drawer next to sidebar for Messages & Activity while scrolling */
if (page === "scroll" || (page === "home" && document.getElementById("feed"))) {
  const miniCss = `
    #sb-mini-drawer{
      position:fixed;top:0;bottom:0;left:var(--sbw,248px);width:336px;max-width:calc(100vw - var(--sbw,248px));
      z-index:29;background:var(--md-sys-color-surface-container-low,var(--bg));
      border-right:1px solid var(--md-sys-color-outline-variant,var(--surface));
      border-radius:0 28px 28px 0;box-shadow:12px 0 36px rgba(0,0,0,.22);
      display:flex;flex-direction:column;transform:translateX(-110%);opacity:0;pointer-events:none;
      transition:transform .24s cubic-bezier(.2,.9,.3,1.08),opacity .18s ease;
    }
    #sb-mini-drawer.open{transform:translateX(0);opacity:1;pointer-events:auto}
    .sbm-head{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:16px 16px 12px;border-bottom:1px solid var(--md-sys-color-outline-variant,var(--surface))}
    .sbm-head h3{margin:0;font-size:18px;font-weight:700;display:flex;align-items:center;gap:8px}
    .sbm-list{flex:1;overflow-y:auto;padding:10px;display:flex;flex-direction:column;gap:6px}
    .sbm-row{display:flex;align-items:center;gap:10px;padding:10px 12px;border-radius:18px;background:var(--md-sys-color-surface-container,var(--surface));text-decoration:none;color:var(--text);transition:background .15s,transform .15s}
    .sbm-row:hover{background:var(--md-sys-color-surface-container-high,var(--card));transform:translateX(2px)}
    .sbm-av{width:40px;height:40px;border-radius:50%;background:var(--primary);color:var(--on-primary);display:grid;place-items:center;font-weight:700;font-size:15px;background-size:cover;background-position:center;flex-shrink:0}
    .sbm-meta{min-width:0;flex:1}
    .sbm-meta b{display:block;font-size:13.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    .sbm-meta small{display:block;font-size:12px;color:var(--muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    .sbm-foot{padding:10px 14px 14px;border-top:1px solid var(--md-sys-color-outline-variant,var(--surface));display:flex;justify-content:center}
    @media(max-width:800px){#sb-mini-drawer{display:none!important}}
  `;
  document.head.insertAdjacentHTML("beforeend", "<style>" + miniCss + "</style>");
  const mini = document.createElement("aside");
  mini.id = "sb-mini-drawer";
  mini.innerHTML = `<div class="sbm-head"><h3 id="sbmTitle">Messages</h3><button type="button" class="it" id="sbmClose" style="width:36px;height:36px;min-height:36px;padding:0;justify-content:center" aria-label="Close"><span class="ms">close</span></button></div><div class="sbm-list" id="sbmList"></div><div class="sbm-foot"><a class="it act" id="sbmFullLink" href="/messages" style="justify-content:center;min-height:40px;padding:8px 16px">Open full page</a></div>`;
  document.body.appendChild(mini);

  let miniMode = "";
  const closeMini = () => { miniMode = ""; mini.classList.remove("open"); };
  mini.querySelector("#sbmClose").onclick = closeMini;

  async function openMiniDrawer(kind) {
    if (miniMode === kind && mini.classList.contains("open")) { closeMini(); return; }
    miniMode = kind;
    mini.classList.add("open");
    const titleEl = mini.querySelector("#sbmTitle");
    const listEl = mini.querySelector("#sbmList");
    const fullLink = mini.querySelector("#sbmFullLink");
    titleEl.innerHTML = kind === "messages"
      ? '<span class="ms" style="color:var(--primary)">chat_bubble</span>Messages'
      : '<span class="ms" style="color:var(--primary)">notifications</span>Activity';
    fullLink.href = kind === "messages" ? "/messages" : "/activity";
    fullLink.textContent = kind === "messages" ? "Open full Messages" : "Open full Activity";
    listEl.innerHTML = '<div style="padding:18px;text-align:center;color:var(--muted);font-size:13px">Loading…</div>';

    const client = getSb();
    if (!client) { listEl.innerHTML = '<div style="padding:18px;text-align:center;color:var(--muted);font-size:13px">Sign in to view.</div>'; return; }
    const { data: sd } = await client.auth.getSession().catch(() => ({ data: null }));
    const me = sd?.session?.user;
    if (!me) {
      listEl.innerHTML = '<div style="padding:18px;text-align:center;font-size:13px"><p style="color:var(--muted);margin-bottom:10px">Sign in to see your ' + kind + '.</p><a class="it act" href="/login" style="justify-content:center">Sign in</a></div>';
      return;
    }

    if (kind === "messages") {
      try {
        const [a, b, mRes] = await Promise.all([
          client.from("follows").select("following_id").eq("follower_id", me.id),
          client.from("follows").select("follower_id").eq("following_id", me.id),
          client.from("messages").select("sender_id,recipient_id,body,created_at").order("created_at", { ascending: false }).limit(60)
        ]);
        const mine = new Set((a.data || []).map(r => r.following_id));
        const friendIds = (b.data || []).map(r => r.follower_id).filter(id => mine.has(id));
        const lastMsg = {};
        (mRes.data || []).forEach(m => {
          const peer = m.sender_id === me.id ? m.recipient_id : m.sender_id;
          if (peer && !lastMsg[peer]) lastMsg[peer] = m;
        });
        const allIds = [...new Set([...Object.keys(lastMsg), ...friendIds])].filter(id => id && id !== me.id);
        if (!allIds.length) {
          listEl.innerHTML = '<div style="padding:18px;text-align:center;color:var(--muted);font-size:13px">No messages yet. Follow friends mutually to start chatting!</div>';
          return;
        }
        const { data: profs } = await client.from("profiles").select("id,username,display_name,avatar_url").in("id", allIds);
        const pMap = Object.fromEntries((profs || []).map(p => [p.id, p]));
        allIds.sort((x, y) => (Date.parse(lastMsg[y]?.created_at || 0) || 0) - (Date.parse(lastMsg[x]?.created_at || 0) || 0));
        listEl.innerHTML = "";
        allIds.forEach(pid => {
          const p = pMap[pid]; if (!p) return;
          const lm = lastMsg[pid];
          let prevTxt = lm ? lm.body : "@" + p.username;
          if (/^\[server_invite:/.test(prevTxt)) prevTxt = "Sent a Server Invite";
          else if (/^\[game_invite:/.test(prevTxt)) prevTxt = "Sent a Game Invite";
          else if (/^\[video_share:/.test(prevTxt)) prevTxt = "Shared a video";
          else if (/^\[sticker/.test(prevTxt)) prevTxt = "Sent a sticker";
          if (lm && lm.sender_id === me.id) prevTxt = "You: " + prevTxt;
          const init = esc((p.display_name || p.username || "U")[0].toUpperCase());
          const av = p.avatar_url ? `style="background-image:url(${esc(p.avatar_url)})"` : "";
          const row = document.createElement("a");
          row.className = "sbm-row";
          row.href = "/messages#" + encodeURIComponent(pid);
          row.innerHTML = `<div class="sbm-av" ${av}>${p.avatar_url ? "" : init}</div><div class="sbm-meta"><b>${esc(p.display_name || p.username)}</b><small>${esc(prevTxt)}</small></div>`;
          listEl.appendChild(row);
        });
      } catch {
        listEl.innerHTML = '<div style="padding:18px;color:var(--bad,#ef4444);font-size:13px">Could not load messages.</div>';
      }
    } else {
      try {
        const [myVidsRes, followersRes] = await Promise.all([
          client.from("videos").select("id,title").eq("user_id", me.id),
          client.from("follows").select("follower_id,created_at").eq("following_id", me.id).order("created_at", { ascending: false }).limit(20)
        ]);
        const myVids = myVidsRes.data || [];
        const vidMap = Object.fromEntries(myVids.map(v => [v.id, v.title]));
        const vidIds = myVids.map(v => v.id);
        const [likesRes, cmtsRes] = await Promise.all([
          vidIds.length ? client.from("likes").select("video_id,user_id,created_at").in("video_id", vidIds).neq("user_id", me.id).order("created_at", { ascending: false }).limit(20) : { data: [] },
          vidIds.length ? client.from("comments").select("video_id,user_id,text,created_at").in("video_id", vidIds).neq("user_id", me.id).order("created_at", { ascending: false }).limit(20) : { data: [] }
        ]);
        const evs = [];
        (followersRes.data || []).forEach(f => evs.push({ type: "follow", uid: f.follower_id, at: f.created_at }));
        (likesRes.data || []).forEach(l => evs.push({ type: "like", uid: l.user_id, vid: l.video_id, at: l.created_at }));
        (cmtsRes.data || []).forEach(c => evs.push({ type: "comment", uid: c.user_id, vid: c.video_id, text: c.text, at: c.created_at }));
        evs.sort((x, y) => new Date(y.at) - new Date(x.at));
        if (!evs.length) {
          listEl.innerHTML = '<div style="padding:18px;text-align:center;color:var(--muted);font-size:13px">No recent activity yet.</div>';
          return;
        }
        const uids = [...new Set(evs.map(e => e.uid))];
        const { data: profs } = await client.from("profiles").select("id,username,display_name,avatar_url").in("id", uids);
        const pMap = Object.fromEntries((profs || []).map(p => [p.id, p]));
        listEl.innerHTML = "";
        evs.slice(0, 30).forEach(ev => {
          const p = pMap[ev.uid] || { username: "user", display_name: "User" };
          const init = esc((p.display_name || p.username || "U")[0].toUpperCase());
          const av = p.avatar_url ? `style="background-image:url(${esc(p.avatar_url)})"` : "";
          const desc = ev.type === "follow" ? "started following you"
            : ev.type === "like" ? `liked "${vidMap[ev.vid] || "your video"}"`
            : `commented: ${/^\[sticker/.test(ev.text || "") ? "Sent a sticker" : (ev.text || "")}`;
          const row = document.createElement("a");
          row.className = "sbm-row";
          row.href = ev.vid ? "/scroll#v=" + encodeURIComponent(ev.vid) : "/profile?u=" + encodeURIComponent(p.username);
          if (ev.vid) row.onclick = () => closeMini();
          row.innerHTML = `<div class="sbm-av" ${av}>${p.avatar_url ? "" : init}</div><div class="sbm-meta"><b>@${esc(p.username)}</b><small>${esc(desc)}</small></div>`;
          listEl.appendChild(row);
        });
      } catch {
        listEl.innerHTML = '<div style="padding:18px;color:var(--bad,#ef4444);font-size:13px">Could not load activity.</div>';
      }
    }
  }

  nav.addEventListener("click", e => {
    if (window.innerWidth <= 800) return;
    const msgLink = e.target.closest('a[data-id="messages"]');
    if (msgLink && !e.metaKey && !e.ctrlKey && !e.shiftKey) {
      e.preventDefault(); e.stopImmediatePropagation();
      openMiniDrawer("messages");
      return;
    }
    const actLink = e.target.closest('a[data-id="activity"]');
    if (actLink && !e.metaKey && !e.ctrlKey && !e.shiftKey) {
      e.preventDefault(); e.stopImmediatePropagation();
      openMiniDrawer("activity");
      return;
    }
  }, true);

  document.addEventListener("click", e => {
    if (mini.classList.contains("open") && !mini.contains(e.target) && !nav.contains(e.target)) closeMini();
  });
}
nav.querySelector("#sbout").onclick=async()=>{try{await getSb().auth.signOut()}catch(e){}location.href="/"};
})();
