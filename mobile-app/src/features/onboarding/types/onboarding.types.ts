export type PreferredGender = 'any' | 'female' | 'male' | 'unisex';
export type PreferredCondition = 'any' | 'new' | 'like_new' | 'good' | 'fair';

export interface OnboardingCategory {
  id: number;
  name: string;
  description?: string | null;
}

export interface OnboardingFormData {
  preferredStyles: string[];
  preferredCategories: number[];
  preferredSizes: string[];
  preferredColors: string[];
  preferredCondition: PreferredCondition;
  preferredGender: PreferredGender;
  preferredRadiusKm: number;
  location: string;
  latitude?: number;
  longitude?: number;
}

export interface OnboardingResponse {
  user: Record<string, any>;
  preferences: Record<string, any>;
}
