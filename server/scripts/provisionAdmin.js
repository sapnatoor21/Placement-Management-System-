const bcrypt = require("bcryptjs");
const User = require("../models/User");

const DESIGNATED_ADMIN_ALIAS = "sapnaonline+21@gmail.com";

async function provisionAdminAtEmail({ email, password, name }) {
  const existing = await User.findOne({ email }).select("+password");

  if (existing) {
    if (existing.role !== "admin") {
      return { provisioned: false, reason: "email_role_conflict", existingRole: existing.role, email };
    }

    let changed = false;
    const passwordMatches = existing.password
      ? await bcrypt.compare(password, existing.password)
      : false;
    if (!passwordMatches) {
      existing.password = await bcrypt.hash(password, 12);
      changed = true;
    }
    if (!existing.isActive) {
      existing.isActive = true;
      changed = true;
    }
    if (!existing.isEmailVerified) {
      existing.isEmailVerified = true;
      changed = true;
    }
    if (existing.accountStatus !== "Active") {
      existing.accountStatus = "Active";
      changed = true;
    }
    if (existing.verificationStatus !== "Verified") {
      existing.verificationStatus = "Verified";
      changed = true;
    }
    if (existing.requiresPasswordSetup) {
      existing.requiresPasswordSetup = false;
      changed = true;
    }
    if (changed) {
      await existing.save();
      console.log(`Primary Admin account synchronized from environment secrets (${existing.email}).`);
    } else {
      console.log(`Primary Admin account verified (${existing.email}).`);
    }
    return { provisioned: true, created: false, email: existing.email };
  }

  const hashedPassword = await bcrypt.hash(password, 12);
  const admin = await User.create({
    name,
    email,
    password: hashedPassword,
    role: "admin",
    phone: "",
    isActive: true,
    isEmailVerified: true,
    isCompanyVerified: true,
    verificationStatus: "Verified",
    accountStatus: "Active",
    requiresPasswordSetup: false,
    college: "Kanya Maha Vidyalaya, Jalandhar",
    institutionName: "Kanya Maha Vidyalaya, Jalandhar",
    designation: "Training & Placement Officer",
  });

  console.log(`Primary Admin account provisioned from environment secrets (${admin.email}).`);
  return { provisioned: true, created: true, email: admin.email };
}

async function provisionAdminFromEnv() {
  const email = String(process.env.ADMIN_EMAIL || "").trim().toLowerCase();
  const password = String(process.env.ADMIN_PASSWORD || "");
  const name = String(process.env.ADMIN_NAME || "Placement Cell Admin").trim();

  const baseDiag = {
    envAdminEmailSet: Boolean(email),
    envAdminEmailIsStudentEmail: email === "sapnaonline21@gmail.com",
    envAdminPasswordSet: Boolean(password),
    envAdminPasswordValid: password.length >= 6,
  };

  if (!email || !password) {
    global.__adminProvisionStatus = { ...baseDiag, provisioned: false, reason: "missing_env" };
    console.warn(
      "Admin env provisioning skipped: set ADMIN_EMAIL and ADMIN_PASSWORD in Settings > Secrets to provision/sync the primary Admin account."
    );
    return global.__adminProvisionStatus;
  }

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
    global.__adminProvisionStatus = { ...baseDiag, provisioned: false, reason: "invalid_email" };
    console.warn("Admin env provisioning skipped: ADMIN_EMAIL is not a valid email address.");
    return global.__adminProvisionStatus;
  }

  if (password.length < 6) {
    global.__adminProvisionStatus = { ...baseDiag, provisioned: false, reason: "weak_password" };
    console.warn("Admin env provisioning skipped: ADMIN_PASSWORD must be at least 6 characters.");
    return global.__adminProvisionStatus;
  }

  const result = await provisionAdminAtEmail({ email, password, name });
  if (!result.provisioned && result.reason === "email_role_conflict") {
    console.warn(
      `Admin env provisioning skipped: existing ${result.existingRole} account (${email}) preserved unchanged. Use a separate ADMIN_EMAIL (such as a Gmail plus-alias).`
    );
  }
  global.__adminProvisionStatus = { ...baseDiag, ...result };
  return global.__adminProvisionStatus;
}

module.exports = { provisionAdminFromEnv };
