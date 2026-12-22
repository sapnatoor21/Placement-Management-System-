const express = require("express");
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
} = require("../utils/dualStore");
const { generateResumeDocxBuffer } = require("../utils/resumeDocxService");
const { generateAIJson, createClient } = require("../utils/geminiClient");

const router = express.Router();
const aiEnhanceLimit = createRateLimiter({
  windowMs: 60_000,
  max: 25,
  message: "AI writing enhancement rate limit reached. Please wait briefly.",
});

router.use(unifiedAuth);

function getUid(req) {
  return String(req.user?._id || req.userId || "");
}

function getRole(req) {
  return String(req.user?.role || req.userRole || "").toLowerCase();
}

// ==================== REAL DOCX EXPORT ====================
router.post("/export-docx", async (req, res) => {
  try {
    const { resumeData, filename = "Resume" } = req.body || {};
    if (!resumeData || typeof resumeData !== "object") {
      return res.status(400).json({ success: false, message: "Resume data is required for DOCX export." });
    }
    const buffer = await generateResumeDocxBuffer(resumeData);
    const safeName = String(filename || resumeData.personalInfo?.fullName || "Resume")
      .trim()
      .replace(/[^a-z0-9_-]+/gi, "_")
      .replace(/^_+|_+$/g, "") || "Resume";

    res.setHeader(
      "Content-Type",
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
    );
    res.setHeader("Content-Disposition", `attachment; filename="${safeName}.docx"`);
    res.setHeader("Content-Length", buffer.length);
    return res.send(buffer);
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message || "Failed to generate DOCX file." });
  }
});

// ==================== AI WRITING ENHANCEMENT MODES ====================
const ENHANCE_PROMPTS = {
  rewrite: "Rewrite professionally for campus placements while keeping all facts strictly accurate.",
  project: "Strengthen this project description by clarifying technical stack, architecture, and individual contribution using strong action verbs. Do NOT invent fake metrics or user counts.",
  internship: "Polish this internship/experience entry using clear achievement-oriented bullet phrasing. Do NOT fabricate numbers, employers, or outcomes.",
  summary: "Craft a concise, role-targeted 2-3 sentence Professional Summary based solely on the provided text.",
  objective: "Write a clear, tailored 2-line Career Objective suitable for an entry-level campus placement resume.",
  "action-verbs": "Replace weak or passive verbs ('worked on', 'responsible for', 'helped with') with precise strong action verbs while preserving original meaning.",
  concise: "Make this text sharper and more concise without dropping key technical terms or genuine achievements.",
  grammar: "Fix all grammar, spelling, punctuation, and tense inconsistencies cleanly while preserving the candidate's voice and facts.",
};

router.post("/ai-enhance", aiEnhanceLimit, async (req, res) => {
  try {
    const { text, mode = "rewrite", targetRole = "", fieldLabel = "Resume content" } = req.body || {};
    const cleanText = String(text || "").trim();
    if (!cleanText) {
      return res.status(400).json({ success: false, message: "Enter content to enhance first." });
    }
    if (cleanText.length > 8000) {
      return res.status(400).json({ success: false, message: "Text is too long (max 8,000 characters)." });
    }
    const directive = ENHANCE_PROMPTS[mode] || ENHANCE_PROMPTS.rewrite;
    const { Type } = await createClient();
    const systemInstruction = `You are a careful campus placement resume editor.
Rule: ${directive}
CRITICAL: Never fabricate metrics, percentages, employers, degrees, certifications, or skills that are not in the student's text.`;

    const userPrompt = `Target Role: ${targetRole || "Campus Placement"}
Field: ${fieldLabel}
Enhancement Mode: ${mode}

Original Text:
${cleanText}`;

    const schema = {
      type: Type.OBJECT,
      properties: {
        improvedText: { type: Type.STRING },
        changesSummary: { type: Type.ARRAY, items: { type: Type.STRING } },
        note: { type: Type.STRING },
      },
      required: ["improvedText", "changesSummary", "note"],
    };

    const parsed = await generateAIJson(systemInstruction, userPrompt, schema);
    return res.json({
      success: true,
      mode,
      originalText: cleanText,
      improvedText: String(parsed.improvedText || cleanText).trim(),
      changesSummary: Array.isArray(parsed.changesSummary) ? parsed.changesSummary : [],
      note: String(parsed.note || ""),
    });
  } catch (err) {
    return res.status(err.status || 502).json({
      success: false,
      message: err.message || "AI enhancement failed.",
    });
  }
});

// ==================== SAVED RESUME ANALYSIS HISTORY ====================
router.get("/analyses", allowRoles("student", "admin", "recruiter"), async (req, res) => {
  try {
    const uid = getUid(req);
    const role = getRole(req);
    const query = role === "student" ? { studentId: uid } : req.query.studentId ? { studentId: String(req.query.studentId) } : {};
    const analyses = await findAll("resumeAnalyses", query, { sort: { createdAt: -1 }, limit: 50 });
    res.json({ success: true, analyses });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message || "Failed to load analysis history." });
  }
});

