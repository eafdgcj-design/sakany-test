// شريك سكن: student roommate ads (Base44 parity).
// Students and admins see the contact numbers; providers and guests never do.
import { db } from "./db.js?v=57";
import { $, esc, fmtDate, photoUrl, AREAS, POST_KIND, GENDER, POST_STATUS, waLink, telLink } from "./util.js?v=57";
import { state, rerender } from "./state.js?v=57";
import { toast, confirmDialog } from "./ui.js?v=57";
import { uploadPhotos } from "./listings.js?v=57";
import { getSettings, num } from "./settings.js?v=57";

let cache = { ts: 0, data: null };

const empty = (title, sub, action = "") => `<div class="empty rich"><b>${esc(title)}</b>${sub ? `<p>${esc(sub)}</p>` : ""}${action}</div>`;
const isStudent = () => state.profile?.account_type === "student";

export async function loadRoommates(force = false) {
  if (!cache.data || force || Date.now() - cache.ts > 60000) {
    const { data, error } = await db.from("roommate_posts").select("*").eq("status", "approved").order("created_at", { ascending: false });
    if (error) { $("roommateList").innerHTML = empty("تعذر تحميل الإعلانات", error.message); return; }
    cache = { ts: Date.now(), data: data || [] };
  }
  renderRoommates();
}

export function renderRoommates() {
  if (!cache.data) { loadRoommates(); return; }
  const area = $("rmArea")?.value || "";
  const gender = $("rmGender")?.value || "";
  const shown = cache.data.filter((p) => (!area || p.area === area) && (!gender || p.gender === gender));
  const canPost = !!state.user && isStudent();
  $("rmNew").hidden = !state.user;
  $("rmNew").textContent = canPost ? "أضف إعلانك" : "إعلانك متاح لحسابات الطلاب";
  $("rmNew").disabled = !canPost;
  $("rmNew").onclick = () => openRoommateForm();
  $("roommateList").innerHTML = shown.length
    ? shown.map(postCard).join("")
    : empty("لا توجد إعلانات منشورة حالياً", "كن أول من ينشر إعلان بحث عن شريك سكن بعد موافقة الإدارة.");
  document.querySelectorAll("[data-post]").forEach((el) => (el.onclick = (e) => {
    if (e.target.closest("button") || e.target.closest("a")) return;
    state.postId = el.dataset.post; state.view = "roommate"; rerender(); window.scrollTo(0, 0);
  }));
}

function postCard(p) {
  const img = (p.images || [])[0];
  return `<div class="lcard clickable" data-post="${p.id}">
    <div class="limg">${img ? `<img class="p1" src="${photoUrl(img)}" alt="${esc(p.title)}" loading="lazy" decoding="async">` : `<span class="nophoto">بدون صورة</span>`}
      <span class="rbadge">${esc(GENDER[p.gender] || "")}</span>
      <span class="pricepill">${p.bed_price ? esc(p.bed_price) + "<small>" + " جنيه</small>" : "غير محدد"}</span>
    </div>
    <div class="lbody">
      <b>${esc(p.title)}</b>
      <div class="lloc">${esc(POST_KIND[p.post_kind] || "")} · ${esc(p.area)}</div>
      <div class="lfacts"><span>${esc(p.partners_needed)} شريك مطلوب</span><span>${esc(p.college || "طالب")}</span></div>
      <div class="open-hint">عرض التفاصيل</div>
    </div>
  </div>`;
}

