const cloudinary = require("cloudinary").v2;

const CLOUD_NAME_PATTERN = /^[a-z0-9_-]+$/i;

function getTrimmedEnv(name) {
  return String(process.env[name] || "").trim();
}

function isValidCloudNameFormat(cloudName) {
  return Boolean(cloudName) && CLOUD_NAME_PATTERN.test(cloudName);
}

function getCloudinaryStatus() {
  const cloudName = getTrimmedEnv("CLOUDINARY_CLOUD_NAME");
  const apiKey = getTrimmedEnv("CLOUDINARY_API_KEY");
  const apiSecret = getTrimmedEnv("CLOUDINARY_API_SECRET");

  const missing = [];
  if (!cloudName) missing.push("CLOUDINARY_CLOUD_NAME");
  if (!apiKey) missing.push("CLOUDINARY_API_KEY");
  if (!apiSecret) missing.push("CLOUDINARY_API_SECRET");

  const issues = [];
  const cloudNameHasWhitespace = Boolean(cloudName) && /\s/.test(cloudName);
  const cloudNameHasQuotes = Boolean(cloudName) && /^["'].*["']$/.test(cloudName);
  const cloudNameWordCount = cloudName ? cloudName.split(/\s+/).filter(Boolean).length : 0;
  const cloudNameLength = cloudName.length;
  const cloudNameFormatValid = isValidCloudNameFormat(cloudName);
  const cloudRelatedEnvNames = Object.keys(process.env)
    .filter((k) => /cloudinary/i.test(k))
    .sort();

  if (cloudName && !cloudNameFormatValid) {
    issues.push(
      cloudNameHasWhitespace
        ? "CLOUDINARY_CLOUD_NAME contains whitespace; use your Cloudinary Cloud Name slug from the Cloudinary Console Dashboard, not a display name."
        : "CLOUDINARY_CLOUD_NAME contains invalid characters; only letters, numbers, hyphens, and underscores are allowed."
    );
  }

  const credentialsPresent = missing.length === 0;
  const configured = credentialsPresent && cloudNameFormatValid;

  return {
    configured,
    credentialsPresent,
    cloudNameFormatValid,
    cloudNameDiagnostics: {
      length: cloudNameLength,
      wordCount: cloudNameWordCount,
      hasWhitespace: cloudNameHasWhitespace,
      hasQuotes: cloudNameHasQuotes,
      envVarNames: cloudRelatedEnvNames,
    },
    missing,
    issues,
    fallbackStorage: "local_disk",
  };
}

function isCloudinaryConfigured() {
  return getCloudinaryStatus().configured;
}

function sanitizeCloudinaryError(error) {
  const httpCode = Number(error?.http_code || error?.error?.http_code || 0) || null;
  const rawMessage = String(error?.message || error?.error?.message || "");
  if (/invalid cloud_name/i.test(rawMessage)) {
    return {
      code: "INVALID_CLOUD_NAME",
      httpCode: httpCode || 401,
      message: "Cloudinary rejected CLOUDINARY_CLOUD_NAME as invalid. Set it to your Cloudinary Cloud Name slug from the Cloudinary Console Dashboard.",
    };
  }
  if (/invalid signature|unknown api key|must supply api_key|authentication/i.test(rawMessage) || httpCode === 401) {
    return {
      code: "AUTH_FAILED",
      httpCode: httpCode || 401,
      message: "Cloudinary authentication failed. Verify CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET belong to the same Cloudinary account.",
    };
  }
  if (httpCode === 403) {
    return {
      code: "FORBIDDEN",
      httpCode: 403,
      message: "Cloudinary denied the request. Check account permissions and security settings.",
    };
  }
  if (/timeout|etimedout|econnreset|enotfound/i.test(rawMessage)) {
    return {
      code: "NETWORK_ERROR",
      httpCode: 504,
      message: "Unable to reach Cloudinary right now. Please try again shortly.",
    };
  }
  return {
    code: "CLOUDINARY_ERROR",
    httpCode: httpCode || 502,
    message: "Cloudinary request failed. Verify your Cloudinary configuration and try again.",
  };
}

function ensureCloudinaryConfigured() {
  const status = getCloudinaryStatus();
  if (!status.configured) {
    return status;
  }
  cloudinary.config({
    cloud_name: getTrimmedEnv("CLOUDINARY_CLOUD_NAME"),
    api_key: getTrimmedEnv("CLOUDINARY_API_KEY"),
    api_secret: getTrimmedEnv("CLOUDINARY_API_SECRET"),
    secure: true,
  });
  return status;
}

async function verifyAssetExists(publicId, resourceType = "raw", type = "authenticated") {
  const status = ensureCloudinaryConfigured();
  if (!status.configured) {
    return { exists: false, code: status.credentialsPresent ? "INVALID_CLOUD_NAME" : "MISSING_CREDENTIALS" };
  }
  try {
    const resource = await cloudinary.api.resource(publicId, { resource_type: resourceType, type });
    return { exists: Boolean(resource?.public_id), bytes: resource?.bytes || 0, format: resource?.format || "" };
  } catch (error) {
    const safe = sanitizeCloudinaryError(error);
    return { exists: false, code: safe.code, httpCode: safe.httpCode };
  }
}

async function verifyCloudinaryConnection() {
  const status = ensureCloudinaryConfigured();
  if (!status.configured) {
    return {
      ok: false,
      configured: false,
      credentialsPresent: status.credentialsPresent,
      cloudNameFormatValid: status.cloudNameFormatValid,
      status: status.credentialsPresent ? "invalid_config" : "not_configured",
      code: status.credentialsPresent ? "INVALID_CLOUD_NAME" : "MISSING_CREDENTIALS",
      message:
        status.issues[0] ||
        `Missing required Cloudinary secrets: ${status.missing.join(", ")}.`,
    };
  }

  try {
    const ping = await cloudinary.api.ping();
    const ok = String(ping?.status || "").toLowerCase() === "ok";
    return {
      ok,
      configured: true,
      credentialsPresent: true,
      cloudNameFormatValid: true,
      status: ok ? "working" : "unavailable",
      code: ok ? "OK" : "PING_UNEXPECTED",
      message: ok ? "Cloudinary connectivity verified." : "Cloudinary ping returned an unexpected status.",
    };
  } catch (error) {
    const safe = sanitizeCloudinaryError(error);
    return {
      ok: false,
      configured: true,
      credentialsPresent: true,
      cloudNameFormatValid: true,
      status: "auth_failed",
      code: safe.code,
      httpCode: safe.httpCode,
      message: safe.message,
    };
  }
}

const startupStatus = ensureCloudinaryConfigured();
if (!startupStatus.configured) {
  if (!startupStatus.credentialsPresent) {
    console.warn(
      "Cloudinary not configured — using local disk storage fallback. Missing:",
      startupStatus.missing.join(", ")
    );
  } else {
    console.warn(
      "Cloudinary credentials present but invalid format — using local disk storage fallback.",
      startupStatus.issues.join(" ")
    );
  }
} else {
  console.log("Cloudinary configured successfully.");
}

cloudinary.isCloudinaryConfigured = isCloudinaryConfigured;
cloudinary.getCloudinaryStatus = getCloudinaryStatus;
cloudinary.ensureCloudinaryConfigured = ensureCloudinaryConfigured;
cloudinary.isValidCloudNameFormat = isValidCloudNameFormat;
cloudinary.sanitizeCloudinaryError = sanitizeCloudinaryError;
cloudinary.verifyCloudinaryConnection = verifyCloudinaryConnection;
cloudinary.verifyAssetExists = verifyAssetExists;

module.exports = cloudinary;
