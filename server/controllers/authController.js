const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");

const User = require("../models/User");
const StudentProfile = require("../models/StudentProfile");

const {
  sendLoginOTP,
  sendPasswordResetOTP,
  sendEmailVerificationOTP: deliverEmailVerificationOTP,
  sendPasswordChangedEmail,
  sendRegistrationWelcomeEmail,
} = require("../utils/emailService");
const {
  OTP_EXPIRY_MS,
  OTP_MAX_ATTEMPTS,
  generateSecureOtp,
  hashOtp,
  verifyOtpHash,
  checkResendCooldown,
  checkOtpRequestRateLimit,
  isValidEmail,
} = require("../utils/otpHelper");

// =====================================================
// GENERATE OTP
// =====================================================

const generateOTP = () => generateSecureOtp();


const normalizePhoneNumber = (value) => {
  let digits = String(value || '').replace(/\D/g, '');
  if (digits.length === 10) digits = `91${digits}`;
  if (digits.length === 12 && digits.startsWith('91')) return `+${digits}`;
  if (digits.length >= 8 && digits.length <= 15) return `+${digits}`;
  return '';
};

// =====================================================
// CREATE JWT
// =====================================================

const createToken = (user) => {
  if (!process.env.JWT_SECRET) {
    throw new Error(
      "JWT_SECRET is missing in .env"
    );
  }

  return jwt.sign(
    {
      userId: user._id.toString(),
      role: user.role,
      email: user.email,
    },
    process.env.JWT_SECRET,
    {
      expiresIn: "7d",
    }
  );
};

const getMe = async (req, res) => {
  try {
    const token = (req.headers.authorization || "").replace(/^Bearer\s+/i, "");
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const userId = decoded.userId || decoded.id || decoded._id;
    const user = await User.findById(userId).select("-password");
    if (!user) return res.status(404).json({ success: false, message: "Account not found." });
    return res.json({ success: true, user: { ...user.toObject(), id: user._id.toString() } });
  } catch (error) {
    return res.status(401).json({ success: false, message: "Session is invalid or expired." });
  }
};

// =====================================================
// REGISTER
// =====================================================

const registerUser = async (req, res) => {
  try {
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
        message: "Public registration is available for student accounts only. Recruiter and admin accounts must be provisioned by the placement office.",
      });
    }

    if (!name?.trim() || !email?.trim() || !phone?.trim() || !password) {
      return res.status(400).json({
        success: false,
        message: "Name, email, phone and password are required.",
      });
    }

    if (password.length < 6) {
      return res.status(400).json({
        success: false,
        message: "Password must be at least 6 characters.",
      });
    }

    const normalizedEmail = String(email).toLowerCase().trim();
    const normalizedPhone = normalizePhoneNumber(phone);
    if (!normalizedPhone) {
      return res.status(400).json({
        success: false,
        message: "Enter a valid mobile number. Use +91 followed by 10 digits for Indian numbers.",
      });
    }

    let user = await User.findOne({ email: normalizedEmail });
    if (user?.isEmailVerified) {
      return res.status(409).json({
        success: false,
        message: "An account with this email already exists. Please sign in instead.",
      });
    }

    const hashedPassword = await bcrypt.hash(password, 10);
    if (user) {
      // Upgrade an older pending/unverified registration without sending OTP.
      user.name = name.trim();
      user.phone = normalizedPhone;
      user.password = hashedPassword;
      user.role = "student";
      user.isActive = true;
      user.isEmailVerified = true;
      user.course = String(course || "").trim();
      user.semester = String(semester || "").trim();
      user.college = String(collegeName || "").trim();
      await user.save();
    } else {
      user = await User.create({
        name: name.trim(),
        email: normalizedEmail,
        phone: normalizedPhone,
        password: hashedPassword,
        role: "student",
        isActive: true,
        isEmailVerified: true,
        course: String(course || "").trim(),
        semester: String(semester || "").trim(),
        college: String(collegeName || "").trim(),
      });
    }

    try {
      await StudentProfile.findOneAndUpdate(
        { user: user._id },
        {
          $set: {
            user: user._id,
            fullName: name.trim(),
            phone: normalizedPhone,
            enrollmentNumber: String(enrollmentNumber || "").trim(),
            collegeName: String(collegeName || "").trim(),
            course: String(course || "").trim(),
            semester: String(semester || "").trim(),
          },
        },
        { upsert: true, new: true, setDefaultsOnInsert: true, runValidators: true }
      );
    } catch (profileError) {
      if (!user.isNew) {
        console.error("STUDENT PROFILE CREATE ERROR:", profileError.message);
      } else {
        await User.deleteOne({ _id: user._id });
      }
      throw profileError;
    }

    sendRegistrationWelcomeEmail({
      to: user.email,
      name: user.name,
      role: user.role,
      course: user.course,
      recipientId: user._id,
    }).catch((mailErr) => console.warn("WELCOME EMAIL SKIPPED:", mailErr.message));

    const token = createToken(user);
    return res.status(201).json({
      success: true,
      message: "Student account created successfully. You are now signed in.",
      token,
      user: {
        id: user._id.toString(),
        _id: user._id.toString(),
        name: user.name,
        email: user.email,
        phone: user.phone,
        role: user.role,
        course: user.course,
        semester: user.semester,
        college: user.college,
        isEmailVerified: true,
      },
    });
  } catch (error) {
    console.error("REGISTER ERROR:", error);
    return res.status(500).json({
      success: false,
      message: error.code === 11000
        ? "An account with this email already exists."
        : "Registration failed. Please check the details and try again.",
      ...(process.env.NODE_ENV !== "production" ? { error: error.message } : {}),
    });
  }
};

