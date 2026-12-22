const mongoose = require('mongoose');

const resumeAnalysisSchema = new mongoose.Schema(
  {
    studentId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    resumeId: { type: String, default: '' },
    resumeTitle: { type: String, default: 'Uploaded / Draft Resume' },
    source: { type: String, enum: ['builder', 'upload', 'jd-match'], default: 'builder' },
    targetRole: { type: String, default: '' },
    jobDescriptionSnippet: { type: String, default: '' },
    estimatedAtsScore: { type: Number, default: 0 },
    completenessScore: { type: Number, default: 0 },
    readabilityScore: { type: Number, default: 0 },
    jdMatchScore: { type: Number, default: null },
    analysisSummary: { type: String, default: '' },
    sectionScores: { type: [mongoose.Schema.Types.Mixed], default: [] },
    issues: { type: [mongoose.Schema.Types.Mixed], default: [] },
    deterministicAudit: { type: mongoose.Schema.Types.Mixed, default: null },
    aiAnalysis: { type: mongoose.Schema.Types.Mixed, default: null },
    jdMatch: { type: mongoose.Schema.Types.Mixed, default: null },
  },
  { timestamps: true }
);

resumeAnalysisSchema.index({ studentId: 1, createdAt: -1 });
module.exports = mongoose.models.ResumeAnalysis || mongoose.model('ResumeAnalysis', resumeAnalysisSchema);
