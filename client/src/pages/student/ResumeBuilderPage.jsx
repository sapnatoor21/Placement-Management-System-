import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BriefcaseBusiness,
  Check,
  CheckCircle2,
  Compass,
  Copy,
  Download,
  Eye,
  EyeOff,
  FileCheck2,
  FilePlus2,
  FileSearch,
  FileUp,
  GitCompare,
  History,
  Highlighter,
  LayoutTemplate,
  LoaderCircle,
  MessageSquareCode,
  PenLine,
  Printer,
  Redo2,
  Save,
  Share2,
  Sparkles,
  Undo2,
  UserCheck,
  Wand2,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { api } from '../../services/api';
import {
  EMPTY_RESUME_DATA,
  RESUME_SECTIONS,
  applyIssueSuggestion,
  computeResumeCompleteness,
  normalizeResumeData,
} from '../../utils/resumeSchema';
import { FONT_OPTIONS, RESUME_TEMPLATES } from '../../utils/resumeTemplates';
import { downloadResumePdf } from '../../utils/resumePdf';
import { Modal } from '../../components/common/Modal';
import { ResumeEditorForm } from '../../components/resume/ResumeEditorForm';
import { ResumePreview } from '../../components/resume/ResumePreview';
import { ResumeAnalysisPanel } from '../../components/resume/ResumeAnalysisPanel';
import { ResumeComparisonView } from '../../components/resume/ResumeComparisonView';
import { AiResumeWizard } from '../../components/resume/AiResumeWizard';
import { JobMatchAndRoadmapPanel } from '../../components/resume/JobMatchAndRoadmapPanel';
import { ResumeHistoryPanel } from '../../components/resume/ResumeHistoryPanel';
import { ResumeUploadPanel } from '../../components/resume/ResumeUploadPanel';
import { TemplateGalleryModal } from '../../components/resume/TemplateGalleryModal';
import { DeterministicAtsCard } from '../../components/resume/DeterministicAtsCard';

const WORKSPACE_TABS = [
  { id: 'editor', label: 'Resume Builder', Icon: PenLine },
  { id: 'analyser', label: 'Resume Analyser', Icon: FileSearch },
  { id: 'templates', label: 'Templates', Icon: LayoutTemplate },
  { id: 'history', label: 'Saved Versions', Icon: History },
  { id: 'ai-review', label: 'AI Review & Compare', Icon: Sparkles },
  { id: 'prep', label: 'Skill Gap & Interview', Icon: Compass },
];

function estimateResumeWordCount(r = {}) {
  const parts = [
    r.personalInfo?.fullName,
    r.personalInfo?.professionalTitle,
    r.summary,
    r.additionalInfo,
    ...(r.technicalSkills || []),
    ...(r.softSkills || []),
    ...(r.education || []).flatMap((e) => [e.course, e.institution, e.specialization, e.relevantCoursework, e.description]),
    ...(r.projects || []).flatMap((p) => [p.title, p.technologies, p.description, p.contribution]),
    ...(r.internships || []).flatMap((x) => [x.role, x.organization, x.responsibilities, x.achievements, x.skillsUsed]),
    ...(r.certifications || []).flatMap((c) => [c.name, c.issuer]),
    ...(r.achievements || []).flatMap((a) => [a.title, a.description]),
    ...(r.positions || []).flatMap((p) => [p.title, p.organization, p.description]),
  ]
    .filter(Boolean)
    .join(' ');
  return parts ? parts.trim().split(/\s+/).length : 0;
}

const TemplateCardThumbnail = ({ tpl }) => {
  const accent = tpl.defaultAccent || '#20245B';
  return (
    <div className="h-28 w-full overflow-hidden rounded-lg border border-slate-200 bg-white p-2.5 text-[7px] text-slate-500">
      {tpl.layout === 'band-header' && (
        <div style={{ backgroundColor: accent }} className="-mx-2.5 -mt-2.5 mb-2 h-3 w-[calc(100%+20px)]" />
      )}
      {tpl.id === 'tech-edge' && (
        <div className="-mx-2.5 -mt-2.5 mb-2 flex items-center justify-between bg-slate-900 px-2.5 py-1.5 text-white">
          <div className="h-1.5 w-16 rounded bg-white/90" />
          <div className="h-1 w-10 rounded bg-sky-300" />
        </div>
      )}
      {tpl.id !== 'tech-edge' && (
        <div
          className={`pb-1.5 mb-1.5 border-b ${tpl.headerAlign === 'center' ? 'text-center' : 'text-left'}`}
          style={{ borderColor: accent }}
        >
          <div
            className={`h-2 w-20 rounded ${tpl.headerAlign === 'center' ? 'mx-auto' : ''}`}
            style={{ backgroundColor: accent }}
          />
          <div
            className={`mt-1 h-1 w-24 rounded bg-slate-300 ${tpl.headerAlign === 'center' ? 'mx-auto' : ''}`}
          />
        </div>
      )}
      {tpl.layout === 'sidebar' ? (
        <div className="grid grid-cols-[0.38fr_0.62fr] gap-2 pt-0.5">
          <div className="space-y-1 rounded bg-slate-50 p-1">
            <div className="h-1 w-8 rounded" style={{ backgroundColor: accent }} />
            <div className="h-1 w-full rounded bg-slate-200" />
            <div className="h-1 w-4/5 rounded bg-slate-200" />
          </div>
          <div className="space-y-1">
            <div className="h-1 w-12 rounded" style={{ backgroundColor: accent }} />
            <div className="h-1 w-full rounded bg-slate-200" />
            <div className="h-1 w-5/6 rounded bg-slate-200" />
          </div>
        </div>
      ) : (
        <div className="space-y-1.5">
          <div className="h-1 w-14 rounded" style={{ backgroundColor: accent }} />
          <div className="h-1 w-full rounded bg-slate-200" />
          <div className="h-1 w-11/12 rounded bg-slate-200" />
          <div className="mt-1 h-1 w-12 rounded" style={{ backgroundColor: accent }} />
          <div className="h-1 w-full rounded bg-slate-200" />
          <div className="h-1 w-4/5 rounded bg-slate-200" />
        </div>
      )}
    </div>
  );
};

