const { createClient, generateAIJson, resolveModel } = require("./geminiClient");

const TEMPLATE_IDS = [
  "ats-classic",
  "fresh-start",
  "tech-edge",
  "executive",
  "data-pro",
  "creative-flow",
  "academic-plus",
  "career-launch",
  "modern-edge",
  "minimal-one",
];

const SECTION_KEYS = [
  "personalInfo",
  "summary",
  "education",
  "technicalSkills",
  "softSkills",
  "projects",
  "internships",
  "certifications",
  "achievements",
  "positions",
  "languages",
  "additionalInfo",
];

function asText(value, fallback = "") {
  if (value === null || value === undefined) return fallback;
  return String(value).trim();
}

function toStringArray(value) {
  if (Array.isArray(value)) {
    return value.map((v) => String(v || "").trim()).filter(Boolean);
  }
  if (typeof value === "string") {
    return value
      .split(/[,;\n]+/)
      .map((s) => s.trim())
      .filter(Boolean);
  }
  return [];
}

function normalizeStructuredResume(raw = {}, fallbackProfile = {}, fallbackUser = {}) {
  const input = raw && typeof raw === "object" ? raw : {};
  const p = input.personalInfo && typeof input.personalInfo === "object" ? input.personalInfo : {};
  const prof = fallbackProfile && typeof fallbackProfile === "object" ? fallbackProfile : {};
  const usr = fallbackUser && typeof fallbackUser === "object" ? fallbackUser : {};

  const legacyEducation = input.course || input.college || input.cgpa || input.graduationYear
    ? [
        {
          id: "edu_1",
          course: asText(input.course),
          institution: asText(input.college || ""),
          specialization: asText(input.specialization),
          startYear: "",
          endYear: asText(input.graduationYear),
          cgpa: asText(input.cgpa),
        },
      ]
    : [];

  const educationSource = Array.isArray(input.education) && input.education.length
    ? input.education
    : legacyEducation.length
      ? legacyEducation
      : prof.course || prof.collegeName
        ? [
            {
              id: "edu_1",
              course: asText(prof.course),
              institution: asText(prof.collegeName || ""),
              specialization: asText(prof.specialization),
              startYear: "",
              endYear: asText(prof.graduationYear),
              cgpa: asText(prof.currentCGPA ?? prof.graduationPercentage),
            },
          ]
        : [];

  const parseLinesToObjects = (val, mapper) => {
    if (Array.isArray(val)) return val.map(mapper);
    if (typeof val === "string" && val.trim()) {
      return val
        .split("\n")
        .map((l) => l.trim())
        .filter(Boolean)
        .map((line, i) => mapper(line, i));
    }
    return [];
  };

  const projects = parseLinesToObjects(
    input.projects !== undefined ? input.projects : prof.projects,
    (item, idx) => {
      if (typeof item === "string") {
        const [title, ...rest] = item.split(/\s+—\s+|\s+-\s+/);
        return {
          id: `proj_${idx + 1}`,
          title: asText(title),
          description: asText(rest.join(" - ")),
          technologies: "",
          contribution: "",
          duration: "",
          link: "",
        };
      }
      const o = item || {};
      return {
        id: asText(o.id, `proj_${idx + 1}`),
        title: asText(o.title || o.name),
        description: asText(o.description),
        technologies: Array.isArray(o.technologies)
          ? o.technologies.join(", ")
          : Array.isArray(o.techStack)
            ? o.techStack.join(", ")
            : asText(o.technologies || o.techStack),
        contribution: asText(o.contribution),
        duration: asText(o.duration),
        link: asText(o.link || o.githubUrl || o.liveUrl),
      };
    }
  ).filter((item) => item.title || item.description || item.contribution);

  const internships = parseLinesToObjects(
    input.internships !== undefined ? input.internships : prof.internships,
    (item, idx) => {
      if (typeof item === "string") {
        const [role, org, ...rest] = item.split(/\s+—\s+|\s+-\s+/);
        return {
          id: `exp_${idx + 1}`,
          organization: asText(org),
          role: asText(role),
          duration: "",
          responsibilities: asText(rest.join(" - ")),
          skillsUsed: "",
          achievements: "",
        };
      }
      const o = item || {};
      return {
        id: asText(o.id, `exp_${idx + 1}`),
        organization: asText(o.organization || o.company),
        role: asText(o.role || o.title),
        duration: asText(o.duration),
        responsibilities: asText(o.responsibilities || o.description),
        skillsUsed: Array.isArray(o.skillsUsed) ? o.skillsUsed.join(", ") : asText(o.skillsUsed),
        achievements: asText(o.achievements),
      };
    }
  ).filter((item) => item.organization || item.role || item.responsibilities);

  const certifications = parseLinesToObjects(
    input.certifications !== undefined ? input.certifications : prof.certifications,
    (item, idx) => {
      if (typeof item === "string") {
        const [name, issuer, year] = item.split(/\s+—\s+|\s+-\s+/);
        return {
          id: `cert_${idx + 1}`,
          name: asText(name),
          issuer: asText(issuer),
          year: asText(year),
          link: "",
        };
      }
      const o = item || {};
      return {
        id: asText(o.id, `cert_${idx + 1}`),
        name: asText(o.name || o.title),
        issuer: asText(o.issuer),
        year: asText(o.year || (o.issueDate ? String(o.issueDate).slice(0, 4) : "")),
        link: asText(o.link || o.credentialUrl),
      };
    }
  ).filter((item) => item.name || item.issuer);

  const achievements = parseLinesToObjects(input.achievements, (item, idx) => {
    if (typeof item === "string") {
      return { id: `ach_${idx + 1}`, title: asText(item), description: "", year: "" };
    }
    const o = item || {};
    return {
      id: asText(o.id, `ach_${idx + 1}`),
      title: asText(o.title || o.name),
      description: asText(o.description),
      year: asText(o.year),
    };
  }).filter((item) => item.title || item.description);

  const positions = parseLinesToObjects(input.positions, (item, idx) => {
    if (typeof item === "string") {
      return { id: `pos_${idx + 1}`, title: asText(item), organization: "", duration: "", description: "" };
    }
    const o = item || {};
    return {
      id: asText(o.id, `pos_${idx + 1}`),
      title: asText(o.title || o.role),
      organization: asText(o.organization),
      duration: asText(o.duration),
      description: asText(o.description),
    };
  }).filter((item) => item.title || item.organization || item.description);

  const languages = parseLinesToObjects(input.languages, (item, idx) => {
    if (typeof item === "string") {
      return { id: `lang_${idx + 1}`, name: asText(item), proficiency: "Proficient" };
    }
    const o = item || {};
    return {
      id: asText(o.id, `lang_${idx + 1}`),
      name: asText(o.name || o.language),
      proficiency: asText(o.proficiency, "Proficient"),
    };
  }).filter((item) => item.name);

  const workExperience = parseLinesToObjects(input.workExperience, (item, idx) => {
    const o = item && typeof item === "object" ? item : { role: String(item || "") };
    return {
      id: asText(o.id, `work_${idx + 1}`),
      organization: asText(o.organization || o.company),
      role: asText(o.role || o.title),
      duration: asText(o.duration),
      responsibilities: asText(o.responsibilities || o.description),
      skillsUsed: Array.isArray(o.skillsUsed) ? o.skillsUsed.join(", ") : asText(o.skillsUsed),
      achievements: asText(o.achievements),
    };
  }).filter((item) => item.organization || item.role || item.responsibilities);

  const trainingWorkshops = parseLinesToObjects(input.trainingWorkshops, (item, idx) => {
    const o = item && typeof item === "object" ? item : { title: String(item || "") };
    return {
      id: asText(o.id, `train_${idx + 1}`),
      title: asText(o.title || o.name),
      organization: asText(o.organization || o.issuer),
      duration: asText(o.duration || o.year),
      description: asText(o.description),
    };
  }).filter((item) => item.title || item.organization);

  const extracurricular = parseLinesToObjects(input.extracurricular, (item, idx) => {
    const o = item && typeof item === "object" ? item : { title: String(item || "") };
    return {
      id: asText(o.id, `extra_${idx + 1}`),
      title: asText(o.title || o.activity),
      role: asText(o.role),
      year: asText(o.year),
      description: asText(o.description),
    };
  }).filter((item) => item.title || item.description);

  const defaultOrder = [
    "objective",
    "summary",
    "education",
    "technicalSkills",
    "softSkills",
    "projects",
    "internships",
    "workExperience",
    "certifications",
    "trainingWorkshops",
    "achievements",
    "positions",
    "extracurricular",
    "languages",
    "additionalInfo",
  ];

  const incomingOrder = Array.isArray(input.sectionOrder) ? input.sectionOrder.filter((k) => defaultOrder.includes(k)) : [];
  const sectionOrder = [...incomingOrder, ...defaultOrder.filter((k) => !incomingOrder.includes(k))];

  const styleIn = input.style && typeof input.style === "object" ? input.style : {};

  return {
    personalInfo: {
      fullName: asText(p.fullName ?? input.name ?? prof.fullName ?? usr.name),
      email: asText(p.email ?? input.email ?? usr.email),
      phone: asText(p.phone ?? input.phone ?? prof.phone ?? usr.phone),
      location: asText(p.location ?? input.location ?? ([prof.city, prof.state].filter(Boolean).join(", ") || "Jalandhar, Punjab")),
      linkedin: asText(p.linkedin ?? input.linkedin ?? prof.linkedinUrl),
      github: asText(p.github ?? input.github ?? prof.githubUrl),
      portfolio: asText(p.portfolio ?? input.portfolio ?? prof.portfolioUrl),
      professionalTitle: asText(p.professionalTitle ?? input.professionalTitle),
    },
    objective: asText(input.objective),
    summary: asText(input.summary ?? prof.professionalSummary),
    education: educationSource.map((e, idx) => ({
      id: asText(e.id, `edu_${idx + 1}`),
      course: asText(e.course || e.degree),
      institution: asText(e.institution || e.college || ""),
      specialization: asText(e.specialization),
      startYear: asText(e.startYear),
      endYear: asText(e.endYear || e.graduationYear),
      cgpa: asText(e.cgpa || e.percentage),
      relevantCoursework: asText(e.relevantCoursework),
      description: asText(e.description),
    })),
    technicalSkills: toStringArray(
      input.technicalSkills !== undefined
        ? input.technicalSkills
        : input.skills !== undefined
          ? input.skills
          : [...(prof.technicalSkills || []), ...(prof.programmingLanguages || [])]
    ),
    softSkills: toStringArray(input.softSkills !== undefined ? input.softSkills : prof.softSkills),
    projects,
    internships,
    workExperience,
    certifications,
    trainingWorkshops,
    achievements,
    positions,
    extracurricular,
    languages,
    additionalInfo: asText(input.additionalInfo),
    customSections: Array.isArray(input.customSections)
      ? input.customSections
          .map((cs, idx) => ({
            id: asText(cs?.id, `custom_${idx + 1}`),
            title: asText(cs?.title),
            content: asText(cs?.content),
          }))
          .filter((cs) => cs.title || cs.content)
      : [],
    hiddenSections: Array.isArray(input.hiddenSections)
      ? input.hiddenSections.map((k) => asText(k)).filter(Boolean)
      : [],
    sectionOrder,
    style: {
      template: asText(styleIn.template || input.template, "ats-classic"),
      fontFamily: asText(styleIn.fontFamily, "sans"),
      fontSize: asText(styleIn.fontSize, "12"),
      accentColor: asText(styleIn.accentColor, "#20245B"),
      pageMode: asText(styleIn.pageMode, "auto"),
      atsFriendly: styleIn.atsFriendly !== false,
    },
  };
}

