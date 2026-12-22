const { normalizeStructuredResume } = require("./resumeAiService");

const KNOWN_TECH_SKILLS = [
  "JavaScript", "TypeScript", "React", "React.js", "Next.js", "Vue", "Angular", "Node.js", "Express", "Express.js",
  "MongoDB", "MySQL", "PostgreSQL", "SQLite", "SQL", "NoSQL", "Redis", "GraphQL", "REST API",
  "Python", "Java", "C++", "C#", "C", "Go", "Rust", "PHP", "Ruby", "Kotlin", "Swift",
  "HTML", "HTML5", "CSS", "CSS3", "Tailwind CSS", "Bootstrap", "SASS",
  "Git", "GitHub", "GitLab", "Docker", "Kubernetes", "AWS", "Azure", "Google Cloud", "GCP", "Firebase", "Linux",
  "Machine Learning", "Deep Learning", "Artificial Intelligence", "NLP", "Computer Vision",
  "TensorFlow", "PyTorch", "Scikit-learn", "Pandas", "NumPy", "Matplotlib",
  "Data Science", "Data Analytics", "Power BI", "Tableau", "Excel", "Statistics",
  "Spring Boot", "Django", "Flask", "FastAPI", "JWT", "OAuth", "Redux", "Vite", "Webpack",
  "Figma", "UI/UX", "WordPress", "Android", "Flutter", "React Native", "Jira", "Agile", "Scrum",
  "Data Structures", "Algorithms", "OOP", "DBMS", "Operating Systems", "Computer Networks",
];

const KNOWN_SOFT_SKILLS = [
  "Communication", "Teamwork", "Team Collaboration", "Leadership", "Problem Solving", "Critical Thinking",
  "Time Management", "Adaptability", "Analytical Thinking", "Presentation", "Public Speaking",
  "Project Management", "Attention to Detail", "Collaboration", "Mentoring", "Decision Making",
];

const WEAK_PHRASES = [
  { pattern: /\bresponsible for\b/gi, replacement: "Led / Owned / Executed", reason: "Passive phrasing; start with a strong action verb." },
  { pattern: /\bworked on\b/gi, replacement: "Built / Developed / Engineered", reason: "Too vague; specify what you built or delivered." },
  { pattern: /\bhelped with\b/gi, replacement: "Collaborated on / Supported / Delivered", reason: "Understates contribution; use concrete ownership verbs." },
  { pattern: /\bassisted in\b/gi, replacement: "Contributed to / Implemented / Coordinated", reason: "Replace passive phrasing with direct contribution." },
  { pattern: /\bduties included\b/gi, replacement: "Key contributions:", reason: "Reads like a job description rather than accomplishments." },
  { pattern: /\b(?:i am|i have|my name is)\b/gi, replacement: "Omit first-person pronouns", reason: "Standard ATS resumes avoid first-person pronouns ('I', 'my')." },
  { pattern: /\bhardworking\b/gi, replacement: "Demonstrate via measurable project outcomes", reason: "Generic filler adjective; show results instead." },
  { pattern: /\bteam player\b/gi, replacement: "Collaborated across X-member team to deliver…", reason: "Cliché phrase; back it up with team project details." },
];

const SECTION_HEADERS_REGEX = /^(summary|professional summary|career objective|objective|profile|about me|education|academic background|academics|qualification|qualifications|technical skills|skills|core competencies|soft skills|projects|academic projects|personal projects|key projects|experience|internship|internships|work experience|employment|training|certifications|certificates|licenses|achievements|honors|awards|positions of responsibility|leadership|extracurricular|activities|languages|additional information|interests)\s*:?$/i;

