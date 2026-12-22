import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  LoaderCircle,
  Plus,
  Sparkles,
  Trash2,
  UserCheck,
  Wand2,
} from 'lucide-react';
import { CAREER_GOALS } from '../../utils/resumeSchema';

export const AiResumeWizard = ({
  initialProfile,
  user,
  busyGenerate = false,
  error = '',
  onGenerate,
  onSwitchToManual,
}) => {
  const [selectedGoal, setSelectedGoal] = useState('Software Developer');
  const [customGoal, setCustomGoal] = useState('');

  const [form, setForm] = useState({
    fullName: '',
    email: '',
    phone: '',
    location: 'Jalandhar, Punjab',
    linkedin: '',
    github: '',
    portfolio: '',
    course: '',
    institution: '',
    specialization: '',
    graduationYear: '',
    cgpa: '',
    summary: '',
    technicalSkills: '',
    softSkills: '',
    projects: [],
    internships: [],
    certifications: '',
    achievements: '',
    languages: 'English, Hindi, Punjabi',
  });

  useEffect(() => {
    const prof = initialProfile || {};
    const usr = user || {};
    const skillsList = Array.from(
      new Set([
        ...(Array.isArray(prof.technicalSkills) ? prof.technicalSkills : prof.skills || []),
        ...(Array.isArray(prof.programmingLanguages) ? prof.programmingLanguages : []),
      ])
    );
    const certLines = Array.isArray(prof.certifications)
      ? prof.certifications
          .map((c) => (typeof c === 'string' ? c : [c.name || c.title, c.issuer, c.year].filter(Boolean).join(' — ')))
          .filter(Boolean)
          .join('\n')
      : '';
    const achLines = Array.isArray(prof.achievements)
      ? prof.achievements
          .map((a) => (typeof a === 'string' ? a : [a.title, a.description].filter(Boolean).join(' — ')))
          .filter(Boolean)
          .join('\n')
      : '';

    setForm({
      fullName: prof.fullName || usr.name || '',
      email: usr.email || prof.email || '',
      phone: prof.phone || usr.phone || '',
      location: [prof.city, prof.state].filter(Boolean).join(', ') || 'Jalandhar, Punjab',
      linkedin: prof.linkedinUrl || prof.linkedin || '',
      github: prof.githubUrl || prof.github || '',
      portfolio: prof.portfolioUrl || '',
      course: prof.course || '',
      institution: prof.collegeName || '',
      specialization: prof.specialization || '',
      graduationYear: prof.graduationYear ? String(prof.graduationYear) : '',
      cgpa: prof.currentCGPA ?? prof.cgpa ?? prof.graduationPercentage ?? '',
      summary: prof.professionalSummary || prof.bio || '',
      technicalSkills: skillsList.join(', '),
      softSkills: Array.isArray(prof.softSkills) ? prof.softSkills.join(', ') : '',
      projects: Array.isArray(prof.projects)
        ? prof.projects.map((p, idx) => ({
            id: `wiz_proj_${idx + 1}`,
            title: p.title || '',
            description: p.description || '',
            technologies: Array.isArray(p.techStack || p.technologies)
              ? (p.techStack || p.technologies).join(', ')
              : String(p.technologies || ''),
            contribution: p.contribution || '',
            link: p.link || p.githubUrl || '',
          }))
        : [],
      internships: Array.isArray(prof.internships)
        ? prof.internships.map((exp, idx) => ({
            id: `wiz_exp_${idx + 1}`,
            organization: exp.organization || exp.company || '',
            role: exp.role || exp.title || '',
            duration: exp.duration || '',
            responsibilities: exp.responsibilities || exp.description || '',
            achievements: exp.achievements || '',
          }))
        : [],
      certifications: certLines,
      achievements: achLines,
      languages: Array.isArray(prof.languages) && prof.languages.length
        ? prof.languages.map((l) => (typeof l === 'string' ? l : l.name)).filter(Boolean).join(', ')
        : 'English, Hindi, Punjabi',
    });
  }, [initialProfile, user]);

  const effectiveTargetRole = selectedGoal === 'Other' ? customGoal.trim() : selectedGoal;

  const missingPrompts = useMemo(() => {
    const prompts = [];
    if (!form.fullName.trim()) prompts.push('Full Name is missing.');
    if (!form.course.trim()) prompts.push('Course / Degree is missing.');
    if (!form.technicalSkills.trim()) prompts.push('Technical Skills are empty — add skills you actually know.');
    if (form.projects.length === 0) prompts.push('No Projects added yet — adding 1–2 academic projects improves placement impact.');
    if (!form.summary.trim()) prompts.push('No existing summary — Gemini will draft a crisp objective aligned with your career goal.');
    return prompts;
  }, [form]);

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!effectiveTargetRole) return;

    const payloadProfile = {
      personalInfo: {
        fullName: form.fullName,
        email: form.email,
        phone: form.phone,
        location: form.location,
        linkedin: form.linkedin,
        github: form.github,
        portfolio: form.portfolio,
        professionalTitle: effectiveTargetRole,
      },
      summary: form.summary,
      education: [
        {
          course: form.course,
          institution: form.institution,
          specialization: form.specialization,
          endYear: form.graduationYear,
          cgpa: String(form.cgpa || ''),
        },
      ],
      technicalSkills: form.technicalSkills
        .split(/[,;\n]+/)
        .map((s) => s.trim())
        .filter(Boolean),
      softSkills: form.softSkills
        .split(/[,;\n]+/)
        .map((s) => s.trim())
        .filter(Boolean),
      projects: form.projects,
      internships: form.internships,
      certifications: form.certifications,
      achievements: form.achievements,
      languages: form.languages
        .split(/[,;\n]+/)
        .map((s) => s.trim())
        .filter(Boolean)
        .map((name) => ({ name, proficiency: 'Fluent' })),
    };

    onGenerate?.({ profileData: payloadProfile, targetRole: effectiveTargetRole });
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      {/* Step 1: Career Goal */}
      <section className="rounded-2xl border border-[#DCE3F5] bg-white p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EDF0F7] pb-3">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-[#3154B8]">
              Option 2 · AI-Powered Resume Creation
            </p>
            <h3 className="mt-1 text-lg font-extrabold text-[#20245B]">
              Step 1: Choose Your Target Career Goal
            </h3>
            <p className="text-xs text-[#66739A]">
              Gemini will tailor your professional summary, section structure, and role alignment from your verified profile.
            </p>
          </div>
          <button
            type="button"
            onClick={onSwitchToManual}
            className="rounded-xl border border-[#DCE3F5] bg-[#F8FAFF] px-3.5 py-2 text-xs font-semibold text-[#20245B] hover:bg-[#EEF0FF]"
          >
            Switch to Manual Builder
          </button>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          <label className="text-xs font-bold text-[#20245B]">
            Target Career Goal / Job Role *
            <select
              value={selectedGoal}
              onChange={(e) => setSelectedGoal(e.target.value)}
              className="mt-1.5 w-full rounded-xl border border-[#DCE3F5] bg-white px-3.5 py-2.5 text-sm font-medium text-[#20245B] outline-none focus:border-[#3154B8]"
            >
              {CAREER_GOALS.map((goal) => (
                <option key={goal} value={goal}>
                  {goal}
                </option>
              ))}
            </select>
          </label>

          {selectedGoal === 'Other' && (
            <label className="text-xs font-bold text-[#20245B]">
              Write Your Target Role *
              <input
                required
                value={customGoal}
                onChange={(e) => setCustomGoal(e.target.value)}
                placeholder="e.g. Cloud Support Engineer, QA Analyst, UI/UX Designer"
                className="mt-1.5 w-full rounded-xl border border-[#DCE3F5] bg-white px-3.5 py-2.5 text-sm text-[#20245B] outline-none focus:border-[#3154B8]"
              />
            </label>
          )}
        </div>
      </section>

      {/* Step 2: Review & Edit Student Profile Details */}
      <section className="rounded-2xl border border-[#DCE3F5] bg-white p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EDF0F7] pb-3">
          <div className="flex items-center gap-2">
            <UserCheck size={18} className="text-[#3154B8]" />
            <div>
              <h3 className="text-base font-bold text-[#20245B]">
                Step 2: Review &amp; Edit Your Student Profile Details
              </h3>
              <p className="text-xs text-[#66739A]">
                Automatically loaded from your KMV student profile. Fill any gaps below — Gemini never invents missing details.
              </p>
            </div>
          </div>
        </div>

        {missingPrompts.length > 0 && (
          <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3.5 text-xs text-amber-900">
            <p className="font-bold">Profile Completeness Check:</p>
            <ul className="mt-1 list-disc space-y-0.5 pl-4">
              {missingPrompts.map((msg, i) => (
                <li key={i}>{msg}</li>
              ))}
            </ul>
          </div>
        )}

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <label className="text-xs font-semibold text-[#252B63]">
            Full Name *
            <input
              required
              value={form.fullName}
              onChange={(e) => setForm({ ...form, fullName: e.target.value })}
              className="mt-1 w-full rounded-lg border border-[#DCE3F5] px-3 py-2 text-sm outline-none focus:border-[#3154B8]"
            />
          </label>
          <label className="text-xs font-semibold text-[#252B63]">
            Email *
            <input
              required
              type="email"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              className="mt-1 w-full rounded-lg border border-[#DCE3F5] px-3 py-2 text-sm outline-none focus:border-[#3154B8]"
            />
          </label>
          <label className="text-xs font-semibold text-[#252B63]">
            Phone
            <input
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              className="mt-1 w-full rounded-lg border border-[#DCE3F5] px-3 py-2 text-sm outline-none focus:border-[#3154B8]"
            />
          </label>
          <label className="text-xs font-semibold text-[#252B63]">
            Course / Degree
            <input
              value={form.course}
              onChange={(e) => setForm({ ...form, course: e.target.value })}
              placeholder="e.g. BCA / MCA / B.Sc IT"
              className="mt-1 w-full rounded-lg border border-[#DCE3F5] px-3 py-2 text-sm outline-none focus:border-[#3154B8]"
            />
          </label>
          <label className="text-xs font-semibold text-[#252B63]">
            Specialization
            <input
              value={form.specialization}
              onChange={(e) => setForm({ ...form, specialization: e.target.value })}
              className="mt-1 w-full rounded-lg border border-[#DCE3F5] px-3 py-2 text-sm outline-none focus:border-[#3154B8]"
            />
          </label>
          <div className="grid grid-cols-2 gap-2">
            <label className="text-xs font-semibold text-[#252B63]">
              CGPA / %
              <input
                value={form.cgpa}
                onChange={(e) => setForm({ ...form, cgpa: e.target.value })}
                className="mt-1 w-full rounded-lg border border-[#DCE3F5] px-3 py-2 text-sm outline-none focus:border-[#3154B8]"
              />
            </label>
            <label className="text-xs font-semibold text-[#252B63]">
              Grad Year
              <input
                value={form.graduationYear}
                onChange={(e) => setForm({ ...form, graduationYear: e.target.value })}
                className="mt-1 w-full rounded-lg border border-[#DCE3F5] px-3 py-2 text-sm outline-none focus:border-[#3154B8]"
              />
            </label>
          </div>
          <label className="text-xs font-semibold text-[#252B63]">
            LinkedIn URL
            <input
              value={form.linkedin}
              onChange={(e) => setForm({ ...form, linkedin: e.target.value })}
              className="mt-1 w-full rounded-lg border border-[#DCE3F5] px-3 py-2 text-sm outline-none focus:border-[#3154B8]"
            />
          </label>
          <label className="text-xs font-semibold text-[#252B63]">
            GitHub URL
            <input
              value={form.github}
              onChange={(e) => setForm({ ...form, github: e.target.value })}
              className="mt-1 w-full rounded-lg border border-[#DCE3F5] px-3 py-2 text-sm outline-none focus:border-[#3154B8]"
            />
          </label>
          <label className="text-xs font-semibold text-[#252B63]">
            Location
            <input
              value={form.location}
              onChange={(e) => setForm({ ...form, location: e.target.value })}
              className="mt-1 w-full rounded-lg border border-[#DCE3F5] px-3 py-2 text-sm outline-none focus:border-[#3154B8]"
            />
          </label>
        </div>

        <div className="grid gap-3 md:grid-cols-2">
          <label className="text-xs font-semibold text-[#252B63]">
            Technical Skills (comma-separated)
            <textarea
              rows={2}
              value={form.technicalSkills}
              onChange={(e) => setForm({ ...form, technicalSkills: e.target.value })}
              placeholder="e.g. React, JavaScript, Python, SQL, Git"
              className="mt-1 w-full rounded-lg border border-[#DCE3F5] px-3 py-2 text-sm outline-none focus:border-[#3154B8]"
            />
          </label>
          <label className="text-xs font-semibold text-[#252B63]">
            Soft Skills (comma-separated)
            <textarea
              rows={2}
              value={form.softSkills}
              onChange={(e) => setForm({ ...form, softSkills: e.target.value })}
              placeholder="e.g. Teamwork, Communication, Problem Solving"
              className="mt-1 w-full rounded-lg border border-[#DCE3F5] px-3 py-2 text-sm outline-none focus:border-[#3154B8]"
            />
          </label>
        </div>

        {/* Projects quick list */}
        <div className="space-y-2.5 rounded-xl border border-[#DCE3F5] bg-[#FBFCFF] p-4">
          <div className="flex items-center justify-between">
            <p className="text-xs font-bold text-[#20245B]">Projects ({form.projects.length})</p>
            <button
              type="button"
              onClick={() =>
                setForm((prev) => ({
                  ...prev,
                  projects: [
                    ...prev.projects,
                    { id: `wiz_proj_${Date.now()}`, title: '', description: '', technologies: '', contribution: '', link: '' },
                  ],
                }))
              }
              className="inline-flex items-center gap-1 rounded-lg bg-[#20245B] px-2.5 py-1 text-xs font-semibold text-white"
            >
              <Plus size={12} /> Add Project
            </button>
          </div>
          {form.projects.map((proj, idx) => (
            <div key={proj.id || idx} className="grid gap-2 rounded-lg border border-[#DCE3F5] bg-white p-3 sm:grid-cols-[1fr_1fr_auto]">
              <input
                value={proj.title}
                onChange={(e) => {
                  const next = [...form.projects];
                  next[idx] = { ...next[idx], title: e.target.value };
                  setForm({ ...form, projects: next });
                }}
                placeholder="Project Title"
                className="rounded-lg border border-[#DCE3F5] px-2.5 py-1.5 text-xs outline-none focus:border-[#3154B8]"
              />
              <input
                value={proj.technologies}
                onChange={(e) => {
                  const next = [...form.projects];
                  next[idx] = { ...next[idx], technologies: e.target.value };
                  setForm({ ...form, projects: next });
                }}
                placeholder="Technologies (e.g. React, Node.js)"
                className="rounded-lg border border-[#DCE3F5] px-2.5 py-1.5 text-xs outline-none focus:border-[#3154B8]"
              />
              <button
                type="button"
                onClick={() =>
                  setForm((prev) => ({
                    ...prev,
                    projects: prev.projects.filter((_, i) => i !== idx),
                  }))
                }
                className="rounded-lg p-1.5 text-rose-600 hover:bg-rose-50"
              >
                <Trash2 size={13} />
              </button>
              <textarea
                rows={2}
                value={proj.description}
                onChange={(e) => {
                  const next = [...form.projects];
                  next[idx] = { ...next[idx], description: e.target.value };
                  setForm({ ...form, projects: next });
                }}
                placeholder="What it does & your contribution..."
                className="sm:col-span-3 rounded-lg border border-[#DCE3F5] px-2.5 py-1.5 text-xs outline-none focus:border-[#3154B8]"
              />
            </div>
          ))}
        </div>

        {/* Internships quick list */}
        <div className="space-y-2.5 rounded-xl border border-[#DCE3F5] bg-[#FBFCFF] p-4">
          <div className="flex items-center justify-between">
            <p className="text-xs font-bold text-[#20245B]">Internships / Experience ({form.internships.length})</p>
            <button
              type="button"
              onClick={() =>
                setForm((prev) => ({
                  ...prev,
                  internships: [
                    ...prev.internships,
                    { id: `wiz_exp_${Date.now()}`, organization: '', role: '', duration: '', responsibilities: '', achievements: '' },
                  ],
                }))
              }
              className="inline-flex items-center gap-1 rounded-lg bg-[#20245B] px-2.5 py-1 text-xs font-semibold text-white"
            >
              <Plus size={12} /> Add Experience
            </button>
          </div>
          {form.internships.map((exp, idx) => (
            <div key={exp.id || idx} className="grid gap-2 rounded-lg border border-[#DCE3F5] bg-white p-3 sm:grid-cols-[1fr_1fr_1fr_auto]">
              <input
                value={exp.role}
                onChange={(e) => {
                  const next = [...form.internships];
                  next[idx] = { ...next[idx], role: e.target.value };
                  setForm({ ...form, internships: next });
                }}
                placeholder="Job Role"
                className="rounded-lg border border-[#DCE3F5] px-2.5 py-1.5 text-xs outline-none focus:border-[#3154B8]"
              />
              <input
                value={exp.organization}
                onChange={(e) => {
                  const next = [...form.internships];
                  next[idx] = { ...next[idx], organization: e.target.value };
                  setForm({ ...form, internships: next });
                }}
                placeholder="Organization"
                className="rounded-lg border border-[#DCE3F5] px-2.5 py-1.5 text-xs outline-none focus:border-[#3154B8]"
              />
              <input
                value={exp.duration}
                onChange={(e) => {
                  const next = [...form.internships];
                  next[idx] = { ...next[idx], duration: e.target.value };
                  setForm({ ...form, internships: next });
                }}
                placeholder="Duration"
                className="rounded-lg border border-[#DCE3F5] px-2.5 py-1.5 text-xs outline-none focus:border-[#3154B8]"
              />
              <button
                type="button"
                onClick={() =>
                  setForm((prev) => ({
                    ...prev,
                    internships: prev.internships.filter((_, i) => i !== idx),
                  }))
                }
                className="rounded-lg p-1.5 text-rose-600 hover:bg-rose-50"
              >
                <Trash2 size={13} />
              </button>
              <textarea
                rows={2}
                value={exp.responsibilities}
                onChange={(e) => {
                  const next = [...form.internships];
                  next[idx] = { ...next[idx], responsibilities: e.target.value };
                  setForm({ ...form, internships: next });
                }}
                placeholder="Responsibilities & actual outcomes..."
                className="sm:col-span-4 rounded-lg border border-[#DCE3F5] px-2.5 py-1.5 text-xs outline-none focus:border-[#3154B8]"
              />
            </div>
          ))}
        </div>

        <div className="grid gap-3 md:grid-cols-2">
          <label className="text-xs font-semibold text-[#252B63]">
            Certifications (one per line)
            <textarea
              rows={2}
              value={form.certifications}
              onChange={(e) => setForm({ ...form, certifications: e.target.value })}
              placeholder="AWS Cloud Practitioner — Amazon — 2025"
              className="mt-1 w-full rounded-lg border border-[#DCE3F5] px-3 py-2 text-sm outline-none focus:border-[#3154B8]"
            />
          </label>
          <label className="text-xs font-semibold text-[#252B63]">
            Achievements (one per line)
            <textarea
              rows={2}
              value={form.achievements}
              onChange={(e) => setForm({ ...form, achievements: e.target.value })}
              placeholder="Winner, KMV Internal Hackathon 2025"
              className="mt-1 w-full rounded-lg border border-[#DCE3F5] px-3 py-2 text-sm outline-none focus:border-[#3154B8]"
            />
          </label>
        </div>

        {error && (
          <div className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-900">
            <AlertCircle size={16} className="mt-0.5 shrink-0 text-rose-600" />
            <div>
              <p className="font-bold">AI Generation Failed</p>
              <p className="mt-0.5">{error}</p>
            </div>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#EDF0F7] pt-4">
          <div className="flex items-center gap-2 text-xs text-[#66739A]">
            <CheckCircle2 size={15} className="text-emerald-600" />
            <span>After generation, every section opens in the full Studio Editor for customization, templates, and PDF export.</span>
          </div>
          <button
            type="submit"
            disabled={busyGenerate || !effectiveTargetRole}
            className="inline-flex items-center gap-2 rounded-xl bg-[#3154B8] px-5 py-3 text-sm font-bold text-white hover:bg-[#264498] disabled:opacity-50"
          >
            {busyGenerate ? <LoaderCircle size={16} className="animate-spin" /> : <Wand2 size={16} />}
            {busyGenerate ? 'Generating Resume with Gemini…' : 'Generate Complete Resume with AI'}
          </button>
        </div>
      </section>
    </form>
  );
};
