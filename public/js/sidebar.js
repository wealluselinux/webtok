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
#sb{position:fixed;left:0;top:0;bottom:0;width:var(--sbw);z-index:30;display:flex;flex-direction:column;gap:4px;padding:16px 12px;background:var(--md-sys-color-surface-container-low,var(--bg));border-right:1px solid var(--md-sys-color-outline-variant,var(--surface));overflow-y:auto;overflow-x:hidden;transition:width .28s cubic-bezier(.2,.9,.3,1.08),padding .28s cubic-bezier(.2,.9,.3,1.08)}
#sb .brand{display:flex;align-items:center;gap:10px;font-size:22px;font-weight:700;letter-spacing:-.2px;color:var(--text);text-decoration:none;padding:6px 12px 14px;white-space:nowrap;overflow:hidden;transition:transform .22s var(--md-sys-motion-spring-spatial,cubic-bezier(.34,1.56,.64,1)),padding .25s ease}
#sb .brand span{transition:opacity .18s ease,max-width .24s ease;max-width:160px;overflow:hidden}
#sb .brand:active{transform:scale(.96)}
#sb .brand img{width:28px;height:28px;image-rendering:auto;border-radius:8px;flex-shrink:0}
#sb .srch-wrap{position:relative;margin-bottom:10px;transition:max-height .25s ease,opacity .18s ease,margin .25s ease;max-height:56px;opacity:1}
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
#sb .it{display:flex;align-items:center;gap:14px;min-height:48px;padding:10px 16px;border-radius:9999px;color:var(--md-sys-color-on-surface-variant,var(--text));text-decoration:none;font-weight:600;font-size:14px;background:none;border:0;font-family:inherit;cursor:pointer;width:100%;text-align:left;position:relative;white-space:nowrap;transition:background .18s,color .18s,padding .24s ease,gap .24s ease,transform .22s var(--md-sys-motion-spring-spatial,cubic-bezier(.34,1.56,.64,1))}
#sb .it .lbl{transition:opacity .16s ease,max-width .24s ease;max-width:140px;overflow:hidden}
#sb .it:hover{background:color-mix(in srgb,var(--text) 8%,transparent);color:var(--text);transform:translateX(2px)}
#sb .it:active{transform:scale(.96)}
#sb .it.act{color:var(--md-sys-color-on-secondary-container,var(--primary));background:var(--md-sys-color-secondary-container,var(--surface));font-weight:700}
#sb .it.act:hover{background:color-mix(in srgb,var(--md-sys-color-on-secondary-container,var(--primary)) 8%,var(--md-sys-color-secondary-container,var(--surface)))}
#sb .it.act .ms{font-variation-settings:'FILL' 1;transform:scale(1.1)}
#sb .it .sb-chev{margin-left:auto;font-size:18px;opacity:.55;transition:opacity .16s ease}
#sb-collapse-btn{order:9999!important;margin-top:auto!important;justify-content:center!important;background:var(--md-sys-color-surface-container-high,var(--surface))!important;color:var(--text)!important}
#sb-collapse-btn .ms{transition:transform .28s cubic-bezier(.34,1.56,.64,1)}
body.sb-collapsed{--sbw:76px}
@media(min-width:801px){
  body.has-sb #feed,body.has-sb #landing,body.has-sb .wrap,body.has-sb .lv-wrap,body.has-sb .up-page-wrap,body.has-sb .srv-shell{transition:left .28s cubic-bezier(.2,.9,.3,1.08),padding-left .28s cubic-bezier(.2,.9,.3,1.08)}
  body.sb-collapsed #sb{padding:16px 10px}
  body.sb-collapsed #sb .brand{justify-content:center;padding:6px 0 14px;gap:0}
  body.sb-collapsed #sb .brand span{opacity:0;max-width:0}
  body.sb-collapsed #sb .srch-wrap{max-height:0;opacity:0;margin-bottom:0;overflow:hidden;pointer-events:none}
  body.sb-collapsed #sb .it{justify-content:center;padding:10px 0;gap:0}
  body.sb-collapsed #sb .it:hover{transform:scale(1.06)}
  body.sb-collapsed #sb .it .lbl,body.sb-collapsed #sb .it .sb-chev{opacity:0;max-width:0;overflow:hidden;margin:0}
  body.sb-collapsed #sb .msg-dot{position:absolute;top:10px;right:12px;margin:0}
  body.sb-collapsed #sb-collapse-btn .ms{transform:rotate(180deg)}
}
#sb .msg-dot{width:9px;height:9px;border-radius:50%;background:var(--primary,#d0bcff);box-shadow:0 0 0 3px color-mix(in srgb,var(--primary,#d0bcff) 25%,transparent);margin-left:auto;flex-shrink:0}
#sb .msg-dot.hidden{display:none}
#sb > #sb-global-chat,#sb > #wtStreakBtn,#sbmenu > #sbshop{display:none!important}
#sb .menu{position:fixed;bottom:72px;left:12px;width:236px;background:var(--md-sys-color-surface-container-high,var(--card));border:1px solid var(--md-sys-color-outline-variant,transparent);border-radius:28px;padding:8px;box-shadow:0 12px 32px rgba(0,0,0,.22);display:none;z-index:45;max-height:75vh;overflow-y:auto}
#sb .menu.open{display:block;animation:wtMenuPop .18s cubic-bezier(.2,.9,.3,1.1)}
#sb .menu .sub-grp{display:none;flex-direction:column;gap:2px;margin:2px 0 4px 12px;padding-left:10px;border-left:2px solid var(--md-sys-color-outline-variant,var(--surface))}
#sb .menu .sub-grp.open{display:flex}
#sb .menu .sub-grp .it{min-height:40px;padding:8px 12px;font-size:13px}
#sb .menu .it.sub-toggle .sb-chev{transition:transform .18s ease}
#sb .menu .it.sub-toggle.open .sb-chev{transform:rotate(180deg)}
body.has-sb #feed,body.has-sb #landing{left:var(--sbw);bottom:var(--sbh)}
body.has-sb #bar{display:none!important}
#wt-mob-topbar,#sb-mob-menu-btn,#sb-mob-backdrop,#sb-mob-drawer{display:none}
#sb-mob-drawer .hidden{display:none!important}

