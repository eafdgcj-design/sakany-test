// Private viewing ("معاينة خاصة"): frontend only. No database writes.
// The booking form builds a WhatsApp message to the team number.
import { esc, $ } from "./util.js?v=57";

const WA = "201080776894";

export function viewingHtml(id, apt, open) {
  return `<div class="pv" id="pv-${id}">
    <button type="button" class="full pv-toggle" aria-expanded="${open ? "true" : "false"}">احجز معاينة خاصة</button>
    <div class="pv-body" ${open ? "" : "hidden"}>
      <p class="pv-text"><b>يعني إيه؟</b> حد من فريقنا يروح الشقة بدالك ويصوّرها فيديو كامل، ويكتبلك تقرير عن المنطقة: الخدمات حواليها (سوبر ماركت، صيدلية، مواصلات)، حيوية ولا مقطوعة، والأمان خصوصًا للبنات.<br><b>الشروط:</b> بتبعت بياناتك تحت، وبنأكد معاك الميعاد على واتساب.<br><b>هتستفيد إيه؟</b> توفّر المشوار وتقرر وانت مطمّن.</p>
      <form class="pv-form" novalidate>
        <label>الاسم<input class="input" name="n" autocomplete="name" required></label>
        <label>رقم التليفون<input class="input" name="p" type="tel" inputmode="tel" autocomplete="tel" dir="ltr" required></label>
        <label>الشقة<input class="input" name="a" value="${esc(apt || "")}" placeholder="اسم الإعلان أو المنطقة"></label>
        <label>ملاحظات<textarea class="input" name="m" rows="2" placeholder="أي حاجة تحب نركز عليها في المعاينة"></textarea></label>
        <a class="btn full wa-send" target="_blank" rel="noopener" href="https://wa.me/${WA}">ابعت الحجز على واتساب</a>
        <p class="msg err pv-msg"></p>
      </form>
    </div>
  </div>`;
}

export function bindViewing(root) {
  (root || document).querySelectorAll(".pv").forEach((pv) => {
    if (pv.dataset.bound) return;
    pv.dataset.bound = "1";
    const tg = pv.querySelector(".pv-toggle"), body = pv.querySelector(".pv-body");
    tg.onclick = () => { const o = body.hidden; body.hidden = !o; tg.setAttribute("aria-expanded", String(o)); };
    const form = pv.querySelector(".pv-form"), link = pv.querySelector(".wa-send"), msg = pv.querySelector(".pv-msg");
    const build = () => {
      const v = (k) => form.elements[k].value.trim();
      const text = ["طلب حجز معاينة خاصة", "الاسم: " + v("n"), "الرقم: " + v("p"), "الشقة: " + (v("a") || "-"), "ملاحظات: " + (v("m") || "-")].join("\n");
      link.href = "https://wa.me/" + WA + "?text=" + encodeURIComponent(text);
    };
    form.addEventListener("input", build); build();
    form.onsubmit = (e) => e.preventDefault();
    link.onclick = (e) => {
      const ok = form.elements.n.value.trim() && form.elements.p.value.replace(/\D/g, "").length >= 8;
      if (!ok) { e.preventDefault(); msg.textContent = "اكتب اسمك ورقم تليفون صحيح."; return; }
      msg.textContent = ""; build();
    };
  });
}

export function scrollToViewing() {
  const pv = $("pvHome"); if (!pv) return;
  const b = pv.querySelector(".pv-body"); if (b && b.hidden) pv.querySelector(".pv-toggle").click();
  pv.scrollIntoView({ behavior: "smooth", block: "start" });
}
