import { T } from "./texts.js?v=57";
import { SUPABASE_URL } from "./db.js?v=57";
export const $ = (id) => document.getElementById(id);
export const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
export const labels = { pending: T.js.util_01, approved: T.js.util_02, rejected: T.js.util_03, paused: T.js.util_04 };
/* four-state interest request lifecycle (same as Base44): new -> reviewing -> accepted / declined */
export const REQ_STATUS = {
  pending: "جديدة",
  reviewing: "تحت المراجعة",
  accepted: "مقبولة",
  declined: "مرفوضة",
};
export const reqLabels = REQ_STATUS;
export const RESIDENCE = { students: T.js.util_06, females: T.js.util_07, priority: T.js.util_08 };
export const MOVE_IN = {
  next_month_start: T.js.util_09,
  next_month_mid: T.js.util_10,
  asap: T.js.util_11,
  agree: T.js.util_12,
};
export const SETTING_LABELS = {
  max_listings_per_provider: T.js.util_13,
  max_interest_requests_per_student: T.js.util_14,
  default_max_price: T.js.util_15,
  max_roommate_posts_per_student: "عدد إعلانات شريك سكن لكل طالب",
  support_whatsapp: "رقم دعم الواتساب (لا يظهر كنص في الواجهة)",
};
export const PROVIDER_KIND = { owner: T.js.util_16, broker: T.js.util_17, company: T.js.util_18 };
export const AMENITIES = [
  ["water", T.js.util_19], ["electricity", T.js.util_20], ["gas", T.js.util_21],
  ["internet", T.js.util_22], ["washing_machine", T.js.util_23], ["fridge", T.js.util_24],
  ["iron", T.js.util_25], ["stove", T.js.util_26], ["heater", T.js.util_27], ["ac", T.js.util_28],
  ["fans", T.js.util_29], ["elevator", T.js.util_30], ["furniture", T.js.util_31], ["kitchen", T.js.util_32],
  ["private_bathroom", T.js.util_33], ["security", T.js.util_34], ["parking", T.js.util_35],
];
export const AREAS = [T.opt.nearTheory, T.opt.nearHospital, T.opt.insideDamanhur];
export const POST_KIND = { looking: "باحث عن شريك", has_bed: "عنده سرير" };
export const GENDER = { male: "طلبة", female: "طالبات" };
export const POST_STATUS = { pending: "قيد المراجعة", approved: "منشور", rejected: "مرفوض", paused: "موقوف" };

export const isTest = (l) => /تجريبي|اختبار/.test(l.title + " " + (l.details || ""));
export const fmtDate = (t) => new Date(t).toLocaleDateString("ar-EG", { day: "numeric", month: "long" });
export const fmtDateTime = (t) => new Date(t).toLocaleString("ar-EG", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Africa/Cairo" });
export const photoUrl = (p) => `${SUPABASE_URL}/storage/v1/object/public/listings/${p}`;
export const digits = (v) => String(v || "").replace(/\D/g, "");
export const normPhone = (v) => {
  const d = String(v || "").replace(/[^\d+]/g, "").replace(/^\+/, "");
  if (d.startsWith("20")) return d;
  if (d.startsWith("0")) return "20" + d.slice(1);
  return d;
};
export const waLink = (v, text) => `https://wa.me/${normPhone(v)}${text ? "?text=" + encodeURIComponent(text) : ""}`;
export const telLink = (v) => `tel:+${normPhone(v)}`;
