const express = require("express");
const fs = require("fs");
const path = require("path");
const mongoose = require("mongoose");
const multer = require("multer");

const protect = require("../middleware/authMiddleware");
const allowRoles = require("../middleware/roleMiddleware");
const User = require("../models/User");
const StudentProfile = require("../models/StudentProfile");
const PlacementDrive = require("../models/PlacementDrive");
const Resume = require("../models/Resume");
const ResumeStudioDocument = require("../models/ResumeStudioDocument");
const ResumeScreeningBatch = require("../models/ResumeScreeningBatch");
const CandidateScreeningResult = require("../models/CandidateScreeningResult");
const TpoShortlist = require("../models/TpoShortlist");
const Notification = require("../models/Notification");
const {
  screenResumeAgainstJdWithGemini,
  computeDeterministicChecks,
} = require("../utils/resumeAiService");
const {
  processBulkZipUpload,
  evaluateDriveEligibility,
  computeTransparentRankingScore,
  filterScreeningResults,
  buildBatchAnalytics,
  buildShortlistWorkbookBuffer,
} = require("../utils/tpoScreeningService");

const router = express.Router();
router.use(protect, allowRoles("admin"));

const zipUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 25 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const name = String(file.originalname || "").toLowerCase();
    if (
      name.endsWith(".zip") ||
      ["application/zip", "application/x-zip-compressed", "multipart/x-zip"].includes(file.mimetype)
    ) {
      return cb(null, true);
    }
    return cb(new Error("Only .zip archives containing PDF/DOCX resumes are accepted."));
  },
});

function handleZipMulter(req, res, next) {
  zipUpload.single("zipFile")(req, res, (err) => {
    if (err) {
      return res.status(400).json({ success: false, message: err.message || "Invalid ZIP upload." });
    }
    return next();
  });
}

// Overview metrics & active drives
router.get("/overview", async (_req, res) => {
  try {
    const [batches, totalResults, shortlistedCount, manualReviewCount, drives] = await Promise.all([
      ResumeScreeningBatch.find({}).sort({ createdAt: -1 }).limit(10).lean(),
      CandidateScreeningResult.countDocuments({}),
      CandidateScreeningResult.countDocuments({ shortlistStatus: "Shortlisted" }),
      CandidateScreeningResult.countDocuments({ needsManualReview: true }),
      PlacementDrive.find({}).sort({ createdAt: -1 }).lean(),
    ]);
    res.json({
      success: true,
      overview: {
        totalBatches: batches.length,
        totalScreenedCandidates: totalResults,
        shortlistedCount,
        manualReviewCount,
        recentBatches: batches,
      },
      drives,
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message || "Unable to load screening overview." });
  }
});

