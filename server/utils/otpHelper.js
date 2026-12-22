const crypto = require("crypto");

const OTP_EXPIRY_MS = 5 * 60 * 1000; // 5 minutes
const OTP_RESEND_COOLDOWN_MS = 60 * 1000; // 60 seconds
const OTP_MAX_ATTEMPTS = 5;
const OTP_RATE_WINDOW_MS = 15 * 60 * 1000; // 15 minutes
const OTP_MAX_REQUESTS_PER_WINDOW = 5;

const requestLog = new Map();

const EPHEMERAL_OTP_SECRET = crypto.randomBytes(32).toString("hex");

function getHmacSecret() {
  return String(process.env.JWT_SECRET || EPHEMERAL_OTP_SECRET);
}

function generateSecureOtp() {
  return crypto.randomInt(100000, 1000000).toString();
}

function hashOtp(email, otp, purpose = "login") {
  const normalizedEmail = String(email || "").trim().toLowerCase();
  const normalizedOtp = String(otp || "").trim();
  return crypto
    .createHmac("sha256", getHmacSecret())
    .update(`${purpose}:${normalizedEmail}:${normalizedOtp}`)
    .digest("hex");
}

function verifyOtpHash(email, otp, purpose, storedHash) {
  if (!storedHash || typeof storedHash !== "string") return false;
  const candidate = String(otp || "").trim();
  if (!/^\d{6}$/.test(candidate)) return false;

  const expectedHex = hashOtp(email, candidate, purpose);
  const a = Buffer.from(expectedHex, "hex");
  const b = Buffer.from(storedHash, "hex");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function checkResendCooldown(lastSentAt) {
  if (!lastSentAt) return { allowed: true, retryAfterSeconds: 0 };
  const lastMs = new Date(lastSentAt).getTime();
  if (!Number.isFinite(lastMs)) return { allowed: true, retryAfterSeconds: 0 };
  const elapsed = Date.now() - lastMs;
  if (elapsed < OTP_RESEND_COOLDOWN_MS) {
    return {
      allowed: false,
      retryAfterSeconds: Math.max(1, Math.ceil((OTP_RESEND_COOLDOWN_MS - elapsed) / 1000)),
    };
  }
  return { allowed: true, retryAfterSeconds: 0 };
}

function checkOtpRequestRateLimit(email, purpose = "login") {
  const key = `${purpose}:${String(email || "").trim().toLowerCase()}`;
  const now = Date.now();
  const recent = (requestLog.get(key) || []).filter((ts) => now - ts < OTP_RATE_WINDOW_MS);
  if (recent.length >= OTP_MAX_REQUESTS_PER_WINDOW) {
    const oldest = recent[0];
    const retryAfterSeconds = Math.max(1, Math.ceil((OTP_RATE_WINDOW_MS - (now - oldest)) / 1000));
    return { allowed: false, retryAfterSeconds };
  }
  recent.push(now);
  requestLog.set(key, recent);
  return { allowed: true, retryAfterSeconds: 0 };
}

function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(email || "").trim().toLowerCase());
}

module.exports = {
  OTP_EXPIRY_MS,
  OTP_RESEND_COOLDOWN_MS,
  OTP_MAX_ATTEMPTS,
  OTP_MAX_REQUESTS_PER_WINDOW,
  generateSecureOtp,
  hashOtp,
  verifyOtpHash,
  checkResendCooldown,
  checkOtpRequestRateLimit,
  isValidEmail,
};
