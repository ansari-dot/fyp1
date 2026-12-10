import { apiClient } from './apiClient';

export interface SwapperOfWeekDto {
  id: number;
  name: string;
  username: string;
  image: string | null;
  swaps: number;
  rating: number;
  rank: number;
  badge: string;
}

const CACHE_TTL_MS = 5 * 60 * 1000;

let cachedSwappers: SwapperOfWeekDto[] | null = null;
let cachedAt = 0;
let inflightRequest: Promise<SwapperOfWeekDto[]> | null = null;

function normalizeSwapper(raw: any, fallbackRank: number): SwapperOfWeekDto | null {
  if (!raw || raw.id === undefined || raw.id === null) return null;
  const name = String(raw.name || 'Swapper');
  return {
    id: Number(raw.id),
    name,
    username: String(raw.username || `@${name.toLowerCase().replace(/\s+/g, '')}`),
    image: raw.image ? String(raw.image) : null,
    swaps: Number(raw.swaps ?? 0),
    rating: Number(raw.rating ?? 0),
    rank: Number(raw.rank ?? fallbackRank),
    badge: String(raw.badge || 'Active Swapper'),
  };
}

export const swapperOfWeekService = {
  async getCurrentSwappers(forceRefresh = false): Promise<SwapperOfWeekDto[]> {
    if (!forceRefresh && cachedSwappers !== null && Date.now() - cachedAt < CACHE_TTL_MS) {
      return cachedSwappers;
    }

    if (inflightRequest && !forceRefresh) {
      return inflightRequest;
    }

    inflightRequest = apiClient
      .get<any[]>('/swapper-of-week')
      .then((rows) => {
        const normalized = (Array.isArray(rows) ? rows : [])
          .slice(0, 4)
          .map((row, idx) => normalizeSwapper(row, idx + 1))
          .filter((item): item is SwapperOfWeekDto => item !== null);
        cachedSwappers = normalized;
        cachedAt = Date.now();
        return normalized;
      })
      .catch(() => cachedSwappers ?? [])
      .finally(() => {
        inflightRequest = null;
      });

    return inflightRequest;
  },

  findUserBadge(swappers: SwapperOfWeekDto[], userId?: number | string | null): string | null {
    if (!userId) return null;
    const numericId = Number(userId);
    if (!Number.isFinite(numericId)) return null;
    const match = swappers.find((s) => s.id === numericId);
    return match ? match.badge : null;
  },

  clearCache() {
    cachedSwappers = null;
    cachedAt = 0;
    inflightRequest = null;
  },
};
