import { useState, useCallback, useEffect } from 'react';
import * as ImagePicker from 'expo-image-picker';
import { appActionSheet, appDialog } from '@/components/OverlayProvider';
import { useRouter } from 'expo-router';
import {
  SelectOption,
  SellSwapFormData,
  UploadedPhoto,
} from '../types/sell-swap.types';
import { AIAnalysisResult, SellSwapService } from '../services/sell-swap.service';
import { consumePendingAIHandoff } from '../services/ai-handoff.store';
import { useLocationStore } from '@/services/location/locationStore';
import { invalidateAfterItemMutation } from '@/services/query/queryClient';

const INITIAL_FORM: SellSwapFormData = {
  photos: [],
  title: '',
  categoryId: '',
  categoryName: '',
  brand: '',
  size: '',
  gender: '',
  condition: '',
  color: '',
  sleeveLength: '',
  pattern: '',
  occasion: '',
  season: '',
  productType: '',
  department: '',
  style: '',
  fit: '',
  neckline: '',
  length: '',
  pieceCount: '',
  tags: '',
  location: 'Islamabad',
  description: '',
  isAvailable: true,
};

export type ActiveSelectorModal =
  | 'category'
  | 'size'
  | 'gender'
  | 'condition'
  | 'color'
  | 'sleeveLength'
  | 'pattern'
  | 'occasion'
  | 'season'
  | 'location'
  | null;

