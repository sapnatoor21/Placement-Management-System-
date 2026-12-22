const mongoose = require("mongoose");
const nodemailer = require("nodemailer");
const EmailLog = require("../models/EmailLog");
const templates = require("./emailTemplates");

const EMAIL_REGEX = /^\S+@\S+\.\S+$/;
const RESEND_SANDBOX_FROM = "onboarding@resend.dev";
const RESEND_SANDBOX_FORMATTED = "Placement Cell <onboarding@resend.dev>";
const DEFAULT_RESEND_TEST_RECIPIENT = "sapnaonline21@gmail.com";

function getResendTestRecipient() {
  return String(
    process.env.RESEND_TEST_RECIPIENT ||
      process.env.EMAIL_TEST_RECIPIENT ||
      DEFAULT_RESEND_TEST_RECIPIENT
  )
    .trim()
    .toLowerCase();
}

function getEmailMode() {
  return String(process.env.NODE_ENV || "development").toLowerCase() === "production"
    ? "production"
    : "development";
}

function isPlaceholder(value) {
  const v = String(value || "").trim();
  if (!v) return true;
  return /^(your-|my_|replace_with|placeholder|todo|enter_|insert_)/i.test(v) || v.includes(".local") || v.includes("your-verified-");
}

function parseFromAddress(rawFrom) {
  const value = String(rawFrom || "").trim();
  const match = value.match(/^(.*?)\s*<([^<>]+)>$/);
  if (match) {
    return {
      name: match[1].replace(/^["']|["']$/g, "").trim(),
      email: match[2].trim(),
    };
  }
  return { name: "", email: value };
}

function getFromDomain(rawFrom) {
  const { email } = parseFromAddress(rawFrom);
  const parts = String(email || "").split("@");
  return parts.length === 2 ? parts[1].trim().toLowerCase() : "";
}

function isValidFromAddress(rawFrom) {
  const { email } = parseFromAddress(rawFrom);
  return Boolean(email && EMAIL_REGEX.test(email));
}

function getSmtpConfig() {
  const host = String(process.env.SMTP_HOST || process.env.MAIL_HOST || "").trim();
  const port = Number(process.env.SMTP_PORT || process.env.MAIL_PORT || 587);
  const user = String(process.env.SMTP_USER || process.env.MAIL_USER || "").trim();
  const pass = String(process.env.SMTP_PASS || process.env.MAIL_PASS || "").trim();
  if (!host || !user || !pass || isPlaceholder(user) || isPlaceholder(pass)) return null;
  return {
    host,
    port,
    secure: String(process.env.SMTP_SECURE || (port === 465)).toLowerCase() === "true",
    auth: { user, pass },
    connectionTimeout: 8000,
    greetingTimeout: 8000,
    socketTimeout: 12000,
  };
}

function getResendConfig() {
  const apiKey = String(process.env.RESEND_API_KEY || "").trim();
  if (!apiKey || isPlaceholder(apiKey) || apiKey.length < 15) return null;
  return { apiKey };
}

function getMailFrom() {
  const rawFrom = String(process.env.MAIL_FROM || "").trim();
  if (rawFrom && !isPlaceholder(rawFrom) && isValidFromAddress(rawFrom)) {
    if (rawFrom.toLowerCase() === RESEND_SANDBOX_FROM) {
      return RESEND_SANDBOX_FORMATTED;
    }
    return rawFrom;
  }
  const smtpUser = String(process.env.SMTP_USER || process.env.MAIL_USER || "").trim();
  if (EMAIL_REGEX.test(smtpUser) && !isPlaceholder(smtpUser)) return smtpUser;
  return "";
}

function isSandboxSender(rawFrom) {
  const { email } = parseFromAddress(rawFrom);
  return String(email || "").trim().toLowerCase() === RESEND_SANDBOX_FROM;
}

function sanitizeLogText(text, category) {
  const raw = String(text || "").slice(0, 10000);
  if (category === "otp" || category === "password_reset" || category === "verification") {
    return raw.replace(/\b\d{6}\b/g, "[REDACTED OTP]");
  }
  return raw;
}

function sanitizeErrorMessage(msg) {
  let clean = String(msg || "Unknown email error");
  for (const envName of ["BYTELABS_MAIL_KEY", "BYTELABS_API_KEY", "RESEND_API_KEY", "SMTP_PASS", "MAIL_PASS"]) {
    const secretVal = String(process.env[envName] || "").trim();
    if (secretVal && secretVal.length >= 6) {
      clean = clean.split(secretVal).join("[REDACTED_KEY]");
    }
  }
  return clean
    .replace(/\b(re_[A-Za-z0-9_\-]{10,})\b/g, "[REDACTED_KEY]")
    .replace(/Bearer\s+[A-Za-z0-9._\-]+/gi, "Bearer [REDACTED]")
    .slice(0, 500);
}

async function recordEmailLog({
  senderId = null,
  senderRole = "system",
  senderName = "Placement Management System",
  recipientId = null,
  recipientName = "",
  recipientEmail = "",
  category = "general",
  fromAddress = "",
  subject = "",
  body = "",
  status = "sent",
  provider = "",
  providerMessageId = "",
  sandboxMode = false,
  errorMessage = "",
}) {
  if (mongoose.connection.readyState !== 1) return null;
  try {
    return await EmailLog.create({
      senderId: senderId && mongoose.isValidObjectId(senderId) ? senderId : null,
      senderRole: ["admin", "recruiter", "system"].includes(senderRole) ? senderRole : "system",
      senderName: String(senderName || "").slice(0, 160),
      recipientId: recipientId && mongoose.isValidObjectId(recipientId) ? recipientId : null,
      recipientName: String(recipientName || "").slice(0, 160),
      recipientEmail: String(recipientEmail || "").toLowerCase().trim(),
      category: String(category || "general"),
      environment: getEmailMode(),
      fromAddress: String(fromAddress || "").slice(0, 200),
      subject: String(subject || "").slice(0, 180),
      body: sanitizeLogText(body, category),
      status,
      provider: String(provider || ""),
      providerMessageId: String(providerMessageId || ""),
      sandboxMode: Boolean(sandboxMode),
      errorMessage: sanitizeErrorMessage(errorMessage),
    });
  } catch (logErr) {
    console.warn("[EmailLog] Could not persist log:", logErr.message);
    return null;
  }
}

function isResendDomainRestriction(status, rawMsg, payload) {
  if (status !== 403) return false;
  const lower = String(rawMsg || "").toLowerCase();
  const errName = String(payload?.name || "").toLowerCase();
  if (
    /testing emails|verify a domain|domain is not verified|domain.*not.*verified|only send|own email address|not authorized to send|sender domain|verified domain|change the .?from.? address/i.test(
      lower
    )
  ) {
    return true;
  }
  return errName === "validation_error" && /domain|testing|recipient|sender|from/i.test(lower);
}

function buildResendError(status, payload, context = {}) {
  const rawMsg = payload?.message || payload?.error || `Resend API failed (HTTP ${status})`;
  const safeRawMsg = sanitizeErrorMessage(rawMsg);
  const mode = context.mode || getEmailMode();
  const sandboxMode = Boolean(context.sandboxMode);
  const domainRestricted = isResendDomainRestriction(status, rawMsg, payload);

  let message;
  let code = "RESEND_API_ERROR";
  let httpStatus = 502;

  if (status === 401) {
    code = "RESEND_AUTH_ERROR";
    httpStatus = 502;
    message = `Email provider authentication failed (401). Please verify RESEND_API_KEY in Settings > Secrets.`;
  } else if (domainRestricted) {
    code = "RESEND_DOMAIN_RESTRICTION";
    httpStatus = 403;
    if (mode === "production") {
      message =
        "Email delivery is restricted because a verified sending domain is not configured. Verify your sending domain in Resend (SPF/DKIM DNS records) and update MAIL_FROM in Settings > Secrets to send emails to all registered students, recruiters, and admins.";
    } else if (sandboxMode) {
      const permitted = getResendTestRecipient();
      message =
        `In Resend testing mode, emails can only be sent to the permitted testing email address (${permitted}). Sending to other email addresses requires verifying a custom sending domain in Resend and updating MAIL_FROM in Settings > Secrets.`;
    } else {
      message =
        "The configured sender domain is not verified in Resend yet. Complete DNS verification (SPF/DKIM) in Resend and check MAIL_FROM in Settings > Secrets before emailing registered users.";
    }
  } else if (status === 403) {
    code = "RESEND_FORBIDDEN";
    httpStatus = 403;
    message =
      "Email provider rejected this request (403). Check your Resend API key permissions, verified sending domain, and MAIL_FROM configuration in Settings > Secrets.";
  } else if (status === 422) {
    code = "RESEND_VALIDATION_ERROR";
    httpStatus = 400;
    message = `Email provider rejected the message format (422): ${safeRawMsg}. Check MAIL_FROM and recipient email addresses.`;
  } else if (status === 429) {
    code = "RESEND_RATE_LIMIT";
    httpStatus = 429;
    message = "Too many emails were sent in a short time (429). Please wait a moment and try again.";
  } else {
    message = safeRawMsg;
  }

  const err = new Error(message);
  err.status = httpStatus;
  err.statusCode = httpStatus;
  err.code = code;
  err.isDomainRestriction = domainRestricted;
  err.providerStatus = status;
  err.sandboxMode = sandboxMode;
  err.emailMode = mode;
  return err;
}

function mapResendError(status, payload, context = {}) {
  return buildResendError(status, payload, context).message;
}

async function sendViaResendHttps({ from, to, subject, text, html, replyTo, apiKey, mode = getEmailMode() }) {
  const sandboxMode = isSandboxSender(from);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        from,
        to,
        subject: String(subject).trim(),
        ...(text ? { text } : {}),
        ...(html ? { html } : {}),
        ...(replyTo ? { reply_to: replyTo } : {}),
      }),
      signal: controller.signal,
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw buildResendError(response.status, payload, {
        sandboxMode,
        mode,
        fromDomain: getFromDomain(from),
      });
    }
    return {
      success: true,
      provider: "resend",
      messageId: String(payload?.id || ""),
      sandboxMode,
      from,
    };
  } catch (err) {
    if (err?.name === "AbortError") {
      const timeoutErr = new Error("Resend API request timed out after 15s.");
      timeoutErr.status = 504;
      timeoutErr.statusCode = 504;
      throw timeoutErr;
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

async function sendViaMailjetHttps({ from, to, subject, text, html, replyTo, user, pass }) {
  const parsedFrom = parseFromAddress(from);
  const auth = Buffer.from(`${user}:${pass}`).toString("base64");
  const message = {
    From: parsedFrom.name
      ? { Email: parsedFrom.email, Name: parsedFrom.name }
      : { Email: parsedFrom.email },
    To: to.map((email) => ({ Email: email })),
    Subject: String(subject).trim(),
    ...(text ? { TextPart: text } : {}),
    ...(html ? { HTMLPart: html } : {}),
    ...(replyTo ? { ReplyTo: { Email: parseFromAddress(replyTo).email } } : {}),
  };

  const response = await fetch("https://api.mailjet.com/v3.1/send", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Basic ${auth}`,
    },
    body: JSON.stringify({ Messages: [message] }),
  });

  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const errMsg =
      payload?.ErrorMessage ||
      payload?.Messages?.[0]?.Errors?.[0]?.ErrorMessage ||
      `Mailjet API failed (${response.status})`;
    throw new Error(errMsg);
  }
  const messageId = payload?.Messages?.[0]?.To?.[0]?.MessageID || "";
  return { success: true, provider: "mailjet-https", messageId: String(messageId), sandboxMode: false, from };
}

async function sendViaSmtp({ from, to, subject, text, html, replyTo, smtpConfig }) {
  const transporter = nodemailer.createTransport(smtpConfig);
  const info = await transporter.sendMail({
    from,
    to: to.join(", "),
    subject: String(subject).trim(),
    text,
    html,
    replyTo,
  });
  return { success: true, provider: "smtp", messageId: String(info.messageId || ""), sandboxMode: false, from };
}

function getEmailProviderStatus() {
  const preferred = String(process.env.EMAIL_PROVIDER || "resend").trim().toLowerCase();
  const mode = getEmailMode();
  const resend = getResendConfig();
  const smtp = getSmtpConfig();
  const rawMailFromEnv = String(process.env.MAIL_FROM || "").trim();
  const from = getMailFrom();
  const fromDomain = getFromDomain(from);
  const sandbox = isSandboxSender(from);
  const missing = [];
  if (!resend && !smtp) {
    missing.push("RESEND_API_KEY (primary) or SMTP_HOST + SMTP_USER + SMTP_PASS (fallback)");
  }
  if (!from) {
    missing.push(rawMailFromEnv ? "MAIL_FROM (invalid format)" : "MAIL_FROM");
  }
  const activeProvider =
    preferred === "smtp" && from && smtp
      ? "smtp"
      : from && resend
        ? "resend"
        : from && smtp
          ? "smtp"
          : null;

  const bytelabsMailKey = String(process.env.BYTELABS_MAIL_KEY || "").trim();
  const bytelabsApiKey = String(process.env.BYTELABS_API_KEY || "").trim();
  const bytelabsKeyPresent = Boolean(bytelabsMailKey || bytelabsApiKey);
  const bytelabsKeyEnv = bytelabsMailKey
    ? "BYTELABS_MAIL_KEY"
    : bytelabsApiKey
      ? "BYTELABS_API_KEY"
      : null;

  return {
    mode,
    preferredProvider: preferred,
    emailProviderEnvSet: Boolean(String(process.env.EMAIL_PROVIDER || "").trim()),
    bytelabsKeyPresent,
    bytelabsKeyEnv,
    bytelabsDocsRequired: bytelabsKeyPresent,
    resendKeyPresent: Boolean(resend),
    resendConfigured: Boolean(resend && from),
    smtpConfigured: Boolean(smtp && from),
    fallbackAvailable: Boolean(smtp && from),
    fromConfigured: Boolean(from),
    fromDomain,
    sandboxSender: sandbox,
    productionReady: Boolean(from && ((resend && !sandbox) || smtp)),
    configured: Boolean(from && (resend || smtp)),
    activeProvider,
    missing,
  };
}

function logEmailConfigStatus() {
  const status = getEmailProviderStatus();
  if (status.configured) {
    const sandboxNote = status.sandboxSender
      ? " | WARNING: MAIL_FROM uses Resend sandbox onboarding@resend.dev (can only deliver to your Resend account email until a custom domain is verified)."
      : "";
    console.log(
      `Email delivery configured: mode=${status.mode}, provider=${status.activeProvider}, resend=${status.resendConfigured}, smtp=${status.smtpConfigured}, fromDomain=${status.fromDomain || "unset"}${sandboxNote}`
    );
  } else {
    console.warn(
      `Email provider not configured — Email OTP unavailable until set in Settings > Secrets. Missing: ${status.missing.join(", ")}`
    );
  }
}

async function sendEmail({
  to,
  subject,
  text,
  html,
  replyTo,
  category = "general",
  meta = {},
  skipLog = false,
}) {
  const recipients = (Array.isArray(to) ? to : [to])
    .map((value) => String(value || "").trim())
    .filter(Boolean);
  if (!recipients.length || recipients.some((email) => !EMAIL_REGEX.test(email))) {
    const err = new Error("A valid recipient email address is required.");
    err.status = 400;
    err.statusCode = 400;
    throw err;
  }
  if (!subject || String(subject).trim().length > 180) {
    const err = new Error("Email subject is required and must be under 180 characters.");
    err.status = 400;
    err.statusCode = 400;
    throw err;
  }
  if (!text && !html) {
    const err = new Error("Email body cannot be empty.");
    err.status = 400;
    err.statusCode = 400;
    throw err;
  }

  const preferred = String(process.env.EMAIL_PROVIDER || "resend").trim().toLowerCase();
  const mode = getEmailMode();
  const resend = getResendConfig();
  const smtp = getSmtpConfig();
  const from = getMailFrom();
  const effectiveReplyTo = replyTo || process.env.MAIL_REPLY_TO || undefined;

  if (!from || (!resend && !smtp)) {
    const err = new Error(
      "Email provider is not configured: set RESEND_API_KEY and a verified MAIL_FROM (or SMTP_HOST, SMTP_USER, SMTP_PASS and MAIL_FROM) in Settings > Secrets."
    );
    err.status = 503;
    err.statusCode = 503;
    if (!skipLog) {
      for (const recipientEmail of recipients) {
        await recordEmailLog({
          ...meta,
          recipientEmail,
          category,
          fromAddress: from,
          subject,
          body: text || "",
          status: "failed",
          provider: preferred,
          errorMessage: err.message,
        });
      }
    }
    throw err;
  }

  const sandboxFrom = isSandboxSender(from);
  if (sandboxFrom && resend && preferred !== "smtp" && preferred !== "mailjet" && !smtp) {
    if (mode === "production") {
      console.warn("[Email] Running in production mode with onboarding@resend.dev — Resend restricts delivery until a custom domain is verified.");
      const err = buildResendError(
        403,
        { name: "validation_error", message: "You can only send testing emails until you verify a domain." },
        { sandboxMode: true, mode, fromDomain: getFromDomain(from) }
      );
      if (!skipLog) {
        for (const recipientEmail of recipients) {
          await recordEmailLog({
            ...meta,
            recipientEmail,
            category,
            fromAddress: from,
            subject,
            body: text || "",
            status: "failed",
            provider: "resend",
            sandboxMode: true,
            errorMessage: err.message,
          });
        }
      }
      throw err;
    }

    const permittedRecipient = getResendTestRecipient();
    const disallowed = recipients.filter((r) => String(r).trim().toLowerCase() !== permittedRecipient);
    if (disallowed.length > 0) {
      const err = buildResendError(
        403,
        { name: "validation_error", message: "You can only send testing emails to your permitted testing email address until you verify a domain." },
        { sandboxMode: true, mode, fromDomain: getFromDomain(from) }
      );
      if (!skipLog) {
        for (const recipientEmail of recipients) {
          await recordEmailLog({
            ...meta,
            recipientEmail,
            category,
            fromAddress: from,
            subject,
            body: text || "",
            status: "failed",
            provider: "resend",
            sandboxMode: true,
            errorMessage: err.message,
          });
        }
      }
      throw err;
    }
  }

  const errors = [];

  const logSuccess = async (result) => {
    console.log(
      `[Email] SENT category=${category} provider=${result.provider} mode=${mode} to=${recipients.length} id=${result.messageId || "n/a"}`
    );
    if (!skipLog) {
      for (const recipientEmail of recipients) {
        await recordEmailLog({
          ...meta,
          recipientEmail,
          category,
          fromAddress: from,
          subject,
          body: text || "",
          status: "sent",
          provider: result.provider,
          providerMessageId: result.messageId || "",
          sandboxMode: Boolean(result.sandboxMode),
        });
      }
    }
    return result;
  };

  // 1. Try Resend first when preferred is resend (or default)
  // In production with sandbox sender + SMTP fallback available, skip Resend sandbox straight to SMTP.
  const skipSandboxInProdForSmtp = mode === "production" && sandboxFrom && Boolean(smtp);
  if (resend && preferred !== "smtp" && preferred !== "mailjet" && !skipSandboxInProdForSmtp) {
    try {
      const result = await sendViaResendHttps({
        from,
        to: recipients,
        subject,
        text,
        html,
        replyTo: effectiveReplyTo,
        apiKey: resend.apiKey,
        mode,
      });
      return await logSuccess(result);
    } catch (resendError) {
      console.warn(
        `[Email] FAILED category=${category} provider=resend code=${resendError.code || "ERR"} status=${resendError.providerStatus || resendError.status || 0}:`,
        sanitizeErrorMessage(resendError.message)
      );
      errors.push(sanitizeErrorMessage(resendError.message));
      if (!smtp) {
        if (!skipLog) {
          for (const recipientEmail of recipients) {
            await recordEmailLog({
              ...meta,
              recipientEmail,
              category,
              fromAddress: from,
              subject,
              body: text || "",
              status: "failed",
              provider: "resend",
              sandboxMode: sandboxFrom,
              errorMessage: resendError.message,
            });
          }
        }
        const err = new Error(resendError.message);
        err.status = resendError.status || 502;
        err.statusCode = resendError.statusCode || err.status;
        err.code = resendError.code || "RESEND_API_ERROR";
        err.isDomainRestriction = Boolean(resendError.isDomainRestriction);
        err.providerStatus = resendError.providerStatus;
        err.sandboxMode = Boolean(resendError.sandboxMode ?? sandboxFrom);
        err.emailMode = resendError.emailMode || mode;
        throw err;
      }
      console.warn("[Email] Falling back to configured SMTP provider.");
    }
  }

  // 2. Try SMTP / Mailjet fallback
  if (smtp) {
    const isMailjet =
      preferred === "mailjet" ||
      String(smtp.host || "").toLowerCase().includes("mailjet.com");

    if (preferred === "mailjet") {
      const result = await sendViaMailjetHttps({
        from,
        to: recipients,
        subject,
        text,
        html,
        replyTo: effectiveReplyTo,
        user: smtp.auth.user,
        pass: smtp.auth.pass,
      });
      return await logSuccess(result);
    }

    try {
      const result = await sendViaSmtp({
        from,
        to: recipients,
        subject,
        text,
        html,
        replyTo: effectiveReplyTo,
        smtpConfig: smtp,
      });
      return await logSuccess(result);
    } catch (smtpError) {
      if (isMailjet) {
        const result = await sendViaMailjetHttps({
          from,
          to: recipients,
          subject,
          text,
          html,
          replyTo: effectiveReplyTo,
          user: smtp.auth.user,
          pass: smtp.auth.pass,
        });
        return await logSuccess(result);
      }
      errors.push(`SMTP: ${sanitizeErrorMessage(smtpError.message)}`);
    }
  }

  // 3. If SMTP was preferred and failed, fall back to Resend if configured
  let lastResendErr = null;
  if (resend && (preferred === "smtp" || preferred === "mailjet")) {
    try {
      const result = await sendViaResendHttps({
        from,
        to: recipients,
        subject,
        text,
        html,
        replyTo: effectiveReplyTo,
        apiKey: resend.apiKey,
        mode,
      });
      return await logSuccess(result);
    } catch (resendError) {
      lastResendErr = resendError;
      errors.push(sanitizeErrorMessage(resendError.message));
    }
  }

  const finalMessage = lastResendErr?.isDomainRestriction
    ? lastResendErr.message
    : `Email delivery failed. ${errors.join(" | ")}`;
  if (!skipLog) {
    for (const recipientEmail of recipients) {
      await recordEmailLog({
        ...meta,
        recipientEmail,
        category,
        fromAddress: from,
        subject,
        body: text || "",
        status: "failed",
        provider: lastResendErr ? "resend" : preferred,
        sandboxMode: Boolean(lastResendErr?.sandboxMode ?? sandboxFrom),
        errorMessage: finalMessage,
      });
    }
  }
  const err = new Error(finalMessage);
  err.status = lastResendErr?.status || 502;
  err.statusCode = lastResendErr?.statusCode || err.status;
  if (lastResendErr?.code) err.code = lastResendErr.code;
  err.isDomainRestriction = Boolean(lastResendErr?.isDomainRestriction);
  err.providerStatus = lastResendErr?.providerStatus;
  err.sandboxMode = Boolean(lastResendErr?.sandboxMode ?? sandboxFrom);
  err.emailMode = lastResendErr?.emailMode || mode;
  throw err;
}

async function sendBulkEmails(recipients, buildEmail, { category = "general", meta = {}, delayMs = 200, maxRecipients = 250 } = {}) {
  const unique = [];
  const seen = new Set();
  for (const r of Array.isArray(recipients) ? recipients : []) {
    const email = String(r?.email || r || "").trim().toLowerCase();
    if (!email || !EMAIL_REGEX.test(email) || seen.has(email)) continue;
    seen.add(email);
    unique.push(typeof r === "object" && r !== null ? r : { email });
    if (unique.length >= maxRecipients) break;
  }

  const status = getEmailProviderStatus();
  if (!status.configured) {
    console.warn(`[Email] Bulk ${category} skipped (${unique.length} recipient(s)): email provider not configured.`);
    return { sent: 0, failed: 0, skipped: unique.length, configured: false };
  }

  let sent = 0;
  let failed = 0;
  for (let i = 0; i < unique.length; i += 1) {
    const recipient = unique[i];
    const built = buildEmail(recipient);
    if (!built) continue;
    try {
      await sendEmail({
        to: recipient.email,
        subject: built.subject,
        text: built.text,
        html: built.html,
        category,
        meta: {
          ...meta,
          recipientId: recipient._id || recipient.id || null,
          recipientName: recipient.name || "",
        },
      });
      sent += 1;
    } catch {
      failed += 1;
    }
    if (delayMs > 0 && i < unique.length - 1) {
      await new Promise((res) => setTimeout(res, delayMs));
    }
  }
  return { sent, failed, skipped: 0, configured: true };
}

async function verifyEmailConnection() {
  const status = getEmailProviderStatus();
  const checkedAt = new Date().toISOString();
  if (!status.configured) {
    return {
      ...status,
      provider: status.preferredProvider,
      verified: false,
      domainVerified: false,
      checkedAt,
      message: `Missing: ${status.missing.join(", ")}`,
    };
  }

  if (status.resendConfigured && status.preferredProvider !== "smtp") {
    const resend = getResendConfig();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    try {
      const response = await fetch("https://api.resend.com/domains", {
        method: "GET",
        headers: { Authorization: `Bearer ${resend.apiKey}` },
        signal: controller.signal,
      });
      const payload = await response.json().catch(() => ({}));
      if (response.ok) {
        const domains = Array.isArray(payload?.data) ? payload.data : [];
        const matched = domains.find((d) => String(d.name || "").toLowerCase() === status.fromDomain);
        const domainVerified = status.sandboxSender ? false : Boolean(matched && matched.status === "verified");
        return {
          ...status,
          provider: "resend",
          verified: true,
          domainVerified,
          domainStatus: status.sandboxSender ? "sandbox" : matched?.status || "unlisted",
          registeredDomainsCount: domains.length,
          checkedAt,
          message: status.sandboxSender
            ? "Resend API key verified. MAIL_FROM uses sandbox onboarding@resend.dev — verify a custom domain in Resend to email arbitrary recipients."
            : domainVerified
              ? `Resend API key and sending domain (${status.fromDomain}) are verified.`
              : `Resend API key verified, but domain "${status.fromDomain}" is ${matched?.status || "not added/verified"} in Resend. Complete DNS verification before emailing all students.`,
        };
      }
      const errMsg = String(payload?.message || payload?.error || "");
      // Send-only restricted keys return 401 with restricted_api_key when calling /domains
      if (response.status === 401 && /restricted/i.test(errMsg)) {
        return {
          ...status,
          provider: "resend",
          verified: true,
          keyPermission: "sending_only",
          domainVerified: status.sandboxSender ? false : null,
          domainStatus: status.sandboxSender ? "sandbox" : "unknown_send_only_key",
          checkedAt,
          message: status.sandboxSender
            ? "Resend send-only API key is valid. MAIL_FROM uses sandbox onboarding@resend.dev (restricted to Resend account owner until a custom domain is verified)."
            : "Resend send-only API key is configured. Domain status can only be confirmed on a live send (use Test Email).",
        };
      }
      return {
        ...status,
        provider: "resend",
        verified: false,
        domainVerified: false,
        checkedAt,
        message: mapResendError(response.status, payload, {
          sandboxMode: status.sandboxSender,
          mode: status.mode,
          fromDomain: status.fromDomain,
        }),
      };
    } catch (err) {
      return {
        ...status,
        provider: "resend",
        verified: false,
        domainVerified: false,
        checkedAt,
        message: err?.name === "AbortError" ? "Resend verification request timed out." : sanitizeErrorMessage(err.message),
      };
    } finally {
      clearTimeout(timer);
    }
  }

  const smtp = getSmtpConfig();
  if (!smtp) {
    return {
      ...status,
      provider: status.activeProvider || status.preferredProvider,
      verified: false,
      checkedAt,
      message: "SMTP credentials are incomplete.",
    };
  }
  const transporter = nodemailer.createTransport(smtp);
  try {
    await transporter.verify();
    return {
      ...status,
      provider: "smtp",
      verified: true,
      domainVerified: true,
      checkedAt,
      message: "SMTP connection verified.",
    };
  } catch (error) {
    return {
      ...status,
      provider: "smtp",
      verified: false,
      domainVerified: false,
      checkedAt,
      message: sanitizeErrorMessage(error.message),
    };
  }
}

// =====================================================
// TYPED TRANSACTIONAL & NOTIFICATION EMAIL HELPERS
// =====================================================

async function sendLoginOTP(email, otp, name = "", recipientId = null) {
  const tpl = templates.loginOtpTemplate({ otp, name });
  return sendEmail({
    to: email,
    ...tpl,
    category: "otp",
    meta: { recipientId, recipientName: name },
  });
}

async function sendPasswordResetOTP(email, otp, name = "", recipientId = null) {
  const tpl = templates.passwordResetOtpTemplate({ otp, name });
  return sendEmail({
    to: email,
    ...tpl,
    category: "password_reset",
    meta: { recipientId, recipientName: name },
  });
}

async function sendEmailVerificationOTP(email, otp, name = "", recipientId = null) {
  const tpl = templates.emailVerificationOtpTemplate({ otp, name });
  return sendEmail({
    to: email,
    ...tpl,
    category: "verification",
    meta: { recipientId, recipientName: name },
  });
}

async function sendRecruiterInvitationEmail({
  to,
  name = "",
  companyName = "",
  designation = "",
  otp,
  expiresMinutes = 15,
  recipientId = null,
  senderId = null,
  senderName = "Placement Cell Admin",
}) {
  const tpl = templates.recruiterInvitationTemplate({
    name,
    email: to,
    companyName,
    designation,
    otp,
    expiresMinutes,
  });
  return sendEmail({
    to,
    ...tpl,
    category: "verification",
    meta: {
      recipientId,
      recipientName: name,
      senderId,
      senderRole: "admin",
      senderName,
    },
  });
}

async function sendPasswordChangedEmail({ to, name = "", recipientId = null }) {
  const tpl = templates.passwordChangedTemplate({ name });
  return sendEmail({
    to,
    ...tpl,
    category: "password_changed",
    meta: { recipientId, recipientName: name },
  });
}

async function sendRegistrationWelcomeEmail({ to, name = "", role = "student", course = "", recipientId = null }) {
  const tpl = templates.registrationWelcomeTemplate({ name, email: to, role, course });
  return sendEmail({
    to,
    ...tpl,
    category: "registration",
    meta: { recipientId, recipientName: name },
  });
}

async function sendApplicationSubmittedEmail({ to, studentName = "", companyName = "", jobRole = "", isRecruiterCopy = false, recipientId = null }) {
  const tpl = templates.applicationSubmittedTemplate({ studentName, companyName, jobRole, isRecruiterCopy });
  return sendEmail({
    to,
    ...tpl,
    category: "application",
    meta: { recipientId, recipientName: isRecruiterCopy ? "Recruitment Team" : studentName },
  });
}

async function sendApplicationStatusEmail({ to, studentName = "", companyName = "", jobRole = "", status = "", note = "", recipientId = null, senderId = null, senderRole = "system", senderName = "Placement Cell" }) {
  const tpl = templates.applicationStatusTemplate({ studentName, companyName, jobRole, status, note });
  return sendEmail({
    to,
    ...tpl,
    category: "application",
    meta: { recipientId, recipientName: studentName, senderId, senderRole, senderName },
  });
}

async function sendInterviewScheduledEmail({ to, studentName = "", companyName = "", jobRole = "", round = "Interview", title = "", date = "", time = "", venue = "", meetLink = "", isUpdate = false, recipientId = null, senderId = null, senderRole = "system", senderName = "Placement Cell" }) {
  const tpl = templates.interviewScheduledTemplate({ studentName, companyName, jobRole, round, title, date, time, venue, meetLink, isUpdate });
  return sendEmail({
    to,
    ...tpl,
    category: "interview",
    meta: { recipientId, recipientName: studentName, senderId, senderRole, senderName },
  });
}

async function sendPlacementDriveEmail({ recipients, drive, senderId = null, senderRole = "admin", senderName = "Placement Cell" }) {
  return sendBulkEmails(
    recipients,
    (student) =>
      templates.placementDriveTemplate({
        studentName: student.name || "Student",
        companyName: drive.companyName,
        jobRole: drive.jobRole,
        location: drive.location,
        jobType: drive.jobType,
        salaryPackage: drive.package,
        applicationDeadline: drive.applicationDeadline,
        driveDate: drive.driveDate,
        minCGPA: drive.minCGPA,
      }),
    { category: "drive", meta: { senderId, senderRole, senderName } }
  );
}

async function sendAssessmentInviteEmail({ to, studentName = "", companyName = "", title = "", targetSkill = "", durationMinutes = 0, deadline = "", kind = "skillproof", recipientId = null, senderId = null, senderRole = "recruiter", senderName = "" }) {
  const tpl = templates.assessmentInviteTemplate({ studentName, companyName, title, targetSkill, durationMinutes, deadline, kind });
  return sendEmail({
    to,
    ...tpl,
    category: "assessment",
    meta: { recipientId, recipientName: studentName, senderId, senderRole, senderName },
  });
}

async function sendAnnouncementBroadcastEmail({ recipients, notice, senderId = null, senderName = "Placement Cell" }) {
  return sendBulkEmails(
    recipients,
    (user) =>
      templates.announcementTemplate({
        recipientName: user.name || "Member",
        title: notice.title,
        message: notice.message,
        category: notice.category || "general",
        authorName: notice.authorName || senderName,
      }),
    { category: "announcement", meta: { senderId, senderRole: "admin", senderName } }
  );
}

async function sendStaffEmail({ to, recipientName = "", senderName = "", senderRole = "admin", subject = "", body = "", replyTo = undefined, skipLog = false, meta = {} }) {
  const tpl = templates.staffMessageTemplate({ recipientName, senderName, senderRole, subject, body });
  return sendEmail({
    to,
    ...tpl,
    replyTo,
    category: "staff",
    skipLog,
    meta: { ...meta, recipientName, senderName, senderRole },
  });
}

async function sendEnquiryReplyEmail({ to, recipientName = "", senderName = "Placement Cell", subject = "", body = "", replyTo = undefined, meta = {} }) {
  const tpl = templates.enquiryReplyTemplate({ recipientName, senderName, subject, body });
  return sendEmail({
    to,
    ...tpl,
    replyTo,
    category: "enquiry",
    meta: { ...meta, recipientName, senderName, senderRole: "admin" },
  });
}

async function sendReminderEmail({ to, recipientName = "", title = "", description = "", dueAt = "", creatorName = "Placement Cell", recipientId = null }) {
  const tpl = templates.reminderTemplate({ recipientName, title, description, dueAt, creatorName });
  return sendEmail({
    to,
    ...tpl,
    category: "reminder",
    meta: { recipientId, recipientName, senderRole: "system", senderName: creatorName },
  });
}

async function sendWeeklyReportEmail({ to, recipientName = "", tasksDone = 0, totalTasks = 0, aptitudeCount = 0, interviewCount = 0, pendingTitles = [], recipientId = null }) {
  const tpl = templates.weeklyReportTemplate({ recipientName, tasksDone, totalTasks, aptitudeCount, interviewCount, pendingTitles });
  return sendEmail({
    to,
    ...tpl,
    category: "weekly_report",
    meta: { recipientId, recipientName, senderRole: "system", senderName: "Placement Management System" },
  });
}

async function sendTestEmail(to, meta = {}) {
  const status = getEmailProviderStatus();
  const tpl = templates.testEmailTemplate({
    recipientEmail: to,
    mode: status.mode,
    provider: status.activeProvider || status.preferredProvider,
    mailFrom: getMailFrom(),
    checkedAt: new Date().toISOString(),
  });
  return sendEmail({
    to,
    ...tpl,
    category: "test",
    meta: { ...meta, senderRole: meta.senderRole || "admin" },
  });
}

module.exports = {
  sendEmail,
  sendBulkEmails,
  sendLoginOTP,
  sendPasswordResetOTP,
  sendEmailVerificationOTP,
  sendRecruiterInvitationEmail,
  sendPasswordChangedEmail,
  sendRegistrationWelcomeEmail,
  sendApplicationSubmittedEmail,
  sendApplicationStatusEmail,
  sendInterviewScheduledEmail,
  sendPlacementDriveEmail,
  sendAssessmentInviteEmail,
  sendAnnouncementBroadcastEmail,
  sendStaffEmail,
  sendEnquiryReplyEmail,
  sendReminderEmail,
  sendWeeklyReportEmail,
  sendTestEmail,
  verifyEmailConnection,
  getEmailProviderStatus,
  logEmailConfigStatus,
  getEmailMode,
  isSandboxSender,
  getMailFrom,
  getResendTestRecipient,
  isResendDomainRestriction,
  buildResendError,
  mapResendError,
};
