import { siteBase } from "@site/data-access-core/site";
// eslint-disable-next-line @nx/enforce-module-boundaries -- The app deliberately initializes this shared library asynchronously at startup; this primitive still must be a static component dependency.
import { ActionLink, Card, Icon, type IconClass } from "@site/design-system";

/** One area of work, as the bundled home content records it. */
export interface MarketingCardModel {
  /** The live site's Font Awesome class for the card's hero icon. */
  icon: IconClass;
  title: string;
  description: string;
  link: string;
  linkLabel: string;
}

/**
 * One area-of-work card, laid out around its hero icon as the live site's
 * cards are: the one kind of icon drawn up to 80x80 CSS px, marked as a card
 * hero. Its heading carries the card, so the icon is decoration left out of
 * the accessibility tree rather than read aloud before the title.
 */
export function MarketingCard({ card }: { card: MarketingCardModel }) {
  return (
    <Card className="marketing-card">
      <span className="card-icon" aria-hidden="true">
        <Icon name={card.icon} hero />
      </span>
      <h2>{card.title}</h2>
      <p>{card.description}</p>
      <ActionLink href={`${siteBase}${card.link}`}>{card.linkLabel}</ActionLink>
    </Card>
  );
}
