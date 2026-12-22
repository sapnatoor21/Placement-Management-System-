const mongoose = require('mongoose');

const schema = new mongoose.Schema(
  {
    studentId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    studentName: { type: String, default: '' },
    problemId: { type: String, required: true, trim: true, index: true },
    problemTitle: { type: String, default: '' },
    difficulty: { type: String, default: 'Easy' },
    assessmentId: { type: String, default: null },
    mode: { type: String, enum: ['practice', 'assessment'], default: 'practice' },
    language: { type: String, default: 'javascript' },
    languageId: { type: Number, required: true },
    sourceCode: { type: String, required: true, maxlength: 50000 },
    status: { type: String, default: 'Submitted' },
    verdict: { type: String, default: 'Pending' },
    passedCount: { type: Number, default: 0 },
    totalCount: { type: Number, default: 0 },
    score: { type: Number, default: 0 },
    testCaseResults: { type: [mongoose.Schema.Types.Mixed], default: [] },
    stdout: { type: String, default: '' },
    stderr: { type: String, default: '' },
    compileOutput: { type: String, default: '' },
    time: { type: String, default: '' },
    memory: { type: Number, default: null },
    aiAnalysis: { type: mongoose.Schema.Types.Mixed, default: null },
  },
  { timestamps: true }
);

schema.index({ studentId: 1, createdAt: -1 });
module.exports = mongoose.models.CodingSubmission || mongoose.model('CodingSubmission', schema);
