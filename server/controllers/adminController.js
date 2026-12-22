const crypto = require("crypto");
const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");
const User = require("../models/User");
const StudentProfile = require("../models/StudentProfile");
const PlacementDrive = require("../models/PlacementDrive");
const Application = require("../models/Application");
const Notification = require("../models/Notification");
const {
  sendApplicationStatusEmail,
  sendPlacementDriveEmail,
  sendRecruiterInvitationEmail,
} = require("../utils/emailService");
const {
  generateSecureOtp,
  hashOtp,
  checkResendCooldown,
  isValidEmail,
} = require("../utils/otpHelper");

const INVITE_OTP_EXPIRY_MS = 15 * 60 * 1000;

const getAdminDashboard = async (req, res) => {
  try {
    const [students, recruiters, drives, applications, shortlisted, selected, openDrives] = await Promise.all([
      User.countDocuments({ role: "student" }),
      User.countDocuments({ role: "recruiter" }),
      PlacementDrive.countDocuments({}),
      Application.countDocuments({}),
      Application.countDocuments({ status: "Shortlisted" }),
      Application.countDocuments({ status: "Selected" }),
      PlacementDrive.countDocuments({ status: "Open", isActive: true }),
    ]);

    const recentApplications = await Application.find({})
      .sort({ createdAt: -1 })
      .limit(8)
      .populate("studentId", "name email")
      .populate("driveId", "companyName jobRole");

    const recentStudents = await User.find({ role: "student" })
      .select("name email phone isActive isEmailVerified createdAt")
      .sort({ createdAt: -1 })
      .limit(5);

    const [verifiedRecruiters, pendingDrives, activeDrives, upcomingInterviews] = await Promise.all([
      User.countDocuments({ role: "recruiter", $or: [{ isCompanyVerified: true }, { verificationStatus: "Verified" }] }),
      PlacementDrive.countDocuments({ approvalStatus: "Pending" }),
      PlacementDrive.countDocuments({ status: "Open", approvalStatus: { $ne: "Rejected" }, isActive: true }),
      Application.countDocuments({ "nextRound.date": { $gte: new Date() } }),
    ]);

    return res.json({
      success: true,
      statistics: {
        students,
        recruiters,
        verifiedRecruiters,
        drives,
        activeDrives,
        pendingDrives,
        applications,
        shortlisted,
        selected,
        openDrives,
        upcomingInterviews,
      },
      recentApplications,
      recentStudents,
    });
  } catch (error) {
    console.error("ADMIN DASHBOARD ERROR:", error);
    return res.status(500).json({ success: false, message: "Unable to load admin dashboard." });
  }
};

const getStudents = async (req, res) => {
  try {
    const search = String(req.query.search || "").trim();
    const filter = { role: "student" };
    if (search) {
      const safeSearch = search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      filter.$or = [
        { name: { $regex: safeSearch, $options: "i" } },
        { email: { $regex: safeSearch, $options: "i" } },
      ];
    }

    const students = await User.find(filter)
      .select("name email phone role isActive isEmailVerified createdAt companyName industry website location contactPerson designation aboutCompany")
      .sort({ createdAt: -1 });

    const ids = students.map((student) => student._id);
    const profiles = await StudentProfile.find({ user: { $in: ids } })
      .select("user enrollmentNumber collegeName course semester department currentCGPA graduationYear technicalSkills placementStatus isPlacementEligible isAcademicVerified profileCompletion isDemoData")
      .lean();

    const profileMap = new Map(profiles.map((profile) => [String(profile.user), profile]));

    return res.json({
      success: true,
      students: students.map((student) => ({
        ...student.toObject(),
        profile: profileMap.get(String(student._id)) || null,
      })),
    });
  } catch (error) {
    console.error("ADMIN STUDENTS ERROR:", error);
    return res.status(500).json({ success: false, message: "Unable to load students." });
  }
};

const RECRUITER_PUBLIC_FIELDS =
  "name email phone role isActive isEmailVerified createdAt updatedAt companyName companyLogo industry website location address city state companySize linkedinProfile contactPerson designation aboutCompany isCompanyVerified verificationStatus accountStatus requiresPasswordSetup invitationStatus invitedAt invitationSentAt onboardingCompletedAt lastLoginAt isDemoData";