function computeDeterministicChecks(resumeData = null, rawText = "") {
  const r = resumeData ? normalizeStructuredResume(resumeData) : null;
  if (!r) {
    const clean = String(rawText || "").trim();
    const wordCount = clean ? clean.split(/\s+/).length : 0;
    const hasEmail = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i.test(clean);
    const hasPhone = /(\+?\d[\d\s-]{8,14}\d)/.test(clean);
    const hasEdu = /\b(B\.?Tech|BCA|MCA|B\.?Sc|M\.?Sc|B\.?Com|BBA|MBA|Bachelor|Master|University|College|CGPA|GPA)\b/i.test(clean);
    const hasSkills = /\b(Skills|Technologies|Python|Java|JavaScript|React|SQL|HTML|CSS|Excel)\b/i.test(clean);
    const hasProjects = /\b(Project|Built|Developed|Implemented|GitHub)\b/i.test(clean);
    const checks = [hasEmail, hasPhone, hasEdu, hasSkills, hasProjects, wordCount >= 120];
    const completenessPct = Math.round((checks.filter(Boolean).length / checks.length) * 100);
    return {
      completenessPct,
      wordCount,
      completedSections: [
        ...(hasEmail || hasPhone ? ["Contact Information"] : []),
        ...(hasEdu ? ["Education"] : []),
        ...(hasSkills ? ["Skills"] : []),
        ...(hasProjects ? ["Projects"] : []),
      ],
      missingSections: [
        ...(!hasEmail ? ["Email Address"] : []),
        ...(!hasPhone ? ["Phone Number"] : []),
        ...(!hasEdu ? ["Education"] : []),
        ...(!hasSkills ? ["Technical Skills"] : []),
        ...(!hasProjects ? ["Projects"] : []),
      ],
    };
  }

  const completedSections = [];
  const missingSections = [];
  const optionalSections = ["internships", "certifications", "achievements", "positions", "languages", "additionalInfo"];

  const hasContact = Boolean(r.personalInfo.fullName && r.personalInfo.email && r.personalInfo.phone);
  if (hasContact) completedSections.push("Personal Information");
  else missingSections.push("Personal Information");

  if (r.summary && r.summary.length >= 25) completedSections.push("Professional Summary");
  else missingSections.push("Professional Summary");

  if (r.education.some((e) => e.course && e.institution)) completedSections.push("Education");
  else missingSections.push("Education");

  if (r.technicalSkills.length >= 2) completedSections.push("Technical Skills");
  else missingSections.push("Technical Skills");

  if (r.softSkills.length >= 1) completedSections.push("Soft Skills");
  else missingSections.push("Soft Skills");

  if (r.projects.some((p) => p.title && p.description)) completedSections.push("Projects");
  else missingSections.push("Projects");

  if (r.internships.length) completedSections.push("Internship / Work Experience");
  if (r.certifications.length) completedSections.push("Certifications");
  if (r.achievements.length) completedSections.push("Achievements");
  if (r.positions.length) completedSections.push("Positions of Responsibility");
  if (r.languages.length) completedSections.push("Languages");

  const coreCount = 6;
  const coreDone = [
    hasContact,
    Boolean(r.summary && r.summary.length >= 25),
    r.education.some((e) => e.course && e.institution),
    r.technicalSkills.length >= 2,
    r.softSkills.length >= 1,
    r.projects.some((p) => p.title && p.description),
  ].filter(Boolean).length;
  const bonusDone = Math.min(2, [r.internships.length, r.certifications.length, r.achievements.length, r.positions.length, r.languages.length].filter((n) => n > 0).length);
  const completenessPct = Math.round(((coreDone + bonusDone * 0.5) / (coreCount + 1)) * 100);

  return {
    completenessPct: Math.min(100, completenessPct),
    completedSections,
    missingSections,
    optionalSections,
  };
}

