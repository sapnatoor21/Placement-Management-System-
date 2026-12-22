import React, { useEffect, useMemo, useState } from 'react';
import {
  Award,
  Briefcase,
  Building2,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Code2,
  Download,
  Edit3,
  ExternalLink,
  FileText,
  GraduationCap,
  History,
  LoaderCircle,
  RefreshCw,
  Search,
  UserCheck,
  Video,
} from 'lucide-react';
import { api } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { StatusBadge } from '../../components/common/Badge';
import { downloadResumePdf } from '../../utils/resumePdf';

const HISTORY_TABS = [
  { id: 'all', label: 'All Activity' },
  { id: 'applications', label: 'Companies Applied' },
  { id: 'resumes', label: 'Resumes & Versions' },
  { id: 'profile', label: 'Previous Profile Details' },
  { id: 'assessments', label: 'Tests & Interviews' },
];

const formatDate = (val) => {
  if (!val) return '—';
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString(undefined, { day: '2-digit', month: 'short', year: 'numeric' });
};

const formatDateTime = (val) => {
  if (!val) return '—';
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString(undefined, {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
};

export const StudentHistoryPage = ({ onSelectTab = () => {} }) => {
  const { showToast } = useAuth();
  const [activeTab, setActiveTab] = useState('all');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [history, setHistory] = useState(null);
  const [expandedAppId, setExpandedAppId] = useState('');
  const [expandedResumeId, setExpandedResumeId] = useState('');

  const loadHistory = async () => {
    setLoading(true);
    setError('');
    try {
      const data = await api.student.getHistory();
      setHistory(data || {});
    } catch (err) {
      setError(err.message || 'Unable to load your student history.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadHistory();
  }, []);

  const profile = history?.profile || null;
  const profileHistory = Array.isArray(history?.profileHistory) ? history.profileHistory : [];
  const applications = Array.isArray(history?.applications) ? history.applications : [];
  const studioResumes = Array.isArray(history?.studioResumes) ? history.studioResumes : [];
  const uploadedResumes = Array.isArray(history?.uploadedResumes) ? history.uploadedResumes : [];
  const assessments = Array.isArray(history?.assessments) ? history.assessments : [];
  const mockInterviews = Array.isArray(history?.mockInterviews) ? history.mockInterviews : [];
  const codingSubmissions = Array.isArray(history?.codingSubmissions) ? history.codingSubmissions : [];

  const q = search.trim().toLowerCase();

  const filteredApplications = useMemo(() => {
    if (!q) return applications;
    return applications.filter((a) => {
      const company = (a.drive?.companyName || a.companyName || '').toLowerCase();
      const role = (a.drive?.jobRole || a.drive?.jobTitle || a.jobTitle || '').toLowerCase();
      const status = (a.status || '').toLowerCase();
      return company.includes(q) || role.includes(q) || status.includes(q);
    });
  }, [applications, q]);

  const filteredStudioResumes = useMemo(() => {
    if (!q) return studioResumes;
    return studioResumes.filter((r) => {
      const title = (r.title || '').toLowerCase();
      const role = (r.targetRole || '').toLowerCase();
      const method = (r.creationMethod || '').toLowerCase();
      return title.includes(q) || role.includes(q) || method.includes(q);
    });
  }, [studioResumes, q]);

  const filteredUploadedResumes = useMemo(() => {
    if (!q) return uploadedResumes;
    return uploadedResumes.filter((r) => {
      const name = (r.originalName || r.title || '').toLowerCase();
      const skills = (r.extractedSkills || []).join(' ').toLowerCase();
      return name.includes(q) || skills.includes(q);
    });
  }, [uploadedResumes, q]);

  const filteredProfileHistory = useMemo(() => {
    if (!q) return profileHistory;
    return profileHistory.filter((snap) =>
      [
        snap.fullName,
        snap.course,
        snap.semester,
        snap.placementStatus,
        ...(snap.technicalSkills || []),
      ]
        .join(' ')
        .toLowerCase()
        .includes(q)
    );
  }, [profileHistory, q]);

  const handleOpenInStudio = (resumeId) => {
    if (!resumeId) return;
    sessionStorage.setItem('kmv_open_resume_id', resumeId);
    onSelectTab('resume-builder');
  };

  const handleDownloadUploaded = async (item) => {
    try {
      const id = item._id || item.id;
      const token = localStorage.getItem('kmv_placement_auth_token');
      const url = api.resume.getFileUrl(id);
      const response = await fetch(url, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!response.ok) throw new Error('Unable to download file.');
      const blob = await response.blob();
      const blobUrl = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = blobUrl;
      link.download = item.originalName || `${item.title || 'resume'}.${item.fileType || 'pdf'}`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(blobUrl);
    } catch (err) {
      showToast(err.message || 'Unable to download uploaded resume.', 'error');
    }
  };

  const handleDownloadStudioPdf = (item) => {
    if (!item?.data) {
      showToast('Open this resume in Resume Studio to download its PDF.', 'info');
      return;
    }
    downloadResumePdf(item.data, item.title || 'Resume');
  };

  const handleOpenSubmittedResume = async (resumeUrl) => {
    if (!resumeUrl) return;
    if (/^https?:\/\//i.test(resumeUrl)) {
      window.open(resumeUrl, '_blank', 'noopener,noreferrer');
      return;
    }
    try {
      const token = localStorage.getItem('kmv_placement_auth_token');
      const response = await fetch(resumeUrl, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!response.ok) throw new Error('Unable to open submitted resume.');
      const blob = await response.blob();
      const blobUrl = URL.createObjectURL(blob);
      const disp = response.headers.get('content-disposition') || '';
      const match = disp.match(/filename="?([^"]+)"?/i);
      const link = document.createElement('a');
      link.href = blobUrl;
      link.download = match?.[1] || 'submitted_resume.pdf';
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(blobUrl), 1000);
    } catch (err) {
      showToast(err.message || 'Unable to open submitted resume.', 'error');
    }
  };

  if (loading) {
    return (
      <div className="rounded-2xl border border-[#DCE3F5] bg-white p-12 text-center">
        <LoaderCircle size={26} className="mx-auto animate-spin text-[#3154B8]" />
        <p className="mt-2 text-xs font-semibold text-[#66739A]">Loading your placement and academic history...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-center space-y-3">
        <p className="text-sm font-bold text-rose-800">{error}</p>
        <button
          type="button"
          onClick={loadHistory}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#20245B] px-4 py-2 text-xs font-bold text-white"
        >
          <RefreshCw size={13} /> Retry
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <section className="rounded-2xl bg-[#20245B] p-6 text-white shadow-sm">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-lg bg-white/10 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-blue-200">
              <History size={13} /> Complete Student History Archive
            </div>
            <h2 className="mt-2 text-2xl font-extrabold tracking-tight">
              Your Academic Details, Company Applications &amp; Resume Records
            </h2>
            <p className="mt-1 text-xs text-slate-200 max-w-2xl">
              Review your previous profile edits, every company and drive you applied to, all created or uploaded resumes, and your past aptitude and mock interview scores in one place.
            </p>
          </div>
          <button
            type="button"
            onClick={loadHistory}
            className="inline-flex items-center gap-1.5 self-start rounded-xl border border-white/20 bg-white/10 px-3.5 py-2 text-xs font-bold text-white hover:bg-white/20"
          >
            <RefreshCw size={13} /> Refresh History
          </button>
        </div>
      </section>

      {/* Summary Metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl border border-[#DCE3F5] bg-white p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-[#66739A]">Companies Applied</span>
            <Building2 size={16} className="text-[#3154B8]" />
          </div>
          <p className="mt-2 text-2xl font-extrabold tabular-nums text-[#20245B]">{applications.length}</p>
          <p className="mt-0.5 text-[11px] text-[#66739A]">
            {applications.filter((a) => a.status === 'Selected').length} offer(s) ·{' '}
            {applications.filter((a) => ['Shortlisted', 'Written Test', 'Technical Interview', 'HR Interview'].includes(a.status)).length} active pipeline
          </p>
        </div>

        <div className="rounded-2xl border border-[#DCE3F5] bg-white p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-[#66739A]">Saved Resumes</span>
            <FileText size={16} className="text-[#3154B8]" />
          </div>
          <p className="mt-2 text-2xl font-extrabold tabular-nums text-[#20245B]">
            {studioResumes.length + uploadedResumes.length}
          </p>
          <p className="mt-0.5 text-[11px] text-[#66739A]">
            {studioResumes.length} Studio · {uploadedResumes.length} Uploaded files
          </p>
        </div>

        <div className="rounded-2xl border border-[#DCE3F5] bg-white p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-[#66739A]">Profile Revisions</span>
            <UserCheck size={16} className="text-[#3154B8]" />
          </div>
          <p className="mt-2 text-2xl font-extrabold tabular-nums text-[#20245B]">{profileHistory.length}</p>
          <p className="mt-0.5 text-[11px] text-[#66739A]">
            Current CGPA: {profile?.currentCGPA ?? '—'} · {profile?.course || 'Course not set'}
          </p>
        </div>

        <div className="rounded-2xl border border-[#DCE3F5] bg-white p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-[#66739A]">Tests &amp; Mock Interviews</span>
            <Award size={16} className="text-[#3154B8]" />
          </div>
          <p className="mt-2 text-2xl font-extrabold tabular-nums text-[#20245B]">
            {assessments.length + mockInterviews.length}
          </p>
          <p className="mt-0.5 text-[11px] text-[#66739A]">
            {assessments.length} Aptitude · {mockInterviews.length} Mock Interviews
          </p>
        </div>
      </div>

      {/* Filter Tabs & Search */}
      <div className="flex flex-col gap-3 rounded-2xl border border-[#DCE3F5] bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-1.5">
          {HISTORY_TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              className={`rounded-xl px-3 py-2 text-xs font-bold transition-colors ${
                activeTab === t.id
                  ? 'bg-[#20245B] text-white'
                  : 'border border-[#DCE3F5] bg-[#F8FAFF] text-[#20245B] hover:bg-[#EEF0FF]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="relative min-w-[220px]">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#66739A]" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search company, resume, course..."
            className="w-full rounded-xl border border-[#DCE3F5] bg-[#FBFCFF] py-2 pl-9 pr-3 text-xs text-[#20245B] outline-none focus:border-[#3154B8]"
          />
        </div>
      </div>

      {/* 1. COMPANIES APPLIED */}
      {(activeTab === 'all' || activeTab === 'applications') && (
        <section className="rounded-2xl border border-[#DCE3F5] bg-white p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EDF0F7] pb-3">
            <div>
              <h3 className="text-base font-extrabold text-[#20245B]">
                Companies &amp; Placement Drives Applied ({filteredApplications.length})
              </h3>
              <p className="text-xs text-[#66739A]">
                Complete record of drives you applied for, current round status, recruiter remarks, and resume submitted.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onSelectTab('drives')}
              className="text-xs font-bold text-[#3154B8] hover:underline"
            >
              Browse Placement Drives →
            </button>
          </div>

          {filteredApplications.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#DCE3F5] p-8 text-center">
              <Briefcase size={24} className="mx-auto text-slate-300" />
              <p className="mt-2 text-sm font-bold text-[#20245B]">No matching company applications found</p>
              <p className="mt-1 text-xs text-[#66739A]">
                Once you apply to campus drives, the company name, role, package, status timeline, and resume used will appear here.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {filteredApplications.map((app) => {
                const id = app.id || app._id;
                const expanded = expandedAppId === id;
                const companyName = app.drive?.companyName || app.companyName || 'Company';
                const role = app.drive?.jobRole || app.drive?.jobTitle || app.jobTitle || 'Role not specified';
                const ctc = app.drive?.package || app.drive?.ctc || '';
                const location = app.drive?.location || '';
                const jobType = app.drive?.opportunityType || app.drive?.jobType || '';
                return (
                  <div key={id} className="rounded-xl border border-[#DCE3F5] bg-[#FBFCFF] p-4 space-y-2.5">
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-extrabold text-[#20245B]">{companyName}</span>
                          <StatusBadge status={app.status || 'Applied'} />
                          {jobType && (
                            <span className="rounded border border-[#DCE3F5] bg-white px-2 py-0.5 text-[10px] font-bold text-[#66739A]">
                              {jobType}
                            </span>
                          )}
                        </div>
                        <p className="text-xs font-semibold text-[#252B63]">
                          Role: {role}
                          {ctc ? ` · Package: ${ctc}` : ''}
                          {location ? ` · Location: ${location}` : ''}
                        </p>
                        <p className="text-[11px] text-[#66739A] flex flex-wrap items-center gap-x-3 gap-y-1">
                          <span className="inline-flex items-center gap-1">
                            <Calendar size={11} /> Applied: {formatDate(app.appliedAt || app.createdAt)}
                          </span>
                          {app.roundsCleared?.length > 0 && (
                            <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold">
                              <CheckCircle2 size={11} /> Rounds Cleared: {app.roundsCleared.join(', ')}
                            </span>
                          )}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        {app.resumeUrl && (
                          <button
                            type="button"
                            onClick={() => handleOpenSubmittedResume(app.resumeUrl)}
                            className="inline-flex items-center gap-1 rounded-lg border border-[#DCE3F5] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#3154B8] hover:bg-[#EEF0FF]"
                          >
                            Submitted Resume <ExternalLink size={11} />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setExpandedAppId(expanded ? '' : id)}
                          className="inline-flex items-center gap-1 rounded-lg border border-[#DCE3F5] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#20245B]"
                        >
                          {expanded ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                          {expanded ? 'Hide Details' : 'Timeline & Remarks'}
                        </button>
                      </div>
                    </div>

                    {app.recruiterFeedback && (
                      <div className="rounded-lg border border-[#DCE3F5] bg-white px-3 py-2 text-xs text-[#252B63]">
                        <span className="font-bold text-[#20245B]">Recruiter Feedback: </span>
                        {app.recruiterFeedback}
                      </div>
                    )}

                    {expanded && (
                      <div className="border-t border-[#EDF0F7] pt-3 space-y-2 text-xs">
                        {app.nextRound && (app.nextRound.round || app.nextRound.date) && (
                          <div className="rounded-lg border border-blue-200 bg-blue-50/60 p-2.5 text-[#20245B]">
                            <p className="font-bold">Scheduled Interview / Round: {app.nextRound.round || app.nextRound.title}</p>
                            <p className="text-[11px] text-[#252B63]">
                              Date: {formatDate(app.nextRound.date)} {app.nextRound.time ? `at ${app.nextRound.time}` : ''}
                              {app.nextRound.venue ? ` · Venue: ${app.nextRound.venue}` : ''}
                            </p>
                          </div>
                        )}

                        {Array.isArray(app.timeline) && app.timeline.length > 0 ? (
                          <div className="space-y-1.5">
                            <p className="font-bold text-[#20245B]">Status History Timeline</p>
                            {app.timeline.map((step, i) => (
                              <div key={i} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white px-3 py-1.5 border border-[#EDF0F7]">
                                <div>
                                  <span className="font-bold text-[#20245B]">{step.status}</span>
                                  {step.note && <span className="ml-2 text-[#66739A]">— {step.note}</span>}
                                </div>
                                <span className="text-[11px] text-[#66739A]">{formatDateTime(step.date)}</span>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <p className="text-[11px] text-[#66739A]">No extra round timeline logs recorded yet.</p>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* 2. RESUMES & VERSIONS */}
      {(activeTab === 'all' || activeTab === 'resumes') && (
        <section className="rounded-2xl border border-[#DCE3F5] bg-white p-5 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EDF0F7] pb-3">
            <div>
              <h3 className="text-base font-extrabold text-[#20245B]">
                Resumes Created &amp; Uploaded ({filteredStudioResumes.length + filteredUploadedResumes.length})
              </h3>
              <p className="text-xs text-[#66739A]">
                Every Studio resume (with saved versions &amp; ATS scores) and every uploaded PDF/DOCX file preserved in your account.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onSelectTab('resume-builder')}
              className="rounded-xl bg-[#3154B8] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#264498]"
            >
              Open AI CareerCraft Studio
            </button>
          </div>

          {/* Studio Resumes */}
          <div className="space-y-2.5">
            <h4 className="text-xs font-bold uppercase tracking-wider text-[#3154B8]">
              AI CareerCraft Studio Resumes ({filteredStudioResumes.length})
            </h4>
            {filteredStudioResumes.length === 0 ? (
              <p className="text-xs text-[#66739A]">No Studio resumes saved yet.</p>
            ) : (
              <div className="space-y-2.5">
                {filteredStudioResumes.map((r) => {
                  const id = r.id || r._id;
                  const ats = r.latestAnalysis?.estimatedAtsScore;
                  const isOpen = expandedResumeId === id;
                  return (
                    <div key={id} className="rounded-xl border border-[#DCE3F5] bg-[#FBFCFF] p-4 space-y-2">
                      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <FileText size={15} className="text-[#3154B8]" />
                            <span className="text-sm font-extrabold text-[#20245B]">{r.title || 'My Resume'}</span>
                            <span className="rounded border border-[#DCE3F5] bg-white px-2 py-0.5 text-[10px] font-bold text-[#20245B]">
                              {r.creationMethod || 'Self-Made'}
                            </span>
                            <span className="rounded border border-[#DCE3F5] bg-white px-2 py-0.5 text-[10px] font-bold tabular-nums text-[#66739A]">
                              v{r.version || 1}
                            </span>
                            {r.isDraft && (
                              <span className="rounded bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                                Draft
                              </span>
                            )}
                            {ats !== undefined && ats !== null && (
                              <span className="rounded bg-[#EEF0FF] px-2 py-0.5 text-[10px] font-bold text-[#3154B8]">
                                ATS: {ats}%
                              </span>
                            )}
                          </div>
                          <p className="mt-1 text-xs text-[#66739A]">
                            Template: <b className="text-[#252B63]">{r.template || 'ats-classic'}</b>
                            {r.targetRole ? ` · Target Role: ${r.targetRole}` : ''}
                            {` · Updated ${formatDateTime(r.updatedAt || r.createdAt)}`}
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleDownloadStudioPdf(r)}
                            className="inline-flex items-center gap-1 rounded-lg bg-[#3154B8] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#264498]"
                          >
                            <Download size={12} /> PDF
                          </button>
                          <button
                            type="button"
                            onClick={() => handleOpenInStudio(id)}
                            className="inline-flex items-center gap-1 rounded-lg bg-[#20245B] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#171b47]"
                          >
                            <Edit3 size={12} /> Open in Studio
                          </button>
                          {Array.isArray(r.versions) && r.versions.length > 0 && (
                            <button
                              type="button"
                              onClick={() => setExpandedResumeId(isOpen ? '' : id)}
                              className="rounded-lg border border-[#DCE3F5] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#20245B]"
                            >
                              {isOpen ? 'Hide Versions' : `Versions (${r.versions.length})`}
                            </button>
                          )}
                        </div>
                      </div>

                      {isOpen && Array.isArray(r.versions) && (
                        <div className="border-t border-[#EDF0F7] pt-2.5 space-y-1.5 text-xs">
                          {[...r.versions].reverse().map((v) => (
                            <div key={v.version} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#EDF0F7] bg-white px-3 py-1.5">
                              <div>
                                <span className="font-bold text-[#20245B]">v{v.version}</span>
                                <span className="ml-2 text-[#66739A]">{v.note || v.title}</span>
                              </div>
                              <span className="text-[11px] text-[#66739A]">{formatDateTime(v.savedAt)}</span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Uploaded Resume Files */}
          <div className="space-y-2.5 border-t border-[#EDF0F7] pt-4">
            <h4 className="text-xs font-bold uppercase tracking-wider text-[#3154B8]">
              Uploaded Resume Files ({filteredUploadedResumes.length})
            </h4>
            {filteredUploadedResumes.length === 0 ? (
              <p className="text-xs text-[#66739A]">No uploaded resume files found.</p>
            ) : (
              <div className="space-y-2">
                {filteredUploadedResumes.map((u) => {
                  const id = u.id || u._id;
                  return (
                    <div key={id} className="flex flex-col justify-between gap-3 rounded-xl border border-[#DCE3F5] bg-[#FBFCFF] p-3.5 sm:flex-row sm:items-center">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-bold text-[#20245B]">{u.originalName || u.title}</span>
                          <span className="rounded border border-[#DCE3F5] bg-white px-2 py-0.5 text-[10px] font-bold uppercase text-[#66739A]">
                            {u.fileType || 'file'} · v{u.version || 1}
                          </span>
                          {u.approvalStatus && (
                            <span className="rounded border border-[#DCE3F5] bg-white px-2 py-0.5 text-[10px] font-bold text-[#20245B]">
                              {u.approvalStatus}
                            </span>
                          )}
                          {u.atsScore > 0 && (
                            <span className="rounded bg-[#EEF0FF] px-2 py-0.5 text-[10px] font-bold text-[#3154B8]">
                              ATS: {u.atsScore}%
                            </span>
                          )}
                        </div>
                        <p className="mt-1 text-xs text-[#66739A]">
                          Uploaded {formatDateTime(u.createdAt)}
                          {u.extractedSkills?.length > 0 ? ` · Skills: ${u.extractedSkills.slice(0, 6).join(', ')}` : ''}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDownloadUploaded(u)}
                        className="inline-flex items-center gap-1.5 self-start rounded-lg border border-[#DCE3F5] bg-white px-3 py-1.5 text-xs font-bold text-[#20245B] hover:bg-[#EEF0FF]"
                      >
                        <Download size={12} /> Download File
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>
      )}

      {/* 3. PREVIOUS PROFILE DETAILS */}
      {(activeTab === 'all' || activeTab === 'profile') && (
        <section className="rounded-2xl border border-[#DCE3F5] bg-white p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EDF0F7] pb-3">
            <div>
              <h3 className="text-base font-extrabold text-[#20245B]">
                Current &amp; Previous Academic Profile Details ({filteredProfileHistory.length} saved revisions)
              </h3>
              <p className="text-xs text-[#66739A]">
                Tracks your current student record along with automatic snapshots taken whenever you update your CGPA, course, semester, or skills.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onSelectTab('profile')}
              className="text-xs font-bold text-[#3154B8] hover:underline"
            >
              Edit Current Profile →
            </button>
          </div>

          {profile && (
            <div className="rounded-xl border border-[#3154B8]/30 bg-[#F5F7FF] p-4 space-y-2 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 font-extrabold text-[#20245B]">
                  <GraduationCap size={15} className="text-[#3154B8]" /> Current Active Profile
                </span>
                <span className="rounded bg-white px-2 py-0.5 text-[11px] font-bold text-[#3154B8]">
                  {profile.placementStatus || 'Looking for Opportunities'}
                </span>
              </div>
              <div className="grid gap-2 sm:grid-cols-3 text-[#252B63]">
                <p><b>Name:</b> {profile.fullName || history?.user?.name || '—'}</p>
                <p><b>Course &amp; Sem:</b> {[profile.course, profile.semester].filter(Boolean).join(' · ') || '—'}</p>
                <p><b>CGPA / Backlogs:</b> {profile.currentCGPA ?? '—'} · Backlogs: {profile.backlogs ?? 0}</p>
                <p><b>10th / 12th %:</b> {profile.tenthPercentage ?? '—'}% / {profile.twelfthPercentage ?? '—'}%</p>
                <p><b>Projects / Certs:</b> {(profile.projects || []).length} / {(profile.certifications || []).length}</p>
                <p><b>Phone:</b> {profile.phone || '—'}</p>
              </div>
              {(profile.technicalSkills || []).length > 0 && (
                <p className="text-[#252B63]">
                  <b>Skills:</b> {profile.technicalSkills.join(', ')}
                </p>
              )}
            </div>
          )}

          {filteredProfileHistory.length === 0 ? (
            <p className="rounded-xl border border-dashed border-[#DCE3F5] p-5 text-center text-xs text-[#66739A]">
              No previous profile edits recorded yet. Whenever you update your academic details, CGPA, or skills in <b>My Profile</b>, your previous details will automatically be archived here.
            </p>
          ) : (
            <div className="space-y-2.5">
              {filteredProfileHistory.map((snap, idx) => (
                <div key={idx} className="rounded-xl border border-[#DCE3F5] bg-[#FBFCFF] p-4 space-y-1.5 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 font-bold text-[#20245B]">
                      <Clock size={13} className="text-[#66739A]" /> Previous Snapshot #{filteredProfileHistory.length - idx}
                    </span>
                    <span className="text-[11px] text-[#66739A]">Recorded prior to update on {formatDateTime(snap.updatedAt)}</span>
                  </div>
                  <div className="grid gap-2 sm:grid-cols-3 text-[#252B63]">
                    <p><b>Name:</b> {snap.fullName || '—'}</p>
                    <p><b>Course &amp; Sem:</b> {[snap.course, snap.semester].filter(Boolean).join(' · ') || '—'}</p>
                    <p><b>CGPA / Backlogs:</b> {snap.currentCGPA ?? '—'} · Backlogs: {snap.backlogs ?? 0}</p>
                    <p><b>10th / 12th %:</b> {snap.tenthPercentage ?? '—'}% / {snap.twelfthPercentage ?? '—'}%</p>
                    <p><b>Projects / Certs:</b> {snap.projectsCount ?? 0} / {snap.certificationsCount ?? 0}</p>
                    <p><b>Status:</b> {snap.placementStatus || '—'}</p>
                  </div>
                  {Array.isArray(snap.technicalSkills) && snap.technicalSkills.length > 0 && (
                    <p className="text-[#66739A]">
                      <b className="text-[#252B63]">Skills at that time:</b> {snap.technicalSkills.join(', ')}
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* 4. TESTS & MOCK INTERVIEWS */}
      {(activeTab === 'all' || activeTab === 'assessments') && (
        <section className="rounded-2xl border border-[#DCE3F5] bg-white p-5 space-y-5">
          <div className="border-b border-[#EDF0F7] pb-3">
            <h3 className="text-base font-extrabold text-[#20245B]">
              Aptitude Practice, Mock Interviews &amp; Coding History
            </h3>
            <p className="text-xs text-[#66739A]">
              Historical diagnostic scores and AI interview evaluation records.
            </p>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <div className="space-y-2.5">
              <h4 className="text-xs font-bold uppercase tracking-wider text-[#3154B8]">
                Aptitude Practice Results ({assessments.length})
              </h4>
              {assessments.length === 0 ? (
                <p className="text-xs text-[#66739A]">No aptitude attempts recorded yet.</p>
              ) : (
                <div className="space-y-2">
                  {assessments.slice(0, 10).map((a, idx) => (
                    <div key={a._id || idx} className="flex items-center justify-between rounded-xl border border-[#DCE3F5] bg-[#FBFCFF] px-3.5 py-2.5 text-xs">
                      <div>
                        <p className="font-bold text-[#20245B]">{a.title || 'Aptitude Practice Test'}</p>
                        <p className="text-[11px] text-[#66739A]">{formatDateTime(a.completedAt || a.createdAt)}</p>
                      </div>
                      <div className="text-right tabular-nums">
                        <p className="font-extrabold text-[#3154B8]">{a.percentage ?? 0}%</p>
                        <p className="text-[11px] text-[#66739A]">{a.score}/{a.totalMarks}</p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="space-y-2.5">
              <h4 className="text-xs font-bold uppercase tracking-wider text-[#3154B8]">
                Simulated Mock Interview Evaluations ({mockInterviews.length})
              </h4>
              {mockInterviews.length === 0 ? (
                <p className="text-xs text-[#66739A]">No mock interview sessions evaluated yet.</p>
              ) : (
                <div className="space-y-2">
                  {mockInterviews.slice(0, 10).map((m, idx) => (
                    <div key={m._id || idx} className="rounded-xl border border-[#DCE3F5] bg-[#FBFCFF] px-3.5 py-2.5 text-xs space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1 font-bold text-[#20245B]">
                          <Video size={12} className="text-[#3154B8]" />
                          {[m.role, m.company].filter(Boolean).join(' · ') || 'Interview Practice'}
                        </span>
                        <span className="rounded bg-[#EEF0FF] px-2 py-0.5 font-bold tabular-nums text-[#3154B8]">
                          {m.evaluation?.accuracyPercentage ?? m.evaluation?.score ?? 0}%
                        </span>
                      </div>
                      <p className="line-clamp-1 text-[#252B63]">{m.question}</p>
                      <p className="text-[11px] text-[#66739A]">{formatDateTime(m.createdAt)}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {codingSubmissions.length > 0 && (
            <div className="border-t border-[#EDF0F7] pt-4 space-y-2">
              <h4 className="text-xs font-bold uppercase tracking-wider text-[#3154B8]">
                Coding Submissions ({codingSubmissions.length})
              </h4>
              <div className="grid gap-2 sm:grid-cols-2">
                {codingSubmissions.slice(0, 8).map((c, idx) => (
                  <div key={c._id || idx} className="flex items-center justify-between rounded-xl border border-[#DCE3F5] bg-[#FBFCFF] px-3 py-2 text-xs">
                    <span className="inline-flex items-center gap-1.5 font-bold text-[#20245B]">
                      <Code2 size={13} className="text-[#3154B8]" /> {c.problemId}
                    </span>
                    <span className="text-[11px] font-semibold text-[#66739A]">
                      {c.verdict || c.status} · {formatDate(c.createdAt)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      )}
    </div>
  );
};

export default StudentHistoryPage;
