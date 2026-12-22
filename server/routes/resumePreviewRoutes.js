const express = require("express");

const router = express.Router();

const protect = require("../middleware/authMiddleware");
const Resume = require("../models/Resume");
const Resource = require("../models/Resource");

router.get("/", protect, async (req, res) => {
  try {
    const { url } = req.query;

    if (!url) {
      return res.status(400).json({
        success: false,
        message: "Resume URL is required.",
      });
    }

    let resumeUrl;

    try {
      resumeUrl = new URL(String(url));
    } catch {
      return res.status(400).json({
        success: false,
        message: "Invalid resume URL.",
      });
    }

    // Only allow Cloudinary HTTPS URLs
    if (
      resumeUrl.protocol !== "https:" ||
      resumeUrl.hostname !== "res.cloudinary.com"
    ) {
      return res.status(403).json({
        success: false,
        message: "Only Cloudinary resume URLs are allowed.",
      });
    }

    // Authorization check: URL must belong to the caller's resume, a recruiter-visible approved resume,
    // an admin-accessible resume, or a published campus resource.
    const normalizedUrl = resumeUrl.toString();
    const role = String(req.user?.role || "").toLowerCase();
    const matchedResume = await Resume.findOne({ fileUrl: normalizedUrl }).select("user isVisible approvalStatus").lean();

    let authorized = false;
    if (matchedResume) {
      const isOwner = String(matchedResume.user) === String(req.user._id);
      if (isOwner || role === "admin") {
        authorized = true;
      } else if (role === "recruiter" && matchedResume.isVisible && matchedResume.approvalStatus === "Approved") {
        authorized = true;
      }
    } else {
      const matchedResource = await Resource.findOne({ fileUrl: normalizedUrl, isPublished: true }).select("_id").lean();
      if (matchedResource || role === "admin") {
        authorized = Boolean(matchedResource);
      }
    }

    if (!authorized) {
      return res.status(403).json({
        success: false,
        message: "You are not authorized to preview this document.",
      });
    }

    const response = await fetch(normalizedUrl, {
      method: "GET",
      redirect: "follow",
    });

    if (!response.ok) {
      return res.status(502).json({
        success: false,
        message: "Unable to fetch resume PDF from Cloudinary.",
      });
    }

    const pdfBuffer = Buffer.from(await response.arrayBuffer());

    if (!pdfBuffer.length) {
      return res.status(502).json({
        success: false,
        message: "Resume PDF is empty.",
      });
    }

    res.status(200);
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", 'inline; filename="resume.pdf"');
    res.setHeader("Content-Length", pdfBuffer.length);
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Cache-Control", "private, max-age=300");

    res.end(pdfBuffer);
  } catch (error) {
    console.error("Resume Preview Error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Server error while preparing resume preview.",
    });
  }
});

module.exports = router;