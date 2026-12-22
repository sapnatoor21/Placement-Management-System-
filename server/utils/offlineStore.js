const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const express = require("express");
const LOCAL_RESUME_DIR = path.join(__dirname, "..", "uploads", "resumes");
const {
  sendEmail,
  sendLoginOTP,
  sendPasswordResetOTP,
  sendEmailVerificationOTP,
  verifyEmailConnection,
} = require("./emailService");
const upload = require("../middleware/upload");
const cloudinary = require("../config/cloudinary");
const streamifier = require("streamifier");
const DEFAULT_APTITUDE_QUESTIONS = require("./defaultAptitudeBank");
const { generateAIJson, evaluateMockInterviewAnswer } = require("./geminiClient");
const {
  normalizeStructuredResume,
  analyzeResumeWithGemini,
  generateReferenceResumeWithGemini,
  generateResumeFromProfileWithGemini,
  regenerateSectionWithGemini,
  matchJobDescriptionWithGemini,
  extractResumeStructureWithGemini,
  generateResumeInterviewQuestionsWithGemini,
  getSkillGapRoadmapWithGemini,
  polishBulletWithGemini,
  screenResumeAgainstJdWithGemini,
} = require("./resumeAiService");
const {
  extractTextAndMetaFromFile,
  extractTextFromFile,
  getFileType,
  detectSkills,
  saveLocalResumeFile,
  uploadToCloudinary,
  isCloudinaryConfigured,
} = require("../controllers/resumeController");
const {
  parseResumeTextDeterministically,
  runDeterministicAtsAudit,
} = require("./resumeAnalyzer");
const multer = require("multer");
const {
  processBulkZipUpload,
  evaluateDriveEligibility,
  computeTransparentRankingScore,
  filterScreeningResults,
  buildBatchAnalytics,
  buildShortlistWorkbookBuffer,
} = require("./tpoScreeningService");

const STORE_FILE = path.join(__dirname, "..", ".offline-db.json");

function newObjectId() {
  return crypto.randomBytes(12).toString("hex");
}

function generateOTP() {
  return Math.floor(100000 + Math.random() * 900000).toString();
}

function normalizePhoneNumber(value) {
  let digits = String(value || "").replace(/\D/g, "");
  if (digits.length === 10) digits = `91${digits}`;
  if (digits.length === 12 && digits.startsWith("91")) return `+${digits}`;
  if (digits.length >= 8 && digits.length <= 15) return `+${digits}`;
  return "";
}

function createToken(user) {
  return jwt.sign(
    {
      userId: String(user._id),
      role: user.role,
      email: user.email,
    },
    process.env.JWT_SECRET,
    { expiresIn: "7d" }
  );
}

function sanitizeUser(user) {
  if (!user) return null;
  const {
    password,
    loginOTP,
    loginOTPExpires,
    resetPasswordOTP,
    resetPasswordOTPExpires,
    ...rest
  } = user;
  return { ...rest, id: String(user._id), _id: String(user._id) };
}

const adminEmail = String(process.env.ADMIN_EMAIL || "admin@gmail.com")
  .trim()
  .toLowerCase();
const adminPassword = String(process.env.ADMIN_PASSWORD || "admin123");
const adminName = String(process.env.ADMIN_NAME || "KMV Placement Cell Admin").trim();

const defaultAdminUser = {
  _id: "650000000000000000000001",
  name: adminName,
  email: adminEmail,
  phone: "",
  password: bcrypt.hashSync(adminPassword, 10),
  role: "admin",
  college: "Kanya Maha Vidyalaya, Jalandhar",
  isActive: true,
  isEmailVerified: true,
  createdAt: new Date().toISOString(),
};

const defaultSiteSettings = {
  key: "public",
  institutionName: "Kanya Maha Vidyalaya (Autonomous)",
  address: "Vidyalaya Marg, Near Pathankot Chowk, Tanda Road, Jalandhar, Punjab 144004, India",
  phonePrimary: "+91 181 2296605",
  phoneSecondary: "+91 181 2296606",
  email: "placement@kmv.ac.in",
  latitude: 31.350694,
  longitude: 75.591216,
  officialWebsite: "https://www.kmvjalandhar.ac.in/",
  placementGallery: "https://www.kmvjalandhar.ac.in/photo_galleries/placement-cell/",
};

function createInitialStore() {
  return {
    users: [defaultAdminUser],
    studentProfiles: [],
    drives: [],
    applications: [],
    announcements: [],
    resources: [],
    resourceProgress: [],
    successStories: [],
    enquiries: [],
    notifications: [],
    aptitudeQuestions: DEFAULT_APTITUDE_QUESTIONS.map((q) => ({ ...q })),
    aptitudeAttempts: [],
    mockInterviews: [],
    reminders: [],
    careerTasks: [],
    careerReports: [],
    resumeDrafts: {},
    resumeStudios: [],
    uploadedResumes: [],
    screeningBatches: [],
    screeningResults: [],
    tpoShortlists: [],
    staffEmails: [],
    knowledgeDocs: [],
    skillCategories: [],
    studentSkills: [],
    skillPassports: [],
    skillQuestions: [],
    skillAssessments: [],
    skillAssessmentAttempts: [],
    skillVerificationLogs: [],
    interviewTypeTemplates: [],
    interviews: [],
    interviewMessages: [],
    interviewNotes: [],
    interviewEvaluations: [],
    interviewAuditLogs: [],
    resumeAnalyses: [],
    resumeVerifications: [],
    codingProblems: [],
    codingSubmissions: [],
    codingAssessments: [],
    assessmentResults: [],
    assessmentActivityLogs: [],
    siteSettings: { ...defaultSiteSettings },
  };
}

function loadStore() {
  const initial = createInitialStore();
  try {
    if (fs.existsSync(STORE_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(STORE_FILE, "utf8"));
      const merged = { ...initial, ...parsed };
      if (!Array.isArray(merged.users)) merged.users = [];
      const existingAdmin = merged.users.find((u) => u.email === adminEmail);
      if (!existingAdmin) {
        merged.users.unshift(defaultAdminUser);
      } else {
        existingAdmin.password = bcrypt.hashSync(adminPassword, 10);
        existingAdmin.role = "admin";
        existingAdmin.isActive = true;
        existingAdmin.isEmailVerified = true;
      }
      if (!Array.isArray(merged.aptitudeQuestions) || merged.aptitudeQuestions.length === 0) {
        merged.aptitudeQuestions = DEFAULT_APTITUDE_QUESTIONS.map((q) => ({ ...q }));
      }
      if (!Array.isArray(merged.mockInterviews)) merged.mockInterviews = [];
      if (!Array.isArray(merged.resourceProgress)) merged.resourceProgress = [];
      if (!merged.siteSettings) merged.siteSettings = { ...defaultSiteSettings };
      if (!merged.resumeDrafts || typeof merged.resumeDrafts !== "object") {
        merged.resumeDrafts = {};
      }
      if (!Array.isArray(merged.resumeStudios)) merged.resumeStudios = [];
      if (!Array.isArray(merged.uploadedResumes)) merged.uploadedResumes = [];
      if (!Array.isArray(merged.screeningBatches)) merged.screeningBatches = [];
      if (!Array.isArray(merged.screeningResults)) merged.screeningResults = [];
      if (!Array.isArray(merged.tpoShortlists)) merged.tpoShortlists = [];
      for (const col of [
        "skillCategories",
        "studentSkills",
        "skillPassports",
        "skillQuestions",
        "skillAssessments",
        "skillAssessmentAttempts",
        "skillVerificationLogs",
        "interviewTypeTemplates",
        "interviews",
        "interviewMessages",
        "interviewNotes",
        "interviewEvaluations",
        "interviewAuditLogs",
        "resumeAnalyses",
        "resumeVerifications",
        "codingProblems",
        "codingSubmissions",
        "codingAssessments",
        "assessmentResults",
        "assessmentActivityLogs",
      ]) {
        if (!Array.isArray(merged[col])) merged[col] = [];
      }
      return merged;
    }
  } catch (error) {
    console.warn("Could not load offline store file:", error.message);
  }
  return initial;
}

const store = loadStore();

function saveStore() {
  try {
    fs.writeFileSync(STORE_FILE, JSON.stringify(store, null, 2), "utf8");
  } catch (error) {
    console.warn("Could not persist offline store:", error.message);
  }
}

function findUserById(id) {
  return store.users.find((u) => String(u._id) === String(id)) || null;
}

function getAuthUser(req) {
  const authHeader = req.headers.authorization || "";
  if (!authHeader.startsWith("Bearer ")) return null;
  const token = authHeader.slice(7).trim();
  if (!token) return null;
  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const userId = decoded.userId || decoded.id || decoded._id;
    const user = findUserById(userId);
    if (!user || user.isActive === false) return null;
    return user;
  } catch {
    return null;
  }
}

function requireAuth(req, res, next) {
  const user = getAuthUser(req);
  if (!user) {
    return res.status(401).json({
      success: false,
      message: "Authentication token is required or invalid.",
    });
  }
  req.user = user;
  req.userId = String(user._id);
  return next();
}

function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        message: "You do not have permission to access this resource.",
      });
    }
    return next();
  };
}

const offlineRouter = express.Router();

// ---------- AUTH ----------
offlineRouter.post("/auth/login", async (req, res) => {
  const { email, password } = req.body || {};
  if (!email || !password) {
    return res.status(400).json({ success: false, message: "Email and password are required." });
  }
  const normalized = String(email).trim().toLowerCase();
  const user = store.users.find((u) => u.email === normalized);
  if (!user) {
    return res.status(401).json({ success: false, message: "Invalid email or password." });
  }
  if (user.isActive === false) {
    return res.status(403).json({ success: false, message: "Your account is inactive." });
  }
  if (!user.isEmailVerified) {
    return res.status(403).json({ success: false, message: "Please verify your email address before signing in." });
  }
  const valid = await bcrypt.compare(String(password), user.password);
  if (!valid) {
    return res.status(401).json({ success: false, message: "Invalid email or password." });
  }
  return res.json({
    success: true,
    message: "Login successful.",
    token: createToken(user),
    user: sanitizeUser(user),
  });
});

offlineRouter.post("/auth/register-student", async (req, res) => {
  const {
    name,
    email,
    phone,
    password,
    role = "student",
    course = "",
    semester = "",
    collegeName = "",
    enrollmentNumber = "",
  } = req.body || {};

  if (role !== "student") {
    return res.status(403).json({
      success: false,
      message: "Public registration is available for student accounts only.",
    });
  }

  if (!name?.trim() || !email?.trim() || !phone?.trim() || !password) {
    return res.status(400).json({
      success: false,
      message: "Name, email, phone and password are required.",
    });
  }

  if (String(password).length < 6) {
    return res.status(400).json({
      success: false,
      message: "Password must be at least 6 characters.",
    });
  }

  const normalizedPhone = normalizePhoneNumber(phone);
  if (!normalizedPhone) {
    return res.status(400).json({
      success: false,
      message: "Enter a valid mobile number. Use +91 followed by 10 digits for Indian numbers.",
    });
  }

  const normalized = String(email).trim().toLowerCase();
  if (store.users.some((u) => u.email === normalized)) {
    return res.status(409).json({
      success: false,
      message: "An account with this email already exists. Please sign in instead.",
    });
  }

  const user = {
    _id: newObjectId(),
    name: name.trim(),
    email: normalized,
    phone: normalizedPhone,
    password: await bcrypt.hash(String(password), 10),
    role: "student",
    course: String(course).trim(),
    semester: String(semester).trim(),
    college: String(collegeName || "").trim(),
    isActive: true,
    isEmailVerified: true,
    createdAt: new Date().toISOString(),
  };
  store.users.push(user);
  store.studentProfiles.push({
    _id: newObjectId(),
    user: user._id,
    fullName: user.name,
    phone: user.phone,
    enrollmentNumber: String(enrollmentNumber).trim(),
    collegeName: user.college,
    course: user.course,
    semester: user.semester,
    currentCGPA: "",
    technicalSkills: [],
    softSkills: [],
    programmingLanguages: [],
    projects: [],
    certifications: [],
    backlogs: 0,
    placementStatus: "Looking for Opportunities",
    profileCompletion: 40,
  });
  saveStore();

  return res.status(201).json({
    success: true,
    message: "Student account created successfully. You are now signed in.",
    token: createToken(user),
    user: sanitizeUser(user),
  });
});

offlineRouter.get("/auth/me", (req, res) => {
  const user = getAuthUser(req);
  if (!user) {
    return res.status(401).json({ success: false, message: "Session is invalid or expired." });
  }
  return res.json({ success: true, user: sanitizeUser(user) });
});

offlineRouter.put("/auth/change-password", requireAuth, async (req, res) => {
  const { currentPassword, newPassword } = req.body || {};
  if (!currentPassword || !newPassword || String(newPassword).length < 6) {
    return res.status(400).json({
      success: false,
      message: "Current password and a new password of at least 6 characters are required.",
    });
  }
  const valid = await bcrypt.compare(String(currentPassword), req.user.password);
  if (!valid) {
    return res.status(401).json({ success: false, message: "Current password is incorrect." });
  }
  req.user.password = await bcrypt.hash(String(newPassword), 10);
  saveStore();
  return res.json({ success: true, message: "Password updated successfully." });
});

const {
  OTP_EXPIRY_MS,
  OTP_MAX_ATTEMPTS,
  generateSecureOtp,
  hashOtp,
  verifyOtpHash,
  checkResendCooldown,
  checkOtpRequestRateLimit,
  isValidEmail,
} = require("./otpHelper");

async function handleOfflineSendLoginOTP(req, res) {
  try {
    const { email } = req.body || {};
    if (!isValidEmail(email)) {
      return res.status(400).json({ success: false, message: "Enter a valid email address." });
    }
    const normalized = String(email).trim().toLowerCase();
    const user = store.users.find((u) => u.email === normalized);
    if (!user) {
      return res.status(404).json({ success: false, message: "No account found with this email." });
    }
    if (user.isActive === false) {
      return res.status(403).json({ success: false, message: "Your account is inactive." });
    }
    if (!user.isEmailVerified) {
      return res.status(403).json({ success: false, requiresVerification: true, message: "Please verify your email first." });
    }

    const cooldown = checkResendCooldown(user.loginOTPLastSentAt);
    if (!cooldown.allowed) {
      return res.status(429).json({
        success: false,
        retryAfterSeconds: cooldown.retryAfterSeconds,
        message: `Please wait ${cooldown.retryAfterSeconds}s before requesting another OTP.`,
      });
    }

    const rate = checkOtpRequestRateLimit(normalized, "login");
    if (!rate.allowed) {
      return res.status(429).json({
        success: false,
        retryAfterSeconds: rate.retryAfterSeconds,
        message: "Too many OTP requests. Please try again later.",
      });
    }

    const otp = generateSecureOtp();
    user.loginOTP = hashOtp(normalized, otp, "login");
    user.loginOTPExpires = Date.now() + OTP_EXPIRY_MS;
    user.loginOTPAttempts = 0;
    user.loginOTPLastSentAt = Date.now();

    try {
      const delivery = await sendLoginOTP(normalized, otp);
      saveStore();
      return res.json({
        success: true,
        requiresOTP: true,
        email: normalized,
        provider: delivery.provider,
        expiresInSeconds: OTP_EXPIRY_MS / 1000,
        resendAfterSeconds: 60,
        message: "Login OTP sent to your email address. It expires in 5 minutes.",
      });
    } catch (mailError) {
      user.loginOTP = null;
      user.loginOTPExpires = null;
      user.loginOTPAttempts = 0;
      user.loginOTPLastSentAt = null;
      saveStore();
      return res.status(mailError.statusCode || mailError.status || 502).json({
        success: false,
        errorCode: mailError.code || undefined,
        isDomainRestriction: Boolean(mailError.isDomainRestriction),
        sandboxMode: Boolean(mailError.sandboxMode),
        emailMode: mailError.emailMode || undefined,
        message: mailError.message || "Unable to send login OTP. Check email provider configuration.",
      });
    }
  } catch (error) {
    return res.status(error.statusCode || error.status || 502).json({
      success: false,
      message: error.message || "Unable to send login OTP.",
    });
  }
}

offlineRouter.post("/auth/send-login-otp", handleOfflineSendLoginOTP);
offlineRouter.post("/auth/resend-login-otp", handleOfflineSendLoginOTP);

async function handleOfflineSendVerificationOTP(req, res) {
  try {
    const { email } = req.body || {};
    if (!isValidEmail(email)) {
      return res.status(400).json({ success: false, message: "Enter a valid email address." });
    }
    const normalized = String(email).trim().toLowerCase();
    const user = store.users.find((u) => u.email === normalized);
    if (!user) return res.status(404).json({ success: false, message: "No account found with this email." });
    if (user.isActive === false) return res.status(403).json({ success: false, message: "Your account is inactive." });
    if (user.isEmailVerified) {
      return res.status(400).json({ success: false, alreadyVerified: true, message: "This email address is already verified. You can sign in directly." });
    }
    const cooldown = checkResendCooldown(user.emailVerificationOTPLastSentAt);
    if (!cooldown.allowed) {
      return res.status(429).json({
        success: false,
        retryAfterSeconds: cooldown.retryAfterSeconds,
        message: `Please wait ${cooldown.retryAfterSeconds}s before requesting another OTP.`,
      });
    }
    const rate = checkOtpRequestRateLimit(normalized, "verify");
    if (!rate.allowed) {
      return res.status(429).json({
        success: false,
        retryAfterSeconds: rate.retryAfterSeconds,
        message: "Too many verification OTP requests. Please try again later.",
      });
    }
    const otp = generateSecureOtp();
    user.emailVerificationOTP = hashOtp(normalized, otp, "verify");
    user.emailVerificationOTPExpires = Date.now() + OTP_EXPIRY_MS;
    user.emailVerificationOTPAttempts = 0;
    user.emailVerificationOTPLastSentAt = Date.now();
    try {
      const delivery = await sendEmailVerificationOTP(normalized, otp, user.name || "", user._id);
      saveStore();
      return res.json({
        success: true,
        requiresVerification: true,
        email: normalized,
        provider: delivery.provider,
        expiresInSeconds: OTP_EXPIRY_MS / 1000,
        resendAfterSeconds: 60,
        message: "Verification OTP sent to your email address. It expires in 5 minutes.",
      });
    } catch (mailError) {
      user.emailVerificationOTP = null;
      user.emailVerificationOTPExpires = null;
      user.emailVerificationOTPAttempts = 0;
      user.emailVerificationOTPLastSentAt = null;
      saveStore();
      return res.status(mailError.statusCode || mailError.status || 502).json({
        success: false,
        errorCode: mailError.code || undefined,
        isDomainRestriction: Boolean(mailError.isDomainRestriction),
        sandboxMode: Boolean(mailError.sandboxMode),
        emailMode: mailError.emailMode || undefined,
        message: mailError.message || "Unable to send verification OTP.",
      });
    }
  } catch (error) {
    return res.status(error.statusCode || error.status || 502).json({
      success: false,
      message: error.message || "Unable to send verification OTP.",
    });
  }
}

offlineRouter.post("/auth/send-verification-otp", handleOfflineSendVerificationOTP);
offlineRouter.post("/auth/resend-verification-otp", handleOfflineSendVerificationOTP);

