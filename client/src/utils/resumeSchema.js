export const DEFAULT_SECTION_ORDER = [
  'objective',
  'summary',
  'education',
  'technicalSkills',
  'softSkills',
  'projects',
  'internships',
  'workExperience',
  'certifications',
  'trainingWorkshops',
  'achievements',
  'positions',
  'extracurricular',
  'languages',
  'additionalInfo',
];

export const RESUME_SECTIONS = [
  { key: 'personalInfo', label: 'Personal Information', required: true },
  { key: 'objective', label: 'Career Objective' },
  { key: 'summary', label: 'Professional Summary' },
  { key: 'education', label: 'Education (incl. 10th / 12th)' },
  { key: 'technicalSkills', label: 'Technical Skills' },
  { key: 'softSkills', label: 'Soft Skills' },
  { key: 'projects', label: 'Projects' },
  { key: 'internships', label: 'Internships' },
  { key: 'workExperience', label: 'Work Experience' },
  { key: 'certifications', label: 'Certifications' },
  { key: 'trainingWorkshops', label: 'Training & Workshops' },
  { key: 'achievements', label: 'Achievements & Awards' },
  { key: 'positions', label: 'Positions of Responsibility' },
  { key: 'extracurricular', label: 'Extracurricular Activities' },
  { key: 'languages', label: 'Languages' },
  { key: 'additionalInfo', label: 'Additional / Custom Info' },
];

export const CAREER_GOALS = [
  'Web Developer',
  'Software Developer',
  'Data Analyst',
  'Data Scientist',
  'AI / ML Intern',
  'Python Developer',
  'Java Developer',
  'Frontend Developer',
  'Backend Developer',
  'Full Stack Developer',
  'Database Administrator',
  'Other',
];

export const EMPTY_RESUME_DATA = {
  personalInfo: {
    fullName: '',
    email: '',
    phone: '',
    location: 'Jalandhar, Punjab',
    linkedin: '',
    github: '',
    portfolio: '',
    professionalTitle: '',
  },
  objective: '',
  summary: '',
  education: [
    {
      id: 'edu_1',
      course: '',
      institution: '',
      specialization: '',
      startYear: '',
      endYear: '',
      cgpa: '',
      relevantCoursework: '',
      description: '',
    },
  ],
  technicalSkills: [],
  softSkills: [],
  projects: [],
  internships: [],
  workExperience: [],
  certifications: [],
  trainingWorkshops: [],
  achievements: [],
  positions: [],
  extracurricular: [],
  languages: [],
  additionalInfo: '',
  customSections: [],
  hiddenSections: [],
  sectionOrder: [...DEFAULT_SECTION_ORDER],
  style: {
    template: 'ats-classic',
    fontFamily: 'sans',
    fontSize: '12',
    accentColor: '#20245B',
    pageMode: 'auto',
    atsFriendly: true,
  },
};

const text = (v, fallback = '') => (v === null || v === undefined ? fallback : String(v).trim());

const toList = (val) => {
  if (Array.isArray(val)) return val.map((x) => String(x || '').trim()).filter(Boolean);
  if (typeof val === 'string') return val.split(/[,;\n]+/).map((s) => s.trim()).filter(Boolean);
  return [];
};

