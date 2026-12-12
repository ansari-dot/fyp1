import { useState, useEffect, useMemo } from 'react';
import { Plus, Edit2, Tag, Eye, EyeOff, Trash2, MoreVertical, Check, Upload, X } from 'lucide-react';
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
  IconButton,
  LoadingState,
  SearchInput,
  StatCard,
  Switch,
  Table,
  Td,
  Th,
  Toolbar,
  inputClass,
  rowClass,
  textareaClass,
} from '../components/ui';

interface Category {
  id: number;
  name: string;
  description: string | null;
  iconUrl: string | null;
  isActive: boolean;
  itemCount?: number;
  createdAt: string;
  updatedAt: string;
}

export default function Categories() {
  const { apiCall } = useAuth();
  const { showToast } = useToast();
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [editingCategory, setEditingCategory] = useState<Category | null>(null);

  // Filter & Search state
  const [searchQuery, setSearchQuery] = useState('');

  // Form state
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');

  // Dropdown menu state
  const [openDropdown, setOpenDropdown] = useState<number | null>(null);

  useEffect(() => {
    fetchCategories();
  }, []);

  const fetchCategories = async () => {
    try {
      setLoading(true);
      const res = await apiCall('/categories?all=true', 'GET');
      if (res && res.success && res.data) {
        setCategories(res.data);
      } else {
        setCategories([]);
      }
    } catch (err: any) {
      showToast(err.message || 'Failed to load categories', 'error');
      setCategories([]);
    } finally {
      setLoading(false);
    }
  };

  const filteredCategories = useMemo(() => {
    let list = categories;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      list = list.filter(
        (c) =>
          c.name.toLowerCase().includes(q) ||
          (c.description && c.description.toLowerCase().includes(q))
      );
    }
    return list;
  }, [categories, searchQuery]);

  const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (!file.type.startsWith('image/')) {
        setFormError('Please select a valid image file');
        return;
      }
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
    setEditingCategory(null);
    setImageFile(null);
    setImagePreview(null);
    setName('');
    setDescription('');
    setIsActive(true);
    setFormError('');
    setShowModal(true);
  };

  const openEditModal = (category: Category) => {
    setEditingCategory(category);
    setImageFile(null);
    setImagePreview(category.iconUrl);
    setName(category.name);
    setDescription(category.description || '');
    setIsActive(category.isActive);
    setFormError('');
    setShowModal(true);
  };

  const closeModal = () => {
    if (submitting) return;
    setShowModal(false);
    setEditingCategory(null);
    setFormError('');
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setFormError('');

    if (!name.trim()) {
      setFormError('Category name is required');
      return;
    }

    setSubmitting(true);

    try {
      const formData = new FormData();
      if (imageFile) formData.append('icon', imageFile);
      formData.append('name', name.trim());
      formData.append('description', description.trim() || '');
      formData.append('isActive', isActive ? 'true' : 'false');

      const url = editingCategory ? `/categories/${editingCategory.id}` : '/categories';
      const method = editingCategory ? 'PUT' : 'POST';

      const res = await apiCall(url, method, formData, true);

      if (res && res.success) {
        showToast(
          editingCategory ? 'Category updated successfully!' : 'Category created successfully!',
          'success'
        );
        setShowModal(false);
        await fetchCategories();
      } else {
        const errorMsg = res?.message || 'Failed to save category';
        setFormError(errorMsg);
        showToast(errorMsg, 'error');
      }
    } catch (err: any) {
      const errorMsg = err.message || 'Failed to save category';
      setFormError(errorMsg);
      showToast(errorMsg, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const toggleActive = async (category: Category) => {
    try {
      const payload = {
        name: category.name,
        isActive: !category.isActive,
      };

      const res = await apiCall(`/categories/${category.id}`, 'PUT', payload);
      if (res && res.success) {
        showToast(
          category.isActive ? 'Category deactivated' : 'Category activated',
          'success'
        );
        await fetchCategories();
      }
    } catch (err: any) {
      showToast(err.message || 'Failed to update category', 'error');
    }
  };

  const handleDeactivate = async (category: Category) => {
    if (
      !window.confirm(
        `Deactivate category "${category.name}"?\n\nItems in this category will still exist but users won't be able to browse by this category.`
      )
    ) {
      return;
    }

    try {
      const res = await apiCall(`/categories/${category.id}/deactivate`, 'PATCH');
      if (res && res.success) {
        showToast('Category deactivated successfully!', 'success');
        setOpenDropdown(null);
        await fetchCategories();
      }
    } catch (err: any) {
      showToast(err.message || 'Failed to deactivate category', 'error');
    }
  };

  const handleDelete = async (category: Category) => {
    if (
      !window.confirm(
        `⚠️ PERMANENTLY DELETE "${category.name}"?\n\nThis action CANNOT be undone!\n\nThe category will be removed from the database permanently.`
      )
    ) {
      return;
    }

    try {
      const res = await apiCall(`/categories/${category.id}`, 'DELETE');
      if (res && res.success) {
        showToast('Category deleted permanently!', 'success');
        setOpenDropdown(null);
        await fetchCategories();
      }
    } catch (err: any) {
      showToast(err.message || 'Failed to delete category', 'error');
    }
  };

  if (loading) {
    return <LoadingState label="Loading categories…" />;
  }

  const activeCount = categories.filter((c) => c.isActive).length;
  const itemTotal = categories.reduce((sum, c) => sum + (c.itemCount || 0), 0);

  return (
    <div className="space-y-6">
      {categories.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <StatCard label="Total categories" value={categories.length} />
          <StatCard label="Active categories" value={activeCount} hint="Visible in search and filters" />
          <StatCard label="Items in categories" value={itemTotal.toLocaleString()} />
        </div>
      )}

      <div className="space-y-4">
        <Toolbar
          actions={
            <Button variant="primary" icon={<Plus size={15} />} onClick={() => openCreateModal()}>
              Add category
            </Button>
          }
        >
          <SearchInput
            label="Search categories"
            value={searchQuery}
            onChange={setSearchQuery}
            placeholder="Search categories"
            className="w-full sm:max-w-xs"
          />
        </Toolbar>

        <Card flush>
          {filteredCategories.length > 0 ? (
            <Table minWidth={760}>
              <thead>
                <tr>
                  <Th>Category</Th>
                  <Th className="w-[40%]">Description</Th>
                  <Th align="right">Items</Th>
                  <Th>Status</Th>
                  <Th align="right">Actions</Th>
                </tr>
              </thead>
              <tbody>
                {filteredCategories.map((category) => (
                  <tr key={category.id} className={rowClass}>
                    <Td>
                      <div className="flex items-center gap-3">
                        {category.iconUrl ? (
                          <img
                            src={category.iconUrl}
                            alt=""
                            className={`w-8 h-8 rounded-md object-cover border border-border ${
                              category.isActive ? '' : 'opacity-50'
                            }`}
                          />
                        ) : (
                          <div className="w-8 h-8 rounded-md flex items-center justify-center bg-muted text-muted-foreground">
                            <Tag size={15} />
                          </div>
                        )}
                        <span className={`font-medium ${category.isActive ? 'text-primary' : 'text-muted-foreground'}`}>
                          {category.name}
                        </span>
                      </div>
                    </Td>
                    <Td className="text-muted-foreground">
                      <p className="line-clamp-2">
                        {category.description || <span className="italic">No description</span>}
                      </p>
                    </Td>
                    <Td align="right" className="tabular-nums">
                      {category.itemCount || 0}
                    </Td>
                    <Td>
                      {category.isActive ? (
                        <Badge tone="success" icon={<Eye size={12} />}>
                          Active
                        </Badge>
                      ) : (
                        <Badge tone="neutral" icon={<EyeOff size={12} />}>
                          Inactive
                        </Badge>
                      )}
                    </Td>
                    <Td align="right">
                      <div className="inline-flex items-center gap-1">
                        <IconButton label="Edit" onClick={() => openEditModal(category)}>
                          <Edit2 size={15} />
                        </IconButton>
                        <IconButton
                          label={category.isActive ? 'Deactivate' : 'Activate'}
                          onClick={() => toggleActive(category)}
                        >
                          {category.isActive ? <EyeOff size={15} /> : <Eye size={15} />}
                        </IconButton>

                        <div className="relative">
                          <IconButton
                            label="More actions"
                            aria-haspopup="menu"
                            aria-expanded={openDropdown === category.id}
                            onClick={() => setOpenDropdown(openDropdown === category.id ? null : category.id)}
                          >
                            <MoreVertical size={15} />
                          </IconButton>

                          {openDropdown === category.id && (
                            <>
                              <div className="fixed inset-0 z-10" onClick={() => setOpenDropdown(null)} />
                              <div
                                role="menu"
                                className="absolute right-0 mt-1 w-48 bg-surface rounded-lg shadow-lg border border-border z-20 py-1 text-left"
                              >
                                <button
                                  type="button"
                                  role="menuitem"
                                  onClick={() => {
                                    setOpenDropdown(null);
                                    handleDeactivate(category);
                                  }}
                                  className="w-full px-3 py-2 text-sm hover:bg-muted flex items-center gap-2 text-primary cursor-pointer"
                                >
                                  <EyeOff size={14} />
                                  Deactivate
                                </button>
                                <div className="border-t border-border my-1" />
                                <button
                                  type="button"
                                  role="menuitem"
                                  onClick={() => {
                                    setOpenDropdown(null);
                                    handleDelete(category);
                                  }}
                                  className="w-full px-3 py-2 text-sm hover:bg-red-50 flex items-center gap-2 text-red-600 cursor-pointer"
                                >
                                  <Trash2 size={14} />
                                  Delete permanently
                                </button>
                              </div>
                            </>
                          )}
                        </div>
                      </div>
                    </Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          ) : categories.length > 0 ? (
            <EmptyState title="No categories match your search" description="Try a different search term." />
          ) : (
            <EmptyState
              icon={<Tag size={18} />}
              title="No categories yet"
              description="Create your first category to organize clothing items."
              action={
                <Button variant="primary" icon={<Plus size={15} />} onClick={() => openCreateModal()}>
                  Create category
                </Button>
              }
            />
          )}
        </Card>
      </div>

      <Modal
        size="md"
        isOpen={showModal}
        onClose={closeModal}
        title={editingCategory ? 'Edit category' : 'Add category'}
        description={editingCategory ? 'Update category details' : 'Create a new clothing category'}
        footer={
          <>
            <Button disabled={submitting} onClick={closeModal}>
              Cancel
            </Button>
            <Button
              type="submit"
              form="category-form"
              variant="primary"
              loading={submitting}
              icon={<Check size={15} />}
            >
              {submitting ? 'Saving…' : editingCategory ? 'Update category' : 'Create category'}
            </Button>
          </>
        }
      >
        <form id="category-form" onSubmit={handleSubmit} className="space-y-4">
          {formError && <Alert onDismiss={() => setFormError('')}>{formError}</Alert>}

          <Field label="Category name" htmlFor="category-name" required>
            <input
              id="category-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              disabled={submitting}
              className={inputClass}
              placeholder="e.g. Tops, Outerwear, Footwear"
              maxLength={100}
              required
            />
          </Field>

          <Field label="Description" htmlFor="category-description" optional>
            <textarea
              id="category-description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              disabled={submitting}
              rows={3}
              className={textareaClass}
              placeholder="Brief description of this category"
              maxLength={500}
            />
          </Field>

          <Field label="Icon" optional hint="JPG, PNG or WebP, up to 10 MB">
            <div className="flex items-center gap-4">
              <div className="relative w-16 h-16 rounded-lg border border-border bg-subtle flex items-center justify-center overflow-hidden shrink-0">
                {imagePreview ? (
                  <img src={imagePreview} alt="Icon preview" className="w-full h-full object-cover" />
                ) : (
                  <Tag size={18} className="text-muted-foreground" />
                )}
              </div>
              <input
                type="file"
                accept="image/jpeg,image/jpg,image/png,image/webp"
                onChange={handleImageChange}
                className="sr-only"
                id="category-icon"
                disabled={submitting}
              />
              <div className="flex flex-wrap gap-2">
                <label
                  htmlFor="category-icon"
                  className="inline-flex items-center gap-2 h-9 px-4 rounded-lg border border-border bg-surface text-sm font-medium text-primary hover:bg-subtle cursor-pointer"
                >
                  <Upload size={15} />
                  {imageFile ? 'Change image' : 'Upload image'}
                </label>
                {imageFile && (
                  <Button
                    variant="ghost"
                    icon={<X size={15} />}
                    onClick={() => {
                      setImageFile(null);
                      setImagePreview(editingCategory?.iconUrl || null);
                    }}
                  >
                    Remove
                  </Button>
                )}
              </div>
            </div>
          </Field>

          <div className="flex items-center justify-between gap-4 p-3 rounded-lg border border-border">
            <div>
              <p className="text-sm font-medium text-primary">Active</p>
              <p className="text-xs text-muted-foreground">Visible in search and filters</p>
            </div>
            <Switch label="Active" checked={isActive} onChange={setIsActive} disabled={submitting} />
          </div>
        </form>
      </Modal>
    </div>
  );
}
