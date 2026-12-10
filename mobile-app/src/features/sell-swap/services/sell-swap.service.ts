import { apiClient } from '@/services/api/apiClient';
import { toBackendCondition, toBackendGender } from '@/services/api/itemMapper';
import { findCityPreset, isValidCoordinates } from '@/services/location/locationService';
import { useLocationStore } from '@/services/location/locationStore';
import { SelectOption, SellSwapFormData, UploadedPhoto } from '../types/sell-swap.types';

export interface AIAnalysisResult {
  status: string;
  isClothing: boolean;
  rejectedReason: string | null;
  confidence: number;
  productType: string | null;
  canonicalCategory: string | null;
  categoryId: string;
  categoryName: string;
  suggestedTitle: string;
  suggestedDescription: string;
  gender: string;
  color: string;
  sleeveLength: string;
  pattern: string;
  occasion: string;
  season: string;
  department: string;
  style: string;
  fit: string;
  neckline: string;
  length: string;
  pieceCount: string;
  tags: string;
  top3?: Array<{
    product_type: string;
    canonical_category?: string | null;
    confidence: number;
  }>;
  latencyMs: number;
  modelVersion: string | null;
  note: string | null;
}

function toBackendSeason(season: SellSwapFormData['season']): 'summer' | 'winter' | 'undefined' {
  if (season === 'Summer') return 'summer';
  if (season === 'Winter') return 'winter';
  return 'undefined';
}

export class SellSwapService {
  public static async getCategories(): Promise<SelectOption[]> {
    const raw = await apiClient.get<any[]>('/categories');
    if (!Array.isArray(raw)) return [];
    return raw.map((c) => ({
      label: String(c.name || 'Category'),
      value: String(c.id),
    }));
  }

  public static async createListing(formData: SellSwapFormData): Promise<any> {
    const locState = useLocationStore.getState();
    const trimmedLocation = (formData.location || locState.locationName || 'Islamabad').trim();
    const matchedPreset = findCityPreset(trimmedLocation);
    let coords: { lat: number; lng: number } | null = null;

    if (
      isValidCoordinates(locState.latitude, locState.longitude) &&
      (!locState.locationName ||
        trimmedLocation.toLowerCase() === locState.locationName.trim().toLowerCase())
    ) {
      coords = { lat: Number(locState.latitude), lng: Number(locState.longitude) };
    } else if (matchedPreset) {
      coords = { lat: matchedPreset.lat, lng: matchedPreset.lng };
    }

    const body = new FormData();

    body.append('title', formData.title.trim());
    body.append('categoryId', String(formData.categoryId));
    body.append('size', formData.size);
    body.append('gender', toBackendGender(formData.gender) || 'unisex');
    body.append('condition', toBackendCondition(formData.condition) || 'good');
    body.append('color', formData.color || 'Other');
    body.append(
      'sleeveLength',
      (formData.sleeveLength || 'Short').toLowerCase()
    );
    body.append('pattern', (formData.pattern || 'Plain').toLowerCase());
    body.append('occasion', (formData.occasion || 'Casual').toLowerCase());
    body.append('season', toBackendSeason(formData.season));
    body.append('location', trimmedLocation);

    if (formData.brand.trim()) {
      body.append('brand', formData.brand.trim());
    }
    if (formData.productType.trim()) body.append('productType', formData.productType.trim());
    if (formData.department.trim()) body.append('department', formData.department.trim());
    if (formData.style.trim()) body.append('style', formData.style.trim());
    if (formData.fit.trim()) body.append('fit', formData.fit.trim());
    if (formData.neckline.trim()) body.append('neckline', formData.neckline.trim());
    if (formData.length.trim()) body.append('length', formData.length.trim());
    if (formData.pieceCount.trim()) body.append('pieceCount', formData.pieceCount.trim());
    if (formData.tags.trim()) body.append('tags', formData.tags.trim());
    if (formData.description.trim()) {
      body.append('description', formData.description.trim());
    }
    if (coords) {
      body.append('latitude', String(coords.lat));
      body.append('longitude', String(coords.lng));
    }

    // Order primary photo first so backend sets index 0 as isPrimary
    const orderedPhotos = [...formData.photos].sort((a, b) =>
      a.isPrimary === b.isPrimary ? 0 : a.isPrimary ? -1 : 1
    );

    for (const photo of orderedPhotos) {
      if (!photo.uri) continue;
      body.append('images', {
        uri: photo.uri,
        name: photo.fileName || `item-${photo.id}.jpg`,
        type: photo.mimeType || 'image/jpeg',
      } as any);
    }

    return apiClient.post('/items', body);
  }

  public static async analyzePhoto(photo: UploadedPhoto): Promise<AIAnalysisResult> {
    const body = new FormData();
    body.append('image', {
      uri: photo.uri,
      name: photo.fileName || `analyze-${photo.id}.jpg`,
      type: photo.mimeType || 'image/jpeg',
    } as any);

    return apiClient.post<AIAnalysisResult>('/items/analyze', body);
  }
}
