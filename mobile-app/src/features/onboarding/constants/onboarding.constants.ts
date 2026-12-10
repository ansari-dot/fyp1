import { PreferredCondition, PreferredGender } from '../types/onboarding.types';

export const ONBOARDING_STYLES: string[] = [
  'Minimalist',
  'Streetwear',
  'Vintage',
  'Casual',
  'Formal',
  'Desi / Ethnic',
  'Sporty',
  'Bohemian',
  'Chic',
];

export const ONBOARDING_SIZES: string[] = ['XS', 'S', 'M', 'L', 'XL', 'XXL', 'One Size'];

export const ONBOARDING_COLORS: string[] = [
  'Black',
  'White',
  'Beige',
  'Olive',
  'Navy',
  'Denim Blue',
  'Maroon',
  'Pastel',
];

export const CONDITION_OPTIONS: { value: PreferredCondition; label: string }[] = [
  { value: 'any', label: 'Any Condition' },
  { value: 'new', label: 'Brand New' },
  { value: 'like_new', label: 'Like New' },
  { value: 'good', label: 'Good' },
  { value: 'fair', label: 'Fair' },
];

export const GENDER_OPTIONS: { value: PreferredGender; label: string }[] = [
  { value: 'any', label: 'All Styles' },
  { value: 'female', label: "Women's Fit" },
  { value: 'male', label: "Men's Fit" },
  { value: 'unisex', label: 'Unisex' },
];

export const RADIUS_OPTIONS: number[] = [5, 10, 15, 25, 50, 100];