// Bulk ZIP Resume Upload
router.post("/bulk-upload", handleZipMulter, async (req, res) => {
  try {
    if (!req.file || !req.file.buffer) {
      return res.status(400).json({ success: false, message: "Please upload a .zip archive of PDF/DOCX resumes." });
    }

    const driveId = req.body?.driveId && mongoose.isValidObjectId(req.body.driveId) ? req.body.driveId : null;
    const drive = driveId ? await PlacementDrive.findById(driveId).lean() : null;

    const [users, profiles, existingResults] = await Promise.all([
      User.find({ role: "student" }).select("_id name email phone role isActive").lean(),
      StudentProfile.find({}).lean(),
      CandidateScreeningResult.find({ fileHash: { $ne: "" } }).select("fileHash").lean(),
    ]);

    const existingHashes = new Set(existingResults.map((r) => r.fileHash).filter(Boolean));
    const batch = await ResumeScreeningBatch.create({
      uploadedBy: req.user._id,
      zipFilename: req.file.originalname,
      zipSize: req.file.size,
      driveId: drive?._id || null,
      companyName: drive?.companyName || String(req.body?.companyName || "").trim(),
      jobRole: drive?.jobRole || String(req.body?.jobRole || "").trim(),
      status: "processing",
    });

    let items = [];
    try {
      items = await processBulkZipUpload({
        zipBuffer: req.file.buffer,
        batchId: batch._id,
        existingHashes,
        users,
        profiles,
      });
    } catch (zipErr) {
      await ResumeScreeningBatch.findByIdAndDelete(batch._id);
      return res.status(400).json({ success: false, message: zipErr.message || "Invalid ZIP file." });
    }

    const storedItems = [];
    for (const item of items) {
      let screeningResultId = null;
      if (item.status === "processed" || item.status === "manual_review") {
        const stuUser = item.matchedStudent?.user || null;
        const stuProf = item.matchedStudent?.profile || null;
        const elig = evaluateDriveEligibility({
          profile: stuProf,
          drive,
          isVerifiedStudent: Boolean(stuUser),
        });
        const createdResult = await CandidateScreeningResult.create({
          batchId: batch._id,
          studentId: stuUser?._id || null,
          driveId: drive?._id || null,
          sourceType: "bulk_zip",
          originalFilename: item.originalFilename,
          fileType: item.fileType,
          fileHash: item.fileHash,
          storedFilePath: item.storedPath,
          extractedText: item.extractedText,
          candidateName: stuProf?.fullName || stuUser?.name || `Unverified (${item.originalFilename})`,
          candidateEmail: stuUser?.email || "",
          authorizedStudentId: stuProf?.enrollmentNumber || (stuUser ? String(stuUser._id).slice(-8).toUpperCase() : ""),
          course: stuProf?.course || "",
          department: stuProf?.specialization || stuProf?.course || "",
          cgpa: stuProf?.currentCGPA ?? null,
          graduationYear: stuProf?.graduationYear ?? null,
          backlogs: stuProf?.backlogs ?? 0,
          eligibilityStatus: elig.eligibilityStatus,
          eligibilityNotes: elig.eligibilityNotes,
          skills: item.detectedSkills?.technical || [],
          softSkills: item.detectedSkills?.soft || [],
          resumeCompletionPct: item.completenessPct || 0,
          companyName: drive?.companyName || batch.companyName,
          jobRole: drive?.jobRole || batch.jobRole,
          needsManualReview: Boolean(item.needsManualReview),
          manualReviewReason: item.needsManualReview ? item.reason : "",
          auditLogs: [
            {
              actorId: req.user._id,
              actorName: req.user.name || "Placement Cell",
              actorRole: req.user.role,
              action: "BULK_ZIP_INGESTED",
              details: item.reason,
            },
          ],
        });
        screeningResultId = createdResult._id;
      }

      storedItems.push({
        originalFilename: item.originalFilename,
        fileType: item.fileType,
        fileSize: item.fileSize,
        fileHash: item.fileHash || "",
        status: item.status,
        reason: item.reason,
        isDuplicate: Boolean(item.isDuplicate),
        needsManualReview: Boolean(item.needsManualReview),
        matchedStudentId: item.matchedStudent?.user?._id || null,
        matchedBy: item.matchedStudent?.matchedBy || "",
        storedPath: item.storedPath || "",
        extractedTextPreview: item.extractedTextPreview || "",
        screeningResultId,
      });
    }

    batch.items = storedItems;
    batch.totalFilesInZip = storedItems.length;
    batch.processedCount = storedItems.filter((i) => i.status === "processed" || i.status === "manual_review").length;
    batch.verifiedMatchCount = storedItems.filter((i) => i.status === "processed").length;
    batch.manualReviewCount = storedItems.filter((i) => i.status === "manual_review").length;
    batch.duplicateCount = storedItems.filter((i) => i.status === "duplicate").length;
    batch.failedCount = storedItems.filter((i) => i.status === "failed").length;
    batch.status = batch.failedCount > 0 ? "completed_with_errors" : "completed";
    await batch.save();

    res.status(201).json({
      success: true,
      message: `Processed ${batch.processedCount} of ${batch.totalFilesInZip} files (${batch.verifiedMatchCount} verified, ${batch.manualReviewCount} manual review, ${batch.duplicateCount} duplicates, ${batch.failedCount} failed).`,
      batch,
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message || "Bulk ZIP processing failed." });
  }
});

// List batches
router.get("/batches", async (_req, res) => {
  const batches = await ResumeScreeningBatch.find({}).sort({ createdAt: -1 }).lean();
  res.json({ success: true, batches });
});

