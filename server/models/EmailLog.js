const mongoose = require('mongoose');

const emailLogSchema = new mongoose.Schema({
  senderId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null, index: true },
  senderRole: { type: String, enum: ['admin', 'recruiter', 'system'], default: 'system' },
  senderName: { type: String, default: '' },
  recipientId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null, index: true },
  recipientName: { type: String, default: '' },
  recipientEmail: { type: String, required: true, lowercase: true, trim: true, index: true },
  category: {
    type: String,
    enum: [
      'otp',
      'password_reset',
      'password_changed',
      'registration',
      'application',
      'interview',
      'drive',
      'assessment',
      'announcement',
      'staff',
      'enquiry',
      'reminder',
      'weekly_report',
      'test',
      'general',
    ],
    default: 'general',
    index: true,
  },
  environment: { type: String, enum: ['development', 'production'], default: 'development' },
  fromAddress: { type: String, default: '' },
  subject: { type: String, required: true, maxlength: 180 },
  body: { type: String, default: '', maxlength: 10000 },
  status: { type: String, enum: ['sent', 'failed'], default: 'sent', index: true },
  provider: { type: String, default: '' },
  providerMessageId: { type: String, default: '' },
  sandboxMode: { type: Boolean, default: false },
  errorMessage: { type: String, default: '' },
}, { timestamps: true });

emailLogSchema.index({ createdAt: -1 });

module.exports = mongoose.models.EmailLog || mongoose.model('EmailLog', emailLogSchema);
