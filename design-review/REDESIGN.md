# ULSAVAM KERALA visual redesign

Direction: a printed temple notice board and a Malayalam panchangam. Paper and ink, one flame accent, a single kasavu double-stripe rule, a nilavilakku mark, Source Serif 4 with Noto Sans Malayalam, hairline separation, left-aligned asymmetric layouts. No API, data-rule, security, or test logic changed during the redesign itself; later additions (the header Malayalam calendar, removal of submission tracking and CAPTCHA, and the home South/North region switch with unlisted-place entry) are documented below.

## Artifacts

| Path | Contents |
| --- | --- |
| `design-review/before/` | 90 baseline screenshots (15 routes x 3 widths x 2 themes), `manifest.json`, `sheets/` contact sheets, `critique.md` |
| `design-review/after/` | 90 final screenshots (same matrix), `manifest.json`, `sheets/` contact sheets |
| `design-review/ml/` | 27 Malayalam screenshots (9 key routes x 3 widths, light) |
| `design-review/header-calendar/` | Header Malayalam calendar popover at 390, 820, 1024 and 1440, light and dark, English and Malayalam, plus the updated `/calendar` page |
| `design-review/tracking-removal/` | Home, Contribute, About, Privacy and Terms after removing submission tracking and CAPTCHA (390, 820, 1440; light and dark; English and Malayalam) |
| `design-review/region-map/` | Home 3D map with South Kerala (default) and North Kerala selected, and Contribute with the Listed and Not listed yet place modes (390, 820, 1440; light and dark; English and Malayalam) |
| `design-review/footer/` | Compact footer at 390, 820 and 1440, light and dark, English and Malayalam |
| `design-review/admin-login.png` | Private admin sign-in page after the token changes |
| `design-review/CONTRAST.md` | AA contrast ratios for every rendered token pair, light and dark |
| `design-review/audit.json`, `design-review/audit-summary.txt` | DOM audit of all 15 routes at 390 and 1440, light and dark |

## Design system (shared)

- **Tokens**: all colour lives in `apps/web/src/index.css` as `r g b` triples. `.pub` carries the redesigned light palette and legacy aliases; `html[data-theme='dark'] .pub` carries the dark palette. The private admin keeps the legacy `:root` tokens and is visually untouched (only missing `--c-admin-shell-*` tokens were defined so its sign-in panel renders as designed).
- **Type**: two families only. `Source Serif 4 Variable` for display, headings and UI; `Noto Sans Malayalam` for Malayalam. Bricolage Grotesque removed. Scale: display 56 to 68 (Home only), h1 40, h2 28, body 17, small 14, floor 13 (exceptions below). Tabular numerals via `.tnum` on dates, counts and coordinates.
- **Signature motif**: `.kasavu`, a thin double rule under the header and between sections. No other gold anywhere.
- **Logo**: custom nilavilakku SVG with the bilingual wordmark (ഉത്സവം / Ulsavam Kerala).
- **Radius and elevation**: 4px on inputs and buttons, 0 on images; no shadows except popovers and modals; no gradients or blur on public pages.
- **Components**: `Select`, `DateField` (one calendar icon, masked `YYYY-MM-DD` typing), `Field`, buttons, `StatusPill`, `EmptyState`, `PhotoGallery`, `PlacesMap`, `FestivalMap`, `KeralaMap3D`, `HeaderCalendar` (header Malayalam calendar popover), `Layout` (header, desktop nav, mobile bottom nav, compact footer) rewritten.
- **Copy**: no em dashes or middots in `apps/web/src`, `data/seed`, or any live public API response (scanned). No rhetorical headings; plain noun and verb headings throughout.

## Per-page changes

