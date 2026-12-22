const express = require("express");
const protect = require("../middleware/authMiddleware");
const allowRoles = require("../middleware/roleMiddleware");
const {
  getAdminDashboard,
  getStudents,
  updateStudentByAdmin,
  getRecruiters,
  createRecruiter,
  resendRecruiterInvite,
  deletePendingRecruiterInvite,
  updateRecruiterByAdmin,
  updateUserStatus,
  getDrives,
  createDrive,
  updateDrive,
  updateDriveApproval,
  deleteDrive,
  getApplications,
  updateApplicationStatus,
  getStats,
  getAdminProfile,
  updateAdminProfile,
  getPlacementRecords,
} = require("../controllers/adminController");

const Enquiry = require("../models/Enquiry");
const EmailLog = require("../models/EmailLog");
const mongoose = require("mongoose");
const {
  verifyEmailConnection,
  sendEnquiryReplyEmail,
  sendTestEmail,
} = require("../utils/emailService");

const router = express.Router();
const adminOnly = [protect, allowRoles("admin")];

router.get("/email/logs", ...adminOnly, async (req, res) => {
  try {
    const filter = {};
    if (req.query.category) filter.category = String(req.query.category).trim();
    if (req.query.status && ["sent", "failed"].includes(req.query.status)) filter.status = req.query.status;
    const limit = Math.max(1, Math.min(200, Number(req.query.limit) || 100));
    const logs = await EmailLog.find(filter).sort({ createdAt: -1 }).limit(limit).lean();
    return res.json({ success: true, count: logs.length, logs });
  } catch (error) {
    return res.status(500).json({ success: false, message: "Unable to load email delivery logs." });
  }
});

router.post("/email/test", ...adminOnly, async (req, res) => {
  try {
    const targetEmail = String(req.body?.to || req.user?.email || "").trim().toLowerCase();
    if (!targetEmail || !/^\S+@\S+\.\S+$/.test(targetEmail)) {
      return res.status(400).json({ success: false, message: "Provide a valid recipient email address." });
    }
    const delivery = await sendTestEmail(targetEmail, {
      senderId: req.user._id,
      senderRole: "admin",
      senderName: req.user.name || "Placement Cell Admin",
      recipientId: targetEmail === String(req.user.email || "").toLowerCase() ? req.user._id : null,
      recipientName: targetEmail === String(req.user.email || "").toLowerCase() ? (req.user.name || "") : "",
    });
    return res.json({
      success: true,
      message: `Test email accepted by ${delivery.provider} (${targetEmail}).`,
      delivery,
    });
  } catch (error) {
    return res.status(error.statusCode || error.status || 502).json({
      success: false,
      errorCode: error.code || undefined,
      isDomainRestriction: Boolean(error.isDomainRestriction),
      sandboxMode: Boolean(error.sandboxMode),
      emailMode: error.emailMode || undefined,
      message: error.message || "Test email delivery failed.",
    });
  }
});

router.get("/email-status", ...adminOnly, async (_req, res) => {
  try {
    const status = await verifyEmailConnection();
    return res.json({ success: true, ...status });
  } catch (error) {
    return res.json({ success: true, configured: false, verified: false, message: error.message });
  }
});

router.get("/integrations/health", ...adminOnly, async (req, res) => {
  try {
    const { getFullIntegrationHealth } = require("../utils/integrationHealthService");
    const checkEmail = String(req.query.checkEmail || "").toLowerCase() === "true";
    const checkCloudinary = String(req.query.checkCloudinary || "").toLowerCase() === "true";
    const health = await getFullIntegrationHealth({ checkEmail, checkCloudinary });
    return res.json({ success: true, ...health });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message || "Unable to load integration health." });
  }
});

router.post("/integrations/probe", ...adminOnly, async (req, res) => {
  try {
    const { probeProvider } = require("../utils/integrationHealthService");
    const providerId = String(req.body?.provider || "").trim().toLowerCase();
    const confirmedPaid = Boolean(req.body?.confirmedPaid);
    if (!providerId) {
      return res.status(400).json({ success: false, message: "Specify a provider to test (openrouter, groq, gemini, openai)." });
    }
    const result = await probeProvider(providerId, { confirmedPaid });
    return res.json({ success: true, result });
  } catch (error) {
    return res.status(error.statusCode || error.status || 400).json({
      success: false,
      message: error.message || "Provider probe failed.",
    });
  }
});

router.post("/integrations/test/cloudinary", ...adminOnly, async (req, res) => {
  try {
    const { runCloudinaryPdfIntegrationTest } = require("../utils/integrationHealthService");
    const result = await runCloudinaryPdfIntegrationTest(req.user?._id || null);
    return res.json({ success: true, result });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message || "Cloudinary PDF test failed.",
    });
  }
});

