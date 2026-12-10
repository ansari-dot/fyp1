import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { apiClient } from '@/services/api/apiClient';
import { AuthUser } from '@/features/auth/types/auth.types';
import { useAuthStore } from '@/features/auth/store/auth.store';
import {
  checkGpsStatus,
  DEFAULT_RADIUS_KM,
  findCityPreset,
  findNearestPresetCity,
  getSilentGpsCoordinates,
  GpsStatus,
  isProvinceOrTerritory,
  isValidCoordinates,
  LocationSource,
  requestAndFetchGpsLocation,
  reverseGeocodeLabel,
} from './locationService';

const STORAGE_KEY = '@rewearx_location_prefs_v1';

interface PersistedLocationPrefs {
  locationName: string | null;
  latitude: number | null;
  longitude: number | null;
  locationSource: LocationSource;
  radiusKm: number;
}

interface LocationState extends PersistedLocationPrefs {
  gpsStatus: GpsStatus;
  isLocating: boolean;
  isSaving: boolean;
  isHydrated: boolean;
  error: string | null;

  hydrate: (user?: AuthUser | null) => Promise<void>;
  refreshGpsStatus: () => Promise<GpsStatus>;
  useCurrentGpsLocation: (options?: { syncBackend?: boolean; silent?: boolean }) => Promise<{
    ok: boolean;
    status: GpsStatus;
    message?: string;
  }>;
  setManualLocation: (
    locationName: string,
    latitude: number,
    longitude: number,
    syncBackend?: boolean
  ) => Promise<void>;
  setRadiusKm: (radiusKm: number, syncBackend?: boolean) => Promise<void>;
  resetOnLogout: () => Promise<void>;
  clearError: () => void;
}

async function persistToStorage(data: PersistedLocationPrefs): Promise<void> {
  try {
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // ignore storage errors
  }
}

function getPersistedSnapshot(state: LocationState): PersistedLocationPrefs {
  return {
    locationName: state.locationName,
    latitude: state.latitude,
    longitude: state.longitude,
    locationSource: state.locationSource,
    radiusKm: state.radiusKm,
  };
}

