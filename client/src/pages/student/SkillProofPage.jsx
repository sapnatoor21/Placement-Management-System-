import React, { useEffect, useMemo, useState } from 'react';
import {
  ShieldCheck,
  Award,
  Plus,
  Upload,
  ExternalLink,
  Trash2,
  Edit3,
  Play,
  FileCheck2,
  Clock,
  CheckCircle2,
  AlertCircle,
  BookOpen,
} from 'lucide-react';
import { api } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { SkillPassportView } from '../../components/skillproof/SkillPassportView';
import { AssessmentPlayer } from '../../components/skillproof/AssessmentPlayer';
import { PdfViewerModal } from '../../components/common/PdfViewerModal';

const EMPTY_SKILL_FORM = {
  skillName: '',
  category: 'Programming',
  proficiencyLevel: 'Intermediate',
  description: '',
  relatedProject: '',
  githubUrl: '',
  demoUrl: '',
  documentUrl: '',
  documentName: '',
};

function statusTone(status) {
  if (status === 'Verified') return 'text-emerald-700 bg-emerald-50 border-emerald-200';
  if (status === 'Evidence Submitted' || status === 'Assessment Pending') {
    return 'text-amber-700 bg-amber-50 border-amber-200';
  }
  if (status === 'Needs Improvement' || status === 'Expired') {
    return 'text-rose-700 bg-rose-50 border-rose-200';
  }
  return 'text-slate-700 bg-slate-100 border-slate-200';
}

