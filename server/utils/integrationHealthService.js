const fs = require("fs");
const path = require("path");
const mongoose = require("mongoose");
const { getAllProvidersHealth, probeProvider } = require("./aiProviderService");
const { getCloudinaryStatus, verifyCloudinaryConnection } = require("../config/cloudinary");
const { verifyEmailConnection, getEmailProviderStatus } = require("./emailService");
const { getJudge0Config } = require("./judge0Service");

const OFFLINE_DB_PATH = path.join(__dirname, "..", ".offline-db.json");
const UPLOADS_DIR = path.join(__dirname, "..", "uploads");

function getOfflineDbSummary() {
  try {
    if (!fs.existsSync(OFFLINE_DB_PATH)) {
      return { exists: false, counts: {} };
    }
    const raw = JSON.parse(fs.readFileSync(OFFLINE_DB_PATH, "utf8"));
    const counts = {};
    for (const [k, v] of Object.entries(raw || {})) {
      if (Array.isArray(v)) counts[k] = v.length;
    }
    return { exists: true, counts };
  } catch {
    return { exists: true, counts: {}, error: "Unable to parse offline store metadata." };
  }
}

function countLocalFiles(dir) {
  try {
    if (!fs.existsSync(dir)) return 0;
    let total = 0;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) total += countLocalFiles(full);
      else total += 1;
    }
    return total;
  } catch {
    return 0;
  }
}

function getMissingLocalResumesSummary() {
  try {
    if (!fs.existsSync(OFFLINE_DB_PATH)) return { total: 0, missing: 0 };
    const raw = JSON.parse(fs.readFileSync(OFFLINE_DB_PATH, "utf8"));
    const resumes = Array.isArray(raw.uploadedResumes) ? raw.uploadedResumes : [];
    const baseDir = path.resolve(UPLOADS_DIR);
    let missing = 0;
    for (const r of resumes) {
      if (r.storageType === "local") {
        const p = r.localFilePath ? path.resolve(r.localFilePath) : "";
        const insideBase = p && p.startsWith(baseDir + path.sep);
        if (!insideBase || !fs.existsSync(p)) missing += 1;
      }
    }
    return { total: resumes.length, missing };
  } catch {
    return { total: 0, missing: 0 };
  }
}

