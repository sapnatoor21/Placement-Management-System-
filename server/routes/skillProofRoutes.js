const fs = require("fs");
const path = require("path");
const express = require("express");
const multer = require("multer");
const unifiedAuth = require("../middleware/unifiedAuth");
const allowRoles = require("../middleware/roleMiddleware");
const { createRateLimiter } = require("../utils/rateLimiter");
const {
  findAll,
  findOne,
  findById,
  createDoc,
  updateById,
  deleteById,
  emitUserNotification,
} = require("../utils/dualStore");
const {
  ensureSkillProofDefaults,
  sanitizeQuestionForStudent,
  evaluateAttemptAnswers,
  generateCertificateId,
  syncSkillPassportAfterEvaluation,
  getOrCreatePassport,
  generateShareToken,
  isSkillExpired,
} = require("../services/skillProofService");
const { runIsolatedSqlQuery } = require("../utils/sqlSandboxService");
const {
  getExecutionProviderConfig,
  executeCode,
  evaluateCodingTestCases,
} = require("../utils/codeExecutionService");
const { QUESTION_TYPES, DIFFICULTIES } = require("../models/SkillQuestion");
const { PROFICIENCY_LEVELS, VERIFICATION_STATUSES } = require("../models/StudentSkill");

const router = express.Router();

const EVIDENCE_DIR = path.join(__dirname, "..", "uploads", "skillproof");
if (!fs.existsSync(EVIDENCE_DIR)) {
  fs.mkdirSync(EVIDENCE_DIR, { recursive: true });
}

const evidenceUpload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, EVIDENCE_DIR),
    filename: (req, file, cb) => {
      const safeExt = path.extname(file.originalname || "").replace(/[^a-zA-Z0-9.]/g, "").slice(0, 10);
      const safeBase = path
        .basename(file.originalname || "evidence", safeExt)
        .replace(/[^a-zA-Z0-9_-]/g, "_")
        .slice(0, 40);
      cb(null, `${String(req.userId || "user")}_${Date.now()}_${safeBase}${safeExt}`);
    },
  }),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const allowed = /\.(pdf|docx?|png|jpe?g|zip|txt)$/i;
    if (allowed.test(file.originalname || "")) return cb(null, true);
    return cb(new Error("Allowed evidence files: PDF, DOC, DOCX, PNG, JPG, ZIP, TXT (max 5 MB)."));
  },
});

const execRateLimit = createRateLimiter({ windowMs: 60_000, max: 25, message: "Code/SQL execution rate limit exceeded. Please wait a minute." });
const submitRateLimit = createRateLimiter({ windowMs: 60_000, max: 20, message: "Assessment action rate limit exceeded. Please wait briefly." });
const publicPassportLimit = createRateLimiter({ windowMs: 60_000, max: 40, keyFn: (req) => `pub:${req.ip}` });

function isSafeHttpUrl(value) {
  if (!value) return true;
  return /^https?:\/\/\S+$/i.test(String(value).trim()) || String(value).startsWith("/api/skillproof/evidence/file/");
}

function getEffectiveSkillStatus(skill) {
  if (skill.verificationStatus === "Verified" && isSkillExpired(skill)) {
    return "Expired";
  }
  return skill.verificationStatus || "Self-Declared";
}

// ==================== PUBLIC PASSPORT (NO AUTH) ====================
router.get("/passport/public/:token", publicPassportLimit, async (req, res) => {
  try {
    await ensureSkillProofDefaults();
    const token = String(req.params.token || "").trim();
    if (!token) return res.status(400).json({ success: false, message: "Share token is required." });

    const passport = await findOne("skillPassports", { shareToken: token, shareEnabled: true });
    if (!passport) {
      return res.status(404).json({ success: false, message: "Shared SkillProof passport not found or sharing was revoked." });
    }

    const [student, profile, rawSkills, logs] = await Promise.all([
      findById("users", passport.studentId),
      findOne("studentProfiles", { user: String(passport.studentId) }),
      findAll("studentSkills", { studentId: String(passport.studentId) }),
      findAll("skillVerificationLogs", { studentId: String(passport.studentId) }, { sort: { createdAt: -1 }, limit: 15 }),
    ]);

    if (!student) {
      return res.status(404).json({ success: false, message: "Student profile unavailable." });
    }

    const vis = passport.visibilitySettings || {};
    const skills = rawSkills
      .map((s) => ({ ...s, verificationStatus: getEffectiveSkillStatus(s) }))
      .filter((s) => vis.showSelfDeclared || s.verificationStatus === "Verified")
      .map((s) => ({
        _id: String(s._id),
        skillName: s.skillName,
        category: s.category,
        proficiencyLevel: s.proficiencyLevel,
        description: s.description,
        relatedProject: s.relatedProject,
        githubUrl: vis.showEvidenceLinks !== false ? s.githubUrl : "",
        demoUrl: vis.showEvidenceLinks !== false ? s.demoUrl : "",
        verificationStatus: s.verificationStatus,
        verificationSource: s.verificationSource,
        assessmentTitle: s.assessmentTitle,
        companyName: vis.showCompanyNames !== false ? s.companyName : "",
        score: vis.showScores !== false ? s.score : null,
        maxMarks: vis.showScores !== false ? s.maxMarks : null,
        percentage: vis.showScores !== false ? s.percentage : null,
        verifiedAt: s.verifiedAt,
        expiresAt: s.expiresAt,
      }));

    return res.json({
      success: true,
      passport: {
        headline: passport.headline || "",
        studentName: profile?.fullName || student.name,
        college: vis.showCourseAndCollege !== false ? (profile?.collegeName || student.college || "") : "",
        course: vis.showCourseAndCollege !== false ? (profile?.course || student.course || "") : "",
        specialization: vis.showCourseAndCollege !== false ? (profile?.specialization || "") : "",
        graduationYear: vis.showCourseAndCollege !== false ? (profile?.graduationYear || null) : null,
        cgpa: vis.showCgpa === true ? (profile?.currentCGPA ?? null) : null,
        email: vis.showEmail === true ? student.email : null,
        visibilitySettings: vis,
        verifiedCount: rawSkills.filter((s) => getEffectiveSkillStatus(s) === "Verified").length,
        totalSkills: rawSkills.length,
        skills,
        recentActivity: logs
          .filter((l) => l.status === "Verified")
          .slice(0, 8)
          .map((l) => ({
            skillName: l.skillName,
            action: l.action,
            source: l.source,
            assessmentName: l.assessmentName,
            companyName: vis.showCompanyNames !== false ? l.companyName : "",
            percentage: vis.showScores !== false ? l.percentage : null,
            createdAt: l.createdAt,
          })),
      },
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message || "Unable to load shared SkillProof passport." });
  }
});

// ==================== SKILL CATEGORIES ====================
router.get("/categories", unifiedAuth, async (_req, res) => {
  try {
    await ensureSkillProofDefaults();
    const categories = await findAll("skillCategories", {}, { sort: { sortOrder: 1, name: 1 } });
    return res.json({ success: true, categories });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message || "Unable to load skill categories." });
  }
});

router.post("/categories", unifiedAuth, allowRoles("admin"), async (req, res) => {
  try {
    await ensureSkillProofDefaults();
    const name = String(req.body?.name || "").trim();
    if (!name) return res.status(400).json({ success: false, message: "Category name is required." });
    const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    const existing = await findOne("skillCategories", { slug });
    if (existing) return res.status(409).json({ success: false, message: "A category with this name already exists." });
    const skills = Array.isArray(req.body?.skills)
      ? req.body.skills.map((s) => String(s).trim()).filter(Boolean)
      : String(req.body?.skills || "").split(",").map((s) => s.trim()).filter(Boolean);
    const created = await createDoc("skillCategories", {
      name,
      slug,
      description: String(req.body?.description || "").trim(),
      skills: Array.from(new Set(skills)),
      isDefault: false,
      isActive: true,
      sortOrder: Number(req.body?.sortOrder || 10),
      createdBy: req.userId,
    });
    return res.status(201).json({ success: true, category: created });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message || "Unable to create category." });
  }
});

router.patch("/categories/:id", unifiedAuth, allowRoles("admin"), async (req, res) => {
  try {
    const existing = await findById("skillCategories", req.params.id);
    if (!existing) return res.status(404).json({ success: false, message: "Category not found." });
    const patch = {};
    if (req.body?.name !== undefined) {
      const name = String(req.body.name).trim();
      if (!name) return res.status(400).json({ success: false, message: "Category name cannot be empty." });
      patch.name = name;
      patch.slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    }
    if (req.body?.description !== undefined) patch.description = String(req.body.description).trim();
    if (req.body?.isActive !== undefined) patch.isActive = Boolean(req.body.isActive);
    if (req.body?.skills !== undefined) {
      const skills = Array.isArray(req.body.skills)
        ? req.body.skills.map((s) => String(s).trim()).filter(Boolean)
        : String(req.body.skills).split(",").map((s) => s.trim()).filter(Boolean);
      patch.skills = Array.from(new Set(skills));
    }
    const updated = await updateById("skillCategories", req.params.id, patch);
    return res.json({ success: true, category: updated });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message || "Unable to update category." });
  }
});

