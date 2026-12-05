// Sidebar navigation per role. `soon` items are shown disabled until their phase ships.
// `exact` marks overview links so they don't stay active on sub-pages.
export const NAV_BY_ROLE = {
  COACH: [
    { href: "/coach", label: "Overview", icon: "overview", exact: true },
    { href: "/coach/players", label: "Players", icon: "users" },
    { href: "/coach/sessions", label: "Sessions", icon: "calendar" },
    { href: "/coach/matches", label: "Matches", icon: "trophy" },
    { href: "/coach/readiness", label: "Readiness", icon: "target" },
    { href: "/coach/squad", label: "Squads", icon: "shield" },
  ],
  PLAYER: [{ href: "/player", label: "My dashboard", icon: "overview", exact: true }],
  SCOUT: [
    { href: "/scout", label: "Ready players", icon: "target", except: "/scout/squads" },
    { href: "/scout/squads", label: "Squads", icon: "shield" },
  ],
};

export const ACCOUNT_NAV = [{ href: "/account/password", label: "Password", icon: "key" }];

export function isNavItemActive(item, pathname) {
  if (item.exact) return pathname === item.href;
  // `except`: a sibling page under the same path that has its own link.
  if (item.except && pathname.startsWith(item.except)) return false;
  return pathname === item.href || pathname.startsWith(`${item.href}/`);
}
