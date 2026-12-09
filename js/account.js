// حسابي: بياناتي، طلباتي (٤ حالات + ملاحظة الإدارة + بيانات التواصل بعد الموافقة)، والتحقق بخطوتين.
import { db } from "./db.js?v=57";
import { $, esc, reqLabels, MOVE_IN, PROVIDER_KIND, fmtDate, normPhone } from "./util.js?v=57";
import { state, rerender, refreshApp } from "./state.js?v=57";
import { toast } from "./ui.js?v=57";
import { renderMfaCard } from "./mfa.js?v=57";

export function profileComplete() {
  const p = state.profile;
  if (!p) return false;
  if (p.account_type === "provider") return !!(p.full_name && p.phone && p.provider_kind);
  return !!(p.full_name && p.phone && p.college && p.year_level);
}

export async function loadProfileForm() {
  const p = state.profile || {};
  const isProv = p.account_type === "provider";
  $("profileForm").innerHTML = `
    <label>${T1()}<input id="pfName" value="${esc(p.full_name || "")}" required></label>
    <div class="cols">
      <label>رقم الهاتف<input id="pfPhone" value="${esc(p.phone || "")}" inputmode="tel" required></label>
      <label>رقم الواتساب<input id="pfWa" value="${esc(p.whatsapp || "")}" inputmode="tel"></label>
    </div>
    ${isProv
      ? `<label>نوع مقدم السكن
          <select id="pfKind">${Object.entries(PROVIDER_KIND).map(([k, v]) => `<option value="${k}" ${p.provider_kind === k ? "selected" : ""}>${v}</option>`).join("")}</select>
        </label>`
      : `<div class="cols">
          <label>الكلية<input id="pfCollege" value="${esc(p.college || "")}" required></label>
          <label>الفرقة أو السنة الدراسية<input id="pfYear" value="${esc(p.year_level || "")}" required></label>
        </div>`}
    <button type="submit" class="full">حفظ البيانات</button>
    <p class="msg" id="pfMsg"></p>`;
  $("profileForm").onsubmit = async (e) => {
    e.preventDefault();
    const patch = { full_name: $("pfName").value.trim(), phone: $("pfPhone").value.trim(), whatsapp: ($("pfWa").value.trim() || null) };
    if (isProv) patch.provider_kind = $("pfKind").value;
    else { patch.college = $("pfCollege").value.trim(); patch.year_level = $("pfYear").value.trim(); }
    const { error } = await db.from("profiles").update(patch).eq("id", state.user.id);
    if (error) { $("pfMsg").textContent = "تعذر الحفظ: " + error.message; $("pfMsg").className = "msg err"; return; }
    $("pfMsg").textContent = "تم حفظ البيانات"; $("pfMsg").className = "msg ok";
    toast("تم حفظ البيانات", "ok");
    await refreshApp();
  };
  if (isProv) { $("myReqsCard").hidden = true; }
  else { $("myReqsCard").hidden = false; loadMyRequests(); }
  renderMfaCard();
}

function T1() { return "الاسم الكامل"; }

