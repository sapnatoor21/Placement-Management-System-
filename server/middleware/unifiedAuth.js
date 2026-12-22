const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");
const authMiddleware = require("../middleware/authMiddleware");
const { getOfflineContext } = require("../utils/offlineStore");

async function unifiedAuth(req, res, next) {
  if (req.user && req.userId) return next();
  if (mongoose.connection.readyState === 1) {
    return authMiddleware(req, res, next);
  }
  try {
    const authHeader = req.headers.authorization || "";
    if (!authHeader.startsWith("Bearer ")) {
      return res.status(401).json({ success: false, message: "Authentication token is required." });
    }
    const token = authHeader.slice(7).trim();
    if (!token || !process.env.JWT_SECRET) {
      return res.status(401).json({ success: false, message: "Authentication token is missing." });
    }
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const userId = decoded.userId || decoded.id || decoded._id;
    const { findUserById } = getOfflineContext();
    const user = findUserById(userId);
    if (!user || user.isActive === false) {
      return res.status(401).json({ success: false, message: "Account not found or inactive." });
    }
    req.user = user;
    req.userId = String(user._id);
    return next();
  } catch {
    return res.status(401).json({ success: false, message: "Your session is invalid or expired. Please sign in again." });
  }
}

module.exports = unifiedAuth;
