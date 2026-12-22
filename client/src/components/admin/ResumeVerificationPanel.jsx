import React, { useCallback, useEffect, useState } from 'react';
import { ShieldCheck, CheckCircle2, AlertTriangle, LoaderCircle, Save } from 'lucide-react';
import { api } from '../../services/api';
import { useAuth } from '../../context/AuthContext';

const FIELDS = [
  { key: 'personalInfo', label: 'Personal Info' },
  { key: 'education', label: 'Education' },
  { key: 'cgpa', label: 'CGPA / %' },
  { key: 'skills', label: 'Skills' },
  { key: 'projects', label: 'Projects' },
  { key: 'internships', label: 'Internships' },
  { key: 'certifications', label: 'Certifications' },
];

export const ResumeVerificationPanel = () => {
  const { showToast } = useAuth();
  const [students, setStudents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState(null);
  const [draftStatus, setDraftStatus] = useState('Pending');
  const [draftChecks, setDraftChecks] = useState({});
  const [draftNotes, setDraftNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.resumeExtras.getVerifications();
      const list = Array.isArray(res.students) ? res.students : [];
      setStudents(list);
      if (list.length > 0 && !selected) {
        selectStudent(list[0]);
      }
    } catch (err) {
      showToast(err.message || 'Unable to load verification records.', 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    load();
  }, [load]);

  const selectStudent = (s) => {
    setSelected(s);
    setDraftStatus(s.verification?.overallStatus || 'Pending');
    setDraftChecks(s.verification?.fieldChecks || {});
    setDraftNotes(s.verification?.reviewerNotes || '');
  };

  const setFieldStatus = (key, status) => {
    setDraftChecks((prev) => ({
      ...prev,
      [key]: { ...(prev[key] || {}), status },
    }));
  };

  const setFieldNote = (key, note) => {
    setDraftChecks((prev) => ({
      ...prev,
      [key]: { ...(prev[key] || {}), note },
    }));
  };

  const save = async () => {
    if (!selected) return;
    setSaving(true);
    try {
      await api.resumeExtras.updateVerification(selected.studentId, {
        overallStatus: draftStatus,
        fieldChecks: draftChecks,
        reviewerNotes: draftNotes,
      });
      showToast(`Verification saved for ${selected.name}.`, 'success');
      await load();
    } catch (err) {
      showToast(err.message || 'Failed to save verification.', 'error');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center rounded-2xl border border-[#DCE3F5] bg-white py-14 text-sm text-[#66739A]">
        <LoaderCircle size={18} className="mr-2 animate-spin" /> Loading student resume verification queue...
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-amber-200 bg-amber-50/70 px-4 py-3 text-xs text-amber-900">
        AI-extracted resume fields are never auto-verified. Review each student record manually against official academic documents before marking it Verified.
      </div>

      <div className="grid gap-4 lg:grid-cols-[0.38fr_0.62fr]">
        <div className="rounded-2xl border border-[#DCE3F5] bg-white p-4">
          <h4 className="text-sm font-bold text-[#20245B]">Students ({students.length})</h4>
          <div className="mt-3 max-h-[520px] space-y-2 overflow-y-auto pr-1">
            {students.length === 0 && (
              <p className="text-xs text-slate-500">No student accounts registered yet.</p>
            )}
            {students.map((s) => {
              const st = s.verification?.overallStatus || 'Pending';
              const isSel = selected?.studentId === s.studentId;
              return (
                <button
                  key={s.studentId}
                  type="button"
                  onClick={() => selectStudent(s)}
                  className={`w-full rounded-xl border p-3 text-left transition ${
                    isSel ? 'border-[#3154B8] bg-[#EEF2FF]' : 'border-[#DCE3F5] bg-[#FBFCFF] hover:bg-[#F4F6FC]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-xs font-bold text-[#20245B]">{s.name}</span>
                    <span className={`text-[10px] font-bold ${
                      st === 'Verified' ? 'text-emerald-700' : st === 'Flagged' ? 'text-rose-700' : 'text-amber-700'
                    }`}>{st}</span>
                  </div>
                  <p className="mt-0.5 truncate text-[11px] text-[#66739A]">
                    {[s.course, s.cgpa ? `CGPA ${s.cgpa}` : '', s.email].filter(Boolean).join(' · ')}
                  </p>
                </button>
              );
            })}
          </div>
        </div>

        <div className="rounded-2xl border border-[#DCE3F5] bg-white p-5">
          {!selected ? (
            <p className="text-sm text-[#66739A]">Select a student from the left to inspect and verify resume fields.</p>
          ) : (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EDF0F7] pb-3">
                <div>
                  <h4 className="flex items-center gap-2 text-base font-bold text-[#20245B]">
                    <ShieldCheck size={17} className="text-[#3154B8]" /> {selected.name}
                  </h4>
                  <p className="text-xs text-[#66739A]">
                    {[selected.email, selected.course, selected.cgpa ? `CGPA ${selected.cgpa}` : 'CGPA not set'].filter(Boolean).join(' · ')}
                  </p>
                </div>
                <select
                  value={draftStatus}
                  onChange={(e) => setDraftStatus(e.target.value)}
                  className="rounded-lg border border-[#DCE3F5] bg-white px-3 py-1.5 text-xs font-bold text-[#20245B]"
                >
                  <option value="Pending">Pending</option>
                  <option value="In Review">In Review</option>
                  <option value="Verified">Verified</option>
                  <option value="Flagged">Flagged</option>
                </select>
              </div>

              <div className="space-y-2.5">
                {FIELDS.map((f) => {
                  const val = draftChecks[f.key] || { status: 'unverified', note: '' };
                  return (
                    <div key={f.key} className="rounded-xl border border-[#DCE3F5] bg-[#FBFCFF] p-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-bold text-[#20245B]">{f.label}</span>
                        <div className="flex items-center gap-1.5">
                          {['unverified', 'verified', 'flagged'].map((st) => (
                            <button
                              key={st}
                              type="button"
                              onClick={() => setFieldStatus(f.key, st)}
                              className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold capitalize ${
                                val.status === st
                                  ? st === 'verified'
                                    ? 'bg-emerald-600 text-white'
                                    : st === 'flagged'
                                      ? 'bg-rose-600 text-white'
                                      : 'bg-[#20245B] text-white'
                                  : 'border border-[#DCE3F5] bg-white text-slate-600'
                              }`}
                            >
                              {st === 'verified' && <CheckCircle2 size={11} />}
                              {st === 'flagged' && <AlertTriangle size={11} />}
                              {st}
                            </button>
                          ))}
                        </div>
                      </div>
                      <input
                        value={val.note || ''}
                        onChange={(e) => setFieldNote(f.key, e.target.value)}
                        placeholder={`Optional reviewer note for ${f.label.toLowerCase()}...`}
                        className="mt-2 w-full rounded-lg border border-[#DCE3F5] bg-white px-2.5 py-1.5 text-xs text-[#20245B]"
                      />
                    </div>
                  );
                })}
              </div>

              <label className="block text-xs font-semibold text-[#20245B]">
                Overall Verification Notes
                <textarea
                  rows={2}
                  value={draftNotes}
                  onChange={(e) => setDraftNotes(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#DCE3F5] p-2.5 text-xs"
                  placeholder="Summary of documents checked or discrepancies found..."
                />
              </label>

              <button
                type="button"
                disabled={saving}
                onClick={save}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#20245B] px-4 py-2 text-xs font-bold text-white hover:bg-[#171b47] disabled:opacity-50"
              >
                {saving ? <LoaderCircle size={13} className="animate-spin" /> : <Save size={13} />}
                Save Verification Review
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
