const mongoose = require("mongoose");

const attemptAnswerSchema = new mongoose.Schema(
  {
    questionId: { type: mongoose.Schema.Types.ObjectId, ref: "SkillQuestion", required: true },
    questionType: { type: String, default: "" },
    selectedOption: { type: String, default: "" },
    selectedOptions: { type: [String], default: [] },
    textAnswer: { type: String, default: "", maxlength: 15000 },
    codeAnswer: { type: String, default: "", maxlength: 30000 },
    languageId: { type: Number, default: null },
    sqlAnswer: { type: String, default: "", maxlength: 10000 },
    projectUrl: { type: String, default: "", maxlength: 1000 },
    fileUrl: { type: String, default: "", maxlength: 1000 },
    markedForReview: { type: Boolean, default: false },
    savedAt: { type: Date, default: null },
    autoMarks: { type: Number, default: 0 },
    manualMarks: { type: Number, default: null },
    maxMarks: { type: Number, default: 0 },
    isCorrect: { type: Boolean, default: null },
    needsManualEvaluation: { type: Boolean, default: false },
    evaluationMethod: {
      type: String,
      enum: ["auto", "ai", "manual", "unanswered", "failed", "pending"],
      default: "pending",
    },
    evaluationError: { type: String, default: "", maxlength: 1000 },
    testResults: { type: [mongoose.Schema.Types.Mixed], default: [] },
    sqlExecutionPreview: { type: mongoose.Schema.Types.Mixed, default: null },
    evaluatorFeedback: { type: String, default: "", maxlength: 2000 },
  },
  { _id: false }
);

const overrideHistorySchema = new mongoose.Schema(
  {
    overriddenBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    reason: { type: String, default: "", maxlength: 1000 },
    previousScore: { type: Number, default: 0 },
    newScore: { type: Number, default: 0 },
    previousPassed: { type: Boolean, default: false },
    newPassed: { type: Boolean, default: false },
    overriddenAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const skillAssessmentAttemptSchema = new mongoose.Schema(
  {
    assessmentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "SkillAssessment",
      required: true,
      index: true,
    },
    studentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    attemptNumber: { type: Number, default: 1, min: 1 },
    status: {
      type: String,
      enum: ["in_progress", "processing", "pending_manual_review", "evaluation_failed", "evaluated"],
      default: "in_progress",
      index: true,
    },
    startedAt: { type: Date, default: Date.now },
    expiresAt: { type: Date, required: true },
    submittedAt: { type: Date, default: null },
    autoSubmitted: { type: Boolean, default: false },
    timeTakenSeconds: { type: Number, default: 0 },
    questionOrder: [{ type: mongoose.Schema.Types.ObjectId, ref: "SkillQuestion" }],
    answers: { type: [attemptAnswerSchema], default: [] },
    autoScore: { type: Number, default: 0 },
    manualScore: { type: Number, default: 0 },
    totalScore: { type: Number, default: 0 },
    maxMarks: { type: Number, default: 0 },
    percentage: { type: Number, default: 0 },
    passed: { type: Boolean, default: false },
    needsManualEvaluation: { type: Boolean, default: false },
    certificateId: { type: String, default: null, index: true },
    issuedAt: { type: Date, default: null },
    aiEvaluationError: { type: String, default: "", maxlength: 1000 },
    overrideHistory: { type: [overrideHistorySchema], default: [] },
    evaluatedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    evaluatedAt: { type: Date, default: null },
    strengths: { type: [String], default: [] },
    weaknesses: { type: [String], default: [] },
    overallFeedback: { type: String, default: "", maxlength: 2000 },
  },
  { timestamps: true }
);

skillAssessmentAttemptSchema.index({ assessmentId: 1, studentId: 1, attemptNumber: 1 }, { unique: true });

module.exports =
  mongoose.models.SkillAssessmentAttempt ||
  mongoose.model("SkillAssessmentAttempt", skillAssessmentAttemptSchema);
