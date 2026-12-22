
const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");
const User = require("../models/User");

async function authMiddleware(req, res, next) {
  try {
    const authorization = req.headers.authorization || "";

    if (!authorization.startsWith("Bearer ")) {
      return res.status(401).json({
        success: false,
        message: "Authentication token is required.",
      });
    }

    const token = authorization.slice(7).trim();

    if (!token) {
      return res.status(401).json({
        success: false,
        message: "Authentication token is missing.",
      });
    }

    if (!process.env.JWT_SECRET) {
      console.error("JWT_SECRET is not configured.");
      return res.status(500).json({
        success: false,
        message: "Authentication is not configured.",
      });
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const userId = decoded.id || decoded._id || decoded.userId;

    if (!userId || !mongoose.isValidObjectId(userId)) {
      return res.status(401).json({
        success: false,
        message: "Invalid authentication token.",
      });
    }

    const user = await User.findById(userId).select(
      "_id name email role isEmailVerified isActive accountStatus verificationStatus requiresPasswordSetup"
    );

    if (!user || user.isActive === false) {
      return res.status(401).json({
        success: false,
        message: "Your account is inactive or no longer available. Please contact the Placement Cell.",
      });
    }

    if (
      ["Inactive", "Rejected", "Blocked", "Pending Verification", "Pending Approval"].includes(
        user.accountStatus
      ) ||
      (user.role === "recruiter" &&
        (user.verificationStatus === "Rejected" || user.requiresPasswordSetup === true))
    ) {
      return res.status(403).json({
        success: false,
        message: "Your account does not currently have active portal access. Please contact the Placement Cell.",
      });
    }

    req.user = user;
    req.userId = user._id.toString();

    return next();
  } catch (error) {
    if (
      error.name === "JsonWebTokenError" ||
      error.name === "TokenExpiredError"
    ) {
      return res.status(401).json({
        success: false,
        message: "Your session is invalid or expired. Please sign in again.",
      });
    }

    console.error("Authentication error:", error);

    return res.status(500).json({
      success: false,
      message: "Authentication failed.",
    });
  }
}

module.exports = authMiddleware;
