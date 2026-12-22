const mongoose = require("mongoose");

const criteriaScoreSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 100 },
    score: { type: Number, required: true, min: 0 },
    maxScore: { type: Number, default: 10, min: 1 },
  },
  { _id: false }
);

const interviewEvaluationSchema = new mongoose.Schema(
  {
    interviewId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Interview",
      required: true,
      index: true,
    },
    roundNumber: { type: Number, required: true, min: 1 },
    evaluatorId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    evaluatorName: { type: String, default: "", trim: true },
    criteriaScores: { type: [criteriaScoreSchema], default: [] },
    overallRating: { type: Number, default: 0, min: 0, max: 100 },
    strengths: { type: String, default: "", maxlength: 2000 },
    weaknesses: { type: String, default: "", maxlength: 2000 },
    feedback: { type: String, default: "", maxlength: 3000 },
    recommendation: {
      type: String,
      enum: ["Shortlisted", "Next Round", "On Hold", "Rejected", "Selected"],
      required: true,
    },
    sharedWithStudent: { type: Boolean, default: true },
  },
  { timestamps: true }
);

interviewEvaluationSchema.index({ interviewId: 1, roundNumber: 1 });

module.exports =
  mongoose.models.InterviewEvaluation ||
  mongoose.model("InterviewEvaluation", interviewEvaluationSchema);