router.post("/integrations/test/livekit", ...adminOnly, async (req, res) => {
  try {
    const { runLiveKitIntegrationTest } = require("../utils/integrationHealthService");
    const result = await runLiveKitIntegrationTest(req.user || null);
    return res.json({ success: true, result });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message || "LiveKit test failed.",
    });
  }
});

router.post("/integrations/test/bytelabs", ...adminOnly, async (_req, res) => {
  try {
    const { checkByteLabsIntegrationStatus } = require("../utils/integrationHealthService");
    const result = checkByteLabsIntegrationStatus();
    return res.json({ success: true, result });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message || "ByteLabs status check failed.",
    });
  }
});

router.post("/integrations/test/onlinecompiler", ...adminOnly, async (_req, res) => {
  try {
    const { runOnlineCompilerIntegrationTest } = require("../utils/integrationHealthService");
    const result = await runOnlineCompilerIntegrationTest();
    return res.json({ success: true, result });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message || "OnlineCompiler integration test failed.",
    });
  }
});

router.get("/site-settings", ...adminOnly, async (_req, res) => {
  try {
    const SiteSettings = require("../models/SiteSettings");
    const { normalizeSiteSettingsLocation } = require("../utils/kmvLocation");
    const settings = await SiteSettings.findOneAndUpdate({ key: "public" }, { $setOnInsert: { key: "public" } }, { new: true, upsert: true, setDefaultsOnInsert: true });
    return res.json({ success: true, settings: normalizeSiteSettingsLocation(settings) });
  } catch (error) { return res.status(500).json({ success: false, message: "Unable to load website settings." }); }
});
router.patch("/site-settings", ...adminOnly, async (req, res) => {
  try {
    const SiteSettings = require("../models/SiteSettings");
    const allowed = ["institutionName", "address", "phonePrimary", "phoneSecondary", "email", "latitude", "longitude", "officialWebsite", "placementGallery"];
    const update = Object.fromEntries(Object.entries(req.body || {}).filter(([key]) => allowed.includes(key)));
    if (update.email && !/^\S+@\S+\.\S+$/.test(String(update.email))) return res.status(400).json({ success: false, message: "Enter a valid placement contact email." });
    if (update.officialWebsite && !/^https:\/\//i.test(String(update.officialWebsite))) return res.status(400).json({ success: false, message: "Official website must use HTTPS." });
    if (update.placementGallery && !/^https:\/\//i.test(String(update.placementGallery))) return res.status(400).json({ success: false, message: "Gallery URL must use HTTPS." });
    const settings = await SiteSettings.findOneAndUpdate({ key: "public" }, { $set: { ...update, updatedBy: req.user._id } }, { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true });
    return res.json({ success: true, settings, message: "Public website contact details updated." });
  } catch (error) { return res.status(400).json({ success: false, message: error.message || "Unable to update website settings." }); }
});

router.get("/dashboard", ...adminOnly, getAdminDashboard);
router.get("/profile", ...adminOnly, getAdminProfile);
router.put("/profile", ...adminOnly, updateAdminProfile);
router.get("/students", ...adminOnly, getStudents);
router.patch("/students/:userId", ...adminOnly, updateStudentByAdmin);
router.get("/recruiters", ...adminOnly, getRecruiters);
router.post("/recruiters", ...adminOnly, createRecruiter);
router.post("/recruiters/:userId/resend-invite", ...adminOnly, resendRecruiterInvite);
router.patch("/recruiters/:userId", ...adminOnly, updateRecruiterByAdmin);
router.delete("/recruiters/:userId", ...adminOnly, deletePendingRecruiterInvite);
router.patch("/users/:userId/status", ...adminOnly, updateUserStatus);
router.get("/drives", ...adminOnly, getDrives);
router.post("/drives", ...adminOnly, createDrive);
router.put("/drives/:driveId", ...adminOnly, updateDrive);
router.patch("/drives/:driveId/approval", ...adminOnly, updateDriveApproval);
router.delete("/drives/:driveId", ...adminOnly, deleteDrive);
router.get("/applications", ...adminOnly, getApplications);
router.patch("/applications/:applicationId/status", ...adminOnly, updateApplicationStatus);
router.get("/placements", ...adminOnly, getPlacementRecords);
router.get("/stats", ...adminOnly, getStats);

// Enquiries are visible to administrators.
router.get("/enquiries", ...adminOnly, async (_req, res) => {
  try {
    const enquiries = await Enquiry.find({}).sort({ createdAt: -1 }).lean();
    return res.json({ success: true, enquiries });
  } catch (error) {
    console.error("ADMIN ENQUIRIES ERROR:", error.message);
    return res.status(500).json({ success: false, message: "Unable to load enquiries." });
  }
});

router.post("/enquiries", ...adminOnly, async (req, res) => {
  try {
    const name = String(req.body.name || "").trim();
    const email = String(req.body.email || "").trim().toLowerCase();
    const phone = String(req.body.phone || "").trim();
    const subject = String(req.body.subject || "General Enquiry").trim();
    const message = String(req.body.message || "").trim();
    const allowedStatuses = ["New", "In Progress", "Replied", "Resolved"];
    const status = allowedStatuses.includes(req.body.status) ? req.body.status : "New";
    const adminNotes = String(req.body.adminNotes || "").slice(0, 3000);

    if (!name || !email || !/^\S+@\S+\.\S+$/.test(email) || !subject || message.length < 10) {
      return res.status(400).json({
        success: false,
        message: "Please provide a valid name, email, subject and a message of at least 10 characters.",
      });
    }

    const enquiry = await Enquiry.create({
      name,
      email,
      phone,
      subject,
      message,
      status,
      adminNotes,
      handledBy: req.user._id,
    });
    return res.status(201).json({ success: true, enquiry });
  } catch (error) {
    console.error("CREATE ADMIN ENQUIRY ERROR:", error.message);
    return res.status(500).json({ success: false, message: "Unable to create enquiry." });
  }
});

router.patch("/enquiries/:enquiryId", ...adminOnly, async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.enquiryId)) return res.status(400).json({ success: false, message: "Invalid enquiry ID." });
    const allowedStatuses = ["New", "In Progress", "Replied", "Resolved"];
    const update = { handledBy: req.user._id };
    if (req.body.status !== undefined) {
      if (!allowedStatuses.includes(req.body.status)) return res.status(400).json({ success: false, message: "Invalid enquiry status." });
      update.status = req.body.status;
      if (req.body.status === "Replied") update.repliedAt = new Date();
    }
    if (req.body.adminNotes !== undefined) update.adminNotes = String(req.body.adminNotes).slice(0, 3000);
    const enquiry = await Enquiry.findByIdAndUpdate(req.params.enquiryId, { $set: update }, { new: true, runValidators: true });
    if (!enquiry) return res.status(404).json({ success: false, message: "Enquiry not found." });
    return res.json({ success: true, enquiry });
  } catch (error) {
    console.error("UPDATE ENQUIRY ERROR:", error.message);
    return res.status(500).json({ success: false, message: "Unable to update enquiry." });
  }
});

