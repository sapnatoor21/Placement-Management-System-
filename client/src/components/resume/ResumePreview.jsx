import React from 'react';
import { getTemplateMeta, FONT_OPTIONS } from '../../utils/resumeTemplates';
import { AlertCircle, AlertTriangle, CheckCircle2, Info } from 'lucide-react';

const STATUS_STYLES = {
  grammar_spelling: {
    ring: 'ring-2 ring-rose-500/80 bg-rose-50/40',
    tagBg: 'text-rose-700',
    label: 'Grammar / Spelling',
    Icon: AlertCircle,
  },
  weak_wording: {
    ring: 'ring-2 ring-amber-500/80 bg-amber-50/35',
    tagBg: 'text-amber-700',
    label: 'Weak wording',
    Icon: AlertTriangle,
  },
  missing_info: {
    ring: 'ring-1 ring-yellow-400 bg-yellow-50/35',
    tagBg: 'text-yellow-700',
    label: 'Missing / Opportunity',
    Icon: Info,
  },
  accepted: {
    ring: 'ring-2 ring-emerald-500/80 bg-emerald-50/40',
    tagBg: 'text-emerald-700',
    label: 'Accepted correction',
    Icon: CheckCircle2,
  },
  critical: {
    ring: 'ring-2 ring-rose-500/80 bg-rose-50/40',
    tagBg: 'text-rose-700',
    label: 'Grammar / Spelling',
    Icon: AlertCircle,
  },
  needs_improvement: {
    ring: 'ring-2 ring-amber-500/80 bg-amber-50/35',
    tagBg: 'text-amber-700',
    label: 'Weak wording',
    Icon: AlertTriangle,
  },
  optional: {
    ring: 'ring-1 ring-yellow-400 bg-yellow-50/35',
    tagBg: 'text-yellow-700',
    label: 'Missing / Opportunity',
    Icon: Info,
  },
  good: {
    ring: 'ring-1 ring-emerald-400/70 bg-emerald-50/25',
    tagBg: 'text-emerald-700',
    label: 'Accepted / Good',
    Icon: CheckCircle2,
  },
};

