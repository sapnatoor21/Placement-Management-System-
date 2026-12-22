const express = require("express");

const {
  getMe,
  registerUser,
  loginUser,
  verifyLoginOTP,
  sendDirectLoginOTP,
  sendEmailVerificationOTP,
  verifyEmailOTP,
  sendRecruiterSetupOTP,
  verifyRecruiterSetupOTP,
  setRecruiterPassword,
  forgotPassword,
  verifyForgotPasswordOTP,
  resetPassword,
  googleLogin,
  changePassword,
} = require("../controllers/authController");

const router = express.Router();


// =====================================================
// REGISTER
// =====================================================

router.post("/register", registerUser);
router.put("/change-password", require("../middleware/authMiddleware"), changePassword);
router.post("/register-student", (req, res, next) => {
  req.body = { ...(req.body || {}), role: "student" };
  next();
}, registerUser);
router.get("/me", require("../middleware/authMiddleware"), getMe);


// =====================================================
// PASSWORD LOGIN
// =====================================================

router.post(
  "/login",
  loginUser
);


// =====================================================
// LOGIN OTP VERIFICATION
// =====================================================

router.post(
  "/verify-login-otp",
  verifyLoginOTP
);


// =====================================================
// DIRECT OTP LOGIN
// No password required
// =====================================================

router.post(
  "/send-login-otp",
  sendDirectLoginOTP
);

router.post(
  "/resend-login-otp",
  sendDirectLoginOTP
);

router.post(
  "/send-verification-otp",
  sendEmailVerificationOTP
);

router.post(
  "/resend-verification-otp",
  sendEmailVerificationOTP
);

router.post(
  "/verify-email-otp",
  verifyEmailOTP
);

// =====================================================
// RECRUITER FIRST-TIME ONBOARDING (ADMIN INVITED ONLY)
// =====================================================

router.post("/recruiter/send-setup-otp", sendRecruiterSetupOTP);
router.post("/recruiter/verify-setup-otp", verifyRecruiterSetupOTP);
router.post("/recruiter/set-password", setRecruiterPassword);

// Explicitly block any public recruiter or admin registration endpoints
router.post("/register-recruiter", (_req, res) =>
  res.status(403).json({
    success: false,
    message: "Public recruiter registration is disabled. Recruiter accounts are created only by the Placement Cell administrator.",
  })
);
router.post("/register-admin", (_req, res) =>
  res.status(403).json({
    success: false,
    message: "Public admin registration is disabled.",
  })
);



// =====================================================
// FORGOT PASSWORD
// =====================================================

router.post(
  "/forgot-password",
  forgotPassword
);


// =====================================================
// VERIFY FORGOT PASSWORD OTP
// =====================================================

router.post(
  "/verify-forgot-password-otp",
  verifyForgotPasswordOTP
);


// =====================================================
// RESET PASSWORD
// =====================================================

router.post(
  "/reset-password",
  resetPassword
);


// =====================================================
// GOOGLE LOGIN
// =====================================================

router.post(
  "/google",
  googleLogin
);


module.exports = router;