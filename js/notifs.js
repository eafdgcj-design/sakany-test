import { T } from "./texts.js?v=41";
import { db } from "./db.js?v=57";
import { $, esc, labels, reqLabels, RESIDENCE, MOVE_IN, PROVIDER_KIND, AMENITIES, SETTING_LABELS, isTest, fmtDate, photoUrl, normPhone } from "./util.js?v=57";
import { state, rerender, refreshApp } from "./state.js?v=57";

export async function updateBell() {
  const el = $("bellCount");
  if (!el) return;
  if (!state.user) { el.hidden = true; return; }
  const { count } = await db.from("notifications").select("id", { count: "exact", head: true }).is("read_at", null);
  el.textContent = count > 99 ? "99+" : String(count || 0);
  el.hidden = !count;
}

export async function loadNotifs() {
  const { data, error } = await db.from("notifications").select("*").order("created_at", { ascending: false }).limit(50);
  if (error) { $("notifList").innerHTML = `<div class="empty">${T.js.notifs_01} ${esc(error.message)}</div>`; return; }
  $("notifList").innerHTML = (data || []).length
    ? data.map((n) => `<div class="notif${n.read_at ? "" : " unread"}">
        <b>${esc(n.title)}</b>
        ${n.body ? `<div>${esc(n.body)}</div>` : ""}
        <div class="date">${fmtDate(n.created_at)}</div>
        ${n.link_view ? `<div class="go"><button class="ghost" data-goto="${esc(n.link_view)}" data-goid="${esc(n.link_id || "")}">${T.js.notifs_02}</button></div>` : ""}
      </div>`).join("")
    : `<div class="empty">${T.js.notifs_03}</div>`;
  document.querySelectorAll("[data-goto]").forEach((b) => (b.onclick = async () => {
    if (b.dataset.goid) { state.listingId = b.dataset.goid; state.view = b.dataset.goto === "listing" ? "listing" : b.dataset.goto; }
    else state.view = b.dataset.goto;
    rerender();
  }));
  updateBell();
}

export async function markAllRead() {
  await db.from("notifications").update({ read_at: new Date().toISOString() }).is("read_at", null);
  loadNotifs();
}
