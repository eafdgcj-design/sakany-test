// Platform settings, cached per page load. The support WhatsApp number lives here
// (never printed as text in the UI, only inside the wa.me link).
import { db } from "./db.js?v=57";
import { normPhone } from "./util.js?v=57";

const DEFAULTS = {
  max_listings_per_provider: 2,
  max_interest_requests_per_student: 1,
  max_roommate_posts_per_student: 1,
  default_max_price: 1500,
  support_whatsapp: "201080776894",
};

let cache = { ts: 0, map: null };

export async function getSettings(force = false) {
  if (cache.map && !force && Date.now() - cache.ts < 60000) return cache.map;
  const { data } = await db.from("platform_settings").select("key,value");
  const map = { ...DEFAULTS };
  (data || []).forEach((row) => {
    let v = row.value;
    if (typeof v === "string") v = v.replace(/^"|"$/g, "");
    map[row.key] = v;
  });
  cache = { ts: Date.now(), map };
  return map;
}

export function num(v, fallback) {
  const n = parseInt(String(v), 10);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

/* the floating support button + footer link follow the admin setting */
export async function applySupportLinks() {
  const s = await getSettings();
  const href = "https://wa.me/" + normPhone(s.support_whatsapp || DEFAULTS.support_whatsapp);
  document.querySelectorAll("[data-support]").forEach((a) => { a.href = href; });
  return s;
}
