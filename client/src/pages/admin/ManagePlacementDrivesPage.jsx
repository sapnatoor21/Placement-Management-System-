import React, { useEffect, useState } from 'react';
import { Plus, RefreshCw, Power } from 'lucide-react';
import { api } from '../../services/api';
import { useAuth } from '../../context/AuthContext';

const INDUSTRY_OPTIONS = [
  'IT & Software',
  'Banking & Finance',
  'Consulting',
  'E-Commerce',
  'EdTech',
  'Healthcare',
  'Manufacturing',
  'Core Engineering',
];

const empty = {
  companyName: '',
  jobRole: '',
  industry: 'IT & Software',
  description: '',
  location: 'Jalandhar',
  jobType: 'Full-time',
  package: '',
  eligibleCourses: '',
  eligibleDepartments: '',
  graduationYear: '',
  academicYear: '',
  minCGPA: '0',
  maxBacklogs: '0',
  skills: '',
  applicationDeadline: '',
  driveDate: '',
};

export const ManagePlacementDrivesPage = () => {
  const { showToast } = useAuth();
  const [drives, setDrives] = useState([]);
  const [form, setForm] = useState(empty);
  const [customJobType, setCustomJobType] = useState('');
  const [customIndustry, setCustomIndustry] = useState('');
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const rows = await api.admin.getDrives();
      setDrives(Array.isArray(rows) ? rows : []);
    } catch (e) {
      setError(e.message || 'Unable to load placement drives.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const change = (e) => setForm((previous) => ({ ...previous, [e.target.name]: e.target.value }));

  const create = async (e) => {
    e.preventDefault();
    const resolvedJobType = form.jobType === 'other' ? customJobType.trim() : form.jobType;
    const resolvedIndustry = form.industry === 'other' ? customIndustry.trim() : form.industry;

    if (!resolvedJobType) {
      showToast('Please enter a custom opportunity / job type.', 'error');
      return;
    }
    if (!resolvedIndustry) {
      showToast('Please enter a custom industry name.', 'error');
      return;
    }

    setBusy(true);
    try {
      await api.admin.createDrive({
        ...form,
        jobType: resolvedJobType,
        opportunityType: resolvedJobType,
        industry: resolvedIndustry,
        eligibleCourses: form.eligibleCourses
          .split(',')
          .map((x) => x.trim())
          .filter(Boolean),
        eligibleDepartments: form.eligibleDepartments
          .split(',')
          .map((x) => x.trim())
          .filter(Boolean),
        graduationYear: form.graduationYear ? Number(form.graduationYear) : null,
        academicYear: form.academicYear.trim(),
        skills: form.skills
          .split(',')
          .map((x) => x.trim())
          .filter(Boolean),
        minCGPA: Number(form.minCGPA),
        maxBacklogs: Number(form.maxBacklogs),
        applicationDeadline: form.applicationDeadline || null,
        driveDate: form.driveDate || null,
      });
      setForm(empty);
      setCustomJobType('');
      setCustomIndustry('');
      await load();
      showToast('Placement drive created.', 'success');
    } catch (e) {
      showToast(e.message || 'Unable to create drive.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const toggle = async (drive) => {
    try {
      await api.admin.updateDrive(drive._id || drive.id, {
        status: drive.status === 'Open' ? 'Closed' : 'Open',
        isActive: drive.status !== 'Open',
      });
      await load();
      showToast('Drive status updated.', 'success');
    } catch (e) {
      showToast(e.message, 'error');
    }
  };

  const setApproval = async (drive, approvalStatus) => {
    try {
      await api.admin.updateDriveApproval(drive._id || drive.id, approvalStatus);
      await load();
      showToast(`Drive marked ${approvalStatus}.`, 'success');
    } catch (e) {
      showToast(e.message || 'Approval update failed', 'error');
    }
  };

  const removeDrive = async (drive) => {
    if (!window.confirm(`Delete "${drive.companyName} — ${drive.jobRole || drive.jobTitle}" permanently?`)) return;
    try {
      await api.admin.deleteDrive(drive._id || drive.id);
      await load();
      showToast('Placement drive deleted.', 'success');
    } catch (e) {
      showToast(e.message || 'Failed to delete drive', 'error');
    }
  };

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-xl font-bold text-[#20245B]">Institutional Placement Drives</h2>
          <p className="text-sm text-slate-500">
            Create, review and close campus recruitment opportunities.
          </p>
        </div>
        <button
          onClick={load}
          className="flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-semibold"
        >
          <RefreshCw size={14} /> Refresh
        </button>
      </header>

      <form onSubmit={create} className="grid gap-3 rounded-2xl border border-[#DCE3F5] bg-white p-5 md:grid-cols-2">
        <h3 className="font-bold text-[#20245B] md:col-span-2">Create a new placement drive</h3>
        <label className="text-xs font-semibold text-slate-600">
          Company name
          <input
            required
            name="companyName"
            value={form.companyName}
            onChange={change}
            className="mt-1 w-full rounded-lg border p-2.5 text-sm font-normal"
          />
        </label>
        <label className="text-xs font-semibold text-slate-600">
          Job role
          <input
            required
            name="jobRole"
            value={form.jobRole}
            onChange={change}
            className="mt-1 w-full rounded-lg border p-2.5 text-sm font-normal"
          />
        </label>

        <div>
          <label className="block text-xs font-semibold text-slate-600">
            Opportunity Type
            <select
              name="jobType"
              value={form.jobType}
              onChange={change}
              className="mt-1 w-full rounded-lg border bg-white p-2.5 text-sm font-normal"
            >
              <option value="Full-time">Full-time Job</option>
              <option value="Internship">Internship</option>
              <option value="Part-time">Part-time Job</option>
              <option value="Contract">Contract</option>
              <option value="All">All</option>
              <option value="other">Other — Write your own</option>
            </select>
          </label>
          {form.jobType === 'other' && (
            <input
              type="text"
              required
              value={customJobType}
              onChange={(e) => setCustomJobType(e.target.value)}
              placeholder="Write custom job / opportunity type (e.g. Apprenticeship)"
              className="mt-2 w-full rounded-lg border border-[#3154B8]/40 bg-[#F5F6FF] p-2.5 text-sm font-normal text-[#252B63]"
            />
          )}
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-600">
            Industry
            <select
              name="industry"
              value={form.industry}
              onChange={change}
              className="mt-1 w-full rounded-lg border bg-white p-2.5 text-sm font-normal"
            >
              {INDUSTRY_OPTIONS.map((ind) => (
                <option key={ind} value={ind}>
                  {ind}
                </option>
              ))}
              <option value="other">Other — Write your own</option>
            </select>
          </label>
          {form.industry === 'other' && (
            <input
              type="text"
              required
              value={customIndustry}
              onChange={(e) => setCustomIndustry(e.target.value)}
              placeholder="Write custom industry (e.g. FinTech, Media & Design)"
              className="mt-2 w-full rounded-lg border border-[#3154B8]/40 bg-[#F5F6FF] p-2.5 text-sm font-normal text-[#252B63]"
            />
          )}
        </div>

        <label className="text-xs font-semibold text-slate-600">
          Location
          <input
            name="location"
            value={form.location}
            onChange={change}
            className="mt-1 w-full rounded-lg border p-2.5 text-sm font-normal"
          />
        </label>
        <label className="text-xs font-semibold text-slate-600">
          Package / CTC
          <input
            name="package"
            value={form.package}
            onChange={change}
            placeholder="e.g. ₹18,000/month or 3.5 LPA"
            className="mt-1 w-full rounded-lg border p-2.5 text-sm font-normal"
          />
        </label>
        <label className="text-xs font-semibold text-slate-600">
          Eligible courses (comma separated)
          <input
            name="eligibleCourses"
            value={form.eligibleCourses}
            onChange={change}
            placeholder="BCA, MCA, B.Sc IT"
            className="mt-1 w-full rounded-lg border p-2.5 text-sm font-normal"
          />
        </label>
        <label className="text-xs font-semibold text-slate-600">
          Eligible departments (comma separated)
          <input
            name="eligibleDepartments"
            value={form.eligibleDepartments}
            onChange={change}
            placeholder="Computer Science, IT, Commerce"
            className="mt-1 w-full rounded-lg border p-2.5 text-sm font-normal"
          />
        </label>
        <label className="text-xs font-semibold text-slate-600">
          Target Graduation Year (optional)
          <input
            type="number"
            min="2020"
            max="2035"
            name="graduationYear"
            value={form.graduationYear}
            onChange={change}
            placeholder="e.g. 2026"
            className="mt-1 w-full rounded-lg border p-2.5 text-sm font-normal"
          />
        </label>
        <label className="text-xs font-semibold text-slate-600">
          Academic Year (optional)
          <input
            name="academicYear"
            value={form.academicYear}
            onChange={change}
            placeholder="e.g. 2025-26"
            className="mt-1 w-full rounded-lg border p-2.5 text-sm font-normal"
          />
        </label>
        <label className="text-xs font-semibold text-slate-600 md:col-span-2">
          Required skills (comma separated)
          <input
            name="skills"
            value={form.skills}
            onChange={change}
            placeholder="Python, SQL, Communication"
            className="mt-1 w-full rounded-lg border p-2.5 text-sm font-normal"
          />
        </label>
        <label className="text-xs font-semibold text-slate-600">
          Minimum CGPA
          <input
            type="number"
            min="0"
            max="10"
            step="0.01"
            name="minCGPA"
            value={form.minCGPA}
            onChange={change}
            className="mt-1 w-full rounded-lg border p-2.5 text-sm font-normal"
          />
        </label>
        <label className="text-xs font-semibold text-slate-600">
          Maximum backlogs
          <input
            type="number"
            min="0"
            name="maxBacklogs"
            value={form.maxBacklogs}
            onChange={change}
            className="mt-1 w-full rounded-lg border p-2.5 text-sm font-normal"
          />
        </label>
        <label className="text-xs font-semibold text-slate-600">
          Application deadline
          <input
            type="date"
            name="applicationDeadline"
            value={form.applicationDeadline}
            onChange={change}
            className="mt-1 w-full rounded-lg border p-2.5 text-sm"
          />
        </label>
        <label className="text-xs font-semibold text-slate-600">
          Drive date
          <input
            type="date"
            name="driveDate"
            value={form.driveDate}
            onChange={change}
            className="mt-1 w-full rounded-lg border p-2.5 text-sm"
          />
        </label>
        <textarea
          name="description"
          value={form.description}
          onChange={change}
          placeholder="Job description and selection process"
          rows={3}
          className="rounded-lg border p-3 text-sm md:col-span-2"
        />
        <button
          disabled={busy}
          className="flex items-center justify-center gap-2 rounded-lg bg-[#20245B] p-3 text-sm font-semibold text-white disabled:opacity-50 md:col-span-2"
        >
          <Plus size={16} />
          {busy ? 'Creating…' : 'Create Drive'}
        </button>
      </form>

      {error && (
        <p className="rounded-lg bg-rose-50 p-3 text-sm text-rose-700">
          {error}
          <button onClick={load} className="ml-2 underline">
            Retry
          </button>
        </p>
      )}

      <div className="space-y-3">
        {drives.map((d) => (
          <article
            key={d._id || d.id}
            className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#DCE3F5] bg-white p-4"
          >
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="font-semibold text-[#20245B]">
                  {d.companyName} — {d.jobRole || d.jobTitle}
                </h3>
                {d.isDemoData && (
                  <span className="rounded-full bg-amber-100 border border-amber-300 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                    DEMO / SAMPLE
                  </span>
                )}
                <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                  d.approvalStatus === 'Rejected' ? 'bg-rose-100 text-rose-700'
                  : d.approvalStatus === 'Pending' ? 'bg-amber-100 text-amber-700'
                  : 'bg-emerald-100 text-emerald-700'
                }`}>
                  {d.approvalStatus || 'Approved'}
                </span>
              </div>
              <p className="text-xs text-slate-500">
                {d.opportunityType || d.jobType || 'Not specified'}
                {d.industry ? ` · ${d.industry}` : ''} · {d.package || 'Package not specified'} ·{' '}
                {d.location || 'Location not specified'} ·{' '}
                {d.eligibleCourses?.join(', ') || 'No course filter'}
                {d.eligibleDepartments?.length ? ` · Dept: ${d.eligibleDepartments.join(', ')}` : ''}
                {d.graduationYear ? ` · Batch ${d.graduationYear}` : ''}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Status: {d.status} · Deadline:{' '}
                {d.applicationDeadline ? new Date(d.applicationDeadline).toLocaleDateString() : 'Not specified'}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {d.approvalStatus !== 'Approved' && (
                <button
                  onClick={() => setApproval(d, 'Approved')}
                  className="rounded-lg bg-emerald-600 text-white px-3 py-2 text-xs font-semibold"
                >
                  Approve
                </button>
              )}
              {d.approvalStatus !== 'Rejected' && (
                <button
                  onClick={() => setApproval(d, 'Rejected')}
                  className="rounded-lg bg-amber-50 border border-amber-200 text-amber-800 px-3 py-2 text-xs font-semibold"
                >
                  Reject
                </button>
              )}
              <button
                onClick={() => toggle(d)}
                className="flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-semibold"
              >
                <Power size={14} />
                {d.status === 'Open' ? 'Close' : 'Reopen'}
              </button>
              <button
                onClick={() => removeDrive(d)}
                className="rounded-lg bg-rose-50 text-rose-700 border border-rose-200 px-3 py-2 text-xs font-semibold"
              >
                Delete
              </button>
            </div>
          </article>
        ))}
        {loading && (
          <p className="rounded-xl border border-[#DCE3F5] bg-white p-6 text-center text-sm text-slate-500">
            Loading placement drives…
          </p>
        )}
        {!loading && !error && !drives.length && (
          <p className="rounded-xl border border-dashed p-8 text-center text-sm text-slate-500">
            No placement drives have been created yet.
          </p>
        )}
      </div>
    </div>
  );
};
