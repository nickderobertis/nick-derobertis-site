# Mock-ups: blending the contact section, and the timeline's interactive states

This page is for deciding; nothing here changes the site. Section 1 offers
lettered ways to make Home's contact section feel part of the page. Section 2
puts the live site's timeline and the redesign's side by side in each
interactive state and lists how they differ, without recommending either.

## How these were made

- **Redesign captures** come from the real built site at commit `5e4c5b3e`. It
  was built with `just prerender`, the command that produces the Pages
  artifact, and served locally with the repository's own server
  (`scripts/serve/serve-e2e.mjs`) at its Pages base path. Headless Chromium
  (Playwright 1.65) loaded Home and scrolled through it so lazy content loaded.
- **Contact images** then **added a stylesheet on top of the real page**. Every
  contact image, including the base, has Home option C (warm grey everywhere,
  faint rules, white cards) and nav option D applied, exactly as they appear in
  the earlier mock-ups. Each variant adds its own CSS on top of that. The
  content, data, fonts and icons are the site's own. The exact CSS is in the
  collapsed blocks in section 1. Each image runs from the bottom of the Awards
  section, through the contact section, to the timeline's heading, so both
  transitions show. Nav option D is applied but sits at the top of the page,
  outside these crops.
- **Timeline captures** are of the live site (https://nickderobertis.com) and of
  the redesign as it is built now, with no overlay CSS. They were taken on the
  same day with the same browser. Each is cropped to the chart card, plus
  whatever the interaction adds to it. The script drove each state as a visitor
  would:
  - **Hover:** a real pointer moved onto the bar.
  - **Filters:** a real click on each checkbox. Each filter was then turned back
    on before the next one was tested.
  - **Focus:** real Tab key presses.
  - **Phone tap:** a real touch tap with touch emulation on.

  Every state used the same bar on both sites: **Senior Software Engineer at
  Carbon Health Technologies**.
- **Viewports:** every capture used desktop 1280×800 or phone 375×812, at device
  pixel ratio 1, and no viewport was ever resized.
- **Panels taller than the viewport:** the live site's hover panel and tap panel
  run past the bottom of the viewport. Each is shown as **numbered scrolled
  portions** taken at the same fixed viewport:
  - Portion 1 starts at the card's top, just below the live site's fixed header.
  - Each next portion scrolls the page by exactly the height the previous one
    showed, so the portions join without a gap. One line of text can be split
    where two portions meet.
  - The live panel keeps showing the last bar the pointer touched. On desktop,
    the pointer was parked in the right margin, where no bar passes under it
    while the page scrolls.
  - Before each portion was captured, the script checked that the panel still
    showed "Carbon Health Technologies / Senior Software Engineer / Apr 2021 -
    Aug 2022".
- **The redesign's native tooltip** is drawn by the browser as its own window,
  outside the page, so a page screenshot cannot include it. It was captured
  from the screen instead:
  - A **headed** Chromium (Playwright 1.65) ran on a virtual X display (Xvfb,
    1600×1400, white root window), with the page at a 1280×800 viewport.
  - The real X pointer was moved onto the bar in small steps with libX11's
    `XWarpPointer`, so Chromium received real pointer motion. After 3 seconds
    the whole X screen was read with libX11's `XGetImage`.
  - The script located the page on the screen by matching it against
    Playwright's own screenshot of the viewport. It found the tooltip as the
    near-black pixels that appeared next to the pointer.
  - The image is cropped to the chart card plus the tooltip. The mouse cursor
    itself is not drawn, because X does not paint it into the screen image.
- **Contrast ratios** were measured from rendered pixels, not estimated. For
  each variant and width, the script recorded every text run's colour in the
  contact section. It then made the text transparent, captured the page again,
  and compared each text colour with every background pixel behind its text box
  (WCAG 2 relative luminance). This catches gradients and glows. Each variant
  reports its lowest ratio.
- **Phone width:** every contact variant was checked for sideways overflow at
  375px. The document's scroll width stayed at exactly 375px in all of them.
- **Format and size:** WebP at quality 72. There are **30 images, 618 KiB in
  total** (632,540 bytes).
- **Private details:** no image shows a phone number, a postal address or a map.
  The live site's own contact section, which shows them, was never captured.
  Contact option D reproduces that section's styling on the redesign's own
  contact content. The live timeline captures are cropped to the chart card, so
  the live nav (with its phone icon) is not in them either.
  - **Checked at capture time:** for each live hover and tap portion, the
    script scanned the chart card as it was being captured, with the panel
    open. It found no phone-number pattern, no street address, no
    state-and-ZIP pattern, no `tel:` link and no map image.
  - **Control:** the same scan run on the live page as a whole does find a
    phone number, an address and a map, so the scan is able to detect them.
  - **Redesign:** the same scan over the whole redesign Home page found none of
    them.

---

## 1. Contact section blending

Every option keeps what was chosen for contact: the "Contact" eyebrow, the
heading and its line, and the three action cards (Email, LinkedIn, GitHub). None
has a phone number, a postal address or a map. Every option keeps the
single-column card stack on phone.

| | Desktop (1280) | Phone (375) | Lowest text contrast (desktop / phone) |
|---|---|---|---|
| **Base**: Home C and nav D, with the contact section as it is now. | ![Base, desktop](contact-base-desktop.webp) | ![Base, phone](contact-base-phone.webp) | 4.93 / 4.77 |
| **A**: a white card on the warm grey, like the other sections. | ![Option A, desktop](contact-a-desktop.webp) | ![Option A, phone](contact-a-phone.webp) | 4.93 / 4.93 |
| **B**: a soft transition from the warm grey into the navy and back out. | ![Option B, desktop](contact-b-desktop.webp) | ![Option B, phone](contact-b-phone.webp) | 4.93 / 4.93 |
| **C**: a lighter tint of the navy in a rounded inset panel. | ![Option C, desktop](contact-c-desktop.webp) | ![Option C, phone](contact-c-phone.webp) | 4.93 / 4.93 |
| **D**: the live site's own contact treatment, without its phone, address or map. | ![Option D, desktop](contact-d-desktop.webp) | ![Option D, phone](contact-d-phone.webp) | 4.93 / 4.93 |

- **Base.** A full-width navy band with a blue glow and a coral glow, between
  two warm-grey sections. Its hard top and bottom edges are what makes it look
  out of place.
- **A: white card.**
  - The band becomes a white card the same width as the page's other content,
    with the site's soft shadow and a faint rule above and below, like every
    other section on option C.
  - The heading turns navy, the eyebrow coral, and the description muted grey.
  - LinkedIn and GitHub become light cards with blue icons; Email stays the
    solid coral card.
- **B: soft transition.** The band stays full width and navy, but its top and
  bottom fade from the warm grey into the navy over about 6–9rem. The glows
  move inside the solid part, and the content is unchanged.
- **C: lighter navy inset.**
  - The band becomes a contained panel in a lighter navy (#2c4a61) with large
    rounded corners and a faint highlight in its top-left corner, sitting on the
    warm grey with a faint rule below it.
  - The text and cards keep their light-on-dark styling.
- **D: the live site's treatment.** As on the live site:
  - No band at all: the section sits on the warm grey under the same faint rule
    the live site uses between sections.
  - A large, light-weight sans-serif heading in near-black (#212529), with the
    eyebrow in a dark coral (#a8322f).
  - All three cards become the live site's raised coral buttons (2px corners and
    a material shadow) with white text. They use the redesign's darker coral
    (#c8403f) because white on the live coral (#e44f4f) measures about 3.9:1,
    which fails AA.

### Contrast

Every option's lowest text ratio is at least 4.77:1, so each passes WCAG AA for
normal-size text (4.5:1). In every option the lowest ratio is white text on the
coral (#c8403f) Email card, or on all three coral cards in D: 4.93:1. The one
exception is the base at phone width. There its lowest ratio is 4.77:1, for the
sky-blue "CONTACT" eyebrow over the band's blue glow.

The next-lowest text in each option, apart from the coral cards:
- **A:** the muted card lines, 5.59:1.
- **B:** the light card lines over the coral glow, 7.27:1.
- **C:** the "CONTACT" eyebrow on the lighter navy, 5.49:1.
- **D:** every card is coral; text outside the cards measures above 4.93:1.

<details><summary>Home option C (applied under every contact image)</summary>

```css
body,.main,.home-main{background:#f1e9e9}
.skills-pane,.awards-pane{background:transparent}
.awards-pane{padding-bottom:clamp(3rem,7vw,6rem)}
.story-pane,.skills-pane,.awards-pane{position:relative}
.story-pane::before,.skills-pane::before,.awards-pane::before{content:"";position:absolute;top:calc(-.5 * var(--pane-gap));left:50%;translate:-50% 0;width:min(1110px,calc(100vw - 2 * var(--space)));border-top:1px solid rgb(0 0 0 / 10%)}
```

</details>

<details><summary>Nav option D (also applied under every contact image)</summary>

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

<details><summary>CSS added for A</summary>

```css
.home-main>.contact-pane[data-bleed]{margin-block:0;width:min(1110px,calc(100% - 2 * var(--space)));margin-inline:auto;padding:clamp(2.5rem,5vw,4rem) clamp(1.25rem,4vw,3rem);background:#fff;border:1px solid rgb(0 0 0 / 8%);border-radius:var(--radius-md);box-shadow:var(--shadow-soft);color:var(--ink);position:relative}
.contact-pane::before{content:"";position:absolute;top:calc(-.5 * var(--pane-gap));left:50%;translate:-50% 0;width:min(1110px,calc(100vw - 2 * var(--space)));border-top:1px solid rgb(0 0 0 / 10%)}
.awards-pane{padding-bottom:0}
.contact-pane>.section-heading{--eyebrow-color:var(--coral-strong);--title-color:var(--navy)}
.contact-pane .section-description{color:var(--muted)}
.contact-action{border-color:var(--line);background:var(--paper);color:var(--navy)}
.contact-action:hover{background:var(--sky)}
.contact-action-icon{--icon-color:var(--blue)}
.contact-action-text span{color:var(--muted)}
.contact-action[data-channel=email]{border-color:var(--coral-strong);background:var(--coral-strong);color:#fff}
.contact-action[data-channel=email] .contact-action-text span{color:#fff}
.timeline-pane{position:relative}
.timeline-pane::before{content:"";position:absolute;top:calc(-.5 * var(--pane-gap));left:50%;translate:-50% 0;width:min(1110px,calc(100vw - 2 * var(--space)));border-top:1px solid rgb(0 0 0 / 10%)}
```

</details>

<details><summary>CSS added for B</summary>

```css
.home-main>.contact-pane{padding-block:clamp(8rem,15vw,11rem);background-color:var(--navy);background-image:linear-gradient(#f1e9e9,rgb(241 233 233 / 85%) 20%,rgb(241 233 233 / 45%) 50%,rgb(241 233 233 / 12%) 80%,rgb(241 233 233 / 0)),linear-gradient(to top,#f1e9e9,rgb(241 233 233 / 85%) 20%,rgb(241 233 233 / 45%) 50%,rgb(241 233 233 / 12%) 80%,rgb(241 233 233 / 0)),radial-gradient(circle min(28rem,70vw) at 12% 50%,color-mix(in srgb,var(--blue) 80%,transparent),transparent),radial-gradient(circle at 85% 60%,color-mix(in srgb,var(--coral) 30%,transparent),transparent 40%);background-size:100% clamp(6rem,12vw,9rem),100% clamp(6rem,12vw,9rem),auto,auto;background-position:top,bottom,center,center;background-repeat:no-repeat}
```

</details>

<details><summary>CSS added for C</summary>

```css
.home-main>.contact-pane[data-bleed]{margin-block:0;width:min(1110px,calc(100% - 2 * var(--space)));margin-inline:auto;padding:clamp(2.5rem,5vw,4rem) clamp(1.25rem,4vw,3rem);border-radius:var(--radius-lg);background-color:#2c4a61;background-image:radial-gradient(circle min(28rem,70vw) at 10% 10%,rgb(255 255 255 / 7%),transparent)}
.awards-pane{padding-bottom:0}
.contact-action{background:rgb(255 255 255 / 10%)}
.timeline-pane{position:relative}
.timeline-pane::before{content:"";position:absolute;top:calc(-.5 * var(--pane-gap));left:50%;translate:-50% 0;width:min(1110px,calc(100vw - 2 * var(--space)));border-top:1px solid rgb(0 0 0 / 10%)}
```

</details>

<details><summary>CSS added for D</summary>

```css
.home-main>.contact-pane[data-bleed]{margin-block:0;padding:0 var(--space);background:transparent;color:#212529;position:relative}
.contact-pane::before{content:"";position:absolute;top:calc(-.5 * var(--pane-gap));left:50%;translate:-50% 0;width:min(1110px,calc(100vw - 2 * var(--space)));border-top:1px solid rgb(0 0 0 / 10%)}
.awards-pane{padding-bottom:0}
.contact-pane>.section-heading{--eyebrow-color:#a8322f;--title-color:#212529;--title-font:var(--font-sans);--title-weight:400;--title-tracking:0;--title-size:clamp(2.2rem,1.6rem + 2.5vw,3.125rem)}
.contact-pane .section-description{color:#3d4247}
.contact-action,.contact-action[data-channel=email]{border:0;border-radius:2px;background:var(--coral-strong);color:#fff;box-shadow:0 2px 2px 0 rgb(0 0 0 / 14%),0 3px 1px -2px rgb(0 0 0 / 20%),0 1px 5px 0 rgb(0 0 0 / 12%)}
.contact-action:hover,.contact-action[data-channel=email]:hover{background:#b23634}
.contact-action-icon,.contact-action[data-channel=email] .contact-action-icon{--icon-color:#fff}
.contact-action-text span,.contact-action[data-channel=email] .contact-action-text span{color:#fff}
.contact-action:focus-visible{outline-color:var(--coral-strong)}
.timeline-pane{position:relative}
.timeline-pane::before{content:"";position:absolute;top:calc(-.5 * var(--pane-gap));left:50%;translate:-50% 0;width:min(1110px,calc(100vw - 2 * var(--space)));border-top:1px solid rgb(0 0 0 / 10%)}
```

</details>

---

## 2. Timeline interactive states: live site versus redesign

The redesign's timeline is shown as it is built now: its current row order and
icons, with none of the earlier mock-up options applied. The row-order
difference is already covered in the earlier mock-ups, so the notes below cover
only the interactions.

### At rest

| | Live site | Redesign |
|---|---|---|
| **Desktop (1280)** | ![Live, at rest, desktop](timeline-rest-live-desktop.webp) | ![Redesign, at rest, desktop](timeline-rest-redesign-desktop.webp) |
| **Phone (375)** | ![Live, at rest, phone](timeline-rest-live-phone.webp) | ![Redesign, at rest, phone](timeline-rest-redesign-phone.webp) |

- **Desktop:** the live chart labels only 2020 on its axis, and writes a role
  beside its bar when the role does not fit inside. The redesign labels every
  year from 2011 to 2026, adds a row icon, and clips labels that do not fit
  inside their bar ("Senior Softw…", "Managing…").
- **Phone:** both abbreviate the organisations and roles. The live chart keeps
  role labels outside short bars ("Senior Eng", "MP"). The redesign clips them
  to a letter or two ("Se", "M"), and its icons take part of the narrow label
  column.

### Hovering a bar (desktop)

| | Live site (1280×800, portion 1 of 2) | Redesign (1280×800, headed browser, screen capture) |
|---|---|---|
| **Pointer on Senior Software Engineer** | ![Live, hovering a bar, portion 1 of 2: the chart and the top of the detail panel](timeline-hover-live-desktop-1.webp) | ![Redesign, hovering a bar: the browser's native tooltip beside the pointer](timeline-hover-redesign-desktop.webp) |

| | Live site (1280×800, portion 2 of 2, scrolled down) |
|---|---|
| **The rest of the live detail panel** | ![Live, hovering a bar, portion 2 of 2: the rest of the detail panel](timeline-hover-live-desktop-2.webp) |

- **What shows:**
  - **Live site:** no floating tooltip. A detail panel opens **below the chart,
    inside the card**, filled with the bar's own colour. It shows the
    organisation with its building or graduation-cap icon, the role, the dates
    ("Apr 2021 - Aug 2022") and the role's full bullet list.
  - **Redesign:** only the browser's native tooltip: a single line of small
    white text on black, "Senior Software Engineer at Carbon Health
    Technologies, 2021-04-12 to 2022-08-31", with ISO dates and no
    description.
- **Panel behaviour on the live site:** the panel makes the card grow from 753px
  to 1000px tall. It stays on the last bar hovered after the pointer leaves the
  chart; it was checked by moving the pointer away.
- **Where it sits:**
  - **Live site:** the panel sits below the chart, inside the card. A visitor
    must scroll to read all of it at 1280×800: portion 2 is the part below the
    fold.
  - **Redesign:** the tooltip appears after a delay, just below and to the
    right of the pointer, over the next row (Claimfound, Inc.). Because it is
    its own window, it runs past the chart's right edge and past the page's
    1280px width.
- **Hover styling:** the redesign's bar has no hover styling of its own.

### Toggling each filter

Both sites have the same two filters, **Employment** and **Education**, as native
checkboxes in a grey pill above the chart.

| | Live site | Redesign |
|---|---|---|
| **Employment off, desktop** | ![Live, employment off, desktop](timeline-employment-off-live-desktop.webp) | ![Redesign, employment off, desktop](timeline-employment-off-redesign-desktop.webp) |
| **Education off, desktop** | ![Live, education off, desktop](timeline-education-off-live-desktop.webp) | ![Redesign, education off, desktop](timeline-education-off-redesign-desktop.webp) |
| **Employment off, phone** | ![Live, employment off, phone](timeline-employment-off-live-phone.webp) | ![Redesign, employment off, phone](timeline-employment-off-redesign-phone.webp) |
| **Education off, phone** | ![Live, education off, phone](timeline-education-off-live-phone.webp) | ![Redesign, education off, phone](timeline-education-off-redesign-phone.webp) |

- **On and off:** the checkboxes look alike on both sites, since both are the
  browser's own (blue tick on, empty box off). The redesign's are a little
  larger and use the site font.
- **Employment off:**
  - **Live site:** the chart shrinks to the two universities. Its axis
    **rescales** to 2011–2021 with every year labelled, and its bars **change
    colour** (the Ph.D. turns navy, the B.S. brown).
  - **Redesign:** keeps the 2011–2026 axis and each bar's colour. Only the rows
    shrink.
- **Education off:**
  - **Live site:** keeps all ten rows in the same order, because the two
    universities still hold Graduate Assistant roles. Bars change colour again
    (CNC Partners turns red, Eastern Virginia Bankshares purple).
  - **Redesign:** keeps each bar's colour but **moves the two universities to
    the bottom**, below the Federal Reserve Board.
- **Phone:**
  - **Live site:** with Employment off, it shortens the university names to
    "Univ…" and "Virgi…" and widens the bars.
  - **Redesign:** keeps "UF" and "VCU" and its usual phone layout.

### Keyboard focus on a bar (desktop)

| | Live site | Redesign |
|---|---|---|
| **Desktop (1280), after tabbing to the last thing in the chart that takes focus** | ![Live, keyboard focus](timeline-focus-live-desktop.webp) | ![Redesign, keyboard focus](timeline-focus-redesign-desktop.webp) |

- **No bar takes focus on either site.** The live chart has 0 focusable bars out
  of 25 chart rectangles; the redesign has 0 out of 14 bars.
- **Where Tab goes:** on both, Tab goes from Employment to Education and then
  leaves the chart. The live site goes on to Skills' "View Chart" button; the
  redesign goes on to the Email contact card. The images show focus on the
  Education checkbox, the last stop in the chart.
- **Focus ring:** both show the browser's default focus ring on the checkbox
  (`outline: auto`), so focus visibility is the same.
- **Screen readers:** the redesign gives each bar an accessible name with the
  role, organisation and both dates, so a screen reader in browse mode can read
  every bar. The live page's text includes Google Charts' data table of every
  entry with its dates.
- **Detail panel by keyboard:** neither site lets a keyboard user open a bar's
  details. On the live site, the detail panel opens only from a pointer.

### Tapping a bar (phone)

| | Live site (375×812, portion 1 of 2) | Redesign (375×812) |
|---|---|---|
| **After tapping Senior Software Engineer** | ![Live, tapping a bar, portion 1 of 2: the chart and the top of the detail panel](timeline-tap-live-phone-1.webp) | ![Redesign, tapping a bar](timeline-tap-redesign-phone.webp) |

| | Live site (375×812, portion 2 of 2, scrolled down) |
|---|---|
| **The rest of the live detail panel** | ![Live, tapping a bar, portion 2 of 2: the rest of the detail panel](timeline-tap-live-phone-2.webp) |

- **Live site:** tapping a bar outlines it and opens the same detail panel as
  hovering on desktop, below the chart. It shows the organisation, the role,
  the dates and the full bullet list, and the card grows from 696px to 1085px
  tall.
- **Redesign:** tapping a bar does nothing visible. Mobile browsers do not show
  `title` tooltips on tap, so phone users can read only the bar's abbreviated,
  often clipped, label ("Se" here). They cannot reach the full role, the dates
  or any description.
