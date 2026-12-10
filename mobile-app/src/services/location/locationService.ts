import * as Location from 'expo-location';
import {
  ALL_PAKISTAN_PRESET,
  CityPreset,
  DEFAULT_COUNTRY,
  PAKISTAN_CITIES,
  PAKISTAN_PROVINCES,
  PakistanProvince,
} from './pakistanCities';
import {
  extractCityFromGeocodePlace,
  findCityPreset as findCityPresetCore,
  findNearestPresetCity as findNearestPresetCityCore,
  haversineDistanceKm,
  isProvinceOrTerritory,
  isValidCoordinates,
  searchPakistanCities,
} from './locationResolverCore';

export type { CityPreset, PakistanProvince };
export {
  ALL_PAKISTAN_PRESET,
  DEFAULT_COUNTRY,
  haversineDistanceKm,
  isProvinceOrTerritory,
  isValidCoordinates,
  PAKISTAN_CITIES,
  PAKISTAN_PROVINCES,
};

export interface Coordinates {
  lat: number;
  lng: number;
}

export type LocationSource = 'gps' | 'manual';
export type GpsStatus = 'unknown' | 'granted' | 'denied' | 'services_disabled';

export const RADIUS_PRESETS = [5, 10, 20, 50, 100] as const;
export const DEFAULT_RADIUS_KM = 10;

let cachedCoords: Coordinates | null = null;
let cachedAt = 0;
const CACHE_TTL_MS = 5 * 60 * 1000;

const reverseGeocodeCache = new Map<string, { label: string; cachedAt: number }>();
const REVERSE_CACHE_TTL_MS = 15 * 60 * 1000;

export function findCityPreset(name?: string | null): CityPreset | null {
  return findCityPresetCore(name, PAKISTAN_CITIES);
}

export function findNearestPresetCity(lat: number, lng: number, maxDistanceKm = 75): CityPreset | null {
  return findNearestPresetCityCore(lat, lng, PAKISTAN_CITIES, maxDistanceKm);
}

export function searchCities(
  query: string,
  country: string = DEFAULT_COUNTRY,
  province?: string | null
): CityPreset[] {
  return searchPakistanCities(query, PAKISTAN_CITIES, country, province);
}

export async function checkGpsStatus(): Promise<GpsStatus> {
  try {
    const servicesEnabled = await Location.hasServicesEnabledAsync();
    if (!servicesEnabled) {
      return 'services_disabled';
    }
    const perm = await Location.getForegroundPermissionsAsync();
    return perm.status === 'granted' ? 'granted' : 'denied';
  } catch {
    return 'unknown';
  }
}

export async function reverseGeocodeLabel(lat: number, lng: number): Promise<string | null> {
  if (!isValidCoordinates(lat, lng)) return null;

  const cacheKey = `${lat.toFixed(2)},${lng.toFixed(2)}`;
  const cached = reverseGeocodeCache.get(cacheKey);
  if (cached && Date.now() - cached.cachedAt < REVERSE_CACHE_TTL_MS) {
    return cached.label;
  }

  try {
    const places = await Location.reverseGeocodeAsync({ latitude: lat, longitude: lng });
    const first = places[0];
    const resolved = extractCityFromGeocodePlace(first, lat, lng, PAKISTAN_CITIES);
    if (resolved) {
      reverseGeocodeCache.set(cacheKey, { label: resolved, cachedAt: Date.now() });
      return resolved;
    }
    return null;
  } catch {
    const fallback = findNearestPresetCity(lat, lng)?.name ?? null;
    if (fallback) {
      reverseGeocodeCache.set(cacheKey, { label: fallback, cachedAt: Date.now() });
    }
    return fallback;
  }
}