// Run JD-Based Screening via Gemini against batch or student resumes
router.post("/screen", async (req, res) => {
  try {
    const {
      driveId = "",
      batchId = "",
      companyName = "",
      jobRole = "",
      jobDescription = "",
      requiredSkills = [],
      includeStudentStudioResumes = true,
      limit = 20,
    } = req.body || {};

    let drive = null;
    if (driveId && mongoose.isValidObjectId(driveId)) {
      drive = await PlacementDrive.findById(driveId).lean();
    }

    const effCompany = String(companyName || drive?.companyName || "").trim();
    const effRole = String(jobRole || drive?.jobRole || "").trim();
    const effSkills = Array.isArray(requiredSkills) && requiredSkills.length
      ? requiredSkills
      : Array.isArray(drive?.skills)
        ? drive.skills
        : String(requiredSkills || "").split(",").map((s) => s.trim()).filter(Boolean);
    const effJd = String(
      jobDescription ||
        [drive?.description, drive?.eligibility, effSkills.length ? `Required Skills: ${effSkills.join(", ")}` : ""]
          .filter(Boolean)
          .join("\n")
    ).trim();

    if (effJd.length < 20) {
      return res.status(400).json({
        success: false,
        message: "Select an active drive with a description or enter a Job Description (at least 20 characters).",
      });
    }

    const targets = [];

    if (batchId && mongoose.isValidObjectId(batchId)) {
      const batchResults = await CandidateScreeningResult.find({ batchId }).limit(Number(limit) || 20);
      for (const r of batchResults) {
        targets.push({ mode: "existing_result", doc: r });
      }
    } else if (includeStudentStudioResumes) {
      const [users, profiles, studioDocs, uploadedResumes] = await Promise.all([
        User.find({ role: "student", isActive: { $ne: false } }).select("_id name email").lean(),
        StudentProfile.find({}).lean(),
        ResumeStudioDocument.find({}).sort({ updatedAt: -1 }).lean(),
        Resume.find({}).sort({ createdAt: -1 }).lean(),
      ]);
      const profMap = new Map(profiles.map((p) => [String(p.user), p]));
      const studioByStudent = new Map();
      for (const sd of studioDocs) {
        const sid = String(sd.studentId);
        if (!studioByStudent.has(sid)) studioByStudent.set(sid, sd);
      }
      const uploadByStudent = new Map();
      for (const ur of uploadedResumes) {
        const sid = String(ur.user);
        if (!uploadByStudent.has(sid)) uploadByStudent.set(sid, ur);
      }

      for (const u of users) {
        const sid = String(u._id);
        const sd = studioByStudent.get(sid);
        const ur = uploadByStudent.get(sid);
        if (sd) {
          targets.push({ mode: "student_studio", user: u, profile: profMap.get(sid) || null, studioDoc: sd });
        } else if (ur && ur.parsedData?.text) {
          targets.push({ mode: "student_upload", user: u, profile: profMap.get(sid) || null, uploadedDoc: ur });
        }
      }
    }

    if (targets.length === 0) {
      return res.status(400).json({
        success: false,
        message: "No resumes found to screen. Upload a ZIP batch or ensure students have saved/uploaded resumes.",
      });
    }

    const screenedResults = [];
    const errors = [];

    for (const target of targets.slice(0, Number(limit) || 20)) {
      try {
        if (target.mode === "existing_result") {
          const r = target.doc;
          const ai = await screenResumeAgainstJdWithGemini({
            rawText: r.extractedText,
            structuredData: r.structuredData,
            companyName: effCompany,
            jobRole: effRole,
            jobDescription: effJd,
            requiredSkills: effSkills,
          });
          const profile = r.studentId ? await StudentProfile.findOne({ user: r.studentId }).lean() : null;
          const elig = evaluateDriveEligibility({ profile, drive, isVerifiedStudent: Boolean(r.studentId) });
          r.driveId = drive?._id || r.driveId;
          r.companyName = effCompany || r.companyName;
          r.jobRole = effRole || r.jobRole;
          r.jdSnippet = effJd.slice(0, 500);
          r.atsScore = ai.atsScore;
          r.jdMatchScore = ai.jdMatchScore;
          r.resumeCompletionPct = ai.resumeCompletionPct || r.resumeCompletionPct;
          r.skills = ai.extractedTechnicalSkills.length ? ai.extractedTechnicalSkills : r.skills;
          r.softSkills = ai.extractedSoftSkills.length ? ai.extractedSoftSkills : r.softSkills;
          r.matchingSkills = ai.matchingSkills;
          r.missingSkills = ai.missingSkills;
          r.missingSoftSkills = ai.missingSoftSkills;
          r.educationAlignment = ai.educationAlignment;
          r.resumeFeedback = ai.resumeFeedback;
          r.analysisMetadata = ai.analysisMetadata;
          r.eligibilityStatus = elig.eligibilityStatus;
          r.eligibilityNotes = elig.eligibilityNotes;
          r.rankingScore = computeTransparentRankingScore({
            atsScore: ai.atsScore,
            jdMatchScore: ai.jdMatchScore,
            cgpa: r.cgpa,
            resumeCompletionPct: r.resumeCompletionPct,
          });
          r.screenedBy = req.user._id;
          r.screenedAt = new Date();
          r.auditLogs.push({
            actorId: req.user._id,
            actorName: req.user.name || "Placement Cell",
            actorRole: req.user.role,
            action: "JD_SCREENED",
            details: `Screened for ${effCompany || "Custom JD"} - ${effRole || "Role"} (ATS: ${ai.atsScore}%, JD: ${ai.jdMatchScore}%)`,
          });
          await r.save();
          screenedResults.push(r);
        } else {
          const u = target.user;
          const prof = target.profile;
          const isStudio = target.mode === "student_studio";
          const ai = await screenResumeAgainstJdWithGemini({
            rawText: isStudio ? "" : target.uploadedDoc.parsedData?.text || "",
            structuredData: isStudio ? target.studioDoc.data : target.uploadedDoc.structuredData,
            companyName: effCompany,
            jobRole: effRole,
            jobDescription: effJd,
            requiredSkills: effSkills,
          });
          const elig = evaluateDriveEligibility({ profile: prof, drive, isVerifiedStudent: true });
          const created = await CandidateScreeningResult.create({
            studentId: u._id,
            studioResumeId: isStudio ? target.studioDoc._id : null,
            uploadedResumeId: !isStudio ? target.uploadedDoc._id : null,
            driveId: drive?._id || null,
            sourceType: isStudio ? "studio" : "uploaded",
            originalFilename: isStudio ? `${target.studioDoc.title}.pdf` : target.uploadedDoc.originalName,
            structuredData: isStudio ? target.studioDoc.data : target.uploadedDoc.structuredData,
            extractedText: !isStudio ? target.uploadedDoc.parsedData?.text || "" : "",
            candidateName: prof?.fullName || u.name,
            candidateEmail: u.email,
            authorizedStudentId: prof?.enrollmentNumber || String(u._id).slice(-8).toUpperCase(),
            course: prof?.course || "",
            department: prof?.specialization || prof?.course || "",
            cgpa: prof?.currentCGPA ?? null,
            graduationYear: prof?.graduationYear ?? null,
            backlogs: prof?.backlogs ?? 0,
            eligibilityStatus: elig.eligibilityStatus,
            eligibilityNotes: elig.eligibilityNotes,
            skills: ai.extractedTechnicalSkills,
            softSkills: ai.extractedSoftSkills,
            resumeCompletionPct: ai.resumeCompletionPct,
            atsScore: ai.atsScore,
            jdMatchScore: ai.jdMatchScore,
            rankingScore: computeTransparentRankingScore({
              atsScore: ai.atsScore,
              jdMatchScore: ai.jdMatchScore,
              cgpa: prof?.currentCGPA ?? null,
              resumeCompletionPct: ai.resumeCompletionPct,
            }),
            matchingSkills: ai.matchingSkills,
            missingSkills: ai.missingSkills,
            missingSoftSkills: ai.missingSoftSkills,
            educationAlignment: ai.educationAlignment,
            resumeFeedback: ai.resumeFeedback,
            companyName: effCompany,
            jobRole: effRole,
            jdSnippet: effJd.slice(0, 500),
            analysisMetadata: ai.analysisMetadata,
            screenedBy: req.user._id,
            screenedAt: new Date(),
            auditLogs: [
              {
                actorId: req.user._id,
                actorName: req.user.name || "Placement Cell",
                actorRole: req.user.role,
                action: "JD_SCREENED",
                details: `Screened for ${effCompany || "Custom JD"} - ${effRole || "Role"}`,
              },
            ],
          });
          screenedResults.push(created);
        }
      } catch (err) {
        errors.push(err.message);
        if (err.statusCode === 503 || err.status === 503 || /MY_GEMINI_API_KEY|GEMINI_API_KEY|OPENROUTER_API_KEY|GROQ_API_KEY|OPENAI_API_KEY|No AI provider/i.test(err.message)) {
          return res.status(err.statusCode || err.status || 503).json({ success: false, message: err.message });
        }
      }
    }

    if (screenedResults.length === 0 && errors.length > 0) {
      return res.status(502).json({ success: false, message: errors[0] });
    }

    res.json({
      success: true,
      message: `Screened ${screenedResults.length} candidate resume(s) against ${effCompany || "Job Description"}.`,
      results: screenedResults,
      errors,
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message || "Screening run failed." });
  }
});

