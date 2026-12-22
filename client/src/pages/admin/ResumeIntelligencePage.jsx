import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  BarChart3,
  BriefcaseBusiness,
  Building2,
  CheckCircle2,
  Download,
  Eye,
  FileArchive,
  FileSpreadsheet,
  Filter,
  GitCompare,
  Layers,
  LoaderCircle,
  RefreshCw,
  Send,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  UserCheck,
  Users,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { api } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { Modal } from '../../components/common/Modal';
import { ResumeVerificationPanel } from '../../components/admin/ResumeVerificationPanel';

const SUB_TABS = [
  { id: 'overview', label: 'Overview', Icon: Layers },
  { id: 'bulk-upload', label: 'Bulk Resume Upload', Icon: FileArchive },
  { id: 'jd-screening', label: 'JD-Based Screening', Icon: Sparkles },
  { id: 'rankings', label: 'Candidate Rankings & Filters', Icon: Filter },
  { id: 'shortlisted', label: 'Shortlisted Candidates', Icon: UserCheck },
  { id: 'verification', label: 'Field Verification', Icon: ShieldCheck },
  { id: 'analytics', label: 'Batch Analytics', Icon: BarChart3 },
  { id: 'drives-jd', label: 'Drive & JD Management', Icon: BriefcaseBusiness },
];

const CHART_COLORS = ['#20245B', '#3154B8', '#0EA5E9', '#16A34A', '#D97706'];

const DEFAULT_FILTERS = {
  search: '',
  minAts: '',
  maxAts: '',
  minJd: '',
  minCgpa: '',
  minCompletion: '',
  skills: '',
  skillLogic: 'AND',
  softSkills: '',
  department: '',
  course: '',
  graduationYear: '',
  eligibility: 'All',
  shortlistStatus: 'All',
  company: '',
  jobRole: '',
  driveId: '',
  batchId: '',
};

const statusBadgeClass = (status) => {
  if (status === 'Shortlisted' || status === 'Eligible') {
    return 'border-emerald-200 bg-emerald-50 text-emerald-800';
  }
  if (status === 'Ineligible' || status === 'Removed') {
    return 'border-rose-200 bg-rose-50 text-rose-800';
  }
  if (status === 'Hold' || status === 'Pending Verification' || status === 'Unverified Resume') {
    return 'border-amber-200 bg-amber-50 text-amber-800';
  }
  return 'border-[#DCE3F5] bg-[#F8FAFF] text-[#20245B]';
};