offlineRouter.post("/auth/verify-email-otp", (req, res) => {
  const { email, otp } = req.body || {};
  if (!isValidEmail(email) || !/^\d{6}$/.test(String(otp || "").trim())) {
    return res.status(400).json({ success: false, message: "A valid email address and 6-digit OTP are required." });
  }
  const normalized = String(email).trim().toLowerCase();
  const user = store.users.find((u) => u.email === normalized);
  if (!user) return res.status(404).json({ success: false, message: "User not found." });
  if (user.isActive === false) return res.status(403).json({ success: false, message: "Your account is inactive." });
  if (user.isEmailVerified) {
    return res.status(400).json({ success: false, alreadyVerified: true, message: "This email address is already verified. Please sign in." });
  }
  if (!user.emailVerificationOTP || !user.emailVerificationOTPExpires) {
    return res.status(400).json({ success: false, message: "Verification OTP not found. Please request a new OTP." });
  }
  const expMs = typeof user.emailVerificationOTPExpires === "number" ? user.emailVerificationOTPExpires : new Date(user.emailVerificationOTPExpires).getTime();
  if (!Number.isFinite(expMs) || Date.now() > expMs) {
    user.emailVerificationOTP = null;
    user.emailVerificationOTPExpires = null;
    user.emailVerificationOTPAttempts = 0;
    saveStore();
    return res.status(400).json({ success: false, message: "Verification OTP has expired (5 minutes limit). Please request a new OTP." });
  }
  if (Number(user.emailVerificationOTPAttempts || 0) >= OTP_MAX_ATTEMPTS) {
    user.emailVerificationOTP = null;
    user.emailVerificationOTPExpires = null;
    user.emailVerificationOTPAttempts = 0;
    saveStore();
    return res.status(429).json({ success: false, message: "Too many incorrect OTP attempts. Please request a new OTP." });
  }
  if (!verifyOtpHash(normalized, otp, "verify", user.emailVerificationOTP)) {
    const nextAttempts = Number(user.emailVerificationOTPAttempts || 0) + 1;
    if (nextAttempts >= OTP_MAX_ATTEMPTS) {
      user.emailVerificationOTP = null;
      user.emailVerificationOTPExpires = null;
      user.emailVerificationOTPAttempts = 0;
      saveStore();
      return res.status(429).json({ success: false, message: "Too many incorrect OTP attempts. This OTP has been invalidated; please request a new one." });
    }
    user.emailVerificationOTPAttempts = nextAttempts;
    saveStore();
    return res.status(400).json({
      success: false,
      attemptsRemaining: OTP_MAX_ATTEMPTS - nextAttempts,
      message: `Invalid verification OTP. ${OTP_MAX_ATTEMPTS - nextAttempts} attempt(s) remaining.`,
    });
  }
  user.isEmailVerified = true;
  user.emailVerificationOTP = null;
  user.emailVerificationOTPExpires = null;
  user.emailVerificationOTPAttempts = 0;
  saveStore();
  return res.json({
    success: true,
    message: "Email verified successfully. You are now signed in.",
    token: createToken(user),
    user: sanitizeUser(user),
  });
});

offlineRouter.post("/auth/verify-login-otp", (req, res) => {
  const { email, otp } = req.body || {};
  if (!email || !otp) {
    return res.status(400).json({ success: false, message: "Email and OTP are required." });
  }
  const normalized = String(email).trim().toLowerCase();
  const user = store.users.find((u) => u.email === normalized);
  if (!user) {
    return res.status(404).json({ success: false, message: "User not found." });
  }
  if (user.isActive === false) {
    return res.status(403).json({ success: false, message: "Your account is inactive." });
  }
  if (!user.loginOTP || !user.loginOTPExpires) {
    return res.status(400).json({ success: false, message: "Login OTP not found. Please request a new OTP." });
  }
  const loginExpMs = typeof user.loginOTPExpires === "number" ? user.loginOTPExpires : new Date(user.loginOTPExpires).getTime();
  if (!Number.isFinite(loginExpMs) || Date.now() > loginExpMs) {
    user.loginOTP = null;
    user.loginOTPExpires = null;
    user.loginOTPAttempts = 0;
    saveStore();
    return res.status(400).json({ success: false, message: "Login OTP has expired (5 minutes limit). Please request a new OTP." });
  }
  if (Number(user.loginOTPAttempts || 0) >= OTP_MAX_ATTEMPTS) {
    user.loginOTP = null;
    user.loginOTPExpires = null;
    user.loginOTPAttempts = 0;
    saveStore();
    return res.status(429).json({ success: false, message: "Too many incorrect OTP attempts. Please request a new OTP." });
  }
  if (!verifyOtpHash(normalized, otp, "login", user.loginOTP)) {
    const nextAttempts = Number(user.loginOTPAttempts || 0) + 1;
    if (nextAttempts >= OTP_MAX_ATTEMPTS) {
      user.loginOTP = null;
      user.loginOTPExpires = null;
      user.loginOTPAttempts = 0;
      saveStore();
      return res.status(429).json({ success: false, message: "Too many incorrect OTP attempts. This OTP has been invalidated; please request a new one." });
    }
    user.loginOTPAttempts = nextAttempts;
    saveStore();
    return res.status(400).json({
      success: false,
      attemptsRemaining: OTP_MAX_ATTEMPTS - nextAttempts,
      message: `Invalid login OTP. ${OTP_MAX_ATTEMPTS - nextAttempts} attempt(s) remaining.`,
    });
  }
  user.loginOTP = null;
  user.loginOTPExpires = null;
  user.loginOTPAttempts = 0;
  saveStore();

  return res.json({
    success: true,
    message: "Login successful.",
    token: createToken(user),
    user: sanitizeUser(user),
  });
});

offlineRouter.post("/auth/forgot-password", async (req, res) => {
  try {
    const { email } = req.body || {};
    if (!isValidEmail(email)) {
      return res.status(400).json({ success: false, message: "Enter a valid email address." });
    }
    const normalized = String(email).trim().toLowerCase();
    const user = store.users.find((u) => u.email === normalized);
    if (!user) {
      return res.status(404).json({ success: false, message: "No account found with this email." });
    }
    const cooldown = checkResendCooldown(user.resetPasswordOTPLastSentAt);
    if (!cooldown.allowed) {
      return res.status(429).json({
        success: false,
        retryAfterSeconds: cooldown.retryAfterSeconds,
        message: `Please wait ${cooldown.retryAfterSeconds}s before requesting another OTP.`,
      });
    }
    const rate = checkOtpRequestRateLimit(normalized, "reset");
    if (!rate.allowed) {
      return res.status(429).json({
        success: false,
        retryAfterSeconds: rate.retryAfterSeconds,
        message: "Too many password reset OTP requests. Please try again later.",
      });
    }
    const otp = generateSecureOtp();
    user.resetPasswordOTP = hashOtp(normalized, otp, "reset");
    user.resetPasswordOTPExpires = Date.now() + OTP_EXPIRY_MS;
    user.resetPasswordOTPAttempts = 0;
    user.resetPasswordOTPLastSentAt = Date.now();
    try {
      const delivery = await sendPasswordResetOTP(normalized, otp);
      saveStore();
      return res.json({
        success: true,
        email: normalized,
        provider: delivery.provider,
        expiresInSeconds: OTP_EXPIRY_MS / 1000,
        resendAfterSeconds: 60,
        message: "Password reset OTP sent successfully. It expires in 5 minutes.",
      });
    } catch (mailError) {
      user.resetPasswordOTP = null;
      user.resetPasswordOTPExpires = null;
      user.resetPasswordOTPAttempts = 0;
      user.resetPasswordOTPLastSentAt = null;
      saveStore();
      return res.status(mailError.statusCode || mailError.status || 502).json({
        success: false,
        errorCode: mailError.code || undefined,
        isDomainRestriction: Boolean(mailError.isDomainRestriction),
        sandboxMode: Boolean(mailError.sandboxMode),
        emailMode: mailError.emailMode || undefined,
        message: mailError.message || "Unable to send password reset OTP.",
      });
    }
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message || "Unable to send password reset OTP.",
    });
  }
});

offlineRouter.post("/auth/verify-forgot-password-otp", (req, res) => {
  const { email, otp } = req.body || {};
  if (!email || !otp) {
    return res.status(400).json({ success: false, message: "Email and OTP are required." });
  }
  const normalized = String(email).trim().toLowerCase();
  const user = store.users.find((u) => u.email === normalized);
  if (!user) {
    return res.status(404).json({ success: false, message: "User not found." });
  }
  if (!user.resetPasswordOTP || !user.resetPasswordOTPExpires) {
    return res.status(400).json({ success: false, message: "Reset OTP not found. Please request a new OTP." });
  }
  const resetExpMs = typeof user.resetPasswordOTPExpires === "number" ? user.resetPasswordOTPExpires : new Date(user.resetPasswordOTPExpires).getTime();
  if (!Number.isFinite(resetExpMs) || Date.now() > resetExpMs) {
    user.resetPasswordOTP = null;
    user.resetPasswordOTPExpires = null;
    user.resetPasswordOTPAttempts = 0;
    saveStore();
    return res.status(400).json({ success: false, message: "Reset OTP has expired (5 minutes limit)." });
  }
  if (Number(user.resetPasswordOTPAttempts || 0) >= OTP_MAX_ATTEMPTS) {
    user.resetPasswordOTP = null;
    user.resetPasswordOTPExpires = null;
    user.resetPasswordOTPAttempts = 0;
    saveStore();
    return res.status(429).json({ success: false, message: "Too many incorrect OTP attempts. Please request a new OTP." });
  }
  if (!verifyOtpHash(normalized, otp, "reset", user.resetPasswordOTP)) {
    const nextAttempts = Number(user.resetPasswordOTPAttempts || 0) + 1;
    user.resetPasswordOTPAttempts = nextAttempts >= OTP_MAX_ATTEMPTS ? 0 : nextAttempts;
    if (nextAttempts >= OTP_MAX_ATTEMPTS) {
      user.resetPasswordOTP = null;
      user.resetPasswordOTPExpires = null;
    }
    saveStore();
    return res.status(nextAttempts >= OTP_MAX_ATTEMPTS ? 429 : 400).json({ success: false, message: "Invalid reset OTP." });
  }
  return res.json({ success: true, message: "Reset OTP verified successfully." });
});

offlineRouter.post("/auth/reset-password", async (req, res) => {
  const { email, otp, newPassword, confirmPassword } = req.body || {};
  if (!email || !otp || !newPassword || !confirmPassword) {
    return res.status(400).json({ success: false, message: "All fields are required." });
  }
  if (newPassword !== confirmPassword) {
    return res.status(400).json({ success: false, message: "Passwords do not match." });
  }
  if (String(newPassword).length < 6) {
    return res.status(400).json({ success: false, message: "Password must be at least 6 characters." });
  }
  const normalized = String(email).trim().toLowerCase();
  const user = store.users.find((u) => u.email === normalized);
  if (!user) {
    return res.status(404).json({ success: false, message: "User not found." });
  }
  const confirmExpMs = typeof user.resetPasswordOTPExpires === "number" ? user.resetPasswordOTPExpires : new Date(user.resetPasswordOTPExpires).getTime();
  if (!user.resetPasswordOTP || !Number.isFinite(confirmExpMs) || Date.now() > confirmExpMs) {
    return res.status(400).json({ success: false, message: "Reset OTP is missing or expired." });
  }
  if (!verifyOtpHash(normalized, otp, "reset", user.resetPasswordOTP)) {
    return res.status(400).json({ success: false, message: "Invalid reset OTP." });
  }
  user.password = await bcrypt.hash(String(newPassword), 10);
  user.resetPasswordOTP = null;
  user.resetPasswordOTPExpires = null;
  user.resetPasswordOTPAttempts = 0;
  saveStore();
  return res.json({ success: true, message: "Password reset successfully." });
});

// ---------- PUBLIC ----------
offlineRouter.get("/public/site-settings", (_req, res) => {
  res.json({ success: true, settings: store.siteSettings });
});

offlineRouter.get("/public/home-stats", (_req, res) => {
  res.json({
    success: true,
    statistics: {
      students: store.users.filter((u) => u.role === "student" && u.isActive !== false).length,
      recruiters: store.users.filter((u) => u.role === "recruiter" && u.isActive !== false).length,
      placementDrives: store.drives.filter((d) => d.isActive !== false).length,
      applications: store.applications.length,
    },
  });
});

offlineRouter.get("/public/placement-highlights", (_req, res) => {
  res.json({
    success: true,
    highlights: {
      stories: store.successStories.filter((s) => s.isPublished && s.isVerified).slice(0, 3),
      openDrives: store.drives.filter((d) => d.isActive !== false && d.status === "Open").length,
      completedDrives: store.drives.filter((d) => ["Closed", "Completed"].includes(d.status)).length,
    },
  });
});

offlineRouter.get("/public/placement-drives", (req, res) => {
  const keyword = String(req.query.keyword || "").trim().toLowerCase();
  const location = String(req.query.location || "").trim().toLowerCase();
  const industry = String(req.query.industry || "").trim().toLowerCase();
  const jobType = String(req.query.jobType || "").trim().toLowerCase();
  const drives = store.drives.filter((d) => {
    if (d.isActive === false || !["Open", "Upcoming"].includes(d.status)) return false;
    if (keyword) {
      const hay = `${d.companyName} ${d.industry || ""} ${d.jobRole} ${d.description} ${(d.skills || []).join(" ")}`.toLowerCase();
      if (!hay.includes(keyword)) return false;
    }
    if (location && !String(d.location || "").toLowerCase().includes(location)) return false;
    if (industry && industry !== "all" && !String(d.industry || "").toLowerCase().includes(industry)) return false;
    if (jobType && jobType !== "all" && String(d.jobType || d.opportunityType || "").toLowerCase() !== jobType) return false;
    return true;
  });
  res.json({ success: true, count: drives.length, drives });
});

offlineRouter.get("/public/recruiters", (_req, res) => {
  const recruiters = store.users.filter((u) => u.role === "recruiter" && u.isActive !== false).map((u) => ({ _id: u._id, name: u.name }));
  res.json({ success: true, count: recruiters.length, recruiters });
});

offlineRouter.get("/public/locations", (_req, res) => {
  const locations = [...new Set(store.drives.map((d) => d.location).filter(Boolean))].sort();
  res.json({ success: true, locations });
});

offlineRouter.get("/public/companies", (_req, res) => {
  const companies = [...new Set(store.drives.map((d) => d.companyName).filter(Boolean))].sort();
  res.json({ success: true, companies });
});

offlineRouter.post("/public/enquiries", (req, res) => {
  const { name = "", email = "", phone = "", subject = "General Enquiry", message = "" } = req.body || {};
  if (!name.trim() || !email.trim() || String(message).trim().length < 10) {
    return res.status(400).json({ success: false, message: "Please provide a valid name, email, subject and a message of at least 10 characters." });
  }
  const enquiry = {
    _id: newObjectId(),
    name: name.trim(),
    email: email.trim().toLowerCase(),
    phone: phone.trim(),
    subject: subject.trim(),
    message: message.trim(),
    status: "New",
    emailHistory: [],
    createdAt: new Date().toISOString(),
  };
  store.enquiries.unshift(enquiry);
  saveStore();
  res.status(201).json({ success: true, message: "Your enquiry has been received and saved.", enquiryId: enquiry._id });
});

// ---------- ANNOUNCEMENTS ----------
offlineRouter.get("/announcements", (_req, res) => {
  const now = Date.now();
  const announcements = store.announcements.filter((n) => {
    if (!n.isPublished) return false;
    if (n.startsAt && new Date(n.startsAt).getTime() > now) return false;
    if (n.expiresAt && new Date(n.expiresAt).getTime() < now) return false;
    return true;
  });
  res.json({ success: true, announcements });
});
offlineRouter.get("/announcements/manage", requireAuth, requireRole("admin"), (_req, res) => {
  res.json({ success: true, announcements: store.announcements });
});
offlineRouter.post("/announcements", requireAuth, requireRole("admin"), (req, res) => {
  const { title, message, content, category = "general", targetAudience = "all", isPinned = false, authorName = "Placement Management System", startsAt, expiresAt, isPublished = true } = req.body || {};
  const msg = message || content;
  if (!title?.trim() || !msg?.trim()) return res.status(400).json({ success: false, message: "Title and message are required." });
  const notice = { _id: newObjectId(), title: title.trim(), message: msg.trim(), category, targetAudience, isPinned: Boolean(isPinned), authorName, startsAt: startsAt || new Date().toISOString(), expiresAt: expiresAt || null, isPublished: Boolean(isPublished), createdAt: new Date().toISOString() };
  store.announcements.unshift(notice);
  if (notice.isPublished) {
    const allowedRoles = targetAudience === "students" ? ["student"] : targetAudience === "recruiters" ? ["recruiter"] : ["student", "recruiter", "admin"];
    store.users
      .filter((u) => u.isActive !== false && allowedRoles.includes(u.role))
      .forEach((u) => {
        const notif = {
          _id: newObjectId(),
          userId: String(u._id),
          title: `Notice: ${notice.title}`,
          message: notice.message,
          type: "announcement",
          relatedEntityId: notice._id,
          isRead: false,
          createdAt: new Date().toISOString(),
        };
        store.notifications.unshift(notif);
        req.app?.get("io")?.to(`user:${u._id}`).emit("notification:new", notif);
      });
  }
  saveStore();
  res.status(201).json({ success: true, notice });
});
offlineRouter.patch("/announcements/:id", requireAuth, requireRole("admin"), (req, res) => {
  const idx = store.announcements.findIndex((n) => String(n._id) === String(req.params.id));
  if (idx === -1) return res.status(404).json({ success: false, message: "Notice not found." });
  const wasPublished = Boolean(store.announcements[idx].isPublished);
  store.announcements[idx] = { ...store.announcements[idx], ...req.body, message: req.body.message || req.body.content || store.announcements[idx].message };
  const notice = store.announcements[idx];
  if (!wasPublished && notice.isPublished) {
    const audience = notice.targetAudience || "all";
    const allowedRoles = audience === "students" ? ["student"] : audience === "recruiters" ? ["recruiter"] : ["student", "recruiter", "admin"];
    store.users
      .filter((u) => u.isActive !== false && allowedRoles.includes(u.role))
      .forEach((u) => {
        const notif = {
          _id: newObjectId(),
          userId: String(u._id),
          title: `Notice: ${notice.title}`,
          message: notice.message,
          type: "announcement",
          relatedEntityId: notice._id,
          isRead: false,
          createdAt: new Date().toISOString(),
        };
        store.notifications.unshift(notif);
        req.app?.get("io")?.to(`user:${u._id}`).emit("notification:new", notif);
      });
  }
  saveStore();
  res.json({ success: true, notice });
});
offlineRouter.delete("/announcements/:id", requireAuth, requireRole("admin"), (req, res) => {
  const idx = store.announcements.findIndex((n) => String(n._id) === String(req.params.id));
  if (idx === -1) return res.status(404).json({ success: false, message: "Notice not found." });
  store.announcements.splice(idx, 1);
  saveStore();
  res.json({ success: true, message: "Notice deleted." });
});

