const mongoose = require("mongoose");

const interviewCriterionSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 100 },
    maxScore: { type: Number, default: 10, min: 1, max: 100 },
    description: { type: String, default: "", maxlength: 300 },
  },
  { _id: false }
);

const interviewTypeTemplateSchema = new mongoose.Schema(
  {
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null, index: true },
    companyName: { type: String, default: "", trim: true, maxlength: 150 },
    name: { type: String, required: true, trim: true, maxlength: 120 },
    description: { type: String, default: "", trim: true, maxlength: 1000 },
    instructions: { type: String, default: "", trim: true, maxlength: 2000 },
    durationMinutes: { type: Number, default: 30, min: 10, max: 240 },
    format: {
      type: String,
      enum: ["video", "coding_video", "whiteboard_video", "panel", "group_discussion"],
      default: "video",
    },
    evaluationCriteria: { type: [interviewCriterionSchema], default: [] },
    isPredefined: { type: Boolean, default: false },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

module.exports =
  mongoose.models.InterviewTypeTemplate ||
  mongoose.model("InterviewTypeTemplate", interviewTypeTemplateSchema);