router.delete("/categories/:id", unifiedAuth, allowRoles("admin"), async (req, res) => {
  try {
    const existing = await findById("skillCategories", req.params.id);
    if (!existing) return res.status(404).json({ success: false, message: "Category not found." });
    await deleteById("skillCategories", req.params.id);
    return res.json({ success: true });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message || "Unable to delete category." });
  }
});

// ==================== STUDENT DIRECTORY (FOR RECRUITER/ADMIN ASSIGNMENT) ====================
router.get("/students-directory", unifiedAuth, allowRoles("recruiter", "admin"), async (_req, res) => {
  try {
    const [students, profiles] = await Promise.all([
      findAll("users", { role: "student" }),
      findAll("studentProfiles", {}),
    ]);
    const profMap = new Map(profiles.map((p) => [String(p.user), p]));
    const list = students
      .filter((u) => u.isActive !== false)
      .map((u) => {
        const p = profMap.get(String(u._id));
        return {
          _id: String(u._id),
          name: p?.fullName || u.name,
          email: u.email,
          course: p?.course || u.course || "",
          cgpa: p?.currentCGPA ?? null,
          enrollmentNumber: p?.enrollmentNumber || "",
        };
      });
    return res.json({ success: true, students: list });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message || "Unable to load students." });
  }
});

// ==================== EVIDENCE FILE UPLOAD & DOWNLOAD ====================
router.post("/evidence/upload", unifiedAuth, allowRoles("student"), (req, res) => {
  evidenceUpload.single("evidenceFile")(req, res, (err) => {
    if (err) {
      return res.status(400).json({ success: false, message: err.message || "Evidence upload failed." });
    }
    if (!req.file) {
      return res.status(400).json({ success: false, message: "Please select an evidence file to upload." });
    }
    return res.status(201).json({
      success: true,
      documentName: req.file.originalname,
      documentUrl: `/api/skillproof/evidence/file/${encodeURIComponent(req.file.filename)}`,
    });
  });
});

router.get("/evidence/file/:filename", unifiedAuth, async (req, res) => {
  try {
    const rawName = path.basename(String(req.params.filename || ""));
    const fullPath = path.resolve(EVIDENCE_DIR, rawName);
    if (!fullPath.startsWith(EVIDENCE_DIR + path.sep) || !fs.existsSync(fullPath)) {
      return res.status(404).json({ success: false, message: "Evidence file not found." });
    }
    const ownerPrefix = rawName.split("_")[0];
    const isOwner = String(ownerPrefix) === String(req.userId);
    const isStaff = ["admin", "recruiter"].includes(String(req.user?.role || "").toLowerCase());
    if (!isOwner && !isStaff) {
      return res.status(403).json({ success: false, message: "Access denied to this evidence file." });
    }
    return res.download(fullPath, rawName);
  } catch (error) {
    return res.status(500).json({ success: false, message: "Unable to download evidence file." });
  }
});

// ==================== STUDENT SKILLPROOF DASHBOARD & SKILLS ====================
router.get("/dashboard", unifiedAuth, allowRoles("student"), async (req, res) => {
  try {
    await ensureSkillProofDefaults();
    const studentId = String(req.userId);
    const [rawSkills, attempts, assessments, logs, categories, passport, profile] = await Promise.all([
      findAll("studentSkills", { studentId }),
      findAll("skillAssessmentAttempts", { studentId }, { sort: { createdAt: -1 } }),
      findAll("skillAssessments", { isActive: true, isPublished: true }),
      findAll("skillVerificationLogs", { studentId }, { sort: { createdAt: -1 }, limit: 25 }),
      findAll("skillCategories", { isActive: true }, { sort: { sortOrder: 1 } }),
      getOrCreatePassport(studentId),
      findOne("studentProfiles", { user: studentId }),
    ]);

    const skills = rawSkills.map((s) => ({
      ...s,
      verificationStatus: getEffectiveSkillStatus(s),
    }));

    const assessMap = new Map(assessments.map((a) => [String(a._id), a]));
    const completedAttempts = attempts.filter((a) =>
      ["evaluated", "pending_manual_review", "evaluation_failed", "processing"].includes(a.status)
    );
    const completedCompanyAttempts = completedAttempts.filter(
      (a) => assessMap.get(String(a.assessmentId))?.assessmentKind === "company"
    );
    const evaluatedAttempts = completedAttempts.filter((a) => a.status === "evaluated");
    const averageScore = evaluatedAttempts.length
      ? Math.round(
          (evaluatedAttempts.reduce((acc, a) => acc + Number(a.percentage || 0), 0) /
            evaluatedAttempts.length) *
            10
        ) / 10
      : 0;

    const totalSkills = skills.length;
    const verifiedCount = skills.filter((s) => s.verificationStatus === "Verified").length;
    const awaitingVerificationCount = skills.filter((s) =>
      ["Evidence Submitted", "Assessment Pending"].includes(s.verificationStatus)
    ).length;
    const needsImprovementCount = skills.filter((s) =>
      ["Needs Improvement", "Expired"].includes(s.verificationStatus)
    ).length;
    const selfDeclaredCount = skills.filter((s) => s.verificationStatus === "Self-Declared").length;
    const verificationProgressPct = totalSkills > 0 ? Math.round((verifiedCount / totalSkills) * 100) : 0;

    return res.json({
      success: true,
      summary: {
        totalSkills,
        verifiedCount,
        awaitingVerificationCount,
        needsImprovementCount,
        selfDeclaredCount,
        completedAssessmentsCount: completedAttempts.length,
        completedCompanyAssessmentsCount: completedCompanyAttempts.length,
        averageScore,
        verificationProgressPct,
      },
      skills,
      recentActivity: logs,
      assessmentScores: completedAttempts.slice(0, 15).map((a) => {
        const meta = assessMap.get(String(a.assessmentId));
        return {
          _id: String(a._id),
          assessmentId: String(a.assessmentId),
          title: meta?.title || "Assessment",
          targetSkill: meta?.targetSkill || "",
          assessmentKind: meta?.assessmentKind || "company",
          companyName: meta?.companyName || "",
          totalScore: a.totalScore,
          maxMarks: a.maxMarks,
          percentage: a.percentage,
          passed: a.passed,
          status: a.status,
          submittedAt: a.submittedAt || a.createdAt,
        };
      }),
      categories,
      passport,
      student: {
        name: profile?.fullName || req.user.name,
        email: req.user.email,
        course: profile?.course || req.user.course || "",
        college: profile?.collegeName || req.user.college || "",
        cgpa: profile?.currentCGPA ?? null,
      },
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message || "Unable to load SkillProof dashboard." });
  }
});

router.get("/skills", unifiedAuth, async (req, res) => {
  try {
    await ensureSkillProofDefaults();
    const targetStudentId =
      req.user.role === "student"
        ? String(req.userId)
        : String(req.query.studentId || "");
    if (!targetStudentId) {
      return res.status(400).json({ success: false, message: "studentId is required." });
    }
    const skills = await findAll("studentSkills", { studentId: targetStudentId }, { sort: { updatedAt: -1 } });
    return res.json({
      success: true,
      skills: skills.map((s) => ({ ...s, verificationStatus: getEffectiveSkillStatus(s) })),
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message || "Unable to fetch skills." });
  }
});