// ---------- RESOURCES ----------
offlineRouter.get("/resources", (_req, res) => {
  res.json({ success: true, resources: store.resources.filter((r) => r.isPublished) });
});
offlineRouter.get("/resources/my-progress", requireAuth, (req, res) => {
  const progress = store.resourceProgress.filter((p) => String(p.userId) === req.userId);
  res.json({ success: true, progress });
});
offlineRouter.put("/resources/:id/progress", requireAuth, (req, res) => {
  const resource = store.resources.find((r) => String(r._id) === String(req.params.id) && r.isPublished);
  if (!resource) return res.status(404).json({ success: false, message: "Published resource not found." });
  let entry = store.resourceProgress.find((p) => String(p.userId) === req.userId && String(p.resourceId) === String(resource._id));
  if (!entry) {
    entry = { _id: newObjectId(), userId: req.userId, resourceId: String(resource._id), bookmarked: false, completed: false };
    store.resourceProgress.push(entry);
  }
  if (typeof req.body?.bookmarked === "boolean") entry.bookmarked = req.body.bookmarked;
  if (typeof req.body?.completed === "boolean") entry.completed = req.body.completed;
  saveStore();
  res.json({ success: true, progress: entry });
});
offlineRouter.get("/resources/manage/all", requireAuth, requireRole("admin"), (_req, res) => {
  res.json({ success: true, resources: store.resources });
});
offlineRouter.post("/resources/upload", requireAuth, requireRole("admin"), upload.single("file"), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ success: false, message: "Choose a PDF or DOCX file to upload." });
    const cloudStatus = cloudinary.getCloudinaryStatus();
    if (!cloudStatus.configured) {
      return res.status(503).json({
        success: false,
        message: cloudStatus.issues[0] || "Cloudinary is not configured. Add the three CLOUDINARY environment secrets.",
      });
    }
    const uploaded = await new Promise((resolve, reject) => {
      const stream = cloudinary.uploader.upload_stream(
        {
          resource_type: "raw",
          folder: "kmv-placement-resources",
          public_id: `${Date.now()}-${req.file.originalname.replace(/[^a-zA-Z0-9._-]/g, "-")}`,
        },
        (error, result) => (error ? reject(error) : resolve(result))
      );
      streamifier.createReadStream(req.file.buffer).pipe(stream);
    });
    const { title, description = "", category, isPublished = "false" } = req.body;
    if (!title || !category) {
      return res.status(400).json({ success: false, message: "Resource title and category are required." });
    }
    const resource = {
      _id: newObjectId(),
      title: String(title).trim(),
      description: String(description || "").trim(),
      category: String(category).trim(),
      fileType: req.file.mimetype,
      fileSize: `${(req.file.size / 1024 / 1024).toFixed(2)} MB`,
      fileUrl: uploaded.secure_url,
      downloadCount: 0,
      isPublished: isPublished === "true" || isPublished === true,
      createdBy: req.userId,
      createdAt: new Date().toISOString(),
    };
    store.resources.unshift(resource);
    saveStore();
    return res.status(201).json({ success: true, resource });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message || "Resource upload failed." });
  }
});
offlineRouter.post("/resources", requireAuth, requireRole("admin"), (req, res) => {
  const resource = { _id: newObjectId(), ...req.body, createdAt: new Date().toISOString() };
  store.resources.unshift(resource);
  saveStore();
  res.status(201).json({ success: true, resource });
});
offlineRouter.patch("/resources/:id", requireAuth, requireRole("admin"), (req, res) => {
  const idx = store.resources.findIndex((r) => String(r._id) === String(req.params.id));
  if (idx === -1) return res.status(404).json({ success: false, message: "Resource not found." });
  store.resources[idx] = { ...store.resources[idx], ...req.body };
  saveStore();
  res.json({ success: true, resource: store.resources[idx] });
});
offlineRouter.delete("/resources/:id", requireAuth, requireRole("admin"), (req, res) => {
  const idx = store.resources.findIndex((r) => String(r._id) === String(req.params.id));
  if (idx === -1) return res.status(404).json({ success: false, message: "Resource not found." });
  store.resources.splice(idx, 1);
  saveStore();
  res.json({ success: true, message: "Resource deleted." });
});

// ---------- SUCCESS STORIES ----------
offlineRouter.get("/success-stories", (_req, res) => {
  res.json({ success: true, stories: store.successStories.filter((s) => s.isPublished && s.isVerified) });
});
offlineRouter.get("/success-stories/manage/all", requireAuth, requireRole("admin"), (_req, res) => {
  res.json({ success: true, stories: store.successStories });
});
offlineRouter.post("/success-stories", requireAuth, requireRole("admin"), (req, res) => {
  const story = { _id: newObjectId(), ...req.body, isVerified: false, isPublished: false, createdAt: new Date().toISOString() };
  store.successStories.unshift(story);
  saveStore();
  res.status(201).json({ success: true, story });
});
offlineRouter.patch("/success-stories/:id", requireAuth, requireRole("admin"), (req, res) => {
  const idx = store.successStories.findIndex((s) => String(s._id) === String(req.params.id));
  if (idx === -1) return res.status(404).json({ success: false, message: "Story not found." });
  store.successStories[idx] = { ...store.successStories[idx], ...req.body };
  saveStore();
  res.json({ success: true, story: store.successStories[idx] });
});
offlineRouter.delete("/success-stories/:id", requireAuth, requireRole("admin"), (req, res) => {
  const idx = store.successStories.findIndex((s) => String(s._id) === String(req.params.id));
  if (idx === -1) return res.status(404).json({ success: false, message: "Story not found." });
  store.successStories.splice(idx, 1);
  saveStore();
  res.json({ success: true, message: "Story deleted." });
});

// ---------- ADMIN ----------
offlineRouter.get("/admin/site-settings", requireAuth, requireRole("admin"), (_req, res) => {
  res.json({ success: true, settings: store.siteSettings });
});
offlineRouter.patch("/admin/site-settings", requireAuth, requireRole("admin"), (req, res) => {
  const allowed = ["institutionName", "address", "phonePrimary", "phoneSecondary", "email", "latitude", "longitude", "officialWebsite", "placementGallery"];
  for (const k of allowed) {
    if (req.body?.[k] !== undefined) store.siteSettings[k] = req.body[k];
  }
  saveStore();
  res.json({ success: true, settings: store.siteSettings, message: "Public website contact details updated." });
});

offlineRouter.get("/admin/stats", requireAuth, requireRole("admin"), (_req, res) => {
  const students = store.users.filter((u) => u.role === "student").length;
  const recruiters = store.users.filter((u) => u.role === "recruiter").length;
  const openDrives = store.drives.filter((d) => d.status === "Open" && d.isActive !== false).length;
  const selectedCount = store.applications.filter((a) => a.status === "Selected").length;
  res.json({
    success: true,
    totalStudents: students,
    totalRecruiters: recruiters,
    totalDrives: store.drives.length,
    openDrives,
    totalApplications: store.applications.length,
    selectedCount,
    placementRate: students ? Math.round((selectedCount / students) * 100) : 0,
    byStatus: [],
    companyWise: [],
    topCompanies: [],
  });
});

offlineRouter.get("/admin/dashboard", requireAuth, requireRole("admin"), (_req, res) => {
  const students = store.users.filter((u) => u.role === "student");
  const recruiters = store.users.filter((u) => u.role === "recruiter");
  res.json({
    success: true,
    statistics: {
      students: students.length,
      recruiters: recruiters.length,
      drives: store.drives.length,
      applications: store.applications.length,
      shortlisted: store.applications.filter((a) => a.status === "Shortlisted").length,
      selected: store.applications.filter((a) => a.status === "Selected").length,
      openDrives: store.drives.filter((d) => d.status === "Open" && d.isActive !== false).length,
    },
    recentApplications: store.applications.slice(0, 8),
    recentStudents: students.slice(0, 5).map(sanitizeUser),
  });
});

offlineRouter.get("/admin/students", requireAuth, requireRole("admin"), (_req, res) => {
  const students = store.users
    .filter((u) => u.role === "student")
    .map((u) => ({
      ...sanitizeUser(u),
      profile: store.studentProfiles.find((p) => String(p.user) === String(u._id)) || null,
    }));
  res.json({ success: true, students });
});

offlineRouter.get("/admin/recruiters", requireAuth, requireRole("admin"), (_req, res) => {
  const recruiters = store.users.filter((u) => u.role === "recruiter").map(sanitizeUser);
  res.json({ success: true, recruiters });
});

offlineRouter.get("/admin/email-status", requireAuth, requireRole("admin"), async (_req, res) => {
  try {
    const status = await verifyEmailConnection();
    return res.json({ success: true, ...status });
  } catch (error) {
    return res.json({ success: true, configured: false, verified: false, message: error.message });
  }
});

offlineRouter.get("/admin/integrations/health", requireAuth, requireRole("admin"), async (req, res) => {
  try {
    const { getFullIntegrationHealth } = require("./integrationHealthService");
    const checkEmail = String(req.query.checkEmail || "").toLowerCase() === "true";
    const checkCloudinary = String(req.query.checkCloudinary || "").toLowerCase() === "true";
    const health = await getFullIntegrationHealth({ checkEmail, checkCloudinary });
    return res.json({ success: true, ...health });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message || "Unable to load integration health." });
  }
});

offlineRouter.post("/admin/integrations/probe", requireAuth, requireRole("admin"), async (req, res) => {
  try {
    const { probeProvider } = require("./integrationHealthService");
    const providerId = String(req.body?.provider || "").trim().toLowerCase();
    if (!providerId) {
      return res.status(400).json({ success: false, message: "Specify a provider to test (openrouter, groq, gemini, openai)." });
    }
    const result = await probeProvider(providerId);
    return res.json({ success: true, result });
  } catch (error) {
    return res.status(error.statusCode || error.status || 400).json({
      success: false,
      message: error.message || "Provider probe failed.",
    });
  }
});

offlineRouter.post("/admin/recruiters", requireAuth, requireRole("admin"), async (req, res) => {
  const {
    name,
    email,
    phone = "",
    password,
    companyName = "",
    industry = "",
    location = "",
    contactPerson = "",
    designation = "",
    website = "",
    aboutCompany = "",
  } = req.body || {};
  if (!name || !email || !password) return res.status(400).json({ success: false, message: "Name, email and password are required." });
  if (String(password).length < 6) return res.status(400).json({ success: false, message: "Password must be at least 6 characters." });
  const normalized = String(email).trim().toLowerCase();
  if (store.users.some((u) => u.email === normalized)) {
    return res.status(409).json({ success: false, message: "An account with this email already exists." });
  }
  const recruiter = {
    _id: newObjectId(),
    name: name.trim(),
    email: normalized,
    phone: String(phone).trim(),
    password: await bcrypt.hash(String(password), 10),
    role: "recruiter",
    companyName: String(companyName).trim(),
    industry: String(industry).trim(),
    location: String(location).trim(),
    contactPerson: String(contactPerson || name).trim(),
    designation: String(designation).trim(),
    website: String(website).trim(),
    aboutCompany: String(aboutCompany).trim(),
    isActive: true,
    isEmailVerified: true,
    createdAt: new Date().toISOString(),
  };
  store.users.push(recruiter);
  saveStore();
  res.status(201).json({ success: true, message: "Recruiter created successfully.", recruiter: sanitizeUser(recruiter) });
});

offlineRouter.patch("/admin/users/:userId/status", requireAuth, requireRole("admin"), (req, res) => {
  const user = findUserById(req.params.userId);
  if (!user) return res.status(404).json({ success: false, message: "User not found." });
  if (String(user._id) === String(req.user._id)) {
    return res.status(400).json({ success: false, message: "You cannot deactivate your own admin account." });
  }
  user.isActive = !user.isActive;
  saveStore();
  res.json({ success: true, message: `User ${user.isActive ? "activated" : "deactivated"} successfully.`, user: { id: user._id, isActive: user.isActive } });
});

offlineRouter.get("/admin/drives", requireAuth, requireRole("admin"), (_req, res) => {
  res.json({ success: true, drives: store.drives });
});
offlineRouter.post("/admin/drives", requireAuth, requireRole("admin"), (req, res) => {
  const drive = {
    _id: newObjectId(),
    companyName: req.body.companyName,
    industry: req.body.industry || "",
    jobRole: req.body.jobRole,
    description: req.body.description || "",
    location: req.body.location || "Jalandhar",
    jobType: req.body.jobType || "Full-time",
    opportunityType: req.body.opportunityType || req.body.jobType || "Full-time",
    package: req.body.package || "",
    eligibleCourses: Array.isArray(req.body.eligibleCourses) ? req.body.eligibleCourses : [],
    eligibleDepartments: Array.isArray(req.body.eligibleDepartments)
      ? req.body.eligibleDepartments
      : String(req.body.eligibleDepartments || "").split(",").map((item) => item.trim()).filter(Boolean),
    graduationYear: req.body.graduationYear ? Number(req.body.graduationYear) : null,
    academicYear: String(req.body.academicYear || "").trim(),
    minCGPA: Number(req.body.minCGPA || 0),
    maxBacklogs: Number(req.body.maxBacklogs ?? 0),
    eligibility: req.body.eligibility || "",
    skills: Array.isArray(req.body.skills) ? req.body.skills : [],
    applicationDeadline: req.body.applicationDeadline || null,
    driveDate: req.body.driveDate || null,
    status: req.body.status || "Open",
    isActive: true,
    createdAt: new Date().toISOString(),
  };
  store.drives.unshift(drive);
  saveStore();
  res.status(201).json({ success: true, message: "Placement drive created successfully.", drive });
});
offlineRouter.put("/admin/drives/:driveId", requireAuth, requireRole("admin"), (req, res) => {
  const idx = store.drives.findIndex((d) => String(d._id) === String(req.params.driveId));
  if (idx === -1) return res.status(404).json({ success: false, message: "Placement drive not found." });
  store.drives[idx] = { ...store.drives[idx], ...req.body };
  saveStore();
  res.json({ success: true, message: "Placement drive updated.", drive: store.drives[idx] });
});
offlineRouter.delete("/admin/drives/:driveId", requireAuth, requireRole("admin"), (req, res) => {
  const idx = store.drives.findIndex((d) => String(d._id) === String(req.params.driveId));
  if (idx === -1) return res.status(404).json({ success: false, message: "Placement drive not found." });
  store.drives.splice(idx, 1);
  saveStore();
  res.json({ success: true, message: "Placement drive deleted successfully." });
});

offlineRouter.get("/admin/applications", requireAuth, requireRole("admin"), (_req, res) => {
  const enriched = store.applications.map((item) => {
    const sid = item.studentId?._id || item.studentId;
    const profile = store.studentProfiles.find((p) => String(p.user) === String(sid));
    return {
      ...item,
      id: String(item._id),
      studentProfile: profile ? { ...profile, cgpa: profile.currentCGPA, skills: profile.technicalSkills || [] } : null,
    };
  });
  res.json({ success: true, applications: enriched });
});
offlineRouter.patch("/admin/applications/:applicationId/status", requireAuth, requireRole("admin"), (req, res) => {
  const appItem = store.applications.find((a) => String(a._id) === String(req.params.applicationId));
  if (!appItem) return res.status(404).json({ success: false, message: "Application not found." });
  const statusAliases = { under_review: "Under Review", shortlisted: "Shortlisted", assessment_round: "Written Test", interview_scheduled: "Technical Interview", selected: "Selected", rejected: "Rejected" };
  appItem.status = statusAliases[req.body.status] || req.body.status || appItem.status;
  if (req.body.note !== undefined) appItem.recruiterFeedback = String(req.body.note);
  saveStore();
  res.json({ success: true, message: "Application status updated.", application: appItem });
});

offlineRouter.get("/admin/enquiries", requireAuth, requireRole("admin"), (_req, res) => {
  res.json({ success: true, enquiries: store.enquiries });
});
offlineRouter.post("/admin/enquiries", requireAuth, requireRole("admin"), (req, res) => {
  const name = String(req.body?.name || "").trim();
  const email = String(req.body?.email || "").trim().toLowerCase();
  const phone = String(req.body?.phone || "").trim();
  const subject = String(req.body?.subject || "General Enquiry").trim();
  const message = String(req.body?.message || "").trim();
  const allowedStatuses = ["New", "In Progress", "Replied", "Resolved"];
  const status = allowedStatuses.includes(req.body?.status) ? req.body.status : "New";
  const adminNotes = String(req.body?.adminNotes || "").slice(0, 3000);
  if (!name || !email || !/^\S+@\S+\.\S+$/.test(email) || !subject || message.length < 10) {
    return res.status(400).json({ success: false, message: "Please provide a valid name, email, subject and a message of at least 10 characters." });
  }
  const enquiry = {
    _id: newObjectId(),
    name,
    email,
    phone,
    subject,
    message,
    status,
    adminNotes,
    handledBy: req.userId,
    emailHistory: [],
    createdAt: new Date().toISOString(),
  };
  store.enquiries.unshift(enquiry);
  saveStore();
  res.status(201).json({ success: true, enquiry });
});
offlineRouter.patch("/admin/enquiries/:enquiryId", requireAuth, requireRole("admin"), (req, res) => {
  const idx = store.enquiries.findIndex((e) => String(e._id) === String(req.params.enquiryId));
  if (idx === -1) return res.status(404).json({ success: false, message: "Enquiry not found." });
  store.enquiries[idx] = { ...store.enquiries[idx], ...req.body };
  saveStore();
  res.json({ success: true, enquiry: store.enquiries[idx] });
});
offlineRouter.post("/admin/enquiries/:enquiryId/reply", requireAuth, requireRole("admin"), async (req, res) => {
  const enquiry = store.enquiries.find((e) => String(e._id) === String(req.params.enquiryId));
  if (!enquiry) return res.status(404).json({ success: false, message: "Enquiry not found." });
  const subject = String(req.body.subject || "").trim();
  const body = String(req.body.body || "").trim();
  if (!subject || !body) return res.status(400).json({ success: false, message: "Subject and reply body are required." });
  try {
    const delivery = await sendEmail({ to: enquiry.email, subject, text: body, replyTo: req.user.email });
    enquiry.emailHistory.push({ senderId: req.user._id, senderName: req.user.name, senderRole: req.user.role, to: enquiry.email, subject, body, status: "sent", provider: delivery.provider, sentAt: new Date().toISOString() });
    enquiry.status = "Replied";
    saveStore();
    return res.json({ success: true, message: "Reply sent successfully.", enquiry });
  } catch (mailError) {
    return res.status(502).json({ success: false, message: `Reply was not sent: ${mailError.message}`, enquiry });
  }
});
offlineRouter.delete("/admin/enquiries/:enquiryId", requireAuth, requireRole("admin"), (req, res) => {
  const idx = store.enquiries.findIndex((e) => String(e._id) === String(req.params.enquiryId));
  if (idx === -1) return res.status(404).json({ success: false, message: "Enquiry not found." });
  store.enquiries.splice(idx, 1);
  saveStore();
  res.json({ success: true, message: "Enquiry deleted." });
});
offlineRouter.get("/admin/knowledge", requireAuth, requireRole("admin"), (_req, res) => {
  res.json({ success: true, documents: store.knowledgeDocs });
});