export const useSellSwapForm = () => {
  const router = useRouter();
  const savedLocationName = useLocationStore((s) => s.locationName);
  const [formData, setFormData] = useState<SellSwapFormData>(() => ({
    ...INITIAL_FORM,
    location: savedLocationName || INITIAL_FORM.location,
  }));
  const [categoryOptions, setCategoryOptions] = useState<SelectOption[]>([]);
  const [activeModal, setActiveModal] = useState<ActiveSelectorModal>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [aiAnalysis, setAiAnalysis] = useState<AIAnalysisResult | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);

  useEffect(() => {
    SellSwapService.getCategories()
      .then((opts) => setCategoryOptions(opts))
      .catch(() => setCategoryOptions([]));
  }, []);

  const updateField = useCallback(
    <K extends keyof SellSwapFormData>(key: K, value: SellSwapFormData[K]) => {
      setFormData((prev) => ({ ...prev, [key]: value }));
    },
    []
  );

  const appendPickedAssets = useCallback((assets: ImagePicker.ImagePickerAsset[]) => {
    setFormData((prev) => {
      const remainingSlots = Math.max(0, 5 - prev.photos.length);
      const selected = assets.slice(0, remainingSlots);
      const mapped: UploadedPhoto[] = selected.map((asset, idx) => {
        const mimeType = asset.mimeType || 'image/jpeg';
        const ext = mimeType.split('/')[1] || 'jpg';
        const fileName = asset.fileName || `garment-${Date.now()}-${idx}.${ext}`;
        return {
          id: `photo-${Date.now()}-${prev.photos.length + idx}`,
          source: { uri: asset.uri },
          uri: asset.uri,
          mimeType,
          fileName,
          isPrimary: prev.photos.length === 0 && idx === 0,
        };
      });
      return {
        ...prev,
        photos: [...prev.photos, ...mapped],
      };
    });
  }, []);

  const pickFromLibrary = useCallback(async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      appDialog.warning('Permission Needed', 'Please allow photo library access to upload garment photos.');
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsMultipleSelection: true,
      selectionLimit: Math.max(1, 5 - formData.photos.length),
      quality: 0.85,
      preferredAssetRepresentationMode:
        ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible,
    });

    if (!result.canceled && result.assets?.length) {
      appendPickedAssets(result.assets);
    }
  }, [appendPickedAssets, formData.photos.length]);

  const pickFromCamera = useCallback(async () => {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) {
      appDialog.warning('Permission Needed', 'Please allow camera access to take garment photos.');
      return;
    }

    const result = await ImagePicker.launchCameraAsync({
      mediaTypes: ['images'],
      quality: 0.85,
      preferredAssetRepresentationMode:
        ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible,
    });

    if (!result.canceled && result.assets?.length) {
      appendPickedAssets(result.assets);
    }
  }, [appendPickedAssets]);

  const handleAddPhoto = useCallback(() => {
    if (formData.photos.length >= 5) {
      appDialog.warning('Maximum Photos', 'You can upload up to 5 photos per listing.');
      return;
    }

    appActionSheet.show({
      title: 'Add Garment Photo',
      subtitle: 'Choose an image source',
      options: [
        {
          id: 'camera',
          label: 'Take Photo',
          icon: 'camera-outline',
          onPress: () => void pickFromCamera(),
        },
        {
          id: 'library',
          label: 'Choose from Library',
          icon: 'images-outline',
          onPress: () => void pickFromLibrary(),
        },
      ],
    });
  }, [formData.photos.length, pickFromCamera, pickFromLibrary]);

  const handleRemovePhoto = useCallback((photoId: string) => {
    setFormData((prev) => {
      const remaining = prev.photos.filter((p) => p.id !== photoId);
      if (remaining.length > 0 && !remaining.some((p) => p.isPrimary)) {
        remaining[0].isPrimary = true;
      }
      return { ...prev, photos: remaining };
    });
  }, []);

  const handleSetCoverPhoto = useCallback((photoId: string) => {
    setFormData((prev) => ({
      ...prev,
      photos: prev.photos.map((p) => ({
        ...p,
        isPrimary: p.id === photoId,
      })),
    }));
  }, []);

  useEffect(() => {
    const handoff = consumePendingAIHandoff();
    if (!handoff) return;
    const { photo, analysis } = handoff;
    setAiAnalysis(analysis);
    if (!analysis.isClothing || analysis.status === 'rejected') {
      setFormData((prev) => ({ ...prev, photos: [photo] }));
      appDialog.warning(
        'Not a Clothing Item',
        analysis.rejectedReason || 'Please upload a clear photo of a clothing item or accessory.'
      );
      return;
    }
    setFormData((prev) => ({
      ...prev,
      photos: [photo],
      title: analysis.suggestedTitle || prev.title,
      categoryId: analysis.categoryId || prev.categoryId,
      categoryName: analysis.categoryName || prev.categoryName,
      gender: (analysis.gender as any) || prev.gender,
      color: analysis.color || prev.color,
      sleeveLength: (analysis.sleeveLength as any) || prev.sleeveLength,
      pattern: (analysis.pattern as any) || prev.pattern,
      occasion: (analysis.occasion as any) || prev.occasion,
      season: (analysis.season as any) || prev.season,
      productType: analysis.productType || prev.productType,
      department: analysis.department || prev.department,
      style: analysis.style || prev.style,
      fit: analysis.fit || prev.fit,
      neckline: analysis.neckline || prev.neckline,
      length: analysis.length || prev.length,
      pieceCount: analysis.pieceCount || prev.pieceCount,
      tags: analysis.tags || prev.tags,
      description: analysis.suggestedDescription || prev.description,
    }));
  }, []);

  const handleAnalyzeWithAI = useCallback(async () => {
    if (isAnalyzing) return;
    const targetPhoto = formData.photos.find((p) => p.isPrimary) || formData.photos[0];
    if (!targetPhoto) {
      appDialog.info(
        'Add a Photo First',
        'Take or upload a garment photo, then tap Analyze with AI to auto-fill your listing.'
      );
      return;
    }

    setIsAnalyzing(true);
    setAiError(null);
    try {
      const result = await SellSwapService.analyzePhoto(targetPhoto);
      setAiAnalysis(result);

      if (!result.isClothing || result.status === 'rejected') {
        appDialog.warning(
          'Not a Clothing Item',
          result.rejectedReason ||
            'Please upload a clear photo of a clothing item or accessory.'
        );
        return;
      }

      setFormData((prev) => {
        const matchedCat =
          (result.categoryId &&
            categoryOptions.find((c) => c.value === String(result.categoryId))) ||
          (result.categoryName &&
            categoryOptions.find(
              (c) => c.label.toLowerCase() === result.categoryName.toLowerCase()
            )) ||
          null;

        return {
          ...prev,
          title: result.suggestedTitle || prev.title,
          categoryId: matchedCat?.value || result.categoryId || prev.categoryId,
          categoryName: matchedCat?.label || result.categoryName || prev.categoryName,
          gender: (result.gender as any) || prev.gender,
          color: result.color || prev.color,
          sleeveLength: (result.sleeveLength as any) || prev.sleeveLength,
          pattern: (result.pattern as any) || prev.pattern,
          occasion: (result.occasion as any) || prev.occasion,
          season: (result.season as any) || prev.season,
          productType: result.productType || prev.productType,
          department: result.department || prev.department,
          style: result.style || prev.style,
          fit: result.fit || prev.fit,
          neckline: result.neckline || prev.neckline,
          length: result.length || prev.length,
          pieceCount: result.pieceCount || prev.pieceCount,
          tags: result.tags || prev.tags,
          description: prev.description.trim()
            ? prev.description
            : result.suggestedDescription || prev.description,
        };
      });
    } catch (err: any) {
      const msg =
        err?.message ||
        'AI analysis is temporarily unavailable. You can fill in the details manually.';
      setAiError(msg);
    } finally {
      setIsAnalyzing(false);
    }
  }, [categoryOptions, formData.photos, isAnalyzing]);

  const handleOpenModal = useCallback((modal: ActiveSelectorModal) => {
    setActiveModal(modal);
  }, []);

  const handleCloseModal = useCallback(() => {
    setActiveModal(null);
  }, []);

  const handleBack = useCallback(() => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/');
    }
  }, [router]);

  const handleSubmit = useCallback(async () => {
    if (isSubmitting) return;

    if (formData.photos.length === 0) {
      appDialog.warning('Photo Required', 'Please add at least one photo of your item.');
      return;
    }
    if (formData.title.trim().length < 2) {
      appDialog.warning('Title Required', 'Please enter a valid title (at least 2 characters).');
      return;
    }
    if (!formData.categoryId) {
      appDialog.warning('Category Required', 'Please select a main category.');
      return;
    }
    if (!formData.size) {
      appDialog.warning('Size Required', 'Please select a size for your garment.');
      return;
    }
    if (!formData.condition) {
      appDialog.warning('Condition Required', 'Please specify the item condition.');
      return;
    }

    setIsSubmitting(true);
    try {
      const created = await SellSwapService.createListing(formData);
      const createdTitle = created?.title || formData.title;
      setFormData(INITIAL_FORM);
      setAiAnalysis(null);
      setAiError(null);
      invalidateAfterItemMutation(created?.id ? String(created.id) : undefined);

      appDialog.success(
        'Listing Published!',
        `"${createdTitle}" is now live on ReWearX and available for clothing swaps.`,
        [
          {
            text: 'View My Listings',
            onPress: () => router.push('/listings'),
          },
          {
            text: 'Done',
            onPress: () => router.push('/browse'),
          },
        ]
      );
    } catch (err: any) {
      appDialog.error(
        'Publish Failed',
        err?.message || 'Unable to publish listing. Please check your inputs and try again.'
      );
    } finally {
      setIsSubmitting(false);
    }
  }, [formData, isSubmitting, router]);

  return {
    formData,
    categoryOptions,
    activeModal,
    isSubmitting,
    isAnalyzing,
    aiAnalysis,
    aiError,
    updateField,
    handleAddPhoto,
    handleRemovePhoto,
    handleSetCoverPhoto,
    handleAnalyzeWithAI,
    handleOpenModal,
    handleCloseModal,
    handleBack,
    handleSubmit,
  };
};
