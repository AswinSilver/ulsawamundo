# Baseline critique (before redesign)

Captured with `shot.cjs` at 390, 820 and 1440 px in light and dark (90 shots, `manifest.json`). Contact sheets are in `sheets/` (three widths side by side, light/dark pairs). Every page was viewed; notes below name the generic tells found.

Overall tells shared by every page: Bricolage Grotesque with tight negative tracking; all-caps letter-spaced rust kickers above every heading; rust accent sprayed over links, icons, numbers, map districts, calendar today, chips and hover states; almost everything inside a rounded bordered card, often cards inside cards; icon-in-pill chips; arrow-up-right icons on cards; two-tone headlines; a large repeated logo block in the footer; mobile bottom tab bar with an oversized floating accent square; pale gradients/blur/soft shadows.

## Home
- Map sits in a rounded bordered card with margin, not a full-bleed hero; red districts dominate and the extruded red walls read as a 3D toy.
- Legend is three uppercase pill labels including jargon "Upcoming beacon"; drag hint is an uppercase pill.
- Kicker "KERALA FESTIVAL MAP: 14 DISTRICTS" with accent dot; two-tone headline "Find the ulsavam. / Follow the lights." with rust first words; drop shadow on CTA.
- Photo strip: every photo same rounded card with gradient caption overlay and expand icon; captions tiny (10 to 12 px) and clipped.
- Upcoming list is a bordered two-column card split into two columns leaving an empty half at desktop; month numerals tiny; uppercase footnote strip.
- "How a contribution works": five numbered step cards in a bordered grid (01 to 05), pure AI step-card pattern.
- Generic mountain-in-rounded-square logo mark with coral dot and letter-spaced "KERALA".
- Dark mode simply inverts paper to green-black; red districts glow orange.

## Explore
- Kicker "DISTRICT BY DISTRICT" and "DISTRICT EXPLORER"; third-level heading "Choose a district" with action button floating right.
- Fourteen identical cards, each with three stat columns (temples, churches, upcoming), gradient rust headers for any district with listings, HQ kickers ("HQ: KASARGAD"), arrow-up-right icons, gold dots. The single worst AI-tell grid in the product.
- Map wrapped in a card inside another card; "Next in line" list is another card with icon tiles.
- Very tall dead mobile scroll from stacked cards.

## Upcoming
- Kicker "CHRONOLOGICAL FEED"; headline "Upcoming in Kerala".
- Eight rounded icon chips for traditions, native date inputs showing `dd-mm-yyyy` with duplicate calendar icons, native selects, all inside one big bordered filter card.
- Rows sit in a bordered card per month; date ticket is a mini bordered card inside it; category chip with icon; countdown in rust; photo rounded.
- Desktop gives each row a huge mostly empty card; month heading tiny.

## Calendar
- Kicker "MONTH BY MONTH"; toolbar, grid and sidebar are four separate cards; selected day panel, agenda and explainer each carded.
- Rust filled circular today badge and rust tinted selected cell (accent abuse), mini event pills, tiny weekday labels.
- Mobile stacks toolbar, grid, panel, agenda into a very long page; bottom nav overlaps grid.

## Search
- Kicker "ACROSS KERALA"; "Search the atlas" jargon; giant rounded-full search pill; "TRY" uppercase label plus eight pill chips centred; centred column not left-aligned.
- Results are three separate cards with icon tiles, pill links, category chips.

## Contribute
- Kicker "ADD TO THE MAP. NO ACCOUNT NEEDED."; two-tone headline "Add an ulsavam / or perunnal."
- Native selects and `dd-mm-yyyy` date inputs with double calendar icons; numbered heading "01 What is it?" through "05 Send for review" inside one big card; sidebar card with numbered 1-2-3 steps; "What happens next" card repeated below.
- Two-column field grid on desktop cramped; desktop width is 640-ish but the form is boxed; helper text 12 px.

## Track
- Kicker "SUBMISSION TRACKING"; rhetorical headline "Where did my contribution go?".
- Input and button wrapped in a card; three identical rounded info cards for Pending / Needs information / Published; rust link at bottom; native error icon.

## District (Alappuzha)
- Header strip on surface card; uppercase meta line; small "Alappuzha / ആലപ്പുഴ" with Malayalam as tiny subtext.
- Map in rounded card with uppercase caption bar; the segment filter is a nested bordered wrap with rust active state.
- Upcoming and Taluks are two stacked cards with icon tiles and arrows; taluks shown as bordered pill rows.
- Institutions as a 3-column card grid: type chip with icon, tiny Malayalam subtext, "No festival listed yet" repeated 24 times, huge card height (mobile scroll 12k px).

## Taluk (Hosdurg)
- Same card-header pattern; kicker-like uppercase meta; map card; filter chips; identical institution card grid with double-boxed thumbnails and repeated empty lines.

## Institution (Adat Shiva Temple)
- Header card with type chip, huge Bricolage h1, Malayalam at 20px below; "Ulsavams here" card wrapper for a single empty sentence plus two rust buttons.
- Photo gallery is a large rounded card with overlaid gradient credit; map is another bordered box; controls row is a pile of rounded buttons and bordered coordinate pill; footer bar card with links.

## Festival (Attukal Pongala)
- Header card with category chip and "Verified" chip; next-date block inside a card with kicker "NEXT DATE"; dates list inside another card; each edition row has uppercase "UPCOMING / PAST" in gold, tiny meta; second map card; photos card; bottom card.

## About
- Kicker "ABOUT THE PROJECT"; two-tone headline "A community map of Kerala's festival year." with rust "Kerala's".
- Four stacked cards: "Why this exists", "What we will never do" (four mini cards with icons), "How the data is built" (icon tiles), "Take part" (radial gradient, extrabold headline); aside has numbered hierarchy chips (1-6) and three more cards. Reads as generic SaaS marketing.

## Privacy / Terms
- Kicker "LEGAL"; big Bricolage heading; body is a long series of numbered cards (01 to 08) each with an icon tile and card title; highlight boxes tinted rose; sidebar "at a glance" card, related links card, "Last updated" pill chip. Legal prose should be a quiet single column.

## Not found
- Kicker "404. OFF THE MAP"; two-tone centred headline; three rounded buttons with icons; centred block floating in whitespace.