router.post("/enquiries/:enquiryId/reply", ...adminOnly, async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.enquiryId)) return res.status(400).json({ success: false, message: "Invalid enquiry ID." });
    const subject = String(req.body.subject || "").trim();
    const body = String(req.body.body || "").trim();
    if (!subject || subject.length > 180 || body.length < 2 || body.length > 8000) return res.status(400).json({ success: false, message: "Enter a subject and a reply between 2 and 8,000 characters." });
    const enquiry = await Enquiry.findById(req.params.enquiryId);
    if (!enquiry) return res.status(404).json({ success: false, message: "Enquiry not found." });
    try {
      const delivery = await sendEnquiryReplyEmail({
        to: enquiry.email,
        recipientName: enquiry.name || "User",
        senderName: req.user.name || "Placement Cell",
        subject,
        body,
        replyTo: req.user.email || undefined,
        meta: { senderId: req.user._id },
      });
      enquiry.emailHistory.push({ senderId: req.user._id, senderName: req.user.name || '', senderRole: req.user.role, to: enquiry.email, subject, body, status: 'sent', provider: delivery.provider, messageId: delivery.messageId || '', sentAt: new Date() });
      enquiry.status = 'Replied'; enquiry.repliedAt = new Date(); enquiry.handledBy = req.user._id;
      await enquiry.save();
      return res.json({ success: true, message: 'Reply accepted by the configured email provider.', enquiry });
    } catch (mailError) {
      enquiry.emailHistory.push({ senderId: req.user._id, senderName: req.user.name || '', senderRole: req.user.role, to: enquiry.email, subject, body, status: 'failed', errorMessage: String(mailError.message || 'Email failed').slice(0, 500), sentAt: new Date() });
      await enquiry.save();
      return res.status(502).json({ success: false, message: `Reply was not sent: ${mailError.message}`, enquiry });
    }
  } catch (error) { console.error('ENQUIRY REPLY ERROR:', error.message); return res.status(500).json({ success: false, message: 'Unable to send enquiry reply.' }); }
});

router.delete("/enquiries/:enquiryId", ...adminOnly, async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.enquiryId)) return res.status(400).json({ success: false, message: "Invalid enquiry ID." });
    const enquiry = await Enquiry.findByIdAndDelete(req.params.enquiryId);
    if (!enquiry) return res.status(404).json({ success: false, message: "Enquiry not found." });
    return res.json({ success: true, message: "Enquiry deleted." });
  } catch (error) {
    console.error("DELETE ENQUIRY ERROR:", error.message);
    return res.status(500).json({ success: false, message: "Unable to delete enquiry." });
  }
});


module.exports = router;
