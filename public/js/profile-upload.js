/* Profile page: open the M3 Upload side menu (Videos, Images, Live, Import) */
(function () {
  function ensureProfileUploadDrawer() {
    let drawer = document.getElementById("prof-upload-drawer");
    let backdrop = document.getElementById("prof-upload-backdrop");
    if (drawer && backdrop) return { drawer, backdrop };

    const st = document.createElement("style");
    st.textContent = `
      #prof-upload-backdrop{position:fixed;inset:0;background:rgba(0,0,0,.38);backdrop-filter:blur(2px);z-index:80;opacity:0;pointer-events:none;transition:opacity .18s ease}
      #prof-upload-backdrop.open{opacity:1;pointer-events:auto}
      #prof-upload-drawer{position:fixed;top:0;bottom:0;left:0;width:min(328px,90vw);z-index:81;background:var(--md-sys-color-surface-container-low,var(--bg));border-right:1px solid var(--md-sys-color-outline-variant,var(--surface));border-radius:0 28px 28px 0;box-shadow:12px 0 36px rgba(0,0,0,.28);display:flex;flex-direction:column;transform:translateX(-110%);transition:transform .24s cubic-bezier(.2,.9,.3,1.08)}
      #prof-upload-drawer.open{transform:translateX(0)}
      .pud-head{display:flex;align-items:center;justify-content:space-between;padding:18px 16px 12px;border-bottom:1px solid var(--md-sys-color-outline-variant,var(--surface))}
      .pud-head h3{margin:0;font-size:18px;font-weight:700;display:flex;align-items:center;gap:8px;color:var(--text)}
      .pud-close{width:36px;height:36px;border-radius:9999px;border:0;background:transparent;color:var(--text);display:grid;place-items:center;cursor:pointer}
      .pud-close:hover{background:color-mix(in srgb,var(--text) 10%,transparent)}
      .pud-body{padding:12px;display:flex;flex-direction:column;gap:8px;overflow-y:auto}
      .pud-it{display:flex;align-items:center;gap:12px;padding:12px 14px;border-radius:20px;border:1px solid var(--md-sys-color-outline-variant,transparent);background:var(--md-sys-color-surface-container,var(--surface));color:var(--text);text-decoration:none;transition:background .15s,transform .15s}
      .pud-it:hover{background:var(--md-sys-color-surface-container-high,var(--card));transform:translateX(2px)}
      .pud-ico{width:40px;height:40px;border-radius:14px;background:var(--md-sys-color-secondary-container,var(--card));color:var(--md-sys-color-on-secondary-container,var(--primary));display:grid;place-items:center;flex-shrink:0}
      .pud-ico.live{background:rgba(225,29,72,.16);color:#f43f5e}
      .pud-txt b{display:block;font-size:14px;font-weight:700}
      .pud-txt small{display:block;font-size:12px;color:var(--muted);margin-top:1px}
    `;
    document.head.appendChild(st);

    backdrop = document.createElement("div");
    backdrop.id = "prof-upload-backdrop";
    drawer = document.createElement("aside");
    drawer.id = "prof-upload-drawer";
    drawer.setAttribute("aria-label", "Upload options");
    drawer.innerHTML = `
      <div class="pud-head">
        <h3><span class="ms fill" style="color:var(--primary)">add_box</span>Create &amp; Upload</h3>
        <button type="button" class="pud-close" id="pudClose" aria-label="Close"><span class="ms">close</span></button>
      </div>
      <div class="pud-body">
        <a class="pud-it" href="/upload#videos">
          <span class="pud-ico"><span class="ms fill">videocam</span></span>
          <span class="pud-txt"><b>Videos</b><small>Upload MP4, WebM, or MOV videos</small></span>
        </a>
        <a class="pud-it" href="/upload#images">
          <span class="pud-ico"><span class="ms fill">photo_library</span></span>
          <span class="pud-txt"><b>Images</b><small>Upload photos or slideshows with sound</small></span>
        </a>
        <a class="pud-it" href="/live">
          <span class="pud-ico live"><span class="ms fill">sensors</span></span>
          <span class="pud-txt"><b>Live</b><small>Start or watch screen-share live streams</small></span>
        </a>
        <a class="pud-it" href="/upload#import">
          <span class="pud-ico"><span class="ms fill">download</span></span>
          <span class="pud-txt"><b>Import</b><small>Import TikTok posts, YouTube, or comment stickers</small></span>
        </a>
      </div>`;
    document.body.appendChild(backdrop);
    document.body.appendChild(drawer);

    const close = () => {
      backdrop.classList.remove("open");
      drawer.classList.remove("open");
    };
    backdrop.onclick = close;
    drawer.querySelector("#pudClose").onclick = close;
    return { drawer, backdrop };
  }

  function openUploadMenu(e) {
    if (e) e.stopPropagation();
    if (typeof window.wtOpenUploadMenu === "function") {
      window.wtOpenUploadMenu();
      return;
    }
    const { drawer, backdrop } = ensureProfileUploadDrawer();
    backdrop.classList.add("open");
    drawer.classList.add("open");
  }

  if (typeof $ === "function") {
    if ($("openUpload")) $("openUpload").onclick = openUploadMenu;
    if ($("btn-upload-acct")) {
      $("btn-upload-acct").innerHTML = '<span class="ms" style="font-size:18px">upload</span>Upload';
      $("btn-upload-acct").onclick = openUploadMenu;
    }
  }
})();