export const SkillProofPage = () => {
  const { showToast } = useAuth();
  const [activeTab, setActiveTab] = useState('overview');
  const [loading, setLoading] = useState(true);
  const [dashboard, setDashboard] = useState(null);
  const [assessments, setAssessments] = useState([]);
  const [passportData, setPassportData] = useState(null);

  const [playerConfig, setPlayerConfig] = useState(null);
  const [skillFormOpen, setSkillFormOpen] = useState(false);
  const [editingSkillId, setEditingSkillId] = useState(null);
  const [skillForm, setSkillForm] = useState(EMPTY_SKILL_FORM);
  const [customSkillMode, setCustomSkillMode] = useState(false);
  const [uploadingFile, setUploadingFile] = useState(false);
  const [savingSkill, setSavingSkill] = useState(false);
  const [previewDoc, setPreviewDoc] = useState(null);

  const loadAll = async () => {
    setLoading(true);
    try {
      const [dash, assessList, pass] = await Promise.all([
        api.skillProof.getDashboard(),
        api.skillProof.getAssessments(),
        api.skillProof.getPassport(),
      ]);
      setDashboard(dash);
      setAssessments(Array.isArray(assessList) ? assessList : []);
      setPassportData(pass);
    } catch (err) {
      showToast?.(err.message || 'Unable to load SkillProof workspace.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const categories = dashboard?.categories || [];
  const selectedCategoryObj = useMemo(
    () => categories.find((c) => c.name === skillForm.category),
    [categories, skillForm.category]
  );

  const platformAssessments = useMemo(
    () => assessments.filter((a) => a.assessmentKind === 'platform_standard'),
    [assessments]
  );
  const companyAssessments = useMemo(
    () => assessments.filter((a) => a.assessmentKind !== 'platform_standard'),
    [assessments]
  );

  const openNewSkillForm = () => {
    setEditingSkillId(null);
    const defaultCat = categories[0]?.name || 'Programming';
    setSkillForm({ ...EMPTY_SKILL_FORM, category: defaultCat });
    setCustomSkillMode(false);
    setSkillFormOpen(true);
  };

  const openEditSkillForm = (skill) => {
    setEditingSkillId(skill._id);
    const cat = categories.find((c) => c.name === skill.category);
    const inCatalog = Boolean(cat && (cat.skills || []).includes(skill.skillName));
    setCustomSkillMode(!inCatalog);
    setSkillForm({
      skillName: skill.skillName || '',
      category: skill.category || 'Programming',
      proficiencyLevel: skill.proficiencyLevel || 'Intermediate',
      description: skill.description || '',
      relatedProject: skill.relatedProject || '',
      githubUrl: skill.githubUrl || '',
      demoUrl: skill.demoUrl || '',
      documentUrl: skill.documentUrl || '',
      documentName: skill.documentName || '',
    });
    setSkillFormOpen(true);
  };

  const handleEvidenceFileUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingFile(true);
    try {
      const res = await api.skillProof.uploadEvidenceFile(file);
      setSkillForm((prev) => ({
        ...prev,
        documentUrl: res.documentUrl,
        documentName: res.documentName,
      }));
      showToast?.(`Uploaded evidence: ${res.documentName}`, 'success');
    } catch (err) {
      showToast?.(err.message || 'Evidence file upload failed.', 'error');
    } finally {
      setUploadingFile(false);
    }
  };

  const handleSaveSkill = async (e) => {
    e.preventDefault();
    if (!skillForm.skillName.trim()) {
      showToast?.('Please select or enter a skill name.', 'error');
      return;
    }
    setSavingSkill(true);
    try {
      if (editingSkillId) {
        await api.skillProof.updateSkill(editingSkillId, skillForm);
        showToast?.('Skill evidence updated.', 'success');
      } else {
        await api.skillProof.addSkill(skillForm);
        showToast?.(
          'Skill saved. Self-declared skills require assessment or recruiter review to become Verified.',
          'success'
        );
      }
      setSkillFormOpen(false);
      await loadAll();
    } catch (err) {
      showToast?.(err.message || 'Could not save skill.', 'error');
    } finally {
      setSavingSkill(false);
    }
  };

  const handleDeleteSkill = async (id, name) => {
    try {
      await api.skillProof.deleteSkill(id);
      showToast?.(`Removed "${name}" from your SkillProof list.`, 'info');
      await loadAll();
    } catch (err) {
      showToast?.(err.message || 'Could not delete skill.', 'error');
    }
  };

  const handleDownloadProtectedEvidence = async (url, fallbackName = 'evidence') => {
    try {
      const token = localStorage.getItem('kmv_placement_auth_token');
      const res = await fetch(url, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!res.ok) throw new Error('Unable to download file.');
      const blob = await res.blob();
      const objUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = objUrl;
      a.download = fallbackName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(objUrl);
    } catch (err) {
      showToast?.(err.message || 'Unable to download evidence file.', 'error');
    }
  };

  if (playerConfig) {
    return (
      <AssessmentPlayer
        assessmentId={playerConfig.assessmentId}
        initialAttemptId={playerConfig.attemptId || null}
        showToast={showToast}
        onExit={() => {
          setPlayerConfig(null);
          loadAll();
        }}
        onCompleted={() => {
          loadAll();
        }}
      />
    );
  }

  if (loading && !dashboard) {
    return (
      <div className="rounded-xl border border-[#DCE3F5] bg-white p-12 text-center text-xs text-[#66739A]">
        Loading SkillProof ecosystem...
      </div>
    );
  }

  const summary = dashboard?.summary || {};
  const skills = dashboard?.skills || [];
  const recentActivity = dashboard?.recentActivity || [];
  const assessmentScores = dashboard?.assessmentScores || [];

  const tabs = [
    { id: 'overview', label: 'Overview & Stats' },
    { id: 'skills', label: `My Skills & Evidence (${skills.length})` },
    { id: 'assessments', label: `Assessments (${assessments.length})` },
    { id: 'passport', label: 'Skill Passport' },
  ];

  const renderAssessmentCard = (a) => {
    const attemptsUsed = a.attemptsUsed || 0;
    const maxAttempts = a.allowedAttempts || 1;
    const deadlinePassed = a.deadline && new Date(a.deadline).getTime() < Date.now();
    const canStart = Boolean(a.activeAttemptId) || (!deadlinePassed && attemptsUsed < maxAttempts);

    return (
      <div
        key={String(a._id)}
        className="rounded-xl border border-[#DCE3F5] bg-white p-5 flex flex-col justify-between gap-4"
      >
        <div className="space-y-2">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#3154B8]">
                {a.assessmentKind === 'platform_standard'
                  ? 'Platform Standard Assessment'
                  : a.companyName || 'Company Assessment'}
              </p>
              <h4 className="mt-0.5 text-base font-bold text-[#20245B]">{a.title}</h4>
            </div>
            <span className="rounded-md border border-[#DCE3F5] bg-[#F5F6FF] px-2 py-0.5 text-[11px] font-semibold text-[#20245B] whitespace-nowrap shrink-0">
              {a.difficulty}
            </span>
          </div>
          <p className="text-xs text-[#66739A]">
            Target Skill: <strong className="text-[#20245B]">{a.targetSkill}</strong>
            {a.jobRole ? ` · Role: ${a.jobRole}` : ''}
          </p>
          {a.description && <p className="text-xs text-[#46527F] line-clamp-2">{a.description}</p>}
          <p className="text-xs text-[#66739A] tabular-nums">
            {a.durationMinutes} mins · {a.questionCount || a.questionIds?.length || 0} questions · Pass {a.passingPercentage}% · Attempts {attemptsUsed}/{maxAttempts}
          </p>
          {a.deadline && (
            <p className={`text-[11px] tabular-nums ${deadlinePassed ? 'text-rose-600 font-semibold' : 'text-[#7380A2]'}`}>
              Deadline: {new Date(a.deadline).toLocaleString()} {deadlinePassed ? '(Closed)' : ''}
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#EDF0F7] pt-3">
          <div className="text-xs tabular-nums">
            {a.bestPercentage !== null && a.bestPercentage !== undefined ? (
              <span className="font-bold text-emerald-700">Best Score: {a.bestPercentage}%</span>
            ) : a.latestStatus === 'evaluation_failed' ? (
              <span className="font-semibold text-rose-700">Evaluation Failed</span>
            ) : a.latestStatus === 'pending_manual_review' || a.latestStatus === 'processing' ? (
              <span className="font-semibold text-amber-700">Evaluation Processing</span>
            ) : (
              <span className="text-[#7380A2]">Not attempted yet</span>
            )}
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {a.latestAttemptId && !a.activeAttemptId && (
              <button
                type="button"
                onClick={() => setPlayerConfig({ assessmentId: a._id, attemptId: a.latestAttemptId })}
                className="rounded-lg border border-[#DCE3F5] px-3 py-1.5 text-xs font-semibold text-[#20245B] hover:bg-[#F5F6FF] whitespace-nowrap shrink-0"
              >
                View Result
              </button>
            )}
            <button
              type="button"
              disabled={!canStart}
              onClick={() =>
                setPlayerConfig({
                  assessmentId: a._id,
                  attemptId: a.activeAttemptId || null,
                })
              }
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#3154B8] px-3.5 py-1.5 text-xs font-bold text-white hover:bg-[#263B91] disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <Play size={13} />
              {a.activeAttemptId ? 'Resume Attempt' : attemptsUsed > 0 ? 'Retake' : 'Start Assessment'}
            </button>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#DCE3F5] pb-3">
        <div className="flex flex-wrap items-center gap-2">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              className={`rounded-lg px-4 py-2 text-xs font-bold whitespace-nowrap shrink-0 ${
                activeTab === t.id
                  ? 'bg-[#20245B] text-white'
                  : 'border border-[#DCE3F5] bg-white text-[#46527F] hover:bg-[#F5F6FF]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={() => {
            setActiveTab('skills');
            openNewSkillForm();
          }}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#3154B8] px-4 py-2 text-xs font-bold text-white hover:bg-[#263B91] whitespace-nowrap shrink-0"
        >
          <Plus size={14} /> Add Skill & Evidence
        </button>
      </div>

      {activeTab === 'overview' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <div className="rounded-xl border border-[#DCE3F5] bg-white p-5">
              <p className="text-xs font-semibold text-[#66739A]">Total Skills Added</p>
              <p className="mt-2 text-3xl font-extrabold text-[#20245B] tabular-nums">{summary.totalSkills ?? 0}</p>
              <p className="mt-1 text-[11px] text-[#7380A2] tabular-nums">
                {summary.selfDeclaredCount ?? 0} self-declared
              </p>
            </div>
            <div className="rounded-xl border border-[#DCE3F5] bg-white p-5">
              <p className="text-xs font-semibold text-[#66739A]">Verified Skills</p>
              <p className="mt-2 text-3xl font-extrabold text-emerald-700 tabular-nums">{summary.verifiedCount ?? 0}</p>
              <p className="mt-1 text-[11px] text-[#7380A2] tabular-nums">
                {summary.verificationProgressPct ?? 0}% verified rate
              </p>
            </div>
            <div className="rounded-xl border border-[#DCE3F5] bg-white p-5">
              <p className="text-xs font-semibold text-[#66739A]">Awaiting Verification</p>
              <p className="mt-2 text-3xl font-extrabold text-amber-700 tabular-nums">
                {summary.awaitingVerificationCount ?? 0}
              </p>
              <p className="mt-1 text-[11px] text-[#7380A2] tabular-nums">
                {summary.needsImprovementCount ?? 0} needs improvement
              </p>
            </div>
            <div className="rounded-xl border border-[#DCE3F5] bg-white p-5">
              <p className="text-xs font-semibold text-[#66739A]">Completed Assessments</p>
              <p className="mt-2 text-3xl font-extrabold text-[#3154B8] tabular-nums">
                {summary.completedAssessmentsCount ?? 0}
              </p>
              <p className="mt-1 text-[11px] text-[#7380A2] tabular-nums">
                Avg score {summary.averageScore ?? 0}% · {summary.completedCompanyAssessmentsCount ?? 0} company
              </p>
            </div>
          </div>

          <div className="rounded-xl border border-[#DCE3F5] bg-white p-5">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-[#20245B]">Skill Verification Progress</h3>
                <p className="text-xs text-[#66739A]">
                  Skills only receive Verified status after passing a SkillProof assessment or recruiter/admin practical verification.
                </p>
              </div>
              <span className="text-sm font-extrabold text-[#3154B8] tabular-nums">
                {summary.verificationProgressPct ?? 0}%
              </span>
            </div>
            <div className="mt-3 h-2.5 w-full overflow-hidden rounded-full bg-[#EDF0F7]">
              <div
                className="h-full bg-[#3154B8] transition-all"
                style={{ width: `${Math.min(100, summary.verificationProgressPct || 0)}%` }}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="lg:col-span-6 rounded-xl border border-[#DCE3F5] bg-white p-5 space-y-4">
              <div className="flex items-center justify-between border-b border-[#EDF0F7] pb-3">
                <h3 className="text-sm font-bold text-[#20245B]">Recent Assessment Scores</h3>
                <button
                  type="button"
                  onClick={() => setActiveTab('assessments')}
                  className="text-xs font-bold text-[#3154B8] hover:underline"
                >
                  Open Assessments
                </button>
              </div>
              {assessmentScores.length === 0 ? (
                <p className="py-8 text-center text-xs text-[#66739A]">
                  No completed assessments yet. Start a Platform Standard or Company assessment to verify your skills.
                </p>
              ) : (
                <div className="divide-y divide-[#EDF0F7]">
                  {assessmentScores.map((sc) => (
                    <div key={sc._id} className="py-3 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate text-xs font-bold text-[#20245B]">{sc.title}</p>
                        <p className="text-[11px] text-[#66739A]">
                          {sc.targetSkill} · {sc.companyName || 'Platform Standard'}
                        </p>
                      </div>
                      <div className="flex items-center gap-3 shrink-0">
                        <div className="text-right tabular-nums">
                          <p className={`text-xs font-bold ${sc.status === 'evaluation_failed' ? 'text-rose-700' : sc.status === 'pending_manual_review' || sc.status === 'processing' ? 'text-amber-700' : sc.passed ? 'text-emerald-700' : 'text-rose-700'}`}>
                            {sc.status === 'evaluation_failed'
                              ? 'Evaluation Failed'
                              : sc.status === 'pending_manual_review' || sc.status === 'processing'
                              ? 'Evaluation Processing'
                              : sc.passed
                              ? `Verified · ${sc.percentage}%`
                              : `Not Passed · ${sc.percentage}%`}
                          </p>
                          <p className="text-[10px] text-[#7380A2]">
                            {sc.totalScore}/{sc.maxMarks}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setPlayerConfig({ assessmentId: sc.assessmentId, attemptId: sc._id })}
                          className="rounded-lg border border-[#DCE3F5] px-2.5 py-1 text-[11px] font-semibold text-[#20245B] hover:bg-[#F5F6FF]"
                        >
                          Details
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="lg:col-span-6 rounded-xl border border-[#DCE3F5] bg-white p-5 space-y-4">
              <div className="flex items-center justify-between border-b border-[#EDF0F7] pb-3">
                <h3 className="text-sm font-bold text-[#20245B]">Recent Verification Activity</h3>
                <button
                  type="button"
                  onClick={() => setActiveTab('passport')}
                  className="text-xs font-bold text-[#3154B8] hover:underline"
                >
                  Open Passport
                </button>
              </div>
              {recentActivity.length === 0 ? (
                <p className="py-8 text-center text-xs text-[#66739A]">No verification activity logged yet.</p>
              ) : (
                <div className="divide-y divide-[#EDF0F7]">
                  {recentActivity.slice(0, 8).map((log, i) => (
                    <div key={String(log._id || i)} className="py-2.5 flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-[#20245B]">
                          {log.skillName} · {log.action}
                        </p>
                        <p className="text-[11px] text-[#66739A]">
                          Status: {log.status}
                          {log.companyName ? ` · ${log.companyName}` : ''}
                          {log.percentage != null ? ` · ${log.percentage}%` : ''}
                        </p>
                      </div>
                      <span className="text-[11px] text-[#7380A2] whitespace-nowrap tabular-nums">
                        {new Date(log.createdAt).toLocaleDateString()}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {activeTab === 'skills' && (
        <div className="space-y-6">
          {skillFormOpen && (
            <form onSubmit={handleSaveSkill} className="rounded-xl border border-[#3154B8]/40 bg-white p-6 space-y-4">
              <div className="flex items-center justify-between border-b border-[#EDF0F7] pb-3">
                <div>
                  <h3 className="text-base font-bold text-[#20245B]">
                    {editingSkillId ? 'Update Skill & Evidence' : 'Add Skill & Supporting Evidence'}
                  </h3>
                  <p className="text-xs text-[#66739A]">
                    Self-declared skills remain unverified until you pass a SkillProof assessment or a recruiter/admin verifies your evidence.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSkillFormOpen(false)}
                  className="text-xs font-semibold text-[#66739A] hover:text-[#20245B]"
                >
                  Cancel
                </button>
              </div>

              <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                <label className="text-xs font-semibold text-[#46527F]">
                  Category
                  <select
                    value={skillForm.category}
                    disabled={Boolean(editingSkillId)}
                    onChange={(e) => {
                      const catName = e.target.value;
                      setSkillForm((prev) => ({ ...prev, category: catName, skillName: '' }));
                    }}
                    className="mt-1 w-full rounded-lg border border-[#DCE3F5] px-3 py-2 text-xs"
                  >
                    {categories.map((c) => (
                      <option key={c._id || c.name} value={c.name}>
                        {c.name}
                      </option>
                    ))}
                    {!categories.some((c) => c.name === 'Other') && <option value="Other">Other</option>}
                  </select>
                </label>

                <div className="text-xs font-semibold text-[#46527F]">
                  <div className="flex items-center justify-between">
                    <span>Skill Name *</span>
                    {!editingSkillId && (
                      <button
                        type="button"
                        onClick={() => setCustomSkillMode((v) => !v)}
                        className="text-[11px] text-[#3154B8] hover:underline"
                      >
                        {customSkillMode ? 'Pick from catalog' : 'Enter custom skill'}
                      </button>
                    )}
                  </div>
                  {customSkillMode || !selectedCategoryObj?.skills?.length || editingSkillId ? (
                    <input
                      type="text"
                      required
                      disabled={Boolean(editingSkillId)}
                      value={skillForm.skillName}
                      onChange={(e) => setSkillForm((p) => ({ ...p, skillName: e.target.value }))}
                      placeholder="e.g., Python, SQL, React"
                      className="mt-1 w-full rounded-lg border border-[#DCE3F5] px-3 py-2 text-xs"
                    />
                  ) : (
                    <select
                      required
                      value={skillForm.skillName}
                      onChange={(e) => setSkillForm((p) => ({ ...p, skillName: e.target.value }))}
                      className="mt-1 w-full rounded-lg border border-[#DCE3F5] px-3 py-2 text-xs"
                    >
                      <option value="">Select skill...</option>
                      {selectedCategoryObj.skills.map((sk) => (
                        <option key={sk} value={sk}>
                          {sk}
                        </option>
                      ))}
                    </select>
                  )}
                </div>

                <label className="text-xs font-semibold text-[#46527F]">
                  Proficiency Level
                  <select
                    value={skillForm.proficiencyLevel}
                    onChange={(e) => setSkillForm((p) => ({ ...p, proficiencyLevel: e.target.value }))}
                    className="mt-1 w-full rounded-lg border border-[#DCE3F5] px-3 py-2 text-xs"
                  >
                    <option value="Beginner">Beginner</option>
                    <option value="Intermediate">Intermediate</option>
                    <option value="Advanced">Advanced</option>
                    <option value="Expert">Expert</option>
                  </select>
                </label>
              </div>

              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <label className="text-xs font-semibold text-[#46527F]">
                  Related Project Title
                  <input
                    type="text"
                    value={skillForm.relatedProject}
                    onChange={(e) => setSkillForm((p) => ({ ...p, relatedProject: e.target.value }))}
                    placeholder="e.g., Campus Placement Analytics Dashboard"
                    className="mt-1 w-full rounded-lg border border-[#DCE3F5] px-3 py-2 text-xs"
                  />
                </label>
                <label className="text-xs font-semibold text-[#46527F]">
                  Description / Practical Summary
                  <input
                    type="text"
                    value={skillForm.description}
                    onChange={(e) => setSkillForm((p) => ({ ...p, description: e.target.value }))}
                    placeholder="Describe what you built or solved with this skill"
                    className="mt-1 w-full rounded-lg border border-[#DCE3F5] px-3 py-2 text-xs"
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                <label className="text-xs font-semibold text-[#46527F]">
                  GitHub Repository URL
                  <input
                    type="url"
                    value={skillForm.githubUrl}
                    onChange={(e) => setSkillForm((p) => ({ ...p, githubUrl: e.target.value }))}
                    placeholder="https://github.com/..."
                    className="mt-1 w-full rounded-lg border border-[#DCE3F5] px-3 py-2 text-xs"
                  />
                </label>
                <label className="text-xs font-semibold text-[#46527F]">
                  Live Demo / Portfolio URL
                  <input
                    type="url"
                    value={skillForm.demoUrl}
                    onChange={(e) => setSkillForm((p) => ({ ...p, demoUrl: e.target.value }))}
                    placeholder="https://..."
                    className="mt-1 w-full rounded-lg border border-[#DCE3F5] px-3 py-2 text-xs"
                  />
                </label>
                <div className="text-xs font-semibold text-[#46527F]">
                  <span>Upload Certificate / Evidence (PDF/PNG/ZIP)</span>
                  <div className="mt-1 flex items-center gap-2">
                    <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#DCE3F5] bg-[#F5F6FF] px-3 py-2 text-xs font-semibold text-[#20245B] hover:bg-[#E8EDFF]">
                      <Upload size={13} />
                      <span>{uploadingFile ? 'Uploading...' : 'Choose File'}</span>
                      <input type="file" className="hidden" onChange={handleEvidenceFileUpload} />
                    </label>
                    {skillForm.documentName && (
                      <span className="truncate text-[11px] text-emerald-700">{skillForm.documentName}</span>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setSkillFormOpen(false)}
                  className="rounded-lg border border-[#DCE3F5] px-4 py-2 text-xs font-semibold text-[#46527F]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingSkill || uploadingFile}
                  className="rounded-lg bg-[#3154B8] px-5 py-2 text-xs font-bold text-white hover:bg-[#263B91] disabled:opacity-50"
                >
                  {savingSkill ? 'Saving...' : editingSkillId ? 'Save Changes' : 'Save Skill'}
                </button>
              </div>
            </form>
          )}

          {skills.length === 0 ? (
            <div className="rounded-xl border border-[#DCE3F5] bg-white p-12 text-center space-y-3">
              <Award className="mx-auto h-9 w-9 text-[#3154B8]" />
              <h3 className="text-base font-bold text-[#20245B]">Start Building Your SkillProof Portfolio</h3>
              <p className="mx-auto max-w-md text-xs text-[#66739A]">
                Add your programming, data, or domain skills along with GitHub links or project certificates, then verify them through Platform Standard or Company assessments.
              </p>
              <button
                type="button"
                onClick={openNewSkillForm}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#3154B8] px-4 py-2 text-xs font-bold text-white"
              >
                <Plus size={14} /> Add Your First Skill
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {skills.map((skill) => {
                const matchingAssess = assessments.find(
                  (a) => String(a.targetSkill || '').toLowerCase() === String(skill.skillName || '').toLowerCase()
                );
                return (
                  <div key={String(skill._id)} className="rounded-xl border border-[#DCE3F5] bg-white p-5 space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <h4 className="text-base font-bold text-[#20245B]">{skill.skillName}</h4>
                        <p className="text-xs text-[#66739A]">
                          {skill.category} · {skill.proficiencyLevel}
                        </p>
                      </div>
                      <span
                        className={`rounded-md border px-2.5 py-1 text-[11px] font-bold whitespace-nowrap shrink-0 ${statusTone(
                          skill.verificationStatus
                        )}`}
                      >
                        {skill.verificationStatus}
                      </span>
                    </div>

                    {skill.description && <p className="text-xs text-[#46527F]">{skill.description}</p>}
                    {skill.relatedProject && (
                      <p className="text-xs text-[#20245B]">
                        <span className="font-semibold">Project:</span> {skill.relatedProject}
                      </p>
                    )}

                    {(skill.githubUrl || skill.demoUrl || skill.documentUrl) && (
                      <div className="flex flex-wrap items-center gap-3 text-xs">
                        {skill.githubUrl && (
                          <a
                            href={skill.githubUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 font-semibold text-[#3154B8] hover:underline"
                          >
                            GitHub <ExternalLink size={12} />
                          </a>
                        )}
                        {skill.demoUrl && (
                          <a
                            href={skill.demoUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 font-semibold text-[#3154B8] hover:underline"
                          >
                            Live Demo <ExternalLink size={12} />
                          </a>
                        )}
                        {skill.documentUrl && (
                          <button
                            type="button"
                            onClick={() => {
                              const name = skill.documentName || 'evidence.pdf';
                              const lower = name.toLowerCase();
                              const isPreviewable = /\.(pdf|png|jpe?g|gif|webp)$/i.test(lower);
                              if (isPreviewable) {
                                setPreviewDoc({
                                  url: skill.documentUrl,
                                  title: `${skill.skillName} — Evidence`,
                                  filename: name,
                                  fileType: lower.endsWith('.pdf') ? 'pdf' : 'image',
                                });
                              } else {
                                handleDownloadProtectedEvidence(skill.documentUrl, name);
                              }
                            }}
                            className="inline-flex items-center gap-1 font-semibold text-[#3154B8] hover:underline"
                          >
                            <FileCheck2 size={12} /> {skill.documentName || 'Evidence File'}
                          </button>
                        )}
                      </div>
                    )}

                    {skill.verificationStatus === 'Verified' && (
                      <div className="rounded-lg bg-emerald-50 border border-emerald-200 px-3 py-2 text-xs text-emerald-800 tabular-nums space-y-0.5">
                        <p>
                          Verified via {skill.assessmentTitle || skill.verificationSource?.replace('_', ' ')}
                          {skill.companyName ? ` (${skill.companyName})` : ''}
                          {skill.percentage != null ? ` · ${skill.percentage}%` : ''}
                        </p>
                        {skill.certificateId && (
                          <p className="font-mono text-[11px] font-semibold text-emerald-900">
                            Badge ID: {skill.certificateId}
                          </p>
                        )}
                      </div>
                    )}

                    {skill.lastFeedback && skill.verificationStatus !== 'Verified' && (
                      <div className="rounded-lg bg-amber-50 border border-amber-200 px-3 py-2 text-xs text-amber-800">
                        Reviewer Feedback: {skill.lastFeedback}
                      </div>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#EDF0F7] pt-3">
                      <div>
                        {matchingAssess && (
                          <button
                            type="button"
                            onClick={() => setPlayerConfig({ assessmentId: matchingAssess._id })}
                            className="inline-flex items-center gap-1 text-xs font-bold text-[#3154B8] hover:underline"
                          >
                            <Play size={12} /> Verify via {matchingAssess.title}
                          </button>
                        )}
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => openEditSkillForm(skill)}
                          className="inline-flex items-center gap-1 rounded-lg border border-[#DCE3F5] px-2.5 py-1 text-xs font-semibold text-[#20245B] hover:bg-[#F5F6FF]"
                        >
                          <Edit3 size={12} /> Edit Evidence
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteSkill(skill._id, skill.skillName)}
                          className="inline-flex items-center gap-1 rounded-lg border border-rose-200 px-2.5 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-50"
                        >
                          <Trash2 size={12} /> Remove
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {activeTab === 'assessments' && (
        <div className="space-y-8">
          <section className="space-y-4">
            <div className="border-b border-[#DCE3F5] pb-2">
              <h3 className="text-base font-bold text-[#20245B]">Platform Standard Skill Assessments</h3>
              <p className="text-xs text-[#66739A]">
                Official institution-calibrated assessments covering Python, SQL, React, Java, Data Analytics, and Problem Solving.
              </p>
            </div>
            {platformAssessments.length === 0 ? (
              <div className="rounded-xl border border-[#DCE3F5] bg-white p-8 text-center text-xs text-[#66739A]">
                No Platform Standard assessments are currently published.
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                {platformAssessments.map(renderAssessmentCard)}
              </div>
            )}
          </section>

          <section className="space-y-4">
            <div className="border-b border-[#DCE3F5] pb-2">
              <h3 className="text-base font-bold text-[#20245B]">Company Assessments</h3>
              <p className="text-xs text-[#66739A]">
                Recruiter-created assessments assigned for campus drives, role screening, and practical skill verification.
              </p>
            </div>
            {companyAssessments.length === 0 ? (
              <div className="rounded-xl border border-[#DCE3F5] bg-white p-8 text-center text-xs text-[#66739A]">
                No Company assessments assigned to you right now.
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                {companyAssessments.map(renderAssessmentCard)}
              </div>
            )}
          </section>
        </div>
      )}

      {activeTab === 'passport' && passportData && (
        <SkillPassportView
          student={passportData.student}
          skills={passportData.skills || []}
          passport={passportData.passport}
          logs={passportData.logs || []}
          onShowToast={showToast}
          onSaveVisibility={async (payload) => {
            await api.skillProof.updatePassportVisibility(payload);
            await loadAll();
          }}
          onEnableShare={async () => {
            await api.skillProof.enablePassportShare();
            showToast?.('Public SkillProof Passport link generated.', 'success');
            await loadAll();
          }}
          onRevokeShare={async () => {
            await api.skillProof.revokePassportShare();
            showToast?.('Public sharing link revoked.', 'info');
            await loadAll();
          }}
        />
      )}
      <PdfViewerModal
        open={Boolean(previewDoc)}
        onClose={() => setPreviewDoc(null)}
        url={previewDoc?.url || ''}
        title={previewDoc?.title || 'Evidence Preview'}
        filename={previewDoc?.filename || 'evidence.pdf'}
        fileType={previewDoc?.fileType || 'pdf'}
      />
    </div>
  );
};

export default SkillProofPage;
