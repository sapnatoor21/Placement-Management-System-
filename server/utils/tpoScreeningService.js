const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const AdmZip = require("adm-zip");
const XLSX = require("xlsx");
const { PDFParse } = require("pdf-parse");
const mammoth = require("mammoth");
const { computeDeterministicChecks } = require("./resumeAiService");

const TPO_UPLOAD_ROOT = path.join(__dirname, "..", "uploads", "tpo-screening");
const MAX_SINGLE_FILE_BYTES = 5 * 1024 * 1024;
const MAX_ZIP_FILES = 60;

function ensureDir(dir) {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

function cleanText(text) {
  if (!text) return "";
  return String(text)
    .replace(/\r/g, "\n")
    .replace(/^\s*--\s*\d+\s+of\s+\d+\s*--\s*$/gm, "")
    .replace(/[ \t]+/g, " ")
    .replace(/\n\s*\n+/g, "\n")
    .trim();
}

async function extractTextFromBuffer(buffer, fileType) {
  if (!buffer || !buffer.length) return "";
  try {
    if (fileType === "pdf") {
      let parser = null;
      try {
        parser = new PDFParse({ data: buffer });
        const result = await parser.getText();
        return cleanText(result?.text || "");
      } finally {
        if (parser) {
          try {
            await parser.destroy();
          } catch {}
        }
      }
    }
    if (fileType === "docx") {
      const result = await mammoth.extractRawText({ buffer });
      return cleanText(result?.value || "");
    }
    return "";
  } catch (err) {
    console.error("TPO FILE EXTRACT ERROR:", err.message);
    return "";
  }
}

function isSafeZipEntryPath(entryName) {
  const normalized = String(entryName || "").replace(/\\/g, "/");
  if (!normalized || normalized.startsWith("/") || /^[a-zA-Z]:/.test(normalized)) return false;
  const parts = normalized.split("/");
  if (parts.some((p) => p === ".." || p === ".")) return false;
  if (normalized.includes("\0")) return false;
  return true;
}

function detectSkillsFromText(text) {
  const clean = String(text || "");
  if (!clean) return { technical: [], soft: [] };

  const techDict = [
    "JavaScript", "TypeScript", "React", "Angular", "Vue", "Next.js", "Node.js", "Express",
    "MongoDB", "MySQL", "PostgreSQL", "SQL", "Python", "Java", "C++", "C#", "PHP", "Go",
    "HTML", "CSS", "Tailwind CSS", "Bootstrap", "Git", "GitHub", "Docker", "Kubernetes",
    "AWS", "Azure", "GCP", "Machine Learning", "Deep Learning", "Artificial Intelligence",
    "Data Science", "Data Analytics", "Pandas", "NumPy", "Scikit-learn", "TensorFlow",
    "Power BI", "Tableau", "Excel", "REST API", "GraphQL", "JWT", "Spring Boot", "Django", "Flask",
  ];
  const softDict = [
    "Communication", "Teamwork", "Leadership", "Problem Solving", "Time Management",
    "Critical Thinking", "Adaptability", "Collaboration", "Presentation", "Analytical Thinking",
  ];

  const matchWord = (term) => {
    const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return new RegExp(`(^|[^a-zA-Z0-9])${escaped}([^a-zA-Z0-9]|$)`, "i").test(clean);
  };

  return {
    technical: techDict.filter(matchWord),
    soft: softDict.filter(matchWord),
  };
}

/**
 * Matches an extracted resume text ONLY against verified student records in the database.
 * Never trusts filename alone to assign student identity.
 */
function matchVerifiedStudent({ extractedText = "", users = [], profiles = [] }) {
  const text = String(extractedText || "");
  if (!text) return null;

  const emailMatches = [...new Set((text.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi) || []).map((e) => e.toLowerCase().trim()))];
  const profileByUser = new Map(profiles.map((p) => [String(p.user?._id || p.user || ""), p]));

  for (const em of emailMatches) {
    const user = users.find((u) => u.role === "student" && String(u.email || "").toLowerCase().trim() === em);
    if (user) {
      return {
        user,
        profile: profileByUser.get(String(user._id)) || null,
        matchedBy: `Verified Email (${em})`,
      };
    }
  }

  // Fallback check: match verified enrollmentNumber from StudentProfile if explicitly present in resume text
  const lowerText = text.toLowerCase();
  for (const prof of profiles) {
    const enr = String(prof.enrollmentNumber || "").trim();
    if (enr.length >= 5 && lowerText.includes(enr.toLowerCase())) {
      const user = users.find((u) => u.role === "student" && String(u._id) === String(prof.user?._id || prof.user));
      if (user) {
        return {
          user,
          profile: prof,
          matchedBy: `Verified Enrollment ID (${enr})`,
        };
      }
    }
  }

  return null;
}

