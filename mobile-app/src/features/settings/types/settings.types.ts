import { ImageSourcePropType } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

export type SettingsIconName = keyof typeof Ionicons.glyphMap;

export interface SettingsUser {
  id: string;
  name: string;
  username: string;
  avatar: ImageSourcePropType;
  email?: string;
}

export interface SettingsMenuItemConfig {
  id: string;
  title: string;
  subtitle?: string;
  badgeText?: string;
  iconName: SettingsIconName;
  route?: string;
  isDestructive?: boolean;
  showChevron?: boolean;
  accessibilityLabel?: string;
}