// ---------- APTITUDE ----------
offlineRouter.get("/aptitude/admin/questions", requireAuth, requireRole("admin"), (_req, res) => {
  res.json({ success: true, questions: store.aptitudeQuestions });
});
offlineRouter.post("/aptitude/admin/questions", requireAuth, requireRole("admin"), (req, res) => {
  const q = { _id: newObjectId(), ...req.body, createdAt: new Date().toISOString() };
  store.aptitudeQuestions.unshift(q);
  saveStore();
  res.status(201).json({ success: true, question: q });
});
offlineRouter.patch("/aptitude/admin/questions/:id", requireAuth, requireRole("admin"), (req, res) => {
  const idx = store.aptitudeQuestions.findIndex((q) => String(q._id) === String(req.params.id));
  if (idx === -1) return res.status(404).json({ success: false, message: "Question not found." });
  store.aptitudeQuestions[idx] = { ...store.aptitudeQuestions[idx], ...req.body };
  saveStore();
  res.json({ success: true, question: store.aptitudeQuestions[idx] });
});
offlineRouter.delete("/aptitude/admin/questions/:id", requireAuth, requireRole("admin"), (req, res) => {
  const idx = store.aptitudeQuestions.findIndex((q) => String(q._id) === String(req.params.id));
  if (idx === -1) return res.status(404).json({ success: false, message: "Question not found." });
  store.aptitudeQuestions.splice(idx, 1);
  saveStore();
  res.json({ success: true, message: "Question deleted." });
});
offlineRouter.get("/aptitude/questions", requireAuth, (req, res) => {
  const category = String(req.query.category || "All").trim();
  const limit = Math.min(30, Math.max(1, Number(req.query.limit) || 10));
  let pool = store.aptitudeQuestions.filter((q) => q.isPublished !== false);
  if (category && category !== "All") {
    pool = pool.filter((q) => q.category === category);
  }
  const shuffled = [...pool].sort(() => Math.random() - 0.5).slice(0, limit);
  const safeQuestions = shuffled.map((q) => ({
    _id: q._id,
    category: q.category,
    difficulty: q.difficulty,
    question: q.question,
    options: q.options,
  }));
  res.json({ success: true, questions: safeQuestions });
});
offlineRouter.post("/aptitude/submit", requireAuth, (req, res) => {
  const answers = req.body?.answers;
  if (!answers || typeof answers !== "object" || Array.isArray(answers)) {
    return res.status(400).json({ success: false, message: "Submitted answers are required." });
  }
  const requestedIds = Array.isArray(req.body?.questionIds) && req.body.questionIds.length
    ? req.body.questionIds.map(String)
    : Object.keys(answers).map(String);

  const qMap = new Map(
    store.aptitudeQuestions
      .filter((q) => q.isPublished !== false)
      .map((q) => [String(q._id), q])
  );
  const orderedQuestions = requestedIds.map((id) => qMap.get(id)).filter(Boolean);
  if (!orderedQuestions.length) {
    return res.status(400).json({ success: false, message: "No valid questions were submitted." });
  }

  let score = 0;
  let answeredCount = 0;
  const review = orderedQuestions.map((q) => {
    const raw = answers[String(q._id)];
    const hasAnswer = raw !== undefined && raw !== null && raw !== "";
    const selected = hasAnswer ? Number(raw) : null;
    if (Number.isInteger(selected)) answeredCount++;
    const correct = Number.isInteger(selected) && selected === Number(q.correctAnswer);
    if (correct) score++;
    return {
      questionId: q._id,
      question: q.question,
      category: q.category,
      options: q.options,
      selectedAnswer: Number.isInteger(selected) ? selected : null,
      correctAnswer: Number(q.correctAnswer),
      isCorrect: correct,
      explanation: q.explanation || "",
    };
  });

  const totalMarks = orderedQuestions.length;
  const wrongCount = Math.max(0, answeredCount - score);
  const unansweredCount = Math.max(0, totalMarks - answeredCount);
  const percentage = totalMarks ? Math.round((score / totalMarks) * 100) : 0;

  const attempt = {
    _id: newObjectId(),
    id: undefined,
    studentId: req.userId,
    testType: "aptitude",
    title: req.body?.title || "Aptitude Practice",
    score,
    totalMarks,
    percentage,
    correctCount: score,
    wrongCount,
    unansweredCount,
    completedAt: new Date().toISOString(),
    review,
    details: {
      review,
      correctCount: score,
      wrongCount,
      unansweredCount,
      category: req.body?.category || "All",
      durationSeconds: Number(req.body?.durationSeconds) || 0,
    },
  };
  attempt.id = attempt._id;
  store.aptitudeAttempts.unshift(attempt);
  saveStore();
  return res.status(201).json({ success: true, attempt });
});
offlineRouter.get("/aptitude/history", requireAuth, (req, res) => {
  res.json({ success: true, attempts: store.aptitudeAttempts.filter((a) => String(a.studentId) === req.userId) });
});

// ---------- STAFF MAIL & NOTIFICATIONS ----------
offlineRouter.get("/staff-mail/status", requireAuth, requireRole("admin", "recruiter"), async (_req, res) => {
  try {
    const status = await verifyEmailConnection();
    return res.json({ success: true, ...status });
  } catch (error) {
    return res.json({ success: true, configured: false, verified: false, message: error.message });
  }
});
function getOfflineStaffRecipientIds(user) {
  if (user.role === "admin") {
    return store.users.filter((u) => u.role === "student" && u.isActive !== false).map((u) => String(u._id));
  }
  const myDriveIds = new Set(
    store.drives.filter((d) => String(d.recruiter || d.createdBy || "") === String(user._id)).map((d) => String(d._id))
  );
  return [
    ...new Set(
      store.applications
        .filter((a) => myDriveIds.has(String(a.driveId?._id || a.driveId || "")))
        .map((a) => String(a.studentId?._id || a.studentId || ""))
        .filter(Boolean)
    ),
  ];
}
offlineRouter.get("/staff-mail/recipients", requireAuth, requireRole("admin", "recruiter"), (req, res) => {
  const allowedIds = new Set(getOfflineStaffRecipientIds(req.user));
  const students = store.users
    .filter((u) => u.role === "student" && u.isActive !== false && allowedIds.has(String(u._id)))
    .map((u) => {
      const profile = store.studentProfiles.find((p) => String(p.user) === String(u._id));
      return {
        ...sanitizeUser(u),
        course: u.course || profile?.course || "",
        semester: u.semester || profile?.semester || "",
      };
    });
  res.json({ success: true, students });
});
offlineRouter.get("/staff-mail/history", requireAuth, requireRole("admin", "recruiter"), (req, res) => {
  const emails =
    req.user.role === "admin"
      ? store.staffEmails
      : store.staffEmails.filter((item) => String(item.senderId) === req.userId);
  res.json({ success: true, emails });
});
offlineRouter.post("/staff-mail/send", requireAuth, requireRole("admin", "recruiter"), async (req, res) => {
  try {
    const recipientIds = Array.isArray(req.body?.recipientIds) ? [...new Set(req.body.recipientIds.map(String))] : [];
    const subject = String(req.body?.subject || "").trim();
    const body = String(req.body?.body || "").trim();
    if (!recipientIds.length || recipientIds.length > 50) {
      return res.status(400).json({ success: false, message: "Select between 1 and 50 student recipients." });
    }
    if (!subject || subject.length > 180 || body.length < 2 || body.length > 10000) {
      return res.status(400).json({ success: false, message: "Enter a subject (up to 180 characters) and message (2–10,000 characters)." });
    }
    const allowedSet = new Set(getOfflineStaffRecipientIds(req.user));
    if (recipientIds.some((id) => !allowedSet.has(id))) {
      return res.status(403).json({ success: false, message: "You can email only students permitted for your account. Recruiters can contact applicants to their own drives." });
    }
    const students = store.users.filter((u) => u.role === "student" && u.isActive !== false && recipientIds.includes(String(u._id)));
    if (students.length !== recipientIds.length || students.some((s) => !s.email)) {
      return res.status(400).json({ success: false, message: "One or more selected students do not have an active email address." });
    }
    const results = [];
    for (const student of students) {
      try {
        const delivery = await sendEmail({
          to: student.email,
          subject,
          text: `${body}\n\nRegards,\n${req.user.name || (req.user.role === "admin" ? "Placement Cell" : "Recruitment Team")}\nPlacement Management System`,
          replyTo: req.user.email || undefined,
        });
        const log = {
          _id: newObjectId(),
          senderId: req.userId,
          senderRole: req.user.role,
          senderName: req.user.name || "",
          recipientId: String(student._id),
          recipientName: student.name,
          recipientEmail: student.email,
          subject,
          body,
          status: "sent",
          provider: delivery.provider,
          providerMessageId: delivery.messageId || "",
          createdAt: new Date().toISOString(),
        };
        store.staffEmails.unshift(log);
        results.push({ email: student.email, status: "sent", id: log._id });
      } catch (mailError) {
        const log = {
          _id: newObjectId(),
          senderId: req.userId,
          senderRole: req.user.role,
          senderName: req.user.name || "",
          recipientId: String(student._id),
          recipientName: student.name,
          recipientEmail: student.email,
          subject,
          body,
          status: "failed",
          errorMessage: String(mailError.message || "Email failed").slice(0, 500),
          createdAt: new Date().toISOString(),
        };
        store.staffEmails.unshift(log);
        results.push({
          email: student.email,
          status: "failed",
          message: mailError.message,
          errorCode: mailError.code || undefined,
          isDomainRestriction: Boolean(mailError.isDomainRestriction),
          statusCode: mailError.statusCode || mailError.status || 502,
        });
      }
    }
    saveStore();
    const sent = results.filter((row) => row.status === "sent").length;
    const firstFailure = results.find((row) => row.status === "failed");
    const message = sent > 0
      ? `${sent} of ${results.length} email(s) accepted by the configured provider.`
      : firstFailure?.message || `${sent} of ${results.length} email(s) accepted by the configured provider.`;
    const failureStatus = sent ? 200 : firstFailure?.statusCode || 502;
    return res.status(failureStatus).json({
      success: sent > 0,
      message,
      sent,
      failed: results.length - sent,
      errorCode: sent ? undefined : firstFailure?.errorCode,
      isDomainRestriction: sent ? false : Boolean(firstFailure?.isDomainRestriction),
      results,
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message || "Unable to send email." });
  }
});

offlineRouter.get("/notifications", requireAuth, (req, res) => {
  const status = String(req.query.status || "all").toLowerCase();
  const category = String(req.query.category || req.query.type || "").trim().toLowerCase();
  const search = String(req.query.search || "").trim().toLowerCase();
  const page = Math.max(1, parseInt(req.query.page, 10) || 1);
  const limit = Math.min(200, Math.max(1, parseInt(req.query.limit, 10) || 100));

  const userItems = store.notifications
    .filter((n) => String(n.userId) === req.userId)
    .sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));

  const totalCount = userItems.length;
  const unreadCount = userItems.filter((n) => !n.isRead).length;
  const readCount = Math.max(0, totalCount - unreadCount);

  let filtered = userItems;
  if (status === "unread") filtered = filtered.filter((n) => !n.isRead);
  else if (status === "read" || status === "history") filtered = filtered.filter((n) => Boolean(n.isRead));

  if (category && category !== "all") {
    filtered = filtered.filter((n) => String(n.type || "general").toLowerCase() === category);
  }
  if (search) {
    filtered = filtered.filter(
      (n) =>
        String(n.title || "").toLowerCase().includes(search) ||
        String(n.message || "").toLowerCase().includes(search) ||
        String(n.type || "").toLowerCase().includes(search)
    );
  }

  const totalFiltered = filtered.length;
  const totalPages = Math.max(1, Math.ceil(totalFiltered / limit));
  const start = (page - 1) * limit;
  const notifications = filtered.slice(start, start + limit);

  res.json({
    success: true,
    notifications,
    unreadCount,
    readCount,
    totalCount,
    filteredCount: totalFiltered,
    page,
    limit,
    totalPages,
    hasMore: page < totalPages,
  });
});
offlineRouter.patch("/notifications/read-all", requireAuth, (req, res) => {
  const nowIso = new Date().toISOString();
  let updatedCount = 0;
  store.notifications.forEach((n) => {
    if (String(n.userId) === req.userId && !n.isRead) {
      n.isRead = true;
      n.readAt = nowIso;
      updatedCount += 1;
    }
  });
  saveStore();
  res.json({
    success: true,
    updatedCount,
    message: "All notifications marked as read and preserved in your Notification History.",
  });
});
offlineRouter.patch("/notifications/:id/read", requireAuth, (req, res) => {
  const n = store.notifications.find((item) => String(item._id) === String(req.params.id) && String(item.userId) === req.userId);
  if (!n) return res.status(404).json({ success: false, message: "Notification not found." });
  n.isRead = true;
  n.readAt = n.readAt || new Date().toISOString();
  saveStore();
  res.json({ success: true, notification: n });
});
offlineRouter.delete("/notifications/:id", requireAuth, (req, res) => {
  const idx = store.notifications.findIndex((item) => String(item._id) === String(req.params.id) && String(item.userId) === req.userId);
  if (idx === -1) return res.status(404).json({ success: false, message: "Notification not found." });
  store.notifications.splice(idx, 1);
  saveStore();
  res.json({ success: true });
});

// ---------- STUDENT / RECRUITER / APPLICATIONS / CAREER / REMINDERS / RESUME ----------
offlineRouter.get("/student/profile", requireAuth, (req, res) => {
  const profile = store.studentProfiles.find((p) => String(p.user) === req.userId) || {
    user: req.userId,
    fullName: req.user.name,
    course: req.user.course || "",
    semester: req.user.semester || "",
    currentCGPA: "",
    technicalSkills: [],
    projects: [],
    certifications: [],
    profileCompletion: 20,
  };
  res.json({ success: true, profile });
});
offlineRouter.put("/student/profile", requireAuth, (req, res) => {
  let profile = store.studentProfiles.find((p) => String(p.user) === req.userId);
  if (!profile) {
    profile = { _id: newObjectId(), user: req.userId, profileHistory: [] };
    store.studentProfiles.push(profile);
  }
  const prevSnapshot = {
    updatedAt: profile.updatedAt || new Date().toISOString(),
    fullName: profile.fullName || req.user.name || "",
    phone: profile.phone || req.user.phone || "",
    collegeName: profile.collegeName || req.user.college || "",
    course: profile.course || "",
    semester: profile.semester || "",
    specialization: profile.specialization || "",
    graduationYear: profile.graduationYear ?? null,
    currentCGPA: profile.currentCGPA ?? null,
    tenthPercentage: profile.tenthPercentage ?? null,
    twelfthPercentage: profile.twelfthPercentage ?? null,
    graduationPercentage: profile.graduationPercentage ?? null,
    backlogs: profile.backlogs ?? 0,
    placementStatus: profile.placementStatus || "",
    technicalSkills: Array.isArray(profile.technicalSkills) ? [...profile.technicalSkills] : [],
    programmingLanguages: Array.isArray(profile.programmingLanguages) ? [...profile.programmingLanguages] : [],
    softSkills: Array.isArray(profile.softSkills) ? [...profile.softSkills] : [],
    professionalSummary: profile.professionalSummary || "",
    projectsCount: Array.isArray(profile.projects) ? profile.projects.length : 0,
    certificationsCount: Array.isArray(profile.certifications) ? profile.certifications.length : 0,
    resumeUrl: profile.resumeUrl || "",
  };

  Object.assign(profile, req.body, { user: req.userId });
  if (req.body?.fullName || req.body?.name) {
    profile.fullName = String(req.body.fullName || req.body.name).trim();
    req.user.name = profile.fullName;
  }
  if (req.body?.phone !== undefined) req.user.phone = String(req.body.phone).trim();
  if (req.body?.collegeName !== undefined || req.body?.college !== undefined) {
    profile.collegeName = String(req.body.collegeName ?? req.body.college ?? "").trim();
    req.user.college = profile.collegeName;
  }
  if (req.body?.course !== undefined) req.user.course = String(req.body.course).trim();
  if (req.body?.semester !== undefined) req.user.semester = String(req.body.semester).trim();
  profile.updatedAt = new Date().toISOString();

  const hasPrevious = Boolean(
    prevSnapshot.course ||
      prevSnapshot.collegeName ||
      prevSnapshot.currentCGPA !== null ||
      prevSnapshot.technicalSkills.length > 0 ||
      prevSnapshot.professionalSummary ||
      prevSnapshot.projectsCount > 0
  );
  const changed =
    hasPrevious &&
    (
      ["fullName", "phone", "collegeName", "course", "semester", "specialization", "graduationYear", "currentCGPA", "tenthPercentage", "twelfthPercentage", "graduationPercentage", "backlogs", "placementStatus", "professionalSummary", "resumeUrl"].some(
        (k) => String(prevSnapshot[k] ?? "") !== String(profile[k] ?? "")
      ) ||
      JSON.stringify(prevSnapshot.technicalSkills) !== JSON.stringify(profile.technicalSkills || []) ||
      JSON.stringify(prevSnapshot.programmingLanguages) !== JSON.stringify(profile.programmingLanguages || []) ||
      prevSnapshot.projectsCount !== (profile.projects?.length || 0) ||
      prevSnapshot.certificationsCount !== (profile.certifications?.length || 0)
    );
  if (changed) {
    const history = Array.isArray(profile.profileHistory) ? profile.profileHistory : [];
    history.push(prevSnapshot);
    profile.profileHistory = history.slice(-25);
  }

  saveStore();
  res.json({ success: true, profile });
});