- **Home**: 3D map hero fills the first viewport (100svh minus header), full bleed, no card or margin. Camera is steeper and more top-down with lower extrusion; districts without listings are neutral paper-stone, districts with listings are ink-tinted, upcoming festivals are small flame dots, no red districts. Plain 12px labels with collision avoidance and dimming during drill-down; two-item legend; drag and zoom hint in a small tooltip. A South Kerala / North Kerala segmented control (South default) sits above the legend, and the 3D camera frames the seven districts of the selected half. Slim overlay panel lists the next three festivals in the selected half (static strip below the map on mobile and tablet, above the bottom nav). Below the map: Upcoming as one full-width column of hairline rows with large tabular day numerals left, name and place centre, days away right. The Wikimedia photo strip that followed Upcoming was removed on request, leaving one closing sentence with a link to Contribute.
- **Explore**: the 14 stat cards replaced by a sortable table (district in English and Malayalam, temples, churches, next festival) with a thin inline bar for counts, whole-row links and hairline rows. Search sits above the table. Map stays full width without a card frame.
- **Upcoming**: eight icon chips replaced by a compact filter area: a "When" segmented control (All, next 7 days, next 30 days), From and To date fields, and styled selects for Tradition, District and Place. Active filters appear as plain removable flame text. Rows have no card border or radius, sticky month headings, a small thumbnail on the right, hairline dividers and underline on hover.
- **Calendar**: kicker and four card wrappers removed. Toolbar, three styled selects (Tradition, Place, District), grid and day panel sit on paper with hairlines. Today is an ink underline, the selected cell an ink outline and sunk fill, never flame. Event names wrap up to three lines instead of truncating; mobile cells show small square dots and the agenda wraps titles. List view and the "Why dates move each year" note kept as plain text.
- **Search**: left-aligned field, no pill or suggestion chips. Results are hairline-separated rows with thumbnails. Short or empty queries list districts as plain links.
- **Contribute**: single column capped at 640px, headline "Add a festival", plain fieldset legends (What is it? / When is it this year? / Where is it held? / Photos and source / Send for review) with no numbers. The place fieldset starts with a Listed / Not listed yet segmented control (Listed default). Listed mode searches the chosen district and picking a match shows a plain confirmation row (name, type, district, coordinates, "Choose another") while hiding the type and pin fields; Not listed yet reveals the place type, pin map and coordinate inputs for a temple or church that is not on the map. Custom select and date controls, 14px helper text, inline validation and error-summary focus kept. Sidebar removed; what happens next sits under the submit button as plain paragraphs. Required-field asterisks are ink, photo tiles are square, the add-photo tile and the empty map placeholder are neutral.
- **District**: title pairs the English and Malayalam name at the same size and weight; stats are one inline sentence; map unframed; filter is a neutral segmented control with a flame active state. Upcoming, taluks and institutions are hairline lists. Institution rows are single column (two columns at wide widths), thumbnail optional, and the repeated "No festival listed yet" line is gone: the festival line only appears when a place has a festival.
- **Taluk**: same header, map, filter and list treatment as District; no card grid, no repeated empty lines.
- **Institution**: title block on paper with plain meta, no chip. "Ulsavams here" is a plain section with a hairline and a text action, not a card. Photo gallery is large with captions below and no overlay; map controls are plain buttons with the coordinate readout as a single small bordered pill; footer links are plain text rows.
- **Festival**: bilingual heading with the Malayalam name inline at the same weight; next date as a large tabular date line; editions table separated by hairlines with plain "Upcoming" and "Past" text; map and photos unframed with captions below; one small coordinate pill.
- **About**: prose in a 65ch column, no cards or icon tiles. "What we will never do" is a hairline definition list; hierarchy is a numbered hairline list; "Take part" is plain text with a primary button and a text link.
- **Privacy / Terms**: quiet single 65ch prose column with a small hairline "At a glance" table on Privacy; numbered sections are headings and paragraphs, not cards; inline code chips use the UI font; cross-links are plain text.
- **Not found**: left-aligned plain heading, one sentence, primary button and two text links; no centred block, no icons.
- **Footer**: compact wordmark and one-line description, three short link groups (Explore, Take part, About), legal nav with Privacy, Terms and the photo note. The large repeated logo block is gone.

