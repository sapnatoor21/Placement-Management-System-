
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

// IMPORTANT: Load .env before importing controllers and routes.
require("dotenv").config({
  path: path.join(__dirname, ".env"),
});
require("dotenv").config({
  path: path.join(__dirname, "..", ".env"),
});

const isProduction = String(process.env.NODE_ENV || "").toLowerCase() === "production";
if (process.env.JWT_SECRET && String(process.env.JWT_SECRET).trim().length >= 32) {
  process.env.JWT_SECRET = String(process.env.JWT_SECRET).trim();
  process.env.JWT_SECRET_SOURCE = "env";
} else if (isProduction) {
  console.error(
    "FATAL: JWT_SECRET environment variable (minimum 32 characters) is required in production."
  );
  process.exit(1);
} else {
  const secretFile = path.join(__dirname, ".jwt-secret");
  try {
    if (fs.existsSync(secretFile)) {
      const saved = fs.readFileSync(secretFile, "utf8").trim();
      if (saved.length >= 32) {
        process.env.JWT_SECRET = saved;
        process.env.JWT_SECRET_SOURCE = "dev_file";
      }
    }
    if (!process.env.JWT_SECRET) {
      const generated = crypto.randomBytes(32).toString("hex");
      fs.writeFileSync(secretFile, generated, { mode: 0o600 });
      process.env.JWT_SECRET = generated;
      process.env.JWT_SECRET_SOURCE = "dev_file";
    }
  } catch {
    process.env.JWT_SECRET = crypto.randomBytes(32).toString("hex");
    process.env.JWT_SECRET_SOURCE = "ephemeral";
    console.warn("JWT_SECRET not set — using ephemeral session secret for this process.");
  }
}

const express = require("express");
const http = require("http");
const cors = require("cors");
const mongoose = require("mongoose");
const { Server } = require("socket.io");
const jwt = require("jsonwebtoken");

mongoose.set("bufferCommands", false);

const User = require("./models/User");
const {
  offlineRouter,
  findUserById: findOfflineUserById,
} = require("./utils/offlineStore");

// Routes
const applicationRoutes = require("./routes/applicationRoutes");
const authRoutes = require("./routes/authRoutes");
const studentRoutes = require("./routes/studentRoutes");
const recruiterRoutes = require("./routes/recruiterRoutes");
const adminRoutes = require("./routes/adminRoutes");
const driveRoutes = require("./routes/placementDriveRoutes");
const profileRoutes = require("./routes/profileRoutes");
const publicRoutes = require("./routes/publicRoutes");
const announcementRoutes = require("./routes/announcementRoutes");
const resourceRoutes = require("./routes/resourceRoutes");
const successStoryRoutes = require("./routes/successStoryRoutes");
const notificationRoutes = require("./routes/notificationRoutes");
const resumeRoutes = require("./routes/resumeRoutes");
const resumePreviewRoutes = require("./routes/resumePreviewRoutes");
const resumeDraftRoutes = require("./routes/resumeDraftRoutes");
const resumeStudioRoutes = require("./routes/resumeStudioRoutes");
const aptitudeRoutes = require("./routes/aptitudeRoutes");
const advancedRoutes = require("./routes/advancedRoutes");
const careerRoutes = require("./routes/careerRoutes");
const privateFileRoutes = require("./routes/privateFileRoutes");
const reminderRoutes = require("./routes/reminderRoutes");
const staffMailRoutes = require("./routes/staffMailRoutes");
const tpoScreeningRoutes = require("./routes/tpoScreeningRoutes");
const skillProofRoutes = require("./routes/skillProofRoutes");
const interviewRoutes = require("./routes/interviewRoutes");
const codingLabRoutes = require("./routes/codingLabRoutes");
const resumeExtrasRoutes = require("./routes/resumeExtrasRoutes");
const dualStore = require("./utils/dualStore");
const { isInterviewParticipant } = require("./services/interviewService");

const app = express();
app.set("trust proxy", 1);
const server = http.createServer(app);

const PORT = Number(process.env.PORT || 3000);

