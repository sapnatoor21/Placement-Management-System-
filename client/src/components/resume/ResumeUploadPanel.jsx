import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  BriefcaseBusiness,
  CheckCircle2,
  Download,
  Edit3,
  Eye,
  FileCheck2,
  FileText,
  FileUp,
  Info,
  LoaderCircle,
  Save,
  Sparkles,
  Trash2,
  Wand2,
  X,
} from 'lucide-react';
import { api } from '../../services/api';
import { ResumeAnalysisPanel } from './ResumeAnalysisPanel';
import { ResumePreview } from './ResumePreview';
import { DeterministicAtsCard } from './DeterministicAtsCard';
import { PdfViewerModal } from '../common/PdfViewerModal';
import { downloadResumePdf } from '../../utils/resumePdf';

const MAX_BYTES = 5 * 1024 * 1024;
const ALLOWED_EXT = ['.pdf', '.doc', '.docx'];

export const ResumeUploadPanel = ({
  uploadedResumes = [],
  activeDrives = [],
  defaultTargetRole = '',
  loading = false,
  busyUpload = false,
  uploadProgress = 0,
  busyAtsId = '',
  busyAnalyzeId = '',
  busyReferenceId = '',
  uploadError = '',
  onUpload,
  onRunAtsCheck,
  onAnalyzeUploaded,
  onGenerateUploadedReference,
  onImportToEditor,
  onSaveDirectlyToStudio,
  onDeleteUploaded,
}) => {
  const [selectedFile, setSelectedFile] = useState(null);
  const [targetRole, setTargetRole] = useState(defaultTargetRole || '');
  const [selectedDriveId, setSelectedDriveId] = useState('');
  const [jobDescription, setJobDescription] = useState('');
  const [showJdInput, setShowJdInput] = useState(false);
  const [validationError, setValidationError] = useState('');
  const [selectedId, setSelectedId] = useState('');
  const [showTextId, setShowTextId] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState('');
  const [previewItem, setPreviewItem] = useState(null);
  const [isDragging, setIsDragging] = useState(false);
  const [busySaveDirect, setBusySaveDirect] = useState(false);
  const fileInputRef = useRef(null);

  const [reviewDraft, setReviewDraft] = useState({
    fullName: '',
    email: '',
    phone: '',
    course: '',
    skillsText: '',
    summary: '',
  });

  useEffect(() => {
    if (defaultTargetRole && !targetRole) setTargetRole(defaultTargetRole);
  }, [defaultTargetRole]);

  const handleSelectDrive = (driveId) => {
    setSelectedDriveId(driveId);
    const drive = activeDrives.find((d) => String(d._id || d.id) === String(driveId));
    if (drive) {
      const role = drive.jobRole || drive.jobTitle || '';
      if (role) setTargetRole(role);
      const composed = [
        `Company: ${drive.companyName || ''}`,
        `Role: ${role}`,
        drive.skills?.length ? `Required Skills: ${drive.skills.join(', ')}` : '',
        drive.description ? `Job Description:\n${drive.description}` : '',
        drive.eligibility ? `Eligibility: ${drive.eligibility}` : '',
      ]
        .filter(Boolean)
        .join('\n');
      setJobDescription(composed);
      setShowJdInput(true);
    }
  };

  const handleFileChange = (file) => {
    setValidationError('');
    if (!file) {
      setSelectedFile(null);
      return;
    }
    const lower = file.name.toLowerCase();
    const okExt = ALLOWED_EXT.some((ext) => lower.endsWith(ext));
    if (!okExt) {
      setValidationError('Unsupported file format. Only PDF, DOC, and DOCX files are allowed.');
      setSelectedFile(null);
      return;
    }
    if (file.size > MAX_BYTES) {
      setValidationError('File exceeds the 5 MB upload limit. Please compress or choose a smaller file.');
      setSelectedFile(null);
      return;
    }
    setSelectedFile(file);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    const dropped = e.dataTransfer?.files?.[0];
    if (dropped) handleFileChange(dropped);
  };

  const handleUploadSubmit = async (e) => {
    e.preventDefault();
    if (!selectedFile) return;
    const res = await onUpload?.(selectedFile, targetRole.trim(), jobDescription.trim());
    if (res?.resume?._id || res?.resume?.id) {
      setSelectedId(res.resume._id || res.resume.id);
      setSelectedFile(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const downloadOriginalFile = async (item) => {
    const id = item._id || item.id;
    const token = localStorage.getItem('kmv_placement_auth_token');
    const url = api.resume.getFileUrl(id);
    const response = await fetch(url, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!response.ok) return;
    const blob = await response.blob();
    const blobUrl = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = blobUrl;
    link.download = item.originalName || `${item.title || 'resume'}.${item.fileType || 'pdf'}`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(blobUrl);
  };

  const activeItem =
    uploadedResumes.find((r) => (r._id || r.id) === selectedId) || uploadedResumes[0] || null;
  const activeItemId = activeItem?._id || activeItem?.id || '';

  useEffect(() => {
    if (!activeItem?.structuredData) return;
    const sd = activeItem.structuredData;
    setReviewDraft({
      fullName: sd.personalInfo?.fullName || '',
      email: sd.personalInfo?.email || '',
      phone: sd.personalInfo?.phone || '',
      course: sd.education?.[0]?.course || '',
      skillsText: Array.isArray(sd.technicalSkills) ? sd.technicalSkills.join(', ') : '',
      summary: sd.summary || '',
    });
  }, [activeItemId, activeItem?.structuredData]);

  const buildEditedStructuredData = () => {
    if (!activeItem?.structuredData) return null;
    const sd = JSON.parse(JSON.stringify(activeItem.structuredData));
    sd.personalInfo = {
      ...(sd.personalInfo || {}),
      fullName: reviewDraft.fullName.trim(),
      email: reviewDraft.email.trim(),
      phone: reviewDraft.phone.trim(),
    };
    const eduList = Array.isArray(sd.education) && sd.education.length ? [...sd.education] : [{}];
    eduList[0] = { ...(eduList[0] || {}), course: reviewDraft.course.trim() };
    sd.education = eduList;
    sd.technicalSkills = reviewDraft.skillsText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    sd.summary = reviewDraft.summary.trim();
    return sd;
  };

  const isGeminiErrorString = (txt = '') =>
    /MY_GEMINI_API_KEY|GEMINI_API_KEY|OPENROUTER_API_KEY|GROQ_API_KEY|OPENAI_API_KEY|No AI provider|Settings > Secrets|API_KEY_INVALID|API key not valid|Gemini/i.test(String(txt));

  return (
    <div className="space-y-5">
      {/* Upload & Target JD Card */}
      <section className="rounded-2xl border border-[#DCE3F5] bg-white p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#EDF0F7] pb-3">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-[#3154B8]">
              Upload &amp; Analyse Existing Resume
            </p>
            <h3 className="mt-1 text-lg font-extrabold text-[#20245B]">
              Upload PDF, DOC, or DOCX Resume (Max 5 MB)
            </h3>
            <p className="text-xs text-[#66739A]">
              Extracts sections, checks ATS formatting &amp; 1-page length, matches keywords against any Job Description, and lets you import straight into the Resume Builder.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowJdInput((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold whitespace-nowrap shrink-0 ${
              showJdInput || jobDescription.trim()
                ? 'border-[#3154B8] bg-[#EEF0FF] text-[#3154B8]'
                : 'border-[#DCE3F5] bg-[#F8FAFF] text-[#20245B] hover:bg-[#EEF0FF]'
            }`}
          >
            <BriefcaseBusiness size={13} />
            {showJdInput ? 'Hide Job Description' : 'Match Against JD (Optional)'}
          </button>
        </div>

        <form onSubmit={handleUploadSubmit} className="space-y-3">
          <div
            onDragEnter={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={(e) => {
              e.preventDefault();
              setIsDragging(false);
            }}
            onDrop={handleDrop}
            onClick={() => fileInputRef.current?.click()}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                fileInputRef.current?.click();
              }
            }}
            className={`cursor-pointer rounded-2xl border-2 border-dashed p-5 text-center transition-colors ${
              isDragging
                ? 'border-[#3154B8] bg-[#EEF0FF]'
                : selectedFile
                  ? 'border-emerald-400 bg-emerald-50/40'
                  : 'border-[#C8D4EE] bg-[#FBFCFF] hover:border-[#3154B8]'
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
              onChange={(e) => handleFileChange(e.target.files?.[0] || null)}
              className="hidden"
            />
            {selectedFile ? (
              <div className="flex flex-wrap items-center justify-center gap-3">
                <CheckCircle2 size={20} className="text-emerald-600" />
                <div className="text-left">
                  <p className="text-xs font-bold text-[#20245B]">{selectedFile.name}</p>
                  <p className="text-[11px] text-[#66739A]">
                    {(selectedFile.size / 1024).toFixed(1)} KB · Ready to upload, extract &amp; audit
                  </p>
                </div>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setSelectedFile(null);
                    if (fileInputRef.current) fileInputRef.current.value = '';
                  }}
                  className="rounded-lg border border-slate-200 bg-white p-1 text-slate-500 hover:text-rose-600"
                  title="Remove selected file"
                >
                  <X size={14} />
                </button>
              </div>
            ) : (
              <div className="space-y-1">
                <FileUp size={24} className="mx-auto text-[#3154B8]" />
                <p className="text-xs font-bold text-[#20245B]">
                  Drag &amp; drop your resume here, or <span className="text-[#3154B8] underline">browse file</span>
                </p>
                <p className="text-[11px] text-[#66739A]">Accepted formats: PDF, DOC, DOCX · Max size: 5 MB</p>
              </div>
            )}
          </div>

          {showJdInput && (
            <div className="grid gap-3 rounded-xl border border-[#DCE3F5] bg-[#F8FAFF] p-3.5 md:grid-cols-2">
              <label className="text-xs font-semibold text-[#252B63]">
                Pick Active Placement Drive (Optional)
                <select
                  value={selectedDriveId}
                  onChange={(e) => handleSelectDrive(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[#DCE3F5] bg-white px-3 py-2 text-xs text-[#20245B] outline-none focus:border-[#3154B8]"
                >
                  <option value="">-- Choose an active campus drive --</option>
                  {activeDrives.map((d) => (
                    <option key={d._id || d.id} value={d._id || d.id}>
                      {d.companyName} — {d.jobRole || d.jobTitle}
                    </option>
                  ))}
                </select>
              </label>
              <label className="text-xs font-semibold text-[#252B63] md:col-span-2">
                Job Description Text for Keyword Match
                <textarea
                  rows={3}
                  value={jobDescription}
                  onChange={(e) => setJobDescription(e.target.value)}
                  placeholder="Paste target job requirements (React, Node.js, SQL, REST APIs, Python, communication...) to see matched & missing keywords."
                  className="mt-1 w-full rounded-xl border border-[#DCE3F5] bg-white px-3 py-2 text-xs text-[#20245B] outline-none focus:border-[#3154B8]"
                />
              </label>
            </div>
          )}

          <div className="grid gap-3 md:grid-cols-[1fr_auto] items-end">
            <label className="text-xs font-semibold text-[#252B63]">
              Target Job Role (Optional)
              <input
                value={targetRole}
                onChange={(e) => setTargetRole(e.target.value)}
                placeholder="e.g. Data Analyst, Software Developer, Full Stack Intern"
                className="mt-1 w-full rounded-xl border border-[#DCE3F5] px-3 py-2.5 text-xs text-[#20245B] outline-none focus:border-[#3154B8]"
              />
            </label>
            <button
              type="submit"
              disabled={!selectedFile || busyUpload}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#3154B8] px-5 py-2.5 text-xs font-bold text-white hover:bg-[#264498] disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              {busyUpload ? <LoaderCircle size={14} className="animate-spin" /> : <FileUp size={14} />}
              {busyUpload ? `Uploading & Analysing (${uploadProgress}%)…` : 'Upload & Analyse Resume'}
            </button>
          </div>

          {busyUpload && (
            <div className="space-y-1 rounded-xl border border-[#DCE3F5] bg-[#F8FAFF] p-3">
              <div className="flex items-center justify-between text-[11px] font-bold text-[#20245B]">
                <span>{uploadProgress < 100 ? 'Uploading file to server…' : 'Extracting text & running ATS audit…'}</span>
                <span className="tabular-nums text-[#3154B8]">{uploadProgress}%</span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200">
                <div
                  className="h-full rounded-full bg-[#3154B8] transition-all duration-200"
                  style={{ width: `${Math.max(8, uploadProgress)}%` }}
                />
              </div>
            </div>
          )}
        </form>

        {(validationError || uploadError) && (
          <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-xs text-rose-900">
            <AlertCircle size={16} className="mt-0.5 shrink-0 text-rose-600" />
            <span>{validationError || uploadError}</span>
          </div>
        )}
      </section>

      {/* Uploaded Files List */}
      <section className="rounded-2xl border border-[#DCE3F5] bg-white p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="text-sm font-bold text-[#20245B]">
            Uploaded &amp; Preserved Files ({uploadedResumes.length})
          </h4>
          {activeItem && onRunAtsCheck && (
            <button
              type="button"
              disabled={busyAtsId === activeItemId}
              onClick={() => onRunAtsCheck(activeItemId, targetRole.trim(), jobDescription.trim())}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#3154B8]/40 bg-[#F5F7FF] px-3 py-1.5 text-xs font-bold text-[#3154B8] hover:bg-[#EEF0FF] disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              {busyAtsId === activeItemId ? <LoaderCircle size={13} className="animate-spin" /> : <FileCheck2 size={13} />}
              Re-run ATS &amp; JD Audit on Selected
            </button>
          )}
        </div>

        {loading ? (
          <div className="py-6 text-center text-xs text-[#66739A]">
            <LoaderCircle size={20} className="mx-auto animate-spin text-[#3154B8]" />
          </div>
        ) : uploadedResumes.length === 0 ? (
          <p className="text-xs text-[#66739A]">No uploaded resume files yet. Upload a PDF or DOCX above to inspect ATS score, missing skills, and extracted sections.</p>
        ) : (
          <div className="divide-y divide-[#EDF0F7]">
            {uploadedResumes.map((item) => {
              const id = item._id || item.id;
              const isSelected = activeItem && (activeItem._id || activeItem.id) === id;
              const displayScore = item.atsScore || item.deterministicAnalysis?.atsScore || 0;
              return (
                <div
                  key={id}
                  className={`flex flex-col justify-between gap-3 py-3.5 lg:flex-row lg:items-center ${
                    isSelected ? 'bg-[#F8FAFF] -mx-3 px-3 rounded-xl' : ''
                  }`}
                >
                  <div className="min-w-0 cursor-pointer" onClick={() => setSelectedId(id)}>
                    <div className="flex flex-wrap items-center gap-2">
                      <FileText size={15} className="text-[#3154B8]" />
                      <span className="text-sm font-bold text-[#20245B]">{item.originalName || item.title}</span>
                      <span className="rounded border border-[#DCE3F5] bg-white px-2 py-0.5 text-[10px] font-bold uppercase text-[#66739A]">
                        {item.fileType || 'file'}
                      </span>
                      {displayScore > 0 && (
                        <span className="rounded border border-[#DCE3F5] bg-[#EEF0FF] px-2 py-0.5 text-[11px] font-bold tabular-nums text-[#3154B8]">
                          ATS: {displayScore}%
                        </span>
                      )}
                      {item.pageCount > 0 && (
                        <span className="rounded border border-[#DCE3F5] bg-white px-2 py-0.5 text-[10px] font-semibold tabular-nums text-[#66739A]">
                          {item.pageCount} pg
                        </span>
                      )}
                      {item.fileStatus === 'missing' && (
                        <span className="inline-flex items-center gap-1 rounded border border-amber-300 bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-900">
                          <AlertCircle size={11} /> Original file missing — re-upload needed
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-xs text-[#66739A]">
                      Uploaded {item.createdAt ? new Date(item.createdAt).toLocaleString() : '—'}
                      {item.extractedSkills?.length > 0 && ` · Detected skills: ${item.extractedSkills.slice(0, 6).join(', ')}`}
                    </p>
                    {item.fileStatus === 'missing' && (
                      <p className="mt-1 text-[11px] font-medium text-amber-800">
                        The original file is missing from server storage. Your saved metadata and extracted text are preserved—upload the file again above to restore preview and download.
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    {item.fileType === 'pdf' && (
                      <button
                        type="button"
                        onClick={() => setPreviewItem(item)}
                        disabled={item.fileStatus === 'missing'}
                        title={item.fileStatus === 'missing' ? 'Original PDF is missing from storage — please re-upload' : 'Preview PDF'}
                        className="inline-flex items-center gap-1 rounded-lg border border-[#3154B8]/40 bg-[#EEF0FF] px-2.5 py-1.5 text-xs font-bold text-[#3154B8] hover:bg-[#e1e6ff] disabled:opacity-45 disabled:cursor-not-allowed whitespace-nowrap"
                      >
                        <Eye size={12} /> Preview PDF
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => downloadOriginalFile(item)}
                      disabled={item.fileStatus === 'missing'}
                      title={item.fileStatus === 'missing' ? 'Original file is missing from storage — please re-upload' : 'Download original file'}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#DCE3F5] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#20245B] hover:bg-[#F5F7FF] disabled:opacity-45 disabled:cursor-not-allowed whitespace-nowrap"
                    >
                      <Download size={12} /> Original File
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedId(id);
                        setShowTextId(showTextId === id ? '' : id);
                      }}
                      className="rounded-lg border border-[#DCE3F5] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#66739A] hover:bg-slate-50 whitespace-nowrap"
                    >
                      {showTextId === id ? 'Hide Text' : 'Extracted Text'}
                    </button>
                    {onRunAtsCheck && (
                      <button
                        type="button"
                        disabled={busyAtsId === id}
                        onClick={() => {
                          setSelectedId(id);
                          onRunAtsCheck(id, targetRole.trim(), jobDescription.trim());
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-[#3154B8]/40 bg-[#F5F7FF] px-2.5 py-1.5 text-xs font-bold text-[#3154B8] hover:bg-[#EEF0FF] disabled:opacity-50 whitespace-nowrap"
                      >
                        {busyAtsId === id ? <LoaderCircle size={12} className="animate-spin" /> : <FileCheck2 size={12} />}
                        ATS Audit
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={busyAnalyzeId === id}
                      onClick={() => {
                        setSelectedId(id);
                        onAnalyzeUploaded?.(id, targetRole.trim());
                      }}
                      className="inline-flex items-center gap-1 rounded-lg bg-[#20245B] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#171b47] disabled:opacity-50 whitespace-nowrap"
                    >
                      {busyAnalyzeId === id ? <LoaderCircle size={12} className="animate-spin" /> : <Sparkles size={12} />}
                      Gemini Review
                    </button>
                    <button
                      type="button"
                      disabled={busyReferenceId === id}
                      onClick={() => {
                        setSelectedId(id);
                        onGenerateUploadedReference?.(id, targetRole.trim());
                      }}
                      className="inline-flex items-center gap-1 rounded-lg bg-[#3154B8] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#264498] disabled:opacity-50 whitespace-nowrap"
                    >
                      {busyReferenceId === id ? <LoaderCircle size={12} className="animate-spin" /> : <Wand2 size={12} />}
                      AI Reference
                    </button>
                    {item.structuredData && (
                      <button
                        type="button"
                        onClick={() =>
                          onImportToEditor?.(
                            item.structuredData,
                            item.title || item.originalName,
                            item.aiAnalysis || null,
                            item.referenceResumeData || null
                          )
                        }
                        className="inline-flex items-center gap-1 rounded-lg border border-[#3154B8]/40 bg-[#EEF0FF] px-3 py-1.5 text-xs font-bold text-[#3154B8] hover:bg-[#e1e6ff] whitespace-nowrap"
                      >
                        <Edit3 size={12} /> Open in Studio
                      </button>
                    )}

                    {confirmDeleteId === id ? (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            setConfirmDeleteId('');
                            onDeleteUploaded?.(id);
                          }}
                          className="rounded-lg bg-rose-600 px-2.5 py-1.5 text-xs font-bold text-white"
                        >
                          Confirm Delete
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId('')}
                          className="rounded-lg border border-[#DCE3F5] px-2 py-1.5 text-xs text-slate-600"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(id)}
                        className="rounded-lg border border-rose-200 p-1.5 text-rose-600 hover:bg-rose-50"
                        title="Delete file"
                      >
                        <Trash2 size={13} />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {showTextId && activeItem && (activeItem._id || activeItem.id) === showTextId && (
          <div className="mt-3 rounded-xl border border-[#DCE3F5] bg-[#FBFCFF] p-4">
            <p className="text-xs font-bold text-[#20245B]">Extracted Plain Text</p>
            <pre className="mt-2 max-h-60 overflow-y-auto whitespace-pre-wrap font-sans text-xs leading-relaxed text-[#252B63]">
              {activeItem.parsedData?.text || 'No readable text was extracted from this file.'}
            </pre>
          </div>
        )}
      </section>

      {/* Deterministic ATS, Formatting & JD Audit Report */}
      {activeItem && activeItem.deterministicAnalysis && (
        <DeterministicAtsCard
          audit={activeItem.deterministicAnalysis}
          title={`ATS & Formatting Audit — ${activeItem.originalName || activeItem.title}`}
        />
      )}

      {/* Extracted Editable Sections Review Before Saving */}
      {activeItem && activeItem.structuredData && (
        <section className="rounded-2xl border border-[#DCE3F5] bg-white p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EDF0F7] pb-3">
            <div>
              <h4 className="text-sm font-extrabold text-[#20245B]">
                Extracted Resume Information (Review &amp; Edit Before Saving)
              </h4>
              <p className="text-xs text-[#66739A]">
                Confirm or adjust the extracted fields below before saving a Studio version or opening the full Resume Builder. Your original file remains untouched.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {onSaveDirectlyToStudio && (
                <button
                  type="button"
                  disabled={busySaveDirect}
                  onClick={async () => {
                    const edited = buildEditedStructuredData();
                    if (!edited) return;
                    setBusySaveDirect(true);
                    try {
                      await onSaveDirectlyToStudio(
                        edited,
                        activeItem.title || activeItem.originalName,
                        activeItem.aiAnalysis || null,
                        activeItem.referenceResumeData || null,
                        targetRole.trim()
                      );
                    } finally {
                      setBusySaveDirect(false);
                    }
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#3154B8] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#264498] disabled:opacity-50 whitespace-nowrap"
                >
                  {busySaveDirect ? <LoaderCircle size={13} className="animate-spin" /> : <Save size={13} />}
                  Save to Studio History
                </button>
              )}
              <button
                type="button"
                onClick={() =>
                  onImportToEditor?.(
                    buildEditedStructuredData() || activeItem.structuredData,
                    activeItem.title || activeItem.originalName,
                    activeItem.aiAnalysis || null,
                    activeItem.referenceResumeData || null
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#20245B] px-4 py-2 text-xs font-bold text-white hover:bg-[#171b47] whitespace-nowrap"
              >
                <Edit3 size={13} /> Edit &amp; Save in Studio
              </button>
            </div>
          </div>

          <div className="grid gap-3 md:grid-cols-2 text-xs">
            <label className="font-semibold text-[#252B63]">
              Full Name
              <input
                value={reviewDraft.fullName}
                onChange={(e) => setReviewDraft((p) => ({ ...p, fullName: e.target.value }))}
                className="mt-1 w-full rounded-xl border border-[#DCE3F5] bg-[#FBFCFF] px-3 py-2 text-xs font-semibold text-[#20245B] outline-none focus:border-[#3154B8]"
              />
            </label>
            <label className="font-semibold text-[#252B63]">
              Primary Degree / Course
              <input
                value={reviewDraft.course}
                onChange={(e) => setReviewDraft((p) => ({ ...p, course: e.target.value }))}
                className="mt-1 w-full rounded-xl border border-[#DCE3F5] bg-[#FBFCFF] px-3 py-2 text-xs font-semibold text-[#20245B] outline-none focus:border-[#3154B8]"
              />
            </label>
            <label className="font-semibold text-[#252B63]">
              Email
              <input
                value={reviewDraft.email}
                onChange={(e) => setReviewDraft((p) => ({ ...p, email: e.target.value }))}
                className="mt-1 w-full rounded-xl border border-[#DCE3F5] bg-[#FBFCFF] px-3 py-2 text-xs text-[#20245B] outline-none focus:border-[#3154B8]"
              />
            </label>
            <label className="font-semibold text-[#252B63]">
              Phone
              <input
                value={reviewDraft.phone}
                onChange={(e) => setReviewDraft((p) => ({ ...p, phone: e.target.value }))}
                className="mt-1 w-full rounded-xl border border-[#DCE3F5] bg-[#FBFCFF] px-3 py-2 text-xs text-[#20245B] outline-none focus:border-[#3154B8]"
              />
            </label>
            <label className="md:col-span-2 font-semibold text-[#252B63]">
              Extracted Technical Skills (comma separated)
              <input
                value={reviewDraft.skillsText}
                onChange={(e) => setReviewDraft((p) => ({ ...p, skillsText: e.target.value }))}
                className="mt-1 w-full rounded-xl border border-[#DCE3F5] bg-[#FBFCFF] px-3 py-2 text-xs text-[#20245B] outline-none focus:border-[#3154B8]"
              />
            </label>
            <label className="md:col-span-2 font-semibold text-[#252B63]">
              Professional Summary
              <textarea
                rows={2}
                value={reviewDraft.summary}
                onChange={(e) => setReviewDraft((p) => ({ ...p, summary: e.target.value }))}
                className="mt-1 w-full rounded-xl border border-[#DCE3F5] bg-[#FBFCFF] px-3 py-2 text-xs text-[#20245B] outline-none focus:border-[#3154B8]"
              />
            </label>
          </div>

          <p className="text-[11px] text-[#66739A]">
            Also extracted: <b>{(activeItem.structuredData.projects || []).length}</b> project(s) ·{' '}
            <b>{(activeItem.structuredData.internships || []).length}</b> experience entry(s) ·{' '}
            <b>{(activeItem.structuredData.certifications || []).length}</b> certification(s)
          </p>
        </section>
      )}

      {/* Optional Gemini Deep AI Review & Reference */}
      {activeItem && (activeItem.aiAnalysis || activeItem.aiFeedback) && (
        <div className="space-y-5">
          {!activeItem.aiAnalysis && isGeminiErrorString(activeItem.aiFeedback) ? (
            <div className="flex items-start gap-2.5 rounded-xl border border-[#DCE3F5] bg-[#F8FAFF] p-3.5 text-xs text-[#252B63]">
              <Info size={16} className="mt-0.5 shrink-0 text-[#3154B8]" />
              <div>
                <p className="font-bold text-[#20245B]">Gemini Deep AI Review Not Active</p>
                <p className="mt-0.5 text-[#66739A]">
                  {activeItem.aiFeedback} Your automated ATS Audit, JD Keyword Matching, and Extracted Section Editor above are fully active.
                </p>
              </div>
            </div>
          ) : activeItem.aiAnalysis ? (
            <ResumeAnalysisPanel
              analysis={activeItem.aiAnalysis}
              busyAnalysis={busyAnalyzeId === activeItemId}
              busyReference={busyReferenceId === activeItemId}
              onGenerateReference={() => onGenerateUploadedReference?.(activeItemId, targetRole.trim())}
            />
          ) : null}

          {activeItem.referenceResumeData?.referenceResume && (
            <section className="rounded-2xl border border-[#DCE3F5] bg-white p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h4 className="text-base font-extrabold text-[#20245B]">
                    AI Reference Version for &ldquo;{activeItem.originalName || activeItem.title}&rdquo;
                  </h4>
                  <p className="text-xs text-[#66739A]">Fact-preserved improved resume ready to download or open in the Studio Editor.</p>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      downloadResumePdf(
                        activeItem.referenceResumeData.referenceResume,
                        `${activeItem.title || 'Resume'}_AI_Reference`
                      )
                    }
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#3154B8] px-3.5 py-2 text-xs font-bold text-white"
                  >
                    <Download size={13} /> Download Reference PDF
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onImportToEditor?.(
                        activeItem.referenceResumeData.referenceResume,
                        `${activeItem.title || 'Uploaded'} (AI Reference)`,
                        activeItem.aiAnalysis || null,
                        activeItem.referenceResumeData
                      )
                    }
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#20245B] px-3.5 py-2 text-xs font-bold text-white"
                  >
                    <Edit3 size={13} /> Edit Reference in Studio
                  </button>
                </div>
              </div>
              <ResumePreview data={activeItem.referenceResumeData.referenceResume} compact />
            </section>
          )}
        </div>
      )}

      <PdfViewerModal
        open={Boolean(previewItem)}
        onClose={() => setPreviewItem(null)}
        url={previewItem ? api.resume.getPreviewUrl(previewItem._id || previewItem.id) : ''}
        title={previewItem ? `Resume Preview — ${previewItem.title || previewItem.originalName}` : 'Resume Preview'}
        filename={previewItem?.originalName || `${previewItem?.title || 'resume'}.pdf`}
        fileType={previewItem?.fileType || 'pdf'}
      />
    </div>
  );
};