// =====================================================
// LOGIN
// Email + OTP
// =====================================================

const loginUser = async (req, res) => {
  try {
    const { email, password } = req.body || {};
    if (!email || !password) {
      return res.status(400).json({ success: false, message: "Email and password are required." });
    }
    const normalizedEmail = String(email).toLowerCase().trim();
    const user = await User.findOne({ email: normalizedEmail }).select("+password");
    if (!user) return res.status(401).json({ success: false, message: "Invalid email or password." });
    if (user.isActive === false) return res.status(403).json({ success: false, message: "Your account is inactive." });
    if (!user.isEmailVerified) return res.status(403).json({ success: false, requiresVerification: true, message: "Please verify your email address before signing in. Use Resend OTP from the registration flow." });
    const validPassword = await bcrypt.compare(password, user.password);
    if (!validPassword) return res.status(401).json({ success: false, message: "Invalid email or password." });
    return res.json({
      success: true,
      message: "Login successful.",
      token: createToken(user),
      user: { id: user._id.toString(), _id: user._id.toString(), name: user.name, email: user.email, phone: user.phone, role: user.role, course: user.course, semester: user.semester, college: user.college, companyName: user.companyName || "", industry: user.industry || "", location: user.location || "", isEmailVerified: user.isEmailVerified },
    });
  } catch (error) {
    console.error("LOGIN ERROR:", error);
    return res.status(500).json({ success: false, message: "Unable to sign in." });
  }
};

// =====================================================
// VERIFY LOGIN OTP
// =====================================================