function serializeResumeForPrompt(resumeData) {
  return JSON.stringify(
    {
      personalInfo: resumeData.personalInfo,
      summary: resumeData.summary,
      education: resumeData.education,
      technicalSkills: resumeData.technicalSkills,
      softSkills: resumeData.softSkills,
      projects: resumeData.projects,
      internships: resumeData.internships,
      certifications: resumeData.certifications,
      achievements: resumeData.achievements,
      positions: resumeData.positions,
      languages: resumeData.languages,
      additionalInfo: resumeData.additionalInfo,
    },
    null,
    2
  );
}

const RESUME_DATA_SCHEMA = (Type) => ({
  type: Type.OBJECT,
  properties: {
    personalInfo: {
      type: Type.OBJECT,
      properties: {
        fullName: { type: Type.STRING },
        email: { type: Type.STRING },
        phone: { type: Type.STRING },
        location: { type: Type.STRING },
        linkedin: { type: Type.STRING },
        github: { type: Type.STRING },
        portfolio: { type: Type.STRING },
        professionalTitle: { type: Type.STRING },
      },
      required: ["fullName", "email", "phone", "location", "linkedin", "github", "portfolio", "professionalTitle"],
    },
    summary: { type: Type.STRING },
    education: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          course: { type: Type.STRING },
          institution: { type: Type.STRING },
          specialization: { type: Type.STRING },
          startYear: { type: Type.STRING },
          endYear: { type: Type.STRING },
          cgpa: { type: Type.STRING },
        },
        required: ["course", "institution", "specialization", "startYear", "endYear", "cgpa"],
      },
    },
    technicalSkills: { type: Type.ARRAY, items: { type: Type.STRING } },
    softSkills: { type: Type.ARRAY, items: { type: Type.STRING } },
    projects: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          title: { type: Type.STRING },
          description: { type: Type.STRING },
          technologies: { type: Type.STRING },
          contribution: { type: Type.STRING },
          link: { type: Type.STRING },
        },
        required: ["title", "description", "technologies", "contribution", "link"],
      },
    },
    internships: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          organization: { type: Type.STRING },
          role: { type: Type.STRING },
          duration: { type: Type.STRING },
          responsibilities: { type: Type.STRING },
          achievements: { type: Type.STRING },
        },
        required: ["organization", "role", "duration", "responsibilities", "achievements"],
      },
    },
    certifications: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          name: { type: Type.STRING },
          issuer: { type: Type.STRING },
          year: { type: Type.STRING },
          link: { type: Type.STRING },
        },
        required: ["name", "issuer", "year", "link"],
      },
    },
    achievements: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          title: { type: Type.STRING },
          description: { type: Type.STRING },
          year: { type: Type.STRING },
        },
        required: ["title", "description", "year"],
      },
    },
    positions: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          title: { type: Type.STRING },
          organization: { type: Type.STRING },
          duration: { type: Type.STRING },
          description: { type: Type.STRING },
        },
        required: ["title", "organization", "duration", "description"],
      },
    },
    languages: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          name: { type: Type.STRING },
          proficiency: { type: Type.STRING },
        },
        required: ["name", "proficiency"],
      },
    },
    additionalInfo: { type: Type.STRING },
  },
  required: [
    "personalInfo",
    "summary",
    "education",
    "technicalSkills",
    "softSkills",
    "projects",
    "internships",
    "certifications",
    "achievements",
    "positions",
    "languages",
    "additionalInfo",
  ],
});

