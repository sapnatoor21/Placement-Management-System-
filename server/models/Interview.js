const mongoose = require("mongoose");

const roundCriterionSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 100 },
    maxScore: { type: Number, default: 10, min: 1, max: 100 },
    description: { type: String, default: "", maxlength: 300 },
  },
  { _id: false }
);

const interviewRoundSchema = new mongoose.Schema(
  {
    roundNumber: { type: Number, required: true, min: 1 },
    roundName: { type: String, required: true, trim: true, maxlength: 140 },
    interviewTypeName: { type: String, required: true, trim: true, maxlength: 120 },
    format: {
      type: String,
      enum: ["video", "coding_video", "whiteboard_video", "panel", "group_discussion"],
      default: "video",
    },
    interviewerName: { type: String, default: "", trim: true, maxlength: 120 },
    interviewerEmail: { type: String, default: "", trim: true, maxlength: 150 },
    interviewerId: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    scheduledAt: { type: Date, required: true },
    timezone: { type: String, default: "Asia/Kolkata", maxlength: 60 },
    durationMinutes: { type: Number, default: 30, min: 10, max: 240 },
    instructions: { type: String, default: "", maxlength: 3000 },
    evaluationCriteria: { type: [roundCriterionSchema], default: [] },
    status: {
      type: String,
      enum: ["scheduled", "in_progress", "completed", "cancelled", "reschedule_requested"],
      default: "scheduled",
    },
    roomName: { type: String, required: true },
    startedAt: { type: Date, default: null },
    endedAt: { type: Date, default: null },
    endedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    summaryDecision: {
      type: String,
      enum: ["pending", "Shortlisted", "Next Round", "On Hold", "Rejected", "Selected"],
      default: "pending",
    },
  },
  { _id: false }
);

const rescheduleRequestSchema = new mongoose.Schema(
  {
    roundNumber: { type: Number, default: 1 },
    requestedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    proposedAt: { type: Date, required: true },
    reason: { type: String, required: true, maxlength: 1000 },
    status: { type: String, enum: ["pending", "approved", "rejected"], default: "pending" },
    reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    reviewedAt: { type: Date, default: null },
    responseNote: { type: String, default: "", maxlength: 1000 },
  },
  { timestamps: true }
);

const interviewSchema = new mongoose.Schema(
  {
    driveId: { type: mongoose.Schema.Types.ObjectId, ref: "PlacementDrive", default: null, index: true },
    applicationId: { type: mongoose.Schema.Types.ObjectId, ref: "Application", default: null, index: true },
    studentId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    recruiterId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    companyName: { type: String, default: "", trim: true, maxlength: 150 },
    jobRole: { type: String, default: "", trim: true, maxlength: 150 },
    title: { type: String, required: true, trim: true, maxlength: 200 },
    description: { type: String, default: "", maxlength: 2000 },
    rounds: { type: [interviewRoundSchema], default: [] },
    currentRoundIndex: { type: Number, default: 0, min: 0 },
    status: {
      type: String,
      enum: ["scheduled", "in_progress", "completed", "cancelled", "reschedule_requested"],
      default: "scheduled",
      index: true,
    },
    invitationStatus: {
      type: String,
      enum: ["pending", "accepted", "reschedule_requested", "declined"],
      default: "pending",
    },
    invitationAcceptedAt: { type: Date, default: null },
    rescheduleRequests: { type: [rescheduleRequestSchema], default: [] },
    recordingConsent: {
      required: { type: Boolean, default: true },
      studentConsented: { type: Boolean, default: false },
      recruiterConsented: { type: Boolean, default: false },
      enabled: { type: Boolean, default: false },
      status: { type: String, default: "disabled" },
    },
    sharedCode: {
      language: { type: String, default: "javascript" },
      languageId: { type: Number, default: 63 },
      code: { type: String, default: "// Collaborative interview workspace\n" },
      prompt: { type: String, default: "" },
      updatedAt: { type: Date, default: Date.now },
    },
    whiteboardElements: { type: [mongoose.Schema.Types.Mixed], default: [] },
    finalDecision: {
      type: String,
      enum: ["pending", "Shortlisted", "Next Round", "On Hold", "Rejected", "Selected"],
      default: "pending",
    },
    finalFeedback: { type: String, default: "", maxlength: 2000 },
  },
  { timestamps: true }
);

module.exports =
  mongoose.models.Interview ||
  mongoose.model("Interview", interviewSchema);
