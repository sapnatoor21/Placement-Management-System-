const mongoose = require("mongoose");

const skillAssessmentSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 200 },
    description: { type: String, default: "", trim: true, maxlength: 3000 },
    assessmentKind: {
      type: String,
      enum: ["company", "platform_standard"],
      default: "company",
      index: true,
    },
    targetSkill: { type: String, required: true, trim: true, maxlength: 100, index: true },
    category: { type: String, default: "Programming", trim: true, maxlength: 80 },
    jobRole: { type: String, default: "", trim: true, maxlength: 150 },
    difficulty: {
      type: String,
      enum: ["Beginner", "Intermediate", "Advanced"],
      default: "Intermediate",
    },
    durationMinutes: { type: Number, default: 30, min: 5, max: 300 },
    questionCount: { type: Number, default: 5, min: 1, max: 200 },
    maxMarks: { type: Number, default: 25, min: 1 },
    passingMarks: { type: Number, default: 15, min: 0 },
    passingPercentage: { type: Number, default: 60, min: 1, max: 100 },
    deadline: { type: Date, default: null },
    allowedAttempts: { type: Number, default: 1, min: 1, max: 20 },
    negativeMarkingEnabled: { type: Boolean, default: false },
    negativeMarksPerWrong: { type: Number, default: 0, min: 0, max: 50 },
    randomizeQuestions: { type: Boolean, default: false },
    instructions: { type: String, default: "", maxlength: 4000 },
    availability: {
      type: String,
      enum: ["all_students", "selected_students", "drive_applicants"],
      default: "all_students",
    },
    selectedStudentIds: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
    driveId: { type: mongoose.Schema.Types.ObjectId, ref: "PlacementDrive", default: null },
    companyName: { type: String, default: "", trim: true, maxlength: 150 },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    createdByRole: { type: String, enum: ["recruiter", "admin"], default: "recruiter" },
    questionIds: [{ type: mongoose.Schema.Types.ObjectId, ref: "SkillQuestion" }],
    isPublished: { type: Boolean, default: true },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

module.exports =
  mongoose.models.SkillAssessment ||
  mongoose.model("SkillAssessment", skillAssessmentSchema);
