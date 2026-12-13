import type { ImageSourcePropType } from 'react-native';
import { API_BASE_URL } from './apiConfig';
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

const API_ORIGIN = API_BASE_URL.replace(/\/api\/v1\/?$/, '');

function toAbsoluteImageUrl(url?: string | null): string | null {
  if (!url || typeof url !== 'string') return null;
  const trimmed = url.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('http://') || trimmed.startsWith('https://') || trimmed.startsWith('data:')) {
    return trimmed;
  }
  const path = trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
  return `${API_ORIGIN}${path}`;
}

export function resolveImageSource(
  url?: string | null,
  fallback: ImageSourcePropType = FALLBACK_GARMENT_IMAGE
): ImageSourcePropType {
  const absolute = toAbsoluteImageUrl(url);
  if (absolute) {
    return { uri: absolute };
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
      .map((img) => toAbsoluteImageUrl(img?.url))
      .filter((u): u is string => Boolean(u))
      .map((uri) => ({ uri }));
    if (uris.length > 0) return uris;
  }
  return [FALLBACK_GARMENT_IMAGE];
}