// Smart Candidate Filters & Ranked List
router.get("/results", async (req, res) => {
  try {
    const all = await CandidateScreeningResult.find({})
      .select("-extractedText")
      .sort({ rankingScore: -1, jdMatchScore: -1, atsScore: -1, createdAt: -1 })
      .lean();
    const filtered = filterScreeningResults(all, req.query || {});
    res.json({ success: true, count: filtered.length, results: filtered });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message || "Unable to fetch screening results." });
  }
});

// Single Candidate Result Detail (includes extracted text / structured data)
router.get("/results/:id", async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ success: false, message: "Invalid screening result ID." });
  }
  const result = await CandidateScreeningResult.findById(req.params.id).lean();
  if (!result) return res.status(404).json({ success: false, message: "Screening result not found." });
  res.json({ success: true, result });
});

// Authenticated file download for TPO only (never exposed publicly)
router.get("/resumes/:id/file", async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ success: false, message: "Invalid ID." });
  }
  const result = await CandidateScreeningResult.findById(req.params.id).lean();
  if (!result) return res.status(404).json({ success: false, message: "Record not found." });
  if (result.storedFilePath && fs.existsSync(result.storedFilePath)) {
    return res.download(result.storedFilePath, result.originalFilename || `resume.${result.fileType || "pdf"}`);
  }
  return res.status(404).json({ success: false, message: "Original file not stored locally for this record." });
});

