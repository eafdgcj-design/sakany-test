# Sakany test (off Base44)
Static Arabic RTL site (GitHub Pages) + Supabase (auth, profiles, listings with Row Level Security).

- Public sees approved listings only; owners add listings as "pending" and manage their own.
- Any visitor can open a listing details page; a logged-in student can send one interest request per listing (table `interest_requests`, status pending/accepted/declined). The provider sees requests on their own listings, admins see all of them.
- Admins (profiles.role = 'admin') see all listings and approve/reject from لوحة الإدارة.
- Owner dashboard ("أضف سكنك"): own listings with status, photos, incoming requests (beds, move-in, note), plus pause/resume and delete. Any edit or resume puts the listing back to "pending" (the `protect_listing_status` trigger blocks owners from self-approving).
- Notifications: bell in the header with an unread counter (polled every 30s), a notifications page, and "mark all read". Rows are written by DB triggers, so they work even if the browser is closed.
- Admin page: real counters (listings by status, users, requests, accepted), user list with activate/deactivate (`profiles.is_active`), and editable `platform_settings`.
- Test only: no real data. Not connected to the Base44 production app.

## Data model (phase 1)
- `profiles`: one row per user. `account_type` (student/provider), `role` (user/admin), `full_name`, `phone`, `whatsapp`, `college`, `year_level` (students), `provider_kind` (owner/broker/company).
- `listings`: `type`, `area`, `price_egp`, `details`, `residence_type` (students/females/priority), `beds_available`, `rooms`, `amenities` (jsonb key->bool), `other_amenities`, `photos` (storage paths), `admin_added`, `status` (pending/approved/rejected/paused).
- `listing_contacts`: provider contact name/phone/whatsapp per listing. Never readable by the public: only the listing owner, admins, and a student whose interest request was accepted, through the `get_listing_contact(listing_id)` function.
- `interest_requests`: `listing_id`, `student_id`, `beds_requested`, `move_in`, `note`, `status` (pending/accepted/declined). Unique per (listing, student).
- `platform_settings`: admin-editable limits (`max_listings_per_provider`, `max_interest_requests_per_student`, `default_max_price`).
- `notifications`: per-user rows with `read_at`; written by triggers (new listing, new request, request decision, listing decision). Users read only their own.

## Migrating data from Base44 (safety net)
This prototype uses plain tables (profiles, listings, interest requests). If Base44 data is needed, export each entity from the Base44 dashboard (data/entities view, CSV or JSON download, if available on the plan), then import the CSV into the matching Supabase table (Table Editor > Import CSV). Map columns by name. Users cannot be moved with passwords; they re-register. Not verified against the live Base44 app (it was not touched).


## Where things live (file and function map)
```
index.html      all page markup: <header>, nav container, one <section id="view-*"> per page
style.css       the whole design system (colors in :root, components, mobile-first media queries at 720px and 1000px)
app.js          the entry point: navigation, view switching, session bootstrap, form wiring
js/db.js        the Supabase client (createClient with the public anon key from config.js)
js/util.js      shared helpers + constants: $ , esc, fmtDate, photoUrl, normPhone, isTest, labels, RESIDENCE, MOVE_IN, PROVIDER_KIND, AMENITIES, SETTING_LABELS
js/state.js     the shared UI state (user, profile, view, listingId) + the render/refresh hooks (setHooks, rerender, refreshApp)
js/ui.js        presentational pieces: card(listing, opts) and amenityGrid(listing)
js/listings.js  public side: loadHome (filters), loadListing (details page + interest form + request limit), sendInterest, uploadPhotos
js/provider.js  provider dashboard: loadMine, ownerSetStatus (pause/resume), ownerDelete
js/notifs.js    notification bell + page: updateBell, loadNotifs, markAllRead
js/admin.js     admin page: loadAdmin, loadUsers, loadSettings, decideRequest, setStatus
js/account.js   account page: profileComplete, loadProfileForm, loadMyRequests
config.js       window.SAKANY = { SUPABASE_URL, SUPABASE_ANON_KEY, SHOW_TEST_BANNER, GOOGLE_SIGNIN_ENABLED }  (public anon key only)
logo.jpg        the Sakany logo used in the header
schema.sql      the full database schema (tables, RLS policies, triggers, functions) - run it in the Supabase SQL editor
```

