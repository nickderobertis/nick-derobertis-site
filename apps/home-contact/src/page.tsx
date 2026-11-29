import { contact, readPaneState } from "@site/data-access-home";
// eslint-disable-next-line @nx/enforce-module-boundaries -- The app deliberately initializes this shared library asynchronously at startup; this primitive still must be a static component dependency.
import {
  Icon,
  type IconClass,
  PageShell,
  SectionHeading,
} from "@site/design-system";
import { ContactState } from "./contact-state";
import Skeleton from "./skeleton";
import "./contact.css";

/** The live site's glyph for each way to reach Nick, and no others. */
const channelIcons: Readonly<
  Record<(typeof contact.channels)[number]["kind"], IconClass>
> = {
  email: "fas fa-envelope",
  linkedin: "fab fa-linkedin",
  github: "fab fa-github",
};

export default function HomeContactPage() {
  const state = readPaneState(
    typeof window === "undefined" ? "" : window.location.search,
  );
  if (state === "loading") return <Skeleton />;
  if (state !== "happy") return <ContactState name={state} />;
  return (
    // Full-bleed: Home lets a `data-bleed` pane span its whole width and abut
    // the panes either side of it rather than sit in its pane gap.
    <PageShell
      className="contact-pane"
      data-bleed="full"
      aria-labelledby="contact-title"
    >
      <SectionHeading
        eyebrow={contact.eyebrow}
        title={contact.title}
        titleId="contact-title"
        description={contact.description}
      />
      <nav className="contact-actions" aria-label="Contact options">
        {contact.channels.map((channel) => (
          <a
            className="contact-action"
            data-channel={channel.kind}
            href={channel.href}
            key={channel.kind}
          >
            <span className="contact-action-icon" aria-hidden="true">
              <Icon name={channelIcons[channel.kind]} />
            </span>
            <span className="contact-action-text">
              <strong>{channel.label}</strong> <span>{channel.line}</span>
            </span>
            <span className="contact-arrow" aria-hidden="true">
              →
            </span>
          </a>
        ))}
      </nav>
    </PageShell>
  );
}
