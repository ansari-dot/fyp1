import { useState, useEffect } from 'react';
import { Plus, Upload, Trash2, Eye, EyeOff, Edit2, X, Check, Image as ImageIcon } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../components/Toast';
import Card from '../components/Card';
import Modal from '../components/Modal';
import {
  Alert,
  Badge,
  Button,
  EmptyState,
  Field,
  LoadingState,
  StatCard,
  Switch,
  Toolbar,
  inputClass,
  textareaClass,
} from '../components/ui';

interface HeroBanner {
  id: number;
  imageUrl: string;
  title: string | null;
  subtitle: string | null;
  displayOrder: number;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export default function HeroSection() {
  const { apiCall } = useAuth();
  const { showToast } = useToast();
  const [banners, setBanners] = useState<HeroBanner[]>([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [editingBanner, setEditingBanner] = useState<HeroBanner | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);

  // Form state
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [displayOrder, setDisplayOrder] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');

  useEffect(() => {
    fetchBanners();
  }, []);

  const fetchBanners = async () => {
    try {
      setLoading(true);
      const res = await apiCall('/hero-banners', 'GET');
      
      if (res && res.success && res.data) {
        setBanners(res.data);
      } else {
        setBanners([]);
      }
    } catch (err: any) {
      console.error('Failed to fetch banners:', err);
      showToast(err.message || 'Failed to load banners', 'error');
      setBanners([]);
    } finally {
      setLoading(false);
    }
  };

  const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      // Validate file type
      if (!file.type.startsWith('image/')) {
        setFormError('Please select a valid image file');
        return;
      }
      
      // Validate file size (max 10MB)
      if (file.size > 10 * 1024 * 1024) {
        setFormError('Image size must be less than 10MB');
        return;
      }

      setFormError('');
      setImageFile(file);
      const reader = new FileReader();
      reader.onloadend = () => setImagePreview(reader.result as string);
      reader.readAsDataURL(file);
    }
  };

  const openCreateModal = () => {
    setEditingBanner(null);
    setImageFile(null);
    setImagePreview(null);
    setTitle('');
    setSubtitle('');
    setIsActive(true);
    setDisplayOrder(banners.length);
    setFormError('');
    setShowModal(true);
  };

  const openEditModal = (banner: HeroBanner) => {
    setEditingBanner(banner);
    setImageFile(null);
    setImagePreview(banner.imageUrl);
    setTitle(banner.title || '');
    setSubtitle(banner.subtitle || '');
    setIsActive(banner.isActive);
    setDisplayOrder(banner.displayOrder);
    setFormError('');
    setShowModal(true);
  };