function escapeRegex(str) {
  return String(str).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function containsKeyword(haystackLower, kw) {
  const clean = String(kw || "").trim().toLowerCase();
  if (!clean) return false;
  if (/[^a-z0-9]/.test(clean)) {
    // Handles C++, C#, Node.js, Next.js, UI/UX, Tailwind CSS
    const escaped = escapeRegex(clean);
    const re = new RegExp(`(?:^|[^a-z0-9])${escaped}(?:$|[^a-z0-9])`, "i");
    return re.test(haystackLower);
  }
  const re = new RegExp(`\\b${escapeRegex(clean)}\\b`, "i");
  return re.test(haystackLower);
}

function detectKnownSkills(text) {
  const lower = String(text || "").toLowerCase();
  const technical = [];
  for (const sk of KNOWN_TECH_SKILLS) {
    if (containsKeyword(lower, sk)) {
      // Avoid double matching React + React.js or HTML + HTML5 unless needed
      if (sk === "C" && (technical.includes("C++") || technical.includes("C#"))) {
        if (!/\bc\s*(?:,|\/|\||programming)\b/i.test(lower)) continue;
      }
      technical.push(sk);
    }
  }
  const soft = KNOWN_SOFT_SKILLS.filter((sk) => containsKeyword(lower, sk));
  return { technical: [...new Set(technical)], soft: [...new Set(soft)] };
}

function splitIntoSections(rawText) {
  const lines = String(rawText || "")
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const sections = { header: [] };
  let current = "header";

  for (const line of lines) {
    const cleanHeading = line.replace(/[:\-–—_]+$/, "").trim();
    if (line.length <= 45 && SECTION_HEADERS_REGEX.test(cleanHeading)) {
      const h = cleanHeading.toLowerCase();
      if (/summary|objective|profile|about/.test(h)) current = "summary";
      else if (/education|academic|qualification/.test(h)) current = "education";
      else if (/soft skill/.test(h)) current = "softSkills";
      else if (/skill|competenc/.test(h)) current = "technicalSkills";
      else if (/project/.test(h)) current = "projects";
      else if (/experience|internship|employment|training/.test(h)) current = "internships";
      else if (/certif|license/.test(h)) current = "certifications";
      else if (/achieve|honor|award/.test(h)) current = "achievements";
      else if (/position|leadership|extracurricular|activit/.test(h)) current = "positions";
      else if (/language/.test(h)) current = "languages";
      else current = "additionalInfo";

      if (!sections[current]) sections[current] = [];
      continue;
    }
    if (!sections[current]) sections[current] = [];
    sections[current].push(line);
  }
  return { lines, sections };
}

function parseResumeTextDeterministically(rawText = "") {
  const text = String(rawText || "").trim();
  const { lines, sections } = splitIntoSections(text);

  const emailMatch = text.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i);
  const phoneMatch = text.match(/(?:\+91[\s-]?)?[6-9]\d{4}[\s-]?\d{5}|\+?\d[\d\s()-]{8,15}\d/);
  const linkedinMatch = text.match(/(?:https?:\/\/)?(?:www\.)?linkedin\.com\/in\/[A-Za-z0-9_.-]+/i);
  const githubMatch = text.match(/(?:https?:\/\/)?(?:www\.)?github\.com\/[A-Za-z0-9_.-]+/i);

  const urlMatches = text.match(/https?:\/\/[^\s|,)>\]]+/gi) || [];
  const portfolioUrl = urlMatches.find(
    (u) => !/linkedin\.com|github\.com/i.test(u)
  ) || "";

  // Candidate name heuristic: first non-empty line without email/phone/url and <= 5 words
  let fullName = "";
  for (const line of (sections.header.length ? sections.header : lines).slice(0, 5)) {
    if (/@|http|github\.com|linkedin\.com|\d{5,}/i.test(line)) continue;
    if (/^(resume|curriculum vitae|cv)$/i.test(line)) continue;
    const words = line.split(/\s+/).filter(Boolean);
    if (words.length >= 1 && words.length <= 5) {
      fullName = line.replace(/[|•·]+$/, "").trim();
      break;
    }
  }

  // Skills extraction
  const detected = detectKnownSkills(text);
  const explicitTechLines = (sections.technicalSkills || []).join(", ");
  const extraTechTokens = explicitTechLines
    ? explicitTechLines
        .split(/[,|•·;/\n]+/)
        .map((s) => s.replace(/^[a-z ]+:\s*/i, "").trim())
        .filter((s) => s.length >= 2 && s.length <= 32 && !/^skills?$/i.test(s))
    : [];
  const technicalSkills = [...new Set([...detected.technical, ...extraTechTokens])].slice(0, 30);

  // Education extraction
  const eduLines = sections.education || [];
  const eduText = eduLines.join("\n") || text;
  const degreeMatch = eduText.match(
    /\b(B\.?\s?Tech|M\.?\s?Tech|B\.?\s?E\.?|BCA|MCA|B\.?\s?Sc(?:\s+IT|\s+CS)?|M\.?\s?Sc(?:\s+IT|\s+CS)?|BBA|MBA|B\.?\s?Com|M\.?\s?Com|Bachelor(?:'s)?(?:\s+of\s+[A-Za-z &]+)?|Master(?:'s)?(?:\s+of\s+[A-Za-z &]+)?|Diploma[^,\n]*)/i
  );
  const cgpaMatch = eduText.match(/(?:CGPA|GPA|Score|Percentage)\s*[:\-–]?\s*(\d{1,2}(?:\.\d{1,2})?(?:\s*\/\s*10|\s*%)?)/i)
    || eduText.match(/(\d\.\d{1,2})\s*(?:\/\s*10|CGPA)/i);
  const yearRangeMatch = eduText.match(/(20\d{2})\s*[-–to]+\s*(20\d{2}|Present|Expected)/i);
  const singleYearMatch = eduText.match(/\b(202[0-9])\b/);

  const institutionLine = eduLines.find((l) => /university|college|vidyalaya|institute|school|academy/i.test(l))
    || lines.find((l) => /kanya maha vidyalaya|university|institute|college/i.test(l))
    || "";

  const education = (degreeMatch || institutionLine || cgpaMatch)
    ? [
        {
          id: "edu_1",
          course: degreeMatch ? degreeMatch[0].trim() : "",
          institution: institutionLine || "",
          specialization: "",
          startYear: yearRangeMatch ? yearRangeMatch[1] : "",
          endYear: yearRangeMatch ? yearRangeMatch[2] : singleYearMatch ? singleYearMatch[1] : "",
          cgpa: cgpaMatch ? cgpaMatch[1].trim() : "",
          relevantCoursework: "",
          description: "",
        },
      ]
    : [];

  // Summary
  const summary = (sections.summary || []).join(" ").slice(0, 700);

  // Projects extraction
  const projectLines = sections.projects || [];
  const projects = [];
  if (projectLines.length > 0) {
    let cur = null;
    for (const line of projectLines) {
      const isBullet = /^[•\-*▪►]/.test(line);
      if (!isBullet && line.length <= 95 && (!cur || cur.description)) {
        if (cur) projects.push(cur);
        const [titlePart, techPart] = line.split(/\s*[|—–]\s*/);
        cur = {
          id: `proj_${projects.length + 1}`,
          title: titlePart.trim(),
          description: "",
          technologies: techPart ? techPart.trim() : "",
          contribution: "",
          duration: "",
          link: (line.match(/https?:\/\/[^\s]+/i) || [""])[0],
        };
      } else {
        if (!cur) {
          cur = {
            id: `proj_${projects.length + 1}`,
            title: "Project",
            description: "",
            technologies: "",
            contribution: "",
            duration: "",
            link: "",
          };
        }
        const cleanedLine = line.replace(/^[•\-*▪►]\s*/, "").trim();
        const techInline = cleanedLine.match(/^(?:tech(?:nologies)?|stack|tools)\s*[:\-]\s*(.+)$/i);
        if (techInline) {
          cur.technologies = techInline[1].trim();
        } else {
          cur.description = cur.description ? `${cur.description} ${cleanedLine}` : cleanedLine;
        }
      }
    }
    if (cur && (cur.title || cur.description)) projects.push(cur);
  }

  // Internships / Experience extraction
  const expLines = sections.internships || [];
  const internships = [];
  if (expLines.length > 0) {
    let curExp = null;
    for (const line of expLines) {
      const isBullet = /^[•\-*▪►]/.test(line);
      if (!isBullet && line.length <= 95 && (!curExp || curExp.responsibilities)) {
        if (curExp) internships.push(curExp);
        const parts = line.split(/\s*[|—–]\s*|\s+at\s+/i);
        curExp = {
          id: `exp_${internships.length + 1}`,
          role: (parts[0] || "").trim(),
          organization: (parts[1] || "").trim(),
          duration: (line.match(/(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+\d{4}[^,|]*|\d{4}\s*[-–]\s*(?:\d{4}|Present)/i) || [""])[0],
          responsibilities: "",
          skillsUsed: "",
          achievements: "",
        };
      } else {
        if (!curExp) {
          curExp = {
            id: `exp_${internships.length + 1}`,
            role: "Intern",
            organization: "",
            duration: "",
            responsibilities: "",
            skillsUsed: "",
            achievements: "",
          };
        }
        const cleanedLine = line.replace(/^[•\-*▪►]\s*/, "").trim();
        curExp.responsibilities = curExp.responsibilities
          ? `${curExp.responsibilities} ${cleanedLine}`
          : cleanedLine;
      }
    }
    if (curExp && (curExp.role || curExp.organization || curExp.responsibilities)) {
      internships.push(curExp);
    }
  }

  // Certifications
  const certifications = (sections.certifications || [])
    .slice(0, 8)
    .map((line, idx) => {
      const clean = line.replace(/^[•\-*▪►]\s*/, "").trim();
      const [name, issuer, year] = clean.split(/\s*[—–|-]\s*/);
      return {
        id: `cert_${idx + 1}`,
        name: (name || "").trim(),
        issuer: (issuer || "").trim(),
        year: (year || (clean.match(/\b20\d{2}\b/) || [""])[0]).trim(),
        link: "",
      };
    })
    .filter((c) => c.name);

  // Achievements
  const achievements = (sections.achievements || [])
    .slice(0, 8)
    .map((line, idx) => ({
      id: `ach_${idx + 1}`,
      title: line.replace(/^[•\-*▪►]\s*/, "").trim(),
      description: "",
      year: (line.match(/\b20\d{2}\b/) || [""])[0],
    }))
    .filter((a) => a.title);

  // Languages
  const langRaw = (sections.languages || []).join(", ");
  const languages = langRaw
    ? langRaw
        .split(/[,|•·;/]+/)
        .map((s) => s.replace(/^[•\-*]\s*/, "").trim())
        .filter((s) => s.length >= 2 && s.length <= 28)
        .slice(0, 6)
        .map((name, idx) => ({ id: `lang_${idx + 1}`, name, proficiency: "Fluent" }))
    : [];

  return normalizeStructuredResume({
    personalInfo: {
      fullName,
      email: emailMatch ? emailMatch[0] : "",
      phone: phoneMatch ? phoneMatch[0].trim() : "",
      location: /jalandhar/i.test(text) ? "Jalandhar, Punjab" : "",
      linkedin: linkedinMatch ? (linkedinMatch[0].startsWith("http") ? linkedinMatch[0] : `https://${linkedinMatch[0]}`) : "",
      github: githubMatch ? (githubMatch[0].startsWith("http") ? githubMatch[0] : `https://${githubMatch[0]}`) : "",
      portfolio: portfolioUrl,
      professionalTitle: "",
    },
    summary,
    education,
    technicalSkills,
    softSkills: detected.soft,
    projects,
    internships,
    certifications,
    achievements,
    languages,
  });
}