const verifyLoginOTP = async (
  req,
  res
) => {
  try {
    const { email, otp } = req.body;

    if (!isValidEmail(email) || !/^\d{6}$/.test(String(otp || "").trim())) {
      return res.status(400).json({
        success: false,
        message: "A valid email address and 6-digit OTP are required.",
      });
    }

    const normalizedEmail =
      email.toLowerCase().trim();

    const user = await User.findOne({
      email: normalizedEmail,
    }).select("+loginOTP +loginOTPExpires +loginOTPAttempts");

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found.",
      });
    }

    if (!user.isActive) {
      return res.status(403).json({
        success: false,
        message:
          "Your account is inactive.",
      });
    }

    if (!user.isEmailVerified) {
      return res.status(403).json({
        success: false,
        message:
          "Please verify your email first.",
      });
    }

    if (
      !user.loginOTP ||
      !user.loginOTPExpires
    ) {
      return res.status(400).json({
        success: false,
        message:
          "Login OTP not found. Please request a new OTP.",
      });
    }

    if (
      user.loginOTPExpires <
      new Date()
    ) {
      user.loginOTP = null;
      user.loginOTPExpires = null;
      user.loginOTPAttempts = 0;
      await user.save();
      return res.status(400).json({
        success: false,
        message:
          "Login OTP has expired (5 minutes limit). Please request a new OTP.",
      });
    }

    if (Number(user.loginOTPAttempts || 0) >= OTP_MAX_ATTEMPTS) {
      user.loginOTP = null;
      user.loginOTPExpires = null;
      user.loginOTPAttempts = 0;
      await user.save();
      return res.status(429).json({
        success: false,
        message: "Too many incorrect OTP attempts. Please request a new OTP.",
      });
    }

    if (!verifyOtpHash(normalizedEmail, otp, "login", user.loginOTP)) {
      const nextAttempts = Number(user.loginOTPAttempts || 0) + 1;
      if (nextAttempts >= OTP_MAX_ATTEMPTS) {
        user.loginOTP = null;
        user.loginOTPExpires = null;
        user.loginOTPAttempts = 0;
        await user.save();
        return res.status(429).json({
          success: false,
          message: "Too many incorrect OTP attempts. This OTP has been invalidated; please request a new one.",
        });
      }
      user.loginOTPAttempts = nextAttempts;
      await user.save();
      return res.status(400).json({
        success: false,
        attemptsRemaining: OTP_MAX_ATTEMPTS - nextAttempts,
        message: `Invalid login OTP. ${OTP_MAX_ATTEMPTS - nextAttempts} attempt(s) remaining.`,
      });
    }

    // Clear OTP (one-time use)
    user.loginOTP = null;
    user.loginOTPExpires = null;
    user.loginOTPAttempts = 0;

    await user.save();

    const token = createToken(user);

    return res.json({
      success: true,
      message: "Login successful.",
      token,

      user: {
        id: user._id,
        _id: user._id,
        name: user.name,
        email: user.email,
        phone: user.phone,
        role: user.role,
        companyName: user.companyName || "",
        industry: user.industry || "",
        location: user.location || "",
        isEmailVerified:
          user.isEmailVerified,
      },
    });
  } catch (error) {
    console.error(
      "VERIFY LOGIN OTP ERROR:",
      error
    );

    return res.status(500).json({
      success: false,
      message:
        "Login OTP verification failed.",
    });
  }
};

// =====================================================
// DIRECT LOGIN OTP
// =====================================================