// Update shortlist status / review notes / drive assignment (with audit log)
router.patch("/results/:id/shortlist", async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: "Invalid result ID." });
    }
    const result = await CandidateScreeningResult.findById(req.params.id);
    if (!result) return res.status(404).json({ success: false, message: "Candidate screening record not found." });

    const allowed = ["Pending", "Shortlisted", "Hold", "Removed"];
    const nextStatus = allowed.includes(req.body?.shortlistStatus) ? req.body.shortlistStatus : result.shortlistStatus;
    const driveId = req.body?.driveId && mongoose.isValidObjectId(req.body.driveId) ? req.body.driveId : result.shortlistedForDriveId;
    const companyName = req.body?.companyName !== undefined ? String(req.body.companyName).trim() : result.shortlistedCompany;
    const reviewNotes = req.body?.reviewNotes !== undefined ? String(req.body.reviewNotes).slice(0, 2000) : result.reviewNotes;

    result.shortlistStatus = nextStatus;
    result.shortlistedForDriveId = driveId || null;
    result.shortlistedCompany = companyName || result.companyName || "";
    result.reviewNotes = reviewNotes;
    result.auditLogs.push({
      actorId: req.user._id,
      actorName: req.user.name || "Placement Cell",
      actorRole: req.user.role,
      action: `SHORTLIST_${nextStatus.toUpperCase()}`,
      details: reviewNotes ? `Note: ${reviewNotes}` : `Shortlist status changed to ${nextStatus}`,
    });
    await result.save();

    if (["Shortlisted", "Hold", "Removed"].includes(nextStatus)) {
      await TpoShortlist.findOneAndUpdate(
        { screeningResultId: result._id },
        {
          $set: {
            studentId: result.studentId,
            driveId: result.shortlistedForDriveId,
            companyName: result.shortlistedCompany,
            jobRole: result.jobRole,
            status: nextStatus,
            reviewNotes,
            updatedBy: req.user._id,
          },
          $setOnInsert: { addedBy: req.user._id },
          $push: {
            history: {
              action: `STATUS_${nextStatus.toUpperCase()}`,
              status: nextStatus,
              note: reviewNotes,
              actorId: req.user._id,
              actorName: req.user.name || "Placement Cell",
            },
          },
        },
        { upsert: true, new: true }
      );
    }

    res.json({ success: true, result });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message || "Unable to update shortlist." });
  }
});

