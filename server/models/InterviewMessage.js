const mongoose = require("mongoose");

const interviewMessageSchema = new mongoose.Schema(
  {
    interviewId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Interview",
      required: true,
      index: true,
    },
    roundNumber: { type: Number, default: 1 },
    senderId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    senderName: { type: String, required: true, trim: true, maxlength: 120 },
    senderRole: { type: String, required: true, trim: true, maxlength: 30 },
    message: { type: String, default: "", trim: true, maxlength: 3000 },
    attachmentUrl: { type: String, default: "", trim: true, maxlength: 1000 },
    attachmentName: { type: String, default: "", trim: true, maxlength: 200 },
  },
  { timestamps: true }
);

interviewMessageSchema.index({ interviewId: 1, createdAt: 1 });

module.exports =
  mongoose.models.InterviewMessage ||
  mongoose.model("InterviewMessage", interviewMessageSchema);