router.post("/skills", unifiedAuth, allowRoles("student"), async (req, res) => {
  try {
    const skillName = String(req.body?.skillName || "").trim();
    if (!skillName) return res.status(400).json({ success: false, message: "Skill name is required." });

    const proficiencyLevel = PROFICIENCY_LEVELS.includes(req.body?.proficiencyLevel)
      ? req.body.proficiencyLevel
      : "Beginner";

    const githubUrl = String(req.body?.githubUrl || "").trim();
    const demoUrl = String(req.body?.demoUrl || "").trim();
    const documentUrl = String(req.body?.documentUrl || "").trim();
    if (!isSafeHttpUrl(githubUrl) || !isSafeHttpUrl(demoUrl) || !isSafeHttpUrl(documentUrl)) {
      return res.status(400).json({ success: false, message: "Evidence URLs must start with http:// or https://." });
    }

    const existing = await findAll("studentSkills", { studentId: String(req.userId) });
    if (existing.some((s) => String(s.skillName || "").toLowerCase() === skillName.toLowerCase())) {
      return res.status(409).json({ success: false, message: `You already added "${skillName}". Update its evidence instead.` });
    }

    const relatedProject = String(req.body?.relatedProject || "").trim();
    const hasEvidence = Boolean(relatedProject || githubUrl || demoUrl || documentUrl);
    // CRITICAL RULE: Self-declared skills NEVER automatically become Verified.
    const initialStatus = hasEvidence ? "Evidence Submitted" : "Self-Declared";

    const created = await createDoc("studentSkills", {
      studentId: String(req.userId),
      skillName,
      category: String(req.body?.category || "Other").trim(),
      proficiencyLevel,
      description: String(req.body?.description || "").trim(),
      relatedProject,
      githubUrl,
      demoUrl,
      documentUrl,
      documentName: String(req.body?.documentName || "").trim(),
      verificationStatus: initialStatus,
      verificationSource: "none",
      assessmentHistory: [],
    });

    await createDoc("skillVerificationLogs", {
      studentId: String(req.userId),
      skillId: String(created._id),
      skillName,
      action: hasEvidence ? "Skill Added with Evidence" : "Self-Declared Skill Added",
      source: "self",
      status: initialStatus,
      evidenceRef: githubUrl || demoUrl || documentUrl || relatedProject,
      performedBy: String(req.userId),
    });

    return res.status(201).json({ success: true, skill: created });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message || "Unable to save skill." });
  }
});

router.patch("/skills/:id", unifiedAuth, allowRoles("student"), async (req, res) => {
  try {
    const skill = await findById("studentSkills", req.params.id);
    if (!skill || String(skill.studentId) !== String(req.userId)) {
      return res.status(404).json({ success: false, message: "Skill record not found." });
    }

    const patch = {};
    if (req.body?.category !== undefined) patch.category = String(req.body.category).trim() || "Other";
    if (req.body?.proficiencyLevel && PROFICIENCY_LEVELS.includes(req.body.proficiencyLevel)) {
      patch.proficiencyLevel = req.body.proficiencyLevel;
    }
    if (req.body?.description !== undefined) patch.description = String(req.body.description).trim();
    if (req.body?.relatedProject !== undefined) patch.relatedProject = String(req.body.relatedProject).trim();
    for (const urlField of ["githubUrl", "demoUrl", "documentUrl"]) {
      if (req.body?.[urlField] !== undefined) {
        const val = String(req.body[urlField] || "").trim();
        if (!isSafeHttpUrl(val)) {
          return res.status(400).json({ success: false, message: `${urlField} must be a valid HTTP(S) URL.` });
        }
        patch[urlField] = val;
      }
    }
    if (req.body?.documentName !== undefined) patch.documentName = String(req.body.documentName).trim();

    const nextHasEvidence = Boolean(
      (patch.relatedProject ?? skill.relatedProject) ||
        (patch.githubUrl ?? skill.githubUrl) ||
        (patch.demoUrl ?? skill.demoUrl) ||
        (patch.documentUrl ?? skill.documentUrl)
    );

    // Self updates can move Self-Declared -> Evidence Submitted, never auto-Verified!
    if (skill.verificationStatus !== "Verified" && nextHasEvidence && skill.verificationStatus === "Self-Declared") {
      patch.verificationStatus = "Evidence Submitted";
    }

    const updated = await updateById("studentSkills", skill._id, patch);

    await createDoc("skillVerificationLogs", {
      studentId: String(req.userId),
      skillId: String(skill._id),
      skillName: skill.skillName,
      action: "Skill Evidence Updated",
      source: "self",
      status: updated.verificationStatus,
      evidenceRef: updated.githubUrl || updated.demoUrl || updated.documentUrl || updated.relatedProject,
      performedBy: String(req.userId),
    });

    return res.json({ success: true, skill: updated });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message || "Unable to update skill." });
  }
});

router.delete("/skills/:id", unifiedAuth, allowRoles("student"), async (req, res) => {
  try {
    const skill = await findById("studentSkills", req.params.id);
    if (!skill || String(skill.studentId) !== String(req.userId)) {
      return res.status(404).json({ success: false, message: "Skill record not found." });
    }
    await deleteById("studentSkills", skill._id);
    return res.json({ success: true });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message || "Unable to delete skill." });
  }
});

// ==================== PASSPORT & SHARING ====================
router.get("/passport", unifiedAuth, allowRoles("student"), async (req, res) => {
  try {
    await ensureSkillProofDefaults();
    const studentId = String(req.userId);
    const [passport, rawSkills, logs, profile] = await Promise.all([
      getOrCreatePassport(studentId),
      findAll("studentSkills", { studentId }),
      findAll("skillVerificationLogs", { studentId }, { sort: { createdAt: -1 }, limit: 40 }),
      findOne("studentProfiles", { user: studentId }),
    ]);

    const skills = rawSkills.map((s) => ({
      ...s,
      verificationStatus: getEffectiveSkillStatus(s),
    }));

    return res.json({
      success: true,
      passport,
      student: {
        name: profile?.fullName || req.user.name,
        email: req.user.email,
        course: profile?.course || req.user.course || "",
        specialization: profile?.specialization || "",
        graduationYear: profile?.graduationYear || null,
        college: profile?.collegeName || req.user.college || "",
        cgpa: profile?.currentCGPA ?? null,
        enrollmentNumber: profile?.enrollmentNumber || "",
      },
      skills,
      logs,
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message || "Unable to load Skill Passport." });
  }
});

router.patch("/passport/visibility", unifiedAuth, allowRoles("student"), async (req, res) => {
  try {
    const passport = await getOrCreatePassport(req.userId);
    const vis = req.body?.visibilitySettings || {};
    const nextVis = {
      showCourseAndCollege: vis.showCourseAndCollege !== undefined ? Boolean(vis.showCourseAndCollege) : passport.visibilitySettings?.showCourseAndCollege ?? true,
      showCgpa: vis.showCgpa !== undefined ? Boolean(vis.showCgpa) : passport.visibilitySettings?.showCgpa ?? false,
      showEmail: vis.showEmail !== undefined ? Boolean(vis.showEmail) : passport.visibilitySettings?.showEmail ?? false,
      showEvidenceLinks: vis.showEvidenceLinks !== undefined ? Boolean(vis.showEvidenceLinks) : passport.visibilitySettings?.showEvidenceLinks ?? true,
      showScores: vis.showScores !== undefined ? Boolean(vis.showScores) : passport.visibilitySettings?.showScores ?? true,
      showCompanyNames: vis.showCompanyNames !== undefined ? Boolean(vis.showCompanyNames) : passport.visibilitySettings?.showCompanyNames ?? true,
      showSelfDeclared: vis.showSelfDeclared !== undefined ? Boolean(vis.showSelfDeclared) : passport.visibilitySettings?.showSelfDeclared ?? false,
    };
    const updated = await updateById("skillPassports", passport._id, {
      headline: req.body?.headline !== undefined ? String(req.body.headline).trim().slice(0, 220) : passport.headline,
      visibilitySettings: nextVis,
    });
    return res.json({ success: true, passport: updated });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message || "Unable to update passport visibility." });
  }
});

router.post("/passport/share", unifiedAuth, allowRoles("student"), async (req, res) => {
  try {
    const passport = await getOrCreatePassport(req.userId);
    const shareToken = passport.shareToken || generateShareToken();
    const updated = await updateById("skillPassports", passport._id, {
      shareToken,
      shareEnabled: true,
    });
    return res.json({ success: true, passport: updated, shareToken });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message || "Unable to enable public passport sharing." });
  }
});

router.delete("/passport/share", unifiedAuth, allowRoles("student"), async (req, res) => {
  try {
    const passport = await getOrCreatePassport(req.userId);
    const updated = await updateById("skillPassports", passport._id, {
      shareToken: null,
      shareEnabled: false,
    });
    return res.json({ success: true, passport: updated });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message || "Unable to revoke passport sharing." });
  }
});

// ==================== PRACTICAL VERIFICATION WORKFLOW (RECRUITER / ADMIN) ====================
router.get("/verifications", unifiedAuth, allowRoles("recruiter", "admin"), async (req, res) => {
  try {
    const statusFilter = String(req.query.status || "").trim();
    const allSkills = await findAll("studentSkills", {}, { sort: { updatedAt: -1 } });
    const users = await findAll("users", { role: "student" });
    const profiles = await findAll("studentProfiles", {});
    const userMap = new Map(users.map((u) => [String(u._id), u]));
    const profMap = new Map(profiles.map((p) => [String(p.user), p]));

    const filtered = allSkills
      .map((s) => ({
        ...s,
        verificationStatus: getEffectiveSkillStatus(s),
        studentName: profMap.get(String(s.studentId))?.fullName || userMap.get(String(s.studentId))?.name || "Student",
        studentEmail: userMap.get(String(s.studentId))?.email || "",
        course: profMap.get(String(s.studentId))?.course || "",
      }))
      .filter((s) => !statusFilter || statusFilter === "All" || s.verificationStatus === statusFilter);

    return res.json({ success: true, skills: filtered });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message || "Unable to load verification queue." });
  }
});

