import { siteBase } from "@site/data-access-core/site";
// eslint-disable-next-line @nx/enforce-module-boundaries -- The app deliberately initializes this shared library asynchronously at startup; this primitive still must be a static component dependency.
import { ActionLink, Card } from "@site/design-system";

/** One area of work, as the bundled home content records it. */
export interface MarketingCardModel {
  icon: string;
  title: string;
  description: string;
  link: string;
  linkLabel: string;
}

/**
 * One area-of-work card, laid out around its hero icon as the live site's
 * cards are. The slot holds up to 80x80 CSS px whatever fills it, and its
 * heading carries the card, so the icon is decoration left out of the
 * accessibility tree rather than read aloud before the title.
 */
export function MarketingCard({ card }: { card: MarketingCardModel }) {
  return (
    <Card className="marketing-card">
      <span className="card-icon" aria-hidden="true">
        {card.icon}
      </span>
      <h2>{card.title}</h2>
      <p>{card.description}</p>
      <ActionLink href={`${siteBase}${card.link}`}>{card.linkLabel}</ActionLink>
    </Card>
  );
}