## Header Malayalam calendar (added after the redesign)

- **Conversion (`apps/web/src/lib/malayalamCalendar.ts`)**: Kollavarsham solar calendar with the twelve months from Chingam to Karkidakam. Month starts are the sidereal Sankranti instants (Meeus solar longitude, Lahiri ayanamsa, IST); a Sankranti before 1:00 PM starts the month that day, otherwise the next day. Validated against all 36 month starts for 2025, 2026 and 2027 on Prokerala (for example Chingam 1, 1202 = 17 August 2026; Dhanu 1, 1202 = 16 December 2026). Month starts are cached per Gregorian year.
- **Header trigger (`apps/web/src/components/HeaderCalendar.tsx`)**: a 40px icon button in the header actions with today's Malayalam date ("Dhanu 5" / "ധനു 5") from 640px up, icon only on small phones. It sits beside the existing Calendar nav link and uses ink and sunk only; no accent colour.
- **Popover**: a transient overlay (`shadow-pop`, surface, rule border) anchored under the header on tablet and desktop and fixed full-width with a scroll region on phones. It shows the Gregorian month with the Malayalam month range ("Vrischikam – Dhanu 1202"), previous/next month buttons, a Sunday-first grid with Gregorian day and Malayalam day number in each cell, and an ink square marker on days with a published edition. Selecting any date lists every festival edition on that day from `/api/v1/festivals/calendar`, with festival name, category, institution, district and date range, linking to the festival page. Today is marked by an underline, the selected day by sunk fill and an ink inset outline. Closes on Escape (focus returns to the trigger), outside click, or route change. Empty days state plainly that no festival is listed.
- **Calendar page**: `/calendar` cells now carry the Malayalam day number (Malayalam month name on day 1 of a month in the accessible label), the month heading shows the Malayalam months covered, and the selected-day panel shows the full Malayalam date.
- **Design rules**: no new colour tokens or hardcoded hex; all text is 13px or larger except the `.th` weekday header; no new content card; no gradients or blur.

## Submission tracking and CAPTCHA removal (added after the redesign)

- **Public tracking removed**: the `/track` page and `/track/:code` routes are gone, along with the header, footer, mobile-nav, About, Privacy, Terms and Contribute links to them. `GET /api/v1/submissions/status/:referenceCode` and the Track-only `SubmissionStatus` type and `statusLabel` helper are removed. The API and web app no longer expose a submission reference code publicly; the database column and the owner-only admin panel still keep it as an internal identifier.
- **CAPTCHA removed**: `POST /api/v1/captcha`, `lib/captcha.ts` and the `svg-captcha` dependency are removed. The Contribute form's human-check field, image refresh button, client validation and error handling are gone. Anti-abuse is the existing route rate limit (20 submissions per 10 minutes) plus the per-IP database cap (10 per hour on a keyed IP hash). The "Where did you hear about it?" source note is kept as attribution, not tracking.
- **Contribute copy**: the success screen keeps the confirmation heading, explanation, duplicate warning and actions, and drops the reference-code block and tracking link. The submit fieldset now ends with the primary button and one paragraph: a moderator checks the place, date and pin by hand, then publishes the entry; dates are kept per year and never copied over.
- **Legal and About copy**: Privacy drops the human-check/CAPTCHA sentence and the tracking link; Terms drops the reference-code bullet and changes "bypass the human check and rate limits" to "bypass rate limits"; About's "Take part" says the map is only as good as the people who add to it, no account is needed, and approved entries appear on the map and its pages. Both legal pages are dated 20 December 2026.
- **Routing and SEO**: `/track` and `/track/...` now return the 404 page; `robots.txt` no longer lists `Disallow: /track`; the sitemap still excludes search, admin and API routes.
- **Design rules**: the new copy and layout follow the existing rules; the audit now covers 14 routes (56 cases) and all pass.

