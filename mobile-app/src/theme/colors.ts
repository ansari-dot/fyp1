/**
 * ReWearX Centralized Theme Colors
 * Warm neutral aesthetic with earthy forest green accents matching the reference design.
 */
export const Colors = {
  // Backgrounds
  background: '#FAF9F6',
  card: '#FFFFFF',
  cardSubtle: '#F4F1EA',
  surface: '#FFFFFF',
  surfaceMuted: '#F6F3EC',

  // Text
  text: '#1C1917',
  textSecondary: '#6B645C',
  textMuted: '#9E978E',
  textLight: '#FFFFFF',

  // Primary & Accents (Earthy forest green & warm neutrals)
  primary: '#2D4A3E',
  primaryDark: '#1E342B',
  primaryLight: '#E8EFE9',
  accent: '#C4975A',
  accentLight: '#FDF6E9',

  // Borders & Dividers
  border: '#E8E4DC',
  borderLight: '#F0ECE4',
  borderSubtle: 'rgba(0, 0, 0, 0.06)',

  // Badges & Actions
  badgeBg: '#2D4A3E',
  badgeText: '#FFFFFF',
  fabBg: '#2D4A3E',
  fabIcon: '#FFFFFF',

  // Status & Icons
  favorite: '#E04848',
  favoriteBg: 'rgba(255, 255, 255, 0.85)',
  iconActive: '#1C1917',
  iconInactive: '#8E877E',
  notificationDot: '#E04848',
} as const;

export type ColorType = typeof Colors;