function flattenStructuredResumeText(resumeData = {}) {
  const r = normalizeStructuredResume(resumeData);
  const parts = [
    r.personalInfo.fullName,
    r.personalInfo.professionalTitle,
    r.personalInfo.email,
    r.personalInfo.phone,
    r.personalInfo.location,
    r.personalInfo.linkedin,
    r.personalInfo.github,
    r.personalInfo.portfolio,
    r.summary,
    ...(r.education || []).map((e) => `${e.course} ${e.specialization} ${e.institution} ${e.cgpa} ${e.relevantCoursework} ${e.description}`),
    ...(r.technicalSkills || []),
    ...(r.softSkills || []),
    ...(r.projects || []).map((p) => `${p.title} ${p.technologies} ${p.description} ${p.contribution} ${p.link}`),
    ...(r.internships || []).map((i) => `${i.role} ${i.organization} ${i.duration} ${i.skillsUsed} ${i.responsibilities} ${i.achievements}`),
    ...(r.certifications || []).map((c) => `${c.name} ${c.issuer} ${c.year}`),
    ...(r.achievements || []).map((a) => `${a.title} ${a.description}`),
    ...(r.positions || []).map((p) => `${p.title} ${p.organization} ${p.description}`),
    r.additionalInfo,
  ];
  return parts.filter(Boolean).join("\n");
}