const toOriginOnly = (value) => {
  const trimmed = String(value || "").trim().replace(/\/+$/, "");
  if (!trimmed) return "";
  try {
    return new URL(trimmed).origin;
  } catch {
    return trimmed;
  }
};

const allowedOrigins = [
  ...(process.env.CLIENT_URL || "").split(","),
  process.env.SERVER_PUBLIC_URL || "",
  process.env.APP_URL || "",
]
  .map(toOriginOnly)
  .filter(Boolean);

const extractHost = (value) => {
  const raw = String(value || "").split(",")[0].trim().toLowerCase();
  return raw;
};

const expandPreviewSiblings = (origins) => {
  const expanded = new Set(origins);
  for (const origin of origins) {
    try {
      const u = new URL(origin);
      if (u.hostname.startsWith("ais-dev-")) {
        expanded.add(`${u.protocol}//${u.hostname.replace(/^ais-dev-/, "ais-pre-")}${u.port ? `:${u.port}` : ""}`);
      } else if (u.hostname.startsWith("ais-pre-")) {
        expanded.add(`${u.protocol}//${u.hostname.replace(/^ais-pre-/, "ais-dev-")}${u.port ? `:${u.port}` : ""}`);
      }
    } catch {}
  }
  return Array.from(expanded);
};

const expandedAllowedOrigins = expandPreviewSiblings(allowedOrigins);

const isOriginAllowed = (origin, requestHostHeader) => {
  const normalizedOrigin = toOriginOnly(origin);
  if (!normalizedOrigin) return true;
  if (expandedAllowedOrigins.length === 0) return true;
  if (expandedAllowedOrigins.includes(normalizedOrigin)) return true;
  if (
    normalizedOrigin.startsWith("http://localhost:") ||
    normalizedOrigin.startsWith("http://127.0.0.1:")
  ) {
    return true;
  }
  const reqHost = extractHost(requestHostHeader);
  if (reqHost) {
    try {
      const originHost = new URL(normalizedOrigin).host.toLowerCase();
      if (originHost === reqHost) return true;
      if (
        originHost.replace(/^ais-pre-/, "ais-dev-") ===
        reqHost.replace(/^ais-pre-/, "ais-dev-")
      ) {
        return true;
      }
    } catch {}
  }
  return false;
};

// Socket.IO
const io = new Server(server, {
  cors: {
    origin: (origin, callback) => callback(null, true),
    methods: ["GET", "POST", "PATCH", "PUT", "DELETE"],
    credentials: true,
  },
  allowRequest: (req, callback) => {
    const origin = req.headers.origin;
    const host = req.headers["x-forwarded-host"] || req.headers.host || "";
    if (isOriginAllowed(origin, host)) return callback(null, true);
    return callback("Origin not allowed by CORS.", false);
  },
});

app.set("io", io);

// CORS
app.use(
  cors((req, callback) => {
    const origin = req.headers.origin;
    const host = req.headers["x-forwarded-host"] || req.headers.host || "";
    if (isOriginAllowed(origin, host)) {
      return callback(null, { origin: true, credentials: true });
    }
    return callback(new Error("Origin not allowed by CORS."), { origin: false });
  })
);

// Request parsers
app.use(express.json({ limit: "1mb" }));
app.use(express.urlencoded({ extended: true, limit: "1mb" }));

