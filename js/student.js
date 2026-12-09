// لوحة الطالب: quick numbers + latest interest requests + my roommate ads.
import { db } from "./db.js?v=57";
import { $, esc, fmtDate, reqLabels, MOVE_IN, POST_STATUS } from "./util.js?v=57";
import { state, rerender } from "./state.js?v=57";
import { myRoommatePosts, roommateQuota, openRoommateForm } from "./roommates.js?v=57";
import { loadRoommateNotes } from "./notes.js?v=57";

export async function loadStudent() {
  const box = $("studentDash");
  box.innerHTML = `<div class="card"><div class="dskel"><i></i><i></i><i></i></div></div>`;
  const name = (state.profile?.full_name || "").split(" ")[0] || "بك";
  const [{ data: reqs }, posts, quota] = await Promise.all([
    db.from("interest_requests").select("*").eq("student_id", state.user.id).order("created_at", { ascending: false }).limit(10),
    myRoommatePosts(5),
    roommateQuota(),
  ]);
  const rows = reqs || [];
  const postNotes = await loadRoommateNotes(posts.map((p) => p.id));
  const accepted = rows.filter((r) => r.status === "accepted").length;
  const open = rows.filter((r) => r.status === "pending" || r.status === "reviewing").length;
  const ids = [...new Set(rows.map((r) => r.listing_id))];
  let titles = {};
  if (ids.length) {
    const { data: ls } = await db.from("listings").select("id,title").in("id", ids);
    titles = Object.fromEntries((ls || []).map((l) => [l.id, l.title]));
  }
  box.innerHTML = `
    <div class="card">
      <h2>أهلًا ${esc(name)}</h2>
      <p class="hint">نظرة سريعة على حسابك وطلباتك وإعلاناتك في سَكَنِي.</p>
      <div class="stats">
        <div class="stat"><b>${rows.length}</b><span>طلبات الاهتمام</span></div>
        <div class="stat"><b>${accepted}</b><span>مقبول</span></div>
        <div class="stat"><b>${open}</b><span>قيد المراجعة</span></div>
        <div class="stat"><b>${posts.length}</b><span>إعلانات شريك سكن</span></div>
        <div class="stat"><b>${quota.left}</b><span>متبقي من حد شريك السكن</span></div>
        <div class="stat"><b>${state.profile?.is_active === false ? "موقوف" : "نشط"}</b><span>حالة الحساب</span></div>
      </div>
      <div class="quick">
        <button class="ghost" data-view="home">تصفح السكن</button>
        <button class="ghost" data-view="roommates">شريك سكن</button>
        <button class="ghost" data-view="account">طلباتي</button>
        <button class="ghost" id="quickPost">إعلان شريك سكن</button>
      </div>
    </div>
    <div class="card">
      <div class="rowhead"><h2>أحدث طلبات الاهتمام</h2><button class="ghost" data-view="account">الكل</button></div>
      ${rows.length ? rows.map((r) => `<div class="req">
        <b>${esc(titles[r.listing_id] || "إعلان")}</b>
        <span class="tag ${r.status}">${reqLabels[r.status] || r.status}</span>
        <div class="date">${r.beds_requested ? esc(r.beds_requested) + " سرير · " : ""}${esc(MOVE_IN[r.move_in] || "")} · ${fmtDate(r.created_at)}</div>
      </div>`).join("") : `<div class="empty">لم ترسل أي طلب اهتمام بعد.</div>`}
    </div>
    <div class="card">
      <div class="rowhead"><h2>إعلانات شريك السكن</h2><button class="ghost" data-view="roommates">السوق</button></div>
      ${posts.length ? posts.map((p) => `<div class="req">
        <b>${esc(p.title)}</b>
        <span class="tag ${p.status === "approved" ? "approved" : p.status === "rejected" ? "rejected" : "pending"}">${esc(POST_STATUS[p.status] || p.status)}</span>
        <div class="date">${p.bed_price ? esc(p.bed_price) + " جنيه · " : ""}${esc(p.partners_needed)} شريك مطلوب</div>
        ${postNotes[p.id] ? `<div class="adminnote">ملاحظة الإدارة: ${esc(postNotes[p.id])}</div>` : ""}
        <div class="actions"><button class="ghost" data-edit-post="${p.id}">تعديل</button></div>
      </div>`).join("") : `<div class="empty">لم تنشر إعلان بحث عن شريك سكن بعد.<div class="actions"><button class="ghost" id="quickPost2">أضف إعلانك</button></div></div>`}
    </div>`;
  document.querySelectorAll("#studentDash [data-view]").forEach((b) => (b.onclick = () => { state.view = b.dataset.view; rerender(); window.scrollTo(0, 0); }));
  document.querySelectorAll("#studentDash [data-edit-post]").forEach((b) => (b.onclick = () => openRoommateForm(b.dataset.editPost)));
  const q1 = $("quickPost"); if (q1) q1.onclick = () => openRoommateForm();
  const q2 = $("quickPost2"); if (q2) q2.onclick = () => openRoommateForm();
}
