import { T } from "./texts.js?v=57";
import { esc, labels, RESIDENCE, isTest, photoUrl, AMENITIES } from "./util.js?v=57";

const IC = {
  pin: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s7-6.5 7-12a7 7 0 0 0-14 0c0 5.5 7 12 7 12z"/><circle cx="12" cy="10" r="2.5"/></svg>',
  bed: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 18V7M3 14h18v4M21 14v-2a3 3 0 0 0-3-3h-7v5"/><circle cx="7" cy="11" r="1.6"/></svg>',
  door: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 21V4a1 1 0 0 1 1-1h12a1 1 0 0 1 1 1v17M3 21h18"/><circle cx="15" cy="12" r=".8"/></svg>',
  cam: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/></svg>',
  home: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z"/></svg>',
  ok: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="m8.5 12.5 2.5 2.5 4.5-5"/></svg>',
  err: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 7.5v5.5"/><circle cx="12" cy="16.5" r=".5"/></svg>',
  info: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 11v5.5"/><circle cx="12" cy="7.5" r=".5"/></svg>',
};

/* ---------- toasts ---------- */
export function toast(msg, type = "info") {
  const box = document.getElementById("toasts");
  if (!box) return;
  const el = document.createElement("div");
  el.className = "toast " + (type === "err" ? "err" : type === "ok" ? "ok" : "");
  el.innerHTML = `${type === "err" ? IC.err : type === "ok" ? IC.ok : IC.info}<span>${esc(msg)}</span><button type="button" aria-label="إغلاق">✕</button>`;
  el.querySelector("button").onclick = () => el.remove();
  box.appendChild(el);
  requestAnimationFrame(() => el.classList.add("show"));
  setTimeout(() => { el.classList.remove("show"); setTimeout(() => el.remove(), 400); }, 4200);
}

/* ---------- confirm modal ---------- */
export function confirmDialog({ title, body, yes, no }) {
  return new Promise((resolve) => {
    const m = document.getElementById("modal");
    document.getElementById("modalTitle").textContent = title;
    document.getElementById("modalBody").textContent = body;
    const yesBtn = document.getElementById("modalYes");
    const noBtn = document.getElementById("modalNo");
    yesBtn.textContent = yes || T.js.ui_yes || "تأكيد";
    noBtn.textContent = no || T.js.ui_no || "إلغاء";
    m.hidden = false;
    requestAnimationFrame(() => m.classList.add("open"));
    const done = (v) => {
      m.classList.remove("open");
      setTimeout(() => { m.hidden = true; }, 250);
      yesBtn.onclick = noBtn.onclick = null;
      resolve(v);
    };
    yesBtn.onclick = () => done(true);
    noBtn.onclick = () => done(false);
    m.onclick = (e) => { if (e.target === m) done(false); };
  });
}

export function card(l, opts = {}) {
  const np = (l.photos || []).length;
  const cover = np ? `<img class="p1" src="${photoUrl(l.photos[0])}" alt="${esc(l.title)}" loading="lazy" decoding="async">${np > 1 ? `<img class="p2" src="${photoUrl(l.photos[1])}" alt="" loading="lazy" decoding="async">` : ""}` : `<span class="nophoto">${T.js.ui_01}</span>`;
  const onAms = AMENITIES.filter(([k]) => (l.amenities || {})[k] === true);
  const ams = onAms.slice(0, 3).map(([, label]) => `<i>${label}</i>`).join("") + (onAms.length > 3 ? `<i class="more">+${onAms.length - 3}</i>` : "");
  const showTags = opts.status || isTest(l);
  return `<div class="lcard${opts.clickable ? " clickable" : ""}${l.featured ? " featured" : ""}"${opts.clickable ? ` data-open="${l.id}"` : ""}>
    <div class="limg">${cover}${l.featured ? `<span class="fbadge">★ ${T.featured.badge}</span>` : ""}
      <span class="rbadge">${esc(RESIDENCE[l.residence_type] || "")}</span>
      ${np > 1 ? `<span class="pcount">${IC.cam}${np}</span>` : ""}
      <span class="pricepill">${esc(l.price_egp)}<small>${T.js.listings_28}</small></span>
    </div>
    <div class="lbody">
      <b>${esc(l.title)}</b>
      <div class="lloc">${IC.pin}<span>${esc(l.area)}</span></div>
      <div class="lfacts">
        <span>${IC.home}${esc(l.type)}</span>
        ${l.beds_available ? `<span>${IC.bed}${esc(l.beds_available)} ${T.js.ui_02}</span>` : ""}
        ${l.rooms ? `<span>${IC.door}${esc(l.rooms)} ${T.js.ui_03}</span>` : ""}
      </div>
      ${ams ? `<div class="lams">${ams}</div>` : ""}
      ${showTags ? `<div class="tags">
        ${opts.status ? `<span class="tag ${l.status}">${labels[l.status]}</span>` : ""}
        ${isTest(l) ? `<span class="tag test">${T.js.listings_27}</span>` : ""}
      </div>` : ""}
      ${(opts.note || opts.admin) && l.admin_note ? `<div class="adminnote">ملاحظة الإدارة: ${esc(l.admin_note)}</div>` : ""}
      ${opts.clickable ? `<div class="open-hint">${T.js.ui_04}</div>` : ""}
      ${opts.owner ? `<div class="actions">
        ${l.status === "approved" ? `<button class="reject" data-pause="${l.id}">${T.js.ui_05}</button>` : ""}
        ${l.status === "paused" ? `<button class="approve" data-resume="${l.id}">${T.js.ui_06}</button>` : ""}
        <button class="ghost" data-edit="${l.id}">تعديل</button>
        <button class="reject" data-del="${l.id}">${T.js.ui_07}</button>
      </div>` : ""}
      ${opts.feature ? `<div class="actions"><button class="${l.featured ? "unfeat" : "feat"}" data-feature="${l.id}" data-on="${l.featured ? "0" : "1"}">${l.featured ? T.featured.off : T.featured.on}</button></div>` : ""}
      ${opts.admin ? `<div class="actions">
        <button class="approve" data-approve="${l.id}">${T.js.ui_08}</button>
        <button class="reject" data-reject="${l.id}">${T.js.admin_10}</button>
        <button class="ghost" data-edit="${l.id}">تعديل</button>
      </div>` : ""}
    </div>
  </div>`;
}

export function amenityGrid(l) {
  const a = l.amenities || {};
  const rows = AMENITIES.map(([k, label]) => {
    const on = a[k] === true;
    return `<div class="am ${on ? "on" : "off"}"><span class="dot"></span>${label}<small>${on ? T.js.ui_09 : T.js.ui_10}</small></div>`;
  }).join("");
  const other = l.other_amenities ? `<div class="am other"><span class="dot"></span>${T.js.ui_11}<small>${esc(l.other_amenities)}</small></div>` : "";
  return `<div class="amgrid">${rows}${other}</div>`;
}