export function normalizeResumeData(raw = {}, profile = {}, user = {}) {
  const input = raw && typeof raw === 'object' ? raw : {};
  const p = input.personalInfo && typeof input.personalInfo === 'object' ? input.personalInfo : {};
  const prof = profile && typeof profile === 'object' ? profile : {};
  const usr = user && typeof user === 'object' ? user : {};

  const legacyEdu =
    input.course || input.college || input.cgpa || input.graduationYear
      ? [
          {
            id: 'edu_1',
            course: text(input.course),
            institution: text(input.college, ''),
            specialization: text(input.specialization),
            startYear: '',
            endYear: text(input.graduationYear),
            cgpa: text(input.cgpa),
          },
        ]
      : [];

  const profileEdu = [];
  if (prof.course || prof.collegeName || prof.currentCGPA || prof.graduationYear) {
    profileEdu.push({
      id: 'edu_1',
      course: text(prof.course),
      institution: text(prof.collegeName, ''),
      specialization: text(prof.specialization),
      startYear: '',
      endYear: text(prof.graduationYear),
      cgpa: text(prof.currentCGPA ?? prof.cgpa ?? prof.graduationPercentage),
      relevantCoursework: '',
      description: '',
    });
  }
  if (prof.twelfthPercentage !== undefined && prof.twelfthPercentage !== null && String(prof.twelfthPercentage).trim() !== '') {
    profileEdu.push({
      id: 'edu_12th',
      course: 'Class XII (Senior Secondary)',
      institution: text(prof.twelfthSchool, 'Senior Secondary School'),
      specialization: '',
      startYear: '',
      endYear: '',
      cgpa: `${prof.twelfthPercentage}%`,
      relevantCoursework: '',
      description: '',
    });
  }
  if (prof.tenthPercentage !== undefined && prof.tenthPercentage !== null && String(prof.tenthPercentage).trim() !== '') {
    profileEdu.push({
      id: 'edu_10th',
      course: 'Class X (Matriculation)',
      institution: text(prof.tenthSchool, 'High School'),
      specialization: '',
      startYear: '',
      endYear: '',
      cgpa: `${prof.tenthPercentage}%`,
      relevantCoursework: '',
      description: '',
    });
  }

  const rawEdu =
    Array.isArray(input.education) && input.education.length
      ? input.education
      : legacyEdu.length
        ? legacyEdu
        : profileEdu.length
          ? profileEdu
          : EMPTY_RESUME_DATA.education;

  const parseArr = (val, mapper) => {
    if (Array.isArray(val)) return val.map(mapper);
    if (typeof val === 'string' && val.trim()) {
      return val
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean)
        .map(mapper);
    }
    return [];
  };

  const projects = parseArr(input.projects !== undefined ? input.projects : prof.projects, (item, idx) => {
    if (typeof item === 'string') {
      const [title, ...rest] = item.split(/\s+—\s+|\s+-\s+/);
      return { id: `proj_${idx + 1}`, title: text(title), description: text(rest.join(' - ')), technologies: '', contribution: '', duration: '', link: '' };
    }
    const o = item || {};
    return {
      id: text(o.id, `proj_${idx + 1}`),
      title: text(o.title || o.name),
      description: text(o.description),
      technologies: Array.isArray(o.technologies)
        ? o.technologies.join(', ')
        : Array.isArray(o.techStack)
          ? o.techStack.join(', ')
          : text(o.technologies || o.techStack),
      contribution: text(o.contribution),
      duration: text(o.duration),
      link: text(o.link || o.githubUrl || o.liveUrl),
    };
  });

  const internships = parseArr(input.internships !== undefined ? input.internships : prof.internships, (item, idx) => {
    if (typeof item === 'string') {
      const [role, org, ...rest] = item.split(/\s+—\s+|\s+-\s+/);
      return { id: `exp_${idx + 1}`, organization: text(org), role: text(role), duration: '', responsibilities: text(rest.join(' - ')), skillsUsed: '', achievements: '' };
    }
    const o = item || {};
    return {
      id: text(o.id, `exp_${idx + 1}`),
      organization: text(o.organization || o.company),
      role: text(o.role || o.title),
      duration: text(o.duration),
      responsibilities: text(o.responsibilities || o.description),
      skillsUsed: Array.isArray(o.skillsUsed) ? o.skillsUsed.join(', ') : text(o.skillsUsed),
      achievements: text(o.achievements),
    };
  });

  const certifications = parseArr(input.certifications !== undefined ? input.certifications : prof.certifications, (item, idx) => {
    if (typeof item === 'string') {
      const [name, issuer, year] = item.split(/\s+—\s+|\s+-\s+/);
      return { id: `cert_${idx + 1}`, name: text(name), issuer: text(issuer), year: text(year), link: '' };
    }
    const o = item || {};
    return {
      id: text(o.id, `cert_${idx + 1}`),
      name: text(o.name || o.title),
      issuer: text(o.issuer),
      year: text(o.year || (o.issueDate ? String(o.issueDate).slice(0, 4) : '')),
      link: text(o.link || o.credentialUrl),
    };
  });

  const achievements = parseArr(input.achievements, (item, idx) => {
    if (typeof item === 'string') return { id: `ach_${idx + 1}`, title: text(item), description: '', year: '' };
    const o = item || {};
    return { id: text(o.id, `ach_${idx + 1}`), title: text(o.title || o.name), description: text(o.description), year: text(o.year) };
  });

  const positions = parseArr(input.positions, (item, idx) => {
    if (typeof item === 'string') return { id: `pos_${idx + 1}`, title: text(item), organization: '', duration: '', description: '' };
    const o = item || {};
    return { id: text(o.id, `pos_${idx + 1}`), title: text(o.title || o.role), organization: text(o.organization), duration: text(o.duration), description: text(o.description) };
  });

  const languages = parseArr(input.languages, (item, idx) => {
    if (typeof item === 'string') return { id: `lang_${idx + 1}`, name: text(item), proficiency: 'Fluent' };
    const o = item || {};
    return { id: text(o.id, `lang_${idx + 1}`), name: text(o.name || o.language), proficiency: text(o.proficiency, 'Fluent') };
  });

  const incomingOrder = Array.isArray(input.sectionOrder)
    ? input.sectionOrder.filter((k) => DEFAULT_SECTION_ORDER.includes(k))
    : [];
  const sectionOrder = [...incomingOrder, ...DEFAULT_SECTION_ORDER.filter((k) => !incomingOrder.includes(k))];
  const styleIn = input.style && typeof input.style === 'object' ? input.style : {};

  return {
    personalInfo: {
      fullName: text(p.fullName ?? input.name ?? prof.fullName ?? usr.name),
      email: text(p.email ?? input.email ?? usr.email),
      phone: text(p.phone ?? input.phone ?? prof.phone ?? usr.phone),
      location: text(p.location ?? input.location ?? ([prof.city, prof.state].filter(Boolean).join(', ') || 'Jalandhar, Punjab')),
      linkedin: text(p.linkedin ?? input.linkedin ?? prof.linkedinUrl ?? prof.linkedin),
      github: text(p.github ?? input.github ?? prof.githubUrl ?? prof.github),
      portfolio: text(p.portfolio ?? input.portfolio ?? prof.portfolioUrl),
      professionalTitle: text(p.professionalTitle ?? input.professionalTitle),
    },
    objective: text(input.objective),
    summary: text(input.summary ?? prof.professionalSummary ?? prof.bio),
    education: rawEdu.map((e, idx) => ({
      id: text(e.id, `edu_${idx + 1}`),
      course: text(e.course || e.degree),
      institution: text(e.institution || e.college, ''),
      specialization: text(e.specialization),
      startYear: text(e.startYear),
      endYear: text(e.endYear || e.graduationYear),
      cgpa: text(e.cgpa || e.percentage),
      relevantCoursework: text(e.relevantCoursework),
      description: text(e.description),
    })),
    technicalSkills: toList(
      input.technicalSkills !== undefined
        ? input.technicalSkills
        : input.skills !== undefined
          ? input.skills
          : [...(prof.technicalSkills || prof.skills || []), ...(prof.programmingLanguages || [])]
    ),
    softSkills: toList(input.softSkills !== undefined ? input.softSkills : prof.softSkills),
    projects,
    internships,
    workExperience: parseArr(input.workExperience, (item, idx) => {
      const o = item && typeof item === 'object' ? item : { role: String(item || '') };
      return {
        id: text(o.id, `work_${idx + 1}`),
        organization: text(o.organization || o.company),
        role: text(o.role || o.title),
        duration: text(o.duration),
        responsibilities: text(o.responsibilities || o.description),
        skillsUsed: Array.isArray(o.skillsUsed) ? o.skillsUsed.join(', ') : text(o.skillsUsed),
        achievements: text(o.achievements),
      };
    }),
    certifications,
    trainingWorkshops: parseArr(input.trainingWorkshops, (item, idx) => {
      const o = item && typeof item === 'object' ? item : { title: String(item || '') };
      return {
        id: text(o.id, `train_${idx + 1}`),
        title: text(o.title || o.name),
        organization: text(o.organization || o.issuer),
        duration: text(o.duration || o.year),
        description: text(o.description),
      };
    }),
    achievements,
    positions,
    extracurricular: parseArr(input.extracurricular, (item, idx) => {
      const o = item && typeof item === 'object' ? item : { title: String(item || '') };
      return {
        id: text(o.id, `extra_${idx + 1}`),
        title: text(o.title || o.activity),
        role: text(o.role),
        year: text(o.year),
        description: text(o.description),
      };
    }),
    languages,
    additionalInfo: text(input.additionalInfo),
    customSections: Array.isArray(input.customSections)
      ? input.customSections.map((cs, idx) => ({
          id: text(cs?.id, `custom_${idx + 1}`),
          title: text(cs?.title),
          content: text(cs?.content),
        }))
      : [],
    hiddenSections: Array.isArray(input.hiddenSections)
      ? input.hiddenSections.map((k) => text(k)).filter(Boolean)
      : [],
    sectionOrder,
    style: {
      template: text(styleIn.template || input.template, 'ats-classic'),
      fontFamily: text(styleIn.fontFamily, 'sans'),
      fontSize: text(styleIn.fontSize, '12'),
      accentColor: text(styleIn.accentColor, '#20245B'),
      pageMode: text(styleIn.pageMode, 'auto'),
      atsFriendly: styleIn.atsFriendly !== false,
    },
  };
}