const getRecruiters = async (req, res) => {
  try {
    const recruiters = await User.find({ role: "recruiter" })
      .select(RECRUITER_PUBLIC_FIELDS)
      .sort({ createdAt: -1 });

    return res.json({ success: true, recruiters });
  } catch (error) {
    console.error("ADMIN RECRUITERS ERROR:", error);
    return res.status(500).json({ success: false, message: "Unable to load recruiters." });
  }
};

const createRecruiter = async (req, res) => {
  try {
    const {
      name,
      email,
      phone = "",
      companyName = "",
      industry = "",
      location = "",
      address = "",
      city = "",
      state = "",
      companySize = "",
      linkedinProfile = "",
      contactPerson = "",
      designation = "",
      website = "",
      aboutCompany = "",
      approveOnCreate = true,
    } = req.body || {};

    if (!String(name || "").trim() || !String(companyName || "").trim() || !String(designation || "").trim() || !String(email || "").trim() || !String(phone || "").trim()) {
      return res.status(400).json({
        success: false,
        message: "Recruiter name, company name, designation, official email, and mobile number are required.",
      });
    }

    const normalizedEmail = String(email).toLowerCase().trim();
    if (!isValidEmail(normalizedEmail)) {
      return res.status(400).json({ success: false, message: "Enter a valid official email address." });
    }

    const exists = await User.findOne({ email: normalizedEmail });
    if (exists) {
      return res.status(409).json({ success: false, message: "An account with this email already exists." });
    }

    const otp = generateSecureOtp();
    const randomUnusablePassword = crypto.randomBytes(32).toString("hex");
    const preApproved = approveOnCreate !== false;

    const recruiter = await User.create({
      name: String(name).trim(),
      email: normalizedEmail,
      phone: String(phone).trim(),
      password: await bcrypt.hash(randomUnusablePassword, 12),
      role: "recruiter",
      isActive: false,
      isEmailVerified: false,
      requiresPasswordSetup: true,
      isCompanyVerified: preApproved,
      verificationStatus: preApproved ? "Verified" : "Pending",
      accountStatus: "Pending Verification",
      invitedBy: req.user._id,
      invitedAt: new Date(),
      invitationStatus: "none",
      emailVerificationOTP: hashOtp(normalizedEmail, otp, "verify"),
      emailVerificationOTPExpires: new Date(Date.now() + INVITE_OTP_EXPIRY_MS),
      emailVerificationOTPAttempts: 0,
      emailVerificationOTPLastSentAt: new Date(),
      companyName: String(companyName).trim(),
      industry: String(industry).trim(),
      location: String(location).trim(),
      address: String(address).trim(),
      city: String(city).trim(),
      state: String(state).trim(),
      companySize: String(companySize).trim(),
      linkedinProfile: String(linkedinProfile).trim(),
      contactPerson: String(contactPerson || name).trim(),
      designation: String(designation).trim(),
      website: String(website).trim(),
      aboutCompany: String(aboutCompany).trim(),
    });

    let emailSent = false;
    let emailError = "";
    let isDomainRestriction = false;
    try {
      await sendRecruiterInvitationEmail({
        to: normalizedEmail,
        name: recruiter.name,
        companyName: recruiter.companyName,
        designation: recruiter.designation,
        otp,
        expiresMinutes: INVITE_OTP_EXPIRY_MS / 60000,
        recipientId: recruiter._id,
        senderId: req.user._id,
        senderName: req.user.name || "Placement Cell Admin",
      });
      emailSent = true;
      recruiter.invitationStatus = "sent";
      recruiter.invitationSentAt = new Date();
      await recruiter.save();
    } catch (mailError) {
      emailError = mailError.message || "Unable to send invitation email.";
      isDomainRestriction = Boolean(mailError.isDomainRestriction);
      recruiter.invitationStatus = "failed";
      recruiter.emailVerificationOTPLastSentAt = null;
      await recruiter.save();
    }

    const safeRecruiter = await User.findById(recruiter._id).select(RECRUITER_PUBLIC_FIELDS).lean();
    return res.status(201).json({
      success: true,
      emailSent,
      isDomainRestriction,
      emailError: emailError || undefined,
      message: emailSent
        ? "Recruiter account created and invitation email with verification OTP sent."
        : `Recruiter account saved in MongoDB, but the invitation email could not be sent: ${emailError}`,
      recruiter: { ...safeRecruiter, id: String(recruiter._id) },
    });
  } catch (error) {
    console.error("CREATE RECRUITER ERROR:", error.message);
    return res.status(500).json({
      success: false,
      message: error.code === 11000 ? "An account with this email already exists." : "Unable to create recruiter.",
    });
  }
};