  const closeModal = () => {
    if (submitting) return;
    setShowModal(false);
    setEditingBanner(null);
    setFormError('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    // Validation
    if (!editingBanner && !imageFile) {
      setFormError('Please select an image');
      return;
    }

    setSubmitting(true);

    try {
      const formData = new FormData();
      if (imageFile) formData.append('image', imageFile);
      formData.append('title', title.trim());
      formData.append('subtitle', subtitle.trim());
      formData.append('isActive', String(isActive));
      formData.append('displayOrder', String(displayOrder));

      const url = editingBanner ? `/hero-banners/${editingBanner.id}` : '/hero-banners';
      const method = editingBanner ? 'PUT' : 'POST';

      const res = await apiCall(url, method, formData, true);

      if (res && res.success) {
        showToast(
          editingBanner ? 'Banner updated successfully!' : 'Banner created successfully!',
          'success'
        );
        setShowModal(false);
        await fetchBanners();
      } else {
        const errorMsg = res?.message || 'Failed to save banner';
        setFormError(errorMsg);
        showToast(errorMsg, 'error');
      }
    } catch (err: any) {
      console.error('Submit error:', err);
      const errorMsg = err.message || 'Failed to save banner';
      setFormError(errorMsg);
      showToast(errorMsg, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (banner: HeroBanner) => {
    setDeletingId(banner.id);

    try {
      const res = await apiCall(`/hero-banners/${banner.id}`, 'DELETE');
      if (res && res.success) {
        showToast('Banner deleted successfully!', 'success');
        fetchBanners();
      }
    } catch (err: any) {
      showToast(err.message || 'Failed to delete banner', 'error');
    } finally {
      setDeletingId(null);
    }
  };

  const toggleActive = async (banner: HeroBanner) => {
    try {
      const formData = new FormData();
      formData.append('isActive', String(!banner.isActive));

      const res = await apiCall(`/hero-banners/${banner.id}`, 'PUT', formData, true);
      if (res && res.success) {
        showToast(
          banner.isActive ? 'Banner deactivated' : 'Banner activated',
          'success'
        );
        fetchBanners();
      }
    } catch (err: any) {
      showToast(err.message || 'Failed to update banner', 'error');
    }
  };

  const confirmDelete = (banner: HeroBanner) => {
    if (window.confirm(`Delete banner "${banner.title || 'Untitled'}"?\n\nThis action cannot be undone.`)) {
      handleDelete(banner);
    }
  };

  if (loading) {
    return <LoadingState label="Loading banners…" />;
  }

  const activeCount = banners.filter((b) => b.isActive).length;

  return (
    <div className="space-y-6">
      {banners.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <StatCard label="Total banners" value={banners.length} />
          <StatCard label="Active" value={activeCount} hint="Shown in the homepage slideshow" />
          <StatCard label="Hidden" value={banners.length - activeCount} />
        </div>
      )}

      <div className="space-y-4">
        <Toolbar
          actions={
            <Button variant="primary" icon={<Plus size={15} />} onClick={openCreateModal}>
              Add banner
            </Button>
          }
        >
          <p className="text-sm text-muted-foreground">Active banners appear in the homepage slideshow, lowest order first.</p>
        </Toolbar>

        {banners.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {banners.map((banner) => (
              <article key={banner.id} className="bg-surface rounded-xl border border-border overflow-hidden flex flex-col">
                <div className="relative aspect-video bg-muted">
                  <img
                    src={banner.imageUrl}
                    alt={banner.title || 'Hero banner'}
                    className={`w-full h-full object-cover ${banner.isActive ? '' : 'opacity-50 grayscale'}`}
                  />
                </div>

                <div className="p-4 flex-1 flex flex-col gap-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h3 className={`text-sm font-semibold truncate ${banner.title ? 'text-primary' : 'text-muted-foreground italic'}`}>
                        {banner.title || 'Untitled banner'}
                      </h3>
                      {banner.subtitle && (
                        <p className="text-sm text-muted-foreground line-clamp-2 mt-0.5">{banner.subtitle}</p>
                      )}
                    </div>
                    {banner.isActive ? (
                      <Badge tone="success" icon={<Eye size={12} />}>
                        Active
                      </Badge>
                    ) : (
                      <Badge tone="neutral" icon={<EyeOff size={12} />}>
                        Hidden
                      </Badge>
                    )}
                  </div>

                  <p className="text-xs text-muted-foreground tabular-nums">Display order: {banner.displayOrder}</p>

                  <div className="mt-auto flex gap-2 pt-3 border-t border-border">
                    <Button size="sm" icon={<Edit2 size={13} />} className="flex-1" onClick={() => openEditModal(banner)}>
                      Edit
                    </Button>
                    <Button
                      size="sm"
                      icon={banner.isActive ? <EyeOff size={13} /> : <Eye size={13} />}
                      className="flex-1"
                      onClick={() => toggleActive(banner)}
                    >
                      {banner.isActive ? 'Hide' : 'Show'}
                    </Button>
                    <Button
                      size="sm"
                      variant="secondary"
                      aria-label="Delete banner"
                      title="Delete banner"
                      className="text-red-600"
                      loading={deletingId === banner.id}
                      icon={<Trash2 size={13} />}
                      onClick={() => confirmDelete(banner)}
                    />
                  </div>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <Card>
            <EmptyState
              icon={<ImageIcon size={18} />}
              title="No banners yet"
              description="Create your first hero banner to display on the homepage. Banners cycle automatically."
              action={
                <Button variant="primary" icon={<Plus size={15} />} onClick={openCreateModal}>
                  Create first banner
                </Button>
              }
            />
          </Card>
        )}
      </div>

      <Modal
        size="lg"
        isOpen={showModal}
        onClose={closeModal}
        title={editingBanner ? 'Edit banner' : 'Add banner'}
        description={editingBanner ? 'Update banner information' : 'Upload a new hero banner image'}
        footer={
          <>
            <Button disabled={submitting} onClick={closeModal}>
              Cancel
            </Button>
            <Button type="submit" form="banner-form" variant="primary" loading={submitting} icon={<Check size={15} />}>
              {submitting ? 'Saving…' : editingBanner ? 'Update banner' : 'Create banner'}
            </Button>
          </>
        }
      >
        <form id="banner-form" onSubmit={handleSubmit} className="space-y-4">
          {formError && <Alert onDismiss={() => setFormError('')}>{formError}</Alert>}

          <Field label="Banner image" required={!editingBanner} hint="JPG, PNG or WebP, up to 10 MB">
            <input
              type="file"
              accept="image/jpeg,image/jpg,image/png,image/webp"
              onChange={handleImageChange}
              className="sr-only"
              id="banner-image"
              disabled={submitting}
            />
            {imagePreview ? (
              <div className="relative rounded-lg overflow-hidden border border-border">
                <img src={imagePreview} alt="Banner preview" className="w-full aspect-video object-cover" />
                <div className="absolute bottom-2 right-2 flex gap-2">
                  <label
                    htmlFor="banner-image"
                    className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-surface/95 border border-border text-xs font-medium text-primary cursor-pointer hover:bg-surface"
                  >
                    <Upload size={13} /> Replace
                  </label>
                  {imageFile && (
                    <button
                      type="button"
                      onClick={() => {
                        setImageFile(null);
                        setImagePreview(editingBanner?.imageUrl || null);
                      }}
                      className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-surface/95 border border-border text-xs font-medium text-red-600 cursor-pointer hover:bg-surface"
                    >
                      <X size={13} /> Remove
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <label
                htmlFor="banner-image"
                className="flex flex-col items-center justify-center gap-2 w-full aspect-video rounded-lg border-2 border-dashed border-border bg-subtle hover:border-accent/50 cursor-pointer text-center px-4"
              >
                <Upload size={20} className="text-muted-foreground" />
                <span className="text-sm font-medium text-primary">{imageFile ? imageFile.name : 'Click to upload an image'}</span>
              </label>
            )}
          </Field>

          <Field label="Title" htmlFor="banner-title" optional>
            <input
              id="banner-title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              disabled={submitting}
              className={inputClass}
              placeholder="e.g. Summer collection"
              maxLength={255}
            />
          </Field>

          <Field label="Subtitle" htmlFor="banner-subtitle" optional hint={`${subtitle.length}/500 characters`}>
            <textarea
              id="banner-subtitle"
              value={subtitle}
              onChange={(e) => setSubtitle(e.target.value)}
              disabled={submitting}
              rows={3}
              className={textareaClass}
              placeholder="Brief description for the banner"
              maxLength={500}
            />
          </Field>

          <div className="grid sm:grid-cols-2 gap-4">
            <Field label="Display order" htmlFor="banner-order" hint="Lower numbers appear first">
              <input
                id="banner-order"
                type="number"
                value={displayOrder}
                onChange={(e) => setDisplayOrder(parseInt(e.target.value) || 0)}
                disabled={submitting}
                className={inputClass}
                min="0"
              />
            </Field>
            <div className="flex items-center justify-between gap-4 p-3 rounded-lg border border-border self-end">
              <div>
                <p className="text-sm font-medium text-primary">Active</p>
                <p className="text-xs text-muted-foreground">Show on the homepage</p>
              </div>
              <Switch label="Active" checked={isActive} onChange={setIsActive} disabled={submitting} />
            </div>
          </div>
        </form>
      </Modal>
    </div>
  );
}
