const mongoose = require("mongoose");
const express = require("express");
const router = express.Router();

const PlacementDrive = require("../models/PlacementDrive");
const protect = require("../middleware/authMiddleware");
const allowRoles = require("../middleware/roleMiddleware");
const adminOnly = [protect, allowRoles("admin")];

const ALLOWED_DRIVE_UPDATE_FIELDS = [
  "companyName",
  "industry",
  "jobRole",
  "description",
  "package",
  "ctc",
  "location",
  "jobType",
  "opportunityType",
  "eligibility",
  "eligibleCourses",
  "eligibleDepartments",
  "eligibleSemesters",
  "graduationYear",
  "academicYear",
  "skills",
  "driveDate",
  "minCGPA",
  "maxBacklogs",
  "applicationDeadline",
  "status",
  "responsibilities",
  "qualification",
  "requiredExperience",
  "stipend",
  "workMode",
  "vacancies",
  "selectionProcess",
  "requiredDocuments",
  "isActive",
];

// =====================================================
// GET ALL ACTIVE PLACEMENT DRIVES
// GET /api/placement-drives
// =====================================================

router.get("/", async (req, res) => {
  try {
    const query = { isActive: true, approvalStatus: { $nin: ["Rejected", "Pending"] } };
    const drives = await PlacementDrive.find(query).sort({ createdAt: -1 }).lean();

    res.status(200).json({
      success: true,
      count: drives.length,
      total: drives.length,
      drives,
    });
  } catch (error) {
    console.error("Get Placement Drives Error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to fetch placement drives",
    });
  }
});

// =====================================================
// GET SINGLE PLACEMENT DRIVE
// GET /api/placement-drives/:id
// =====================================================

router.get("/:id", async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: "Invalid placement drive ID." });
    }
    const drive = await PlacementDrive.findById(req.params.id).lean();

    if (!drive) {
      return res.status(404).json({
        success: false,
        message: "Placement drive not found",
      });
    }

    res.status(200).json({
      success: true,
      drive,
    });
  } catch (error) {
    console.error("Get Placement Drive Error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to fetch placement drive",
    });
  }
});

// =====================================================
// CREATE PLACEMENT DRIVE
// POST /api/placement-drives
// =====================================================

router.post("/", ...adminOnly, async (req, res) => {
  try {
    const {
      companyName,
      industry = "",
      jobRole,
      description = "",
      location = "",
      jobType = "Full-time",
      opportunityType = "",
      package: salaryPackage = "",
      ctc = null,
      stipend = "",
      workMode = "On-site",
      vacancies = 1,
      qualification = "",
      eligibility = "",
      eligibleCourses,
      eligibleDepartments,
      graduationYear,
      academicYear = "",
      minCGPA,
      maxBacklogs,
      skills,
      selectionProcess,
      requiredDocuments,
      applicationDeadline = null,
      driveDate = null,
      status = "Open",
    } = req.body || {};

    if (!String(companyName || "").trim() || !String(jobRole || "").trim()) {
      return res.status(400).json({
        success: false,
        message: "Company name and job role are required",
      });
    }

    const drive = await PlacementDrive.create({
      companyName: String(companyName).trim(),
      industry: String(industry).trim(),
      jobRole: String(jobRole).trim(),
      description: String(description).trim(),
      location: String(location).trim(),
      jobType: String(jobType || "Full-time").trim(),
      opportunityType: String(opportunityType || jobType || "Full-time").trim(),
      package: String(salaryPackage).trim(),
      ctc: ctc !== null && ctc !== "" && Number.isFinite(Number(ctc)) ? Number(ctc) : null,
      stipend: String(stipend).trim(),
      workMode: String(workMode || "On-site").trim(),
      vacancies: Math.max(1, Number(vacancies) || 1),
      qualification: String(qualification).trim(),
      eligibility: String(eligibility).trim(),
      eligibleCourses: Array.isArray(eligibleCourses) ? eligibleCourses : [],
      eligibleDepartments: Array.isArray(eligibleDepartments) ? eligibleDepartments : [],
      graduationYear: graduationYear ? Number(graduationYear) : null,
      academicYear: String(academicYear || "").trim(),
      minCGPA: Number(minCGPA || 0),
      maxBacklogs: Number(maxBacklogs ?? 0),
      skills: Array.isArray(skills) ? skills : String(skills || "").split(",").map((s) => s.trim()).filter(Boolean),
      selectionProcess: Array.isArray(selectionProcess) ? selectionProcess : [],
      requiredDocuments: Array.isArray(requiredDocuments) ? requiredDocuments : [],
      applicationDeadline: applicationDeadline || null,
      driveDate: driveDate || null,
      status: ["Draft", "Open", "Closed"].includes(status) ? status : "Open",
      approvalStatus: "Approved",
      createdBy: req.user._id,
    });

    res.status(201).json({
      success: true,
      message: "Placement drive created successfully",
      drive,
    });
  } catch (error) {
    console.error("Create Placement Drive Error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to create placement drive",
      error: error.message,
    });
  }
});

// =====================================================
// UPDATE PLACEMENT DRIVE
// PUT /api/placement-drives/:id
// =====================================================

router.put("/:id", ...adminOnly, async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: "Invalid placement drive ID." });
    }
    const safeUpdate = Object.fromEntries(
      Object.entries(req.body || {}).filter(([k]) => ALLOWED_DRIVE_UPDATE_FIELDS.includes(k))
    );
    const drive = await PlacementDrive.findByIdAndUpdate(
      req.params.id,
      { $set: safeUpdate },
      { new: true, runValidators: true }
    );

    if (!drive) {
      return res.status(404).json({
        success: false,
        message: "Placement drive not found",
      });
    }

    res.status(200).json({
      success: true,
      message: "Placement drive updated successfully",
      drive,
    });
  } catch (error) {
    console.error("Update Placement Drive Error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to update placement drive",
    });
  }
});

// =====================================================
// DELETE / DEACTIVATE PLACEMENT DRIVE
// DELETE /api/placement-drives/:id
// =====================================================

router.delete("/:id", ...adminOnly, async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: "Invalid placement drive ID." });
    }
    const drive = await PlacementDrive.findByIdAndUpdate(
      req.params.id,
      { isActive: false, status: "Closed" },
      { new: true }
    );

    if (!drive) {
      return res.status(404).json({
        success: false,
        message: "Placement drive not found",
      });
    }

    res.status(200).json({
      success: true,
      message: "Placement drive closed successfully",
      drive,
    });
  } catch (error) {
    console.error("Delete Placement Drive Error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to close placement drive",
    });
  }
});

module.exports = router;