const resendRecruiterInvite = async (req, res) => {
  try {
    const { userId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(userId)) {
      return res.status(400).json({ success: false, message: "Invalid recruiter ID." });
    }
    const recruiter = await User.findOne({ _id: userId, role: "recruiter" }).select(
      "+emailVerificationOTPLastSentAt"
    );
    if (!recruiter) {
      return res.status(404).json({ success: false, message: "Recruiter account not found." });
    }
    if (["Rejected", "Blocked"].includes(recruiter.accountStatus) || recruiter.verificationStatus === "Rejected") {
      return res.status(400).json({
        success: false,
        message: "Cannot send invitation to a rejected or blocked recruiter account.",
      });
    }
    if (!recruiter.requiresPasswordSetup && recruiter.isEmailVerified) {
      return res.status(400).json({
        success: false,
        message: "This recruiter has already completed email verification and password setup.",
      });
    }

    const cooldown = checkResendCooldown(recruiter.emailVerificationOTPLastSentAt);
    if (!cooldown.allowed) {
      return res.status(429).json({
        success: false,
        retryAfterSeconds: cooldown.retryAfterSeconds,
        message: `Please wait ${cooldown.retryAfterSeconds}s before resending the invitation.`,
      });
    }

    const otp = generateSecureOtp();
    recruiter.emailVerificationOTP = hashOtp(recruiter.email, otp, "verify");
    recruiter.emailVerificationOTPExpires = new Date(Date.now() + INVITE_OTP_EXPIRY_MS);
    recruiter.emailVerificationOTPAttempts = 0;
    recruiter.emailVerificationOTPLastSentAt = new Date();
    await recruiter.save();

    try {
      await sendRecruiterInvitationEmail({
        to: recruiter.email,
        name: recruiter.name,
        companyName: recruiter.companyName,
        designation: recruiter.designation,
        otp,
        expiresMinutes: INVITE_OTP_EXPIRY_MS / 60000,
        recipientId: recruiter._id,
        senderId: req.user._id,
        senderName: req.user.name || "Placement Cell Admin",
      });
      recruiter.invitationStatus = "sent";
      recruiter.invitationSentAt = new Date();
      await recruiter.save();
      return res.json({
        success: true,
        emailSent: true,
        message: `Invitation email with fresh verification OTP sent to ${recruiter.email}.`,
      });
    } catch (mailError) {
      recruiter.invitationStatus = "failed";
      recruiter.emailVerificationOTPLastSentAt = null;
      await recruiter.save();
      return res.status(mailError.statusCode || mailError.status || 502).json({
        success: false,
        emailSent: false,
        isDomainRestriction: Boolean(mailError.isDomainRestriction),
        message: mailError.message || "Unable to send invitation email.",
      });
    }
  } catch (error) {
    console.error("RESEND RECRUITER INVITE ERROR:", error.message);
    return res.status(500).json({ success: false, message: "Unable to resend recruiter invitation." });
  }
};

const updateUserStatus = async (req, res) => {
  try {
    const { userId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(userId)) {
      return res.status(400).json({ success: false, message: "Invalid user ID." });
    }

    const user = await User.findById(userId);
    if (!user) return res.status(404).json({ success: false, message: "User not found." });
    if (String(user._id) === String(req.user._id)) {
      return res.status(400).json({ success: false, message: "You cannot deactivate your own admin account." });
    }

    user.isActive = !user.isActive;
    if (user.isActive) {
      if (user.role === "recruiter" && user.requiresPasswordSetup) {
        user.accountStatus = "Pending Verification";
        user.isActive = false;
        await user.save();
        return res.status(400).json({
          success: false,
          message: "Recruiter must complete first-time OTP verification and password setup before activation.",
        });
      }
      user.accountStatus = "Active";
      if (user.role === "recruiter" && user.verificationStatus !== "Verified") {
        user.verificationStatus = "Verified";
        user.isCompanyVerified = true;
      }
    } else {
      user.accountStatus = "Inactive";
    }
    await user.save();

    return res.json({
      success: true,
      message: `User ${user.isActive ? "activated" : "deactivated"} successfully.`,
      user: {
        id: user._id,
        isActive: user.isActive,
        accountStatus: user.accountStatus,
        verificationStatus: user.verificationStatus,
      },
    });
  } catch (error) {
    console.error("UPDATE USER STATUS ERROR:", error);
    return res.status(500).json({ success: false, message: "Unable to update user status." });
  }
};

