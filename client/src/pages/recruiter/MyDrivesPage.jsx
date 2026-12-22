import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext';
import { api } from '../../services/api';
import { StatusBadge } from '../../components/common/Badge';
import { Modal } from '../../components/common/Modal';
import { Briefcase, Plus, Users, Pencil, Trash2, Save } from 'lucide-react';

const inputCls = 'w-full px-3 py-2 bg-[#F5F6FF] border border-[#DCE3F5] rounded-xl text-xs text-[#252B63] outline-none focus:border-[#3154B8]';
const labelCls = 'block text-xs font-semibold text-[#252B63] mb-1';

export const MyDrivesPage = ({ onSelectTab }) => {
  const { user, showToast } = useAuth();
  const [drives, setDrives] = useState([]);
  const [loading, setLoading] = useState(true);
  const [editingDrive, setEditingDrive] = useState(null);
  const [saving, setSaving] = useState(false);

  const load = async () => {
    if (!user) return;
    setLoading(true);
    try {
      const res = await api.recruiter.getMyDrives(user.id);
      setDrives(res);
    } catch (err) {
      showToast(err.message || 'Unable to load drives', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [user]);

  const handleSetStatus = async (driveId, newStatus) => {
    try {
      await api.recruiter.updateDrive(driveId, { status: newStatus });
      setDrives((prev) => prev.map((d) => (d.id === driveId ? { ...d, status: newStatus } : d)));
      showToast(`Job status updated to ${newStatus.toUpperCase()}`, 'success');
    } catch (err) {
      showToast(err.message || 'Status update failed', 'error');
    }
  };

  const handleDelete = async (drive) => {
    if (!window.confirm(`Delete "${drive.jobTitle}"? This will remove the job listing permanently.`)) return;
    try {
      await api.recruiter.deleteDrive(drive.id);
      setDrives((prev) => prev.filter((d) => d.id !== drive.id));
      showToast('Job listing deleted.', 'success');
    } catch (err) {
      showToast(err.message || 'Failed to delete job listing', 'error');
    }
  };

  const handleSaveEdit = async (e) => {
    e.preventDefault();
    if (!editingDrive) return;
    setSaving(true);
    try {
      await api.recruiter.updateDrive(editingDrive.id, {
        jobRole: editingDrive.jobTitle,
        location: editingDrive.location,
        workMode: editingDrive.workMode,
        package: editingDrive.ctcSalary,
        stipend: editingDrive.stipend,
        vacancies: Number(editingDrive.vacancies) || 1,
        qualification: editingDrive.qualification,
        responsibilities: editingDrive.responsibilities,
        description: editingDrive.description,
        requiredExperience: editingDrive.requiredExperience,
        status: editingDrive.status,
      });
      await load();
      setEditingDrive(null);
      showToast('Job listing updated successfully.', 'success');
    } catch (err) {
      showToast(err.message || 'Failed to update job', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#DCE3F5]">
        <div>
          <h2 className="text-xl font-bold text-[#20245B]">My Job Postings &amp; Placement Drives</h2>
          <p className="text-xs text-[#66739A]">
            Create, edit, save as draft, publish, close, reopen, or delete your recruitment listings.
          </p>
        </div>
        <button
          onClick={() => onSelectTab('create-drive')}
          className="px-4 py-2 rounded-xl bg-[#3154B8] hover:bg-[#4268D5] text-white text-xs font-semibold flex items-center gap-1.5 shadow-2xs"
        >
          <Plus className="w-4 h-4" />
          <span>Create New Drive</span>
        </button>
      </div>

      {loading ? (
        <div className="py-12 text-center text-xs text-[#66739A]">Loading drives...</div>
      ) : drives.length === 0 ? (
        <div className="bg-white rounded-2xl border border-[#DCE3F5] p-12 text-center space-y-3">
          <Briefcase className="w-10 h-10 text-slate-300 mx-auto" />
          <h3 className="font-bold text-base text-[#20245B]">No Drives Created Yet</h3>
          <p className="text-xs text-[#66739A] max-w-sm mx-auto">
            Get started by posting your first placement drive or saving a draft.
          </p>
          <button
            onClick={() => onSelectTab('create-drive')}
            className="px-4 py-2 rounded-xl bg-[#3154B8] text-white text-xs font-semibold"
          >
            Create First Drive
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {drives.map((drive) => {
            const st = String(drive.status || '').toLowerCase();
            return (
              <div
                key={drive.id}
                className="bg-white rounded-2xl border border-[#DCE3F5] p-6 shadow-xs space-y-4 hover:border-[#3154B8]/40 transition-all flex flex-col justify-between"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <h3 className="font-bold text-base text-[#20245B] leading-snug">{drive.jobTitle}</h3>
                        {drive.isDemoData && (
                          <span className="rounded-full bg-amber-100 border border-amber-300 px-2 py-0.5 text-[9px] font-bold text-amber-800">
                            DEMO / SAMPLE
                          </span>
                        )}
                      </div>
                      <p className="text-xs font-semibold text-[#3154B8] mt-0.5">
                        {drive.companyName} • {drive.location} {drive.workMode ? `(${drive.workMode})` : ''}
                      </p>
                    </div>
                    <div className="flex flex-col items-end gap-1 shrink-0">
                      <StatusBadge status={st} />
                      {drive.approvalStatus && (
                        <span className={`rounded-full px-2 py-0.5 text-[9px] font-bold ${
                          drive.approvalStatus === 'Approved' ? 'bg-emerald-50 text-emerald-700'
                          : drive.approvalStatus === 'Rejected' ? 'bg-rose-50 text-rose-700'
                          : 'bg-amber-50 text-amber-700'
                        }`}>
                          Admin: {drive.approvalStatus}
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="p-3 bg-[#F5F6FF] rounded-xl border border-[#DCE3F5] grid grid-cols-3 gap-2 text-xs">
                    <div>
                      <span className="text-[#66739A] block text-[10px] uppercase font-bold">CTC / Stipend</span>
                      <span className="font-bold text-[#20245B]">{drive.ctcSalary}</span>
                    </div>
                    <div>
                      <span className="text-[#66739A] block text-[10px] uppercase font-bold">Openings</span>
                      <span className="font-bold text-[#20245B]">{drive.vacancies || 1}</span>
                    </div>
                    <div>
                      <span className="text-[#66739A] block text-[10px] uppercase font-bold">Applicants</span>
                      <span className="font-bold text-[#3154B8]">{drive.applicantsCount} Students</span>
                    </div>
                  </div>
                  <p className="text-xs text-[#66739A] line-clamp-2 leading-relaxed">{drive.description}</p>
                </div>

                <div className="pt-4 border-t border-[#DCE3F5] flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
                    <button
                      type="button"
                      onClick={() => setEditingDrive({ ...drive })}
                      className="text-[#3154B8] hover:underline flex items-center gap-1"
                    >
                      <Pencil className="w-3.5 h-3.5" /> Edit
                    </button>
                    {st === 'draft' && (
                      <button type="button" onClick={() => handleSetStatus(drive.id, 'open')} className="text-emerald-700 hover:underline">
                        Publish
                      </button>
                    )}
                    {st === 'open' && (
                      <button type="button" onClick={() => handleSetStatus(drive.id, 'closed')} className="text-amber-700 hover:underline">
                        Close
                      </button>
                    )}
                    {st === 'closed' && (
                      <button type="button" onClick={() => handleSetStatus(drive.id, 'open')} className="text-emerald-700 hover:underline">
                        Reopen
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleDelete(drive)}
                      className="text-rose-600 hover:underline flex items-center gap-1"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> Delete
                    </button>
                  </div>
                  <button
                    onClick={() => onSelectTab('applicants')}
                    className="px-3.5 py-1.5 rounded-lg bg-[#20245B] hover:bg-[#252B63] text-white text-xs font-semibold flex items-center gap-1.5"
                  >
                    <Users className="w-3.5 h-3.5" />
                    <span>Applicants ({drive.applicantsCount})</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <Modal
        isOpen={!!editingDrive}
        onClose={() => setEditingDrive(null)}
        title="Edit Job Posting"
        subtitle={editingDrive?.companyName || ''}
        maxWidth="lg"
      >
        {editingDrive && (
          <form onSubmit={handleSaveEdit} className="space-y-3">
            <div className="grid sm:grid-cols-2 gap-3">
              <div><label className={labelCls}>Job Title *</label><input required value={editingDrive.jobTitle || ''} onChange={(e) => setEditingDrive({ ...editingDrive, jobTitle: e.target.value })} className={inputCls} /></div>
              <div><label className={labelCls}>Location</label><input value={editingDrive.location || ''} onChange={(e) => setEditingDrive({ ...editingDrive, location: e.target.value })} className={inputCls} /></div>
              <div><label className={labelCls}>Package / CTC</label><input value={editingDrive.ctcSalary || ''} onChange={(e) => setEditingDrive({ ...editingDrive, ctcSalary: e.target.value })} className={inputCls} /></div>
              <div>
                <label className={labelCls}>Work Mode</label>
                <select value={editingDrive.workMode || 'On-site'} onChange={(e) => setEditingDrive({ ...editingDrive, workMode: e.target.value })} className={inputCls}>
                  <option value="On-site">On-site</option>
                  <option value="Hybrid">Hybrid</option>
                  <option value="Remote">Remote</option>
                </select>
              </div>
              <div><label className={labelCls}>Openings / Vacancies</label><input type="number" min="1" value={editingDrive.vacancies || 1} onChange={(e) => setEditingDrive({ ...editingDrive, vacancies: e.target.value })} className={inputCls} /></div>
              <div>
                <label className={labelCls}>Status</label>
                <select value={String(editingDrive.status || 'open').toLowerCase()} onChange={(e) => setEditingDrive({ ...editingDrive, status: e.target.value })} className={inputCls}>
                  <option value="draft">Draft</option>
                  <option value="open">Open</option>
                  <option value="closed">Closed</option>
                </select>
              </div>
              <div className="sm:col-span-2"><label className={labelCls}>Qualification</label><input value={editingDrive.qualification || ''} onChange={(e) => setEditingDrive({ ...editingDrive, qualification: e.target.value })} className={inputCls} /></div>
              <div className="sm:col-span-2"><label className={labelCls}>Responsibilities</label><textarea rows={2} value={editingDrive.responsibilities || ''} onChange={(e) => setEditingDrive({ ...editingDrive, responsibilities: e.target.value })} className={inputCls} /></div>
              <div className="sm:col-span-2"><label className={labelCls}>Description</label><textarea rows={3} value={editingDrive.description || ''} onChange={(e) => setEditingDrive({ ...editingDrive, description: e.target.value })} className={inputCls} /></div>
            </div>
            <div className="flex justify-end gap-2 pt-3 border-t border-[#DCE3F5]">
              <button type="button" onClick={() => setEditingDrive(null)} className="px-4 py-2 rounded-xl border border-[#DCE3F5] text-xs font-semibold">Cancel</button>
              <button type="submit" disabled={saving} className="px-5 py-2 rounded-xl bg-[#3154B8] text-white text-xs font-semibold flex items-center gap-1.5">
                <Save className="w-3.5 h-3.5" /> {saving ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
};