const sendDirectLoginOTP = async (
  req,
  res
) => {
  try {
    const { email } = req.body;

    if (!isValidEmail(email)) {
      return res.status(400).json({
        success: false,
        message: "Enter a valid email address.",
      });
    }

    const normalizedEmail =
      email.toLowerCase().trim();

    const user = await User.findOne({
      email: normalizedEmail,
    }).select("+loginOTPLastSentAt");

    if (!user) {
      return res.status(404).json({
        success: false,
        message:
          "No account found with this email.",
      });
    }

    if (!user.isActive) {
      return res.status(403).json({
        success: false,
        message:
          "Your account is inactive.",
      });
    }

    if (!user.isEmailVerified) {
      return res.status(403).json({
        success: false,
        requiresVerification: true,
        email: normalizedEmail,
        message:
          "Please verify your email first.",
      });
    }

    const cooldown = checkResendCooldown(user.loginOTPLastSentAt);
    if (!cooldown.allowed) {
      return res.status(429).json({
        success: false,
        retryAfterSeconds: cooldown.retryAfterSeconds,
        message: `Please wait ${cooldown.retryAfterSeconds}s before requesting another OTP.`,
      });
    }

    const rate = checkOtpRequestRateLimit(normalizedEmail, "login");
    if (!rate.allowed) {
      return res.status(429).json({
        success: false,
        retryAfterSeconds: rate.retryAfterSeconds,
        message: "Too many OTP requests. Please try again later.",
      });
    }

    const otp = generateOTP();

    user.loginOTP = hashOtp(normalizedEmail, otp, "login");
    user.loginOTPExpires = new Date(Date.now() + OTP_EXPIRY_MS);
    user.loginOTPAttempts = 0;
    user.loginOTPLastSentAt = new Date();

    await user.save();

    try {
      const delivery = await sendLoginOTP(normalizedEmail, otp, user.name || "", user._id);
      return res.json({
        success: true,
        requiresOTP: true,
        email: normalizedEmail,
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
      await user.save();
      throw mailError;
    }
  } catch (error) {
    console.error(
      "SEND LOGIN OTP ERROR:",
      error.message
    );

    return res.status(error.statusCode || error.status || 502).json({
      success: false,
      errorCode: error.code || undefined,
      isDomainRestriction: Boolean(error.isDomainRestriction),
      sandboxMode: Boolean(error.sandboxMode),
      emailMode: error.emailMode || undefined,
      message: error.message || "Unable to send login OTP. Check the configured email provider.",
    });
  }
};


// =====================================================
// FORGOT PASSWORD
// =====================================================

const forgotPassword = async (
  req,
  res
) => {
  try {
    const { email } = req.body;

    if (!isValidEmail(email)) {
      return res.status(400).json({
        success: false,
        message: "Enter a valid email address.",
      });
    }

    const normalizedEmail =
      email.toLowerCase().trim();

    const user = await User.findOne({
      email: normalizedEmail,
    }).select("+resetPasswordOTPLastSentAt");

    if (!user) {
      return res.status(404).json({
        success: false,
        message:
          "No account found with this email.",
      });
    }

    if (user.isActive === false) {
      return res.status(403).json({
        success: false,
        message: "Your account is inactive.",
      });
    }

    const cooldown = checkResendCooldown(user.resetPasswordOTPLastSentAt);
    if (!cooldown.allowed) {
      return res.status(429).json({
        success: false,
        retryAfterSeconds: cooldown.retryAfterSeconds,
        message: `Please wait ${cooldown.retryAfterSeconds}s before requesting another OTP.`,
      });
    }

    const rate = checkOtpRequestRateLimit(normalizedEmail, "reset");
    if (!rate.allowed) {
      return res.status(429).json({
        success: false,
        retryAfterSeconds: rate.retryAfterSeconds,
        message: "Too many password reset OTP requests. Please try again later.",
      });
    }

    const otp = generateOTP();

    user.resetPasswordOTP = hashOtp(normalizedEmail, otp, "reset");
    user.resetPasswordOTPExpires = new Date(Date.now() + OTP_EXPIRY_MS);
    user.resetPasswordOTPAttempts = 0;
    user.resetPasswordOTPLastSentAt = new Date();

    await user.save();

    try {
      const delivery = await sendPasswordResetOTP(normalizedEmail, otp, user.name || "", user._id);
      return res.json({
        success: true,
        email: normalizedEmail,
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
      await user.save();
      throw mailError;
    }
  } catch (error) {
    console.error(
      "FORGOT PASSWORD ERROR:",
      error.message
    );

    return res.status(error.statusCode || error.status || 502).json({
      success: false,
      errorCode: error.code || undefined,
      isDomainRestriction: Boolean(error.isDomainRestriction),
      sandboxMode: Boolean(error.sandboxMode),
      emailMode: error.emailMode || undefined,
      message:
        error.message || "Unable to send password reset OTP.",
    });
  }
};

// =====================================================
// VERIFY RESET PASSWORD OTP
// =====================================================

const verifyForgotPasswordOTP =
  async (req, res) => {
    try {
      const { email, otp } = req.body;

      if (!isValidEmail(email) || !/^\d{6}$/.test(String(otp || "").trim())) {
        return res.status(400).json({
          success: false,
          message:
            "A valid email address and 6-digit OTP are required.",
        });
      }

      const normalizedEmail =
        email.toLowerCase().trim();

      const user = await User.findOne({
        email: normalizedEmail,
      }).select("+resetPasswordOTP +resetPasswordOTPExpires +resetPasswordOTPAttempts");

      if (!user) {
        return res.status(404).json({
          success: false,
          message: "User not found.",
        });
      }

      if (user.isActive === false) {
        return res.status(403).json({
          success: false,
          message: "Your account is inactive.",
        });
      }

      if (
        !user.resetPasswordOTP ||
        !user.resetPasswordOTPExpires
      ) {
        return res.status(400).json({
          success: false,
          message:
            "Reset OTP not found. Please request a new OTP.",
        });
      }

      if (
        user.resetPasswordOTPExpires <
        new Date()
      ) {
        user.resetPasswordOTP = null;
        user.resetPasswordOTPExpires = null;
        user.resetPasswordOTPAttempts = 0;
        await user.save();
        return res.status(400).json({
          success: false,
          message:
            "Reset OTP has expired.",
        });
      }

      if (Number(user.resetPasswordOTPAttempts || 0) >= OTP_MAX_ATTEMPTS) {
        user.resetPasswordOTP = null;
        user.resetPasswordOTPExpires = null;
        user.resetPasswordOTPAttempts = 0;
        await user.save();
        return res.status(429).json({
          success: false,
          message: "Too many incorrect OTP attempts. Please request a new OTP.",
        });
      }

      if (!verifyOtpHash(normalizedEmail, otp, "reset", user.resetPasswordOTP)) {
        const nextAttempts = Number(user.resetPasswordOTPAttempts || 0) + 1;
        user.resetPasswordOTPAttempts = nextAttempts >= OTP_MAX_ATTEMPTS ? 0 : nextAttempts;
        if (nextAttempts >= OTP_MAX_ATTEMPTS) {
          user.resetPasswordOTP = null;
          user.resetPasswordOTPExpires = null;
        }
        await user.save();
        return res.status(nextAttempts >= OTP_MAX_ATTEMPTS ? 429 : 400).json({
          success: false,
          message: "Invalid reset OTP.",
        });
      }

      return res.json({
        success: true,
        message:
          "Reset OTP verified successfully.",
      });
    } catch (error) {
      console.error(
        "VERIFY RESET OTP ERROR:",
        error
      );

      return res.status(500).json({
        success: false,
        message:
          "Reset OTP verification failed.",
      });
    }
  };

// =====================================================
// RESET PASSWORD
// =====================================================

const resetPassword = async (
  req,
  res
) => {
  try {
    const {
      email,
      otp,
      newPassword,
      confirmPassword,
    } = req.body;

    if (!isValidEmail(email) || !/^\d{6}$/.test(String(otp || "").trim()) || !newPassword || !confirmPassword) {
      return res.status(400).json({
        success: false,
        message:
          "A valid email address, 6-digit OTP, and matching passwords are required.",
      });
    }

    if (newPassword.length < 6) {
      return res.status(400).json({
        success: false,
        message:
          "Password must be at least 6 characters.",
      });
    }

    if (
      newPassword !== confirmPassword
    ) {
      return res.status(400).json({
        success: false,
        message:
          "Passwords do not match.",
      });
    }

    const normalizedEmail =
      email.toLowerCase().trim();

    const user = await User.findOne({
      email: normalizedEmail,
    }).select("+resetPasswordOTP +resetPasswordOTPExpires +resetPasswordOTPAttempts");

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found.",
      });
    }

    if (user.isActive === false) {
      return res.status(403).json({
        success: false,
        message: "Your account is inactive.",
      });
    }

    if (
      !user.resetPasswordOTP ||
      !user.resetPasswordOTPExpires
    ) {
      return res.status(400).json({
        success: false,
        message:
          "Password reset OTP not found.",
      });
    }

    if (
      user.resetPasswordOTPExpires <
      new Date()
    ) {
      user.resetPasswordOTP = null;
      user.resetPasswordOTPExpires = null;
      user.resetPasswordOTPAttempts = 0;
      await user.save();
      return res.status(400).json({
        success: false,
        message:
          "Password reset OTP has expired.",
      });
    }

    if (Number(user.resetPasswordOTPAttempts || 0) >= OTP_MAX_ATTEMPTS) {
      user.resetPasswordOTP = null;
      user.resetPasswordOTPExpires = null;
      user.resetPasswordOTPAttempts = 0;
      await user.save();
      return res.status(429).json({
        success: false,
        message: "Too many incorrect OTP attempts. Please request a new OTP.",
      });
    }

    if (!verifyOtpHash(normalizedEmail, otp, "reset", user.resetPasswordOTP)) {
      const nextAttempts = Number(user.resetPasswordOTPAttempts || 0) + 1;
      if (nextAttempts >= OTP_MAX_ATTEMPTS) {
        user.resetPasswordOTP = null;
        user.resetPasswordOTPExpires = null;
        user.resetPasswordOTPAttempts = 0;
        await user.save();
        return res.status(429).json({
          success: false,
          message: "Too many incorrect OTP attempts. This OTP has been invalidated; please request a new one.",
        });
      }
      user.resetPasswordOTPAttempts = nextAttempts;
      await user.save();
      return res.status(400).json({
        success: false,
        attemptsRemaining: OTP_MAX_ATTEMPTS - nextAttempts,
        message: `Invalid password reset OTP. ${OTP_MAX_ATTEMPTS - nextAttempts} attempt(s) remaining.`,
      });
    }

    user.password =
      await bcrypt.hash(
        newPassword,
        10
      );

    user.resetPasswordOTP = null;
    user.resetPasswordOTPExpires = null;
    user.resetPasswordOTPAttempts = 0;

    await user.save();

    sendPasswordChangedEmail({
      to: user.email,
      name: user.name || "",
      recipientId: user._id,
    }).catch((mailErr) => console.warn("PASSWORD RESET CONFIRM EMAIL SKIPPED:", mailErr.message));

    return res.json({
      success: true,
      message:
        "Password reset successfully. You can now login.",
    });
  } catch (error) {
    console.error(
      "RESET PASSWORD ERROR:",
      error
    );

    return res.status(500).json({
      success: false,
      message:
        "Unable to reset password.",
    });
  }
};

// =====================================================
// GOOGLE LOGIN
// =====================================================

const googleLogin = async (
  req,
  res
) => {
  return res.status(501).json({
    success: false,
    message:
      "Google Login is temporarily unavailable. Please use Email OTP Login.",
  });
};

// =====================================================
// EXPORT
// =====================================================


const changePassword = async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body || {};
    if (!currentPassword || !newPassword || String(newPassword).length < 8) {
      return res.status(400).json({ success: false, message: "Current password and a new password of at least 8 characters are required." });
    }
    const user = await User.findById(req.user._id).select("+password");
    if (!user) return res.status(404).json({ success: false, message: "Account not found." });
    const valid = await bcrypt.compare(currentPassword, user.password);
    if (!valid) return res.status(400).json({ success: false, message: "Current password is incorrect." });
    user.password = await bcrypt.hash(newPassword, 12);
    await user.save();
    sendPasswordChangedEmail({
      to: user.email,
      name: user.name || "",
      recipientId: user._id,
    }).catch((mailErr) => console.warn("PASSWORD CHANGE CONFIRM EMAIL SKIPPED:", mailErr.message));
    return res.json({ success: true, message: "Password changed successfully. Please sign in again on other devices." });
  } catch (error) {
    console.error("CHANGE PASSWORD ERROR:", error);
    return res.status(500).json({ success: false, message: "Unable to change password." });
  }
};