const getDrives = async (req, res) => {
  try {
    const drives = await PlacementDrive.find({})
      .sort({ createdAt: -1 }).lean();
    const normalizedDrives = drives.map((drive) => {
      const inferredType = /\bintern(ship)?\b/i.test(drive.jobRole || "") ? "Internship" : "";
      const type = drive.opportunityType === "All" ? "" : (drive.opportunityType || inferredType || drive.jobType || "Full-time");
      return { ...drive, jobType: type, opportunityType: drive.opportunityType || type };
    });
    return res.json({ success: true, drives: normalizedDrives });
  } catch (error) {
    console.error("ADMIN DRIVES ERROR:", error);
    return res.status(500).json({ success: false, message: "Unable to load placement drives." });
  }
};

const createDrive = async (req, res) => {
  try {
    const drive = await PlacementDrive.create({
      companyName: req.body.companyName,
      industry: req.body.industry || "",
      jobRole: req.body.jobRole,
      description: req.body.description || "",
      location: req.body.location || "Jalandhar",
      jobType: req.body.jobType === "All" ? "" : (req.body.jobType || "Full-time"),
      opportunityType: req.body.jobType === "All" ? "All" : (req.body.jobType || "Full-time"),
      package: req.body.package || "",
      eligibleCourses: Array.isArray(req.body.eligibleCourses) ? req.body.eligibleCourses : [],
      eligibleDepartments: Array.isArray(req.body.eligibleDepartments)
        ? req.body.eligibleDepartments
        : String(req.body.eligibleDepartments || "").split(",").map((item) => item.trim()).filter(Boolean),
      graduationYear: req.body.graduationYear ? Number(req.body.graduationYear) : null,
      academicYear: String(req.body.academicYear || "").trim(),
      minCGPA: Number(req.body.minCGPA || 0),
      maxBacklogs: Number(req.body.maxBacklogs ?? 0),
      eligibility: req.body.eligibility || "",
      skills: Array.isArray(req.body.skills)
        ? req.body.skills
        : String(req.body.skills || "").split(",").map((item) => item.trim()).filter(Boolean),
      applicationDeadline: req.body.applicationDeadline || null,
      driveDate: req.body.driveDate || null,
      status: req.body.status || "Open",
      isActive: true,
      createdBy: req.user._id,
    });
    if (String(drive.status || "Open") === "Open") {
      User.find({ role: "student", isActive: { $ne: false } })
        .select("_id name email")
        .limit(250)
        .lean()
        .then((students) =>
          sendPlacementDriveEmail({
            recipients: students,
            drive,
            senderId: req.user._id,
            senderRole: "admin",
            senderName: req.user.name || "Placement Cell",
          })
        )
        .catch((err) => console.warn("DRIVE BROADCAST EMAIL SKIPPED:", err.message));
    }
    return res.status(201).json({ success: true, message: "Placement drive created successfully.", drive });
  } catch (error) {
    console.error("CREATE DRIVE ERROR:", error);
    return res.status(500).json({ success: false, message: error.message || "Unable to create drive." });
  }
};

const ADMIN_DRIVE_UPDATE_FIELDS = [
  "companyName",
  "industry",
  "jobRole",
  "description",
  "location",
  "jobType",
  "opportunityType",
  "package",
  "ctc",
  "stipend",
  "workMode",
  "vacancies",
  "qualification",
  "eligibility",
  "eligibleCourses",
  "eligibleDepartments",
  "eligibleSemesters",
  "graduationYear",
  "academicYear",
  "minCGPA",
  "maxBacklogs",
  "skills",
  "selectionProcess",
  "requiredDocuments",
  "applicationDeadline",
  "driveDate",
  "status",
  "isActive",
];

