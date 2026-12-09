// التحقق بخطوتين (TOTP / تطبيق المصادقة) — Supabase Auth MFA.
// TOTP works on the Supabase free plan; SMS/phone MFA needs the paid Advanced MFA add-on.
import { db } from "./db.js?v=57";
import { $, esc } from "./util.js?v=57";
import { toast } from "./ui.js?v=57";

async function factors() {
  const { data, error } = await db.auth.mfa.listFactors();
  if (error) return { totp: [], error };
  return { totp: (data.totp || []).filter((f) => f.status === "verified"), pending: (data.totp || []).filter((f) => f.status !== "verified") };
}

export async function renderMfaCard() {
  const box = $("mfaBox");
  if (!box) return;
  const { totp, pending, error } = await factors();
  if (error) { box.innerHTML = `<p class="msg err">تعذر قراءة إعدادات التحقق: ${esc(error.message)}</p>`; return; }
  if (totp.length) {
    box.innerHTML = `<p class="hint">التحقق بخطوتين مفعّل على حسابك عبر تطبيق المصادقة.</p>
      <div class="actions"><button class="reject" id="mfaOff">إيقاف التحقق بخطوتين</button></div>`;
    $("mfaOff").onclick = async () => {
      const { error: e2 } = await db.auth.mfa.unenroll({ factorId: totp[0].id });
      if (e2) { toast("تعذر الإيقاف: " + e2.message, "err"); return; }
      toast("تم إيقاف التحقق بخطوتين", "ok");
      renderMfaCard();
    };
    return;
  }
  box.innerHTML = `<p class="hint">أضف طبقة أمان تانية: كود من تطبيق مصادقة (Google Authenticator أو أي تطبيق TOTP) بعد كلمة المرور.</p>
    <div class="actions"><button class="primary" id="mfaStart">تشغيل التحقق بخطوتين</button></div>
    <div id="mfaEnroll"></div>`;
  $("mfaStart").onclick = async () => {
    for (const p of (pending || [])) { await db.auth.mfa.unenroll({ factorId: p.id }); }
    const { data, error: e2 } = await db.auth.mfa.enroll({ factorType: "totp", friendlyName: "Sakany " + new Date().toISOString().slice(0, 10) });
    if (e2) { toast("تعذر التشغيل: " + e2.message, "err"); return; }
    const qr = data.totp?.qr_code || "";
    const secret = data.totp?.secret || "";
    $("mfaEnroll").innerHTML = `<div class="mfa-enroll">
      ${qr ? `<img src="${qr}" alt="QR" class="mfa-qr">` : ""}
      <p class="hint">امسح الكود بتطبيق المصادقة، أو اكتب السر يدويًا: <b dir="ltr">${esc(secret)}</b></p>
      <label>كود التطبيق (٦ أرقام)<input id="mfaCode" inputmode="numeric" maxlength="6" dir="ltr"></label>
      <button class="primary" id="mfaVerify">تأكيد وتشغيل</button>
      <p class="msg" id="mfaMsg"></p>
    </div>`;
    $("mfaVerify").onclick = async () => {
      const code = ($("mfaCode").value || "").replace(/\D/g, "");
      if (code.length !== 6) { $("mfaMsg").textContent = "اكتب الكود المكوّن من ٦ أرقام."; $("mfaMsg").className = "msg err"; return; }
      const ch = await db.auth.mfa.challenge({ factorId: data.id });
      if (ch.error) { $("mfaMsg").textContent = ch.error.message; $("mfaMsg").className = "msg err"; return; }
      const v = await db.auth.mfa.verify({ factorId: data.id, challengeId: ch.data.id, code });
      if (v.error) { $("mfaMsg").textContent = "الكود غير صحيح: " + v.error.message; $("mfaMsg").className = "msg err"; return; }
      toast("تم تشغيل التحقق بخطوتين", "ok");
      renderMfaCard();
    };
  };
}

/* sign-in gate: the user has a verified factor but this session is only aal1 */
export async function mfaRequired() {
  const { data, error } = await db.auth.mfa.getAuthenticatorAssuranceLevel();
  if (error || !data) return false;
  return data.nextLevel === "aal2" && data.currentLevel !== "aal2";
}

export function renderMfaGate(onDone) {
  const box = $("mfaGate");
  if (!box) return;
  box.innerHTML = `<div class="card narrow">
    <h2>تحقق بخطوتين</h2>
    <p class="hint">اكتب الكود من تطبيق المصادقة لإكمال الدخول.</p>
    <label>الكود (٦ أرقام)<input id="gateCode" inputmode="numeric" maxlength="6" dir="ltr"></label>
    <button class="full primary" id="gateGo">تأكيد</button>
    <p class="msg" id="gateMsg"></p>
  </div>`;
  $("gateGo").onclick = async () => {
    const code = ($("gateCode").value || "").replace(/\D/g, "");
    const { totp } = await factors();
    if (!totp.length) { onDone(); return; }
    const ch = await db.auth.mfa.challenge({ factorId: totp[0].id });
    if (ch.error) { $("gateMsg").textContent = ch.error.message; $("gateMsg").className = "msg err"; return; }
    const v = await db.auth.mfa.verify({ factorId: totp[0].id, challengeId: ch.data.id, code });
    if (v.error) { $("gateMsg").textContent = "الكود غير صحيح."; $("gateMsg").className = "msg err"; return; }
    onDone();
  };
}
