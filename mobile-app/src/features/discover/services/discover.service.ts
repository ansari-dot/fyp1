import { apiClient } from '@/services/api/apiClient';
import {
  getPrimaryItemImageUrl,
  normalizeConditionLabel,
  resolveImageSource,
  toBackendCondition,
} from '@/services/api/itemMapper';
import { formatDistanceLabel, isValidCoordinates } from '@/services/location/locationService';
import {
  DiscoverCategory,
  DiscoverFilterCriteria,
  DiscoverProduct,
} from '../types/discover.types';

let cachedCategories: { id: number; name: string }[] = [];

async function resolveCategoryParams(
  category: DiscoverCategory,
  explicitCategoryId?: number | null
): Promise<{ categoryId?: number; gender?: 'male' | 'female' | 'unisex'; extraQ?: string }> {
  if (explicitCategoryId) {
    return { categoryId: explicitCategoryId };
  }
  if (!category || category === 'All') return {};
  if (category === 'Women') return { gender: 'female' };
  if (category === 'Men') return { gender: 'male' };

  if (cachedCategories.length === 0) {
    try {
      const list = await apiClient.get<any[]>('/categories');
      if (Array.isArray(list)) {
        cachedCategories = list.map((c) => ({ id: Number(c.id), name: String(c.name || '') }));
      }
    } catch {
      // ignore
    }
  }

  const targetLower = category.toLowerCase();
  const match = cachedCategories.find((c) => c.name.toLowerCase().includes(targetLower));
  if (match) {
    return { categoryId: match.id };
  }
  return { extraQ: category };
}

function mapRawToDiscoverProduct(raw: any): DiscoverProduct {
  const hasValidDistance =
    typeof raw.distanceKm === 'number' && Number.isFinite(raw.distanceKm) && raw.distanceKm >= 0;
  const distanceKm = hasValidDistance ? raw.distanceKm : 0;
  const distanceLabel = hasValidDistance
    ? formatDistanceLabel(raw.distanceKm)
    : String(raw.location || raw.owner?.location || 'Location unavailable');

  const categoryName = String(raw.category?.name || '');
  let category: DiscoverCategory = 'All';
  if (/shoe/i.test(categoryName)) category = 'Shoes';
  else if (/accessor|bag|jewel/i.test(categoryName)) category = 'Accessories';
  else if (/vintage/i.test(categoryName)) category = 'Vintage';
  else if (raw.gender === 'female') category = 'Women';
  else if (raw.gender === 'male') category = 'Men';

  return {
    id: String(raw.id),
    title: String(raw.title || 'Garment'),
    category,
    size: String(raw.size || 'M'),
    condition: normalizeConditionLabel(raw.condition),
    distanceKm,
    distanceLabel,
    swapsCount: Number(raw.swapsCount ?? raw.viewCount ?? 0),
    image: resolveImageSource(getPrimaryItemImageUrl(raw)),
    createdAt: raw.createdAt,
  };
}

export interface PaginatedDiscoverResult {
  items: DiscoverProduct[];
  totalItems: number;
  currentPage: number;
  totalPages: number;
}

export class DiscoverService {
  public static async getProducts(
    criteria: DiscoverFilterCriteria & {
      categoryId?: number | null;
      lat?: number | null;
      lng?: number | null;
      page?: number;
      limit?: number;
    }
  ): Promise<PaginatedDiscoverResult> {
    const page = criteria.page ?? 1;
    const limit = criteria.limit ?? 20;

    const { categoryId, gender, extraQ } = await resolveCategoryParams(
      criteria.category,
      criteria.categoryId
    );
    const hasCoords = isValidCoordinates(criteria.lat, criteria.lng);

    const params = new URLSearchParams();
    params.set('page', String(page));
    params.set('limit', String(limit));

    if (categoryId) params.set('categoryId', String(categoryId));
    if (gender) params.set('gender', gender);

    const backendCondition = toBackendCondition(criteria.condition);
    if (backendCondition) params.set('condition', backendCondition);

    const trimmedQuery = (criteria.searchQuery || extraQ || '').trim();
    if (trimmedQuery) params.set('q', trimmedQuery);

    if (criteria.sortBy) params.set('sortBy', criteria.sortBy);

    if (hasCoords) {
      params.set('lat', String(criteria.lat));
      params.set('lng', String(criteria.lng));
    }

    if (criteria.maxDistanceKm !== null && criteria.maxDistanceKm !== undefined) {
      params.set('maxDistanceKm', String(criteria.maxDistanceKm));
    }

    const endpoint = trimmedQuery ? `/nlp-search?${params.toString()}` : `/items?${params.toString()}`;
    const rawResponse = await apiClient.requestRaw<any>(endpoint, { method: 'GET' });
    const rows = Array.isArray(rawResponse?.data) ? rawResponse.data : [];
    const pagination = rawResponse?.pagination || {};

    return {
      items: rows.map(mapRawToDiscoverProduct),
      totalItems: Number(pagination.totalItems ?? rows.length),
      currentPage: Number(pagination.currentPage ?? page),
      totalPages: Number(pagination.totalPages ?? 1),
    };
  }
}
