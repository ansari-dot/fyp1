import type { CityPreset } from './pakistanCities';

export interface GeocodePlaceLike {
  city?: string | null;
  district?: string | null;
  subregion?: string | null;
  region?: string | null;
  name?: string | null;
  country?: string | null;
}

const NON_CITY_ADMIN_NAMES = new Set([
  'punjab',
  'sindh',
  'khyber pakhtunkhwa',
  'kpk',
  'kp',
  'nwfp',
  'balochistan',
  'gilgit-baltistan',
  'gilgit baltistan',
  'gb',
  'azad kashmir',
  'azad jammu and kashmir',
  'azad jammu & kashmir',
  'ajk',
  'islamabad capital territory',
  'ict',
  'fata',
  'federally administered tribal areas',
  'pakistan',
  'pk',
]);

export function isValidCoordinates(lat?: number | null, lng?: number | null): boolean {
  return (
    typeof lat === 'number' &&
    typeof lng === 'number' &&
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180
  );
}

export function haversineDistanceKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

export function isProvinceOrTerritory(name?: string | null): boolean {
  if (!name) return false;
  const normalized = name.trim().toLowerCase();
  if (!normalized) return false;
  return (
    NON_CITY_ADMIN_NAMES.has(normalized) ||
    normalized.includes('province') ||
    normalized.includes('territory') ||
    normalized.includes('division')
  );
}

function stripAdminSuffix(raw: string): string {
  return raw
    .trim()
    .replace(/\s+(district|tehsil|taluka|subdivision|metropolitan corporation|city)$/i, '')
    .trim();
}

export function findCityPreset(
  name: string | null | undefined,
  cities: readonly CityPreset[] = []
): CityPreset | null {
  if (!name) return null;
  const trimmed = name.trim();
  if (!trimmed || isProvinceOrTerritory(trimmed)) return null;

  const cleaned = stripAdminSuffix(trimmed).toLowerCase();
  if (!cleaned) return null;

  const exact = cities.find(
    (c) =>
      c.name.toLowerCase() === cleaned ||
      c.aliases?.some((a) => a.toLowerCase() === cleaned)
  );
  if (exact) return exact;

  return (
    cities.find(
      (c) =>
        cleaned.includes(c.name.toLowerCase()) ||
        c.aliases?.some((a) => cleaned.includes(a.toLowerCase()))
    ) || null
  );
}

export function findNearestPresetCity(
  lat: number,
  lng: number,
  cities: readonly CityPreset[] = [],
  maxDistanceKm = 75
): CityPreset | null {
  if (!isValidCoordinates(lat, lng)) return null;
  let nearest: CityPreset | null = null;
  let minDist = Number.POSITIVE_INFINITY;

  for (const city of cities) {
    const dist = haversineDistanceKm(lat, lng, city.lat, city.lng);
    if (dist < minDist) {
      minDist = dist;
      nearest = city;
    }
  }

  if (nearest && minDist <= maxDistanceKm) {
    return nearest;
  }
  return null;
}

/**
 * Extracts a verified city name from reverse-geocoding results.
 * Never returns a province, territory, division, or country as the city name.
 */
export function extractCityFromGeocodePlace(
  place: GeocodePlaceLike | null | undefined,
  lat?: number | null,
  lng?: number | null,
  cities: readonly CityPreset[] = []
): string | null {
  if (place) {
    // 1. Prefer explicit city/locality field if valid and not a province/territory/division
    const rawCity = place.city?.trim();
    if (rawCity && !isProvinceOrTerritory(rawCity)) {
      const matched = findCityPreset(rawCity, cities);
      if (matched) return matched.name;
      const stripped = stripAdminSuffix(rawCity);
      if (stripped && !isProvinceOrTerritory(stripped)) {
        return stripped;
      }
    }

    // 2. Use district/subregion only as fallback context to match a verified city preset
    const adminFallbacks = [place.subregion, place.district];
    for (const rawAdmin of adminFallbacks) {
      const candidate = rawAdmin?.trim();
      if (!candidate || isProvinceOrTerritory(candidate)) continue;
      const matched = findCityPreset(candidate, cities);
      if (matched) {
        return matched.name;
      }
    }
  }

  // 3. Fallback to nearest verified city within 75 km
  if (isValidCoordinates(lat, lng)) {
    const nearest = findNearestPresetCity(lat!, lng!, cities, 75);
    if (nearest) return nearest.name;
  }

  return null;
}

export function searchPakistanCities(
  query: string,
  cities: readonly CityPreset[] = [],
  country: string = 'Pakistan',
  province?: string | null
): CityPreset[] {
  const pool = cities.filter(
    (c) => c.country === country && (!province || c.province === province)
  );
  const q = query.trim().toLowerCase();
  if (!q) return pool;

  const scored: { city: CityPreset; score: number }[] = [];
  for (const city of pool) {
    const nameLower = city.name.toLowerCase();
    const provLower = city.province.toLowerCase();
    const aliasesLower = (city.aliases || []).map((a) => a.toLowerCase());

    let score = 0;
    if (nameLower === q || aliasesLower.includes(q)) {
      score = 100;
    } else if (nameLower.startsWith(q)) {
      score = 80;
    } else if (aliasesLower.some((a) => a.startsWith(q))) {
      score = 70;
    } else if (nameLower.includes(q) || aliasesLower.some((a) => a.includes(q))) {
      score = 50;
    } else if (provLower.includes(q)) {
      score = 20;
    }

    if (score > 0) {
      scored.push({ city, score });
    }
  }

  scored.sort((a, b) => b.score - a.score || a.city.name.localeCompare(b.city.name));
  return scored.map((item) => item.city);
}
