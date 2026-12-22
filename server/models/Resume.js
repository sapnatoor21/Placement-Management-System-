const mongoose = require("mongoose");

const resumeSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    title: {
      type: String,
      default: "My Resume",
      trim: true,
    },
    originalName: {
      type: String,
      required: true,
      trim: true,
    },
    fileUrl: {
      type: String,
      default: "",
    },
    publicId: {
      type: String,
      default: "",
    },
    storageType: {
      type: String,
      enum: ["cloudinary", "local"],
      default: "local",
    },
    localFilePath: {
      type: String,
      default: "",
    },
    fileType: {
      type: String,
      enum: ["pdf", "doc", "docx"],
      required: true,
    },
    version: {
      type: Number,
      default: 1,
      min: 1,
    },
    isDefault: {
      type: Boolean,
      default: false,
    },
    isVisible: {
      type: Boolean,
      default: true,
    },
    approvalStatus: {
      type: String,
      enum: ["Pending", "Approved", "Rejected"],
      default: "Pending",
    },
    adminComment: {
      type: String,
      default: "",
      trim: true,
    },
    atsScore: {
      type: Number,
      default: 0,
      min: 0,
      max: 100,
    },
    aiFeedback: {
      type: String,
      default: "",
    },
    analysisType: {
      type: String,
      enum: ["rule-based", "ai", "not-analysed"],
      default: "not-analysed",
    },
    aiAnalysis: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },
    structuredData: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },
    referenceResumeData: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },
    grammarIssues: {
      type: [String],
      default: [],
    },
    extractedSkills: {
      type: [String],
      default: [],
    },
    pageCount: {
      type: Number,
      default: 1,
      min: 1,
    },
    deterministicAnalysis: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },
    parsedData: {
      text: { type: String, default: "" },
      name: { type: String, default: "" },
      email: { type: String, default: "" },
      phone: { type: String, default: "" },
      education: { type: String, default: "" },
      experience: { type: String, default: "" },
    },
  },
  {
    timestamps: true,
  }
);

resumeSchema.index({ user: 1, createdAt: -1 });
resumeSchema.index({ user: 1, isDefault: 1 });
resumeSchema.index({ isVisible: 1, approvalStatus: 1 });

const Resume = mongoose.model("Resume", resumeSchema);
module.exports = Resume;