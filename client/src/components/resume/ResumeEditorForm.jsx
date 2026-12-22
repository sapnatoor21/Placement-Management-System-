import React, { useState } from 'react';
import {
  Plus,
  Trash2,
  ArrowUp,
  ArrowDown,
  Sparkles,
  LoaderCircle,
  GripVertical,
  Copy,
  Eye,
  EyeOff,
} from 'lucide-react';
import { RESUME_SECTIONS } from '../../utils/resumeSchema';

export const ResumeEditorForm = ({
  data,
  onChange,
  activeSection,
  onSelectSection,
  highlightedFieldPath = '',
  onRegenerateSection,
  regeneratingSection = '',
  onPolishBullet,
  polishingPath = '',
  hideSectionStrip = false,
  sectionIndex = 0,
  totalSections = 12,
  onPrevSection,
  onNextSection,
}) => {
  const [skillInput, setSkillInput] = useState({ technicalSkills: '', softSkills: '' });
  const [draggedKey, setDraggedKey] = useState('');

  const updatePersonal = (key, value) => {
    onChange({
      ...data,
      personalInfo: { ...(data.personalInfo || {}), [key]: value },
    });
  };

  const updateArrayItem = (sectionKey, index, field, value) => {
    const arr = Array.isArray(data[sectionKey]) ? [...data[sectionKey]] : [];
    arr[index] = { ...(arr[index] || {}), [field]: value };
    onChange({ ...data, [sectionKey]: arr });
  };

  const addArrayItem = (sectionKey, templateObj) => {
    const arr = Array.isArray(data[sectionKey]) ? [...data[sectionKey]] : [];
    arr.push({ ...templateObj, id: `${sectionKey}_${Date.now()}` });
    onChange({ ...data, [sectionKey]: arr });
  };

  const removeArrayItem = (sectionKey, index) => {
    const arr = Array.isArray(data[sectionKey]) ? [...data[sectionKey]] : [];
    arr.splice(index, 1);
    onChange({ ...data, [sectionKey]: arr });
  };

  const moveArrayItem = (sectionKey, index, direction) => {
    const arr = Array.isArray(data[sectionKey]) ? [...data[sectionKey]] : [];
    const target = index + direction;
    if (target < 0 || target >= arr.length) return;
    [arr[index], arr[target]] = [arr[target], arr[index]];
    onChange({ ...data, [sectionKey]: arr });
  };

  const duplicateArrayItem = (sectionKey, index) => {
    const arr = Array.isArray(data[sectionKey]) ? [...data[sectionKey]] : [];
    if (!arr[index]) return;
    const clone = { ...arr[index], id: `${sectionKey}_${Date.now()}` };
    arr.splice(index + 1, 0, clone);
    onChange({ ...data, [sectionKey]: arr });
  };

  const toggleHiddenSection = (key) => {
    const hidden = new Set(Array.isArray(data.hiddenSections) ? data.hiddenSections : []);
    if (hidden.has(key)) hidden.delete(key);
    else hidden.add(key);
    onChange({ ...data, hiddenSections: [...hidden] });
  };

  const addSkillChip = (sectionKey) => {
    const val = (skillInput[sectionKey] || '').trim();
    if (!val) return;
    const parts = val.split(',').map((s) => s.trim()).filter(Boolean);
    const existing = Array.isArray(data[sectionKey]) ? data[sectionKey] : [];
    onChange({ ...data, [sectionKey]: [...new Set([...existing, ...parts])] });
    setSkillInput((prev) => ({ ...prev, [sectionKey]: '' }));
  };

  const removeSkillChip = (sectionKey, idx) => {
    const arr = [...(data[sectionKey] || [])];
    arr.splice(idx, 1);
    onChange({ ...data, [sectionKey]: arr });
  };

  const moveSectionOrder = (key, direction) => {
    const order = [...(data.sectionOrder || [])];
    const idx = order.indexOf(key);
    if (idx === -1) return;
    const nextIdx = idx + direction;
    if (nextIdx < 0 || nextIdx >= order.length) return;
    [order[idx], order[nextIdx]] = [order[nextIdx], order[idx]];
    onChange({ ...data, sectionOrder: order });
  };

  const dropSectionOrder = (fromKey, toKey) => {
    if (!fromKey || fromKey === toKey) return;
    const order = [...(data.sectionOrder || [])].filter((x) => x !== fromKey);
    const targetIdx = order.indexOf(toKey);
    order.splice(targetIdx === -1 ? order.length : targetIdx, 0, fromKey);
    onChange({ ...data, sectionOrder: order });
  };

  const isFieldHighlighted = (path) =>
    highlightedFieldPath && highlightedFieldPath.toLowerCase() === path.toLowerCase();

  const inputClass = (path = '') =>
    `mt-1 w-full rounded-lg border px-3 py-2 text-sm text-[#20245B] outline-none focus:border-[#3154B8] ${
      isFieldHighlighted(path) ? 'border-rose-500 ring-2 ring-rose-300 bg-rose-50/40' : 'border-[#DCE3F5] bg-white'
    }`;

  const renderAiButton = (sectionKey) =>
    onRegenerateSection ? (
      <button
        type="button"
        disabled={regeneratingSection === sectionKey}
        onClick={() => onRegenerateSection(sectionKey)}
        className="inline-flex items-center gap-1.5 rounded-lg border border-[#DCE3F5] bg-[#F5F6FF] px-3 py-1.5 text-xs font-semibold text-[#3154B8] hover:bg-[#EEF0FF] disabled:opacity-50"
      >
        {regeneratingSection === sectionKey ? (
          <LoaderCircle size={13} className="animate-spin" />
        ) : (
          <Sparkles size={13} />
        )}
        Improve with AI
      </button>
    ) : null;

  const renderPolishBulletButton = (sectionKey, idx, field, value, label, context) =>
    onPolishBullet ? (
      <button
        type="button"
        disabled={polishingPath === `${sectionKey}.${idx}.${field}` || !String(value || '').trim()}
        onClick={() => onPolishBullet(sectionKey, idx, field, value, label, context)}
        className="inline-flex items-center gap-1 rounded-md border border-[#DCE3F5] bg-[#F5F6FF] px-2 py-0.5 text-[11px] font-semibold text-[#3154B8] hover:bg-[#EEF0FF] disabled:opacity-40"
      >
        {polishingPath === `${sectionKey}.${idx}.${field}` ? (
          <LoaderCircle size={11} className="animate-spin" />
        ) : (
          <Sparkles size={11} />
        )}
        Polish Bullet with AI
      </button>
    ) : null;

  const p = data.personalInfo || {};

  return (
    <div className="space-y-4">
      {/* Step / Section Selector Strip */}
      {!hideSectionStrip && (
        <div className="rounded-xl border border-[#DCE3F5] bg-white p-3">
          <div className="mb-2 flex items-center justify-between">
            <p className="text-xs font-bold text-[#20245B]">Resume Sections (12 Complete Steps)</p>
            <span className="text-[11px] text-[#66739A]">Click any section to edit</span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {RESUME_SECTIONS.map((sec, idx) => {
              const active = activeSection === sec.key;
              return (
                <button
                  key={sec.key}
                  type="button"
                  onClick={() => onSelectSection(sec.key)}
                  className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-[#20245B] text-white'
                      : 'border border-[#DCE3F5] bg-[#F8FAFF] text-[#20245B] hover:bg-[#EEF0FF]'
                  }`}
                >
                  {idx + 1}. {sec.label}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Section Editor Surface */}
      <div className="rounded-2xl border border-[#DCE3F5] bg-white p-5">
        {activeSection === 'personalInfo' && (
          <div className="space-y-4">
            <div className="border-b border-[#EDF0F7] pb-3">
              <h3 className="text-base font-bold text-[#20245B]">1. Personal Information</h3>
              <p className="text-xs text-[#66739A]">Contact header and professional headline displayed at the top of your resume.</p>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="text-xs font-semibold text-[#252B63]">
                Full Name *
                <input value={p.fullName || ''} onChange={(e) => updatePersonal('fullName', e.target.value)} className={inputClass('personalInfo.fullName')} placeholder="e.g. Simran Kaur" />
              </label>
              <label className="text-xs font-semibold text-[#252B63]">
                Professional Title
                <input value={p.professionalTitle || ''} onChange={(e) => updatePersonal('professionalTitle', e.target.value)} className={inputClass('personalInfo.professionalTitle')} placeholder="e.g. Full Stack Developer / Data Analyst" />
              </label>
              <label className="text-xs font-semibold text-[#252B63]">
                Email Address *
                <input type="email" value={p.email || ''} onChange={(e) => updatePersonal('email', e.target.value)} className={inputClass('personalInfo.email')} placeholder="student@university.edu" />
              </label>
              <label className="text-xs font-semibold text-[#252B63]">
                Phone Number *
                <input value={p.phone || ''} onChange={(e) => updatePersonal('phone', e.target.value)} className={inputClass('personalInfo.phone')} placeholder="+91 98765 43210" />
              </label>
              <label className="text-xs font-semibold text-[#252B63]">
                Location
                <input value={p.location || ''} onChange={(e) => updatePersonal('location', e.target.value)} className={inputClass('personalInfo.location')} placeholder="Jalandhar, Punjab" />
              </label>
              <label className="text-xs font-semibold text-[#252B63]">
                LinkedIn Profile URL
                <input value={p.linkedin || ''} onChange={(e) => updatePersonal('linkedin', e.target.value)} className={inputClass('personalInfo.linkedin')} placeholder="https://linkedin.com/in/username" />
              </label>
              <label className="text-xs font-semibold text-[#252B63]">
                GitHub Profile URL
                <input value={p.github || ''} onChange={(e) => updatePersonal('github', e.target.value)} className={inputClass('personalInfo.github')} placeholder="https://github.com/username" />
              </label>
              <label className="text-xs font-semibold text-[#252B63]">
                Portfolio Website
                <input value={p.portfolio || ''} onChange={(e) => updatePersonal('portfolio', e.target.value)} className={inputClass('personalInfo.portfolio')} placeholder="https://yourportfolio.dev" />
              </label>
            </div>
          </div>
        )}

        {activeSection === 'objective' && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EDF0F7] pb-3">
              <div>
                <h3 className="text-base font-bold text-[#20245B]">Career Objective</h3>
                <p className="text-xs text-[#66739A]">Optional 1–2 line career goal tailored to campus placement freshers.</p>
              </div>
              {renderAiButton('objective')}
            </div>
            <textarea
              rows={4}
              value={data.objective || ''}
              onChange={(e) => onChange({ ...data, objective: e.target.value })}
              placeholder="Seeking an entry-level Software Developer role where I can apply my full-stack projects and problem-solving skills..."
              className={inputClass('objective')}
            />
          </div>
        )}

        {activeSection === 'summary' && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EDF0F7] pb-3">
              <div>
                <h3 className="text-base font-bold text-[#20245B]">Professional Summary</h3>
                <p className="text-xs text-[#66739A]">2–4 crisp sentences summarizing your degree, core skills, and career focus.</p>
              </div>
              {renderAiButton('summary')}
            </div>
            <textarea
              rows={5}
              value={data.summary || ''}
              onChange={(e) => onChange({ ...data, summary: e.target.value })}
              placeholder="Write a concise summary of your academic background, technical strengths, and target placement role..."
              className={inputClass('summary')}
            />
          </div>
        )}

        {activeSection === 'education' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EDF0F7] pb-3">
              <div>
                <h3 className="text-base font-bold text-[#20245B]">3. Education</h3>
                <p className="text-xs text-[#66739A]">Add degrees, college/school, specialization, years, and CGPA or percentage.</p>
              </div>
              <button
                type="button"
                onClick={() => addArrayItem('education', { course: '', institution: '', specialization: '', startYear: '', endYear: '', cgpa: '', relevantCoursework: '', description: '' })}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#20245B] px-3 py-1.5 text-xs font-semibold text-white"
              >
                <Plus size={14} /> Add Education
              </button>
            </div>
            {(data.education || []).map((edu, idx) => (
              <div key={edu.id || idx} className="rounded-xl border border-[#DCE3F5] bg-[#FBFCFF] p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[#3154B8]">Entry #{idx + 1}</span>
                  <div className="flex items-center gap-1">
                    <button type="button" title="Duplicate entry" onClick={() => duplicateArrayItem('education', idx)} className="rounded p-1 text-slate-500 hover:bg-slate-200"><Copy size={13} /></button>
                    <button type="button" onClick={() => moveArrayItem('education', idx, -1)} disabled={idx === 0} className="rounded p-1 text-slate-500 hover:bg-slate-200 disabled:opacity-30"><ArrowUp size={13} /></button>
                    <button type="button" onClick={() => moveArrayItem('education', idx, 1)} disabled={idx === data.education.length - 1} className="rounded p-1 text-slate-500 hover:bg-slate-200 disabled:opacity-30"><ArrowDown size={13} /></button>
                    <button type="button" onClick={() => removeArrayItem('education', idx)} className="rounded p-1 text-rose-600 hover:bg-rose-50"><Trash2 size={13} /></button>
                  </div>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="text-xs font-semibold text-[#252B63]">Course / Degree<input value={edu.course || ''} onChange={(e) => updateArrayItem('education', idx, 'course', e.target.value)} className={inputClass(`education.${idx}.course`)} placeholder="e.g. BCA / MCA / B.Sc IT" /></label>
                  <label className="text-xs font-semibold text-[#252B63]">Institution<input value={edu.institution || ''} onChange={(e) => updateArrayItem('education', idx, 'institution', e.target.value)} className={inputClass(`education.${idx}.institution`)} placeholder="Kanya Maha Vidyalaya, Jalandhar" /></label>
                  <label className="text-xs font-semibold text-[#252B63]">Specialization<input value={edu.specialization || ''} onChange={(e) => updateArrayItem('education', idx, 'specialization', e.target.value)} className={inputClass(`education.${idx}.specialization`)} placeholder="e.g. Computer Applications" /></label>
                  <label className="text-xs font-semibold text-[#252B63]">CGPA / Percentage<input value={edu.cgpa || ''} onChange={(e) => updateArrayItem('education', idx, 'cgpa', e.target.value)} className={inputClass(`education.${idx}.cgpa`)} placeholder="e.g. 8.4 CGPA or 84%" /></label>
                  <label className="text-xs font-semibold text-[#252B63]">Start Year<input value={edu.startYear || ''} onChange={(e) => updateArrayItem('education', idx, 'startYear', e.target.value)} className={inputClass(`education.${idx}.startYear`)} placeholder="e.g. 2023" /></label>
                  <label className="text-xs font-semibold text-[#252B63]">End / Graduation Year<input value={edu.endYear || ''} onChange={(e) => updateArrayItem('education', idx, 'endYear', e.target.value)} className={inputClass(`education.${idx}.endYear`)} placeholder="e.g. 2026" /></label>
                  <label className="text-xs font-semibold text-[#252B63] sm:col-span-2">Relevant Coursework<input value={edu.relevantCoursework || ''} onChange={(e) => updateArrayItem('education', idx, 'relevantCoursework', e.target.value)} className={inputClass(`education.${idx}.relevantCoursework`)} placeholder="e.g. Data Structures, DBMS, Web Development, Software Engineering" /></label>
                  <label className="text-xs font-semibold text-[#252B63] sm:col-span-2">Academic Highlights / Description<input value={edu.description || ''} onChange={(e) => updateArrayItem('education', idx, 'description', e.target.value)} className={inputClass(`education.${idx}.description`)} placeholder="Optional merit rank, honours, or academic notes" /></label>
                </div>
              </div>
            ))}
          </div>
        )}

        {(activeSection === 'technicalSkills' || activeSection === 'softSkills') && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EDF0F7] pb-3">
              <div>
                <h3 className="text-base font-bold text-[#20245B]">
                  {activeSection === 'technicalSkills' ? '4. Technical Skills' : '5. Soft Skills'}
                </h3>
                <p className="text-xs text-[#66739A]">Add skills individually or comma-separated (only genuine skills you possess).</p>
              </div>
              {renderAiButton(activeSection)}
            </div>
            <div className="flex gap-2">
              <input
                value={skillInput[activeSection] || ''}
                onChange={(e) => setSkillInput((prev) => ({ ...prev, [activeSection]: e.target.value }))}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    addSkillChip(activeSection);
                  }
                }}
                placeholder={activeSection === 'technicalSkills' ? 'e.g. React, Node.js, SQL, Python' : 'e.g. Team Collaboration, Technical Communication'}
                className="flex-1 rounded-lg border border-[#DCE3F5] px-3 py-2 text-sm outline-none focus:border-[#3154B8]"
              />
              <button
                type="button"
                onClick={() => addSkillChip(activeSection)}
                className="inline-flex items-center gap-1 rounded-lg bg-[#20245B] px-4 py-2 text-xs font-semibold text-white"
              >
                <Plus size={14} /> Add
              </button>
            </div>
            <div className="flex flex-wrap gap-2">
              {(data[activeSection] || []).length === 0 ? (
                <p className="text-xs text-[#66739A]">No skills added yet.</p>
              ) : (
                (data[activeSection] || []).map((skill, idx) => (
                  <span key={`${skill}-${idx}`} className="inline-flex items-center gap-1.5 rounded-lg border border-[#DCE3F5] bg-[#F5F6FF] px-2.5 py-1 text-xs font-medium text-[#20245B]">
                    {skill}
                    <button type="button" onClick={() => removeSkillChip(activeSection, idx)} className="text-slate-400 hover:text-rose-600" aria-label={`Remove ${skill}`}>
                      ×
                    </button>
                  </span>
                ))
              )}
            </div>
          </div>
        )}

        {activeSection === 'projects' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EDF0F7] pb-3">
              <div>
                <h3 className="text-base font-bold text-[#20245B]">6. Projects</h3>
                <p className="text-xs text-[#66739A]">Include title, technologies, what the project does, your actual contribution, and link.</p>
              </div>
              <div className="flex items-center gap-2">
                {renderAiButton('projects')}
                <button
                  type="button"
                  onClick={() => addArrayItem('projects', { title: '', description: '', technologies: '', contribution: '', duration: '', link: '' })}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#20245B] px-3 py-1.5 text-xs font-semibold text-white"
                >
                  <Plus size={14} /> Add Project
                </button>
              </div>
            </div>
            {(data.projects || []).length === 0 ? (
              <p className="text-xs text-[#66739A]">No projects added yet. Click &ldquo;Add Project&rdquo; to document your academic or personal projects.</p>
            ) : (
              data.projects.map((proj, idx) => (
                <div key={proj.id || idx} className="rounded-xl border border-[#DCE3F5] bg-[#FBFCFF] p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-[#3154B8]">Project #{idx + 1}</span>
                    <div className="flex items-center gap-1">
                      <button type="button" title="Duplicate entry" onClick={() => duplicateArrayItem('projects', idx)} className="rounded p-1 text-slate-500 hover:bg-slate-200"><Copy size={13} /></button>
                      <button type="button" onClick={() => moveArrayItem('projects', idx, -1)} disabled={idx === 0} className="rounded p-1 text-slate-500 hover:bg-slate-200 disabled:opacity-30"><ArrowUp size={13} /></button>
                      <button type="button" onClick={() => moveArrayItem('projects', idx, 1)} disabled={idx === data.projects.length - 1} className="rounded p-1 text-slate-500 hover:bg-slate-200 disabled:opacity-30"><ArrowDown size={13} /></button>
                      <button type="button" onClick={() => removeArrayItem('projects', idx)} className="rounded p-1 text-rose-600 hover:bg-rose-50"><Trash2 size={13} /></button>
                    </div>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-3">
                    <label className="text-xs font-semibold text-[#252B63]">Project Title<input value={proj.title || ''} onChange={(e) => updateArrayItem('projects', idx, 'title', e.target.value)} className={inputClass(`projects.${idx}.title`)} placeholder="e.g. Student Attendance Portal" /></label>
                    <label className="text-xs font-semibold text-[#252B63]">Technologies Used<input value={proj.technologies || ''} onChange={(e) => updateArrayItem('projects', idx, 'technologies', e.target.value)} className={inputClass(`projects.${idx}.technologies`)} placeholder="e.g. React, Node.js, MongoDB" /></label>
                    <label className="text-xs font-semibold text-[#252B63]">Project Duration<input value={proj.duration || ''} onChange={(e) => updateArrayItem('projects', idx, 'duration', e.target.value)} className={inputClass(`projects.${idx}.duration`)} placeholder="e.g. Jan – Mar 2026" /></label>
                  </div>
                  <div className="block">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[#252B63]">Description</span>
                      {renderPolishBulletButton('projects', idx, 'description', proj.description, 'Project Description', proj.title)}
                    </div>
                    <textarea rows={2} value={proj.description || ''} onChange={(e) => updateArrayItem('projects', idx, 'description', e.target.value)} className={inputClass(`projects.${idx}.description`)} placeholder="Describe what the project solves and key features built..." />
                  </div>
                  <div className="block">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[#252B63]">Your Actual Contribution</span>
                      {renderPolishBulletButton('projects', idx, 'contribution', proj.contribution, 'Project Contribution', proj.title)}
                    </div>
                    <textarea rows={2} value={proj.contribution || ''} onChange={(e) => updateArrayItem('projects', idx, 'contribution', e.target.value)} className={inputClass(`projects.${idx}.contribution`)} placeholder="Explain the specific modules, APIs, or UI components you implemented..." />
                  </div>
                  <label className="block text-xs font-semibold text-[#252B63]">Project Link (GitHub / Live URL)<input value={proj.link || ''} onChange={(e) => updateArrayItem('projects', idx, 'link', e.target.value)} className={inputClass(`projects.${idx}.link`)} placeholder="https://github.com/..." /></label>
                </div>
              ))
            )}
          </div>
        )}

        {activeSection === 'internships' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EDF0F7] pb-3">
              <div>
                <h3 className="text-base font-bold text-[#20245B]">7. Internship / Work Experience</h3>
                <p className="text-xs text-[#66739A]">Add internships, industrial training, or part-time roles.</p>
              </div>
              <div className="flex items-center gap-2">
                {renderAiButton('internships')}
                <button
                  type="button"
                  onClick={() => addArrayItem('internships', { organization: '', role: '', duration: '', responsibilities: '', skillsUsed: '', achievements: '' })}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#20245B] px-3 py-1.5 text-xs font-semibold text-white"
                >
                  <Plus size={14} /> Add Experience
                </button>
              </div>
            </div>
            {(data.internships || []).length === 0 ? (
              <p className="text-xs text-[#66739A]">No internships added yet. Click &ldquo;Add Experience&rdquo; if applicable.</p>
            ) : (
              data.internships.map((exp, idx) => (
                <div key={exp.id || idx} className="rounded-xl border border-[#DCE3F5] bg-[#FBFCFF] p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-[#3154B8]">Experience #{idx + 1}</span>
                    <div className="flex items-center gap-1">
                      <button type="button" title="Duplicate entry" onClick={() => duplicateArrayItem('internships', idx)} className="rounded p-1 text-slate-500 hover:bg-slate-200"><Copy size={13} /></button>
                      <button type="button" onClick={() => moveArrayItem('internships', idx, -1)} disabled={idx === 0} className="rounded p-1 text-slate-500 hover:bg-slate-200 disabled:opacity-30"><ArrowUp size={13} /></button>
                      <button type="button" onClick={() => moveArrayItem('internships', idx, 1)} disabled={idx === data.internships.length - 1} className="rounded p-1 text-slate-500 hover:bg-slate-200 disabled:opacity-30"><ArrowDown size={13} /></button>
                      <button type="button" onClick={() => removeArrayItem('internships', idx)} className="rounded p-1 text-rose-600 hover:bg-rose-50"><Trash2 size={13} /></button>
                    </div>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-3">
                    <label className="text-xs font-semibold text-[#252B63]">Organization<input value={exp.organization || ''} onChange={(e) => updateArrayItem('internships', idx, 'organization', e.target.value)} className={inputClass(`internships.${idx}.organization`)} /></label>
                    <label className="text-xs font-semibold text-[#252B63]">Job Role<input value={exp.role || ''} onChange={(e) => updateArrayItem('internships', idx, 'role', e.target.value)} className={inputClass(`internships.${idx}.role`)} /></label>
                    <label className="text-xs font-semibold text-[#252B63]">Duration<input value={exp.duration || ''} onChange={(e) => updateArrayItem('internships', idx, 'duration', e.target.value)} className={inputClass(`internships.${idx}.duration`)} placeholder="e.g. Jun – Aug 2025" /></label>
                  </div>
                  <label className="block text-xs font-semibold text-[#252B63]">Skills Used<input value={exp.skillsUsed || ''} onChange={(e) => updateArrayItem('internships', idx, 'skillsUsed', e.target.value)} className={inputClass(`internships.${idx}.skillsUsed`)} placeholder="e.g. React, REST API, SQL" /></label>
                  <div className="block">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[#252B63]">Responsibilities</span>
                      {renderPolishBulletButton('internships', idx, 'responsibilities', exp.responsibilities, 'Internship Responsibilities', `${exp.role} at ${exp.organization}`)}
                    </div>
                    <textarea rows={2} value={exp.responsibilities || ''} onChange={(e) => updateArrayItem('internships', idx, 'responsibilities', e.target.value)} className={inputClass(`internships.${idx}.responsibilities`)} />
                  </div>
                  <div className="block">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[#252B63]">Achievements / Outcomes</span>
                      {renderPolishBulletButton('internships', idx, 'achievements', exp.achievements, 'Internship Achievements', `${exp.role} at ${exp.organization}`)}
                    </div>
                    <textarea rows={2} value={exp.achievements || ''} onChange={(e) => updateArrayItem('internships', idx, 'achievements', e.target.value)} className={inputClass(`internships.${idx}.achievements`)} />
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {activeSection === 'certifications' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EDF0F7] pb-3">
              <div>
                <h3 className="text-base font-bold text-[#20245B]">8. Certifications</h3>
                <p className="text-xs text-[#66739A]">Verified technical or domain certifications.</p>
              </div>
              <button
                type="button"
                onClick={() => addArrayItem('certifications', { name: '', issuer: '', year: '', link: '' })}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#20245B] px-3 py-1.5 text-xs font-semibold text-white"
              >
                <Plus size={14} /> Add Certification
              </button>
            </div>
            {(data.certifications || []).length === 0 ? (
              <p className="text-xs text-[#66739A]">No certifications added yet.</p>
            ) : (
              data.certifications.map((cert, idx) => (
                <div key={cert.id || idx} className="rounded-xl border border-[#DCE3F5] bg-[#FBFCFF] p-4 grid gap-3 sm:grid-cols-[1.3fr_1fr_90px_auto] items-end">
                  <label className="text-xs font-semibold text-[#252B63]">Certificate Name<input value={cert.name || ''} onChange={(e) => updateArrayItem('certifications', idx, 'name', e.target.value)} className={inputClass(`certifications.${idx}.name`)} /></label>
                  <label className="text-xs font-semibold text-[#252B63]">Issuer<input value={cert.issuer || ''} onChange={(e) => updateArrayItem('certifications', idx, 'issuer', e.target.value)} className={inputClass(`certifications.${idx}.issuer`)} placeholder="e.g. NPTEL / Coursera" /></label>
                  <label className="text-xs font-semibold text-[#252B63]">Year<input value={cert.year || ''} onChange={(e) => updateArrayItem('certifications', idx, 'year', e.target.value)} className={inputClass(`certifications.${idx}.year`)} placeholder="2025" /></label>
                  <button type="button" onClick={() => removeArrayItem('certifications', idx)} className="rounded-lg border border-rose-200 p-2.5 text-rose-600 hover:bg-rose-50"><Trash2 size={14} /></button>
                </div>
              ))
            )}
          </div>
        )}

        {activeSection === 'achievements' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EDF0F7] pb-3">
              <div>
                <h3 className="text-base font-bold text-[#20245B]">9. Achievements</h3>
                <p className="text-xs text-[#66739A]">Hackathons, scholarships, academic honors, or coding contests.</p>
              </div>
              <div className="flex items-center gap-2">
                {renderAiButton('achievements')}
                <button
                  type="button"
                  onClick={() => addArrayItem('achievements', { title: '', description: '', year: '' })}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#20245B] px-3 py-1.5 text-xs font-semibold text-white"
                >
                  <Plus size={14} /> Add Achievement
                </button>
              </div>
            </div>
            {(data.achievements || []).length === 0 ? (
              <p className="text-xs text-[#66739A]">No achievements added yet.</p>
            ) : (
              data.achievements.map((ach, idx) => (
                <div key={ach.id || idx} className="rounded-xl border border-[#DCE3F5] bg-[#FBFCFF] p-4 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[#3154B8]">Achievement #{idx + 1}</span>
                    <button type="button" onClick={() => removeArrayItem('achievements', idx)} className="rounded p-1 text-rose-600 hover:bg-rose-50"><Trash2 size={13} /></button>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-[1fr_110px]">
                    <label className="text-xs font-semibold text-[#252B63]">Title<input value={ach.title || ''} onChange={(e) => updateArrayItem('achievements', idx, 'title', e.target.value)} className={inputClass(`achievements.${idx}.title`)} /></label>
                    <label className="text-xs font-semibold text-[#252B63]">Year<input value={ach.year || ''} onChange={(e) => updateArrayItem('achievements', idx, 'year', e.target.value)} className={inputClass(`achievements.${idx}.year`)} /></label>
                  </div>
                  <label className="block text-xs font-semibold text-[#252B63]">Details<input value={ach.description || ''} onChange={(e) => updateArrayItem('achievements', idx, 'description', e.target.value)} className={inputClass(`achievements.${idx}.description`)} /></label>
                </div>
              ))
            )}
          </div>
        )}

        {activeSection === 'positions' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EDF0F7] pb-3">
              <div>
                <h3 className="text-base font-bold text-[#20245B]">10. Positions of Responsibility</h3>
                <p className="text-xs text-[#66739A]">Clubs, NSS/NCC, placement coordinator, or event leadership roles.</p>
              </div>
              <button
                type="button"
                onClick={() => addArrayItem('positions', { title: '', organization: '', duration: '', description: '' })}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#20245B] px-3 py-1.5 text-xs font-semibold text-white"
              >
                <Plus size={14} /> Add Role
              </button>
            </div>
            {(data.positions || []).length === 0 ? (
              <p className="text-xs text-[#66739A]">No positions of responsibility added yet.</p>
            ) : (
              data.positions.map((pos, idx) => (
                <div key={pos.id || idx} className="rounded-xl border border-[#DCE3F5] bg-[#FBFCFF] p-4 space-y-2">
                  <div className="flex justify-between">
                    <span className="text-xs font-bold text-[#3154B8]">Position #{idx + 1}</span>
                    <button type="button" onClick={() => removeArrayItem('positions', idx)} className="rounded p-1 text-rose-600 hover:bg-rose-50"><Trash2 size={13} /></button>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-3">
                    <label className="text-xs font-semibold text-[#252B63]">Role / Title<input value={pos.title || ''} onChange={(e) => updateArrayItem('positions', idx, 'title', e.target.value)} className={inputClass(`positions.${idx}.title`)} /></label>
                    <label className="text-xs font-semibold text-[#252B63]">Club / Organization<input value={pos.organization || ''} onChange={(e) => updateArrayItem('positions', idx, 'organization', e.target.value)} className={inputClass(`positions.${idx}.organization`)} /></label>
                    <label className="text-xs font-semibold text-[#252B63]">Duration<input value={pos.duration || ''} onChange={(e) => updateArrayItem('positions', idx, 'duration', e.target.value)} className={inputClass(`positions.${idx}.duration`)} /></label>
                  </div>
                  <label className="block text-xs font-semibold text-[#252B63]">Description<textarea rows={2} value={pos.description || ''} onChange={(e) => updateArrayItem('positions', idx, 'description', e.target.value)} className={inputClass(`positions.${idx}.description`)} /></label>
                </div>
              ))
            )}
          </div>
        )}

        {activeSection === 'languages' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EDF0F7] pb-3">
              <div>
                <h3 className="text-base font-bold text-[#20245B]">11. Languages</h3>
                <p className="text-xs text-[#66739A]">Spoken and written languages with proficiency level.</p>
              </div>
              <button
                type="button"
                onClick={() => addArrayItem('languages', { name: '', proficiency: 'Fluent' })}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#20245B] px-3 py-1.5 text-xs font-semibold text-white"
              >
                <Plus size={14} /> Add Language
              </button>
            </div>
            {(data.languages || []).length === 0 ? (
              <p className="text-xs text-[#66739A]">No languages added yet.</p>
            ) : (
              data.languages.map((lang, idx) => (
                <div key={lang.id || idx} className="grid gap-3 sm:grid-cols-[1fr_180px_auto] items-end rounded-xl border border-[#DCE3F5] bg-[#FBFCFF] p-3">
                  <label className="text-xs font-semibold text-[#252B63]">Language<input value={lang.name || ''} onChange={(e) => updateArrayItem('languages', idx, 'name', e.target.value)} className={inputClass(`languages.${idx}.name`)} placeholder="e.g. English, Punjabi, Hindi" /></label>
                  <label className="text-xs font-semibold text-[#252B63]">Proficiency
                    <select value={lang.proficiency || 'Fluent'} onChange={(e) => updateArrayItem('languages', idx, 'proficiency', e.target.value)} className={inputClass(`languages.${idx}.proficiency`)}>
                      <option>Native / Bilingual</option>
                      <option>Fluent</option>
                      <option>Professional Working</option>
                      <option>Conversational</option>
                    </select>
                  </label>
                  <button type="button" onClick={() => removeArrayItem('languages', idx)} className="rounded-lg border border-rose-200 p-2.5 text-rose-600 hover:bg-rose-50"><Trash2 size={14} /></button>
                </div>
              ))
            )}
          </div>
        )}

        {activeSection === 'additionalInfo' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EDF0F7] pb-3">
              <div>
                <h3 className="text-base font-bold text-[#20245B]">12. Additional Information &amp; Custom Sections</h3>
                <p className="text-xs text-[#66739A]">Workshops attended, volunteering, interests, or add your own custom sections.</p>
              </div>
              {renderAiButton('additionalInfo')}
            </div>
            <textarea
              rows={4}
              value={data.additionalInfo || ''}
              onChange={(e) => onChange({ ...data, additionalInfo: e.target.value })}
              placeholder="e.g. Participated in National Hackathon 2025; available for immediate full-time joining post June 2026..."
              className={inputClass('additionalInfo')}
            />
            <div className="border-t border-[#EDF0F7] pt-3 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-[#20245B]">Custom Resume Sections</span>
                <button
                  type="button"
                  onClick={() => addArrayItem('customSections', { title: '', content: '' })}
                  className="inline-flex items-center gap-1 rounded-lg bg-[#20245B] px-3 py-1.5 text-xs font-semibold text-white"
                >
                  <Plus size={13} /> Add Custom Section
                </button>
              </div>
              {(data.customSections || []).map((cs, idx) => (
                <div key={cs.id || idx} className="rounded-xl border border-[#DCE3F5] bg-[#FBFCFF] p-3.5 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-[#3154B8]">Custom Section #{idx + 1}</span>
                    <button type="button" onClick={() => removeArrayItem('customSections', idx)} className="rounded p-1 text-rose-600 hover:bg-rose-50"><Trash2 size={13} /></button>
                  </div>
                  <input
                    value={cs.title || ''}
                    onChange={(e) => updateArrayItem('customSections', idx, 'title', e.target.value)}
                    placeholder="Section Title (e.g. Publications, Workshops, Volunteer Work)"
                    className={inputClass(`customSections.${idx}.title`)}
                  />
                  <textarea
                    rows={2}
                    value={cs.content || ''}
                    onChange={(e) => updateArrayItem('customSections', idx, 'content', e.target.value)}
                    placeholder="Details for this section..."
                    className={inputClass(`customSections.${idx}.content`)}
                  />
                </div>
              ))}
            </div>
          </div>
        )}

        {activeSection === 'workExperience' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EDF0F7] pb-3">
              <div>
                <h3 className="text-base font-bold text-[#20245B]">Work Experience</h3>
                <p className="text-xs text-[#66739A]">Add part-time, freelance, campus job, or full-time roles.</p>
              </div>
              <button
                type="button"
                onClick={() => addArrayItem('workExperience', { role: '', organization: '', duration: '', responsibilities: '', skillsUsed: '', achievements: '' })}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#20245B] px-3 py-1.5 text-xs font-semibold text-white"
              >
                <Plus size={13} /> Add Role
              </button>
            </div>
            {(data.workExperience || []).length === 0 && (
              <p className="rounded-lg border border-dashed border-[#DCE3F5] bg-[#F8FAFF] p-4 text-center text-xs text-[#66739A]">No work experience entries yet. Optional for freshers.</p>
            )}
            {(data.workExperience || []).map((exp, idx) => (
              <div key={exp.id || idx} className="rounded-xl border border-[#DCE3F5] bg-[#FBFCFF] p-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[#3154B8]">Experience #{idx + 1}</span>
                  <div className="flex items-center gap-1">
                    <button type="button" onClick={() => moveArrayItem('workExperience', idx, -1)} disabled={idx === 0} className="rounded p-1 text-slate-500 hover:bg-slate-200 disabled:opacity-30"><ArrowUp size={13} /></button>
                    <button type="button" onClick={() => moveArrayItem('workExperience', idx, 1)} disabled={idx === (data.workExperience || []).length - 1} className="rounded p-1 text-slate-500 hover:bg-slate-200 disabled:opacity-30"><ArrowDown size={13} /></button>
                    <button type="button" onClick={() => removeArrayItem('workExperience', idx)} className="rounded p-1 text-rose-600 hover:bg-rose-50"><Trash2 size={13} /></button>
                  </div>
                </div>
                <div className="grid gap-2.5 sm:grid-cols-3">
                  <input value={exp.role || ''} onChange={(e) => updateArrayItem('workExperience', idx, 'role', e.target.value)} placeholder="Job Title / Role" className={inputClass(`workExperience.${idx}.role`)} />
                  <input value={exp.organization || ''} onChange={(e) => updateArrayItem('workExperience', idx, 'organization', e.target.value)} placeholder="Company / Organization" className={inputClass(`workExperience.${idx}.organization`)} />
                  <input value={exp.duration || ''} onChange={(e) => updateArrayItem('workExperience', idx, 'duration', e.target.value)} placeholder="e.g. Jun 2025 – Dec 2025" className={inputClass(`workExperience.${idx}.duration`)} />
                </div>
                <input value={exp.skillsUsed || ''} onChange={(e) => updateArrayItem('workExperience', idx, 'skillsUsed', e.target.value)} placeholder="Skills / Tools Used" className={inputClass(`workExperience.${idx}.skillsUsed`)} />
                <textarea rows={2} value={exp.responsibilities || ''} onChange={(e) => updateArrayItem('workExperience', idx, 'responsibilities', e.target.value)} placeholder="Key responsibilities and contributions..." className={inputClass(`workExperience.${idx}.responsibilities`)} />
                <textarea rows={2} value={exp.achievements || ''} onChange={(e) => updateArrayItem('workExperience', idx, 'achievements', e.target.value)} placeholder="Measurable outcomes or achievements (only factual)..." className={inputClass(`workExperience.${idx}.achievements`)} />
              </div>
            ))}
          </div>
        )}

        {activeSection === 'trainingWorkshops' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EDF0F7] pb-3">
              <div>
                <h3 className="text-base font-bold text-[#20245B]">Training &amp; Workshops</h3>
                <p className="text-xs text-[#66739A]">Industrial trainings, bootcamps, seminars, or technical workshops attended.</p>
              </div>
              <button
                type="button"
                onClick={() => addArrayItem('trainingWorkshops', { title: '', organization: '', duration: '', description: '' })}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#20245B] px-3 py-1.5 text-xs font-semibold text-white"
              >
                <Plus size={13} /> Add Training
              </button>
            </div>
            {(data.trainingWorkshops || []).map((w, idx) => (
              <div key={w.id || idx} className="rounded-xl border border-[#DCE3F5] bg-[#FBFCFF] p-4 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[#3154B8]">Training / Workshop #{idx + 1}</span>
                  <button type="button" onClick={() => removeArrayItem('trainingWorkshops', idx)} className="rounded p-1 text-rose-600 hover:bg-rose-50"><Trash2 size={13} /></button>
                </div>
                <div className="grid gap-2.5 sm:grid-cols-3">
                  <input value={w.title || ''} onChange={(e) => updateArrayItem('trainingWorkshops', idx, 'title', e.target.value)} placeholder="Program / Workshop Title" className={inputClass(`trainingWorkshops.${idx}.title`)} />
                  <input value={w.organization || ''} onChange={(e) => updateArrayItem('trainingWorkshops', idx, 'organization', e.target.value)} placeholder="Provider / Institution" className={inputClass(`trainingWorkshops.${idx}.organization`)} />
                  <input value={w.duration || ''} onChange={(e) => updateArrayItem('trainingWorkshops', idx, 'duration', e.target.value)} placeholder="e.g. 6 Weeks, 2025" className={inputClass(`trainingWorkshops.${idx}.duration`)} />
                </div>
                <textarea rows={2} value={w.description || ''} onChange={(e) => updateArrayItem('trainingWorkshops', idx, 'description', e.target.value)} placeholder="Key skills or hands-on deliverables covered..." className={inputClass(`trainingWorkshops.${idx}.description`)} />
              </div>
            ))}
          </div>
        )}

        {activeSection === 'extracurricular' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EDF0F7] pb-3">
              <div>
                <h3 className="text-base font-bold text-[#20245B]">Extracurricular Activities</h3>
                <p className="text-xs text-[#66739A]">Clubs, hackathons, cultural/sports participation, volunteering, and community work.</p>
              </div>
              <button
                type="button"
                onClick={() => addArrayItem('extracurricular', { title: '', role: '', year: '', description: '' })}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#20245B] px-3 py-1.5 text-xs font-semibold text-white"
              >
                <Plus size={13} /> Add Activity
              </button>
            </div>
            {(data.extracurricular || []).map((ex, idx) => (
              <div key={ex.id || idx} className="rounded-xl border border-[#DCE3F5] bg-[#FBFCFF] p-4 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[#3154B8]">Activity #{idx + 1}</span>
                  <button type="button" onClick={() => removeArrayItem('extracurricular', idx)} className="rounded p-1 text-rose-600 hover:bg-rose-50"><Trash2 size={13} /></button>
                </div>
                <div className="grid gap-2.5 sm:grid-cols-3">
                  <input value={ex.title || ''} onChange={(e) => updateArrayItem('extracurricular', idx, 'title', e.target.value)} placeholder="Club / Event / Activity" className={inputClass(`extracurricular.${idx}.title`)} />
                  <input value={ex.role || ''} onChange={(e) => updateArrayItem('extracurricular', idx, 'role', e.target.value)} placeholder="Role / Member" className={inputClass(`extracurricular.${idx}.role`)} />
                  <input value={ex.year || ''} onChange={(e) => updateArrayItem('extracurricular', idx, 'year', e.target.value)} placeholder="Year" className={inputClass(`extracurricular.${idx}.year`)} />
                </div>
                <textarea rows={2} value={ex.description || ''} onChange={(e) => updateArrayItem('extracurricular', idx, 'description', e.target.value)} placeholder="Contribution or recognition..." className={inputClass(`extracurricular.${idx}.description`)} />
              </div>
            ))}
          </div>
        )}

        {(onPrevSection || onNextSection) && (
          <div className="mt-6 flex items-center justify-between border-t border-[#EDF0F7] pt-4">
            <button
              type="button"
              disabled={sectionIndex <= 0}
              onClick={onPrevSection}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#DCE3F5] bg-[#F8FAFF] px-3.5 py-2 text-xs font-bold text-[#20245B] hover:bg-[#EEF0FF] disabled:opacity-40 whitespace-nowrap shrink-0"
            >
              ← Previous Section
            </button>
            <span className="text-xs font-semibold tabular-nums text-[#66739A]">
              Step {sectionIndex + 1} of {totalSections}
            </span>
            <button
              type="button"
              disabled={sectionIndex >= totalSections - 1}
              onClick={onNextSection}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#20245B] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#171b47] disabled:opacity-40 whitespace-nowrap shrink-0"
            >
              Next Section →
            </button>
          </div>
        )}
      </div>

      {/* Section Ordering & Visibility */}
      <div className="rounded-xl border border-[#DCE3F5] bg-white p-4">
        <p className="text-xs font-bold text-[#20245B]">Section Ordering &amp; Visibility (Drag to reorder or hide optional sections)</p>
        <div className="mt-2.5 flex flex-wrap gap-2">
          {(data.sectionOrder || []).map((key, idx) => {
            const label = RESUME_SECTIONS.find((s) => s.key === key)?.label || key;
            const isHidden = (data.hiddenSections || []).includes(key);
            return (
              <div
                key={key}
                draggable
                onDragStart={() => setDraggedKey(key)}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => {
                  dropSectionOrder(draggedKey, key);
                  setDraggedKey('');
                }}
                className={`flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs ${
                  isHidden
                    ? 'border-slate-200 bg-slate-100 text-slate-400 line-through'
                    : 'border-[#DCE3F5] bg-[#F8FAFF] text-[#20245B]'
                }`}
              >
                <GripVertical size={12} className="cursor-grab text-slate-400" />
                <span className="font-medium">{label}</span>
                <button
                  type="button"
                  onClick={() => toggleHiddenSection(key)}
                  title={isHidden ? 'Show section in resume' : 'Hide optional section'}
                  className="ml-1 text-slate-400 hover:text-[#3154B8]"
                >
                  {isHidden ? <EyeOff size={12} /> : <Eye size={12} />}
                </button>
                <button type="button" onClick={() => moveSectionOrder(key, -1)} disabled={idx === 0} className="text-slate-400 hover:text-[#3154B8] disabled:opacity-25">↑</button>
                <button type="button" onClick={() => moveSectionOrder(key, 1)} disabled={idx === data.sectionOrder.length - 1} className="text-slate-400 hover:text-[#3154B8] disabled:opacity-25">↓</button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
