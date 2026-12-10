import { ImageSourcePropType } from 'react-native';

export type GenderType = 'Women' | 'Men' | 'Unisex';

export type ConditionType = 'New' | 'Like New' | 'Good' | 'Fair';

export type SleeveLengthType = 'Short' | 'Half' | 'Long';

export type PatternType = 'Plain' | 'Embroidered' | 'Floral' | 'Printed' | 'Checked';

export type OccasionType = 'Casual' | 'Formal' | 'Party' | 'Wedding' | 'Sports';

export type SeasonType = 'Summer' | 'Winter' | 'All Season';

export interface UploadedPhoto {
  id: string;
  source: ImageSourcePropType;
  uri: string;
  mimeType: string;
  fileName: string;
  isPrimary: boolean;
}

export interface SellSwapFormData {
  photos: UploadedPhoto[];
  title: string;
  categoryId: string;
  categoryName: string;
  brand: string;
  size: string;
  gender: GenderType | '';
  condition: ConditionType | '';
  color: string;
  sleeveLength: SleeveLengthType | '';
  pattern: PatternType | '';
  occasion: OccasionType | '';
  season: SeasonType | '';
  productType: string;
  department: string;
  style: string;
  fit: string;
  neckline: string;
  length: string;
  pieceCount: string;
  tags: string;
  location: string;
  description: string;
  isAvailable: boolean;
}

export interface SelectOption {
  label: string;
  value: string;
}