## Home region switch, gallery removal and unlisted place entry (added after the redesign)

- **South / North Kerala switch**: the home map hero now shows one half of the state at a time. South Kerala is the default and holds Thiruvananthapuram, Kollam, Alappuzha, Pathanamthitta, Kottayam, Idukki and Ernakulam; North Kerala holds Thrissur, Palakkad, Malappuram, Kozhikode, Wayanad, Kannur and Kasaragod. The two-button segmented control (`role="group"`, `aria-pressed`, "South Kerala" / "North Kerala") sits at the top-left of the map above the legend and tooltip. Switching rebuilds the 3D scene with only that half's districts, camera target and markers; the overview distance is computed from the visible districts' bounding box and the viewport aspect ratio, so each half fills the frame on phones and desktop alike. The "Next festivals" overlay and its mobile strip list only that half's upcoming editions, and an open district drawer closes when the region changes. The map hero height on phones subtracts the fixed bottom nav so the mobile festival strip is never covered.
- **Gallery removed**: the "From the festivals" photo strip and `HomeGallery.tsx` were removed from the home page, along with the `/discovery/photos` request it made. Photo galleries on institution and festival pages are unchanged.
- **Unlisted temple or church**: the Contribute place fieldset has an explicit "Listed" / "Not listed yet" choice. Listed searches real institutions in the chosen district and, once a match is picked, submits `institution_id` with the festival so no duplicate place is created; typing a new name clears the pick and validation asks for a listed match or the Not listed yet mode. Not listed yet is the inline-place flow that already existed on the API: free-text name, temple or church type, district, pin map and coordinates are sent as `place`, and on approval the moderator creates the institution, festival and edition together. English and Malayalam copy and the intro sentence were updated to mention it.
- **Design rules**: the switch reuses the existing `.seg` control (flame active segment only), the confirmation row is a plain bordered surface with no shadow, and no new colour tokens or hardcoded hex were added.

## Compact footer

The four-column footer (brand block plus three headed link columns and a separate legal bar) was replaced by a single short block: the full nilavilakku mark with the ഉത്സവം / Ulsavam Kerala wordmark and one sentence (Temple and church festival dates, checked by hand before publishing.) on the left, and the site links in one wrapping inline nav on the right. The bottom copyright, Legal and photo-credit bar was removed on request; Privacy and Terms of use remain linked from the Contribute consent line, from each other, and in the sitemap. On phones the footer shows only the three links that live nowhere else on a small screen (Districts, Calendar, About the project), because the bottom nav already carries Map, Upcoming and Add; District map, Upcoming, Add a festival and Search appear from the tablet breakpoint up. Footer height is 129px on desktop, 148px on tablet and 166px on mobile in both English and Malayalam, with no text under 13px and no overflow at 390, 820 or 1440.

## Acceptance checks

| Check | Result | Evidence |
| --- | --- | --- |
| (a) Squint test: one focal point per page | Pass | Home: 3D map. Explore: table. Upcoming: list. Calendar: grid. Contribute: form column. Entity pages: title and photo. Checked on contact sheets at all three widths, light and dark. |
| (b) Logo-cover test: not a generic SaaS or tourism template | Pass | Nilavilakku mark, Source Serif 4 with Noto Sans Malayalam, paper and ink, kasavu rule, hairline tables, no gradients or pill cards. |
| (c) Kickers | 0 on all 14 routes | `audit.json`: `kickers` and `kickerClasses` are 0 in all 56 cases. Only `.th` table headers are uppercase, at 12px. |
| (c) Contained surfaces | 0 everywhere; 1 on Institution and Festival | The single counted element on those two pages is the small coordinate readout pill beside the map, not a content card. No content card or card-in-card anywhere. |
| (c) Accent uses | Only primary button, active nav/filter state, festival marker | `audit.json` classifies every flame text or background as one of the three allowed kinds; `OTHER` is 0 in all 56 cases. See "Interpretations" below for the brand mark and map pin. |
| (c) Font families | 2 (`Source Serif 4 Variable`, `Noto Sans Malayalam`) | `audit.json` `fonts` on all 56 cases. |
| (c) Text under 13px | 0 non-allowed | `audit.json` `smallNonAllowed` is 0 everywhere. 12px is used only on the 3D map district labels and `.th` table headers, as specified. |
| (d) No overflow, overlap, clipping or dead zones at 390, 820, 1440 | Pass | `scrollW == innerW` in all 56 audit cases; all 90 after screenshots reviewed individually or on contact sheets, plus 27 Malayalam screenshots, the tracking-removal screenshots and the region-map screenshots. Fixed during review: Upcoming date and select widths, Calendar select order and mobile dots, Calendar event wrapping, District and Taluk repeated empty line, Contribute place-suggestion box overflowing its grid column on phones, home mobile hero strip under the bottom nav. |
| (e) Dark mode designed, AA contrast | Pass | `CONTRAST.md`: all rendered text pairs at or above 4.5:1, markers and boundaries at or above 3:1, in both themes. |

