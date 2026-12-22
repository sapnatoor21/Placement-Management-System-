const mongoose = require('mongoose');

const assessmentResultSchema = new mongoose.Schema(
  {
    assessmentId: { type: String, required: true, index: true },
    studentId: { type: String, required: true, index: true },
    studentName: { type: String, default: '' },
    studentEmail: { type: String, default: '' },
    status: {
      type: String,
      enum: ['in_progress', 'submitted', 'auto_submitted', 'expired'],
      default: 'in_progress',
    },
    consentAccepted: { type: Boolean, default: false },
    startedAt: { type: Date, default: Date.now },
    expiresAt: { type: Date, required: true },
    submittedAt: { type: Date, default: null },
    submissions: { type: [mongoose.Schema.Types.Mixed], default: [] },
    problemScores: { type: mongoose.Schema.Types.Mixed, default: {} },
    totalScore: { type: Number, default: 0 },
    maxScore: { type: Number, default: 100 },
    percentage: { type: Number, default: 0 },
    warningCount: { type: Number, default: 0 },
    submissionReason: { type: String, default: '' },
  },
  { timestamps: true }
);

assessmentResultSchema.index({ assessmentId: 1, studentId: 1 }, { unique: true });
module.exports = mongoose.models.AssessmentResult || mongoose.model('AssessmentResult', assessmentResultSchema);