// Health check
app.get("/api/health", (req, res) => {
  const { getGeminiConfigStatus, getAiConfigStatus } = require("./utils/geminiClient");
  const gemini = getGeminiConfigStatus();
  const ai = getAiConfigStatus();
  const mongoUri = process.env.MONGODB_URI || process.env.MONGO_URI || "";
  res.status(200).json({
    success: true,
    message: "Placement Management System API is running.",
    database:
      mongoose.connection.readyState === 1
        ? "connected"
        : "disconnected",
    integrations: {
      mongodbConfigured: Boolean(mongoUri),
      mongodbConnected: mongoose.connection.readyState === 1,
      aiConfigured: ai.configured,
      aiPrimaryProvider: ai.primaryProvider,
      aiFallbackProvider: ai.fallbackProvider,
      aiActiveProvider: ai.activeProvider,
      aiActiveModel: ai.activeModel,
      aiProviders: ai.providers.map((p) => ({
        id: p.id,
        configured: p.configured,
        status: p.runtimeStatus,
        model: p.model || "",
      })),
      geminiConfigured: gemini.configured,
      geminiStatus: gemini.status,
      geminiModel: gemini.model,
      geminiKeySource: gemini.keySource,
      cloudinaryConfigured: require("./config/cloudinary").isCloudinaryConfigured(),
      cloudinaryStatus: require("./config/cloudinary").getCloudinaryStatus().configured
        ? "configured"
        : require("./config/cloudinary").getCloudinaryStatus().credentialsPresent
          ? "invalid_config"
          : "not_configured",
      onlineCompilerConfigured: require("./utils/onlineCompilerService").getOnlineCompilerConfig().configured,
      onlineCompilerStatus: require("./utils/onlineCompilerService").getOnlineCompilerConfig().status,
      executionPrimaryProvider: require("./utils/codeExecutionService").getExecutionProviderConfig().primaryProvider,
      livekitConfigured: Boolean(
        process.env.LIVEKIT_URL &&
          process.env.LIVEKIT_API_KEY &&
          process.env.LIVEKIT_API_SECRET
      ),
      emailConfigured: require("./utils/emailService").getEmailProviderStatus().configured,
      emailProvider: require("./utils/emailService").getEmailProviderStatus().activeProvider || require("./utils/emailService").getEmailProviderStatus().preferredProvider,
      emailMode: require("./utils/emailService").getEmailProviderStatus().mode,
      emailSandbox: require("./utils/emailService").getEmailProviderStatus().sandboxSender,
      bytelabsKeyPresent: require("./utils/emailService").getEmailProviderStatus().bytelabsKeyPresent,
      bytelabsKeyEnv: require("./utils/emailService").getEmailProviderStatus().bytelabsKeyEnv,
      jwtMode: process.env.JWT_SECRET_SOURCE || "unset",
    },
    secretInventory: {
      MY_GEMINI_API_KEY: Boolean(String(process.env.MY_GEMINI_API_KEY || "").trim()),
      GEMINI_API_KEY: Boolean(String(process.env.GEMINI_API_KEY || "").trim()),
      BYTELABS_MAIL_KEY: Boolean(String(process.env.BYTELABS_MAIL_KEY || "").trim()),
      BYTELABS_API_KEY: Boolean(String(process.env.BYTELABS_API_KEY || "").trim()),
      RESEND_API_KEY: Boolean(String(process.env.RESEND_API_KEY || "").trim()),
      CLOUDINARY_CLOUD_NAME: Boolean(String(process.env.CLOUDINARY_CLOUD_NAME || "").trim()),
      CLOUDINARY_API_KEY: Boolean(String(process.env.CLOUDINARY_API_KEY || "").trim()),
      CLOUDINARY_API_SECRET: Boolean(String(process.env.CLOUDINARY_API_SECRET || "").trim()),
      ONLINECOMPILER_API_KEY: Boolean(String(process.env.ONLINECOMPILER_API_KEY || "").trim()),
      MONGODB_URI: Boolean(String(process.env.MONGODB_URI || process.env.MONGO_URI || "").trim()),
      JWT_SECRET: process.env.JWT_SECRET_SOURCE === "env",
      EMAIL_PROVIDER: Boolean(String(process.env.EMAIL_PROVIDER || "").trim()),
      MAIL_FROM: Boolean(String(process.env.MAIL_FROM || "").trim()),
      MAIL_REPLY_TO: Boolean(String(process.env.MAIL_REPLY_TO || "").trim()),
      ENQUIRY_NOTIFICATION_EMAIL: Boolean(String(process.env.ENQUIRY_NOTIFICATION_EMAIL || "").trim()),
      SMTP_HOST: Boolean(String(process.env.SMTP_HOST || process.env.MAIL_HOST || "").trim()),
      OPENROUTER_API_KEY: Boolean(String(process.env.OPENROUTER_API_KEY || "").trim()),
      GROQ_API_KEY: Boolean(String(process.env.GROQ_API_KEY || "").trim()),
      OPENAI_API_KEY: Boolean(String(process.env.OPENAI_API_KEY || "").trim()),
      LIVEKIT_URL: Boolean(String(process.env.LIVEKIT_URL || "").trim()),
      LIVEKIT_API_KEY: Boolean(String(process.env.LIVEKIT_API_KEY || "").trim()),
      LIVEKIT_API_SECRET: Boolean(String(process.env.LIVEKIT_API_SECRET || "").trim()),
      ADMIN_EMAIL: Boolean(String(process.env.ADMIN_EMAIL || "").trim()),
      ADMIN_PASSWORD: Boolean(String(process.env.ADMIN_PASSWORD || "").trim()),
    },
  });
});

