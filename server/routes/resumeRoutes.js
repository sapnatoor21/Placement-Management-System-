const express = require("express");
const {
  uploadResume,
  runAtsCheckOnUploaded,
  analyzeUploadedResume,
  generateUploadedReferenceResume,
  downloadPreservedResumeFile,
  getResume,
  getDefaultResume,
  setDefaultResume,
  toggleVisibility,
  updateResume,
  replaceResumeFile,
  deleteResume,
  previewResume,
  getAllResumes,
  updateApproval,
  searchResumes,
  bulkDownload,
} = require("../controllers/resumeController");

const authMiddleware = require("../middleware/authMiddleware");
const allowRoles = require("../middleware/roleMiddleware");
const upload = require("../middleware/upload");

function handleResumeUpload(req, res, next) {
  upload.single("resume")(req, res, (err) => {
    if (err) {
      return res.status(400).json({
        success: false,
        message: err.code === "LIMIT_FILE_SIZE" ? "Resume file exceeds the 5 MB limit." : err.message || "Invalid resume file.",
      });
    }
    return next();
  });
}

const router = express.Router();

router.post("/", authMiddleware, handleResumeUpload, uploadResume);
router.get("/", authMiddleware, getResume);
router.get("/default", authMiddleware, getDefaultResume);
router.patch("/:id/default", authMiddleware, setDefaultResume);
router.patch("/:id/visibility", authMiddleware, toggleVisibility);
router.put("/:id", authMiddleware, updateResume);
router.put("/:id/file", authMiddleware, handleResumeUpload, replaceResumeFile);
router.delete("/:id", authMiddleware, deleteResume);
router.get("/:id/preview", authMiddleware, previewResume);
router.get("/:id/file", authMiddleware, downloadPreservedResumeFile);
router.post("/:id/ats-check", authMiddleware, runAtsCheckOnUploaded);
router.post("/:id/analyze", authMiddleware, analyzeUploadedResume);
router.post("/:id/reference", authMiddleware, generateUploadedReferenceResume);

router.get("/admin/all", authMiddleware, allowRoles("admin"), getAllResumes);
router.patch("/admin/:id/approval", authMiddleware, allowRoles("admin"), updateApproval);
router.get("/recruiter/search", authMiddleware, allowRoles("recruiter", "admin"), searchResumes);
router.get("/recruiter/bulk-download", authMiddleware, allowRoles("recruiter", "admin"), bulkDownload);

module.exports = router;