offlineRouter.get("/student/history", requireAuth, requireRole("student"), (req, res) => {
  const profile = store.studentProfiles.find((p) => String(p.user) === req.userId) || null;
  const profileHistory = Array.isArray(profile?.profileHistory)
    ? [...profile.profileHistory].sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt))
    : [];

  const applications = store.applications
    .filter((a) => String(a.studentId?._id || a.studentId) === req.userId)
    .sort((a, b) => new Date(b.appliedAt || b.createdAt || 0) - new Date(a.appliedAt || a.createdAt || 0))
    .map((item) => {
      const drive =
        typeof item.driveId === "object" && item.driveId
          ? item.driveId
          : store.drives.find((d) => String(d._id) === String(item.driveId)) || item.drive || null;
      return {
        ...item,
        id: String(item._id),
        drive,
      };
    });

  const studioResumes = store.resumeStudios
    .filter((r) => String(r.studentId) === req.userId)
    .sort((a, b) => new Date(b.updatedAt || b.createdAt || 0) - new Date(a.updatedAt || a.createdAt || 0))
    .map((r) => ({ ...r, id: String(r._id) }));

  const uploadedResumes = store.uploadedResumes
    .filter((r) => String(r.user) === req.userId)
    .sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0))
    .map((r) => ({ ...r, id: String(r._id) }));

  const assessments = store.aptitudeAttempts
    .filter((a) => String(a.studentId) === req.userId)
    .sort((a, b) => new Date(b.completedAt || b.createdAt || 0) - new Date(a.completedAt || a.createdAt || 0))
    .slice(0, 50);

  const mockInterviews = store.mockInterviews
    .filter((m) => String(m.studentId) === req.userId)
    .sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0))
    .slice(0, 50);

  return res.json({
    success: true,
    history: {
      user: {
        id: req.userId,
        name: req.user.name,
        email: req.user.email,
        createdAt: req.user.createdAt,
      },
      profile: profile ? { ...profile, profileHistory } : null,
      profileHistory,
      applications,
      studioResumes,
      uploadedResumes,
      assessments,
      mockInterviews,
      codingSubmissions: [],
    },
  });
});
offlineRouter.get("/student/stats", requireAuth, (req, res) => {
  const apps = store.applications.filter((a) => String(a.studentId?._id || a.studentId) === req.userId);
  const profile = store.studentProfiles.find((p) => String(p.user) === req.userId);
  const shortlisted = apps.filter((a) => a.status === "Shortlisted").length;
  const interviews = apps.filter((a) => ["Technical Interview", "HR Interview"].includes(a.status)).length;
  const offers = apps.filter((a) => a.status === "Selected").length;
  res.json({
    success: true,
    stats: {
      totalApplications: apps.length,
      totalApplied: apps.length,
      shortlisted,
      shortlistedCount: shortlisted,
      interviews,
      interviewsScheduled: interviews,
      offers,
      offersReceived: offers,
      profileCompletion: Number(profile?.profileCompletion ?? 40),
    },
  });
});
offlineRouter.get("/student/applications", requireAuth, (req, res) => {
  res.json({ success: true, applications: store.applications.filter((a) => String(a.studentId?._id || a.studentId) === req.userId) });
});
offlineRouter.get("/student/assessments", requireAuth, (req, res) => {
  res.json({ success: true, assessments: store.aptitudeAttempts.filter((a) => String(a.studentId) === req.userId) });
});
offlineRouter.post("/student/assessments", requireAuth, (req, res) => {
  const attempt = { _id: newObjectId(), studentId: req.userId, ...req.body, completedAt: new Date().toISOString() };
  store.aptitudeAttempts.unshift(attempt);
  saveStore();
  res.status(201).json({ success: true, attempt });
});
offlineRouter.get("/applications/my-applications", requireAuth, (req, res) => {
  res.json({ success: true, applications: store.applications.filter((a) => String(a.studentId?._id || a.studentId) === req.userId) });
});
offlineRouter.post("/applications/apply/:driveId", requireAuth, (req, res) => {
  const drive = store.drives.find((d) => String(d._id) === String(req.params.driveId));
  if (!drive) return res.status(404).json({ success: false, message: "Placement drive not found." });
  const exists = store.applications.find((a) => String(a.studentId?._id || a.studentId) === req.userId && String(a.driveId?._id || a.driveId) === String(drive._id));
  if (exists) return res.status(409).json({ success: false, message: "You have already applied to this drive." });
  const application = {
    _id: newObjectId(),
    studentId: sanitizeUser(req.user),
    driveId: drive,
    drive,
    status: "Applied",
    createdAt: new Date().toISOString(),
  };
  store.applications.unshift(application);
  saveStore();
  res.status(201).json({ success: true, message: "Application submitted.", application });
});
offlineRouter.patch("/applications/:applicationId/schedule", requireAuth, requireRole("recruiter", "admin"), (req, res) => {
  const appItem = store.applications.find((a) => String(a._id) === String(req.params.applicationId));
  if (!appItem) return res.status(404).json({ success: false, message: "Application not found." });
  appItem.nextRound = {
    title: req.body.title || "Interview",
    round: req.body.round || "Technical Interview",
    date: req.body.date || "",
    time: req.body.time || "",
    meetLink: req.body.meetLink || "",
  };
  saveStore();
  res.json({ success: true, application: appItem });
});

offlineRouter.get("/recruiter/dashboard", requireAuth, requireRole("recruiter", "admin"), (req, res) => {
  const myDrives = store.drives.filter((d) => String(d.recruiter || d.createdBy || "") === req.userId);
  const myDriveIds = new Set(myDrives.map((d) => String(d._id)));
  const myApps = store.applications.filter((a) => myDriveIds.has(String(a.driveId?._id || a.driveId || "")));
  res.json({
    success: true,
    recruiter: sanitizeUser(req.user),
    statistics: {
      totalDrives: myDrives.length,
      openDrives: myDrives.filter((d) => d.status === "Open" && d.isActive !== false).length,
      totalApplications: myApps.length,
      shortlisted: myApps.filter((a) => a.status === "Shortlisted").length,
      selected: myApps.filter((a) => a.status === "Selected").length,
      interviewsScheduled: myApps.filter((a) => ["Technical Interview", "HR Interview"].includes(a.status)).length,
    },
    drives: myDrives.slice(0, 5),
    recentApplications: myApps.slice(0, 8),
  });
});
offlineRouter.get("/recruiter/profile", requireAuth, (req, res) => {
  res.json({ success: true, profile: sanitizeUser(req.user) });
});
offlineRouter.put("/recruiter/profile", requireAuth, (req, res) => {
  const allowed = ["name", "phone", "companyName", "industry", "website", "location", "contactPerson", "designation", "aboutCompany"];
  for (const field of allowed) {
    if (req.body?.[field] !== undefined) req.user[field] = String(req.body[field]).trim();
  }
  saveStore();
  res.json({ success: true, profile: sanitizeUser(req.user) });
});
offlineRouter.get("/recruiter/drives", requireAuth, (req, res) => {
  const myDrives = store.drives
    .filter((d) => String(d.recruiter || d.createdBy || "") === req.userId)
    .map((drive) => ({
      ...drive,
      applicants: store.applications.filter((a) => String(a.driveId?._id || a.driveId || "") === String(drive._id)).length,
    }));
  res.json({ success: true, drives: myDrives });
});
offlineRouter.post("/recruiter/drives", requireAuth, requireRole("recruiter", "admin"), (req, res) => {
  const drive = {
    _id: newObjectId(),
    recruiter: req.userId,
    createdBy: req.userId,
    industry: req.body.industry || req.user.industry || "",
    ...req.body,
    opportunityType: req.body.opportunityType || req.body.jobType || "Full-time",
    status: req.body.status || "Open",
    isActive: true,
    createdAt: new Date().toISOString(),
  };
  store.drives.unshift(drive);
  saveStore();
  res.status(201).json({ success: true, drive });
});
offlineRouter.put("/recruiter/drives/:id", requireAuth, requireRole("recruiter", "admin"), (req, res) => {
  const idx = store.drives.findIndex((d) => String(d._id) === String(req.params.id));
  if (idx === -1) return res.status(404).json({ success: false, message: "Drive not found." });
  store.drives[idx] = { ...store.drives[idx], ...req.body };
  saveStore();
  res.json({ success: true, drive: store.drives[idx] });
});
offlineRouter.get("/recruiter/applications", requireAuth, (req, res) => {
  const myDriveIds = new Set(
    store.drives
      .filter((d) => String(d.recruiter || d.createdBy || "") === req.userId)
      .map((d) => String(d._id))
  );
  const enriched = store.applications
    .filter((a) => myDriveIds.has(String(a.driveId?._id || a.driveId || "")))
    .map((item) => {
      const sid = item.studentId?._id || item.studentId;
      const profile = store.studentProfiles.find((p) => String(p.user) === String(sid));
      return {
        ...item,
        id: String(item._id),
        student: item.studentId,
        studentProfile: profile ? { ...profile, cgpa: profile.currentCGPA, skills: profile.technicalSkills || [] } : null,
      };
    });
  res.json({ success: true, applications: enriched });
});
offlineRouter.patch("/recruiter/applications/:id/status", requireAuth, requireRole("recruiter", "admin"), (req, res) => {
  const appItem = store.applications.find((a) => String(a._id) === String(req.params.id));
  if (!appItem) return res.status(404).json({ success: false, message: "Application not found." });
  const statusAliases = { under_review: "Under Review", shortlisted: "Shortlisted", assessment_round: "Written Test", interview_scheduled: "Technical Interview", selected: "Selected", rejected: "Rejected" };
  appItem.status = statusAliases[req.body.status] || req.body.status || appItem.status;
  if (req.body.note !== undefined) appItem.recruiterFeedback = String(req.body.note);
  saveStore();
  res.json({ success: true, application: appItem });
});

offlineRouter.get("/career/dashboard", requireAuth, (req, res) => {
  const tasks = store.careerTasks.filter((t) => String(t.studentId) === req.userId);
  const done = tasks.filter((t) => t.status === "Completed").length;
  const attempts = store.aptitudeAttempts.filter((a) => String(a.studentId) === req.userId);
  const interviews = store.mockInterviews.filter((m) => String(m.studentId) === req.userId);
  const profile = store.studentProfiles.find((p) => String(p.user) === req.userId);
  const profileScore = Number(profile?.profileCompletion ?? 40);
  const aptitudeScore = attempts.length ? Math.round(attempts.reduce((s, a) => s + (Number(a.percentage) || 0), 0) / attempts.length) : 0;
  const interviewScore = interviews.length ? Math.round(interviews.reduce((s, a) => s + (Number(a.evaluation?.score) || 0), 0) / interviews.length) : 0;
  res.json({
    success: true,
    dashboard: {
      readinessScore: Math.round(profileScore * 0.25 + Math.min(100, done * 10) * 0.2 + aptitudeScore * 0.2 + interviewScore * 0.2),
      profileCompletion: profileScore,
      taskCount: tasks.length,
      completedTasks: done,
      pendingTasks: tasks.filter((t) => t.status !== "Completed").length,
      taskProgress: tasks.length ? Math.round((done / tasks.length) * 100) : 0,
      currentStreak: 0,
      upcomingDeadlines: tasks.filter((t) => t.status !== "Completed" && t.dueDate).slice(0, 6),
      aptitudeAverage: aptitudeScore,
      interviewAverage: interviewScore,
      applicationCount: store.applications.filter((a) => String(a.studentId?._id || a.studentId) === req.userId).length,
      hasResumeDraft: Boolean(store.resumeDrafts[req.userId]),
      skills: profile?.technicalSkills || [],
      improveSkills: [],
      tasks,
      recentAssessments: attempts.slice(0, 5),
      recentInterviews: interviews.slice(0, 5),
      recentReports: store.careerReports.filter((r) => String(r.studentId) === req.userId).slice(0, 3),
    },
  });
});
offlineRouter.get("/career/recommendations", requireAuth, (_req, res) => res.json({ success: true, recommendations: store.drives }));
offlineRouter.get("/career/tasks", requireAuth, (req, res) => res.json({ success: true, tasks: store.careerTasks.filter((t) => String(t.studentId) === req.userId) }));
offlineRouter.post("/career/tasks", requireAuth, (req, res) => {
  const task = { _id: newObjectId(), studentId: req.userId, ...req.body, status: "Pending", createdAt: new Date().toISOString() };
  store.careerTasks.unshift(task);
  saveStore();
  res.status(201).json({ success: true, task });
});
offlineRouter.patch("/career/tasks/:id", requireAuth, (req, res) => {
  const idx = store.careerTasks.findIndex((t) => String(t._id) === String(req.params.id) && String(t.studentId) === req.userId);
  if (idx === -1) return res.status(404).json({ success: false, message: "Task not found." });
  store.careerTasks[idx] = { ...store.careerTasks[idx], ...req.body };
  saveStore();
  res.json({ success: true, task: store.careerTasks[idx] });
});
offlineRouter.delete("/career/tasks/:id", requireAuth, (req, res) => {
  const idx = store.careerTasks.findIndex((t) => String(t._id) === String(req.params.id) && String(t.studentId) === req.userId);
  if (idx !== -1) {
    store.careerTasks.splice(idx, 1);
    saveStore();
  }
  res.json({ success: idx !== -1 });
});
offlineRouter.get("/career/reports", requireAuth, (req, res) => res.json({ success: true, reports: store.careerReports.filter((r) => String(r.studentId) === req.userId) }));
offlineRouter.post("/career/guidance", requireAuth, async (req, res) => {
  try {
    const profile = store.studentProfiles.find((p) => String(p.user) === req.userId) || {};
    const role = String(req.body.targetRole || "").trim() || "Suitable entry-level roles";
    const guidance = await generateAIJson(
      "You are a realistic campus placement career counsellor. Use only supplied facts. Never invent qualifications or guaranteed jobs. Return JSON with summary, profileAnalysis, careerPaths (array of {role,reason}), strengths, skillsToImprove, missingSkills, plan30Days, plan60Days, plan90Days, nextActions.",
      JSON.stringify({ profile, targetRole: role })
    );
    const saved = { _id: newObjectId(), studentId: req.userId, targetRole: role, report: guidance, createdAt: new Date().toISOString() };
    store.careerReports.unshift(saved);
    saveStore();
    return res.status(201).json({ success: true, guidance, reportId: saved._id });
  } catch (error) {
    return res.status(error.statusCode || 502).json({ success: false, message: error.message || "Career guidance could not be generated." });
  }
});
offlineRouter.post("/career/skill-gap", requireAuth, async (req, res) => {
  try {
    const profile = store.studentProfiles.find((p) => String(p.user) === req.userId) || {};
    const role = String(req.body.targetRole || "").trim();
    if (!role) return res.status(400).json({ success: false, message: "Target role is required." });
    const result = await generateAIJson(
      "Compare the student profile to a typical entry-level version of the target role. Return JSON with presentSkills, improveSkills, missingSkills; each item has name, currentLevel, requiredLevel, priority, resourceTitle, practiceActivity.",
      JSON.stringify({ targetRole: role, student: profile })
    );
    return res.json({ success: true, skillGap: result });
  } catch (error) {
    return res.status(error.statusCode || 502).json({ success: false, message: error.message || "Skill gap analysis unavailable." });
  }
});

offlineRouter.post("/advanced/ask-ai", async (req, res) => {
  try {
    const question = req.body?.question || req.body?.prompt || req.body?.message || "";
    if (!question.trim()) return res.status(400).json({ success: false, message: "Please enter a question." });
    const result = await generateAIJson(
      'You are the AI Career Helper for Placement Management System, Kanya Maha Vidyalaya, Jalandhar. Return valid JSON: {"answer":"...","suggestions":["..."]}',
      question.trim()
    );
    return res.json({ success: true, answer: result.answer || "", suggestions: Array.isArray(result.suggestions) ? result.suggestions : [], data: result });
  } catch (error) {
    return res.status(error.statusCode || 502).json({ success: false, message: error.message || "AI Career Helper is temporarily unavailable." });
  }
});
offlineRouter.post("/advanced/mock-interview/evaluate", requireAuth, async (req, res) => {
  try {
    const { question, answer, role, interviewType, category, company } = req.body || {};
    if (!question || !answer) return res.status(400).json({ success: false, message: "Question and answer are required." });
    const evaluation = await evaluateMockInterviewAnswer({ question, answer, role, interviewType, category });
    const record = {
      _id: newObjectId(),
      studentId: req.userId,
      question,
      answer,
      category: (interviewType || category || "technical").toLowerCase().includes("hr") || (interviewType || category || "").toLowerCase().includes("behavior") ? "hr" : "technical",
      company: company || "",
      role: role || "General",
      evaluation,
      createdAt: new Date().toISOString(),
    };
    store.mockInterviews.unshift(record);
    saveStore();
    return res.json({ success: true, message: "Interview answer evaluated successfully.", evaluation, data: evaluation });
  } catch (error) {
    return res.status(error.statusCode || 502).json({ success: false, message: error.message || "Mock interview evaluation failed." });
  }
});
offlineRouter.get("/advanced/mock-interview/history", requireAuth, (req, res) => {
  const history = store.mockInterviews.filter((m) => String(m.studentId) === req.userId);
  res.json({ success: true, count: history.length, history, data: history });
});
offlineRouter.post("/advanced/coding/run", requireAuth, async (req, res) => {
  try {
    const { executeCode } = require("./codeExecutionService");
    const { sourceCode, code, languageId, language, stdin } = req.body || {};
    const finalSource = sourceCode ?? code ?? "";
    const finalLang = languageId ?? language ?? "";
    if (!String(finalSource).trim() || !finalLang) {
      return res.status(400).json({ success: false, message: "Source code and language ID are required." });
    }
    const judgeData = await executeCode({
      sourceCode: finalSource,
      language: typeof finalLang === "string" ? finalLang : undefined,
      languageId: finalLang,
      stdin: stdin || "",
    });
    return res.status(200).json({
      success: true,
      message: "Code execution completed.",
      result: judgeData,
      data: judgeData,
    });
  } catch (error) {
    return res.status(error.status || 502).json({
      success: false,
      message: error.message || "Unable to execute code.",
    });
  }
});
offlineRouter.get("/advanced/coding/history", requireAuth, (_req, res) => res.json({ success: true, history: [] }));

offlineRouter.get("/reminders", requireAuth, (req, res) => {
  const role = (req.user.role || "").toLowerCase();
  let rows = [];
  if (role === "student") {
    rows = store.reminders
      .filter((r) => ["admin", "recruiter"].includes(r.creatorRole) && (r.targetAudience === "all" || String(r.user) === req.userId))
      .map((r) => ({
        ...r,
        status: r.status === "completed" || (Array.isArray(r.completedBy) && r.completedBy.includes(req.userId)) ? "completed" : r.status,
      }));
  } else if (role === "recruiter") {
    rows = store.reminders.filter((r) => String(r.createdBy || r.user) === req.userId);
  } else if (role === "admin") {
    rows = store.reminders.filter((r) => ["admin", "recruiter"].includes(r.creatorRole));
  }
  res.json({ success: true, reminders: rows });
});
offlineRouter.post("/reminders", requireAuth, requireRole("admin", "recruiter"), (req, res) => {
  const title = String(req.body?.title || "").trim();
  const dueAt = new Date(req.body?.dueAt);
  if (!title || !Number.isFinite(dueAt.getTime())) {
    return res.status(400).json({ success: false, message: "A title and valid due date are required." });
  }
  const targetStudentId = req.body?.targetStudentId && req.body.targetStudentId !== "all" ? String(req.body.targetStudentId) : null;
  const reminder = {
    _id: newObjectId(),
    user: targetStudentId || req.userId,
    createdBy: req.userId,
    creatorRole: req.user.role,
    creatorName: req.user.name || (req.user.role === "admin" ? "Placement Cell" : "Recruiter"),
    companyName: req.user.companyName || "",
    targetAudience: targetStudentId ? "student" : "all",
    title,
    description: String(req.body?.description || "").trim(),
    dueAt: dueAt.toISOString(),
    status: "pending",
    completedBy: [],
    createdAt: new Date().toISOString(),
  };
  store.reminders.unshift(reminder);

  const senderLabel =
    req.user.role === "recruiter" && req.user.companyName
      ? `${req.user.companyName} (${req.user.name || "Recruiter"})`
      : req.user.name || "Placement Cell Admin";
  store.users
    .filter((u) => u.role === "student" && u.isActive !== false && (!targetStudentId || String(u._id) === targetStudentId))
    .forEach((s) => {
      const notif = {
        _id: newObjectId(),
        userId: String(s._id),
        title: `Reminder: ${title}`,
        message: `${senderLabel} scheduled a reminder for ${dueAt.toLocaleString()}.${reminder.description ? ` ${reminder.description}` : ""}`,
        type: "reminder",
        relatedEntityId: reminder._id,
        isRead: false,
        createdAt: new Date().toISOString(),
      };
      store.notifications.unshift(notif);
      req.app?.get("io")?.to(`user:${s._id}`).emit("notification:new", notif);
    });

  saveStore();
  res.status(201).json({ success: true, reminder });
});
offlineRouter.patch("/reminders/:id", requireAuth, (req, res) => {
  const r = store.reminders.find((item) => String(item._id) === String(req.params.id));
  if (!r) return res.status(404).json({ success: false, message: "Reminder not found." });
  if (req.user.role === "student") {
    if (!Array.isArray(r.completedBy)) r.completedBy = [];
    if (req.body?.status === "completed" && !r.completedBy.includes(req.userId)) {
      r.completedBy.push(req.userId);
      saveStore();
    }
    return res.json({ success: true, reminder: { ...r, status: "completed" } });
  }
  if (req.user.role !== "admin" && String(r.createdBy || r.user) !== req.userId) {
    return res.status(403).json({ success: false, message: "You can only update reminders you created." });
  }
  if (req.body?.title !== undefined) r.title = String(req.body.title).slice(0, 180);
  if (req.body?.description !== undefined) r.description = String(req.body.description);
  if (req.body?.dueAt !== undefined) {
    const d = new Date(req.body.dueAt);
    if (!Number.isFinite(d.getTime())) return res.status(400).json({ success: false, message: "Invalid due date." });
    r.dueAt = d.toISOString();
    r.status = "pending";
  }
  if (req.body?.status === "completed") r.status = "completed";
  saveStore();
  res.json({ success: true, reminder: r });
});
offlineRouter.delete("/reminders/:id", requireAuth, requireRole("admin", "recruiter"), (req, res) => {
  const idx = store.reminders.findIndex((r) => {
    if (String(r._id) !== String(req.params.id)) return false;
    return req.user.role === "admin" || String(r.createdBy || r.user) === req.userId;
  });
  if (idx !== -1) {
    store.reminders.splice(idx, 1);
    saveStore();
  }
  res.json({ success: idx !== -1 });
});
offlineRouter.get("/resume-draft", requireAuth, (req, res) =>
  res.json({ success: true, draft: { data: store.resumeDrafts[req.userId] || {} }, data: store.resumeDrafts[req.userId] || {} })
);
offlineRouter.put("/resume-draft", requireAuth, (req, res) => {
  store.resumeDrafts[req.userId] = req.body?.data || {};
  saveStore();
  res.json({ success: true, draft: { data: store.resumeDrafts[req.userId] }, data: store.resumeDrafts[req.userId] });
});

