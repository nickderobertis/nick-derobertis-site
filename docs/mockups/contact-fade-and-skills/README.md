# Mock-ups: a gentler contact fade, and the Skills section's interactive states

This page is for deciding; nothing here changes the site. Section 1 refines
contact option B from the earlier contact mock-ups (the navy band that fades in
and out of the warm grey) into four lettered variants whose fade is more
gradual. Section 2 puts the live site's Skills section and the redesign's Skills
pane side by side in each interactive state and lists how they differ, without
recommending either. It ends with the gaps, numbered, as candidate fixes.

## How these were made

- **Redesign captures** come from the real built site at commit `f6ca7cc7`,
  which already has the chosen nav and the warm-grey Home built in. It was built
  with `just prerender`, the command that produces the Pages artifact, and
  served locally with the repository's own server (`scripts/serve/serve-e2e.mjs`)
  on port 4370 at its Pages base path. Headless Chromium (Playwright 1.65.1)
  loaded Home and scrolled through it so lazy content loaded.
- **Contact images** then **added one stylesheet on top of the real page**: the
  variant's own CSS, nothing else. No nav or Home overlay is applied, because
  both are now part of the build. The exact CSS of each variant is in the
  collapsed blocks in section 1.
  - Each image runs from 140px (desktop) or 120px (phone) above the bottom of
    the last Awards card, through the contact band, to 28px below the timeline
    heading ("Educated and Experienced" and its line).
  - Option B is reproduced exactly as the earlier mock-ups wrote it, on today's
    build.
- **Skills captures** are of the live site (https://nickderobertis.com) and of
  the redesign as it is built now, with no overlay CSS. They were taken on the
  same day with the same browser.
  - Each is cropped to the Skills section, plus whatever the interaction adds
    to it (an open dropdown menu or a tooltip).
  - The live site's header is fixed to the top of the window. Every live crop
    starts below it, at 63px, so the header is never in an image.
- **Real input:** the script drove each state as a visitor would.
  - **Hover:** a real pointer moved onto the segment, at a point the browser
    confirmed is inside it.
  - **Clicks:** real pointer presses.
  - **Keyboard:** real Tab, Enter, arrow and Escape key presses.
  - **Phone tap:** a real touch tap, with touch emulation on.
  - **Native selects:** the redesign's dropdowns are the browser's own `select`
    controls. Each was opened with a real click and an option was chosen with
    the arrow keys and Enter. Headless Chromium draws the open option list as
    its own window, so the images show each choice's result, not the open list.
- **Same subject on both sites:** every state uses the **Programming** category.
  Skill hovers use **Python**, and the nested level uses **Software
  Development**.
- **The redesign's native tooltip** (its info marker's `title`) is drawn by the
  browser as its own window, outside the page, so a page screenshot cannot
  include it. It was captured from the screen instead:
  - A **headed** Chromium (Playwright 1.65.1) ran on a virtual X display (Xvfb,
    1600×1400), with the page at a 1280×800 viewport.
  - The real X pointer was moved onto the marker in small steps with libX11's
    `XWarpPointer`, so Chromium received real pointer motion. After 3 seconds
    the whole X screen was read with libX11's `XGetImage`.
  - The script located the page on the screen by matching it against
    Playwright's own screenshot of the viewport. It found the tooltip as the
    pixels that changed once the pointer arrived.
  - That image shows the headed browser's scrollbar at the right edge. The
    mouse cursor itself is not drawn, because X does not paint it into the
    screen image.
- **Viewports:** every capture used desktop 1280×800 or phone 375×812, at device
  pixel ratio 1, and no viewport was ever resized.
- **Sections taller than the viewport** are shown as **numbered portions** taken
  at the same fixed viewport. Each next portion scrolls the page by exactly the
  height the previous one showed, so the portions join without a gap. One line
  of text can be split where two portions meet.
- **Contrast ratios** were measured from rendered pixels, not estimated. For
  each variant and width, the script recorded every text run's colour inside
  the crop: the end of Awards, the contact band and the timeline heading. It
  then made the text transparent, captured the page again, and compared each
  text colour with every background pixel behind its text box (WCAG 2 relative
  luminance). This catches gradients and glows. Each variant reports its lowest
  ratio.
- **Fade measures** were also taken from rendered pixels:
  - The script captured the band with its text, cards, Awards cards and
    timeline content hidden, and averaged each pixel row's colour across the
    full width in OKLab.
  - **Fade length:** the rows whose averaged lightness lies between 2% and 98%
    of the way from the warm grey to the band's darkest row. It is measured
    separately for the top fade and the bottom fade.
  - **Steepest step:** the largest change in lightness from one row to the next
    (OKLab L × 1000, after a 5-row moving average).
  - **Sharpest bend:** the largest change in that step from one row to the next.
    A visible band edge is where the slope changes suddenly, so a smaller number
    means a softer edge.
  - **Mid-tone:** the centre pixel of the row halfway between the warm grey and
    the darkest row, with its OKLab chroma and hue. A low-chroma blue-grey there
    is the grey-blue "mud".
- **Phone width:** every contact variant was checked for sideways overflow at
  375px. The document's scroll width stayed at exactly 375px in all of them.
- **Format and size:** WebP at quality 72. There are **62 images, 2,482
  KiB in total** (2,541,612 bytes).
