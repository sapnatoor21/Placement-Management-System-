import React, { useState } from 'react';
import { jsPDF } from 'jspdf';
import {
  ShieldCheck,
  Download,
  Share2,
  Copy,
  Check,
  Lock,
  ExternalLink,
  AlertCircle,
  EyeOff,
} from 'lucide-react';

function sourceLabel(src) {
  if (src === 'platform_assessment') return 'Platform Standard Assessment';
  if (src === 'company_assessment') return 'Company-Assessed';
  if (src === 'practical_verification') return 'Practical Project Verification';
  return 'Self-Declared';
}

export const SkillPassportView = ({
  student = {},
  skills = [],
  passport = {},
  logs = [],
  isPublic = false,
  onSaveVisibility,
  onEnableShare,
  onRevokeShare,
  onShowToast,
}) => {
  const [headline, setHeadline] = useState(passport?.headline || '');
  const [vis, setVis] = useState(
    passport?.visibilitySettings || {
      showCourseAndCollege: true,
      showCgpa: false,
      showEmail: false,
      showEvidenceLinks: true,
      showScores: true,
      showCompanyNames: true,
      showSelfDeclared: false,
    }
  );
  const [savingVis, setSavingVis] = useState(false);
  const [copied, setCopied] = useState(false);

  const verifiedSkills = skills.filter((s) => s.verificationStatus === 'Verified');
  const otherSkills = skills.filter((s) => s.verificationStatus !== 'Verified');
  const shareUrl =
    passport?.shareEnabled && passport?.shareToken && typeof window !== 'undefined'
      ? `${window.location.origin}/?skillPassport=${encodeURIComponent(passport.shareToken)}`
      : '';

  const copyShareUrl = () => {
    if (!shareUrl) return;
    navigator.clipboard?.writeText(shareUrl);
    setCopied(true);
    onShowToast?.('Public SkillProof Passport link copied.', 'success');
    setTimeout(() => setCopied(false), 2000);
  };

  const handleSavePrivacy = async () => {
    if (!onSaveVisibility) return;
    setSavingVis(true);
    try {
      await onSaveVisibility({ headline, visibilitySettings: vis });
      onShowToast?.('Passport privacy & headline updated.', 'success');
    } catch (err) {
      onShowToast?.(err.message || 'Unable to update passport settings.', 'error');
    } finally {
      setSavingVis(false);
    }
  };

  const downloadPdfReport = () => {
    const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
    const pw = doc.internal.pageSize.getWidth();
    let y = 18;

    doc.setFillColor(32, 36, 91);
    doc.rect(0, 0, pw, 36, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(17);
    doc.text('SkillProof Verified Skill Passport', 15, 16);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    doc.text(
      [student.name || 'Student', student.college || ''].filter(Boolean).join(' · '),
      15,
      24
    );
    if (student.course) {
      doc.text(`${student.course}${student.specialization ? ` (${student.specialization})` : ''}`, 15, 30);
    }

    y = 46;
    doc.setTextColor(32, 36, 91);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.text(`Verified Skill Credentials (${verifiedSkills.length})`, 15, y);
    y += 7;

    if (verifiedSkills.length === 0) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(10);
      doc.setTextColor(100, 116, 139);
      doc.text('No verified skills recorded yet. Complete a SkillProof assessment or submit project verification.', 15, y);
      y += 10;
    } else {
      for (const s of verifiedSkills) {
        if (y > 268) {
          doc.addPage();
          y = 18;
        }
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(10.5);
        doc.setTextColor(32, 36, 91);
        doc.text(`${s.skillName} (${s.category || 'General'}) — ${s.proficiencyLevel || 'Intermediate'}`, 15, y);
        y += 5;
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(9);
        doc.setTextColor(71, 85, 105);
        const metaParts = [
          `Source: ${sourceLabel(s.verificationSource)}`,
          s.assessmentTitle ? `Assessment: ${s.assessmentTitle}` : '',
          s.companyName ? `Organization: ${s.companyName}` : '',
          s.percentage != null ? `Score: ${s.percentage}% (${s.score ?? 0}/${s.maxMarks ?? 0})` : '',
          s.certificateId ? `Badge ID: ${s.certificateId}` : '',
          s.verifiedAt ? `Verified: ${new Date(s.verifiedAt).toLocaleDateString()}` : '',
          s.expiresAt ? `Valid Until: ${new Date(s.expiresAt).toLocaleDateString()}` : '',
        ].filter(Boolean);
        const lines = doc.splitTextToSize(metaParts.join(' · '), pw - 30);
        doc.text(lines, 15, y);
        y += lines.length * 4.5 + 3;
      }
    }

    doc.setFontSize(8.5);
    doc.setTextColor(148, 163, 184);
    doc.text(`Generated on ${new Date().toLocaleString()} via Placement Management System SkillProof`, 15, 286);
    doc.save(`${(student.name || 'Student').replace(/[^a-z0-9]+/gi, '_')}_SkillProof_Passport.pdf`);
  };

  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-[#DCE3F5] bg-[#20245B] p-6 text-white">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 text-xs font-semibold text-blue-200">
              <ShieldCheck size={16} />
              <span>Digital Skill Passport</span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">{verifiedSkills.length} Verified</span>
            </div>
            <h3 className="text-2xl font-bold tracking-tight">{student.name || 'Student'}</h3>
            {passport?.headline && <p className="text-sm text-blue-100">{passport.headline}</p>}
            <p className="text-xs text-slate-300">
              {[
                student.college,
                student.course,
                student.graduationYear ? `Batch ${student.graduationYear}` : '',
                student.cgpa != null ? `CGPA ${student.cgpa}` : '',
                student.email,
              ]
                .filter(Boolean)
                .join(' · ')}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={downloadPdfReport}
              className="inline-flex items-center gap-2 rounded-lg bg-white px-4 py-2 text-xs font-bold text-[#20245B] hover:bg-blue-50 whitespace-nowrap shrink-0"
            >
              <Download size={14} /> Download SkillProof Report
            </button>
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className={isPublic ? 'lg:col-span-12 space-y-5' : 'lg:col-span-8 space-y-5'}>
          <div className="rounded-xl border border-[#DCE3F5] bg-white p-6">
            <div className="flex items-center justify-between border-b border-[#EDF0F7] pb-3">
              <div>
                <h4 className="text-base font-bold text-[#20245B]">Verified Skill Records</h4>
                <p className="text-xs text-[#66739A]">
                  Distinguishes Platform Standard Assessments, Company Assessments, and Practical Project Verifications.
                </p>
              </div>
              <span className="text-xs font-semibold text-[#3154B8] tabular-nums">
                {verifiedSkills.length} Verified
              </span>
            </div>

            {verifiedSkills.length === 0 ? (
              <div className="py-10 text-center text-xs text-[#66739A]">
                <AlertCircle className="mx-auto mb-2 h-7 w-7 text-slate-300" />
                No verified skills on this passport yet. Complete an assessment or submit project evidence for review.
              </div>
            ) : (
              <div className="divide-y divide-[#EDF0F7]">
                {verifiedSkills.map((skill) => (
                  <div key={String(skill._id)} className="py-4 flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-baseline gap-2">
                        <span className="text-sm font-bold text-[#20245B]">{skill.skillName}</span>
                        <span className="text-xs text-[#66739A]">
                          {skill.category} · {skill.proficiencyLevel}
                        </span>
                      </div>
                      <p className="text-xs text-[#46527F]">
                        {sourceLabel(skill.verificationSource)}
                        {skill.assessmentTitle ? ` · ${skill.assessmentTitle}` : ''}
                        {skill.companyName ? ` · ${skill.companyName}` : ''}
                      </p>
                      <p className="text-[11px] text-[#7380A2] tabular-nums">
                        {skill.verifiedAt ? `Verified ${new Date(skill.verifiedAt).toLocaleDateString()}` : ''}
                        {skill.expiresAt ? ` · Expires ${new Date(skill.expiresAt).toLocaleDateString()}` : ''}
                        {skill.certificateId ? ` · ID: ${skill.certificateId}` : ''}
                      </p>
                      {(skill.githubUrl || skill.demoUrl || skill.relatedProject) && (
                        <div className="flex flex-wrap items-center gap-3 pt-1 text-xs">
                          {skill.relatedProject && <span className="text-[#46527F]">Project: {skill.relatedProject}</span>}
                          {skill.githubUrl && (
                            <a href={skill.githubUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-semibold text-[#3154B8] hover:underline">
                              GitHub <ExternalLink size={12} />
                            </a>
                          )}
                          {skill.demoUrl && (
                            <a href={skill.demoUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-semibold text-[#3154B8] hover:underline">
                              Demo <ExternalLink size={12} />
                            </a>
                          )}
                        </div>
                      )}
                    </div>
                    <div className="shrink-0 text-left sm:text-right tabular-nums">
                      {skill.percentage != null && (
                        <p className="text-base font-bold text-emerald-700">{skill.percentage}%</p>
                      )}
                      {skill.score != null && (
                        <p className="text-[11px] text-[#66739A]">
                          {skill.score} / {skill.maxMarks} marks
                        </p>
                      )}
                      <p className="mt-0.5 text-[11px] font-semibold text-emerald-700">Verified</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {otherSkills.length > 0 && (
            <div className="rounded-xl border border-[#DCE3F5] bg-white p-6">
              <h4 className="text-sm font-bold text-[#20245B] border-b border-[#EDF0F7] pb-2.5">
                Skills Pending Verification or Improvement ({otherSkills.length})
              </h4>
              <div className="divide-y divide-[#EDF0F7]">
                {otherSkills.map((s) => (
                  <div key={String(s._id)} className="py-3 flex items-center justify-between gap-3">
                    <div>
                      <p className="text-xs font-bold text-[#20245B]">{s.skillName}</p>
                      <p className="text-[11px] text-[#66739A]">
                        {s.category} · {s.proficiencyLevel}
                        {s.relatedProject ? ` · Project: ${s.relatedProject}` : ''}
                      </p>
                    </div>
                    <span className="text-xs font-semibold text-amber-700 whitespace-nowrap">
                      {s.verificationStatus}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {!isPublic && (
          <div className="lg:col-span-4 space-y-5">
            <div className="rounded-xl border border-[#DCE3F5] bg-white p-5 space-y-4">
              <div className="flex items-center gap-2 border-b border-[#EDF0F7] pb-3">
                <Share2 size={16} className="text-[#3154B8]" />
                <h4 className="text-sm font-bold text-[#20245B]">Public Passport Link</h4>
              </div>

              {shareUrl ? (
                <div className="space-y-3">
                  <p className="text-xs text-[#46527F]">
                    Anyone with this token link can view only the fields you explicitly enabled below.
                  </p>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      readOnly
                      value={shareUrl}
                      className="w-full rounded-lg border border-[#DCE3F5] bg-[#F5F6FF] px-3 py-2 text-xs text-[#20245B]"
                    />
                    <button
                      type="button"
                      onClick={copyShareUrl}
                      className="rounded-lg border border-[#DCE3F5] px-3 py-2 text-xs font-semibold text-[#20245B] hover:bg-[#F5F6FF] whitespace-nowrap shrink-0"
                    >
                      {copied ? <Check size={14} /> : <Copy size={14} />}
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={onRevokeShare}
                    className="w-full rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                  >
                    Revoke Public Sharing Link
                  </button>
                </div>
              ) : (
                <div className="space-y-3">
                  <p className="text-xs text-[#66739A]">
                    Your SkillProof Passport is private. Generate a secure link to share verified credentials with external recruiters.
                  </p>
                  <button
                    type="button"
                    onClick={onEnableShare}
                    className="w-full rounded-lg bg-[#3154B8] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#263B91]"
                  >
                    Generate Public Share Link
                  </button>
                </div>
              )}

              <div className="border-t border-[#EDF0F7] pt-4 space-y-3">
                <div className="flex items-center gap-1.5 text-xs font-bold text-[#20245B]">
                  <Lock size={13} className="text-[#3154B8]" /> Public Visibility Controls
                </div>
                <label className="block text-xs text-[#46527F]">
                  Passport Headline
                  <input
                    type="text"
                    value={headline}
                    onChange={(e) => setHeadline(e.target.value)}
                    placeholder="e.g., Full-Stack & SQL Developer"
                    className="mt-1 w-full rounded-lg border border-[#DCE3F5] px-3 py-2 text-xs"
                  />
                </label>
                {[
                  ['showCourseAndCollege', 'Show college, course & batch'],
                  ['showCompanyNames', 'Show assessing company names'],
                  ['showScores', 'Show assessment percentages & scores'],
                  ['showEvidenceLinks', 'Show GitHub & project demo links'],
                  ['showCgpa', 'Show academic CGPA'],
                  ['showEmail', 'Show contact email'],
                  ['showSelfDeclared', 'Include unverified / pending skills'],
                ].map(([key, label]) => (
                  <label key={key} className="flex items-center gap-2 text-xs text-[#46527F] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(vis[key])}
                      onChange={(e) => setVis((prev) => ({ ...prev, [key]: e.target.checked }))}
                      className="rounded border-[#DCE3F5]"
                    />
                    <span>{label}</span>
                  </label>
                ))}
                <button
                  type="button"
                  disabled={savingVis}
                  onClick={handleSavePrivacy}
                  className="w-full rounded-lg border border-[#DCE3F5] bg-[#F5F6FF] px-3 py-2 text-xs font-bold text-[#20245B] hover:bg-[#E8EDFF] disabled:opacity-60"
                >
                  {savingVis ? 'Saving...' : 'Save Visibility Preferences'}
                </button>
              </div>
            </div>

            {logs.length > 0 && (
              <div className="rounded-xl border border-[#DCE3F5] bg-white p-5 space-y-3">
                <h4 className="text-xs font-bold uppercase tracking-wider text-[#66739A]">
                  Recent Verification Log
                </h4>
                <div className="space-y-2.5">
                  {logs.slice(0, 6).map((log, i) => (
                    <div key={String(log._id || i)} className="text-xs border-b border-[#F1F4FB] pb-2 last:border-b-0">
                      <p className="font-semibold text-[#20245B]">{log.skillName} · {log.action}</p>
                      <p className="text-[11px] text-[#7380A2] tabular-nums">
                        {log.status}{log.percentage != null ? ` · ${log.percentage}%` : ''} · {new Date(log.createdAt).toLocaleDateString()}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
