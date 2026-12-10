import type { ImageSourcePropType } from 'react-native';
import {
  getPrimaryItemImageUrl,
  normalizeConditionLabel,
  toBackendCondition,
  toBackendGender,
  toUiGender,
} from './itemMapperCore';

export {
  getPrimaryItemImageUrl,
  normalizeConditionLabel,
  toBackendCondition,
  toBackendGender,
  toUiGender,
};

export const FALLBACK_GARMENT_IMAGE: ImageSourcePropType = require('@/assets/images/clean-rack-crop.png');
export const FALLBACK_AVATAR_IMAGE: ImageSourcePropType = require('@/assets/images/b1_thumb.jpg');

export function resolveImageSource(
  url?: string | null,
  fallback: ImageSourcePropType = FALLBACK_GARMENT_IMAGE
): ImageSourcePropType {
  if (url && typeof url === 'string' && url.trim().length > 0) {
    return { uri: url.trim() };
  }
  return fallback;
}

export function getAllItemImageSources(item: any): ImageSourcePropType[] {
  if (Array.isArray(item?.images) && item.images.length > 0) {
    const sorted = [...item.images].sort((a, b) => {
      if (a?.isPrimary && !b?.isPrimary) return -1;
      if (!a?.isPrimary && b?.isPrimary) return 1;
      return (a?.orderIndex ?? 0) - (b?.orderIndex ?? 0);
    });
    const uris = sorted
      .map((img) => img?.url)
      .filter((u): u is string => typeof u === 'string' && u.trim().length > 0)
      .map((uri) => ({ uri }));
    if (uris.length > 0) return uris;
  }
  return [FALLBACK_GARMENT_IMAGE];
}