// Bulk Shortlist update
router.post("/shortlist/bulk", async (req, res) => {
  try {
    const ids = Array.isArray(req.body?.ids) ? req.body.ids.filter((id) => mongoose.isValidObjectId(id)) : [];
    const status = ["Pending", "Shortlisted", "Hold", "Removed"].includes(req.body?.shortlistStatus)
      ? req.body.shortlistStatus
      : "Shortlisted";
    const companyName = String(req.body?.companyName || "").trim();
    const driveId = req.body?.driveId && mongoose.isValidObjectId(req.body.driveId) ? req.body.driveId : null;
    const reviewNotes = String(req.body?.reviewNotes || "").slice(0, 2000);

    if (!ids.length) {
      return res.status(400).json({ success: false, message: "Select at least one candidate." });
    }

    const updated = [];
    for (const id of ids) {
      const r = await CandidateScreeningResult.findById(id);
      if (!r) continue;
      r.shortlistStatus = status;
      if (companyName) r.shortlistedCompany = companyName;
      if (driveId) r.shortlistedForDriveId = driveId;
      if (reviewNotes) r.reviewNotes = reviewNotes;
      r.auditLogs.push({
        actorId: req.user._id,
        actorName: req.user.name || "Placement Cell",
        actorRole: req.user.role,
        action: `BULK_SHORTLIST_${status.toUpperCase()}`,
        details: companyName ? `Company: ${companyName}` : `Status set to ${status}`,
      });
      await r.save();
      updated.push(r);
    }

    res.json({ success: true, count: updated.length, results: updated });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message || "Bulk shortlist update failed." });
  }
});

// Export Shortlisted / Screened Candidates (.xlsx or .csv)
router.get("/shortlist/export", async (req, res) => {
  try {
    const format = String(req.query.format || "xlsx").toLowerCase() === "csv" ? "csv" : "xlsx";
    const all = await CandidateScreeningResult.find({})
      .select("-extractedText")
      .sort({ rankingScore: -1, jdMatchScore: -1 })
      .lean();
    const filtered = filterScreeningResults(all, req.query || {});
    const buffer = buildShortlistWorkbookBuffer(filtered, format);

    const filename = `kmv_shortlist_${new Date().toISOString().slice(0, 10)}.${format}`;
    if (format === "csv") {
      res.setHeader("Content-Type", "text/csv; charset=utf-8");
    } else {
      res.setHeader(
        "Content-Type",
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
      );
    }
    res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
    return res.send(buffer);
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message || "Export failed." });
  }
});

// Batch Resume Readiness Analytics
router.get("/analytics", async (req, res) => {
  try {
    const [students, profiles, studioDocs, uploadedResumes, screeningResults, drives] = await Promise.all([
      User.find({ role: "student" }).select("_id name email course semester").lean(),
      StudentProfile.find({}).lean(),
      ResumeStudioDocument.find({}).select("studentId data latestAnalysis analysisHistory updatedAt").lean(),
      Resume.find({}).select("user atsScore aiAnalysis createdAt").lean(),
      CandidateScreeningResult.find({}).select("-extractedText").lean(),
      PlacementDrive.find({}).lean(),
    ]);

    const analytics = buildBatchAnalytics({
      students,
      profiles,
      studioDocs,
      uploadedResumes,
      screeningResults,
      drives,
      filters: req.query || {},
    });

    res.json({ success: true, ...analytics });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message || "Unable to compute batch analytics." });
  }
});

// Optional notification to verified student when resume review/shortlist note is recorded
router.post("/results/:id/notify", async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: "Invalid ID." });
    }
    const result = await CandidateScreeningResult.findById(req.params.id).lean();
    if (!result || !result.studentId) {
      return res.status(400).json({ success: false, message: "Only verified student records can receive portal notifications." });
    }
    const message = String(req.body?.message || "").trim() || `Placement Cell completed a resume screening review${result.companyName ? ` for ${result.companyName}` : ""}.`;
    const notification = await Notification.create({
      userId: result.studentId,
      title: "Placement Cell Resume Review Update",
      message,
      type: "resume_review",
    });
    const io = req.app.get("io");
    if (io) io.to(`user:${result.studentId}`).emit("notification:new", notification);
    res.json({ success: true, notification });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message || "Unable to send notification." });
  }
});

module.exports = router;