export const useLocationStore = create<LocationState>((set, get) => ({
  locationName: null,
  latitude: null,
  longitude: null,
  locationSource: 'gps',
  radiusKm: DEFAULT_RADIUS_KM,
  gpsStatus: 'unknown',
  isLocating: false,
  isSaving: false,
  isHydrated: false,
  error: null,

  clearError: () => set({ error: null }),

  resetOnLogout: async () => {
    try {
      await AsyncStorage.removeItem(STORAGE_KEY);
    } catch {
      // ignore storage errors
    }
    set({
      locationName: null,
      latitude: null,
      longitude: null,
      locationSource: 'gps',
      radiusKm: DEFAULT_RADIUS_KM,
      isLocating: false,
      isHydrated: false,
      error: null,
    });
  },

  refreshGpsStatus: async () => {
    const status = await checkGpsStatus();
    set({ gpsStatus: status });
    return status;
  },

  hydrate: async (user?: AuthUser | null) => {
    let stored: Partial<PersistedLocationPrefs> = {};
    try {
      const raw = await AsyncStorage.getItem(STORAGE_KEY);
      if (raw) {
        stored = JSON.parse(raw);
      }
    } catch {
      // ignore
    }

    const activeUser = user ?? useAuthStore.getState().user;
    const userHasCoords = isValidCoordinates(activeUser?.latitude, activeUser?.longitude);
    const storedHasCoords = isValidCoordinates(stored.latitude, stored.longitude);

    let locationSource: LocationSource =
      stored.locationSource === 'manual' ? 'manual' : 'gps';

    let locationName: string | null =
      stored.locationName || activeUser?.location || null;
    if (isProvinceOrTerritory(locationName)) {
      locationName = null;
    }
    let latitude: number | null = storedHasCoords
      ? Number(stored.latitude)
      : userHasCoords
        ? Number(activeUser!.latitude)
        : null;
    let longitude: number | null = storedHasCoords
      ? Number(stored.longitude)
      : userHasCoords
        ? Number(activeUser!.longitude)
        : null;

    // If user has a city name (e.g. "Islamabad") from profile but no coordinates,
    // resolve coordinates from known city presets only when locationSource is manual or missing coords.
    if (!isValidCoordinates(latitude, longitude) && locationName) {
      const preset = findCityPreset(locationName);
      if (preset) {
        latitude = preset.lat;
        longitude = preset.lng;
      }
    }

    const userRadius = activeUser?.preferences?.preferredRadiusKm;
    const radiusKm =
      typeof userRadius === 'number' && Number.isFinite(userRadius) && userRadius >= 1
        ? userRadius
        : typeof stored.radiusKm === 'number' && Number.isFinite(stored.radiusKm) && stored.radiusKm >= 1
          ? stored.radiusKm
          : DEFAULT_RADIUS_KM;

    const gpsStatus = await checkGpsStatus();

    // Never silently switch a manual location back to GPS.
    // Only refresh GPS silently if source is 'gps' and permission is already granted.
    if (locationSource === 'gps' && gpsStatus === 'granted') {
      const gpsCoords = await getSilentGpsCoordinates(false);
      if (gpsCoords) {
        latitude = gpsCoords.lat;
        longitude = gpsCoords.lng;
        if (!locationName || locationName === 'Current Location' || isProvinceOrTerritory(locationName)) {
          const label = await reverseGeocodeLabel(gpsCoords.lat, gpsCoords.lng);
          if (label) locationName = label;
        }
      }
    }

    if (
      (!locationName || locationName === 'Current Location' || isProvinceOrTerritory(locationName)) &&
      isValidCoordinates(latitude, longitude)
    ) {
      locationName = findNearestPresetCity(latitude!, longitude!)?.name ?? locationName;
    }

    const next: PersistedLocationPrefs = {
      locationName,
      latitude,
      longitude,
      locationSource,
      radiusKm,
    };

    set({
      ...next,
      gpsStatus,
      isHydrated: true,
    });
    await persistToStorage(next);
  },

  useCurrentGpsLocation: async (options = { syncBackend: false, silent: false }) => {
    const silent = Boolean(options?.silent);
    set({ isLocating: true, error: null });
    try {
      const result = await requestAndFetchGpsLocation();
      set({ gpsStatus: result.status });

      if (result.status === 'services_disabled') {
        const msg = 'Device location services are disabled. Turn on GPS or select a city manually.';
        set({ error: silent ? null : msg, isLocating: false });
        return { ok: false, status: result.status, message: msg };
      }

      if (result.status !== 'granted') {
        const msg = 'Location permission was denied. You can select your city manually instead.';
        set({ error: silent ? null : msg, isLocating: false });
        return { ok: false, status: result.status, message: msg };
      }

      if (!result.coords) {
        const msg = 'Unable to determine your GPS coordinates right now. Try again or select a city manually.';
        set({ error: silent ? null : msg, isLocating: false });
        return { ok: false, status: result.status, message: msg };
      }

      const existingName = get().locationName;
      const safeExistingName =
        existingName && !isProvinceOrTerritory(existingName) ? existingName : null;
      const label = result.label || safeExistingName || 'Current Location';
      const next: PersistedLocationPrefs = {
        locationName: label,
        latitude: result.coords.lat,
        longitude: result.coords.lng,
        locationSource: 'gps',
        radiusKm: get().radiusKm,
      };
      set({ ...next, isLocating: false });
      await persistToStorage(next);

      return { ok: true, status: result.status };
    } catch (err: any) {
      const msg = err?.message || 'Unable to detect GPS location.';
      set({ error: msg, isLocating: false });
      return { ok: false, status: get().gpsStatus, message: msg };
    }
  },

  setManualLocation: async (locationName, latitude, longitude, syncBackend = true) => {
    const trimmed = locationName.trim();
    if (!trimmed || !isValidCoordinates(latitude, longitude)) {
      throw new Error('Valid city name and coordinates are required.');
    }

    set({ isSaving: true, error: null });
    try {
      const next: PersistedLocationPrefs = {
        locationName: trimmed,
        latitude,
        longitude,
        locationSource: 'manual',
        radiusKm: get().radiusKm,
      };
      set({ ...next });
      await persistToStorage(next);
    } finally {
      set({ isSaving: false });
    }
  },

  setRadiusKm: async (radiusKm, syncBackend = true) => {
    const clamped = Math.min(500, Math.max(1, Math.round(radiusKm)));
    const next: PersistedLocationPrefs = {
      ...getPersistedSnapshot(get()),
      radiusKm: clamped,
    };
    set({ radiusKm: clamped, isSaving: true, error: null });
    await persistToStorage(next);

    try {
      if (syncBackend && useAuthStore.getState().isAuthenticated) {
        const updatedPrefs = await apiClient.put<any>('/users/me/preferences', {
          preferredRadiusKm: clamped,
        });
        const currentUser = useAuthStore.getState().user;
        if (currentUser) {
          useAuthStore.getState().setUser({
            ...currentUser,
            preferences: {
              ...currentUser.preferences,
              ...(updatedPrefs || {}),
              preferredRadiusKm: clamped,
            },
          });
        }
      }
    } finally {
      set({ isSaving: false });
    }
  },
}));