## Interpretations and exemptions

- **12px text**: the brief asks for a 13px floor and also for 12px map labels and 12px table column headers. Those two uses stay at 12px; every other text is 13px or larger.
- **Brand mark**: the flame in the nilavilakku logo is the brand colour, not an accent use.
- **Map pins**: the selected pin on the Leaflet maps uses flame to mark the active place (active state). Festival dots on the 3D map are the "festival is coming" marker. Neither is counted as a separate accent use.
- **Focus and skip link**: keyboard focus outlines and the skip link use the accent as an active/primary control state.
- **Legacy aliases**: inside `.pub`, old utility names such as `forest-*`, `gold-*` and `acid` resolve to ink or flame so stray legacy classes cannot reintroduce rust or gold. The admin still uses the original tokens.

## Verification

- `npm run typecheck`: clean (API and web).
- `npm run build`: clean (API and web).
- `npm run test:smoke`: 98 passed, 0 failed (includes checks that `/api/v1/captcha`, `/api/v1/submissions/status/:code`, `/track` and `/track/:code` return 404, and that submissions do not return a reference code).
- SEO script: 34/34 passed.
- Meta and DOM script: 48 passed, 0 failed.
- Design audit: ALL PAGES PASS (14 routes, 56 cases).
- Public API copy scan: no em dashes or middots in 16 live JSON responses.
- Admin: `/admin` renders the legacy sign-in page; smoke exercises admin APIs and passes.
- Header calendar script: 28 passed, 0 failed (open, date selection and event list, adjacent-month day, next/previous month, Today, Escape with focus return, outside click, header and panel fit at 390, 820, 1024 and 1440, light and dark, English and Malayalam). Header width checked at 640, 768, 1024, 1100 and 1280 with no overflow.
- Region switch, gallery removal and Contribute place-mode script: 23 passed, 0 failed (home defaults to South Kerala with the seven south district labels, North Kerala click shows the seven north labels, no festival-gallery copy, mobile hero ends above the fixed bottom nav, Listed search shows real matches, picking a match shows the confirmation and hides type and pin, Listed submit without a pick asks for a listed match or Not listed yet, Not listed yet reveals type and pin, the unlisted submission reaches the success screen with no reference code and is stored pending, mobile bottom nav has three items).
- Region-map screenshots: `design-review/region-map/` (19 PNGs) reviewed at 390, 820 and 1440, light and dark, English and Malayalam.
- Footer screenshots: `design-review/footer/` (7 PNGs) reviewed at 390, 820 and 1440, light and dark, English and Malayalam; footer height 129px desktop, 148px tablet, 166px mobile; mobile shows logo, one sentence and a single row of three links; no copyright or legal bar; no text under 13px; no horizontal overflow.
- Malayalam month-start check: 36/36 Prokerala dates matched for 2025 to 2027.
