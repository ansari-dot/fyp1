import { apiClient } from '@/services/api/apiClient';
import { findCityPreset } from '@/services/location/locationService';
import {
  OnboardingCategory,
  OnboardingFormData,
  OnboardingResponse,
} from '../types/onboarding.types';

export class OnboardingService {
  public static async getCategories(): Promise<OnboardingCategory[]> {
    const raw = await apiClient.get<any>('/categories', { skipAuth: true });
    const list = Array.isArray(raw) ? raw : Array.isArray(raw?.data) ? raw.data : [];
    return list
      .filter((c: any) => c && c.isActive !== false && Number.isInteger(Number(c.id)))
      .map((c: any) => ({
        id: Number(c.id),
        name: String(c.name || 'Category'),
        description: c.description || null,
      }));
  }

  public static async completeOnboarding(form: OnboardingFormData): Promise<OnboardingResponse> {
    const payload: Record<string, any> = {
      preferredStyles: form.preferredStyles,
      preferredCategories: form.preferredCategories,
      preferredSizes: form.preferredSizes,
      preferredColors: form.preferredColors,
      preferredCondition: form.preferredCondition,
      preferredGender: form.preferredGender,
      preferredRadiusKm: form.preferredRadiusKm,
    };

    if (form.location.trim()) {
      payload.location = form.location.trim();
    }
    if (typeof form.latitude === 'number' && typeof form.longitude === 'number') {
      payload.latitude = form.latitude;
      payload.longitude = form.longitude;
      payload.locationSource = 'gps';
    } else if (form.location.trim()) {
      const preset = findCityPreset(form.location);
      if (preset) {
        payload.latitude = preset.lat;
        payload.longitude = preset.lng;
      }
      payload.locationSource = 'manual';
    }

    return apiClient.post<OnboardingResponse>('/users/me/onboarding', payload);
  }
}