router.post("/verifications/:skillId", unifiedAuth, allowRoles("recruiter", "admin"), async (req, res) => {
  try {
    const skill = await findById("studentSkills", req.params.skillId);
    if (!skill) return res.status(404).json({ success: false, message: "Student skill not found." });

    const nextStatus = String(req.body?.status || "").trim();
    const allowedDecisions = ["Verified", "Needs Improvement", "Expired", "Assessment Pending"];
    if (!allowedDecisions.includes(nextStatus)) {
      return res.status(400).json({ success: false, message: `Status must be one of: ${allowedDecisions.join(", ")}` });
    }

    const feedback = String(req.body?.feedback || "").trim().slice(0, 1000);
    const expiresAt =
      nextStatus === "Verified"
        ? req.body?.expiresAt
          ? new Date(req.body.expiresAt).toISOString()
          : new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString()
        : skill.expiresAt;

    const updated = await updateById("studentSkills", skill._id, {
      verificationStatus: nextStatus,
      verificationSource: nextStatus === "Verified" ? "practical_verification" : skill.verificationSource,
      companyName: req.user.companyName || (req.user.role === "admin" ? "Placement Cell Review" : ""),
      verifiedAt: nextStatus === "Verified" ? new Date().toISOString() : skill.verifiedAt,
      expiresAt,
      lastFeedback: feedback,
      lastReviewedBy: String(req.userId),
    });

    await createDoc("skillVerificationLogs", {
      studentId: String(skill.studentId),
      skillId: String(skill._id),
      skillName: skill.skillName,
      action: `Practical Evidence Review: ${nextStatus}`,
      source: "practical_verification",
      companyName: req.user.companyName || "Placement Cell",
      status: nextStatus,
      evidenceRef: skill.githubUrl || skill.demoUrl || skill.documentUrl || skill.relatedProject,
      notes: feedback,
      performedBy: String(req.userId),
    });

    await emitUserNotification(req, {
      userId: skill.studentId,
      title: `Skill ${nextStatus}: ${skill.skillName}`,
      message: feedback || `Your ${skill.skillName} evidence was reviewed and marked ${nextStatus}.`,
      type: "skillproof",
      link: "/student/skillproof",
    });

    return res.json({ success: true, skill: updated });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message || "Unable to update verification status." });
  }
});

// ==================== CODE (ONLINECOMPILER / JUDGE0) & SQL (ISOLATED SANDBOX) UTILITIES ====================
router.get("/code/languages", unifiedAuth, async (_req, res) => {
  try {
    const cfg = getExecutionProviderConfig();
    const languages = (cfg.languages || [])
      .filter((l) => l.judge0Id || typeof l.id === "number")
      .map((l) => ({
        id: l.judge0Id || l.id,
        name: l.label || l.name,
        compilerId: l.compilerId || undefined,
        monaco: l.monaco || undefined,
      }));
    return res.json({
      success: true,
      configured: cfg.configured,
      provider: cfg.primaryProvider,
      providerLabel: cfg.primaryLabel,
      languages,
    });
  } catch (error) {
    return res.status(502).json({ success: false, configured: false, languages: [], message: error.message });
  }
});

router.post("/code/run", unifiedAuth, execRateLimit, async (req, res) => {
  try {
    const { sourceCode, languageId, language, stdin = "" } = req.body || {};
    if (!sourceCode || (!languageId && !language)) {
      return res.status(400).json({ success: false, message: "sourceCode and language are required." });
    }
    const result = await executeCode({ sourceCode, language, languageId, stdin });
    return res.json({ success: true, result });
  } catch (error) {
    return res.status(error.status || 502).json({ success: false, message: error.message || "Code execution failed." });
  }
});

router.post("/sql/run", unifiedAuth, allowRoles("recruiter", "admin"), execRateLimit, async (req, res) => {
  try {
    const { schemaSql = "", seedSql = "", query = "", expectedQuery = "", orderMatters = false } = req.body || {};
    const result = await runIsolatedSqlQuery({
      schemaSql,
      seedSql,
      studentQuery: query,
      expectedQuery,
      orderMatters,
    });
    return res.json({ success: true, result });
  } catch (error) {
    return res.status(400).json({ success: false, message: error.message || "SQL execution error." });
  }
});

// ==================== QUESTION BANK (RECRUITER & ADMIN) ====================
router.get("/questions", unifiedAuth, allowRoles("recruiter", "admin"), async (req, res) => {
  try {
    await ensureSkillProofDefaults();
    const { skill = "", difficulty = "", type = "", search = "", scope = "all" } = req.query;
    const all = await findAll("skillQuestions", { isActive: true }, { sort: { createdAt: -1 } });

    const filtered = all.filter((q) => {
      const isMine = String(q.ownerId) === String(req.userId);
      const isTemplate = Boolean(q.isStandardTemplate);
      if (req.user.role === "recruiter") {
        if (scope === "mine" && !isMine) return false;
        if (scope === "templates" && !isTemplate) return false;
        if (!isMine && !isTemplate) return false;
      } else {
        if (scope === "mine" && !isMine) return false;
        if (scope === "templates" && !isTemplate) return false;
      }
      if (skill && String(q.skill || "").toLowerCase() !== String(skill).toLowerCase()) return false;
      if (difficulty && String(q.difficulty || "").toLowerCase() !== String(difficulty).toLowerCase()) return false;
      if (type && String(q.type || "") !== String(type)) return false;
      if (search) {
        const hay = `${q.statement} ${q.skill} ${q.category}`.toLowerCase();
        if (!hay.includes(String(search).toLowerCase())) return false;
      }
      return true;
    });

    return res.json({ success: true, questions: filtered });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message || "Unable to fetch question bank." });
  }
});

router.post("/questions", unifiedAuth, allowRoles("recruiter", "admin"), async (req, res) => {
  try {
    const body = req.body || {};
    const type = String(body.type || "").trim();
    const skill = String(body.skill || "").trim();
    const statement = String(body.statement || "").trim();

    if (!QUESTION_TYPES.includes(type)) {
      return res.status(400).json({ success: false, message: "Invalid question type." });
    }
    if (!skill || !statement) {
      return res.status(400).json({ success: false, message: "Skill and question statement are required." });
    }

    const question = await createDoc("skillQuestions", {
      ownerId: String(req.userId),
      ownerRole: req.user.role,
      companyName: req.user.companyName || (req.user.role === "admin" ? "Placement Cell Standard" : ""),
      skill,
      category: String(body.category || "Programming").trim(),
      difficulty: DIFFICULTIES.includes(body.difficulty) ? body.difficulty : "Intermediate",
      type,
      statement,
      codeSnippet: String(body.codeSnippet || ""),
      options: Array.isArray(body.options) ? body.options.map((o) => String(o).trim()).filter(Boolean) : [],
      correctAnswer: String(body.correctAnswer || ""),
      correctAnswers: Array.isArray(body.correctAnswers) ? body.correctAnswers.map(String) : [],
      explanation: String(body.explanation || ""),
      evaluationCriteria: String(body.evaluationCriteria || ""),
      marks: Math.max(1, Math.min(100, Number(body.marks || 5))),
      timeAllocationSeconds: Math.max(0, Number(body.timeAllocationSeconds || 0)),
      codingConfig: body.codingConfig || { languageIds: [], starterCode: {}, testCases: [] },
      sqlConfig: body.sqlConfig || { schemaSql: "", seedSql: "", sampleTablesDescription: "", expectedQuery: "", orderMatters: false },
      isStandardTemplate: req.user.role === "admin" ? Boolean(body.isStandardTemplate ?? true) : false,
      isActive: true,
    });

    return res.status(201).json({ success: true, question });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message || "Unable to create question." });
  }
});

router.patch("/questions/:id", unifiedAuth, allowRoles("recruiter", "admin"), async (req, res) => {
  try {
    const existing = await findById("skillQuestions", req.params.id);
    if (!existing) return res.status(404).json({ success: false, message: "Question not found." });
    if (req.user.role !== "admin" && String(existing.ownerId) !== String(req.userId)) {
      return res.status(403).json({ success: false, message: "You can only edit your own questions." });
    }
    const patch = { ...req.body };
    delete patch.ownerId;
    delete patch.ownerRole;
    if (req.user.role !== "admin") delete patch.isStandardTemplate;
    if (patch.type && !QUESTION_TYPES.includes(patch.type)) {
      return res.status(400).json({ success: false, message: "Invalid question type." });
    }
    const updated = await updateById("skillQuestions", existing._id, patch);
    return res.json({ success: true, question: updated });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message || "Unable to update question." });
  }
});