// ==================== RESUME STUDIO (OFFLINE STORE) ====================
offlineRouter.get("/resume-studio/shared/:token", (req, res) => {
  const doc = store.resumeStudios.find((r) => r.share?.enabled && r.share?.token === req.params.token);
  if (!doc || (doc.share.expiresAt && new Date(doc.share.expiresAt) < new Date())) {
    return res.status(404).json({ success: false, message: "This resume share link is invalid or expired." });
  }
  res.json({
    success: true,
    resume: { title: doc.title, template: doc.template, data: doc.data, creationMethod: doc.creationMethod },
    permissions: doc.share.permissions,
  });
});

offlineRouter.get("/resume-studio", requireAuth, (req, res) => {
  const resumes = store.resumeStudios
    .filter((r) => String(r.studentId) === req.userId)
    .sort((a, b) => new Date(b.updatedAt || b.createdAt) - new Date(a.updatedAt || a.createdAt))
    .map((r) => ({
      _id: r._id,
      title: r.title,
      template: r.template,
      creationMethod: r.creationMethod || "Self-Made",
      targetRole: r.targetRole || "",
      isDraft: Boolean(r.isDraft),
      sourceResumeId: r.sourceResumeId || null,
      version: r.version || 1,
      isDefault: Boolean(r.isDefault),
      latestAnalysis: r.latestAnalysis ? { estimatedAtsScore: r.latestAnalysis.estimatedAtsScore } : null,
      analysisHistory: r.analysisHistory || [],
      createdAt: r.createdAt,
      updatedAt: r.updatedAt,
    }));
  res.json({ success: true, resumes });
});

offlineRouter.post("/resume-studio", requireAuth, requireRole("student"), (req, res) => {
  const {
    title,
    data,
    template,
    creationMethod,
    targetRole,
    isDraft,
    sourceResumeId,
    latestAnalysis,
    referenceResumeData,
    versionNote,
  } = req.body || {};

  if (!data || typeof data !== "object" || Array.isArray(data)) {
    return res.status(400).json({ success: false, message: "Resume content is required." });
  }
  const normalized = normalizeStructuredResume(data);
  const effectiveTemplate = String(template || req.body?.templateId || normalized.style?.template || "ats-classic");
  const method = ["Self-Made", "AI-Generated", "AI-Improved", "Uploaded"].includes(creationMethod)
    ? creationMethod
    : "Self-Made";
  const now = new Date().toISOString();
  const cleanTitle = String(title || "My Resume").trim().slice(0, 120) || "My Resume";

  const doc = {
    _id: newObjectId(),
    studentId: req.userId,
    title: cleanTitle,
    template: effectiveTemplate,
    creationMethod: method,
    targetRole: String(targetRole || "").trim().slice(0, 120),
    isDraft: Boolean(isDraft),
    sourceResumeId: sourceResumeId || null,
    originalData: req.body.originalData ? normalizeStructuredResume(req.body.originalData) : normalized,
    data: normalized,
    latestAnalysis: latestAnalysis || null,
    referenceResumeData: referenceResumeData || null,
    analysisHistory:
      latestAnalysis?.estimatedAtsScore !== undefined
        ? [
            {
              score: latestAnalysis.estimatedAtsScore,
              analysedAt: latestAnalysis.analysedAt || now,
              targetRole: String(targetRole || ""),
              issueCount: Array.isArray(latestAnalysis.issues) ? latestAnalysis.issues.length : 0,
            },
          ]
        : [],
    version: 1,
    versions: [
      {
        version: 1,
        title: cleanTitle,
        data: normalized,
        template: effectiveTemplate,
        creationMethod: method,
        atsScore: latestAnalysis?.estimatedAtsScore ?? null,
        note: String(versionNote || (isDraft ? "Initial draft" : "Initial save")).slice(0, 200),
        savedAt: now,
      },
    ],
    isDefault: store.resumeStudios.filter((r) => String(r.studentId) === req.userId).length === 0,
    share: { enabled: false, token: "", expiresAt: null, permissions: "view" },
    createdAt: now,
    updatedAt: now,
  };

  store.resumeStudios.unshift(doc);
  saveStore();
  res.status(201).json({ success: true, resume: doc });
});

offlineRouter.post("/resume-studio/ats-check", requireAuth, requireRole("student"), (req, res) => {
  try {
    const { resumeId, resumeData, rawText, targetRole, jobDescription, pageCount } = req.body || {};
    if (!resumeData && !rawText) {
      return res.status(400).json({ success: false, message: "Resume content is required for ATS check." });
    }
    const audit = runDeterministicAtsAudit({
      resumeData,
      rawText,
      targetRole,
      jobDescription,
      pageCount,
    });
    if (resumeId) {
      const doc = store.resumeStudios.find((r) => String(r._id) === String(resumeId) && String(r.studentId) === req.userId);
      if (doc) {
        doc.deterministicAnalysis = audit;
        doc.updatedAt = new Date().toISOString();
        saveStore();
      }
    }
    return res.json({ success: true, audit });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message || "Unable to run ATS check." });
  }
});

offlineRouter.post("/resume-studio/ai/analyze", requireAuth, requireRole("student"), async (req, res) => {
  try {
    const { resumeId, resumeData, rawText, targetRole } = req.body || {};
    if (!resumeData && !rawText) {
      return res.status(400).json({ success: false, message: "Resume content is required for analysis." });
    }
    const analysis = await analyzeResumeWithGemini({ resumeData, rawText, targetRole });
    if (resumeId) {
      const doc = store.resumeStudios.find((r) => String(r._id) === String(resumeId) && String(r.studentId) === req.userId);
      if (doc) {
        doc.latestAnalysis = analysis;
        doc.analysisHistory = [
          ...(Array.isArray(doc.analysisHistory) ? doc.analysisHistory : []),
          {
            score: analysis.estimatedAtsScore,
            analysedAt: analysis.analysedAt,
            targetRole: String(targetRole || doc.targetRole || ""),
            issueCount: analysis.issues.length,
          },
        ].slice(-25);
        doc.updatedAt = new Date().toISOString();
        saveStore();
      }
    }
    return res.json({ success: true, analysis });
  } catch (error) {
    return res.status(error.statusCode || 502).json({ success: false, message: error.message || "AI resume analysis failed." });
  }
});

offlineRouter.post("/resume-studio/ai/reference", requireAuth, requireRole("student"), async (req, res) => {
  try {
    const { resumeId, resumeData, analysisResult, targetRole } = req.body || {};
    if (!resumeData) {
      return res.status(400).json({ success: false, message: "Original resume data is required." });
    }
    const studentProfile = store.studentProfiles.find((p) => String(p.user) === req.userId) || null;
    const result = await generateReferenceResumeWithGemini({
      resumeData,
      analysisResult,
      studentProfile,
      user: req.user,
      targetRole,
    });
    if (resumeId) {
      const doc = store.resumeStudios.find((r) => String(r._id) === String(resumeId) && String(r.studentId) === req.userId);
      if (doc) {
        doc.referenceResumeData = result;
        doc.updatedAt = new Date().toISOString();
        saveStore();
      }
    }
    return res.json({ success: true, ...result });
  } catch (error) {
    return res.status(error.statusCode || 502).json({ success: false, message: error.message || "Unable to generate AI reference resume." });
  }
});

offlineRouter.post("/resume-studio/ai/generate", requireAuth, requireRole("student"), async (req, res) => {
  try {
    const { profileData, targetRole } = req.body || {};
    if (!String(targetRole || "").trim()) {
      return res.status(400).json({ success: false, message: "Please select or enter a target career goal." });
    }
    const dbProfile = store.studentProfiles.find((p) => String(p.user) === req.userId) || {};
    const mergedProfile = { ...dbProfile, ...(profileData || {}) };
    const result = await generateResumeFromProfileWithGemini({
      profileData: mergedProfile,
      user: req.user,
      targetRole: String(targetRole).trim(),
    });
    return res.json({ success: true, ...result });
  } catch (error) {
    return res.status(error.statusCode || 502).json({ success: false, message: error.message || "Unable to generate resume with AI." });
  }
});

offlineRouter.post("/resume-studio/ai/regenerate-section", requireAuth, requireRole("student"), async (req, res) => {
  try {
    const { resumeData, sectionKey, targetRole, instruction } = req.body || {};
    if (!resumeData || !sectionKey) {
      return res.status(400).json({ success: false, message: "Resume data and section key are required." });
    }
    const result = await regenerateSectionWithGemini({ resumeData, sectionKey, targetRole, instruction });
    return res.json({ success: true, ...result });
  } catch (error) {
    return res.status(error.statusCode || 502).json({ success: false, message: error.message || "Unable to regenerate section." });
  }
});

offlineRouter.post("/resume-studio/ai/match-jd", requireAuth, requireRole("student"), async (req, res) => {
  try {
    const { resumeData, jobDescription } = req.body || {};
    if (!resumeData || String(jobDescription || "").trim().length < 20) {
      return res.status(400).json({
        success: false,
        message: "Provide your resume and a job description (at least 20 characters).",
      });
    }
    const match = await matchJobDescriptionWithGemini({ resumeData, jobDescription });
    return res.json({ success: true, match });
  } catch (error) {
    return res.status(error.statusCode || 502).json({ success: false, message: error.message || "Job description matching failed." });
  }
});

offlineRouter.post("/resume-studio/ai/skill-gap", requireAuth, requireRole("student"), async (req, res) => {
  try {
    const { resumeData, targetRole } = req.body || {};
    if (!resumeData) {
      return res.status(400).json({ success: false, message: "Resume data is required." });
    }
    const roadmap = await getSkillGapRoadmapWithGemini({ resumeData, targetRole });
    return res.json({ success: true, roadmap });
  } catch (error) {
    return res.status(error.statusCode || 502).json({ success: false, message: error.message || "Skill gap roadmap failed." });
  }
});

offlineRouter.post("/resume-studio/ai/interview-questions", requireAuth, requireRole("student"), async (req, res) => {
  try {
    const { resumeData, targetRole } = req.body || {};
    if (!resumeData) {
      return res.status(400).json({ success: false, message: "Resume data is required." });
    }
    const result = await generateResumeInterviewQuestionsWithGemini({ resumeData, targetRole });
    return res.json({ success: true, ...result });
  } catch (error) {
    return res.status(error.statusCode || 502).json({ success: false, message: error.message || "Unable to generate resume-based interview questions." });
  }
});

offlineRouter.post("/resume-studio/ai/polish-bullet", requireAuth, requireRole("student"), async (req, res) => {
  try {
    const { text, fieldLabel, context, targetRole } = req.body || {};
    if (!String(text || "").trim()) {
      return res.status(400).json({ success: false, message: "Enter text in this field before polishing." });
    }
    const result = await polishBulletWithGemini({ text, fieldLabel, context, targetRole });
    return res.json({ success: true, ...result });
  } catch (error) {
    return res.status(error.statusCode || 502).json({ success: false, message: error.message || "Unable to polish bullet point." });
  }
});

offlineRouter.get("/resume-studio/:id", requireAuth, requireRole("student"), (req, res) => {
  const resume = store.resumeStudios.find((r) => String(r._id) === String(req.params.id) && String(r.studentId) === req.userId);
  if (!resume) return res.status(404).json({ success: false, message: "Resume not found." });
  res.json({ success: true, resume });
});

offlineRouter.patch("/resume-studio/:id", requireAuth, requireRole("student"), (req, res) => {
  const doc = store.resumeStudios.find((r) => String(r._id) === String(req.params.id) && String(r.studentId) === req.userId);
  if (!doc) return res.status(404).json({ success: false, message: "Resume not found." });

  if (req.body.title !== undefined) {
    doc.title = String(req.body.title || doc.title).trim().slice(0, 120) || doc.title;
  }
  if (req.body.template !== undefined || req.body.templateId !== undefined) {
    doc.template = String(req.body.template || req.body.templateId || doc.template);
  }
  if (req.body.targetRole !== undefined) doc.targetRole = String(req.body.targetRole || "").trim().slice(0, 120);
  if (req.body.isDraft !== undefined) doc.isDraft = Boolean(req.body.isDraft);
  if (req.body.creationMethod && ["Self-Made", "AI-Generated", "AI-Improved", "Uploaded"].includes(req.body.creationMethod)) {
    doc.creationMethod = req.body.creationMethod;
  }
  if (req.body.latestAnalysis !== undefined) doc.latestAnalysis = req.body.latestAnalysis;
  if (req.body.referenceResumeData !== undefined) doc.referenceResumeData = req.body.referenceResumeData;
  if (req.body.originalData !== undefined) {
    doc.originalData = req.body.originalData ? normalizeStructuredResume(req.body.originalData) : doc.originalData;
  }

  let normalizedForVersion = doc.data;
  if (req.body.data !== undefined) {
    if (!req.body.data || typeof req.body.data !== "object" || Array.isArray(req.body.data)) {
      return res.status(400).json({ success: false, message: "Resume content must be an object." });
    }
    const normalized = normalizeStructuredResume(req.body.data);
    if (!doc.originalData) doc.originalData = doc.data || normalized;
    doc.data = normalized;
    normalizedForVersion = normalized;
  }

  const isAutosave = Boolean(req.body.autosave || req.body.isAutosave);
  const createNewVersion = req.body.createNewVersion !== undefined
    ? Boolean(req.body.createNewVersion)
    : (req.body.data !== undefined && !isAutosave);

  if (createNewVersion) {
    doc.version = Number(doc.version || 1) + 1;
    if (!Array.isArray(doc.versions)) doc.versions = [];
    doc.versions.push({
      version: doc.version,
      title: doc.title,
      data: normalizedForVersion,
      template: doc.template,
      creationMethod: doc.creationMethod || "Self-Made",
      atsScore: doc.latestAnalysis?.estimatedAtsScore ?? null,
      note: String(req.body.versionNote || `Saved version ${doc.version}`).slice(0, 200),
      savedAt: new Date().toISOString(),
    });
    if (doc.versions.length > 40) doc.versions = doc.versions.slice(-40);
  }
  doc.updatedAt = new Date().toISOString();
  saveStore();
  res.json({ success: true, resume: doc });
});

offlineRouter.post("/resume-studio/:id/duplicate", requireAuth, requireRole("student"), (req, res) => {
  const source = store.resumeStudios.find((r) => String(r._id) === String(req.params.id) && String(r.studentId) === req.userId);
  if (!source) return res.status(404).json({ success: false, message: "Resume not found." });
  const now = new Date().toISOString();
  const copy = {
    ...JSON.parse(JSON.stringify(source)),
    _id: newObjectId(),
    title: `${source.title} (Copy)`.slice(0, 120),
    version: 1,
    versions: [
      {
        version: 1,
        title: `${source.title} (Copy)`.slice(0, 120),
        data: JSON.parse(JSON.stringify(source.data)),
        template: source.template,
        creationMethod: source.creationMethod || "Self-Made",
        note: `Duplicated from ${source.title}`,
        savedAt: now,
      },
    ],
    share: { enabled: false, token: "", expiresAt: null, permissions: "view" },
    createdAt: now,
    updatedAt: now,
  };
  store.resumeStudios.unshift(copy);
  saveStore();
  res.status(201).json({ success: true, resume: copy });
});

offlineRouter.post("/resume-studio/:id/restore/:version", requireAuth, requireRole("student"), (req, res) => {
  const doc = store.resumeStudios.find((r) => String(r._id) === String(req.params.id) && String(r.studentId) === req.userId);
  if (!doc) return res.status(404).json({ success: false, message: "Resume not found." });
  const targetVer = Number(req.params.version);
  const version = (doc.versions || []).find((v) => v.version === targetVer);
  if (!version) return res.status(404).json({ success: false, message: "Version not found." });

  doc.data = JSON.parse(JSON.stringify(version.data));
  doc.template = version.template || doc.template;
  doc.version = Number(doc.version || 1) + 1;
  doc.versions.push({
    version: doc.version,
    title: doc.title,
    data: doc.data,
    template: doc.template,
    creationMethod: doc.creationMethod || "Self-Made",
    note: `Restored from v${targetVer}`,
    savedAt: new Date().toISOString(),
  });
  doc.updatedAt = new Date().toISOString();
  saveStore();
  res.json({ success: true, resume: doc });
});

offlineRouter.post("/resume-studio/:id/share", requireAuth, requireRole("student"), (req, res) => {
  const doc = store.resumeStudios.find((r) => String(r._id) === String(req.params.id) && String(r.studentId) === req.userId);
  if (!doc) return res.status(404).json({ success: false, message: "Resume not found." });
  doc.share = {
    enabled: true,
    token: crypto.randomBytes(32).toString("hex"),
    expiresAt: req.body.expiresAt ? new Date(req.body.expiresAt).toISOString() : null,
    permissions: req.body.permissions === "download" ? "download" : "view",
  };
  saveStore();
  const originBase = (
    req.headers.origin ||
    process.env.CLIENT_URL ||
    `${req.protocol}://${req.get("host")}`
  )
    .split(",")[0]
    .trim()
    .replace(/\/$/, "");
  const apiBase = (process.env.SERVER_PUBLIC_URL || `${req.protocol}://${req.get("host")}`).replace(/\/$/, "");
  res.json({
    success: true,
    shareToken: doc.share.token,
    shareUrl: `${originBase}/?sharedResume=${doc.share.token}`,
    apiShareUrl: `${apiBase}/api/resume-studio/shared/${doc.share.token}`,
    permissions: doc.share.permissions,
    expiresAt: doc.share.expiresAt,
  });
});

