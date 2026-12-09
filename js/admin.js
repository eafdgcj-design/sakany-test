// لوحة الإدارة: طلبات الاهتمام (٤ حالات + ملاحظة + سجل تواصل)، الإعلانات، شريك سكن، المستخدمون، الإعدادات.
import { db } from "./db.js?v=57";
import { $, esc, fmtDate, reqLabels, MOVE_IN, PROVIDER_KIND, SETTING_LABELS, POST_STATUS, GENDER, POST_KIND, AREAS } from "./util.js?v=57";
import { state, rerender } from "./state.js?v=57";
import { loadListingNotes, saveListingNote, loadRoommateNotes, saveRoommateNote } from "./notes.js?v=57";
import { card, toast } from "./ui.js?v=57";
import { applySupportLinks, getSettings } from "./settings.js?v=57";

let reqFilter = "pending";
let lstFilter = "pending";
let rmFilter = "pending";
const notes = {};      // request id -> {admin_note, contact_log}
const lstNotes = {};   // listing id -> admin_note
const rmNotes = {};    // post id -> admin_note

const REQ_TABS = [["pending", "جديدة"], ["reviewing", "تحت المراجعة"], ["accepted", "مقبولة"], ["declined", "مرفوضة"], ["all", "الكل"]];
const LST_TABS = [["pending", "قيد المراجعة"], ["approved", "منشورة"], ["rejected", "مرفوضة"], ["paused", "موقوفة"], ["all", "الكل"]];

export async function loadAdmin() {
  await Promise.all([loadStats(), loadRequests(), loadListings(), loadRoommatesAdmin(), loadUsers(), loadSettings()]);
}

async function loadStats() {
  const [{ data: all }, { data: reqs }, { count: userCount }, { data: posts }] = await Promise.all([
    db.from("listings").select("status"),
    db.from("interest_requests").select("status"),
    db.from("profiles").select("id", { count: "exact", head: true }),
    db.from("roommate_posts").select("status"),
  ]);
  const c = { pending: 0, approved: 0, rejected: 0, paused: 0 };
  (all || []).forEach((l) => (c[l.status] = (c[l.status] || 0) + 1));
  const rc = { pending: 0, reviewing: 0, accepted: 0, declined: 0 };
  (reqs || []).forEach((r) => (rc[r.status] = (rc[r.status] || 0) + 1));
  const pc = (posts || []).filter((p) => p.status === "pending").length;
  $("stats").innerHTML =
    `<div class="stat"><b>${c.pending}</b><span>إعلانات قيد المراجعة</span></div>` +
    `<div class="stat"><b>${c.approved}</b><span>إعلانات منشورة</span></div>` +
    `<div class="stat"><b>${userCount || 0}</b><span>مستخدمون</span></div>` +
    `<div class="stat"><b>${(reqs || []).length}</b><span>طلبات اهتمام</span></div>` +
    `<div class="stat"><b>${rc.pending}</b><span>طلبات جديدة</span></div>` +
    `<div class="stat"><b>${rc.accepted}</b><span>طلبات مقبولة</span></div>` +
    `<div class="stat"><b>${pc}</b><span>شريك سكن بانتظار المراجعة</span></div>`;
}