function evaluateDriveEligibility({ profile = null, drive = null, isVerifiedStudent = false }) {
  if (!isVerifiedStudent) {
    return {
      eligibilityStatus: "Unverified Resume",
      eligibilityNotes: "Resume could not be verified against an active student record; manual verification required.",
    };
  }
  if (!drive) {
    return {
      eligibilityStatus: profile?.isProfileComplete ? "Eligible" : "Pending Verification",
      eligibilityNotes: profile?.isProfileComplete
        ? "Verified student profile; no drive-specific criteria selected."
        : "Student academic profile is incomplete; verify CGPA and course manually.",
    };
  }

  const reasons = [];
  const cgpa = Number(profile?.currentCGPA);
  if (Number(drive.minCGPA || 0) > 0) {
    if (!Number.isFinite(cgpa) || cgpa <= 0) {
      return {
        eligibilityStatus: "Pending Verification",
        eligibilityNotes: `Minimum CGPA ${drive.minCGPA} required; student CGPA not verified yet.`,
      };
    }
    if (cgpa < Number(drive.minCGPA)) {
      reasons.push(`CGPA ${cgpa} below minimum ${drive.minCGPA}`);
    }
  }

  const backlogs = Number(profile?.backlogs ?? 0);
  if (drive.maxBacklogs !== undefined && drive.maxBacklogs !== null && backlogs > Number(drive.maxBacklogs)) {
    reasons.push(`Active backlogs (${backlogs}) exceed limit (${drive.maxBacklogs})`);
  }

  if (Array.isArray(drive.eligibleCourses) && drive.eligibleCourses.length > 0) {
    const studentCourse = String(profile?.course || "").toLowerCase().trim();
    const okCourse = studentCourse && drive.eligibleCourses.some((c) => studentCourse.includes(String(c).toLowerCase().trim()) || String(c).toLowerCase().trim().includes(studentCourse));
    if (!okCourse) {
      reasons.push(`Course "${profile?.course || "Unspecified"}" outside eligible courses (${drive.eligibleCourses.join(", ")})`);
    }
  }

  if (Array.isArray(drive.eligibleDepartments) && drive.eligibleDepartments.length > 0) {
    const studentDept = String(profile?.specialization || profile?.course || "").toLowerCase().trim();
    const okDept = studentDept && drive.eligibleDepartments.some((d) => studentDept.includes(String(d).toLowerCase().trim()));
    if (!okDept) {
      reasons.push(`Department "${profile?.specialization || "Unspecified"}" outside eligible departments`);
    }
  }

  if (drive.graduationYear && profile?.graduationYear && Number(profile.graduationYear) !== Number(drive.graduationYear)) {
    reasons.push(`Graduation year ${profile.graduationYear} != ${drive.graduationYear}`);
  }

  if (reasons.length > 0) {
    return {
      eligibilityStatus: "Ineligible",
      eligibilityNotes: reasons.join("; "),
    };
  }

  return {
    eligibilityStatus: "Eligible",
    eligibilityNotes: "Meets configured drive academic & eligibility criteria.",
  };
}

