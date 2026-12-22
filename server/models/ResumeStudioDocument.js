const mongoose = require('mongoose');

const versionSchema = new mongoose.Schema(
  {
    version: { type: Number, required: true },
    title: { type: String, default: '' },
    data: { type: mongoose.Schema.Types.Mixed, required: true },
    template: { type: String, default: 'ats-classic' },
    creationMethod: { type: String, default: 'Self-Made' },
    atsScore: { type: Number, default: null },
    note: { type: String, default: '' },
    savedAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const schema = new mongoose.Schema(
  {
    studentId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    title: { type: String, required: true, trim: true, maxlength: 120 },
    template: { type: String, default: 'ats-classic', trim: true },
    creationMethod: {
      type: String,
      enum: ['Self-Made', 'AI-Generated', 'AI-Improved', 'Uploaded'],
      default: 'Self-Made',
    },
    targetRole: { type: String, default: '', trim: true, maxlength: 120 },
    isDraft: { type: Boolean, default: false },
    sourceResumeId: { type: mongoose.Schema.Types.ObjectId, ref: 'ResumeStudioDocument', default: null },
    originalData: { type: mongoose.Schema.Types.Mixed, default: null },
    data: { type: mongoose.Schema.Types.Mixed, required: true },
    latestAnalysis: { type: mongoose.Schema.Types.Mixed, default: null },
    deterministicAnalysis: { type: mongoose.Schema.Types.Mixed, default: null },
    referenceResumeData: { type: mongoose.Schema.Types.Mixed, default: null },
    analysisHistory: { type: [mongoose.Schema.Types.Mixed], default: [] },
    version: { type: Number, default: 1 },
    versions: { type: [versionSchema], default: [] },
    isDefault: { type: Boolean, default: false },
    share: {
      enabled: { type: Boolean, default: false },
      token: { type: String, default: '' },
      expiresAt: Date,
      permissions: { type: String, enum: ['view', 'download'], default: 'view' },
    },
  },
  { timestamps: true }
);

schema.index({ studentId: 1, updatedAt: -1 });
module.exports = mongoose.models.ResumeStudioDocument || mongoose.model('ResumeStudioDocument', schema);
