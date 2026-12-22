import React, { useMemo, useState } from 'react';
import {
  Check,
  Clock,
  Copy,
  Download,
  Edit3,
  FilePlus2,
  GitCompare,
  History,
  LoaderCircle,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import { Modal } from '../common/Modal';
import { ResumePreview } from './ResumePreview';
import { downloadResumePdf } from '../../utils/resumePdf';

const METHOD_BADGE = {
  'Self-Made': 'bg-slate-100 text-slate-800 border-slate-200',
  'AI-Generated': 'bg-[#EEF0FF] text-[#3154B8] border-[#DCE3F5]',
  'AI-Improved': 'bg-emerald-50 text-emerald-800 border-emerald-200',
  Uploaded: 'bg-amber-50 text-amber-800 border-amber-200',
};

export const ResumeHistoryPanel = ({
  resumes = [],
  activeResumeId = '',
  loading = false,
  onLoadResume,
  onCreateNew,
  onRenameResume,
  onDuplicateResume,
  onDeleteResume,
  onFetchFullResume,
  onRestoreVersion,
}) => {
  const [editingId, setEditingId] = useState('');
  const [renameText, setRenameText] = useState('');
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [versionDoc, setVersionDoc] = useState(null);
  const [loadingVersionsId, setLoadingVersionsId] = useState('');
  const [leftVersionNum, setLeftVersionNum] = useState(1);
  const [rightVersionNum, setRightVersionNum] = useState(1);
  const [restoringVer, setRestoringVer] = useState(null);

  const openVersions = async (id) => {
    setLoadingVersionsId(id);
    try {
      const full = await onFetchFullResume?.(id);
      if (full) {
        setVersionDoc(full);
        const vers = full.versions || [];
        if (vers.length >= 2) {
          setLeftVersionNum(vers[vers.length - 2].version);
          setRightVersionNum(vers[vers.length - 1].version);
        } else if (vers.length === 1) {
          setLeftVersionNum(vers[0].version);
          setRightVersionNum(vers[0].version);
        }
      }
    } finally {
      setLoadingVersionsId('');
    }
  };

  const handleDownloadSavedPdf = async (id, title) => {
    const full = await onFetchFullResume?.(id);
    if (full?.data) {
      downloadResumePdf(full.data, title || full.title || 'Resume');
    }
  };

  const versions = versionDoc?.versions || [];
  const leftVerObj = useMemo(
    () => versions.find((v) => v.version === Number(leftVersionNum)) || versions[0],
    [versions, leftVersionNum]
  );
  const rightVerObj = useMemo(
    () => versions.find((v) => v.version === Number(rightVersionNum)) || versions[versions.length - 1],
    [versions, rightVersionNum]
  );

  const versionDiff = useMemo(() => {
    if (!leftVerObj?.data || !rightVerObj?.data) return [];
    const a = leftVerObj.data;
    const b = rightVerObj.data;
    const notes = [];
    if ((a.summary || '') !== (b.summary || '')) notes.push('Professional Summary changed.');
    const aSkills = new Set(a.technicalSkills || []);
    const bSkills = new Set(b.technicalSkills || []);
    const addedSkills = [...bSkills].filter((s) => !aSkills.has(s));
    const removedSkills = [...aSkills].filter((s) => !bSkills.has(s));
    if (addedSkills.length) notes.push(`Added technical skills: ${addedSkills.join(', ')}`);
    if (removedSkills.length) notes.push(`Removed technical skills: ${removedSkills.join(', ')}`);
    if ((a.projects?.length || 0) !== (b.projects?.length || 0)) {
      notes.push(`Projects count: ${a.projects?.length || 0} → ${b.projects?.length || 0}`);
    }
    if ((a.internships?.length || 0) !== (b.internships?.length || 0)) {
      notes.push(`Experience entries: ${a.internships?.length || 0} → ${b.internships?.length || 0}`);
    }
    if ((a.style?.template || '') !== (b.style?.template || '')) {
      notes.push(`Template changed: ${a.style?.template} → ${b.style?.template}`);
    }
    return notes.length ? notes : ['No structural differences between the selected versions.'];
  }, [leftVerObj, rightVerObj]);

  return (
    <div className="space-y-5">
      <section className="rounded-2xl border border-[#DCE3F5] bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EDF0F7] pb-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-[#3154B8]">
              Resume Management &amp; Version Control
            </p>
            <h3 className="mt-1 text-lg font-extrabold text-[#20245B]">
              Saved Resumes &amp; Complete History ({resumes.length})
            </h3>
            <p className="text-xs text-[#66739A]">
              Manage multiple resumes, rename, duplicate, download PDF, compare any two versions side-by-side, or restore an earlier version.
            </p>
          </div>
          <button
            type="button"
            onClick={onCreateNew}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#20245B] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#171b47]"
          >
            <FilePlus2 size={14} /> New Resume
          </button>
        </div>

        {loading ? (
          <div className="py-10 text-center text-xs text-[#66739A]">
            <LoaderCircle size={22} className="mx-auto animate-spin text-[#3154B8]" />
            <p className="mt-2">Loading your saved resumes…</p>
          </div>
        ) : resumes.length === 0 ? (
          <div className="py-10 text-center text-xs text-[#66739A]">
            No saved resumes yet. Build one manually or create one with Gemini AI, then click <b>Save Resume</b>.
          </div>
        ) : (
          <div className="mt-4 divide-y divide-[#EDF0F7]">
            {resumes.map((res) => {
              const id = res._id || res.id;
              const isActive = id === activeResumeId;
              const isRenaming = editingId === id;
              const method = res.creationMethod || 'Self-Made';
              const badgeCls = METHOD_BADGE[method] || METHOD_BADGE['Self-Made'];
              const atsScore = res.latestAnalysis?.estimatedAtsScore;

              return (
                <div
                  key={id}
                  className={`flex flex-col justify-between gap-4 py-4 md:flex-row md:items-center ${
                    isActive ? 'bg-[#F8FAFF] -mx-3 px-3 rounded-xl' : ''
                  }`}
                >
                  <div className="min-w-0 space-y-1">
                    {isRenaming ? (
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          value={renameText}
                          onChange={(e) => setRenameText(e.target.value)}
                          className="rounded-lg border border-[#3154B8] px-2.5 py-1 text-sm font-bold text-[#20245B] outline-none"
                        />
                        <button
                          type="button"
                          onClick={async () => {
                            if (renameText.trim()) await onRenameResume?.(id, renameText.trim());
                            setEditingId('');
                          }}
                          className="inline-flex items-center gap-1 rounded-lg bg-[#3154B8] px-2.5 py-1 text-xs font-semibold text-white"
                        >
                          <Check size={12} /> Save
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingId('')}
                          className="rounded-lg border border-[#DCE3F5] px-2.5 py-1 text-xs font-semibold text-slate-600"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <div className="flex flex-wrap items-center gap-2">
                        <h4 className="text-sm font-extrabold text-[#20245B]">{res.title}</h4>
                        <span className={`rounded-md border px-2 py-0.5 text-[11px] font-bold ${badgeCls}`}>
                          {method}
                        </span>
                        <span className="rounded-md border border-[#DCE3F5] bg-white px-2 py-0.5 text-[11px] font-bold tabular-nums text-[#20245B]">
                          v{res.version || 1}
                        </span>
                        {res.isDraft && (
                          <span className="rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
                            Draft
                          </span>
                        )}
                        {isActive && (
                          <span className="text-[11px] font-bold text-[#3154B8]">Active in Editor</span>
                        )}
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#66739A]">
                      {res.targetRole && <span>Goal: <b className="text-[#252B63]">{res.targetRole}</b></span>}
                      {typeof atsScore === 'number' && (
                        <span className="tabular-nums">Est. ATS Score: <b className="text-[#3154B8]">{atsScore}%</b></span>
                      )}
                      <span className="inline-flex items-center gap-1">
                        <Clock size={12} /> Created: {res.createdAt ? new Date(res.createdAt).toLocaleDateString() : '—'}
                      </span>
                      <span>
                        Updated: {res.updatedAt ? new Date(res.updatedAt).toLocaleString() : '—'}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => onLoadResume?.(id)}
                      className="inline-flex items-center gap-1 rounded-lg bg-[#20245B] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#171b47]"
                    >
                      <Edit3 size={12} /> Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingId(id);
                        setRenameText(res.title || '');
                      }}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#DCE3F5] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#20245B] hover:bg-[#F5F7FF]"
                    >
                      Rename
                    </button>
                    <button
                      type="button"
                      onClick={() => onDuplicateResume?.(id)}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#DCE3F5] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#20245B] hover:bg-[#F5F7FF]"
                    >
                      <Copy size={12} /> Duplicate
                    </button>
                    <button
                      type="button"
                      onClick={() => openVersions(id)}
                      disabled={loadingVersionsId === id}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#DCE3F5] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#3154B8] hover:bg-[#F5F7FF]"
                    >
                      {loadingVersionsId === id ? (
                        <LoaderCircle size={12} className="animate-spin" />
                      ) : (
                        <History size={12} />
                      )}
                      Versions
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDownloadSavedPdf(id, res.title)}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#DCE3F5] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#20245B] hover:bg-[#F5F7FF]"
                    >
                      <Download size={12} /> PDF
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(res)}
                      className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-rose-600 hover:bg-rose-50"
                    >
                      <Trash2 size={12} /> Delete
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Delete Confirmation Modal */}
      <Modal
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Delete Saved Resume"
        subtitle="This action permanently deletes the resume and its saved versions."
        maxWidth="sm"
      >
        <p className="text-sm text-[#252B63]">
          Are you sure you want to delete <b>{deleteTarget?.title}</b>?
        </p>
        <div className="mt-5 flex justify-end gap-2">
          <button
            type="button"
            onClick={() => setDeleteTarget(null)}
            className="rounded-lg border border-[#DCE3F5] px-4 py-2 text-xs font-semibold text-[#20245B]"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={async () => {
              const targetId = deleteTarget?._id || deleteTarget?.id;
              setDeleteTarget(null);
              if (targetId) await onDeleteResume?.(targetId);
            }}
            className="rounded-lg bg-rose-600 px-4 py-2 text-xs font-bold text-white hover:bg-rose-700"
          >
            Delete Permanently
          </button>
        </div>
      </Modal>

      {/* Version History & Side-by-Side Comparison Modal */}
      <Modal
        isOpen={Boolean(versionDoc)}
        onClose={() => setVersionDoc(null)}
        title={`Version History — ${versionDoc?.title || 'Resume'}`}
        subtitle="Restore any earlier version as a new version, or compare any two versions side-by-side."
        maxWidth="2xl"
      >
        {versionDoc && (
          <div className="space-y-5 max-h-[75vh] overflow-y-auto pr-1">
            {/* Version Timeline */}
            <div className="space-y-2">
              <h4 className="text-xs font-bold uppercase tracking-wider text-[#20245B]">
                Saved Versions ({versions.length})
              </h4>
              <div className="divide-y divide-[#EDF0F7] rounded-xl border border-[#DCE3F5]">
                {[...versions].reverse().map((v) => (
                  <div key={v.version} className="flex flex-wrap items-center justify-between gap-2 p-3 text-xs">
                    <div>
                      <span className="font-extrabold text-[#20245B] tabular-nums">v{v.version}</span>
                      <span className="ml-2 font-medium text-[#252B63]">{v.note || 'Saved revision'}</span>
                      <span className="ml-2 text-[#66739A]">
                        · {v.savedAt ? new Date(v.savedAt).toLocaleString() : ''}
                      </span>
                    </div>
                    <button
                      type="button"
                      disabled={restoringVer === v.version}
                      onClick={async () => {
                        setRestoringVer(v.version);
                        try {
                          const updated = await onRestoreVersion?.(versionDoc._id || versionDoc.id, v.version);
                          if (updated) setVersionDoc(updated);
                        } finally {
                          setRestoringVer(null);
                        }
                      }}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#DCE3F5] bg-[#F8FAFF] px-3 py-1.5 text-xs font-semibold text-[#3154B8] hover:bg-[#EEF0FF] disabled:opacity-50"
                    >
                      {restoringVer === v.version ? (
                        <LoaderCircle size={12} className="animate-spin" />
                      ) : (
                        <RotateCcw size={12} />
                      )}
                      Restore as New Version
                    </button>
                  </div>
                ))}
              </div>
            </div>

            {/* Side-by-Side Version Comparator */}
            {versions.length >= 1 && (
              <div className="space-y-3 border-t border-[#DCE3F5] pt-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#3154B8]">
                    <GitCompare size={15} /> Compare Versions Side-by-Side
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <select
                      value={leftVersionNum}
                      onChange={(e) => setLeftVersionNum(Number(e.target.value))}
                      className="rounded-lg border border-[#DCE3F5] px-2.5 py-1 font-semibold text-[#20245B]"
                    >
                      {versions.map((v) => (
                        <option key={v.version} value={v.version}>
                          Left: v{v.version} ({v.note || 'Saved'})
                        </option>
                      ))}
                    </select>
                    <select
                      value={rightVersionNum}
                      onChange={(e) => setRightVersionNum(Number(e.target.value))}
                      className="rounded-lg border border-[#DCE3F5] px-2.5 py-1 font-semibold text-[#20245B]"
                    >
                      {versions.map((v) => (
                        <option key={v.version} value={v.version}>
                          Right: v{v.version} ({v.note || 'Saved'})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="rounded-xl border border-[#DCE3F5] bg-[#F8FAFF] p-3 text-xs text-[#252B63]">
                  <p className="font-bold text-[#20245B]">Difference Summary:</p>
                  <ul className="mt-1 list-disc space-y-0.5 pl-4">
                    {versionDiff.map((d, i) => (
                      <li key={i}>{d}</li>
                    ))}
                  </ul>
                </div>

                <div className="grid gap-4 md:grid-cols-2">
                  <div>
                    <p className="mb-1.5 text-xs font-bold text-[#66739A]">Version v{leftVerObj?.version}</p>
                    <ResumePreview data={leftVerObj?.data} compact />
                  </div>
                  <div>
                    <p className="mb-1.5 text-xs font-bold text-[#3154B8]">Version v{rightVerObj?.version}</p>
                    <ResumePreview data={rightVerObj?.data} compact />
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
};
