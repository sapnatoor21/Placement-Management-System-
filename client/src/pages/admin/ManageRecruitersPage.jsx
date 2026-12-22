import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext';
import { api } from '../../services/api';
import { Modal } from '../../components/common/Modal';
import { Search, Plus } from 'lucide-react';

const emptyRecruiter = {
  name: '',
  email: '',
  phone: '',
  companyName: '',
  industry: '',
  location: '',
  password: '',
};

export const ManageRecruitersPage = () => {
  const { showToast } = useAuth();
  const [recruiters, setRecruiters] = useState([]);
  const [search, setSearch] = useState('');
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [form, setForm] = useState(emptyRecruiter);
  const [creating, setCreating] = useState(false);

  const loadRecruiters = async () => {
    try {
      const res = await api.admin.getAllRecruiters();
      setRecruiters(res);
    } catch (err) {
      showToast(err.message || 'Unable to load recruiters.', 'error');
    }
  };

  useEffect(() => {
    loadRecruiters();
  }, []);

  const handleToggleStatus = async (userId) => {
    try {
      const updated = await api.admin.toggleUserStatus(userId);
      setRecruiters((prev) =>
        prev.map((r) => (r.user.id === userId ? { ...r, user: { ...r.user, isActive: updated.isActive } } : r))
      );
      showToast(`Recruiter account is now ${updated.isActive ? 'Active' : 'Deactivated'}`, 'success');
    } catch (err) {
      showToast(err.message || 'Status toggle failed', 'error');
    }
  };

  const handleSetVerification = async (userId, verificationStatus) => {
    try {
      await api.admin.updateRecruiter(userId, { verificationStatus });
      setRecruiters((prev) =>
        prev.map((r) =>
          r.user.id === userId
            ? { ...r, user: { ...r.user, verificationStatus, isCompanyVerified: verificationStatus === 'Verified' } }
            : r
        )
      );
      showToast(`Company marked as ${verificationStatus}.`, 'success');
    } catch (err) {
      showToast(err.message || 'Verification update failed', 'error');
    }
  };

  const handleCreateRecruiter = async (e) => {
    e.preventDefault();
    if (!form.name.trim() || !form.email.trim() || form.password.length < 6) {
      showToast('Name, email, and a password of at least 6 characters are required.', 'error');
      return;
    }
    setCreating(true);
    try {
      await api.admin.createRecruiter({
        ...form,
        name: form.name.trim(),
        email: form.email.trim().toLowerCase(),
        phone: form.phone.trim(),
        companyName: form.companyName.trim(),
        industry: form.industry.trim(),
        location: form.location.trim(),
      });
      showToast('Recruiter account created successfully.', 'success');
      setShowCreateModal(false);
      setForm(emptyRecruiter);
      await loadRecruiters();
    } catch (err) {
      showToast(err.message || 'Failed to create recruiter account.', 'error');
    } finally {
      setCreating(false);
    }
  };

  const filtered = recruiters.filter((r) => {
    const compName = r.profile?.companyName || '';
    const contact = r.user.name || '';
    return (
      compName.toLowerCase().includes(search.toLowerCase()) ||
      contact.toLowerCase().includes(search.toLowerCase()) ||
      r.user.email.toLowerCase().includes(search.toLowerCase())
    );
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#DCE3F5] pb-4">
        <div>
          <h2 className="text-xl font-bold text-[#20245B]">Recruiter Partner Directory</h2>
          <p className="text-xs text-[#66739A]">
            Create corporate partner accounts, review point-of-contact details, and manage drive authorizations.
          </p>
        </div>
        <button
          onClick={() => setShowCreateModal(true)}
          className="px-4 py-2 rounded-xl bg-[#3154B8] text-white text-xs font-semibold flex items-center gap-1.5 shadow-xs cursor-pointer hover:bg-[#4268D5]"
        >
          <Plus className="w-4 h-4" />
          <span>Create Recruiter Account</span>
        </button>
      </div>

      <div className="bg-white rounded-2xl border border-[#DCE3F5] p-4 shadow-xs">
        <div className="relative">
          <Search className="w-4 h-4 text-[#66739A] absolute left-3 top-3" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by corporate partner name, lead HR, or email..."
            className="w-full pl-9 pr-3 py-2 bg-[#F5F6FF] border border-[#DCE3F5] rounded-xl text-xs text-[#252B63]"
          />
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-[#DCE3F5] shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#F5F6FF] border-b border-[#DCE3F5] text-[#66739A] uppercase font-bold text-[10px] tracking-wider">
              <tr>
                <th className="px-6 py-3.5">Company Partner</th>
                <th className="px-6 py-3.5">HR Contact Lead</th>
                <th className="px-6 py-3.5">Industry</th>
                <th className="px-6 py-3.5">Verification</th>
                <th className="px-6 py-3.5">Status</th>
                <th className="px-6 py-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#DCE3F5]">
              {filtered.map((item) => (
                <tr key={item.user.id} className="hover:bg-slate-50/70">
                  <td className="px-6 py-4">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <p className="font-bold text-[#252B63]">{item.profile?.companyName || 'Corporate Recruiter'}</p>
                      {item.user.isDemoData && <span className="rounded-full bg-amber-100 px-1.5 py-0.5 text-[9px] font-bold text-amber-800">DEMO</span>}
                    </div>
                    <p className="text-[11px] text-[#66739A]">{item.profile?.location || 'Pan India'}</p>
                  </td>
                  <td className="px-6 py-4">
                    <p className="font-semibold text-[#252B63]">{item.user.name}</p>
                    <p className="text-[11px] text-[#66739A]">{item.user.email}</p>
                  </td>
                  <td className="px-6 py-4 text-[#252B63]">{item.profile?.industry || 'Technology'}</td>
                  <td className="px-6 py-4">
                    <select
                      value={item.user.verificationStatus || 'Pending'}
                      onChange={(e) => handleSetVerification(item.user.id, e.target.value)}
                      className={`rounded-full px-2.5 py-1 text-[10px] font-bold border ${
                        item.user.verificationStatus === 'Verified'
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          : item.user.verificationStatus === 'Rejected'
                          ? 'bg-rose-50 text-rose-700 border-rose-200'
                          : 'bg-amber-50 text-amber-700 border-amber-200'
                      }`}
                    >
                      <option value="Pending">Pending</option>
                      <option value="Verified">Verified</option>
                      <option value="Rejected">Rejected</option>
                    </select>
                  </td>
                  <td className="px-6 py-4">
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        item.user.isActive
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          : 'bg-rose-50 text-rose-700 border border-rose-200'
                      }`}
                    >
                      {item.user.isActive ? 'Active' : 'Deactivated'}
                    </span>
                  </td>
                  <td className="px-6 py-4 text-right">
                    <button
                      onClick={() => handleToggleStatus(item.user.id)}
                      className={`px-3 py-1.5 rounded-lg font-semibold text-xs ${
                        item.user.isActive
                          ? 'text-rose-600 bg-rose-50 hover:bg-rose-100'
                          : 'text-emerald-700 bg-emerald-50 hover:bg-emerald-100'
                      }`}
                    >
                      {item.user.isActive ? 'Deactivate' : 'Activate'}
                    </button>
                  </td>
                </tr>
              ))}
              {!filtered.length && (
                <tr>
                  <td colSpan={6} className="px-6 py-8 text-center text-xs text-[#66739A]">
                    No recruiter accounts found. Click &ldquo;Create Recruiter Account&rdquo; to add a corporate partner.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <Modal
        isOpen={showCreateModal}
        onClose={() => setShowCreateModal(false)}
        title="Create Recruiter Account"
        subtitle="Provision login credentials for a corporate hiring partner"
        maxWidth="md"
      >
        <form onSubmit={handleCreateRecruiter} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#252B63] mb-1">HR Contact Name *</label>
              <input
                type="text"
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="e.g. Ananya Verma"
                className="w-full px-3 py-2 bg-[#F5F6FF] border border-[#DCE3F5] rounded-lg text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#252B63] mb-1">Company Name</label>
              <input
                type="text"
                value={form.companyName}
                onChange={(e) => setForm({ ...form, companyName: e.target.value })}
                placeholder="e.g. Infosys Ltd."
                className="w-full px-3 py-2 bg-[#F5F6FF] border border-[#DCE3F5] rounded-lg text-xs"
              />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#252B63] mb-1">Work Email *</label>
              <input
                type="email"
                required
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                placeholder="hr@company.com"
                className="w-full px-3 py-2 bg-[#F5F6FF] border border-[#DCE3F5] rounded-lg text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#252B63] mb-1">Phone</label>
              <input
                type="tel"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                placeholder="+91 98765 43210"
                className="w-full px-3 py-2 bg-[#F5F6FF] border border-[#DCE3F5] rounded-lg text-xs"
              />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#252B63] mb-1">Industry</label>
              <input
                type="text"
                value={form.industry}
                onChange={(e) => setForm({ ...form, industry: e.target.value })}
                placeholder="e.g. Software / IT Services"
                className="w-full px-3 py-2 bg-[#F5F6FF] border border-[#DCE3F5] rounded-lg text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#252B63] mb-1">Location</label>
              <input
                type="text"
                value={form.location}
                onChange={(e) => setForm({ ...form, location: e.target.value })}
                placeholder="e.g. Bengaluru / Chandigarh"
                className="w-full px-3 py-2 bg-[#F5F6FF] border border-[#DCE3F5] rounded-lg text-xs"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#252B63] mb-1">Password (min 6 characters) *</label>
            <input
              type="password"
              required
              minLength={6}
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
              placeholder="Set initial password"
              className="w-full px-3 py-2 bg-[#F5F6FF] border border-[#DCE3F5] rounded-lg text-xs"
            />
          </div>
          <div className="pt-2 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowCreateModal(false)}
              className="px-4 py-2 rounded-lg border border-[#DCE3F5] text-xs font-semibold"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={creating}
              className="px-5 py-2 rounded-lg bg-[#3154B8] text-white text-xs font-semibold disabled:opacity-60"
            >
              {creating ? 'Creating…' : 'Create Recruiter'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
