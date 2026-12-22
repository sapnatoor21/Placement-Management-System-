const mongoose = require('mongoose');

const codingAssessmentSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 180 },
    description: { type: String, default: '' },
    companyName: { type: String, default: '' },
    difficulty: { type: String, enum: ['Easy', 'Medium', 'Hard', 'Mixed'], default: 'Mixed' },
    problemIds: { type: [String], default: [] },
    durationMinutes: { type: Number, default: 60, min: 5, max: 300 },
    startDate: { type: Date, default: null },
    endDate: { type: Date, default: null },
    totalMarks: { type: Number, default: 100 },
    assignedStudentIds: { type: [String], default: [] }, // empty = open to all students
    showResultsToStudent: { type: Boolean, default: true },
    security: {
      requireFullscreen: { type: Boolean, default: true },
      logTabSwitch: { type: Boolean, default: true },
      logWindowBlur: { type: Boolean, default: true },
      logCopyPaste: { type: Boolean, default: true },
      maxWarnings: { type: Number, default: 5, min: 1, max: 50 },
      autoSubmitOnLimit: { type: Boolean, default: true },
    },
    status: { type: String, enum: ['Draft', 'Active', 'Closed'], default: 'Active' },
    createdBy: { type: String, default: '' },
    createdByName: { type: String, default: '' },
  },
  { timestamps: true }
);

module.exports = mongoose.models.CodingAssessment || mongoose.model('CodingAssessment', codingAssessmentSchema);