async function analyzeResumeWithGemini({ resumeData = null, rawText = "", targetRole = "" }) {
  const { Type } = await createClient();
  const normalized = resumeData ? normalizeStructuredResume(resumeData) : null;

  const systemInstruction = `You are a senior campus placement resume reviewer and ATS analyst.
Analyze ONLY the actual resume content provided. Never invent fake project outcomes, percentages, work experience, employers, or skills not provided by the student.

Rules:
1. Evaluate the real content entered by the student across ATS compatibility, completeness, professional summary quality, skills, education, projects, internships/experience, grammar & spelling, formatting/readability, repetition, weak/unclear sentences, and missing keywords.
2. estimatedAtsScore must be realistic (0-100) based on the actual content entered. Empty or very sparse resumes should score low; well-detailed resumes score higher.
3. For "issues", list EVERY concrete mistake, weak phrasing, typo, missing detail, or vague statement actually found in the student's resume.
   - "sectionKey" MUST be one of: personalInfo, summary, education, technicalSkills, softSkills, projects, internships, certifications, achievements, positions, languages, additionalInfo.
   - "fieldPath" MUST specify the exact path when applicable, such as:
     - "summary"
     - "personalInfo.professionalTitle" or "personalInfo.linkedin"
     - "projects.0.description" or "projects.0.contribution" (using 0-based index)
     - "internships.0.responsibilities" or "internships.0.achievements"
     - "education.0.cgpa"
     - "technicalSkills" or "softSkills"
   - "originalText" MUST quote the exact text or value present in the student's resume (or "(Missing)" if empty).
   - "suggestedCorrection" MUST improve wording/grammar/clarity using ONLY facts supported by the student's actual resume. If a section is missing facts (like a missing URL or metric), advise what the student should add rather than fabricating fake numbers or URLs.
   - "severity" MUST be "High", "Medium", or "Low".
   - "issueCategory" MUST be one of: "grammar_spelling" (Grammar or spelling errors), "weak_wording" (Weak professional wording), "missing_info" (Missing information or improvement opportunity).
   - "improvementExplanation" MUST clearly explain what changed in the suggested correction and why it improves clarity/ATS alignment.
4. For "sectionScores", cover the core resume sections with status "good", "optional", "needs_improvement", or "critical".
5. For "recommendedTemplates", recommend 2-3 templateIds ONLY from: ${TEMPLATE_IDS.join(", ")}.
6. Provide "scoreExplanation" clearly explaining WHY the Estimated ATS Score was given based on the actual content.`;

  const userPrompt = normalized
    ? `Target Role: ${targetRole || normalized.personalInfo.professionalTitle || "Campus Placement / Entry-Level"}

Structured Resume Content:
${serializeResumeForPrompt(normalized)}`
    : `Target Role: ${targetRole || "Campus Placement / Entry-Level"}

Extracted Resume Text:
${String(rawText || "").slice(0, 16000)}`;

  const cardSchema = {
    type: Type.OBJECT,
    properties: {
      score: { type: Type.INTEGER },
      status: { type: Type.STRING },
      feedback: { type: Type.STRING },
    },
    required: ["score", "status", "feedback"],
  };

  const schema = {
    type: Type.OBJECT,
    properties: {
      estimatedAtsScore: { type: Type.INTEGER },
      scoreExplanation: { type: Type.STRING },
      completenessScore: { type: Type.INTEGER },
      grammarScore: { type: Type.INTEGER },
      grammarReview: { type: Type.STRING },
      professionalWritingScore: { type: Type.INTEGER },
      readabilityScore: { type: Type.INTEGER },
      overallVerdict: { type: Type.STRING },
      analysisCards: {
        type: Type.OBJECT,
        properties: {
          summaryQuality: cardSchema,
          skillsAnalysis: cardSchema,
          educationAnalysis: cardSchema,
          projectsQuality: cardSchema,
          experienceAnalysis: cardSchema,
          formattingReadability: cardSchema,
        },
        required: [
          "summaryQuality",
          "skillsAnalysis",
          "educationAnalysis",
          "projectsQuality",
          "experienceAnalysis",
          "formattingReadability",
        ],
      },
      sectionScores: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            sectionKey: { type: Type.STRING },
            sectionLabel: { type: Type.STRING },
            status: { type: Type.STRING },
            score: { type: Type.INTEGER },
            feedback: { type: Type.STRING },
          },
          required: ["sectionKey", "sectionLabel", "status", "score", "feedback"],
        },
      },
      missingImportantSections: { type: Type.ARRAY, items: { type: Type.STRING } },
      weakOrUnclearSentences: { type: Type.ARRAY, items: { type: Type.STRING } },
      repeatedInformation: { type: Type.ARRAY, items: { type: Type.STRING } },
      grammarAndSpellingIssues: { type: Type.ARRAY, items: { type: Type.STRING } },
      missingRelevantKeywords: { type: Type.ARRAY, items: { type: Type.STRING } },
      recommendedTemplates: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            templateId: { type: Type.STRING },
            templateName: { type: Type.STRING },
            reason: { type: Type.STRING },
          },
          required: ["templateId", "templateName", "reason"],
        },
      },
      smartSectionSuggestions: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            sectionKey: { type: Type.STRING },
            title: { type: Type.STRING },
            reason: { type: Type.STRING },
          },
          required: ["sectionKey", "title", "reason"],
        },
      },
      careerReadinessInsights: { type: Type.ARRAY, items: { type: Type.STRING } },
      issues: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            sectionKey: { type: Type.STRING },
            sectionLabel: { type: Type.STRING },
            fieldPath: { type: Type.STRING },
            originalText: { type: Type.STRING },
            problemIdentified: { type: Type.STRING },
            whyItIsAProblem: { type: Type.STRING },
            suggestedCorrection: { type: Type.STRING },
            improvementExplanation: { type: Type.STRING },
            issueCategory: { type: Type.STRING },
            severity: { type: Type.STRING },
          },
          required: [
            "sectionKey",
            "sectionLabel",
            "fieldPath",
            "originalText",
            "problemIdentified",
            "whyItIsAProblem",
            "suggestedCorrection",
            "improvementExplanation",
            "issueCategory",
            "severity",
          ],
        },
      },
    },
    required: [
      "estimatedAtsScore",
      "scoreExplanation",
      "completenessScore",
      "grammarScore",
      "grammarReview",
      "professionalWritingScore",
      "readabilityScore",
      "overallVerdict",
      "analysisCards",
      "sectionScores",
      "missingImportantSections",
      "weakOrUnclearSentences",
      "repeatedInformation",
      "grammarAndSpellingIssues",
      "missingRelevantKeywords",
      "recommendedTemplates",
      "smartSectionSuggestions",
      "careerReadinessInsights",
      "issues",
    ],
  };

  const parsed = await generateAIJson(systemInstruction, userPrompt, schema);
  const clamp = (n) => Math.max(0, Math.min(100, Math.round(Number(n) || 0)));

  const normalizeSeverity = (sev) => {
    const s = String(sev || "").toLowerCase();
    if (s.includes("high") || s.includes("critical")) return "High";
    if (s.includes("low")) return "Low";
    return "Medium";
  };

  const normalizeCategory = (cat, severity) => {
    const c = String(cat || "").toLowerCase();
    if (c.includes("grammar") || c.includes("spell")) return "grammar_spelling";
    if (c.includes("missing") || c.includes("opportunity")) return "missing_info";
    if (c.includes("weak")) return "weak_wording";
    if (severity === "High") return "grammar_spelling";
    if (severity === "Low") return "missing_info";
    return "weak_wording";
  };

  const issues = (Array.isArray(parsed.issues) ? parsed.issues : []).map((iss, idx) => {
    const severity = normalizeSeverity(iss.severity);
    const issueCategory = normalizeCategory(iss.issueCategory, severity);
    const sectionKey = SECTION_KEYS.includes(iss.sectionKey) ? iss.sectionKey : "summary";
    const highlightColor =
      issueCategory === "grammar_spelling" ? "red" : issueCategory === "weak_wording" ? "orange" : "yellow";
    return {
      id: `issue_${idx + 1}`,
      sectionKey,
      sectionLabel: asText(iss.sectionLabel, sectionKey),
      fieldPath: asText(iss.fieldPath, sectionKey),
      originalText: asText(iss.originalText),
      problemIdentified: asText(iss.problemIdentified),
      whyItIsAProblem: asText(iss.whyItIsAProblem),
      suggestedCorrection: asText(iss.suggestedCorrection),
      improvementExplanation: asText(iss.improvementExplanation, asText(iss.whyItIsAProblem)),
      issueCategory,
      severity,
      highlightColor,
    };
  });

  const normalizeCard = (c = {}) => ({
    score: clamp(c.score),
    status: ["good", "optional", "needs_improvement", "critical"].includes(String(c.status))
      ? String(c.status)
      : clamp(c.score) >= 75
        ? "good"
        : clamp(c.score) >= 50
          ? "needs_improvement"
          : "critical",
    feedback: asText(c.feedback),
  });

  const cards = parsed.analysisCards || {};

  const deterministic = computeDeterministicChecks(normalized, rawText);
  const analysedAt = new Date().toISOString();

  return {
    analysedAt,
    analysisMetadata: {
      analysedAt,
      model: resolveModel(),
      scoringCriteriaVersion: "2.0",
      targetRole: targetRole || "Campus Placement / Entry-Level",
    },
    estimatedAtsScore: clamp(parsed.estimatedAtsScore),
    scoreExplanation: asText(parsed.scoreExplanation, asText(parsed.overallVerdict)),
    atsDisclaimer:
      "This ATS score combines deterministic completeness checks and Gemini content analysis. It is an estimate and does not guarantee compatibility with any specific employer's Applicant Tracking System.",
    completenessScore: clamp(parsed.completenessScore ?? deterministic.completenessPct),
    deterministicChecks: deterministic,
    grammarScore: clamp(parsed.grammarScore ?? parsed.readabilityScore),
    grammarReview: asText(parsed.grammarReview),
    professionalWritingScore: clamp(parsed.professionalWritingScore ?? parsed.completenessScore),
    readabilityScore: clamp(parsed.readabilityScore),
    overallVerdict: asText(parsed.overallVerdict),
    analysisCards: {
      summaryQuality: normalizeCard(cards.summaryQuality),
      skillsAnalysis: normalizeCard(cards.skillsAnalysis),
      educationAnalysis: normalizeCard(cards.educationAnalysis),
      projectsQuality: normalizeCard(cards.projectsQuality),
      experienceAnalysis: normalizeCard(cards.experienceAnalysis),
      formattingReadability: normalizeCard(cards.formattingReadability),
    },
    sectionScores: (Array.isArray(parsed.sectionScores) ? parsed.sectionScores : []).map((s) => ({
      sectionKey: SECTION_KEYS.includes(s.sectionKey) ? s.sectionKey : "summary",
      sectionLabel: asText(s.sectionLabel, s.sectionKey),
      status: ["good", "optional", "needs_improvement", "critical"].includes(String(s.status))
        ? String(s.status)
        : "needs_improvement",
      score: clamp(s.score),
      feedback: asText(s.feedback),
    })),
    missingImportantSections: toStringArray(parsed.missingImportantSections),
    weakOrUnclearSentences: toStringArray(parsed.weakOrUnclearSentences),
    repeatedInformation: toStringArray(parsed.repeatedInformation),
    grammarAndSpellingIssues: toStringArray(parsed.grammarAndSpellingIssues),
    missingRelevantKeywords: toStringArray(parsed.missingRelevantKeywords),
    recommendedTemplates: (Array.isArray(parsed.recommendedTemplates) ? parsed.recommendedTemplates : []).filter((t) =>
      TEMPLATE_IDS.includes(t.templateId)
    ),
    smartSectionSuggestions: Array.isArray(parsed.smartSectionSuggestions) ? parsed.smartSectionSuggestions : [],
    careerReadinessInsights: toStringArray(parsed.careerReadinessInsights),
    issues,
  };
}

