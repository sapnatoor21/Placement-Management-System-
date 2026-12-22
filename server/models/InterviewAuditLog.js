const mongoose = require("mongoose");

const interviewAuditLogSchema = new mongoose.Schema(
  {
    interviewId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Interview",
      required: true,
      index: true,
    },
    actorId: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    actorRole: { type: String, default: "system" },
    action: { type: String, required: true, trim: true, maxlength: 120 },
    details: { type: String, default: "", maxlength: 1000 },
  },
  { timestamps: true }
);

module.exports =
  mongoose.models.InterviewAuditLog ||
  mongoose.model("InterviewAuditLog", interviewAuditLogSchema);
