# Visual differences between the redesign and nickderobertis.com

This report lists every visible difference found between the redesigned site
and the live site at <https://nickderobertis.com>. The differences are grouped
by **pattern**: one cause that shows up in several places. For each pattern it
gives what changed, why, which pages it affects with live-vs-redesign
screenshots, and what keeping, adjusting or reverting it would involve.

It recommends nothing; the decisions are yours. Where a requirement (contrast,
privacy) limits what a revert could do, the pattern says so.

## Summary

D = desktop (1280x800), P = phone (375x812). "—" means the pattern does not
show on that page.

| # | Pattern | Home | Bio | Research | Software | Courses |
|---|---------|------|-----|----------|----------|---------|
| 1 | [Typography](#1-typography) | D P | D P | D P | D P | D P |
| 2 | [Palette and surfaces](#2-palette-and-surfaces) | D P | D P | D P | D P | D P |
| 3 | [Header, navigation and footer](#3-header-navigation-and-footer) | D P | D P | D P | D P | D P |
| 4 | [Buttons, cards and spacing](#4-buttons-cards-and-spacing) | D P | D P | D P | D P | D P |
| 5 | [Banner and photo treatment](#5-banner-and-photo-treatment) | D P | D P | D P | D P | D P |
| 6 | [Contact section](#6-contact-section) | D P | — | — | — | — |
| 7 | [Content added or removed](#7-content-added-or-removed) | D P | — | D P | D P | D P |
| 8 | [Section and item order](#8-section-and-item-order) | D P | — | — | D P | — |
| 9 | [Icons and logos](#9-icons-and-logos) | D P | D P | D P | D P | D P |
| 10 | [Skills chart and timeline](#10-skills-chart-and-timeline) | D P | — | — | — | — |
| 11 | [Phone layout](#11-phone-layout) | P | P | P | P | P |

## How the screenshots were made

- **When:** 2026-11-29, 20:07–20:12 UTC.
- **Live site:** <https://nickderobertis.com>, at `/`, `/bio`, `/research`,
  `/software` and `/courses`.
- **Redesign:** the production artifact built by `just prerender` from commit
  `b6fb5c09`, served locally at its Pages base path (`/nick-derobertis-site/`).
- **Browser:** headless Chromium (Playwright) at 1280x800 and at 375x812 with
  mobile emulation, device scale factor 1. Each page was scrolled top to bottom
  so lazy content loaded, then captured full-page.
- **Load check:** a capture was kept only if the page had no broken or
  undecoded image, no loading skeleton, no failed or 4xx/5xx request, and
  rendered text. All 22 captures (20 routes plus 2 open phone menus) passed.
  One live Software capture first failed on a logo request from another host;
  the retry succeeded.
- **Figures:** each figure crops the same region from both sites, live on the
  left and redesign on the right, scaled down and saved as WebP. The 18
  figures sit beside this report in
  [`visual-differences-from-live-site/`](visual-differences-from-live-site/)
  and total **680,578 bytes (about 665 KiB)**.
- **Redaction:** the live site's Contact section shows a phone number, a
  street address and a map pin. In every figure taken from the live Home page,
  the email/phone/address block is covered with a grey box and the map is
  blurred.
- **Fonts on the capture machine:** the redesign loads no web font (see
  pattern 1), so its captures show this Linux machine's fallbacks: *Liberation
  Serif* for headings and *Noto Sans* for body text. A visitor on macOS or
  Windows would see Georgia headings with San Francisco or Segoe UI body text.
  The live site's Roboto is a web font and looks the same everywhere.
- **Carousel:** both sites rotate the same four slides automatically, so the
  slide shown in a capture depends on timing. A different slide in the two
  panels is not a content difference.

---

## 1. Typography

**What changed.** The live site sets all text in Roboto (light weight for body
copy), loaded from Google Fonts. The redesign uses serif headings (Georgia) and
a system sans-serif for body text (Inter when installed, otherwise Segoe UI or
the platform UI font). It loads no web font. Body text is larger, with taller
line height and a narrower measure. Small labels such as "The Problem" become
uppercase eyebrows.

**Why.** The approved design direction of the shared-look refresh (#132): a
cleaner, more modern look defined once as `--font-sans`, `--font-serif` and the
`--step-*` type scale in `libs/design-system/src/theme.css`. No web font is
shipped, so the look depends on which fonts the visitor has installed.

**Pages.** All five, both widths.

![Bio, desktop: Roboto light on the live site; serif headings and a larger sans body on the redesign](visual-differences-from-live-site/type-bio-desktop.webp)

![Home cards, desktop: heading and body type on the three intro cards](visual-differences-from-live-site/cards-home-desktop.webp)

- **Keep:** no work. Headings and body text keep rendering in whichever of
  the stack's fonts each visitor has installed.
- **Adjust:** set `--font-sans` to Roboto, served as a self-hosted web font,
  and keep the serif only for page titles, or drop it. This is a token change
  plus one font asset.
- **Revert:** Roboto everywhere at the live site's weights and sizes. Change
  the font and `--step-*` tokens and add Roboto. The visual baselines of all
  twelve remotes would need refreshing.

## 2. Palette and surfaces

**What changed.**

| Surface | Live site | Redesign |
|---------|-----------|----------|
| Header and footer | Charcoal `#343a40` | White header, navy `#0f2a3f` footer |
| Page background | Blush `#f1e9e9` | Near-white `#fbfcfd`, with blush `#f7f2f1` bands |
| Dark content bands (Research, Courses) | Warm brown-black `#332b2b` | Night navy `#0a1926` / navy |
| Accent and buttons | Coral `#e2474b` | Deeper coral `#c8403f` fills, navy and blue text accents |
| Contact | Blush | Navy gradient band |

The overall feel moves from warm grey-pink to cool navy and white, with coral
kept as the accent.

**Why.** The approved design direction of the refresh (#132) defines the
palette as tokens in `theme.css`. The coral fill is deepened for
**accessibility**: white text on the live coral `#e2474b` measures 4.01:1,
below WCAG AA's 4.5:1, while `--coral-strong` measures 4.93:1 (#134). The
dark-surface text tokens (`--on-dark-*`) were chosen to keep text readable on
the navy bands.

**Pages.** All five, both widths. It is most visible in Research's and
Courses' alternating bands.

![Research, desktop: warm light and brown bands on the live site; blush and night-navy bands on the redesign](visual-differences-from-live-site/palette-research-desktop.webp)

- **Keep:** no work.
- **Adjust:** move individual tokens toward the live values, for example
  charcoal header and footer, blush page background, or brown instead of navy
  dark bands. Each is a one-line token change plus refreshed baselines.
- **Revert:** restore the live palette. *Limit:* white button text cannot go
  back to the live coral `#e2474b` without failing AA contrast. A revert must
  keep a darker coral fill or switch to dark text. The contrast journeys
  enforce this.

## 3. Header, navigation and footer

**What changed.**
- **Header:** a white bar replaces the charcoal one, with a larger logo and
  name. Navigation is sentence case with a navy pill on the current page,
  instead of uppercase coral links. Contact links are text-plus-icon (Email,
  LinkedIn, GitHub) instead of four bare icons.
- **Removed from the header:** the **phone** icon link and the **CV** nav
  link.
- **Phone menu:** a "Menu" pill button opens an inline panel with a pill
  active state, instead of a hamburger opening a centred uppercase list on
  charcoal.
- **Footer:** navy instead of charcoal. It shows "© 2026" instead of
  "© 2020-2026", and has Email, LinkedIn and GitHub links. The live footer's
  "API" and "Back to top" links are gone.

**Why.** The **privacy rule**: the header and footer offer only Email,
LinkedIn and GitHub, and no page shows a phone number or postal address. This
removes the phone link and fixes the footer's link set. The new look of the
bar, nav and phone menu is the approved design direction (#132). The CV link
is gone because the CV PDF is not available to the redesign (#133).

**Pages.** All five, both widths.

![Home, desktop: header and carousel](visual-differences-from-live-site/header-desktop-home.webp)

![Research, phone: open navigation menu](visual-differences-from-live-site/header-phone-menu-research.webp)

![Home, desktop: footer](visual-differences-from-live-site/footer-desktop-home.webp)

- **Keep:** no work.
- **Adjust:** a charcoal header with uppercase links, a year-range copyright,
  or a "Back to top" link are each a small shell change. A CV link needs a CV
  PDF the site can serve.
- **Revert:** restore the live header and footer. *Limit:* the phone link
  cannot return under the privacy rule. "API" would need an API, and the
  repository rules forbid adding backend or runtime API infrastructure.

## 4. Buttons, cards and spacing

**What changed.** Buttons are rounded pills in sentence case ("View
Software"), not small square uppercase buttons ("VIEW SOFTWARE"). Home's intro
items become white rounded cards with soft shadows, not free-standing columns
on the background. Software cards are shorter, rounded and sized to their
content, and pack more densely; the live cards share a fixed tall height.
Corner radii, shadows and section spacing come from shared tokens, so the page
has more white space around sections.

**Why.** The approved design direction of the refresh (#132). The
`--radius-*`, `--shadow-soft` and `--space` tokens and the shared `Card` and
action primitives give every remote one look.

**Pages.** All five, both widths. It is most visible on Home's cards and on
Software's grid. The Skills pane on Home keeps its older square uppercase
buttons (see pattern 10).

![Home, desktop: intro cards and buttons](visual-differences-from-live-site/cards-home-desktop.webp)

![Software, desktop: project cards](visual-differences-from-live-site/cards-software-desktop.webp)

- **Keep:** no work. The Skills pane keeps its square uppercase buttons
  beside the rounded ones elsewhere.
- **Adjust:** reduce the radius and shadow tokens, or switch the action
  primitive to uppercase. These are token and primitive changes.
- **Revert:** square uppercase buttons, cards with no frame on Home, and
  fixed-height software cards. This touches the shared primitives and several
  remotes' CSS.

## 5. Banner and photo treatment

**What changed.**
- **Bio:** the live site lays the whole page's text over the full-page
  geometric backdrop. The redesign shows the backdrop only as a short banner
  behind the title, with the text below on a light background.
- **Research, Software, Courses:** each banner is cropped into a band behind a
  darker navy scrim. The titles become large serif headings over it.
- **Home carousel:** the same four slides, with centred headings, a filled
  coral button and a "Story n of 4" counter instead of indicator dashes.
- **Home portrait:** the "Who am I?" photo is larger and sits beside the text
  at desktop width.
- **Phone width:** on Bio, Research, Software and Courses the banner photo does
  not fill its band. Measured at 375px, Research's and Courses' photos are 250px
  tall in a 352px band, Bio's are 250px in 288px, and Software's 211px in 388px.
  The rest is plain navy above and below the photo. The hero CSS says the photo
  should "cover the band at every width", so this looks unintended.

**Why.** The **original-assets rule** keeps the live site's photographs and
banners as declared originals (#131). They are served as optimized responsive
images, within the 600 KiB per-route image **performance budget** (#135).
Showing them as cropped bands with a scrim, and moving Bio's text off its
backdrop, is the approved design direction (#132, #133). The scrim also keeps
the white titles above contrast thresholds on busy photos. The phone gap is a
rendering defect, not a decision.

**Pages.** All five, both widths. The phone gap affects Bio, Research,
Software and Courses.

![Bio, desktop: text over the full backdrop on the live site; a short banner and text on light on the redesign](visual-differences-from-live-site/imagery-bio-desktop.webp)

![Research, phone: banner band with navy space above and below the photo on the redesign](visual-differences-from-live-site/imagery-research-phone.webp)

- **Keep:** no work. The banners stay cropped bands behind a scrim, and at
  phone width the photos keep leaving navy space above and below.
- **Adjust:** make the photo cover its band on phones (CSS in the four route
  heroes), lighten the scrim, make the bands taller, or put Bio's text back
  on a dimmed backdrop. Each is CSS in one remote, checked against contrast.
- **Revert:** full-height banners with lighter overlays, and Bio's text over
  the backdrop. Larger banners may push the heaviest route past the 600 KiB
  image budget. Text over a busy photo has to stay above contrast thresholds.

## 6. Contact section

**What changed.** The live Contact section has a Google Map with a location
pin, the email address, a **phone number**, a **street address**, and two
small LinkedIn and GitHub buttons. The redesign replaces it with a full-width
navy band headed "Let's build something useful." and three large link cards:
Email, LinkedIn and GitHub. It has no map, no phone number and no address, and
the email address is not printed.

**Why.** The **privacy rule**: no page shows a phone number or postal address,
and contact is offered only through Email, LinkedIn and GitHub. A map pinned
to a street location would show an address, so it went too (#134). The band's
look is the approved design direction.

**Pages.** Home, both widths.

![Home, desktop: Contact (live site redacted for this report)](visual-differences-from-live-site/contact-home-desktop.webp)

- **Keep:** no work.
- **Adjust:** a lighter band, a plain "Contact" heading like the live site's,
  or the email address printed beside its card. These are copy and CSS in
  `home-contact`.
- **Revert:** *limited by the privacy rule.* The map, phone number and street
  address cannot return. At most the live layout could be restored with only
  the email, LinkedIn and GitHub links.

## 7. Content added or removed

**What changed.**
- **Removed buttons:** Research's hero "View CV" and Financial Modeling's
  "Syllabus" are gone (with the header's "CV" link; see pattern 3).
- **Added headings:** Research groups its papers under "Working Papers" and
  "Works in Progress".
- **Courses additions:** a city line under each university ("Gainesville,
  FL", "Richmond, VA") and an "Explore Financial Modeling details" disclosure
  below the related software.
- **Software list:** 72 project cards against the live site's 67. Each card is
  labelled with the package name (`pyexlatex`, `pysentiment2`) rather than the
  repository name (`py-ex-latex`).
- **Timeline copy:** on phones the live site says "Tap positions in the
  timeline…"; the redesign says "Hover over positions…" at every width.

**Why.** "View CV", "Syllabus" and the CV link were dropped because their PDFs
are not available to the redesign (#133). The rest is **driven by the CV
data**: the redesign renders its content from the versioned CV data package
(`@nickderobertis/cv-data` 2.0.0, schema version 4). That data supplies paper
status (hence the headings), university locations, the project list and its
package names (#133, #136). The timeline's hover-only copy is carried over from
the earlier rewrite, not a decision.

**Pages.** Home (timeline copy, phone), Research, Software and Courses, both
widths.

![Research, desktop: hero without "View CV", and the new "Working Papers" heading](visual-differences-from-live-site/content-research-hero-desktop.webp)

![Courses, desktop: no "Syllabus" button, a city line under the university, a monochrome logo](visual-differences-from-live-site/content-courses-desktop.webp)

- **Keep:** no work.
- **Adjust:** show repository names on software cards, drop the paper-status
  headings or the city lines, or make the timeline copy say "Tap" on touch
  devices. Each is a small change in one remote.
- **Revert:** restore "View CV" and "Syllabus" once their PDFs exist, and
  match the live software list. Changing which projects appear means editing
  the CV data, not the site.

## 8. Section and item order

**What changed.**
- **Home:** the live order is carousel, intro cards, "Who am I?", **timeline**,
  skills, awards, contact. The redesign moves the timeline ("Educated and
  Experienced") to the **end**, after Contact and just before the footer.
- **Timeline rows:** the live timeline starts with the most recent employer.
  The redesign lists the two universities first, then employers in CV-data
  order.
- **Software:** the live page opens with py-ex-latex, flexlate, flexlate-dev
  and py-app-conf. The redesign opens with pysentiment2, datacode, pd_utils and
  pyexlatex, in the order of the CV data.

**Why.** Home's pane order comes from the earlier microfrontend rewrite's
composition (`apps/home/src/panes.ts`), which the refresh kept. No stated
reason for putting the timeline last was found. The timeline and software
orders are **technical**: the redesign renders items in CV-data order and does
not sort them.

**Pages.** Home and Software, both widths.

![Home, desktop, full page: timeline fourth on the live site, last on the redesign](visual-differences-from-live-site/order-home-desktop-fullpage.webp)

- **Keep:** no work.
- **Adjust:** move the timeline above Contact only. That is one entry in
  `apps/home/src/panes.ts`.
- **Revert:** put the timeline back after "Who am I?" and sort timeline rows
  and software projects the way the live site does. The pane order is one
  line; the sorts are small data-access changes.

## 9. Icons and logos

**What changed.**
- **Icon set:** icons come from a bundled Font Awesome 7 solid set instead of
  Font Awesome 5 from a CDN. A few glyphs are substituted, for example a
  circled exclamation mark for "The Problem" where the live site has a warning
  triangle, and a solid check for "The Solution" where it has an outlined one.
- **Research topics:** icon and label pairs sit in rounded chips (dark-outlined
  chips on navy bands) instead of grey icons floating in a grid. The chips are
  always on the right; the live site alternates sides on dark bands.
- **University logos:** UF and VCU are monochrome marks on white plates. The
  live site shows them in brand colours (UF blue, VCU gold).
- **Smaller icons:** the intro cards' icons on Home and the evaluation icons on
  Courses are smaller and neutral. The live site's 4.5/4.8 evaluation scores
  are green.
- **Software logos** are now served locally as optimized images, not from
  another host. They look the same.

**Why.** The icon restoration (#136) maps each live icon to a bundled glyph and
records the substitutions. Bundling avoids the external CDN. Monochrome logos
on light plates give consistent colour and contrast on both light and dark
surfaces (#132, #136). Serving software logos locally follows the
**original-assets rule** and the image budget (#133, #135). The chip and plate
styling is the approved design direction.

**Pages.** All five, both widths. It is most visible on Bio, Research and
Courses.

![Bio, desktop: "The Problem" and "The Solution" markers](visual-differences-from-live-site/icons-bio-desktop.webp)

![Research, desktop: topic icons as free-floating glyphs vs. chips](visual-differences-from-live-site/icons-research-topics-desktop.webp)

- **Keep:** no work.
- **Adjust:** use the warning-triangle and outlined-check glyphs, drop the
  chip frames, or tint the university logos. Each is a glyph-mapping or CSS
  change.
- **Revert:** the live glyphs, free-floating topic icons on alternating sides,
  and colour logos. Colour marks on navy bands must keep their light plates, or
  be checked for contrast.

## 10. Skills chart and timeline

**What changed.**
- **Skills sunburst:**
  - The live chart prints a text label on every segment and has a chart
    toolbar. The redesign's chart has no segment labels; a row of "Explore *X*
    category" buttons and a hint sit below it.
  - The heading wraps as "Skilled / in…".
  - The Skills pane keeps square uppercase buttons, so it looks older than the
    rest of the redesign.
- **Timeline:**
  - Each organisation row gains an icon (mortarboard for schools, building for
    employers).
  - The axis shows every year (2011–2026) instead of a single "2020" tick.
  - Rows are ordered differently (see pattern 8).
  - On a phone, short bars clip their labels to a letter or two ("Se", "G",
    "M", "A", "In"). The live site moves those labels outside the bar.

**Why.** **Technical constraint.** The microfrontend rewrite replaced the live
site's charting-library sunburst with a self-drawn React SVG chart. That chart
has no segment labels and uses keyboard-reachable category buttons instead.
The refresh (#132, #134) restyled it only through shared tokens. The timeline's
icons and year grid came with the icon restoration and the timeline readability
work (#134, #136). The clipped phone labels are a defect of the narrower axis,
not a decision.

**Pages.** Home, both widths.

![Home, desktop: skills sunburst](visual-differences-from-live-site/dataviz-skills-desktop.webp)

![Home, desktop: timeline](visual-differences-from-live-site/dataviz-timeline-desktop.webp)

![Home, phone: timeline with clipped bar labels on the redesign](visual-differences-from-live-site/dataviz-timeline-phone.webp)

- **Keep:** no work. The sunburst stays unlabelled with its category
  buttons, and short timeline bars keep clipping their labels on phones.
- **Adjust:** add segment labels to the inner rings only, and put short-bar
  labels outside the bar on phones. These are changes inside the `skills` and
  `timeline` remotes.
- **Revert:** labels on every segment and the live timeline axis. Full
  segment labels mean a larger chart change or adopting a charting library,
  which would affect that remote's bundle budget.

## 11. Phone layout

**What changed.** At 375px:
- **Navigation:** the Menu button replaces the hamburger (pattern 3).
- **Research:** each paper's topic chips and Links stack **above** the paper's
  title and abstract. The live site puts the topics after the text.
- **Banners:** the photo does not fill its band on four routes (pattern 5).
- **Home:** the intro items become full-width cards. "Who am I?" puts the
  photo above the text; the live site puts it below.
- **Horizontal scrolling:** the live Research and Courses pages are 15px wider
  than the viewport at both widths (390px at 375, 1295px at 1280), so they
  scroll sideways. The redesign has no horizontal overflow on any route.

**Why.** The redesign's two-column sections collapse in source order, so the
sidebar that sits on the right at desktop (topics, links, the photo) comes
first on phones. This follows from the component markup, not a stated
decision. The absence of horizontal overflow is deliberate: Home and shell
journeys guard against overflow at 375, 768 and 1280px (#134).

**Pages.** All five at phone width.

![Research, phone: topic chips above the paper on the redesign](visual-differences-from-live-site/imagery-research-phone.webp)

- **Keep:** no work. Phones keep the current stacking order, and the banner
  gap described in pattern 5 stays as it is.
- **Adjust:** reorder the stacked columns on phones (CSS `order`) so the text
  comes before the topic chips and the photo follows "Who am I?". This is CSS
  in `research` and `home-story`.
- **Revert:** match the live phone order and hamburger menu. Bringing back the
  live site's 15px horizontal overflow would fail the overflow journeys, so a
  revert would stop short of that.