function computeTransparentRankingScore({ atsScore = 0, jdMatchScore = null, cgpa = null, resumeCompletionPct = 0 }) {
  const ats = Number(atsScore || 0);
  const jd = jdMatchScore !== null && jdMatchScore !== undefined ? Number(jdMatchScore) : ats;
  const comp = Number(resumeCompletionPct || 0);
  const cgpaNorm = cgpa && Number(cgpa) > 0 ? Math.min(100, (Number(cgpa) / 10) * 100) : 0;
  return Math.round(jd * 0.45 + ats * 0.35 + comp * 0.1 + cgpaNorm * 0.1);
}

/**
 * Safely extracts and validates a ZIP archive buffer containing .pdf and .docx resumes.
 */
async function processBulkZipUpload({ zipBuffer, batchId, existingHashes = new Set(), users = [], profiles = [] }) {
  let zip;
  try {
    zip = new AdmZip(zipBuffer);
  } catch (err) {
    throw new Error("Invalid or corrupted ZIP archive.");
  }

  const allEntries = zip.getEntries();
  const validEntries = allEntries.filter((entry) => {
    if (entry.isDirectory) return false;
    const name = String(entry.entryName || "");
    if (name.startsWith("__MACOSX/") || path.basename(name).startsWith("._")) return false;
    return true;
  });

  if (validEntries.length === 0) {
    throw new Error("The ZIP archive does not contain any files.");
  }
  if (validEntries.length > MAX_ZIP_FILES) {
    throw new Error(`ZIP archive contains ${validEntries.length} files. Maximum allowed per batch is ${MAX_ZIP_FILES}.`);
  }

  const batchDir = path.join(TPO_UPLOAD_ROOT, String(batchId));
  ensureDir(batchDir);

  const batchItems = [];
  const seenInBatch = new Set();

  for (const entry of validEntries) {
    const rawName = String(entry.entryName || "");
    const safeDisplayName = path.basename(rawName);

    if (!isSafeZipEntryPath(rawName)) {
      batchItems.push({
        originalFilename: safeDisplayName || rawName,
        fileType: "unknown",
        fileSize: 0,
        status: "failed",
        reason: "Rejected unsafe file path inside ZIP archive.",
      });
      continue;
    }

    const ext = path.extname(safeDisplayName).toLowerCase();
    if (![".pdf", ".docx"].includes(ext)) {
      batchItems.push({
        originalFilename: safeDisplayName,
        fileType: "unknown",
        fileSize: Number(entry.header?.size || 0),
        status: "failed",
        reason: "Unsupported file format. Only PDF and DOCX resumes are allowed.",
      });
      continue;
    }

    const fileType = ext === ".pdf" ? "pdf" : "docx";
    const data = entry.getData();

    if (!data || !data.length) {
      batchItems.push({
        originalFilename: safeDisplayName,
        fileType,
        fileSize: 0,
        status: "failed",
        reason: "Empty file.",
      });
      continue;
    }

    if (data.length > MAX_SINGLE_FILE_BYTES) {
      batchItems.push({
        originalFilename: safeDisplayName,
        fileType,
        fileSize: data.length,
        status: "failed",
        reason: "File exceeds maximum 5 MB individual resume limit.",
      });
      continue;
    }

    const fileHash = crypto.createHash("sha256").update(data).digest("hex");
    if (seenInBatch.has(fileHash) || existingHashes.has(fileHash)) {
      batchItems.push({
        originalFilename: safeDisplayName,
        fileType,
        fileSize: data.length,
        fileHash,
        status: "duplicate",
        isDuplicate: true,
        reason: "Duplicate resume detected (identical file content hash already present).",
      });
      continue;
    }
    seenInBatch.add(fileHash);

    const extractedText = await extractTextFromBuffer(data, fileType);
    if (!extractedText || extractedText.length < 30) {
      batchItems.push({
        originalFilename: safeDisplayName,
        fileType,
        fileSize: data.length,
        fileHash,
        status: "failed",
        reason: "No readable text extracted (possibly a scanned/image-only PDF). Request a text-based PDF/DOCX.",
      });
      continue;
    }

    const uniqueFileName = `${crypto.randomUUID()}.${fileType}`;
    const storedPath = path.join(batchDir, uniqueFileName);
    fs.writeFileSync(storedPath, data);

    const match = matchVerifiedStudent({ extractedText, users, profiles });
    const detected = detectSkillsFromText(extractedText);
    const detChecks = computeDeterministicChecks(null, extractedText);

    batchItems.push({
      originalFilename: safeDisplayName,
      fileType,
      fileSize: data.length,
      fileHash,
      status: match ? "processed" : "manual_review",
      needsManualReview: !match,
      reason: match
        ? `Associated via ${match.matchedBy}`
        : "No verified student email or enrollment ID found inside text — queued for manual verification.",
      matchedStudent: match,
      storedPath,
      extractedText,
      extractedTextPreview: extractedText.slice(0, 400),
      detectedSkills: detected,
      completenessPct: detChecks.completenessPct,
    });
  }

  return batchItems;
}

