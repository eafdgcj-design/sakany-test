// ملاحظات الإدارة الداخلية: جداول admin-only، مش مع بيانات الإعلان نفسه.
// الإدارة بتكتب، وصاحب الإعلان بيقرا ملاحظته هو بس.
import { db } from "./db.js?v=57";

const clean = (m) => { const out = {}; Object.entries(m || {}).forEach(([k, v]) => { if (v) out[k] = v; }); return out; };

export async function loadListingNotes(ids) {
  if (!ids || !ids.length) return {};
  const { data } = await db.from("listing_notes").select("listing_id,admin_note").in("listing_id", ids);
  return clean(Object.fromEntries((data || []).map((n) => [n.listing_id, n.admin_note])));
}

export async function loadRoommateNotes(ids) {
  if (!ids || !ids.length) return {};
  const { data } = await db.from("roommate_notes").select("post_id,admin_note").in("post_id", ids);
  return clean(Object.fromEntries((data || []).map((n) => [n.post_id, n.admin_note])));
}

export async function saveListingNote(id, text) {
  if (text === undefined) return null;
  const { error } = await db.from("listing_notes")
    .upsert({ listing_id: id, admin_note: text, updated_at: new Date().toISOString() }, { onConflict: "listing_id" });
  return error || null;
}

export async function saveRoommateNote(id, text) {
  if (text === undefined) return null;
  const { error } = await db.from("roommate_notes")
    .upsert({ post_id: id, admin_note: text, updated_at: new Date().toISOString() }, { onConflict: "post_id" });
  return error || null;
}
