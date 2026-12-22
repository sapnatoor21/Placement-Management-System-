const express = require("express");
const Application = require("../models/Application");
const StudentProfile = require("../models/StudentProfile");
const AptitudeAttempt = require("../models/AptitudeAttempt");
const ResumeStudioDocument = require("../models/ResumeStudioDocument");
const Resume = require("../models/Resume");
const MockInterviewEvaluation = require("../models/MockInterviewEvaluation");
const CodingSubmission = require("../models/CodingSubmission");

const protect = require("../middleware/authMiddleware");
const allowRoles = require("../middleware/roleMiddleware");
const studentOnly = [protect, allowRoles("student")];

const {
  getStudentProfile,
  createStudentProfile,
  updateStudentProfile,
  deleteStudentProfile,
} = require("../controllers/studentController");

const router = express.Router();

// Dashboard statistics backed by MongoDB. API errors are returned as errors,
// never converted into fabricated zero values by the client.
router.get("/stats", ...studentOnly, async (req, res) => {
  try {
    if (req.user.role !== "student") {
      return res.status(403).json({ success: false, message: "Student access required." });
    }
    const [applications, profile] = await Promise.all([
      Application.find({ studentId: req.user._id }).select("status nextRound").lean(),
      StudentProfile.findOne({ user: req.user._id }).lean(),
    ]);
    const stats = {
      totalApplied: applications.length,
      shortlistedCount: applications.filter((a) => ["Shortlisted", "Written Test", "Technical Interview", "HR Interview", "Selected"].includes(a.status)).length,
      interviewsScheduled: applications.filter((a) => a.nextRound?.date && new Date(a.nextRound.date) >= new Date()).length,
      offersReceived: applications.filter((a) => a.status === "Selected").length,
      profileCompletion: Number(profile?.profileCompletion || 0),
      savedJobsCount: Array.isArray(profile?.savedJobs) ? profile.savedJobs.length : 0,
      skillsCount: Array.isArray(profile?.technicalSkills) ? profile.technicalSkills.length : 0,
      isAcademicVerified: Boolean(profile?.isAcademicVerified),
      isPlacementEligible: profile?.isPlacementEligible !== false,
      isDemoData: Boolean(profile?.isDemoData || req.user?.isDemoData),
    };
    return res.json({ success: true, stats });
  } catch (error) {
    console.error("Student stats error:", error);
    return res.status(500).json({ success: false, message: "Unable to load student statistics." });
  }
});

router.get("/applications", ...studentOnly, async (req, res) => {
  try {
    if (req.user.role !== "student") {
      return res.status(403).json({ success: false, message: "Student access required." });
    }
    const applications = await Application.find({ studentId: req.user._id })
      .populate("driveId", "companyName jobRole package ctc location applicationDeadline status")
      .sort({ appliedAt: -1 }).lean();
    return res.json({ success: true, applications: applications.map((item) => ({
      ...item,
      id: String(item._id),
      drive: item.driveId,
    })) });
  } catch (error) {
    console.error("Student applications error:", error);
    return res.status(500).json({ success: false, message: "Unable to load applications." });
  }
});


// Aptitude attempts are stored against the authenticated student; clients cannot submit another student's ID.
router.get("/assessments", ...studentOnly, async (req, res) => {
  try {
    const assessments = await AptitudeAttempt.find({ studentId: req.user._id }).sort({ completedAt: -1 }).limit(100).lean();
    return res.json({ success: true, assessments });
  } catch (error) {
    console.error("Assessment history error:", error);
    return res.status(500).json({ success: false, message: "Unable to load assessment history." });
  }
});

router.post("/assessments", ...studentOnly, async (_req, res) => {
  return res.status(410).json({ success: false, message: "Client-calculated scores are disabled. Submit question IDs and answers to POST /api/aptitude/submit so the server can grade the assessment." });
});

