const mongoose = require('mongoose');

const assessmentActivityLogSchema = new mongoose.Schema(
  {
    assessmentId: { type: String, required: true, index: true },
    resultId: { type: String, default: '' },
    studentId: { type: String, required: true, index: true },
    eventType: {
      type: String,
      enum: ['started', 'tab_switch', 'window_blur', 'copy', 'paste', 'fullscreen_exit', 'submitted', 'auto_submitted'],
      required: true,
    },
    detail: { type: String, default: '' },
    timestamp: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

assessmentActivityLogSchema.index({ assessmentId: 1, studentId: 1, timestamp: -1 });
module.exports = mongoose.models.AssessmentActivityLog || mongoose.model('AssessmentActivityLog', assessmentActivityLogSchema);