Modules talk through `js/state.js`: a view module that needs to switch pages calls `rerender()` (and `refreshApp()` after a profile change), so no module imports `app.js` and there are no import cycles. The `card()` helper in `js/ui.js` is the single place a listing card is rendered; its `opts` are `clickable`, `status`, `owner` (pause/resume/delete) and `admin` (approve/reject).

## Database (Supabase project `sakany-test`)
| Table | Purpose |
| --- | --- |
| `profiles` | one row per user (auto-created on signup). `account_type` student/provider, `role` user/admin, name, phone, whatsapp, college, year_level, provider_kind, `is_active` |
| `listings` | the ads. `status` pending/approved/rejected/paused, residence_type, beds_available, rooms, `amenities` jsonb, `other_amenities`, `photos` text[] (storage paths), `admin_added` |
| `listing_contacts` | private contact data per listing (name, phone, whatsapp). Never public |
| `interest_requests` | one row per (listing, student): beds_requested, move_in, note, status pending/accepted/declined, decided_at/by |
| `platform_settings` | key/value limits: `max_listings_per_provider`, `max_interest_requests_per_student`, `default_max_price` |
| `notifications` | per-user rows (type, title, body, link_view, link_id, read_at) written by triggers |

Functions and triggers: `is_admin()`, `get_listing_contact(listing_id)` (security definer; owner, admin, or an accepted student only), `notify_admins()`, the notification triggers on listings and interest_requests, `protect_profile_fields` (nobody changes their own role/account_type), `protect_listing_status` (owners cannot self-approve; edits and resume go back to pending).
Storage: bucket `listings` - public read, authenticated upload, owner delete.

## How to change X
- **Change colors, spacing, fonts:** `style.css`, the `:root` block at the top. Every component uses those variables.
- **Add a page:** add `<section id="view-NAME" hidden>` in `index.html`, add `NAME` to the array in `render()`, add a nav button in `renderNav`, and write a `loadNAME()` called from `render()`.
- **Add a field to a listing:** add the column in Supabase, add it to `schema.sql`, add the input in the `#addForm` markup, read it in the `$("addForm").onsubmit` insert, and render it in `loadListing`.
- **Add an amenity:** append `[key, "الاسم"]` to `AMENITIES` in `app.js` (the grid, the add form, and the details page all read from that one array).
- **Change the limits:** from the admin page (إعدادات المنصة), no code needed. The per-student request limit is enforced in `loadListing` before the form is shown.
- **Change the notification text or who gets it:** the triggers in `schema.sql` (`notify_admins`, the `*_notify` trigger functions).
- **Change the contact-reveal rule:** `get_listing_contact` in `schema.sql`.
- **Deploy:** push to `main` on `eafdgcj-design/sakany-test`; GitHub Pages publishes in about a minute. Bump `?v=N` on `app.js` and `style.css` in `index.html` on every change so browsers pick it up.
- **Add a test account:** sign up on the site, then set `account_type` (and `role='admin'` for an admin) in the Supabase table editor.

