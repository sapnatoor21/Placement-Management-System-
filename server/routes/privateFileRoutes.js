const express = require("express");
const multer = require("multer");
const crypto = require("crypto");
const mongoose = require("mongoose");
const path = require("path");
const streamifier = require("streamifier");
const cloudinary = require("../config/cloudinary");
const auth = require("../middleware/authMiddleware");
const PrivateFile = require("../models/PrivateFile");

const router = express.Router();
const ALLOWED_PRIVATE_MIME_TYPES = new Set([
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.ms-excel",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "application/vnd.ms-powerpoint",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  "text/plain",
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/gif",
]);
const ALLOWED_PRIVATE_EXTENSIONS = new Set([
  ".pdf",
  ".doc",
  ".docx",
  ".xls",
  ".xlsx",
  ".ppt",
  ".pptx",
  ".txt",
  ".png",
  ".jpg",
  ".jpeg",
  ".webp",
  ".gif",
]);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 25 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(String(file.originalname || "")).toLowerCase();
    const mime = String(file.mimetype || "").toLowerCase();
    if (ALLOWED_PRIVATE_EXTENSIONS.has(ext) && ALLOWED_PRIVATE_MIME_TYPES.has(mime)) {
      cb(null, true);
    } else {
      cb(
        new Error(
          "Unsupported file type. Allowed formats: PDF, DOC, DOCX, XLS, XLSX, PPT, PPTX, TXT, PNG, JPG, WEBP, GIF."
        )
      );
    }
  },
});

function handlePrivateUpload(req, res, next) {
  upload.single("file")(req, res, (err) => {
    if (err) {
      return res.status(400).json({
        success: false,
        message: err.code === "LIMIT_FILE_SIZE" ? "File exceeds the 25 MB limit." : err.message || "Invalid file.",
      });
    }
    return next();
  });
}

function uploadCloud(file, userId) {
  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        folder: `placement-management/private/${userId}`,
        resource_type: "raw",
        type: "authenticated",
        public_id: `file_${Date.now()}_${crypto.randomBytes(4).toString("hex")}`,
      },
      (err, result) => (err ? reject(err) : resolve(result))
    );
    streamifier.createReadStream(file.buffer).pipe(stream);
  });
}

function getSignedDownloadUrl(publicId, ttlSeconds = 300) {
  return cloudinary.utils.private_download_url(publicId, undefined, {
    resource_type: "raw",
    type: "authenticated",
    expires_at: Math.floor(Date.now() / 1000) + ttlSeconds,
  });
}

function ensureCloudinaryReady(res) {
  const status = cloudinary.ensureCloudinaryConfigured();
  if (!status.configured) {
    res.status(503).json({
      success: false,
      code: status.credentialsPresent ? "CLOUDINARY_INVALID_CONFIG" : "CLOUDINARY_NOT_CONFIGURED",
      message:
        status.issues[0] ||
        "Private cloud storage is not configured. Add valid Cloudinary credentials.",
    });
    return false;
  }
  return true;
}

router.get("/shared/:token", async (req, res) => {
  try {
    const token = String(req.params.token || "").trim();
    if (!token) {
      return res.status(404).json({ success: false, message: "Share link is invalid or expired." });
    }
    const f = await PrivateFile.findOne({ "share.token": token, "share.enabled": true }).lean();
    if (!f || (f.share.expiresAt && f.share.expiresAt < new Date())) {
      return res.status(404).json({ success: false, message: "Share link is invalid or expired." });
    }
    if (!ensureCloudinaryReady(res)) return;
    const url = getSignedDownloadUrl(f.publicId, 3600);
    return res.redirect(302, url);
  } catch {
    return res.status(503).json({ success: false, message: "Secure file delivery is unavailable." });
  }
});

router.use(auth);

router.get("/", async (req, res) => {
  try {
    const files = await PrivateFile.find({ owner: req.user._id })
      .select("-share.token")
      .sort({ updatedAt: -1 })
      .lean();
    return res.json({ success: true, files });
  } catch {
    return res.status(500).json({ success: false, message: "Unable to load private files." });
  }
});

function isPdfUploadValid(file) {
  if (!file) return false;
  const ext = path.extname(String(file.originalname || "")).toLowerCase();
  const mime = String(file.mimetype || "").toLowerCase();
  if (ext === ".pdf" || mime === "application/pdf") {
    return Buffer.isBuffer(file.buffer) && file.buffer.length >= 5 && file.buffer.subarray(0, 5).toString("utf8") === "%PDF-";
  }
  return true;
}

