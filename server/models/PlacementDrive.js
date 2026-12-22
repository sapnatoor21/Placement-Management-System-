const mongoose = require("mongoose");

const placementDriveSchema = new mongoose.Schema(
  {
    companyName: {
      type: String,
      required: true,
      trim: true,
    },

    industry: {
      type: String,
      default: "",
      trim: true,
    },

    jobRole: {
      type: String,
      required: true,
      trim: true,
    },

    description: {
      type: String,
      default: "",
    },

    package: {
      type: String,
      default: "",
    },

    ctc: {
      type: Number,
      default: null,
      min: 0,
    },

    location: {
      type: String,
      default: "",
    },

    jobType: {
      type: String,
      default: "Full-time",
      trim: true,
    },
    opportunityType: {
      type: String,
      default: "",
      trim: true,
    },

    eligibility: {
      type: String,
      default: "",
    },

    eligibleCourses: {
      type: [String],
      default: [],
    },
    eligibleDepartments: {
      type: [String],
      default: [],
    },
    graduationYear: {
      type: Number,
      default: null,
    },
    academicYear: {
      type: String,
      default: "",
      trim: true,
    },
    skills: { type: [String], default: [] },
    driveDate: { type: Date, default: null },

    minCGPA: {
      type: Number,
      default: 0,
      min: 0,
      max: 10,
    },
    maxBacklogs: { type: Number, default: 0, min: 0 },

    applicationDeadline: {
      type: Date,
      default: null,
    },

    status: {
      type: String,
      enum: ["Draft", "Open", "Closed"],
      default: "Open",
    },

    approvalStatus: {
      type: String,
      enum: ["Pending", "Approved", "Rejected"],
      default: "Approved",
    },
    rejectionReason: { type: String, default: "", trim: true },
    responsibilities: { type: String, default: "" },
    qualification: { type: String, default: "", trim: true },
    eligibleSemesters: { type: [String], default: [] },
    requiredExperience: { type: String, default: "Fresher", trim: true },
    stipend: { type: String, default: "", trim: true },
    workMode: { type: String, default: "On-site", trim: true },
    vacancies: { type: Number, default: 1, min: 1 },
    selectionProcess: { type: [String], default: [] },
    requiredDocuments: { type: [String], default: [] },
    isDemoData: { type: Boolean, default: false },

    isActive: {
      type: Boolean,
      default: true,
    },

    recruiter: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
      index: true,
    },

    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

module.exports =
  mongoose.models.PlacementDrive ||
  mongoose.model("PlacementDrive", placementDriveSchema);
