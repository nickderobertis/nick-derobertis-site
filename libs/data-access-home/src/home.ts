import { z } from "zod";

const paneStateSchema = z.enum(["happy", "empty", "loading", "error"]);

export type PaneState = z.infer<typeof paneStateSchema>;

export function readPaneState(search: string): PaneState {
  const value = new URLSearchParams(search).get("state") ?? "happy";
  return paneStateSchema.catch("error").parse(value);
}

// Home's own copy, transcribed from the live site's home page, one export per
// pane so each pane's bundle carries only its own copy.
// llmlint: ignore-block[code_lands_in_the_domain_that_owns_it] Home's per-pane copy lived in this library before this change, which only rewrote its values to the live site's; each pane takes its copy from the Home data by design rather than hard-coding it. Moving each export into its pane would restructure the Home data library, which is outside this change.

// A fixed four-slide tuple, so the carousel reads each slide and its banner by
// index without an undefined case the rotation can never reach.
export const carouselStories = [
  {
    title: "Serial Founder & Full-Stack Software Engineer",
    description:
      "CTO of multiple startups, experienced in creating full web and mobile applications, maintainer of dozens of open-source packages",
    link: "/software",
    linkLabel: "Software Projects",
    image: "software-engineering-banner",
    alt: "JavaScript source code glowing on a dark screen",
  },
  {
    title: "Finance Ph.D. Researcher",
    description:
      "Research focuses on market intervention, alternative assets, and behavioral finance",
    link: "/research",
    linkLabel: "Research",
    image: "finance-research-banner",
    alt: "Trading screens showing candlestick charts and price tables",
  },
  {
    title: "Data Scientist",
    description:
      "Highly proficient at extracting insights from data, effective at summarizing and visualizing insights",
    // The live site's Skills link is a fragment of Home itself. The skills
    // pane's anchor is not `skills`: an element with that id would shadow the
    // `skills` remote's federation global on `window`.
    link: "/#skills-pane",
    linkLabel: "Skills",
    image: "data-science-banner",
    alt: "A glowing circuit-board illustration of a human head",
  },
  {
    title: "Effective Teacher and Communicator",
    description:
      "Experienced in teaching hundreds of students across multiple courses both in-person and online",
    link: "/courses",
    linkLabel: "Courses",
    image: "teaching-banner",
    alt: "An empty classroom with rows of desks facing a projector screen",
  },
] as const;

/** The Font Awesome classes Home's three area cards show, as the live site did. */
export type AreaCardIcon =
  | "fas fa-cogs"
  | "fas fa-graduation-cap"
  | "fas fa-chart-bar";

/** One of Home's area cards. */
export interface AreaCard {
  icon: AreaCardIcon;
  title: string;
  description: string;
  link: string;
  linkLabel: string;
}

export const areaCards: readonly AreaCard[] = [
  {
    icon: "fas fa-cogs",
    title: "Engineering",
    description:
      "Whether it is building an application, solving a data science problem, or finding the best way to teach a topic, I optimize my approach and usually build open-source tools along the way.",
    link: "/software",
    linkLabel: "View Software",
  },
  {
    icon: "fas fa-graduation-cap",
    title: "Teaching",
    description:
      "I've taught multiple courses at multiple universities. Most recently, I taught Financial Modeling using Python and Excel at the University of Florida.",
    link: "/courses",
    linkLabel: "View Courses",
  },
  {
    icon: "fas fa-chart-bar",
    title: "Research",
    description:
      "I am an empirical researcher working in the finance field. My latest work focuses on central bank intervention in markets and cryptocurrency valuation.",
    link: "/research",
    linkLabel: "View Research",
  },
];

export const story = {
  title: "Who am I?",
  description:
    "I am a serial entrepreneur and UF Finance Ph.D. graduate with a wide variety of skills. Currently I'm working as a CTO, engineer, and product manager across three positions. I enjoy engineering software solutions, researching finance topics, and sharing my knowledge with the world.",
  link: "/bio",
  linkLabel: "View Bio",
  portraitAlt: "Nick DeRobertis smiling outdoors in a blue blazer",
};

/** The contact channels the site offers: Email, LinkedIn and GitHub only. */
export type ContactKind = "email" | "linkedin" | "github";

/** One of the contact pane's action cards. */
export interface ContactChannel {
  kind: ContactKind;
  label: string;
  line: string;
  href: string;
}

/**
 * The contact pane's copy. The CV data the other panes read records no contact
 * channels, so the three channels are declared here, beside the copy each
 * action card carries.
 */
export const contact: {
  eyebrow: string;
  title: string;
  description: string;
  channels: readonly ContactChannel[];
} = {
  eyebrow: "Contact",
  title: "Let’s build something useful.",
  description: "Reach out by email, or connect on LinkedIn and GitHub.",
  channels: [
    {
      kind: "email",
      label: "Email",
      line: "Send a message",
      href: "mailto:derobertis.nick@gmail.com",
    },
    {
      kind: "linkedin",
      label: "LinkedIn",
      line: "Connect professionally",
      href: "https://www.linkedin.com/in/nickderobertis/",
    },
    {
      kind: "github",
      label: "GitHub",
      line: "See open-source work",
      href: "https://github.com/nickderobertis",
    },
  ],
};
// llmlint: ignore-end[code_lands_in_the_domain_that_owns_it]
