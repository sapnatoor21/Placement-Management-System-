
const mongoose = require("mongoose");

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },

    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },

    password: {
      type: String,
      required: true,
      select: false,
    },

    role: {
      type: String,
      enum: ["student", "recruiter", "admin"],
      default: "student",
      required: true,
    },

    isEmailVerified: {
      type: Boolean,
      default: false,
    },
    isActive: { type: Boolean, default: true },
    loginOTP: { type: String, select: false, default: null },
    loginOTPExpires: { type: Date, select: false, default: null },
    loginOTPAttempts: { type: Number, select: false, default: 0 },
    loginOTPLastSentAt: { type: Date, select: false, default: null },
    resetPasswordOTP: { type: String, select: false, default: null },
    resetPasswordOTPExpires: { type: Date, select: false, default: null },
    resetPasswordOTPAttempts: { type: Number, select: false, default: 0 },
    resetPasswordOTPLastSentAt: { type: Date, select: false, default: null },
    emailVerificationOTP: { type: String, select: false, default: null },
    emailVerificationOTPExpires: { type: Date, select: false, default: null },
    emailVerificationOTPAttempts: { type: Number, select: false, default: 0 },
    emailVerificationOTPLastSentAt: { type: Date, select: false, default: null },

    profilePhoto: {
      type: String,
      default: "",
    },

    phone: {
      type: String,
      default: "",
    },

    course: {
      type: String,
      default: "",
    },

    semester: {
      type: String,
      default: "",
    },

    college: {
      type: String,
      default: "",
      trim: true,
    },

    resumeUrl: {
      type: String,
      default: "",
    },
    companyName: { type: String, default: "", trim: true },
    companyLogo: { type: String, default: "", trim: true },
    industry: { type: String, default: "", trim: true },
    website: { type: String, default: "", trim: true },
    location: { type: String, default: "", trim: true },
    address: { type: String, default: "", trim: true },
    city: { type: String, default: "", trim: true },
    state: { type: String, default: "", trim: true },
    companySize: { type: String, default: "", trim: true },
    linkedinProfile: { type: String, default: "", trim: true },
    contactPerson: { type: String, default: "", trim: true },
    designation: { type: String, default: "", trim: true },
    aboutCompany: { type: String, default: "", trim: true },
    isCompanyVerified: { type: Boolean, default: false },
    verificationStatus: { type: String, enum: ["Pending", "Verified", "Rejected"], default: "Pending" },
    accountStatus: {
      type: String,
      enum: ["Pending Verification", "Pending Approval", "Active", "Inactive", "Rejected", "Blocked"],
      default: "Active",
    },
    requiresPasswordSetup: { type: Boolean, default: false },
    invitedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    invitedAt: { type: Date, default: null },
    invitationSentAt: { type: Date, default: null },
    invitationStatus: { type: String, enum: ["none", "sent", "failed", "completed"], default: "none" },
    passwordSetupTokenHash: { type: String, select: false, default: null },
    passwordSetupTokenExpires: { type: Date, select: false, default: null },
    onboardingCompletedAt: { type: Date, default: null },
    lastLoginAt: { type: Date, default: null },
    institutionName: { type: String, default: "", trim: true },
    adminPermissions: { type: [String], default: [] },
    notificationSettings: {
      emailAlerts: { type: Boolean, default: true },
      applicationUpdates: { type: Boolean, default: true },
      interviewReminders: { type: Boolean, default: true },
      announcements: { type: Boolean, default: true },
    },
    isDemoData: { type: Boolean, default: false },
  },
  {
    timestamps: true,
  }
);

module.exports =
  mongoose.models.User || mongoose.model("User", userSchema);
