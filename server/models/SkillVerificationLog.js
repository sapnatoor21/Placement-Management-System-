const mongoose = require("mongoose");

const skillVerificationLogSchema = new mongoose.Schema(
  {
    studentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    skillId: { type: String, default: "" },
    skillName: { type: String, required: true, trim: true },
    action: { type: String, required: true, trim: true },
    source: {
      type: String,
      enum: ["self", "platform_assessment", "company_assessment", "practical_verification"],
      default: "self",
    },
    assessmentId: { type: String, default: "" },
    assessmentName: { type: String, default: "" },
    companyName: { type: String, default: "" },
    score: { type: Number, default: null },
    maxMarks: { type: Number, default: null },
    percentage: { type: Number, default: null },
    status: { type: String, default: "" },
    evidenceRef: { type: String, default: "" },
    notes: { type: String, default: "", maxlength: 1000 },
    performedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
  },
  { timestamps: true }
);

skillVerificationLogSchema.index({ studentId: 1, createdAt: -1 });

module.exports =
  mongoose.models.SkillVerificationLog ||
  mongoose.model("SkillVerificationLog", skillVerificationLogSchema);
