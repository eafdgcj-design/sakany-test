import { T } from "./texts.js?v=57";
import { db } from "./db.js?v=57";
import { $, esc, labels, reqLabels, RESIDENCE, MOVE_IN, AMENITIES, isTest, fmtDate, photoUrl, normPhone } from "./util.js?v=57";
import { state, rerender } from "./state.js?v=57";
import { card, amenityGrid, toast } from "./ui.js?v=57";
import { viewingHtml, bindViewing } from "./viewing.js?v=57";

const EMPTY_ICON = '<svg class="empty-ic" viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 30L32 10l24 20"/><path d="M14 26v28h36V26"/><path d="M26 54V38a6 6 0 0 1 12 0v16"/></svg>';
const SHIELD_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/><path d="M9 12l2 2 4-4"/></svg>';

let cache = { ts: 0, data: null };

export async function loadHome(force = false) {
  if (cache.data && !force && Date.now() - cache.ts < 60000) { renderHome(); return; }
  const { data, error } = await db.from("listings").select("*").eq("status", "approved").order("featured", { ascending: false }).order("featured_at", { ascending: false, nullsFirst: false }).order("created_at");
  if (error) {
    $("resCount").textContent = "";
    $("listings").innerHTML = `<div class="empty rich">${EMPTY_ICON}<b>${T.js.listings_01}</b><button type="button" class="ghost" id="retryHome">إعادة المحاولة</button></div>`;
    const rb = $("retryHome");
    if (rb) rb.onclick = () => loadHome(true);
    return;
  }
  cache = { ts: Date.now(), data: data || [] };
  renderHome();
}

export function renderHome() {
  if (!cache.data) { loadHome(); return; }
  const area = $("fArea").value, type = $("fType").value, res = $("fRes").value, max = +$("fPrice").value || null;
  const beds = +($("fBeds")?.value || 0) || null;
  const shown = cache.data.filter((l) =>
    (!area || l.area === area) && (!type || l.type === type) && (!res || l.residence_type === res)
    && (!max || l.price_egp <= max) && (!beds || (Number(l.beds_available) || 0) >= beds));
  const filtered = !!(area || type || res || max || beds);
  $("resCount").textContent = shown.length ? shown.length + " نتيجة" : "";
  $("listings").innerHTML = shown.length
    ? shown.map((l) => card(l, { clickable: true })).join("")
    : `<div class="empty rich">${EMPTY_ICON}<b>${T.js.listings_02}</b><p>${T.js.listings_03}</p>${filtered ? `<button type="button" class="ghost" id="resetFilters">مسح الفلاتر</button>` : ""}</div>`;
  const rf = $("resetFilters");
  if (rf) rf.onclick = () => { ["fArea", "fType", "fRes", "fPrice", "fBeds"].forEach((id) => { const el = $(id); if (el) el.value = ""; }); $("fArea").dispatchEvent(new Event("change")); };
  bindOpen();
}

export function bindOpen() {
  document.querySelectorAll("[data-open]").forEach((el) => (el.onclick = (e) => {
    if (e.target.closest("button")) return;
    state.listingId = el.dataset.open; state.view = "listing"; rerender();
    window.scrollTo(0, 0);
  }));
}