async function generateReferenceResumeWithGemini({
  resumeData,
  analysisResult = null,
  studentProfile = null,
  user = null,
  targetRole = "",
}) {
  const { Type } = await createClient();
  const normalized = normalizeStructuredResume(resumeData, studentProfile || {}, user || {});

  const systemInstruction = `You are a professional resume writer creating an improved "AI Reference Resume" to demonstrate how the student's existing resume can look after fixing mistakes and polishing wording.

CRITICAL TRUTHFULNESS RULES:
- Preserve ALL genuine student information (name, email, phone, institution, course, CGPA/grades, graduation years, actual project titles, actual technologies, real internships/organizations, real certifications, real achievements).
- Improve grammar, spelling, sentence structure, action verbs, professional summary clarity, skills categorization/ordering, and project/internship descriptions.
- NEVER invent fake work experience, fake employers, fake metrics/numbers (like "improved performance by 45%" unless provided by the student), fake certifications, or skills the student did not provide.
- If a section was empty in the original resume and not present in the student profile, keep it empty rather than fabricating entries.
- Provide a clear summary of improvements and section-by-section change explanations.`;

  const userPrompt = `Target Role: ${targetRole || normalized.personalInfo.professionalTitle || "Campus Placement"}

Original Resume Data:
${serializeResumeForPrompt(normalized)}

${analysisResult ? `AI Analysis Issues Found:\n${JSON.stringify(analysisResult.issues || [], null, 2)}` : ""}
${studentProfile ? `Verified Student Profile Details:\n${JSON.stringify({
  fullName: studentProfile.fullName,
  course: studentProfile.course,
  specialization: studentProfile.specialization,
  currentCGPA: studentProfile.currentCGPA,
  technicalSkills: studentProfile.technicalSkills,
  softSkills: studentProfile.softSkills,
  programmingLanguages: studentProfile.programmingLanguages,
  projects: studentProfile.projects,
  certifications: studentProfile.certifications,
}, null, 2)}` : ""}`;

  const schema = {
    type: Type.OBJECT,
    properties: {
      referenceResume: RESUME_DATA_SCHEMA(Type),
      improvementsSummary: { type: Type.ARRAY, items: { type: Type.STRING } },
      sectionChanges: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            sectionKey: { type: Type.STRING },
            sectionLabel: { type: Type.STRING },
            whatChanged: { type: Type.STRING },
          },
          required: ["sectionKey", "sectionLabel", "whatChanged"],
        },
      },
    },
    required: ["referenceResume", "improvementsSummary", "sectionChanges"],
  };

  const parsed = await generateAIJson(systemInstruction, userPrompt, schema);
  const referenceResume = normalizeStructuredResume(parsed.referenceResume || {}, studentProfile || {}, user || {});
  referenceResume.sectionOrder = normalized.sectionOrder;
  referenceResume.style = normalized.style;

  return {
    referenceResume,
    improvementsSummary: toStringArray(parsed.improvementsSummary),
    sectionChanges: Array.isArray(parsed.sectionChanges) ? parsed.sectionChanges : [],
    generatedAt: new Date().toISOString(),
  };
}

