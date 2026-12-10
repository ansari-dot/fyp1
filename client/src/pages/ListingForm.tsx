import { useState, useEffect } from 'react';
import { useLocation } from 'wouter';
import { Check, ChevronRight, AlertTriangle, Trash2, Loader2, MapPin, Sparkles } from 'lucide-react';
import { motion } from 'motion/react';
import ImageUploader, { UploaderImage } from '../components/ui/ImageUploader';
import ConfirmDialog from '../components/ui/ConfirmDialog';
import { ResponsiveTextarea } from '../components/ui/ResponsiveTextarea';
import { useToast } from '../contexts/ToastContext';
import { useAuth } from '../contexts/AuthContext';
import { itemsApi, categoriesApi } from '../lib/api';
import { apiConditionFromUI, apiGenderFromUI, ApiCategory } from '../lib/api/types';
import type { AIAnalysisResult } from '../lib/api/items';
import {
  sizes,
  genders,
  conditions,
  controlledColors,
  sleeveLengths,
  patterns,
  occasions,
  seasons,
  PAKISTAN_CITIES,
  Item,
} from '../lib/mockData';

interface ListingFormProps {
  params?: { id?: string };
  mode: 'create' | 'edit';
}

type FormState = {
  images: UploaderImage[];
  title: string;
  categoryId: number | '';
  brand: string;
  location: string;
  size: string;
  gender: Item['gender'] | '';
  condition: Item['condition'] | '';
  color: string;
  sleeveLength: 'short' | 'half' | 'long' | '';
  pattern: 'plain' | 'embroidered' | 'floral' | 'printed' | 'checked' | '';
  occasion: 'party' | 'wedding' | 'sports' | 'formal' | 'casual' | '';
  season: 'summer' | 'winter' | 'undefined' | '';
  description: string;
  is_available: boolean;
};

const empty: FormState = {
  images: [],
  title: '',
  categoryId: '',
  brand: '',
  location: 'Islamabad',
  size: '',
  gender: '',
  condition: '',
  color: '',
  sleeveLength: '',
  pattern: '',
  occasion: '',
  season: '',
  description: '',
  is_available: true,
};

// ── AI analysis → form value mapping ──
// The server returns Title Case labels (aiEngineService.js); the form uses its own codes.
const lc = (v?: string | null) => (v || '').trim().toLowerCase();

const AI_GENDER: Record<string, FormState['gender']> = { men: 'Male', women: 'Female', unisex: 'Unisex' };
const AI_SEASON: Record<string, FormState['season']> = {
  summer: 'summer',
  winter: 'winter',
  'all season': 'undefined',
};
// Engine colours that are not in the web colour list.
const AI_COLOR_ALIASES: Record<string, string> = { cream: 'Beige', olive: 'Green' };

const pickOption = <T extends string>(value: string | undefined, allowed: readonly T[]): T | '' => {
  const v = lc(value);
  return (allowed as readonly string[]).includes(v) ? (v as T) : '';
};

const mapAIColor = (value?: string): string => {
  const v = lc(value);
  if (!v) return '';
  const alias = AI_COLOR_ALIASES[v];
  if (alias) return alias;
  return controlledColors.find((c) => c.toLowerCase() === v) || '';
};

const flattenCategories = (cats: ApiCategory[]): ApiCategory[] =>
  cats.flatMap((c) => [c, ...flattenCategories(c.subcategories || [])]);

const matchAICategory = (result: AIAnalysisResult, cats: ApiCategory[]): number | '' => {
  const all = flattenCategories(cats);
  const id = Number(result.categoryId);
  if (Number.isFinite(id) && id > 0 && all.some((c) => c.id === id)) return id;
  const names = new Set([result.categoryName, result.canonicalCategory].map(lc).filter(Boolean));
  const byName = all.find((c) => names.has(lc(c.name)));
  return byName ? byName.id : '';
};