export const ResumePreview = ({
  data,
  analysis = null,
  activeIssueId = '',
  highlightEnabled = false,
  onSelectSection,
  onSelectIssue,
  compact = false,
  printable = false,
}) => {
  const resume = data || {};
  const style = resume.style || {};
  const tpl = getTemplateMeta(style.template);
  const accent = style.accentColor || tpl.defaultAccent || '#20245B';
  const fontObj = FONT_OPTIONS.find((f) => f.id === (style.fontFamily || tpl.defaultFont)) || FONT_OPTIONS[0];
  const basePx = Math.max(9.5, Math.min(14, Number(style.fontSize || 12) - (compact ? 1.5 : 0)));
  const p = resume.personalInfo || {};

  const issues = Array.isArray(analysis?.issues) ? analysis.issues : [];
  const sectionScores = Array.isArray(analysis?.sectionScores) ? analysis.sectionScores : [];

  const activeIssues = issues.filter((iss) => iss.reviewStatus !== 'rejected' && !iss.ignored);

  const getSectionHighlight = (sectionKey) => {
    if (!highlightEnabled || !analysis) return null;
    const secIssues = activeIssues.filter((iss) => iss.sectionKey === sectionKey);
    if (secIssues.some((i) => i.reviewStatus === 'accepted')) {
      const pendingInSec = secIssues.filter((i) => i.reviewStatus !== 'accepted');
      if (pendingInSec.length === 0) return STATUS_STYLES.accepted;
    }
    const pending = secIssues.filter((i) => i.reviewStatus !== 'accepted');
    if (pending.some((i) => i.issueCategory === 'grammar_spelling' || i.severity === 'High')) {
      return STATUS_STYLES.grammar_spelling;
    }
    if (pending.some((i) => i.issueCategory === 'weak_wording' || i.severity === 'Medium')) {
      return STATUS_STYLES.weak_wording;
    }
    if (pending.some((i) => i.issueCategory === 'missing_info' || i.severity === 'Low')) {
      return STATUS_STYLES.missing_info;
    }
    const scoreEntry = sectionScores.find((s) => s.sectionKey === sectionKey);
    if (scoreEntry && STATUS_STYLES[scoreEntry.status]) return STATUS_STYLES[scoreEntry.status];
    return null;
  };

  const renderIssueHighlight = (sectionKey, text) => {
    if (!highlightEnabled || !text) return text;
    const matched = activeIssues.find(
      (iss) =>
        iss.sectionKey === sectionKey &&
        iss.originalText &&
        iss.originalText !== '(Missing)' &&
        String(text).toLowerCase().includes(String(iss.originalText).toLowerCase().slice(0, 35))
    );
    if (!matched) return text;
    const isActive = activeIssueId === matched.id;
    const isAccepted = matched.reviewStatus === 'accepted';
    const bg = isAccepted
      ? 'bg-emerald-100/90 text-emerald-950 underline decoration-emerald-600'
      : matched.issueCategory === 'grammar_spelling' || matched.severity === 'High'
        ? 'bg-rose-100/90 text-rose-950 underline decoration-rose-500 decoration-wavy'
        : matched.issueCategory === 'weak_wording' || matched.severity === 'Medium'
          ? 'bg-amber-100/90 text-amber-950 underline decoration-amber-500'
          : 'bg-yellow-100/90 text-yellow-950 underline decoration-yellow-500';
    return (
      <span
        onClick={(e) => {
          e.stopPropagation();
          onSelectIssue?.(matched);
        }}
        title={isAccepted ? `Accepted suggestion: ${matched.editedCorrection || matched.suggestedCorrection}` : matched.problemIdentified}
        className={`cursor-pointer rounded px-0.5 ${bg} ${isActive ? 'ring-2 ring-[#3154B8]' : ''}`}
      >
        {isAccepted ? (matched.editedCorrection || matched.suggestedCorrection || text) : text}
      </span>
    );
  };

  const SectionWrapper = ({ sectionKey, title, children }) => {
    const hl = getSectionHighlight(sectionKey);
    const sectionIssues = highlightEnabled ? issues.filter((i) => i.sectionKey === sectionKey && !i.ignored) : [];
    const activeMatched = sectionIssues.some((i) => i.id === activeIssueId);
    const InteractiveTag = onSelectSection ? 'div' : 'section';

    const isJake = tpl.id === 'jake-ats';
    return (
      <InteractiveTag
        onClick={() => onSelectSection?.(sectionKey)}
        className={`${isJake ? 'mt-2.5' : 'mt-4'} rounded-lg transition-colors ${onSelectSection ? 'cursor-pointer hover:bg-slate-50/70' : ''} ${
          hl ? `${hl.ring} p-2 -mx-2` : ''
        } ${activeMatched ? 'ring-2 ring-[#3154B8]' : ''}`}
      >
        <div
          className={`flex items-center justify-between ${isJake ? 'pb-0.5' : 'pb-1'} ${
            tpl.id === 'academic-plus'
              ? 'border-b-2 border-double border-slate-400'
              : tpl.id === 'career-launch'
                ? 'border-b-2 border-slate-300'
                : isJake
                  ? 'border-b border-slate-900'
                  : 'border-b border-slate-300'
          }`}
        >
          <h3
            style={{ color: accent }}
            className={`text-[11px] font-bold uppercase ${
              tpl.id === 'minimal-one'
                ? 'tracking-[0.14em] text-slate-700'
                : tpl.id === 'modern-edge'
                  ? 'border-l-2 pl-2 tracking-wider'
                  : isJake
                    ? 'tracking-[0.08em]'
                    : 'tracking-wider'
            }`}
          >
            {title}
          </h3>
          {hl && (
            <span className={`inline-flex items-center gap-1 text-[10px] font-semibold ${hl.tagBg}`}>
              <hl.Icon size={11} />
              {hl.label}
              {sectionIssues.length > 0 ? ` (${sectionIssues.length})` : ''}
            </span>
          )}
        </div>
        <div className={isJake ? 'mt-1.5' : 'mt-2'}>{children}</div>
      </InteractiveTag>
    );
  };

  const renderSection = (key) => {
    if (key === 'summary' && resume.summary) {
      return (
        <SectionWrapper key={key} sectionKey="summary" title="Professional Summary">
          <p className="whitespace-pre-wrap leading-relaxed text-slate-700" style={{ fontSize: `${basePx}px` }}>
            {renderIssueHighlight('summary', resume.summary)}
          </p>
        </SectionWrapper>
      );
    }

    if (key === 'education' && Array.isArray(resume.education) && resume.education.some((e) => e.course || e.institution)) {
      return (
        <SectionWrapper key={key} sectionKey="education" title="Education">
          <div className="space-y-2">
            {resume.education.map((edu, idx) =>
              edu.course || edu.institution ? (
                <div key={edu.id || idx} className="space-y-0.5" style={{ fontSize: `${basePx}px` }}>
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <div>
                      <p className="font-bold text-slate-900">
                        {edu.course || 'Degree / Course'}
                        {edu.specialization ? ` — ${edu.specialization}` : ''}
                      </p>
                      <p className="text-slate-600">{edu.institution}</p>
                    </div>
                    <div className="text-right text-slate-600 tabular-nums">
                      {edu.cgpa && <p className="font-semibold text-slate-800">CGPA / Score: {edu.cgpa}</p>}
                      {(edu.startYear || edu.endYear) && (
                        <p className="text-[11px]">
                          {[edu.startYear, edu.endYear].filter(Boolean).join(' – ')}
                        </p>
                      )}
                    </div>
                  </div>
                  {edu.relevantCoursework && (
                    <p className="text-[11px] text-slate-600"><span className="font-semibold">Coursework:</span> {edu.relevantCoursework}</p>
                  )}
                  {edu.description && (
                    <p className="text-[11px] text-slate-700">{edu.description}</p>
                  )}
                </div>
              ) : null
            )}
          </div>
        </SectionWrapper>
      );
    }

    if (key === 'technicalSkills' && Array.isArray(resume.technicalSkills) && resume.technicalSkills.length > 0) {
      return (
        <SectionWrapper key={key} sectionKey="technicalSkills" title="Technical Skills">
          <p className="leading-relaxed text-slate-700" style={{ fontSize: `${basePx}px` }}>
            {tpl.id === 'tech-edge' ? (
              <span className="font-mono text-[11px]">{resume.technicalSkills.join('  ·  ')}</span>
            ) : (
              renderIssueHighlight('technicalSkills', resume.technicalSkills.join(' · '))
            )}
          </p>
        </SectionWrapper>
      );
    }

    if (key === 'softSkills' && Array.isArray(resume.softSkills) && resume.softSkills.length > 0) {
      return (
        <SectionWrapper key={key} sectionKey="softSkills" title="Soft Skills">
          <p className="leading-relaxed text-slate-700" style={{ fontSize: `${basePx}px` }}>
            {resume.softSkills.join(' · ')}
          </p>
        </SectionWrapper>
      );
    }

    if (key === 'projects' && Array.isArray(resume.projects) && resume.projects.some((item) => item.title || item.description)) {
      return (
        <SectionWrapper key={key} sectionKey="projects" title="Projects">
          <div className="space-y-2.5">
            {resume.projects.map((proj, idx) =>
              proj.title || proj.description ? (
                <div key={proj.id || idx} style={{ fontSize: `${basePx}px` }}>
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <p className="font-bold text-slate-900">
                      {proj.title || 'Project'}
                      {proj.duration ? <span className="ml-1.5 text-[11px] font-normal text-slate-500">({proj.duration})</span> : null}
                    </p>
                    {proj.technologies && (
                      <span style={{ color: accent }} className="text-[11px] font-semibold">
                        {proj.technologies}
                      </span>
                    )}
                  </div>
                  {proj.description && (
                    <p className="mt-0.5 leading-relaxed text-slate-700">
                      • {renderIssueHighlight('projects', proj.description)}
                    </p>
                  )}
                  {proj.contribution && (
                    <p className="mt-0.5 leading-relaxed text-slate-700">
                      • <span className="font-semibold">Contribution:</span> {renderIssueHighlight('projects', proj.contribution)}
                    </p>
                  )}
                  {proj.link && <p className="mt-0.5 text-[11px] text-slate-500">{proj.link}</p>}
                </div>
              ) : null
            )}
          </div>
        </SectionWrapper>
      );
    }

    if (key === 'internships' && Array.isArray(resume.internships) && resume.internships.some((x) => x.organization || x.role || x.responsibilities)) {
      return (
        <SectionWrapper key={key} sectionKey="internships" title="Internship & Work Experience">
          <div className="space-y-2.5">
            {resume.internships.map((exp, idx) =>
              exp.organization || exp.role || exp.responsibilities ? (
                <div key={exp.id || idx} style={{ fontSize: `${basePx}px` }}>
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <p className="font-bold text-slate-900">
                      {[exp.role, exp.organization].filter(Boolean).join(' — ')}
                    </p>
                    {exp.duration && <span className="text-[11px] text-slate-500 tabular-nums">{exp.duration}</span>}
                  </div>
                  {exp.skillsUsed && (
                    <p style={{ color: accent }} className="text-[11px] font-medium">Skills Used: {exp.skillsUsed}</p>
                  )}
                  {exp.responsibilities && (
                    <p className="mt-0.5 leading-relaxed text-slate-700">
                      • {renderIssueHighlight('internships', exp.responsibilities)}
                    </p>
                  )}
                  {exp.achievements && (
                    <p className="mt-0.5 leading-relaxed text-slate-700">
                      • <span className="font-semibold">Outcome:</span> {exp.achievements}
                    </p>
                  )}
                </div>
              ) : null
            )}
          </div>
        </SectionWrapper>
      );
    }

    if (key === 'certifications' && Array.isArray(resume.certifications) && resume.certifications.some((c) => c.name)) {
      return (
        <SectionWrapper key={key} sectionKey="certifications" title="Certifications">
          <ul className="space-y-1 text-slate-700" style={{ fontSize: `${basePx}px` }}>
            {resume.certifications.map((cert, idx) =>
              cert.name ? (
                <li key={cert.id || idx}>
                  • <span className="font-semibold text-slate-900">{cert.name}</span>
                  {[cert.issuer, cert.year].filter(Boolean).length > 0 && (
                    <span className="text-slate-600"> — {[cert.issuer, cert.year].filter(Boolean).join(' · ')}</span>
                  )}
                </li>
              ) : null
            )}
          </ul>
        </SectionWrapper>
      );
    }

    if (key === 'achievements' && Array.isArray(resume.achievements) && resume.achievements.some((a) => a.title || a.description)) {
      return (
        <SectionWrapper key={key} sectionKey="achievements" title="Achievements">
          <ul className="space-y-1 text-slate-700" style={{ fontSize: `${basePx}px` }}>
            {resume.achievements.map((ach, idx) =>
              ach.title || ach.description ? (
                <li key={ach.id || idx}>
                  • <span className="font-semibold text-slate-900">{ach.title}</span>
                  {ach.year ? ` (${ach.year})` : ''}
                  {ach.description ? ` — ${ach.description}` : ''}
                </li>
              ) : null
            )}
          </ul>
        </SectionWrapper>
      );
    }

    if (key === 'positions' && Array.isArray(resume.positions) && resume.positions.some((pos) => pos.title || pos.organization)) {
      return (
        <SectionWrapper key={key} sectionKey="positions" title="Positions of Responsibility">
          <div className="space-y-2" style={{ fontSize: `${basePx}px` }}>
            {resume.positions.map((pos, idx) =>
              pos.title || pos.organization ? (
                <div key={pos.id || idx}>
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <p className="font-bold text-slate-900">
                      {[pos.title, pos.organization].filter(Boolean).join(' — ')}
                    </p>
                    {pos.duration && <span className="text-[11px] text-slate-500">{pos.duration}</span>}
                  </div>
                  {pos.description && <p className="mt-0.5 text-slate-700">• {pos.description}</p>}
                </div>
              ) : null
            )}
          </div>
        </SectionWrapper>
      );
    }

    if (key === 'languages' && Array.isArray(resume.languages) && resume.languages.some((l) => l.name)) {
      return (
        <SectionWrapper key={key} sectionKey="languages" title="Languages">
          <p className="text-slate-700" style={{ fontSize: `${basePx}px` }}>
            {resume.languages
              .filter((l) => l.name)
              .map((l) => (l.proficiency ? `${l.name} (${l.proficiency})` : l.name))
              .join(' · ')}
          </p>
        </SectionWrapper>
      );
    }

    if (key === 'objective' && resume.objective) {
      return (
        <SectionWrapper key={key} sectionKey="objective" title="Career Objective">
          <p className="leading-relaxed text-slate-700" style={{ fontSize: `${basePx}px` }}>
            {resume.objective}
          </p>
        </SectionWrapper>
      );
    }

    if (key === 'workExperience' && Array.isArray(resume.workExperience) && resume.workExperience.some((x) => x.organization || x.role || x.responsibilities)) {
      return (
        <SectionWrapper key={key} sectionKey="workExperience" title="Work Experience">
          <div className="space-y-2.5">
            {resume.workExperience.map((exp, idx) =>
              exp.organization || exp.role || exp.responsibilities ? (
                <div key={exp.id || idx} style={{ fontSize: `${basePx}px` }}>
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <p className="font-bold text-slate-900">
                      {[exp.role, exp.organization].filter(Boolean).join(' — ')}
                    </p>
                    {exp.duration && <span className="text-[11px] text-slate-500">{exp.duration}</span>}
                  </div>
                  {exp.skillsUsed && <p style={{ color: accent }} className="text-[11px] font-medium">Skills: {exp.skillsUsed}</p>}
                  {exp.responsibilities && <p className="mt-0.5 text-slate-700">• {exp.responsibilities}</p>}
                  {exp.achievements && <p className="mt-0.5 text-slate-700">• Outcome: {exp.achievements}</p>}
                </div>
              ) : null
            )}
          </div>
        </SectionWrapper>
      );
    }

    if (key === 'trainingWorkshops' && Array.isArray(resume.trainingWorkshops) && resume.trainingWorkshops.some((w) => w.title || w.organization)) {
      return (
        <SectionWrapper key={key} sectionKey="trainingWorkshops" title="Training & Workshops">
          <ul className="space-y-1 text-slate-700" style={{ fontSize: `${basePx}px` }}>
            {resume.trainingWorkshops.map((w, idx) =>
              w.title || w.organization ? (
                <li key={w.id || idx}>
                  <span className="font-semibold text-slate-900">{w.title}</span>
                  {w.organization ? ` — ${w.organization}` : ''}
                  {w.duration ? ` (${w.duration})` : ''}
                  {w.description ? `: ${w.description}` : ''}
                </li>
              ) : null
            )}
          </ul>
        </SectionWrapper>
      );
    }

    if (key === 'extracurricular' && Array.isArray(resume.extracurricular) && resume.extracurricular.some((ex) => ex.title || ex.description)) {
      return (
        <SectionWrapper key={key} sectionKey="extracurricular" title="Extracurricular Activities">
          <ul className="space-y-1 text-slate-700" style={{ fontSize: `${basePx}px` }}>
            {resume.extracurricular.map((ex, idx) =>
              ex.title || ex.description ? (
                <li key={ex.id || idx}>
                  <span className="font-semibold text-slate-900">{ex.title}</span>
                  {ex.role ? ` — ${ex.role}` : ''}
                  {ex.year ? ` (${ex.year})` : ''}
                  {ex.description ? `: ${ex.description}` : ''}
                </li>
              ) : null
            )}
          </ul>
        </SectionWrapper>
      );
    }

    if (key === 'additionalInfo' && resume.additionalInfo) {
      return (
        <SectionWrapper key={key} sectionKey="additionalInfo" title="Additional Information">
          <p className="whitespace-pre-wrap leading-relaxed text-slate-700" style={{ fontSize: `${basePx}px` }}>
            {resume.additionalInfo}
          </p>
        </SectionWrapper>
      );
    }

    return null;
  };

  const hiddenSet = new Set(Array.isArray(resume.hiddenSections) ? resume.hiddenSections : []);
  const sectionOrder = (Array.isArray(resume.sectionOrder) ? resume.sectionOrder : []).filter((k) => !hiddenSet.has(k));
  const isSidebarTemplate = tpl.layout === 'sidebar';
  const sidebarKeys = ['technicalSkills', 'softSkills', 'languages', 'certifications'];
  const mainKeys = isSidebarTemplate ? sectionOrder.filter((k) => !sidebarKeys.includes(k)) : sectionOrder;
  const railKeys = isSidebarTemplate ? sectionOrder.filter((k) => sidebarKeys.includes(k)) : [];

  const personalHighlight = getSectionHighlight('personalInfo');

  const isTechEdge = tpl.id === 'tech-edge';
  const isExecutive = tpl.id === 'executive';
  const isFreshStart = tpl.id === 'fresh-start';
  const isDataPro = tpl.id === 'data-pro';
  const isMinimalOne = tpl.id === 'minimal-one';
  const isAcademicPlus = tpl.id === 'academic-plus';
  const isModernEdge = tpl.id === 'modern-edge';
  const isJakeAts = tpl.id === 'jake-ats';

  return (
    <article
      style={{ fontFamily: fontObj.css, fontSize: `${basePx}px` }}
      className={`rounded-xl border border-slate-300 bg-white text-slate-800 ${
        printable ? 'print-card' : ''
      } ${style.pageMode === 'one-page' ? 'max-h-[1060px] overflow-hidden' : ''} overflow-hidden`}
    >
      {tpl.layout === 'band-header' && (
        <div style={{ backgroundColor: accent }} className={isModernEdge ? 'h-4 w-full' : 'h-2.5 w-full'} />
      )}

      {isTechEdge && (
        <header
          onClick={() => onSelectSection?.('personalInfo')}
          style={{ backgroundColor: accent }}
          className={`px-6 py-5 text-white ${onSelectSection ? 'cursor-pointer' : ''}`}
        >
          <h1 className={`font-extrabold tracking-tight ${compact ? 'text-xl' : 'text-2xl'}`}>
            {p.fullName || 'Your Name'}
          </h1>
          {p.professionalTitle && (
            <p className="mt-0.5 font-mono text-xs text-sky-200">{p.professionalTitle}</p>
          )}
          <p className="mt-2 text-[11px] text-slate-200">
            {[p.email, p.phone, p.location].filter(Boolean).join('  |  ') || 'Email · Phone · Location'}
          </p>
          {(p.linkedin || p.github || p.portfolio) && (
            <p className="mt-1 font-mono text-[10px] text-sky-200">
              {[p.linkedin, p.github, p.portfolio].filter(Boolean).join('  |  ')}
            </p>
          )}
        </header>
      )}

      <div className={compact ? 'p-5' : isMinimalOne ? 'p-7 sm:p-10' : isJakeAts ? 'p-5 sm:p-7' : 'p-6 sm:p-8'}>
        {/* Header / Personal Information for non-TechEdge templates */}
        {!isTechEdge && (
          <header
            onClick={() => onSelectSection?.('personalInfo')}
            style={{ borderColor: accent }}
            className={`${
              isExecutive
                ? 'border-y-2 py-4'
                : isAcademicPlus
                  ? 'border-b-4 border-double pb-4'
                  : isModernEdge
                    ? '-mx-6 -mt-6 mb-4 border-b bg-slate-50 px-6 py-4'
                    : isFreshStart
                      ? 'border-l-4 pl-4 pb-3 border-b'
                      : isMinimalOne
                        ? 'border-b border-slate-200 pb-4'
                        : isJakeAts
                          ? 'pb-2'
                          : 'border-b-2 pb-4'
            } ${tpl.headerAlign === 'center' ? 'text-center' : 'text-left'} ${
              onSelectSection ? 'cursor-pointer' : ''
            } ${personalHighlight ? `${personalHighlight.ring} rounded-lg p-2` : ''}`}
          >
            <h1
              style={{ color: accent }}
              className={`font-extrabold tracking-tight ${compact ? 'text-xl' : 'text-2xl'}`}
            >
              {p.fullName || 'Your Name'}
            </h1>
            {p.professionalTitle && !isJakeAts && (
              <p className="mt-0.5 text-sm font-semibold text-slate-600">{p.professionalTitle}</p>
            )}
            {isJakeAts ? (
              <p className="mt-1 text-[11px] text-slate-700">
                {[p.phone, p.email, p.linkedin, p.github, p.portfolio, p.location]
                  .filter(Boolean)
                  .join('  |  ') || 'Phone  |  Email  |  LinkedIn  |  GitHub'}
              </p>
            ) : isDataPro ? (
              <div className="mt-2 grid gap-1 rounded-lg bg-slate-50 p-2 text-[11px] text-slate-600 sm:grid-cols-2">
                <span>{[p.email, p.phone, p.location].filter(Boolean).join(' · ') || 'Email · Phone · Location'}</span>
                <span style={{ color: accent }} className="font-medium sm:text-right">
                  {[p.linkedin, p.github, p.portfolio].filter(Boolean).join(' · ')}
                </span>
              </div>
            ) : (
              <>
                <p className="mt-1.5 text-[11px] text-slate-600">
                  {[p.email, p.phone, p.location].filter(Boolean).join(' · ') || 'Email · Phone · Location'}
                </p>
                {(p.linkedin || p.github || p.portfolio) && (
                  <p style={{ color: accent }} className="mt-1 text-[11px] font-medium">
                    {[p.linkedin, p.github, p.portfolio].filter(Boolean).join(' · ')}
                  </p>
                )}
              </>
            )}
          </header>
        )}

        {isSidebarTemplate ? (
          <div className="mt-3 grid gap-6 md:grid-cols-[0.36fr_0.64fr]">
            <div className="rounded-lg bg-slate-50/70 p-3 md:border-r md:border-slate-200 md:pr-4">
              {railKeys.map(renderSection)}
            </div>
            <div>
              {mainKeys.map(renderSection)}
              {(resume.customSections || []).map((cs, idx) =>
                cs.title || cs.content ? (
                  <SectionWrapper key={cs.id || `custom_${idx}`} sectionKey="additionalInfo" title={cs.title || 'Custom Section'}>
                    <p className="whitespace-pre-wrap leading-relaxed text-slate-700" style={{ fontSize: `${basePx}px` }}>
                      {cs.content}
                    </p>
                  </SectionWrapper>
                ) : null
              )}
            </div>
          </div>
        ) : (
          <div>
            {mainKeys.map(renderSection)}
            {(resume.customSections || []).map((cs, idx) =>
              cs.title || cs.content ? (
                <SectionWrapper key={cs.id || `custom_${idx}`} sectionKey="additionalInfo" title={cs.title || 'Custom Section'}>
                  <p className="whitespace-pre-wrap leading-relaxed text-slate-700" style={{ fontSize: `${basePx}px` }}>
                    {cs.content}
                  </p>
                </SectionWrapper>
              ) : null
            )}
          </div>
        )}
      </div>
    </article>
  );
};
