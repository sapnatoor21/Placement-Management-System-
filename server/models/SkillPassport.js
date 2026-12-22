const mongoose = require("mongoose");

const skillPassportSchema = new mongoose.Schema(
  {
    studentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      unique: true,
      index: true,
    },
    headline: { type: String, default: "", trim: true, maxlength: 220 },
    shareToken: { type: String, default: null, index: true },
    shareEnabled: { type: Boolean, default: false },
    visibilitySettings: {
      showCourseAndCollege: { type: Boolean, default: true },
      showCgpa: { type: Boolean, default: false },
      showEmail: { type: Boolean, default: false },
      showEvidenceLinks: { type: Boolean, default: true },
      showScores: { type: Boolean, default: true },
      showCompanyNames: { type: Boolean, default: true },
      showSelfDeclared: { type: Boolean, default: false },
    },
  },
  { timestamps: true }
);

module.exports =
  mongoose.models.SkillPassport ||
  mongoose.model("SkillPassport", skillPassportSchema);
