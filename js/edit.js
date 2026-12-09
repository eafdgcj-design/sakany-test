// Listing edit page: the provider fixes their own listing, the admin fixes any listing.
// An owner edit goes back to "pending" (the database trigger enforces it); an admin edit keeps the status.
import { db } from "./db.js?v=57";
import { $, esc, AMENITIES, AREAS, RESIDENCE, photoUrl } from "./util.js?v=57";
import { state, rerender } from "./state.js?v=57";
import { toast } from "./ui.js?v=57";
import { uploadPhotos } from "./listings.js?v=57";

let editing = null;

export async function loadEdit() {
  const box = $("editWrap");
  box.innerHTML = `<div class="card"><div class="dskel"><i></i><i></i><i></i></div></div>`;
  const { data: l, error } = await db.from("listings").select("*").eq("id", state.listingId).maybeSingle();
  if (error || !l) { box.innerHTML = `<div class="card"><div class="empty">الإعلان غير موجود أو مش متاح للتعديل.</div></div>`; return; }
  editing = l;
  const admin = state.profile?.role === "admin";
  const a = l.amenities || {};
  box.innerHTML = `<div class="card">
    <button class="link back" data-view="${admin ? "admin" : "add"}">← رجوع</button>
    <h2>تعديل الإعلان</h2>
    <p class="hint">${admin ? "تعديل الإدارة بيحافظ على حالة الإعلان." : "أي تعديل بيرجّع الإعلان لمراجعة الإدارة قبل ما يظهر تاني."}</p>
    <form id="editForm">
      <label>عنوان الإعلان<input id="edTitle" required minlength="3" maxlength="120" value="${esc(l.title)}"></label>
      <div class="cols">
        <label>نوع السكن<select id="edType">${["شقة كاملة", "غرفة", "سرير"].map((t) => `<option ${l.type === t ? "selected" : ""}>${t}</option>`).join("")}</select></label>
        <label>المنطقة<select id="edArea">${AREAS.map((x) => `<option ${l.area === x ? "selected" : ""}>${x}</option>`).join("")}</select></label>
        <label>السعر الشهري للسرير (جنيه)<input type="number" id="edPrice" required min="1" value="${esc(l.price_egp)}"></label>
      </div>
      <div class="cols">
        <label>نوع الإقامة<select id="edRes">${Object.entries(RESIDENCE).map(([k, v]) => `<option value="${k}" ${l.residence_type === k ? "selected" : ""}>${v}</option>`).join("")}</select></label>
        <label>عدد الأسرة المتاحة<input type="number" id="edBeds" min="1" max="30" value="${esc(l.beds_available ?? 1)}"></label>
        <label>عدد الغرف<input type="number" id="edRooms" min="1" max="20" value="${esc(l.rooms ?? "")}"></label>
      </div>
      <label>تفاصيل<textarea id="edDetails" rows="3">${esc(l.details || "")}</textarea></label>
      <fieldset class="amenities">
        <legend>المرافق</legend>
        <div class="amgrid form">
          ${AMENITIES.map(([k, label]) => `<label class="amchk"><input type="checkbox" data-eam="${k}" ${a[k] ? "checked" : ""}><span>${label}</span></label>`).join("")}
        </div>
        <label>مرافق أخرى<input id="edOther" value="${esc(l.other_amenities || "")}"></label>
      </fieldset>
      <div class="field">
        <span>الصور الحالية</span>
        ${(l.photos || []).length ? `<div class="rmthumbs">${l.photos.map((p) => `<label class="rmthumb"><img src="${photoUrl(p)}" alt=""><input type="checkbox" data-keep="${esc(p)}" checked><span>إبقاء</span></label>`).join("")}</div>` : `<p class="hint">لا توجد صور.</p>`}
        <label class="filepick" for="edPhotos"><span class="fic" aria-hidden="true">+</span><span class="ftx"><b>أضف صور</b><small>JPG أو PNG</small></span></label>
        <input type="file" id="edPhotos" accept="image/*" multiple hidden>
      </div>
      <button type="submit" class="full primary">حفظ التعديلات</button>
      <p class="msg" id="edMsg"></p>
    </form>
  </div>`;
  box.querySelectorAll("[data-view]").forEach((b) => (b.onclick = () => { state.view = b.dataset.view; rerender(); window.scrollTo(0, 0); }));
  $("editForm").onsubmit = saveEdit;
}

export async function saveEdit(e) {
  e.preventDefault();
  const btn = e.target.querySelector("button[type=submit]");
  const msg = $("edMsg");
  btn.disabled = true; btn.textContent = "جارٍ الحفظ…";
  const files = Array.from($("edPhotos").files || []);
  const added = files.length ? await uploadPhotos(files) : [];
  const kept = Array.from(document.querySelectorAll("[data-keep]")).filter((c) => c.checked).map((c) => c.dataset.keep);
  const amenities = {};
  document.querySelectorAll("[data-eam]").forEach((c) => (amenities[c.dataset.eam] = c.checked));
  const patch = {
    title: $("edTitle").value.trim(),
    type: $("edType").value,
    area: $("edArea").value,
    price_egp: +$("edPrice").value,
    residence_type: $("edRes").value,
    beds_available: +$("edBeds").value || 1,
    rooms: +$("edRooms").value || null,
    details: $("edDetails").value.trim() || null,
    amenities,
    other_amenities: $("edOther").value.trim() || null,
    photos: [...kept, ...added],
  };
  const { error } = await db.from("listings").update(patch).eq("id", editing.id);
  btn.disabled = false; btn.textContent = "حفظ التعديلات";
  if (error) { msg.textContent = "تعذر حفظ التعديلات: " + error.message; msg.className = "msg err"; return; }
  toast(state.profile?.role === "admin" ? "تم تحديث الإعلان" : "تم تحديث الإعلان وسيراجعه فريق الإدارة مرة أخرى", "ok");
  state.view = state.profile?.role === "admin" ? "admin" : "add";
  rerender();
  window.scrollTo(0, 0);
}