offlineRouter.delete("/resume-studio/:id/share", requireAuth, requireRole("student"), (req, res) => {
  const doc = store.resumeStudios.find((r) => String(r._id) === String(req.params.id) && String(r.studentId) === req.userId);
  if (!doc) return res.status(404).json({ success: false, message: "Resume not found." });
  doc.share = { enabled: false, token: "", expiresAt: null, permissions: "view" };
  saveStore();
  res.json({ success: true });
});

offlineRouter.delete("/resume-studio/:id", requireAuth, requireRole("student"), (req, res) => {
  const idx = store.resumeStudios.findIndex((r) => String(r._id) === String(req.params.id) && String(r.studentId) === req.userId);
  if (idx !== -1) {
    store.resumeStudios.splice(idx, 1);
    saveStore();
  }
  res.json({ success: idx !== -1 });
});

// ==================== UPLOADED RESUMES (OFFLINE STORE) ====================
offlineRouter.get("/resume", requireAuth, (req, res) => {
  const baseDir = path.resolve(LOCAL_RESUME_DIR);
  const resumes = store.uploadedResumes
    .filter((r) => String(r.user) === req.userId)
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
    .map((r) => {
      let fileAvailable = false;
      if (r.storageType === "local" && r.localFilePath) {
        const resolved = path.resolve(r.localFilePath);
        fileAvailable = resolved.startsWith(baseDir + path.sep) && fs.existsSync(resolved);
      } else if (r.fileUrl && /^https?:\/\//i.test(r.fileUrl)) {
        fileAvailable = true;
      }
      return { ...r, fileAvailable, fileStatus: fileAvailable ? "available" : "missing" };
    });
  res.json({ success: true, resumes });
});

offlineRouter.get("/resume/default", requireAuth, (req, res) => {
  const resumes = store.uploadedResumes
    .filter((r) => String(r.user) === req.userId)
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  const resume = resumes.find((r) => r.isDefault) || resumes[0] || null;
  if (!resume) return res.status(404).json({ success: false, message: "No resume uploaded yet." });
  res.json({ success: true, resume });
});

offlineRouter.patch("/resume/:id/default", requireAuth, (req, res) => {
  const target = store.uploadedResumes.find((r) => String(r._id) === String(req.params.id) && String(r.user) === req.userId);
  if (!target) return res.status(404).json({ success: false, message: "Resume not found." });
  store.uploadedResumes.forEach((r) => {
    if (String(r.user) === req.userId) r.isDefault = String(r._id) === String(target._id);
  });
  saveStore();
  res.json({ success: true, message: "Default resume updated successfully.", resume: target });
});

offlineRouter.patch("/resume/:id/visibility", requireAuth, (req, res) => {
  const target = store.uploadedResumes.find((r) => String(r._id) === String(req.params.id) && String(r.user) === req.userId);
  if (!target) return res.status(404).json({ success: false, message: "Resume not found." });
  target.isVisible = !target.isVisible;
  saveStore();
  res.json({
    success: true,
    message: target.isVisible ? "Resume is now visible to recruiters." : "Resume is now hidden from recruiters.",
    resume: target,
  });
});

offlineRouter.put("/resume/:id", requireAuth, (req, res) => {
  const target = store.uploadedResumes.find((r) => String(r._id) === String(req.params.id) && String(r.user) === req.userId);
  if (!target) return res.status(404).json({ success: false, message: "Resume not found." });
  if (req.body?.title !== undefined) target.title = String(req.body.title).trim();
  saveStore();
  res.json({ success: true, message: "Resume updated successfully.", resume: target });
});

offlineRouter.get("/resume/:id/preview", requireAuth, (req, res) => {
  const resume = store.uploadedResumes.find((r) => String(r._id) === String(req.params.id));
  if (!resume) return res.status(404).json({ success: false, message: "Resume not found." });
  const isOwner = String(resume.user) === req.userId;
  const isStaff = ["admin", "recruiter"].includes(String(req.user.role || "").toLowerCase());
  if (!isOwner && !isStaff) {
    return res.status(403).json({ success: false, message: "Access denied." });
  }
  if (resume.fileType !== "pdf") {
    return res.status(400).json({ success: false, message: "Preview is available only for PDF files." });
  }
  const baseDir = path.resolve(LOCAL_RESUME_DIR);
  if (resume.storageType === "local" && resume.localFilePath) {
    const resolved = path.resolve(resume.localFilePath);
    if (resolved.startsWith(baseDir + path.sep) && fs.existsSync(resolved)) {
      const safeName = String(resume.originalName || "resume.pdf").replace(/"/g, "");
      res.setHeader("Content-Type", "application/pdf");
      res.setHeader("Content-Disposition", `inline; filename="${safeName}"`);
      res.setHeader("X-Content-Type-Options", "nosniff");
      return res.sendFile(resolved);
    }
  }
  return res.status(404).json({
    success: false,
    code: "FILE_MISSING",
    message: "Original PDF file is missing from server storage. Please re-upload your resume; your saved metadata and extracted text remain intact.",
  });
});

function handleOfflineResumeMulter(req, res, next) {
  upload.single("resume")(req, res, (err) => {
    if (err) {
      return res.status(400).json({
        success: false,
        message: err.code === "LIMIT_FILE_SIZE" ? "Resume file exceeds the 5 MB limit." : err.message || "Invalid resume file.",
      });
    }
    return next();
  });
}

offlineRouter.post("/resume", requireAuth, handleOfflineResumeMulter, async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ success: false, message: "Please select a PDF, DOC, or DOCX resume file (max 5 MB)." });
    }
    const fileType = getFileType(req.file);
    if (!fileType) {
      return res.status(400).json({ success: false, message: "Only PDF, DOC and DOCX files are allowed." });
    }

    const { text: extractedText, pageCount } = await extractTextAndMetaFromFile(req.file, fileType);
    const fallbackStructured = extractedText.trim() ? parseResumeTextDeterministically(extractedText) : null;
    const deterministicAnalysis = extractedText.trim()
      ? runDeterministicAtsAudit({
          rawText: extractedText,
          resumeData: fallbackStructured,
          targetRole: req.body?.targetRole || "",
          jobDescription: req.body?.jobDescription || "",
          pageCount,
        })
      : null;
    const extractedSkills = Array.from(
      new Set([...(detectSkills(extractedText) || []), ...(deterministicAnalysis?.extractedSkills || [])])
    );

    const existing = store.uploadedResumes.filter((r) => String(r.user) === req.userId);
    const version = existing.length ? Math.max(...existing.map((e) => e.version || 1)) + 1 : 1;

    let storageType = "local";
    let fileUrl = "";
    let publicId = "";
    let localFilePath = "";

    if (isCloudinaryConfigured()) {
      const cloudRes = await uploadToCloudinary(req.file, req.userId);
      storageType = "cloudinary";
      fileUrl = cloudRes.secure_url || cloudRes.url;
      publicId = cloudRes.public_id || "";
    } else {
      const localRes = saveLocalResumeFile(req.file, req.userId, fileType);
      storageType = "local";
      localFilePath = localRes.fullPath;
    }

    let aiAnalysis = null;
    let structuredData = fallbackStructured;
    let analysisType = deterministicAnalysis ? "rule-based" : "not-analysed";
    let atsScore = deterministicAnalysis?.atsScore || 0;
    let aiFeedback = deterministicAnalysis?.verdict || "";
    let aiError = "";
    let grammarIssues = (deterministicAnalysis?.writingIssues || []).map((w) => w.phrase);

    if (extractedText.trim()) {
      try {
        const [analysis, structured] = await Promise.all([
          analyzeResumeWithGemini({ rawText: extractedText, targetRole: req.body?.targetRole || "" }),
          extractResumeStructureWithGemini({ rawText: extractedText }).catch(() => null),
        ]);
        aiAnalysis = analysis;
        structuredData = structured || fallbackStructured;
        analysisType = "ai";
        atsScore = analysis.estimatedAtsScore;
        aiFeedback = analysis.overallVerdict;
        grammarIssues = analysis.grammarAndSpellingIssues || [];
      } catch (err) {
        aiError = err.message || "Gemini AI analysis is unavailable.";
        if (!aiFeedback) aiFeedback = aiError;
      }
    } else {
      aiFeedback = "No readable text was extracted. Scanned/image PDFs require readable text before analysis.";
    }

    const id = newObjectId();
    const resume = {
      _id: id,
      user: req.userId,
      title: req.body?.title || req.file.originalname.replace(/\.[^/.]+$/, ""),
      originalName: req.file.originalname,
      fileUrl: fileUrl || `/api/resume/${id}/file`,
      publicId,
      storageType,
      localFilePath,
      fileType,
      version,
      isDefault: existing.length === 0,
      isVisible: true,
      approvalStatus: "Pending",
      atsScore,
      aiFeedback,
      analysisType,
      aiAnalysis,
      deterministicAnalysis,
      pageCount,
      structuredData,
      referenceResumeData: null,
      grammarIssues,
      extractedSkills,
      parsedData: { text: extractedText.substring(0, 15000) },
      createdAt: new Date().toISOString(),
    };

    store.uploadedResumes.unshift(resume);
    saveStore();

    return res.status(201).json({
      success: true,
      message: aiError
        ? "Resume uploaded, sections extracted, and ATS audit completed. Gemini deep AI review unavailable."
        : "Resume uploaded, parsed, and analysed with ATS Audit + Gemini AI.",
      resume,
      extractedText,
      pageCount,
      structuredData,
      deterministicAnalysis,
      aiAnalysis,
      aiError: aiError || undefined,
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message || "Unable to upload resume." });
  }
});

offlineRouter.post("/resume/:id/ats-check", requireAuth, (req, res) => {
  try {
    const resume = store.uploadedResumes.find((r) => String(r._id) === String(req.params.id) && String(r.user) === req.userId);
    if (!resume) return res.status(404).json({ success: false, message: "Uploaded resume not found." });
    const rawText = resume.parsedData?.text || "";
    if (!rawText.trim() && !resume.structuredData) {
      return res.status(400).json({ success: false, message: "No readable text available." });
    }
    if (!resume.structuredData && rawText.trim()) {
      resume.structuredData = parseResumeTextDeterministically(rawText);
    }
    const audit = runDeterministicAtsAudit({
      rawText,
      resumeData: resume.structuredData,
      targetRole: req.body?.targetRole || "",
      jobDescription: req.body?.jobDescription || "",
      pageCount: resume.pageCount || 1,
    });
    resume.deterministicAnalysis = audit;
    if (!resume.aiAnalysis) {
      resume.atsScore = audit.atsScore;
      resume.analysisType = "rule-based";
      resume.aiFeedback = audit.verdict;
      resume.grammarIssues = (audit.writingIssues || []).map((w) => w.phrase);
    }
    resume.extractedSkills = Array.from(
      new Set([...(resume.extractedSkills || []), ...(audit.extractedSkills || [])])
    );
    saveStore();
    return res.json({ success: true, audit, structuredData: resume.structuredData, resume });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message || "Unable to run ATS check." });
  }
});

offlineRouter.post("/resume/:id/analyze", requireAuth, async (req, res) => {
  try {
    const resume = store.uploadedResumes.find((r) => String(r._id) === String(req.params.id) && String(r.user) === req.userId);
    if (!resume) return res.status(404).json({ success: false, message: "Uploaded resume not found." });
    const rawText = resume.parsedData?.text || "";
    if (!rawText.trim()) return res.status(400).json({ success: false, message: "No readable text available." });
    const [analysis, structured] = await Promise.all([
      analyzeResumeWithGemini({ rawText, targetRole: req.body?.targetRole || "" }),
      resume.structuredData
        ? Promise.resolve(resume.structuredData)
        : extractResumeStructureWithGemini({ rawText }).catch(() => parseResumeTextDeterministically(rawText)),
    ]);
    resume.aiAnalysis = analysis;
    if (structured) resume.structuredData = structured;
    resume.analysisType = "ai";
    resume.atsScore = analysis.estimatedAtsScore;
    resume.aiFeedback = analysis.overallVerdict;
    resume.grammarIssues = analysis.grammarAndSpellingIssues || [];
    saveStore();
    return res.json({ success: true, resume, aiAnalysis: analysis, structuredData: resume.structuredData });
  } catch (error) {
    return res.status(error.statusCode || 502).json({ success: false, message: error.message || "AI analysis failed." });
  }
});

offlineRouter.post("/resume/:id/reference", requireAuth, async (req, res) => {
  try {
    const resume = store.uploadedResumes.find((r) => String(r._id) === String(req.params.id) && String(r.user) === req.userId);
    if (!resume) return res.status(404).json({ success: false, message: "Uploaded resume not found." });
    const studentProfile = store.studentProfiles.find((p) => String(p.user) === req.userId) || null;
    let baseData = resume.structuredData;
    if (!baseData && resume.parsedData?.text) {
      baseData = await extractResumeStructureWithGemini({ rawText: resume.parsedData.text });
      resume.structuredData = baseData;
    }
    if (!baseData) return res.status(400).json({ success: false, message: "No readable resume structure available." });
    const result = await generateReferenceResumeWithGemini({
      resumeData: baseData,
      analysisResult: resume.aiAnalysis,
      studentProfile,
      user: req.user,
      targetRole: req.body?.targetRole || "",
    });
    resume.referenceResumeData = result;
    saveStore();
    return res.json({ success: true, ...result, structuredData: baseData });
  } catch (error) {
    return res.status(error.statusCode || 502).json({ success: false, message: error.message || "Unable to generate AI reference resume." });
  }
});

offlineRouter.get("/resume/:id/file", requireAuth, (req, res) => {
  const resume = store.uploadedResumes.find((r) => String(r._id) === String(req.params.id));
  if (!resume) return res.status(404).json({ success: false, message: "Resume not found." });
  const isOwner = String(resume.user) === req.userId;
  const isStaff = ["admin", "recruiter"].includes(String(req.user.role || "").toLowerCase());
  if (!isOwner && !isStaff) return res.status(403).json({ success: false, message: "Access denied." });
  const baseDir = path.resolve(LOCAL_RESUME_DIR);
  if (resume.storageType === "local" && resume.localFilePath) {
    const resolved = path.resolve(resume.localFilePath);
    if (resolved.startsWith(baseDir + path.sep) && fs.existsSync(resolved)) {
      return res.download(resolved, resume.originalName || `resume.${resume.fileType}`);
    }
  }
  return res.status(404).json({
    success: false,
    code: "FILE_MISSING",
    message: "Original resume file is missing from server storage. Please re-upload your resume; your saved metadata and extracted text remain intact.",
  });
});

offlineRouter.delete("/resume/:id", requireAuth, (req, res) => {
  const idx = store.uploadedResumes.findIndex((r) => String(r._id) === String(req.params.id) && String(r.user) === req.userId);
  if (idx !== -1) {
    const item = store.uploadedResumes[idx];
    if (item.localFilePath && fs.existsSync(item.localFilePath)) {
      try { fs.unlinkSync(item.localFilePath); } catch {}
    }
    store.uploadedResumes.splice(idx, 1);
    saveStore();
  }
  res.json({ success: idx !== -1 });
});

offlineRouter.get("/files", requireAuth, (_req, res) => res.json({ success: true, files: [] }));

// ==================== TPO RESUME INTELLIGENCE & SCREENING (OFFLINE STORE) ====================
const offlineZipUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 25 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const name = String(file.originalname || "").toLowerCase();
    if (
      name.endsWith(".zip") ||
      ["application/zip", "application/x-zip-compressed", "multipart/x-zip"].includes(file.mimetype)
    ) {
      return cb(null, true);
    }
    return cb(new Error("Only .zip archives containing PDF/DOCX resumes are accepted."));
  },
});

function handleOfflineZipMulter(req, res, next) {
  offlineZipUpload.single("zipFile")(req, res, (err) => {
    if (err) return res.status(400).json({ success: false, message: err.message || "Invalid ZIP upload." });
    return next();
  });
}

offlineRouter.get("/tpo-screening/overview", requireAuth, requireRole("admin"), (_req, res) => {
  const recentBatches = [...store.screeningBatches].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)).slice(0, 10);
  res.json({
    success: true,
    overview: {
      totalBatches: store.screeningBatches.length,
      totalScreenedCandidates: store.screeningResults.length,
      shortlistedCount: store.screeningResults.filter((r) => r.shortlistStatus === "Shortlisted").length,
      manualReviewCount: store.screeningResults.filter((r) => r.needsManualReview).length,
      recentBatches,
    },
    drives: [...store.drives].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)),
  });
});