export async function loadRoommate() {
  const box = $("roommateDetail");
  box.innerHTML = `<div class="card"><div class="dskel"><i></i><i></i><i></i></div></div>`;
  const { data: p, error } = await db.from("roommate_posts").select("*").eq("id", state.postId).maybeSingle();
  if (error || !p) { box.innerHTML = empty("الإعلان غير موجود"); return; }
  const mine = state.user && p.owner_id === state.user.id;
  const admin = state.profile?.role === "admin";
  let contact = null;
  if (state.user && (isStudent() || admin)) {
    const { data: c } = await db.from("roommate_contacts").select("*").eq("post_id", p.id).maybeSingle();
    contact = c;
  }
  const gallery = (p.images || []).length
    ? `<div class="gallery n${Math.min(p.images.length, 5)}">${p.images.map((img) => `<img src="${photoUrl(img)}" alt="${esc(p.title)}" loading="lazy" decoding="async">`).join("")}</div>`
    : `<div class="limg big"><span>بدون صور</span></div>`;
  let contactHtml;
  if (!state.user) contactHtml = `<p class="notice">أرقام التواصل متاحة للطلاب المسجلين فقط.</p><button class="full primary" data-view="auth">سجّل الدخول</button>`;
  else if (!isStudent() && !admin) contactHtml = `<p class="notice">أرقام التواصل متاحة للطلاب المسجلين فقط.</p>`;
  else if (contact && (contact.whatsapp || contact.phone)) contactHtml = `<p class="hint">تواصل مباشرة مع صاحب الإعلان عبر أحد الرقمين التاليين.</p>
      <div class="contact-actions">
        ${contact.whatsapp ? `<a class="btn wa" target="_blank" rel="noopener" href="${waLink(contact.whatsapp)}">واتساب</a>` : ""}
        ${contact.phone ? `<a class="btn wa" href="${telLink(contact.phone)}">اتصال</a>` : ""}
      </div>`;
  else contactHtml = `<p class="notice">لم يُضف صاحب الإعلان أرقام تواصل. للاستفسار تواصل مع الدعم عبر زر «تواصل مع الدعم».</p>`;

  box.innerHTML = `<div class="card listing-detail">
    <button class="link back" data-view="roommates">← كل إعلانات شريك السكن</button>
    ${gallery}
    <div class="dgrid">
      <div class="dmain">
        <h2>${esc(p.title)}</h2>
        <div class="tags">
          <span class="tag">${esc(POST_KIND[p.post_kind] || "")}</span>
          <span class="tag">${esc(p.area)}</span>
          <span class="tag res">${esc(GENDER[p.gender] || "")}</span>
          ${p.status !== "approved" ? `<span class="tag ${p.status === "rejected" ? "rejected" : "pending"}">${esc(POST_STATUS[p.status] || p.status)}</span>` : ""}
        </div>
        <div class="facts">
          <span>سعر السرير <b>${p.bed_price ? esc(p.bed_price) + " جنيه" : "غير محدد"}</b></span>
          <span>شركاء مطلوبون <b>${esc(p.partners_needed)}</b></span>
          <span>أُضيف ${fmtDate(p.created_at)}</span>
        </div>
        <p class="details">${p.description ? esc(p.description) : "لا يوجد وصف."}</p>
        ${p.extra_details ? `<p class="details"><b>بيانات إضافية:</b> ${esc(p.extra_details)}</p>` : ""}
        <p class="hint">الناشر: ${esc(p.student_name || "—")}${p.college ? " · " + esc(p.college) : ""}</p>
        ${mine || admin ? `<div class="actions">
          ${mine ? `<button class="ghost" data-edit-post="${p.id}">تعديل إعلاني</button>` : ""}
          ${mine && p.status === "approved" ? `<button class="reject" data-pause-post="${p.id}">إيقاف</button>` : ""}
          ${mine && p.status === "paused" ? `<button class="approve" data-resume-post="${p.id}">إعادة النشر</button>` : ""}
          ${mine ? `<button class="reject" data-del-post="${p.id}">حذف</button>` : ""}
        </div>` : ""}
      </div>
      <aside class="dside">
        <h3 class="sec-t">بيانات التواصل</h3>
        ${contactHtml}
      </aside>
    </div>
  </div>`;
  document.querySelectorAll("#roommateDetail [data-view]").forEach((b) => (b.onclick = () => { state.view = b.dataset.view; rerender(); window.scrollTo(0, 0); }));
  const ep = box.querySelector("[data-edit-post]"); if (ep) ep.onclick = () => openRoommateForm(p.id);
  const pp = box.querySelector("[data-pause-post]"); if (pp) pp.onclick = () => setPostStatus(p.id, "paused");
  const rp = box.querySelector("[data-resume-post]"); if (rp) rp.onclick = () => setPostStatus(p.id, "pending");
  const dp = box.querySelector("[data-del-post]"); if (dp) dp.onclick = () => deletePost(p.id);
}

