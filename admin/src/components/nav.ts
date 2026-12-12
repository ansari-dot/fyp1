import {
  LayoutDashboard,
  BarChart3,
  ShieldAlert,
  Scale,
  Users,
  FolderTree,
  Image,
  type LucideIcon,
} from 'lucide-react';

export interface NavItem {
  href: string;
  label: string;
  /** Shown under the page title in the header. */
  description: string;
  icon: LucideIcon;
}

export interface NavGroup {
  label: string;
  items: NavItem[];
}

/** Single source of truth for the sidebar, mobile drawer and page header. */
export const NAV_GROUPS: NavGroup[] = [
  {
    label: 'Overview',
    items: [
      { href: '/', label: 'Dashboard', description: 'Platform activity at a glance', icon: LayoutDashboard },
      { href: '/analytics', label: 'Analytics', description: 'Current platform metrics and breakdowns', icon: BarChart3 },
    ],
  },
  {
    label: 'Moderation',
    items: [
      { href: '/reports', label: 'Reports', description: 'Review reports about users and listings', icon: ShieldAlert },
      { href: '/disputes', label: 'Disputes', description: 'Arbitrate swap disputes and record decisions', icon: Scale },
    ],
  },
  {
    label: 'Community',
    items: [{ href: '/users', label: 'Users', description: 'Search accounts and manage access', icon: Users }],
  },
  {
    label: 'Content',
    items: [
      { href: '/categories', label: 'Categories', description: 'Clothing categories used in search and filters', icon: FolderTree },
      { href: '/hero-section', label: 'Hero banners', description: 'Homepage slideshow banners', icon: Image },
    ],
  },
];

export const NAV_ITEMS: NavItem[] = NAV_GROUPS.flatMap((g) => g.items);

export const findNavItem = (path: string): NavItem | undefined =>
  NAV_ITEMS.find((item) => item.href === path);