offlineRouter.post("/tpo-screening/bulk-upload", requireAuth, requireRole("admin"), handleOfflineZipMulter, async (req, res) => {
  try {
    if (!req.file || !req.file.buffer) {
      return res.status(400).json({ success: false, message: "Please upload a .zip archive of PDF/DOCX resumes." });
    }
    const drive = req.body?.driveId ? store.drives.find((d) => String(d._id) === String(req.body.driveId)) : null;
    const students = store.users.filter((u) => u.role === "student");
    const existingHashes = new Set(store.screeningResults.map((r) => r.fileHash).filter(Boolean));
    const batchId = newObjectId();
    const now = new Date().toISOString();

    let items = [];
    try {
      items = await processBulkZipUpload({
        zipBuffer: req.file.buffer,
        batchId,
        existingHashes,
        users: students,
        profiles: store.studentProfiles,
      });
    } catch (zipErr) {
      return res.status(400).json({ success: false, message: zipErr.message || "Invalid ZIP file." });
    }

    const storedItems = [];
    for (const item of items) {
      let screeningResultId = null;
      if (item.status === "processed" || item.status === "manual_review") {
        const stuUser = item.matchedStudent?.user || null;
        const stuProf = item.matchedStudent?.profile || null;
        const elig = evaluateDriveEligibility({ profile: stuProf, drive, isVerifiedStudent: Boolean(stuUser) });
        const resultId = newObjectId();
        const resultDoc = {
          _id: resultId,
          batchId,
          studentId: stuUser ? String(stuUser._id) : null,
          driveId: drive ? String(drive._id) : null,
          sourceType: "bulk_zip",
          originalFilename: item.originalFilename,
          fileType: item.fileType,
          fileHash: item.fileHash,
          storedFilePath: item.storedPath,
          extractedText: item.extractedText,
          candidateName: stuProf?.fullName || stuUser?.name || `Unverified (${item.originalFilename})`,
          candidateEmail: stuUser?.email || "",
          authorizedStudentId: stuProf?.enrollmentNumber || (stuUser ? String(stuUser._id).slice(-8).toUpperCase() : ""),
          course: stuProf?.course || "",
          department: stuProf?.specialization || stuProf?.course || "",
          cgpa: stuProf?.currentCGPA ?? null,
          graduationYear: stuProf?.graduationYear ?? null,
          backlogs: stuProf?.backlogs ?? 0,
          eligibilityStatus: elig.eligibilityStatus,
          eligibilityNotes: elig.eligibilityNotes,
          skills: item.detectedSkills?.technical || [],
          softSkills: item.detectedSkills?.soft || [],
          resumeCompletionPct: item.completenessPct || 0,
          atsScore: null,
          jdMatchScore: null,
          rankingScore: 0,
          matchingSkills: [],
          missingSkills: [],
          missingSoftSkills: [],
          educationAlignment: "",
          resumeFeedback: "",
          companyName: drive?.companyName || String(req.body?.companyName || "").trim(),
          jobRole: drive?.jobRole || String(req.body?.jobRole || "").trim(),
          needsManualReview: Boolean(item.needsManualReview),
          manualReviewReason: item.needsManualReview ? item.reason : "",
          shortlistStatus: "Pending",
          shortlistedForDriveId: null,
          shortlistedCompany: "",
          reviewNotes: "",
          auditLogs: [
            {
              actorId: req.userId,
              actorName: req.user.name || "Placement Cell",
              actorRole: req.user.role,
              action: "BULK_ZIP_INGESTED",
              details: item.reason,
              timestamp: now,
            },
          ],
          createdAt: now,
          updatedAt: now,
        };
        store.screeningResults.unshift(resultDoc);
        screeningResultId = resultId;
      }

      storedItems.push({
        originalFilename: item.originalFilename,
        fileType: item.fileType,
        fileSize: item.fileSize,
        fileHash: item.fileHash || "",
        status: item.status,
        reason: item.reason,
        isDuplicate: Boolean(item.isDuplicate),
        needsManualReview: Boolean(item.needsManualReview),
        matchedStudentId: item.matchedStudent?.user?._id || null,
        matchedBy: item.matchedStudent?.matchedBy || "",
        storedPath: item.storedPath || "",
        extractedTextPreview: item.extractedTextPreview || "",
        screeningResultId,
      });
    }

    const batch = {
      _id: batchId,
      uploadedBy: req.userId,
      zipFilename: req.file.originalname,
      zipSize: req.file.size,
      driveId: drive ? String(drive._id) : null,
      companyName: drive?.companyName || String(req.body?.companyName || "").trim(),
      jobRole: drive?.jobRole || String(req.body?.jobRole || "").trim(),
      totalFilesInZip: storedItems.length,
      processedCount: storedItems.filter((i) => i.status === "processed" || i.status === "manual_review").length,
      verifiedMatchCount: storedItems.filter((i) => i.status === "processed").length,
      manualReviewCount: storedItems.filter((i) => i.status === "manual_review").length,
      duplicateCount: storedItems.filter((i) => i.status === "duplicate").length,
      failedCount: storedItems.filter((i) => i.status === "failed").length,
      status: storedItems.some((i) => i.status === "failed") ? "completed_with_errors" : "completed",
      items: storedItems,
      createdAt: now,
    };

    store.screeningBatches.unshift(batch);
    saveStore();
    return res.status(201).json({
      success: true,
      message: `Processed ${batch.processedCount} of ${batch.totalFilesInZip} files (${batch.verifiedMatchCount} verified, ${batch.manualReviewCount} manual review, ${batch.duplicateCount} duplicates, ${batch.failedCount} failed).`,
      batch,
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message || "Bulk ZIP upload failed." });
  }
});

offlineRouter.get("/tpo-screening/batches", requireAuth, requireRole("admin"), (_req, res) => {
  res.json({ success: true, batches: [...store.screeningBatches].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)) });
});

offlineRouter.post("/tpo-screening/screen", requireAuth, requireRole("admin"), async (req, res) => {
  try {
    const {
      driveId = "",
      batchId = "",
      companyName = "",
      jobRole = "",
      jobDescription = "",
      requiredSkills = [],
      includeStudentStudioResumes = true,
      limit = 20,
    } = req.body || {};

    const drive = driveId ? store.drives.find((d) => String(d._id) === String(driveId)) : null;
    const effCompany = String(companyName || drive?.companyName || "").trim();
    const effRole = String(jobRole || drive?.jobRole || "").trim();
    const effSkills = Array.isArray(requiredSkills) && requiredSkills.length
      ? requiredSkills
      : Array.isArray(drive?.skills)
        ? drive.skills
        : String(requiredSkills || "").split(",").map((s) => s.trim()).filter(Boolean);
    const effJd = String(
      jobDescription ||
        [drive?.description, drive?.eligibility, effSkills.length ? `Required Skills: ${effSkills.join(", ")}` : ""]
          .filter(Boolean)
          .join("\n")
    ).trim();

    if (effJd.length < 20) {
      return res.status(400).json({
        success: false,
        message: "Select an active drive with a description or enter a Job Description (at least 20 characters).",
      });
    }

    const targets = [];
    if (batchId) {
      for (const r of store.screeningResults.filter((item) => String(item.batchId) === String(batchId))) {
        targets.push({ mode: "existing_result", doc: r });
      }
    } else if (includeStudentStudioResumes) {
      const profMap = new Map(store.studentProfiles.map((p) => [String(p.user), p]));
      for (const u of store.users.filter((usr) => usr.role === "student" && usr.isActive !== false)) {
        const sid = String(u._id);
        const sd = store.resumeStudios.find((d) => String(d.studentId) === sid);
        const ur = store.uploadedResumes.find((r) => String(r.user) === sid && r.parsedData?.text);
        if (sd) targets.push({ mode: "student_studio", user: u, profile: profMap.get(sid) || null, studioDoc: sd });
        else if (ur) targets.push({ mode: "student_upload", user: u, profile: profMap.get(sid) || null, uploadedDoc: ur });
      }
    }

    if (targets.length === 0) {
      return res.status(400).json({
        success: false,
        message: "No resumes found to screen. Upload a ZIP batch or ensure students have saved/uploaded resumes.",
      });
    }

    const screenedResults = [];
    const errors = [];
    const now = new Date().toISOString();

    for (const target of targets.slice(0, Number(limit) || 20)) {
      try {
        if (target.mode === "existing_result") {
          const r = target.doc;
          const ai = await screenResumeAgainstJdWithGemini({
            rawText: r.extractedText,
            structuredData: r.structuredData,
            companyName: effCompany,
            jobRole: effRole,
            jobDescription: effJd,
            requiredSkills: effSkills,
          });
          const prof = r.studentId ? store.studentProfiles.find((p) => String(p.user) === String(r.studentId)) : null;
          const elig = evaluateDriveEligibility({ profile: prof, drive, isVerifiedStudent: Boolean(r.studentId) });
          Object.assign(r, {
            driveId: drive ? String(drive._id) : r.driveId,
            companyName: effCompany || r.companyName,
            jobRole: effRole || r.jobRole,
            jdSnippet: effJd.slice(0, 500),
            atsScore: ai.atsScore,
            jdMatchScore: ai.jdMatchScore,
            resumeCompletionPct: ai.resumeCompletionPct || r.resumeCompletionPct,
            skills: ai.extractedTechnicalSkills.length ? ai.extractedTechnicalSkills : r.skills,
            softSkills: ai.extractedSoftSkills.length ? ai.extractedSoftSkills : r.softSkills,
            matchingSkills: ai.matchingSkills,
            missingSkills: ai.missingSkills,
            missingSoftSkills: ai.missingSoftSkills,
            educationAlignment: ai.educationAlignment,
            resumeFeedback: ai.resumeFeedback,
            analysisMetadata: ai.analysisMetadata,
            eligibilityStatus: elig.eligibilityStatus,
            eligibilityNotes: elig.eligibilityNotes,
            rankingScore: computeTransparentRankingScore({
              atsScore: ai.atsScore,
              jdMatchScore: ai.jdMatchScore,
              cgpa: r.cgpa,
              resumeCompletionPct: ai.resumeCompletionPct || r.resumeCompletionPct,
            }),
            screenedBy: req.userId,
            screenedAt: now,
            updatedAt: now,
          });
          r.auditLogs = r.auditLogs || [];
          r.auditLogs.push({
            actorId: req.userId,
            actorName: req.user.name || "Placement Cell",
            actorRole: req.user.role,
            action: "JD_SCREENED",
            details: `Screened for ${effCompany || "Custom JD"} - ${effRole || "Role"} (ATS: ${ai.atsScore}%, JD: ${ai.jdMatchScore}%)`,
            timestamp: now,
          });
          screenedResults.push(r);
        } else {
          const u = target.user;
          const prof = target.profile;
          const isStudio = target.mode === "student_studio";
          const ai = await screenResumeAgainstJdWithGemini({
            rawText: isStudio ? "" : target.uploadedDoc.parsedData?.text || "",
            structuredData: isStudio ? target.studioDoc.data : target.uploadedDoc.structuredData,
            companyName: effCompany,
            jobRole: effRole,
            jobDescription: effJd,
            requiredSkills: effSkills,
          });
          const elig = evaluateDriveEligibility({ profile: prof, drive, isVerifiedStudent: true });
          const created = {
            _id: newObjectId(),
            batchId: null,
            studentId: String(u._id),
            studioResumeId: isStudio ? String(target.studioDoc._id) : null,
            uploadedResumeId: !isStudio ? String(target.uploadedDoc._id) : null,
            driveId: drive ? String(drive._id) : null,
            sourceType: isStudio ? "studio" : "uploaded",
            originalFilename: isStudio ? `${target.studioDoc.title}.pdf` : target.uploadedDoc.originalName,
            structuredData: isStudio ? target.studioDoc.data : target.uploadedDoc.structuredData,
            extractedText: !isStudio ? target.uploadedDoc.parsedData?.text || "" : "",
            candidateName: prof?.fullName || u.name,
            candidateEmail: u.email,
            authorizedStudentId: prof?.enrollmentNumber || String(u._id).slice(-8).toUpperCase(),
            course: prof?.course || "",
            department: prof?.specialization || prof?.course || "",
            cgpa: prof?.currentCGPA ?? null,
            graduationYear: prof?.graduationYear ?? null,
            backlogs: prof?.backlogs ?? 0,
            eligibilityStatus: elig.eligibilityStatus,
            eligibilityNotes: elig.eligibilityNotes,
            skills: ai.extractedTechnicalSkills,
            softSkills: ai.extractedSoftSkills,
            resumeCompletionPct: ai.resumeCompletionPct,
            atsScore: ai.atsScore,
            jdMatchScore: ai.jdMatchScore,
            rankingScore: computeTransparentRankingScore({
              atsScore: ai.atsScore,
              jdMatchScore: ai.jdMatchScore,
              cgpa: prof?.currentCGPA ?? null,
              resumeCompletionPct: ai.resumeCompletionPct,
            }),
            matchingSkills: ai.matchingSkills,
            missingSkills: ai.missingSkills,
            missingSoftSkills: ai.missingSoftSkills,
            educationAlignment: ai.educationAlignment,
            resumeFeedback: ai.resumeFeedback,
            companyName: effCompany,
            jobRole: effRole,
            jdSnippet: effJd.slice(0, 500),
            analysisMetadata: ai.analysisMetadata,
            needsManualReview: false,
            shortlistStatus: "Pending",
            shortlistedForDriveId: null,
            shortlistedCompany: "",
            reviewNotes: "",
            screenedBy: req.userId,
            screenedAt: now,
            auditLogs: [
              {
                actorId: req.userId,
                actorName: req.user.name || "Placement Cell",
                actorRole: req.user.role,
                action: "JD_SCREENED",
                details: `Screened for ${effCompany || "Custom JD"} - ${effRole || "Role"}`,
                timestamp: now,
              },
            ],
            createdAt: now,
            updatedAt: now,
          };
          store.screeningResults.unshift(created);
          screenedResults.push(created);
        }
      } catch (err) {
        errors.push(err.message);
        if (err.statusCode === 503 || err.status === 503 || /MY_GEMINI_API_KEY|GEMINI_API_KEY|OPENROUTER_API_KEY|GROQ_API_KEY|OPENAI_API_KEY|No AI provider/i.test(err.message)) {
          return res.status(err.statusCode || err.status || 503).json({ success: false, message: err.message });
        }
      }
    }

    saveStore();
    if (screenedResults.length === 0 && errors.length > 0) {
      return res.status(502).json({ success: false, message: errors[0] });
    }
    return res.json({
      success: true,
      message: `Screened ${screenedResults.length} candidate resume(s) against ${effCompany || "Job Description"}.`,
      results: screenedResults,
      errors,
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message || "Screening run failed." });
  }
});

offlineRouter.get("/tpo-screening/results", requireAuth, requireRole("admin"), (req, res) => {
  const sorted = [...store.screeningResults]
    .map(({ extractedText: _omit, ...rest }) => rest)
    .sort((a, b) => (b.rankingScore || 0) - (a.rankingScore || 0) || (b.jdMatchScore || 0) - (a.jdMatchScore || 0));
  const filtered = filterScreeningResults(sorted, req.query || {});
  res.json({ success: true, count: filtered.length, results: filtered });
});

offlineRouter.get("/tpo-screening/results/:id", requireAuth, requireRole("admin"), (req, res) => {
  const result = store.screeningResults.find((r) => String(r._id) === String(req.params.id));
  if (!result) return res.status(404).json({ success: false, message: "Screening result not found." });
  res.json({ success: true, result });
});

offlineRouter.get("/tpo-screening/resumes/:id/file", requireAuth, requireRole("admin"), (req, res) => {
  const result = store.screeningResults.find((r) => String(r._id) === String(req.params.id));
  if (!result) return res.status(404).json({ success: false, message: "Record not found." });
  if (result.storedFilePath && fs.existsSync(result.storedFilePath)) {
    return res.download(result.storedFilePath, result.originalFilename || `resume.${result.fileType || "pdf"}`);
  }
  return res.status(404).json({ success: false, message: "Original file not stored locally for this record." });
});

offlineRouter.patch("/tpo-screening/results/:id/shortlist", requireAuth, requireRole("admin"), (req, res) => {
  const result = store.screeningResults.find((r) => String(r._id) === String(req.params.id));
  if (!result) return res.status(404).json({ success: false, message: "Candidate screening record not found." });
  const allowed = ["Pending", "Shortlisted", "Hold", "Removed"];
  const nextStatus = allowed.includes(req.body?.shortlistStatus) ? req.body.shortlistStatus : result.shortlistStatus;
  const now = new Date().toISOString();
  result.shortlistStatus = nextStatus;
  if (req.body?.driveId !== undefined) result.shortlistedForDriveId = req.body.driveId || null;
  if (req.body?.companyName !== undefined) result.shortlistedCompany = String(req.body.companyName).trim();
  if (req.body?.reviewNotes !== undefined) result.reviewNotes = String(req.body.reviewNotes).slice(0, 2000);
  result.updatedAt = now;
  result.auditLogs = result.auditLogs || [];
  result.auditLogs.push({
    actorId: req.userId,
    actorName: req.user.name || "Placement Cell",
    actorRole: req.user.role,
    action: `SHORTLIST_${nextStatus.toUpperCase()}`,
    details: result.reviewNotes ? `Note: ${result.reviewNotes}` : `Shortlist status changed to ${nextStatus}`,
    timestamp: now,
  });
  saveStore();
  res.json({ success: true, result });
});

offlineRouter.post("/tpo-screening/shortlist/bulk", requireAuth, requireRole("admin"), (req, res) => {
  const ids = Array.isArray(req.body?.ids) ? req.body.ids.map(String) : [];
  const status = ["Pending", "Shortlisted", "Hold", "Removed"].includes(req.body?.shortlistStatus)
    ? req.body.shortlistStatus
    : "Shortlisted";
  const now = new Date().toISOString();
  const updated = [];
  for (const id of ids) {
    const r = store.screeningResults.find((item) => String(item._id) === id);
    if (!r) continue;
    r.shortlistStatus = status;
    if (req.body?.companyName) r.shortlistedCompany = String(req.body.companyName).trim();
    if (req.body?.driveId) r.shortlistedForDriveId = String(req.body.driveId);
    if (req.body?.reviewNotes) r.reviewNotes = String(req.body.reviewNotes).slice(0, 2000);
    r.updatedAt = now;
    r.auditLogs = r.auditLogs || [];
    r.auditLogs.push({
      actorId: req.userId,
      actorName: req.user.name || "Placement Cell",
      actorRole: req.user.role,
      action: `BULK_SHORTLIST_${status.toUpperCase()}`,
      details: `Status set to ${status}`,
      timestamp: now,
    });
    updated.push(r);
  }
  saveStore();
  res.json({ success: true, count: updated.length, results: updated });
});

offlineRouter.get("/tpo-screening/shortlist/export", requireAuth, requireRole("admin"), (req, res) => {
  const format = String(req.query.format || "xlsx").toLowerCase() === "csv" ? "csv" : "xlsx";
  const sorted = [...store.screeningResults].sort((a, b) => (b.rankingScore || 0) - (a.rankingScore || 0));
  const filtered = filterScreeningResults(sorted, req.query || {});
  const buffer = buildShortlistWorkbookBuffer(filtered, format);
  const filename = `kmv_shortlist_${new Date().toISOString().slice(0, 10)}.${format}`;
  if (format === "csv") res.setHeader("Content-Type", "text/csv; charset=utf-8");
  else res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
  res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
  return res.send(buffer);
});

offlineRouter.get("/tpo-screening/analytics", requireAuth, requireRole("admin"), (req, res) => {
  const students = store.users.filter((u) => u.role === "student");
  const analytics = buildBatchAnalytics({
    students,
    profiles: store.studentProfiles,
    studioDocs: store.resumeStudios,
    uploadedResumes: store.uploadedResumes,
    screeningResults: store.screeningResults,
    drives: store.drives,
    filters: req.query || {},
  });
  res.json({ success: true, ...analytics });
});

offlineRouter.post("/tpo-screening/results/:id/notify", requireAuth, requireRole("admin"), (req, res) => {
  const result = store.screeningResults.find((r) => String(r._id) === String(req.params.id));
  if (!result || !result.studentId) {
    return res.status(400).json({ success: false, message: "Only verified student records can receive portal notifications." });
  }
  const message = String(req.body?.message || "").trim() || `Placement Cell completed a resume screening review${result.companyName ? ` for ${result.companyName}` : ""}.`;
  const notif = {
    _id: newObjectId(),
    userId: String(result.studentId),
    title: "Placement Cell Resume Review Update",
    message,
    type: "resume_review",
    isRead: false,
    createdAt: new Date().toISOString(),
  };
  store.notifications.unshift(notif);
  saveStore();
  req.app?.get("io")?.to(`user:${result.studentId}`).emit("notification:new", notif);
  res.json({ success: true, notification: notif });
});

function getOfflineContext() {
  return { store, saveStore, newObjectId, findUserById };
}

module.exports = {
  offlineRouter,
  findUserById,
  getOfflineContext,
};

offlineRouter.use("/skillproof", (req, res, next) =>
  require("../routes/skillProofRoutes")(req, res, next)
);
offlineRouter.use("/interviews", (req, res, next) =>
  require("../routes/interviewRoutes")(req, res, next)
);
offlineRouter.use("/coding", (req, res, next) =>
  require("../routes/codingLabRoutes")(req, res, next)
);
offlineRouter.use("/resume-extras", (req, res, next) =>
  require("../routes/resumeExtrasRoutes")(req, res, next)
);