export async function loadMyRequests() {
  const box = $("myReqs");
  if (!box) return;
  const { data } = await db.from("interest_requests").select("*").eq("student_id", state.user.id).order("created_at", { ascending: false });
  const rows = data || [];
  const ids = [...new Set(rows.map((r) => r.listing_id))];
  let titles = {};
  if (ids.length) {
    const { data: ls } = await db.from("listings").select("id,title").in("id", ids);
    titles = Object.fromEntries((ls || []).map((l) => [l.id, l.title]));
  }
  const contacts = {};
  for (const r of rows) {
    if (r.status === "accepted") {
      const { data: c } = await db.rpc("get_listing_contact", { p_listing_id: r.listing_id });
      const row = Array.isArray(c) ? c[0] : c;
      if (row) contacts[r.listing_id] = row;
    }
  }
  const counts = { pending: 0, reviewing: 0, accepted: 0, declined: 0 };
  rows.forEach((r) => (counts[r.status] = (counts[r.status] || 0) + 1));
  box.innerHTML = `<div class="stats small">
      <div class="stat"><b>${counts.pending}</b><span>جديدة</span></div>
      <div class="stat"><b>${counts.reviewing}</b><span>تحت المراجعة</span></div>
      <div class="stat"><b>${counts.accepted}</b><span>مقبولة</span></div>
      <div class="stat"><b>${counts.declined}</b><span>مرفوضة</span></div>
    </div>` +
    (rows.length
      ? rows.map((r) => `<div class="req">
        <div class="rowhead"><b>${esc(titles[r.listing_id] || "إعلان")}</b><span class="tag ${r.status}">${reqLabels[r.status] || r.status}</span></div>
        <div class="date">${r.beds_requested ? esc(r.beds_requested) + " سرير · " : ""}${r.whole_apartment ? "الشقة كاملة · " : ""}${esc(MOVE_IN[r.move_in] || "")} · ${fmtDate(r.created_at)}</div>
        ${r.admin_note ? `<div class="adminnote">ملاحظة الإدارة: ${esc(r.admin_note)}</div>` : ""}
        ${contacts[r.listing_id] ? `<div class="contact-actions">
            ${contacts[r.listing_id].phone ? `<a class="btn wa" href="tel:+${normPhone(contacts[r.listing_id].phone)}">اتصال</a>` : ""}
            ${contacts[r.listing_id].whatsapp || contacts[r.listing_id].phone ? `<a class="btn wa" target="_blank" rel="noopener" href="https://wa.me/${normPhone(contacts[r.listing_id].whatsapp || contacts[r.listing_id].phone)}">واتساب</a>` : ""}
          </div>` : (r.status === "accepted" ? `<div class="hint">جاري تحميل بيانات التواصل…</div>` : `<div class="hint">بيانات التواصل بتظهر بعد موافقة الإدارة على الطلب.</div>`)}
        <div class="actions"><button class="ghost" data-open2="${r.listing_id}">عرض الإعلان</button></div>
      </div>`).join("")
      : `<div class="empty">لم ترسل أي طلب اهتمام بعد.</div>`);
  document.querySelectorAll("[data-open2]").forEach((b) => (b.onclick = () => { state.listingId = b.dataset.open2; state.view = "listing"; rerender(); }));
}

export async function sendReset(e) {
  e.preventDefault();
  const email = ($("email")?.value || "").trim();
  const msg = $("msg");
  if (!email) { msg.textContent = "اكتب بريدك الإلكتروني الأول."; msg.className = "msg err"; return; }
  const { error } = await db.auth.resetPasswordForEmail(email, { redirectTo: location.origin + location.pathname + "#/reset" });
  msg.textContent = error ? "تعذر إرسال اللينك: " + error.message : "بعتنالك لينك على بريدك لإعادة تعيين كلمة المرور.";
  msg.className = error ? "msg err" : "msg ok";
}

export async function submitNewPassword(e) {
  e.preventDefault();
  const p1 = $("resetPass").value, p2 = $("resetPass2").value;
  const msg = $("resetMsg");
  if (p1.length < 8) { msg.textContent = "كلمة المرور لازم ٨ حروف على الأقل."; msg.className = "msg err"; return; }
  if (p1 !== p2) { msg.textContent = "الكلمتان غير متطابقتين."; msg.className = "msg err"; return; }
  const { error } = await db.auth.updateUser({ password: p1 });
  msg.textContent = error ? "تعذر الحفظ: " + error.message : "تم تغيير كلمة المرور. تقدر تدخل بيها دلوقتي.";
  msg.className = error ? "msg err" : "msg ok";
  if (!error) setTimeout(() => { state.view = "home"; rerender(); }, 1200);
}