// Offline database in-memory store fallback when MongoDB is unavailable
app.use("/api", (req, res, next) => {
  if (mongoose.connection.readyState === 1) {
    return next();
  }
  return offlineRouter(req, res, (err) => {
    if (err) return next(err);
    return res.status(503).json({
      success: false,
      message: "Database is offline. Connect MongoDB in server/.env to enable this feature.",
    });
  });
});

// API routes
app.use("/api/auth", authRoutes);
app.use("/api/student", studentRoutes);
app.use("/api/recruiter", recruiterRoutes);
app.use("/api/admin", adminRoutes);

app.use("/api/drives", driveRoutes);
app.use("/api/placement-drives", driveRoutes);

app.use("/api/profile", profileRoutes);
app.use("/api/applications", applicationRoutes);

app.use("/api/public", publicRoutes);
app.use("/api/announcements", announcementRoutes);
app.use("/api/resources", resourceRoutes);
app.use("/api/success-stories", successStoryRoutes);
app.use("/api/notifications", notificationRoutes);

app.use("/api/advanced", advancedRoutes);
app.use("/api/career", careerRoutes);
app.use("/api/files", privateFileRoutes);
app.use("/api/reminders", reminderRoutes);
app.use("/api/staff-mail", staffMailRoutes);
app.use("/api/resume", resumeRoutes);
app.use("/api/resume-preview", resumePreviewRoutes);
app.use("/api/resume-draft", resumeDraftRoutes);
app.use("/api/resume-studio", resumeStudioRoutes);
app.use("/api/aptitude", aptitudeRoutes);
app.use("/api/tpo-screening", tpoScreeningRoutes);
app.use("/api/skillproof", skillProofRoutes);
app.use("/api/interviews", interviewRoutes);
app.use("/api/coding", codingLabRoutes);
app.use("/api/resume-extras", resumeExtrasRoutes);

// Invalid API route
app.use("/api", (req, res) => {
  return res.status(404).json({
    success: false,
    message: "API route not found.",
  });
});

// Direct read-only downloads for generated MCA presentation files
const presentationDownloads = {
  "Placement_Management_System_MCA_Sem_III.pptx":
    "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  "Placement_Management_System_MCA_Sem_III.pdf": "application/pdf",
};
app.get("/downloads/:filename", (req, res, next) => {
  const filename = path.basename(String(req.params.filename || ""));
  const mimeType = presentationDownloads[filename];
  if (!mimeType) return next();
  const filePath = path.join(__dirname, "..", "presentation", filename);
  if (!fs.existsSync(filePath)) return res.status(404).send("File not found.");
  res.setHeader("Content-Type", mimeType);
  return res.download(filePath, filename);
});

// Serve built frontend (client/dist) in single-process mode
const clientDistPath = path.join(__dirname, "..", "client", "dist");
if (fs.existsSync(clientDistPath)) {
  app.use(express.static(clientDistPath));
  app.get("*", (req, res, next) => {
    if (req.path.startsWith("/api")) {
      return next();
    }
    return res.sendFile(path.join(clientDistPath, "index.html"));
  });
}

