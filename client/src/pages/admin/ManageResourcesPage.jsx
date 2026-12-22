import React, { useEffect, useState } from 'react';
import { Upload, Trash2, Eye, EyeOff } from 'lucide-react';
import { api } from '../../services/api';
import { useAuth } from '../../context/AuthContext';

export const ManageResourcesPage = () => {
  const { showToast } = useAuth();
  const [items, setItems] = useState([]);
  const [file, setFile] = useState(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('aptitude');
  const [customCategory, setCustomCategory] = useState('');
  const [published, setPublished] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const load = async () => {
    try {
      setItems(await api.resources.getManageAll());
      setError('');
    } catch (e) {
      setError(e.message);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const submit = async (e) => {
    e.preventDefault();
    if (!file) return showToast('Select a PDF or DOCX file first.', 'error');
    const resolvedCategory = category === 'other' ? customCategory.trim() : category;
    if (!resolvedCategory) {
      return showToast('Please enter a custom category name.', 'error');
    }

    const form = new FormData();
    form.append('file', file);
    form.append('title', title);
    form.append('description', description);
    form.append('category', resolvedCategory);
    form.append('isPublished', String(published));

    setBusy(true);
    try {
      await api.resources.upload(form);
      setTitle('');
      setDescription('');
      setCustomCategory('');
      setFile(null);
      await load();
      showToast('Resource uploaded.', 'success');
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const toggle = async (r) => {
    try {
      await api.resources.update(r._id, { isPublished: !r.isPublished });
      await load();
    } catch (e) {
      showToast(e.message, 'error');
    }
  };

  const remove = async (r) => {
    if (!window.confirm(`Delete ${r.title}?`)) return;
    try {
      await api.resources.remove(r._id);
      await load();
    } catch (e) {
      showToast(e.message, 'error');
    }
  };

  return (
    <div className="space-y-5">
      <header>
        <h2 className="text-xl font-bold text-[#20245B]">Career Resources Management</h2>
        <p className="text-sm text-slate-500">Upload actual files to Cloudinary and control publication.</p>
      </header>

      <form onSubmit={submit} className="grid gap-3 rounded-2xl border border-[#DCE3F5] bg-white p-5 md:grid-cols-2">
        <input
          required
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Resource title"
          className="rounded-lg border p-3 text-sm"
        />

        <div>
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            aria-label="Resource category"
            className="w-full rounded-lg border bg-white p-3 text-sm"
          >
            <option value="programming">Programming</option>
            <option value="dsa">Data Structures &amp; Algorithms</option>
            <option value="aptitude">Aptitude</option>
            <option value="communication">Communication</option>
            <option value="dbms">Database Management</option>
            <option value="web_development">Web Development</option>
            <option value="artificial_intelligence">Artificial Intelligence</option>
            <option value="data_science">Data Science</option>
            <option value="interview_preparation">Interview Preparation</option>
            <option value="resume_preparation">Resume Preparation</option>
            <option value="technical">Technical Core CS (legacy)</option>
            <option value="resume_templates">Resume Formats (legacy)</option>
            <option value="hr_interview">HR &amp; Behavioral (legacy)</option>
            <option value="other">Other — Write your own</option>
          </select>
          {category === 'other' && (
            <input
              type="text"
              required
              value={customCategory}
              onChange={(e) => setCustomCategory(e.target.value)}
              placeholder="Write custom category (e.g. Cloud Computing, System Design)"
              className="mt-2 w-full rounded-lg border border-[#3154B8]/40 bg-[#F5F6FF] p-2.5 text-sm text-[#252B63]"
            />
          )}
        </div>

        <textarea
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Description"
          rows={3}
          className="rounded-lg border p-3 text-sm md:col-span-2"
        />
        <input
          required
          type="file"
          accept=".pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
          onChange={(e) => setFile(e.target.files?.[0] || null)}
          className="rounded-lg border p-3 text-sm"
        />
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={published} onChange={(e) => setPublished(e.target.checked)} /> Publish
          immediately
        </label>
        <button
          disabled={busy}
          className="flex items-center justify-center gap-2 rounded-lg bg-[#20245B] px-4 py-3 text-sm font-semibold text-white disabled:opacity-50 md:col-span-2"
        >
          <Upload size={16} />
          {busy ? 'Uploading…' : 'Upload Resource'}
        </button>
      </form>

      {error && <p className="text-sm text-rose-600">{error}</p>}

      <div className="space-y-3">
        {items.map((r) => (
          <article
            key={r._id}
            className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#DCE3F5] bg-white p-4"
          >
            <div>
              <h3 className="font-semibold text-[#20245B]">{r.title}</h3>
              <p className="text-xs text-slate-500">
                {r.category} · {r.fileSize} · {r.downloadCount || 0} downloads
              </p>
            </div>
            <div className="flex gap-2">
              <button onClick={() => toggle(r)} className="rounded-lg border px-3 py-2 text-xs">
                {r.isPublished ? (
                  <>
                    <EyeOff size={14} className="mr-1 inline" />
                    Unpublish
                  </>
                ) : (
                  <>
                    <Eye size={14} className="mr-1 inline" />
                    Publish
                  </>
                )}
              </button>
              <button
                onClick={() => remove(r)}
                className="rounded-lg border border-rose-200 px-3 py-2 text-xs text-rose-600"
              >
                <Trash2 size={14} />
              </button>
            </div>
          </article>
        ))}
      </div>
    </div>
  );
};
