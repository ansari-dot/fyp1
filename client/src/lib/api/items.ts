import { http, paginated, request } from './client';
import type { ApiItem, ApiCategory } from './types';

export interface ItemFilters {
  q?: string;
  categoryId?: number | string;
  gender?: 'male' | 'female' | 'unisex';
  condition?: 'new' | 'like_new' | 'good' | 'fair';
  size?: string;
  color?: string;
  sleeveLength?: 'short' | 'half' | 'long';
  pattern?: 'plain' | 'embroidered' | 'floral' | 'printed' | 'checked';
  occasion?: 'party' | 'wedding' | 'sports' | 'formal' | 'casual';
  season?: 'summer' | 'winter' | 'undefined';
  brand?: string;
  location?: string;
  page?: number;
  limit?: number;
}

export interface CreateItemPayload {
  title: string;
  description?: string;
  categoryId: number;
  size: string;
  gender: 'male' | 'female' | 'unisex';
  condition: 'new' | 'like_new' | 'good' | 'fair';
  color: string;
  sleeveLength: 'short' | 'half' | 'long';
  pattern: 'plain' | 'embroidered' | 'floral' | 'printed' | 'checked';
  occasion: 'party' | 'wedding' | 'sports' | 'formal' | 'casual';
  season: 'summer' | 'winter' | 'undefined';
  location: string;
  brand?: string;
}

/** Response of POST /items/analyze (server/services/aiEngineService.js). */
export interface AIAnalysisResult {
  status?: string;
  isClothing: boolean;
  rejectedReason?: string | null;
  confidence?: number;
  productType?: string;
  canonicalCategory?: string;
  categoryId?: string | number | null;
  categoryName?: string | null;
  suggestedTitle?: string;
  suggestedDescription?: string;
  gender?: string;
  color?: string;
  sleeveLength?: string;
  pattern?: string;
  occasion?: string;
  season?: string;
  department?: string;
  style?: string;
  fit?: string;
  neckline?: string;
  length?: string;
  pieceCount?: string;
  tags?: string[];
  top3?: Array<{ product_type?: string; canonical_category?: string; confidence?: number }>;
  latencyMs?: number;
  modelVersion?: string | null;
  note?: string | null;
}

/** Response of POST /search/visual (server/services/visualSearchService.js). */
export interface VisualSearchResponse {
  analysis: AIAnalysisResult;
  query: {
    exactCategoryIds: number[];
    relatedCategoryIds: number[];
    categoryName: string | null;
    color: string | null;
    gender: string | null;
    pattern: string | null;
    sleeveLength: string | null;
    occasion: string | null;
  } | null;
  results: Array<ApiItem & { matchScore: number; matched: string[] }>;
}

export const itemsApi = {
  analyze: (file: File) => {
    const fd = new FormData();
    fd.append('image', file);
    return http.upload<AIAnalysisResult>('/items/analyze', fd);
  },

  list: (filters: ItemFilters = {}) => paginated<ApiItem>('/items', filters as Record<string, unknown>),
  search: (filters: ItemFilters = {}) => paginated<ApiItem>('/search', filters as Record<string, unknown>),
  nlpSearch: (query: string, page = 1, limit = 20) =>
    paginated<ApiItem>(`/nlp-search`, { q: query, page, limit }),
  byUser: (userId: string | number, page = 1, limit = 20) =>
    paginated<ApiItem>(`/items/user/${userId}`, { page, limit }),
  byId: (id: string | number) => http.get<ApiItem>(`/items/${id}`),

  create: (payload: CreateItemPayload, files: File[]) => {
    const fd = new FormData();
    Object.entries(payload).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '') fd.append(k, String(v));
    });
    files.forEach((f) => fd.append('images', f));
    return http.upload<ApiItem>('/items', fd);
  },

  update: (id: string | number, payload: Partial<CreateItemPayload> & { isAvailable?: boolean }) =>
    http.put<ApiItem>(`/items/${id}`, payload),

  remove: (id: string | number) => http.delete(`/items/${id}`),

  addImages: (id: string | number, files: File[]) => {
    const fd = new FormData();
    files.forEach((f) => fd.append('images', f));
    return http.upload<ApiItem>(`/items/${id}/images`, fd);
  },

  deleteImage: (itemId: string | number, imgId: string | number) =>
    http.delete(`/items/${itemId}/images/${imgId}`),

  setPrimary: (itemId: string | number, imgId: string | number) =>
    request<ApiItem>(`/items/${itemId}/images/${imgId}/primary`, { method: 'PUT' }),

  /** Photo search: Node asks the AI Engine what the photo shows, then ranks catalogue items. */
  visualSearch: (file: File, limit = 12) => {
    const fd = new FormData();
    fd.append('image', file);
    fd.append('limit', String(limit));
    return http.upload<VisualSearchResponse>('/search/visual', fd);
  },
};


export const categoriesApi = {
  list: () => http.get<ApiCategory[]>('/categories'),
};
