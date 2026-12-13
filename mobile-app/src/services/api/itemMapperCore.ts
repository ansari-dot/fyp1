export function resolveImageUrl(url: string | null | undefined, apiOrigin: string): string | null {
  if (!url || typeof url !== 'string') return null;
  const trimmed = url.trim();
  if (!trimmed) return null;
  const origin = apiOrigin.replace(/\/+$/, '');

  const localUrl = trimmed.match(
    /^https?:\/\/(?:localhost|127(?:\.\d{1,3}){3}|\[::1\])(?::\d+)?(\/[^?#]*)?([?#].*)?$/i
  );
  if (localUrl) {
    return `${origin}${localUrl[1] || '/'}${localUrl[2] || ''}`;
  }
  if (/^(?:https?:\/\/|data:)/i.test(trimmed)) return trimmed;

  const path = trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
  return `${origin}${path}`;
}

export function getPrimaryItemImageUrl(item: any): string | null {
  if (Array.isArray(item?.images) && item.images.length > 0) {
    const primary = item.images.find((img: any) => img?.isPrimary) || item.images[0];
    return primary?.url || null;
  }
  return item?.imageUrl || null;
}

export function normalizeConditionLabel(
  condition?: string | null
): 'New' | 'Like New' | 'Excellent' | 'Good Condition' | 'Fair' {
  switch (String(condition || '').toLowerCase()) {
    case 'new':
      return 'New';
    case 'like_new':
    case 'like new':
      return 'Like New';
    case 'excellent':
      return 'Excellent';
    case 'fair':
      return 'Fair';
    case 'good':
    case 'good condition':
    default:
      return 'Good Condition';
  }
}

export function toBackendCondition(
  label?: string | null
): 'new' | 'like_new' | 'good' | 'fair' | undefined {
  switch (String(label || '').toLowerCase()) {
    case 'new':
      return 'new';
    case 'like new':
    case 'like_new':
      return 'like_new';
    case 'excellent':
    case 'good':
    case 'good condition':
      return 'good';
    case 'fair':
      return 'fair';
    default:
      return undefined;
  }
}

export function toBackendGender(label?: string | null): 'male' | 'female' | 'unisex' | undefined {
  switch (String(label || '').toLowerCase()) {
    case 'men':
    case 'male':
      return 'male';
    case 'women':
    case 'female':
      return 'female';
    case 'unisex':
      return 'unisex';
    default:
      return undefined;
  }
}

export function toUiGender(gender?: string | null): 'Male' | 'Female' | 'Unisex' {
  switch (String(gender || '').toLowerCase()) {
    case 'male':
    case 'men':
      return 'Male';
    case 'female':
    case 'women':
      return 'Female';
    default:
      return 'Unisex';
  }
}
