const mongoose = require("mongoose");

const VERIFICATION_STATUSES = [
  "Self-Declared",
  "Evidence Submitted",
  "Assessment Pending",
  "Assessment Completed",
  "Verified",
  "Needs Improvement",
  "Expired",
];

const PROFICIENCY_LEVELS = ["Beginner", "Intermediate", "Advanced", "Expert"];

const studentSkillSchema = new mongoose.Schema(
  {
    studentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    skillName: { type: String, required: true, trim: true, maxlength: 100 },
    category: { type: String, default: "Other", trim: true, maxlength: 80 },
    proficiencyLevel: {
      type: String,
      enum: PROFICIENCY_LEVELS,
      default: "Beginner",
    },
    description: { type: String, default: "", trim: true, maxlength: 2000 },
    relatedProject: { type: String, default: "", trim: true, maxlength: 200 },
    githubUrl: { type: String, default: "", trim: true, maxlength: 500 },
    demoUrl: { type: String, default: "", trim: true, maxlength: 500 },
    documentUrl: { type: String, default: "", trim: true, maxlength: 500 },
    documentName: { type: String, default: "", trim: true, maxlength: 200 },
    verificationStatus: {
      type: String,
      enum: VERIFICATION_STATUSES,
      default: "Self-Declared",
      index: true,
    },
    verificationSource: {
      type: String,
      enum: ["none", "platform_assessment", "company_assessment", "practical_verification"],
      default: "none",
    },
    assessmentId: { type: mongoose.Schema.Types.ObjectId, ref: "SkillAssessment", default: null },
    assessmentTitle: { type: String, default: "", trim: true, maxlength: 200 },
    companyName: { type: String, default: "", trim: true, maxlength: 150 },
    score: { type: Number, default: null },
    maxMarks: { type: Number, default: null },
    percentage: { type: Number, default: null },
    certificateId: { type: String, default: null },
    verifiedAt: { type: Date, default: null },
    expiresAt: { type: Date, default: null },
    lastFeedback: { type: String, default: "", trim: true, maxlength: 1000 },
    lastReviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    assessmentHistory: {
      type: [
        {
          attemptId: { type: String, default: "" },
          assessmentId: { type: String, default: "" },
          assessmentTitle: { type: String, default: "" },
          source: { type: String, default: "" },
          companyName: { type: String, default: "" },
          score: { type: Number, default: 0 },
          maxMarks: { type: Number, default: 0 },
          percentage: { type: Number, default: 0 },
          passed: { type: Boolean, default: false },
          status: { type: String, default: "" },
          certificateId: { type: String, default: null },
          date: { type: Date, default: Date.now },
        },
      ],
      default: [],
    },
  },
  { timestamps: true }
);

studentSkillSchema.index({ studentId: 1, skillName: 1 }, { unique: true });

module.exports =
  mongoose.models.StudentSkill ||
  mongoose.model("StudentSkill", studentSkillSchema);

module.exports.VERIFICATION_STATUSES = VERIFICATION_STATUSES;
module.exports.PROFICIENCY_LEVELS = PROFICIENCY_LEVELS;