// Central error handler
app.use((err, req, res, next) => {
  console.error("Server error:", err.message);

  if (res.headersSent) {
    return next(err);
  }

  if (
    err.name === "MongooseError" ||
    err.name === "MongoNetworkError" ||
    (err.message && err.message.includes("buffering timed out"))
  ) {
    console.warn("[AI Studio] Database offline — returning mock empty response");
    if (req.method === "GET") {
      return res.json(req.path.endsWith("s") || req.path.endsWith("s/") ? [] : {});
    }
    return res.status(503).json({
      success: false,
      error: "Service temporarily unavailable (database offline)",
      message: "Database is currently offline.",
    });
  }

  if (err.message === "Origin not allowed by CORS.") {
    return res.status(403).json({
      success: false,
      message: "Request origin is not allowed.",
    });
  }

  return res.status(err.status || 500).json({
    success: false,
    message:
      process.env.NODE_ENV === "production"
        ? "An internal server error occurred."
        : err.message || "Internal server error.",
  });
});

// Authenticate Socket.IO connections
io.use(async (socket, next) => {
  try {
    const token = socket.handshake.auth?.token;

    if (!token || !process.env.JWT_SECRET) {
      return next(new Error("Unauthorized socket connection."));
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const userId = decoded.userId || decoded.id || decoded._id;

    const user =
      mongoose.connection.readyState === 1
        ? await User.findById(userId).select("_id name role isActive")
        : findOfflineUserById(userId);

    if (!user || user.isActive === false) {
      return next(new Error("Account is not active."));
    }

    socket.user = user;
    return next();
  } catch (error) {
    return next(new Error("Invalid socket authentication."));
  }
});

const interviewRoomPresence = new Map();

function getRoomParticipants(interviewId) {
  const map = interviewRoomPresence.get(String(interviewId));
  return map ? Array.from(map.values()) : [];
}

io.on("connection", (socket) => {
  const uid = String(socket.user._id);
  const room = `user:${uid}`;
  socket.joinedInterviews = new Set();

  socket.join(room);

  if (socket.user.role === "student") {
    socket.join(`student:${uid}`);
  }

  socket.on("interview:join", async ({ interviewId } = {}, ack) => {
    try {
      if (!interviewId) return ack?.({ ok: false, message: "interviewId required" });
      const iv = await dualStore.findById("interviews", interviewId);
      if (!iv || !isInterviewParticipant(iv, socket.user)) {
        return ack?.({ ok: false, message: "Not authorized for this interview room." });
      }
      const roomKey = `interview:${String(iv._id)}`;
      socket.join(roomKey);
      socket.joinedInterviews.add(String(iv._id));

      if (!interviewRoomPresence.has(String(iv._id))) {
        interviewRoomPresence.set(String(iv._id), new Map());
      }
      const participant = {
        userId: uid,
        name: socket.user.name || socket.user.role,
        role: socket.user.role,
        socketId: socket.id,
        joinedAt: new Date().toISOString(),
      };
      interviewRoomPresence.get(String(iv._id)).set(uid, participant);

      const messages = await dualStore.findAll("interviewMessages", { interviewId: String(iv._id) }, { sort: { createdAt: 1 } });
      const participants = getRoomParticipants(iv._id);

      io.to(roomKey).emit("interview:presence", { interviewId: String(iv._id), participants });
      socket.to(roomKey).emit("interview:participant-joined", { interviewId: String(iv._id), participant });

      return ack?.({
        ok: true,
        sharedCode: iv.sharedCode || null,
        whiteboardElements: iv.whiteboardElements || [],
        recordingConsent: iv.recordingConsent || null,
        messages,
        participants,
      });
    } catch (err) {
      return ack?.({ ok: false, message: err.message });
    }
  });

  socket.on("interview:leave", ({ interviewId } = {}) => {
    if (!interviewId) return;
    const idStr = String(interviewId);
    socket.leave(`interview:${idStr}`);
    socket.joinedInterviews.delete(idStr);
    const map = interviewRoomPresence.get(idStr);
    if (map) {
      map.delete(uid);
      io.to(`interview:${idStr}`).emit("interview:presence", {
        interviewId: idStr,
        participants: getRoomParticipants(idStr),
      });
    }
  });

  socket.on("interview:code-update", async ({ interviewId, code, language, languageId, prompt } = {}) => {
    try {
      if (!interviewId) return;
      const iv = await dualStore.findById("interviews", interviewId);
      if (!iv || !isInterviewParticipant(iv, socket.user)) return;
      const nextShared = {
        language: language ?? iv.sharedCode?.language ?? "javascript",
        languageId: languageId !== undefined ? Number(languageId) : iv.sharedCode?.languageId ?? 63,
        code: code !== undefined ? String(code).slice(0, 50000) : iv.sharedCode?.code ?? "",
        prompt: prompt !== undefined && socket.user.role !== "student" ? String(prompt).slice(0, 5000) : iv.sharedCode?.prompt ?? "",
        updatedAt: new Date().toISOString(),
        updatedBy: uid,
      };
      await dualStore.updateById("interviews", iv._id, { sharedCode: nextShared });
      socket.to(`interview:${String(iv._id)}`).emit("interview:code-updated", {
        interviewId: String(iv._id),
        sharedCode: nextShared,
      });
    } catch {}
  });

  socket.on("interview:whiteboard-op", async ({ interviewId, op, element } = {}) => {
    try {
      if (!interviewId) return;
      const iv = await dualStore.findById("interviews", interviewId);
      if (!iv || !isInterviewParticipant(iv, socket.user)) return;
      let elements = Array.isArray(iv.whiteboardElements) ? [...iv.whiteboardElements] : [];

      if (op === "add" && element && element.id) {
        if (!elements.some((el) => String(el.id) === String(element.id))) {
          elements.push(element);
        }
      } else if (op === "undo") {
        elements.pop();
      } else if (op === "clear") {
        elements = [];
      } else {
        return;
      }

      if (elements.length > 500) elements = elements.slice(-500);
      await dualStore.updateById("interviews", iv._id, { whiteboardElements: elements });
      io.to(`interview:${String(iv._id)}`).emit("interview:whiteboard-updated", {
        interviewId: String(iv._id),
        op,
        element,
        elements,
        actorId: uid,
      });
    } catch {}
  });

  socket.on("disconnect", () => {
    for (const idStr of socket.joinedInterviews || []) {
      const map = interviewRoomPresence.get(idStr);
      if (map) {
        map.delete(uid);
        io.to(`interview:${idStr}`).emit("interview:presence", {
          interviewId: idStr,
          participants: getRoomParticipants(idStr),
        });
      }
    }
    console.log("Socket disconnected:", socket.id);
  });
});

// Graceful shutdown
let shuttingDown = false;

async function shutdown(signal) {
  if (shuttingDown) return;

  shuttingDown = true;
  console.log(`${signal} received. Shutting down server...`);

  server.close(async (error) => {
    try {
      io.close();

      if (mongoose.connection.readyState !== 0) {
        await mongoose.connection.close();
      }

      if (error) {
        console.error("HTTP shutdown error:", error.message);
        process.exitCode = 1;
      } else {
        console.log("Server shut down successfully.");
      }
    } catch (shutdownError) {
      console.error("Shutdown error:", shutdownError.message);
      process.exitCode = 1;
    }
  });
}

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));

