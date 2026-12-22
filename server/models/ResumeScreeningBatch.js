const mongoose = require('mongoose');

const batchItemSchema = new mongoose.Schema(
  {
    originalFilename: { type: String, required: true },
    fileType: { type: String, enum: ['pdf', 'docx', 'unknown'], default: 'unknown' },
    fileSize: { type: Number, default: 0 },
    fileHash: { type: String, default: '' },
    status: {
      type: String,
      enum: ['processed', 'duplicate', 'manual_review', 'failed'],
      default: 'processed',
    },
    reason: { type: String, default: '' },
    isDuplicate: { type: Boolean, default: false },
    needsManualReview: { type: Boolean, default: false },
    matchedStudentId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    matchedBy: { type: String, default: '' },
    storedPath: { type: String, default: '' },
    extractedTextPreview: { type: String, default: '' },
    screeningResultId: { type: mongoose.Schema.Types.ObjectId, ref: 'CandidateScreeningResult', default: null },
  },
  { _id: false }
);

const resumeScreeningBatchSchema = new mongoose.Schema(
  {
    uploadedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    zipFilename: { type: String, required: true },
    zipSize: { type: Number, default: 0 },
    driveId: { type: mongoose.Schema.Types.ObjectId, ref: 'PlacementDrive', default: null },
    companyName: { type: String, default: '' },
    jobRole: { type: String, default: '' },
    status: {
      type: String,
      enum: ['processing', 'completed', 'completed_with_errors', 'failed'],
      default: 'completed',
    },
    totalFilesInZip: { type: Number, default: 0 },
    processedCount: { type: Number, default: 0 },
    verifiedMatchCount: { type: Number, default: 0 },
    manualReviewCount: { type: Number, default: 0 },
    duplicateCount: { type: Number, default: 0 },
    failedCount: { type: Number, default: 0 },
    items: { type: [batchItemSchema], default: [] },
  },
  { timestamps: true }
);

module.exports =
  mongoose.models.ResumeScreeningBatch ||
  mongoose.model('ResumeScreeningBatch', resumeScreeningBatchSchema);
