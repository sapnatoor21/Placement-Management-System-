import React, { useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Check,
  CheckCircle2,
  Edit3,
  Info,
  LoaderCircle,
  Save,
  Sparkles,
  Wand2,
  X,
} from 'lucide-react';

const CATEGORY_META = {
  grammar_spelling: {
    badge: 'bg-rose-50 text-rose-700 border-rose-200',
    label: 'Red · Grammar / Spelling Error',
    Icon: AlertCircle,
  },
  weak_wording: {
    badge: 'bg-amber-50 text-amber-800 border-amber-200',
    label: 'Orange · Weak Wording',
    Icon: AlertTriangle,
  },
  missing_info: {
    badge: 'bg-yellow-50 text-yellow-800 border-yellow-200',
    label: 'Yellow · Missing / Opportunity',
    Icon: Info,
  },
  accepted: {
    badge: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    label: 'Green · Accepted Suggestion',
    Icon: CheckCircle2,
  },
};

const CARD_META = [
  ['summaryQuality', 'Professional Summary'],
  ['skillsAnalysis', 'Skills Section'],
  ['educationAnalysis', 'Education Section'],
  ['projectsQuality', 'Projects Quality'],
  ['experienceAnalysis', 'Internships & Experience'],
  ['formattingReadability', 'Formatting & Readability'],
];

