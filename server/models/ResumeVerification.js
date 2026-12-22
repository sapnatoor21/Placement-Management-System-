const mongoose = require('mongoose');

const resumeVerificationSchema = new mongoose.Schema(
  {
    studentId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    resumeId: { type: String, default: '' },
    overallStatus: {
      type: String,
      enum: ['Pending', 'In Review', 'Verified', 'Flagged'],
      default: 'Pending',
    },
    fieldChecks: {
      personalInfo: { status: { type: String, default: 'unverified' }, note: { type: String, default: '' } },
      education: { status: { type: String, default: 'unverified' }, note: { type: String, default: '' } },
      cgpa: { status: { type: String, default: 'unverified' }, note: { type: String, default: '' } },
      skills: { status: { type: String, default: 'unverified' }, note: { type: String, default: '' } },
      projects: { status: { type: String, default: 'unverified' }, note: { type: String, default: '' } },
      internships: { status: { type: String, default: 'unverified' }, note: { type: String, default: '' } },
      certifications: { status: { type: String, default: 'unverified' }, note: { type: String, default: '' } },
    },
    reviewerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    reviewerName: { type: String, default: '' },
    reviewerNotes: { type: String, default: '' },
    verifiedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

resumeVerificationSchema.index({ studentId: 1, updatedAt: -1 });
module.exports = mongoose.models.ResumeVerification || mongoose.model('ResumeVerification', resumeVerificationSchema);
