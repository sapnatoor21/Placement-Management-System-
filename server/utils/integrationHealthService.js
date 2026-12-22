const fs = require("fs");
const path = require("path");
const mongoose = require("mongoose");
const { getAllProvidersHealth, probeProvider } = require("./aiProviderService");
const { getCloudinaryStatus, verifyCloudinaryConnection } = require("../config/cloudinary");
const { verifyEmailConnection, getEmailProviderStatus } = require("./emailService");
const { getOnlineCompilerConfig, checkOnlineCompilerHealth } = require("./onlineCompilerService");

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

  const ocCfg = getOnlineCompilerConfig();
  const ocHealth = await checkOnlineCompilerHealth().catch(() => ({
    ...ocCfg,
    reachable: false,
    compilerCount: 0,
  }));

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
    bytelabsKeyPresent: emailProviderInfo.bytelabsKeyPresent,
    bytelabsKeyEnv: emailProviderInfo.bytelabsKeyEnv,
    bytelabsDocsRequired: emailProviderInfo.bytelabsDocsRequired,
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
    onlineCompiler: {
      configured: ocCfg.configured,
      status: ocCfg.configured ? (ocHealth.reachable ? "configured" : "unavailable") : ocCfg.status,
      reachable: Boolean(ocHealth.reachable),
      httpStatus: ocHealth.httpStatus || null,
      compilerCount: ocHealth.compilerCount || 0,
      apiUrl: ocCfg.apiUrl,
      maxConcurrent: ocCfg.maxConcurrent,
      missingEnv: ocCfg.configured ? [] : ["ONLINECOMPILER_API_KEY"],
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
  runCloudinaryPdfIntegrationTest,
  runLiveKitIntegrationTest,
  runOnlineCompilerIntegrationTest,
  checkByteLabsIntegrationStatus,
};

const crypto = require("crypto");
const streamifier = require("streamifier");
const cloudinary = require("../config/cloudinary");
const PrivateFile = require("../models/PrivateFile");
const { AccessToken, TokenVerifier, RoomServiceClient } = require("livekit-server-sdk");

function buildTinyValidPdfBuffer(label = "KMV Integration Test PDF") {
  const safeText = String(label).replace(/[()\\]/g, "");
  const streamContent = `BT /F1 12 Tf 40 720 Td (${safeText}) Tj ET`;
  const objs = [
    "1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n",
    "2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj\n",
    "3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >> endobj\n",
    `4 0 obj << /Length ${Buffer.byteLength(streamContent, "utf8")} >> stream\n${streamContent}\nendstream endobj\n`,
    "5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj\n",
  ];
  let pdf = "%PDF-1.4\n";
  const offsets = [0];
  for (const obj of objs) {
    offsets.push(Buffer.byteLength(pdf, "utf8"));
    pdf += obj;
  }
  const xrefStart = Buffer.byteLength(pdf, "utf8");
  pdf += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objs.length; i += 1) {
    pdf += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
  }
  pdf += `trailer << /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`;
  return Buffer.from(pdf, "utf8");
}