router.post("/", handlePrivateUpload, async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ success: false, message: "Choose a file." });
    }
    if (!isPdfUploadValid(req.file)) {
      return res.status(400).json({ success: false, message: "Invalid or corrupted PDF file (missing %PDF- header)." });
    }
    if (!ensureCloudinaryReady(res)) return;
    const r = await uploadCloud(req.file, req.user._id);
    const file = await PrivateFile.create({
      owner: req.user._id,
      name: String(req.body.name || req.file.originalname).slice(0, 180),
      folder: String(req.body.folder || "My Files").slice(0, 100),
      mimeType: req.file.mimetype,
      bytes: req.file.size,
      url: "",
      publicId: r.public_id,
      versions: [
        {
          version: 1,
          url: "",
          publicId: r.public_id,
          bytes: req.file.size,
          mimeType: req.file.mimetype,
          originalName: req.file.originalname,
        },
      ],
    });
    return res.status(201).json({ success: true, file });
  } catch (e) {
    const safe = cloudinary.sanitizeCloudinaryError(e);
    console.error("Private file upload error:", safe.code);
    return res.status(safe.httpCode >= 400 && safe.httpCode < 600 ? safe.httpCode : 500).json({
      success: false,
      code: safe.code,
      message: safe.message,
    });
  }
});

async function uploadNewVersion(req, res) {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: "Invalid file ID." });
    }
    const doc = await PrivateFile.findOne({ _id: req.params.id, owner: req.user._id });
    if (!doc) return res.status(404).json({ success: false, message: "File not found." });
    if (!req.file) return res.status(400).json({ success: false, message: "Choose a new version file." });
    if (!isPdfUploadValid(req.file)) {
      return res.status(400).json({ success: false, message: "Invalid or corrupted PDF file (missing %PDF- header). Existing document preserved." });
    }
    if (!ensureCloudinaryReady(res)) return;
    const r = await uploadCloud(req.file, req.user._id);
    doc.versions.push({
      version: doc.versions.length + 1,
      url: "",
      publicId: r.public_id,
      bytes: req.file.size,
      mimeType: req.file.mimetype,
      originalName: req.file.originalname,
    });
    if (req.body?.name) doc.name = String(req.body.name).slice(0, 180);
    doc.url = "";
    doc.publicId = r.public_id;
    doc.bytes = req.file.size;
    doc.mimeType = req.file.mimetype;
    await doc.save();
    return res.json({ success: true, file: doc });
  } catch (e) {
    const safe = cloudinary.sanitizeCloudinaryError(e);
    console.error("Private file version upload error:", safe.code);
    return res.status(safe.httpCode >= 400 && safe.httpCode < 600 ? safe.httpCode : 500).json({
      success: false,
      code: safe.code,
      message: safe.message,
    });
  }
}

router.post("/:id/version", handlePrivateUpload, uploadNewVersion);
router.put("/:id", handlePrivateUpload, uploadNewVersion);

router.get("/:id/download", async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: "Invalid file ID." });
    }
    const f = await PrivateFile.findOne({ _id: req.params.id, owner: req.user._id });
    if (!f) return res.status(404).json({ success: false, message: "File not found." });
    if (!ensureCloudinaryReady(res)) return;
    const url = getSignedDownloadUrl(f.publicId, 300);
    return res.json({ success: true, url, expiresInSeconds: 300 });
  } catch {
    return res.status(503).json({ success: false, message: "Secure file delivery is unavailable." });
  }
});

router.get("/:id/preview", async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: "Invalid file ID." });
    }
    const f = await PrivateFile.findOne({ _id: req.params.id, owner: req.user._id });
    if (!f) return res.status(404).json({ success: false, message: "File not found." });
    if (!ensureCloudinaryReady(res)) return;
    const signedUrl = getSignedDownloadUrl(f.publicId, 120);
    const parsed = new URL(signedUrl);
    if (parsed.protocol !== "https:" || !/(^|\.)cloudinary\.com$/i.test(parsed.hostname)) {
      return res.status(502).json({ success: false, message: "Invalid signed storage URL." });
    }
    const response = await fetch(parsed.toString());
    if (!response.ok) {
      return res.status(502).json({ success: false, message: "Unable to preview private file from cloud storage." });
    }
    const buffer = Buffer.from(await response.arrayBuffer());
    const safeName = String(f.name || "document").replace(/["\r\n]/g, "");
    const allowedInline = f.mimeType === "application/pdf" || /^image\/(png|jpeg|webp|gif)$/i.test(f.mimeType || "");
    res.setHeader("Content-Type", f.mimeType || "application/octet-stream");
    res.setHeader("Content-Disposition", `${allowedInline ? "inline" : "attachment"}; filename="${safeName}"`);
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Cache-Control", "private, max-age=60");
    return res.send(buffer);
  } catch {
    return res.status(502).json({ success: false, message: "Unable to preview private file." });
  }
});

