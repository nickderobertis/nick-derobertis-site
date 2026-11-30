import { Icon, ResponsiveImage } from "@site/design-system";
import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import logo from "./assets/optimized/nick-derobertis-site";

export type NavRoute = { path: string; label: string };

/**
 * One way to reach Nick. The site offers exactly these three and no others —
 * no phone number and no postal address — and `icon` is the slot a contact
 * link's glyph renders in, at most 32x32 CSS px.
 */
export type ContactLink = {
  kind: "email" | "linkedin" | "github";
  label: string;
  href: string;
  icon?: ReactNode;
};

export const contactLinks: readonly ContactLink[] = [
  {
    kind: "email",
    label: "Email",
    href: "mailto:derobertis.nick@gmail.com",
    icon: <Icon name="fas fa-envelope" />,
  },
  {
    kind: "linkedin",
    label: "LinkedIn",
    href: "https://www.linkedin.com/in/nickderobertis/",
    icon: <Icon name="fab fa-linkedin" />,
  },
  {
    kind: "github",
    label: "GitHub",
    href: "https://github.com/nickderobertis",
    icon: <Icon name="fab fa-github" />,
  },
];

function ContactList({
  links,
  label,
  className,
}: {
  links: readonly ContactLink[];
  label: string;
  className: string;
}) {
  return (
    <ul className={className} aria-label={label}>
      {links.map((link) => (
        <li key={link.kind}>
          <a className="contact-link" href={link.href}>
            {link.icon === undefined ? null : (
              <span className="contact-icon" aria-hidden="true">
                {link.icon}
              </span>
            )}
            <span className="contact-label">{link.label}</span>
          </a>
        </li>
      ))}
    </ul>
  );
}

export function SiteLayout({
  routes,
  contacts = contactLinks,
  children,
}: {
  routes: NavRoute[];
  contacts?: readonly ContactLink[];
  children: ReactNode;
}) {
  return (
    <>
      {/* Every link shows at every width: on a phone the brand and the
          contact icons share the top row and the page links fit in one row
          beneath them, so there is no menu to fold them behind. */}
      <header className="site-header">
        <div className="header-inner">
          {/* Named for the site alone, so the logo's own alt text does not
              double the link's name; the logo keeps that alt for itself. */}
          <Link className="brand" to="/" aria-label="Nick DeRobertis">
            <ResponsiveImage
              image={logo}
              alt="Nick DeRobertis logo"
              sizes="2.75rem"
              priority
              className="brand-logo"
            />
            <span className="brand-name">Nick DeRobertis</span>
          </Link>
          <div className="header-links">
            <nav aria-label="Primary">
              <ul className="nav-list">
                {routes.map((r) => (
                  <li key={r.path}>
                    <Link
                      className="nav-link"
                      to={r.path}
                      activeProps={{ "aria-current": "page" }}
                    >
                      {r.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
            <ContactList
              links={contacts}
              label="Contact"
              className="header-contacts"
            />
          </div>
        </div>
      </header>
      <main className="main" id="main-content" tabIndex={-1}>
        {children}
      </main>
      <footer className="site-footer">
        <div className="footer-inner">
          <span>© {new Date().getFullYear()} Nick DeRobertis</span>
          <ContactList
            links={contacts}
            label="Contact links"
            className="footer-contacts"
          />
        </div>
      </footer>
    </>
  );
}