router.delete("/questions/:id", unifiedAuth, allowRoles("recruiter", "admin"), async (req, res) => {
  try {
    const existing = await findById("skillQuestions", req.params.id);
    if (!existing) return res.status(404).json({ success: false, message: "Question not found." });
    if (req.user.role !== "admin" && String(existing.ownerId) !== String(req.userId)) {
      return res.status(403).json({ success: false, message: "You can only delete your own questions." });
    }
    await deleteById("skillQuestions", existing._id);
    return res.json({ success: true });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message || "Unable to delete question." });
  }
});

// ==================== ASSESSMENTS (CATALOG, BUILDER & START) ====================
router.get("/assessments", unifiedAuth, async (req, res) => {
  try {
    await ensureSkillProofDefaults();
    const all = await findAll("skillAssessments", { isActive: true }, { sort: { createdAt: -1 } });

    if (req.user.role === "admin") {
      return res.json({ success: true, assessments: all });
    }

    if (req.user.role === "recruiter") {
      const visible = all.filter(
        (a) => String(a.createdBy) === String(req.userId) || a.assessmentKind === "platform_standard"
      );
      return res.json({ success: true, assessments: visible });
    }

    // Student view: filter published + eligibility + attach attempt stats
    const [myAttempts, myApplications] = await Promise.all([
      findAll("skillAssessmentAttempts", { studentId: String(req.userId) }),
      findAll("applications", { studentId: String(req.userId) }),
    ]);

    const appliedDriveIds = new Set(myApplications.map((app) => String(app.driveId)));
    const attemptsByAssess = new Map();
    for (const att of myAttempts) {
      const k = String(att.assessmentId);
      if (!attemptsByAssess.has(k)) attemptsByAssess.set(k, []);
      attemptsByAssess.get(k).push(att);
    }

    const eligible = all
      .filter((a) => {
        if (!a.isPublished) return false;
        if (a.availability === "selected_students") {
          return (a.selectedStudentIds || []).map(String).includes(String(req.userId));
        }
        if (a.availability === "drive_applicants" && a.driveId) {
          return appliedDriveIds.has(String(a.driveId));
        }
        return true;
      })
      .map((a) => {
        const list = attemptsByAssess.get(String(a._id)) || [];
        const evaluated = list.filter((x) => x.status === "evaluated");
        const bestScore = evaluated.length
          ? Math.max(...evaluated.map((x) => Number(x.percentage || 0)))
          : null;
        const activeAttempt = list.find((x) => x.status === "in_progress");
        const latestAttempt = list[0] || null;
        return {
          ...a,
          attemptsUsed: list.length,
          bestPercentage: bestScore,
          activeAttemptId: activeAttempt ? String(activeAttempt._id) : null,
          latestAttemptId: latestAttempt ? String(latestAttempt._id) : null,
          latestStatus: latestAttempt ? latestAttempt.status : null,
        };
      });

    return res.json({ success: true, assessments: eligible });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message || "Unable to fetch assessments." });
  }
});

router.get("/assessments/:id", unifiedAuth, async (req, res) => {
  try {
    const assessment = await findById("skillAssessments", req.params.id);
    if (!assessment) return res.status(404).json({ success: false, message: "Assessment not found." });

    const isOwner = String(assessment.createdBy) === String(req.userId);
    const isAdmin = req.user.role === "admin";
    if (req.user.role === "recruiter" && !isOwner && assessment.assessmentKind !== "platform_standard") {
      return res.status(403).json({ success: false, message: "You do not have access to this assessment." });
    }

    const qDocs = await findAll("skillQuestions", {});
    const qMap = new Map(qDocs.map((q) => [String(q._id), q]));
    const includeAnswers = isOwner || isAdmin;
    const questions = (assessment.questionIds || [])
      .map((id) => qMap.get(String(id)))
      .filter(Boolean)
      .map((q) => (includeAnswers ? q : sanitizeQuestionForStudent(q, false)));

    return res.json({ success: true, assessment, questions });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message || "Unable to load assessment." });
  }
});

router.post("/assessments", unifiedAuth, allowRoles("recruiter", "admin"), async (req, res) => {
  try {
    const body = req.body || {};
    const title = String(body.title || "").trim();
    const targetSkill = String(body.targetSkill || "").trim();
    if (!title || !targetSkill) {
      return res.status(400).json({ success: false, message: "Title and target skill are required." });
    }

    const questionIds = Array.isArray(body.questionIds) ? body.questionIds.map(String).filter(Boolean) : [];
    const qDocs = await findAll("skillQuestions", {});
    const qMap = new Map(qDocs.map((q) => [String(q._id), q]));
    const validQuestions = questionIds.map((id) => qMap.get(id)).filter(Boolean);
    const computedMax = validQuestions.reduce((acc, q) => acc + Number(q.marks || 5), 0);

    const maxMarks = Number(body.maxMarks || computedMax || 25);
    const passingPercentage = Math.max(1, Math.min(100, Number(body.passingPercentage || 60)));
    const passingMarks = body.passingMarks !== undefined && body.passingMarks !== ""
      ? Number(body.passingMarks)
      : Math.ceil((maxMarks * passingPercentage) / 100);

    const assessmentKind =
      req.user.role === "admin" && body.assessmentKind === "platform_standard"
        ? "platform_standard"
        : "company";

    const created = await createDoc("skillAssessments", {
      title,
      description: String(body.description || "").trim(),
      assessmentKind,
      targetSkill,
      category: String(body.category || "Programming").trim(),
      jobRole: String(body.jobRole || "").trim(),
      difficulty: DIFFICULTIES.includes(body.difficulty) ? body.difficulty : "Intermediate",
      durationMinutes: Math.max(5, Math.min(300, Number(body.durationMinutes || 30))),
      questionCount: Number(body.questionCount || validQuestions.length || 5),
      maxMarks,
      passingMarks,
      passingPercentage,
      deadline: body.deadline ? new Date(body.deadline).toISOString() : null,
      allowedAttempts: Math.max(1, Math.min(20, Number(body.allowedAttempts || 1))),
      negativeMarkingEnabled: Boolean(body.negativeMarkingEnabled),
      negativeMarksPerWrong: Math.max(0, Number(body.negativeMarksPerWrong || 0)),
      randomizeQuestions: Boolean(body.randomizeQuestions),
      instructions: String(body.instructions || "").trim(),
      availability: ["all_students", "selected_students", "drive_applicants"].includes(body.availability)
        ? body.availability
        : "all_students",
      selectedStudentIds: Array.isArray(body.selectedStudentIds) ? body.selectedStudentIds.map(String) : [],
      driveId: body.driveId || null,
      companyName:
        assessmentKind === "platform_standard"
          ? "Placement Cell Platform Standard"
          : String(body.companyName || req.user.companyName || req.user.name || "Recruiter").trim(),
      createdBy: String(req.userId),
      createdByRole: req.user.role,
      questionIds: validQuestions.map((q) => String(q._id)),
      isPublished: body.isPublished !== undefined ? Boolean(body.isPublished) : true,
      isActive: true,
    });

    if (created.isPublished && created.availability === "selected_students" && created.selectedStudentIds?.length) {
      const { sendAssessmentInviteEmail } = require("../utils/emailService");
      for (const sid of created.selectedStudentIds) {
        await emitUserNotification(req, {
          userId: sid,
          title: `New Skill Assessment: ${created.title}`,
          message: `${created.companyName} invited you to complete the ${created.targetSkill} assessment.`,
          type: "skillproof",
          link: "/student/skillproof",
        });
        findById("users", sid)
          .then((stu) => {
            if (stu?.email) {
              return sendAssessmentInviteEmail({
                to: stu.email,
                studentName: stu.name || "Student",
                companyName: created.companyName || "",
                title: created.title,
                targetSkill: created.targetSkill || "",
                durationMinutes: created.durationMinutes || 0,
                deadline: created.endDate || created.deadline || "",
                kind: "skillproof",
                recipientId: stu._id,
                senderId: req.userId,
                senderRole: req.user.role,
                senderName: req.user.name || created.companyName || "Placement Cell",
              });
            }
          })
          .catch((err) => console.warn("SKILLPROOF INVITE EMAIL SKIPPED:", err.message));
      }
    }

    return res.status(201).json({ success: true, assessment: created });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message || "Unable to create assessment." });
  }
});