- **Private details:** no image shows a phone number, a postal address or a map.
  - **Checked at capture time:** for every image, the script scanned what was
    rendered inside the crop as it was captured, including any open menu or
    tooltip. It found no phone-number pattern, no street address, no
    state-and-ZIP pattern, no `tel:` link and no map image.
  - **Control:** the same scan run over the live page as a whole does find a
    phone number, a street address, a `tel:` link and a map, so the scan is able
    to detect them.
  - **Redesign:** the same scan over the whole redesign Home page found none of
    them.
  - The live site's own contact section, and its header with the phone icon,
    are outside every crop.

---

## 1. Contact fade, refined from option B

Every variant keeps what option B chose: a full-width navy band that fades out
of the warm grey and back into it, with the "Contact" eyebrow, the heading and
its line, and the three action cards (Email, LinkedIn, GitHub). None has a phone
number, a postal address or a map. Every variant keeps the single-column card
stack on phone.

The variants build on each other: **E** changes only the fade's length and
curve, **F** also retunes its colours, **G** also reworks the glows, and **H**
also slides the band under its neighbours.

| | Desktop (1280) | Phone (375) | Lowest text contrast (desktop / phone) |
|---|---|---|---|
| **B as it was**: four linear stops over about 9rem, glows across the whole band. | ![Option B as it was, desktop](contact-b-desktop.webp) | ![Option B as it was, phone](contact-b-phone.webp) | 4.93 / 4.93 |
| **E: longer, eased fade.** B's colours and glows, but the fade is about twice as long and follows a 13-stop ease-in-out curve. | ![Variant E, desktop](contact-e-desktop.webp) | ![Variant E, phone](contact-e-phone.webp) | 4.93 / 4.93 |
| **F: retuned mid-tones.** E's length, but painted as an opaque 15-stop path from the warm grey through a dusky mauve to the navy, with the glows kept out of the fade. | ![Variant F, desktop](contact-f-desktop.webp) | ![Variant F, phone](contact-f-phone.webp) | 4.93 / 4.93 |
| **G: softened glows.** F's fade, with the two side glows replaced by one wide, faint blue glow behind the content and a faint coral warmth at the right. | ![Variant G, desktop](contact-g-desktop.webp) | ![Variant G, phone](contact-g-phone.webp) | 4.93 / 4.93 |
| **H: woven into its neighbours.** G's colours, with a still longer fade that starts behind the last Awards card and ends behind the timeline heading. | ![Variant H, desktop](contact-h-desktop.webp) | ![Variant H, phone](contact-h-phone.webp) | 4.93 / 4.93 |

### What makes each fade more gradual than B's

All figures are from the captures above. "Below the Awards card" counts from
the bottom of the last Awards card; "above the heading" counts to the top of the
timeline heading.

| | Fade length, top / bottom (desktop) | Fade length, top / bottom (phone) | Where the top fade starts (desktop / phone) | Where the bottom fade ends (desktop / phone) | Steepest step (desktop / phone) | Sharpest bend (desktop / phone) | Mid-tone (desktop) |
|---|---|---|---|---|---|---|---|
| **B as it was** | 135px / 138px | 90px / 90px | 94px below the Awards card / 51px below the Awards card | 107px above the heading / 68px above the heading | 5.85 / 9.29 | 0.789 / 1.106 | #7c8691 (chroma 0.022, hue 253°) |
| **E** | 235px / 259px | 145px / 149px | 26px below the Awards card / 16px below the Awards card | 130px above the heading / 81px above the heading | 3.5 / 6 | 0.385 / 0.616 | #7e8893 (chroma 0.021, hue 250°) |
| **F** | 242px / 242px | 148px / 148px | 26px below the Awards card / 15px below the Awards card | 129px above the heading / 80px above the heading | 3.76 / 5.97 | 0.522 / 0.516 | #827e93 (chroma 0.0314, hue 294°) |
| **G** | 242px / 242px | 148px / 148px | 26px below the Awards card / 15px below the Awards card | 129px above the heading / 80px above the heading | 3.76 / 5.97 | 0.522 / 0.516 | #827e93 (chroma 0.0314, hue 294°) |
| **H** | 343px / 343px | 213px / 213px | 124px above the Awards card's bottom, behind it / 74px above the Awards card's bottom, behind it | 21px below the heading's top, behind it / 9px below the heading's top, behind it | 2.63 / 4.09 | 0.482 / 0.516 | #868499 (chroma 0.0309, hue 294°) |