function filterScreeningResults(results = [], query = {}) {
  const {
    minAts,
    maxAts,
    minJd,
    minCgpa,
    department,
    course,
    graduationYear,
    eligibility,
    minCompletion,
    company,
    jobRole,
    shortlistStatus,
    batchId,
    driveId,
    skills,
    skillLogic = "AND",
    softSkills,
    search,
  } = query;

  const techFilterList = String(skills || "")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  const softFilterList = String(softSkills || "")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  const logic = String(skillLogic || "AND").toUpperCase() === "OR" ? "OR" : "AND";

  return results.filter((row) => {
    if (batchId && String(row.batchId || "") !== String(batchId)) return false;
    if (driveId && String(row.driveId || "") !== String(driveId)) return false;
    if (minAts !== undefined && minAts !== "" && (row.atsScore === null || Number(row.atsScore) < Number(minAts))) return false;
    if (maxAts !== undefined && maxAts !== "" && (row.atsScore === null || Number(row.atsScore) > Number(maxAts))) return false;
    if (minJd !== undefined && minJd !== "" && (row.jdMatchScore === null || Number(row.jdMatchScore) < Number(minJd))) return false;
    if (minCgpa !== undefined && minCgpa !== "" && (row.cgpa === null || Number(row.cgpa) < Number(minCgpa))) return false;
    if (minCompletion !== undefined && minCompletion !== "" && Number(row.resumeCompletionPct || 0) < Number(minCompletion)) return false;

    if (department && !String(row.department || "").toLowerCase().includes(String(department).toLowerCase())) return false;
    if (course && !String(row.course || "").toLowerCase().includes(String(course).toLowerCase())) return false;
    if (graduationYear && Number(row.graduationYear) !== Number(graduationYear)) return false;
    if (eligibility && eligibility !== "All" && String(row.eligibilityStatus || "") !== String(eligibility)) return false;
    if (company && !String(row.companyName || row.shortlistedCompany || "").toLowerCase().includes(String(company).toLowerCase())) return false;
    if (jobRole && !String(row.jobRole || "").toLowerCase().includes(String(jobRole).toLowerCase())) return false;
    if (shortlistStatus && shortlistStatus !== "All" && String(row.shortlistStatus || "Pending") !== String(shortlistStatus)) return false;

    if (techFilterList.length > 0) {
      const candidateSkills = (row.skills || []).map((s) => String(s).toLowerCase());
      const matchesTech =
        logic === "AND"
          ? techFilterList.every((reqSkill) => candidateSkills.some((cs) => cs.includes(reqSkill)))
          : techFilterList.some((reqSkill) => candidateSkills.some((cs) => cs.includes(reqSkill)));
      if (!matchesTech) return false;
    }

    if (softFilterList.length > 0) {
      const candidateSoft = (row.softSkills || []).map((s) => String(s).toLowerCase());
      const matchesSoft = softFilterList.every((reqS) => candidateSoft.some((cs) => cs.includes(reqS)));
      if (!matchesSoft) return false;
    }

    if (search) {
      const q = String(search).toLowerCase();
      const hay = [
        row.candidateName,
        row.candidateEmail,
        row.authorizedStudentId,
        row.course,
        row.department,
        row.originalFilename,
        ...(row.skills || []),
      ]
        .join(" ")
        .toLowerCase();
      if (!hay.includes(q)) return false;
    }

    return true;
  });
}