router.patch("/assessments/:id", unifiedAuth, allowRoles("recruiter", "admin"), async (req, res) => {
  try {
    const existing = await findById("skillAssessments", req.params.id);
    if (!existing) return res.status(404).json({ success: false, message: "Assessment not found." });
    if (req.user.role !== "admin" && String(existing.createdBy) !== String(req.userId)) {
      return res.status(403).json({ success: false, message: "You can only modify your own company assessments." });
    }
    const patch = { ...req.body };
    delete patch.createdBy;
    delete patch.createdByRole;
    if (patch.questionIds) {
      const qDocs = await findAll("skillQuestions", {});
      const qMap = new Map(qDocs.map((q) => [String(q._id), q]));
      const valid = (patch.questionIds || []).map((id) => qMap.get(String(id))).filter(Boolean);
      patch.questionIds = valid.map((q) => String(q._id));
      if (!patch.maxMarks) {
        patch.maxMarks = valid.reduce((acc, q) => acc + Number(q.marks || 5), 0) || existing.maxMarks;
      }
    }
    const updated = await updateById("skillAssessments", existing._id, patch);
    return res.json({ success: true, assessment: updated });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message || "Unable to update assessment." });
  }
});

router.delete("/assessments/:id", unifiedAuth, allowRoles("recruiter", "admin"), async (req, res) => {
  try {
    const existing = await findById("skillAssessments", req.params.id);
    if (!existing) return res.status(404).json({ success: false, message: "Assessment not found." });
    if (req.user.role !== "admin" && String(existing.createdBy) !== String(req.userId)) {
      return res.status(403).json({ success: false, message: "You can only delete your own assessments." });
    }
    await deleteById("skillAssessments", existing._id);
    return res.json({ success: true });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message || "Unable to delete assessment." });
  }
});

// ==================== STUDENT ASSESSMENT ATTEMPTS & EVALUATION ====================
router.post("/assessments/:id/start", unifiedAuth, allowRoles("student"), submitRateLimit, async (req, res) => {
  try {
    const assessment = await findById("skillAssessments", req.params.id);
    if (!assessment || !assessment.isActive || !assessment.isPublished) {
      return res.status(404).json({ success: false, message: "Assessment is not available." });
    }

    if (assessment.deadline && new Date(assessment.deadline).getTime() < Date.now()) {
      return res.status(400).json({ success: false, message: "The deadline for this assessment has passed." });
    }

    if (assessment.availability === "selected_students") {
      if (!(assessment.selectedStudentIds || []).map(String).includes(String(req.userId))) {
        return res.status(403).json({ success: false, message: "You are not assigned to this assessment." });
      }
    } else if (assessment.availability === "drive_applicants" && assessment.driveId) {
      const app = await findOne("applications", {
        studentId: String(req.userId),
        driveId: String(assessment.driveId),
      });
      if (!app) {
        return res.status(403).json({ success: false, message: "Only applicants of the linked drive can start this assessment." });
      }
    }

    const previousAttempts = await findAll(
      "skillAssessmentAttempts",
      { assessmentId: String(assessment._id), studentId: String(req.userId) },
      { sort: { attemptNumber: -1 } }
    );

    const active = previousAttempts.find((a) => a.status === "in_progress");
    const qDocs = await findAll("skillQuestions", {});
    const qMap = new Map(qDocs.map((q) => [String(q._id), q]));

    if (active) {
      // Return active attempt unless already expired
      if (new Date(active.expiresAt).getTime() > Date.now()) {
        const orderedQuestions = (active.questionOrder || [])
          .map((qId) => sanitizeQuestionForStudent(qMap.get(String(qId)), false))
          .filter(Boolean);
        return res.json({ success: true, attempt: active, assessment, questions: orderedQuestions });
      }
      // Auto-finalize expired attempt before checking attempts count
      const evalRes = await evaluateAttemptAnswers({ attempt: active, assessment, questionsMap: qMap });
      const finalized = await updateById("skillAssessmentAttempts", active._id, {
        status: evalRes.status,
        submittedAt: active.expiresAt,
        autoSubmitted: true,
        timeTakenSeconds: Math.round((new Date(active.expiresAt).getTime() - new Date(active.startedAt).getTime()) / 1000),
        answers: evalRes.evaluatedAnswers,
        autoScore: evalRes.autoScore,
        manualScore: evalRes.manualScore,
        totalScore: evalRes.totalScore,
        maxMarks: evalRes.maxMarks,
        percentage: evalRes.percentage,
        passed: evalRes.passed,
        needsManualEvaluation: evalRes.needsManualEvaluation,
      });
      await syncSkillPassportAfterEvaluation({ req, attempt: finalized, assessment });
    }

    const allowedAttempts = Number(assessment.allowedAttempts || 1);
    const refreshedAttempts = await findAll("skillAssessmentAttempts", {
      assessmentId: String(assessment._id),
      studentId: String(req.userId),
    });
    if (refreshedAttempts.length >= allowedAttempts) {
      return res.status(400).json({
        success: false,
        message: `You have reached the maximum allowed attempts (${allowedAttempts}) for this assessment.`,
      });
    }

    let poolIds = (assessment.questionIds || []).map(String).filter((id) => qMap.has(id));
    if (poolIds.length === 0) {
      return res.status(400).json({ success: false, message: "This assessment has no questions configured yet." });
    }
    if (assessment.randomizeQuestions) {
      poolIds = [...poolIds].sort(() => Math.random() - 0.5);
    }
    const targetCount = Math.min(poolIds.length, Number(assessment.questionCount || poolIds.length));
    const chosenOrder = poolIds.slice(0, targetCount);

    const startedAt = new Date();
    const expiresAt = new Date(startedAt.getTime() + Number(assessment.durationMinutes || 30) * 60 * 1000);
    const initialAnswers = chosenOrder.map((qId) => ({
      questionId: qId,
      questionType: qMap.get(qId)?.type || "",
      selectedOption: "",
      selectedOptions: [],
      textAnswer: "",
      codeAnswer: "",
      languageId: qMap.get(qId)?.codingConfig?.languageIds?.[0] || null,
      sqlAnswer: "",
      projectUrl: "",
      fileUrl: "",
      markedForReview: false,
      savedAt: null,
      maxMarks: Number(qMap.get(qId)?.marks || 5),
    }));

    const attempt = await createDoc("skillAssessmentAttempts", {
      assessmentId: String(assessment._id),
      studentId: String(req.userId),
      attemptNumber: refreshedAttempts.length + 1,
      status: "in_progress",
      startedAt: startedAt.toISOString(),
      expiresAt: expiresAt.toISOString(),
      questionOrder: chosenOrder,
      answers: initialAnswers,
      maxMarks: chosenOrder.reduce((acc, qId) => acc + Number(qMap.get(qId)?.marks || 5), 0),
    });

    const orderedQuestions = chosenOrder
      .map((qId) => sanitizeQuestionForStudent(qMap.get(qId), false))
      .filter(Boolean);

    return res.status(201).json({ success: true, attempt, assessment, questions: orderedQuestions });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message || "Unable to start assessment." });
  }
});

router.patch("/attempts/:attemptId/answer", unifiedAuth, allowRoles("student"), async (req, res) => {
  try {
    const attempt = await findById("skillAssessmentAttempts", req.params.attemptId);
    if (!attempt || String(attempt.studentId) !== String(req.userId)) {
      return res.status(404).json({ success: false, message: "Attempt not found." });
    }
    if (attempt.status !== "in_progress") {
      return res.status(400).json({ success: false, message: "This attempt has already been submitted." });
    }

    const { questionId, selectedOption, selectedOptions, textAnswer, codeAnswer, languageId, sqlAnswer, projectUrl, fileUrl, markedForReview } = req.body || {};
    if (!questionId) return res.status(400).json({ success: false, message: "questionId is required." });

    const answers = Array.isArray(attempt.answers) ? [...attempt.answers] : [];
    const idx = answers.findIndex((a) => String(a.questionId) === String(questionId));
    const base = idx >= 0 ? { ...answers[idx] } : { questionId: String(questionId) };

    if (selectedOption !== undefined) base.selectedOption = String(selectedOption);
    if (selectedOptions !== undefined) base.selectedOptions = Array.isArray(selectedOptions) ? selectedOptions.map(String) : [];
    if (textAnswer !== undefined) base.textAnswer = String(textAnswer);
    if (codeAnswer !== undefined) base.codeAnswer = String(codeAnswer);
    if (languageId !== undefined) base.languageId = languageId ? Number(languageId) : null;
    if (sqlAnswer !== undefined) base.sqlAnswer = String(sqlAnswer);
    if (projectUrl !== undefined) base.projectUrl = String(projectUrl);
    if (fileUrl !== undefined) base.fileUrl = String(fileUrl);
    if (markedForReview !== undefined) base.markedForReview = Boolean(markedForReview);
    base.savedAt = new Date().toISOString();

    if (idx >= 0) answers[idx] = base;
    else answers.push(base);

    const updated = await updateById("skillAssessmentAttempts", attempt._id, { answers });
    return res.json({ success: true, attempt: updated });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message || "Unable to save answer." });
  }
});