const updateDrive = async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.driveId)) {
      return res.status(400).json({ success: false, message: "Invalid placement drive ID." });
    }
    const safePatch = Object.fromEntries(
      Object.entries(req.body || {}).filter(([key]) => ADMIN_DRIVE_UPDATE_FIELDS.includes(key))
    );
    const drive = await PlacementDrive.findByIdAndUpdate(
      req.params.driveId,
      { $set: safePatch },
      { new: true, runValidators: true }
    );
    if (!drive) return res.status(404).json({ success: false, message: "Placement drive not found." });
    return res.json({ success: true, message: "Placement drive updated.", drive });
  } catch (error) {
    console.error("UPDATE DRIVE ERROR:", error);
    return res.status(500).json({ success: false, message: error.message || "Unable to update drive." });
  }
};

const deleteDrive = async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.driveId)) {
      return res.status(400).json({ success: false, message: "Invalid placement drive ID." });
    }
    const drive = await PlacementDrive.findByIdAndDelete(req.params.driveId);
    if (!drive) return res.status(404).json({ success: false, message: "Placement drive not found." });
    await Application.deleteMany({ driveId: drive._id });
    return res.json({ success: true, message: "Placement drive deleted successfully." });
  } catch (error) {
    console.error("DELETE DRIVE ERROR:", error);
    return res.status(500).json({ success: false, message: "Unable to delete drive." });
  }
};

const getApplications = async (req, res) => {
  try {
    const applications = await Application.find({})
      .sort({ createdAt: -1 })
      .populate("studentId", "name email phone")
      .populate("driveId", "companyName jobRole location package")
      .lean();
    const ids = applications.map((item) => item.studentId?._id).filter(Boolean);
    const profiles = await StudentProfile.find({ user: { $in: ids } }).lean();
    const profileMap = new Map(profiles.map((profile) => [String(profile.user), profile]));
    return res.json({ success: true, applications: applications.map((item) => ({ ...item, id: String(item._id), student: item.studentId, drive: item.driveId, studentProfile: (() => { const profile = profileMap.get(String(item.studentId?._id)); return profile ? { ...profile, cgpa: profile.currentCGPA, skills: profile.technicalSkills || [] } : null; })() })) });
  } catch (error) {
    console.error("ADMIN APPLICATIONS ERROR:", error);
    return res.status(500).json({ success: false, message: "Unable to load applications." });
  }
};

const updateApplicationStatus = async (req, res) => {
  try {
    const allowed = Application.APPLICATION_STATUSES;
    const { status } = req.body;
    if (!allowed.includes(status)) {
      return res.status(400).json({ success: false, message: "Invalid application status." });
    }

    const previousApplication = await Application.findById(req.params.applicationId).select("status");
    if (!previousApplication) return res.status(404).json({ success: false, message: "Application not found." });
    const previousStatus = previousApplication.status;

    const application = await Application.findByIdAndUpdate(
      req.params.applicationId,
      { $set: { status, statusUpdatedBy: req.user._id, recruiterFeedback: String(req.body.note || "").slice(0, 2000) }, $push: { timeline: { status, date: new Date(), note: String(req.body.note || "").slice(0, 1000) } } },
      { new: true, runValidators: true }
    )
      .populate("studentId", "name email")
      .populate("driveId", "companyName jobRole");

    if (!application) return res.status(404).json({ success: false, message: "Application not found." });
    const studentId = application.studentId?._id || application.studentId;
    const statusNotification = await Notification.create({ userId: studentId, title: "Application status updated", message: `Your application status is now ${status}.`, type: "application", link: "/student/applications" });
    req.app.get("io")?.to(`user:${studentId}`).emit("notification:new", statusNotification);

    let emailNotification = "not_required";
    const NOTIFY_STATUSES = ["Under Review", "Shortlisted", "Written Test", "Technical Interview", "HR Interview", "Selected", "Rejected"];
    if (NOTIFY_STATUSES.includes(status) && previousStatus !== status && application.studentId?.email) {
      try {
        await sendApplicationStatusEmail({
          to: application.studentId.email,
          studentName: application.studentId.name || "Student",
          companyName: application.driveId?.companyName || "Campus Recruitment",
          jobRole: application.driveId?.jobRole || "the role",
          status,
          note: String(req.body.note || "").slice(0, 1000),
          recipientId: studentId,
          senderId: req.user._id,
          senderRole: "admin",
          senderName: req.user.name || "Placement Cell",
        });
        emailNotification = "sent";
      } catch (emailError) {
        emailNotification = "failed_to_send";
        console.error("ADMIN APPLICATION STATUS EMAIL ERROR:", emailError.message);
      }
    }
    return res.json({ success: true, message: "Application status updated.", emailNotification, application });
  } catch (error) {
    console.error("ADMIN APPLICATION STATUS ERROR:", error);
    return res.status(500).json({ success: false, message: "Unable to update application status." });
  }
};

