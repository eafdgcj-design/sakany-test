// لوحة مقدم السكن: إعلاناتي (تعديل/إيقاف/حذف + ملاحظة الإدارة) وكل الطلبات على إعلاناتي، بأرقام الطالب بعد الموافقة بس.
import { db } from "./db.js?v=57";
import { $, esc, labels, reqLabels, MOVE_IN, fmtDate } from "./util.js?v=57";
import { state, rerender } from "./state.js?v=57";
import { card, toast, confirmDialog } from "./ui.js?v=57";
import { getSettings, num } from "./settings.js?v=57";
import { loadListingNotes } from "./notes.js?v=57";

export async function loadMine() {
  const [s, { data }] = await Promise.all([
    getSettings(),
    db.from("listings").select("*").eq("owner_id", state.user.id).order("featured", { ascending: false }).order("created_at", { ascending: false }),
  ]);
  const rows = data || [];
  const limit = num(state.profile?.listing_limit, num(s.max_listings_per_provider, 2));
  const used = rows.filter((l) => l.status !== "rejected").length;
  const left = Math.max(0, limit - used);
  const quota = $("quotaNote");
  if (quota) {
    quota.textContent = left > 0
      ? `يمكنك نشر ${limit} إعلان كحد أقصى. المتبقي: ${left}.`
      : `وصلت للحد المسموح (${limit}). للاستفسار تواصل مع الدعم.`;
    quota.className = left > 0 ? "hint" : "notice";
  }
  const submit = $("addSubmit");
  if (submit) { submit.disabled = left <= 0; submit.textContent = left > 0 ? "أرسل الإعلان للمراجعة" : "وصلت للحد المسموح"; }
  const notes = await loadListingNotes(rows.map((l) => l.id));
  $("mine").innerHTML = rows.length
    ? rows.map((l) => card({ ...l, admin_note: notes[l.id] }, { status: true, owner: true, note: true })).join("")
    : `<div class="empty">${T_providerEmpty()}</div>`;
  document.querySelectorAll("[data-pause]").forEach((b) => (b.onclick = () => ownerSetStatus(b.dataset.pause, "paused")));
  document.querySelectorAll("[data-resume]").forEach((b) => (b.onclick = () => ownerSetStatus(b.dataset.resume, "pending")));
  document.querySelectorAll("[data-del]").forEach((b) => (b.onclick = () => ownerDelete(b.dataset.del)));
  document.querySelectorAll("#mine [data-edit]").forEach((b) => (b.onclick = () => { state.listingId = b.dataset.edit; state.view = "edit"; rerender(); window.scrollTo(0, 0); }));
  await loadIncoming(rows);
}

function T_providerEmpty() { return "لسه مفيش إعلانات. أضف أول إعلان وهيبان للطلاب بعد موافقة الإدارة."; }

async function loadIncoming(listings) {
  const ids = listings.map((l) => l.id);
  if (!ids.length) { $("incoming").innerHTML = `<div class="empty">مفيش إعلانات، فمفيش طلبات.</div>`; return; }
  const { data: reqs } = await db.from("interest_requests").select("*").in("listing_id", ids).order("created_at", { ascending: false });
  const approved = reqs || [];
  const titles = Object.fromEntries(listings.map((l) => [l.id, l.title]));
  const students = {};
  for (const r of approved) {
    const { data } = await db.rpc("get_request_student", { p_request_id: r.id });
    const row = Array.isArray(data) ? data[0] : data;
    if (row) students[r.id] = row;
  }
  $("incoming").innerHTML = approved.length
    ? approved.map((r) => {
      const st = students[r.id] || {};
      return `<div class="req">
        <div class="rowhead"><b>${esc(titles[r.listing_id] || "")}</b><span class="tag ${r.status}">${esc(reqLabels[r.status] || r.status)}</span></div>
        <div class="who">${esc(st.full_name || "طالب")}${st.college ? " · " + esc(st.college) : ""}${st.year_level ? " / " + esc(st.year_level) : ""}</div>
        <div class="date">${r.beds_requested ? esc(r.beds_requested) + " سرير · " : ""}${r.whole_apartment ? "الشقة كاملة · " : ""}${esc(MOVE_IN[r.move_in] || "")} · ${fmtDate(r.created_at)}</div>
        ${r.note ? `<div class="details">${esc(r.note)}</div>` : ""}
      </div>`;
    }).join("")
    : `<div class="empty">مفيش طلبات على إعلاناتك لسه.</div>`;
}

export async function ownerSetStatus(id, status) {
  const { error } = await db.from("listings").update({ status }).eq("id", id).eq("owner_id", state.user.id);
  if (error) { toast("تعذر الحفظ: " + error.message, "err"); return; }
  toast("تم الحفظ", "ok");
  loadMine();
}

export async function ownerDelete(id) {
  const ok = await confirmDialog({ title: "حذف الإعلان", body: "هيتحذف الإعلان وكل طلبات الاهتمام عليه. متأكد؟", yes: "احذف", no: "إلغاء" });
  if (!ok) return;
  await db.from("interest_requests").delete().eq("listing_id", id);
  await db.from("listing_contacts").delete().eq("listing_id", id);
  const { error } = await db.from("listings").delete().eq("id", id).eq("owner_id", state.user.id);
  if (error) { toast("تعذر الحذف: " + error.message, "err"); return; }
  toast("تم الحذف", "ok");
  loadMine();
}