router.post("/attempts/:attemptId/run-code", unifiedAuth, allowRoles("student"), execRateLimit, async (req, res) => {
  try {
    const attempt = await findById("skillAssessmentAttempts", req.params.attemptId);
    if (!attempt || String(attempt.studentId) !== String(req.userId)) {
      return res.status(404).json({ success: false, message: "Attempt not found." });
    }
    if (attempt.status !== "in_progress") {
      return res.status(400).json({ success: false, message: "Assessment is already submitted." });
    }
    const { questionId, sourceCode, languageId, customStdin } = req.body || {};
    const q = await findById("skillQuestions", questionId);
    if (!q) return res.status(404).json({ success: false, message: "Question not found." });

    if (customStdin !== undefined && customStdin !== null) {
      const exec = await executeCode({ sourceCode, languageId, stdin: customStdin });
      return res.json({ success: true, mode: "custom", result: exec });
    }

    const sampleTests = (q.codingConfig?.testCases || []).filter((tc) => !tc.isHidden);
    if (sampleTests.length === 0) {
      const exec = await executeCode({ sourceCode, languageId, stdin: "" });
      return res.json({ success: true, mode: "single", result: exec });
    }
    const sampleEval = await evaluateCodingTestCases({ sourceCode, languageId, testCases: sampleTests });
    if (!sampleEval.configured) {
      return res.status(503).json({ success: false, configured: false, message: sampleEval.message });
    }
    return res.json({ success: true, mode: "sample_tests", ...sampleEval });
  } catch (error) {
    return res.status(error.status || 502).json({ success: false, message: error.message || "Code execution failed." });
  }
});

router.post("/attempts/:attemptId/run-sql", unifiedAuth, allowRoles("student"), execRateLimit, async (req, res) => {
  try {
    const attempt = await findById("skillAssessmentAttempts", req.params.attemptId);
    if (!attempt || String(attempt.studentId) !== String(req.userId)) {
      return res.status(404).json({ success: false, message: "Attempt not found." });
    }
    if (attempt.status !== "in_progress") {
      return res.status(400).json({ success: false, message: "Assessment is already submitted." });
    }
    const { questionId, sqlQuery } = req.body || {};
    const q = await findById("skillQuestions", questionId);
    if (!q || q.type !== "sql_query") {
      return res.status(404).json({ success: false, message: "SQL question not found." });
    }

    // Run safely in isolated SQLite sandbox WITHOUT revealing expectedQuery to student before submission
    const result = await runIsolatedSqlQuery({
      schemaSql: q.sqlConfig?.schemaSql || "",
      seedSql: q.sqlConfig?.seedSql || "",
      studentQuery: sqlQuery,
      expectedQuery: "",
    });
    return res.json({ success: true, result });
  } catch (error) {
    return res.status(400).json({ success: false, message: error.message || "SQL query failed." });
  }
});

router.post("/attempts/:attemptId/submit", unifiedAuth, allowRoles("student"), submitRateLimit, async (req, res) => {
  try {
    const attempt = await findById("skillAssessmentAttempts", req.params.attemptId);
    if (!attempt || String(attempt.studentId) !== String(req.userId)) {
      return res.status(404).json({ success: false, message: "Attempt not found." });
    }
    if (attempt.status !== "in_progress") {
      return res.status(409).json({ success: false, message: "Duplicate submission blocked: this attempt is already submitted.", attempt });
    }

    const assessment = await findById("skillAssessments", attempt.assessmentId);
    if (!assessment) return res.status(404).json({ success: false, message: "Assessment not found." });

    // Merge optional final unsaved answers payload cleanly
    if (Array.isArray(req.body?.answers)) {
      const incomingMap = new Map(req.body.answers.map((a) => [String(a.questionId), a]));
      attempt.answers = (attempt.answers || []).map((existing) => {
        const inc = incomingMap.get(String(existing.questionId));
        return inc ? { ...existing, ...inc, questionId: existing.questionId } : existing;
      });
    }

    const qDocs = await findAll("skillQuestions", {});
    const qMap = new Map(qDocs.map((q) => [String(q._id), q]));

    const evalRes = await evaluateAttemptAnswers({ attempt, assessment, questionsMap: qMap });
    const now = new Date();
    const startedMs = new Date(attempt.startedAt).getTime();
    const durationLimitSec = Number(assessment.durationMinutes || 30) * 60;
    const rawElapsed = Math.max(1, Math.round((now.getTime() - startedMs) / 1000));
    const timeTakenSeconds = Math.min(durationLimitSec + 30, rawElapsed);

    const updatedAttempt = await updateById("skillAssessmentAttempts", attempt._id, {
      status: evalRes.status,
      submittedAt: now.toISOString(),
      autoSubmitted: Boolean(req.body?.autoSubmitted) || now.getTime() > new Date(attempt.expiresAt).getTime(),
      timeTakenSeconds,
      answers: evalRes.evaluatedAnswers,
      autoScore: evalRes.autoScore,
      manualScore: evalRes.manualScore,
      totalScore: evalRes.totalScore,
      maxMarks: evalRes.maxMarks,
      percentage: evalRes.percentage,
      passed: evalRes.passed,
      needsManualEvaluation: evalRes.needsManualEvaluation,
      certificateId: evalRes.certificateId || null,
      issuedAt: evalRes.passed ? now.toISOString() : null,
      aiEvaluationError: evalRes.aiEvaluationError || "",
      evaluatedAt: evalRes.status === "evaluated" ? now.toISOString() : null,
    });

    const syncedSkill = await syncSkillPassportAfterEvaluation({
      req,
      attempt: updatedAttempt,
      assessment,
    });

    return res.json({
      success: true,
      attempt: updatedAttempt,
      syncedSkill,
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message || "Unable to submit assessment." });
  }
});

router.post("/attempts/:attemptId/retry-evaluation", unifiedAuth, submitRateLimit, async (req, res) => {
  try {
    const attempt = await findById("skillAssessmentAttempts", req.params.attemptId);
    if (!attempt) return res.status(404).json({ success: false, message: "Attempt not found." });
    const assessment = await findById("skillAssessments", attempt.assessmentId);
    if (!assessment) return res.status(404).json({ success: false, message: "Assessment not found." });

    const isStudentOwner = String(attempt.studentId) === String(req.userId);
    const isAssessOwner = String(assessment.createdBy) === String(req.userId);
    const isAdmin = req.user.role === "admin";
    if (!isStudentOwner && !isAssessOwner && !isAdmin) {
      return res.status(403).json({ success: false, message: "Access denied to retry evaluation for this attempt." });
    }
    if (attempt.status === "in_progress") {
      return res.status(400).json({ success: false, message: "Submit the assessment before retrying evaluation." });
    }
    if (attempt.status === "evaluated") {
      return res.json({ success: true, alreadyEvaluated: true, attempt });
    }

    const qDocs = await findAll("skillQuestions", {});
    const qMap = new Map(qDocs.map((q) => [String(q._id), q]));
    const evalRes = await evaluateAttemptAnswers({ attempt, assessment, questionsMap: qMap });
    const now = new Date();
    const certId = evalRes.passed
      ? attempt.certificateId || evalRes.certificateId || generateCertificateId(assessment._id, attempt.studentId, attempt.attemptNumber)
      : null;

    const updatedAttempt = await updateById("skillAssessmentAttempts", attempt._id, {
      status: evalRes.status,
      answers: evalRes.evaluatedAnswers,
      autoScore: evalRes.autoScore,
      manualScore: evalRes.manualScore,
      totalScore: evalRes.totalScore,
      maxMarks: evalRes.maxMarks,
      percentage: evalRes.percentage,
      passed: evalRes.passed,
      needsManualEvaluation: evalRes.needsManualEvaluation,
      certificateId: certId,
      issuedAt: evalRes.passed ? attempt.issuedAt || now.toISOString() : null,
      aiEvaluationError: evalRes.aiEvaluationError || "",
      evaluatedAt: evalRes.status === "evaluated" ? now.toISOString() : null,
    });

    const syncedSkill = await syncSkillPassportAfterEvaluation({
      req,
      attempt: updatedAttempt,
      assessment,
    });

    return res.json({
      success: true,
      attempt: updatedAttempt,
      syncedSkill,
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message || "Unable to retry AI evaluation." });
  }
});

