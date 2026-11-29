import { Icon, ResponsiveImage } from "@site/design-system";
import { Link } from "@tanstack/react-router";
import { type ReactNode, useEffect, useState } from "react";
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
            <span>{link.label}</span>
          </a>
        </li>
      ))}
    </ul>
  );
}

/**
 * The header menu's disclosure: whether it is open, whether the page has
 * hydrated enough to fold the links behind it, and Escape closing it while open.
 */
function useMenuDisclosure() {
  // Indexed rather than destructured: the shell's build compiles array
  // destructuring down to iterator helpers, a kilobyte of its eager entry.
  const menu = useState(false);
  const open = menu[0];
  const setOpen = menu[1];
  // The prerendered document has no script to open a disclosure with, so it
  // leaves every link showing; the menu only folds them once this has run.
  const hydrated = useState(false);
  const interactive = hydrated[0];
  const setInteractive = hydrated[1];
  useEffect(() => setInteractive(true), []);
  useEffect(() => {
    if (!open) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("keydown", closeOnEscape);
    return () => document.removeEventListener("keydown", closeOnEscape);
  }, [open]);
  return {
    open,
    interactive,
    toggle: () => setOpen((value) => !value),
    close: () => setOpen(false),
  };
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
  // A fixed id rather than useId: each federated remote mounts its own React
  // root, whose generated ids start from the same counter as this one's.
  const menuId = "site-menu";
  const { open, interactive, toggle, close } = useMenuDisclosure();
  return (
    <>
      <header
        className="site-header"
        data-menu={open ? "open" : "closed"}
        data-interactive={interactive ? "" : undefined}
      >
        <div className="header-inner">
          {/* Named for the site alone, so the logo's own alt text does not
              double the link's name; the logo keeps that alt for itself. */}
          <Link
            className="brand"
            to="/"
            aria-label="Nick DeRobertis"
            onClick={close}
          >
            <ResponsiveImage
              image={logo}
              alt="Nick DeRobertis logo"
              sizes="2.75rem"
              priority
              className="brand-logo"
            />
            <span className="brand-name">Nick DeRobertis</span>
          </Link>
          <button
            type="button"
            className="menu-toggle"
            aria-expanded={open}
            aria-controls={menuId}
            onClick={toggle}
          >
            Menu
          </button>
          <div className="header-links" id={menuId}>
            <nav aria-label="Primary">
              <ul className="nav-list">
                {routes.map((r) => (
                  <li key={r.path}>
                    <Link
                      className="nav-link"
                      to={r.path}
                      onClick={close}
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