export async function loadListing() {
  const box = $("listingDetail");
  box.innerHTML = `<div class="card listing-detail"><div class="dskel"><i></i><i></i><i></i></div></div>`;
  const { data: l, error } = await db.from("listings").select("*").eq("id", state.listingId).maybeSingle();
  if (error || !l) { box.innerHTML = `<div class="empty">${T.js.listings_05}</div>`; return; }
  state.listing = l;
  const u = state.user;
  const isStudent = u && state.profile?.account_type !== "provider";
  let mine = null, contact = null;
  if (u && isStudent) {
    const { data } = await db.from("interest_requests").select("*").eq("listing_id", l.id).eq("student_id", u.id).maybeSingle();
    mine = data;
    if (mine && mine.status === "accepted") {
      const { data: c } = await db.rpc("get_listing_contact", { p_listing_id: l.id });
      contact = Array.isArray(c) ? c[0] : c;
    }
  }
  const gallery = (l.photos && l.photos.length)
    ? `<div class="gallery n${Math.min(l.photos.length, 5)}">${l.photos.map((p, i) => `<img src="${photoUrl(p)}" alt="${esc(l.title)}" ${i === 0 ? 'fetchpriority="high"' : ''} decoding="async">`).join("")}${l.photos.length > 1 ? `<span class="gcount">${l.photos.length} صور</span>` : ""}${l.photos.length > 5 ? `<button type="button" class="gall" id="gallAll">عرض كل الصور (${l.photos.length})</button>` : ""}</div>`
    : `<div class="limg big"><span>${T.js.listings_06}</span></div>`;

  let interestHtml = "";
  if (!u) {
    interestHtml = `<p class="hint">${T.js.listings_07}</p>
      <button class="full primary" data-view="auth">${T.js.listings_08}</button>`;
  } else if (!isStudent) {
    interestHtml = `<p class="hint">${T.js.listings_09}</p>`;
  } else if (mine) {
    interestHtml = `<div class="mystate">${T.js.listings_10} <b>${reqLabels[mine.status] || mine.status}</b></div>
      ${mine.beds_requested ? `<div class="hint">${T.js.listings_11} ${esc(mine.beds_requested)}</div>` : ""}
      ${mine.move_in ? `<div class="hint">${T.js.listings_12} ${esc(MOVE_IN[mine.move_in] || mine.move_in)}</div>` : ""}
      ${mine.note ? `<div class="hint">${T.js.listings_13} ${esc(mine.note)}</div>` : ""}
      ${contact ? `<div class="contactbox">
          <b>${T.js.listings_14}</b>
          ${contact.contact_name ? `<div>${esc(contact.contact_name)}</div>` : ""}
          <div class="contact-actions">
            ${contact.phone ? `<a class="btn wa" href="tel:+${normPhone(contact.phone)}">${T.js.account_12}</a>` : ""}
            ${contact.whatsapp || contact.phone ? `<a class="btn wa" target="_blank" rel="noopener" href="https://wa.me/${normPhone(contact.whatsapp || contact.phone)}">${T.js.account_13}</a>` : ""}
          </div></div>` : (mine.status === "accepted" ? `<div class="hint">${T.js.listings_15}</div>` : "")}`;
  } else {
    const { data: cfg } = await db.from("platform_settings").select("value").eq("key", "max_interest_requests_per_student").maybeSingle();
    const limit = Math.max(1, parseInt(cfg?.value || "1", 10) || 1);
    const { count: openCount } = await db.from("interest_requests").select("id", { count: "exact", head: true }).eq("student_id", u.id).in("status", ["pending", "accepted"]);
    if ((openCount || 0) >= limit) {
      interestHtml = `<div class="notice">${T.js.listings_16}${limit} ${T.js.listings_17} "${T.js.listings_18}".</div>`;
    } else {
    const bedOptions = Array.from({ length: Math.max(1, l.beds_available || 1) }, (_, i) => `<option value="${i + 1}">${i + 1}</option>`).join("");
    const isFlat = l.type === T.js.listings_20;
    interestHtml = `<form id="interestForm">
      <label>${T.js.listings_19}
        <select id="reqBeds">
          ${bedOptions}
          ${isFlat ? `<option value="0">${T.js.listings_21}</option>` : ""}
        </select>
      </label>
      <label>${T.js.listings_22}
        <select id="reqMove">${Object.entries(MOVE_IN).map(([k, v]) => `<option value="${k}">${v}</option>`).join("")}</select>
      </label>
      <label>${T.js.listings_23}<textarea id="interestNote" rows="2" placeholder="${T.js.listings_24}"></textarea></label>
      <button type="submit" class="full primary">${T.js.listings_25}</button>
    </form>`;
    }
  }

  box.innerHTML = `<div class="card listing-detail">
    <button class="link back" data-view="home">${T.js.listings_26}</button>
    ${gallery}
    <div class="dgrid">
    <div class="dmain">
    <h2>${esc(l.title)}</h2>
    <div class="tags">
      ${l.featured ? `<span class="tag featured">★ ${T.featured.badge}</span>` : ""}
      <span class="tag">${esc(l.area)}</span>
      <span class="tag type">${esc(l.type)}</span>
      <span class="tag res">${esc(RESIDENCE[l.residence_type] || "")}</span>
      ${l.status !== "approved" ? `<span class="tag ${l.status}">${labels[l.status]}</span>` : ""}
      ${isTest(l) ? `<span class="tag test">${T.js.listings_27}</span>` : ""}
    </div>
    <div class="facts">
      <span>${T.js.listings_29} <b>${esc(l.beds_available ?? 1)}</b></span>
      ${l.rooms ? `<span>${T.js.listings_30} <b>${esc(l.rooms)}</b></span>` : ""}
      <span>${T.js.listings_31} ${fmtDate(l.created_at)}</span>
    </div>
    <p class="details">${l.details ? esc(l.details) : T.js.listings_32}</p>
    <h3 class="sec-t">${T.js.listings_33}</h3>
    ${amenityGrid(l)}
    <h3 class="sec-t">${T.js.listings_37}</h3>
    <div class="locbox"><div class="locic"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s7-6.5 7-12a7 7 0 0 0-14 0c0 5.5 7 12 7 12z"/><circle cx="12" cy="10" r="2.5"/></svg></div><div><b>${esc(l.area)}</b><span>دمنهور، البحيرة</span></div><a class="btn" target="_blank" rel="noopener" href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(l.area + " دمنهور")}">افتح في الخرائط</a></div>
    ${isTest(l) ? `<div class="notice">${T.js.listings_34}</div>` : ""}
    </div>
    <aside class="dside">
    <div class="price big">${esc(l.price_egp)} <small>${T.js.listings_28}</small></div>
    <h3 class="sec-t">${T.js.admin_05}</h3>
    ${interestHtml}
    <p class="msg" id="interestMsg"></p>
    ${viewingHtml(l.id, l.title, false)}
    <p class="policy">${SHIELD_ICON}<span>${T.js.listings_35}</span></p>
    </aside>
    </div>
  </div>`;
  document.querySelectorAll("#listingDetail [data-view]").forEach((b) => (b.onclick = () => { state.view = b.dataset.view; rerender(); window.scrollTo(0, 0); }));
  bindViewing(box);
  const ga = $("gallAll");
  if (ga) ga.onclick = () => { const first = document.querySelector("#listingDetail .gallery img"); if (first) first.click(); };
  const f = $("interestForm");
  if (f) f.onsubmit = sendInterest;
}

