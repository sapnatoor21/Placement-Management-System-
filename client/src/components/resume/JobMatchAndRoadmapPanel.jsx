import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  BookmarkPlus,
  BriefcaseBusiness,
  Building2,
  CheckCircle2,
  Compass,
  LoaderCircle,
  ShieldAlert,
  ShieldCheck,
  TrendingUp,
  XCircle,
} from 'lucide-react';
import { CAREER_GOALS } from '../../utils/resumeSchema';

export const JobMatchAndRoadmapPanel = ({
  mode = 'both', // 'jd' | 'skill-gap' | 'both'
  targetRole = '',
  activeDrives = [],
  analysisHistory = [],
  jdMatch = null,
  busyJd = false,
  jdError = '',
  onMatchJobDescription,
  onSaveRoleSpecificVersion,
  busySaveRoleVersion = false,
  roadmap = null,
  busyRoadmap = false,
  roadmapError = '',
  onGetSkillGap,
}) => {
  const [selectedDriveId, setSelectedDriveId] = useState('');
  const [jdText, setJdText] = useState('');
  const [roadmapGoal, setRoadmapGoal] = useState(targetRole || 'Software Developer');

  const selectedDrive = useMemo(
    () => activeDrives.find((d) => String(d._id || d.id) === String(selectedDriveId)) || null,
    [activeDrives, selectedDriveId]
  );

  const handleSelectDrive = (driveId) => {
    setSelectedDriveId(driveId);
    const drive = activeDrives.find((d) => String(d._id || d.id) === String(driveId));
    if (drive) {
      const composed = [
        `Company: ${drive.companyName || ''}`,
        `Role: ${drive.jobRole || drive.jobTitle || ''}`,
        drive.jobType ? `Job Type: ${drive.jobType}` : '',
        drive.skills?.length ? `Required Skills: ${drive.skills.join(', ')}` : '',
        drive.description ? `Job Description:\n${drive.description}` : '',
        drive.eligibility ? `Eligibility Notes: ${drive.eligibility}` : '',
      ]
        .filter(Boolean)
        .join('\n');
      setJdText(composed);
    }
  };

  const handleJdSubmit = (e) => {
    e.preventDefault();
    if (jdText.trim().length < 20) return;
    onMatchJobDescription?.(jdText.trim(), selectedDrive);
  };

  const showJd = mode === 'jd' || mode === 'both';
  const showSkillGap = mode === 'skill-gap' || mode === 'both';

  const missingTech = jdMatch?.missingTechnicalSkills?.length
    ? jdMatch.missingTechnicalSkills
    : jdMatch?.missingSkillsFromProfile || [];
  const missingSoft = jdMatch?.missingSoftSkills || [];

  const missingByName = new Map(
    (Array.isArray(roadmap?.missingSkills) ? roadmap.missingSkills : []).map((m) => [
      String(m?.name || '').toLowerCase(),
      m,
    ])
  );

  const normalizeGapItem = (item, fallbackCategory) => {
    if (item && typeof item === 'object') return item;
    const key = String(item || '').toLowerCase();
    return (
      missingByName.get(key) || {
        name: String(item || ''),
        category: fallbackCategory,
        priority: 'Medium',
        whyNeeded: '',
        nextStep: '',
      }
    );
  };

  const missingObjs = Array.isArray(roadmap?.missingSkills) ? roadmap.missingSkills : [];
  const techGaps = missingObjs.some((m) => String(m?.category || '').toLowerCase() !== 'soft')
    ? missingObjs.filter((m) => String(m?.category || '').toLowerCase() !== 'soft')
    : (Array.isArray(roadmap?.technicalSkillGaps) ? roadmap.technicalSkillGaps : []).map((s) =>
        normalizeGapItem(s, 'Technical')
      );
  const softGaps = missingObjs.some((m) => String(m?.category || '').toLowerCase() === 'soft')
    ? missingObjs.filter((m) => String(m?.category || '').toLowerCase() === 'soft')
    : (Array.isArray(roadmap?.softSkillGaps) ? roadmap.softSkillGaps : []).map((s) =>
        normalizeGapItem(s, 'Soft')
      );

  return (
    <div className="space-y-6">
      {/* ATS & Job Description Matching */}
      {showJd && (
        <section className="rounded-2xl border border-[#DCE3F5] bg-white p-5 space-y-4">
          <div className="border-b border-[#EDF0F7] pb-3">
            <div className="flex items-center gap-2">
              <BriefcaseBusiness size={18} className="text-[#3154B8]" />
              <h3 className="text-lg font-extrabold text-[#20245B]">Job Description &amp; Placement Drive Match</h3>
            </div>
            <p className="mt-1 text-xs text-[#66739A]">
              Select an active campus Placement Drive or paste any external Job Description to measure resume alignment and identify missing technical or soft skills.
            </p>
          </div>

          <div className="grid gap-3 md:grid-cols-2">
            <label className="text-xs font-semibold text-[#252B63]">
              Select Active Placement Drive (Optional)
              <select
                value={selectedDriveId}
                onChange={(e) => handleSelectDrive(e.target.value)}
                className="mt-1 w-full rounded-xl border border-[#DCE3F5] bg-[#FBFCFF] px-3 py-2.5 text-xs font-semibold text-[#20245B] outline-none focus:border-[#3154B8]"
              >
                <option value="">Custom Job Description (Paste Manually)</option>
                {activeDrives.map((d) => {
                  const id = d._id || d.id;
                  return (
                    <option key={id} value={id}>
                      {d.companyName} — {d.jobRole || d.jobTitle} ({d.status || 'Open'})
                    </option>
                  );
                })}
              </select>
            </label>
            <div className="flex items-end">
              <div className="w-full rounded-xl border border-[#EDF0F7] bg-[#F8FAFF] px-3.5 py-2.5 text-[11px] text-[#66739A]">
                <span className="font-bold text-[#20245B]">Truthfulness Guarantee:</span> Missing skills are flagged for your learning plan and are never fabricated into your resume.
              </div>
            </div>
          </div>

          {selectedDrive && (
            <div className="rounded-xl border border-[#DCE3F5] bg-[#F8FAFF] p-4 space-y-2.5">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Building2 size={16} className="text-[#3154B8]" />
                  <div>
                    <h4 className="text-sm font-extrabold text-[#20245B]">
                      {selectedDrive.companyName} — {selectedDrive.jobRole || selectedDrive.jobTitle}
                    </h4>
                    <p className="text-[11px] text-[#66739A]">
                      {selectedDrive.jobType || 'Full-time'}
                      {selectedDrive.location ? ` · ${selectedDrive.location}` : ''}
                      {selectedDrive.package ? ` · Package: ${selectedDrive.package}` : ''}
                    </p>
                  </div>
                </div>
                <span className="inline-flex items-center gap-1 rounded-md border border-[#DCE3F5] bg-white px-2.5 py-1 text-[11px] font-bold text-[#20245B]">
                  <ShieldCheck size={12} className="text-emerald-600" /> Official Eligibility Criteria
                </span>
              </div>

              <div className="grid gap-2 text-xs sm:grid-cols-3">
                <div className="rounded-lg border border-[#DCE3F5] bg-white p-2.5">
                  <span className="text-[10px] font-bold uppercase text-[#66739A]">Min CGPA &amp; Backlogs</span>
                  <p className="mt-0.5 font-bold text-[#20245B] tabular-nums">
                    CGPA ≥ {selectedDrive.minCGPA ?? 0} · Max Backlogs: {selectedDrive.maxBacklogs ?? 0}
                  </p>
                </div>
                <div className="rounded-lg border border-[#DCE3F5] bg-white p-2.5">
                  <span className="text-[10px] font-bold uppercase text-[#66739A]">Eligible Courses</span>
                  <p className="mt-0.5 font-semibold text-[#20245B]">
                    {selectedDrive.eligibleCourses?.length ? selectedDrive.eligibleCourses.join(', ') : 'All Courses'}
                  </p>
                </div>
                <div className="rounded-lg border border-[#DCE3F5] bg-white p-2.5">
                  <span className="text-[10px] font-bold uppercase text-[#66739A]">Required Skills</span>
                  <p className="mt-0.5 font-semibold text-[#20245B]">
                    {selectedDrive.skills?.length ? selectedDrive.skills.join(', ') : 'See JD below'}
                  </p>
                </div>
              </div>
              <p className="text-[11px] text-[#66739A]">
                Note: Official drive eligibility (CGPA, course, backlogs) is determined strictly by Placement Cell rules, separate from your AI JD match score.
              </p>
            </div>
          )}

          <form onSubmit={handleJdSubmit} className="space-y-3">
            <textarea
              rows={5}
              value={jdText}
              onChange={(e) => setJdText(e.target.value)}
              placeholder="Paste the full Job Description (role responsibilities, required skills, qualifications) here..."
              className="w-full rounded-xl border border-[#DCE3F5] bg-[#FBFCFF] p-3.5 text-sm text-[#20245B] outline-none focus:border-[#3154B8]"
            />
            <div className="flex flex-wrap items-center justify-between gap-2">
              {onSaveRoleSpecificVersion && (
                <button
                  type="button"
                  disabled={busySaveRoleVersion}
                  onClick={() =>
                    onSaveRoleSpecificVersion({
                      companyName: selectedDrive?.companyName || '',
                      jobRole: selectedDrive?.jobRole || selectedDrive?.jobTitle || targetRole || 'Target Role',
                    })
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#DCE3F5] bg-white px-3.5 py-2.5 text-xs font-bold text-[#20245B] hover:bg-[#F5F7FF] disabled:opacity-50"
                >
                  {busySaveRoleVersion ? <LoaderCircle size={14} className="animate-spin" /> : <BookmarkPlus size={14} />}
                  Save Role-Specific Version (Keep Master Safe)
                </button>
              )}
              <button
                type="submit"
                disabled={busyJd || jdText.trim().length < 20}
                className="inline-flex items-center gap-2 rounded-xl bg-[#3154B8] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#264498] disabled:opacity-50 ml-auto"
              >
                {busyJd ? <LoaderCircle size={14} className="animate-spin" /> : <BriefcaseBusiness size={14} />}
                {busyJd ? 'Matching Job Description…' : 'Analyse JD Match'}
              </button>
            </div>
          </form>

          {jdError && (
            <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-900">
              <AlertCircle size={16} className="mt-0.5 shrink-0 text-rose-600" />
              <span>{jdError}</span>
            </div>
          )}

          {jdMatch && (
            <div className="space-y-4 border-t border-[#EDF0F7] pt-4">
              <div className="grid gap-4 md:grid-cols-4">
                <div className="rounded-xl border border-[#DCE3F5] bg-[#F5F7FF] p-4">
                  <p className="text-xs font-bold uppercase tracking-wider text-[#3154B8]">Estimated JD Match</p>
                  <p className="mt-1 text-3xl font-extrabold tabular-nums text-[#20245B]">
                    {jdMatch.estimatedMatchPercentage}%
                  </p>
                  <p className="mt-1 text-[11px] text-[#66739A]">{jdMatch.disclaimer}</p>
                </div>
                {[
                  ['Education Relevance', jdMatch.educationRelevance],
                  ['Project Relevance', jdMatch.projectRelevance],
                  ['Experience Relevance', jdMatch.experienceRelevance],
                ].map(([title, block]) => (
                  <div key={title} className="rounded-xl border border-[#DCE3F5] bg-white p-4">
                    <div className="flex items-baseline justify-between">
                      <span className="text-xs font-bold text-[#20245B]">{title}</span>
                      <span className="text-base font-extrabold tabular-nums text-[#3154B8]">{block?.score ?? 0}%</span>
                    </div>
                    <p className="mt-1.5 text-xs leading-relaxed text-[#66739A]">{block?.summary}</p>
                  </div>
                ))}
              </div>

              {(jdMatch.roleAlignment || jdMatch.educationRequirements || jdMatch.experienceRequirements) && (
                <div className="grid gap-3 md:grid-cols-3 text-xs">
                  {jdMatch.roleAlignment && (
                    <div className="rounded-xl border border-[#DCE3F5] bg-[#FBFCFF] p-3.5">
                      <p className="font-bold text-[#20245B]">Role Alignment</p>
                      <p className="mt-1 text-[#66739A] leading-relaxed">{jdMatch.roleAlignment}</p>
                    </div>
                  )}
                  {jdMatch.educationRequirements && (
                    <div className="rounded-xl border border-[#DCE3F5] bg-[#FBFCFF] p-3.5">
                      <p className="font-bold text-[#20245B]">Education Requirements</p>
                      <p className="mt-1 text-[#66739A] leading-relaxed">{jdMatch.educationRequirements}</p>
                    </div>
                  )}
                  {jdMatch.experienceRequirements && (
                    <div className="rounded-xl border border-[#DCE3F5] bg-[#FBFCFF] p-3.5">
                      <p className="font-bold text-[#20245B]">Experience Requirements</p>
                      <p className="mt-1 text-[#66739A] leading-relaxed">{jdMatch.experienceRequirements}</p>
                    </div>
                  )}
                </div>
              )}

              {jdMatch.summary && <p className="text-xs leading-relaxed text-[#252B63]">{jdMatch.summary}</p>}

              <div className="grid gap-4 md:grid-cols-3">
                <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-4">
                  <h4 className="flex items-center gap-1.5 text-xs font-bold text-emerald-900">
                    <CheckCircle2 size={14} className="text-emerald-600" />
                    Matching Skills ({jdMatch.matchingSkills?.length || 0})
                  </h4>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {(jdMatch.matchingSkills || []).map((s, i) => (
                      <span key={i} className="rounded-md border border-emerald-200 bg-white px-2 py-0.5 text-xs font-medium text-emerald-800">
                        {s}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="rounded-xl border border-amber-200 bg-amber-50/50 p-4">
                  <h4 className="flex items-center gap-1.5 text-xs font-bold text-amber-900">
                    <ShieldAlert size={14} className="text-amber-600" />
                    Missing Technical Skills ({missingTech.length})
                  </h4>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {missingTech.length > 0 ? (
                      missingTech.map((s, i) => (
                        <span key={i} className="rounded-md border border-amber-200 bg-white px-2 py-0.5 text-xs font-medium text-amber-900">
                          {s}
                        </span>
                      ))
                    ) : (
                      <span className="text-xs text-amber-800">No critical technical gaps detected.</span>
                    )}
                  </div>
                </div>

                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                  <h4 className="flex items-center gap-1.5 text-xs font-bold text-[#20245B]">
                    <ShieldAlert size={14} className="text-[#3154B8]" />
                    Missing Soft Skills ({missingSoft.length})
                  </h4>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {missingSoft.length > 0 ? (
                      missingSoft.map((s, i) => (
                        <span key={i} className="rounded-md border border-slate-200 bg-white px-2 py-0.5 text-xs font-medium text-[#252B63]">
                          {s}
                        </span>
                      ))
                    ) : (
                      <span className="text-xs text-[#66739A]">No soft-skill gaps flagged.</span>
                    )}
                  </div>
                </div>
              </div>

              {Array.isArray(jdMatch.relevantKeywords) && jdMatch.relevantKeywords.length > 0 && (
                <div className="rounded-xl border border-[#DCE3F5] bg-[#FBFCFF] p-4">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-[#20245B]">JD Keyword Checklist</h4>
                  <div className="mt-2.5 flex flex-wrap gap-2">
                    {jdMatch.relevantKeywords.map((kw, i) => (
                      <span
                        key={i}
                        className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-xs font-medium ${
                          kw.presentInResume
                            ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                            : 'border-slate-200 bg-white text-slate-600'
                        }`}
                      >
                        {kw.presentInResume ? <CheckCircle2 size={12} /> : <XCircle size={12} />}
                        {kw.keyword}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              <div className="grid gap-4 md:grid-cols-2">
                {Array.isArray(jdMatch.skillsToLearn) && jdMatch.skillsToLearn.length > 0 && (
                  <div className="rounded-xl border border-[#DCE3F5] bg-white p-4 space-y-2">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-[#3154B8]">Recommended Skills to Learn</h4>
                    {jdMatch.skillsToLearn.map((item, i) => (
                      <div key={i} className="rounded-lg border border-[#EDF0F7] bg-[#F8FAFF] p-2.5 text-xs">
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-[#20245B]">{item.skill}</span>
                          <span className="text-[11px] font-semibold text-[#3154B8]">{item.priority}</span>
                        </div>
                        <p className="mt-0.5 text-[#66739A]">{item.reason}</p>
                      </div>
                    ))}
                  </div>
                )}

                {Array.isArray(jdMatch.improvementRecommendations) && jdMatch.improvementRecommendations.length > 0 && (
                  <div className="rounded-xl border border-[#DCE3F5] bg-white p-4">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-[#20245B]">Suggested Improvements (Truth-Preserving)</h4>
                    <ul className="mt-2 list-disc space-y-1 pl-4 text-xs text-[#66739A]">
                      {jdMatch.improvementRecommendations.map((rec, i) => (
                        <li key={i}>{rec}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            </div>
          )}
        </section>
      )}

      {/* Skill Gap Roadmap & Career Readiness Insights */}
      {showSkillGap && (
        <>
          <section className="rounded-2xl border border-[#DCE3F5] bg-white p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EDF0F7] pb-3">
              <div>
                <div className="flex items-center gap-2">
                  <Compass size={18} className="text-[#3154B8]" />
                  <h3 className="text-lg font-extrabold text-[#20245B]">
                    Skill Gap Analysis &amp; Career Readiness Insights
                  </h3>
                </div>
                <p className="mt-1 text-xs text-[#66739A]">
                  Inspect technical vs. soft skill gaps, learning priorities (High / Medium / Low), and tailored entry-level placement paths.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  list="kmv-career-goals"
                  value={roadmapGoal}
                  onChange={(e) => setRoadmapGoal(e.target.value)}
                  placeholder="Target Role"
                  className="rounded-xl border border-[#DCE3F5] px-3 py-2 text-xs font-medium text-[#20245B] outline-none focus:border-[#3154B8]"
                />
                <datalist id="kmv-career-goals">
                  {CAREER_GOALS.filter((g) => g !== 'Other').map((g) => (
                    <option key={g} value={g} />
                  ))}
                </datalist>
                <button
                  type="button"
                  disabled={busyRoadmap}
                  onClick={() => onGetSkillGap?.(roadmapGoal)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#20245B] px-4 py-2 text-xs font-bold text-white hover:bg-[#171b47] disabled:opacity-50"
                >
                  {busyRoadmap ? <LoaderCircle size={14} className="animate-spin" /> : <Compass size={14} />}
                  {busyRoadmap ? 'Analysing Gaps…' : 'Generate Skill Gap Analysis'}
                </button>
              </div>
            </div>

            {roadmapError && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-900">{roadmapError}</div>
            )}

            {roadmap && (
              <div className="space-y-4">
                {(roadmap.presentSkills?.length > 0 || roadmap.requiredSkills?.length > 0) && (
                  <div className="grid gap-3 md:grid-cols-2">
                    <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-3.5">
                      <p className="text-[11px] font-extrabold uppercase tracking-wider text-emerald-900">
                        Existing Skills Found in Resume ({roadmap.presentSkills?.length || 0})
                      </p>
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {(roadmap.presentSkills || []).map((s, idx) => (
                          <span key={idx} className="rounded-md border border-emerald-200 bg-white px-2 py-0.5 text-xs font-semibold text-emerald-900">
                            {typeof s === 'string' ? s : s?.name || ''}
                          </span>
                        ))}
                      </div>
                    </div>
                    <div className="rounded-xl border border-[#DCE3F5] bg-[#F8FAFF] p-3.5">
                      <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#20245B]">
                        Required Skills for {roadmap.targetRole || 'Target Role'} ({roadmap.requiredSkills?.length || 0})
                      </p>
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {(roadmap.requiredSkills || []).map((s, idx) => (
                          <span key={idx} className="rounded-md border border-[#DCE3F5] bg-white px-2 py-0.5 text-xs font-semibold text-[#20245B]">
                            {typeof s === 'string' ? s : s?.name || ''}
                          </span>
                        ))}
                      </div>
                    </div>
                  </div>
                )}

                {/* High / Medium / Low Learning Priority Matrix */}
                {(roadmap.highPrioritySkills?.length > 0 ||
                  roadmap.mediumPrioritySkills?.length > 0 ||
                  roadmap.lowPrioritySkills?.length > 0) && (
                  <div className="grid gap-3 md:grid-cols-3">
                    {[
                      ['High Priority Skills', roadmap.highPrioritySkills, 'border-rose-200 bg-rose-50/50 text-rose-900'],
                      ['Medium Priority Skills', roadmap.mediumPrioritySkills, 'border-amber-200 bg-amber-50/50 text-amber-900'],
                      ['Low Priority / Bonus Skills', roadmap.lowPrioritySkills, 'border-slate-200 bg-slate-50 text-[#20245B]'],
                    ].map(([label, list, cls]) => (
                      <div key={label} className={`rounded-xl border p-3.5 ${cls}`}>
                        <p className="text-[11px] font-extrabold uppercase tracking-wider">{label}</p>
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          {Array.isArray(list) && list.length > 0 ? (
                            list.map((s, idx) => (
                              <span key={idx} className="rounded-md border border-current/20 bg-white px-2 py-0.5 text-xs font-semibold">
                                {typeof s === 'string' ? s : s?.name || s?.skill || ''}
                              </span>
                            ))
                          ) : (
                            <span className="text-xs opacity-75">None flagged</span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {Array.isArray(roadmap.recommendedEntryRoles) && roadmap.recommendedEntryRoles.length > 0 && (
                  <div className="rounded-xl border border-[#DCE3F5] bg-[#F5F7FF] p-4 space-y-3">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-[#3154B8]">
                      AI Career Recommendations (Entry-Level Roles Suited to Your Profile)
                    </h4>
                    <div className="grid gap-3 md:grid-cols-2">
                      {roadmap.recommendedEntryRoles.map((role, rIdx) => (
                        <div key={rIdx} className="rounded-xl border border-[#DCE3F5] bg-white p-3.5 text-xs">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-extrabold text-[#20245B]">{role.roleTitle}</span>
                            <span className="rounded-md bg-[#EEF0FF] px-2 py-0.5 text-[11px] font-bold tabular-nums text-[#3154B8]">
                              {role.fitScore}% Fit
                            </span>
                          </div>
                          <p className="mt-1.5 leading-relaxed text-[#66739A]">{role.whySuitable}</p>
                          {Array.isArray(role.matchingQualifications) && role.matchingQualifications.length > 0 && (
                            <div className="mt-2 flex flex-wrap gap-1.5">
                              {role.matchingQualifications.map((q, qIdx) => (
                                <span key={qIdx} className="rounded border border-[#DCE3F5] bg-[#F8FAFF] px-2 py-0.5 text-[10px] font-semibold text-[#20245B]">
                                  {q}
                                </span>
                              ))}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="grid gap-4 md:grid-cols-2">
                  <div className="space-y-3">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-[#3154B8]">
                      Technical Skill Gaps for {roadmap.targetRole}
                    </h4>
                    {techGaps.length > 0 ? (
                      techGaps.map((skill, idx) => (
                        <div key={idx} className="rounded-xl border border-[#DCE3F5] bg-[#FBFCFF] p-3.5 text-xs">
                          <div className="flex items-center justify-between">
                            <span className="font-bold text-[#20245B]">{skill.name}</span>
                            <span className="font-semibold text-[#3154B8]">{skill.priority}</span>
                          </div>
                          <p className="mt-1 text-[#66739A]">{skill.whyNeeded}</p>
                          <p className="mt-1.5 font-medium text-[#252B63]">Next step: {skill.nextStep}</p>
                        </div>
                      ))
                    ) : (
                      <p className="text-xs text-[#66739A]">No technical skill gaps flagged.</p>
                    )}

                    {softGaps.length > 0 && (
                      <div className="pt-2 space-y-2.5">
                        <h4 className="text-xs font-bold uppercase tracking-wider text-[#20245B]">
                          Soft Skill Gaps
                        </h4>
                        {softGaps.map((skill, idx) => (
                          <div key={idx} className="rounded-xl border border-[#DCE3F5] bg-white p-3.5 text-xs">
                            <div className="flex items-center justify-between">
                              <span className="font-bold text-[#20245B]">{skill.name}</span>
                              <span className="font-semibold text-[#3154B8]">{skill.priority}</span>
                            </div>
                            <p className="mt-1 text-[#66739A]">{skill.whyNeeded}</p>
                            <p className="mt-1.5 font-medium text-[#252B63]">Next step: {skill.nextStep}</p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="space-y-4">
                    <div className="rounded-xl border border-[#DCE3F5] bg-[#F8FAFF] p-4">
                      <h4 className="text-xs font-bold uppercase tracking-wider text-[#20245B]">Career Readiness Insights</h4>
                      <ul className="mt-2 list-disc space-y-1 pl-4 text-xs text-[#66739A]">
                        {(roadmap.careerReadinessInsights || []).map((ins, i) => (
                          <li key={i}>{ins}</li>
                        ))}
                      </ul>
                    </div>
                    <div className="rounded-xl border border-[#DCE3F5] bg-white p-4">
                      <h4 className="text-xs font-bold uppercase tracking-wider text-[#20245B]">Suggested Projects &amp; Actions</h4>
                      <ul className="mt-2 list-disc space-y-1 pl-4 text-xs text-[#66739A]">
                        {(roadmap.suggestedProjectsOrActions || []).map((act, i) => (
                          <li key={i}>{act}</li>
                        ))}
                      </ul>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </section>

          {/* Resume Evolution Tracker */}
          <section className="rounded-2xl border border-[#DCE3F5] bg-white p-5 space-y-3">
            <div className="flex items-center gap-2 border-b border-[#EDF0F7] pb-3">
              <TrendingUp size={18} className="text-[#3154B8]" />
              <div>
                <h3 className="text-base font-bold text-[#20245B]">Resume Evolution Tracker</h3>
                <p className="text-xs text-[#66739A]">Tracks how your estimated ATS score changes across Gemini analyses for this resume.</p>
              </div>
            </div>
            {analysisHistory.length === 0 ? (
              <p className="text-xs text-[#66739A]">
                No analysis snapshots recorded for this resume yet. Run <b>Analyse My Resume with AI</b> in the Editor or AI Review tab to track progression.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#DCE3F5] text-[#66739A]">
                      <th className="py-2 pr-4 font-semibold">Run</th>
                      <th className="py-2 pr-4 font-semibold">Analysed On</th>
                      <th className="py-2 pr-4 font-semibold">Target Role</th>
                      <th className="py-2 pr-4 font-semibold">Issues Found</th>
                      <th className="py-2 font-semibold">Estimated ATS Score</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EDF0F7]">
                    {analysisHistory.map((item, idx) => (
                      <tr key={idx}>
                        <td className="py-2.5 pr-4 font-bold text-[#20245B] tabular-nums">#{idx + 1}</td>
                        <td className="py-2.5 pr-4 text-[#66739A]">
                          {item.analysedAt ? new Date(item.analysedAt).toLocaleString() : '—'}
                        </td>
                        <td className="py-2.5 pr-4 text-[#252B63]">{item.targetRole || 'General'}</td>
                        <td className="py-2.5 pr-4 tabular-nums text-[#66739A]">{item.issueCount ?? 0}</td>
                        <td className="py-2.5 font-extrabold tabular-nums text-[#3154B8]">{item.score ?? 0}%</td>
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
  );
};
