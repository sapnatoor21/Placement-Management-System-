import React, { useEffect, useState } from 'react';
import { Plus, Trash2, Edit3, Layers, ShieldCheck } from 'lucide-react';
import { api } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { SkillProofStudioPage } from '../recruiter/SkillProofStudioPage';

export const ManageSkillProofPage = () => {
  const { showToast } = useAuth();
  const [section, setSection] = useState('studio');
  const [categories, setCategories] = useState([]);
  const [catForm, setCatForm] = useState({ name: '', description: '', skillsText: '' });
  const [editingCatId, setEditingCatId] = useState(null);
  const [savingCat, setSavingCat] = useState(false);

  const loadCategories = async () => {
    try {
      const list = await api.skillProof.getCategories();
      setCategories(list);
    } catch (err) {
      showToast?.(err.message || 'Unable to load skill categories.', 'error');
    }
  };

  useEffect(() => {
    loadCategories();
  }, []);

  const handleSaveCategory = async (e) => {
    e.preventDefault();
    if (!catForm.name.trim()) return;
    setSavingCat(true);
    try {
      const payload = {
        name: catForm.name.trim(),
        description: catForm.description.trim(),
        skills: catForm.skillsText.split(',').map((s) => s.trim()).filter(Boolean),
      };
      if (editingCatId) {
        await api.skillProof.updateCategory(editingCatId, payload);
        showToast?.('Skill category updated.', 'success');
      } else {
        await api.skillProof.createCategory(payload);
        showToast?.('Skill category created.', 'success');
      }
      setEditingCatId(null);
      setCatForm({ name: '', description: '', skillsText: '' });
      await loadCategories();
    } catch (err) {
      showToast?.(err.message || 'Unable to save category.', 'error');
    } finally {
      setSavingCat(false);
    }
  };

  const handleDeleteCategory = async (id, name) => {
    try {
      await api.skillProof.deleteCategory(id);
      showToast?.(`Removed category "${name}".`, 'info');
      await loadCategories();
    } catch (err) {
      showToast?.(err.message || 'Unable to delete category.', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-2 border-b border-[#DCE3F5] pb-3">
        <button
          type="button"
          onClick={() => setSection('studio')}
          className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-bold ${
            section === 'studio' ? 'bg-[#20245B] text-white' : 'border border-[#DCE3F5] bg-white text-[#46527F]'
          }`}
        >
          <ShieldCheck size={14} /> Platform Standard Assessments, Questions & Verifications
        </button>
        <button
          type="button"
          onClick={() => setSection('categories')}
          className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-bold ${
            section === 'categories' ? 'bg-[#20245B] text-white' : 'border border-[#DCE3F5] bg-white text-[#46527F]'
          }`}
        >
          <Layers size={14} /> Skill Categories & Catalog ({categories.length})
        </button>
      </div>

      {section === 'studio' ? (
        <SkillProofStudioPage adminMode />
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <form onSubmit={handleSaveCategory} className="lg:col-span-4 rounded-xl border border-[#DCE3F5] bg-white p-5 space-y-3 h-fit">
            <h3 className="text-sm font-bold text-[#20245B]">
              {editingCatId ? 'Edit Skill Category' : 'Add Skill Category'}
            </h3>
            <label className="block text-xs font-semibold text-[#46527F]">
              Category Name *
              <input
                type="text"
                required
                value={catForm.name}
                onChange={(e) => setCatForm((p) => ({ ...p, name: e.target.value }))}
                placeholder="e.g., Cloud & DevOps"
                className="mt-1 w-full rounded-lg border border-[#DCE3F5] px-3 py-2 text-xs"
              />
            </label>
            <label className="block text-xs font-semibold text-[#46527F]">
              Description
              <input
                type="text"
                value={catForm.description}
                onChange={(e) => setCatForm((p) => ({ ...p, description: e.target.value }))}
                className="mt-1 w-full rounded-lg border border-[#DCE3F5] px-3 py-2 text-xs"
              />
            </label>
            <label className="block text-xs font-semibold text-[#46527F]">
              Catalog Skills (comma separated)
              <textarea
                rows={4}
                value={catForm.skillsText}
                onChange={(e) => setCatForm((p) => ({ ...p, skillsText: e.target.value }))}
                placeholder="Docker, Kubernetes, AWS, CI/CD"
                className="mt-1 w-full rounded-lg border border-[#DCE3F5] px-3 py-2 text-xs"
              />
            </label>
            <div className="flex gap-2 pt-1">
              {editingCatId && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingCatId(null);
                    setCatForm({ name: '', description: '', skillsText: '' });
                  }}
                  className="rounded-lg border border-[#DCE3F5] px-3 py-2 text-xs font-semibold text-[#46527F]"
                >
                  Cancel
                </button>
              )}
              <button
                type="submit"
                disabled={savingCat}
                className="flex-1 inline-flex items-center justify-center gap-1 rounded-lg bg-[#3154B8] px-4 py-2 text-xs font-bold text-white"
              >
                <Plus size={14} /> {savingCat ? 'Saving...' : editingCatId ? 'Update Category' : 'Add Category'}
              </button>
            </div>
          </form>

          <div className="lg:col-span-8 space-y-3">
            {categories.map((cat) => (
              <div key={cat._id} className="rounded-xl border border-[#DCE3F5] bg-white p-5 flex items-start justify-between gap-4">
                <div className="space-y-1.5">
                  <h4 className="text-sm font-bold text-[#20245B]">{cat.name}</h4>
                  {cat.description && <p className="text-xs text-[#66739A]">{cat.description}</p>}
                  <p className="text-xs text-[#46527F]">
                    {(cat.skills || []).length ? cat.skills.join(' · ') : 'No preset skills'}
                  </p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setEditingCatId(cat._id);
                      setCatForm({
                        name: cat.name || '',
                        description: cat.description || '',
                        skillsText: (cat.skills || []).join(', '),
                      });
                    }}
                    className="rounded-lg border border-[#DCE3F5] p-1.5 text-[#20245B] hover:bg-[#F5F6FF]"
                  >
                    <Edit3 size={13} />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteCategory(cat._id, cat.name)}
                    className="rounded-lg border border-rose-200 p-1.5 text-rose-700 hover:bg-rose-50"
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

export default ManageSkillProofPage;