export async function geocodeCityName(query: string): Promise<{ coords: Coordinates; label: string } | null> {
  const trimmed = query.trim();
  if (!trimmed) return null;

  const preset = findCityPreset(trimmed);
  if (preset && preset.name.toLowerCase() === trimmed.toLowerCase()) {
    return { coords: { lat: preset.lat, lng: preset.lng }, label: preset.name };
  }

  try {
    const results = await Location.geocodeAsync(trimmed);
    const first = results[0];
    if (first && isValidCoordinates(first.latitude, first.longitude)) {
      const label = (await reverseGeocodeLabel(first.latitude, first.longitude)) || trimmed;
      return {
        coords: { lat: first.latitude, lng: first.longitude },
        label,
      };
    }
  } catch {
    // Fallback to preset substring match if geocoding is unavailable
  }

  if (preset) {
    return { coords: { lat: preset.lat, lng: preset.lng }, label: preset.name };
  }
  return null;
}

export async function requestAndFetchGpsLocation(): Promise<{
  status: GpsStatus;
  coords: Coordinates | null;
  label: string | null;
}> {
  try {
    const servicesEnabled = await Location.hasServicesEnabledAsync();
    if (!servicesEnabled) {
      return { status: 'services_disabled', coords: null, label: null };
    }

    const existing = await Location.getForegroundPermissionsAsync();
    let status = existing.status;
    if (status !== 'granted') {
      const requested = await Location.requestForegroundPermissionsAsync();
      status = requested.status;
    }

    if (status !== 'granted') {
      return { status: 'denied', coords: null, label: null };
    }

    let pos = await Location.getCurrentPositionAsync({
      accuracy: Location.Accuracy.Balanced,
    }).catch(() => null);

    if (!pos?.coords) {
      pos = await Location.getLastKnownPositionAsync().catch(() => null);
    }

    if (!pos?.coords) {
      return { status: 'granted', coords: cachedCoords, label: null };
    }

    const coords = {
      lat: pos.coords.latitude,
      lng: pos.coords.longitude,
    };
    cachedCoords = coords;
    cachedAt = Date.now();

    const label = await reverseGeocodeLabel(coords.lat, coords.lng);
    return { status: 'granted', coords, label };
  } catch {
    return { status: 'unknown', coords: null, label: null };
  }
}

export async function getSilentGpsCoordinates(forceRefresh = false): Promise<Coordinates | null> {
  if (!forceRefresh && cachedCoords && Date.now() - cachedAt < CACHE_TTL_MS) {
    return cachedCoords;
  }

  try {
    const servicesEnabled = await Location.hasServicesEnabledAsync();
    if (!servicesEnabled) return null;

    const existing = await Location.getForegroundPermissionsAsync();
    if (existing.status !== 'granted') return null;

    if (!forceRefresh) {
      const lastKnown = await Location.getLastKnownPositionAsync().catch(() => null);
      if (lastKnown?.coords) {
        cachedCoords = {
          lat: lastKnown.coords.latitude,
          lng: lastKnown.coords.longitude,
        };
        cachedAt = Date.now();
        return cachedCoords;
      }
    }

    const pos = await Location.getCurrentPositionAsync({
      accuracy: Location.Accuracy.Balanced,
    }).catch(() => null);

    if (pos?.coords) {
      cachedCoords = {
        lat: pos.coords.latitude,
        lng: pos.coords.longitude,
      };
      cachedAt = Date.now();
      return cachedCoords;
    }
    return cachedCoords;
  } catch {
    return cachedCoords;
  }
}

/**
 * Legacy helper kept for compatibility: never prompts for permission silently.
 */
export async function getCurrentCoordinates(forceRefresh = false): Promise<Coordinates | null> {
  return getSilentGpsCoordinates(forceRefresh);
}

export function getCachedCoordinates(): Coordinates | null {
  return cachedCoords;
}

export function formatDistanceLabel(
  distanceKm?: number | null,
  fallbackLabel?: string | null
): string {
  if (typeof distanceKm === 'number' && Number.isFinite(distanceKm) && distanceKm >= 0) {
    if (distanceKm < 1) {
      return `${Math.max(100, Math.round(distanceKm * 1000))} m away`;
    }
    if (distanceKm >= 10) {
      return `${Math.round(distanceKm)} km away`;
    }
    return `${distanceKm.toFixed(1)} km away`;
  }
  return fallbackLabel || '';
}
