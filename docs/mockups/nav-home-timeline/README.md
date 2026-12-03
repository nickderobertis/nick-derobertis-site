# Mock-ups: navigation, Home background, timeline icons, and timeline order

This page is for choosing options; nothing here changes the site. Each area shows
the live site (https://nickderobertis.com) and the redesign as it is now, then
lettered options. Pick one letter per area, or mix them, and the build step
that follows will implement it. Section 4 explains the timeline order bug and
how to fix it.

## How these were made

- **Redesign captures and every option** come from the real built site at
  commit `5e4c5b3e`. It was built with `just prerender`, the same command that
  produces the Pages artifact, and served locally with the repository's own
  server at its Pages base path. Headless Chromium (Playwright 1.65) loaded
  each page and scrolled through it so that lazy images loaded. For each option
  it then **added a stylesheet on top of the real page**: the content, data,
  fonts, logo and icons are the site's own. The "Order fix" preview is the one
  exception: it moves the existing rows into a new order rather than adding CSS.
  Each option's exact CSS is in the collapsed block below its table.
- **Live captures** are of https://nickderobertis.com, taken the same day with
  the same browser and viewports.
- **Viewports:** desktop 1280×800 and phone 375×812, at device pixel ratio 1.
  Every image is cropped to the area it concerns:
  - Nav images show the header bar. On phone the menu is opened first, so every
    link is visible.
  - Home images run from the bottom of the carousel to the top of the timeline
    card, scaled to 50% so the whole page fits.
  - Timeline images show the chart card.
- **On the desktop nav options**, the pointer rests on **Research** to show the
  hover state. **Home** is the active page in every nav capture.
- **Contrast ratios** were measured in the browser from the colours each option
  actually rendered, not estimated: WCAG 2 relative luminance of a link's text
  against the first opaque background behind it. Each option reports its
  lowest ratio in each state.
- **Format and size:** WebP at quality 72. There are **34 images, 840 KiB in
  total** (860,028 bytes).
- **Private details:** the live Home capture stops at the divider above the live
  site's Contact section, because that section shows a phone number and a
  postal address. The live nav's phone icon appears, but no number does.

---

## 1. Navigation

Every option keeps what the live nav has: a dark bar, the logo and name at the
left, compact uppercase links beside them, and the Email, LinkedIn and GitHub
icons at the right. The live nav's phone icon and its CV link are left out,
because the redesign has neither. The contact links show icons only, but each
keeps its "Email", "LinkedIn" or "GitHub" text for screen readers.

| | Desktop (1280) | Phone (375, menu open) |
|---|---|---|
| **Live site** | ![Live nav, desktop](nav-live-desktop.webp) | ![Live nav, phone](nav-live-phone.webp) |
| **Redesign now** | ![Current nav, desktop](nav-current-desktop.webp) | ![Current nav, phone](nav-current-phone.webp) |
| **A**: the old nav with light polish. | ![Option A, desktop](nav-a-desktop.webp) | ![Option A, phone](nav-a-phone.webp) |
| **B**: the same layout on the redesign's navy, with underline states. | ![Option B, desktop](nav-b-desktop.webp) | ![Option B, phone](nav-b-phone.webp) |
| **C**: a near-black bar with a coral pill for the active page. | ![Option C, desktop](nav-c-desktop.webp) | ![Option C, phone](nav-c-phone.webp) |
| **D**: a charcoal bar with all the links in one row on phone, no menu. | ![Option D, desktop](nav-d-desktop.webp) | ![Option D, phone](nav-d-phone.webp) |

- **A: the old nav with light polish.** Keeps the live bar colour (#343a40),
  its coral uppercase links and its icon-only contacts. The changes:
  - The coral is lightened from #e44f4f to #ff7a7a, because the live coral fails
    AA on that bar.
  - The redesign's type and a little more spacing.
  - The active link turns white with a coral underline, and hover turns white.
  - The redesign's Menu button opens the links on phone.
- **B: navy bar.** The same layout on the redesign's navy (#0f2a3f):
  - Light grey-blue links that turn sky blue on hover.
  - The active link is white with a coral underline.
  - Sky-blue contact icons.
  - The Menu button on phone.
- **C: night bar with a pill.** A near-black navy bar (#0a1926):
  - Grey-blue links, with a slightly lighter tile behind a hovered link.
  - The active page is a small coral pill.
  - White contact icons.
  - The Menu button on phone.
- **D: one-row phone nav.** A deeper charcoal (#24282c):
  - Light-grey links. Hover turns them white with a white underline; the active
    page is coral with a coral underline.
  - Coral contact icons.
  - On phone there is no menu: the brand and the icons share the top row, and
    all five links fit in one row beneath it.

### Contrast and phone reach

| | Brand name | Links | Hovered link | Active link | Contact icons¹ | Phone: every link reachable |
|---|---|---|---|---|---|---|
| Live site | 11.51 | **3.03 (fails AA)** | n/a | n/a | 3.03 | in one disclosure (hamburger) |
| Redesign now | 14.36 | 5.59 | n/a | 14.75 | 14.36 | in one disclosure (Menu) |
| **A** | 11.51 | 4.56 | 11.51 | 11.51 | 4.56 | in one disclosure (Menu): all 8 links visible once open |
| **B** | 14.75 | 11.17 | 8.87 | 14.75 | 8.87 | in one disclosure (Menu): all 8 links visible once open |
| **C** | 17.80 | 10.17 | 13.92 | 4.93 (white on the coral pill) | 16.00 | in one disclosure (Menu): all 8 links visible once open |
| **D** | 14.84 | 10.78 | 14.84 | 5.88 | 5.88 | in one row: all 5 page links in one line with no sideways scrolling; icons in the top row |

Every option's lowest text ratio is at least 4.56:1, so each passes WCAG AA for
normal-size text (4.5:1). The live nav's links measure 3.03:1, which fails AA;
that is why option A lightens the coral. The "Phone" column was checked in the
browser: after the menu opens, every page and contact link lies inside the
375px viewport. For D, the five page links share one line and the page does not
scroll sideways.

¹ The contact icons are graphics, so the WCAG threshold for them is 3:1. Every
option clears 4.5:1 anyway.

<details><summary>CSS applied for A</summary>

```css
.site-header{background:#343a40;border-bottom:0;color:#fff}
.header-inner{min-height:3.75rem;width:min(1200px,calc(100% - 2rem));justify-content:flex-start;gap:1.75rem}
.brand{font-size:1.2rem;font-weight:500;letter-spacing:0;color:#fff}
.brand .brand-logo{height:2.6rem}
.header-links{flex:1;justify-content:space-between}
.nav-list{gap:.15rem}
.nav-link{color:#ff7a7a;text-transform:uppercase;font-size:.8rem;letter-spacing:.07em;font-weight:600;border-radius:0;padding:.5rem .65rem}
.header-contacts{gap:0;--icon-color:#ff7a7a}
.header-contacts .contact-link{padding:.5rem .6rem;border-radius:var(--radius-sm)}
.header-contacts .contact-icon{--icon-size:1.15rem}
.header-contacts .contact-link > span:not(.contact-icon){position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
.menu-toggle{background:transparent;color:#fff;border:1px solid #5b636b;border-radius:var(--radius-sm);text-transform:uppercase;font-size:.8rem;letter-spacing:.07em;gap:.5rem;align-items:center}
.menu-toggle::before{content:"";width:1rem;height:.7rem;background:linear-gradient(currentcolor 0 0) top/100% 2px no-repeat,linear-gradient(currentcolor 0 0) center/100% 2px no-repeat,linear-gradient(currentcolor 0 0) bottom/100% 2px no-repeat}
@media (max-width:820px){
 .header-inner{justify-content:space-between;padding:.5rem 0;width:calc(100% - 1.5rem)}
 .brand{font-size:1.05rem}
 .header-links{border-top:1px solid #5b636b;padding-top:.5rem}
 .nav-list{flex-direction:column;align-items:stretch}
 .nav-link{padding:.7rem .5rem;font-size:.85rem}
 .header-contacts{justify-content:flex-start}
}
.nav-link:hover,.nav-link:focus-visible{background:transparent;color:#fff}
.nav-link[aria-current=page]{background:transparent;color:#fff;box-shadow:inset 0 -2px #ff7a7a}
.header-contacts .contact-link:hover{background:#454c54}
```

</details>

<details><summary>CSS applied for B</summary>

```css
.site-header{background:#0f2a3f;border-bottom:0;color:#fff}
.header-inner{min-height:3.75rem;width:min(1200px,calc(100% - 2rem));justify-content:flex-start;gap:1.75rem}
.brand{font-size:1.2rem;font-weight:500;letter-spacing:0;color:#fff}
.brand .brand-logo{height:2.6rem}
.header-links{flex:1;justify-content:space-between}
.nav-list{gap:.15rem}
.nav-link{color:#d5e2ea;text-transform:uppercase;font-size:.8rem;letter-spacing:.07em;font-weight:600;border-radius:0;padding:.5rem .65rem}
.header-contacts{gap:0;--icon-color:#8ed2f0}
.header-contacts .contact-link{padding:.5rem .6rem;border-radius:var(--radius-sm)}
.header-contacts .contact-icon{--icon-size:1.15rem}
.header-contacts .contact-link > span:not(.contact-icon){position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
.menu-toggle{background:transparent;color:#fff;border:1px solid #2f4a5f;border-radius:var(--radius-sm);text-transform:uppercase;font-size:.8rem;letter-spacing:.07em;gap:.5rem;align-items:center}
.menu-toggle::before{content:"";width:1rem;height:.7rem;background:linear-gradient(currentcolor 0 0) top/100% 2px no-repeat,linear-gradient(currentcolor 0 0) center/100% 2px no-repeat,linear-gradient(currentcolor 0 0) bottom/100% 2px no-repeat}
@media (max-width:820px){
 .header-inner{justify-content:space-between;padding:.5rem 0;width:calc(100% - 1.5rem)}
 .brand{font-size:1.05rem}
 .header-links{border-top:1px solid #2f4a5f;padding-top:.5rem}
 .nav-list{flex-direction:column;align-items:stretch}
 .nav-link{padding:.7rem .5rem;font-size:.85rem}
 .header-contacts{justify-content:flex-start}
}
.nav-link:hover,.nav-link:focus-visible{background:transparent;color:#8ed2f0}
.nav-link[aria-current=page]{background:transparent;color:#fff;box-shadow:inset 0 -2px #e2474b}
.header-contacts .contact-link:hover{background:#0a1926}
```

</details>

<details><summary>CSS applied for C</summary>

```css
.site-header{background:#0a1926;border-bottom:0;color:#fff}
.header-inner{min-height:3.75rem;width:min(1200px,calc(100% - 2rem));justify-content:flex-start;gap:1.75rem}
.brand{font-size:1.2rem;font-weight:500;letter-spacing:0;color:#fff}
.brand .brand-logo{height:2.6rem}
.header-links{flex:1;justify-content:space-between}
.nav-list{gap:.15rem}
.nav-link{color:#b7c6d0;text-transform:uppercase;font-size:.8rem;letter-spacing:.07em;font-weight:600;border-radius:0;padding:.5rem .65rem}
.header-contacts{gap:0;--icon-color:#edf4f7}
.header-contacts .contact-link{padding:.5rem .6rem;border-radius:var(--radius-sm)}
.header-contacts .contact-icon{--icon-size:1.15rem}
.header-contacts .contact-link > span:not(.contact-icon){position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
.menu-toggle{background:transparent;color:#fff;border:1px solid #2a3a48;border-radius:var(--radius-sm);text-transform:uppercase;font-size:.8rem;letter-spacing:.07em;gap:.5rem;align-items:center}
.menu-toggle::before{content:"";width:1rem;height:.7rem;background:linear-gradient(currentcolor 0 0) top/100% 2px no-repeat,linear-gradient(currentcolor 0 0) center/100% 2px no-repeat,linear-gradient(currentcolor 0 0) bottom/100% 2px no-repeat}
@media (max-width:820px){
 .header-inner{justify-content:space-between;padding:.5rem 0;width:calc(100% - 1.5rem)}
 .brand{font-size:1.05rem}
 .header-links{border-top:1px solid #2a3a48;padding-top:.5rem}
 .nav-list{flex-direction:column;align-items:stretch}
 .nav-link{padding:.7rem .5rem;font-size:.85rem}
 .header-contacts{justify-content:flex-start}
}
.nav-link{border-radius:var(--radius-sm)}
.nav-link:hover,.nav-link:focus-visible{background:#1d2e3c;color:#fff}
.nav-link[aria-current=page]{background:#c8403f;color:#fff}
.header-contacts .contact-link:hover{background:#1d2e3c}
```

</details>

<details><summary>CSS applied for D</summary>

```css
.site-header{background:#24282c;border-bottom:0;color:#fff}
.header-inner{min-height:3.75rem;width:min(1200px,calc(100% - 2rem));justify-content:flex-start;gap:1.75rem}
.brand{font-size:1.2rem;font-weight:500;letter-spacing:0;color:#fff}
.brand .brand-logo{height:2.6rem}
.header-links{flex:1;justify-content:space-between}
.nav-list{gap:.15rem}
.nav-link{color:#d9dcdf;text-transform:uppercase;font-size:.8rem;letter-spacing:.07em;font-weight:600;border-radius:0;padding:.5rem .65rem}
.header-contacts{gap:0;--icon-color:#ff7a7a}
.header-contacts .contact-link{padding:.5rem .6rem;border-radius:var(--radius-sm)}
.header-contacts .contact-icon{--icon-size:1.15rem}
.header-contacts .contact-link > span:not(.contact-icon){position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
.menu-toggle{background:transparent;color:#fff;border:1px solid #3d4349;border-radius:var(--radius-sm);text-transform:uppercase;font-size:.8rem;letter-spacing:.07em;gap:.5rem;align-items:center}
.menu-toggle::before{content:"";width:1rem;height:.7rem;background:linear-gradient(currentcolor 0 0) top/100% 2px no-repeat,linear-gradient(currentcolor 0 0) center/100% 2px no-repeat,linear-gradient(currentcolor 0 0) bottom/100% 2px no-repeat}
@media (max-width:820px){
 .header-inner{justify-content:space-between;padding:.5rem 0;width:calc(100% - 1.5rem)}
 .brand{font-size:1.05rem}
 .header-links{border-top:1px solid #3d4349;padding-top:.5rem}
 .nav-list{flex-direction:column;align-items:stretch}
 .nav-link{padding:.7rem .5rem;font-size:.85rem}
 .header-contacts{justify-content:flex-start}
}
.nav-link:hover,.nav-link:focus-visible{background:transparent;color:#fff;box-shadow:inset 0 -2px #fff}
.nav-link[aria-current=page]{background:transparent;color:#ff7a7a;box-shadow:inset 0 -2px #ff7a7a}
.header-contacts .contact-link:hover{background:#3a4046}
@media (max-width:820px){
 [data-interactive] .menu-toggle{display:none}
 .header-inner{row-gap:0;padding:.35rem 0 0}
 .header-links,[data-interactive][data-menu=closed] .header-links{display:contents}
 .header-contacts{order:1;margin-left:auto}
 .header-links>nav{order:2;flex-basis:100%;border-top:1px solid #3d4349}
 .nav-list{flex-direction:row;flex-wrap:nowrap;justify-content:space-between}
 .nav-link{font-size:.72rem;letter-spacing:.05em;padding:.65rem .3rem}
}
```

</details>

---

## 2. Home page background

The redesign alternates oddly. The cards and the "Who am I?" story sit on the
page colour; Skills and Awards each get their own blush band, with a strip of
the page colour between the two; then comes the navy contact band. The
redesign's Home order differs from the live site's, but the options change only
the background.

| | Desktop (1280, at 50%) | Phone (375, at 50%) |
|---|---|---|
| **Live site** | ![Live Home, desktop](home-live-desktop.webp) | ![Live Home, phone](home-live-phone.webp) |
| **Redesign now** | ![Current Home, desktop](home-current-desktop.webp) | ![Current Home, phone](home-current-phone.webp) |
| **A**: one continuous background, with hairline dividers. | ![Option A, desktop](home-a-desktop.webp) | ![Option A, phone](home-a-phone.webp) |
| **B**: a light, regular alternation. | ![Option B, desktop](home-b-desktop.webp) | ![Option B, phone](home-b-phone.webp) |
| **C**: the live site's treatment. | ![Option C, desktop](home-c-desktop.webp) | ![Option C, phone](home-c-phone.webp) |

- **A: continuous background with hairlines.** Skills and Awards lose their
  blush bands, so every section above the contact band sits on the one page
  colour, with a thin rule (the site's #e2e8ec) between sections. The navy
  contact band becomes the only full-width band.
- **B: light, regular alternation.** Each section becomes a full-width band with
  no gaps between bands. The bands alternate the page colour and the light sky
  tint (#eef5f9): cards, story, skills, awards. The navy contact band and the
  timeline follow.
- **C: the live site's treatment.** The whole page uses the live site's warm grey
  (#f1e9e9). No section has its own band; the live site's faint rule (1px, 10%
  black) separates them, and the white cards stand out against the grey as they
  do on the live site.

<details><summary>CSS applied for A</summary>

```css
.skills-pane,.awards-pane{background:transparent}
.awards-pane{padding-bottom:clamp(3rem,7vw,6rem)}
.story-pane,.skills-pane,.awards-pane{position:relative}
.story-pane::before,.skills-pane::before,.awards-pane::before{content:"";position:absolute;top:calc(-.5 * var(--pane-gap));left:50%;translate:-50% 0;width:min(1100px,calc(100vw - 2 * var(--space)));border-top:1px solid #e2e8ec}
```

</details>

<details><summary>CSS applied for B</summary>

```css
.home-main{--pane-gap:0px}
.home-cards,.story-pane,.skills-pane,.awards-pane{padding-block:clamp(2.5rem,5vw,4.5rem);box-shadow:0 0 0 100vmax var(--band);clip-path:inset(0 -100vmax);background:var(--band)}
.home-cards,.skills-pane{--band:#fbfcfd}
.story-pane,.awards-pane{--band:#eef5f9}
.timeline-pane{padding-top:clamp(3rem,6vw,5rem)}
```

</details>

<details><summary>CSS applied for C</summary>

```css
body,.main,.home-main{background:#f1e9e9}
.skills-pane,.awards-pane{background:transparent}
.awards-pane{padding-bottom:clamp(3rem,7vw,6rem)}
.story-pane,.skills-pane,.awards-pane{position:relative}
.story-pane::before,.skills-pane::before,.awards-pane::before{content:"";position:absolute;top:calc(-.5 * var(--pane-gap));left:50%;translate:-50% 0;width:min(1110px,calc(100vw - 2 * var(--space)));border-top:1px solid rgb(0 0 0 / 10%)}
```

</details>

---

## 3. Timeline icons

The redesign puts a large 24px icon (a graduation cap or a building) in a 32px
slot beside every organisation. The live site shows no icons in its chart.

| | Desktop (1280) | Phone (375) |
|---|---|---|
| **Live site** | ![Live timeline, desktop](timeline-live-desktop.webp) | ![Live timeline, phone](timeline-live-phone.webp) |
| **Redesign now** | ![Current timeline, desktop](timeline-current-desktop.webp) | ![Current timeline, phone](timeline-current-phone.webp) |
| **A**: small inline icons. | ![Option A, desktop](timeline-a-desktop.webp) | ![Option A, phone](timeline-a-phone.webp) |
| **B**: the live site's treatment. | ![Option B, desktop](timeline-b-desktop.webp) | ![Option B, phone](timeline-b-phone.webp) |
| **C**: no icons. | ![Option C, desktop](timeline-c-desktop.webp) | ![Option C, phone](timeline-c-phone.webp) |

- **A: small inline icons.** The cap and the building shrink to a 14px muted
  glyph just before the name. They mark the row's kind quietly instead of
  forming a column of large icons.
- **B: the live site's treatment.** As on the live site: no icons, and the
  organisation's name on one line, right-aligned in grey, cut with an ellipsis
  when it is too long.
- **C: no icons.** The icons are removed and everything else is kept, so the name
  gets the whole label column and wraps as it does now.

These captures keep the redesign's current row order, so they compare only the
icon treatment. Section 4 shows the corrected order.

<details><summary>CSS applied for A</summary>

```css
.timeline-organization{justify-content:flex-end;gap:.4rem}
.timeline-organization-name{flex:0 1 auto}
.timeline-icon{--icon-size:.875rem;width:.875rem;height:.875rem;color:#5a6872;order:0}
@media (max-width:700px){.timeline-organization{justify-content:flex-start}}
```

</details>

<details><summary>CSS applied for B</summary>

```css
.timeline-icon{display:none}
.timeline-organization{justify-content:flex-end;padding:0 .9rem}
.timeline-organization-name{flex:0 1 auto;color:#444;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;overflow-wrap:normal}
@media (max-width:700px){.timeline-organization{padding:0 .4rem}}
```

</details>

<details><summary>CSS applied for C</summary>

```css
.timeline-icon{display:none}
```

</details>

---

## 4. Timeline order: what's wrong and how to fix it

**How it differs.** The live site lists organisations by start date, **most
recent first**. The redesign lists them in the order they appear in the CV data
file, which puts **every education entry first, then professional employment,
then academic employment**.

| Row | Live site (and the fix) | Redesign now |
|---|---|---|
| 1 | Stealth Mode Startup | University of Florida |
| 2 | Carbon Health Technologies | Virginia Commonwealth University |
| 3 | Spendoso, LLC | Spendoso, LLC |
| 4 | Parliament Tutors | Stealth Mode Startup |
| 5 | Claimfound, Inc. | Carbon Health Technologies |
| 6 | University of Florida | Claimfound, Inc. |
| 7 | Virginia Commonwealth University | Parliament Tutors |
| 8 | CNC Partners | CNC Partners |
| 9 | Eastern Virginia Bankshares | Eastern Virginia Bankshares |
| 10 | Federal Reserve Board of Governors | Federal Reserve Board of Governors |

So it is not a simple reversal: the two universities jumped to the top, and the
recent jobs are out of order among themselves (Spendoso above Stealth and
Carbon Health; Claimfound above Parliament Tutors). Both columns were read from
the rendered pages; the phone captures show the same order.

**What the live site does.** The live site fetches its entries from
`https://nickderobertis.com/api/timeline/`. That endpoint returns them sorted by
`begin_date`, newest first, and the live chart makes one row per organisation in
the order each organisation first appears. Ties keep the API's order.

**The code that causes it.** Two pieces combine:
- `libs/data-access-core/vendor/codegen/domains/timeline.json` holds the vendored
  CV entries in the CV's section order: the three education entries, then nine
  professional roles (not date-sorted: Spendoso, LLC from 2022-08 comes before
  Stealth Mode Startup from 2022-11), then the two academic roles.
- `groupTimelineEntries` in `libs/data-access-timeline/src/index.ts` builds rows
  with a `Map` keyed by organisation, so the row order is the order each
  organisation first appears in that file. `useTimelineModel`
  (`apps/timeline/src/use-timeline-model.ts`) passes it the filtered entries
  unsorted.

Nothing on the way sorts by date.

**The fix (for the build step, not made here).** In `groupTimelineEntries`, sort
a copy of the entries by `start` descending before grouping, as a stable sort so
that equal dates keep their order in the file. For example:
`[...entries].sort((a, b) => b.start.localeCompare(a.start))`. The dates are ISO
`YYYY-MM-DD` strings, so comparing them as strings orders them correctly. This
gives exactly the live order above, and it orders the entries inside each row
the same way the live site does: Staff before Senior at Carbon Health, and
Graduate Assistant, then M.S., then B.S. at VCU. Doing it in the shared library
rather than the component keeps the order correct for every consumer, and a
unit test on `groupTimelineEntries` should assert the live order.

A side effect worth knowing: the redesign stacks a row's entries in two lanes,
alternating first lane, second lane by position. With the current order, VCU's
first-lane entries are the M.S. and the Graduate Assistant role, whose dates
overlap, so the Graduate Assistant bar paints over the M.S. bar. In the desktop
"Redesign now" capture only a dark sliver of the M.S. bar shows at its left edge. With the fix, the first lane
holds Graduate Assistant and the B.S., which do not overlap, so all three bars
show, as on the live site.

**Preview of the corrected row order.** Only the rows are reordered here; bars
inside a row keep their current order.

| | Desktop (1280) | Phone (375) |
|---|---|---|
| **Order fix** (rows in the live site's order) | ![Corrected order, desktop](timeline-order-desktop.webp) | ![Corrected order, phone](timeline-order-phone.webp) |