router.get("/attempts/:attemptId", unifiedAuth, async (req, res) => {
  try {
    const attempt = await findById("skillAssessmentAttempts", req.params.attemptId);
    if (!attempt) return res.status(404).json({ success: false, message: "Attempt not found." });
    const assessment = await findById("skillAssessments", attempt.assessmentId);
    if (!assessment) return res.status(404).json({ success: false, message: "Assessment not found." });

    const isStudentOwner = String(attempt.studentId) === String(req.userId);
    const isAssessOwner = String(assessment.createdBy) === String(req.userId);
    const isAdmin = req.user.role === "admin";
    if (!isStudentOwner && !isAssessOwner && !isAdmin) {
      return res.status(403).json({ success: false, message: "Access denied to this assessment result." });
    }

    const qDocs = await findAll("skillQuestions", {});
    const qMap = new Map(qDocs.map((q) => [String(q._id), q]));
    const includeAnswers = attempt.status !== "in_progress" || isAssessOwner || isAdmin;
    const questions = (attempt.questionOrder || [])
      .map((qId) => sanitizeQuestionForStudent(qMap.get(String(qId)), includeAnswers))
      .filter(Boolean);

    return res.json({ success: true, attempt, assessment, questions });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message || "Unable to fetch attempt result." });
  }
});

// ==================== COMPANY REPORTS & MANUAL EVALUATION ====================
router.get("/assessments/:id/reports", unifiedAuth, allowRoles("recruiter", "admin"), async (req, res) => {
  try {
    const assessment = await findById("skillAssessments", req.params.id);
    if (!assessment) return res.status(404).json({ success: false, message: "Assessment not found." });
    if (req.user.role !== "admin" && String(assessment.createdBy) !== String(req.userId) && assessment.assessmentKind !== "platform_standard") {
      return res.status(403).json({ success: false, message: "You are not authorized to view reports for this assessment." });
    }

    const [attempts, users, profiles, qDocs] = await Promise.all([
      findAll("skillAssessmentAttempts", { assessmentId: String(assessment._id) }, { sort: { totalScore: -1, createdAt: -1 } }),
      findAll("users", { role: "student" }),
      findAll("studentProfiles", {}),
      findAll("skillQuestions", {}),
    ]);

    const userMap = new Map(users.map((u) => [String(u._id), u]));
    const profMap = new Map(profiles.map((p) => [String(p.user), p]));
    const qMap = new Map(qDocs.map((q) => [String(q._id), q]));

    const candidateReports = attempts
      .filter((a) => a.status !== "in_progress")
      .map((a) => {
        const u = userMap.get(String(a.studentId));
        const p = profMap.get(String(a.studentId));
        const questionBreakdown = (a.answers || []).map((ans) => {
          const q = qMap.get(String(ans.questionId));
          return {
            ...ans,
            statement: q?.statement || "",
            skill: q?.skill || assessment.targetSkill,
            difficulty: q?.difficulty || "",
          };
        });
        return {
          ...a,
          candidateName: p?.fullName || u?.name || "Student",
          candidateEmail: u?.email || "",
          course: p?.course || "",
          cgpa: p?.currentCGPA ?? null,
          enrollmentNumber: p?.enrollmentNumber || "",
          questionBreakdown,
        };
      });

    return res.json({
      success: true,
      assessment,
      reports: candidateReports,
      summary: {
        totalSubmissions: candidateReports.length,
        passedCount: candidateReports.filter((r) => r.passed).length,
        pendingManualCount: candidateReports.filter((r) => r.status === "pending_manual_review").length,
        evaluationFailedCount: candidateReports.filter((r) => r.status === "evaluation_failed").length,
        averagePercentage: candidateReports.length
          ? Math.round(
              (candidateReports.reduce((acc, r) => acc + Number(r.percentage || 0), 0) / candidateReports.length) * 10
            ) / 10
          : 0,
      },
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message || "Unable to load assessment reports." });
  }
});

router.post("/assessments/:id/evaluate/:attemptId", unifiedAuth, allowRoles("recruiter", "admin"), async (req, res) => {
  try {
    const assessment = await findById("skillAssessments", req.params.id);
    if (!assessment) return res.status(404).json({ success: false, message: "Assessment not found." });
    if (req.user.role !== "admin" && String(assessment.createdBy) !== String(req.userId)) {
      return res.status(403).json({ success: false, message: "Only the assessment creator or admin can evaluate submissions." });
    }

    const attempt = await findById("skillAssessmentAttempts", req.params.attemptId);
    if (!attempt || String(attempt.assessmentId) !== String(assessment._id)) {
      return res.status(404).json({ success: false, message: "Attempt not found for this assessment." });
    }

    const grades = Array.isArray(req.body?.grades) ? req.body.grades : [];
    const gradeMap = new Map(grades.map((g) => [String(g.questionId), g]));

    let autoScore = 0;
    let manualScore = 0;
    let maxMarks = 0;
    let remainingManual = false;

    const updatedAnswers = (attempt.answers || []).map((ans) => {
      const next = { ...ans };
      const qMax = Number(next.maxMarks || 5);
      maxMarks += qMax;

      const g = gradeMap.get(String(next.questionId));
      if (g) {
        const awarded = Math.max(0, Math.min(qMax, Number(g.manualMarks ?? 0)));
        next.manualMarks = awarded;
        next.evaluatorFeedback = String(g.feedback || "").slice(0, 2000);
        next.needsManualEvaluation = false;
        next.evaluationMethod = "manual";
        next.evaluationError = "";
        next.isCorrect = awarded >= qMax * 0.5;
      }

      if (next.manualMarks !== null && next.manualMarks !== undefined) {
        manualScore += Number(next.manualMarks);
      } else {
        autoScore += Number(next.autoMarks || 0);
        if (next.needsManualEvaluation) remainingManual = true;
      }
      return next;
    });

    const totalScore = Math.max(0, Math.round((autoScore + manualScore) * 100) / 100);
    const effectiveMax = maxMarks || Number(assessment.maxMarks || 1);
    const percentage = Math.round((totalScore / effectiveMax) * 1000) / 10;
    const passingPct = Number(assessment.passingPercentage ?? 60);
    const nextStatus = remainingManual ? "pending_manual_review" : "evaluated";
    const passed =
      nextStatus === "evaluated" &&
      (percentage >= passingPct || (Number(assessment.passingMarks || 0) > 0 && totalScore >= Number(assessment.passingMarks)));
    const certId = passed
      ? attempt.certificateId || generateCertificateId(assessment._id, attempt.studentId, attempt.attemptNumber)
      : null;

    const nowIso = new Date().toISOString();
    const overrideReason = String(req.body?.overrideReason || req.body?.reason || "").trim().slice(0, 1000);
    const prevHistory = Array.isArray(attempt.overrideHistory) ? attempt.overrideHistory : [];
    const overrideEntry = {
      overriddenBy: String(req.userId),
      reason: overrideReason || (req.user.role === "admin" ? "Admin evaluation override" : "Recruiter manual evaluation"),
      previousScore: Number(attempt.totalScore || 0),
      newScore: totalScore,
      previousPassed: Boolean(attempt.passed),
      newPassed: passed,
      overriddenAt: nowIso,
    };

    const finalized = await updateById("skillAssessmentAttempts", attempt._id, {
      answers: updatedAnswers,
      autoScore: Math.round(autoScore * 100) / 100,
      manualScore: Math.round(manualScore * 100) / 100,
      totalScore,
      maxMarks: effectiveMax,
      percentage,
      passed,
      needsManualEvaluation: remainingManual,
      status: nextStatus,
      certificateId: certId,
      issuedAt: passed ? attempt.issuedAt || nowIso : null,
      aiEvaluationError: "",
      overrideHistory: [...prevHistory, overrideEntry],
      evaluatedBy: String(req.userId),
      evaluatedAt: nowIso,
      strengths: Array.isArray(req.body?.strengths)
        ? req.body.strengths.map(String)
        : String(req.body?.strengths || "").split(",").map((s) => s.trim()).filter(Boolean),
      weaknesses: Array.isArray(req.body?.weaknesses)
        ? req.body.weaknesses.map(String)
        : String(req.body?.weaknesses || "").split(",").map((s) => s.trim()).filter(Boolean),
      overallFeedback: String(req.body?.overallFeedback || "").slice(0, 2000),
    });

    const syncedSkill = await syncSkillPassportAfterEvaluation({
      req,
      attempt: finalized,
      assessment,
      reviewerId: req.userId,
    });

    return res.json({ success: true, attempt: finalized, syncedSkill });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message || "Unable to save evaluation." });
  }
});

module.exports = router;