export async function setPostStatus(id, status) {
  const { error } = await db.from("roommate_posts").update({ status }).eq("id", id).eq("owner_id", state.user.id);
  if (error) { toast("تعذر تنفيذ العملية: " + error.message, "err"); return; }
  toast("تم تحديث الإعلان", "ok");
  cache.ts = 0;
  if (state.view === "roommate") loadRoommate(); else loadRoommates(true);
}

export async function deletePost(id) {
  const ok = await confirmDialog({ title: "حذف الإعلان", body: "هيتحذف نهائيًا مع أرقام التواصل. متأكد؟", yes: "احذف", no: "إلغاء" });
  if (!ok) return;
  await db.from("roommate_contacts").delete().eq("post_id", id);
  const { error } = await db.from("roommate_posts").delete().eq("id", id).eq("owner_id", state.user.id);
  if (error) { toast("تعذر الحذف: " + error.message, "err"); return; }
  toast("تم حذف الإعلان", "ok");
  cache.ts = 0;
  state.view = "roommates"; rerender();
}

/* ---------- create / edit form ---------- */
let editing = null;

export async function openRoommateForm(id = null) {
  editing = null;
  if (id) {
    const { data } = await db.from("roommate_posts").select("*").eq("id", id).maybeSingle();
    if (data) {
      editing = data;
      const { data: c } = await db.from("roommate_contacts").select("*").eq("post_id", id).maybeSingle();
      if (c) editing._contact = c;
    }
  }
  state.view = "roommate-new";
  rerender();
  renderRoommateForm();
  window.scrollTo(0, 0);
}

export function renderRoommateForm() {
  const wrap = $("rmFormWrap");
  if (!wrap) return;
  const p = editing || {};
  const c = p._contact || {};
  wrap.innerHTML = `<form id="rmForm">
    <label>عنوان الإعلان<input id="rmTitle" required minlength="3" maxlength="120" value="${esc(p.title || "")}" placeholder="مثال: طالب طب يبحث عن شريك سكن قرب المستشفى"></label>
    <div class="cols">
      <label>نوع الإعلان<select id="rmKind">
        <option value="looking" ${p.post_kind === "looking" ? "selected" : ""}>باحث عن شريك</option>
        <option value="has_bed" ${p.post_kind === "has_bed" ? "selected" : ""}>عندي سرير وأبحث عن شريك</option>
      </select></label>
      <label>المنطقة<select id="rmAreaSel">${AREAS.map((a) => `<option ${p.area === a ? "selected" : ""}>${a}</option>`).join("")}</select></label>
    </div>
    <label>وصف السكن الذي تبحث عن شريك معك فيه<textarea id="rmDesc" rows="3">${esc(p.description || "")}</textarea></label>
    <div class="cols">
      <label>سعر السرير (جنيه)<input id="rmPrice" type="number" min="0" value="${esc(p.bed_price ?? "")}"></label>
      <label>عدد الشركاء المطلوبين<input id="rmPartners" type="number" min="1" max="10" value="${esc(p.partners_needed ?? 1)}"></label>
      <label>طلبة أو طالبات<select id="rmGenderSel">
        <option value="male" ${p.gender === "male" ? "selected" : ""}>طلبة</option>
        <option value="female" ${p.gender === "female" ? "selected" : ""}>طالبات</option>
      </select></label>
    </div>
    <div class="field">
      <span>صور السكن (اختياري)</span>
      ${(p.images || []).length ? `<div class="rmthumbs">${p.images.map((img) => `<label class="rmthumb"><img src="${photoUrl(img)}" alt=""><input type="checkbox" data-keep="${esc(img)}" checked><span>إبقاء</span></label>`).join("")}</div>` : ""}
      <label class="filepick" for="rmPhotos"><span class="fic" aria-hidden="true">+</span><span class="ftx"><b>أضف صور</b><small>JPG أو PNG</small></span></label>
      <input type="file" id="rmPhotos" accept="image/*" multiple hidden>
    </div>
    <div class="cols">
      <label>رقم واتساب للتواصل<input id="rmWa" inputmode="tel" dir="ltr" value="${esc(c.whatsapp || p.whatsapp || "")}"></label>
      <label>رقم هاتف للتواصل<input id="rmPhone" inputmode="tel" dir="ltr" value="${esc(c.phone || p.phone || "")}"></label>
    </div>
    <label>بيانات إضافية<input id="rmExtra" value="${esc(p.extra_details || "")}" placeholder="مثال: الدور الثالث، قريب من المواصلات"></label>
    <p class="hint">أرقام التواصل بتظهر للطلاب المسجلين فقط، ومش بتظهر لمقدمي السكن أبدًا.</p>
    <button type="submit" class="full primary">${p.id ? "حفظ التعديلات" : "إرسال للمراجعة"}</button>
    <p class="msg" id="rmMsg"></p>
  </form>`;
  $("rmForm").onsubmit = saveRoommate;
}