async function getFullIntegrationHealth({ checkEmail = false, checkCloudinary = false } = {}) {
  const ai = getAllProvidersHealth();
  const cloudinary = getCloudinaryStatus();
  let cloudinaryCheck = null;
  if (checkCloudinary) {
    cloudinaryCheck = await verifyCloudinaryConnection();
  }
  const offlineDb = getOfflineDbSummary();
  const localUploadsCount = countLocalFiles(UPLOADS_DIR);
  const resumeFiles = getMissingLocalResumesSummary();

  const mongoConfigured = Boolean(process.env.MONGODB_URI || process.env.MONGO_URI);
  const mongoConnected = mongoose.connection.readyState === 1;

  const judge0Cfg = getJudge0Config();
  const judge0Configured = Boolean(judge0Cfg.configured);
  const judge0Url = judge0Cfg.apiUrl;
  const judge0HostConfigured = Boolean(String(process.env.JUDGE0_API_HOST || "").trim());

  const livekitMissing = [];
  if (!String(process.env.LIVEKIT_URL || "").trim()) livekitMissing.push("LIVEKIT_URL");
  if (!String(process.env.LIVEKIT_API_KEY || "").trim()) livekitMissing.push("LIVEKIT_API_KEY");
  if (!String(process.env.LIVEKIT_API_SECRET || "").trim()) livekitMissing.push("LIVEKIT_API_SECRET");
  const livekitConfigured = livekitMissing.length === 0;

  const emailProviderInfo = getEmailProviderStatus();
  let emailStatus = {
    configured: emailProviderInfo.configured,
    verified: false,
    status: emailProviderInfo.configured ? "configured" : "not_configured",
    mode: emailProviderInfo.mode,
    provider: emailProviderInfo.activeProvider || emailProviderInfo.preferredProvider || "resend",
    resendConfigured: emailProviderInfo.resendConfigured,
    smtpConfigured: emailProviderInfo.smtpConfigured,
    fallbackAvailable: emailProviderInfo.fallbackAvailable,
    fromDomain: emailProviderInfo.fromDomain,
    sandboxSender: emailProviderInfo.sandboxSender,
    productionReady: emailProviderInfo.productionReady,
    missingEnv: emailProviderInfo.configured ? [] : ["RESEND_API_KEY", "MAIL_FROM"],
  };
  if (checkEmail && emailStatus.configured) {
    try {
      const check = await verifyEmailConnection();
      emailStatus = {
        ...emailStatus,
        verified: Boolean(check.verified),
        domainVerified: check.domainVerified,
        domainStatus: check.domainStatus || "",
        keyPermission: check.keyPermission || "",
        status: check.verified ? "working" : "unavailable",
        message: check.message || "",
      };
    } catch (err) {
      emailStatus.status = "unavailable";
      emailStatus.message = err.message;
    }
  }

  const jwtMode = process.env.JWT_SECRET_SOURCE || (process.env.JWT_SECRET ? "env" : "unset");

  return {
    checkedAt: new Date().toISOString(),
    environment: process.env.NODE_ENV || "development",
    ai,
    database: {
      configured: mongoConfigured,
      connected: mongoConnected,
      status: mongoConnected ? "working" : mongoConfigured ? "unavailable" : "offline_fallback",
      mode: mongoConnected ? "mongodb_atlas" : "offline_json",
      connectedDbName: mongoConnected ? (mongoose.connection.name || "") : "",
      diagnostics: global.__mongoDiag || null,
      offlineBackupExists: offlineDb.exists,
      offlineRecordCounts: offlineDb.counts,
      requiredEnv: ["MONGODB_URI"],
      migrationCommand: "node server/scripts/migrateOfflineToMongo.js --dry-run",
    },
    storage: {
      cloudinaryConfigured: cloudinary.configured,
      credentialsPresent: cloudinary.credentialsPresent,
      cloudNameFormatValid: cloudinary.cloudNameFormatValid,
      status: cloudinaryCheck
        ? cloudinaryCheck.status
        : cloudinary.configured
          ? "configured"
          : cloudinary.credentialsPresent
            ? "invalid_config"
            : "local_fallback",
      verified: cloudinaryCheck ? cloudinaryCheck.ok : false,
      message: cloudinaryCheck ? cloudinaryCheck.message : cloudinary.issues[0] || "",
      missingEnv: cloudinary.missing,
      issues: cloudinary.issues,
      cloudNameDiagnostics: cloudinary.cloudNameDiagnostics,
      localUploadsCount,
      offlineResumeRecords: resumeFiles.total,
      missingResumeFiles: resumeFiles.missing,
    },
    onlineCompiler: (() => {
      const oc = require("./onlineCompilerService").getOnlineCompilerConfig();
      return {
        configured: oc.configured,
        status: oc.status,
        apiUrl: oc.apiUrl,
        maxConcurrent: oc.maxConcurrent,
        missingEnv: oc.configured ? [] : ["ONLINECOMPILER_API_KEY"],
      };
    })(),
    judge0: {
      configured: judge0Configured,
      mode: judge0Cfg.mode,
      status: !judge0Configured ? "not_configured" : judge0Cfg.mode === "public_ce" ? "working" : "configured",
      apiUrl: judge0Url,
      hostConfigured: judge0HostConfigured,
      missingEnv: judge0Cfg.mode === "public_ce" ? [] : judge0Configured ? [] : ["JUDGE0_API_KEY"],
      optionalEnv: ["JUDGE0_API_KEY", "JUDGE0_API_URL", "JUDGE0_API_HOST"],
    },
    livekit: {
      configured: livekitConfigured,
      status: livekitConfigured ? "configured" : "not_configured",
      missingEnv: livekitMissing,
      recordingSupported: false,
      recordingNotice:
        "Cloud video recording requires LiveKit Egress and external object storage configuration with participant consent.",
    },
    email: emailStatus,
    auth: {
      jwtMode,
      status: jwtMode === "env" ? "configured" : jwtMode === "dev_file" ? "dev_persistent" : "not_configured",
      adminProvisioning: global.__adminProvisionStatus || null,
    },
  };
}

module.exports = {
  getFullIntegrationHealth,
  probeProvider,
};