/* ---------------- interest requests ---------------- */
async function loadRequests() {
  const { data: reqs } = await db.from("interest_requests").select("*").order("created_at", { ascending: false }).limit(200);
  const rows = reqs || [];
  const counts = { pending: 0, reviewing: 0, accepted: 0, declined: 0 };
  rows.forEach((r) => (counts[r.status] = (counts[r.status] || 0) + 1));
  $("reqFilters").innerHTML = REQ_TABS.map(([k, label]) =>
    `<button type="button" class="chip${reqFilter === k ? " on" : ""}" data-rf="${k}">${label}${k === "all" ? "" : ` (${counts[k] || 0})`}</button>`).join("");
  document.querySelectorAll("[data-rf]").forEach((b) => (b.onclick = () => { reqFilter = b.dataset.rf; loadRequests(); }));

  const shown = reqFilter === "all" ? rows : rows.filter((r) => r.status === reqFilter);
  const ids = [...new Set(rows.map((r) => r.listing_id))];
  let titles = {};
  if (ids.length) {
    const { data: ls } = await db.from("listings").select("id,title").in("id", ids);
    titles = Object.fromEntries((ls || []).map((l) => [l.id, l.title]));
  }
  const sids = [...new Set(rows.map((r) => r.student_id))];
  let people = {};
  if (sids.length) {
    const { data: ps } = await db.from("profiles").select("id,full_name,phone,college,year_level").in("id", sids);
    people = Object.fromEntries((ps || []).map((p) => [p.id, p]));
  }
  let logs = {};
  if (shown.length) {
    const { data: ln } = await db.from("request_notes").select("request_id,contact_log").in("request_id", shown.map((r) => r.id));
    logs = Object.fromEntries((ln || []).map((x) => [x.request_id, x.contact_log || ""]));
  }
  $("adminReqs").innerHTML = shown.length
    ? shown.map((r) => {
      const p = people[r.student_id] || {};
      const draft = notes[r.id] || {};
      return `<div class="req">
        <div class="rowhead"><b>${esc(titles[r.listing_id] || "إعلان محذوف")}</b><span class="tag ${r.status}">${reqLabels[r.status] || r.status}</span></div>
        <div class="who">${esc(p.full_name || "طالب")} · ${esc(p.phone || "بدون هاتف")}${p.college ? " · " + esc(p.college) + " / " + esc(p.year_level || "") : ""}</div>
        <div class="date">${esc(r.beds_requested ?? "")}${r.whole_apartment ? " (الشقة كاملة)" : ""} · ${esc(MOVE_IN[r.move_in] || "")} · ${fmtDate(r.created_at)}</div>
        ${r.note ? `<div class="details">رسالة الطالب: ${esc(r.note)}</div>` : ""}
        <div class="cols">
          <label>ملاحظة الإدارة (تُرسل للطالب)
            <input data-note="${r.id}" value="${esc(draft.admin_note ?? r.admin_note ?? "")}" placeholder="سبب الرفض أو تفاصيل الموافقة">
          </label>
          <label>نتيجة التواصل مع مقدم السكن
            <input data-log="${r.id}" value="${esc(draft.contact_log ?? logs[r.id] ?? "")}" placeholder="مثال: اتصلت بالمالك وأكد التوافر">
          </label>
        </div>
        <div class="actions">
          <button class="ghost" data-req="${r.id}" data-to="reviewing">تحت المراجعة</button>
          <button class="approve" data-req="${r.id}" data-to="accepted">موافقة</button>
          <button class="reject" data-req="${r.id}" data-to="declined">رفض</button>
        </div>
      </div>`;
    }).join("")
    : `<div class="empty">لا توجد طلبات في هذا القسم.</div>`;
  document.querySelectorAll("[data-note]").forEach((i) => (i.oninput = () => { notes[i.dataset.note] = { ...(notes[i.dataset.note] || {}), admin_note: i.value }; }));
  document.querySelectorAll("[data-log]").forEach((i) => (i.oninput = () => { notes[i.dataset.log] = { ...(notes[i.dataset.log] || {}), contact_log: i.value }; }));
  document.querySelectorAll("[data-req]").forEach((b) => (b.onclick = () => decideRequest(b.dataset.req, b.dataset.to)));
}

export async function decideRequest(id, status) {
  const draft = notes[id] || {};
  const patch = { status, decided_at: new Date().toISOString(), decided_by: state.user.id };
  if (draft.admin_note !== undefined) patch.admin_note = draft.admin_note;
  const { error } = await db.from("interest_requests").update(patch).eq("id", id);
  if (error) { toast("تعذر تحديث الطلب: " + error.message, "err"); return; }
  if (draft.contact_log !== undefined) {
    const up = await db.from("request_notes").upsert({ request_id: id, contact_log: draft.contact_log, updated_at: new Date().toISOString() }, { onConflict: "request_id" });
    if (up.error) toast("تم تحديث الطلب، لكن سجل التواصل لم يُحفظ: " + up.error.message, "err");
  }
  delete notes[id];
  toast("تم تحديث حالة الطلب وإشعار الطالب", "ok");
  loadStats(); loadRequests();
}