function buildBatchAnalytics({
  students = [],
  profiles = [],
  studioDocs = [],
  uploadedResumes = [],
  screeningResults = [],
  drives = [],
  filters = {},
}) {
  const profileByUser = new Map(profiles.map((p) => [String(p.user?._id || p.user || ""), p]));

  const filteredStudents = students.filter((u) => {
    const p = profileByUser.get(String(u._id)) || {};
    const dept = p.specialization || p.course || "";
    const course = p.course || u.course || "";
    const gradYear = p.graduationYear || "";
    if (filters.department && !String(dept).toLowerCase().includes(String(filters.department).toLowerCase())) return false;
    if (filters.course && !String(course).toLowerCase().includes(String(filters.course).toLowerCase())) return false;
    if (filters.graduationYear && Number(gradYear) !== Number(filters.graduationYear)) return false;
    if (filters.academicYear && filters.driveId) {
      const d = drives.find((dr) => String(dr._id) === String(filters.driveId));
      if (d?.academicYear && d.academicYear !== filters.academicYear) return false;
    }
    return true;
  });

  const allowedStudentIds = new Set(filteredStudents.map((s) => String(s._id)));

  const relevantStudio = studioDocs.filter((d) => allowedStudentIds.has(String(d.studentId)));
  const relevantUploaded = uploadedResumes.filter((r) => allowedStudentIds.has(String(r.user)));
  const relevantScreenings = screeningResults.filter((sr) => {
    if (filters.driveId && String(sr.driveId || "") !== String(filters.driveId)) return false;
    if (filters.department && !String(sr.department || "").toLowerCase().includes(String(filters.department).toLowerCase())) return false;
    if (filters.course && !String(sr.course || "").toLowerCase().includes(String(filters.course).toLowerCase())) return false;
    if (filters.graduationYear && Number(sr.graduationYear) !== Number(filters.graduationYear)) return false;
    if (sr.studentId && !allowedStudentIds.has(String(sr.studentId))) return false;
    return true;
  });

  const atsScores = [];
  const jdScores = [];
  const completionPcts = [];
  const missingTechCounts = new Map();
  const missingSoftCounts = new Map();
  const trendPoints = [];

  for (const doc of relevantStudio) {
    const score = doc.latestAnalysis?.estimatedAtsScore;
    if (typeof score === "number") atsScores.push(score);
    const comp = doc.latestAnalysis?.completenessScore ?? computeDeterministicChecks(doc.data).completenessPct;
    completionPcts.push(comp);
    for (const kw of doc.latestAnalysis?.missingRelevantKeywords || []) {
      missingTechCounts.set(kw, (missingTechCounts.get(kw) || 0) + 1);
    }
    for (const h of doc.analysisHistory || []) {
      if (typeof h.score === "number" && h.analysedAt) {
        trendPoints.push({ date: String(h.analysedAt).slice(0, 10), score: h.score });
      }
    }
  }

  for (const up of relevantUploaded) {
    if (typeof up.atsScore === "number" && up.atsScore > 0) atsScores.push(up.atsScore);
    if (typeof up.aiAnalysis?.completenessScore === "number") completionPcts.push(up.aiAnalysis.completenessScore);
    for (const kw of up.aiAnalysis?.missingRelevantKeywords || []) {
      missingTechCounts.set(kw, (missingTechCounts.get(kw) || 0) + 1);
    }
  }

  for (const sr of relevantScreenings) {
    if (typeof sr.atsScore === "number") atsScores.push(sr.atsScore);
    if (typeof sr.jdMatchScore === "number") jdScores.push(sr.jdMatchScore);
    if (typeof sr.resumeCompletionPct === "number") completionPcts.push(sr.resumeCompletionPct);
    for (const ms of sr.missingSkills || []) {
      missingTechCounts.set(ms, (missingTechCounts.get(ms) || 0) + 1);
    }
    for (const mss of sr.missingSoftSkills || []) {
      missingSoftCounts.set(mss, (missingSoftCounts.get(mss) || 0) + 1);
    }
    if (typeof sr.atsScore === "number" && (sr.screenedAt || sr.createdAt)) {
      trendPoints.push({ date: String(sr.screenedAt || sr.createdAt).slice(0, 10), score: sr.atsScore });
    }
  }

  const avg = (arr) => (arr.length ? Math.round(arr.reduce((a, b) => a + b, 0) / arr.length) : 0);

  const studentsWithResumes = new Set([
    ...relevantStudio.map((d) => String(d.studentId)),
    ...relevantUploaded.map((r) => String(r.user)),
    ...relevantScreenings.filter((s) => s.studentId).map((s) => String(s.studentId)),
  ]);

  const completeResumes = completionPcts.filter((p) => p >= 75).length;
  const incompleteResumes = completionPcts.filter((p) => p < 75).length;
  const studentsRequiringImprovement = atsScores.filter((s) => s < 65).length;

  // Distribution buckets
  const buckets = [
    { range: "0-39", count: 0 },
    { range: "40-59", count: 0 },
    { range: "60-74", count: 0 },
    { range: "75-89", count: 0 },
    { range: "90-100", count: 0 },
  ];
  for (const s of atsScores) {
    if (s < 40) buckets[0].count += 1;
    else if (s < 60) buckets[1].count += 1;
    else if (s < 75) buckets[2].count += 1;
    else if (s < 90) buckets[3].count += 1;
    else buckets[4].count += 1;
  }

  // Department-wise readiness
  const deptMap = new Map();
  for (const st of filteredStudents) {
    const p = profileByUser.get(String(st._id)) || {};
    const dept = p.specialization || p.course || "Unspecified";
    if (!deptMap.has(dept)) deptMap.set(dept, { department: dept, students: 0, withResume: 0, scores: [] });
    const entry = deptMap.get(dept);
    entry.students += 1;
    if (studentsWithResumes.has(String(st._id))) entry.withResume += 1;
    const stStudio = relevantStudio.find((d) => String(d.studentId) === String(st._id) && typeof d.latestAnalysis?.estimatedAtsScore === "number");
    const stScreen = relevantScreenings.find((s) => String(s.studentId) === String(st._id) && typeof s.atsScore === "number");
    const sc = stStudio?.latestAnalysis?.estimatedAtsScore ?? stScreen?.atsScore;
    if (typeof sc === "number") entry.scores.push(sc);
  }
  const departmentReadiness = [...deptMap.values()].map((d) => ({
    department: d.department,
    students: d.students,
    resumesReady: d.withResume,
    avgAtsScore: avg(d.scores),
    readinessPct: d.students ? Math.round((d.withResume / d.students) * 100) : 0,
  }));

  // Graduation year readiness
  const yearMap = new Map();
  for (const st of filteredStudents) {
    const p = profileByUser.get(String(st._id)) || {};
    const yr = p.graduationYear ? String(p.graduationYear) : "Unspecified";
    if (!yearMap.has(yr)) yearMap.set(yr, { graduationYear: yr, students: 0, withResume: 0, scores: [] });
    const entry = yearMap.get(yr);
    entry.students += 1;
    if (studentsWithResumes.has(String(st._id))) entry.withResume += 1;
    const stStudio = relevantStudio.find((d) => String(d.studentId) === String(st._id) && typeof d.latestAnalysis?.estimatedAtsScore === "number");
    if (stStudio) entry.scores.push(stStudio.latestAnalysis.estimatedAtsScore);
  }
  const graduationYearReadiness = [...yearMap.values()].map((y) => ({
    graduationYear: y.graduationYear,
    students: y.students,
    resumesReady: y.withResume,
    avgAtsScore: avg(y.scores),
  }));

  // Historical trends grouped by date
  const dateMap = new Map();
  for (const pt of trendPoints) {
    if (!dateMap.has(pt.date)) dateMap.set(pt.date, []);
    dateMap.get(pt.date).push(pt.score);
  }
  const historicalTrends = [...dateMap.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .slice(-14)
    .map(([date, scores]) => ({ date, avgScore: avg(scores), analysesCount: scores.length }));

  const topMissingTech = [...missingTechCounts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10)
    .map(([skill, count]) => ({ skill, count }));
  const topMissingSoft = [...missingSoftCounts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10)
    .map(([skill, count]) => ({ skill, count }));

  return {
    metrics: {
      totalRegisteredStudents: filteredStudents.length,
      totalResumesUploaded: relevantStudio.length + relevantUploaded.length + relevantScreenings.filter((s) => s.sourceType === "bulk_zip").length,
      totalResumesAnalysed: atsScores.length,
      averageAtsScore: avg(atsScores),
      averageJdMatchScore: avg(jdScores),
      completeResumes,
      incompleteResumes,
      studentsRequiringImprovement,
      shortlistedCount: relevantScreenings.filter((s) => s.shortlistStatus === "Shortlisted").length,
    },
    charts: {
      atsDistribution: buckets,
      completenessBreakdown: [
        { name: "Complete (>=75%)", value: completeResumes },
        { name: "Needs Completion (<75%)", value: incompleteResumes },
      ].filter((x) => x.value > 0),
      departmentReadiness,
      graduationYearReadiness,
      topMissingTech,
      topMissingSoft,
      historicalTrends,
    },
    availableFilters: {
      departments: [...new Set(profiles.map((p) => p.specialization || p.course).filter(Boolean))],
      courses: [...new Set(profiles.map((p) => p.course).filter(Boolean))],
      graduationYears: [...new Set(profiles.map((p) => p.graduationYear).filter(Boolean))].sort(),
    },
  };
}

function buildShortlistWorkbookBuffer(results = [], format = "xlsx") {
  const rows = results.map((r, idx) => ({
    "S.No": idx + 1,
    "Candidate Name": r.candidateName || "Unverified Candidate",
    "Authorized Student ID": r.authorizedStudentId || "Manual Review",
    "Email": r.candidateEmail || "",
    "Course": r.course || "",
    "Department": r.department || "",
    "CGPA": r.cgpa ?? "",
    "Graduation Year": r.graduationYear ?? "",
    "Eligibility Status": r.eligibilityStatus || "",
    "ATS Score (Est.)": r.atsScore ?? "",
    "JD Match Score (Est.)": r.jdMatchScore ?? "",
    "Ranking Score": r.rankingScore ?? "",
    "Matching Skills": (r.matchingSkills || r.skills || []).join(", "),
    "Missing Skills": (r.missingSkills || []).join(", "),
    "Shortlist Status": r.shortlistStatus || "Pending",
    "Company / Drive": r.shortlistedCompany || r.companyName || "",
    "Job Role": r.jobRole || "",
    "Coordinator Notes": r.reviewNotes || "",
    "Internal Reference ID": String(r._id || ""),
  }));

  const worksheet = XLSX.utils.json_to_sheet(rows);
  if (format === "csv") {
    const csv = XLSX.utils.sheet_to_csv(worksheet);
    return Buffer.from(csv, "utf8");
  }
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, "Shortlisted Candidates");
  return XLSX.write(workbook, { type: "buffer", bookType: "xlsx" });
}

module.exports = {
  TPO_UPLOAD_ROOT,
  extractTextFromBuffer,
  detectSkillsFromText,
  matchVerifiedStudent,
  evaluateDriveEligibility,
  computeTransparentRankingScore,
  processBulkZipUpload,
  filterScreeningResults,
  buildBatchAnalytics,
  buildShortlistWorkbookBuffer,
};