async function generateResumeFromProfileWithGemini({ profileData, user = {}, targetRole = "" }) {
  const { Type } = await createClient();
  const normalizedInput = normalizeStructuredResume(profileData, profileData, user);

  const systemInstruction = `You are a professional ATS resume writer generating an entry-level/campus-placement resume from a student's verified profile and target career goal.

CRITICAL RULES:
- Use ONLY the provided student profile data (personal info, education, skills, projects, internships, certifications, achievements, languages).
- Write a crisp, tailored Professional Summary aligned with the Target Career Goal.
- Enhance descriptions of the student's ACTUAL projects and internships using strong action verbs and role-relevant keywords, WITHOUT fabricating outcomes, percentages, companies, or skills they do not have.
- Identify any missing information that would make the resume stronger (in "missingInfoPrompts") and recommend suitable sections & templates from: ${TEMPLATE_IDS.join(", ")}.`;

  const userPrompt = `Target Career Goal / Role: ${targetRole || "Entry-Level Software / Placement Candidate"}

Reviewed Student Profile Input:
${serializeResumeForPrompt(normalizedInput)}`;

  const schema = {
    type: Type.OBJECT,
    properties: {
      resumeData: RESUME_DATA_SCHEMA(Type),
      recommendedTemplate: { type: Type.STRING },
      recommendedSections: { type: Type.ARRAY, items: { type: Type.STRING } },
      missingInfoPrompts: { type: Type.ARRAY, items: { type: Type.STRING } },
      roleKeywordsUsed: { type: Type.ARRAY, items: { type: Type.STRING } },
    },
    required: [
      "resumeData",
      "recommendedTemplate",
      "recommendedSections",
      "missingInfoPrompts",
      "roleKeywordsUsed",
    ],
  };

  const parsed = await generateAIJson(systemInstruction, userPrompt, schema);
  const resumeData = normalizeStructuredResume(parsed.resumeData || {}, profileData, user);
  const recommendedTemplate = TEMPLATE_IDS.includes(parsed.recommendedTemplate)
    ? parsed.recommendedTemplate
    : "ats-classic";
  resumeData.style.template = recommendedTemplate;

  return {
    resumeData,
    recommendedTemplate,
    recommendedSections: toStringArray(parsed.recommendedSections),
    missingInfoPrompts: toStringArray(parsed.missingInfoPrompts),
    roleKeywordsUsed: toStringArray(parsed.roleKeywordsUsed),
  };
}

async function regenerateSectionWithGemini({ resumeData, sectionKey, targetRole = "", instruction = "" }) {
  const { Type } = await createClient();
  const normalized = normalizeStructuredResume(resumeData);
  const currentValue = normalized[sectionKey];

  const systemInstruction = `You are an expert resume editor. Improve ONLY the requested section ("${sectionKey}") based strictly on the student's existing facts across the resume.
Never fabricate employers, grades, numbers, or unprovided skills. Return valid JSON matching the schema.`;

  const userPrompt = `Target Role: ${targetRole || normalized.personalInfo.professionalTitle || "Campus Placement"}
Section to Improve: ${sectionKey}
Optional Student Instruction: ${instruction || "Make it clearer, ATS-friendly, and professionally phrased."}

Current Section Content:
${JSON.stringify(currentValue, null, 2)}

Full Resume Context:
${serializeResumeForPrompt(normalized)}`;

  const schema = {
    type: Type.OBJECT,
    properties: {
      updatedText: { type: Type.STRING, description: "Used when section is summary or additionalInfo." },
      updatedItemsJson: {
        type: Type.STRING,
        description: "JSON-serialized array for array sections (projects, internships, achievements, technicalSkills, softSkills, certifications, positions, education, languages). Empty string if string section.",
      },
      explanation: { type: Type.STRING },
    },
    required: ["updatedText", "updatedItemsJson", "explanation"],
  };

  const parsed = await generateAIJson(systemInstruction, userPrompt, schema);
  let updatedValue = currentValue;
  if (sectionKey === "summary" || sectionKey === "additionalInfo") {
    updatedValue = asText(parsed.updatedText, currentValue);
  } else if (parsed.updatedItemsJson) {
    try {
      const arr = JSON.parse(parsed.updatedItemsJson);
      if (Array.isArray(arr)) {
        const patched = normalizeStructuredResume({ ...normalized, [sectionKey]: arr });
        updatedValue = patched[sectionKey];
      }
    } catch {
      // Keep original if array JSON didn't parse
    }
  }

  return {
    sectionKey,
    updatedValue,
    explanation: asText(parsed.explanation, "Section updated using your resume context."),
  };
}

async function matchJobDescriptionWithGemini({ resumeData, jobDescription }) {
  const { Type } = await createClient();
  const normalized = normalizeStructuredResume(resumeData);

  const systemInstruction = `Compare the student's actual resume against the pasted Job Description (JD).
CRITICAL RULES:
- Clearly separate skills the student ALREADY has ("matchingSkills") from skills mentioned in the JD that are MISSING from the student's profile ("missingSkillsFromProfile").
- NEVER advise adding skills the student does not possess! Only recommend learning missing skills ("skillsToLearn") and framing existing experience more clearly ("improvementRecommendations").
- Provide realistic relevance assessments for education, projects, and experience.`;

  const userPrompt = `Job Description:
${String(jobDescription || "").slice(0, 12000)}

Student Resume:
${serializeResumeForPrompt(normalized)}`;

  const schema = {
    type: Type.OBJECT,
    properties: {
      estimatedMatchPercentage: { type: Type.INTEGER },
      summary: { type: Type.STRING },
      roleAlignment: { type: Type.STRING },
      educationRequirements: { type: Type.STRING },
      experienceRequirements: { type: Type.STRING },
      matchingSkills: { type: Type.ARRAY, items: { type: Type.STRING } },
      missingSkillsFromProfile: { type: Type.ARRAY, items: { type: Type.STRING } },
      missingTechnicalSkills: { type: Type.ARRAY, items: { type: Type.STRING } },
      missingSoftSkills: { type: Type.ARRAY, items: { type: Type.STRING } },
      skillsToLearn: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            skill: { type: Type.STRING },
            priority: { type: Type.STRING },
            reason: { type: Type.STRING },
          },
          required: ["skill", "priority", "reason"],
        },
      },
      relevantKeywords: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            keyword: { type: Type.STRING },
            presentInResume: { type: Type.BOOLEAN },
          },
          required: ["keyword", "presentInResume"],
        },
      },
      educationRelevance: {
        type: Type.OBJECT,
        properties: { score: { type: Type.INTEGER }, summary: { type: Type.STRING } },
        required: ["score", "summary"],
      },
      projectRelevance: {
        type: Type.OBJECT,
        properties: { score: { type: Type.INTEGER }, summary: { type: Type.STRING } },
        required: ["score", "summary"],
      },
      experienceRelevance: {
        type: Type.OBJECT,
        properties: { score: { type: Type.INTEGER }, summary: { type: Type.STRING } },
        required: ["score", "summary"],
      },
      improvementRecommendations: { type: Type.ARRAY, items: { type: Type.STRING } },
    },
    required: [
      "estimatedMatchPercentage",
      "summary",
      "roleAlignment",
      "educationRequirements",
      "experienceRequirements",
      "matchingSkills",
      "missingSkillsFromProfile",
      "missingTechnicalSkills",
      "missingSoftSkills",
      "skillsToLearn",
      "relevantKeywords",
      "educationRelevance",
      "projectRelevance",
      "experienceRelevance",
      "improvementRecommendations",
    ],
  };

  const parsed = await generateAIJson(systemInstruction, userPrompt, schema);
  const clamp = (n) => Math.max(0, Math.min(100, Math.round(Number(n) || 0)));

  return {
    estimatedMatchPercentage: clamp(parsed.estimatedMatchPercentage),
    disclaimer: "Estimated match percentage based on profile alignment. Does not guarantee shortlisting or override official eligibility rules.",
    summary: asText(parsed.summary),
    roleAlignment: asText(parsed.roleAlignment),
    educationRequirements: asText(parsed.educationRequirements),
    experienceRequirements: asText(parsed.experienceRequirements),
    matchingSkills: toStringArray(parsed.matchingSkills),
    missingSkillsFromProfile: toStringArray(parsed.missingSkillsFromProfile),
    missingTechnicalSkills: toStringArray(parsed.missingTechnicalSkills),
    missingSoftSkills: toStringArray(parsed.missingSoftSkills),
    skillsToLearn: Array.isArray(parsed.skillsToLearn) ? parsed.skillsToLearn : [],
    relevantKeywords: Array.isArray(parsed.relevantKeywords) ? parsed.relevantKeywords : [],
    educationRelevance: {
      score: clamp(parsed.educationRelevance?.score),
      summary: asText(parsed.educationRelevance?.summary),
    },
    projectRelevance: {
      score: clamp(parsed.projectRelevance?.score),
      summary: asText(parsed.projectRelevance?.summary),
    },
    experienceRelevance: {
      score: clamp(parsed.experienceRelevance?.score),
      summary: asText(parsed.experienceRelevance?.summary),
    },
    improvementRecommendations: toStringArray(parsed.improvementRecommendations),
  };
}