/* ---------------- listings ---------------- */
async function loadListings() {
  const { data: all } = await db.from("listings").select("*").order("created_at", { ascending: false }).limit(200);
  const rows = all || [];
  const counts = { pending: 0, approved: 0, rejected: 0, paused: 0 };
  rows.forEach((l) => (counts[l.status] = (counts[l.status] || 0) + 1));
  $("lstFilters").innerHTML = LST_TABS.map(([k, label]) =>
    `<button type="button" class="chip${lstFilter === k ? " on" : ""}" data-lf="${k}">${label}${k === "all" ? "" : ` (${counts[k] || 0})`}</button>`).join("");
  document.querySelectorAll("[data-lf]").forEach((b) => (b.onclick = () => { lstFilter = b.dataset.lf; loadListings(); }));
  const srvLstNotes = await loadListingNotes(rows.map((l) => l.id));
  const shown = lstFilter === "all" ? rows : rows.filter((l) => l.status === lstFilter);
  $("adminListings").innerHTML = shown.length
    ? shown.map((l) => `${card(l, { status: true, admin: true, feature: l.status === "approved" })}
        <div class="req adminrow">
          <label>ملاحظة الإدارة (تُرسل لصاحب الإعلان)
            <input data-lnote="${l.id}" value="${esc(lstNotes[l.id] ?? srvLstNotes[l.id] ?? "")}" placeholder="سبب الرفض أو ملاحظة للمقدم">
          </label>
          <div class="actions">
            ${l.status !== "approved" ? `<button class="approve" data-lst="${l.id}" data-to="approved">اعتماد</button>` : ""}
            ${l.status !== "rejected" ? `<button class="reject" data-lst="${l.id}" data-to="rejected">رفض</button>` : ""}
            ${l.status === "approved" ? `<button class="ghost" data-lst="${l.id}" data-to="paused">إيقاف</button>` : ""}
            <button class="ghost" data-edit="${l.id}">تعديل</button>
          </div>
        </div>`).join("")
    : `<div class="empty">لا توجد إعلانات في هذا القسم.</div>`;
  document.querySelectorAll("[data-lnote]").forEach((i) => (i.oninput = () => (lstNotes[i.dataset.lnote] = i.value)));
  document.querySelectorAll("[data-lst]").forEach((b) => (b.onclick = () => setStatus(b.dataset.lst, b.dataset.to)));
  document.querySelectorAll("[data-feature]").forEach((b) => (b.onclick = async () => {
    b.disabled = true;
    const { error } = await db.from("listings").update({ featured: b.dataset.on === "1" }).eq("id", b.dataset.feature);
    if (error) toast("تعذر التمييز: " + error.message, "err");
    loadListings();
  }));
  document.querySelectorAll("#adminListings [data-edit]").forEach((b) => (b.onclick = () => { state.listingId = b.dataset.edit; state.view = "edit"; rerender(); window.scrollTo(0, 0); }));
}

export async function setStatus(id, status) {
  const noteErr = await saveListingNote(id, lstNotes[id]);
  const { error } = await db.from("listings").update({ status }).eq("id", id);
  if (error) { toast("تعذر تنفيذ العملية: " + error.message, "err"); return; }
  if (noteErr) toast("تم تحديث الحالة، لكن ملاحظة الإدارة لم تُحفظ: " + noteErr.message, "err");
  delete lstNotes[id];
  toast(status === "approved" ? "تم اعتماد الإعلان" : status === "rejected" ? "تم رفض الإعلان" : "تم إيقاف الإعلان", "ok");
  loadStats(); loadListings();
}

