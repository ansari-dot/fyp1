import { useCallback, useEffect, useState } from 'react';
import { Alert } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Location from 'expo-location';
import { useRouter } from 'expo-router';
import { useAuthStore } from '@/features/auth/store/auth.store';
import { authService } from '@/features/auth/services/auth.service';
import { OnboardingCategory, OnboardingFormData } from '../types/onboarding.types';
import { OnboardingService } from '../services/onboarding.service';

const DRAFT_KEY_PREFIX = '@rewearx_onboarding_draft_';
const TOTAL_STEPS = 4;

const DEFAULT_FORM: OnboardingFormData = {
  preferredStyles: [],
  preferredCategories: [],
  preferredSizes: [],
  preferredColors: [],
  preferredCondition: 'any',
  preferredGender: 'any',
  preferredRadiusKm: 15,
  location: '',
  latitude: undefined,
  longitude: undefined,
};

export const useOnboarding = () => {
  const router = useRouter();
  const authUser = useAuthStore((s) => s.user);
  const setUser = useAuthStore((s) => s.setUser);

  const [step, setStep] = useState<number>(1);
  const [form, setForm] = useState<OnboardingFormData>(() => ({
    ...DEFAULT_FORM,
    location: authUser?.location || '',
    latitude: typeof authUser?.latitude === 'number' ? authUser.latitude : undefined,
    longitude: typeof authUser?.longitude === 'number' ? authUser.longitude : undefined,
    preferredStyles: Array.isArray(authUser?.preferences?.preferredStyles)
      ? authUser.preferences!.preferredStyles!
      : [],
    preferredCategories: Array.isArray(authUser?.preferences?.preferredCategories)
      ? authUser.preferences!.preferredCategories!.map((v) => Number(v)).filter((n) => Number.isInteger(n) && n > 0)
      : [],
    preferredSizes: Array.isArray(authUser?.preferences?.preferredSizes)
      ? authUser.preferences!.preferredSizes!
      : [],
    preferredColors: Array.isArray(authUser?.preferences?.preferredColors)
      ? authUser.preferences!.preferredColors!
      : [],
    preferredCondition: authUser?.preferences?.preferredCondition || 'any',
    preferredGender: authUser?.preferences?.preferredGender || 'any',
    preferredRadiusKm: authUser?.preferences?.preferredRadiusKm || 15,
  }));

  const [categories, setCategories] = useState<OnboardingCategory[]>([]);
  const [isLoadingCategories, setIsLoadingCategories] = useState<boolean>(true);
  const [categoriesError, setCategoriesError] = useState<string | null>(null);
  const [isLocating, setIsLocating] = useState<boolean>(false);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [stepError, setStepError] = useState<string | null>(null);

  const draftKey = authUser?.id ? `${DRAFT_KEY_PREFIX}${authUser.id}` : null;

  // Redirect away if already onboarded
  useEffect(() => {
    if (authUser?.onboardingCompleted) {
      router.replace('/');
    }
  }, [authUser?.onboardingCompleted, router]);

  // Restore saved draft for this user across app restarts
  useEffect(() => {
    if (!draftKey) return;
    AsyncStorage.getItem(draftKey)
      .then((raw) => {
        if (!raw) return;
        const parsed = JSON.parse(raw);
        if (parsed?.form) {
          setForm((prev) => ({ ...prev, ...parsed.form }));
        }
        if (typeof parsed?.step === 'number' && parsed.step >= 1 && parsed.step <= TOTAL_STEPS) {
          setStep(parsed.step);
        }
      })
      .catch(() => {});
  }, [draftKey]);

  // Persist draft cleanly
  useEffect(() => {
    if (!draftKey || authUser?.onboardingCompleted) return;
    AsyncStorage.setItem(draftKey, JSON.stringify({ step, form })).catch(() => {});
  }, [authUser?.onboardingCompleted, draftKey, form, step]);

  const loadCategories = useCallback(async () => {
    setIsLoadingCategories(true);
    setCategoriesError(null);
    try {
      const list = await OnboardingService.getCategories();
      setCategories(list);
    } catch (err: any) {
      setCategoriesError(err?.message || 'Unable to load clothing categories.');
    } finally {
      setIsLoadingCategories(false);
    }
  }, []);

  useEffect(() => {
    void loadCategories();
  }, [loadCategories]);

  const toggleStyle = useCallback((styleName: string) => {
    setStepError(null);
    setForm((prev) => {
      const exists = prev.preferredStyles.includes(styleName);
      return {
        ...prev,
        preferredStyles: exists
          ? prev.preferredStyles.filter((s) => s !== styleName)
          : [...prev.preferredStyles, styleName],
      };
    });
  }, []);

  const toggleCategory = useCallback((categoryId: number) => {
    setStepError(null);
    setForm((prev) => {
      const exists = prev.preferredCategories.includes(categoryId);
      return {
        ...prev,
        preferredCategories: exists
          ? prev.preferredCategories.filter((id) => id !== categoryId)
          : [...prev.preferredCategories, categoryId],
      };
    });
  }, []);

  const toggleSize = useCallback((size: string) => {
    setStepError(null);
    setForm((prev) => {
      const exists = prev.preferredSizes.includes(size);
      return {
        ...prev,
        preferredSizes: exists
          ? prev.preferredSizes.filter((s) => s !== size)
          : [...prev.preferredSizes, size],
      };
    });
  }, []);

  const toggleColor = useCallback((color: string) => {
    setStepError(null);
    setForm((prev) => {
      const exists = prev.preferredColors.includes(color);
      return {
        ...prev,
        preferredColors: exists
          ? prev.preferredColors.filter((c) => c !== color)
          : [...prev.preferredColors, color],
      };
    });
  }, []);

  const detectCurrentLocation = useCallback(async () => {
    if (isLocating) return;
    setIsLocating(true);
    setStepError(null);
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert(
          'Location Permission Needed',
          'You can still enter your city or neighborhood manually below.'
        );
        return;
      }

      const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      const { latitude, longitude } = pos.coords;

      let label = '';
      try {
        const places = await Location.reverseGeocodeAsync({ latitude, longitude });
        const first = places[0];
        if (first) {
          label = [first.district || first.subregion || first.city, first.country]
            .filter(Boolean)
            .join(', ');
        }
      } catch {
        // Reverse geocode optional; coordinates still useful
      }

      setForm((prev) => ({
        ...prev,
        latitude,
        longitude,
        location: label || prev.location || 'Current Location',
      }));
    } catch (err: any) {
      Alert.alert('GPS Unavailable', err?.message || 'Could not detect location. Please type your city.');
    } finally {
      setIsLocating(false);
    }
  }, [isLocating]);

  const validateCurrentStep = useCallback((): boolean => {
    if (step === 1 && form.preferredStyles.length === 0) {
      setStepError('Select at least one style so we can tailor your feed.');
      return false;
    }
    if (step === 2 && form.preferredCategories.length === 0) {
      setStepError('Choose at least one clothing category you enjoy swapping.');
      return false;
    }
    if (step === 3 && form.preferredSizes.length === 0) {
      setStepError('Select at least one preferred size.');
      return false;
    }
    if (step === 4 && !form.location.trim()) {
      setStepError('Please enter your city/area or tap Use GPS.');
      return false;
    }
    setStepError(null);
    return true;
  }, [form, step]);

  const handleNext = useCallback(() => {
    if (!validateCurrentStep()) return;
    if (step < TOTAL_STEPS) {
      setStep((s) => s + 1);
    }
  }, [step, validateCurrentStep]);

  const handleBack = useCallback(() => {
    setStepError(null);
    if (step > 1) {
      setStep((s) => s - 1);
    }
  }, [step]);

  const handleSubmit = useCallback(async () => {
    if (isSubmitting) return;
    if (!validateCurrentStep()) return;

    setIsSubmitting(true);
    setStepError(null);
    try {
      const res = await OnboardingService.completeOnboarding(form);
      if (draftKey) {
        await AsyncStorage.removeItem(draftKey).catch(() => {});
      }
      if (authUser) {
        setUser({
          ...authUser,
          ...res.user,
          onboardingCompleted: true,
          preferences: res.preferences || authUser.preferences,
        });
      }
      // Refresh cached profile via /auth/me silently
      await authService.fetchMe().then((fresh) => setUser(fresh)).catch(() => {});
      router.replace('/');
    } catch (err: any) {
      const msg = err?.message || 'Unable to save onboarding preferences. Please retry.';
      setStepError(msg);
      Alert.alert('Save Failed', msg);
    } finally {
      setIsSubmitting(false);
    }
  }, [authUser, draftKey, form, isSubmitting, router, setUser, validateCurrentStep]);

  return {
    step,
    totalSteps: TOTAL_STEPS,
    form,
    setForm,
    categories,
    isLoadingCategories,
    categoriesError,
    reloadCategories: loadCategories,
    isLocating,
    isSubmitting,
    stepError,
    toggleStyle,
    toggleCategory,
    toggleSize,
    toggleColor,
    detectCurrentLocation,
    handleBack,
    handleNext,
    handleSubmit,
  };
};