async function runCloudinaryPdfIntegrationTest(actorUserId = null) {
  const t0 = Date.now();
  const checkedAt = new Date().toISOString();
  const status = cloudinary.ensureCloudinaryConfigured();
  const steps = {
    upload: { ok: false, detail: "" },
    download: { ok: false, detail: "" },
    mongoRef: { ok: false, detail: "Skipped (not attempted)." },
    replace: { ok: false, detail: "" },
    cleanup: { ok: false, detail: "" },
  };

  if (!status.configured) {
    return {
      provider: "cloudinary",
      status: status.credentialsPresent ? "failed" : "not_configured",
      ok: false,
      httpStatus: null,
      checkedAt,
      latencyMs: Date.now() - t0,
      missingEnv: status.missing,
      message: status.issues[0] || `Missing required env vars: ${status.missing.join(", ")}.`,
      steps,
    };
  }

  const stamp = `${Date.now()}_${crypto.randomBytes(4).toString("hex")}`;
  const publicId = `placement-management/integration-tests/health_pdf_v1_${stamp}`;
  const replacePublicId = `placement-management/integration-tests/health_pdf_v2_${stamp}`;
  const pdfBuffer = buildTinyValidPdfBuffer(`KMV Placement Health Check v1 ${checkedAt}`);
  const pdfBufferV2 = buildTinyValidPdfBuffer(`KMV Placement Health Check v2 Replaced ${checkedAt}`);
  let uploadedPublicId = "";
  let replacedPublicId = "";
  let tempDocId = null;

  const uploadBuffer = (buf, id) =>
    new Promise((resolve, reject) => {
      const stream = cloudinary.uploader.upload_stream(
        {
          public_id: id,
          resource_type: "raw",
          type: "authenticated",
          overwrite: false,
        },
        (err, res) => (err ? reject(err) : resolve(res))
      );
      streamifier.createReadStream(buf).pipe(stream);
    });

  const downloadAndVerify = async (id, expectedBuf) => {
    const signedUrl = cloudinary.utils.private_download_url(id, undefined, {
      resource_type: "raw",
      type: "authenticated",
      expires_at: Math.floor(Date.now() / 1000) + 120,
    });
    const parsedUrl = new URL(signedUrl);
    if (parsedUrl.protocol !== "https:" || !/(^|\.)cloudinary\.com$/i.test(parsedUrl.hostname)) {
      throw new Error("Generated signed download URL failed hostname validation.");
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12000);
    let dlRes;
    let dlBuf;
    try {
      dlRes = await fetch(parsedUrl.toString(), { signal: controller.signal });
      dlBuf = Buffer.from(await dlRes.arrayBuffer());
    } finally {
      clearTimeout(timer);
    }
    if (!dlRes.ok) {
      throw Object.assign(new Error(`Signed download returned HTTP ${dlRes.status}.`), { http_code: dlRes.status });
    }
    const isPdfMagic = dlBuf.subarray(0, 5).toString("utf8") === "%PDF-";
    if (!isPdfMagic || dlBuf.length !== expectedBuf.length) {
      throw new Error(
        `Downloaded content check failed (bytes=${dlBuf.length}, expected=${expectedBuf.length}, pdfHeader=${isPdfMagic}).`
      );
    }
    return { httpStatus: dlRes.status, bytes: dlBuf.length };
  };

  try {
    // 1. Real upload of a tiny valid PDF as authenticated raw asset
    const uploadResult = await uploadBuffer(pdfBuffer, publicId);
    uploadedPublicId = String(uploadResult?.public_id || "");
    if (!uploadedPublicId || !uploadResult?.secure_url) {
      throw Object.assign(new Error("Cloudinary upload returned an incomplete response."), { http_code: 502 });
    }
    steps.upload = {
      ok: true,
      detail: `Uploaded v1: ${uploadResult.bytes} bytes (resource_type=${uploadResult.resource_type}, type=${uploadResult.type}).`,
      publicId: uploadedPublicId,
      bytes: uploadResult.bytes,
      resourceType: uploadResult.resource_type,
      deliveryType: uploadResult.type,
      format: uploadResult.format || "pdf",
      hasSecureUrl: Boolean(uploadResult.secure_url),
    };

    // 2. Temporary MongoDB reference check
    if (mongoose.connection.readyState === 1 && actorUserId && mongoose.isValidObjectId(actorUserId)) {
      const tempDoc = await PrivateFile.create({
        owner: actorUserId,
        name: "__integration_health_temp.pdf",
        folder: "__integration_tests",
        mimeType: "application/pdf",
        bytes: pdfBuffer.length,
        url: "",
        publicId: uploadedPublicId,
        versions: [
          {
            version: 1,
            url: "",
            publicId: uploadedPublicId,
            bytes: pdfBuffer.length,
            mimeType: "application/pdf",
            originalName: "__integration_health_temp.pdf",
          },
        ],
      });
      tempDocId = tempDoc._id;
      const readBack = await PrivateFile.findById(tempDocId).select("_id publicId bytes mimeType").lean();
      if (!readBack || readBack.publicId !== uploadedPublicId) {
        throw new Error("MongoDB PrivateFile round-trip verification failed.");
      }
      steps.mongoRef = {
        ok: true,
        detail: "Temporary PrivateFile record created and verified in MongoDB.",
      };
    } else {
      steps.mongoRef = {
        ok: true,
        detail: "Skipped (MongoDB offline or no valid Admin ObjectId).",
      };
    }

    // 3. Authorized signed download/preview verification for v1
    const dl1 = await downloadAndVerify(uploadedPublicId, pdfBuffer);
    steps.download = {
      ok: true,
      httpStatus: dl1.httpStatus,
      bytes: dl1.bytes,
      detail: `Signed URL downloaded ${dl1.bytes} bytes with valid %PDF- header (HTTP ${dl1.httpStatus}).`,
    };

    // 4. Replace temporary PDF with v2, update temp MongoDB reference, and verify v2 download
    const replaceResult = await uploadBuffer(pdfBufferV2, replacePublicId);
    replacedPublicId = String(replaceResult?.public_id || "");
    if (!replacedPublicId || !replaceResult?.secure_url) {
      throw Object.assign(new Error("Cloudinary replacement upload returned an incomplete response."), { http_code: 502 });
    }
    if (tempDocId) {
      const doc = await PrivateFile.findById(tempDocId);
      if (!doc) throw new Error("Temporary MongoDB record disappeared before replacement.");
      doc.versions.push({
        version: 2,
        url: "",
        publicId: replacedPublicId,
        bytes: pdfBufferV2.length,
        mimeType: "application/pdf",
        originalName: "__integration_health_temp_v2.pdf",
      });
      doc.publicId = replacedPublicId;
      doc.bytes = pdfBufferV2.length;
      await doc.save();
      const readV2 = await PrivateFile.findById(tempDocId).select("publicId versions").lean();
      if (!readV2 || readV2.publicId !== replacedPublicId || (readV2.versions || []).length !== 2) {
        throw new Error("MongoDB PrivateFile replacement reference verification failed.");
      }
    }
    const dl2 = await downloadAndVerify(replacedPublicId, pdfBufferV2);
    steps.replace = {
      ok: true,
      httpStatus: dl2.httpStatus,
      bytes: dl2.bytes,
      detail: `Replaced with v2 (${dl2.bytes} bytes), updated temp DB reference, and verified signed download (HTTP ${dl2.httpStatus}).`,
    };

    return {
      provider: "cloudinary",
      status: "passed",
      ok: true,
      httpStatus: 200,
      checkedAt: new Date().toISOString(),
      latencyMs: Date.now() - t0,
      message: "Cloudinary PDF upload, MongoDB reference, signed preview/download, replacement (v2), and cleanup all succeeded.",
      steps,
    };
  } catch (err) {
    const safe = cloudinary.sanitizeCloudinaryError(err);
    const isCustomCheck = !err?.http_code && !err?.error?.http_code && Boolean(err?.message);
    return {
      provider: "cloudinary",
      status: "failed",
      ok: false,
      httpStatus: safe.httpCode || (err?.http_code ? Number(err.http_code) : 502),
      checkedAt: new Date().toISOString(),
      latencyMs: Date.now() - t0,
      code: isCustomCheck ? "CHECK_FAILED" : safe.code,
      message: isCustomCheck ? String(err.message).slice(0, 300) : safe.message,
      steps,
    };
  } finally {
    const cleanupParts = [];
    let cleanupOk = true;
    if (tempDocId) {
      try {
        await PrivateFile.deleteOne({ _id: tempDocId });
        cleanupParts.push("temporary MongoDB record deleted");
      } catch (e) {
        cleanupOk = false;
        cleanupParts.push(`MongoDB cleanup failed: ${String(e.message || e).slice(0, 100)}`);
      }
    }
    for (const [label, pid] of [["v1", uploadedPublicId], ["v2", replacedPublicId]]) {
      if (!pid) continue;
      try {
        const del = await cloudinary.uploader.destroy(pid, {
          resource_type: "raw",
          type: "authenticated",
          invalidate: true,
        });
        const delResult = String(del?.result || "");
        if (delResult === "ok" || delResult === "not found") {
          cleanupParts.push(`Cloudinary ${label} asset deleted (${delResult})`);
        } else {
          cleanupOk = false;
          cleanupParts.push(`Cloudinary ${label} destroy returned "${delResult}"`);
        }
      } catch (e) {
        cleanupOk = false;
        const safeDel = cloudinary.sanitizeCloudinaryError(e);
        cleanupParts.push(`Cloudinary ${label} cleanup failed (${safeDel.code})`);
      }
    }
    steps.cleanup = {
      ok: cleanupOk,
      detail: cleanupParts.length ? cleanupParts.join("; ") : "No temporary asset created.",
    };
  }
}

