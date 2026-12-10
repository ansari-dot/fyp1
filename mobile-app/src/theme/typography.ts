import { Platform, TextStyle } from 'react-native';

/**
 * Typography design tokens
 */
export const Typography = {
  fontFamily: {
    brand: Platform.select({
      ios: 'Georgia',
      android: 'serif',
      default: 'serif',
    }),
    sans: Platform.select({
      ios: 'System',
      android: 'Roboto',
      default: 'sans-serif',
    }),
  },
  fontSize: {
    xs: 11,
    sm: 13,
    base: 15,
    md: 17,
    lg: 20,
    xl: 24,
    xxl: 28,
    display: 34,
  },
  fontWeight: {
    regular: '400' as TextStyle['fontWeight'],
    medium: '500' as TextStyle['fontWeight'],
    semiBold: '600' as TextStyle['fontWeight'],
    bold: '700' as TextStyle['fontWeight'],
    extraBold: '800' as TextStyle['fontWeight'],
  },
} as const;