const getStats = async (req, res) => {
  try {
    const byStatus = await Application.aggregate([
      { $group: { _id: "$status", count: { $sum: 1 } } },
      { $sort: { count: -1 } },
    ]);

    const companyWise = await Application.aggregate([
      { $lookup: { from: "placementdrives", localField: "driveId", foreignField: "_id", as: "drive" } },
      { $unwind: "$drive" },
      { $group: { _id: "$drive.companyName", applications: { $sum: 1 }, selected: { $sum: { $cond: [{ $eq: ["$status", "Selected"] }, 1, 0] } } } },
      { $sort: { applications: -1 } },
      { $limit: 10 },
    ]);

    const [totalStudents, totalRecruiters, totalDrives, openDrives, totalApplications, selectedCount] = await Promise.all([
      User.countDocuments({ role: "student" }),
      User.countDocuments({ role: "recruiter" }),
      PlacementDrive.countDocuments({}),
      PlacementDrive.countDocuments({ status: "Open", isActive: true }),
      Application.countDocuments({}),
      Application.countDocuments({ status: "Selected" }),
    ]);
    const topCompanies = companyWise.map((item) => ({ name: item._id || "Unspecified", count: item.applications }));
    const placementRate = totalStudents ? Math.round((selectedCount / totalStudents) * 100) : 0;
    return res.json({ success: true, totalStudents, totalRecruiters, totalDrives, openDrives, totalApplications, selectedCount, placementRate, byStatus, companyWise, topCompanies });
  } catch (error) {
    console.error("ADMIN STATS ERROR:", error);
    return res.status(500).json({ success: false, message: "Unable to load statistics." });
  }
};

const updateStudentByAdmin = async (req, res) => {
  try {
    const { userId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(userId)) return res.status(400).json({ success: false, message: "Invalid student ID." });
    const user = await User.findOne({ _id: userId, role: "student" });
    if (!user) return res.status(404).json({ success: false, message: "Student not found." });

    const { name, phone, course, semester, collegeName, department, enrollmentNumber, currentCGPA, backlogs, placementStatus, isPlacementEligible, isAcademicVerified } = req.body || {};
    if (name !== undefined) user.name = String(name).trim();
    if (phone !== undefined) user.phone = String(phone).trim();
    if (course !== undefined) user.course = String(course).trim();
    if (semester !== undefined) user.semester = String(semester).trim();
    if (collegeName !== undefined) user.college = String(collegeName).trim();
    await user.save();

    const profilePatch = {};
    if (name !== undefined) profilePatch.fullName = String(name).trim();
    if (phone !== undefined) profilePatch.phone = String(phone).trim();
    if (course !== undefined) profilePatch.course = String(course).trim();
    if (semester !== undefined) profilePatch.semester = String(semester).trim();
    if (collegeName !== undefined) profilePatch.collegeName = String(collegeName).trim();
    if (department !== undefined) profilePatch.department = String(department).trim();
    if (enrollmentNumber !== undefined) profilePatch.enrollmentNumber = String(enrollmentNumber).trim();
    if (currentCGPA !== undefined && currentCGPA !== "") profilePatch.currentCGPA = Number(currentCGPA);
    if (backlogs !== undefined && backlogs !== "") profilePatch.backlogs = Number(backlogs);
    if (placementStatus !== undefined) profilePatch.placementStatus = String(placementStatus).trim();
    if (typeof isPlacementEligible === "boolean") profilePatch.isPlacementEligible = isPlacementEligible;
    if (typeof isAcademicVerified === "boolean") {
      profilePatch.isAcademicVerified = isAcademicVerified;
      profilePatch.academicVerifiedAt = isAcademicVerified ? new Date() : null;
      profilePatch.academicVerifiedBy = isAcademicVerified ? req.user._id : null;
    }

    const profile = await StudentProfile.findOneAndUpdate(
      { user: user._id },
      { $set: profilePatch },
      { new: true, upsert: true, setDefaultsOnInsert: true }
    );
    return res.json({ success: true, message: "Student record updated.", user: { id: user._id, name: user.name, email: user.email, phone: user.phone, isActive: user.isActive }, profile });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message || "Unable to update student record." });
  }
};