export function computeResumeCompleteness(data = {}) {
  const r = data || {};
  const p = r.personalInfo || {};
  const checks = {
    personalInfo: Boolean(p.fullName && p.email && p.phone),
    objective: Boolean(r.objective && r.objective.trim().length >= 20),
    summary: Boolean(r.summary && r.summary.trim().length >= 25),
    education: Array.isArray(r.education) && r.education.some((e) => e.course && e.institution),
    technicalSkills: Array.isArray(r.technicalSkills) && r.technicalSkills.length >= 2,
    softSkills: Array.isArray(r.softSkills) && r.softSkills.length >= 1,
    projects: Array.isArray(r.projects) && r.projects.some((pr) => pr.title && pr.description),
    internships: Array.isArray(r.internships) && r.internships.some((x) => x.organization || x.role),
    workExperience: Array.isArray(r.workExperience) && r.workExperience.some((x) => x.organization || x.role),
    certifications: Array.isArray(r.certifications) && r.certifications.some((c) => c.name),
    trainingWorkshops: Array.isArray(r.trainingWorkshops) && r.trainingWorkshops.some((w) => w.title || w.organization),
    achievements: Array.isArray(r.achievements) && r.achievements.some((a) => a.title),
    positions: Array.isArray(r.positions) && r.positions.some((pos) => pos.title),
    extracurricular: Array.isArray(r.extracurricular) && r.extracurricular.some((ex) => ex.title),
    languages: Array.isArray(r.languages) && r.languages.some((l) => l.name),
    additionalInfo: Boolean(r.additionalInfo?.trim() || (r.customSections || []).some((c) => c.title && c.content)),
  };
  const coreKeys = ['personalInfo', 'summary', 'education', 'technicalSkills', 'softSkills', 'projects'];
  const coreDone = coreKeys.filter((k) => checks[k]).length;
  const bonusDone = Math.min(2, ['objective', 'internships', 'workExperience', 'certifications', 'trainingWorkshops', 'achievements', 'positions', 'extracurricular', 'languages', 'additionalInfo'].filter((k) => checks[k]).length);
  const percentage = Math.min(100, Math.round(((coreDone + bonusDone * 0.5) / 7) * 100));
  return { percentage, sectionDone: checks };
}