/* ---------------- roommate ads ---------------- */
async function loadRoommatesAdmin() {
  const { data: all } = await db.from("roommate_posts").select("*").order("created_at", { ascending: false }).limit(200);
  const rows = all || [];
  const counts = { pending: 0, approved: 0, rejected: 0, paused: 0 };
  rows.forEach((p) => (counts[p.status] = (counts[p.status] || 0) + 1));
  const tabs = [["pending", "قيد المراجعة"], ["approved", "منشورة"], ["rejected", "مرفوضة"], ["paused", "موقوفة"], ["all", "الكل"]];
  $("rmFiltersAdmin").innerHTML = tabs.map(([k, label]) =>
    `<button type="button" class="chip${rmFilter === k ? " on" : ""}" data-rmf="${k}">${label}${k === "all" ? "" : ` (${counts[k] || 0})`}</button>`).join("");
  document.querySelectorAll("[data-rmf]").forEach((b) => (b.onclick = () => { rmFilter = b.dataset.rmf; loadRoommatesAdmin(); }));
  const srvRmNotes = await loadRoommateNotes(rows.map((p) => p.id));
  const shown = rmFilter === "all" ? rows : rows.filter((p) => p.status === rmFilter);
  $("adminRoommates").innerHTML = shown.length
    ? shown.map((p) => `<div class="req">
        <div class="rowhead"><b>${esc(p.title)}</b><span class="tag ${p.status === "approved" ? "approved" : p.status === "rejected" ? "rejected" : "pending"}">${esc(POST_STATUS[p.status] || p.status)}</span></div>
        <div class="who">${esc(p.student_name || "طالب")}${p.college ? " · " + esc(p.college) : ""} · ${esc(GENDER[p.gender] || "")}</div>
        <div class="date">${esc(POST_KIND[p.post_kind] || "")} · ${esc(p.area)} · ${p.bed_price ? esc(p.bed_price) + " جنيه · " : ""}${esc(p.partners_needed)} شريك</div>
        ${p.description ? `<div class="details">${esc(p.description)}</div>` : ""}
        <label>ملاحظة الإدارة (اختياري)
          <input data-rmnote="${p.id}" value="${esc(rmNotes[p.id] ?? srvRmNotes[p.id] ?? "")}" placeholder="سبب الرفض أو ملاحظة للطالب">
        </label>
        <div class="actions">
          ${p.status !== "approved" ? `<button class="approve" data-rm="${p.id}" data-to="approved">اعتماد</button>` : ""}
          ${p.status !== "rejected" ? `<button class="reject" data-rm="${p.id}" data-to="rejected">رفض</button>` : ""}
          ${p.status === "approved" ? `<button class="ghost" data-rm="${p.id}" data-to="paused">إيقاف</button>` : ""}
        </div>
      </div>`).join("")
    : `<div class="empty">لا توجد إعلانات في هذا القسم.</div>`;
  document.querySelectorAll("[data-rmnote]").forEach((i) => (i.oninput = () => (rmNotes[i.dataset.rmnote] = i.value)));
  document.querySelectorAll("[data-rm]").forEach((b) => (b.onclick = () => decideRoommate(b.dataset.rm, b.dataset.to)));
}

async function decideRoommate(id, status) {
  const noteErr = await saveRoommateNote(id, rmNotes[id]);
  const { error } = await db.from("roommate_posts").update({ status }).eq("id", id);
  if (error) { toast("تعذر تنفيذ العملية: " + error.message, "err"); return; }
  if (noteErr) toast("تم تحديث الإعلان، لكن ملاحظة الإدارة لم تُحفظ: " + noteErr.message, "err");
  delete rmNotes[id];
  toast("تم تحديث إعلان شريك السكن", "ok");
  loadStats(); loadRoommatesAdmin();
}

/* ---------------- users ---------------- */
export async function loadUsers() {
  const { data } = await db.from("profiles").select("*").order("created_at", { ascending: false }).limit(200);
  $("users").innerHTML = (data || []).length
    ? data.map((p) => `<div class="req">
        <div class="rowhead"><b>${esc(p.full_name || "بدون اسم")}</b>
          <span class="tag ${p.is_active === false ? "rejected" : "approved"}">${p.is_active === false ? "موقوف" : "نشط"}</span>
          ${p.role === "admin" ? `<span class="tag">إدارة</span>` : ""}
          <span class="tag type">${p.account_type === "provider" ? "مقدم سكن" : "طالب"}</span>
        </div>
        <div class="date">${esc(p.phone || "بدون هاتف")}${p.provider_kind ? " · " + esc(PROVIDER_KIND[p.provider_kind] || p.provider_kind) : ""}${p.college ? " · " + esc(p.college) + " / " + esc(p.year_level || "") : ""}</div>
        <div class="cols">
          <label>حد طلبات الاهتمام (فاضي = الحد العام)<input data-ulim="interest_limit" data-uid="${p.id}" type="number" min="0" value="${esc(p.interest_limit ?? "")}"></label>
          <label>حد الإعلانات (فاضي = الحد العام)<input data-ulim="listing_limit" data-uid="${p.id}" type="number" min="0" value="${esc(p.listing_limit ?? "")}"></label>
        </div>
        <div class="actions">
          <button class="ghost" data-usave="${p.id}">حفظ الحدود</button>
          ${p.id !== state.user.id ? `<button class="${p.is_active === false ? "approve" : "reject"}" data-toggle-user="${p.id}" data-active="${p.is_active === false ? "1" : "0"}">${p.is_active === false ? "إعادة تفعيل" : "إيقاف الحساب"}</button>` : ""}
        </div>
      </div>`).join("")
    : `<div class="empty">لا يوجد مستخدمون.</div>`;
  document.querySelectorAll("[data-usave]").forEach((b) => (b.onclick = async () => {
    const id = b.dataset.usave;
    const val = (k) => {
      const i = document.querySelector(`[data-ulim="${k}"][data-uid="${id}"]`);
      const v = (i?.value || "").trim();
      return v === "" ? null : Math.max(0, parseInt(v, 10));
    };
    const { error } = await db.from("profiles").update({ interest_limit: val("interest_limit"), listing_limit: val("listing_limit") }).eq("id", id);
    if (error) { toast("تعذر الحفظ: " + error.message, "err"); return; }
    toast("تم تحديث حدود الحساب", "ok");
  }));
  document.querySelectorAll("[data-toggle-user]").forEach((b) => (b.onclick = async () => {
    const { error } = await db.from("profiles").update({ is_active: b.dataset.active === "1" }).eq("id", b.dataset.toggleUser);
    if (error) toast("تعذر التحديث: " + error.message, "err");
    loadUsers();
  }));
}