// Complete Student History: previous profile details, applied companies/drives,
// Studio & uploaded resumes, aptitude attempts, mock interviews, and coding submissions.
router.get("/history", ...studentOnly, async (req, res) => {
  try {
    const studentId = req.user._id;
    const [
      profile,
      applications,
      studioResumes,
      uploadedResumes,
      assessments,
      mockInterviews,
      codingSubmissions,
    ] = await Promise.all([
      StudentProfile.findOne({ user: studentId }).lean(),
      Application.find({ studentId })
        .populate("driveId", "companyName jobRole package ctc location jobType opportunityType industry applicationDeadline status")
        .sort({ appliedAt: -1 })
        .lean(),
      ResumeStudioDocument.find({ studentId })
        .select("title template creationMethod targetRole isDraft version versions latestAnalysis.estimatedAtsScore analysisHistory data createdAt updatedAt")
        .sort({ updatedAt: -1 })
        .lean(),
      Resume.find({ user: studentId })
        .select("title originalName fileType version isDefault isVisible approvalStatus atsScore aiFeedback extractedSkills createdAt updatedAt")
        .sort({ createdAt: -1 })
        .lean(),
      AptitudeAttempt.find({ studentId }).sort({ completedAt: -1 }).limit(50).lean(),
      MockInterviewEvaluation.find({ studentId }).sort({ createdAt: -1 }).limit(50).lean(),
      CodingSubmission.find({ studentId }).sort({ createdAt: -1 }).limit(50).lean(),
    ]);

    const profileHistory = Array.isArray(profile?.profileHistory)
      ? [...profile.profileHistory].sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt))
      : [];

    return res.json({
      success: true,
      history: {
        user: {
          id: String(req.user._id),
          name: req.user.name,
          email: req.user.email,
          createdAt: req.user.createdAt,
        },
        profile: profile
          ? {
              ...profile,
              profileHistory,
            }
          : null,
        profileHistory,
        applications: applications.map((item) => ({
          ...item,
          id: String(item._id),
          drive: item.driveId || null,
        })),
        studioResumes: studioResumes.map((r) => ({
          ...r,
          id: String(r._id),
        })),
        uploadedResumes: uploadedResumes.map((r) => ({
          ...r,
          id: String(r._id),
        })),
        assessments,
        mockInterviews,
        codingSubmissions,
      },
    });
  } catch (error) {
    console.error("Student history error:", error);
    return res.status(500).json({ success: false, message: "Unable to load student history." });
  }
});

// Saved Jobs CRUD
router.get("/saved-jobs", ...studentOnly, async (req, res) => {
  try {
    const profile = await StudentProfile.findOne({ user: req.user._id })
      .populate("savedJobs")
      .lean();
    const savedJobs = Array.isArray(profile?.savedJobs) ? profile.savedJobs.filter(Boolean) : [];
    return res.json({ success: true, savedJobs });
  } catch (error) {
    return res.status(500).json({ success: false, message: "Unable to load saved jobs." });
  }
});

router.post("/saved-jobs/:driveId", ...studentOnly, async (req, res) => {
  try {
    const mongoose = require("mongoose");
    if (!mongoose.isValidObjectId(req.params.driveId)) {
      return res.status(400).json({ success: false, message: "Invalid job ID." });
    }
    const profile = await StudentProfile.findOneAndUpdate(
      { user: req.user._id },
      { $addToSet: { savedJobs: req.params.driveId } },
      { new: true, upsert: true, setDefaultsOnInsert: true }
    );
    return res.json({ success: true, message: "Job saved successfully.", savedJobs: profile.savedJobs });
  } catch (error) {
    return res.status(500).json({ success: false, message: "Unable to save job." });
  }
});

router.delete("/saved-jobs/:driveId", ...studentOnly, async (req, res) => {
  try {
    const mongoose = require("mongoose");
    if (!mongoose.isValidObjectId(req.params.driveId)) {
      return res.status(400).json({ success: false, message: "Invalid job ID." });
    }
    const profile = await StudentProfile.findOneAndUpdate(
      { user: req.user._id },
      { $pull: { savedJobs: req.params.driveId } },
      { new: true }
    );
    return res.json({ success: true, message: "Job removed from saved list.", savedJobs: profile?.savedJobs || [] });
  } catch (error) {
    return res.status(500).json({ success: false, message: "Unable to remove saved job." });
  }
});

// =====================================================
// STUDENT PROFILE
// =====================================================

// GET profile
router.get(
  "/profile",
  ...studentOnly,
  getStudentProfile
);

// CREATE profile
router.post(
  "/profile",
  ...studentOnly,
  createStudentProfile
);

// UPDATE profile
router.put(
  "/profile",
  ...studentOnly,
  updateStudentProfile
);

// DELETE profile
router.delete(
  "/profile",
  ...studentOnly,
  deleteStudentProfile
);

module.exports = router;