async function extractResumeStructureWithGemini({ rawText }) {
  const { Type } = await createClient();
  const systemInstruction = `Extract structured resume sections ONLY from the provided resume text.
Leave fields empty ("") or arrays empty ([]) if not mentioned in the text. Never fabricate data.`;

  const userPrompt = `Resume Text:\n${String(rawText || "").slice(0, 16000)}`;
  const parsed = await generateAIJson(systemInstruction, userPrompt, RESUME_DATA_SCHEMA(Type));
  return normalizeStructuredResume(parsed);
}

async function generateResumeInterviewQuestionsWithGemini({ resumeData, targetRole = "" }) {
  const { Type } = await createClient();
  const normalized = normalizeStructuredResume(resumeData);

  const systemInstruction = `You are a campus placement interviewer preparing personalized mock interview questions specifically based on a student's actual resume.
Generate 8 questions covering:
- Technical (grounded in the student's actual skills)
- Project-based (referencing the student's actual projects)
- HR
- Behavioral (STAR)
- Job-role specific (tailored to targetRole)
Each question must specify: type ("technical" | "hr" | "behavioral" | "project" | "company"), role, company ("Resume-Based"), question, tips.`;

  const userPrompt = `Target Job Role: ${targetRole || normalized.personalInfo.professionalTitle || "Entry-Level Placement Role"}

Student Resume:
${serializeResumeForPrompt(normalized)}`;

  const schema = {
    type: Type.OBJECT,
    properties: {
      questions: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            type: { type: Type.STRING },
            role: { type: Type.STRING },
            company: { type: Type.STRING },
            question: { type: Type.STRING },
            tips: { type: Type.STRING },
          },
          required: ["type", "role", "company", "question", "tips"],
        },
      },
    },
    required: ["questions"],
  };

  const parsed = await generateAIJson(systemInstruction, userPrompt, schema);
  const allowedTypes = ["technical", "hr", "behavioral", "project", "company"];
  const questions = (Array.isArray(parsed.questions) ? parsed.questions : []).map((q, idx) => ({
    id: `resume_q_${Date.now()}_${idx + 1}`,
    type: allowedTypes.includes(String(q.type || "").toLowerCase()) ? String(q.type).toLowerCase() : "technical",
    role: asText(q.role, targetRole || "Resume Review"),
    company: asText(q.company, "Resume-Based"),
    question: asText(q.question),
    tips: asText(q.tips),
    fromResume: true,
  })).filter((q) => q.question);

  return { questions };
}

async function getSkillGapRoadmapWithGemini({ resumeData, targetRole = "" }) {
  const { Type } = await createClient();
  const normalized = normalizeStructuredResume(resumeData);

  const systemInstruction = `Analyze the student's actual resume against their target career goal and generate:
1. A practical Skill Gap Roadmap (skills present, missing skills with priority/reason/nextStep).
2. Career Readiness Insights and suggested projects/actions.
3. AI Career Recommendations: 3-4 realistic entry-level job roles suited to the student's ACTUAL qualifications, degree, skills, and projects.
Never fabricate qualifications or achievements.`;

  const userPrompt = `Target Career Goal: ${targetRole || normalized.personalInfo.professionalTitle || "Software / Placement Role"}

Student Resume:
${serializeResumeForPrompt(normalized)}`;

  const schema = {
    type: Type.OBJECT,
    properties: {
      presentSkills: { type: Type.ARRAY, items: { type: Type.STRING } },
      requiredSkills: { type: Type.ARRAY, items: { type: Type.STRING } },
      technicalSkillGaps: { type: Type.ARRAY, items: { type: Type.STRING } },
      softSkillGaps: { type: Type.ARRAY, items: { type: Type.STRING } },
      missingSkills: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            name: { type: Type.STRING },
            category: { type: Type.STRING },
            priority: { type: Type.STRING },
            whyNeeded: { type: Type.STRING },
            nextStep: { type: Type.STRING },
          },
          required: ["name", "category", "priority", "whyNeeded", "nextStep"],
        },
      },
      recommendedEntryRoles: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            roleTitle: { type: Type.STRING },
            fitScore: { type: Type.INTEGER },
            whySuitable: { type: Type.STRING },
            matchingQualifications: { type: Type.ARRAY, items: { type: Type.STRING } },
            missingSkillsForRole: { type: Type.ARRAY, items: { type: Type.STRING } },
            suggestedNextSteps: { type: Type.STRING },
          },
          required: ["roleTitle", "fitScore", "whySuitable", "matchingQualifications", "missingSkillsForRole", "suggestedNextSteps"],
        },
      },
      careerReadinessInsights: { type: Type.ARRAY, items: { type: Type.STRING } },
      suggestedProjectsOrActions: { type: Type.ARRAY, items: { type: Type.STRING } },
    },
    required: [
      "presentSkills",
      "requiredSkills",
      "technicalSkillGaps",
      "softSkillGaps",
      "missingSkills",
      "recommendedEntryRoles",
      "careerReadinessInsights",
      "suggestedProjectsOrActions",
    ],
  };

  const parsed = await generateAIJson(systemInstruction, userPrompt, schema);
  const missingList = Array.isArray(parsed.missingSkills) ? parsed.missingSkills : [];
  return {
    targetRole: targetRole || normalized.personalInfo.professionalTitle || "General Placement",
    presentSkills: toStringArray(parsed.presentSkills),
    requiredSkills: toStringArray(parsed.requiredSkills),
    technicalSkillGaps: toStringArray(parsed.technicalSkillGaps),
    softSkillGaps: toStringArray(parsed.softSkillGaps),
    highPrioritySkills: missingList.filter((m) => String(m.priority || "").toLowerCase().includes("high")),
    mediumPrioritySkills: missingList.filter((m) => String(m.priority || "").toLowerCase().includes("medium")),
    lowPrioritySkills: missingList.filter((m) => String(m.priority || "").toLowerCase().includes("low")),
    missingSkills: missingList,
    recommendedEntryRoles: Array.isArray(parsed.recommendedEntryRoles) ? parsed.recommendedEntryRoles : [],
    careerReadinessInsights: toStringArray(parsed.careerReadinessInsights),
    suggestedProjectsOrActions: toStringArray(parsed.suggestedProjectsOrActions),
  };
}