/* ---------------- settings ---------------- */
export async function loadSettings() {
  const { data } = await db.from("platform_settings").select("key,value").order("key");
  $("settingsForm").innerHTML =
    (data || []).map((s) => {
      const raw = typeof s.value === "string" ? s.value : JSON.stringify(s.value);
      const clean = String(raw).replace(/^"|"$/g, "");
      return `<label>${esc(SETTING_LABELS[s.key] || s.key)}<input data-set="${esc(s.key)}" value="${esc(clean)}"></label>`;
    }).join("") +
    `<button type="submit" class="full primary">حفظ الإعدادات</button>
     <p class="msg" id="setMsg"></p>`;
  $("settingsForm").onsubmit = async (e) => {
    e.preventDefault();
    const rows = Array.from(document.querySelectorAll("[data-set]")).map((i) => {
      const key = i.dataset.set;
      const v = i.value.trim();
      const value = key === "support_whatsapp" ? v : (Number(v) || v);
      return { key, value };
    });
    const { error } = await db.from("platform_settings").upsert(rows, { onConflict: "key" });
    $("setMsg").textContent = error ? "تعذر الحفظ: " + error.message : "تم حفظ إعدادات المنصة";
    $("setMsg").className = error ? "msg err" : "msg ok";
    if (!error) { toast("تم حفظ إعدادات المنصة", "ok"); await getSettings(true); applySupportLinks(); }
  };
}

/* add a listing on a landlord's behalf (kept from the old admin page) */
export async function adminAddListing(e) {
  e.preventDefault();
  const btn = e.target.querySelector("button[type=submit]");
  btn.disabled = true;
  const title = $("aaTitle").value.trim();
  const { error } = await db.from("listings").insert({
    title,
    area: $("aaArea").value,
    type: $("aaType").value,
    price_egp: +$("aaPrice").value,
    residence_type: $("aaRes").value,
    beds_available: +$("aaBeds").value || 1,
    rooms: +$("aaRooms").value || null,
    details: $("aaDetails").value.trim(),
    admin_added: true,
    status: "pending",
  });
  btn.disabled = false;
  if (error) { $("aaMsg").textContent = "تعذر النشر: " + error.message; $("aaMsg").className = "msg err"; return; }
  const { data: found } = await db.from("listings").select("id").eq("title", title).eq("owner_id", state.user.id).order("created_at", { ascending: false }).limit(1).maybeSingle();
  if (found && found.id) {
    await db.from("listing_contacts").upsert({
      listing_id: found.id,
      contact_name: $("aaName").value.trim(),
      phone: $("aaPhone").value.trim(),
      whatsapp: $("aaWa").value.trim() || $("aaPhone").value.trim(),
    });
  }
  e.target.reset();
  $("aaMsg").textContent = "تم نشر الإعلان باسم المالك وهو بانتظار المراجعة.";
  $("aaMsg").className = "msg ok";
  toast("تم إضافة الإعلان", "ok");
  loadStats(); loadListings();
}