export const ResumeAnalysisPanel = ({
  analysis,
  busyAnalysis = false,
  busyReference = false,
  busyApplyAccepted = false,
  error = '',
  activeIssueId = '',
  onSelectIssue,
  onAcceptIssue,
  onRejectIssue,
  onEditIssueText,
  onApplyAllAccepted,
  onSaveCorrectedCopy,
  onGenerateReference,
  onApplyTemplate,
  onNavigateSection,
}) => {
  const [editingId, setEditingId] = useState('');
  const [draftCorrection, setDraftCorrection] = useState('');

  if (busyAnalysis) {
    return (
      <div className="rounded-2xl border border-[#DCE3F5] bg-white p-8 text-center">
        <LoaderCircle size={28} className="mx-auto animate-spin text-[#3154B8]" />
        <p className="mt-3 text-sm font-bold text-[#20245B]">Analysing your actual resume with Google Gemini…</p>
        <p className="mt-1 text-xs text-[#66739A]">
          Inspecting actual sentences, grammar, weak wording, ATS alignment, and missing sections.
        </p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-2xl border border-rose-200 bg-rose-50 p-5 text-sm text-rose-900">
        <div className="flex items-start gap-2.5">
          <AlertCircle size={18} className="mt-0.5 shrink-0 text-rose-600" />
          <div>
            <p className="font-bold">AI Resume Analysis Unavailable</p>
            <p className="mt-1 text-xs leading-relaxed">{error}</p>
          </div>
        </div>
      </div>
    );
  }

  if (!analysis) {
    return (
      <div className="rounded-2xl border border-dashed border-[#C8D4EE] bg-white p-7 text-center">
        <Sparkles size={24} className="mx-auto text-[#3154B8]" />
        <h3 className="mt-2 text-sm font-bold text-[#20245B]">AI Resume Review Ready</h3>
        <p className="mt-1 text-xs text-[#66739A]">
          Enter your resume content and click <b>Analyse My Resume with AI</b> to inspect your estimated ATS score, score breakdown, exact sentence mistakes, and generate an AI Reference Resume.
        </p>
      </div>
    );
  }

  const allIssues = Array.isArray(analysis.issues) ? analysis.issues : [];
  const visibleIssues = allIssues.filter((i) => i.reviewStatus !== 'rejected' && !i.ignored);
  const acceptedIssues = allIssues.filter((i) => i.reviewStatus === 'accepted');
  const cards = analysis.analysisCards || {};

  const getCategoryMeta = (issue) => {
    if (issue.reviewStatus === 'accepted') return CATEGORY_META.accepted;
    if (issue.issueCategory && CATEGORY_META[issue.issueCategory]) return CATEGORY_META[issue.issueCategory];
    if (issue.severity === 'High') return CATEGORY_META.grammar_spelling;
    if (issue.severity === 'Low') return CATEGORY_META.missing_info;
    return CATEGORY_META.weak_wording;
  };

  return (
    <div className="space-y-5">
      {/* Score Overview & Explanation */}
      <section className="rounded-2xl border border-[#DCE3F5] bg-white p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EDF0F7] pb-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-[#3154B8]">Gemini AI Analysis Report</p>
            <h3 className="mt-1 text-lg font-extrabold text-[#20245B]">
              Overall Score Breakdown &amp; Writing Review
            </h3>
          </div>
          {onGenerateReference && (
            <button
              type="button"
              disabled={busyReference}
              onClick={onGenerateReference}
              className="inline-flex items-center gap-2 rounded-xl bg-[#3154B8] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#264498] disabled:opacity-50"
            >
              {busyReference ? <LoaderCircle size={14} className="animate-spin" /> : <Wand2 size={14} />}
              {busyReference ? 'Generating Reference Resume…' : 'Generate My AI Reference Resume'}
            </button>
          )}
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {[
            ['Estimated ATS Score', analysis.estimatedAtsScore, '#3154B8'],
            ['Completeness Score', analysis.completenessScore, '#16A34A'],
            ['Grammar & Language', analysis.grammarScore ?? analysis.readabilityScore, '#20245B'],
            ['Professional Writing', analysis.professionalWritingScore ?? analysis.completenessScore, '#0369A1'],
            ['Readability & Format', analysis.readabilityScore, '#334155'],
          ].map(([label, val, color]) => {
            const pct = Math.max(0, Math.min(100, Number(val) || 0));
            return (
              <div key={label} className="rounded-xl border border-[#DCE3F5] bg-[#F8FAFF] p-3.5">
                <div className="flex items-baseline justify-between gap-1">
                  <span className="text-[11px] font-semibold text-[#66739A]">{label}</span>
                  <span className="text-xl font-extrabold tabular-nums text-[#20245B]">{pct}%</span>
                </div>
                <div className="mt-2 h-2 w-full overflow-hidden rounded-full border border-[#DCE3F5] bg-white">
                  <div className="h-full rounded-full" style={{ width: `${pct}%`, backgroundColor: color }} />
                </div>
              </div>
            );
          })}
        </div>

        {(analysis.scoreExplanation || analysis.overallVerdict) && (
          <div className="rounded-xl border border-[#DCE3F5] bg-[#FBFCFF] p-3.5 text-xs leading-relaxed text-[#252B63]">
            <p className="font-bold text-[#20245B]">Why This Score Was Given:</p>
            <p className="mt-1">{analysis.scoreExplanation || analysis.overallVerdict}</p>
            {analysis.grammarReview && (
              <p className="mt-2 text-[#66739A]">
                <b className="text-[#20245B]">Grammar &amp; Language Review:</b> {analysis.grammarReview}
              </p>
            )}
          </div>
        )}

        <p className="rounded-xl border border-amber-200 bg-amber-50/70 px-3.5 py-2.5 text-xs text-amber-900">
          <b>Disclaimer:</b> {analysis.atsDisclaimer}
        </p>

        {/* Section Analysis Cards */}
        <div className="grid gap-3 sm:grid-cols-2">
          {CARD_META.map(([key, title]) => {
            const item = cards[key];
            if (!item) return null;
            const statusText =
              item.status === 'good'
                ? 'Good'
                : item.status === 'optional'
                  ? 'Optional tweak'
                  : item.status === 'critical'
                    ? 'Needs attention'
                    : 'Needs improvement';
            const statusCls =
              item.status === 'good'
                ? 'text-emerald-700'
                : item.status === 'critical'
                  ? 'text-rose-700'
                  : 'text-amber-700';
            return (
              <div key={key} className="rounded-xl border border-[#DCE3F5] bg-white p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[#20245B]">{title}</span>
                  <span className={`text-xs font-bold tabular-nums ${statusCls}`}>
                    {item.score}% · {statusText}
                  </span>
                </div>
                <p className="mt-1.5 text-xs leading-relaxed text-[#66739A]">{item.feedback}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Actual Mistakes Identified & Accept/Reject/Edit Workflow */}
      <section className="rounded-2xl border border-[#DCE3F5] bg-white p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EDF0F7] pb-3">
          <div>
            <h3 className="text-base font-bold text-[#20245B]">
              Actual Mistakes Inside Your Resume ({visibleIssues.length})
            </h3>
            <p className="text-xs text-[#66739A]">
              Click any highlighted sentence in the preview or card below to inspect, edit manually, accept, or reject. Original content is preserved until you apply accepted corrections.
            </p>
          </div>
          <div className="flex flex-wrap gap-3 text-[11px] font-semibold">
            <span className="text-rose-700">Red: Grammar / Spelling</span>
            <span className="text-amber-700">Orange: Weak Wording</span>
            <span className="text-yellow-700">Yellow: Missing / Opportunity</span>
            <span className="text-emerald-700">Green: Accepted Correction</span>
          </div>
        </div>

        {/* Apply All Accepted Banner */}
        {acceptedIssues.length > 0 && (onApplyAllAccepted || onSaveCorrectedCopy) && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-300 bg-emerald-50/70 p-3.5 text-xs">
            <div className="text-emerald-950">
              <p className="font-bold">
                {acceptedIssues.length} correction{acceptedIssues.length === 1 ? '' : 's'} accepted and ready
              </p>
              <p className="text-[11px] text-emerald-800">
                Save as a separate corrected resume to keep your original untouched, or apply accepted corrections to your active draft.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {onSaveCorrectedCopy && (
                <button
                  type="button"
                  disabled={busyApplyAccepted}
                  onClick={onSaveCorrectedCopy}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-800 disabled:opacity-50"
                >
                  <Save size={13} /> Save Separate Corrected Version
                </button>
              )}
              {onApplyAllAccepted && (
                <button
                  type="button"
                  disabled={busyApplyAccepted}
                  onClick={onApplyAllAccepted}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#20245B] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#171b47] disabled:opacity-50"
                >
                  <Check size={13} /> Apply All Accepted Corrections ({acceptedIssues.length})
                </button>
              )}
            </div>
          </div>
        )}

        {visibleIssues.length === 0 ? (
          <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-xs text-emerald-900">
            <CheckCircle2 size={16} className="text-emerald-600" />
            No pending mistakes flagged. All identified issues have been reviewed.
          </div>
        ) : (
          <div className="space-y-3">
            {visibleIssues.map((issue) => {
              const meta = getCategoryMeta(issue);
              const isSelected = activeIssueId === issue.id;
              const isAccepted = issue.reviewStatus === 'accepted';
              const isEditing = editingId === issue.id;
              const currentSuggestion = issue.editedCorrection ?? issue.suggestedCorrection ?? '';

              return (
                <article
                  key={issue.id}
                  onClick={() => onSelectIssue?.(issue)}
                  className={`cursor-pointer rounded-xl border p-4 transition-colors ${
                    isSelected
                      ? 'border-[#3154B8] bg-[#F5F7FF]'
                      : isAccepted
                        ? 'border-emerald-300 bg-emerald-50/30'
                        : 'border-[#DCE3F5] bg-[#FBFCFF] hover:bg-[#F5F7FF]'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-extrabold text-[#20245B]">{issue.sectionLabel}</span>
                    <span className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-bold ${meta.badge}`}>
                      <meta.Icon size={12} /> {meta.label}
                    </span>
                  </div>

                  <div className="mt-3 space-y-2 text-xs">
                    <div className="rounded-lg border border-slate-200 bg-white p-2.5">
                      <span className="font-bold text-slate-500">Original text: </span>
                      <span className="text-slate-800">{issue.originalText || '(Missing)'}</span>
                    </div>
                    <p className="text-[#20245B]">
                      <span className="font-bold">Exact mistake: </span>
                      {issue.problemIdentified}
                    </p>
                    <p className="text-[#66739A]">
                      <span className="font-bold text-[#252B63]">Why it is incorrect / weak: </span>
                      {issue.whyItIsAProblem}
                    </p>

                    {isEditing ? (
                      <div onClick={(e) => e.stopPropagation()} className="space-y-2 rounded-lg border border-[#3154B8] bg-white p-2.5">
                        <p className="font-bold text-[#20245B]">Edit Correction Manually:</p>
                        <textarea
                          rows={2}
                          value={draftCorrection}
                          onChange={(e) => setDraftCorrection(e.target.value)}
                          className="w-full rounded-lg border border-[#DCE3F5] p-2 text-xs text-[#20245B] outline-none focus:border-[#3154B8]"
                        />
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              onEditIssueText?.(issue.id, draftCorrection);
                              setEditingId('');
                            }}
                            className="rounded-lg bg-[#3154B8] px-3 py-1 text-xs font-semibold text-white"
                          >
                            Save Manual Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingId('')}
                            className="rounded-lg border border-[#DCE3F5] px-3 py-1 text-xs font-semibold text-slate-600"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="rounded-lg border border-emerald-200 bg-emerald-50/60 p-2.5 text-emerald-950">
                        <span className="font-bold">Suggested corrected sentence: </span>
                        {currentSuggestion}
                      </div>
                    )}

                    {issue.improvementExplanation && (
                      <p className="text-[#66739A]">
                        <span className="font-bold text-[#252B63]">Improvement explanation: </span>
                        {issue.improvementExplanation}
                      </p>
                    )}
                  </div>

                  {(onAcceptIssue || onRejectIssue) && (
                    <div onClick={(e) => e.stopPropagation()} className="mt-3 flex flex-wrap gap-2">
                      {!isAccepted && (
                        <button
                          type="button"
                          onClick={() => onAcceptIssue?.(issue.id, currentSuggestion)}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800"
                        >
                          <Check size={13} /> Accept Correction
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setEditingId(issue.id);
                          setDraftCorrection(currentSuggestion);
                        }}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[#DCE3F5] bg-white px-3 py-1.5 text-xs font-semibold text-[#20245B] hover:bg-[#F5F7FF]"
                      >
                        <Edit3 size={13} /> Edit Manually
                      </button>
                      <button
                        type="button"
                        onClick={() => onRejectIssue?.(issue.id)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-white px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50"
                      >
                        <X size={13} /> Reject Correction
                      </button>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Diagnostics Lists */}
      <section className="grid gap-4 md:grid-cols-2">
        {[
          ['Missing Information', analysis.missingImportantSections],
          ['Grammar & Language Issues', analysis.grammarAndSpellingIssues],
          ['Weak Content Identification', analysis.weakOrUnclearSentences],
          ['Repeated Information', analysis.repeatedInformation],
          ['Missing Relevant Keywords', analysis.missingRelevantKeywords],
          ['Improvement Recommendations', analysis.careerReadinessInsights],
        ].map(([title, list]) => (
          <div key={title} className="rounded-xl border border-[#DCE3F5] bg-white p-4">
            <h4 className="text-xs font-bold uppercase tracking-wider text-[#20245B]">{title}</h4>
            {Array.isArray(list) && list.length > 0 ? (
              <ul className="mt-2 list-disc space-y-1 pl-4 text-xs text-[#66739A]">
                {list.map((entry, idx) => (
                  <li key={idx}>{entry}</li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-xs text-emerald-700">None flagged.</p>
            )}
          </div>
        ))}
      </section>

      {/* AI Template & Smart Section Suggestions */}
      {(analysis.recommendedTemplates?.length > 0 || analysis.smartSectionSuggestions?.length > 0) && (
        <section className="grid gap-4 md:grid-cols-2">
          {analysis.recommendedTemplates?.length > 0 && (
            <div className="rounded-xl border border-[#DCE3F5] bg-white p-4 space-y-2.5">
              <h4 className="text-xs font-bold uppercase tracking-wider text-[#3154B8]">AI Template Recommendations</h4>
              {analysis.recommendedTemplates.map((tpl) => (
                <div key={tpl.templateId} className="flex items-start justify-between gap-2 rounded-lg border border-[#EDF0F7] bg-[#F8FAFF] p-3">
                  <div>
                    <p className="text-xs font-bold text-[#20245B]">{tpl.templateName}</p>
                    <p className="mt-0.5 text-[11px] text-[#66739A]">{tpl.reason}</p>
                  </div>
                  {onApplyTemplate && (
                    <button
                      type="button"
                      onClick={() => onApplyTemplate(tpl.templateId)}
                      className="shrink-0 rounded-lg border border-[#DCE3F5] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#3154B8] hover:bg-[#EEF0FF]"
                    >
                      Use
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}

          {analysis.smartSectionSuggestions?.length > 0 && (
            <div className="rounded-xl border border-[#DCE3F5] bg-white p-4 space-y-2.5">
              <h4 className="text-xs font-bold uppercase tracking-wider text-[#3154B8]">Smart Section Suggestions</h4>
              {analysis.smartSectionSuggestions.map((sec, idx) => (
                <div key={`${sec.sectionKey}-${idx}`} className="flex items-start justify-between gap-2 rounded-lg border border-[#EDF0F7] bg-[#F8FAFF] p-3">
                  <div>
                    <p className="text-xs font-bold text-[#20245B]">{sec.title}</p>
                    <p className="mt-0.5 text-[11px] text-[#66739A]">{sec.reason}</p>
                  </div>
                  {sec.sectionKey && onNavigateSection && (
                    <button
                      type="button"
                      onClick={() => onNavigateSection(sec.sectionKey)}
                      className="shrink-0 rounded-lg border border-[#DCE3F5] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#3154B8] hover:bg-[#EEF0FF]"
                    >
                      Open
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
};
