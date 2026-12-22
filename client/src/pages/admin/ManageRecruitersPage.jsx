import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext';
import { api } from '../../services/api';
import { Modal } from '../../components/common/Modal';
import { Search, Plus, Mail, Edit2, CheckCircle2, XCircle, Ban, ShieldCheck } from 'lucide-react';

const emptyRecruiter = {
  name: '',
  companyName: '',
  designation: '',
  email: '',
  phone: '',
  industry: '',
  website: '',
  companySize: '',
  location: '',
  city: '',
  state: '',
  address: '',
  linkedinProfile: '',
  aboutCompany: '',
  approveOnCreate: true,
};

const ACCOUNT_STATUS_BADGE = {
  Active: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  'Pending Verification': 'bg-blue-50 text-blue-700 border-blue-200',
  'Pending Approval': 'bg-amber-50 text-amber-800 border-amber-200',
  Inactive: 'bg-slate-100 text-slate-700 border-slate-200',
  Rejected: 'bg-rose-50 text-rose-700 border-rose-200',
  Blocked: 'bg-red-100 text-red-800 border-red-200',
};

export const ManageRecruitersPage = () => {
  const { showToast } = useAuth();
  const [recruiters, setRecruiters] = useState([]);
  const [search, setSearch] = useState('');
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [editingRecruiter, setEditingRecruiter] = useState(null);
  const [form, setForm] = useState(emptyRecruiter);
  const [editForm, setEditForm] = useState(emptyRecruiter);
  const [creating, setCreating] = useState(false);
  const [savingEdit, setSavingEdit] = useState(false);
  const [resendingId, setResendingId] = useState('');
  const [lastInviteResult, setLastInviteResult] = useState(null);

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
      await api.admin.toggleUserStatus(userId);
      showToast('Recruiter status updated.', 'success');
      await loadRecruiters();
    } catch (err) {
      showToast(err.message || 'Status update failed', 'error');
    }
  };

  const handleSetAccountAction = async (userId, payload, successMsg) => {
    try {
      await api.admin.updateRecruiter(userId, payload);
      showToast(successMsg, 'success');
      await loadRecruiters();
    } catch (err) {
      showToast(err.message || 'Update failed', 'error');
    }
  };

  const handleResendInvite = async (userId, email) => {
    setResendingId(userId);
    try {
      const res = await api.admin.resendRecruiterInvite(userId);
      showToast(res?.message || `Invitation resent to ${email}.`, 'success');
      await loadRecruiters();
    } catch (err) {
      showToast(err.message || 'Could not resend invitation email.', 'error');
      await loadRecruiters();
    } finally {
      setResendingId('');
    }
  };

  const handleCreateRecruiter = async (e) => {
    e.preventDefault();
    if (!form.name.trim() || !form.companyName.trim() || !form.designation.trim() || !form.email.trim() || !form.phone.trim()) {
      showToast('Name, company name, designation, official email, and mobile number are required.', 'error');
      return;
    }
    setCreating(true);
    setLastInviteResult(null);
    try {
      const res = await api.admin.createRecruiter({
        name: form.name.trim(),
        companyName: form.companyName.trim(),
        designation: form.designation.trim(),
        email: form.email.trim().toLowerCase(),
        phone: form.phone.trim(),
        industry: form.industry.trim(),
        website: form.website.trim(),
        companySize: form.companySize.trim(),
        location: form.location.trim(),
        city: form.city.trim(),
        state: form.state.trim(),
        address: form.address.trim(),
        linkedinProfile: form.linkedinProfile.trim(),
        aboutCompany: form.aboutCompany.trim(),
        approveOnCreate: Boolean(form.approveOnCreate),
      });
      if (res?.emailSent) {
        showToast('Recruiter created and invitation OTP email sent.', 'success');
        setShowCreateModal(false);
        setForm(emptyRecruiter);
      } else {
        setLastInviteResult({
          emailSent: false,
          message: res?.message || 'Account created, but invitation email could not be sent.',
          isDomainRestriction: Boolean(res?.isDomainRestriction),
        });
        showToast('Recruiter saved, but invitation email failed to send.', 'error');
        setForm(emptyRecruiter);
      }
      await loadRecruiters();
    } catch (err) {
      showToast(err.message || 'Failed to create recruiter account.', 'error');
    } finally {
      setCreating(false);
    }
  };

  const openEditModal = (item) => {
    setEditingRecruiter(item.user.id);
    setEditForm({
      name: item.user.name || '',
      email: item.user.email || '',
      phone: item.user.phone || '',
      companyName: item.profile?.companyName || '',
      designation: item.profile?.designation || '',
      industry: item.profile?.industry || '',
      website: item.profile?.website || '',
      companySize: item.profile?.companySize || '',
      location: item.profile?.location || '',
      city: item.profile?.city || '',
      state: item.profile?.state || '',
      address: item.profile?.address || '',
      linkedinProfile: item.profile?.linkedinProfile || '',
      aboutCompany: item.profile?.aboutCompany || '',
    });
  };

  const handleSaveEdit = async (e) => {
    e.preventDefault();
    if (!editingRecruiter) return;
    setSavingEdit(true);
    try {
      await api.admin.updateRecruiter(editingRecruiter, {
        name: editForm.name.trim(),
        phone: editForm.phone.trim(),
        companyName: editForm.companyName.trim(),
        designation: editForm.designation.trim(),
        industry: editForm.industry.trim(),
        website: editForm.website.trim(),
        companySize: editForm.companySize.trim(),
        location: editForm.location.trim(),
        city: editForm.city.trim(),
        state: editForm.state.trim(),
        address: editForm.address.trim(),
        linkedinProfile: editForm.linkedinProfile.trim(),
        aboutCompany: editForm.aboutCompany.trim(),
      });
      showToast('Recruiter details updated.', 'success');
      setEditingRecruiter(null);
      await loadRecruiters();
    } catch (err) {
      showToast(err.message || 'Failed to update recruiter.', 'error');
    } finally {
      setSavingEdit(false);
    }
  };

  const filtered = recruiters.filter((r) => {
    const q = search.toLowerCase();
    return (
      (r.profile?.companyName || '').toLowerCase().includes(q) ||
      (r.user.name || '').toLowerCase().includes(q) ||
      (r.user.email || '').toLowerCase().includes(q) ||
      (r.user.accountStatus || '').toLowerCase().includes(q)
    );
  });

  const inputClass = 'w-full px-3 py-2 bg-[#F5F6FF] border border-[#DCE3F5] rounded-lg text-xs text-[#252B63]';

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#DCE3F5] pb-4">
        <div>
          <h2 className="text-xl font-bold text-[#20245B]">Recruiter Partner Directory</h2>
          <p className="text-xs text-[#66739A]">
            Only administrators can create recruiter accounts. Invited recruiters verify their email via OTP and set their own password.
          </p>
        </div>
        <button
          onClick={() => { setLastInviteResult(null); setShowCreateModal(true); }}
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
            placeholder="Search by company name, contact name, email, or status..."
            className="w-full pl-9 pr-3 py-2 bg-[#F5F6FF] border border-[#DCE3F5] rounded-xl text-xs text-[#252B63]"
          />
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-[#DCE3F5] shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#F5F6FF] border-b border-[#DCE3F5] text-[#66739A] uppercase font-bold text-[10px] tracking-wider">
              <tr>
                <th className="px-5 py-3.5">Company Partner</th>
                <th className="px-5 py-3.5">Recruiter Contact</th>
                <th className="px-5 py-3.5">Onboarding &amp; Approval</th>
                <th className="px-5 py-3.5">Account Status</th>
                <th className="px-5 py-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#DCE3F5]">
              {filtered.map((item) => {
                const u = item.user;
                const statusClass = ACCOUNT_STATUS_BADGE[u.accountStatus] || ACCOUNT_STATUS_BADGE.Inactive;
                const needsInvite = u.requiresPasswordSetup || !u.isEmailVerified;
                return (
                  <tr key={u.id} className="hover:bg-slate-50/70">
                    <td className="px-5 py-4">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <p className="font-bold text-[#252B63]">{item.profile?.companyName || 'Corporate Recruiter'}</p>
                        {u.isDemoData && <span className="rounded-full bg-amber-100 px-1.5 py-0.5 text-[9px] font-bold text-amber-800">DEMO</span>}
                      </div>
                      <p className="text-[11px] text-[#66739A]">
                        {item.profile?.industry || 'Technology'} · {item.profile?.location || item.profile?.city || 'India'}
                      </p>
                    </td>
                    <td className="px-5 py-4">
                      <p className="font-semibold text-[#252B63]">
                        {u.name} {item.profile?.designation ? <span className="font-normal text-[#66739A]">({item.profile.designation})</span> : null}
                      </p>
                      <p className="text-[11px] text-[#66739A]">{u.email}</p>
                      {u.phone && <p className="text-[11px] text-[#66739A]">{u.phone}</p>}
                    </td>
                    <td className="px-5 py-4 space-y-1">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                          u.verificationStatus === 'Verified'
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : u.verificationStatus === 'Rejected'
                              ? 'bg-rose-50 text-rose-700 border-rose-200'
                              : 'bg-amber-50 text-amber-700 border-amber-200'
                        }`}>
                          {u.verificationStatus === 'Verified' ? 'Approved' : u.verificationStatus}
                        </span>
                        <span className="text-[10px] text-[#66739A]">
                          {u.isEmailVerified ? 'Email verified' : u.invitationStatus === 'failed' ? 'Invite failed' : 'OTP pending'}
                        </span>
                      </div>
                      {u.lastLoginAt && (
                        <p className="text-[10px] text-[#66739A]">
                          Last login: {new Date(u.lastLoginAt).toLocaleDateString()}
                        </p>
                      )}
                    </td>
                    <td className="px-5 py-4">
                      <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${statusClass}`}>
                        {u.accountStatus || (u.isActive ? 'Active' : 'Inactive')}
                      </span>
                    </td>
                    <td className="px-5 py-4">
                      <div className="flex items-center justify-end gap-1.5 flex-wrap">
                        <button
                          type="button"
                          onClick={() => openEditModal(item)}
                          title="Edit recruiter details"
                          className="p-1.5 rounded-lg text-[#3154B8] bg-[#EEF2FF] hover:bg-blue-100"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        {needsInvite && u.accountStatus !== 'Rejected' && u.accountStatus !== 'Blocked' && (
                          <button
                            type="button"
                            disabled={resendingId === u.id}
                            onClick={() => handleResendInvite(u.id, u.email)}
                            title="Resend invitation OTP"
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 disabled:opacity-50"
                          >
                            <Mail className="w-3 h-3" />
                            {resendingId === u.id ? 'Sending…' : 'Resend Invite'}
                          </button>
                        )}
                        {u.verificationStatus !== 'Verified' && (
                          <button
                            type="button"
                            onClick={() => handleSetAccountAction(u.id, { verificationStatus: 'Verified' }, 'Recruiter approved.')}
                            title="Approve recruiter"
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100"
                          >
                            <CheckCircle2 className="w-3 h-3" /> Approve
                          </button>
                        )}
                        {u.verificationStatus !== 'Rejected' && u.accountStatus !== 'Rejected' && (
                          <button
                            type="button"
                            onClick={() => handleSetAccountAction(u.id, { verificationStatus: 'Rejected' }, 'Recruiter rejected.')}
                            title="Reject recruiter"
                            className="p-1.5 rounded-lg text-rose-600 bg-rose-50 hover:bg-rose-100"
                          >
                            <XCircle className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {!needsInvite && u.accountStatus !== 'Rejected' && (
                          <button
                            type="button"
                            onClick={() => handleToggleStatus(u.id)}
                            className={`px-2.5 py-1 rounded-lg font-semibold text-[11px] ${
                              u.isActive
                                ? 'text-amber-700 bg-amber-50 hover:bg-amber-100'
                                : 'text-emerald-700 bg-emerald-50 hover:bg-emerald-100'
                            }`}
                          >
                            {u.isActive ? 'Deactivate' : 'Activate'}
                          </button>
                        )}
                        {u.accountStatus !== 'Blocked' ? (
                          <button
                            type="button"
                            onClick={() => handleSetAccountAction(u.id, { accountStatus: 'Blocked' }, 'Recruiter account blocked.')}
                            title="Block recruiter"
                            className="p-1.5 rounded-lg text-red-700 bg-red-50 hover:bg-red-100"
                          >
                            <Ban className="w-3.5 h-3.5" />
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleSetAccountAction(u.id, { accountStatus: needsInvite ? 'Pending Verification' : 'Active' }, 'Recruiter unblocked.')}
                            title="Unblock recruiter"
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100"
                          >
                            <ShieldCheck className="w-3 h-3" /> Unblock
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
              {!filtered.length && (
                <tr>
                  <td colSpan={5} className="px-6 py-8 text-center text-xs text-[#66739A]">
                    No recruiter accounts found. Click &ldquo;Create Recruiter Account&rdquo; to invite a corporate partner.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create Recruiter Modal (Invite + OTP Setup — no Admin-chosen password) */}
      <Modal
        isOpen={showCreateModal}
        onClose={() => setShowCreateModal(false)}
        title="Create Recruiter Account"
        subtitle="An invitation email with a 6-digit verification OTP will be sent so the recruiter can verify and create their own password."
        maxWidth="lg"
      >
        {lastInviteResult && (
          <div className="mb-4 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs leading-5 text-amber-900">
            <strong>Saved without email delivery:</strong> {lastInviteResult.message}
          </div>
        )}
        <form onSubmit={handleCreateRecruiter} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#252B63] mb-1">Recruiter Full Name *</label>
              <input type="text" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="e.g. Ananya Verma" className={inputClass} />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#252B63] mb-1">Company Name *</label>
              <input type="text" required value={form.companyName} onChange={(e) => setForm({ ...form, companyName: e.target.value })} placeholder="e.g. Infosys Ltd." className={inputClass} />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#252B63] mb-1">Designation *</label>
              <input type="text" required value={form.designation} onChange={(e) => setForm({ ...form, designation: e.target.value })} placeholder="e.g. Talent Acquisition Lead" className={inputClass} />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#252B63] mb-1">Official Email Address *</label>
              <input type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="hr@company.com" className={inputClass} />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#252B63] mb-1">Mobile Number *</label>
              <input type="tel" required value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="+91 98765 43210" className={inputClass} />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#252B63] mb-1">Industry</label>
              <input type="text" value={form.industry} onChange={(e) => setForm({ ...form, industry: e.target.value })} placeholder="e.g. IT Services / FinTech" className={inputClass} />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#252B63] mb-1">Company Website</label>
              <input type="text" value={form.website} onChange={(e) => setForm({ ...form, website: e.target.value })} placeholder="https://company.com" className={inputClass} />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#252B63] mb-1">Company Size</label>
              <input type="text" value={form.companySize} onChange={(e) => setForm({ ...form, companySize: e.target.value })} placeholder="e.g. 500–1000 employees" className={inputClass} />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#252B63] mb-1">Location / City</label>
              <input type="text" value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} placeholder="e.g. Bengaluru" className={inputClass} />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#252B63] mb-1">State</label>
              <input type="text" value={form.state} onChange={(e) => setForm({ ...form, state: e.target.value })} placeholder="e.g. Karnataka" className={inputClass} />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#252B63] mb-1">About Company</label>
            <textarea rows={2} value={form.aboutCompany} onChange={(e) => setForm({ ...form, aboutCompany: e.target.value })} placeholder="Short company overview..." className={inputClass} />
          </div>
          <label className="flex items-start gap-2 rounded-lg border border-[#DCE3F5] bg-[#F5F6FF] p-3 text-xs text-[#252B63]">
            <input
              type="checkbox"
              className="mt-0.5"
              checked={form.approveOnCreate}
              onChange={(e) => setForm({ ...form, approveOnCreate: e.target.checked })}
            />
            <span>Pre-approve this company so the recruiter account activates immediately once they verify their OTP and create a password.</span>
          </label>
          <div className="pt-2 flex justify-end gap-2">
            <button type="button" onClick={() => setShowCreateModal(false)} className="px-4 py-2 rounded-lg border border-[#DCE3F5] text-xs font-semibold">
              Cancel
            </button>
            <button type="submit" disabled={creating} className="px-5 py-2 rounded-lg bg-[#3154B8] text-white text-xs font-semibold disabled:opacity-60">
              {creating ? 'Creating & Sending Invite…' : 'Create Recruiter & Send OTP'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Edit Recruiter Modal */}
      <Modal
        isOpen={Boolean(editingRecruiter)}
        onClose={() => setEditingRecruiter(null)}
        title="Edit Recruiter Details"
        subtitle={editForm.email}
        maxWidth="lg"
      >
        <form onSubmit={handleSaveEdit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#252B63] mb-1">Recruiter Full Name</label>
              <input type="text" required value={editForm.name} onChange={(e) => setEditForm({ ...editForm, name: e.target.value })} className={inputClass} />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#252B63] mb-1">Company Name</label>
              <input type="text" required value={editForm.companyName} onChange={(e) => setEditForm({ ...editForm, companyName: e.target.value })} className={inputClass} />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#252B63] mb-1">Designation</label>
              <input type="text" value={editForm.designation} onChange={(e) => setEditForm({ ...editForm, designation: e.target.value })} className={inputClass} />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#252B63] mb-1">Mobile Number</label>
              <input type="tel" value={editForm.phone} onChange={(e) => setEditForm({ ...editForm, phone: e.target.value })} className={inputClass} />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#252B63] mb-1">Industry</label>
              <input type="text" value={editForm.industry} onChange={(e) => setEditForm({ ...editForm, industry: e.target.value })} className={inputClass} />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#252B63] mb-1">Website</label>
              <input type="text" value={editForm.website} onChange={(e) => setEditForm({ ...editForm, website: e.target.value })} className={inputClass} />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#252B63] mb-1">Company Size</label>
              <input type="text" value={editForm.companySize} onChange={(e) => setEditForm({ ...editForm, companySize: e.target.value })} className={inputClass} />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#252B63] mb-1">Location</label>
              <input type="text" value={editForm.location} onChange={(e) => setEditForm({ ...editForm, location: e.target.value })} className={inputClass} />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#252B63] mb-1">About Company</label>
            <textarea rows={2} value={editForm.aboutCompany} onChange={(e) => setEditForm({ ...editForm, aboutCompany: e.target.value })} className={inputClass} />
          </div>
          <div className="pt-2 flex justify-end gap-2">
            <button type="button" onClick={() => setEditingRecruiter(null)} className="px-4 py-2 rounded-lg border border-[#DCE3F5] text-xs font-semibold">
              Cancel
            </button>
            <button type="submit" disabled={savingEdit} className="px-5 py-2 rounded-lg bg-[#3154B8] text-white text-xs font-semibold disabled:opacity-60">
              {savingEdit ? 'Saving…' : 'Save Changes'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