// =====================================================
// EMAIL VERIFICATION OTP
// =====================================================

const sendEmailVerificationOTP = async (req, res) => {
  try {
    const { email } = req.body || {};

    if (!isValidEmail(email)) {
      return res.status(400).json({
        success: false,
        message: "Enter a valid email address.",
      });
    }

    const normalizedEmail = email.toLowerCase().trim();
    const user = await User.findOne({ email: normalizedEmail }).select(
      "+emailVerificationOTPLastSentAt"
    );

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "No account found with this email.",
      });
    }

    if (user.isActive === false) {
      return res.status(403).json({
        success: false,
        message: "Your account is inactive.",
      });
    }

    if (user.isEmailVerified) {
      return res.status(400).json({
        success: false,
        alreadyVerified: true,
        message: "This email address is already verified. You can sign in directly.",
      });
    }

    const cooldown = checkResendCooldown(user.emailVerificationOTPLastSentAt);
    if (!cooldown.allowed) {
      return res.status(429).json({
        success: false,
        retryAfterSeconds: cooldown.retryAfterSeconds,
        message: `Please wait ${cooldown.retryAfterSeconds}s before requesting another OTP.`,
      });
    }

    const rate = checkOtpRequestRateLimit(normalizedEmail, "verify");
    if (!rate.allowed) {
      return res.status(429).json({
        success: false,
        retryAfterSeconds: rate.retryAfterSeconds,
        message: "Too many verification OTP requests. Please try again later.",
      });
    }

    const otp = generateOTP();
    user.emailVerificationOTP = hashOtp(normalizedEmail, otp, "verify");
    user.emailVerificationOTPExpires = new Date(Date.now() + OTP_EXPIRY_MS);
    user.emailVerificationOTPAttempts = 0;
    user.emailVerificationOTPLastSentAt = new Date();
    await user.save();

    try {
      const delivery = await deliverEmailVerificationOTP(
        normalizedEmail,
        otp,
        user.name || "",
        user._id
      );
      return res.json({
        success: true,
        requiresVerification: true,
        email: normalizedEmail,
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
      await user.save();
      throw mailError;
    }
  } catch (error) {
    console.error("SEND VERIFICATION OTP ERROR:", error.message);
    return res.status(error.statusCode || error.status || 502).json({
      success: false,
      errorCode: error.code || undefined,
      isDomainRestriction: Boolean(error.isDomainRestriction),
      sandboxMode: Boolean(error.sandboxMode),
      emailMode: error.emailMode || undefined,
      message:
        error.message ||
        "Unable to send verification OTP. Check the configured email provider.",
    });
  }
};

