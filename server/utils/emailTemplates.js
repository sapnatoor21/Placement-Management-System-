function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (ch) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  }[ch]));
}

function safeUrl(value) {
  const raw = String(value || "").trim();
  if (!raw) return "";
  try {
    const parsed = new URL(raw);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      return parsed.toString();
    }
  } catch {}
  return "";
}

function getPortalBaseUrl() {
  const candidates = [
    ...(process.env.CLIENT_URL || "").split(","),
    process.env.APP_URL || "",
    process.env.SERVER_PUBLIC_URL || "",
  ]
    .map((u) => String(u || "").trim().replace(/\/+$/, ""))
    .filter((u) => /^https?:\/\//i.test(u));
  // Prefer a non-localhost URL when multiple origins are configured
  const deployed = candidates.find((u) => !/^https?:\/\/(localhost|127\.0\.0\.1)/i.test(u));
  return deployed || candidates[0] || "";
}

function portalLink(path = "/") {
  const base = getPortalBaseUrl();
  if (!base) return "";
  const cleanPath = String(path || "/").startsWith("/") ? path : `/${path}`;
  return `${base}${cleanPath}`;
}

function formatDate(value) {
  if (!value) return "";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return String(value);
  return d.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
}

function formatParagraphsHtml(text) {
  return escapeHtml(text)
    .split(/\r?\n\r?\n/)
    .map((p) => p.trim())
    .filter(Boolean)
    .map(
      (p) =>
        `<p style="margin:0 0 14px;font-size:14px;line-height:1.6;color:#334168">${p.replace(/\r?\n/g, "<br/>")}</p>`
    )
    .join("");
}

function getStatusBadgeStyle(status) {
  const s = String(status || "").toLowerCase();
  if (s.includes("selected") || s.includes("offer") || s.includes("accepted") || s.includes("verified")) {
    return { bg: "#E7F8EE", border: "#B7E7CB", color: "#146C3B" };
  }
  if (s.includes("shortlist") || s.includes("interview") || s.includes("scheduled")) {
    return { bg: "#EEF2FF", border: "#C7D2FE", color: "#3154B8" };
  }
  if (s.includes("reject") || s.includes("declined") || s.includes("closed")) {
    return { bg: "#FDECEC", border: "#F7C5C5", color: "#A32424" };
  }
  if (s.includes("test") || s.includes("assessment") || s.includes("review") || s.includes("hold")) {
    return { bg: "#FEF6E6", border: "#F6DCA5", color: "#92570A" };
  }
  return { bg: "#F1F5FF", border: "#DCE3F5", color: "#20245B" };
}

function renderEmailLayout({
  preheader = "",
  eyebrow = "Placement Management System",
  title,
  greeting = "",
  bodyHtml = "",
  detailsRows = [],
  badge = null,
  ctaLabel = "",
  ctaUrl = "",
  footerNote = "This is an automated message from the Placement Management System. Please do not share sensitive codes or passwords.",
}) {
  const safeCtaUrl = safeUrl(ctaUrl);
  const rows = (detailsRows || []).filter((r) => r && r.label && r.value !== undefined && r.value !== null && String(r.value).trim() !== "");
  const detailsHtml = rows.length
    ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:18px 0;border:1px solid #DCE3F5;border-radius:10px;background:#F8FAFF;border-collapse:separate">
        ${rows
          .map(
            (r, idx) => `<tr>
              <td style="padding:10px 14px;font-size:12px;font-weight:700;color:#5B6894;width:36%;${idx < rows.length - 1 ? "border-bottom:1px solid #E8ECF8;" : ""}">${escapeHtml(r.label)}</td>
              <td style="padding:10px 14px;font-size:13px;font-weight:600;color:#20245B;${idx < rows.length - 1 ? "border-bottom:1px solid #E8ECF8;" : ""}">${escapeHtml(r.value)}</td>
            </tr>`
          )
          .join("")}
      </table>`
    : "";

  const badgeHtml = badge
    ? `<div style="margin:0 0 16px"><span style="display:inline-block;padding:6px 12px;border-radius:999px;font-size:12px;font-weight:700;background:${badge.bg};border:1px solid ${badge.border};color:${badge.color}">${escapeHtml(badge.text)}</span></div>`
    : "";

  const ctaHtml =
    ctaLabel && safeCtaUrl
      ? `<div style="margin:24px 0 6px">
           <a href="${escapeHtml(safeCtaUrl)}" style="display:inline-block;padding:12px 22px;background:#3154B8;color:#FFFFFF;text-decoration:none;font-size:13px;font-weight:700;border-radius:8px">${escapeHtml(ctaLabel)}</a>
         </div>
         <p style="margin:8px 0 0;font-size:11px;color:#66739A;word-break:break-all">If the button does not work, open: <a href="${escapeHtml(safeCtaUrl)}" style="color:#3154B8">${escapeHtml(safeCtaUrl)}</a></p>`
      : "";

  const preheaderHtml = preheader
    ? `<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;mso-hide:all">${escapeHtml(preheader)}</div>`
    : "";

  return `<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8"/><meta name="viewport" content="width=device-width,initial-scale=1.0"/><title>${escapeHtml(title)}</title></head>
<body style="margin:0;padding:0;background:#F3F5FC;font-family:Arial,Helvetica,sans-serif;color:#20245B">
  ${preheaderHtml}
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F3F5FC;padding:28px 12px">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#FFFFFF;border:1px solid #DCE3F5;border-radius:14px;overflow:hidden">
          <tr>
            <td style="background:#20245B;padding:22px 28px">
              <p style="margin:0;font-size:11px;font-weight:700;letter-spacing:1.4px;text-transform:uppercase;color:#B8C7FF">${escapeHtml(eyebrow)}</p>
              <h1 style="margin:6px 0 0;font-size:20px;line-height:1.3;font-weight:700;color:#FFFFFF">${escapeHtml(title)}</h1>
            </td>
          </tr>
          <tr>
            <td style="padding:26px 28px">
              ${greeting ? `<p style="margin:0 0 14px;font-size:14px;font-weight:600;color:#20245B">${escapeHtml(greeting)}</p>` : ""}
              ${badgeHtml}
              ${bodyHtml}
              ${detailsHtml}
              ${ctaHtml}
            </td>
          </tr>
          <tr>
            <td style="padding:18px 28px;background:#F8FAFF;border-top:1px solid #E8ECF8">
              <p style="margin:0;font-size:11px;line-height:1.5;color:#66739A">${escapeHtml(footerNote)}</p>
              <p style="margin:6px 0 0;font-size:11px;color:#8B96B8">&copy; ${new Date().getFullYear()} Placement Management System &middot; Campus Recruitment &amp; Career Development</p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

function otpCodeBlock(otp) {
  return `<div style="margin:18px 0;padding:18px;background:#EEF2FF;border:1px solid #C7D2FE;border-radius:12px;text-align:center">
    <span style="font-size:32px;font-weight:800;letter-spacing:8px;color:#20245B;font-family:'Courier New',monospace">${escapeHtml(otp)}</span>
  </div>`;
}

function loginOtpTemplate({ otp, name = "" }) {
  const subject = "Placement Management System - Your Login OTP";
  const text = `Hello ${name || "User"},\n\nYour 6-digit login OTP is ${otp}. It expires in 5 minutes and can only be used once. Never share this code with anyone.\n\nIf you did not request this code, ignore this email.`;
  const html = renderEmailLayout({
    preheader: `Your login OTP expires in 5 minutes.`,
    eyebrow: "Account Security",
    title: "Login Verification Code",
    greeting: `Hello ${name || "User"},`,
    bodyHtml:
      `<p style="margin:0 0 12px;font-size:14px;line-height:1.6;color:#334168">Use the one-time password below to sign in to your Placement Management System account:</p>` +
      otpCodeBlock(otp) +
      `<p style="margin:0 0 10px;font-size:13px;color:#334168">This code expires in <strong>5 minutes</strong> and can only be used <strong>once</strong>.</p>` +
      `<p style="margin:0;font-size:12px;color:#66739A">If you did not request this code, you can safely ignore this email.</p>`,
  });
  return { subject, text, html };
}

function passwordResetOtpTemplate({ otp, name = "" }) {
  const subject = "Placement Management System - Password Reset OTP";
  const text = `Hello ${name || "User"},\n\nYour 6-digit password reset OTP is ${otp}. It expires in 5 minutes and can only be used once. Do not share this code.\n\nIf you did not request a password reset, please secure your account.`;
  const html = renderEmailLayout({
    preheader: "Your password reset OTP expires in 5 minutes.",
    eyebrow: "Password Recovery",
    title: "Reset Your Password",
    greeting: `Hello ${name || "User"},`,
    bodyHtml:
      `<p style="margin:0 0 12px;font-size:14px;line-height:1.6;color:#334168">Use this one-time password to reset your account password:</p>` +
      otpCodeBlock(otp) +
      `<p style="margin:0 0 10px;font-size:13px;color:#334168">This code expires in <strong>5 minutes</strong> and can only be used <strong>once</strong>.</p>` +
      `<p style="margin:0;font-size:12px;color:#66739A">If you did not request a password reset, please change your password or contact your Placement Cell immediately.</p>`,
  });
  return { subject, text, html };
}

function emailVerificationOtpTemplate({ otp, name = "" }) {
  const subject = "Placement Management System - Verify Your Email";
  const text = `Hello ${name || "User"},\n\nYour 6-digit email verification OTP is ${otp}. It expires in 5 minutes and can only be used once. Never share this code with anyone.\n\nIf you did not request this verification, you can safely ignore this email.`;
  const html = renderEmailLayout({
    preheader: "Your email verification OTP expires in 5 minutes.",
    eyebrow: "Email Verification",
    title: "Verify Your Email Address",
    greeting: `Hello ${name || "User"},`,
    bodyHtml:
      `<p style="margin:0 0 12px;font-size:14px;line-height:1.6;color:#334168">Use the one-time password below to verify your email address for the Placement Management System:</p>` +
      otpCodeBlock(otp) +
      `<p style="margin:0 0 10px;font-size:13px;color:#334168">This code expires in <strong>5 minutes</strong> and can only be used <strong>once</strong>.</p>` +
      `<p style="margin:0;font-size:12px;color:#66739A">If you did not request this verification code, you can safely ignore this email.</p>`,
  });
  return { subject, text, html };
}

function recruiterInvitationTemplate({ name = "", email = "", companyName = "", designation = "", otp = "", expiresMinutes = 15 }) {
  const subject = `Placement Management System - Recruiter Account Invitation${companyName ? ` (${companyName})` : ""}`;
  const loginLink = portalLink("/");
  const text =
    `Hello ${name || "Recruiter"},\n\n` +
    `Your Recruiter account has been created by the Placement Cell Administrator${companyName ? ` for ${companyName}` : ""}.\n\n` +
    `Your first-time email verification OTP is: ${otp}\n` +
    `This OTP expires in ${expiresMinutes} minutes and can only be used once.\n\n` +
    `Next steps:\n` +
    `1. Open the Placement Management System portal${loginLink ? `: ${loginLink}` : ""}.\n` +
    `2. Click Sign In, then select "Invited recruiter? Verify email & set password".\n` +
    `3. Enter your email (${email}) and this 6-digit OTP to verify your account and set your own password.\n` +
    `4. After setup (and Admin approval), sign in anytime using Email, Password, and Login As: Recruiter.\n\n` +
    `Never share this OTP or your password with anyone.`;
  const html = renderEmailLayout({
    preheader: `Verify your recruiter account and set your password.`,
    eyebrow: "Recruiter Invitation",
    title: "Activate Your Recruiter Account",
    greeting: `Hello ${name || "Recruiter"},`,
    badge: { text: "Action Required: First-Time Setup", ...getStatusBadgeStyle("Shortlisted") },
    bodyHtml:
      `<p style="margin:0 0 12px;font-size:14px;line-height:1.6;color:#334168">The Placement Cell Administrator has created a Recruiter account for you${companyName ? ` representing <strong>${escapeHtml(companyName)}</strong>` : ""}. Use the one-time verification code below to verify your email address and create your own password:</p>` +
      otpCodeBlock(otp) +
      `<p style="margin:0 0 12px;font-size:13px;color:#334168">This code expires in <strong>${expiresMinutes} minutes</strong> and can only be used <strong>once</strong>.</p>` +
      `<p style="margin:0 0 8px;font-size:13px;line-height:1.6;color:#334168"><strong>How to complete setup:</strong><br/>1. Open the portal and click <em>Sign In</em>.<br/>2. Select <em>&ldquo;Invited recruiter? Verify email &amp; set password&rdquo;</em>.<br/>3. Enter your official email, verify this OTP, and create your personal password.<br/>4. Afterward, log in anytime using your email, password, and role <strong>Recruiter</strong>.</p>`,
    detailsRows: [
      { label: "Official Email", value: email },
      ...(companyName ? [{ label: "Company Name", value: companyName }] : []),
      ...(designation ? [{ label: "Designation", value: designation }] : []),
    ],
    ctaLabel: "Open Placement Portal",
    ctaUrl: loginLink,
    footerNote: "This invitation was issued by the Placement Cell Administrator. Do not share this verification OTP with anyone.",
  });
  return { subject, text, html };
}

function passwordChangedTemplate({ name = "" }) {
  const subject = "Placement Management System - Password Changed";
  const text = `Hello ${name || "User"},\n\nYour Placement Management System password was changed successfully on ${new Date().toUTCString()}.\n\nIf you did not make this change, contact your administrator immediately.`;
  const html = renderEmailLayout({
    preheader: "Confirmation that your password was updated.",
    eyebrow: "Account Security",
    title: "Password Updated",
    greeting: `Hello ${name || "User"},`,
    badge: { text: "Security Notice", ...getStatusBadgeStyle("Shortlisted") },
    bodyHtml:
      `<p style="margin:0 0 12px;font-size:14px;line-height:1.6;color:#334168">Your account password was changed successfully.</p>` +
      `<p style="margin:0;font-size:13px;line-height:1.6;color:#66739A">If you did not perform this change, please reset your password immediately and inform your Placement Cell administrator.</p>`,
    detailsRows: [{ label: "Updated At", value: new Date().toUTCString() }],
    ctaLabel: "Open Portal",
    ctaUrl: portalLink("/"),
  });
  return { subject, text, html };
}

function registrationWelcomeTemplate({ name = "", email = "", role = "student", course = "" }) {
  const roleLabel = role === "recruiter" ? "Recruiter" : role === "admin" ? "Administrator" : "Student";
  const subject = "Welcome to Placement Management System";
  const text = `Hello ${name || "User"},\n\nWelcome to the Placement Management System! Your ${roleLabel} account (${email}) has been created successfully.\n\nSign in to complete your profile, explore placement drives, and track your applications.`;
  const html = renderEmailLayout({
    preheader: `Your ${roleLabel} account is ready.`,
    eyebrow: "Registration Confirmed",
    title: "Welcome Aboard!",
    greeting: `Hello ${name || "User"},`,
    badge: { text: `${roleLabel} Account Active`, ...getStatusBadgeStyle("Selected") },
    bodyHtml: `<p style="margin:0 0 12px;font-size:14px;line-height:1.6;color:#334168">Your account has been created successfully. Complete your profile to get started with campus placement drives, resume tools, verified skill assessments, and interview tracking.</p>`,
    detailsRows: [
      { label: "Email", value: email },
      { label: "Account Role", value: roleLabel },
      ...(course ? [{ label: "Course / Program", value: course }] : []),
    ],
    ctaLabel: "Go to Dashboard",
    ctaUrl: portalLink("/"),
  });
  return { subject, text, html };
}

function applicationSubmittedTemplate({ studentName = "", companyName = "", jobRole = "", isRecruiterCopy = false }) {
  if (isRecruiterCopy) {
    const subject = `New Application: ${jobRole || "Role"} - ${companyName || "Placement Drive"}`;
    const text = `Hello Hiring Team,\n\n${studentName || "A student"} has submitted an application for ${jobRole || "the role"} at ${companyName || "your company"}.\n\nSign in to review the candidate profile and resume.`;
    const html = renderEmailLayout({
      preheader: `${studentName || "A student"} applied for ${jobRole || "your drive"}.`,
      eyebrow: "New Applicant Alert",
      title: "New Placement Application Received",
      greeting: "Hello Recruitment Team,",
      badge: { text: "New Application", ...getStatusBadgeStyle("Shortlisted") },
      bodyHtml: `<p style="margin:0 0 12px;font-size:14px;line-height:1.6;color:#334168">A candidate has applied to one of your active placement drives. Review their profile, resume, and verified skill credentials in your recruiter dashboard.</p>`,
      detailsRows: [
        { label: "Candidate", value: studentName || "Registered Student" },
        { label: "Company", value: companyName || "Campus Recruitment" },
        { label: "Role", value: jobRole || "Not specified" },
      ],
      ctaLabel: "Review Applicants",
      ctaUrl: portalLink("/recruiter/applicants"),
    });
    return { subject, text, html };
  }

  const subject = `Application Received: ${jobRole || "Role"} at ${companyName || "Company"}`;
  const text = `Hello ${studentName || "Student"},\n\nYour application for ${jobRole || "the role"} at ${companyName || "the company"} has been submitted successfully.\n\nTrack your application status in your student dashboard.`;
  const html = renderEmailLayout({
    preheader: `Your application to ${companyName || "the drive"} is confirmed.`,
    eyebrow: "Application Confirmation",
    title: "Application Submitted Successfully",
    greeting: `Hello ${studentName || "Student"},`,
    badge: { text: "Applied", ...getStatusBadgeStyle("Applied") },
    bodyHtml: `<p style="margin:0 0 12px;font-size:14px;line-height:1.6;color:#334168">We have received your placement application. You will receive email updates whenever your status changes or an interview round is scheduled.</p>`,
    detailsRows: [
      { label: "Company", value: companyName || "Campus Recruitment" },
      { label: "Role", value: jobRole || "Not specified" },
      { label: "Submitted On", value: formatDate(new Date()) },
    ],
    ctaLabel: "Track Application",
    ctaUrl: portalLink("/student/applications"),
  });
  return { subject, text, html };
}

function applicationStatusTemplate({ studentName = "", companyName = "", jobRole = "", status = "", note = "" }) {
  const s = String(status || "Updated").trim();
  const isSelected = /selected|offer/i.test(s);
  const isRejected = /reject/i.test(s);
  const subject = isSelected
    ? `Congratulations! Selected for ${jobRole || "Role"} - ${companyName || "Campus Recruitment"}`
    : `Application Update: ${s} - ${companyName || "Campus Recruitment"}`;

  const intro = isSelected
    ? `Congratulations! We are delighted to inform you that your application has been selected.`
    : isRejected
      ? `Thank you for your interest and effort during the recruitment process. After careful review, your application was not moved forward for this role.`
      : `Your placement application status has been updated.`;

  const text = `Hello ${studentName || "Student"},\n\n${intro}\n\nCompany: ${companyName || "Campus Recruitment"}\nRole: ${jobRole || "Not specified"}\nStatus: ${s}${note ? `\nNote: ${note}` : ""}\n\nPlease sign in to your dashboard for full details.`;
  const html = renderEmailLayout({
    preheader: `${companyName || "Campus Recruitment"} updated your application status to ${s}.`,
    eyebrow: isSelected ? "Selection Notification" : isRejected ? "Application Decision" : "Application Status Update",
    title: isSelected ? "Congratulations — You're Selected!" : `Status Updated: ${s}`,
    greeting: `Hello ${studentName || "Student"},`,
    badge: { text: s, ...getStatusBadgeStyle(s) },
    bodyHtml:
      `<p style="margin:0 0 12px;font-size:14px;line-height:1.6;color:#334168">${escapeHtml(intro)}</p>` +
      (note ? `<div style="margin:12px 0;padding:12px 14px;background:#F8FAFF;border-left:3px solid #3154B8;border-radius:4px;font-size:13px;color:#334168"><strong>Note from Placement Team:</strong><br/>${escapeHtml(note).replace(/\r?\n/g, "<br/>")}</div>` : "") +
      (isRejected
        ? `<p style="margin:12px 0 0;font-size:13px;color:#66739A">Keep preparing and applying to upcoming drives — every round builds valuable interview experience.</p>`
        : ""),
    detailsRows: [
      { label: "Company", value: companyName || "Campus Recruitment" },
      { label: "Role", value: jobRole || "Not specified" },
      { label: "Current Status", value: s },
    ],
    ctaLabel: "View My Applications",
    ctaUrl: portalLink("/student/applications"),
  });
  return { subject, text, html };
}

function interviewScheduledTemplate({
  studentName = "",
  companyName = "",
  jobRole = "",
  round = "Interview",
  title = "",
  date = "",
  time = "",
  venue = "",
  meetLink = "",
  isUpdate = false,
}) {
  const safeMeet = safeUrl(meetLink);
  const subject = `${isUpdate ? "Interview Updated" : "Interview Scheduled"}: ${round} - ${companyName || "Campus Recruitment"}`;
  const formattedDate = formatDate(date);
  const text = `Hello ${studentName || "Student"},\n\nYour ${round}${title ? ` (${title})` : ""} for ${jobRole || "the role"} at ${companyName || "the company"} has been ${isUpdate ? "updated" : "scheduled"}.\n${formattedDate ? `Date: ${formattedDate}\n` : ""}${time ? `Time: ${time}\n` : ""}${venue ? `Venue: ${venue}\n` : ""}${safeMeet ? `Meeting Link: ${safeMeet}\n` : ""}\nPlease join 10 minutes early and keep your resume ready.`;
  const html = renderEmailLayout({
    preheader: `${round} ${isUpdate ? "updated" : "scheduled"} for ${companyName || "your application"}.`,
    eyebrow: "Interview Schedule",
    title: isUpdate ? "Interview Details Updated" : "You Have an Interview Scheduled",
    greeting: `Hello ${studentName || "Student"},`,
    badge: { text: round || "Interview", ...getStatusBadgeStyle("Shortlisted") },
    bodyHtml: `<p style="margin:0 0 12px;font-size:14px;line-height:1.6;color:#334168">Your interview details are confirmed below. Please join <strong>10 minutes early</strong> and keep an updated copy of your resume ready.</p>`,
    detailsRows: [
      { label: "Company", value: companyName || "Campus Recruitment" },
      { label: "Role", value: jobRole || "Not specified" },
      { label: "Round", value: title || round || "Interview" },
      ...(formattedDate ? [{ label: "Date", value: formattedDate }] : []),
      ...(time ? [{ label: "Time", value: time }] : []),
      ...(venue ? [{ label: "Venue / Mode", value: venue }] : []),
    ],
    ctaLabel: safeMeet ? "Join Interview Link" : "Open Interview Suite",
    ctaUrl: safeMeet || portalLink("/interviews"),
  });
  return { subject, text, html };
}

function placementDriveTemplate({
  studentName = "",
  companyName = "",
  jobRole = "",
  location = "",
  jobType = "",
  salaryPackage = "",
  applicationDeadline = "",
  driveDate = "",
  minCGPA = 0,
}) {
  const subject = `New Placement Drive: ${companyName} - ${jobRole}`;
  const text = `Hello ${studentName || "Student"},\n\nA new placement drive is open!\nCompany: ${companyName}\nRole: ${jobRole}\n${salaryPackage ? `Package: ${salaryPackage}\n` : ""}${location ? `Location: ${location}\n` : ""}${applicationDeadline ? `Deadline: ${formatDate(applicationDeadline)}\n` : ""}\nSign in to check your eligibility and apply.`;
  const html = renderEmailLayout({
    preheader: `${companyName} is hiring for ${jobRole}.`,
    eyebrow: "New Placement Drive",
    title: `${companyName} — ${jobRole}`,
    greeting: `Hello ${studentName || "Student"},`,
    badge: { text: jobType || "Open Drive", ...getStatusBadgeStyle("Shortlisted") },
    bodyHtml: `<p style="margin:0 0 12px;font-size:14px;line-height:1.6;color:#334168">A new campus placement opportunity has been published. Review the eligibility criteria and submit your application before the deadline.</p>`,
    detailsRows: [
      { label: "Company", value: companyName },
      { label: "Role", value: jobRole },
      ...(salaryPackage ? [{ label: "Package / CTC", value: salaryPackage }] : []),
      ...(location ? [{ label: "Location", value: location }] : []),
      ...(Number(minCGPA) > 0 ? [{ label: "Minimum CGPA", value: String(minCGPA) }] : []),
      ...(driveDate ? [{ label: "Drive Date", value: formatDate(driveDate) }] : []),
      ...(applicationDeadline ? [{ label: "Apply By", value: formatDate(applicationDeadline) }] : []),
    ],
    ctaLabel: "View Drive & Apply",
    ctaUrl: portalLink("/student/drives"),
  });
  return { subject, text, html };
}

function assessmentInviteTemplate({
  studentName = "",
  companyName = "",
  title = "",
  targetSkill = "",
  durationMinutes = 0,
  deadline = "",
  kind = "skillproof",
}) {
  const path = kind === "coding" ? "/student/coding-lab" : "/student/skillproof";
  const label = kind === "coding" ? "Coding Assessment" : "SkillProof Assessment";
  const subject = `Assessment Invitation: ${title} (${companyName || label})`;
  const text = `Hello ${studentName || "Student"},\n\nYou have been invited to complete the ${label}: "${title}"${companyName ? ` from ${companyName}` : ""}.\n${targetSkill ? `Skill: ${targetSkill}\n` : ""}${durationMinutes ? `Duration: ${durationMinutes} minutes\n` : ""}${deadline ? `Deadline: ${formatDate(deadline)}\n` : ""}\nSign in to start the assessment.`;
  const html = renderEmailLayout({
    preheader: `You are invited to complete ${title}.`,
    eyebrow: label,
    title: "Assessment Invitation",
    greeting: `Hello ${studentName || "Student"},`,
    badge: { text: "Invitation", ...getStatusBadgeStyle("Written Test") },
    bodyHtml: `<p style="margin:0 0 12px;font-size:14px;line-height:1.6;color:#334168">You have been invited to complete an online assessment on the Placement Management System. Make sure you have a stable internet connection before starting.</p>`,
    detailsRows: [
      { label: "Assessment", value: title },
      ...(companyName ? [{ label: "Organization", value: companyName }] : []),
      ...(targetSkill ? [{ label: "Skill / Topic", value: targetSkill }] : []),
      ...(durationMinutes ? [{ label: "Duration", value: `${durationMinutes} minutes` }] : []),
      ...(deadline ? [{ label: "Complete By", value: formatDate(deadline) }] : []),
    ],
    ctaLabel: "Start Assessment",
    ctaUrl: portalLink(path),
  });
  return { subject, text, html };
}

function announcementTemplate({ recipientName = "", title = "", message = "", category = "general", authorName = "Placement Cell" }) {
  const subject = `Announcement: ${title}`;
  const text = `Hello ${recipientName || "Member"},\n\n${title}\n\n${message}\n\nPosted by: ${authorName}\nPlacement Management System`;
  const html = renderEmailLayout({
    preheader: title,
    eyebrow: `Campus Announcement · ${String(category || "general").toUpperCase()}`,
    title,
    greeting: `Hello ${recipientName || "Member"},`,
    bodyHtml: formatParagraphsHtml(message),
    detailsRows: [{ label: "Posted By", value: authorName }],
    ctaLabel: "Open Portal",
    ctaUrl: portalLink("/"),
  });
  return { subject, text, html };
}

function staffMessageTemplate({ recipientName = "", senderName = "", senderRole = "admin", subject = "", body = "" }) {
  const roleTitle = senderRole === "recruiter" ? "Recruitment Team" : "Placement Cell";
  const text = `${body}\n\nRegards,\n${senderName || roleTitle}\nPlacement Management System`;
  const html = renderEmailLayout({
    preheader: subject,
    eyebrow: `Message from ${roleTitle}`,
    title: subject,
    greeting: `Hello ${recipientName || "Student"},`,
    bodyHtml: formatParagraphsHtml(body) + `<p style="margin:18px 0 0;font-size:13px;color:#46527F">Regards,<br/><strong>${escapeHtml(senderName || roleTitle)}</strong><br/>Placement Management System</p>`,
    ctaLabel: "Open Dashboard",
    ctaUrl: portalLink("/"),
  });
  return { subject, text, html };
}

function enquiryReplyTemplate({ recipientName = "", senderName = "Placement Cell", subject = "", body = "" }) {
  const text = `${body}\n\nRegards,\n${senderName}\nPlacement Management System`;
  const html = renderEmailLayout({
    preheader: subject,
    eyebrow: "Enquiry Response",
    title: subject,
    greeting: `Hello ${recipientName || "User"},`,
    bodyHtml: formatParagraphsHtml(body) + `<p style="margin:18px 0 0;font-size:13px;color:#46527F">Regards,<br/><strong>${escapeHtml(senderName)}</strong><br/>Placement Management System</p>`,
  });
  return { subject, text, html };
}

function reminderTemplate({ recipientName = "", title = "", description = "", dueAt = "", creatorName = "Placement Cell" }) {
  const subject = `Reminder: ${title}`;
  const dueText = dueAt ? new Date(dueAt).toLocaleString() : "";
  const text = `Hello ${recipientName || "Student"},\n\nReminder from ${creatorName}: ${title}\n${description ? `${description}\n` : ""}${dueText ? `Due: ${dueText}\n` : ""}\nPlacement Management System`;
  const html = renderEmailLayout({
    preheader: `Reminder: ${title}`,
    eyebrow: "Scheduled Reminder",
    title,
    greeting: `Hello ${recipientName || "Student"},`,
    badge: { text: "Reminder", ...getStatusBadgeStyle("Review") },
    bodyHtml: description ? formatParagraphsHtml(description) : `<p style="margin:0;font-size:14px;color:#334168">You have an upcoming placement reminder.</p>`,
    detailsRows: [
      { label: "From", value: creatorName },
      ...(dueText ? [{ label: "Due", value: dueText }] : []),
    ],
    ctaLabel: "View Reminders",
    ctaUrl: portalLink("/student"),
  });
  return { subject, text, html };
}

function weeklyReportTemplate({ recipientName = "", tasksDone = 0, totalTasks = 0, aptitudeCount = 0, interviewCount = 0, pendingTitles = [] }) {
  const subject = "Your Weekly Placement Preparation Report";
  const pendingText = pendingTitles.length ? pendingTitles.join(", ") : "None — great job!";
  const text = `Hello ${recipientName || "Student"},\n\nYour weekly preparation summary:\nTasks completed: ${tasksDone}/${totalTasks}\nAptitude attempts this week: ${aptitudeCount}\nMock interviews this week: ${interviewCount}\nPending tasks: ${pendingText}\n\nKeep preparing steadily.\nPlacement Management System`;
  const html = renderEmailLayout({
    preheader: `Tasks completed: ${tasksDone}/${totalTasks} this week.`,
    eyebrow: "Weekly Progress Summary",
    title: "Your Placement Prep Report",
    greeting: `Hello ${recipientName || "Student"},`,
    bodyHtml: `<p style="margin:0 0 12px;font-size:14px;line-height:1.6;color:#334168">Here is your placement preparation activity for the past 7 days:</p>`,
    detailsRows: [
      { label: "Career Tasks Completed", value: `${tasksDone} / ${totalTasks}` },
      { label: "Aptitude Attempts", value: String(aptitudeCount) },
      { label: "Mock Interviews", value: String(interviewCount) },
      { label: "Pending Tasks", value: pendingText },
    ],
    ctaLabel: "Continue Preparation",
    ctaUrl: portalLink("/student"),
  });
  return { subject, text, html };
}

function testEmailTemplate({ recipientEmail = "", mode = "development", provider = "resend", mailFrom = "", checkedAt = new Date().toISOString() }) {
  const subject = "Placement Management System - Resend Email Verification";
  const text = `This is a real test email sent via ${provider} in ${mode} mode from ${mailFrom} to ${recipientEmail} at ${checkedAt}.`;
  const html = renderEmailLayout({
    preheader: "Live email integration verification succeeded.",
    eyebrow: "Integration Verification",
    title: "Email Delivery Test Successful",
    greeting: "Hello,",
    badge: { text: `Verified · ${provider.toUpperCase()}`, ...getStatusBadgeStyle("Selected") },
    bodyHtml: `<p style="margin:0 0 12px;font-size:14px;line-height:1.6;color:#334168">Your Placement Management System email integration delivered this message successfully through the live <strong>${escapeHtml(provider)}</strong> API.</p>`,
    detailsRows: [
      { label: "Provider", value: provider },
      { label: "Mode", value: mode },
      { label: "Sender (MAIL_FROM)", value: mailFrom },
      { label: "Recipient", value: recipientEmail },
      { label: "Sent At", value: checkedAt },
    ],
  });
  return { subject, text, html };
}

module.exports = {
  escapeHtml,
  safeUrl,
  getPortalBaseUrl,
  renderEmailLayout,
  loginOtpTemplate,
  passwordResetOtpTemplate,
  emailVerificationOtpTemplate,
  recruiterInvitationTemplate,
  passwordChangedTemplate,
  registrationWelcomeTemplate,
  applicationSubmittedTemplate,
  applicationStatusTemplate,
  interviewScheduledTemplate,
  placementDriveTemplate,
  assessmentInviteTemplate,
  announcementTemplate,
  staffMessageTemplate,
  enquiryReplyTemplate,
  reminderTemplate,
  weeklyReportTemplate,
  testEmailTemplate,
};