/**
 * Applies a single AI suggestion to ONLY the targeted field in ResumeData.
 * Never mutates other fields.
 */
export function applyIssueSuggestion(resumeData, issue) {
  const clone = JSON.parse(JSON.stringify(resumeData));
  const suggestion = text(issue?.suggestedCorrection);
  if (!suggestion) return clone;

  const path = String(issue.fieldPath || issue.sectionKey || '');
  const parts = path.split('.').filter(Boolean);

  if (parts[0] === 'summary') {
    clone.summary = suggestion;
    return clone;
  }
  if (parts[0] === 'additionalInfo') {
    clone.additionalInfo = suggestion;
    return clone;
  }
  if (parts[0] === 'personalInfo' && parts[1] && clone.personalInfo && parts[1] in clone.personalInfo) {
    clone.personalInfo[parts[1]] = suggestion;
    return clone;
  }
  if ((parts[0] === 'technicalSkills' || parts[0] === 'softSkills') && suggestion) {
    clone[parts[0]] = suggestion
      .split(/[,;\n]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    return clone;
  }
  if (Array.isArray(clone[parts[0]])) {
    const idx = Number(parts[1]);
    const subKey = parts[2];
    if (Number.isInteger(idx) && clone[parts[0]][idx]) {
      if (subKey && subKey in clone[parts[0]][idx]) {
        clone[parts[0]][idx][subKey] = suggestion;
        return clone;
      }
      if ('description' in clone[parts[0]][idx]) {
        clone[parts[0]][idx].description = suggestion;
        return clone;
      }
      if ('responsibilities' in clone[parts[0]][idx]) {
        clone[parts[0]][idx].responsibilities = suggestion;
        return clone;
      }
    } else if (clone[parts[0]].length === 1) {
      const first = clone[parts[0]][0];
      if (subKey && subKey in first) first[subKey] = suggestion;
      else if ('description' in first) first.description = suggestion;
      else if ('responsibilities' in first) first.responsibilities = suggestion;
      return clone;
    }
  }

  // Safe fallback based on sectionKey when fieldPath is generic
  if (issue.sectionKey === 'summary') clone.summary = suggestion;
  else if (issue.sectionKey === 'additionalInfo') clone.additionalInfo = suggestion;
  else if (issue.sectionKey === 'projects' && clone.projects[0]) clone.projects[0].description = suggestion;
  else if (issue.sectionKey === 'internships' && clone.internships[0]) clone.internships[0].responsibilities = suggestion;

  return clone;
}
