import { db } from "./js/db.js?v=57";
import "./js/lightbox.js";
import "./js/fx.js?v=57";
import { $ } from "./js/util.js?v=57";
import { state, setHooks, rerender, refreshApp } from "./js/state.js?v=57";
import { loadHome, renderHome, loadListing, uploadPhotos } from "./js/listings.js?v=57";
import { loadMine } from "./js/provider.js?v=57";
import { loadAdmin, adminAddListing } from "./js/admin.js?v=57";
import { loadNotifs, updateBell, markAllRead } from "./js/notifs.js?v=57";
import { loadProfileForm, profileComplete, sendReset, submitNewPassword } from "./js/account.js?v=57";
import { loadRoommates, renderRoommates, loadRoommate, renderRoommateForm } from "./js/roommates.js?v=57";
import { loadStudent } from "./js/student.js?v=57";
import { loadEdit } from "./js/edit.js?v=57";
import { mfaRequired, renderMfaGate } from "./js/mfa.js?v=57";
import { applySupportLinks, getSettings } from "./js/settings.js?v=57";
import { toast } from "./js/ui.js?v=57";
import { T, applyTexts } from "./js/texts.js?v=57";

const IC = {
  home: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z"/><path d="M9 21v-6h6v6"/></svg>',
  how: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M9.2 9a2.8 2.8 0 0 1 5.5.7c0 1.8-2.7 2.3-2.7 3.8"/><circle cx="12" cy="17" r=".5"/></svg>',
  add: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5v14M5 12h14"/></svg>',
  bell: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.7 21a2 2 0 0 1-3.4 0"/></svg>',
  admin: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/><path d="M9 12l2 2 4-4"/></svg>',
  user: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-3.5 4.5-5 8-5s6.5 1.5 8 5"/></svg>',
  out: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="M16 17l5-5-5-5M21 12H9"/></svg>',
  in: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4"/><path d="M10 17l5-5-5-5M15 12H3"/></svg>',
  pair: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="8" r="3.2"/><path d="M2.5 20c1-3.2 3.6-4.6 6.5-4.6s5.5 1.4 6.5 4.6"/><circle cx="17.5" cy="9" r="2.6"/><path d="M16 15.2c2.6-.4 5 1 5.8 3.8"/></svg>',
  dash: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7" rx="2"/><rect x="14" y="3" width="7" height="7" rx="2"/><rect x="3" y="14" width="7" height="7" rx="2"/><rect x="14" y="14" width="7" height="7" rx="2"/></svg>',
};

/* ---------- drawer ---------- */
function openDrawer() {
  $("drawer").classList.add("open");
  $("drawer").setAttribute("aria-hidden", "false");
  $("burger").setAttribute("aria-expanded", "true");
  document.body.classList.add("drawer-open");
}
function closeDrawer() {
  $("drawer").classList.remove("open");
  $("drawer").setAttribute("aria-hidden", "true");
  $("burger").setAttribute("aria-expanded", "false");
  document.body.classList.remove("drawer-open");
}
$("burger").onclick = openDrawer;
$("drawerClose").onclick = closeDrawer;
$("drawerScrim").onclick = closeDrawer;
document.addEventListener("keydown", (e) => { if (e.key === "Escape") closeDrawer(); });