router.post("/analyses", allowRoles("student"), async (req, res) => {
  try {
    const body = req.body || {};
    const doc = await createDoc("resumeAnalyses", {
      studentId: getUid(req),
      resumeId: String(body.resumeId || ""),
      resumeTitle: String(body.resumeTitle || "Resume Snapshot").slice(0, 140),
      source: ["builder", "upload", "jd-match"].includes(body.source) ? body.source : "builder",
      targetRole: String(body.targetRole || "").slice(0, 120),
      jobDescriptionSnippet: String(body.jobDescriptionSnippet || "").slice(0, 500),
      estimatedAtsScore: Number(body.estimatedAtsScore || 0),
      completenessScore: Number(body.completenessScore || 0),
      readabilityScore: Number(body.readabilityScore || 0),
      jdMatchScore: body.jdMatchScore !== undefined && body.jdMatchScore !== null ? Number(body.jdMatchScore) : null,
      analysisSummary: String(body.analysisSummary || "").slice(0, 1000),
      sectionScores: Array.isArray(body.sectionScores) ? body.sectionScores : [],
      issues: Array.isArray(body.issues) ? body.issues.slice(0, 60) : [],
      deterministicAudit: body.deterministicAudit || null,
      aiAnalysis: body.aiAnalysis || null,
      jdMatch: body.jdMatch || null,
    });
    res.status(201).json({ success: true, analysis: doc });
  } catch (err) {
    res.status(400).json({ success: false, message: err.message || "Failed to save analysis." });
  }
});

router.delete("/analyses/:id", allowRoles("student"), async (req, res) => {
  const existing = await findById("resumeAnalyses", req.params.id);
  if (!existing) return res.status(404).json({ success: false, message: "Analysis record not found." });
  if (String(existing.studentId) !== getUid(req)) {
    return res.status(403).json({ success: false, message: "Not authorized to delete this record." });
  }
  await deleteById("resumeAnalyses", existing._id);
  res.json({ success: true });
});

// ==================== ADMIN / TPO FIELD-LEVEL RESUME VERIFICATION ====================
router.get("/verifications", allowRoles("admin", "recruiter", "student"), async (req, res) => {
  try {
    const role = getRole(req);
    const uid = getUid(req);
    const verifications = await findAll(
      "resumeVerifications",
      role === "student" ? { studentId: uid } : {},
      { sort: { updatedAt: -1 } }
    );
    if (role === "student") {
      return res.json({ success: true, verifications });
    }
    const users = await findAll("users", { role: "student" });
    const profiles = await findAll("studentProfiles", {});
    const vMap = new Map(verifications.map((v) => [String(v.studentId), v]));
    const pMap = new Map(profiles.map((p) => [String(p.user), p]));
    const students = users.map((u) => {
      const sid = String(u._id);
      const prof = pMap.get(sid);
      const v = vMap.get(sid);
      return {
        studentId: sid,
        name: u.name || prof?.fullName || "Student",
        email: u.email || "",
        course: prof?.course || "",
        cgpa: prof?.currentCGPA ?? null,
        skills: prof?.technicalSkills || [],
        verification: v || {
          overallStatus: "Pending",
          fieldChecks: {
            personalInfo: { status: "unverified", note: "" },
            education: { status: "unverified", note: "" },
            cgpa: { status: "unverified", note: "" },
            skills: { status: "unverified", note: "" },
            projects: { status: "unverified", note: "" },
            internships: { status: "unverified", note: "" },
            certifications: { status: "unverified", note: "" },
          },
          reviewerNotes: "",
        },
      };
    });
    res.json({ success: true, students, verifications });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message || "Failed to load verifications." });
  }
});

router.patch("/verifications/:studentId", allowRoles("admin"), async (req, res) => {
  try {
    const studentId = String(req.params.studentId);
    const body = req.body || {};
    const allowedOverall = ["Pending", "In Review", "Verified", "Flagged"];
    const overallStatus = allowedOverall.includes(body.overallStatus) ? body.overallStatus : "In Review";
    const fieldKeys = ["personalInfo", "education", "cgpa", "skills", "projects", "internships", "certifications"];
    const allowedFieldStatus = ["unverified", "verified", "flagged"];

    const existing = await findOne("resumeVerifications", { studentId });
    const nextChecks = { ...(existing?.fieldChecks || {}) };
    if (body.fieldChecks && typeof body.fieldChecks === "object") {
      for (const k of fieldKeys) {
        if (body.fieldChecks[k]) {
          nextChecks[k] = {
            status: allowedFieldStatus.includes(body.fieldChecks[k].status)
              ? body.fieldChecks[k].status
              : "unverified",
            note: String(body.fieldChecks[k].note || "").slice(0, 300),
          };
        }
      }
    }

    const payload = {
      studentId,
      resumeId: String(body.resumeId || existing?.resumeId || ""),
      overallStatus,
      fieldChecks: nextChecks,
      reviewerId: getUid(req),
      reviewerName: req.user?.name || "Admin / TPO",
      reviewerNotes: String(body.reviewerNotes ?? existing?.reviewerNotes ?? "").slice(0, 1000),
      verifiedAt: overallStatus === "Verified" ? new Date().toISOString() : existing?.verifiedAt || null,
    };

    const doc = existing
      ? await updateById("resumeVerifications", existing._id, payload)
      : await createDoc("resumeVerifications", payload);

    res.json({ success: true, verification: doc });
  } catch (err) {
    res.status(400).json({ success: false, message: err.message || "Failed to update verification." });
  }
});

module.exports = router;