export default function ListingForm({ params, mode }: ListingFormProps) {
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const { apiUser, isAuthenticated } = useAuth();

  const [step, setStep] = useState(1);
  const [form, setForm] = useState<FormState>(empty);
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [submitting, setSubmitting] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [showCancelConfirm, setShowCancelConfirm] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [apiCategories, setApiCategories] = useState<ApiCategory[]>([]);
  const [loadingItem, setLoadingItem] = useState(mode === 'edit');
  const [deleting, setDeleting] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [aiResult, setAiResult] = useState<AIAnalysisResult | null>(null);
  const [aiFilled, setAiFilled] = useState<string[]>([]);

  useEffect(() => {
    categoriesApi
      .list()
      .then((res) => {
        const cats: ApiCategory[] = Array.isArray(res) ? res : (res as unknown as { data: ApiCategory[] })?.data || [];
        setApiCategories(cats);
      })
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    if (mode !== 'edit' || !params?.id) return;
    setLoadingItem(true);
    itemsApi
      .byId(params.id)
      .then((item) => {
        if (apiUser && item.userId !== apiUser.id) {
          toast('You can only edit your own listings.', 'error');
          setLocation('/home');
          return;
        }
        const conditionMap = { new: 'New', like_new: 'Like New', good: 'Good', fair: 'Fair' } as const;
        const genderMap = { male: 'Male', female: 'Female', unisex: 'Unisex' } as const;
        setForm({
          images: (item.images || []).map((img) => ({ url: img.url, existingId: img.id })),
          title: item.title,
          categoryId: item.categoryId,
          brand: item.brand || '',
          location: item.location || 'Islamabad',
          size: item.size,
          gender: genderMap[item.gender],
          condition: conditionMap[item.condition],
          color: item.color || '',
          sleeveLength: item.sleeveLength || '',
          pattern: item.pattern || '',
          occasion: item.occasion || '',
          season: item.season || '',
          description: item.description || '',
          is_available: item.isAvailable,
        });
        setLoadingItem(false);
      })
      .catch((err) => {
        toast(err instanceof Error ? err.message : 'Failed to load listing.', 'error');
        setLocation('/home');
      });
  }, [params?.id, mode, apiUser, setLocation, toast]);

  useEffect(() => {
    if (!isAuthenticated) {
      toast('Please log in to list a piece.', 'info');
      setLocation('/login');
    }
  }, [isAuthenticated, setLocation, toast]);

  const update = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setForm((f) => ({ ...f, [key]: value }));
    setDirty(true);
  };

  // Analyse the cover photo (first newly-added image) and pre-fill the details step.
  const aiSourceImage = form.images.find((img) => img.file);

  const handleAnalyze = async () => {
    if (!aiSourceImage?.file || analyzing) return;
    setAnalyzing(true);
    setAiResult(null);
    setAiFilled([]);
    try {
      const result = await itemsApi.analyze(aiSourceImage.file);
      setAiResult(result);

      if (!result.isClothing || result.status === 'rejected') {
        toast(result.rejectedReason || 'This photo does not look like a clothing item.', 'error');
        return;
      }

      const suggested: Partial<FormState> = {
        categoryId: matchAICategory(result, apiCategories),
        gender: AI_GENDER[lc(result.gender)] || '',
        color: mapAIColor(result.color),
        sleeveLength: pickOption(result.sleeveLength, sleeveLengths.map((o) => o.value)),
        pattern: pickOption(result.pattern, patterns.map((o) => o.value)),
        occasion: pickOption(result.occasion, occasions.map((o) => o.value)),
        season: AI_SEASON[lc(result.season)] || '',
      };

      const accepted = Object.fromEntries(
        Object.entries(suggested).filter(([, v]) => v !== '' && v !== undefined)
      ) as Partial<FormState>;
      const suggestedTitle = (result.suggestedTitle || '').slice(0, 150);
      const suggestedDescription = (result.suggestedDescription || '').slice(0, 5000);

      setForm((prev) => ({
        ...prev,
        ...accepted,
        // Never overwrite text the user already typed.
        title: prev.title.trim() ? prev.title : suggestedTitle || prev.title,
        description: prev.description.trim() ? prev.description : suggestedDescription || prev.description,
      }));

      const filled: string[] = Object.keys(accepted);
      if (!form.title.trim() && suggestedTitle) filled.push('title');
      if (!form.description.trim() && suggestedDescription) filled.push('description');
      setAiFilled(filled);
      setDirty(true);
      toast('AI filled in the details. Please review them before publishing.', 'success');
    } catch (err) {
      toast(
        err instanceof Error ? `AI analysis failed: ${err.message}` : 'AI analysis is unavailable right now.',
        'error'
      );
    } finally {
      setAnalyzing(false);
    }
  };

  const aiTag = (field: keyof FormState) =>
    aiFilled.includes(field) ? (
      <span className="ml-2 inline-flex items-center gap-1 rounded-full bg-accent/10 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider text-accent align-middle">
        <Sparkles size={9} /> AI
      </span>
    ) : null;

  const validateStep = (s: number): boolean => {
    if (s === 1) return form.images.length > 0;
    if (s === 2)
      return Boolean(
        form.title &&
          form.categoryId &&
          form.location &&
          form.size &&
          form.gender &&
          form.condition &&
          form.color &&
          form.sleeveLength &&
          form.pattern &&
          form.occasion &&
          form.season
      );
    return true;
  };

  const fieldError = (field: keyof FormState): string | null => {
    if (!touched[field]) return null;
    if (field === 'title' && !form.title) return 'A title is required';
    if (field === 'categoryId' && !form.categoryId) return 'Pick a category';
    if (field === 'location' && !form.location) return 'Location is required';
    if (field === 'size' && !form.size) return 'Size is required';
    if (field === 'gender' && !form.gender) return 'Pick a gender';
    if (field === 'condition' && !form.condition) return 'Pick a condition';
    if (field === 'color' && !form.color) return 'Select a color';
    if (field === 'sleeveLength' && !form.sleeveLength) return 'Select sleeve length';
    if (field === 'pattern' && !form.pattern) return 'Select a pattern';
    if (field === 'occasion' && !form.occasion) return 'Select an occasion';
    if (field === 'season' && !form.season) return 'Select a season';
    return null;
  };

  const handleSubmit = async () => {
    setTouched({
      title: true,
      categoryId: true,
      location: true,
      size: true,
      gender: true,
      condition: true,
      color: true,
      sleeveLength: true,
      pattern: true,
      occasion: true,
      season: true,
    });
    if (!validateStep(2) || form.images.length === 0) {
      toast('Please complete every required field.', 'error');
      return;
    }
    setSubmitting(true);
    try {
      const payload = {
        title: form.title,
        description: form.description || undefined,
        categoryId: Number(form.categoryId),
        brand: form.brand || undefined,
        location: form.location || 'Islamabad',
        size: form.size,
        gender: apiGenderFromUI(form.gender as Item['gender']),
        condition: apiConditionFromUI(form.condition as Item['condition']),
        color: form.color,
        sleeveLength: form.sleeveLength as 'short' | 'half' | 'long',
        pattern: form.pattern as 'plain' | 'embroidered' | 'floral' | 'printed' | 'checked',
        occasion: form.occasion as 'party' | 'wedding' | 'sports' | 'formal' | 'casual',
        season: form.season as 'summer' | 'winter' | 'undefined',
      };

      if (mode === 'create') {
        const newFiles = form.images.filter((i) => i.file).map((i) => i.file as File);
        const created = await itemsApi.create(payload, newFiles);
        toast('Listing published!', 'success');
        setLocation(`/items/${created.id}`);
      } else if (mode === 'edit' && params?.id) {
        await itemsApi.update(params.id, { ...payload, isAvailable: form.is_available });

        const newFiles = form.images.filter((i) => i.file && !i.existingId).map((i) => i.file as File);
        if (newFiles.length > 0) {
          await itemsApi.addImages(params.id, newFiles);
        }

        toast('Listing updated.', 'success');
        setLocation(`/items/${params.id}`);
      }
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Save failed.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async () => {
    if (!params?.id) return;
    setDeleting(true);
    try {
      await itemsApi.remove(params.id);
      toast('Listing deleted.', 'success');
      setShowDeleteConfirm(false);
      setLocation('/profile');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Delete failed.', 'error');
    } finally {
      setDeleting(false);
    }
  };

  const handleCancel = () => {
    if (dirty) setShowCancelConfirm(true);
    else setLocation('/browse');
  };

  if (loadingItem) {
    return (
      <div className="pt-32 flex justify-center text-primary/40">
        <Loader2 size={28} className="animate-spin" />
      </div>
    );
  }

  const stepLabels = ['Images', 'Details', 'Preferences'];

  return (
    <div className="pt-6 sm:pt-8 pb-12 sm:pb-16 bg-background relative z-10">
      <div className="max-w-2xl mx-auto px-4 sm:px-6">
        <div className="text-center mb-6">
          <span className="text-[10px] font-bold uppercase tracking-[0.25em] text-accent">
            {mode === 'edit' ? 'Editing your listing' : 'List a new piece'}
          </span>
          <h1 className="font-headings text-2xl sm:text-3xl font-bold text-primary mt-1">
            {mode === 'edit' ? 'Refine your listing' : 'Give this piece a second life'}
          </h1>
          <p className="text-muted-foreground text-xs sm:text-sm mt-2 max-w-md mx-auto">
            Thoughtful listings get more swaps. Spend a minute on great photos and details.
          </p>
        </div>

        {/* Steps */}
        <div className="flex items-center justify-center gap-2 mb-6">
          {stepLabels.map((label, idx) => {
            const i = idx + 1;
            const active = step === i;
            const completed = step > i;
            return (
              <div key={label} className="flex items-center gap-2">
                <div className="flex flex-col items-center gap-1">
                  <div
                    className={`w-8 h-8 rounded-full flex items-center justify-center font-bold text-xs border-2 transition-all ${
                      completed
                        ? 'bg-accent border-accent text-accent-foreground'
                        : active
                        ? 'bg-primary border-primary text-white'
                        : 'bg-background border-border/60 text-primary/50'
                    }`}
                  >
                    {completed ? <Check size={13} /> : i}
                  </div>
                  <span
                    className={`text-[9px] uppercase tracking-wider font-bold ${
                      active ? 'text-primary' : 'text-primary/40'
                    }`}
                  >
                    {label}
                  </span>
                </div>
                {i < stepLabels.length && (
                  <div className={`w-8 h-[2px] ${step > i ? 'bg-accent' : 'bg-border'}`} />
                )}
              </div>
            );
          })}
        </div>

        <motion.div
          key={step}
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="bg-background rounded-2xl border border-border/60 shadow-sm p-5 sm:p-6 md:p-8"
        >
          {step === 1 && (
            <div>
              <h2 className="font-headings text-lg font-bold text-primary mb-0.5">
                Add up to 5 images
              </h2>
              <p className="text-xs text-muted-foreground mb-4">
                The first image will be your cover. Star another to set it as primary.
              </p>
              <ImageUploader
                maxFiles={5}
                existingImages={form.images}
                onChange={(imgs) => update('images', imgs)}
              />
              {touched.images && form.images.length === 0 && (
                <p className="text-red-600 text-xs mt-3 font-semibold">At least one image required</p>
              )}

              {/* ── AI auto-fill ── */}
              <div className="mt-5 rounded-2xl border border-border/60 bg-muted/20 p-4">
                <div className="flex flex-col sm:flex-row sm:items-center gap-3 justify-between">
                  <div>
                    <p className="font-headings font-bold text-primary text-sm flex items-center gap-1.5">
                      <Sparkles size={14} className="text-accent" /> Fill details with AI
                    </p>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      {aiSourceImage
                        ? 'We analyse your first new photo and suggest the category, colour, pattern and more.'
                        : 'Add a photo first. AI reads newly uploaded photos only.'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleAnalyze}
                    disabled={!aiSourceImage || analyzing}
                    className="px-5 py-2.5 rounded-xl bg-accent text-accent-foreground font-bold uppercase tracking-wider text-[11px] hover:bg-accent/90 flex items-center justify-center gap-2 shadow transition-all disabled:opacity-50 disabled:cursor-not-allowed flex-shrink-0"
                  >
                    {analyzing ? <Loader2 size={13} className="animate-spin" /> : <Sparkles size={13} />}
                    {analyzing ? 'Analysing…' : aiResult ? 'Analyse again' : 'Analyse with AI'}
                  </button>
                </div>

                {aiResult && (!aiResult.isClothing || aiResult.status === 'rejected') && (
                  <div className="mt-3 flex items-start gap-2 rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-800">
                    <AlertTriangle size={14} className="flex-shrink-0 mt-0.5" />
                    <span>
                      {aiResult.rejectedReason || 'This photo does not look like a clothing item.'} Try a clear
                      photo of a single garment, or fill the details yourself.
                    </span>
                  </div>
                )}

                {aiResult && aiResult.isClothing && aiResult.status !== 'rejected' && (
                  <div className="mt-3 rounded-xl border border-accent/30 bg-accent/5 p-3 text-xs text-primary/80">
                    <p className="font-semibold text-primary">
                      Detected: {aiResult.productType?.replace(/_/g, ' ') || 'clothing item'}
                      {typeof aiResult.confidence === 'number' && (
                        <span className="text-muted-foreground font-normal">
                          {' '}
                          · {Math.round(aiResult.confidence * 100)}% confidence
                        </span>
                      )}
                    </p>
                    <p className="mt-1">
                      Filled {aiFilled.length} field{aiFilled.length === 1 ? '' : 's'}. Fields marked{' '}
                      <span className="font-bold text-accent">AI</span> on the next step are suggestions, so
                      check them before publishing.
                    </p>
                  </div>
                )}
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-6">
              <div>
                <label className="text-[11px] font-bold uppercase tracking-wider text-primary/80">
                  Title <span className="text-red-500">*</span>{aiTag('title')}
                </label>
                <input
                  value={form.title}
                  maxLength={150}
                  onChange={(e) => update('title', e.target.value)}
                  onBlur={() => setTouched((t) => ({ ...t, title: true }))}
                  placeholder="e.g. Vintage Levi's denim jacket"
                  className={`w-full mt-2 px-4 py-3 rounded-xl bg-muted/20 border focus:outline-none focus:ring-2 focus:ring-primary/20 ${
                    fieldError('title') ? 'border-red-500 ring-1 ring-red-200' : 'border-border/60'
                  }`}
                />
                <div className="flex justify-between mt-1">
                  {fieldError('title') ? (
                    <p className="text-red-600 text-xs font-semibold">{fieldError('title')}</p>
                  ) : <span />}
                  <p className={`text-xs ${form.title.length > 135 ? 'text-red-600' : 'text-muted-foreground'}`}>
                    {form.title.length}/150
                  </p>
                </div>
              </div>

              {/* ── Main Category Selection ── */}
              <div>
                <label className="text-[11px] font-bold uppercase tracking-wider text-primary/80">
                  Main Category <span className="text-red-500">*</span>{aiTag('categoryId')}
                </label>
                <select
                  value={form.categoryId}
                  onChange={(e) => update('categoryId', e.target.value ? Number(e.target.value) : '')}
                  onBlur={() => setTouched((t) => ({ ...t, categoryId: true }))}
                  className={`w-full mt-2 px-4 py-3 rounded-xl bg-muted/20 border focus:outline-none focus:ring-2 focus:ring-primary/20 ${
                    fieldError('categoryId') ? 'border-red-500' : 'border-border/60'
                  }`}
                >
                  <option value="">Select Main Category…</option>
                  {apiCategories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
                {fieldError('categoryId') && (
                  <p className="text-red-600 text-xs font-semibold mt-1">
                    Please select a main category
                  </p>
                )}
              </div>

              <div>
                <label className="text-[11px] font-bold uppercase tracking-wider text-primary/80">
                  Brand
                </label>
                <input
                  value={form.brand}
                  maxLength={100}
                  onChange={(e) => update('brand', e.target.value)}
                  placeholder="e.g. Levi's, Zara, Arket"
                  className="w-full mt-2 px-4 py-3 rounded-xl bg-muted/20 border border-border/60 focus:outline-none focus:ring-2 focus:ring-primary/20"
                />
              </div>

              <div>
                <label className="text-[11px] font-bold uppercase tracking-wider text-primary/80 flex items-center gap-1.5 mb-2">
                  <MapPin size={13} className="text-[#2E4D3A]" />
                  <span>Location (City in Pakistan)</span> <span className="text-red-500">*</span>
                </label>
                <div className="relative flex items-center">
                  <select
                    value={form.location}
                    onChange={(e) => update('location', e.target.value)}
                    className="w-full px-4 py-3 rounded-xl bg-muted/20 border border-border/60 focus:outline-none focus:ring-2 focus:ring-primary/20 font-medium text-sm text-primary cursor-pointer"
                  >
                    {PAKISTAN_CITIES.filter((c) => c !== 'All Pakistan').map((city) => (
                      <option key={city} value={city}>
                        {city}, Pakistan
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="text-[11px] font-bold uppercase tracking-wider text-primary/80 mb-2 block">
                  Size <span className="text-red-500">*</span>
                </label>
                <div className="grid grid-cols-6 gap-2">
                  {sizes.map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => update('size', s)}
                      className={`py-2.5 rounded-lg text-sm font-bold uppercase tracking-wider border-2 transition-colors ${
                        form.size === s
                          ? 'bg-primary text-white border-primary'
                          : 'border-border/60 text-primary/80 hover:border-primary'
                      }`}
                    >
                      {s}
                    </button>
                  ))}
                </div>
                <input
                  value={form.size && !sizes.includes(form.size) ? form.size : ''}
                  onChange={(e) => update('size', e.target.value)}
                  placeholder="…or type a custom size"
                  className="w-full mt-2 px-4 py-2.5 rounded-xl bg-muted/20 border border-border/60 text-sm focus:outline-none focus:ring-2 focus:ring-primary/20"
                />
                {fieldError('size') && (
                  <p className="text-red-600 text-xs font-semibold mt-1">{fieldError('size')}</p>
                )}
              </div>

              <div>
                <label className="text-[11px] font-bold uppercase tracking-wider text-primary/80 mb-2 block">
                  Gender <span className="text-red-500">*</span>{aiTag('gender')}
                </label>
                <div className="flex flex-wrap gap-2">
                  {genders.map((g) => (
                    <button
                      key={g}
                      type="button"
                      onClick={() => update('gender', g)}
                      className={`px-5 py-2 rounded-full text-xs font-bold uppercase tracking-wider border-2 transition-colors ${
                        form.gender === g
                          ? 'bg-primary text-white border-primary'
                          : 'border-border/60 text-primary/80 hover:border-primary'
                      }`}
                    >
                      {g}
                    </button>
                  ))}
                </div>
                {fieldError('gender') && (
                  <p className="text-red-600 text-xs font-semibold mt-1">{fieldError('gender')}</p>
                )}
              </div>

              <div>
                <label className="text-[11px] font-bold uppercase tracking-wider text-primary/80 mb-2 block">
                  Condition <span className="text-red-500">*</span>
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {conditions.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => update('condition', c)}
                      className={`p-3 rounded-2xl text-sm font-bold border-2 text-center transition-all ${
                        form.condition === c
                          ? 'bg-accent/10 text-accent border-accent ring-2 ring-accent/20'
                          : 'border-border/60 text-primary/80 hover:border-primary'
                      }`}
                    >
                      {c}
                    </button>
                  ))}
                </div>
                {fieldError('condition') && (
                  <p className="text-red-600 text-xs font-semibold mt-1">{fieldError('condition')}</p>
                )}
              </div>

              {/* ── Color Selection ── */}
              <div>
                <label className="text-[11px] font-bold uppercase tracking-wider text-primary/80 mb-2 block">
                  Color <span className="text-red-500">*</span>{aiTag('color')}
                </label>
                <select
                  value={form.color}
                  onChange={(e) => update('color', e.target.value)}
                  onBlur={() => setTouched((t) => ({ ...t, color: true }))}
                  className={`w-full px-4 py-3 rounded-xl bg-muted/20 border text-sm font-medium focus:outline-none focus:ring-2 focus:ring-primary/20 ${
                    fieldError('color') ? 'border-red-500' : 'border-border/60'
                  }`}
                >
                  <option value="">Select Color…</option>
                  {controlledColors.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
                {fieldError('color') && (
                  <p className="text-red-600 text-xs font-semibold mt-1">{fieldError('color')}</p>
                )}
              </div>

              {/* ── Sleeve Length ── */}
              <div>
                <label className="text-[11px] font-bold uppercase tracking-wider text-primary/80 mb-2 block">
                  Sleeve Length <span className="text-red-500">*</span>{aiTag('sleeveLength')}
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {sleeveLengths.map((sl) => (
                    <button
                      key={sl.value}
                      type="button"
                      onClick={() => update('sleeveLength', sl.value)}
                      className={`py-2.5 rounded-xl text-xs font-bold uppercase tracking-wider border-2 transition-colors ${
                        form.sleeveLength === sl.value
                          ? 'bg-primary text-white border-primary'
                          : 'border-border/60 text-primary/80 hover:border-primary'
                      }`}
                    >
                      {sl.label}
                    </button>
                  ))}
                </div>
                {fieldError('sleeveLength') && (
                  <p className="text-red-600 text-xs font-semibold mt-1">{fieldError('sleeveLength')}</p>
                )}
              </div>

              {/* ── Pattern ── */}
              <div>
                <label className="text-[11px] font-bold uppercase tracking-wider text-primary/80 mb-2 block">
                  Pattern <span className="text-red-500">*</span>{aiTag('pattern')}
                </label>
                <div className="flex flex-wrap gap-2">
                  {patterns.map((pt) => (
                    <button
                      key={pt.value}
                      type="button"
                      onClick={() => update('pattern', pt.value)}
                      className={`px-4 py-2 rounded-full text-xs font-bold uppercase tracking-wider border-2 transition-colors ${
                        form.pattern === pt.value
                          ? 'bg-primary text-white border-primary'
                          : 'border-border/60 text-primary/80 hover:border-primary'
                      }`}
                    >
                      {pt.label}
                    </button>
                  ))}
                </div>
                {fieldError('pattern') && (
                  <p className="text-red-600 text-xs font-semibold mt-1">{fieldError('pattern')}</p>
                )}
              </div>

              {/* ── Occasion ── */}
              <div>
                <label className="text-[11px] font-bold uppercase tracking-wider text-primary/80 mb-2 block">
                  Occasion <span className="text-red-500">*</span>{aiTag('occasion')}
                </label>
                <div className="flex flex-wrap gap-2">
                  {occasions.map((oc) => (
                    <button
                      key={oc.value}
                      type="button"
                      onClick={() => update('occasion', oc.value)}
                      className={`px-4 py-2 rounded-full text-xs font-bold uppercase tracking-wider border-2 transition-colors ${
                        form.occasion === oc.value
                          ? 'bg-primary text-white border-primary'
                          : 'border-border/60 text-primary/80 hover:border-primary'
                      }`}
                    >
                      {oc.label}
                    </button>
                  ))}
                </div>
                {fieldError('occasion') && (
                  <p className="text-red-600 text-xs font-semibold mt-1">{fieldError('occasion')}</p>
                )}
              </div>

              {/* ── Season ── */}
              <div>
                <label className="text-[11px] font-bold uppercase tracking-wider text-primary/80 mb-2 block">
                  Season <span className="text-red-500">*</span>{aiTag('season')}
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {seasons.map((sn) => (
                    <button
                      key={sn.value}
                      type="button"
                      onClick={() => update('season', sn.value)}
                      className={`py-2.5 rounded-xl text-xs font-bold uppercase tracking-wider border-2 transition-colors ${
                        form.season === sn.value
                          ? 'bg-primary text-white border-primary'
                          : 'border-border/60 text-primary/80 hover:border-primary'
                      }`}
                    >
                      {sn.label}
                    </button>
                  ))}
                </div>
                {fieldError('season') && (
                  <p className="text-red-600 text-xs font-semibold mt-1">{fieldError('season')}</p>
                )}
              </div>

              <ResponsiveTextarea
                label="Description"
                value={form.description}
                maxLength={5000}
                minRows={4}
                maxHeightPx={320}
                showCount
                onChange={(e) => update('description', e.target.value)}
                placeholder="Cut, fit, story, defects…"
              />
            </div>
          )}

          {step === 3 && (
            <div className="space-y-4">
              <div className="rounded-2xl border border-border/60 p-5 bg-muted/20">
                <p className="font-headings font-bold text-primary mb-1">Almost there!</p>
                <p className="text-xs text-muted-foreground">
                  When you publish, our AI will analyse your listing to recommend it to users
                  who'll love it most. You can edit anytime.
                </p>
              </div>

              {mode === 'edit' && (
                <div className="rounded-2xl border border-border/60 p-5 flex items-center justify-between bg-muted/20">
                  <div>
                    <p className="font-headings font-bold text-primary">Availability</p>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      Pause this listing without deleting it.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => update('is_available', !form.is_available)}
                    className={`relative inline-flex h-7 w-12 rounded-full transition-colors ${
                      form.is_available ? 'bg-accent' : 'bg-primary/20'
                    }`}
                  >
                    <span
                      className={`inline-block h-6 w-6 rounded-full bg-white shadow transform transition-transform ${
                        form.is_available ? 'translate-x-5' : 'translate-x-0.5'
                      } mt-0.5`}
                    />
                  </button>
                </div>
              )}
            </div>
          )}
        </motion.div>

        {/* Footer nav */}
        <div className="flex justify-between items-center gap-3 mt-6">
          <button
            type="button"
            onClick={() => (step === 1 ? handleCancel() : setStep(step - 1))}
            className="px-5 py-3 rounded-xl border border-border/60 text-primary font-bold uppercase tracking-wider text-xs hover:bg-muted/40 transition-colors"
          >
            {step === 1 ? 'Cancel' : 'Back'}
          </button>

          {step < 3 ? (
            <button
              type="button"
              onClick={() => {
                if (step === 1 && form.images.length === 0) {
                  setTouched((t) => ({ ...t, images: true }));
                  return;
                }
                if (step === 2) {
                  setTouched({ title: true, categoryId: true, size: true, gender: true, condition: true });
                  if (!validateStep(2)) return;
                }
                setStep(step + 1);
              }}
              className="px-7 py-3 rounded-xl bg-primary text-white font-bold uppercase tracking-wider text-xs hover:bg-primary/90 flex items-center gap-2 shadow-lg transition-all"
            >
              Continue <ChevronRight size={14} />
            </button>
          ) : (
            <button
              type="button"
              onClick={handleSubmit}
              disabled={submitting}
              className={`px-8 py-3.5 rounded-xl bg-accent text-accent-foreground font-bold uppercase tracking-wider text-xs hover:bg-accent/90 shadow-lg hover:shadow-xl transition-all flex items-center gap-2 ${
                submitting ? 'opacity-70 cursor-wait' : ''
              }`}
            >
              {submitting && <Loader2 size={14} className="animate-spin" />}
              {mode === 'edit' ? 'Save changes' : 'Publish listing'}
            </button>
          )}
        </div>

        {/* Danger zone (edit only) */}
        {mode === 'edit' && (
          <div className="mt-10 rounded-2xl border border-red-200 bg-red-50/60 p-5">
            <div className="flex items-start gap-3">
              <AlertTriangle className="text-red-600 flex-shrink-0 mt-0.5" size={20} />
              <div className="flex-1">
                <h3 className="font-headings font-bold text-red-700">Danger zone</h3>
                <p className="text-sm text-red-700/80 mt-1">
                  Permanently remove this listing. You can list it again later.
                </p>
              </div>
              <button
                onClick={() => setShowDeleteConfirm(true)}
                className="px-4 py-2 rounded-xl bg-white border border-red-300 text-red-600 font-bold uppercase tracking-wider text-[11px] hover:bg-red-100 flex items-center gap-1.5 transition-colors flex-shrink-0"
              >
                <Trash2 size={12} /> Delete
              </button>
            </div>
          </div>
        )}
      </div>

      <ConfirmDialog
        isOpen={showCancelConfirm}
        title="Discard changes?"
        message="You'll lose any unsaved details you've entered."
        confirmLabel="Discard"
        destructive
        onCancel={() => setShowCancelConfirm(false)}
        onConfirm={() => {
          setShowCancelConfirm(false);
          setLocation('/browse');
        }}
      />

      <ConfirmDialog
        isOpen={showDeleteConfirm}
        title="Delete this listing?"
        message="This will mark the listing as unavailable. You can re-list it later."
        confirmLabel={deleting ? 'Deleting…' : 'Yes, delete'}
        destructive
        onCancel={() => setShowDeleteConfirm(false)}
        onConfirm={handleDelete}
      />
    </div>
  );
}
