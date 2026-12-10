export interface AuthUserPreferences {
  preferredGender?: 'male' | 'female' | 'unisex' | 'any';
  preferredSizes?: string[];
  preferredColors?: string[];
  preferredStyles?: string[];
  preferredCategories?: (number | string)[];
  preferredCondition?: 'new' | 'like_new' | 'good' | 'fair' | 'any';
  preferredRadiusKm?: number;
}

export interface AuthUser {
  id: number;
  name: string;
  email: string;
  phone?: string | null;
  profileImage?: string | null;
  bio?: string | null;
  gender?: 'male' | 'female' | 'other';
  location?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  locationSource?: 'gps' | 'manual';
  address?: string | null;
  isVerified: boolean;
  role: 'user' | 'admin';
  onboardingCompleted?: boolean;
  isProfilePublic?: boolean;
  showDistance?: boolean;
  readReceipts?: boolean;
  preferences?: AuthUserPreferences | null;
  createdAt?: string;
  stats?: {
    activeListings?: number;
    completedSwaps?: number;
    avgRating?: number | null;
    reviewCount?: number;
  };
}

export interface RegisterPayload {
  name: string;
  email: string;
  password: string;
  gender: 'male' | 'female' | 'other';
  phone?: string;
  dateOfBirth?: string;
}

export interface RegisterResponse {
  otpSent: boolean;
  email: string;
}

export interface AuthResponse {
  accessToken: string;
  refreshToken: string;
  user: AuthUser;
}

export interface ResetOtpResponse {
  resetToken: string;
}