export async function sendInterest(e) {
  e.preventDefault();
  const beds = +$("reqBeds").value;
  const btn = e.target.querySelector("button[type=submit]");
  if (btn) { btn.disabled = true; btn.textContent = T.js.app_11; }
  const whole = beds === 0;
  const { error } = await db.from("interest_requests").insert({
    listing_id: state.listingId,
    student_id: state.user.id,
    beds_requested: whole ? (Number(state.listing?.beds_available) || null) : beds,
    whole_apartment: whole,
    move_in: $("reqMove").value,
    note: $("interestNote").value.trim() || null,
  });
  if (error) {
    $("interestMsg").textContent = T.js.listings_36 + error.message;
    $("interestMsg").className = "msg err";
    if (btn) { btn.disabled = false; btn.textContent = T.js.listings_25; }
    return;
  }
  toast(T.js.toast_interest_sent, "ok");
  loadListing();
}

/* ---------- photo compression before upload ----------
   Phone cameras give 3–8 MB photos and the site serves the original file
   to every visitor, so shrink each photo to max 1600px and re-encode it as
   JPEG until it is at or under ~300 KB. Anything that cannot be decoded
   (HEIC on older browsers, corrupt files) is uploaded untouched, exactly as
   before, and a result that would not be smaller is discarded. */
const PHOTO_MAX_BYTES = 300 * 1024;
const PHOTO_MAX_DIM = 1600;
const PHOTO_TYPES = /^image\/(jpeg|jpg|png|webp)$/i;

function canvasToBlob(canvas, quality) {
  return new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
}

function decodeFallback(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("decode")); };
    img.src = url;
  });
}

async function decodePhoto(file) {
  if (typeof createImageBitmap === "function") {
    try {
      const bmp = await createImageBitmap(file, { imageOrientation: "from-image" });
      return { src: bmp, w: bmp.width, h: bmp.height, close: () => bmp.close && bmp.close() };
    } catch { /* fall through to the <img> path */ }
  }
  const img = await decodeFallback(file);
  return { src: img, w: img.naturalWidth, h: img.naturalHeight, close: () => {} };
}

export async function compressPhoto(file) {
  if (!file || !PHOTO_TYPES.test(file.type || "")) return null;
  if (file.size <= PHOTO_MAX_BYTES) return null;
  let decoded;
  try { decoded = await decodePhoto(file); } catch { return null; }
  if (!decoded.w || !decoded.h) { decoded.close(); return null; }
  const scale = Math.min(1, PHOTO_MAX_DIM / Math.max(decoded.w, decoded.h));
  let w = Math.max(1, Math.round(decoded.w * scale));
  let h = Math.max(1, Math.round(decoded.h * scale));
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  if (!ctx) { decoded.close(); return null; }
  let blob = null;
  for (let round = 0; round < 3; round++) {
    canvas.width = w;
    canvas.height = h;
    ctx.fillStyle = "#fff"; /* JPEG has no alpha channel */
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(decoded.src, 0, 0, w, h);
    for (const q of [0.82, 0.72, 0.62, 0.55]) {
      blob = await canvasToBlob(canvas, q);
      if (!blob) break;
      if (blob.size <= PHOTO_MAX_BYTES) break;
    }
    if (blob && blob.size <= PHOTO_MAX_BYTES) break;
    w = Math.max(1, Math.round(w * 0.8));
    h = Math.max(1, Math.round(h * 0.8));
  }
  decoded.close();
  if (!blob || blob.size >= file.size) return null;
  const base = ((file.name || "photo").replace(/\.[^.]+$/, "").slice(0, 40)) || "photo";
  return new File([blob], base + ".jpg", { type: "image/jpeg", lastModified: Date.now() });
}

export async function uploadPhotos(files) {
  const paths = [];
  for (const original of files) {
    let f = original;
    try {
      const smaller = await compressPhoto(original);
      if (smaller) f = smaller;
    } catch { /* upload the original */ }
    const ext = (f.name.split(".").pop() || "jpg").toLowerCase().replace(/[^a-z0-9]/g, "");
    const path = `${state.user.id}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
    const { error } = await db.storage.from("listings").upload(path, f, { cacheControl: "3600", upsert: false });
    if (!error) paths.push(path);
  }
  return paths;
}