export const ResumeIntelligencePage = () => {
  const { showToast, navigate } = useAuth();
  const [subTab, setSubTab] = useState('overview');

  // Overview & drives & batches
  const [overview, setOverview] = useState(null);
  const [drives, setDrives] = useState([]);
  const [batches, setBatches] = useState([]);
  const [loadingInit, setLoadingInit] = useState(true);

  // Bulk ZIP upload
  const [zipFile, setZipFile] = useState(null);
  const [uploadDriveId, setUploadDriveId] = useState('');
  const [uploadCompany, setUploadCompany] = useState('');
  const [uploadRole, setUploadRole] = useState('');
  const [busyBulkUpload, setBusyBulkUpload] = useState(false);
  const [latestBatchReport, setLatestBatchReport] = useState(null);

  // JD Screening
  const [screenDriveId, setScreenDriveId] = useState('');
  const [screenBatchId, setScreenBatchId] = useState('');
  const [screenCompany, setScreenCompany] = useState('');
  const [screenRole, setScreenRole] = useState('');
  const [screenSkills, setScreenSkills] = useState('');
  const [screenJd, setScreenJd] = useState('');
  const [screenLimit, setScreenLimit] = useState(20);
  const [busyScreening, setBusyScreening] = useState(false);
  const [screenError, setScreenError] = useState('');
  const [lastScreenedCount, setLastScreenedCount] = useState(0);

  // Rankings & Filters
  const [filters, setFilters] = useState(DEFAULT_FILTERS);
  const [results, setResults] = useState([]);
  const [loadingResults, setLoadingResults] = useState(false);
  const [selectedIds, setSelectedIds] = useState([]);

  // Shortlist controls
  const [bulkStatus, setBulkStatus] = useState('Shortlisted');
  const [bulkCompany, setBulkCompany] = useState('');
  const [bulkNotes, setBulkNotes] = useState('');
  const [busyBulkShortlist, setBusyBulkShortlist] = useState(false);
  const [busyExport, setBusyExport] = useState('');

  // Candidate Detail & Compare modals
  const [detailCandidate, setDetailCandidate] = useState(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [detailStatus, setDetailStatus] = useState('Pending');
  const [detailNotes, setDetailNotes] = useState('');
  const [detailCompany, setDetailCompany] = useState('');
  const [busySaveDetail, setBusySaveDetail] = useState(false);
  const [notifyMsg, setNotifyMsg] = useState('');
  const [busyNotify, setBusyNotify] = useState(false);
  const [compareOpen, setCompareOpen] = useState(false);

  // Batch Analytics
  const [analyticsFilters, setAnalyticsFilters] = useState({
    department: '',
    course: '',
    graduationYear: '',
    academicYear: '',
    driveId: '',
  });
  const [analytics, setAnalytics] = useState(null);
  const [loadingAnalytics, setLoadingAnalytics] = useState(false);

  const loadCoreData = useCallback(async () => {
    setLoadingInit(true);
    try {
      const [ovRes, batchList] = await Promise.all([
        api.tpoScreening.getOverview(),
        api.tpoScreening.getBatches().catch(() => []),
      ]);
      setOverview(ovRes.overview || null);
      setDrives(Array.isArray(ovRes.drives) ? ovRes.drives : []);
      setBatches(Array.isArray(batchList) ? batchList : []);
    } catch (err) {
      showToast(err.message || 'Unable to load TPO Resume Intelligence overview.', 'error');
    } finally {
      setLoadingInit(false);
    }
  }, [showToast]);

  const loadResults = useCallback(
    async (customFilters = filters) => {
      setLoadingResults(true);
      try {
        const res = await api.tpoScreening.getResults(customFilters);
        setResults(Array.isArray(res.results) ? res.results : []);
      } catch (err) {
        showToast(err.message || 'Unable to load screening results.', 'error');
      } finally {
        setLoadingResults(false);
      }
    },
    [filters, showToast]
  );

  const loadAnalytics = useCallback(
    async (customFilters = analyticsFilters) => {
      setLoadingAnalytics(true);
      try {
        const res = await api.tpoScreening.getBatchAnalytics(customFilters);
        setAnalytics(res);
      } catch (err) {
        showToast(err.message || 'Unable to load batch analytics.', 'error');
      } finally {
        setLoadingAnalytics(false);
      }
    },
    [analyticsFilters, showToast]
  );

  useEffect(() => {
    loadCoreData();
    loadResults(DEFAULT_FILTERS);
    loadAnalytics({ department: '', course: '', graduationYear: '', academicYear: '', driveId: '' });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleBulkZipUpload = async (e) => {
    e.preventDefault();
    if (!zipFile) return;
    setBusyBulkUpload(true);
    try {
      const res = await api.tpoScreening.uploadBulkZip(zipFile, {
        driveId: uploadDriveId,
        companyName: uploadCompany,
        jobRole: uploadRole,
      });
      setLatestBatchReport(res.batch || null);
      setZipFile(null);
      showToast(res.message || 'Bulk ZIP processed.', 'success');
      await Promise.all([loadCoreData(), loadResults()]);
    } catch (err) {
      showToast(err.message || 'Bulk ZIP upload failed.', 'error');
    } finally {
      setBusyBulkUpload(false);
    }
  };

  const handleSelectScreenDrive = (driveId) => {
    setScreenDriveId(driveId);
    const d = drives.find((item) => String(item._id || item.id) === String(driveId));
    if (d) {
      setScreenCompany(d.companyName || '');
      setScreenRole(d.jobRole || d.jobTitle || '');
      setScreenSkills(Array.isArray(d.skills) ? d.skills.join(', ') : '');
      setScreenJd(
        [d.description, d.eligibility ? `Eligibility: ${d.eligibility}` : ''].filter(Boolean).join('\n')
      );
    }
  };

  const handleRunScreening = async (e) => {
    e.preventDefault();
    setBusyScreening(true);
    setScreenError('');
    try {
      const res = await api.tpoScreening.runScreening({
        driveId: screenDriveId || undefined,
        batchId: screenBatchId || undefined,
        companyName: screenCompany,
        jobRole: screenRole,
        requiredSkills: screenSkills
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        jobDescription: screenJd,
        includeStudentStudioResumes: !screenBatchId,
        limit: Number(screenLimit) || 20,
      });
      setLastScreenedCount(res.results?.length || 0);
      showToast(res.message || 'JD screening completed.', 'success');
      await Promise.all([loadCoreData(), loadResults(), loadAnalytics()]);
      setSubTab('rankings');
    } catch (err) {
      const msg = err.message || 'JD screening failed.';
      setScreenError(msg);
      showToast(msg, 'error');
    } finally {
      setBusyScreening(false);
    }
  };

  const openCandidateDetail = async (row) => {
    const id = row._id || row.id;
    setLoadingDetail(true);
    setDetailCandidate(row);
    setDetailStatus(row.shortlistStatus || 'Pending');
    setDetailNotes(row.reviewNotes || '');
    setDetailCompany(row.shortlistedCompany || row.companyName || '');
    setNotifyMsg('');
    try {
      const res = await api.tpoScreening.getResultDetail(id);
      if (res.result) {
        setDetailCandidate(res.result);
        setDetailStatus(res.result.shortlistStatus || 'Pending');
        setDetailNotes(res.result.reviewNotes || '');
        setDetailCompany(res.result.shortlistedCompany || res.result.companyName || '');
      }
    } catch {
      // keep summary row if detail fetch fails
    } finally {
      setLoadingDetail(false);
    }
  };

  const handleSaveDetailShortlist = async () => {
    if (!detailCandidate) return;
    const id = detailCandidate._id || detailCandidate.id;
    setBusySaveDetail(true);
    try {
      const res = await api.tpoScreening.updateShortlist(id, {
        shortlistStatus: detailStatus,
        companyName: detailCompany,
        reviewNotes: detailNotes,
      });
      if (res.result) setDetailCandidate(res.result);
      showToast('Candidate shortlist & review notes updated.', 'success');
      await Promise.all([loadCoreData(), loadResults()]);
    } catch (err) {
      showToast(err.message || 'Unable to update candidate.', 'error');
    } finally {
      setBusySaveDetail(false);
    }
  };

  const handleNotifyCandidate = async () => {
    if (!detailCandidate) return;
    const id = detailCandidate._id || detailCandidate.id;
    setBusyNotify(true);
    try {
      await api.tpoScreening.notifyStudent(id, notifyMsg);
      setNotifyMsg('');
      showToast('Portal notification sent to verified student.', 'success');
    } catch (err) {
      showToast(err.message || 'Unable to send notification.', 'error');
    } finally {
      setBusyNotify(false);
    }
  };

  const handleBulkShortlistAction = async () => {
    if (!selectedIds.length) {
      showToast('Select at least one candidate row first.', 'error');
      return;
    }
    setBusyBulkShortlist(true);
    try {
      const res = await api.tpoScreening.bulkShortlist({
        ids: selectedIds,
        shortlistStatus: bulkStatus,
        companyName: bulkCompany,
        reviewNotes: bulkNotes,
      });
      showToast(`Updated ${res.count || selectedIds.length} candidate(s) to ${bulkStatus}.`, 'success');
      setSelectedIds([]);
      await Promise.all([loadCoreData(), loadResults()]);
    } catch (err) {
      showToast(err.message || 'Bulk update failed.', 'error');
    } finally {
      setBusyBulkShortlist(false);
    }
  };

  const handleExport = async (format, onlyShortlisted = false) => {
    setBusyExport(format);
    try {
      const exportFilters = onlyShortlisted ? { ...filters, shortlistStatus: 'Shortlisted' } : filters;
      await api.tpoScreening.exportShortlist(exportFilters, format);
      showToast(`Exported ${format.toUpperCase()} report.`, 'success');
    } catch (err) {
      showToast(err.message || 'Export failed.', 'error');
    } finally {
      setBusyExport('');
    }
  };

  const toggleSelectId = (id) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const shortlistedRows = useMemo(
    () => results.filter((r) => ['Shortlisted', 'Hold'].includes(r.shortlistStatus)),
    [results]
  );

  const comparisonCandidates = useMemo(
    () => results.filter((r) => selectedIds.includes(r._id || r.id)).slice(0, 3),
    [results, selectedIds]
  );

  return (
    <div className="space-y-5">
      {/* Top Header & Sub-Navigation */}
      <header className="rounded-2xl border border-[#DCE3F5] bg-white p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-[#3154B8]">
              Training &amp; Placement Officer Console
            </span>
            <h2 className="mt-1 text-2xl font-extrabold text-[#20245B]">
              Resume Intelligence &amp; Candidate Screening
            </h2>
            <p className="mt-0.5 text-xs text-[#66739A]">
              Ingest bulk `.zip` resume archives, screen candidates against active Placement Drives using Google Gemini, apply multi-skill AND/OR filters, export shortlists, and monitor batch readiness.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              loadCoreData();
              loadResults();
              loadAnalytics();
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#DCE3F5] bg-[#F8FAFF] px-3.5 py-2 text-xs font-bold text-[#20245B] hover:bg-[#EEF0FF]"
          >
            <RefreshCw size={13} /> Refresh Data
          </button>
        </div>

        <nav className="flex flex-wrap gap-1.5 border-t border-[#EDF0F7] pt-3" aria-label="TPO Screening Navigation">
          {SUB_TABS.map(({ id, label, Icon }) => {
            const active = subTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setSubTab(id)}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold transition-colors ${
                  active
                    ? 'bg-[#20245B] text-white'
                    : 'border border-[#DCE3F5] bg-[#F8FAFF] text-[#20245B] hover:bg-[#EEF0FF]'
                }`}
              >
                <Icon size={13} />
                {label}
              </button>
            );
          })}
        </nav>
      </header>

      {/* 1. OVERVIEW */}
      {subTab === 'overview' && (
        <div className="space-y-5">
          {loadingInit ? (
            <div className="rounded-2xl border border-[#DCE3F5] bg-white p-10 text-center text-xs text-[#66739A]">
              <LoaderCircle size={24} className="mx-auto animate-spin text-[#3154B8]" />
              <p className="mt-2">Loading screening workspace…</p>
            </div>
          ) : (
            <>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {[
                  ['Uploaded ZIP Batches', overview?.totalBatches ?? 0, 'Bulk resume archives processed'],
                  ['Screened Candidates', overview?.totalScreenedCandidates ?? 0, 'Total candidate records evaluated'],
                  ['Shortlisted Candidates', overview?.shortlistedCount ?? 0, 'Marked Shortlisted by TPO'],
                  ['Manual Verification Queue', overview?.manualReviewCount ?? 0, 'Missing email/ID match inside text'],
                ].map(([title, val, sub]) => (
                  <div key={title} className="rounded-2xl border border-[#DCE3F5] bg-white p-5">
                    <p className="text-xs font-bold uppercase tracking-wider text-[#66739A]">{title}</p>
                    <p className="mt-2 text-3xl font-extrabold tabular-nums text-[#20245B]">{val}</p>
                    <p className="mt-1 text-[11px] text-[#66739A]">{sub}</p>
                  </div>
                ))}
              </div>

              <div className="grid gap-4 md:grid-cols-3">
                <button
                  type="button"
                  onClick={() => setSubTab('bulk-upload')}
                  className="rounded-2xl border border-[#DCE3F5] bg-white p-5 text-left hover:border-[#3154B8] transition-colors"
                >
                  <FileArchive size={20} className="text-[#3154B8]" />
                  <h3 className="mt-3 text-sm font-extrabold text-[#20245B]">Bulk Resume ZIP Upload</h3>
                  <p className="mt-1 text-xs text-[#66739A]">
                    Upload up to 60 PDF/DOCX resumes in one archive with duplicate detection and verified student matching.
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => setSubTab('jd-screening')}
                  className="rounded-2xl border border-[#DCE3F5] bg-white p-5 text-left hover:border-[#3154B8] transition-colors"
                >
                  <Sparkles size={20} className="text-[#3154B8]" />
                  <h3 className="mt-3 text-sm font-extrabold text-[#20245B]">Run JD-Based AI Screening</h3>
                  <p className="mt-1 text-xs text-[#66739A]">
                    Evaluate uploaded batches or student studio resumes against any Placement Drive JD with Google Gemini.
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => setSubTab('analytics')}
                  className="rounded-2xl border border-[#DCE3F5] bg-white p-5 text-left hover:border-[#3154B8] transition-colors"
                >
                  <BarChart3 size={20} className="text-[#3154B8]" />
                  <h3 className="mt-3 text-sm font-extrabold text-[#20245B]">Batch Readiness Analytics</h3>
                  <p className="mt-1 text-xs text-[#66739A]">
                    Inspect department readiness, ATS distributions, and top missing technical and soft skills.
                  </p>
                </button>
              </div>

              <section className="rounded-2xl border border-[#DCE3F5] bg-white p-5 space-y-3">
                <h3 className="text-base font-bold text-[#20245B]">Recent Bulk Upload Batches ({batches.length})</h3>
                {batches.length === 0 ? (
                  <p className="text-xs text-[#66739A]">No bulk `.zip` batches uploaded yet.</p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b border-[#DCE3F5] text-[#66739A]">
                          <th className="py-2 pr-4 font-semibold">Archive</th>
                          <th className="py-2 pr-4 font-semibold">Target Company / Role</th>
                          <th className="py-2 pr-4 font-semibold">Total</th>
                          <th className="py-2 pr-4 font-semibold">Verified</th>
                          <th className="py-2 pr-4 font-semibold">Manual Review</th>
                          <th className="py-2 pr-4 font-semibold">Duplicates</th>
                          <th className="py-2 font-semibold">Uploaded</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#EDF0F7]">
                        {batches.slice(0, 8).map((b) => (
                          <tr key={b._id || b.id}>
                            <td className="py-2.5 pr-4 font-bold text-[#20245B]">{b.zipFilename}</td>
                            <td className="py-2.5 pr-4 text-[#252B63]">
                              {[b.companyName, b.jobRole].filter(Boolean).join(' — ') || 'General Batch'}
                            </td>
                            <td className="py-2.5 pr-4 tabular-nums">{b.totalFilesInZip ?? 0}</td>
                            <td className="py-2.5 pr-4 tabular-nums text-emerald-700 font-semibold">{b.verifiedMatchCount ?? 0}</td>
                            <td className="py-2.5 pr-4 tabular-nums text-amber-700 font-semibold">{b.manualReviewCount ?? 0}</td>
                            <td className="py-2.5 pr-4 tabular-nums text-[#66739A]">{b.duplicateCount ?? 0}</td>
                            <td className="py-2.5 text-[#66739A]">{b.createdAt ? new Date(b.createdAt).toLocaleString() : '—'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            </>
          )}
        </div>
      )}

      {/* 2. BULK RESUME UPLOAD */}
      {subTab === 'bulk-upload' && (
        <div className="space-y-5">
          <section className="rounded-2xl border border-[#DCE3F5] bg-white p-5 space-y-4">
            <div className="border-b border-[#EDF0F7] pb-3">
              <h3 className="text-lg font-extrabold text-[#20245B]">Bulk Resume `.zip` Archive Ingestion</h3>
              <p className="text-xs text-[#66739A]">
                Safely extracts PDF and DOCX resumes (max 60 files, 5 MB each), prevents path-traversal attacks, rejects duplicate SHA-256 hashes, and matches verified student accounts strictly by email or enrollment ID inside the extracted text (never by filename alone).
              </p>
            </div>

            <form onSubmit={handleBulkZipUpload} className="grid gap-3 md:grid-cols-2">
              <label className="text-xs font-semibold text-[#252B63]">
                Associate with Placement Drive (Optional)
                <select
                  value={uploadDriveId}
                  onChange={(e) => {
                    const id = e.target.value;
                    setUploadDriveId(id);
                    const d = drives.find((x) => String(x._id || x.id) === id);
                    if (d) {
                      setUploadCompany(d.companyName || '');
                      setUploadRole(d.jobRole || d.jobTitle || '');
                    }
                  }}
                  className="mt-1 w-full rounded-xl border border-[#DCE3F5] bg-[#FBFCFF] px-3 py-2.5 text-xs text-[#20245B]"
                >
                  <option value="">General Batch (No specific drive)</option>
                  {drives.map((d) => (
                    <option key={d._id || d.id} value={d._id || d.id}>
                      {d.companyName} — {d.jobRole || d.jobTitle}
                    </option>
                  ))}
                </select>
              </label>

              <label className="text-xs font-semibold text-[#252B63]">
                Select `.zip` Archive *
                <input
                  type="file"
                  accept=".zip,application/zip,application/x-zip-compressed"
                  onChange={(e) => setZipFile(e.target.files?.[0] || null)}
                  className="mt-1 block w-full rounded-xl border border-[#DCE3F5] bg-[#FBFCFF] px-3 py-2 text-xs text-[#20245B]"
                />
              </label>

              <label className="text-xs font-semibold text-[#252B63]">
                Company Name (Optional)
                <input
                  value={uploadCompany}
                  onChange={(e) => setUploadCompany(e.target.value)}
                  placeholder="e.g. Infosys"
                  className="mt-1 w-full rounded-xl border border-[#DCE3F5] px-3 py-2.5 text-xs text-[#20245B]"
                />
              </label>

              <label className="text-xs font-semibold text-[#252B63]">
                Job Role (Optional)
                <input
                  value={uploadRole}
                  onChange={(e) => setUploadRole(e.target.value)}
                  placeholder="e.g. Systems Engineer"
                  className="mt-1 w-full rounded-xl border border-[#DCE3F5] px-3 py-2.5 text-xs text-[#20245B]"
                />
              </label>

              <div className="md:col-span-2 flex justify-end">
                <button
                  type="submit"
                  disabled={!zipFile || busyBulkUpload}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#3154B8] px-5 py-2.5 text-xs font-bold text-white hover:bg-[#264498] disabled:opacity-50"
                >
                  {busyBulkUpload ? <LoaderCircle size={14} className="animate-spin" /> : <FileArchive size={14} />}
                  {busyBulkUpload ? 'Extracting & Verifying Resumes…' : 'Upload & Process ZIP Batch'}
                </button>
              </div>
            </form>
          </section>

          {latestBatchReport && (
            <section className="rounded-2xl border border-[#DCE3F5] bg-white p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EDF0F7] pb-3">
                <div>
                  <h4 className="text-base font-extrabold text-[#20245B]">
                    Batch Ingestion Report — {latestBatchReport.zipFilename}
                  </h4>
                  <p className="text-xs text-[#66739A]">
                    {latestBatchReport.verifiedMatchCount} verified · {latestBatchReport.manualReviewCount} manual review · {latestBatchReport.duplicateCount} duplicates · {latestBatchReport.failedCount} failed
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setScreenBatchId(latestBatchReport._id || latestBatchReport.id || '');
                    setSubTab('jd-screening');
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#20245B] px-3.5 py-2 text-xs font-bold text-white"
                >
                  <Sparkles size={13} /> Screen This Batch Against a JD
                </button>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#DCE3F5] text-[#66739A]">
                      <th className="py-2 pr-3 font-semibold">Filename</th>
                      <th className="py-2 pr-3 font-semibold">Type</th>
                      <th className="py-2 pr-3 font-semibold">Status</th>
                      <th className="py-2 pr-3 font-semibold">Verification / Reason</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EDF0F7]">
                    {(latestBatchReport.items || []).map((item, idx) => (
                      <tr key={idx}>
                        <td className="py-2.5 pr-3 font-bold text-[#20245B]">{item.originalFilename}</td>
                        <td className="py-2.5 pr-3 uppercase text-[#66739A]">{item.fileType}</td>
                        <td className="py-2.5 pr-3">
                          <span
                            className={`rounded-md border px-2 py-0.5 text-[11px] font-bold ${
                              item.status === 'processed'
                                ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                                : item.status === 'manual_review'
                                  ? 'border-amber-200 bg-amber-50 text-amber-800'
                                  : 'border-rose-200 bg-rose-50 text-rose-800'
                            }`}
                          >
                            {item.status}
                          </span>
                        </td>
                        <td className="py-2.5 pr-3 text-[#66739A]">{item.reason}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </div>
      )}

      {/* 3. JD-BASED SCREENING */}
      {subTab === 'jd-screening' && (
        <section className="rounded-2xl border border-[#DCE3F5] bg-white p-5 space-y-4">
          <div className="border-b border-[#EDF0F7] pb-3">
            <h3 className="text-lg font-extrabold text-[#20245B]">JD-Based AI Candidate Screening</h3>
            <p className="text-xs text-[#66739A]">
              Select an active Placement Drive or enter a custom Job Description to score and rank candidate resumes using Google Gemini.
            </p>
          </div>

          <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900">
            <ShieldCheck size={16} className="mt-0.5 shrink-0 text-amber-700" />
            <div>
              <p className="font-bold">Fairness &amp; Official Eligibility Separation</p>
              <p className="mt-0.5">
                AI ATS and JD Match scores are advisory screening indicators only. Candidates are never auto-rejected based on AI scores, and official Placement Drive eligibility (CGPA, backlogs, course, department) is evaluated strictly against verified academic profiles.
              </p>
            </div>
          </div>

          <form onSubmit={handleRunScreening} className="grid gap-3 md:grid-cols-2">
            <label className="text-xs font-semibold text-[#252B63]">
              Active Placement Drive (Auto-fills JD &amp; Criteria)
              <select
                value={screenDriveId}
                onChange={(e) => handleSelectScreenDrive(e.target.value)}
                className="mt-1 w-full rounded-xl border border-[#DCE3F5] bg-[#FBFCFF] px-3 py-2.5 text-xs text-[#20245B]"
              >
                <option value="">Custom JD (No drive selected)</option>
                {drives.map((d) => (
                  <option key={d._id || d.id} value={d._id || d.id}>
                    {d.companyName} — {d.jobRole || d.jobTitle} ({d.status})
                  </option>
                ))}
              </select>
            </label>

            <label className="text-xs font-semibold text-[#252B63]">
              Resume Source Scope
              <select
                value={screenBatchId}
                onChange={(e) => setScreenBatchId(e.target.value)}
                className="mt-1 w-full rounded-xl border border-[#DCE3F5] bg-[#FBFCFF] px-3 py-2.5 text-xs text-[#20245B]"
              >
                <option value="">Active Student Studio &amp; Uploaded Resumes</option>
                {batches.map((b) => (
                  <option key={b._id || b.id} value={b._id || b.id}>
                    Bulk Batch: {b.zipFilename} ({b.processedCount} resumes)
                  </option>
                ))}
              </select>
            </label>

            <label className="text-xs font-semibold text-[#252B63]">
              Company Name
              <input
                value={screenCompany}
                onChange={(e) => setScreenCompany(e.target.value)}
                placeholder="e.g. Deloitte"
                className="mt-1 w-full rounded-xl border border-[#DCE3F5] px-3 py-2.5 text-xs text-[#20245B]"
              />
            </label>

            <label className="text-xs font-semibold text-[#252B63]">
              Job Role
              <input
                value={screenRole}
                onChange={(e) => setScreenRole(e.target.value)}
                placeholder="e.g. Associate Analyst"
                className="mt-1 w-full rounded-xl border border-[#DCE3F5] px-3 py-2.5 text-xs text-[#20245B]"
              />
            </label>

            <label className="text-xs font-semibold text-[#252B63]">
              Required Skills (Comma-separated)
              <input
                value={screenSkills}
                onChange={(e) => setScreenSkills(e.target.value)}
                placeholder="React, Node.js, SQL, Communication"
                className="mt-1 w-full rounded-xl border border-[#DCE3F5] px-3 py-2.5 text-xs text-[#20245B]"
              />
            </label>

            <label className="text-xs font-semibold text-[#252B63]">
              Max Candidates to Screen in Run
              <input
                type="number"
                min="1"
                max="50"
                value={screenLimit}
                onChange={(e) => setScreenLimit(e.target.value)}
                className="mt-1 w-full rounded-xl border border-[#DCE3F5] px-3 py-2.5 text-xs text-[#20245B]"
              />
            </label>

            <label className="md:col-span-2 text-xs font-semibold text-[#252B63]">
              Job Description *
              <textarea
                rows={5}
                required
                value={screenJd}
                onChange={(e) => setScreenJd(e.target.value)}
                placeholder="Paste the complete job description, responsibilities, required technical and soft skills..."
                className="mt-1 w-full rounded-xl border border-[#DCE3F5] bg-[#FBFCFF] p-3 text-xs text-[#20245B]"
              />
            </label>

            <div className="md:col-span-2 flex flex-wrap items-center justify-between gap-2">
              {lastScreenedCount > 0 && (
                <span className="text-xs font-semibold text-emerald-700">
                  Last run screened {lastScreenedCount} candidate(s).
                </span>
              )}
              <button
                type="submit"
                disabled={busyScreening || screenJd.trim().length < 20}
                className="ml-auto inline-flex items-center gap-2 rounded-xl bg-[#3154B8] px-5 py-2.5 text-xs font-bold text-white hover:bg-[#264498] disabled:opacity-50"
              >
                {busyScreening ? <LoaderCircle size={14} className="animate-spin" /> : <Sparkles size={14} />}
                {busyScreening ? 'Screening Candidates with Gemini…' : 'Run JD Screening'}
              </button>
            </div>
          </form>

          {screenError && (
            <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-900">
              <AlertCircle size={16} className="mt-0.5 shrink-0 text-rose-600" />
              <span>{screenError}</span>
            </div>
          )}
        </section>
      )}

      {/* 4. CANDIDATE RANKINGS & SMART FILTERS */}
      {subTab === 'rankings' && (
        <div className="space-y-4">
          {/* Smart Filter Matrix */}
          <section className="rounded-2xl border border-[#DCE3F5] bg-white p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EDF0F7] pb-3">
              <div>
                <h3 className="text-base font-extrabold text-[#20245B]">Smart Candidate Filters ({results.length} matches)</h3>
                <p className="text-xs text-[#66739A]">
                  Filter by ATS score, JD match, CGPA, technical skills (with AND/OR toggle), soft skills, department, course, graduation year, and official eligibility.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setFilters(DEFAULT_FILTERS);
                    loadResults(DEFAULT_FILTERS);
                  }}
                  className="rounded-lg border border-[#DCE3F5] px-3 py-1.5 text-xs font-semibold text-[#20245B] hover:bg-[#F5F7FF]"
                >
                  Reset Filters
                </button>
                <button
                  type="button"
                  onClick={() => loadResults(filters)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#20245B] px-3.5 py-1.5 text-xs font-bold text-white"
                >
                  <Filter size={13} /> Apply Filters
                </button>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 text-xs">
              <label className="font-semibold text-[#252B63]">
                Search Candidate / ID / Email
                <input
                  value={filters.search}
                  onChange={(e) => setFilters((p) => ({ ...p, search: e.target.value }))}
                  placeholder="Name, email, enrollment..."
                  className="mt-1 w-full rounded-lg border border-[#DCE3F5] px-2.5 py-2 font-normal"
                />
              </label>

              <label className="font-semibold text-[#252B63]">
                Technical Skills (comma-separated)
                <div className="mt-1 flex gap-1.5">
                  <input
                    value={filters.skills}
                    onChange={(e) => setFilters((p) => ({ ...p, skills: e.target.value }))}
                    placeholder="React, Node.js"
                    className="flex-1 rounded-lg border border-[#DCE3F5] px-2.5 py-2 font-normal"
                  />
                  <select
                    value={filters.skillLogic}
                    onChange={(e) => setFilters((p) => ({ ...p, skillLogic: e.target.value }))}
                    aria-label="Technical skill logic"
                    className="rounded-lg border border-[#3154B8]/40 bg-[#F5F7FF] px-2 py-2 font-bold text-[#3154B8]"
                  >
                    <option value="AND">AND</option>
                    <option value="OR">OR</option>
                  </select>
                </div>
              </label>

              <label className="font-semibold text-[#252B63]">
                Soft Skills (comma-separated)
                <input
                  value={filters.softSkills}
                  onChange={(e) => setFilters((p) => ({ ...p, softSkills: e.target.value }))}
                  placeholder="Communication, Leadership"
                  className="mt-1 w-full rounded-lg border border-[#DCE3F5] px-2.5 py-2 font-normal"
                />
              </label>

              <label className="font-semibold text-[#252B63]">
                Official Eligibility Status
                <select
                  value={filters.eligibility}
                  onChange={(e) => setFilters((p) => ({ ...p, eligibility: e.target.value }))}
                  className="mt-1 w-full rounded-lg border border-[#DCE3F5] px-2.5 py-2 font-normal"
                >
                  <option value="All">All Statuses</option>
                  <option value="Eligible">Eligible</option>
                  <option value="Ineligible">Ineligible</option>
                  <option value="Pending Verification">Pending Verification</option>
                  <option value="Unverified Resume">Unverified Resume</option>
                </select>
              </label>

              <div className="grid grid-cols-2 gap-2">
                <label className="font-semibold text-[#252B63]">
                  Min ATS %
                  <input
                    type="number"
                    min="0"
                    max="100"
                    value={filters.minAts}
                    onChange={(e) => setFilters((p) => ({ ...p, minAts: e.target.value }))}
                    className="mt-1 w-full rounded-lg border border-[#DCE3F5] px-2.5 py-2 font-normal"
                  />
                </label>
                <label className="font-semibold text-[#252B63]">
                  Min JD %
                  <input
                    type="number"
                    min="0"
                    max="100"
                    value={filters.minJd}
                    onChange={(e) => setFilters((p) => ({ ...p, minJd: e.target.value }))}
                    className="mt-1 w-full rounded-lg border border-[#DCE3F5] px-2.5 py-2 font-normal"
                  />
                </label>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <label className="font-semibold text-[#252B63]">
                  Min CGPA
                  <input
                    type="number"
                    min="0"
                    max="10"
                    step="0.1"
                    value={filters.minCgpa}
                    onChange={(e) => setFilters((p) => ({ ...p, minCgpa: e.target.value }))}
                    className="mt-1 w-full rounded-lg border border-[#DCE3F5] px-2.5 py-2 font-normal"
                  />
                </label>
                <label className="font-semibold text-[#252B63]">
                  Min Comp %
                  <input
                    type="number"
                    min="0"
                    max="100"
                    value={filters.minCompletion}
                    onChange={(e) => setFilters((p) => ({ ...p, minCompletion: e.target.value }))}
                    className="mt-1 w-full rounded-lg border border-[#DCE3F5] px-2.5 py-2 font-normal"
                  />
                </label>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <label className="font-semibold text-[#252B63]">
                  Course
                  <input
                    value={filters.course}
                    onChange={(e) => setFilters((p) => ({ ...p, course: e.target.value }))}
                    placeholder="BCA, MCA"
                    className="mt-1 w-full rounded-lg border border-[#DCE3F5] px-2.5 py-2 font-normal"
                  />
                </label>
                <label className="font-semibold text-[#252B63]">
                  Grad Year
                  <input
                    value={filters.graduationYear}
                    onChange={(e) => setFilters((p) => ({ ...p, graduationYear: e.target.value }))}
                    placeholder="2026"
                    className="mt-1 w-full rounded-lg border border-[#DCE3F5] px-2.5 py-2 font-normal"
                  />
                </label>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <label className="font-semibold text-[#252B63]">
                  Company
                  <input
                    value={filters.company}
                    onChange={(e) => setFilters((p) => ({ ...p, company: e.target.value }))}
                    placeholder="Company"
                    className="mt-1 w-full rounded-lg border border-[#DCE3F5] px-2.5 py-2 font-normal"
                  />
                </label>
                <label className="font-semibold text-[#252B63]">
                  Shortlist
                  <select
                    value={filters.shortlistStatus}
                    onChange={(e) => setFilters((p) => ({ ...p, shortlistStatus: e.target.value }))}
                    className="mt-1 w-full rounded-lg border border-[#DCE3F5] px-2 py-2 font-normal"
                  >
                    <option value="All">All</option>
                    <option value="Pending">Pending</option>
                    <option value="Shortlisted">Shortlisted</option>
                    <option value="Hold">Hold</option>
                    <option value="Removed">Removed</option>
                  </select>
                </label>
              </div>
            </div>
          </section>

          {/* Multi-Select Action Bar */}
          <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#DCE3F5] bg-white p-4 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-bold text-[#20245B]">{selectedIds.length} selected</span>
              <select
                value={bulkStatus}
                onChange={(e) => setBulkStatus(e.target.value)}
                className="rounded-lg border border-[#DCE3F5] px-2.5 py-1.5 font-semibold"
              >
                <option value="Shortlisted">Mark Shortlisted</option>
                <option value="Hold">Mark Hold</option>
                <option value="Pending">Reset Pending</option>
                <option value="Removed">Remove</option>
              </select>
              <input
                value={bulkCompany}
                onChange={(e) => setBulkCompany(e.target.value)}
                placeholder="Company/Drive (optional)"
                className="rounded-lg border border-[#DCE3F5] px-2.5 py-1.5"
              />
              <button
                type="button"
                disabled={busyBulkShortlist || !selectedIds.length}
                onClick={handleBulkShortlistAction}
                className="inline-flex items-center gap-1 rounded-lg bg-[#20245B] px-3 py-1.5 font-bold text-white disabled:opacity-40"
              >
                <UserCheck size={13} /> Apply Bulk Action
              </button>
              <button
                type="button"
                disabled={comparisonCandidates.length < 2}
                onClick={() => setCompareOpen(true)}
                className="inline-flex items-center gap-1 rounded-lg border border-[#3154B8]/40 bg-[#EEF0FF] px-3 py-1.5 font-bold text-[#3154B8] disabled:opacity-40"
              >
                <GitCompare size={13} /> Compare ({comparisonCandidates.length}/3)
              </button>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={busyExport === 'xlsx'}
                onClick={() => handleExport('xlsx', false)}
                className="inline-flex items-center gap-1 rounded-lg border border-[#DCE3F5] bg-white px-3 py-1.5 font-bold text-[#20245B] hover:bg-[#F5F7FF]"
              >
                <FileSpreadsheet size={13} /> Export Excel (.xlsx)
              </button>
              <button
                type="button"
                disabled={busyExport === 'csv'}
                onClick={() => handleExport('csv', false)}
                className="inline-flex items-center gap-1 rounded-lg border border-[#DCE3F5] bg-white px-3 py-1.5 font-bold text-[#20245B] hover:bg-[#F5F7FF]"
              >
                <Download size={13} /> Export CSV
              </button>
            </div>
          </section>

          {/* Ranked Candidate Table */}
          <section className="rounded-2xl border border-[#DCE3F5] bg-white p-4">
            {loadingResults ? (
              <div className="py-10 text-center text-xs text-[#66739A]">
                <LoaderCircle size={22} className="mx-auto animate-spin text-[#3154B8]" />
                <p className="mt-2">Loading candidate screening rankings…</p>
              </div>
            ) : results.length === 0 ? (
              <p className="py-10 text-center text-xs text-[#66739A]">
                No candidates match the current filters. Run JD Screening or upload a Bulk ZIP batch first.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#DCE3F5] text-[#66739A]">
                      <th className="py-2.5 pr-2">
                        <input
                          type="checkbox"
                          aria-label="Select all visible candidates"
                          checked={results.length > 0 && selectedIds.length === results.length}
                          onChange={(e) =>
                            setSelectedIds(e.target.checked ? results.map((r) => r._id || r.id) : [])
                          }
                        />
                      </th>
                      <th className="py-2.5 pr-3 font-semibold">Rank</th>
                      <th className="py-2.5 pr-3 font-semibold">Candidate</th>
                      <th className="py-2.5 pr-3 font-semibold">Course / CGPA</th>
                      <th className="py-2.5 pr-3 font-semibold">ATS %</th>
                      <th className="py-2.5 pr-3 font-semibold">JD Match %</th>
                      <th className="py-2.5 pr-3 font-semibold">Eligibility</th>
                      <th className="py-2.5 pr-3 font-semibold">Top Skills</th>
                      <th className="py-2.5 pr-3 font-semibold">Shortlist</th>
                      <th className="py-2.5 font-semibold">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EDF0F7]">
                    {results.map((r, idx) => {
                      const id = r._id || r.id;
                      const checked = selectedIds.includes(id);
                      return (
                        <tr key={id} className={checked ? 'bg-[#F8FAFF]' : ''}>
                          <td className="py-3 pr-2">
                            <input type="checkbox" checked={checked} onChange={() => toggleSelectId(id)} />
                          </td>
                          <td className="py-3 pr-3 font-extrabold tabular-nums text-[#20245B]">#{idx + 1}</td>
                          <td className="py-3 pr-3">
                            <p className="font-bold text-[#20245B]">{r.candidateName}</p>
                            <p className="text-[11px] text-[#66739A]">
                              {r.authorizedStudentId || 'Manual Review'}
                              {r.candidateEmail ? ` · ${r.candidateEmail}` : ''}
                            </p>
                          </td>
                          <td className="py-3 pr-3">
                            <p className="font-semibold text-[#252B63]">{r.course || '—'}</p>
                            <p className="text-[11px] tabular-nums text-[#66739A]">
                              CGPA: {r.cgpa ?? '—'} {r.graduationYear ? `· ${r.graduationYear}` : ''}
                            </p>
                          </td>
                          <td className="py-3 pr-3 font-extrabold tabular-nums text-[#3154B8]">
                            {r.atsScore !== null && r.atsScore !== undefined ? `${r.atsScore}%` : '—'}
                          </td>
                          <td className="py-3 pr-3 font-extrabold tabular-nums text-[#20245B]">
                            {r.jdMatchScore !== null && r.jdMatchScore !== undefined ? `${r.jdMatchScore}%` : '—'}
                          </td>
                          <td className="py-3 pr-3">
                            <span className={`rounded-md border px-2 py-0.5 text-[11px] font-bold ${statusBadgeClass(r.eligibilityStatus)}`}>
                              {r.eligibilityStatus || 'Pending Verification'}
                            </span>
                          </td>
                          <td className="py-3 pr-3 max-w-[190px]">
                            <div className="flex flex-wrap gap-1">
                              {(r.skills || []).slice(0, 4).map((sk, sIdx) => (
                                <span key={sIdx} className="rounded border border-[#DCE3F5] bg-[#FBFCFF] px-1.5 py-0.5 text-[10px] font-medium text-[#20245B]">
                                  {sk}
                                </span>
                              ))}
                            </div>
                          </td>
                          <td className="py-3 pr-3">
                            <span className={`rounded-md border px-2 py-0.5 text-[11px] font-bold ${statusBadgeClass(r.shortlistStatus)}`}>
                              {r.shortlistStatus || 'Pending'}
                            </span>
                          </td>
                          <td className="py-3">
                            <button
                              type="button"
                              onClick={() => openCandidateDetail(r)}
                              className="inline-flex items-center gap-1 rounded-lg border border-[#DCE3F5] bg-white px-2.5 py-1.5 text-xs font-bold text-[#3154B8] hover:bg-[#EEF0FF]"
                            >
                              <Eye size={12} /> View Analysis
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}

      {/* 5. SHORTLISTED CANDIDATES */}
      {subTab === 'shortlisted' && (
        <section className="rounded-2xl border border-[#DCE3F5] bg-white p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EDF0F7] pb-3">
            <div>
              <h3 className="text-lg font-extrabold text-[#20245B]">Shortlisted &amp; Hold Candidates ({shortlistedRows.length})</h3>
              <p className="text-xs text-[#66739A]">
                Review coordinator notes, company assignments, and export verified shortlists as Excel (`.xlsx`) or CSV.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={busyExport === 'xlsx'}
                onClick={() => handleExport('xlsx', true)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#20245B] px-4 py-2 text-xs font-bold text-white"
              >
                <FileSpreadsheet size={14} /> Export Shortlist (.xlsx)
              </button>
              <button
                type="button"
                disabled={busyExport === 'csv'}
                onClick={() => handleExport('csv', true)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#DCE3F5] bg-white px-4 py-2 text-xs font-bold text-[#20245B] hover:bg-[#F5F7FF]"
              >
                <Download size={14} /> Export Shortlist (.csv)
              </button>
            </div>
          </div>

          {shortlistedRows.length === 0 ? (
            <p className="py-8 text-center text-xs text-[#66739A]">
              No candidates have been shortlisted or placed on Hold yet. Use <b>Candidate Rankings &amp; Filters</b> to shortlist candidates.
            </p>
          ) : (
            <div className="divide-y divide-[#EDF0F7]">
              {shortlistedRows.map((r) => (
                <div key={r._id || r.id} className="flex flex-col justify-between gap-3 py-3.5 md:flex-row md:items-center text-xs">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-extrabold text-[#20245B]">{r.candidateName}</span>
                      <span className={`rounded-md border px-2 py-0.5 text-[11px] font-bold ${statusBadgeClass(r.shortlistStatus)}`}>
                        {r.shortlistStatus}
                      </span>
                      <span className={`rounded-md border px-2 py-0.5 text-[11px] font-bold ${statusBadgeClass(r.eligibilityStatus)}`}>
                        {r.eligibilityStatus}
                      </span>
                    </div>
                    <p className="mt-1 text-[#66739A]">
                      {r.course || '—'} · CGPA: <b className="tabular-nums text-[#20245B]">{r.cgpa ?? '—'}</b> · ATS: <b className="tabular-nums text-[#3154B8]">{r.atsScore ?? '—'}%</b> · JD Match: <b className="tabular-nums text-[#20245B]">{r.jdMatchScore ?? '—'}%</b>
                    </p>
                    {(r.shortlistedCompany || r.companyName || r.reviewNotes) && (
                      <p className="mt-1 text-[#252B63]">
                        <b>Drive:</b> {r.shortlistedCompany || r.companyName || '—'} {r.reviewNotes ? `· Note: ${r.reviewNotes}` : ''}
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => openCandidateDetail(r)}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#DCE3F5] bg-[#F8FAFF] px-3 py-1.5 font-bold text-[#3154B8] hover:bg-[#EEF0FF] shrink-0"
                  >
                    <Eye size={13} /> Manage / Notes
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* 6. BATCH ANALYTICS */}
      {subTab === 'analytics' && (
        <div className="space-y-5">
          {/* Analytics Filters */}
          <section className="rounded-2xl border border-[#DCE3F5] bg-white p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-base font-extrabold text-[#20245B]">Institutional Batch Resume Readiness Analytics</h3>
              <button
                type="button"
                onClick={() => loadAnalytics(analyticsFilters)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#20245B] px-3.5 py-1.5 text-xs font-bold text-white"
              >
                <Filter size={13} /> Refresh Analytics
              </button>
            </div>

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5 text-xs">
              <label className="font-semibold text-[#252B63]">
                Department
                <select
                  value={analyticsFilters.department}
                  onChange={(e) => setAnalyticsFilters((p) => ({ ...p, department: e.target.value }))}
                  className="mt-1 w-full rounded-lg border border-[#DCE3F5] px-2.5 py-2 font-normal"
                >
                  <option value="">All Departments</option>
                  {(analytics?.availableFilters?.departments || []).map((d) => (
                    <option key={d} value={d}>{d}</option>
                  ))}
                </select>
              </label>

              <label className="font-semibold text-[#252B63]">
                Course
                <select
                  value={analyticsFilters.course}
                  onChange={(e) => setAnalyticsFilters((p) => ({ ...p, course: e.target.value }))}
                  className="mt-1 w-full rounded-lg border border-[#DCE3F5] px-2.5 py-2 font-normal"
                >
                  <option value="">All Courses</option>
                  {(analytics?.availableFilters?.courses || []).map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </label>

              <label className="font-semibold text-[#252B63]">
                Graduation Year
                <select
                  value={analyticsFilters.graduationYear}
                  onChange={(e) => setAnalyticsFilters((p) => ({ ...p, graduationYear: e.target.value }))}
                  className="mt-1 w-full rounded-lg border border-[#DCE3F5] px-2.5 py-2 font-normal"
                >
                  <option value="">All Years</option>
                  {(analytics?.availableFilters?.graduationYears || []).map((y) => (
                    <option key={y} value={y}>{y}</option>
                  ))}
                </select>
              </label>

              <label className="font-semibold text-[#252B63]">
                Academic Year
                <input
                  value={analyticsFilters.academicYear}
                  onChange={(e) => setAnalyticsFilters((p) => ({ ...p, academicYear: e.target.value }))}
                  placeholder="e.g. 2025-26"
                  className="mt-1 w-full rounded-lg border border-[#DCE3F5] px-2.5 py-2 font-normal"
                />
              </label>

              <label className="font-semibold text-[#252B63]">
                Placement Drive
                <select
                  value={analyticsFilters.driveId}
                  onChange={(e) => setAnalyticsFilters((p) => ({ ...p, driveId: e.target.value }))}
                  className="mt-1 w-full rounded-lg border border-[#DCE3F5] px-2.5 py-2 font-normal"
                >
                  <option value="">All Drives</option>
                  {drives.map((d) => (
                    <option key={d._id || d.id} value={d._id || d.id}>
                      {d.companyName} — {d.jobRole || d.jobTitle}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          </section>

          {loadingAnalytics ? (
            <div className="rounded-2xl border border-[#DCE3F5] bg-white p-10 text-center text-xs text-[#66739A]">
              <LoaderCircle size={22} className="mx-auto animate-spin text-[#3154B8]" />
            </div>
          ) : (
            <>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {[
                  ['Registered Students', analytics?.metrics?.totalRegisteredStudents ?? 0],
                  ['Resumes Uploaded / Built', analytics?.metrics?.totalResumesUploaded ?? 0],
                  ['Average ATS Score', `${analytics?.metrics?.averageAtsScore ?? 0}%`],
                  ['Students Needing Coaching (<65%)', analytics?.metrics?.studentsRequiringImprovement ?? 0],
                ].map(([label, val]) => (
                  <div key={label} className="rounded-2xl border border-[#DCE3F5] bg-white p-4">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[#66739A]">{label}</p>
                    <p className="mt-1.5 text-2xl font-extrabold tabular-nums text-[#20245B]">{val}</p>
                  </div>
                ))}
              </div>

              <div className="grid gap-5 lg:grid-cols-2">
                {/* Chart 1: ATS Score Distribution */}
                <div className="rounded-2xl border border-[#DCE3F5] bg-white p-5">
                  <h4 className="text-sm font-bold text-[#20245B]">ATS Score Distribution</h4>
                  {(analytics?.charts?.atsDistribution || []).some((b) => b.count > 0) ? (
                    <div className="mt-3 h-64">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={analytics.charts.atsDistribution}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#EDF0F7" />
                          <XAxis dataKey="range" tick={{ fontSize: 11 }} />
                          <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                          <Tooltip />
                          <Bar dataKey="count" name="Resumes" fill="#3154B8" radius={[6, 6, 0, 0]} />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  ) : (
                    <p className="py-12 text-center text-xs text-[#66739A]">No analysed resumes recorded for this filter yet.</p>
                  )}
                </div>

                {/* Chart 2: Resume Completeness */}
                <div className="rounded-2xl border border-[#DCE3F5] bg-white p-5">
                  <h4 className="text-sm font-bold text-[#20245B]">Resume Completeness Breakdown</h4>
                  {(analytics?.charts?.completenessBreakdown || []).length > 0 ? (
                    <div className="mt-3 h-64">
                      <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                          <Pie
                            data={analytics.charts.completenessBreakdown}
                            dataKey="value"
                            nameKey="name"
                            cx="50%"
                            cy="50%"
                            outerRadius={80}
                            label
                          >
                            {analytics.charts.completenessBreakdown.map((_entry, idx) => (
                              <Cell key={idx} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                            ))}
                          </Pie>
                          <Tooltip />
                          <Legend />
                        </PieChart>
                      </ResponsiveContainer>
                    </div>
                  ) : (
                    <p className="py-12 text-center text-xs text-[#66739A]">No resume completeness data available yet.</p>
                  )}
                </div>

                {/* Chart 3: Department-wise Readiness */}
                <div className="rounded-2xl border border-[#DCE3F5] bg-white p-5">
                  <h4 className="text-sm font-bold text-[#20245B]">Department-wise Readiness (%)</h4>
                  {(analytics?.charts?.departmentReadiness || []).length > 0 ? (
                    <div className="mt-3 h-64">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={analytics.charts.departmentReadiness}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#EDF0F7" />
                          <XAxis dataKey="department" tick={{ fontSize: 11 }} />
                          <YAxis tick={{ fontSize: 11 }} />
                          <Tooltip />
                          <Legend />
                          <Bar dataKey="readinessPct" name="Readiness %" fill="#20245B" radius={[6, 6, 0, 0]} />
                          <Bar dataKey="avgAtsScore" name="Avg ATS %" fill="#0EA5E9" radius={[6, 6, 0, 0]} />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  ) : (
                    <p className="py-12 text-center text-xs text-[#66739A]">No department records found for this filter.</p>
                  )}
                </div>

                {/* Chart 4: Historical Improvement Trends */}
                <div className="rounded-2xl border border-[#DCE3F5] bg-white p-5">
                  <h4 className="text-sm font-bold text-[#20245B]">Historical Score Improvement Trends</h4>
                  {(analytics?.charts?.historicalTrends || []).length > 0 ? (
                    <div className="mt-3 h-64">
                      <ResponsiveContainer width="100%" height="100%">
                        <LineChart data={analytics.charts.historicalTrends}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#EDF0F7" />
                          <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                          <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} />
                          <Tooltip />
                          <Line type="monotone" dataKey="avgScore" name="Avg ATS Score" stroke="#3154B8" strokeWidth={2} />
                        </LineChart>
                      </ResponsiveContainer>
                    </div>
                  ) : (
                    <p className="py-12 text-center text-xs text-[#66739A]">No historical analysis snapshots recorded yet.</p>
                  )}
                </div>
              </div>

              {/* Top Missing Technical & Soft Skills */}
              <div className="grid gap-5 md:grid-cols-2">
                <section className="rounded-2xl border border-[#DCE3F5] bg-white p-5">
                  <h4 className="text-sm font-bold text-[#20245B]">Top Missing Technical Skills Across Batch</h4>
                  {(analytics?.charts?.topMissingTech || []).length > 0 ? (
                    <div className="mt-3 space-y-2 text-xs">
                      {analytics.charts.topMissingTech.map((item) => (
                        <div key={item.skill} className="flex items-center justify-between rounded-lg border border-[#EDF0F7] bg-[#FBFCFF] px-3 py-2">
                          <span className="font-semibold text-[#20245B]">{item.skill}</span>
                          <span className="font-bold tabular-nums text-[#3154B8]">{item.count} student(s)</span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="mt-3 text-xs text-[#66739A]">No missing technical skills recorded yet.</p>
                  )}
                </section>

                <section className="rounded-2xl border border-[#DCE3F5] bg-white p-5">
                  <h4 className="text-sm font-bold text-[#20245B]">Top Missing Soft Skills Across Batch</h4>
                  {(analytics?.charts?.topMissingSoft || []).length > 0 ? (
                    <div className="mt-3 space-y-2 text-xs">
                      {analytics.charts.topMissingSoft.map((item) => (
                        <div key={item.skill} className="flex items-center justify-between rounded-lg border border-[#EDF0F7] bg-[#FBFCFF] px-3 py-2">
                          <span className="font-semibold text-[#20245B]">{item.skill}</span>
                          <span className="font-bold tabular-nums text-[#3154B8]">{item.count} student(s)</span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="mt-3 text-xs text-[#66739A]">No missing soft skills recorded yet.</p>
                  )}
                </section>
              </div>
            </>
          )}
        </div>
      )}

      {/* 7. DRIVE & JD MANAGEMENT */}
      {subTab === 'drives-jd' && (
        <section className="rounded-2xl border border-[#DCE3F5] bg-white p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EDF0F7] pb-3">
            <div>
              <h3 className="text-lg font-extrabold text-[#20245B]">Placement Drives &amp; Eligibility Criteria ({drives.length})</h3>
              <p className="text-xs text-[#66739A]">
                Jump directly into JD screening for any drive or open the Institutional Drive Manager to create or edit drives.
              </p>
            </div>
            <button
              type="button"
              onClick={() => navigate('admin/placement-drives')}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#20245B] px-4 py-2 text-xs font-bold text-white"
            >
              <BriefcaseBusiness size={14} /> Open Full Drive Manager
            </button>
          </div>

          {drives.length === 0 ? (
            <p className="py-8 text-center text-xs text-[#66739A]">No placement drives configured yet.</p>
          ) : (
            <div className="grid gap-3 md:grid-cols-2">
              {drives.map((d) => {
                const id = d._id || d.id;
                return (
                  <article key={id} className="rounded-xl border border-[#DCE3F5] bg-[#FBFCFF] p-4 space-y-2 text-xs">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Building2 size={16} className="text-[#3154B8]" />
                        <div>
                          <h4 className="text-sm font-extrabold text-[#20245B]">
                            {d.companyName} — {d.jobRole || d.jobTitle}
                          </h4>
                          <p className="text-[11px] text-[#66739A]">
                            {d.jobType || 'Full-time'} · {d.package || 'Package N/A'} · Status: {d.status}
                          </p>
                        </div>
                      </div>
                    </div>
                    <p className="text-[#252B63]">
                      <b>Eligibility:</b> CGPA ≥ {d.minCGPA ?? 0} · Max Backlogs: {d.maxBacklogs ?? 0} · Courses: {(d.eligibleCourses || []).join(', ') || 'All'}
                      {d.eligibleDepartments?.length ? ` · Dept: ${d.eligibleDepartments.join(', ')}` : ''}
                      {d.graduationYear ? ` · Batch ${d.graduationYear}` : ''}
                    </p>
                    {d.skills?.length > 0 && (
                      <p className="text-[#66739A]">
                        <b>Required Skills:</b> {d.skills.join(', ')}
                      </p>
                    )}
                    <div className="pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          handleSelectScreenDrive(id);
                          setSubTab('jd-screening');
                        }}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#3154B8] px-3 py-1.5 font-bold text-white hover:bg-[#264498]"
                      >
                        <Sparkles size={12} /> Screen Candidates for This Drive
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      )}

      {subTab === 'verification' && <ResumeVerificationPanel />}

      {/* Candidate Detail Modal */}
      <Modal
        isOpen={Boolean(detailCandidate)}
        onClose={() => setDetailCandidate(null)}
        title={detailCandidate?.candidateName || 'Candidate Screening Detail'}
        subtitle={`${detailCandidate?.authorizedStudentId || 'Manual Review'} · ${detailCandidate?.companyName || 'General Screening'}`}
        maxWidth="2xl"
      >
        {detailCandidate && (
          <div className="max-h-[75vh] overflow-y-auto space-y-4 pr-1 text-xs">
            {loadingDetail && (
              <p className="text-[#3154B8] font-semibold">Loading full candidate analysis…</p>
            )}

            <div className="grid gap-3 sm:grid-cols-4">
              <div className="rounded-xl border border-[#DCE3F5] bg-[#F8FAFF] p-3">
                <p className="text-[10px] font-bold uppercase text-[#66739A]">ATS Score (Est.)</p>
                <p className="mt-1 text-2xl font-extrabold tabular-nums text-[#3154B8]">{detailCandidate.atsScore ?? '—'}%</p>
              </div>
              <div className="rounded-xl border border-[#DCE3F5] bg-[#F8FAFF] p-3">
                <p className="text-[10px] font-bold uppercase text-[#66739A]">JD Match %</p>
                <p className="mt-1 text-2xl font-extrabold tabular-nums text-[#20245B]">{detailCandidate.jdMatchScore ?? '—'}%</p>
              </div>
              <div className="rounded-xl border border-[#DCE3F5] bg-[#F8FAFF] p-3">
                <p className="text-[10px] font-bold uppercase text-[#66739A]">Verified CGPA</p>
                <p className="mt-1 text-2xl font-extrabold tabular-nums text-[#20245B]">{detailCandidate.cgpa ?? '—'}</p>
              </div>
              <div className="rounded-xl border border-[#DCE3F5] bg-[#F8FAFF] p-3">
                <p className="text-[10px] font-bold uppercase text-[#66739A]">Official Eligibility</p>
                <p className="mt-1 font-extrabold text-[#20245B]">{detailCandidate.eligibilityStatus}</p>
              </div>
            </div>

            {detailCandidate.eligibilityNotes && (
              <div className="rounded-xl border border-[#DCE3F5] bg-[#FBFCFF] p-3">
                <p className="font-bold text-[#20245B]">Official Eligibility Notes</p>
                <p className="mt-0.5 text-[#66739A]">{detailCandidate.eligibilityNotes}</p>
              </div>
            )}

            {detailCandidate.resumeFeedback && (
              <div className="rounded-xl border border-[#DCE3F5] bg-white p-3">
                <p className="font-bold text-[#20245B]">AI Resume Screening Feedback</p>
                <p className="mt-1 leading-relaxed text-[#252B63]">{detailCandidate.resumeFeedback}</p>
              </div>
            )}

            <div className="grid gap-3 md:grid-cols-2">
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-3">
                <p className="flex items-center gap-1 font-bold text-emerald-900">
                  <CheckCircle2 size={13} /> Matching Skills
                </p>
                <div className="mt-1.5 flex flex-wrap gap-1">
                  {(detailCandidate.matchingSkills || detailCandidate.skills || []).map((s, i) => (
                    <span key={i} className="rounded border border-emerald-200 bg-white px-2 py-0.5 text-[11px] text-emerald-800">{s}</span>
                  ))}
                </div>
              </div>
              <div className="rounded-xl border border-amber-200 bg-amber-50/40 p-3">
                <p className="flex items-center gap-1 font-bold text-amber-900">
                  <ShieldAlert size={13} /> Missing Skills
                </p>
                <div className="mt-1.5 flex flex-wrap gap-1">
                  {(detailCandidate.missingSkills || []).map((s, i) => (
                    <span key={i} className="rounded border border-amber-200 bg-white px-2 py-0.5 text-[11px] text-amber-900">{s}</span>
                  ))}
                </div>
              </div>
            </div>

            {detailCandidate.storedFilePath && (
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() =>
                    api.tpoScreening.downloadCandidateResume(
                      detailCandidate._id || detailCandidate.id,
                      detailCandidate.originalFilename || 'candidate_resume.pdf'
                    )
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#DCE3F5] bg-[#F8FAFF] px-3 py-2 font-bold text-[#20245B] hover:bg-[#EEF0FF]"
                >
                  <Download size={13} /> Download Original Uploaded File
                </button>
              </div>
            )}

            {detailCandidate.extractedText && (
              <div className="rounded-xl border border-[#DCE3F5] bg-[#FBFCFF] p-3">
                <p className="font-bold text-[#20245B]">Extracted Resume Text</p>
                <pre className="mt-1.5 max-h-40 overflow-y-auto whitespace-pre-wrap font-sans text-[11px] text-[#252B63]">
                  {detailCandidate.extractedText}
                </pre>
              </div>
            )}

            {/* Shortlist & Review Notes Form */}
            <div className="rounded-xl border border-[#DCE3F5] bg-white p-4 space-y-3">
              <p className="font-extrabold text-[#20245B]">Shortlist Decision &amp; Internal Coordinator Notes</p>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="font-semibold text-[#252B63]">
                  Shortlist Status
                  <select
                    value={detailStatus}
                    onChange={(e) => setDetailStatus(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-[#DCE3F5] px-2.5 py-2"
                  >
                    <option value="Pending">Pending</option>
                    <option value="Shortlisted">Shortlisted</option>
                    <option value="Hold">Hold</option>
                    <option value="Removed">Removed</option>
                  </select>
                </label>
                <label className="font-semibold text-[#252B63]">
                  Shortlisted Company / Drive
                  <input
                    value={detailCompany}
                    onChange={(e) => setDetailCompany(e.target.value)}
                    placeholder="Company name"
                    className="mt-1 w-full rounded-lg border border-[#DCE3F5] px-2.5 py-2"
                  />
                </label>
              </div>
              <label className="block font-semibold text-[#252B63]">
                Internal Review Notes
                <textarea
                  rows={2}
                  value={detailNotes}
                  onChange={(e) => setDetailNotes(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#DCE3F5] p-2"
                  placeholder="Enter coordinator review remarks..."
                />
              </label>
              <div className="flex justify-end">
                <button
                  type="button"
                  disabled={busySaveDetail}
                  onClick={handleSaveDetailShortlist}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#20245B] px-4 py-2 font-bold text-white disabled:opacity-50"
                >
                  {busySaveDetail ? <LoaderCircle size={13} className="animate-spin" /> : <UserCheck size={13} />}
                  Save Shortlist &amp; Notes
                </button>
              </div>
            </div>

            {/* Portal Notification for Verified Students */}
            {detailCandidate.studentId && (
              <div className="rounded-xl border border-[#DCE3F5] bg-[#F8FAFF] p-4 space-y-2">
                <p className="font-bold text-[#20245B]">Notify Verified Student (In-Portal Alert)</p>
                <div className="flex gap-2">
                  <input
                    value={notifyMsg}
                    onChange={(e) => setNotifyMsg(e.target.value)}
                    placeholder="Optional custom message regarding resume review or shortlist..."
                    className="flex-1 rounded-lg border border-[#DCE3F5] bg-white px-3 py-2"
                  />
                  <button
                    type="button"
                    disabled={busyNotify}
                    onClick={handleNotifyCandidate}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#3154B8] px-3.5 py-2 font-bold text-white disabled:opacity-50"
                  >
                    <Send size={13} /> Send Alert
                  </button>
                </div>
              </div>
            )}

            {/* Audit Trail */}
            {Array.isArray(detailCandidate.auditLogs) && detailCandidate.auditLogs.length > 0 && (
              <div className="rounded-xl border border-[#DCE3F5] bg-white p-3">
                <p className="font-bold text-[#20245B]">Audit Trail</p>
                <div className="mt-1.5 space-y-1 text-[11px] text-[#66739A]">
                  {detailCandidate.auditLogs.map((log, i) => (
                    <p key={i}>
                      <b>{log.action}</b> by {log.actorName || 'Placement Cell'} · {log.details} ({log.createdAt ? new Date(log.createdAt).toLocaleString() : ''})
                    </p>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </Modal>

      {/* Side-by-Side Candidate Comparison Modal */}
      <Modal
        isOpen={compareOpen}
        onClose={() => setCompareOpen(false)}
        title="Side-by-Side Candidate Comparison"
        subtitle={`Comparing ${comparisonCandidates.length} selected candidates`}
        maxWidth="2xl"
      >
        <div className={`grid gap-4 ${comparisonCandidates.length === 3 ? 'md:grid-cols-3' : 'md:grid-cols-2'} text-xs`}>
          {comparisonCandidates.map((c) => (
            <div key={c._id || c.id} className="rounded-xl border border-[#DCE3F5] bg-[#FBFCFF] p-4 space-y-2.5">
              <div>
                <h4 className="text-sm font-extrabold text-[#20245B]">{c.candidateName}</h4>
                <p className="text-[11px] text-[#66739A]">{c.course || '—'} · CGPA: {c.cgpa ?? '—'}</p>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div className="rounded-lg border border-[#DCE3F5] bg-white p-2">
                  <span className="text-[10px] text-[#66739A]">ATS</span>
                  <p className="font-extrabold tabular-nums text-[#3154B8]">{c.atsScore ?? '—'}%</p>
                </div>
                <div className="rounded-lg border border-[#DCE3F5] bg-white p-2">
                  <span className="text-[10px] text-[#66739A]">JD Match</span>
                  <p className="font-extrabold tabular-nums text-[#20245B]">{c.jdMatchScore ?? '—'}%</p>
                </div>
              </div>
              <p><b>Eligibility:</b> {c.eligibilityStatus}</p>
              <div>
                <p className="font-bold text-[#20245B]">Skills</p>
                <p className="mt-0.5 text-[#66739A]">{(c.skills || []).join(', ') || 'None detected'}</p>
              </div>
              <div>
                <p className="font-bold text-amber-900">Missing Skills</p>
                <p className="mt-0.5 text-amber-800">{(c.missingSkills || []).join(', ') || 'None flagged'}</p>
              </div>
              <p><b>Shortlist:</b> {c.shortlistStatus || 'Pending'}</p>
            </div>
          ))}
        </div>
      </Modal>
    </div>
  );
};
