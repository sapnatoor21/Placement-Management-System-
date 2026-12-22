const mongoose = require('mongoose');

const auditLogSchema = new mongoose.Schema(
  {
    actorId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    actorName: { type: String, default: '' },
    actorRole: { type: String, default: 'admin' },
    action: { type: String, required: true },
    details: { type: String, default: '' },
    timestamp: { type: Date, default: Date.now },
  },
  { _id: false }
);

const candidateScreeningResultSchema = new mongoose.Schema(
  {
    batchId: { type: mongoose.Schema.Types.ObjectId, ref: 'ResumeScreeningBatch', default: null, index: true },
    studentId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null, index: true },
    studioResumeId: { type: mongoose.Schema.Types.ObjectId, ref: 'ResumeStudioDocument', default: null },
    uploadedResumeId: { type: mongoose.Schema.Types.ObjectId, ref: 'Resume', default: null },
    driveId: { type: mongoose.Schema.Types.ObjectId, ref: 'PlacementDrive', default: null, index: true },

    sourceType: {
      type: String,
      enum: ['studio', 'uploaded', 'bulk_zip'],
      default: 'bulk_zip',
    },
    originalFilename: { type: String, default: '' },
    fileType: { type: String, default: '' },
    fileHash: { type: String, default: '' },
    storedFilePath: { type: String, default: '' },
    extractedText: { type: String, default: '' },
    structuredData: { type: mongoose.Schema.Types.Mixed, default: null },

    // Verified student profile metadata (only populated when matched to an actual student record)
    candidateName: { type: String, default: 'Unverified Candidate (Manual Review)' },
    candidateEmail: { type: String, default: '' },
    authorizedStudentId: { type: String, default: '' },
    course: { type: String, default: '' },
    department: { type: String, default: '' },
    cgpa: { type: Number, default: null },
    graduationYear: { type: Number, default: null },
    academicYear: { type: String, default: '' },
    backlogs: { type: Number, default: 0 },
    eligibilityStatus: {
      type: String,
      enum: ['Eligible', 'Ineligible', 'Pending Verification', 'Unverified Resume'],
      default: 'Pending Verification',
    },
    eligibilityNotes: { type: String, default: '' },

    skills: { type: [String], default: [] },
    softSkills: { type: [String], default: [] },
    resumeCompletionPct: { type: Number, default: 0 },

    // AI + deterministic analysis outputs (kept strictly separate from official placement eligibility)
    atsScore: { type: Number, default: null },
    jdMatchScore: { type: Number, default: null },
    rankingScore: { type: Number, default: 0 },
    matchingSkills: { type: [String], default: [] },
    missingSkills: { type: [String], default: [] },
    missingSoftSkills: { type: [String], default: [] },
    educationAlignment: { type: String, default: '' },
    resumeFeedback: { type: String, default: '' },
    companyName: { type: String, default: '' },
    jobRole: { type: String, default: '' },
    jdSnippet: { type: String, default: '' },
    analysisMetadata: { type: mongoose.Schema.Types.Mixed, default: null },

    needsManualReview: { type: Boolean, default: false },
    manualReviewReason: { type: String, default: '' },

    shortlistStatus: {
      type: String,
      enum: ['Pending', 'Shortlisted', 'Hold', 'Removed'],
      default: 'Pending',
    },
    shortlistedForDriveId: { type: mongoose.Schema.Types.ObjectId, ref: 'PlacementDrive', default: null },
    shortlistedCompany: { type: String, default: '' },
    reviewNotes: { type: String, default: '' },
    screenedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    screenedAt: { type: Date, default: null },
    auditLogs: { type: [auditLogSchema], default: [] },
  },
  { timestamps: true }
);

candidateScreeningResultSchema.index({ atsScore: -1, jdMatchScore: -1, createdAt: -1 });

module.exports =
  mongoose.models.CandidateScreeningResult ||
  mongoose.model('CandidateScreeningResult', candidateScreeningResultSchema);
