import { contact, readPaneState } from "@site/data-access-home";
// eslint-disable-next-line @nx/enforce-module-boundaries -- The app deliberately initializes this shared library asynchronously at startup; this primitive still must be a static component dependency.
import { PageShell, SectionHeading } from "@site/design-system";
import { ContactState } from "./contact-state";
import Skeleton from "./skeleton";
import "./contact.css";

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
            {/* An empty, fixed-size slot held for the channel's icon, so adding one
                later does not reflow the card. */}
            <span className="contact-icon" aria-hidden="true" />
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
