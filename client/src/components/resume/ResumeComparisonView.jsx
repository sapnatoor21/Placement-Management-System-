import React, { useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Check,
  CopyCheck,
  Download,
  Edit3,
  LoaderCircle,
  Save,
  Sparkles,
  Wand2,
  X,
} from 'lucide-react';
import { ResumePreview } from './ResumePreview';
import { downloadResumePdf } from '../../utils/resumePdf';

export const ResumeComparisonView = ({
  originalData,
  originalTitle = 'My Original Resume',
  targetRole = '',
  referenceResult = null,
  busyReference = false,
  busySaveReference = false,
  error = '',
  onGenerateReference,
  onApplySection,
  onSaveReferenceSeparately,
  onUseReferenceAsEditableCopy,
}) => {
  const [viewMode, setViewMode] = useState('compare'); // 'compare' | 'original' | 'reference'
  const [decisions, setDecisions] = useState({}); // { [sectionKey]: 'accepted' | 'rejected' }

  const refData = referenceResult?.referenceResume || null;
  const improvements = Array.isArray(referenceResult?.improvementsSummary)
    ? referenceResult.improvementsSummary
    : [];
  const sectionChanges = Array.isArray(referenceResult?.sectionChanges)
    ? referenceResult.sectionChanges
    : [];

  return (
    <div className="space-y-5">
      <section className="rounded-2xl border border-[#DCE3F5] bg-white p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-[#3154B8]">
              Side-by-Side Resume Comparison
            </p>
            <h3 className="mt-1 text-lg font-extrabold text-[#20245B]">
              My Original Resume vs. AI Reference Resume
            </h3>
            <p className="mt-1 text-xs text-[#66739A]">
              Compare your original self-created resume against a Gemini-improved reference version built strictly from your real facts. Your original resume is never overwritten automatically.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={busyReference}
              onClick={onGenerateReference}
              className="inline-flex items-center gap-2 rounded-xl bg-[#3154B8] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#264498] disabled:opacity-50"
            >
              {busyReference ? <LoaderCircle size={14} className="animate-spin" /> : <Wand2 size={14} />}
              {busyReference
                ? 'Generating Reference…'
                : refData
                  ? 'Regenerate AI Reference'
                  : 'Generate My AI Reference Resume'}
            </button>

            {refData && (
              <>
                <button
                  type="button"
                  disabled={busySaveReference}
                  onClick={onSaveReferenceSeparately}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#20245B] px-3.5 py-2.5 text-xs font-bold text-white hover:bg-[#171b47] disabled:opacity-50"
                >
                  {busySaveReference ? <LoaderCircle size={14} className="animate-spin" /> : <Save size={14} />}
                  Save Separate Version
                </button>
                {onUseReferenceAsEditableCopy && (
                  <button
                    type="button"
                    disabled={busySaveReference}
                    onClick={onUseReferenceAsEditableCopy}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#3154B8]/40 bg-[#EEF0FF] px-3.5 py-2.5 text-xs font-bold text-[#3154B8] hover:bg-[#e1e6ff] disabled:opacity-50"
                  >
                    <Edit3 size={14} /> Use AI Reference as New Editable Copy
                  </button>
                )}
              </>
            )}
          </div>
        </div>

        {/* View Mode Switcher */}
        {refData && (
          <div className="flex flex-wrap items-center gap-2 border-t border-[#EDF0F7] pt-3">
            {[
              ['compare', 'Compare Both (Side-by-Side)'],
              ['original', 'View Original Resume'],
              ['reference', 'View AI Reference Resume'],
            ].map(([mode, label]) => (
              <button
                key={mode}
                type="button"
                onClick={() => setViewMode(mode)}
                className={`rounded-lg px-3 py-1.5 text-xs font-bold ${
                  viewMode === mode
                    ? 'bg-[#20245B] text-white'
                    : 'border border-[#DCE3F5] bg-[#F8FAFF] text-[#20245B] hover:bg-[#EEF0FF]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        )}

        {error && (
          <div className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-900">
            <AlertCircle size={16} className="mt-0.5 shrink-0 text-rose-600" />
            <div>
              <p className="font-bold">Could not generate AI Reference Resume</p>
              <p className="mt-0.5">{error}</p>
            </div>
          </div>
        )}
      </section>

      {busyReference && (
        <div className="rounded-2xl border border-[#DCE3F5] bg-white p-10 text-center">
          <LoaderCircle size={28} className="mx-auto animate-spin text-[#3154B8]" />
          <p className="mt-3 text-sm font-bold text-[#20245B]">
            Crafting your AI Reference Resume with Google Gemini…
          </p>
          <p className="mt-1 text-xs text-[#66739A]">
            Polishing grammar, action verbs, and ATS alignment{targetRole ? ` for ${targetRole}` : ''} without inventing any facts.
          </p>
        </div>
      )}

      {!busyReference && !refData && !error && (
        <div className="rounded-2xl border border-dashed border-[#C8D4EE] bg-white p-8 text-center">
          <Sparkles size={24} className="mx-auto text-[#3154B8]" />
          <h4 className="mt-2 text-sm font-bold text-[#20245B]">No AI Reference Resume Generated Yet</h4>
          <p className="mx-auto mt-1 max-w-xl text-xs text-[#66739A]">
            Click <b>Generate My AI Reference Resume</b> above to inspect a polished version alongside your original resume and selectively copy improved sections.
          </p>
        </div>
      )}

      {!busyReference && refData && (
        <>
          {(improvements.length > 0 || sectionChanges.length > 0) && (
            <section className="rounded-2xl border border-[#DCE3F5] bg-white p-5 space-y-4">
              {improvements.length > 0 && (
                <div>
                  <h4 className="text-xs font-bold uppercase tracking-wider text-[#3154B8]">
                    What Changed &amp; Why (Key Improvements)
                  </h4>
                  <ul className="mt-2 list-disc space-y-1 pl-5 text-xs text-[#252B63]">
                    {improvements.map((item, idx) => (
                      <li key={idx}>{item}</li>
                    ))}
                  </ul>
                </div>
              )}

              {sectionChanges.length > 0 && (
                <div className="border-t border-[#EDF0F7] pt-4">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-[#20245B]">
                    Copy Selected AI Improvements to My Resume
                  </h4>
                  <div className="mt-2.5 grid gap-3 md:grid-cols-2">
                    {sectionChanges.map((sc, idx) => {
                      const canCopy = sc.sectionKey && refData[sc.sectionKey] !== undefined;
                      const decisionKey = `${sc.sectionKey}-${idx}`;
                      const decision = decisions[decisionKey];
                      return (
                        <div
                          key={decisionKey}
                          className={`flex flex-col justify-between gap-2 rounded-xl border p-3.5 ${
                            decision === 'accepted'
                              ? 'border-emerald-200 bg-emerald-50/60'
                              : decision === 'rejected'
                                ? 'border-slate-200 bg-slate-50 opacity-75'
                                : 'border-[#DCE3F5] bg-[#F8FAFF]'
                          }`}
                        >
                          <div>
                            <div className="flex items-center justify-between gap-2">
                              <p className="text-xs font-bold text-[#20245B]">{sc.sectionLabel || sc.sectionKey}</p>
                              {decision && (
                                <span
                                  className={`rounded px-2 py-0.5 text-[10px] font-bold uppercase ${
                                    decision === 'accepted'
                                      ? 'bg-emerald-600 text-white'
                                      : 'bg-slate-400 text-white'
                                  }`}
                                >
                                  {decision}
                                </span>
                              )}
                            </div>
                            <p className="mt-1 text-xs leading-relaxed text-[#66739A]">{sc.whatChanged}</p>
                          </div>
                          {canCopy && (
                            <div className="flex flex-wrap items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => {
                                  onApplySection?.(sc.sectionKey, refData[sc.sectionKey], sc.sectionLabel);
                                  setDecisions((prev) => ({ ...prev, [decisionKey]: 'accepted' }));
                                }}
                                className="inline-flex w-fit items-center gap-1 rounded-lg border border-emerald-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-50"
                              >
                                <Check size={12} /> Accept &amp; Copy <ArrowRight size={11} />
                              </button>
                              <button
                                type="button"
                                onClick={() => setDecisions((prev) => ({ ...prev, [decisionKey]: 'rejected' }))}
                                className="inline-flex w-fit items-center gap-1 rounded-lg border border-[#DCE3F5] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#66739A] hover:bg-slate-100"
                              >
                                <X size={12} /> Reject
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </section>
          )}

          <div className={`grid gap-5 ${viewMode === 'compare' ? 'lg:grid-cols-2' : 'grid-cols-1'}`}>
            {/* Left / Original Resume */}
            {(viewMode === 'compare' || viewMode === 'original') && (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#DCE3F5] bg-white px-4 py-3">
                  <div>
                    <span className="text-[11px] font-bold uppercase tracking-wider text-[#66739A]">
                      Original Student Version
                    </span>
                    <h4 className="text-sm font-bold text-[#20245B]">My Original Resume</h4>
                  </div>
                  <button
                    type="button"
                    onClick={() => downloadResumePdf(originalData, `${originalTitle}_Original`)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#DCE3F5] bg-[#F8FAFF] px-3 py-1.5 text-xs font-semibold text-[#20245B] hover:bg-[#EEF0FF]"
                  >
                    <Download size={13} /> Download Original PDF
                  </button>
                </div>
                <ResumePreview data={originalData} compact={viewMode === 'compare'} />
              </div>
            )}

            {/* Right / AI Reference Resume */}
            {(viewMode === 'compare' || viewMode === 'reference') && (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#3154B8]/30 bg-[#F5F7FF] px-4 py-3">
                  <div>
                    <span className="text-[11px] font-bold uppercase tracking-wider text-[#3154B8]">
                      Gemini AI Improved Version
                    </span>
                    <h4 className="text-sm font-bold text-[#20245B]">AI Reference Resume (Fact-Preserved)</h4>
                  </div>
                  <button
                    type="button"
                    onClick={() => downloadResumePdf(refData, `${originalTitle}_AI_Reference`)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#3154B8] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#264498]"
                  >
                    <Download size={13} /> Download AI Reference PDF
                  </button>
                </div>
                <ResumePreview data={refData} compact={viewMode === 'compare'} />
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
};
