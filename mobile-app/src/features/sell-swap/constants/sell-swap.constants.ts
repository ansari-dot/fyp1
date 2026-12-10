import {
  ConditionType,
  GenderType,
  OccasionType,
  PatternType,
  SeasonType,
  SelectOption,
  SleeveLengthType,
} from '../types/sell-swap.types';

export const CATEGORIES_LIST: SelectOption[] = [
  { label: 'Tops', value: 'tops' },
  { label: 'Bottoms', value: 'bottoms' },
  { label: 'Dresses', value: 'dresses' },
  { label: 'Outerwear', value: 'outerwear' },
  { label: 'Footwear', value: 'footwear' },
  { label: 'Bags', value: 'bags' },
  { label: 'Jewelry', value: 'jewelry' },
  { label: 'Accessories', value: 'accessories' },
  { label: 'Vintage', value: 'vintage' },
];

export const SIZES_LIST: string[] = [
  'XS',
  'S',
  'M',
  'L',
  'XL',
  'XXL',
  'One Size',
];

export const GENDERS_LIST: GenderType[] = ['Women', 'Men', 'Unisex'];

export const CONDITIONS_LIST: ConditionType[] = ['New', 'Like New', 'Good', 'Fair'];

export const COLORS_LIST: SelectOption[] = [
  { label: 'Cream', value: 'Cream' },
  { label: 'Black', value: 'Black' },
  { label: 'White', value: 'White' },
  { label: 'Beige', value: 'Beige' },
  { label: 'Blue', value: 'Blue' },
  { label: 'Navy', value: 'Navy' },
  { label: 'Red', value: 'Red' },
  { label: 'Maroon', value: 'Maroon' },
  { label: 'Green', value: 'Green' },
  { label: 'Olive', value: 'Olive' },
  { label: 'Grey', value: 'Grey' },
  { label: 'Brown', value: 'Brown' },
  { label: 'Yellow', value: 'Yellow' },
  { label: 'Orange', value: 'Orange' },
  { label: 'Pink', value: 'Pink' },
  { label: 'Purple', value: 'Purple' },
  { label: 'Other', value: 'Other' },
];

export const SLEEVE_LENGTHS_LIST: SleeveLengthType[] = ['Short', 'Half', 'Long'];

export const PATTERNS_LIST: PatternType[] = [
  'Plain',
  'Embroidered',
  'Floral',
  'Printed',
  'Checked',
];

export const OCCASIONS_LIST: OccasionType[] = [
  'Casual',
  'Formal',
  'Party',
  'Wedding',
  'Sports',
];

export const SEASONS_LIST: SeasonType[] = ['Summer', 'Winter', 'All Season'];

export const PAKISTAN_CITIES_LIST: string[] = [
  'Islamabad',
  'Rawalpindi',
  'Lahore',
  'Karachi',
  'Peshawar',
  'Faisalabad',
  'Multan',
  'Quetta',
  'Abbottabad',
  'Sialkot',
  'Gujranwala',
  'Hyderabad',
  'Bahawalpur',
  'Sargodha',
  'Sukkur',
  'Mardan',
  'Gujrat',
];

export const SAMPLE_GARMENT_IMAGES = [
  require('@/assets/images/products/sweater.jpg'),
  require('@/assets/images/products/denim_jacket.jpg'),
  require('@/assets/images/products/blue_shirt.jpg'),
  require('@/assets/images/products/hoodie.jpg'),
  require('@/assets/images/products/sneakers.jpg'),
  require('@/assets/images/products/tote_bag.jpg'),
];