async function polishBulletWithGemini({ text = "", fieldLabel = "Bullet Point", context = "", targetRole = "" }) {
  const { Type } = await createClient();
  const cleanText = asText(text);
  if (!cleanText) {
    throw new Error("Please enter some text in this field before polishing with AI.");
  }

  const systemInstruction = `You are a professional resume bullet point editor.
Rewrite the student's resume sentence/bullet cleanly using strong action verbs, crisp grammar, and ATS-friendly phrasing.
STRICT TRUTHFULNESS:
- Preserve ONLY the technologies, tasks, and scope actually mentioned by the student.
- NEVER invent numbers, percentages, employers, or features not present in the original text.`;

  const userPrompt = `Target Role: ${targetRole || "Campus Placement"}
Field: ${fieldLabel}
Context: ${context || "Project / Internship Entry"}
Original Text:
${cleanText}`;

  const schema = {
    type: Type.OBJECT,
    properties: {
      improvedText: { type: Type.STRING },
      explanation: { type: Type.STRING },
    },
    required: ["improvedText", "explanation"],
  };

  const parsed = await generateAIJson(systemInstruction, userPrompt, schema);
  return {
    improvedText: asText(parsed.improvedText, cleanText),
    explanation: asText(parsed.explanation, "Improved clarity and action verbs without altering your facts."),
  };
}

async function screenResumeAgainstJdWithGemini({
  rawText = "",
  structuredData = null,
  companyName = "",
  jobRole = "",
  jobDescription = "",
  requiredSkills = [],
}) {
  const { Type } = await createClient();
  const normalized = structuredData ? normalizeStructuredResume(structuredData) : null;
  const deterministic = computeDeterministicChecks(normalized, rawText);

  const systemInstruction = `You are a campus placement cell resume screening analyst.
Evaluate ONLY the provided candidate resume content against the company Job Description objectively.
FAIRNESS & INTEGRITY RULES:
- Base assessment strictly on skills, education, projects, internships, and writing quality.
- NEVER consider gender, religion, caste, age, disability, or personal demographic traits.
- NEVER fabricate skills, employers, or experience not present in the resume.
- Do not make a hiring or rejection decision; provide analytical scores and factual feedback for human placement coordinators.`;

  const resumeBlock = normalized
    ? serializeResumeForPrompt(normalized)
    : String(rawText || "").slice(0, 14000);

  const userPrompt = `Company: ${companyName || "Campus Recruitment Partner"}
Target Role: ${jobRole || "Entry-Level Role"}
Required Skills: ${(requiredSkills || []).join(", ") || "See Job Description"}
Job Description:
${String(jobDescription || "").slice(0, 8000)}

Candidate Resume Content:
${resumeBlock}`;

  const schema = {
    type: Type.OBJECT,
    properties: {
      atsScore: { type: Type.INTEGER },
      jdMatchScore: { type: Type.INTEGER },
      extractedTechnicalSkills: { type: Type.ARRAY, items: { type: Type.STRING } },
      extractedSoftSkills: { type: Type.ARRAY, items: { type: Type.STRING } },
      matchingSkills: { type: Type.ARRAY, items: { type: Type.STRING } },
      missingSkills: { type: Type.ARRAY, items: { type: Type.STRING } },
      missingSoftSkills: { type: Type.ARRAY, items: { type: Type.STRING } },
      educationAlignment: { type: Type.STRING },
      resumeFeedback: { type: Type.STRING },
    },
    required: [
      "atsScore",
      "jdMatchScore",
      "extractedTechnicalSkills",
      "extractedSoftSkills",
      "matchingSkills",
      "missingSkills",
      "missingSoftSkills",
      "educationAlignment",
      "resumeFeedback",
    ],
  };

  const parsed = await generateAIJson(systemInstruction, userPrompt, schema);
  const clamp = (n) => Math.max(0, Math.min(100, Math.round(Number(n) || 0)));

  return {
    atsScore: clamp(parsed.atsScore),
    jdMatchScore: clamp(parsed.jdMatchScore),
    resumeCompletionPct: deterministic.completenessPct,
    extractedTechnicalSkills: toStringArray(parsed.extractedTechnicalSkills),
    extractedSoftSkills: toStringArray(parsed.extractedSoftSkills),
    matchingSkills: toStringArray(parsed.matchingSkills),
    missingSkills: toStringArray(parsed.missingSkills),
    missingSoftSkills: toStringArray(parsed.missingSoftSkills),
    educationAlignment: asText(parsed.educationAlignment),
    resumeFeedback: asText(parsed.resumeFeedback),
    analysisMetadata: {
      analysedAt: new Date().toISOString(),
      model: resolveModel(),
      scoringCriteriaVersion: "2.0",
      jobDescriptionRef: `${companyName} - ${jobRole}`.trim(),
    },
  };
}

module.exports = {
  TEMPLATE_IDS,
  normalizeStructuredResume,
  computeDeterministicChecks,
  analyzeResumeWithGemini,
  generateReferenceResumeWithGemini,
  generateResumeFromProfileWithGemini,
  regenerateSectionWithGemini,
  matchJobDescriptionWithGemini,
  extractResumeStructureWithGemini,
  generateResumeInterviewQuestionsWithGemini,
  getSkillGapRoadmapWithGemini,
  polishBulletWithGemini,
  screenResumeAgainstJdWithGemini,
};