const updateRecruiterByAdmin = async (req, res) => {
  try {
    const { userId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(userId)) return res.status(400).json({ success: false, message: "Invalid recruiter ID." });
    const user = await User.findOne({ _id: userId, role: "recruiter" });
    if (!user) return res.status(404).json({ success: false, message: "Recruiter not found." });

    const allowed = ["name", "phone", "companyName", "companyLogo", "industry", "website", "location", "address", "city", "state", "companySize", "linkedinProfile", "contactPerson", "designation", "aboutCompany"];
    for (const field of allowed) {
      if (req.body?.[field] !== undefined) user[field] = String(req.body[field]).trim();
    }

    if (req.body?.accountStatus && ["Pending Verification", "Pending Approval", "Active", "Inactive", "Rejected", "Blocked"].includes(req.body.accountStatus)) {
      const nextStatus = req.body.accountStatus;
      user.accountStatus = nextStatus;
      if (["Inactive", "Rejected", "Blocked", "Pending Verification", "Pending Approval"].includes(nextStatus)) {
        user.isActive = false;
      } else if (nextStatus === "Active" && !user.requiresPasswordSetup && user.isEmailVerified) {
        user.isActive = true;
      }
      if (nextStatus === "Rejected") {
        user.verificationStatus = "Rejected";
        user.isCompanyVerified = false;
      } else if (nextStatus === "Blocked") {
        user.isCompanyVerified = false;
      } else if (nextStatus === "Active") {
        user.verificationStatus = "Verified";
        user.isCompanyVerified = true;
      }
    }

    if (req.body?.verificationStatus && ["Pending", "Verified", "Rejected"].includes(req.body.verificationStatus)) {
      user.verificationStatus = req.body.verificationStatus;
      user.isCompanyVerified = req.body.verificationStatus === "Verified";
      if (req.body.verificationStatus === "Rejected") {
        user.accountStatus = "Rejected";
        user.isActive = false;
      } else if (req.body.verificationStatus === "Verified" && !req.body?.accountStatus) {
        if (!user.requiresPasswordSetup && user.isEmailVerified && user.accountStatus !== "Blocked" && user.accountStatus !== "Inactive") {
          user.accountStatus = "Active";
          user.isActive = true;
        }
      }
    } else if (typeof req.body?.isCompanyVerified === "boolean") {
      user.isCompanyVerified = req.body.isCompanyVerified;
      user.verificationStatus = req.body.isCompanyVerified ? "Verified" : "Pending";
    }

    await user.save();
    const safeRecruiter = await User.findById(user._id).select(RECRUITER_PUBLIC_FIELDS).lean();
    return res.json({ success: true, message: "Recruiter account updated.", recruiter: safeRecruiter });
  } catch (error) {
    return res.status(500).json({ success: false, message: "Unable to update recruiter." });
  }
};

const updateDriveApproval = async (req, res) => {
  try {
    const { approvalStatus, rejectionReason = "" } = req.body || {};
    if (!["Pending", "Approved", "Rejected"].includes(approvalStatus)) {
      return res.status(400).json({ success: false, message: "Invalid approval status." });
    }
    const drive = await PlacementDrive.findByIdAndUpdate(
      req.params.driveId,
      {
        $set: {
          approvalStatus,
          rejectionReason: approvalStatus === "Rejected" ? String(rejectionReason).trim() : "",
          ...(approvalStatus === "Rejected" ? { status: "Closed", isActive: false } : {}),
        },
      },
      { new: true }
    );
    if (!drive) return res.status(404).json({ success: false, message: "Placement drive not found." });
    return res.json({ success: true, message: `Job posting ${approvalStatus.toLowerCase()}.`, drive });
  } catch (error) {
    return res.status(500).json({ success: false, message: "Unable to update job approval." });
  }
};

const getAdminProfile = async (req, res) => {
  try {
    const user = await User.findById(req.user._id).select("-password").lean();
    if (!user) return res.status(404).json({ success: false, message: "Admin account not found." });
    return res.json({ success: true, profile: user });
  } catch (error) {
    return res.status(500).json({ success: false, message: "Unable to load admin profile." });
  }
};