// Start server
async function startServer() {
  try {
    if (!Number.isInteger(PORT) || PORT < 1 || PORT > 65535) {
      throw new Error("PORT must be a valid port number.");
    }

    // Check Cloudinary configuration without exposing credentials.
    const cloudStatus = require("./config/cloudinary").getCloudinaryStatus();
    console.log("Cloudinary environment check:", {
      cloudName: Boolean(String(process.env.CLOUDINARY_CLOUD_NAME || "").trim()),
      apiKey: Boolean(String(process.env.CLOUDINARY_API_KEY || "").trim()),
      apiSecret: Boolean(String(process.env.CLOUDINARY_API_SECRET || "").trim()),
      cloudNameFormatValid: cloudStatus.cloudNameFormatValid,
      configured: cloudStatus.configured,
    });

    const mongoUri = process.env.MONGODB_URI || process.env.MONGO_URI || "";
    const inspectMongoUriSafe = (raw) => {
      const s = String(raw || "");
      const trimmed = s.trim();
      if (!trimmed) {
        return { configured: false, scheme: "missing", uriLength: 0, hasQuotes: false, hasWhitespace: false, hasPlaceholder: false, dbInUri: "", hasAuthSource: false };
      }
      const schemeMatch = trimmed.match(/^(mongodb(?:\+srv)?):\/\//i);
      const scheme = schemeMatch ? schemeMatch[1].toLowerCase() : "invalid";
      let dbInUri = "";
      try {
        const afterAt = trimmed.includes("@") ? trimmed.split("@").slice(1).join("@") : trimmed.replace(/^mongodb(?:\+srv)?:\/\//i, "");
        const slashIdx = afterAt.indexOf("/");
        if (slashIdx >= 0) {
          dbInUri = afterAt.slice(slashIdx + 1).split("?")[0].trim();
        }
      } catch {}
      return {
        configured: true,
        scheme,
        uriLength: s.length,
        hasQuotes: /^["']|["']$/.test(trimmed),
        hasWhitespace: /\s/.test(trimmed),
        hasPlaceholder: /YOUR_NEW|YOUR_PASSWORD|<password>|<username>|xxxxx/i.test(trimmed),
        dbInUri,
        hasAuthSource: /[?&]authSource=/i.test(trimmed),
        hasTlsParam: /[?&](?:tls|ssl)=/i.test(trimmed),
        hasReplicaSetParam: /[?&]replicaSet=/i.test(trimmed),
      };
    };
    const redactMongoError = (msg) =>
      String(msg || "")
        .replace(/mongodb(?:\+srv)?:\/\/[^\s"'`]+/gi, "[REDACTED_URI]")
        .replace(/\/\/[^@\s]+@/g, "//[REDACTED]@")
        .replace(/(user(?:name)?|password|pass)\s*[:=]\s*[^\s,;]+/gi, "$1=[REDACTED]");

    global.__mongoDiag = {
      ...inspectMongoUriSafe(mongoUri),
      state: "connecting",
      readyState: mongoose.connection.readyState,
      connectedDbName: "",
      lastErrorName: "",
      lastErrorCode: "",
      lastError: "",
      checkedAt: new Date().toISOString(),
    };

    if (mongoUri) {
      mongoose
        .connect(mongoUri, {
          serverSelectionTimeoutMS: 5000,
          connectTimeoutMS: 5000,
        })
        .then(() => {
          global.__mongoDiag = {
            ...global.__mongoDiag,
            state: "connected",
            readyState: mongoose.connection.readyState,
            connectedDbName: mongoose.connection.name || "",
            lastErrorName: "",
            lastErrorCode: "",
            lastError: "",
            checkedAt: new Date().toISOString(),
          };
          console.log(`MongoDB connected successfully (database: ${mongoose.connection.name || "unknown"}).`);
          require("./scripts/provisionAdmin")
            .provisionAdminFromEnv()
            .catch((adminErr) => console.warn("Admin env provisioning skipped:", adminErr?.message || adminErr));
          if (String(process.env.ENABLE_DEMO_SEED || "true").toLowerCase() !== "false") {
            require("./scripts/seedDemoData")
              .seedDemoData()
              .catch((seedErr) => console.warn("Demo seed skipped:", seedErr?.message || seedErr));
          }
        })
        .catch((err) => {
          const safeMsg = redactMongoError(err?.message || "Unknown connection error");
          global.__mongoDiag = {
            ...global.__mongoDiag,
            state: "failed",
            readyState: mongoose.connection.readyState,
            connectedDbName: "",
            lastErrorName: String(err?.name || ""),
            lastErrorCode: String(err?.code || err?.codeName || ""),
            lastError: safeMsg,
            checkedAt: new Date().toISOString(),
          };
          console.warn("MongoDB not connected — running with offline database fallback:", safeMsg);
        });
    } else {
      global.__mongoDiag.state = "unconfigured";
      console.warn("MONGODB_URI is not configured — running with offline database fallback.");
    }

    server.listen(PORT, "0.0.0.0", () => {
      console.log(`Placement Management System running at http://0.0.0.0:${PORT}`);
      console.log(`Health check: http://0.0.0.0:${PORT}/api/health`);
      require("./utils/emailService").logEmailConfigStatus();
      require("./utils/scheduler").startSchedulers();
    });
  } catch (error) {
    console.error("Server startup failed:", error.message);
    process.exitCode = 1;
  }
}

startServer();
