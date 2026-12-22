const mongoose = require("mongoose");

const interviewNoteSchema = new mongoose.Schema(
  {
    interviewId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Interview",
      required: true,
      index: true,
    },
    roundNumber: { type: Number, default: 1 },
    authorId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    authorName: { type: String, default: "", trim: true },
    content: { type: String, required: true, trim: true, maxlength: 5000 },
    isSharedWithCandidate: { type: Boolean, default: false },
  },
  { timestamps: true }
);

module.exports =
  mongoose.models.InterviewNote ||
  mongoose.model("InterviewNote", interviewNoteSchema);