const verifyEmailOTP = async (req, res) => {
  try {
    const { email, otp } = req.body || {};

    if (!isValidEmail(email) || !/^\d{6}$/.test(String(otp || "").trim())) {
      return res.status(400).json({
        success: false,
        message: "A valid email address and 6-digit OTP are required.",
      });
    }

    const normalizedEmail = email.toLowerCase().trim();
    const user = await User.findOne({ email: normalizedEmail }).select(
      "+emailVerificationOTP +emailVerificationOTPExpires +emailVerificationOTPAttempts"
    );

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found.",
      });
    }

    if (user.isActive === false) {
      return res.status(403).json({
        success: false,
        message: "Your account is inactive.",
      });
    }

    if (user.isEmailVerified) {
      return res.status(400).json({
        success: false,
        alreadyVerified: true,
        message: "This email address is already verified. Please sign in.",
      });
    }

    if (!user.emailVerificationOTP || !user.emailVerificationOTPExpires) {
      return res.status(400).json({
        success: false,
        message: "Verification OTP not found. Please request a new OTP.",
      });
    }

    if (user.emailVerificationOTPExpires < new Date()) {
      user.emailVerificationOTP = null;
      user.emailVerificationOTPExpires = null;
      user.emailVerificationOTPAttempts = 0;
      await user.save();
      return res.status(400).json({
        success: false,
        message: "Verification OTP has expired (5 minutes limit). Please request a new OTP.",
      });
    }

    if (Number(user.emailVerificationOTPAttempts || 0) >= OTP_MAX_ATTEMPTS) {
      user.emailVerificationOTP = null;
      user.emailVerificationOTPExpires = null;
      user.emailVerificationOTPAttempts = 0;
      await user.save();
      return res.status(429).json({
        success: false,
        message: "Too many incorrect OTP attempts. Please request a new OTP.",
      });
    }

    if (!verifyOtpHash(normalizedEmail, otp, "verify", user.emailVerificationOTP)) {
      const nextAttempts = Number(user.emailVerificationOTPAttempts || 0) + 1;
      if (nextAttempts >= OTP_MAX_ATTEMPTS) {
        user.emailVerificationOTP = null;
        user.emailVerificationOTPExpires = null;
        user.emailVerificationOTPAttempts = 0;
        await user.save();
        return res.status(429).json({
          success: false,
          message:
            "Too many incorrect OTP attempts. This OTP has been invalidated; please request a new one.",
        });
      }
      user.emailVerificationOTPAttempts = nextAttempts;
      await user.save();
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
    await user.save();

    const token = createToken(user);
    return res.json({
      success: true,
      message: "Email verified successfully. You are now signed in.",
      token,
      user: {
        id: user._id.toString(),
        _id: user._id.toString(),
        name: user.name,
        email: user.email,
        phone: user.phone,
        role: user.role,
        course: user.course,
        semester: user.semester,
        college: user.college,
        companyName: user.companyName || "",
        industry: user.industry || "",
        location: user.location || "",
        isEmailVerified: true,
      },
    });
  } catch (error) {
    console.error("VERIFY EMAIL OTP ERROR:", error.message);
    return res.status(500).json({
      success: false,
      message: "Email verification failed.",
    });
  }
};

module.exports = {
  getMe,
  registerUser,
  loginUser,
  verifyLoginOTP,
  sendDirectLoginOTP,
  sendEmailVerificationOTP,
  verifyEmailOTP,

  forgotPassword,
  verifyForgotPasswordOTP,
  resetPassword,

  googleLogin,
  changePassword,
};