- **B as it was.** Each fade is about 135px on desktop and 90px on phone. A
  clear horizontal edge shows where the top fade begins, about 94px below the
  Awards card. Its sharpest bend is the largest of all (0.79 on desktop, 1.11 on
  phone). The mid-tone is a low-chroma blue-grey (#7c8691), and the blue and
  coral glows run up into both fades, so the mid-tones turn smoky.
- **E: longer, eased fade.** The fade is about 1.7 times B's length (235px and
  259px on desktop) and starts 26px below the Awards card, so it begins almost
  where Awards ends. Its steepest step falls from 5.85 to 3.50 and its sharpest
  bend halves, from 0.79 to 0.39, so there is no visible top edge. It keeps B's
  blending of a see-through warm grey over the navy, so its mid-tone is still
  the same blue-grey (#7e8893), and the glows still show through the lower half
  of each fade.
- **F: retuned mid-tones.** The fade is about 1.8 times B's length (242px top
  and bottom on desktop, 148px on phone) and starts 26px below the Awards card.
  - It is an opaque path from the warm grey through a dusky mauve to the navy,
    eased with smoothstep and computed in OKLab, so no see-through layer mixes
    with the glows.
  - The mid-tone is a mauve-grey (#827e93, hue 294°) with about 40% more chroma
    than B's blue-grey. It sits between the warm grey's pink and the navy's
    blue rather than as a grey-blue.
  - The glows are confined to the band's solid middle, so they never reach a
    fade. Its steepest step is 3.76, against B's 5.85, and its sharpest bend is
    0.52, against 0.79.
- **G: softened glows.** The fade is the same as F's, so its measures match
  F's. The glows change instead: the strong blue at the left and the coral at
  the right become one wide blue glow at 38% strength, centred behind the
  heading, and a faint coral warmth at 12%. Nothing bright sits at the band's
  edges to compete with the fade.
- **H: woven into its neighbours.**
  - The fade is the longest: 343px top and bottom on desktop and 213px on phone,
    about 2.5 times B's.
  - The band slides under Awards and the timeline: the top fade starts 124px
    above the Awards card's bottom on desktop (74px on phone), behind the card's
    lower half. The bottom fade ends 21px below the top of the timeline heading
    on desktop (9px on phone), so its last, lightest tint runs behind "Educated
    and Experienced".
  - There is no flat warm-grey gap on either side of the band, and no section
    edge at all.
  - Its steepest step, 2.63 on desktop, is the lowest of all the variants; its
    sharpest bend is 0.48. Its mid-tone is the same mauve-grey as F's
    (#868499).
  - Its one glow is a faint blue ellipse laid over everything, so it cannot
    leave a seam where a fade meets the middle.
  - Its band has the shortest solid middle, so the "Contact" eyebrow sits
    nearer the lighter fade: at 5.59:1 on desktop it is H's lowest text outside
    the Email card. Every other text run, including the timeline heading over
    the fade's tail, measures higher.

### Contrast

Every variant's lowest text ratio is at least 4.93:1, so each passes WCAG AA for
normal-size text (4.5:1). In every variant, and in B, the lowest ratio is the
white text on the coral (#c8403f) Email card: 4.93:1, which no fade changes.

The next-lowest text in each, apart from the Email card:

- **B as it was:** desktop 8.20:1, "Reach out by email, or connect on LinkedIn…" (rgb(237 244 247) on rgb(23 76 112)); phone 7.27:1, "Connect professionally" (rgb(237 244 247) on rgb(40 84 113)).
- **E:** desktop 8.20:1, "Reach out by email, or connect on LinkedIn…" (rgb(237 244 247) on rgb(23 76 112)); phone 7.21:1, "Connect professionally" (rgb(237 244 247) on rgb(44 84 114)).
- **F:** desktop 7.61:1, "Reach out by email, or connect on LinkedIn…" (rgb(237 244 247) on rgb(24 81 119)); phone 7.49:1, "Connect professionally" (rgb(237 244 247) on rgb(39 82 111)).
- **G:** desktop 7.87:1, "Contact" (rgb(142 210 240) on rgb(18 51 76)); phone 8.64:1, "Connect professionally" (rgb(237 244 247) on rgb(40 72 96)).
- **H:** desktop 5.59:1, "Contact" (rgb(142 210 240) on rgb(47 73 100)); phone 6.15:1, "Contact" (rgb(142 210 240) on rgb(49 66 89)).

<details><summary>CSS for B as it was (unchanged from the earlier mock-ups)</summary>

```css
.home-main>.contact-pane{padding-block:clamp(8rem,15vw,11rem);background-color:var(--navy);background-image:linear-gradient(#f1e9e9,rgb(241 233 233 / 85%) 20%,rgb(241 233 233 / 45%) 50%,rgb(241 233 233 / 12%) 80%,rgb(241 233 233 / 0)),linear-gradient(to top,#f1e9e9,rgb(241 233 233 / 85%) 20%,rgb(241 233 233 / 45%) 50%,rgb(241 233 233 / 12%) 80%,rgb(241 233 233 / 0)),radial-gradient(circle min(28rem,70vw) at 12% 50%,color-mix(in srgb,var(--blue) 80%,transparent),transparent),radial-gradient(circle at 85% 60%,color-mix(in srgb,var(--coral) 30%,transparent),transparent 40%);background-size:100% clamp(6rem,12vw,9rem),100% clamp(6rem,12vw,9rem),auto,auto;background-position:top,bottom,center,center;background-repeat:no-repeat}
```

</details>

<details><summary>CSS added for E</summary>

```css
.home-main>.contact-pane{--fade:clamp(11rem,24vw,18rem);padding-block:calc(var(--fade) + clamp(1.5rem,4vw,3rem));background-color:var(--navy);background-image:linear-gradient(rgb(241 233 233 / 100%) 0%,rgb(241 233 233 / 98.3%) 8.3%,rgb(241 233 233 / 93.3%) 16.7%,rgb(241 233 233 / 85.4%) 25%,rgb(241 233 233 / 75%) 33.3%,rgb(241 233 233 / 62.9%) 41.7%,rgb(241 233 233 / 50%) 50%,rgb(241 233 233 / 37.1%) 58.3%,rgb(241 233 233 / 25%) 66.7%,rgb(241 233 233 / 14.6%) 75%,rgb(241 233 233 / 6.7%) 83.3%,rgb(241 233 233 / 1.7%) 91.7%,rgb(241 233 233 / 0%) 100%),linear-gradient(to top,rgb(241 233 233 / 100%) 0%,rgb(241 233 233 / 98.3%) 8.3%,rgb(241 233 233 / 93.3%) 16.7%,rgb(241 233 233 / 85.4%) 25%,rgb(241 233 233 / 75%) 33.3%,rgb(241 233 233 / 62.9%) 41.7%,rgb(241 233 233 / 50%) 50%,rgb(241 233 233 / 37.1%) 58.3%,rgb(241 233 233 / 25%) 66.7%,rgb(241 233 233 / 14.6%) 75%,rgb(241 233 233 / 6.7%) 83.3%,rgb(241 233 233 / 1.7%) 91.7%,rgb(241 233 233 / 0%) 100%),radial-gradient(circle min(28rem,70vw) at 12% 50%,color-mix(in srgb,var(--blue) 80%,transparent),transparent),radial-gradient(circle at 85% 60%,color-mix(in srgb,var(--coral) 30%,transparent),transparent 40%);background-size:100% var(--fade),100% var(--fade),auto,auto;background-position:top,bottom,center,center;background-repeat:no-repeat}
.home-main>.awards-pane{padding-bottom:0}
```

</details>

<details><summary>CSS added for F</summary>

```css
.home-main>.contact-pane{--fade:clamp(11rem,24vw,18rem);padding-block:calc(var(--fade) + clamp(1.5rem,4vw,3rem));background-color:var(--navy);background-image:linear-gradient(#f1e9e9 0%,#efe6e7 7.1%,#e7dee1 14.3%,#dcd2d8 21.4%,#cdc2cc 28.6%,#bab0be 35.7%,#a59cad 42.9%,#8d879b 50%,#747388 57.1%,#5c5f76 64.3%,#444e65 71.4%,#303f55 78.6%,#1f344a 85.7%,#142d42 92.9%,#0f2a3f 100%),linear-gradient(to top,#f1e9e9 0%,#efe6e7 7.1%,#e7dee1 14.3%,#dcd2d8 21.4%,#cdc2cc 28.6%,#bab0be 35.7%,#a59cad 42.9%,#8d879b 50%,#747388 57.1%,#5c5f76 64.3%,#444e65 71.4%,#303f55 78.6%,#1f344a 85.7%,#142d42 92.9%,#0f2a3f 100%),radial-gradient(ellipse min(30rem,60vw) 45% at 18% 50%,color-mix(in srgb,var(--blue) 70%,transparent),transparent),radial-gradient(ellipse min(26rem,55vw) 40% at 84% 55%,color-mix(in srgb,var(--coral) 22%,transparent),transparent);background-size:100% var(--fade),100% var(--fade),100% calc(100% - 2 * var(--fade)),100% calc(100% - 2 * var(--fade));background-position:top,bottom,center,center;background-repeat:no-repeat}
.home-main>.awards-pane{padding-bottom:0}
```

</details>

<details><summary>CSS added for G</summary>

```css
.home-main>.contact-pane{--fade:clamp(11rem,24vw,18rem);padding-block:calc(var(--fade) + clamp(1.5rem,4vw,3rem));background-color:var(--navy);background-image:linear-gradient(#f1e9e9 0%,#efe6e7 7.1%,#e7dee1 14.3%,#dcd2d8 21.4%,#cdc2cc 28.6%,#bab0be 35.7%,#a59cad 42.9%,#8d879b 50%,#747388 57.1%,#5c5f76 64.3%,#444e65 71.4%,#303f55 78.6%,#1f344a 85.7%,#142d42 92.9%,#0f2a3f 100%),linear-gradient(to top,#f1e9e9 0%,#efe6e7 7.1%,#e7dee1 14.3%,#dcd2d8 21.4%,#cdc2cc 28.6%,#bab0be 35.7%,#a59cad 42.9%,#8d879b 50%,#747388 57.1%,#5c5f76 64.3%,#444e65 71.4%,#303f55 78.6%,#1f344a 85.7%,#142d42 92.9%,#0f2a3f 100%),radial-gradient(ellipse 70% 60% at 50% 50%,color-mix(in srgb,var(--blue) 38%,transparent),transparent 70%),radial-gradient(ellipse 45% 50% at 80% 58%,color-mix(in srgb,var(--coral) 12%,transparent),transparent 70%);background-size:100% var(--fade),100% var(--fade),100% calc(100% - 2 * var(--fade)),100% calc(100% - 2 * var(--fade));background-position:top,bottom,center,center;background-repeat:no-repeat}
.home-main>.awards-pane{padding-bottom:0}
```

</details>

<details><summary>CSS added for H</summary>

```css
.home-main>.contact-pane{--fade:clamp(16rem,36vw,26rem);--overlap:clamp(6rem,14vw,10rem);z-index:0;margin-block:calc(-1 * var(--pane-gap) - var(--overlap));padding-block:calc(var(--fade) - var(--overlap) + clamp(1.5rem,4vw,3rem));background-color:var(--navy);background-image:radial-gradient(ellipse 55% 32% at 50% 50%,color-mix(in srgb,var(--blue) 30%,transparent),transparent),linear-gradient(#f1e9e9 0%,#efe6e7 7.1%,#e7dee1 14.3%,#dcd2d8 21.4%,#cdc2cc 28.6%,#bab0be 35.7%,#a59cad 42.9%,#8d879b 50%,#747388 57.1%,#5c5f76 64.3%,#444e65 71.4%,#303f55 78.6%,#1f344a 85.7%,#142d42 92.9%,#0f2a3f 100%),linear-gradient(to top,#f1e9e9 0%,#efe6e7 7.1%,#e7dee1 14.3%,#dcd2d8 21.4%,#cdc2cc 28.6%,#bab0be 35.7%,#a59cad 42.9%,#8d879b 50%,#747388 57.1%,#5c5f76 64.3%,#444e65 71.4%,#303f55 78.6%,#1f344a 85.7%,#142d42 92.9%,#0f2a3f 100%);background-size:auto,100% var(--fade),100% var(--fade);background-position:center,top,bottom;background-repeat:no-repeat}
.home-main>.awards-pane,.home-main>.timeline-pane{z-index:1}
.home-main>.awards-pane{padding-bottom:0}
```

</details>

---

## 2. Skills: live site versus redesign, state by state

Both sites offer the same two views, switched by two buttons in a "Skills
Options" card: **View Chart** (a sunburst chart) and **View Dropdowns**. The
live chart is a Plotly sunburst; the redesign's is its own SVG. The sections
below follow the live section's interactions in order. Where an interaction
exists on only one site, only that site is shown, and the notes say so.

### At rest (chart view)

| | Live site | Redesign |
|---|---|---|
| **Desktop (1280)** | ![Live, chart at rest, desktop](skills-rest-live-desktop.webp) | ![Redesign, chart at rest, desktop](skills-rest-redesign-desktop.webp) |
| **Phone (375)** | ![Live, chart at rest, phone](skills-rest-live-phone.webp) | ![Redesign, chart at rest, phone, portion 1 of 2](skills-rest-redesign-phone-1.webp) ![Redesign, chart at rest, phone, portion 2 of 2](skills-rest-redesign-phone-2.webp) |

- **Live site only:** every segment carries its name as text, in both rings,
  sized to fit (the smallest are tiny).
- **Redesign only:**
  - Seven text buttons sit under the chart, one per category ("Explore
    Frameworks category" and so on), with a line saying "Activate an inner
    category to drill down".
  - On phone they make the pane taller than one screen, so it is shown in two
    portions.
- **Segment labels:** the redesign's segments carry no visible text. Each has an
  accessible name for screen readers ("Python, level 5").
- **Info marker:** the redesign shows an info marker under the two buttons in
  both views. The live site shows its marker only in the dropdown view.

### Hovering a category: Programming (desktop)

| Live site | Redesign |
|---|---|
| ![Live, pointer on Programming](skills-hover-category-live-desktop.webp) | ![Redesign, pointer on Programming](skills-hover-category-redesign-desktop.webp) |

- **Both** show the same four facts: the name, the level in words ("High
  Aptitude"), estimated hours and years since first use.
- **Live site:**
  - The label is drawn **beside the segment**, filled with the segment's own
    colour, and follows the pointer from segment to segment.
  - The Plotly toolbar appears at the chart's top right while the pointer is
    over the chart.
- **Redesign:**
  - The facts appear in a white box with a dark border, always at the **same
    spot**, left of the chart's centre, wherever the pointer is.
  - No toolbar appears.
- **Data:** the figures differ slightly between the two sites' data (Programming
  22,273 hours on the live site, 21,724 on the redesign).

### Hovering a skill: Python (desktop)

| Live site | Redesign |
|---|---|
| ![Live, pointer on Python](skills-hover-skill-live-desktop.webp) | ![Redesign, pointer on Python](skills-hover-skill-redesign-desktop.webp) |

- **Live site:** the orange label sits next to Python's own segment, top left of
  the chart.
- **Redesign:**
  - Python's segment is at the bottom of the chart, but the box stays in the
    same spot left of the centre, away from the pointer.
  - The redesign's figures are 12,290 hours and 11 years; the live site's are
    12,656 hours and 12 years.
- **Hover styling:** neither site highlights the hovered segment itself.

### Clicking into the chart: Programming (desktop)

| Live site | Redesign |
|---|---|
| ![Live, after clicking Programming: the chart zoomed into Programming](skills-click-category-live-desktop.webp) | ![Redesign, after clicking Programming: the chart is unchanged](skills-click-category-redesign-desktop.webp) |

- **Live site:**
  - Clicking the Programming segment **zooms the chart into Programming**, with
    an animated transition (the segment shapes passed through 9 distinct states
    in the second after the click).
  - Programming fills the centre, and its children fill the outer ring, each
    labelled ("Software Development", "Back-End Development", "Automation" and
    so on).
  - Deeper levels exist in the live data, so the outer ring shows the next
    level down, not every skill.
- **Redesign:**
  - Clicking a segment **does nothing**; the chart is unchanged. The page's own
    description still says "Click inner categories in the chart to zoom in and
    out".
  - The redesign zooms only through the "Explore Programming category" button
    under the chart, shown next.

| | Redesign only |
|---|---|
| **After pressing "Explore Programming category"** | ![Redesign, zoomed into Programming by its button](skills-drill-button-redesign-desktop.webp) |

- **What the button does:** the chart redraws with Programming as a solid
  centre labelled "Programming" and its 49 skills as unlabelled segments.
- **What changes around it:** the seven buttons become one, "Zoom out from
  Programming", and the line reads "Programming expanded. Activate the center
  category to zoom out."
- **No animation:** the chart redraws without one.

### Clicking back out: the centre (desktop)

| Live site | Redesign |
|---|---|
| ![Live, after clicking the centre: back to all seven categories](skills-click-centre-live-desktop.webp) | ![Redesign, after clicking the centre: still zoomed into Programming](skills-click-centre-redesign-desktop.webp) |

- **Live site:**
  - Clicking the centre **zooms back out** to all seven categories, animated.
  - Here the chart re-laid out under the resting pointer, which now sits over
    IoT, so IoT's label shows.
- **Redesign:**
  - Clicking the centre **does nothing**, although the line under the chart
    says to "Activate the center category to zoom out".
  - Only the "Zoom out from Programming" button zooms out. It was pressed
    afterwards and the chart returned to all seven categories.

### The live chart's toolbar (live site only)

The live chart has Plotly's toolbar, which appears at its top right while the
pointer is over the chart. It has three buttons: "Download plot as a png",
"Toggle show closest data on hover" and "Produced with Plotly" (a link to
plotly.com). **The redesign has no toolbar** and no equivalent of any of the
three.

| Live site | |
|---|---|
| **Pointer on "Download plot as a png"** | ![Live, toolbar: the download button's tooltip](skills-toolbar-download-live-desktop.webp) |
| **After clicking it** | ![Live, toolbar: two notices, "Taking snapshot" and "Snapshot succeeded - newplot.png"](skills-toolbar-download-done-live-desktop.webp) |
| **Pointer on "Toggle show closest data on hover"** | ![Live, toolbar: the hover-toggle button's tooltip](skills-toolbar-hovermode-live-desktop.webp) |
| **After clicking it, pointer back on Python** | ![Live, toolbar: with hover turned off, Python shows no label](skills-toolbar-hover-off-live-desktop.webp) |

- **Download:** the button downloads the chart as `newplot.png`. Two grey
  notices appear at the top right, "Taking snapshot - this may take a few
  seconds" and "Snapshot succeeded - newplot.png", and they clear by themselves
  after about 2.5 seconds.
- **Hover toggle:** clicking it turns the hover labels off. With the pointer
  back on Python, no label appears; clicking it again turns them back on.
- **Plotly link:** the logo opens plotly.com. It was not followed.

### Switching views: View Chart and View Dropdowns

| | Live site | Redesign |
|---|---|---|
| **View Dropdowns, desktop** | ![Live, dropdown view, desktop](skills-dropdowns-rest-live-desktop.webp) | ![Redesign, dropdown view, desktop](skills-dropdowns-rest-redesign-desktop.webp) |
| **View Dropdowns, phone** | ![Live, dropdown view, phone, portion 1 of 2](skills-dropdowns-rest-live-phone-1.webp) ![Live, dropdown view, phone, portion 2 of 2](skills-dropdowns-rest-live-phone-2.webp) | ![Redesign, dropdown view, phone](skills-dropdowns-rest-redesign-phone-1.webp) |

- **Both:** the two buttons switch between the chart and the dropdowns, and the
  description changes to "Click the dropdowns to see nested skills, or click
  the button below to switch to a sunburst chart view".
- **Live site:**
  - The dropdown view is a dark rounded panel listing the seven categories as
    rows.
  - Each row has a level bar and an arrow, and most also show "Est. Hours: …,
    First used: …" in small text.
  - The info marker sits at the panel's bottom right.
- **Redesign:**
  - The dropdown view is two labelled native selects, **Category** and
    **Skill**, with a box below giving the chosen skill's four facts.
  - It opens on Frameworks and its first skill, "@graphql-codegen". It has no
    level bars.
  - The redesign's phone pane continues for another 105px below this image, all
    of it empty page background, so that portion is not included.

### Each category in the dropdowns (desktop)

Each category was opened in turn: on the live site with a real click on its row,
and on the redesign by choosing it in the Category select. The live menus are
much taller than the window, so each live image shows the first screen of the
open menu; the table gives each menu's full length.

| Category | Live site | Redesign | Live menu | Redesign Skill list |
|---|---|---|---|---|
| **Programming** | ![Live, Programming menu open](skills-dd-programming-live-desktop.webp) | ![Redesign, Programming chosen](skills-dd-programming-redesign-desktop.webp) | 53 rows, 2,689px tall; first: Software Development, Back-End Development, Frameworks | 49 skills; first: Asynchronous Programming, Automated testing, automation |
| **Data Science** | ![Live, Data Science menu open](skills-dd-data-science-live-desktop.webp) | ![Redesign, Data Science chosen](skills-dd-data-science-redesign-desktop.webp) | 27 rows, 1,346px tall; first: Statistics, Data Munging, Data Analysis | 15 skills; first: Data Analysis, data munging, deep learning |
| **Frameworks** | ![Live, Frameworks menu open](skills-dd-frameworks-live-desktop.webp) | ![Redesign, Frameworks chosen](skills-dd-frameworks-redesign-desktop.webp) | 66 rows, 3,223px tall; first: pandas, Flask, SQLAlchemy | 64 skills; first: @graphql-codegen, Airflow, Angular |
| **Dev-Ops** | ![Live, Dev-Ops menu open](skills-dd-dev-ops-live-desktop.webp) | ![Redesign, Dev-Ops chosen](skills-dd-dev-ops-redesign-desktop.webp) | 31 rows, 1,539px tall; first: Server Administration, Access Control, CI/CD | 30 skills; first: access control, API Gateway, application monitoring |
| **Presentation** | ![Live, Presentation menu open](skills-dd-presentation-live-desktop.webp) | ![Redesign, Presentation chosen](skills-dd-presentation-redesign-desktop.webp) | 9 rows, 480px tall; first: Templating, CSS, Typesetting | 6 skills; first: CSS, HTML, LaTeX |
| **Other** | ![Live, Other menu open](skills-dd-other-live-desktop.webp) | ![Redesign, Other chosen](skills-dd-other-redesign-desktop.webp) | 12 rows, 624px tall; first: Excel, Linux, Windows | 24 skills; first: attention to detail, Bloomberg terminal, Collaboration |
| **IoT** | ![Live, IoT menu open](skills-dd-iot-live-desktop.webp) | ![Redesign, IoT chosen](skills-dd-iot-redesign-desktop.webp) | 4 rows, 240px tall; first: Circuit Python, Embedded Devices, Sensors | 4 skills; first: Circuit Python, embedded devices, sensors |

- **Live site:**
  - Clicking a category row opens a **menu of its children below it**, over the
    rest of the panel and past the section's bottom. Each child is a row with
    its own level bar and hours line.
  - The live tree is **nested and cross-listed**:
    - Programming's 53 rows include groups such as Software Development that
      open further, and whole other categories (Data Science, Frameworks)
      listed again inside it.
    - Rows with an arrow open further.
  - Frameworks' open menu alone is 3,223px tall.
  - **Clicking the same row again closes its menu.** While a menu is open it
    covers the rows below it, so another category can be opened only after
    closing the first.
- **Redesign:**
  - Choosing a category refills the Skill select with that category's skills,
    **flat and alphabetical**, and shows the first one's facts in the box.
  - Nothing nests and nothing grows: the pane stays the same height whichever
    category is chosen.
  - The redesign lists its categories in a different order (Frameworks,
    Programming, Dev-Ops, Data Science, Other, presentation, IoT), and one
    category name is lower case ("presentation").
- **Item counts differ between the two sites' data** (for example, Data Science
  has 27 rows on the live site and 15 skills on the redesign), because the live
  menus repeat cross-listed entries.

### The nested level: Programming, then Software Development (desktop)

| Live site | Redesign |
|---|---|
| ![Live, Software Development opened inside Programming](skills-dd-nested-live-desktop.webp) | ![Redesign, "software development" chosen in the Skill select](skills-dd-nested-redesign-desktop.webp) |

- **Live site:** clicking Software Development inside the open Programming menu
  opens a **second, nested menu** of its seven children (Back-End Development,
  Front-End Development, Web Development, ETL and so on). Each child has its own
  bar and hours line.
- **Redesign:**
  - There is no nested level. "software development" is one entry in
    Programming's flat Skill list, chosen here by typing its name into the open
    select.
  - The box shows its four facts. Its children are separate entries in the same
    list, not grouped under it.

### The info marker (desktop, dropdown view)

| Live site | Redesign (headed browser, screen capture) |
|---|---|
| ![Live, pointer on the info marker: a grey tooltip above it](skills-info-live-desktop.webp) | ![Redesign, pointer on the info marker: the browser's native tooltip below it](skills-info-redesign-desktop.webp) |

- **Same text on both:** "The bars represent a self-evaluation of skill level
  from 1 to 5. For more information, such as relevant project experience,
  please contact me."
- **Live site:** a styled grey tooltip **above** the marker, with the text in
  two paragraphs.
- **Redesign:**
  - The browser's own tooltip, a single line of small white text on black,
    **below and to the right** of the pointer.
  - The redesign mentions "the bars", but its dropdown view has no bars.
- **Keyboard:** neither marker takes keyboard focus. The redesign's has a
  screen-reader name carrying the same text.

### Keyboard in the chart view (desktop)

| Live site | Redesign: focus on "Explore Programming category" | Redesign: after Enter |
|---|---|---|
| ![Live, focus on the toolbar's Plotly link, which is invisible](skills-kb-chart-live-desktop.webp) | ![Redesign, keyboard focus on the Programming button, its facts shown](skills-kb-chart-focus-redesign-desktop.webp) | ![Redesign, after Enter: zoomed into Programming](skills-kb-chart-enter-redesign-desktop.webp) |

- **Live site:**
  - Tab goes View Chart → View Dropdowns → the toolbar's "Produced with Plotly"
    link → out of the section.
  - **No segment takes focus**, so a keyboard user cannot hover, zoom in or zoom
    out.
  - The Plotly link receives focus while the toolbar is hidden, so the image
    shows **no visible focus** anywhere; Enter on it would open plotly.com.
- **Redesign:**
  - Tab goes View Chart → View Dropdowns → the seven "Explore … category"
    buttons → the Email contact card.
  - **Focusing a button shows that category's facts** in the box. Enter zooms
    in, and the button becomes "Zoom out from Programming" and keeps focus.
    Enter again zooms out. Escape does nothing.
  - The focused button has a dark focus ring.
  - Skills themselves are not reachable from the chart by keyboard. The
    dropdown view reaches them.

### Keyboard in the dropdown view (desktop)

| | Live site | Redesign |
|---|---|---|
| **Tab into the list** | ![Live, focus on the Programming row: only its arrow turns white](skills-kb-dd-focus-live-desktop.webp) | ![Redesign, focus on the Category select](skills-kb-dd-focus-redesign-desktop.webp) |
| **Live: Enter. Redesign: Down arrow** | ![Live, Enter opens Programming's menu](skills-kb-dd-enter-live-desktop.webp) | ![Redesign, Down arrow chooses Programming](skills-kb-dd-down-redesign-desktop.webp) |
| **Live: Down arrow** | ![Live, Down arrow moves to Software Development: only its arrow turns white](skills-kb-dd-down-live-desktop.webp) | |

- **Live site:**
  - Tab reaches the Programming row. The **only sign of focus is its small
    arrow turning white**; there is no focus ring.
  - Enter opens its menu, and the Down arrow moves focus to Software
    Development, again shown only by its arrow.
  - Enter opens Software Development's nested menu, and Escape closes it again,
    leaving Programming's menu open. Tab then moves on to the next row,
    Back-End Development.
- **Redesign:**
  - Tab reaches the Category select, which shows a dark focus ring. The Down
    arrow changes the category straight away (to Programming) and updates the
    Skill list and the box.
  - Tab then reaches the Skill select, where the Down arrow steps through the
    skills (Automated testing next). Tab after that leaves the section, to the
    Email card.

### Tapping on a phone

| | Live site | Redesign |
|---|---|---|
| **Tap Programming in the chart** | ![Live, phone, after tapping Programming: zoomed in](skills-tap-live-phone.webp) | ![Redesign, phone, after tapping Programming: unchanged](skills-tap-redesign-phone.webp) |
| **Tap Programming in the dropdown view** | ![Live, phone, after tapping the Programming row: its menu open](skills-tap-dd-live-phone.webp) | |

- **Chart, live site:** tapping Programming **zooms in**, as a click does on
  desktop, and the toolbar appears. No hover label stays on screen.
- **Chart, redesign:** tapping Programming **does nothing visible**. The facts
  box does not stay, and the chart does not zoom.
- **Dropdowns, live site:** tapping the Programming row opens its menu, as on
  desktop. Its rows wrap to two lines at this width.
- **Dropdowns, redesign:** tapping a select opens the phone's own option picker,
  which is drawn outside the page and is not in a page screenshot.

---

## Gaps, as candidate fixes

Each is something one site does that the other does not. They are listed for
choosing, not ranked.

1. **Click a segment to zoom in.** On the live site, clicking or tapping a
   category segment zooms the chart into it; on the redesign it does nothing,
   although the redesign's own description says to click inner categories.
2. **Click the centre to zoom out.** On the live site, clicking the centre zooms
   back out; on the redesign only the "Zoom out" button does, although its line
   says to activate the centre.
3. **Animated zoom.** The live chart animates between levels; the redesign
   redraws at once.
4. **Labels on the segments.** The live chart writes every segment's name on it,
   at every level; the redesign's segments have no visible text.
5. **Hover label beside the pointer.** The live label sits next to the hovered
   segment in its colour; the redesign's box stays in one place, away from
   segments such as Python at the chart's bottom.
6. **Facts on a phone tap.** The redesign shows nothing when a segment is
   tapped; the live site at least zooms in.
7. **Nested levels.** The live tree has groups inside categories (Programming →
   Software Development → Back-End Development); the redesign flattens each
   category into one alphabetical list.
8. **Level bars in the dropdown view.** Every live row has a level bar and an
   hours line; the redesign's dropdown view has no bars, although its info
   marker still refers to "the bars".
9. **Expand-in-place menus.** The live dropdown view opens each category's
   children as rows under it, all visible at once; the redesign shows one skill
   at a time in a select.
10. **Chart toolbar.** The live chart offers "Download plot as a png" and a
    hover on/off toggle; the redesign has neither.
11. **Styled info tooltip.** The live info marker shows a styled, two-paragraph
    tooltip; the redesign's is the browser's own one-line tooltip.
12. **Category order and names in the dropdowns.** The live dropdown view lists
    Programming, Data Science, Frameworks, Dev-Ops, Presentation, Other, IoT,
    and capitalises every name; the redesign's Category select uses the chart's
    order (Frameworks first) and writes "presentation" in lower case.

These keyboard differences run the other way: the redesign does them and the
live site does not.

13. **Live keyboard reach.** The redesign's "Explore … category" buttons let a
    keyboard user zoom and read a category's facts; on the live site no segment
    takes focus.
14. **Live focus visibility.** The redesign shows a focus ring on its buttons
    and selects; the live dropdown rows show focus only by a small white arrow,
    and the live chart's Tab stop lands on a hidden toolbar link.
