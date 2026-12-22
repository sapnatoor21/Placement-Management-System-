import React from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  FileCheck2,
  Sparkles,
  Target,
  XCircle,
} from 'lucide-react';

const STATUS_META = {
  pass: {
    Icon: CheckCircle2,
    iconColor: 'text-emerald-600',
    badgeClass: 'border-emerald-200 bg-emerald-50 text-emerald-800',
    label: 'Pass',
  },
  warn: {
    Icon: AlertTriangle,
    iconColor: 'text-amber-600',
    badgeClass: 'border-amber-200 bg-amber-50 text-amber-800',
    label: 'Improve',
  },
  fail: {
    Icon: XCircle,
    iconColor: 'text-rose-600',
    badgeClass: 'border-rose-200 bg-rose-50 text-rose-800',
    label: 'Missing',
  },
};

export const DeterministicAtsCard = ({
  audit,
  title = 'ATS & Formatting Readiness Audit',
  onJumpToSection,
}) => {
  if (!audit) return null;

  const checklist = Array.isArray(audit.checklist) ? audit.checklist : [];
  const writingIssues = Array.isArray(audit.writingIssues) ? audit.writingIssues : [];
  const recommendations = Array.isArray(audit.recommendations) ? audit.recommendations : [];
  const jdMatch = audit.jdMatch || null;

  const sectionMap = {
    contact: 'personalInfo',
    links: 'personalInfo',
    education: 'education',
    skills: 'technicalSkills',
    projects: 'projects',
    metrics: 'projects',
    summary: 'summary',
  };

  return (
    <section className="rounded-2xl border border-[#DCE3F5] bg-white p-5 space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#EDF0F7] pb-3.5">
        <div>
          <div className="flex items-center gap-2">
            <FileCheck2 size={17} className="text-[#3154B8]" />
            <h4 className="text-base font-extrabold text-[#20245B]">{title}</h4>
          </div>
          <p className="mt-1 text-xs text-[#66739A]">
            {audit.verdict || 'Automated check of section coverage, 1-page length, action verbs, and keyword alignment.'}
          </p>
        </div>
        <div className="text-right text-xs text-[#66739A] tabular-nums">
          <p className="font-bold text-[#20245B]">
            ~{audit.wordCount || 0} words · {audit.pageCount || 1} page{Number(audit.pageCount || 1) > 1 ? 's' : ''}
          </p>
          {audit.targetRole && <p className="text-[11px]">Target: {audit.targetRole}</p>}
        </div>
      </div>

      {/* KPI Metrics Row */}
      <div className={`grid gap-3 sm:grid-cols-2 ${jdMatch ? 'lg:grid-cols-5' : 'lg:grid-cols-4'}`}>
        <div className="rounded-xl border border-[#DCE3F5] bg-[#F8FAFF] p-3.5">
          <p className="text-[11px] font-semibold text-[#66739A]">ATS Readiness</p>
          <p className="mt-1 text-2xl font-extrabold tabular-nums text-[#20245B]">{audit.atsScore ?? 0}%</p>
        </div>
        <div className="rounded-xl border border-[#DCE3F5] bg-[#FBFCFF] p-3.5">
          <p className="text-[11px] font-semibold text-[#66739A]">Section Completeness</p>
          <p className="mt-1 text-2xl font-extrabold tabular-nums text-[#3154B8]">{audit.completenessScore ?? 0}%</p>
        </div>
        <div className="rounded-xl border border-[#DCE3F5] bg-[#FBFCFF] p-3.5">
          <p className="text-[11px] font-semibold text-[#66739A]">Format &amp; 1-Page Fit</p>
          <p className="mt-1 text-2xl font-extrabold tabular-nums text-[#20245B]">{audit.formattingScore ?? 0}%</p>
        </div>
        <div className="rounded-xl border border-[#DCE3F5] bg-[#FBFCFF] p-3.5">
          <p className="text-[11px] font-semibold text-[#66739A]">Writing Impact</p>
          <p className="mt-1 text-2xl font-extrabold tabular-nums text-[#20245B]">{audit.impactScore ?? 0}%</p>
        </div>
        {jdMatch && (
          <div className="rounded-xl border border-[#3154B8]/40 bg-[#EEF0FF]/60 p-3.5">
            <p className="text-[11px] font-semibold text-[#3154B8]">JD Keyword Match</p>
            <p className="mt-1 text-2xl font-extrabold tabular-nums text-[#20245B]">
              {jdMatch.jdMatchPercentage ?? 0}%
            </p>
          </div>
        )}
      </div>

      {/* Checklist Grid */}
      {checklist.length > 0 && (
        <div className="space-y-2.5">
          <p className="text-xs font-bold uppercase tracking-wider text-[#66739A]">
            ATS &amp; Structural Checklist
          </p>
          <div className="grid gap-2.5 md:grid-cols-2">
            {checklist.map((item) => {
              const meta = STATUS_META[item.status] || STATUS_META.warn;
              const Icon = meta.Icon;
              const jumpSec = sectionMap[item.id];
              return (
                <div
                  key={item.id}
                  className="flex items-start justify-between gap-2.5 rounded-xl border border-[#DCE3F5] bg-[#FBFCFF] p-3"
                >
                  <div className="flex items-start gap-2.5 min-w-0">
                    <Icon size={16} className={`mt-0.5 shrink-0 ${meta.iconColor}`} />
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-[#20245B]">{item.label}</p>
                      <p className="mt-0.5 text-[11px] leading-relaxed text-[#66739A]">{item.detail}</p>
                    </div>
                  </div>
                  <div className="flex flex-col items-end gap-1 shrink-0">
                    <span className={`rounded border px-2 py-0.5 text-[10px] font-bold ${meta.badgeClass}`}>
                      {meta.label}
                    </span>
                    {item.status !== 'pass' && onJumpToSection && jumpSec && (
                      <button
                        type="button"
                        onClick={() => onJumpToSection(jumpSec)}
                        className="text-[10px] font-bold text-[#3154B8] hover:underline"
                      >
                        Fix →
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* JD Keyword Matrix */}
      {jdMatch && (
        <div className="rounded-xl border border-[#DCE3F5] bg-[#F8FAFF] p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Target size={15} className="text-[#3154B8]" />
              <p className="text-xs font-extrabold text-[#20245B]">Job Description Keyword Match</p>
            </div>
            <span className="text-xs font-bold tabular-nums text-[#3154B8]">
              {jdMatch.matchedKeywords?.length || 0} / {jdMatch.totalKeywords || 0} matched ({jdMatch.jdMatchPercentage || 0}%)
            </span>
          </div>
          <p className="text-xs text-[#66739A]">{jdMatch.summary}</p>
          <div className="grid gap-3 md:grid-cols-2">
            <div>
              <p className="text-[11px] font-bold text-emerald-800">
                Matched Keywords ({jdMatch.matchedKeywords?.length || 0})
              </p>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {(jdMatch.matchedKeywords || []).length === 0 ? (
                  <span className="text-[11px] text-[#66739A]">No matching keywords detected yet.</span>
                ) : (
                  jdMatch.matchedKeywords.map((kw) => (
                    <span
                      key={kw}
                      className="rounded-md border border-emerald-200 bg-white px-2 py-0.5 text-[11px] font-semibold text-emerald-800"
                    >
                      {kw}
                    </span>
                  ))
                )}
              </div>
            </div>
            <div>
              <p className="text-[11px] font-bold text-rose-800">
                Missing from Resume ({jdMatch.missingKeywords?.length || 0})
              </p>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {(jdMatch.missingKeywords || []).length === 0 ? (
                  <span className="text-[11px] text-emerald-700">All detected JD keywords are covered.</span>
                ) : (
                  jdMatch.missingKeywords.map((kw) => (
                    <span
                      key={kw}
                      className="rounded-md border border-rose-200 bg-white px-2 py-0.5 text-[11px] font-semibold text-rose-800"
                    >
                      {kw}
                    </span>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Weak Phrase & Action-Verb Diagnostics + Recommendations */}
      {(writingIssues.length > 0 || recommendations.length > 0) && (
        <div className="grid gap-4 md:grid-cols-2">
          {writingIssues.length > 0 && (
            <div className="rounded-xl border border-amber-200 bg-amber-50/40 p-3.5 space-y-2">
              <p className="text-xs font-extrabold text-amber-900">
                Passive / Weak Phrases Detected ({writingIssues.length})
              </p>
              <div className="space-y-2">
                {writingIssues.map((w, idx) => (
                  <div key={idx} className="rounded-lg border border-amber-200/80 bg-white p-2.5 text-[11px]">
                    <p className="font-bold text-[#20245B]">
                      Found: &ldquo;{w.phrase}&rdquo; → Try <span className="text-emerald-700">{w.suggestion}</span>
                    </p>
                    <p className="mt-0.5 text-[#66739A]">{w.reason}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {recommendations.length > 0 && (
            <div className="rounded-xl border border-[#DCE3F5] bg-[#FBFCFF] p-3.5 space-y-2">
              <div className="flex items-center gap-1.5">
                <Sparkles size={13} className="text-[#3154B8]" />
                <p className="text-xs font-extrabold text-[#20245B]">Actionable Next Steps</p>
              </div>
              <ul className="space-y-1.5 text-xs text-[#252B63]">
                {recommendations.map((rec, idx) => (
                  <li key={idx} className="flex items-start gap-2">
                    <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-[#3154B8]" />
                    <span>{rec}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </section>
  );
};