## Google sign-in
The site uses Supabase Auth with the Google provider; the button (#googleBtn, "الدخول بحساب جوجل") is rendered by app.js only when GOOGLE_SIGNIN_ENABLED is true in config.js.

- Google Cloud: project sakany-516515, OAuth client "Sakany Web" (Web application), authorised redirect URI https://wdphdezkayebdmmujivb.supabase.co/auth/v1/callback. The consent screen is in Testing mode, so only the listed test users can sign in (eafdgcj@gmail.com is listed). Publishing the app or adding more testers happens in Google Auth Platform -> Audience.
- Supabase: Authentication -> Sign In / Providers -> Google is enabled and holds the client ID and secret. The secret lives only in the Supabase dashboard, never in this repo.
- Supabase: Authentication -> URL Configuration has Site URL https://eafdgcj-design.github.io/sakany-test/ and the redirect allow list entry https://eafdgcj-design.github.io/sakany-test/** .
- The client calls db.auth.signInWithOAuth with redirectTo = the current page, so the session comes back to the same view.
- Rotating the secret: Google Cloud -> Clients -> Sakany Web, then paste the new secret in Supabase and save.

## Status
Test data removed on 2026-12-02 (banner + all test listings). The old rows are kept as JSON in the table `public._backup_20261202` (RLS on, no policies) if anything needs restoring. SHOW_TEST_BANNER in config.js controls the test banner.
Done: details page, interest requests, admin review, provider dashboard (add/list/pause/resume/delete/incoming requests), notifications with triggers, profile page + my requests, admin users/settings/counters, admin-added listing on behalf of an owner, the "كيف تعمل سكني" page, design system (mobile-first, navy/cyan), modular js/ split, and Google sign-in (Supabase provider + test user + button).
Next: none scheduled - the site is ready for a real listing, or for publishing the Google consent screen out of Testing mode when real users arrive.


## Texts, font and look
- **All visible wording lives in `js/texts.js`.** Object `T` with nested keys. HTML elements use `data-t="home.heroTitle"` (also `data-t-placeholder`, `data-t-title`, `data-t-alt`); `applyTexts()` fills them. JS modules import `T` and read `T.js.<file>_NN` or `T.nav.*`.
- **How to change a wording:** edit the string in `js/texts.js`. Then bump `texts.js?v=N` in every import (app.js and js/*.js) and `app.js?v=N` in index.html, otherwise the browser serves the cached old text.

### Design system (v3, Dec 2026)
Everything is in `style.css`, starting with the `:root` token block. Change a token there and the whole site follows.
- **Colour:** `--navy-900/800/700/600` (structure, header, footer), `--teal/--teal-600` (accent, links, focus), `--amber/--amber-600` (primary call to action, featured), `--sand-50/100/200` (page and card surfaces), `--ink/--ink-2/--muted` (text), `--ok/--warn/--danger` (states). Never hard-code a hex in a component; use a token.
- **Spacing:** `--s-1` (4px) to `--s-9` (72px), a 4px scale. Sections use `--s-8`/`--s-9`, cards `--s-4`/`--s-5`.
- **Type:** `--fs-xs` to `--fs-4xl`. Headings use `--font-h` (Cairo 600-900); body uses `--font`. Arabic needs the larger line-height set on `body`, don't tighten it.
- **Shape and depth:** `--r-sm/--r/--r-lg/--r-pill` radii and `--e-1/--e-2/--e-3` elevations. Cards sit on `--e-1`, floating things (search bar, sticky panel) on `--e-3`.
- **Visual language:** arch frames (a large top radius) on hero photos and step numbers, a star-lattice pattern (`--pattern`, used on the hero, the CTA band and the footer), photo-first listing cards, a bento photo gallery on the details page, and a sticky price/request panel.
- **Components:** `.hero-*` (home hero), `.searchbar` + `#areaChips`, `.lcard` (listing card), `.gallery` + `.gcount`, `.dgrid`/`.dside` (details layout), `.stats`/`.stat` (admin counters), `.subnav` (chips), `.filepick` (photo picker), `.notif` (notifications), `.empty` (empty state), `.skel` (loading skeleton), `.foot-grid` (footer).
- **States:** every list has a loading skeleton, an empty state and, where a query can fail, an error state with a retry. Empty states must not invent content.
- **Motion:** `js/fx.js` adds the scroll reveal and the header's scrolled state; `prefers-reduced-motion` turns all of it off. Keep new animation inside that guard.
- **Mobile first:** base styles are the phone layout; `@media (min-width:720px)` and `(min-width:1000px)` add the wider layouts. The details page reorders its side panel above the long sections below 900px.

### Hero and section photos
`img/hero.jpg` and `img/band.jpg` are free-licence photos from Pexels, used only as decorative backgrounds behind a navy gradient in the home hero and the closing CTA band. They are never used inside listing cards, listing photos or the details gallery; those always come from the listing's own `photos` in Supabase.
- hero.jpg: https://www.pexels.com/photo/modern-bedroom-with-elegant-decor-and-ample-lighting-36777975
- band.jpg: https://www.pexels.com/photo/modern-sunlit-bedroom-interior-design-36777598

### Cache busting
After editing CSS, JS or texts, bump the `?v=N` query on `style.css` and `app.js` in index.html, and on the module imports inside app.js / js/*.js (`texts.js?v=`, `ui.js?v=`, `listings.js?v=`). GitHub Pages serves these with a long cache, so an unbumped file can keep an old copy in the browser.

### Branches and preview
- `main` is the live prototype (https://eafdgcj-design.github.io/sakany-test/).
- `redesign` holds the visual overhaul. Nothing is merged into `main` from it.
- The copy repo `eafdgcj-design/sakany-preview` publishes its own `redesign` branch at https://eafdgcj-design.github.io/sakany-preview/ so the new design can be opened on a phone without touching `main`. It is a snapshot, not a live mirror.

## Parity with Base44 (Dec 9, 2026)
Branch `feature/parity-base44`. The gaps found by comparing the Base44 app with this repo are closed here; everything already working is unchanged.

- **Roommate ads (شريك سكن)** — `js/roommates.js`, table `roommate_posts` + `roommate_contacts`. A student posts one ad (limit from `platform_settings.max_roommate_posts_per_student` or their own `profiles.listing_limit`), admin reviews it, edits send it back to review, pause/resume/delete. Contact numbers are readable by students and admins only (`roommate_contacts` RLS) — never by providers or guests.
- **Listing edit** — `js/edit.js` (`#/edit/<id>`). The provider edits their own listing (goes back to review, enforced by `protect_listing_status`); the admin edits any listing and keeps its status.
- **Interest request lifecycle** — four states `pending (جديدة) / reviewing (تحت المراجعة) / accepted (مقبولة) / declined (مرفوضة)`, plus `admin_note` (sent to the student in the notification and shown in their dashboard) and `request_notes.contact_log` (admin only, never exposed to students).
- **Listing admin note** — `listings.admin_note` shows on the provider's dashboard card and in the rejection notification.
- **Limits** — `profiles.interest_limit` and `profiles.listing_limit` override the platform limits; enforced in the database by `enforce_listing_limit`, `enforce_interest_limit` and `enforce_roommate_limit` (admins are exempt).
- **Provider sees approved requests only**, with the student's name, college and year (no phone) through `get_request_student(request_id)`.
- **Student dashboard** — `js/student.js` (`#/student`): request counts, accepted count, roommate quota, latest requests, own roommate ads.
- **Forgot password** — link on the login form (`resetPasswordForEmail`) + `#/reset` view for the new password.
- **Beds filter** — `#fBeds` on the home search ("N سرير أو أكثر").
- **Support number** — `platform_settings.support_whatsapp`; the floating button and footer link read it (`js/settings.js`), the number only ever appears inside the wa.me link.
- **Two-step verification** — `js/mfa.js`, Supabase Auth TOTP (free plan). SMS/phone MFA needs Supabase's paid Advanced MFA add-on, so it is not used.

Apply the database part once in the Supabase SQL editor: `schema-parity.sql` (additive only: new columns, new tables, new triggers; re-runnable).
Preview: https://eafdgcj-design.github.io/sakany-preview/ (published from the `redesign` branch of `eafdgcj-design/sakany-preview`). `main` stays untouched until Eslam approves.