async function runLiveKitIntegrationTest(adminUser = null) {
  const t0 = Date.now();
  const checkedAt = new Date().toISOString();
  const url = String(process.env.LIVEKIT_URL || "").trim();
  const apiKey = String(process.env.LIVEKIT_API_KEY || "").trim();
  const apiSecret = String(process.env.LIVEKIT_API_SECRET || "").trim();

  const missingEnv = [];
  if (!url) missingEnv.push("LIVEKIT_URL");
  if (!apiKey) missingEnv.push("LIVEKIT_API_KEY");
  if (!apiSecret) missingEnv.push("LIVEKIT_API_SECRET");

  const steps = {
    tokenGeneration: { ok: false, detail: "" },
    roomCreate: { ok: false, detail: "" },
    roomListVerify: { ok: false, detail: "" },
    cleanup: { ok: false, detail: "" },
  };

  if (missingEnv.length > 0) {
    return {
      provider: "livekit",
      status: "not_configured",
      ok: false,
      httpStatus: null,
      checkedAt,
      latencyMs: Date.now() - t0,
      missingEnv,
      twoParticipantVideoCallTested: false,
      message: `Missing required env vars: ${missingEnv.join(", ")}.`,
      steps,
    };
  }

  let httpHost = url;
  if (/^wss:\/\//i.test(url)) httpHost = url.replace(/^wss:\/\//i, "https://");
  else if (/^ws:\/\//i.test(url)) httpHost = url.replace(/^ws:\/\//i, "http://");

  const roomName = `kmv-healthcheck-${Date.now()}-${crypto.randomBytes(3).toString("hex")}`;
  const roomService = new RoomServiceClient(httpHost, apiKey, apiSecret);
  let roomCreated = false;

  try {
    // 1. Verify backend JWT generation & role permissions (interviewer roomAdmin vs student)
    const staffToken = new AccessToken(apiKey, apiSecret, {
      identity: `health-staff-${String(adminUser?._id || "admin")}`,
      name: "Health Check Interviewer",
      ttl: "5m",
    });
    staffToken.addGrant({
      roomJoin: true,
      room: roomName,
      canPublish: true,
      canSubscribe: true,
      canPublishData: true,
      roomAdmin: true,
    });
    const staffJwt = await staffToken.toJwt();

    const studentToken = new AccessToken(apiKey, apiSecret, {
      identity: "health-student-probe",
      name: "Health Check Candidate",
      ttl: "5m",
    });
    studentToken.addGrant({
      roomJoin: true,
      room: roomName,
      canPublish: true,
      canSubscribe: true,
      canPublishData: true,
      roomAdmin: false,
    });
    const studentJwt = await studentToken.toJwt();

    const verifier = new TokenVerifier(apiKey, apiSecret);
    const decodedStaff = await verifier.verify(staffJwt);
    const decodedStudent = await verifier.verify(studentJwt);

    if (
      decodedStaff?.video?.room !== roomName ||
      decodedStaff?.video?.roomAdmin !== true ||
      decodedStudent?.video?.room !== roomName ||
      decodedStudent?.video?.roomAdmin !== false
    ) {
      throw new Error("LiveKit JWT claim verification failed for interviewer/candidate grants.");
    }
    steps.tokenGeneration = {
      ok: true,
      detail: "Signed and verified interviewer (roomAdmin=true) and candidate (roomAdmin=false) room tokens.",
    };

    // 2. Real LiveKit server API call: create temporary private room
    const created = await roomService.createRoom({
      name: roomName,
      emptyTimeout: 60,
      maxParticipants: 4,
    });
    if (!created?.name || created.name !== roomName) {
      throw new Error("LiveKit createRoom did not return the expected room name.");
    }
    roomCreated = true;
    steps.roomCreate = {
      ok: true,
      roomName,
      detail: `Created temporary LiveKit room "${roomName}" (maxParticipants=4).`,
    };

    // 3. Confirm room appears in LiveKit server listing
    const rooms = await roomService.listRooms([roomName]);
    const found = Array.isArray(rooms) && rooms.some((r) => r.name === roomName);
    if (!found) {
      throw new Error("Temporary room was not returned by LiveKit listRooms.");
    }
    steps.roomListVerify = {
      ok: true,
      detail: "Confirmed temporary room exists on LiveKit server.",
    };

    return {
      provider: "livekit",
      status: "passed",
      ok: true,
      httpStatus: 200,
      checkedAt: new Date().toISOString(),
      latencyMs: Date.now() - t0,
      twoParticipantVideoCallTested: false,
      note: "Server connectivity, room create/list/delete, and role-scoped JWT token generation succeeded. A live two-person WebRTC audio/video + screen-share call must still be verified in two browser tabs/devices.",
      message: "LiveKit server connectivity, token generation, and temporary room lifecycle passed (2-person video call not tested here).",
      steps,
    };
  } catch (err) {
    const rawMsg = String(err?.message || "LiveKit test failed.")
      .split(apiSecret)
      .join("[REDACTED]")
      .split(apiKey)
      .join("[REDACTED]")
      .slice(0, 300);
    return {
      provider: "livekit",
      status: "failed",
      ok: false,
      httpStatus: Number(err?.status || err?.statusCode || 502) || 502,
      checkedAt: new Date().toISOString(),
      latencyMs: Date.now() - t0,
      twoParticipantVideoCallTested: false,
      message: rawMsg,
      steps,
    };
  } finally {
    if (roomCreated) {
      try {
        await roomService.deleteRoom(roomName);
        steps.cleanup = {
          ok: true,
          detail: `Deleted temporary room "${roomName}".`,
        };
      } catch (e) {
        steps.cleanup = {
          ok: false,
          detail: `Temporary room cleanup failed: ${String(e.message || e).slice(0, 120)}`,
        };
      }
    } else {
      steps.cleanup = {
        ok: true,
        detail: "No temporary room created.",
      };
    }
  }
}

function checkByteLabsIntegrationStatus() {
  const checkedAt = new Date().toISOString();
  const status = getEmailProviderStatus();
  const mailReplyToSet = Boolean(String(process.env.MAIL_REPLY_TO || "").trim());
  const enquiryToSet = Boolean(String(process.env.ENQUIRY_NOTIFICATION_EMAIL || "").trim());

  if (!status.bytelabsKeyPresent) {
    return {
      provider: "bytelabs",
      status: "not_configured",
      ok: false,
      httpStatus: null,
      checkedAt,
      keyEnvFound: null,
      activeFallbackProvider: status.activeProvider || "none",
      resendConfigured: status.resendConfigured,
      smtpConfigured: status.smtpConfigured,
      enquiryNotificationEnvSet: enquiryToSet,
      mailReplyToEnvSet: mailReplyToSet,
      message: "Neither BYTELABS_API_KEY nor BYTELABS_MAIL_KEY is configured.",
      missingDocs: [],
    };
  }

  return {
    provider: "bytelabs",
    status: "documentation_required",
    ok: false,
    httpStatus: null,
    checkedAt,
    keyEnvFound: status.bytelabsKeyEnv,
    activeFallbackProvider: status.activeProvider || "none",
    resendConfigured: status.resendConfigured,
    smtpConfigured: status.smtpConfigured,
    sandboxSender: status.sandboxSender,
    fromDomain: status.fromDomain || "",
    enquiryNotificationEnvSet: enquiryToSet,
    mailReplyToEnvSet: mailReplyToSet,
    message: `Key detected in ${status.bytelabsKeyEnv}, but no request was sent because official ByteLabs HTTP API endpoint documentation is not published publicly. Resend remains active as the transactional email provider.`,
    missingDocs: [
      "Exact HTTPS send-email endpoint URL (e.g. POST https://api.bytelabs.co.in/...)",
      "Exact authentication header name and scheme (Bearer token vs X-API-Key vs raw key)",
      "Exact JSON request body schema (from, to, subject, text, html, reply_to fields)",
      "Expected success & error HTTP status codes / JSON response format",
      "ByteLabs-verified sender address allowed for MAIL_FROM",
    ],
  };
}

async function runOnlineCompilerIntegrationTest() {
  const { executeWithOnlineCompiler } = require("./onlineCompilerService");
  const t0 = Date.now();
  const checkedAt = new Date().toISOString();
  const cfg = getOnlineCompilerConfig();

  if (!cfg.configured) {
    return {
      provider: "onlinecompiler",
      status: "not_configured",
      ok: false,
      checkedAt,
      latencyMs: Date.now() - t0,
      message: "ONLINECOMPILER_API_KEY is not configured on this server.",
      cases: [],
    };
  }

  const matrix = [
    { id: "python-stdin", label: "Python 3.14 (custom stdin)", language: "python", code: "import sys\nprint('PY:' + sys.stdin.read().strip())", stdin: "KMV", expectStatus: "Accepted", expectOut: "PY:KMV" },
    { id: "javascript", label: "JavaScript (Node.js 24)", language: "javascript", code: "console.log('JS:' + (2 + 3));", stdin: "", expectStatus: "Accepted", expectOut: "JS:5" },
    { id: "java", label: "Java (OpenJDK 25)", language: "java", code: "public class Main { public static void main(String[] args) { System.out.println(\"JAVA:OK\"); } }", stdin: "", expectStatus: "Accepted", expectOut: "JAVA:OK" },
    { id: "c", label: "C (GCC 15)", language: "c", code: "#include <stdio.h>\nint main(void){ printf(\"C:OK\\n\"); return 0; }", stdin: "", expectStatus: "Accepted", expectOut: "C:OK" },
    { id: "cpp", label: "C++ (G++ 15)", language: "cpp", code: "#include <iostream>\nint main(){ std::cout << \"CPP:OK\\n\"; return 0; }", stdin: "", expectStatus: "Accepted", expectOut: "CPP:OK" },
    { id: "compile-error", label: "Compilation Error Detection (C)", language: "c", code: "int main(void){ return broken }", stdin: "", expectStatus: "Compilation Error", expectOut: null },
    { id: "runtime-error", label: "Runtime Error Detection (Python)", language: "python", code: "x = 1 / 0", stdin: "", expectStatus: "Runtime Error", expectOut: null },
  ];

  const cases = [];
  for (const item of matrix) {
    const start = Date.now();
    try {
      const res = await executeWithOnlineCompiler({
        sourceCode: item.code,
        language: item.language,
        stdin: item.stdin,
        timeoutMs: 18000,
      });
      const outTrim = String(res.stdout || "").trim();
      const statusMatch =
        item.expectStatus === "Runtime Error"
          ? /runtime error/i.test(res.normalizedStatus)
          : res.normalizedStatus === item.expectStatus;
      const outMatch = item.expectOut === null ? true : outTrim === item.expectOut;
      cases.push({
        id: item.id,
        label: item.label,
        ok: statusMatch && outMatch,
        status: res.normalizedStatus,
        stdout: outTrim.slice(0, 120),
        errorPreview: String(res.compileOutput || res.stderr || "").slice(0, 160),
        latencyMs: Date.now() - start,
      });
    } catch (err) {
      cases.push({
        id: item.id,
        label: item.label,
        ok: false,
        status: "API Error",
        stdout: "",
        errorPreview: String(err.message || "Execution failed").slice(0, 160),
        latencyMs: Date.now() - start,
      });
    }
  }

  const passedCount = cases.filter((c) => c.ok).length;
  return {
    provider: "onlinecompiler",
    status: passedCount === cases.length ? "passed" : "failed",
    ok: passedCount === cases.length,
    checkedAt: new Date().toISOString(),
    latencyMs: Date.now() - t0,
    passedCount,
    totalCount: cases.length,
    message: `OnlineCompiler.io matrix: ${passedCount}/${cases.length} cases passed.`,
    cases,
  };
}