export const ResumeBuilderPage = () => {
  const { user, showToast, navigate } = useAuth();

  // Core studio document state
  const [creationMode, setCreationMode] = useState('self'); // 'self' | 'ai'
  const [aiWizardCompleted, setAiWizardCompleted] = useState(true);
  const [activeTab, setActiveTab] = useState('editor');
  const [analyserSource, setAnalyserSource] = useState('upload'); // 'upload' | 'studio'
  const [aiReviewView, setAiReviewView] = useState('review'); // 'review' | 'compare'
  const [mobileEditorPane, setMobileEditorPane] = useState('edit'); // 'edit' | 'preview'
  const [activeSection, setActiveSection] = useState('personalInfo');
  const [highlightedFieldPath, setHighlightedFieldPath] = useState('');

  const [resumeData, setResumeData] = useState(() => normalizeResumeData(EMPTY_RESUME_DATA, {}, user || {}));
  const [undoStack, setUndoStack] = useState([]);
  const [redoStack, setRedoStack] = useState([]);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const [pendingModeSwitch, setPendingModeSwitch] = useState(null);

  const [originalResumeSnapshot, setOriginalResumeSnapshot] = useState(null);
  const [resumeTitle, setResumeTitle] = useState('My Placement Resume');
  const [creationMethod, setCreationMethod] = useState('Self-Made');
  const [targetRole, setTargetRole] = useState('');
  const [activeResumeId, setActiveResumeId] = useState('');
  const [currentVersion, setCurrentVersion] = useState(1);
  const [isDraftDoc, setIsDraftDoc] = useState(false);
  const [lastSavedAt, setLastSavedAt] = useState(null);

  // Loaded profile & server lists
  const [studentProfile, setStudentProfile] = useState({});
  const [activeDrives, setActiveDrives] = useState([]);
  const [savedResumes, setSavedResumes] = useState([]);
  const [uploadedResumes, setUploadedResumes] = useState([]);
  const [loaded, setLoaded] = useState(false);
  const [loadingLists, setLoadingLists] = useState(false);
  const [autosaveStatus, setAutosaveStatus] = useState('Saved');

  // Deterministic Studio ATS & JD Audit state
  const [studioAudit, setStudioAudit] = useState(null);
  const [busyStudioAudit, setBusyStudioAudit] = useState(false);
  const [studioAuditDriveId, setStudioAuditDriveId] = useState('');
  const [studioAuditJd, setStudioAuditJd] = useState('');

  // Gemini AI states
  const [analysis, setAnalysis] = useState(null);
  const [analysisHistory, setAnalysisHistory] = useState([]);
  const [analysisError, setAnalysisError] = useState('');
  const [busyAnalysis, setBusyAnalysis] = useState(false);
  const [busyApplyAccepted, setBusyApplyAccepted] = useState(false);
  const [highlightMistakes, setHighlightMistakes] = useState(true);
  const [activeIssueId, setActiveIssueId] = useState('');
  const [sideDraftCorrection, setSideDraftCorrection] = useState('');

  const [referenceResult, setReferenceResult] = useState(null);
  const [referenceError, setReferenceError] = useState('');
  const [busyReference, setBusyReference] = useState(false);
  const [busySaveReference, setBusySaveReference] = useState(false);

  const [busyAiWizard, setBusyAiWizard] = useState(false);
  const [aiWizardError, setAiWizardError] = useState('');
  const [aiGenerationNotes, setAiGenerationNotes] = useState(null);

  const [regeneratingSection, setRegeneratingSection] = useState('');
  const [polishingPath, setPolishingPath] = useState('');

  const [jdMatch, setJdMatch] = useState(null);
  const [busyJd, setBusyJd] = useState(false);
  const [jdError, setJdError] = useState('');
  const [busySaveRoleVersion, setBusySaveRoleVersion] = useState(false);

  const [roadmap, setRoadmap] = useState(null);
  const [busyRoadmap, setBusyRoadmap] = useState(false);
  const [roadmapError, setRoadmapError] = useState('');

  // Upload states
  const [busyUpload, setBusyUpload] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadError, setUploadError] = useState('');
  const [busyUploadAtsId, setBusyUploadAtsId] = useState('');
  const [busyUploadAnalyzeId, setBusyUploadAnalyzeId] = useState('');
  const [busyUploadRefId, setBusyUploadRefId] = useState('');

  // Saving, Preview, Template Gallery, Share, Interview
  const [busySave, setBusySave] = useState(false);
  const [busyInterview, setBusyInterview] = useState(false);
  const [interviewQuestions, setInterviewQuestions] = useState([]);
  const [interviewError, setInterviewError] = useState('');
  const [previewModalOpen, setPreviewModalOpen] = useState(false);
  const [templateGalleryOpen, setTemplateGalleryOpen] = useState(false);
  const [shareModalOpen, setShareModalOpen] = useState(false);
  const [sharePerm, setSharePerm] = useState('view');
  const [shareUrl, setShareUrl] = useState('');
  const [busyShare, setBusyShare] = useState(false);

  const skipFirstAutosave = useRef(true);
  const autosaveSeqRef = useRef(0);

  const completeness = useMemo(() => computeResumeCompleteness(resumeData), [resumeData]);
  const wordCount = useMemo(() => estimateResumeWordCount(resumeData), [resumeData]);
  const activeSectionIdx = useMemo(
    () => Math.max(0, RESUME_SECTIONS.findIndex((s) => s.key === activeSection)),
    [activeSection]
  );

  // Helper that records Undo/Redo history cleanly
  const commitResumeChange = useCallback((updater, { recordHistory = true, markUnsaved = true } = {}) => {
    setResumeData((prev) => {
      const next = typeof updater === 'function' ? updater(prev) : updater;
      if (recordHistory) {
        setUndoStack((u) => [...u.slice(-29), prev]);
        setRedoStack([]);
      }
      return next;
    });
    if (markUnsaved) setHasUnsavedChanges(true);
  }, []);

  const handleUndo = () => {
    if (!undoStack.length) return;
    const previous = undoStack[undoStack.length - 1];
    setUndoStack((u) => u.slice(0, -1));
    setRedoStack((r) => [...r.slice(-29), resumeData]);
    setResumeData(previous);
    setHasUnsavedChanges(true);
  };

  const handleRedo = () => {
    if (!redoStack.length) return;
    const next = redoStack[redoStack.length - 1];
    setRedoStack((r) => r.slice(0, -1));
    setUndoStack((u) => [...u.slice(-29), resumeData]);
    setResumeData(next);
    setHasUnsavedChanges(true);
  };

  const refreshSavedLists = useCallback(async () => {
    setLoadingLists(true);
    try {
      const [studioList, uploadList] = await Promise.all([
        api.resumeStudio.list().catch(() => []),
        api.resume.getAll().catch(() => []),
      ]);
      setSavedResumes(studioList);
      setUploadedResumes(uploadList);
    } finally {
      setLoadingLists(false);
    }
  }, []);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const [profile, draftResponse, studioList, uploadList, drivesList] = await Promise.all([
          api.student.getProfile().catch(() => ({})),
          api.resumeDraft.get().catch(() => ({ draft: null })),
          api.resumeStudio.list().catch(() => []),
          api.resume.getAll().catch(() => []),
          api.drives.getAllDrives().catch(() => []),
        ]);
        if (!alive) return;
        setStudentProfile(profile || {});
        setSavedResumes(studioList);
        setUploadedResumes(uploadList);
        setActiveDrives(Array.isArray(drivesList) ? drivesList : []);

        const requestedOpenId = sessionStorage.getItem('kmv_open_resume_id');
        if (requestedOpenId) {
          sessionStorage.removeItem('kmv_open_resume_id');
          try {
            const loadedRes = await api.resumeStudio.get(requestedOpenId);
            const doc = loadedRes?.resume;
            if (alive && doc) {
              setActiveResumeId(doc._id || doc.id);
              setResumeTitle(doc.title || 'My Resume');
              setCreationMethod(doc.creationMethod || 'Self-Made');
              setTargetRole(doc.targetRole || '');
              setCurrentVersion(doc.version || 1);
              setIsDraftDoc(Boolean(doc.isDraft));
              setResumeData(normalizeResumeData(doc.data || {}, profile || {}, user || {}));
              setOriginalResumeSnapshot(doc.originalData || doc.data || null);
              setAnalysis(doc.latestAnalysis || null);
              setStudioAudit(doc.deterministicAnalysis || null);
              setAnalysisHistory(Array.isArray(doc.analysisHistory) ? doc.analysisHistory : []);
              setReferenceResult(doc.referenceResumeData || null);
              setCreationMode(doc.creationMethod === 'AI-Generated' ? 'ai' : 'self');
              setAiWizardCompleted(true);
              setHasUnsavedChanges(false);
              return;
            }
          } catch {}
        }

        const draftPayload = draftResponse?.draft?.data;
        if (draftPayload && typeof draftPayload === 'object') {
          setResumeData(normalizeResumeData(draftPayload, profile || {}, user || {}));
        } else {
          setResumeData(normalizeResumeData(EMPTY_RESUME_DATA, profile || {}, user || {}));
        }
      } finally {
        if (alive) {
          setLoaded(true);
          setTimeout(() => {
            skipFirstAutosave.current = false;
          }, 300);
        }
      }
    })();
    return () => {
      alive = false;
    };
  }, [user]);

  // Debounced autosave with sequence guard
  useEffect(() => {
    if (!loaded || skipFirstAutosave.current) return;
    const seq = ++autosaveSeqRef.current;
    const targetId = activeResumeId;
    setAutosaveStatus('Pending');
    const timer = setTimeout(async () => {
      if (seq !== autosaveSeqRef.current) return;
      setAutosaveStatus('Saving…');
      try {
        await api.resumeDraft.save(resumeData);
        if (seq !== autosaveSeqRef.current) return;
        if (targetId) {
          await api.resumeStudio.update(targetId, {
            title: resumeTitle,
            data: resumeData,
            template: resumeData.style?.template || 'ats-classic',
            targetRole,
            autosave: true,
            createNewVersion: false,
          });
        }
        if (seq === autosaveSeqRef.current) {
          setAutosaveStatus('Saved');
          setLastSavedAt(new Date());
        }
      } catch {
        if (seq === autosaveSeqRef.current) {
          setAutosaveStatus('Saved locally');
        }
      }
    }, 2200);
    return () => clearTimeout(timer);
  }, [resumeData, resumeTitle, targetRole, activeResumeId, loaded]);

  const updateStyle = (patch) => {
    commitResumeChange((prev) => ({
      ...prev,
      style: { ...(prev.style || {}), ...patch },
    }));
  };

  const applyTemplateById = (tplId) => {
    const found = RESUME_TEMPLATES.find((t) => t.id === tplId);
    if (!found) return;
    updateStyle({
      template: found.id,
      accentColor: found.defaultAccent,
      fontFamily: found.defaultFont || 'sans',
    });
    showToast(`Applied "${found.name}" template.`, 'success');
  };

  const toggleSectionVisibility = (key) => {
    if (key === 'personalInfo') return;
    commitResumeChange((prev) => {
      const hidden = new Set(Array.isArray(prev.hiddenSections) ? prev.hiddenSections : []);
      if (hidden.has(key)) hidden.delete(key);
      else hidden.add(key);
      return { ...prev, hiddenSections: [...hidden] };
    });
  };

  // 1-Click Auto-Fill from verified student portal profile
  const handleAutoFillFromProfile = () => {
    const fromProfile = normalizeResumeData({}, studentProfile || {}, user || {});
    commitResumeChange((prev) => {
      const mergedPersonal = {
        ...prev.personalInfo,
        fullName: fromProfile.personalInfo.fullName || prev.personalInfo?.fullName || '',
        email: fromProfile.personalInfo.email || prev.personalInfo?.email || '',
        phone: fromProfile.personalInfo.phone || prev.personalInfo?.phone || '',
        location: fromProfile.personalInfo.location || prev.personalInfo?.location || '',
        linkedin: fromProfile.personalInfo.linkedin || prev.personalInfo?.linkedin || '',
        github: fromProfile.personalInfo.github || prev.personalInfo?.github || '',
        portfolio: fromProfile.personalInfo.portfolio || prev.personalInfo?.portfolio || '',
      };

      const existingEdu = Array.isArray(prev.education) && prev.education.length ? [...prev.education] : [];
      const profEdu0 = fromProfile.education?.[0];
      if (profEdu0 && (profEdu0.course || profEdu0.cgpa || profEdu0.endYear)) {
        if (!existingEdu.length || (!existingEdu[0].course && !existingEdu[0].cgpa)) {
          existingEdu[0] = { ...(existingEdu[0] || {}), ...profEdu0 };
        } else {
          existingEdu[0] = {
            ...existingEdu[0],
            course: existingEdu[0].course || profEdu0.course,
            institution: existingEdu[0].institution || profEdu0.institution,
            specialization: existingEdu[0].specialization || profEdu0.specialization,
            endYear: existingEdu[0].endYear || profEdu0.endYear,
            cgpa: profEdu0.cgpa || existingEdu[0].cgpa,
          };
        }
      }

      const mergeList = (a = [], b = []) => Array.from(new Set([...a, ...b].filter(Boolean)));
      const existingProjTitles = new Set((prev.projects || []).map((p) => String(p.title || '').toLowerCase()));
      const mergedProjects = [
        ...(prev.projects || []),
        ...(fromProfile.projects || []).filter((p) => p.title && !existingProjTitles.has(String(p.title).toLowerCase())),
      ];

      const existingCertNames = new Set((prev.certifications || []).map((c) => String(c.name || '').toLowerCase()));
      const mergedCerts = [
        ...(prev.certifications || []),
        ...(fromProfile.certifications || []).filter((c) => c.name && !existingCertNames.has(String(c.name).toLowerCase())),
      ];

      return {
        ...prev,
        personalInfo: mergedPersonal,
        summary: prev.summary?.trim() ? prev.summary : fromProfile.summary,
        education: existingEdu.length ? existingEdu : prev.education,
        technicalSkills: mergeList(prev.technicalSkills, fromProfile.technicalSkills),
        softSkills: mergeList(prev.softSkills, fromProfile.softSkills),
        projects: mergedProjects,
        certifications: mergedCerts,
      };
    });
    showToast('Synced verified details from your Placement Profile (CGPA, skills, projects, links).', 'success');
  };

  // Deterministic Studio ATS & JD Check (instant, always works)
  const handleRunStudioAtsCheck = async (customJd = studioAuditJd, navigateToAnalyser = false) => {
    setBusyStudioAudit(true);
    try {
      const res = await api.resumeStudio.atsCheck({
        resumeId: activeResumeId || undefined,
        resumeData,
        targetRole: targetRole || resumeData.personalInfo?.professionalTitle || '',
        jobDescription: customJd || '',
        pageCount: Math.max(1, Math.ceil(wordCount / 520)),
      });
      setStudioAudit(res.audit);
      if (navigateToAnalyser) {
        setAnalyserSource('studio');
        setActiveTab('analyser');
      }
      showToast(`ATS Readiness Score: ${res.audit?.atsScore ?? 0}%`, 'success');
    } catch (err) {
      showToast(err.message || 'Unable to run ATS check.', 'error');
    } finally {
      setBusyStudioAudit(false);
    }
  };

  const performModeSwitch = (target) => {
    setPendingModeSwitch(null);
    if (target === 'new') {
      setActiveResumeId('');
      setCurrentVersion(1);
      setIsDraftDoc(false);
      setCreationMethod('Self-Made');
      setResumeTitle('New Placement Resume');
      setTargetRole('');
      setAnalysis(null);
      setStudioAudit(null);
      setActiveIssueId('');
      setAnalysisHistory([]);
      setReferenceResult(null);
      setOriginalResumeSnapshot(null);
      setCreationMode('self');
      setAiWizardCompleted(true);
      setAiGenerationNotes(null);
      setUndoStack([]);
      setRedoStack([]);
      setHasUnsavedChanges(false);
      setResumeData(normalizeResumeData(EMPTY_RESUME_DATA, studentProfile, user || {}));
      setActiveTab('editor');
      showToast('Started a fresh resume from your verified profile.', 'success');
      return;
    }

    setCreationMode(target);
    setActiveTab('editor');
    if (target === 'ai') {
      setAiWizardCompleted(false);
    } else {
      setAiWizardCompleted(true);
    }
    setHasUnsavedChanges(false);
  };

  const handleSave = async (asDraft = false) => {
    setBusySave(true);
    try {
      await api.resumeDraft.save(resumeData);
      const payload = {
        title: resumeTitle.trim() || 'My Placement Resume',
        data: resumeData,
        originalData: originalResumeSnapshot || resumeData,
        template: resumeData.style?.template || 'ats-classic',
        creationMethod,
        targetRole,
        isDraft: asDraft,
        latestAnalysis: analysis || null,
        referenceResumeData: referenceResult || null,
        createNewVersion: !asDraft,
        versionNote: asDraft ? 'Saved as draft' : 'Saved via AI CareerCraft Studio',
      };

      const res = activeResumeId
        ? await api.resumeStudio.update(activeResumeId, payload)
        : await api.resumeStudio.create(payload);

      const savedDoc = res.resume;
      if (savedDoc) {
        setActiveResumeId(savedDoc._id || savedDoc.id || activeResumeId);
        setCurrentVersion(savedDoc.version || 1);
        setIsDraftDoc(Boolean(savedDoc.isDraft));
        if (savedDoc.originalData) setOriginalResumeSnapshot(savedDoc.originalData);
      }
      await refreshSavedLists();
      setAutosaveStatus('Saved');
      setLastSavedAt(new Date());
      setHasUnsavedChanges(false);
      showToast(
        asDraft ? 'Resume saved as draft.' : `Resume saved (v${savedDoc?.version || currentVersion}).`,
        'success'
      );
      return true;
    } catch (err) {
      showToast(err.message || 'Unable to save resume.', 'error');
      return false;
    } finally {
      setBusySave(false);
    }
  };

  const handleCreateNewBlank = () => {
    if (hasUnsavedChanges) {
      setPendingModeSwitch({ targetMode: 'new' });
      return;
    }
    performModeSwitch('new');
  };

  const handleLoadResume = async (id) => {
    try {
      const r = await api.resumeStudio.get(id);
      const doc = r.resume;
      if (!doc) return;
      autosaveSeqRef.current += 1;
      setShareUrl('');
      setActiveResumeId(doc._id || doc.id);
      setResumeTitle(doc.title || 'My Resume');
      setCreationMethod(doc.creationMethod || 'Self-Made');
      setTargetRole(doc.targetRole || '');
      setCurrentVersion(doc.version || 1);
      setIsDraftDoc(Boolean(doc.isDraft));
      setResumeData(normalizeResumeData(doc.data || {}, studentProfile, user || {}));
      setOriginalResumeSnapshot(doc.originalData || doc.data || null);
      setAnalysis(doc.latestAnalysis || null);
      setStudioAudit(doc.deterministicAnalysis || null);
      setActiveIssueId('');
      setAnalysisHistory(Array.isArray(doc.analysisHistory) ? doc.analysisHistory : []);
      setReferenceResult(doc.referenceResumeData || null);
      setCreationMode(doc.creationMethod === 'AI-Generated' ? 'ai' : 'self');
      setAiWizardCompleted(true);
      setUndoStack([]);
      setRedoStack([]);
      setHasUnsavedChanges(false);
      setActiveTab('editor');
      showToast(`Loaded "${doc.title}" (v${doc.version || 1}).`, 'success');
    } catch (err) {
      showToast(err.message || 'Unable to load resume.', 'error');
    }
  };

  const handleFetchFullResume = async (id) => {
    try {
      const r = await api.resumeStudio.get(id);
      return r.resume || null;
    } catch (err) {
      showToast(err.message || 'Unable to load resume details.', 'error');
      return null;
    }
  };

  const handleRenameResume = async (id, newTitle) => {
    try {
      await api.resumeStudio.update(id, { title: newTitle, createNewVersion: false });
      if (id === activeResumeId) setResumeTitle(newTitle);
      await refreshSavedLists();
      showToast('Resume renamed.', 'success');
    } catch (err) {
      showToast(err.message || 'Rename failed.', 'error');
    }
  };

  const handleDuplicateResume = async (id) => {
    try {
      await api.resumeStudio.duplicate(id);
      await refreshSavedLists();
      showToast('Resume duplicated.', 'success');
    } catch (err) {
      showToast(err.message || 'Unable to duplicate resume.', 'error');
    }
  };

  const handleDeleteResume = async (id) => {
    try {
      await api.resumeStudio.remove(id);
      if (id === activeResumeId) {
        setActiveResumeId('');
        setCurrentVersion(1);
      }
      await refreshSavedLists();
      showToast('Resume deleted.', 'success');
    } catch (err) {
      showToast(err.message || 'Unable to delete resume.', 'error');
    }
  };

  const handleRestoreVersion = async (id, versionNum) => {
    try {
      const r = await api.resumeStudio.restore(id, versionNum);
      const doc = r.resume;
      if (doc && id === activeResumeId) {
        setResumeData(normalizeResumeData(doc.data || {}, studentProfile, user || {}));
        setCurrentVersion(doc.version || 1);
      }
      await refreshSavedLists();
      showToast(`Restored v${versionNum} as new version v${doc?.version || ''}.`, 'success');
      return doc;
    } catch (err) {
      showToast(err.message || 'Restore failed.', 'error');
      return null;
    }
  };

  // Gemini AI Analysis
  const handleAnalyzeResume = async (navigateToReview = false) => {
    setBusyAnalysis(true);
    setAnalysisError('');
    setOriginalResumeSnapshot(JSON.parse(JSON.stringify(resumeData)));
    try {
      const res = await api.resumeStudio.analyze({
        resumeId: activeResumeId || undefined,
        resumeData,
        targetRole: targetRole || resumeData.personalInfo?.professionalTitle || '',
      });
      setAnalysis(res.analysis);
      setActiveIssueId('');
      setHighlightMistakes(true);
      if (res.analysis?.estimatedAtsScore !== undefined) {
        setAnalysisHistory((prev) => [
          ...prev,
          {
            score: res.analysis.estimatedAtsScore,
            analysedAt: res.analysis.analysedAt,
            targetRole: targetRole || resumeData.personalInfo?.professionalTitle || '',
            issueCount: res.analysis.issues?.length || 0,
          },
        ]);
      }
      await refreshSavedLists();
      showToast('Gemini AI resume analysis complete. Click any highlight to inspect or accept.', 'success');
      if (navigateToReview) {
        setAiReviewView('review');
        setActiveTab('ai-review');
      }
    } catch (err) {
      const msg = err.message || 'AI resume analysis failed.';
      setAnalysisError(msg);
      showToast(msg, 'error');
      if (navigateToReview) {
        setAiReviewView('review');
        setActiveTab('ai-review');
      }
    } finally {
      setBusyAnalysis(false);
    }
  };

  const handleSelectIssue = (issue) => {
    if (!issue) return;
    setActiveIssueId(issue.id);
    setSideDraftCorrection(issue.editedCorrection ?? issue.suggestedCorrection ?? '');
    if (issue.sectionKey) setActiveSection(issue.sectionKey);
    if (issue.fieldPath) setHighlightedFieldPath(issue.fieldPath);
  };

  const handleAcceptIssue = (issueId, editedText) => {
    setAnalysis((prev) =>
      prev
        ? {
            ...prev,
            issues: (prev.issues || []).map((it) =>
              it.id === issueId
                ? {
                    ...it,
                    reviewStatus: 'accepted',
                    editedCorrection: editedText ?? it.editedCorrection ?? it.suggestedCorrection,
                  }
                : it
            ),
          }
        : prev
    );
    showToast('Correction accepted. Apply all accepted corrections or save as a separate corrected resume.', 'success');
  };

  const handleRejectIssue = (issueId) => {
    setAnalysis((prev) =>
      prev
        ? {
            ...prev,
            issues: (prev.issues || []).map((it) =>
              it.id === issueId ? { ...it, reviewStatus: 'rejected', ignored: true } : it
            ),
          }
        : prev
    );
    if (activeIssueId === issueId) setActiveIssueId('');
    showToast('Suggestion rejected. Original text preserved.', 'success');
  };

  const handleEditIssueText = (issueId, text) => {
    setAnalysis((prev) =>
      prev
        ? {
            ...prev,
            issues: (prev.issues || []).map((it) =>
              it.id === issueId ? { ...it, editedCorrection: text } : it
            ),
          }
        : prev
    );
    if (activeIssueId === issueId) setSideDraftCorrection(text);
  };

  const buildCorrectedData = () => {
    const accepted = (analysis?.issues || []).filter((i) => i.reviewStatus === 'accepted');
    let nextData = JSON.parse(JSON.stringify(resumeData));
    for (const iss of accepted) {
      nextData = applyIssueSuggestion(nextData, {
        ...iss,
        suggestedCorrection: iss.editedCorrection ?? iss.suggestedCorrection,
      });
    }
    return { nextData, acceptedCount: accepted.length };
  };

  const handleApplyAllAccepted = () => {
    const { nextData, acceptedCount } = buildCorrectedData();
    if (!acceptedCount) return;
    if (!originalResumeSnapshot) {
      setOriginalResumeSnapshot(JSON.parse(JSON.stringify(resumeData)));
    }
    commitResumeChange(nextData);
    setAnalysis((prev) =>
      prev
        ? {
            ...prev,
            issues: (prev.issues || []).map((i) =>
              i.reviewStatus === 'accepted' ? { ...i, ignored: true } : i
            ),
          }
        : prev
    );
    setActiveIssueId('');
    showToast(`Applied ${acceptedCount} accepted correction(s) to your working resume.`, 'success');
  };

  const handleSaveCorrectedCopy = async () => {
    const { nextData, acceptedCount } = buildCorrectedData();
    if (!acceptedCount) return;
    setBusyApplyAccepted(true);
    try {
      await api.resumeStudio.create({
        title: `${resumeTitle} (AI-Corrected)`.slice(0, 120),
        data: nextData,
        originalData: originalResumeSnapshot || resumeData,
        template: nextData.style?.template || 'ats-classic',
        creationMethod: 'AI-Improved',
        targetRole,
        sourceResumeId: activeResumeId || null,
        versionNote: `Saved separately with ${acceptedCount} accepted AI corrections`,
      });
      await refreshSavedLists();
      showToast('Separate AI-Corrected resume saved in Saved Versions; original preserved.', 'success');
    } catch (err) {
      showToast(err.message || 'Unable to save corrected copy.', 'error');
    } finally {
      setBusyApplyAccepted(false);
    }
  };

  // Generate AI Reference Resume & Comparison
  const handleGenerateReference = async (switchToCompare = false) => {
    setBusyReference(true);
    setReferenceError('');
    try {
      const res = await api.resumeStudio.generateReference({
        resumeId: activeResumeId || undefined,
        resumeData,
        analysisResult: analysis,
        targetRole: targetRole || resumeData.personalInfo?.professionalTitle || '',
      });
      setReferenceResult(res);
      if (switchToCompare) {
        setAiReviewView('compare');
        setActiveTab('ai-review');
      }
      showToast('AI Reference Resume generated.', 'success');
    } catch (err) {
      const msg = err.message || 'Unable to generate AI Reference Resume.';
      setReferenceError(msg);
      showToast(msg, 'error');
      if (switchToCompare) {
        setAiReviewView('compare');
        setActiveTab('ai-review');
      }
    } finally {
      setBusyReference(false);
    }
  };

  const handleApplyReferenceSection = (sectionKey, sectionValue, sectionLabel) => {
    commitResumeChange((prev) => ({
      ...prev,
      [sectionKey]: sectionValue,
    }));
    setActiveSection(sectionKey);
    showToast(`Copied "${sectionLabel || sectionKey}" from AI Reference to your Resume.`, 'success');
  };

  const handleSaveReferenceSeparately = async () => {
    if (!referenceResult?.referenceResume) return;
    setBusySaveReference(true);
    try {
      const refData = normalizeResumeData(referenceResult.referenceResume, studentProfile, user || {});
      await api.resumeStudio.create({
        title: `${resumeTitle} (AI Reference)`.slice(0, 120),
        data: refData,
        originalData: originalResumeSnapshot || resumeData,
        template: refData.style?.template || 'ats-classic',
        creationMethod: 'AI-Improved',
        targetRole,
        sourceResumeId: activeResumeId || null,
        versionNote: 'Saved separately from AI Reference Resume',
      });
      await refreshSavedLists();
      showToast('AI Reference Resume saved as a separate version.', 'success');
    } catch (err) {
      showToast(err.message || 'Unable to save AI Reference Resume.', 'error');
    } finally {
      setBusySaveReference(false);
    }
  };

  const handleUseReferenceAsEditableCopy = async () => {
    if (!referenceResult?.referenceResume) return;
    setBusySaveReference(true);
    try {
      const refData = normalizeResumeData(referenceResult.referenceResume, studentProfile, user || {});
      const created = await api.resumeStudio.create({
        title: `${resumeTitle} (AI Reference Copy)`.slice(0, 120),
        data: refData,
        originalData: originalResumeSnapshot || resumeData,
        template: refData.style?.template || 'ats-classic',
        creationMethod: 'AI-Improved',
        targetRole,
        sourceResumeId: activeResumeId || null,
        versionNote: 'Created as editable copy from AI Reference Resume',
      });
      await refreshSavedLists();
      const doc = created?.resume;
      if (doc) {
        setActiveResumeId(doc._id || doc.id);
        setResumeTitle(doc.title);
        setCreationMethod(doc.creationMethod);
        setCurrentVersion(doc.version || 1);
      }
      setResumeData(refData);
      setUndoStack([]);
      setRedoStack([]);
      setHasUnsavedChanges(false);
      setAnalysis(null);
      setActiveTab('editor');
      showToast('Opened AI Reference as a new editable copy without overwriting your original.', 'success');
    } catch (err) {
      showToast(err.message || 'Unable to open AI Reference as editable copy.', 'error');
    } finally {
      setBusySaveReference(false);
    }
  };

  // AI Resume Wizard
  const handleGenerateWithAi = async ({ profileData, targetRole: goal }) => {
    setBusyAiWizard(true);
    setAiWizardError('');
    try {
      const res = await api.resumeStudio.generateWithAi({ profileData, targetRole: goal });
      const generated = normalizeResumeData(res.resumeData || {}, profileData, user || {});
      setResumeData(generated);
      setOriginalResumeSnapshot(generated);
      setTargetRole(goal);
      setResumeTitle(`${goal} Resume`);
      setCreationMethod('AI-Generated');
      setActiveResumeId('');
      setAnalysis(null);
      setStudioAudit(null);
      setReferenceResult(null);
      setUndoStack([]);
      setRedoStack([]);
      setHasUnsavedChanges(true);
      setAiGenerationNotes({
        recommendedTemplate: res.recommendedTemplate,
        recommendedSections: res.recommendedSections || [],
        missingInfoPrompts: res.missingInfoPrompts || [],
        roleKeywordsUsed: res.roleKeywordsUsed || [],
      });
      setAiWizardCompleted(true);
      setActiveTab('editor');
      showToast(`Generated tailored ${goal} resume with Gemini. Edit any section freely.`, 'success');
    } catch (err) {
      const msg = err.message || 'Unable to generate resume with AI.';
      setAiWizardError(msg);
      showToast(msg, 'error');
    } finally {
      setBusyAiWizard(false);
    }
  };

  const handleRegenerateSection = async (sectionKey) => {
    setRegeneratingSection(sectionKey);
    try {
      const res = await api.resumeStudio.regenerateSection({
        resumeData,
        sectionKey,
        targetRole: targetRole || resumeData.personalInfo?.professionalTitle || '',
      });
      if (res.updatedValue !== undefined) {
        commitResumeChange((prev) => ({
          ...prev,
          [sectionKey]: res.updatedValue,
        }));
      }
      showToast(res.explanation || 'Section refined with Gemini.', 'success');
    } catch (err) {
      showToast(err.message || 'Unable to regenerate section.', 'error');
    } finally {
      setRegeneratingSection('');
    }
  };

  const handlePolishBullet = async (sectionKey, idx, field, text, fieldLabel, context) => {
    const pathKey = `${sectionKey}.${idx}.${field}`;
    setPolishingPath(pathKey);
    try {
      const res = await api.resumeStudio.polishBullet({
        text,
        fieldLabel,
        context,
        targetRole: targetRole || resumeData.personalInfo?.professionalTitle || '',
      });
      if (res.improvedText) {
        commitResumeChange((prev) => {
          const arr = Array.isArray(prev[sectionKey]) ? [...prev[sectionKey]] : [];
          if (arr[idx]) {
            arr[idx] = { ...arr[idx], [field]: res.improvedText };
          }
          return { ...prev, [sectionKey]: arr };
        });
        showToast(res.explanation || 'Bullet polished with Gemini.', 'success');
      }
    } catch (err) {
      showToast(err.message || 'Unable to polish bullet point.', 'error');
    } finally {
      setPolishingPath('');
    }
  };

  // JD Match & Save Role-Specific Copy & Skill Gap Roadmap
  const handleMatchJd = async (jobDescription) => {
    setBusyJd(true);
    setJdError('');
    try {
      const res = await api.resumeStudio.matchJobDescription({ resumeData, jobDescription });
      setJdMatch(res.match);
      showToast('Gemini job description matching completed.', 'success');
    } catch (err) {
      const msg = err.message || 'JD matching failed.';
      setJdError(msg);
      showToast(msg, 'error');
    } finally {
      setBusyJd(false);
    }
  };

  const handleSaveRoleSpecificVersion = async ({ companyName = '', jobRole = '' } = {}) => {
    setBusySaveRoleVersion(true);
    try {
      const suffix = [companyName, jobRole].filter(Boolean).join(' - ') || 'Role Tailored';
      const newTitle = `${resumeTitle} (${suffix})`.slice(0, 120);
      await api.resumeStudio.create({
        title: newTitle,
        data: resumeData,
        originalData: originalResumeSnapshot || resumeData,
        template: resumeData.style?.template || 'ats-classic',
        creationMethod,
        targetRole: jobRole || targetRole,
        sourceResumeId: activeResumeId || null,
        versionNote: `Saved role-specific resume for ${suffix} (master preserved)`,
      });
      await refreshSavedLists();
      showToast(`Saved "${newTitle}" in Saved Versions without overwriting your master resume.`, 'success');
    } catch (err) {
      showToast(err.message || 'Unable to save role-specific version.', 'error');
    } finally {
      setBusySaveRoleVersion(false);
    }
  };

  const handleGetRoadmap = async (goal) => {
    setBusyRoadmap(true);
    setRoadmapError('');
    try {
      const res = await api.resumeStudio.getSkillGapRoadmap({
        resumeData,
        targetRole: goal || targetRole || resumeData.personalInfo?.professionalTitle || '',
      });
      setRoadmap(res.roadmap);
      showToast('Skill gap & career recommendations ready.', 'success');
    } catch (err) {
      const msg = err.message || 'Unable to generate roadmap.';
      setRoadmapError(msg);
      showToast(msg, 'error');
    } finally {
      setBusyRoadmap(false);
    }
  };

  // Upload PDF/DOCX handlers
  const handleUploadFile = async (file, role, jobDescription = '') => {
    setBusyUpload(true);
    setUploadProgress(0);
    setUploadError('');
    try {
      const res = await api.resume.upload(file, role, (pct) => setUploadProgress(pct), jobDescription);
      await refreshSavedLists();
      const score = res?.deterministicAnalysis?.atsScore ?? res?.resume?.atsScore;
      if (res.aiError) {
        showToast(
          `Uploaded & extracted${score ? ` (ATS Audit: ${score}%)` : ''}. Gemini deep AI review unavailable.`,
          'success'
        );
      } else {
        showToast('Resume uploaded, extracted, and analysed!', 'success');
      }
      return res;
    } catch (err) {
      const msg = err.message || 'Upload failed.';
      setUploadError(msg);
      showToast(msg, 'error');
      return null;
    } finally {
      setBusyUpload(false);
      setUploadProgress(0);
    }
  };

  const handleRunUploadedAtsCheck = async (id, role = '', jobDescription = '') => {
    setBusyUploadAtsId(id);
    try {
      const res = await api.resume.atsCheck(id, { targetRole: role, jobDescription });
      await refreshSavedLists();
      showToast(`ATS Audit updated: ${res.audit?.atsScore ?? 0}%`, 'success');
    } catch (err) {
      showToast(err.message || 'Unable to run ATS audit.', 'error');
    } finally {
      setBusyUploadAtsId('');
    }
  };

  const handleAnalyzeUploaded = async (id, role) => {
    setBusyUploadAnalyzeId(id);
    try {
      await api.resume.analyzeUploaded(id, role);
      await refreshSavedLists();
      showToast('Uploaded resume analysed with Gemini.', 'success');
    } catch (err) {
      showToast(err.message || 'Unable to analyse uploaded resume.', 'error');
    } finally {
      setBusyUploadAnalyzeId('');
    }
  };

  const handleGenerateUploadedRef = async (id, role) => {
    setBusyUploadRefId(id);
    try {
      await api.resume.generateUploadedReference(id, role);
      await refreshSavedLists();
      showToast('AI Reference Resume generated for uploaded file.', 'success');
    } catch (err) {
      showToast(err.message || 'Unable to generate AI Reference Resume.', 'error');
    } finally {
      setBusyUploadRefId('');
    }
  };

  const handleDeleteUploaded = async (id) => {
    try {
      await api.resume.remove(id);
      await refreshSavedLists();
      showToast('Uploaded file deleted.', 'success');
    } catch (err) {
      showToast(err.message || 'Delete failed.', 'error');
    }
  };

  const handleImportUploadedToEditor = (structuredData, title, importedAnalysis, importedRef) => {
    autosaveSeqRef.current += 1;
    const normalized = normalizeResumeData(structuredData || {}, studentProfile, user || {});
    setShareUrl('');
    setActiveResumeId('');
    setResumeTitle(title ? `${title} (Editable)` : 'Imported Resume');
    setCreationMethod('Uploaded');
    setResumeData(normalized);
    setOriginalResumeSnapshot(normalized);
    setAnalysis(importedAnalysis || null);
    setStudioAudit(null);
    setActiveIssueId('');
    setReferenceResult(importedRef || null);
    setCreationMode('self');
    setAiWizardCompleted(true);
    setUndoStack([]);
    setRedoStack([]);
    setHasUnsavedChanges(true);
    setActiveTab('editor');
    showToast('Extracted resume imported into Resume Builder. Click Save Resume to store a copy.', 'success');
  };

  const handleSaveDirectlyFromUpload = async (structuredData, title, importedAnalysis, importedRef, role = '') => {
    try {
      const normalized = normalizeResumeData(structuredData || {}, studentProfile, user || {});
      const cleanTitle = (title ? `${title} (Studio)` : 'Uploaded Resume Copy').slice(0, 120);
      const res = await api.resumeStudio.create({
        title: cleanTitle,
        data: normalized,
        originalData: normalized,
        template: normalized.style?.template || 'ats-classic',
        creationMethod: 'Uploaded',
        targetRole: role || targetRole,
        latestAnalysis: importedAnalysis || null,
        referenceResumeData: importedRef || null,
        versionNote: 'Saved directly from uploaded resume review',
      });
      await refreshSavedLists();
      if (res?.resume) {
        setActiveResumeId(res.resume._id || res.resume.id);
        setResumeTitle(res.resume.title);
        setCreationMethod('Uploaded');
        setResumeData(normalized);
        setOriginalResumeSnapshot(normalized);
      }
      showToast(`Saved "${cleanTitle}" to Saved Versions while keeping your original file intact.`, 'success');
    } catch (err) {
      showToast(err.message || 'Unable to save extracted resume.', 'error');
    }
  };

  // Share modal handlers
  const handleCreateShareLink = async () => {
    if (!activeResumeId) {
      showToast('Please click Save Resume before creating a share link.', 'error');
      return;
    }
    setBusyShare(true);
    try {
      const res = await api.resumeStudio.share(activeResumeId, sharePerm);
      setShareUrl(res.shareUrl);
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(res.shareUrl).catch(() => {});
      }
      showToast('Share link created and copied.', 'success');
    } catch (err) {
      showToast(err.message || 'Unable to create share link.', 'error');
    } finally {
      setBusyShare(false);
    }
  };

  const handleRevokeShareLink = async () => {
    if (!activeResumeId) return;
    setBusyShare(true);
    try {
      await api.resumeStudio.revokeShare(activeResumeId);
      setShareUrl('');
      showToast('Share link revoked.', 'success');
    } catch (err) {
      showToast(err.message || 'Unable to revoke link.', 'error');
    } finally {
      setBusyShare(false);
    }
  };

  // Interview question generator
  const generateInterviewQuestionsFromResume = async (openSimulator = false) => {
    setBusyInterview(true);
    setInterviewError('');
    try {
      const role = targetRole || resumeData.personalInfo?.professionalTitle || 'Campus Placement Role';
      const res = await api.resumeStudio.generateInterviewQuestions({ resumeData, targetRole: role });
      const questions = res.questions || [];
      setInterviewQuestions(questions);
      const payload = {
        questions,
        targetRole: role,
        resumeTitle,
        generatedAt: new Date().toISOString(),
      };
      sessionStorage.setItem('kmv_resume_interview_questions', JSON.stringify(payload));
      showToast(`Generated ${questions.length} personalized interview questions from your resume!`, 'success');
      if (openSimulator) {
        navigate('student/mock-interview');
      }
    } catch (err) {
      const msg = err.message || 'Unable to generate resume-based interview questions.';
      setInterviewError(msg);
      showToast(msg, 'error');
    } finally {
      setBusyInterview(false);
    }
  };

  const showAiWizard = activeTab === 'editor' && creationMode === 'ai' && !aiWizardCompleted;
  const activeIssue = (analysis?.issues || []).find((i) => i.id === activeIssueId) || null;
  const hiddenSet = new Set(resumeData.hiddenSections || []);
  const estimatedPages = Math.max(1, Math.ceil(wordCount / 520));

  return (
    <div className="space-y-4">
      {/* Compact Studio Header & Action Toolbar */}
      <header className="rounded-2xl border border-[#DCE3F5] bg-white p-4 sm:p-5 no-print space-y-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#3154B8]">
              AI CareerCraft – Intelligent Resume Studio
            </p>
            <h2 className="mt-0.5 text-xl font-extrabold tracking-tight text-[#20245B] sm:text-2xl">
              Resume Builder &amp; ATS Analyser
            </h2>
            <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[#66739A]">
              <span>Method: <b className="text-[#20245B]">{creationMethod}</b></span>
              <span>·</span>
              <span>
                Status: <b className={isDraftDoc ? 'text-amber-700' : 'text-emerald-700'}>{isDraftDoc ? 'Draft' : 'Saved Workspace'}</b>
              </span>
              <span>·</span>
              <span className="tabular-nums">v{currentVersion}</span>
              <span>·</span>
              <span>
                {autosaveStatus}
                {lastSavedAt ? ` (${lastSavedAt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })})` : ''}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleAutoFillFromProfile}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#3154B8]/40 bg-[#F5F7FF] px-3 py-2 text-xs font-bold text-[#3154B8] hover:bg-[#EEF0FF] whitespace-nowrap shrink-0"
              title="Import verified CGPA, skills, projects, and links from your Placement Profile"
            >
              <UserCheck size={14} /> Auto-Fill from Profile
            </button>
            <button
              type="button"
              onClick={() => {
                if (hasUnsavedChanges) setPendingModeSwitch({ targetMode: 'ai' });
                else performModeSwitch('ai');
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#DCE3F5] bg-white px-3 py-2 text-xs font-bold text-[#20245B] hover:bg-[#F5F7FF] whitespace-nowrap shrink-0"
            >
              <Wand2 size={14} className="text-[#3154B8]" /> AI Wizard
            </button>
            <button
              type="button"
              onClick={() => {
                setAnalyserSource('upload');
                setActiveTab('analyser');
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#DCE3F5] bg-white px-3 py-2 text-xs font-bold text-[#20245B] hover:bg-[#F5F7FF] whitespace-nowrap shrink-0"
            >
              <FileUp size={14} className="text-[#3154B8]" /> Upload &amp; Analyse PDF
            </button>
            <button
              type="button"
              onClick={handleCreateNewBlank}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#DCE3F5] bg-white px-3 py-2 text-xs font-semibold text-[#20245B] hover:bg-[#F5F7FF] whitespace-nowrap shrink-0"
            >
              <FilePlus2 size={14} /> New
            </button>
          </div>
        </div>

        {/* Document Title + Target Role + Save / Export Row */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-[#EDF0F7] pt-3">
          <div className="flex flex-wrap items-center gap-2 min-w-0 flex-1">
            <input
              value={resumeTitle}
              onChange={(e) => {
                setResumeTitle(e.target.value);
                setHasUnsavedChanges(true);
              }}
              aria-label="Resume Title"
              placeholder="Resume title..."
              className="min-w-[190px] flex-1 max-w-xs rounded-xl border border-[#DCE3F5] px-3 py-2 text-sm font-bold text-[#20245B] outline-none focus:border-[#3154B8]"
            />
            <input
              value={targetRole}
              onChange={(e) => {
                setTargetRole(e.target.value);
                setHasUnsavedChanges(true);
              }}
              aria-label="Target Placement Role"
              placeholder="Target Role (e.g. Software Developer)"
              className="min-w-[170px] max-w-xs rounded-xl border border-[#DCE3F5] px-3 py-2 text-xs font-semibold text-[#20245B] outline-none focus:border-[#3154B8]"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
            <button
              type="button"
              disabled={busySave || !loaded}
              onClick={() => handleSave(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#DCE3F5] bg-white px-3 py-2 text-xs font-semibold text-[#20245B] hover:bg-[#F5F7FF] disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <Save size={13} /> Save Draft
            </button>
            <button
              type="button"
              disabled={busySave || !loaded}
              onClick={() => handleSave(false)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#20245B] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#171b47] disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              {busySave ? <LoaderCircle size={13} className="animate-spin" /> : <Save size={13} />}
              Save Resume
            </button>
            <button
              type="button"
              onClick={() => downloadResumePdf(resumeData, resumeTitle)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#3154B8] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#264498] whitespace-nowrap shrink-0"
            >
              <Download size={13} /> PDF
            </button>
            <button
              type="button"
              onClick={async () => {
                try {
                  await api.resumeExtras.exportDocx(resumeData, resumeTitle);
                  showToast('DOCX resume downloaded.', 'success');
                } catch (err) {
                  showToast(err.message || 'DOCX export failed.', 'error');
                }
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#3154B8]/30 bg-[#EEF2FF] px-3 py-2 text-xs font-bold text-[#3154B8] hover:bg-[#E0E7FF] whitespace-nowrap shrink-0"
            >
              <Download size={13} /> DOCX
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#DCE3F5] bg-white px-2.5 py-2 text-xs font-semibold text-[#20245B] hover:bg-[#F5F7FF] whitespace-nowrap shrink-0"
            >
              Print
            </button>
            <button
              type="button"
              onClick={() => setPreviewModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#DCE3F5] bg-white px-2.5 py-2 text-xs font-semibold text-[#20245B] hover:bg-[#F5F7FF] whitespace-nowrap shrink-0"
            >
              <Eye size={13} /> View
            </button>
            <button
              type="button"
              onClick={() => setShareModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#DCE3F5] bg-white px-2.5 py-2 text-xs font-semibold text-[#20245B] hover:bg-[#F5F7FF] whitespace-nowrap shrink-0"
            >
              <Share2 size={13} /> Share
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#DCE3F5] bg-white px-2.5 py-2 text-xs font-semibold text-[#20245B] hover:bg-[#F5F7FF] whitespace-nowrap shrink-0"
              title="Print A4"
            >
              <Printer size={13} />
            </button>
          </div>
        </div>

        {/* 6 Clean Workspace Tabs */}
        <nav className="flex flex-wrap gap-1.5 border-t border-[#EDF0F7] pt-3" aria-label="Resume Studio sections">
          {WORKSPACE_TABS.map(({ id, label, Icon }) => {
            const active = activeTab === id;
            const displayLabel =
              id === 'history' && savedResumes.length > 0 ? `${label} (${savedResumes.length})` : label;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setActiveTab(id)}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-[#20245B] text-white'
                    : 'border border-[#DCE3F5] bg-[#F8FAFF] text-[#20245B] hover:bg-[#EEF0FF]'
                }`}
              >
                <Icon size={13} />
                {displayLabel}
              </button>
            );
          })}
        </nav>
      </header>

      {/* AI Resume Generation Wizard */}
      {showAiWizard && (
        <AiResumeWizard
          initialProfile={studentProfile}
          user={user}
          busyGenerate={busyAiWizard}
          error={aiWizardError}
          onGenerate={handleGenerateWithAi}
          onSwitchToManual={() => {
            setCreationMode('self');
            setAiWizardCompleted(true);
          }}
        />
      )}

      {/* 1. RESUME BUILDER (Split-Pane Editor + Generous Sticky A4 Preview) */}
      {activeTab === 'editor' && !showAiWizard && (
        <div className="space-y-4">
          {aiGenerationNotes && (
            <div className="rounded-2xl border border-[#3154B8]/30 bg-[#F5F7FF] p-4 no-print space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-bold text-[#20245B]">
                  AI-Generated Resume Notes (Target Role: {targetRole})
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setAiWizardCompleted(false);
                    setCreationMode('ai');
                  }}
                  className="text-xs font-semibold text-[#3154B8] underline"
                >
                  Re-run AI Wizard
                </button>
              </div>
              {aiGenerationNotes.roleKeywordsUsed?.length > 0 && (
                <p className="text-xs text-[#252B63]">
                  <b>Role keywords highlighted:</b> {aiGenerationNotes.roleKeywordsUsed.join(', ')}
                </p>
              )}
              {aiGenerationNotes.missingInfoPrompts?.length > 0 && (
                <p className="text-xs text-amber-900">
                  <b>Suggestions to strengthen manually:</b> {aiGenerationNotes.missingInfoPrompts.join(' · ')}
                </p>
              )}
            </div>
          )}

          {/* Mobile Editor / Preview Toggle */}
          <div className="flex items-center gap-2 xl:hidden no-print">
            <button
              type="button"
              onClick={() => setMobileEditorPane('edit')}
              className={`flex-1 rounded-xl py-2.5 text-xs font-bold ${
                mobileEditorPane === 'edit' ? 'bg-[#20245B] text-white' : 'border border-[#DCE3F5] bg-white text-[#20245B]'
              }`}
            >
              Edit Sections
            </button>
            <button
              type="button"
              onClick={() => setMobileEditorPane('preview')}
              className={`flex-1 rounded-xl py-2.5 text-xs font-bold ${
                mobileEditorPane === 'preview' ? 'bg-[#3154B8] text-white' : 'border border-[#DCE3F5] bg-white text-[#20245B]'
              }`}
            >
              Live A4 Preview
            </button>
          </div>

          <div className="grid gap-4 xl:grid-cols-12 items-start">
            {/* LEFT COLUMN: Compact Completeness + 12-Section Navigator */}
            <aside className={`xl:col-span-2 space-y-3 no-print ${mobileEditorPane === 'preview' ? 'hidden xl:block' : ''}`}>
              <div className="rounded-2xl border border-[#DCE3F5] bg-white p-3.5 space-y-3">
                <div>
                  <div className="flex items-center justify-between text-xs font-bold text-[#20245B]">
                    <span>Completeness</span>
                    <span className="tabular-nums text-[#3154B8]">{completeness.percentage}%</span>
                  </div>
                  <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full border border-[#DCE3F5] bg-[#F5F7FF]">
                    <div
                      className="h-full rounded-full bg-[#3154B8] transition-all"
                      style={{ width: `${completeness.percentage}%` }}
                    />
                  </div>
                </div>

                <div className="border-t border-[#EDF0F7] pt-2.5 space-y-0.5">
                  <p className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-[#66739A]">
                    Sections
                  </p>
                  {RESUME_SECTIONS.map((sec, idx) => {
                    const isActive = activeSection === sec.key;
                    const isDone = completeness.sectionDone[sec.key];
                    const isHidden = hiddenSet.has(sec.key);
                    return (
                      <div
                        key={sec.key}
                        className={`flex items-center justify-between gap-1 rounded-lg px-2 py-1.5 text-[11px] transition-colors ${
                          isActive
                            ? 'bg-[#20245B] text-white font-bold'
                            : 'text-[#20245B] hover:bg-[#F5F7FF] font-semibold'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setActiveSection(sec.key);
                            setHighlightedFieldPath('');
                          }}
                          className="flex min-w-0 flex-1 items-center gap-1.5 text-left"
                        >
                          <span className="tabular-nums text-[10px] opacity-75">{idx + 1}.</span>
                          <span className={`truncate ${isHidden ? 'line-through opacity-60' : ''}`}>
                            {sec.label}
                          </span>
                        </button>
                        <div className="flex items-center gap-0.5 shrink-0">
                          {isDone && (
                            <CheckCircle2
                              size={12}
                              className={isActive ? 'text-emerald-300' : 'text-emerald-600'}
                            />
                          )}
                          {sec.key !== 'personalInfo' && (
                            <button
                              type="button"
                              title={isHidden ? 'Show section' : 'Hide section'}
                              onClick={() => toggleSectionVisibility(sec.key)}
                              className={`rounded p-0.5 ${
                                isActive ? 'text-indigo-200 hover:text-white' : 'text-[#66739A] hover:text-[#20245B]'
                              }`}
                            >
                              {isHidden ? <EyeOff size={11} /> : <Eye size={11} />}
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </aside>

            {/* CENTER COLUMN: Undo/Redo + Section Form */}
            <div className={`xl:col-span-5 space-y-3 no-print ${mobileEditorPane === 'preview' ? 'hidden xl:block' : ''}`}>
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#DCE3F5] bg-white px-4 py-2.5">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={undoStack.length === 0}
                    onClick={handleUndo}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#DCE3F5] bg-[#F8FAFF] px-2.5 py-1.5 text-xs font-semibold text-[#20245B] hover:bg-[#EEF0FF] disabled:opacity-40"
                  >
                    <Undo2 size={13} /> Undo
                  </button>
                  <button
                    type="button"
                    disabled={redoStack.length === 0}
                    onClick={handleRedo}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#DCE3F5] bg-[#F8FAFF] px-2.5 py-1.5 text-xs font-semibold text-[#20245B] hover:bg-[#EEF0FF] disabled:opacity-40"
                  >
                    <Redo2 size={13} /> Redo
                  </button>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setTemplateGalleryOpen(true)}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#DCE3F5] bg-[#F8FAFF] px-2.5 py-1.5 text-xs font-semibold text-[#20245B] hover:bg-[#EEF0FF]"
                  >
                    <LayoutTemplate size={13} />
                    Templates ({RESUME_TEMPLATES.length})
                  </button>
                </div>
              </div>

              <ResumeEditorForm
                data={resumeData}
                onChange={(next) => commitResumeChange(next)}
                activeSection={activeSection}
                onSelectSection={(sec) => {
                  setActiveSection(sec);
                  setHighlightedFieldPath('');
                }}
                highlightedFieldPath={highlightedFieldPath}
                onRegenerateSection={handleRegenerateSection}
                regeneratingSection={regeneratingSection}
                onPolishBullet={handlePolishBullet}
                polishingPath={polishingPath}
                hideSectionStrip
                sectionIndex={activeSectionIdx}
                totalSections={RESUME_SECTIONS.length}
                onPrevSection={() => {
                  if (activeSectionIdx > 0) {
                    setActiveSection(RESUME_SECTIONS[activeSectionIdx - 1].key);
                    setHighlightedFieldPath('');
                  }
                }}
                onNextSection={() => {
                  if (activeSectionIdx < RESUME_SECTIONS.length - 1) {
                    setActiveSection(RESUME_SECTIONS[activeSectionIdx + 1].key);
                    setHighlightedFieldPath('');
                  }
                }}
              />
            </div>

            {/* RIGHT COLUMN: Generous Sticky Live A4 Preview + Instant ATS Check */}
            <div className={`xl:col-span-5 xl:sticky xl:top-4 space-y-3 ${mobileEditorPane === 'edit' ? 'hidden xl:block' : ''}`}>
              <div className="rounded-2xl border border-[#DCE3F5] bg-white p-3 no-print space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <label className="text-[11px] font-bold text-[#66739A] sr-only" htmlFor="quick-tpl-select">
                      Template
                    </label>
                    <select
                      id="quick-tpl-select"
                      value={resumeData.style?.template || 'ats-classic'}
                      onChange={(e) => applyTemplateById(e.target.value)}
                      className="rounded-xl border border-[#DCE3F5] bg-[#F8FAFF] px-2.5 py-1.5 text-xs font-bold text-[#20245B] outline-none focus:border-[#3154B8]"
                    >
                      {RESUME_TEMPLATES.map((tpl) => (
                        <option key={tpl.id} value={tpl.id}>
                          {tpl.name} ({tpl.tag})
                        </option>
                      ))}
                    </select>
                    <span
                      className={`rounded-lg border px-2 py-1 text-[11px] font-bold tabular-nums whitespace-nowrap ${
                        estimatedPages === 1
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                          : 'border-amber-200 bg-amber-50 text-amber-800'
                      }`}
                    >
                      ~{wordCount} words · {estimatedPages === 1 ? '1-Page Fit' : `${estimatedPages} Pages`}
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={busyStudioAudit}
                      onClick={() => handleRunStudioAtsCheck(studioAuditJd, false)}
                      className="inline-flex items-center gap-1 rounded-xl bg-[#20245B] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#171b47] disabled:opacity-50 whitespace-nowrap"
                    >
                      {busyStudioAudit ? <LoaderCircle size={12} className="animate-spin" /> : <FileCheck2 size={12} />}
                      ATS Check
                    </button>
                    <button
                      type="button"
                      disabled={busyAnalysis}
                      onClick={() => handleAnalyzeResume(false)}
                      className="inline-flex items-center gap-1 rounded-xl bg-[#3154B8] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#264498] disabled:opacity-50 whitespace-nowrap"
                    >
                      {busyAnalysis ? <LoaderCircle size={12} className="animate-spin" /> : <Sparkles size={12} />}
                      AI Review
                    </button>
                    {analysis && (
                      <button
                        type="button"
                        onClick={() => setHighlightMistakes((v) => !v)}
                        className={`inline-flex items-center gap-1 rounded-xl border px-2 py-1.5 text-xs font-semibold ${
                          highlightMistakes
                            ? 'border-[#3154B8] bg-[#EEF0FF] text-[#3154B8]'
                            : 'border-[#DCE3F5] bg-white text-[#20245B]'
                        }`}
                        title="Toggle Mistake Highlights"
                      >
                        <Highlighter size={12} />
                      </button>
                    )}
                  </div>
                </div>

                {studioAudit && (
                  <div className="flex items-center justify-between rounded-xl border border-[#DCE3F5] bg-[#F8FAFF] px-3 py-1.5 text-xs">
                    <span className="font-semibold text-[#20245B]">
                      ATS Score: <b className="tabular-nums text-[#3154B8]">{studioAudit.atsScore}%</b> ·{' '}
                      {(studioAudit.checklist || []).filter((c) => c.status === 'pass').length}/
                      {(studioAudit.checklist || []).length} checks passed
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setAnalyserSource('studio');
                        setActiveTab('analyser');
                      }}
                      className="font-bold text-[#3154B8] hover:underline"
                    >
                      Full Report →
                    </button>
                  </div>
                )}

                {analysis && (
                  <div className="flex items-center justify-between rounded-xl border border-[#DCE3F5] bg-[#F5F7FF] px-3 py-1.5 text-xs">
                    <span className="font-semibold text-[#20245B]">
                      Gemini Review: <b className="tabular-nums text-[#3154B8]">{analysis.estimatedAtsScore}%</b> ·{' '}
                      {(analysis.issues || []).filter((i) => i.reviewStatus !== 'rejected' && !i.ignored).length} issue(s)
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setAiReviewView('review');
                        setActiveTab('ai-review');
                      }}
                      className="font-bold text-[#3154B8] hover:underline"
                    >
                      Inspect Issues →
                    </button>
                  </div>
                )}
              </div>

              {activeIssue && (
                <div className="rounded-2xl border-2 border-[#3154B8] bg-white p-4 space-y-2.5 no-print">
                  <div className="flex items-start justify-between gap-2 border-b border-[#EDF0F7] pb-2">
                    <div>
                      <span className="text-[11px] font-bold uppercase tracking-wider text-[#3154B8]">
                        Mistake Inspector · {activeIssue.sectionLabel}
                      </span>
                      <p className="mt-0.5 text-xs font-bold text-[#20245B]">{activeIssue.problemIdentified}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveIssueId('')}
                      className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                    >
                      <X size={14} />
                    </button>
                  </div>
                  <div className="space-y-2 text-xs">
                    <div className="rounded-lg border border-slate-200 bg-slate-50 p-2">
                      <span className="font-bold text-slate-500">Original: </span>
                      <span className="text-slate-800">{activeIssue.originalText || '(Missing)'}</span>
                    </div>
                    <p className="text-[#66739A]">
                      <b className="text-[#252B63]">Reason:</b> {activeIssue.whyItIsAProblem}
                    </p>
                    <label className="block font-bold text-[#20245B]">
                      Suggested / Manual Edit:
                      <textarea
                        rows={2}
                        value={sideDraftCorrection}
                        onChange={(e) => {
                          setSideDraftCorrection(e.target.value);
                          handleEditIssueText(activeIssue.id, e.target.value);
                        }}
                        className="mt-1 w-full rounded-lg border border-emerald-300 bg-emerald-50/40 p-2 text-xs font-normal text-[#20245B] outline-none focus:border-[#3154B8]"
                      />
                    </label>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => handleAcceptIssue(activeIssue.id, sideDraftCorrection)}
                      className="inline-flex items-center gap-1 rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-bold text-white"
                    >
                      <Check size={12} /> Accept
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRejectIssue(activeIssue.id)}
                      className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-white px-3 py-1.5 text-xs font-semibold text-rose-700"
                    >
                      <X size={12} /> Reject
                    </button>
                  </div>
                </div>
              )}

              <ResumePreview
                data={resumeData}
                analysis={analysis}
                activeIssueId={activeIssueId}
                highlightEnabled={highlightMistakes && Boolean(analysis)}
                onSelectSection={(sec) => setActiveSection(sec)}
                onSelectIssue={handleSelectIssue}
                compact
                printable
              />
            </div>
          </div>
        </div>
      )}

      {/* 2. RESUME ANALYSER (Upload PDF/DOCX + Active Studio ATS & JD Audit) */}
      {activeTab === 'analyser' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#DCE3F5] bg-white p-4">
            <div>
              <h3 className="text-base font-extrabold text-[#20245B]">
                Resume Analyser &amp; Job Description Matcher
              </h3>
              <p className="text-xs text-[#66739A]">
                Upload any PDF/DOCX resume or audit your active Resume Builder document for ATS readiness, 1-page fit, action verbs, and JD keywords.
              </p>
            </div>
            <div className="inline-flex rounded-xl border border-[#DCE3F5] bg-[#F8FAFF] p-1">
              <button
                type="button"
                onClick={() => setAnalyserSource('upload')}
                className={`rounded-lg px-3.5 py-1.5 text-xs font-bold transition-colors whitespace-nowrap ${
                  analyserSource === 'upload' ? 'bg-[#20245B] text-white' : 'text-[#20245B] hover:bg-white'
                }`}
              >
                Upload PDF / DOCX
              </button>
              <button
                type="button"
                onClick={() => setAnalyserSource('studio')}
                className={`rounded-lg px-3.5 py-1.5 text-xs font-bold transition-colors whitespace-nowrap ${
                  analyserSource === 'studio' ? 'bg-[#20245B] text-white' : 'text-[#20245B] hover:bg-white'
                }`}
              >
                Audit Active Studio Resume
              </button>
            </div>
          </div>

          {analyserSource === 'upload' ? (
            <ResumeUploadPanel
              uploadedResumes={uploadedResumes}
              activeDrives={activeDrives}
              defaultTargetRole={targetRole}
              loading={loadingLists}
              busyUpload={busyUpload}
              uploadProgress={uploadProgress}
              busyAtsId={busyUploadAtsId}
              busyAnalyzeId={busyUploadAnalyzeId}
              busyReferenceId={busyUploadRefId}
              uploadError={uploadError}
              onUpload={handleUploadFile}
              onRunAtsCheck={handleRunUploadedAtsCheck}
              onAnalyzeUploaded={handleAnalyzeUploaded}
              onGenerateUploadedReference={handleGenerateUploadedRef}
              onImportToEditor={handleImportUploadedToEditor}
              onSaveDirectlyToStudio={handleSaveDirectlyFromUpload}
              onDeleteUploaded={handleDeleteUploaded}
            />
          ) : (
            <div className="space-y-5">
              {/* Studio ATS + Keyword Matcher Bar */}
              <section className="rounded-2xl border border-[#DCE3F5] bg-white p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EDF0F7] pb-3">
                  <div>
                    <h4 className="text-sm font-extrabold text-[#20245B]">
                      Audit Active Resume: &ldquo;{resumeTitle || 'My Placement Resume'}&rdquo;
                    </h4>
                    <p className="text-xs text-[#66739A]">
                      Select an active campus drive or paste a Job Description to score keyword coverage and run full ATS formatting checks.
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={busyStudioAudit}
                    onClick={() => handleRunStudioAtsCheck(studioAuditJd, false)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#3154B8] px-4 py-2 text-xs font-bold text-white hover:bg-[#264498] disabled:opacity-50 whitespace-nowrap shrink-0"
                  >
                    {busyStudioAudit ? <LoaderCircle size={14} className="animate-spin" /> : <FileCheck2 size={14} />}
                    {busyStudioAudit ? 'Running Audit…' : 'Run ATS & JD Check'}
                  </button>
                </div>

                <div className="grid gap-3 md:grid-cols-2">
                  <label className="text-xs font-semibold text-[#252B63]">
                    Select Active Campus Drive (Optional)
                    <select
                      value={studioAuditDriveId}
                      onChange={(e) => {
                        const val = e.target.value;
                        setStudioAuditDriveId(val);
                        const drive = activeDrives.find((d) => String(d._id || d.id) === String(val));
                        if (drive) {
                          const composed = [
                            `Company: ${drive.companyName || ''}`,
                            `Role: ${drive.jobRole || drive.jobTitle || ''}`,
                            drive.skills?.length ? `Required Skills: ${drive.skills.join(', ')}` : '',
                            drive.description ? `Description: ${drive.description}` : '',
                          ]
                            .filter(Boolean)
                            .join('\n');
                          setStudioAuditJd(composed);
                        }
                      }}
                      className="mt-1 w-full rounded-xl border border-[#DCE3F5] bg-[#FBFCFF] px-3 py-2 text-xs text-[#20245B] outline-none focus:border-[#3154B8]"
                    >
                      <option value="">-- Choose an active drive --</option>
                      {activeDrives.map((d) => (
                        <option key={d._id || d.id} value={d._id || d.id}>
                          {d.companyName} — {d.jobRole || d.jobTitle}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="text-xs font-semibold text-[#252B63] md:col-span-2">
                    Job Description Text (Optional for Keyword Matching)
                    <textarea
                      rows={3}
                      value={studioAuditJd}
                      onChange={(e) => setStudioAuditJd(e.target.value)}
                      placeholder="Paste required skills & job description..."
                      className="mt-1 w-full rounded-xl border border-[#DCE3F5] bg-[#FBFCFF] px-3 py-2 text-xs text-[#20245B] outline-none focus:border-[#3154B8]"
                    />
                  </label>
                </div>
              </section>

              {studioAudit && (
                <DeterministicAtsCard
                  audit={studioAudit}
                  title={`ATS & Formatting Audit — ${resumeTitle || 'Active Resume'}`}
                  onJumpToSection={(secKey) => {
                    setActiveSection(secKey);
                    setActiveTab('editor');
                  }}
                />
              )}

              <JobMatchAndRoadmapPanel
                mode="jd"
                targetRole={targetRole}
                activeDrives={activeDrives}
                analysisHistory={analysisHistory}
                jdMatch={jdMatch}
                busyJd={busyJd}
                jdError={jdError}
                onMatchJobDescription={handleMatchJd}
                onSaveRoleSpecificVersion={handleSaveRoleSpecificVersion}
                busySaveRoleVersion={busySaveRoleVersion}
              />
            </div>
          )}
        </div>
      )}

      {/* 3. TEMPLATES + LIVE SIDE-BY-SIDE PREVIEW */}
      {activeTab === 'templates' && (
        <div className="grid gap-5 xl:grid-cols-12 items-start">
          <section className="xl:col-span-7 rounded-2xl border border-[#DCE3F5] bg-white p-5 space-y-4">
            <div className="border-b border-[#EDF0F7] pb-3">
              <h3 className="text-lg font-extrabold text-[#20245B]">
                {RESUME_TEMPLATES.length} ATS &amp; Modern Resume Templates
              </h3>
              <p className="text-xs text-[#66739A]">
                Includes Overleaf / Jake&apos;s ATS classic single-column, academic, engineering, and two-column styles. Your entered data never resets.
              </p>
            </div>

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <label className="text-xs font-semibold text-[#252B63]">
                Font Family
                <select
                  value={resumeData.style?.fontFamily || 'sans'}
                  onChange={(e) => updateStyle({ fontFamily: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-[#DCE3F5] px-2.5 py-2 text-xs text-[#20245B]"
                >
                  {FONT_OPTIONS.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="text-xs font-semibold text-[#252B63]">
                Font Size
                <select
                  value={resumeData.style?.fontSize || '12'}
                  onChange={(e) => updateStyle({ fontSize: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-[#DCE3F5] px-2.5 py-2 text-xs text-[#20245B]"
                >
                  <option value="10">10pt Compact</option>
                  <option value="11">11pt Small</option>
                  <option value="12">12pt Standard</option>
                  <option value="13">13pt Large</option>
                </select>
              </label>

              <label className="text-xs font-semibold text-[#252B63]">
                Page Layout Mode
                <select
                  value={resumeData.style?.pageMode || 'auto'}
                  onChange={(e) => updateStyle({ pageMode: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-[#DCE3F5] px-2.5 py-2 text-xs text-[#20245B]"
                >
                  <option value="auto">Multi-Page Auto</option>
                  <option value="one-page">One-Page Fit</option>
                </select>
              </label>

              <div className="flex items-end gap-2">
                <label className="flex-1 text-xs font-semibold text-[#252B63]">
                  Accent
                  <input
                    type="color"
                    value={resumeData.style?.accentColor || '#20245B'}
                    onChange={(e) => updateStyle({ accentColor: e.target.value })}
                    className="mt-1 h-[34px] w-full rounded-lg border border-[#DCE3F5] p-0.5"
                  />
                </label>
              </div>
            </div>

            <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
              {RESUME_TEMPLATES.map((tpl) => {
                const isSelected = (resumeData.style?.template || 'ats-classic') === tpl.id;
                return (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => applyTemplateById(tpl.id)}
                    className={`group flex flex-col justify-between rounded-xl border p-3 text-left transition-colors ${
                      isSelected
                        ? 'border-[#3154B8] bg-[#F5F7FF] ring-2 ring-[#3154B8]/25'
                        : 'border-[#DCE3F5] bg-white hover:border-[#3154B8]/60'
                    }`}
                  >
                    <div className="w-full space-y-2">
                      <TemplateCardThumbnail tpl={tpl} />
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-xs font-extrabold text-[#20245B]">{tpl.name}</span>
                        <span className="rounded border border-[#DCE3F5] bg-slate-50 px-1.5 py-0.5 text-[10px] font-bold text-[#66739A]">
                          {tpl.tag}
                        </span>
                      </div>
                      <p className="text-[11px] leading-snug text-[#66739A]">{tpl.description}</p>
                    </div>
                    <div className="mt-2.5 flex items-center justify-between border-t border-[#EDF0F7] pt-2 text-[11px] font-bold">
                      <span className="text-emerald-700">ATS Ready</span>
                      {isSelected ? (
                        <span className="inline-flex items-center gap-1 text-[#3154B8]">
                          <Check size={12} /> Active
                        </span>
                      ) : (
                        <span className="text-[#20245B] group-hover:text-[#3154B8]">Apply →</span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          <div className="xl:col-span-5 xl:sticky xl:top-4 space-y-3">
            <div className="flex items-center justify-between rounded-2xl border border-[#DCE3F5] bg-white px-4 py-2.5 text-xs">
              <span className="font-bold text-[#20245B]">Live Template Preview</span>
              <button
                type="button"
                onClick={() => downloadResumePdf(resumeData, resumeTitle)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#3154B8] px-3 py-1.5 font-bold text-white hover:bg-[#264498]"
              >
                <Download size={12} /> Download PDF
              </button>
            </div>
            <ResumePreview data={resumeData} compact />
          </div>
        </div>
      )}

      {/* 4. SAVED VERSIONS (HISTORY) */}
      {activeTab === 'history' && (
        <ResumeHistoryPanel
          resumes={savedResumes}
          activeResumeId={activeResumeId}
          loading={loadingLists}
          onLoadResume={handleLoadResume}
          onCreateNew={handleCreateNewBlank}
          onRenameResume={handleRenameResume}
          onDuplicateResume={handleDuplicateResume}
          onDeleteResume={handleDeleteResume}
          onFetchFullResume={handleFetchFullResume}
          onRestoreVersion={handleRestoreVersion}
        />
      )}

      {/* 5. AI REVIEW & SIDE-BY-SIDE COMPARE */}
      {activeTab === 'ai-review' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#DCE3F5] bg-white p-4">
            <div className="inline-flex rounded-xl border border-[#DCE3F5] bg-[#F8FAFF] p-1">
              <button
                type="button"
                onClick={() => setAiReviewView('review')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-bold whitespace-nowrap ${
                  aiReviewView === 'review' ? 'bg-[#20245B] text-white' : 'text-[#20245B] hover:bg-white'
                }`}
              >
                <Sparkles size={13} /> Gemini Mistake Review
              </button>
              <button
                type="button"
                onClick={() => setAiReviewView('compare')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-bold whitespace-nowrap ${
                  aiReviewView === 'compare' ? 'bg-[#20245B] text-white' : 'text-[#20245B] hover:bg-white'
                }`}
              >
                <GitCompare size={13} /> Original vs AI Reference
              </button>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={busyAnalysis}
                onClick={() => handleAnalyzeResume(false)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#3154B8] px-4 py-2 text-xs font-bold text-white hover:bg-[#264498] disabled:opacity-50 whitespace-nowrap"
              >
                {busyAnalysis ? <LoaderCircle size={13} className="animate-spin" /> : <Sparkles size={13} />}
                {busyAnalysis ? 'Analysing…' : 'Analyse Resume with Gemini AI'}
              </button>
              <button
                type="button"
                disabled={busyReference}
                onClick={() => handleGenerateReference(true)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#DCE3F5] bg-white px-3.5 py-2 text-xs font-bold text-[#20245B] hover:bg-[#F5F7FF] disabled:opacity-50 whitespace-nowrap"
              >
                {busyReference ? <LoaderCircle size={13} className="animate-spin" /> : <GitCompare size={13} />}
                Generate AI Reference
              </button>
            </div>
          </div>

          {aiReviewView === 'review' ? (
            <ResumeAnalysisPanel
              analysis={analysis}
              busyAnalysis={busyAnalysis}
              busyReference={busyReference}
              busyApplyAccepted={busyApplyAccepted}
              error={analysisError}
              activeIssueId={activeIssueId}
              onSelectIssue={(issue) => handleSelectIssue(issue)}
              onAcceptIssue={handleAcceptIssue}
              onRejectIssue={handleRejectIssue}
              onEditIssueText={handleEditIssueText}
              onApplyAllAccepted={handleApplyAllAccepted}
              onSaveCorrectedCopy={handleSaveCorrectedCopy}
              onGenerateReference={() => handleGenerateReference(true)}
              onApplyTemplate={applyTemplateById}
              onNavigateSection={(secKey) => {
                setActiveSection(secKey);
                setActiveTab('editor');
              }}
            />
          ) : (
            <ResumeComparisonView
              originalData={originalResumeSnapshot || resumeData}
              originalTitle={resumeTitle}
              targetRole={targetRole}
              referenceResult={referenceResult}
              busyReference={busyReference}
              busySaveReference={busySaveReference}
              error={referenceError}
              onGenerateReference={() => handleGenerateReference(false)}
              onApplySection={handleApplyReferenceSection}
              onSaveReferenceSeparately={handleSaveReferenceSeparately}
              onUseReferenceAsEditableCopy={handleUseReferenceAsEditableCopy}
            />
          )}
        </div>
      )}

      {/* 6. SKILL GAP ROADMAP & INTERVIEW PREP */}
      {activeTab === 'prep' && (
        <div className="space-y-6">
          <JobMatchAndRoadmapPanel
            mode="skill-gap"
            targetRole={targetRole}
            analysisHistory={analysisHistory}
            roadmap={roadmap}
            busyRoadmap={busyRoadmap}
            roadmapError={roadmapError}
            onGetSkillGap={handleGetRoadmap}
          />

          <section className="rounded-2xl border border-[#DCE3F5] bg-white p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EDF0F7] pb-4">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-[#3154B8]">
                  Resume-Integrated Interview Readiness
                </p>
                <h3 className="mt-1 text-lg font-extrabold text-[#20245B]">
                  Prepare for Interviews Using Your Actual Resume
                </h3>
                <p className="text-xs text-[#66739A]">
                  Generate role-specific technical, project, and HR questions directly from your skills and projects, then practice inside the Mock Interview simulator.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={busyInterview}
                  onClick={() => generateInterviewQuestionsFromResume(false)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#DCE3F5] bg-[#F8FAFF] px-4 py-2.5 text-xs font-bold text-[#20245B] hover:bg-[#EEF0FF] disabled:opacity-50"
                >
                  {busyInterview ? <LoaderCircle size={14} className="animate-spin" /> : <Sparkles size={14} />}
                  Generate Questions Preview
                </button>
                <button
                  type="button"
                  disabled={busyInterview}
                  onClick={() => generateInterviewQuestionsFromResume(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#3154B8] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#264498] disabled:opacity-50"
                >
                  {busyInterview ? <LoaderCircle size={14} className="animate-spin" /> : <MessageSquareCode size={14} />}
                  Open Mock Interview Simulator
                </button>
              </div>
            </div>

            {interviewError && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-900">
                {interviewError}
              </div>
            )}

            {interviewQuestions.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[#C8D4EE] bg-[#FBFCFF] p-8 text-center">
                <MessageSquareCode size={24} className="mx-auto text-[#3154B8]" />
                <p className="mt-2 text-sm font-bold text-[#20245B]">Personalized Question Bank Ready</p>
                <p className="mx-auto mt-1 max-w-lg text-xs text-[#66739A]">
                  Click <b>Generate Questions Preview</b> to inspect questions built around your actual projects and skills, or click <b>Open Mock Interview Simulator</b> to answer and receive evaluation.
                </p>
              </div>
            ) : (
              <div className="grid gap-3 md:grid-cols-2">
                {interviewQuestions.map((q, idx) => (
                  <div key={idx} className="rounded-xl border border-[#DCE3F5] bg-[#FBFCFF] p-4 space-y-1.5 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-bold uppercase tracking-wider text-[#3154B8]">
                        Q{idx + 1} · {q.type || 'Technical'}
                      </span>
                      {q.focusArea && <span className="text-[11px] font-semibold text-[#66739A]">{q.focusArea}</span>}
                    </div>
                    <p className="text-sm font-bold text-[#20245B]">{q.question}</p>
                    {q.tips && <p className="text-[#66739A]">Prep focus: {q.tips}</p>}
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* Unsaved Changes Mode Switch Confirmation Modal */}
      <Modal
        isOpen={Boolean(pendingModeSwitch)}
        onClose={() => setPendingModeSwitch(null)}
        title="Unsaved Resume Changes"
        subtitle="Your saved resumes remain safe. Choose what to do with your current edits before switching."
        maxWidth="sm"
      >
        <div className="space-y-4 text-xs text-[#252B63]">
          <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-3 text-amber-900">
            <AlertTriangle size={16} className="mt-0.5 shrink-0 text-amber-600" />
            <p>
              You have unsaved edits in your active resume. Save a draft first or proceed with switching.
            </p>
          </div>
          <div className="flex flex-wrap justify-end gap-2">
            <button
              type="button"
              onClick={() => setPendingModeSwitch(null)}
              className="rounded-lg border border-[#DCE3F5] px-3 py-2 font-semibold text-[#20245B]"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => performModeSwitch(pendingModeSwitch.targetMode)}
              className="rounded-lg border border-rose-200 bg-white px-3 py-2 font-semibold text-rose-700 hover:bg-rose-50"
            >
              Switch Without Saving
            </button>
            <button
              type="button"
              onClick={async () => {
                const target = pendingModeSwitch.targetMode;
                const ok = await handleSave(true);
                if (ok) performModeSwitch(target);
              }}
              className="rounded-lg bg-[#20245B] px-3.5 py-2 font-bold text-white hover:bg-[#171b47]"
            >
              Save Draft &amp; Switch
            </button>
          </div>
        </div>
      </Modal>

      {/* Visual Template Gallery Modal */}
      <TemplateGalleryModal
        isOpen={templateGalleryOpen}
        onClose={() => setTemplateGalleryOpen(false)}
        activeTemplateId={resumeData.style?.template || 'ats-classic'}
        onSelectTemplate={(tpl) => applyTemplateById(tpl.id)}
      />

      {/* Full Resume View Modal */}
      <Modal
        isOpen={previewModalOpen}
        onClose={() => setPreviewModalOpen(false)}
        title={resumeTitle || 'Resume Preview'}
        subtitle="Full clean preview without mistake highlights"
        maxWidth="2xl"
      >
        <div className="max-h-[75vh] overflow-y-auto space-y-4">
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => downloadResumePdf(resumeData, resumeTitle)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#3154B8] px-4 py-2 text-xs font-bold text-white"
            >
              <Download size={14} /> Download PDF
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#20245B] px-4 py-2 text-xs font-bold text-white"
            >
              <Printer size={14} /> Print
            </button>
          </div>
          <ResumePreview data={resumeData} />
        </div>
      </Modal>

      {/* Share Resume Modal */}
      <Modal
        isOpen={shareModalOpen}
        onClose={() => setShareModalOpen(false)}
        title="Share Saved Resume"
        subtitle="Generate or revoke a private read-only recruiter share link."
        maxWidth="md"
      >
        <div className="space-y-4 text-xs">
          {!activeResumeId ? (
            <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-amber-900">
              Please save your resume first by clicking <b>Save Resume</b> before sharing.
            </p>
          ) : (
            <>
              <div className="space-y-2">
                <p className="font-bold text-[#20245B]">Sharing Permission</p>
                <div className="flex gap-3">
                  {[
                    ['view', 'View Only'],
                    ['download', 'View & Download'],
                  ].map(([val, lbl]) => (
                    <label
                      key={val}
                      className={`flex flex-1 cursor-pointer items-center gap-2 rounded-xl border p-3 font-semibold ${
                        sharePerm === val ? 'border-[#3154B8] bg-[#EEF0FF] text-[#3154B8]' : 'border-[#DCE3F5]'
                      }`}
                    >
                      <input
                        type="radio"
                        name="sharePerm"
                        checked={sharePerm === val}
                        onChange={() => setSharePerm(val)}
                      />
                      {lbl}
                    </label>
                  ))}
                </div>
              </div>

              {shareUrl && (
                <div className="rounded-xl border border-[#DCE3F5] bg-[#F8FAFF] p-3 space-y-2">
                  <p className="font-bold text-[#20245B]">Active Share URL (Browser Preview Link)</p>
                  <div className="flex flex-wrap items-center gap-2">
                    <input readOnly value={shareUrl} className="min-w-[180px] flex-1 rounded-lg border border-[#DCE3F5] bg-white px-2.5 py-1.5 text-xs" />
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(shareUrl);
                        showToast('Link copied.', 'success');
                      }}
                      className="inline-flex items-center gap-1 rounded-lg bg-[#20245B] px-2.5 py-1.5 font-semibold text-white"
                    >
                      <Copy size={12} /> Copy
                    </button>
                    {typeof navigator !== 'undefined' && typeof navigator.share === 'function' && (
                      <button
                        type="button"
                        onClick={() => {
                          navigator.share({
                            title: resumeTitle || 'Shared Resume',
                            text: 'View my placement resume',
                            url: shareUrl,
                          }).catch(() => {});
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-[#DCE3F5] bg-white px-2.5 py-1.5 font-semibold text-[#20245B]"
                      >
                        <Share2 size={12} /> Share
                      </button>
                    )}
                  </div>
                </div>
              )}

              <div className="flex flex-wrap justify-between gap-2 pt-2">
                <button
                  type="button"
                  disabled={busyShare}
                  onClick={handleRevokeShareLink}
                  className="rounded-xl border border-rose-200 px-3.5 py-2 font-semibold text-rose-600 hover:bg-rose-50 disabled:opacity-50"
                >
                  Revoke Link
                </button>
                <button
                  type="button"
                  disabled={busyShare}
                  onClick={handleCreateShareLink}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#3154B8] px-4 py-2 font-bold text-white hover:bg-[#264498] disabled:opacity-50"
                >
                  <Check size={13} /> {busyShare ? 'Creating…' : 'Create & Copy Share Link'}
                </button>
              </div>
            </>
          )}
        </div>
      </Modal>
    </div>
  );
};