const updateAdminProfile = async (req, res) => {
  try {
    const user = await User.findById(req.user._id);
    if (!user) return res.status(404).json({ success: false, message: "Admin account not found." });
    for (const field of ["name", "phone", "designation", "institutionName", "college", "profilePhoto"]) {
      if (req.body?.[field] !== undefined) user[field] = String(req.body[field]).trim();
    }
    if (req.body?.notificationSettings && typeof req.body.notificationSettings === "object") {
      user.notificationSettings = {
        emailAlerts: Boolean(req.body.notificationSettings.emailAlerts),
        applicationUpdates: Boolean(req.body.notificationSettings.applicationUpdates),
        interviewReminders: Boolean(req.body.notificationSettings.interviewReminders),
        announcements: Boolean(req.body.notificationSettings.announcements),
      };
    }
    await user.save();
    return res.json({ success: true, message: "Admin profile updated.", profile: await User.findById(user._id).select("-password").lean() });
  } catch (error) {
    return res.status(500).json({ success: false, message: "Unable to update admin profile." });
  }
};

const getPlacementRecords = async (_req, res) => {
  try {
    const selectedApps = await Application.find({ status: "Selected" })
      .populate("studentId", "name email phone course semester")
      .populate("driveId", "companyName jobRole package ctc location industry isDemoData")
      .sort({ updatedAt: -1 })
      .lean();
    const studentIds = selectedApps.map((a) => a.studentId?._id).filter(Boolean);
    const profiles = await StudentProfile.find({ user: { $in: studentIds } })
      .select("user course semester currentCGPA enrollmentNumber department")
      .lean();
    const profileMap = new Map(profiles.map((p) => [String(p.user), p]));
    const courseWise = {};
    const companyWise = {};
    const records = selectedApps.map((a) => {
      const prof = profileMap.get(String(a.studentId?._id)) || {};
      const course = prof.course || a.studentId?.course || "Unspecified";
      const company = a.driveId?.companyName || "Unspecified";
      courseWise[course] = (courseWise[course] || 0) + 1;
      companyWise[company] = (companyWise[company] || 0) + 1;
      return {
        id: String(a._id),
        studentName: a.studentId?.name || "Student",
        studentEmail: a.studentId?.email || "",
        enrollmentNumber: prof.enrollmentNumber || "",
        course,
        semester: prof.semester || a.studentId?.semester || "",
        cgpa: prof.currentCGPA ?? null,
        companyName: company,
        jobRole: a.driveId?.jobRole || "",
        package: a.driveId?.package || "",
        location: a.driveId?.location || "",
        selectedAt: a.updatedAt,
        isDemoData: Boolean(a.isDemoData || a.driveId?.isDemoData),
      };
    });
    return res.json({
      success: true,
      records,
      courseWise: Object.entries(courseWise).map(([course, count]) => ({ course, count })),
      companyWise: Object.entries(companyWise).map(([company, count]) => ({ company, count })),
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: "Unable to load placement records." });
  }
};

const deletePendingRecruiterInvite = async (req, res) => {
  try {
    const { userId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(userId)) {
      return res.status(400).json({ success: false, message: "Invalid recruiter ID." });
    }
    const recruiter = await User.findOne({ _id: userId, role: "recruiter" });
    if (!recruiter) {
      return res.status(404).json({ success: false, message: "Recruiter account not found." });
    }
    if (!recruiter.requiresPasswordSetup || recruiter.onboardingCompletedAt) {
      return res.status(409).json({
        success: false,
        message: "Only pending recruiter invitations that have never completed setup can be deleted. Deactivate active accounts instead.",
      });
    }
    await User.deleteOne({ _id: recruiter._id });
    return res.json({ success: true, message: "Pending recruiter invitation removed." });
  } catch (error) {
    console.error("DELETE PENDING RECRUITER INVITE ERROR:", error.message);
    return res.status(500).json({ success: false, message: "Unable to remove pending invitation." });
  }
};

module.exports = {
  getAdminDashboard,
  getStudents,
  updateStudentByAdmin,
  getRecruiters,
  createRecruiter,
  resendRecruiterInvite,
  deletePendingRecruiterInvite,
  updateRecruiterByAdmin,
  updateUserStatus,
  getDrives,
  createDrive,
  updateDrive,
  updateDriveApproval,
  deleteDrive,
  getApplications,
  updateApplicationStatus,
  getStats,
  getAdminProfile,
  updateAdminProfile,
  getPlacementRecords,
};