export async function saveRoommate(e) {
  e.preventDefault();
  const btn = e.target.querySelector("button[type=submit]");
  const msg = $("rmMsg");
  const title = $("rmTitle").value.trim();
  if (title.length < 3) { msg.textContent = "اكتب عنوانًا واضحًا."; msg.className = "msg err"; return; }
  btn.disabled = true; btn.textContent = "جارٍ الحفظ…";
  const files = Array.from($("rmPhotos").files || []);
  const added = files.length ? await uploadPhotos(files) : [];
  const kept = Array.from(document.querySelectorAll("[data-keep]")).filter((c) => c.checked).map((c) => c.dataset.keep);
  const images = [...kept, ...added];
  const patch = {
    title,
    post_kind: $("rmKind").value,
    area: $("rmAreaSel").value,
    description: $("rmDesc").value.trim() || null,
    bed_price: $("rmPrice").value ? +$("rmPrice").value : null,
    partners_needed: +$("rmPartners").value || 1,
    gender: $("rmGenderSel").value,
    images,
    extra_details: $("rmExtra").value.trim() || null,
    student_name: state.profile?.full_name || null,
    college: state.profile?.college || null,
  };
  let id = editing?.id || null;
  let error = null;
  if (id) {
    ({ error } = await db.from("roommate_posts").update(patch).eq("id", id).eq("owner_id", state.user.id));
  } else {
    const res = await db.from("roommate_posts").insert(patch).select("id").maybeSingle();
    error = res.error; id = res.data?.id || null;
  }
  if (!error && id) {
    const contact = { post_id: id, whatsapp: $("rmWa").value.trim() || null, phone: $("rmPhone").value.trim() || null };
    const up = await db.from("roommate_contacts").upsert(contact, { onConflict: "post_id" });
    if (up.error) error = up.error;
  }
  btn.disabled = false; btn.textContent = editing?.id ? "حفظ التعديلات" : "إرسال للمراجعة";
  if (error) { msg.textContent = "تعذر الحفظ: " + error.message; msg.className = "msg err"; return; }
  toast(editing?.id ? "تم تحديث الإعلان وسيراجعه فريق الإدارة مرة أخرى" : "تم إرسال الإعلان للمراجعة", "ok");
  editing = null;
  cache.ts = 0;
  state.view = "roommates";
  rerender();
  window.scrollTo(0, 0);
}

/* ---------- my posts (student dashboard) ---------- */
export async function myRoommatePosts(limit = 20) {
  const { data } = await db.from("roommate_posts").select("*").eq("owner_id", state.user.id).order("created_at", { ascending: false }).limit(limit);
  return data || [];
}

export async function roommateQuota() {
  const s = await getSettings();
  const limit = num(state.profile?.listing_limit, num(s.max_roommate_posts_per_student, 1));
  const { count } = await db.from("roommate_posts").select("id", { count: "exact", head: true }).eq("owner_id", state.user.id).neq("status", "rejected");
  return { limit, used: count || 0, left: Math.max(0, limit - (count || 0)) };
}