router.post("/:id/restore/:version", async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: "Invalid file ID." });
    }
    const f = await PrivateFile.findOne({ _id: req.params.id, owner: req.user._id });
    if (!f) return res.status(404).json({ success: false, message: "File not found." });
    const v = f.versions.find((x) => x.version === Number(req.params.version));
    if (!v) return res.status(404).json({ success: false, message: "Version not found." });
    f.versions.push({
      version: f.versions.length + 1,
      url: "",
      publicId: v.publicId,
      bytes: v.bytes,
      mimeType: v.mimeType,
      originalName: v.originalName,
    });
    f.publicId = v.publicId;
    f.bytes = v.bytes;
    f.mimeType = v.mimeType;
    f.url = "";
    await f.save();
    return res.json({ success: true, file: f });
  } catch {
    return res.status(500).json({ success: false, message: "Unable to restore file version." });
  }
});

router.get("/:id/versions", async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: "Invalid file ID." });
    }
    const f = await PrivateFile.findOne({ _id: req.params.id, owner: req.user._id }).select("versions");
    if (!f) return res.status(404).json({ success: false, message: "File not found." });
    return res.json({ success: true, versions: f.versions });
  } catch {
    return res.status(500).json({ success: false, message: "Unable to load file versions." });
  }
});

router.post("/:id/share", async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: "Invalid file ID." });
    }
    const f = await PrivateFile.findOne({ _id: req.params.id, owner: req.user._id });
    if (!f) return res.status(404).json({ success: false, message: "File not found." });
    f.share = {
      enabled: true,
      token: crypto.randomBytes(32).toString("hex"),
      expiresAt: req.body.expiresAt ? new Date(req.body.expiresAt) : null,
      permissions: req.body.permissions === "download" ? "download" : "view",
    };
    await f.save();
    const apiBase = (process.env.SERVER_PUBLIC_URL || `${req.protocol}://${req.get("host")}`).replace(/\/+$/, "");
    return res.json({
      success: true,
      shareUrl: `${apiBase}/api/files/shared/${f.share.token}`,
      permissions: f.share.permissions,
      expiresAt: f.share.expiresAt,
    });
  } catch {
    return res.status(500).json({ success: false, message: "Unable to create share link." });
  }
});

router.delete("/:id/share", async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: "Invalid file ID." });
    }
    const f = await PrivateFile.findOne({ _id: req.params.id, owner: req.user._id });
    if (!f) return res.status(404).json({ success: false, message: "File not found." });
    f.share.enabled = false;
    f.share.token = "";
    await f.save();
    return res.json({ success: true, message: "Share access revoked." });
  } catch {
    return res.status(500).json({ success: false, message: "Unable to revoke share link." });
  }
});

router.delete("/:id", async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: "Invalid file ID." });
    }
    const f = await PrivateFile.findOneAndDelete({ _id: req.params.id, owner: req.user._id });
    if (!f) return res.status(404).json({ success: false, message: "File not found." });
    let cloudDeletedCount = 0;
    if (cloudinary.ensureCloudinaryConfigured().configured) {
      const publicIds = Array.from(
        new Set([f.publicId, ...(f.versions || []).map((v) => v.publicId)].filter(Boolean))
      );
      for (const publicId of publicIds) {
        try {
          await cloudinary.uploader.destroy(publicId, { resource_type: "raw", type: "authenticated" });
          cloudDeletedCount += 1;
        } catch (e) {
          console.warn("Cloudinary file cleanup failed:", cloudinary.sanitizeCloudinaryError(e).code);
        }
      }
    }
    return res.json({ success: true, cloudDeletedCount });
  } catch {
    return res.status(500).json({ success: false, message: "Unable to delete file." });
  }
});

module.exports = router;