function extractJdKeywords(jobDescription = "") {
  const jd = String(jobDescription || "").trim();
  if (!jd) return [];
  const lower = jd.toLowerCase();
  const matchedKnown = [...KNOWN_TECH_SKILLS, ...KNOWN_SOFT_SKILLS].filter((sk) =>
    containsKeyword(lower, sk)
  );

  // Also capture explicit capitalized/acronym technical terms (e.g., MERN, API, CI/CD, Linux, Figma, DSA, OOP)
  const acronymMatches = jd.match(/\b(?:MERN|MEAN|CRUD|CI\/CD|DSA|OOP|OOPS|SDLC|UI\/UX|API|APIs|SEO|CRM|ERP|SAP|QA|ETL|BI)\b/gi) || [];
  const combined = [...matchedKnown, ...acronymMatches.map((m) => m.toUpperCase())];

  const seen = new Set();
  const unique = [];
  for (const kw of combined) {
    const k = kw.toLowerCase();
    if (!seen.has(k)) {
      seen.add(k);
      unique.push(kw);
    }
  }
  return unique.slice(0, 30);
}

function runDeterministicAtsAudit({
  rawText = "",
  resumeData = null,
  targetRole = "",
  jobDescription = "",
  pageCount = null,
}) {
  const normalized = resumeData ? normalizeStructuredResume(resumeData) : parseResumeTextDeterministically(rawText);
  const combinedText = [String(rawText || "").trim(), flattenStructuredResumeText(normalized)]
    .filter(Boolean)
    .join("\n");
  const lowerText = combinedText.toLowerCase();
  const words = combinedText ? combinedText.split(/\s+/).filter(Boolean) : [];
  const wordCount = words.length;

  const p = normalized.personalInfo || {};
  const hasName = Boolean(p.fullName);
  const hasEmail = Boolean(p.email) || /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i.test(combinedText);
  const hasPhone = Boolean(p.phone) || /(\+?\d[\d\s()-]{8,14}\d)/.test(combinedText);
  const hasLinkedin = Boolean(p.linkedin) || /linkedin\.com/i.test(combinedText);
  const hasGithubOrPortfolio = Boolean(p.github || p.portfolio) || /github\.com/i.test(combinedText);
  const hasSummary = Boolean(normalized.summary && normalized.summary.length >= 25);
  const hasEducation = (normalized.education || []).some((e) => e.course || e.institution)
    || /\b(b\.?tech|bca|mca|b\.?sc|m\.?sc|b\.?com|bba|mba|bachelor|master|cgpa|university|college)\b/i.test(combinedText);
  const techSkillsCount = (normalized.technicalSkills || []).length;
  const hasSkills = techSkillsCount >= 3;
  const projectsCount = (normalized.projects || []).filter((pr) => pr.title || pr.description).length;
  const internshipsCount = (normalized.internships || []).filter((x) => x.role || x.organization || x.responsibilities).length;
  const hasProjectsOrExp = projectsCount > 0 || internshipsCount > 0;

  // 1-page check
  const effectivePages = pageCount ? Number(pageCount) : Math.max(1, Math.ceil(wordCount / 520));
  const onePagePass = effectivePages <= 1 && wordCount <= 580;

  // Quantifiable impact metrics check
  const metricMatches = combinedText.match(/\b\d+(?:\.\d+)?%|\b\d+\+\s*(?:users|students|projects|apis|endpoints|records|queries|clients|ms|hrs)|\b(?:reduced|improved|increased|accelerated|saved|served|handled)\s+(?:by\s+)?\d+/gi) || [];
  const hasMetrics = metricMatches.length >= 1;

  // Weak / passive phrasing scan
  const writingIssues = [];
  for (const rule of WEAK_PHRASES) {
    const m = combinedText.match(rule.pattern);
    if (m && m.length) {
      writingIssues.push({
        phrase: m[0],
        count: m.length,
        suggestion: rule.replacement,
        reason: rule.reason,
      });
    }
  }

  // First-person / wall-of-text formatting check
  const longLines = combinedText.split(/\r?\n/).filter((l) => l.split(/\s+/).length > 48);
  const hasGoodDensity = longLines.length === 0 && wordCount >= 120;

  const checklist = [
    {
      id: "contact",
      label: "Contact Info (Name, Email, Phone)",
      status: hasName && hasEmail && hasPhone ? "pass" : hasEmail || hasPhone ? "warn" : "fail",
      detail: hasName && hasEmail && hasPhone
        ? "Name, email, and phone detected cleanly."
        : `Missing: ${[!hasName && "Full Name", !hasEmail && "Email", !hasPhone && "Phone"].filter(Boolean).join(", ")}.`,
    },
    {
      id: "links",
      label: "LinkedIn & GitHub / Portfolio Links",
      status: hasLinkedin && hasGithubOrPortfolio ? "pass" : hasLinkedin || hasGithubOrPortfolio ? "warn" : "fail",
      detail: hasLinkedin && hasGithubOrPortfolio
        ? "Both LinkedIn and GitHub/Portfolio links are present."
        : "Include clickable LinkedIn and GitHub URLs so recruiters can inspect your code.",
    },
    {
      id: "education",
      label: "Education & Academic Score (CGPA / %)",
      status: hasEducation ? "pass" : "fail",
      detail: hasEducation
        ? "Degree / academic section found."
        : "Add your degree, college name, graduation year, and CGPA / percentage.",
    },
    {
      id: "skills",
      label: "Technical Skills Section",
      status: techSkillsCount >= 5 ? "pass" : techSkillsCount >= 1 ? "warn" : "fail",
      detail: techSkillsCount >= 5
        ? `${techSkillsCount} technical skills detected (${normalized.technicalSkills.slice(0, 6).join(", ")}).`
        : "List at least 5 relevant technical skills grouped cleanly for ATS keyword parsing.",
    },
    {
      id: "projects",
      label: "Projects or Internship Experience",
      status: hasProjectsOrExp ? "pass" : "fail",
      detail: hasProjectsOrExp
        ? `${projectsCount} project(s) and ${internshipsCount} experience entry(s) detected.`
        : "Add 2–3 academic/personal projects with tech stack and your concrete contribution.",
    },
    {
      id: "one-page",
      label: "1-Page Fresher Length Check",
      status: wordCount < 60 ? "warn" : onePagePass ? "pass" : "warn",
      detail: wordCount < 60
        ? `Only ${wordCount} words detected — add fuller project and skill descriptions.`
        : onePagePass
          ? `Fits on 1 page (~${wordCount} words), ideal for campus placements.`
          : `${pageCount ? `${pageCount} pages` : `~${wordCount} words`} detected — condense to 1 clean page for fresher roles.`,
    },
    {
      id: "metrics",
      label: "Quantifiable Impact & Action Verbs",
      status: hasMetrics && writingIssues.length === 0 ? "pass" : hasMetrics || writingIssues.length <= 1 ? "warn" : "fail",
      detail: hasMetrics
        ? `Found ${metricMatches.length} measurable impact indicator(s).${writingIssues.length ? ` Also flagged ${writingIssues.length} passive phrase(s).` : ""}`
        : "No measurable impact numbers (e.g., %, latency, users, records) found in bullets.",
    },
    {
      id: "summary",
      label: "Professional Summary",
      status: hasSummary ? "pass" : "warn",
      detail: hasSummary ? "Concise summary present." : "Add a 2–3 line role-targeted summary at the top.",
    },
  ];

  // Score calculation (deterministic, transparent)
  const scoreWeights = {
    contact: 15,
    links: 10,
    education: 15,
    skills: 20,
    projects: 20,
    "one-page": 8,
    metrics: 7,
    summary: 5,
  };
  let earned = 0;
  for (const item of checklist) {
    const w = scoreWeights[item.id] || 0;
    if (item.status === "pass") earned += w;
    else if (item.status === "warn") earned += w * 0.55;
  }
  const atsScore = Math.max(0, Math.min(100, Math.round(earned)));

  const passCount = checklist.filter((c) => c.status === "pass").length;
  const completenessScore = Math.round((passCount / checklist.length) * 100);
  const formattingScore = Math.max(
    40,
    Math.min(100, Math.round((onePagePass ? 50 : 30) + (hasGoodDensity ? 30 : 15) + (hasEmail && hasPhone ? 20 : 5)))
  );
  const impactScore = Math.max(
    20,
    Math.min(100, (hasMetrics ? 65 : 35) + (writingIssues.length === 0 ? 35 : Math.max(5, 35 - writingIssues.length * 10)))
  );

  // JD Keyword Matching
  let jdMatch = null;
  const cleanJd = String(jobDescription || "").trim();
  if (cleanJd.length >= 15) {
    const jdKeywords = extractJdKeywords(cleanJd);
    const matchedKeywords = [];
    const missingKeywords = [];
    for (const kw of jdKeywords) {
      if (containsKeyword(lowerText, kw)) matchedKeywords.push(kw);
      else missingKeywords.push(kw);
    }
    const jdMatchPercentage = jdKeywords.length
      ? Math.round((matchedKeywords.length / jdKeywords.length) * 100)
      : 0;
    jdMatch = {
      jdMatchPercentage,
      totalKeywords: jdKeywords.length,
      matchedKeywords,
      missingKeywords,
      summary: jdKeywords.length
        ? `Matched ${matchedKeywords.length} of ${jdKeywords.length} detected job description keywords (${jdMatchPercentage}%).`
        : "Job description had few recognizable technical keywords; add explicit required tools/skills in JD.",
    };
  }

  const recommendations = [];
  if (!hasEmail || !hasPhone) recommendations.push("Add a clear header with your email address and active phone number.");
  if (!hasLinkedin || !hasGithubOrPortfolio) recommendations.push("Add your LinkedIn and GitHub URLs so technical recruiters can verify repositories.");
  if (techSkillsCount < 5) recommendations.push("Expand your Technical Skills section with genuine languages, frameworks, and database tools.");
  if (!hasProjectsOrExp) recommendations.push("Include at least 2 projects showing technologies used, architecture, and your individual contribution.");
  if (!hasMetrics) recommendations.push("Quantify project or internship outcomes where factual (e.g., response time, dataset size, active users, test accuracy).");
  if (writingIssues.length > 0) recommendations.push("Replace weak/passive openers ('worked on', 'responsible for') with strong action verbs ('Built', 'Implemented', 'Designed').");
  if (!onePagePass && wordCount >= 60) recommendations.push("Trim redundant bullets to keep your fresher resume to 1 clean ATS-friendly page.");
  if (jdMatch && jdMatch.missingKeywords.length > 0) {
    recommendations.push(`Job description mentions ${jdMatch.missingKeywords.slice(0, 6).join(", ")} — highlight any genuine experience with these or plan to learn them.`);
  }

  return {
    engine: "deterministic-ats-v1",
    analysedAt: new Date().toISOString(),
    targetRole: String(targetRole || p.professionalTitle || "").trim(),
    pageCount: effectivePages,
    wordCount,
    atsScore,
    completenessScore,
    formattingScore,
    impactScore,
    checklist,
    writingIssues,
    recommendations,
    jdMatch,
    extractedSkills: normalized.technicalSkills || [],
    verdict:
      atsScore >= 80
        ? "Strong ATS-ready structure. Focus on tailoring bullet points to each job description."
        : atsScore >= 55
          ? "Solid base structure, with clear opportunities to strengthen links, quantifiable outcomes, or skill coverage."
          : "Needs core sections (contact details, technical skills, projects/education) before submitting to placement drives.",
  };
}

module.exports = {
  parseResumeTextDeterministically,
  runDeterministicAtsAudit,
  detectKnownSkills,
  extractJdKeywords,
};