/* Compact M3 Floating Pop-up Menu (For You/Explore, Following/Friends, Upload, Messages, Profile) */
#sb-side-drawer{
  position:fixed;top:96px;left:calc(var(--sbw,248px) + 10px);width:260px;max-width:calc(100vw - var(--sbw,248px) - 20px);
  max-height:min(76vh,540px);
  z-index:45;background:var(--md-sys-color-surface-container-high,var(--card));
  border:1px solid var(--md-sys-color-outline-variant,var(--surface));
  border-radius:24px;box-shadow:0 12px 32px rgba(0,0,0,.26);
  display:flex;flex-direction:column;transform:translateX(-8px) scale(.96);opacity:0;pointer-events:none;
  transition:transform .18s cubic-bezier(.2,.9,.3,1.1),opacity .15s ease;
}
#sb-side-drawer.wide{width:310px}
#sb-side-drawer.open{transform:translateX(0) scale(1);opacity:1;pointer-events:auto}
.sbd-head{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:12px 14px 8px}
.sbd-head h3{margin:0;font-size:14px;font-weight:700;display:flex;align-items:center;gap:7px;color:var(--muted)}
.sbd-close{width:30px;height:30px;border-radius:9999px;border:0;background:transparent;color:var(--muted);display:grid;place-items:center;cursor:pointer;transition:background .15s}
.sbd-close:hover{background:color-mix(in srgb,var(--text) 10%,transparent);color:var(--text)}
.sbd-body{flex:1;overflow-y:auto;padding:0 8px 8px;display:flex;flex-direction:column;gap:4px}
.sbd-action{display:flex;align-items:center;gap:10px;width:100%;padding:9px 12px;border-radius:16px;border:0;background:transparent;color:var(--text);text-decoration:none;font:inherit;cursor:pointer;text-align:left;transition:background .15s,transform .14s}
.sbd-action:hover{background:color-mix(in srgb,var(--text) 8%,transparent);transform:translateX(2px)}
.sbd-action:active{transform:scale(.98)}
.sbd-ico{width:34px;height:34px;border-radius:12px;background:var(--md-sys-color-secondary-container,var(--surface));color:var(--md-sys-color-on-secondary-container,var(--primary));display:grid;place-items:center;flex-shrink:0}
.sbd-ico .ms{font-size:20px}
.sbd-ico.live{background:rgba(225,29,72,.16);color:#f43f5e}
.sbd-txt{min-width:0;flex:1}
.sbd-txt b{display:block;font-size:13.5px;font-weight:700}
.sbd-txt small{display:block;font-size:11.5px;color:var(--muted);margin-top:1px}
.sbd-sec{font-size:11px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:var(--muted);padding:10px 6px 2px}
.sbd-row{display:flex;align-items:center;gap:10px;padding:10px 12px;border-radius:18px;background:var(--md-sys-color-surface-container,var(--surface));text-decoration:none;color:var(--text);transition:background .15s,transform .15s}
.sbd-row:hover{background:var(--md-sys-color-surface-container-high,var(--card));transform:translateX(2px)}
.sbd-av{width:38px;height:38px;border-radius:50%;background:var(--primary);color:var(--on-primary);display:grid;place-items:center;font-weight:700;font-size:14px;background-size:cover;background-position:center;flex-shrink:0}
.sbd-meta{min-width:0;flex:1}
.sbd-meta b{display:block;font-size:13.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.sbd-meta small{display:block;font-size:12px;color:var(--muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}

@media(min-width:801px){
  #sb-mob-menu-btn{display:none!important}
}
@media(max-width:800px){
  :root{--sbw:0px;--sbh:62px}
  #sb{top:auto;width:100%;height:var(--sbh);flex-direction:row;justify-content:space-around;align-items:center;padding:0 6px;border-right:0;border-top:1px solid var(--surface);overflow:visible}
  #sb .brand,#sb .srch-wrap,#sb .lbl,#sb .sb-chev,#sb-collapse-btn{display:none}
  #sb .it{width:auto;padding:10px}
  #sb .it:hover{transform:none}
  #sb .msg-dot{position:absolute;top:8px;right:8px;margin:0}
  #sb .menu{bottom:70px;left:auto;right:8px;width:236px}
  #sb-mob-menu-btn{display:flex}
  #sb-side-drawer{
    top:auto;left:10px;right:10px;bottom:calc(var(--sbh) + 10px);width:auto;max-width:none;max-height:68vh;
    border-right:0;border:1px solid var(--md-sys-color-outline-variant,var(--surface));
    border-radius:28px;box-shadow:0 12px 36px rgba(0,0,0,.35);
    transform:translateY(24px);
  }
  #sb-side-drawer.open{transform:translateY(0)}
}
@media(prefers-reduced-motion:reduce){body.has-sb #feed,body.has-sb #app,body.has-sb #landing,body.has-sb main,#sb *,#sb-side-drawer{animation:none!important;transition:none!important}}`;
document.head.insertAdjacentHTML("beforeend","<style>"+css+"</style>");

const items=[
  ["fyp","auto_awesome","For You",null],
  ["following","group","Following",null],
  ["upload","add_box","Upload",null],
  ["games","sports_esports","Games","/games"],
  ["shop","storefront","Shop","/shop"],
  ["messages","chat_bubble","Messages",null],
  ["profile","account_circle","Profile",null]
];

const page=document.body.dataset.page||"home";
const nav=document.createElement("nav");nav.id="sb";
nav.innerHTML=`<a class="brand" href="/"><img src="/images/logo.png" alt=""><span>Web Tok</span></a>
<div class="srch-wrap">
  <form class="srch" id="sbq"><span class="ms">search</span><input placeholder="Search users or videos" aria-label="Search"></form>
  <div class="srch-res hidden" id="sbq-res"></div>
</div>`+
items.map(([id,ic,l,h])=>h
  ? `<a class="it" data-id="${id}" href="${h}" title="${l}"><span class="ms">${ic}</span><span class="lbl">${l}</span></a>`
  : `<button type="button" class="it" data-id="${id}" data-drawer="${id}" title="${l}"><span class="ms">${ic}</span><span class="lbl">${l}</span>${id==="messages"?'<span class="msg-dot hidden" id="sb-msg-dot"></span>':""}<span class="ms sb-chev">chevron_right</span></button>`
).join("")+
`<button type="button" class="it" id="sb-mob-menu-btn" aria-label="Menu"><span class="ms">menu</span><span class="lbl">Menu</span></button>`+
`<button type="button" class="it" id="sbmore" title="More"><span class="ms">more_horiz</span><span class="lbl">More</span></button>
<div class="menu" id="sbmenu">
  <a class="it" href="/webify"><span class="ms">music_note</span>Webify</a>
  <button type="button" class="it" id="sb-streaks-btn"><span class="ms fill" style="color:#fbbf24">local_fire_department</span>Streaks &amp; Quests</button>
  <button type="button" class="it sub-toggle" id="sb-studio-toggle"><span class="ms">code</span>Studio &amp; Admin<span class="ms sb-chev">expand_more</span></button>
  <div class="sub-grp" id="sb-studio-grp">
    <a class="it" href="/developer"><span class="ms">terminal</span>Developer Studio</a>
    <a class="it hidden" id="sbadmin" href="/admin"><span class="ms">admin_panel_settings</span>Admin panel</a>
  </div>
  <button type="button" class="it sub-toggle" id="sb-legal-toggle"><span class="ms">gavel</span>Privacy &amp; Terms<span class="ms sb-chev">expand_more</span></button>
  <div class="sub-grp" id="sb-legal-grp">
    <a class="it" href="/privacy"><span class="ms">privacy_tip</span>Privacy Policy</a>
    <a class="it" href="/terms"><span class="ms">description</span>Terms of Service</a>
  </div>
  <button type="button" class="it" id="sbout"><span class="ms">logout</span>Sign out</button>
</div>
<button type="button" class="it" id="sb-collapse-btn" title="Collapse sidebar" aria-label="Collapse or expand sidebar"><span class="ms">chevron_left</span></button>`;
document.body.appendChild(nav);document.body.classList.add("has-sb");
try{
  if(localStorage.getItem("wt_sb_collapsed")==="1") document.body.classList.add("sb-collapsed");
}catch{}
const collapseBtn=nav.querySelector("#sb-collapse-btn");
if(collapseBtn){
  const syncCollapseTitle=()=>{
    const c=document.body.classList.contains("sb-collapsed");
    collapseBtn.title=c?"Expand sidebar":"Collapse sidebar";
  };
  syncCollapseTitle();
  collapseBtn.onclick=e=>{
    e.stopPropagation();
    const next=document.body.classList.toggle("sb-collapsed");
    syncCollapseTitle();
    try{localStorage.setItem("wt_sb_collapsed",next?"1":"0");}catch{}
  };
}

/* Unified Slide-Out Side Menu */
const sideDrawer=document.createElement("aside");
sideDrawer.id="sb-side-drawer";
sideDrawer.setAttribute("aria-label","Sidebar menu");
sideDrawer.innerHTML=`
  <div class="sbd-head">
    <h3 id="sbdTitle">Menu</h3>
    <button type="button" class="sbd-close" id="sbdClose" aria-label="Close"><span class="ms">close</span></button>
  </div>
  <div class="sbd-body" id="sbdBody"></div>
`;
document.body.appendChild(sideDrawer);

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
  <div class="sb-mob-sec">Create</div>
  <a class="mob-it" href="/upload#videos"><span class="ms">videocam</span>Upload Videos</a>
  <a class="mob-it" href="/upload#images"><span class="ms">photo_library</span>Upload Images</a>
  <a class="mob-it" href="/upload#studio"><span class="ms" style="color:var(--primary)">movie_edit</span>Video Editor &amp; Templates</a>
  <a class="mob-it" href="/live"><span class="ms" style="color:#f43f5e">sensors</span>Go Live</a>
  <a class="mob-it" href="/upload#import"><span class="ms">download</span>Import (TikTok &amp; Stickers)</a>
  <div class="sb-mob-sec">Social &amp; Apps</div>
  <a class="mob-it" href="/messages"><span class="ms">chat_bubble</span>Messages</a>
  <a class="mob-it" href="/servers"><span class="ms">hub</span>Servers</a>
  <button type="button" class="mob-it" id="mob-chat-room"><span class="ms">public</span>Chat Room</button>
  <a class="mob-it" href="/games"><span class="ms">sports_esports</span>Games</a>
  <a class="mob-it" href="/shop"><span class="ms">storefront</span>Shop</a>
  <a class="mob-it" href="/sounds"><span class="ms">music_note</span>Sounds</a>
  <a class="mob-it" href="/webify"><span class="ms">library_music</span>Webify</a>
  <button type="button" class="mob-it" id="mob-quests"><span class="ms" style="color:#fbbf24">local_fire_department</span>Streaks &amp; Quests</button>
  <div class="sb-mob-sec">Account &amp; More</div>
  <a class="mob-it" href="/profile"><span class="ms">account_circle</span>Profile</a>
  <a class="mob-it" href="/activity"><span class="ms">notifications</span>Activity</a>
  <a class="mob-it" href="/developer"><span class="ms">code</span>Developer Studio</a>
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
nav.querySelector("#sb-mob-menu-btn").onclick=e=>{e.stopPropagation();closeSideDrawer();if(mobDrawer.classList.contains("open"))closeMobDrawer();else openMobDrawer();};
mobBackdrop.onclick=closeMobDrawer;
mobDrawer.querySelector("#sb-mob-close").onclick=closeMobDrawer;
mobDrawer.querySelector("#mob-chat-room").onclick=()=>{closeMobDrawer();if(typeof window.wtOpenGlobalChat==="function")window.wtOpenGlobalChat();else location.href="/messages";};
mobDrawer.querySelector("#mob-quests").onclick=()=>{closeMobDrawer();if(typeof window.wtOpenQuests==="function")window.wtOpenQuests();else location.href="/scroll#fyp";};
mobDrawer.querySelector("#sbout-mob").onclick=async()=>{try{await getSb().auth.signOut()}catch(e){}location.href="/";};
mobDrawer.addEventListener("click",e=>{if(e.target.closest("a[href]"))closeMobDrawer();});

/* More menu toggles */
nav.querySelector("#sb-streaks-btn").onclick=()=>{
  nav.querySelector("#sbmenu").classList.remove("open");
  if(typeof window.wtOpenQuests==="function") window.wtOpenQuests();
  else location.href="/scroll#fyp";
};
nav.querySelector("#sb-studio-toggle").onclick=e=>{
  e.stopPropagation();
  if(nav.querySelector("#sbadmin")?.classList.contains("hidden")) checkStaffAndUnread();
  const btn=nav.querySelector("#sb-studio-toggle");
  const grp=nav.querySelector("#sb-studio-grp");
  btn.classList.toggle("open");
  grp.classList.toggle("open");
};
nav.querySelector("#sb-legal-toggle").onclick=e=>{
  e.stopPropagation();
  const btn=nav.querySelector("#sb-legal-toggle");
  const grp=nav.querySelector("#sb-legal-grp");
  btn.classList.toggle("open");
  grp.classList.toggle("open");
};

function mark(){
  const h=location.hash;
  let id=page;
  if(page==="home"||page==="scroll"){
    id=(h==="#following"||h==="#friends")?"following":"fyp";
  }else if(page==="upload"||page==="live"){
    id="upload";
  }else if(page==="messages"||page==="servers"){
    id="messages";
  }else if(page==="profile"||page==="activity"){
    id="profile";
  }
  nav.querySelectorAll(".it[data-id]").forEach(e=>e.classList.toggle("act",e.dataset.id===id));
}
mark();addEventListener("hashchange",mark);

function wireSmoothLinks(root){
  root.addEventListener("click",e=>{
    const a=e.target.closest("a[href]");
    if(!a || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const url=new URL(a.href,location.href);
    if(url.origin!==location.origin) return;
    if(url.pathname===location.pathname){
      closeSideDrawer();
      return;
    }
    e.preventDefault();
    closeSideDrawer();
    document.body.classList.add("wt-leaving");
    setTimeout(()=>{location.href=a.href;},160);
  });
}
wireSmoothLinks(nav);
wireSmoothLinks(sideDrawer);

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

/* Unified Side Drawer Controller */
let drawerMode="";
const isScrollFeed=(page==="scroll"||(page==="home"&&!!document.getElementById("feed")));
function closeSideDrawer(){
  drawerMode="";
  sideDrawer.classList.remove("open");
}
sideDrawer.querySelector("#sbdClose").onclick=closeSideDrawer;

async function loadScrollMessagesInto(container){
  const client=getSb();
  if(!client) return;
  const {data:sd}=await client.auth.getSession().catch(()=>({data:null}));
  const me=sd?.session?.user;
  if(!me) return;
  const sec=document.createElement("div");
  sec.className="sbd-sec";
  sec.textContent="Recent Messages";
  const listWrap=document.createElement("div");
  listWrap.style.cssText="display:flex;flex-direction:column;gap:6px";
  listWrap.innerHTML='<div style="padding:12px;text-align:center;color:var(--muted);font-size:13px">Loading…</div>';
  container.appendChild(sec);
  container.appendChild(listWrap);
  try{
    const [a,b,mRes]=await Promise.all([
      client.from("follows").select("following_id").eq("follower_id",me.id),
      client.from("follows").select("follower_id").eq("following_id",me.id),
      client.from("messages").select("sender_id,recipient_id,body,created_at").order("created_at",{ascending:false}).limit(50)
    ]);
    const mine=new Set((a.data||[]).map(r=>r.following_id));
    const friendIds=(b.data||[]).map(r=>r.follower_id).filter(id=>mine.has(id));
    const lastMsg={};
    (mRes.data||[]).forEach(m=>{
      const peer=m.sender_id===me.id?m.recipient_id:m.sender_id;
      if(peer&&!lastMsg[peer]) lastMsg[peer]=m;
    });
    const allIds=[...new Set([...Object.keys(lastMsg),...friendIds])].filter(id=>id&&id!==me.id);
    if(!allIds.length){
      listWrap.innerHTML='<div style="padding:10px;text-align:center;color:var(--muted);font-size:12.5px">No recent messages yet.</div>';
      return;
    }
    const {data:profs}=await client.from("profiles").select("id,username,display_name,avatar_url").in("id",allIds);
    const pMap=Object.fromEntries((profs||[]).map(p=>[p.id,p]));
    allIds.sort((x,y)=>(Date.parse(lastMsg[y]?.created_at||0)||0)-(Date.parse(lastMsg[x]?.created_at||0)||0));
    listWrap.innerHTML="";
    allIds.slice(0,20).forEach(pid=>{
      const p=pMap[pid]; if(!p) return;
      const lm=lastMsg[pid];
      let prevTxt=lm?lm.body:"@"+p.username;
      if(/^\[server_invite:/.test(prevTxt)) prevTxt="Sent a Server Invite";
      else if(/^\[game_invite:/.test(prevTxt)) prevTxt="Sent a Game Invite";
      else if(/^\[video_share:/.test(prevTxt)) prevTxt="Shared a video";
      else if(/^\[sticker/.test(prevTxt)) prevTxt="Sent a sticker";
      if(lm&&lm.sender_id===me.id) prevTxt="You: "+prevTxt;
      const init=esc((p.display_name||p.username||"U")[0].toUpperCase());
      const av=p.avatar_url?`style="background-image:url(${esc(p.avatar_url)})"`:"";
      const row=document.createElement("a");
      row.className="sbd-row";
      row.href="/messages#"+encodeURIComponent(pid);
      row.innerHTML=`<div class="sbd-av" ${av}>${p.avatar_url?"":init}</div><div class="sbd-meta"><b>${esc(p.display_name||p.username)}</b><small>${esc(prevTxt)}</small></div>`;
      listWrap.appendChild(row);
    });
  }catch{
    listWrap.innerHTML='<div style="padding:10px;color:var(--bad,#ef4444);font-size:12.5px">Could not load messages.</div>';
  }
}

async function loadScrollActivityInto(container){
  const client=getSb();
  if(!client) return;
  const {data:sd}=await client.auth.getSession().catch(()=>({data:null}));
  const me=sd?.session?.user;
  if(!me) return;
  const sec=document.createElement("div");
  sec.className="sbd-sec";
  sec.textContent="Recent Activity";
  const listWrap=document.createElement("div");
  listWrap.style.cssText="display:flex;flex-direction:column;gap:6px";
  listWrap.innerHTML='<div style="padding:12px;text-align:center;color:var(--muted);font-size:13px">Loading…</div>';
  container.appendChild(sec);
  container.appendChild(listWrap);
  try{
    const [myVidsRes,followersRes]=await Promise.all([
      client.from("videos").select("id,title").eq("user_id",me.id),
      client.from("follows").select("follower_id,created_at").eq("following_id",me.id).order("created_at",{ascending:false}).limit(15)
    ]);
    const myVids=myVidsRes.data||[];
    const vidMap=Object.fromEntries(myVids.map(v=>[v.id,v.title]));
    const vidIds=myVids.map(v=>v.id);
    const [likesRes,cmtsRes]=await Promise.all([
      vidIds.length?client.from("likes").select("video_id,user_id,created_at").in("video_id",vidIds).neq("user_id",me.id).order("created_at",{ascending:false}).limit(15):{data:[]},
      vidIds.length?client.from("comments").select("video_id,user_id,text,created_at").in("video_id",vidIds).neq("user_id",me.id).order("created_at",{ascending:false}).limit(15):{data:[]}
    ]);
    const evs=[];
    (followersRes.data||[]).forEach(f=>evs.push({type:"follow",uid:f.follower_id,at:f.created_at}));
    (likesRes.data||[]).forEach(l=>evs.push({type:"like",uid:l.user_id,vid:l.video_id,at:l.created_at}));
    (cmtsRes.data||[]).forEach(c=>evs.push({type:"comment",uid:c.user_id,vid:c.video_id,text:c.text,at:c.created_at}));
    evs.sort((x,y)=>new Date(y.at)-new Date(x.at));
    if(!evs.length){
      listWrap.innerHTML='<div style="padding:10px;text-align:center;color:var(--muted);font-size:12.5px">No recent activity yet.</div>';
      return;
    }
    const uids=[...new Set(evs.map(e=>e.uid))];
    const {data:profs}=await client.from("profiles").select("id,username,display_name,avatar_url").in("id",uids);
    const pMap=Object.fromEntries((profs||[]).map(p=>[p.id,p]));
    listWrap.innerHTML="";
    evs.slice(0,20).forEach(ev=>{
      const p=pMap[ev.uid]||{username:"user",display_name:"User"};
      const init=esc((p.display_name||p.username||"U")[0].toUpperCase());
      const av=p.avatar_url?`style="background-image:url(${esc(p.avatar_url)})"`:"";
      const desc=ev.type==="follow"?"started following you"
        :ev.type==="like"?`liked "${vidMap[ev.vid]||"your video"}"`
        :`commented: ${/^\[sticker/.test(ev.text||"")?"Sent a sticker":(ev.text||"")}`;
      const row=document.createElement("a");
      row.className="sbd-row";
      row.href=ev.vid?"/scroll#v="+encodeURIComponent(ev.vid):"/profile?u="+encodeURIComponent(p.username);
      row.innerHTML=`<div class="sbd-av" ${av}>${p.avatar_url?"":init}</div><div class="sbd-meta"><b>@${esc(p.username)}</b><small>${esc(desc)}</small></div>`;
      listWrap.appendChild(row);
    });
  }catch{
    listWrap.innerHTML='<div style="padding:10px;color:var(--bad,#ef4444);font-size:12.5px">Could not load activity.</div>';
  }
}

function openSideDrawer(kind, anchorEl){
  if(drawerMode===kind&&sideDrawer.classList.contains("open")){closeSideDrawer();return;}
  nav.querySelector("#sbmenu").classList.remove("open");
  drawerMode=kind;
  const isWide=(kind==="messages"||kind==="profile")&&isScrollFeed&&window.innerWidth>800;
  sideDrawer.classList.toggle("wide",isWide);
  if(window.innerWidth>800){
    const btn=anchorEl||nav.querySelector(`button[data-drawer="${kind}"]`);
    const rect=btn?btn.getBoundingClientRect():null;
    const estH=isWide?440:260;
    const topPos=rect?Math.max(12,Math.min(window.innerHeight-estH-12,rect.top-6)):80;
    sideDrawer.style.top=topPos+"px";
  }else{
    sideDrawer.style.top="";
  }
  sideDrawer.classList.add("open");
  const titleEl=sideDrawer.querySelector("#sbdTitle");
  const bodyEl=sideDrawer.querySelector("#sbdBody");
  bodyEl.innerHTML="";

  if(kind==="fyp"){
    titleEl.innerHTML='<span class="ms fill" style="color:var(--primary);font-size:18px">auto_awesome</span>Feeds';
    bodyEl.innerHTML=`
      <a class="sbd-action" href="/scroll#fyp">
        <span class="sbd-ico"><span class="ms fill">auto_awesome</span></span>
        <span class="sbd-txt"><b>For You</b><small>Personalized unwatched videos</small></span>
      </a>
      <a class="sbd-action" href="/scroll">
        <span class="sbd-ico"><span class="ms fill">explore</span></span>
        <span class="sbd-txt"><b>Explore</b><small>Browse all latest videos</small></span>
      </a>`;
  }else if(kind==="upload"){
    titleEl.innerHTML='<span class="ms fill" style="color:var(--primary)">add_box</span>Create &amp; Upload';
    bodyEl.innerHTML=`
      <a class="sbd-action" href="/upload#videos">
        <span class="sbd-ico"><span class="ms fill">videocam</span></span>
        <span class="sbd-txt"><b>Videos</b><small>Upload MP4, WebM, or MOV videos</small></span>
      </a>
      <a class="sbd-action" href="/upload#images">
        <span class="sbd-ico"><span class="ms fill">photo_library</span></span>
        <span class="sbd-txt"><b>Images</b><small>Upload photos or slideshows with sound</small></span>
      </a>
      <a class="sbd-action" href="/upload#studio">
        <span class="sbd-ico"><span class="ms fill">movie_edit</span></span>
        <span class="sbd-txt"><b>Video Editor &amp; Templates</b><small>CapCut-style editor, text on photos &amp; Sparta Remix</small></span>
      </a>
      <a class="sbd-action" href="/live">
        <span class="sbd-ico live"><span class="ms fill">sensors</span></span>
        <span class="sbd-txt"><b>Live</b><small>Start or watch screen-share live streams</small></span>
      </a>
      <a class="sbd-action" href="/upload#import">
        <span class="sbd-ico"><span class="ms fill">download</span></span>
        <span class="sbd-txt"><b>Import</b><small>Import TikTok posts, YouTube, or comment stickers</small></span>
      </a>`;
  }else if(kind==="following"){
    titleEl.innerHTML='<span class="ms fill" style="color:var(--primary)">group</span>Following &amp; Friends';
    bodyEl.innerHTML=`
      <a class="sbd-action" href="/scroll#following">
        <span class="sbd-ico"><span class="ms fill">person_check</span></span>
        <span class="sbd-txt"><b>Following</b><small>Videos from creators you follow</small></span>
      </a>
      <a class="sbd-action" href="/scroll#friends">
        <span class="sbd-ico"><span class="ms fill">group</span></span>
        <span class="sbd-txt"><b>Friends</b><small>Videos from mutual friends</small></span>
      </a>`;
  }else if(kind==="messages"){
    titleEl.innerHTML='<span class="ms fill" style="color:var(--primary)">chat_bubble</span>Messaging';
    bodyEl.innerHTML=`
      <a class="sbd-action" href="/messages">
        <span class="sbd-ico"><span class="ms fill">chat_bubble</span></span>
        <span class="sbd-txt"><b>Messages</b><small>Direct messages &amp; group chats</small></span>
      </a>
      <a class="sbd-action" href="/servers">
        <span class="sbd-ico"><span class="ms fill">hub</span></span>
        <span class="sbd-txt"><b>Servers</b><small>Channels, voice lounges &amp; custom emojis</small></span>
      </a>
      <button type="button" class="sbd-action" id="sbd-chat-room">
        <span class="sbd-ico"><span class="ms fill">public</span></span>
        <span class="sbd-txt"><b>Chat Room</b><small>Global chat room for everyone</small></span>
      </button>`;
    bodyEl.querySelector("#sbd-chat-room").onclick=()=>{
      closeSideDrawer();
      if(typeof window.wtOpenGlobalChat==="function") window.wtOpenGlobalChat();
      else location.href="/messages";
    };
    if(isScrollFeed&&window.innerWidth>800) loadScrollMessagesInto(bodyEl);
  }else if(kind==="profile"){
    titleEl.innerHTML='<span class="ms fill" style="color:var(--primary)">account_circle</span>Profile &amp; Activity';
    bodyEl.innerHTML=`
      <a class="sbd-action" href="/profile">
        <span class="sbd-ico"><span class="ms fill">account_circle</span></span>
        <span class="sbd-txt"><b>Profile</b><small>Your posts, bio, themes &amp; settings</small></span>
      </a>
      <a class="sbd-action" href="/activity">
        <span class="sbd-ico"><span class="ms fill">notifications</span></span>
        <span class="sbd-txt"><b>Activity</b><small>Likes, comments &amp; new followers</small></span>
      </a>`;
    if(isScrollFeed&&window.innerWidth>800) loadScrollActivityInto(bodyEl);
  }
}

window.wtOpenUploadMenu=()=>openSideDrawer("upload");
window.wtOpenSideDrawer=openSideDrawer;

nav.querySelectorAll("button[data-drawer]").forEach(btn=>{
  btn.onclick=e=>{
    e.stopPropagation();
    openSideDrawer(btn.dataset.drawer, btn);
  };
});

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
  if(sideDrawer.classList.contains("open")&&!sideDrawer.contains(e.target)&&!nav.contains(e.target)) closeSideDrawer();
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

nav.querySelector("#sbmore").onclick=e=>{e.stopPropagation();closeSideDrawer();if(nav.querySelector("#sbadmin")?.classList.contains("hidden"))checkStaffAndUnread();nav.querySelector("#sbmenu").classList.toggle("open");};
nav.querySelector("#sbout").onclick=async()=>{try{await getSb().auth.signOut()}catch(e){}location.href="/"};

/* /upload page mode switcher (#videos, #images, #import) */
if (page === "upload") {
  function initUploadModes() {
    const body = document.querySelector("#uploadPageMount .up-body");
    const titleEl = document.querySelector("#uploadPageMount .up-top h2");
    const dropEl = document.querySelector("#uploadPageMount .up-drop");
    const fileEl = document.getElementById("upFile");
    const ttRow = document.querySelector("#uploadPageMount .up-tt-row");
    const stkCard = document.querySelector("#uploadPageMount .up-tt-stk-card");
    const studioBox = document.getElementById("upStudioBox");
    if (!body || !dropEl || !fileEl || document.getElementById("upModeBar")) return false;

    const st = document.createElement("style");
    st.id = "up-mode-bar-css";
    st.textContent = `
      .up-mode-bar{display:flex;gap:8px;flex-wrap:wrap;margin-bottom:4px}
      .up-mode-pill{display:inline-flex;align-items:center;gap:6px;padding:8px 16px;border-radius:9999px;border:1px solid var(--md-sys-color-outline-variant,var(--surface));background:var(--surface);color:var(--text);font:inherit;font-size:13.5px;font-weight:600;cursor:pointer;text-decoration:none;transition:background .15s,color .15s}
      .up-mode-pill.act{background:var(--md-sys-color-secondary-container,var(--primary));color:var(--md-sys-color-on-secondary-container,var(--on-primary));border-color:transparent;font-weight:700}
    `;
    document.head.appendChild(st);

    const bar = document.createElement("div");
    bar.id = "upModeBar";
    bar.className = "up-mode-bar";
    bar.innerHTML = `
      <a class="up-mode-pill" data-mode="videos" href="#videos"><span class="ms" style="font-size:18px">videocam</span>Videos</a>
      <a class="up-mode-pill" data-mode="images" href="#images"><span class="ms" style="font-size:18px">photo_library</span>Images</a>
      <a class="up-mode-pill" data-mode="studio" href="#studio"><span class="ms" style="font-size:18px">movie_edit</span>Studio Editor</a>
      <a class="up-mode-pill" data-mode="import" href="#import"><span class="ms" style="font-size:18px">download</span>Import</a>
      <a class="up-mode-pill" href="/live"><span class="ms" style="font-size:18px;color:#f43f5e">sensors</span>Live</a>
    `;
    body.insertBefore(bar, body.firstChild);

    const applyMode = () => {
      const h = (location.hash || "").toLowerCase();
      const mode = h === "#images" ? "images" : h === "#import" ? "import" : h === "#studio" ? "studio" : "videos";
      bar.querySelectorAll(".up-mode-pill[data-mode]").forEach(a => a.classList.toggle("act", a.dataset.mode === mode));
      const dropB = dropEl.querySelector("b");
      const dropSpan = dropEl.querySelector("span");
      if (mode === "studio") {
        if (titleEl) titleEl.textContent = "WebTok Studio & Templates";
        dropEl.style.display = "none";
        if (studioBox) studioBox.style.display = "";
        if (ttRow) ttRow.style.display = "none";
        if (stkCard) stkCard.style.display = "none";
      } else if (mode === "images") {
        if (titleEl) titleEl.textContent = "Upload images";
        fileEl.accept = "image/jpeg,image/png,image/webp,image/gif";
        if (dropB) dropB.textContent = "Choose images to upload";
        if (dropSpan) dropSpan.textContent = "JPG, PNG, WebP, or GIF · Select multiple photos · Edit & add text in Studio";
        dropEl.style.display = "";
        if (studioBox) studioBox.style.display = "";
        if (ttRow) ttRow.style.display = "none";
        if (stkCard) stkCard.style.display = "none";
      } else if (mode === "import") {
        if (titleEl) titleEl.textContent = "Import from TikTok & Stickers";
        dropEl.style.display = "none";
        if (studioBox) studioBox.style.display = "none";
        if (ttRow) ttRow.style.display = "";
        if (stkCard) stkCard.style.display = "";
      } else {
        if (titleEl) titleEl.textContent = "Upload videos";
        fileEl.accept = "video/mp4,video/webm,video/quicktime";
        if (dropB) dropB.textContent = "Choose videos to upload";
        if (dropSpan) dropSpan.textContent = "MP4, WebM, or MOV · Edit in Studio · Add transitions, text, sounds & templates";
        dropEl.style.display = "";
        if (studioBox) studioBox.style.display = "";
        if (ttRow) ttRow.style.display = "none";
        if (stkCard) stkCard.style.display = "none";
      }
    };
    applyMode();
    addEventListener("hashchange", applyMode);
    return true;
  }
  const mount = document.getElementById("uploadPageMount");
  if (mount && !initUploadModes()) {
    const mo = new MutationObserver(() => { if (initUploadModes()) mo.disconnect(); });
    mo.observe(mount, { childList: true, subtree: true });
  }
}
})();
