const mongoose = require('mongoose');

const tpoShortlistSchema = new mongoose.Schema(
  {
    screeningResultId: { type: mongoose.Schema.Types.ObjectId, ref: 'CandidateScreeningResult', required: true, index: true },
    studentId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    driveId: { type: mongoose.Schema.Types.ObjectId, ref: 'PlacementDrive', default: null, index: true },
    companyName: { type: String, default: '', trim: true },
    jobRole: { type: String, default: '', trim: true },
    status: {
      type: String,
      enum: ['Shortlisted', 'Hold', 'Removed'],
      default: 'Shortlisted',
    },
    reviewNotes: { type: String, default: '' },
    addedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    history: [
      {
        action: String,
        status: String,
        note: String,
        actorId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
        actorName: String,
        at: { type: Date, default: Date.now },
      },
    ],
  },
  { timestamps: true }
);

module.exports = mongoose.models.TpoShortlist || mongoose.model('TpoShortlist', tpoShortlistSchema);