/* ---------- hash routing ---------- */
const VIEWS = ["home", "auth", "add", "admin", "listing", "account", "notifs", "how", "roommates", "roommate", "roommate-new", "student", "edit", "reset", "mfa"];
function toHash() {
  if (state.view === "listing" && state.listingId) return "#/s/" + state.listingId;
  if (state.view === "roommate" && state.postId) return "#/roommate/" + state.postId;
  if (state.view === "edit" && state.listingId) return "#/edit/" + state.listingId;
  return state.view === "home" ? "#/" : "#/" + state.view;
}
function fromHash() {
  const h = location.hash.replace(/^#\/?/, "");
  if (!h) return { view: "home" };
  const [name, id] = h.split("/");
  if (name === "s" && id) return { view: "listing", id };
  if (name === "roommate" && id) return { view: "roommate", id };
  if (name === "edit" && id) return { view: "edit", id };
  if (VIEWS.includes(name)) return { view: name };
  return { view: "home" };
}
let writingHash = false;
function syncHash() {
  const h = toHash();
  if (location.hash !== h) { writingHash = true; location.hash = h; }
}
window.addEventListener("hashchange", () => {
  if (writingHash) { writingHash = false; return; }
  const t = fromHash();
  if (t.view === state.view && (t.id || null) === (state.listingId || null) && t.view !== "listing" && t.view !== "roommate" && t.view !== "edit") return;
  if (t.id) { state.listingId = t.id; state.postId = t.id; }
  state.view = t.view;
  closeDrawer();
  render();
  window.scrollTo(0, 0);
});

/* ---------- navigation ---------- */
function go(view) {
  if (view === "out") { db.auth.signOut(); return; }
  state.view = view;
  closeDrawer();
  render();
  window.scrollTo(0, 0);
}

function renderNav() {
  const u = state.user, admin = state.profile?.role === "admin";
  const isProv = state.profile?.account_type === "provider";
  const items = [
    ["home", T.nav.available, IC.home],
    ["roommates", "شريك سكن", IC.pair],
    ["how", T.nav.how, IC.how],
    ...(u && isProv ? [["add", T.nav.addProvider, IC.add]] : []),
    ...(u && !isProv ? [["student", "لوحتي", IC.dash]] : []),
    ...(admin ? [["admin", T.nav.admin, IC.admin]] : []),
    ...(u ? [["account", T.nav.account, IC.user]] : []),
    ...(u ? [["out", isProv ? T.nav.logoutProvider : T.nav.logoutStudent, IC.out]] : [["auth", T.nav.login, IC.in]]),
  ];
  $("nav").innerHTML = items
    .map(([v, t]) => `<button data-view="${v}" class="${state.view === v ? "active" : ""} ${v === "out" ? "out" : ""}">${t}</button>`)
    .join("");
  $("drawerNav").innerHTML = items
    .map(([v, t, ic]) => `<button data-view="${v}" class="${state.view === v ? "active" : ""} ${v === "out" ? "out" : ""} ${v === "auth" ? "cta-m" : ""}">${ic}<span>${t}</span></button>`)
    .join("");
  document.querySelectorAll("nav [data-view], #drawerNav [data-view]").forEach((b) => (b.onclick = () => go(b.dataset.view)));
  const bell = $("bellBtn");
  bell.hidden = !u;
  bell.classList.toggle("active", state.view === "notifs");
  const du = $("drawerUser");
  if (u && state.profile) {
    const name = state.profile.full_name || "";
    du.hidden = false;
    du.innerHTML = `<span class="avatar">${(name.trim()[0] || "س").toUpperCase()}</span><div><b>${name || T.nav.account}</b><span>${isProv ? T.opt.provider : T.opt.student}${admin ? " · " + T.js.admin_15 : ""}</span></div>`;
  } else du.hidden = true;
}

function render() {
  const u = state.user;
  if (state.view === "add" && !u) state.view = "auth";
  if (state.view === "admin" && state.profile?.role !== "admin") state.view = "home";
  if (["account", "notifs", "student", "edit", "roommate-new"].includes(state.view) && !u) state.view = "auth";
  VIEWS.forEach((v) => { const el = $("view-" + v); if (el) el.hidden = state.view !== v; });
  document.body.classList.toggle("authed", !!u);
  renderNav();
  syncHash();
  if (state.view === "home") loadHome();
  if (state.view === "add" && u) loadMine();
  if (state.view === "admin") loadAdmin();
  if (state.view === "listing") loadListing();
  if (state.view === "roommates") loadRoommates();
  if (state.view === "roommate") loadRoommate();
  if (state.view === "roommate-new" && u) renderRoommateForm();
  if (state.view === "student" && u) loadStudent();
  if (state.view === "edit" && u) loadEdit();
  if (state.view === "account" && u) loadProfileForm();
  if (state.view === "notifs" && u) loadNotifs();
  else updateBell();
}

async function refresh() {
  const { data: { session } } = await db.auth.getSession();
  state.user = session?.user || null;
  state.profile = null;
  if (state.user) {
    const { data } = await db.from("profiles").select("*").eq("id", state.user.id).maybeSingle();
    state.profile = data;
    if (state.view === "auth") state.view = "home";
    if (await mfaRequired()) {
      state.view = "mfa";
      VIEWS.forEach((v) => { const el = $("view-" + v); if (el) el.hidden = v !== "mfa"; });
      renderMfaGate(() => { state.view = "home"; refresh(); });
      return;
    }
  }
  render();
}

$("bellBtn").onclick = () => go("notifs");

$("toggleAuth").onclick = () => {
  state.mode = state.mode === "login" ? "signup" : "login";
  $("authTitle").textContent = state.mode === "login" ? T.js.app_01 : T.js.app_02;
  $("authSubmit").textContent = state.mode === "login" ? T.js.app_03 : T.js.app_04;
  $("typeRow").hidden = state.mode === "login";
  $("forgotBtn").hidden = state.mode !== "login";
  $("toggleAuth").textContent = state.mode === "login" ? T.js.app_05 : T.js.app_06;
  $("msg").textContent = "";
};

$("photos").onchange = () => {
  const n = $("photos").files.length;
  const hint = $("photosHint");
  if (!hint) return;
  hint.textContent = n ? (n === 1 ? "صورة واحدة مختارة" : n + " صور مختارة") : T.js.form.pickHint;
  hint.classList.toggle("picked", n > 0);
};

$("authForm").onsubmit = async (e) => {
  e.preventDefault();
  $("msg").textContent = "";
  const email = $("email").value, password = $("password").value;
  if (state.mode === "login") {
    const { error } = await db.auth.signInWithPassword({ email, password });
    if (error) $("msg").textContent = T.js.app_07 + error.message;
  } else {
    const { data, error } = await db.auth.signUp({ email, password, options: { data: { account_type: $("accountType").value } } });
    if (error) $("msg").textContent = T.js.app_08 + error.message;
    else if (!data.session) $("msg").textContent = T.js.app_09;
    else { state.view = "account"; refresh(); }
  }
};

$("forgotBtn").onclick = () => sendReset({ preventDefault() {} });
$("resetForm").onsubmit = submitNewPassword;

$("addForm").onsubmit = async (e) => {
  e.preventDefault();
  const btn = $("addSubmit");
  if (!profileComplete()) { toast(T.js.app_10, "err"); state.view = "account"; render(); return; }
  btn.disabled = true; btn.textContent = T.js.app_11;
  const files = Array.from($("photos").files || []);
  const paths = files.length ? await uploadPhotos(files) : [];
  const amenities = {};
  document.querySelectorAll("[data-am]").forEach((c) => (amenities[c.dataset.am] = c.checked));
  const { error } = await db.from("listings").insert({
    title: $("title").value,
    type: $("type").value,
    area: $("area").value,
    price_egp: +$("price").value,
    residence_type: $("resType").value,
    beds_available: +$("beds").value || 1,
    rooms: +$("rooms").value || null,
    details: $("details").value,
    amenities,
    other_amenities: $("otherAm").value.trim() || null,
    photos: paths,
  });
  btn.disabled = false; btn.textContent = T.js.app_12;
  if (error) { toast("تعذر إرسال الإعلان: " + error.message, "err"); loadMine(); return; }
  e.target.reset();
  toast(T.js.toast_listing_sent, "ok");
  loadMine();
};

$("readAll").onclick = markAllRead;
$("adminAddForm").onsubmit = adminAddListing;

applyTexts();
setHooks(render, refresh);
if (window.SAKANY.GOOGLE_SIGNIN_ENABLED) {
  const gb = $("googleBtn");
  if (gb) {
    gb.hidden = false;
    $("orDiv").hidden = false;
    gb.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#4285F4" d="M23.5 12.3c0-.9-.1-1.5-.3-2.2H12v4.2h6.5c-.1 1.1-.8 2.7-2.4 3.8l3.7 2.9c2.3-2.1 3.7-5.2 3.7-8.7z"/><path fill="#34A853" d="M12 24c3.2 0 5.9-1.1 7.9-2.9l-3.7-2.9c-1 .7-2.4 1.2-4.2 1.2-3.2 0-5.9-2.1-6.8-5z"/><path fill="#FBBC05" d="M5.2 14.4c-.2-.7-.4-1.5-.4-2.4s.2-1.7.4-2.4L1.4 6.6C.5 8.4 0 10.1 0 12s.5 3.6 1.4 5.4z"/><path fill="#EA4335" d="M12 4.6c1.8 0 3 .8 3.7 1.4l3.3-3.2C17.9.9 15.2 0 12 0 7.4 0 3.2 2.7 1.4 6.6l3.8 3c.9-2.9 3.6-5 6.8-5z"/></svg>' + T.auth.google;
    gb.onclick = () => db.auth.signInWithOAuth({ provider: "google", options: { redirectTo: location.origin + location.pathname } });
  }
}
if (window.SAKANY.SHOW_TEST_BANNER === false) { const bn = $("testBanner"); if (bn) bn.remove(); }
setInterval(() => { if (state.user) updateBell(); }, 30000);
applySupportLinks();

document.querySelectorAll("[data-go]").forEach((b) => (b.onclick = () => {
  const g = b.dataset.go;
  if (g === "browse") { if (state.view !== "home") { state.view = "home"; render(); } $("searchbar").scrollIntoView({ behavior: "smooth", block: "start" }); return; }
  if (g === "roommates") { go("roommates"); return; }
  if (g === "how") { go("how"); return; }
  state.view = "auth"; render();
  if ((g === "signup") !== (state.mode === "signup")) $("toggleAuth").click();
  window.scrollTo(0, 0);
}));

["fArea", "fType", "fRes"].forEach((id) => ($(id).onchange = renderHome));
const fBeds = $("fBeds"); if (fBeds) fBeds.onchange = renderHome;
let priceTimer = null;
$("fPrice").oninput = () => { clearTimeout(priceTimer); priceTimer = setTimeout(renderHome, 350); };
$("searchGo").onclick = () => { renderHome(); $("listings").scrollIntoView({ behavior: "smooth", block: "start" }); };
["rmArea", "rmGender"].forEach((id) => { const el = $(id); if (el) el.onchange = renderRoommates; });

// quick area chips: drive the same #fArea filter
const chipBox = $("areaChips");
if (chipBox) {
  const areas = [["", T.opt.all], [T.opt.nearTheory, T.opt.nearTheory], [T.opt.nearHospital, T.opt.nearHospital], [T.opt.insideDamanhur, T.opt.insideDamanhur]];
  chipBox.innerHTML = areas.map(([v, t]) => `<button type="button" class="chip" data-area="${v}">${t}</button>`).join("");
  const syncChips = () => chipBox.querySelectorAll(".chip").forEach((c) => c.classList.toggle("on", c.dataset.area === $("fArea").value));
  chipBox.onclick = (e) => { const c = e.target.closest(".chip"); if (!c) return; $("fArea").value = c.dataset.area; syncChips(); renderHome(); };
  $("fArea").addEventListener("change", syncChips);
  syncChips();
}
// header state + gentle hero parallax (visual only)
{
  const hdr = document.querySelector("header");
  let tick = false;
  const onScroll = () => {
    if (tick) return; tick = true;
    requestAnimationFrame(() => {
      const y = window.scrollY;
      hdr.classList.toggle("scrolled", y > 8);
      const bg = document.querySelector(".hero-bg");
      if (bg && y < 700) bg.style.transform = `translate3d(0,${Math.round(y * 0.18)}px,0)`;
      tick = false;
    });
  };
  window.addEventListener("scroll", onScroll, { passive: true });
  onScroll();
}
// subnav: scroll + active state
document.querySelectorAll("[data-scroll]").forEach((b) => (b.onclick = () => {
  b.closest(".subnav")?.querySelectorAll("button").forEach((x) => x.classList.remove("on"));
  b.classList.add("on");
  const t = document.getElementById(b.dataset.scroll);
  if (t) t.scrollIntoView({ behavior: "smooth", block: "start" });
}));

db.auth.onAuthStateChange((event) => {
  if (event === "PASSWORD_RECOVERY") { state.view = "reset"; render(); return; }
  refresh();
});

// boot: honor a deep link like #/s/<listing-id>
{
  const t = fromHash();
  if (t.id) { state.listingId = t.id; state.postId = t.id; }
  state.view = t.view;
}
refresh();
