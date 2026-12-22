const StudentProfile = require("../models/StudentProfile");
const User = require("../models/User");

// =====================================================
// HELPER: PROFILE COMPLETION
// =====================================================

const calculateProfileCompletion = (profile) => {
  const checks = [
    Boolean(String(profile.fullName || "").trim()),
    Boolean(String(profile.phone || "").trim()),
    Boolean(String(profile.collegeName || "").trim()),
    Boolean(String(profile.course || "").trim()),
    Boolean(String(profile.semester || "").trim()),
    profile.currentCGPA !== null && profile.currentCGPA !== undefined && String(profile.currentCGPA).trim() !== "",
    Array.isArray(profile.technicalSkills) && profile.technicalSkills.length > 0,
    Array.isArray(profile.educationRecords) && profile.educationRecords.length > 0,
    Array.isArray(profile.projects) && profile.projects.length > 0,
    Array.isArray(profile.certifications) && profile.certifications.length > 0,
    Boolean(String(profile.resumeUrl || "").trim()),
    Array.isArray(profile.preferredRoles) && profile.preferredRoles.length > 0,
  ];
  const completed = checks.filter(Boolean).length;
  const percentage = Math.round((completed / checks.length) * 100);
  return { percentage, isComplete: percentage === 100 };
};

// =====================================================
// GET STUDENT PROFILE
// =====================================================

const getStudentProfile = async (
  req,
  res
) => {
  try {
    const userId =
      req.user._id || req.user.userId || req.user.id;

    const profile =
      await StudentProfile.findOne({
        user: userId,
      }).populate(
        "user",
        "-password"
      );

    if (!profile) {
      return res.status(404).json({
        success: false,
        message:
          "Student profile not found.",
      });
    }

    return res.status(200).json({
      success: true,
      message:
        "Student profile fetched successfully.",
      profile,
    });
  } catch (error) {
    console.error(
      "Get Student Profile Error:",
      error
    );

    return res.status(500).json({
      success: false,
      message:
        "Server error while fetching profile.",
    });
  }
};

// =====================================================
// CREATE STUDENT PROFILE
// =====================================================

const createStudentProfile = async (
  req,
  res
) => {
  try {
    const userId =
      req.user.userId || req.user.id;

    const existingProfile =
      await StudentProfile.findOne({
        user: userId,
      });

    if (existingProfile) {
      return res.status(400).json({
        success: false,
        message:
          "Student profile already exists.",
      });
    }

    const user =
      await User.findById(userId);

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found.",
      });
    }

    const profile =
      await StudentProfile.create({
        user: userId,

        fullName:
          req.body.fullName ||
          user.name ||
          "",

        phone:
          req.body.phone ||
          user.phone ||
          "",

        address:
          req.body.address || "",

        city:
          req.body.city || "",

        state:
          req.body.state || "",

        collegeName:
          req.body.collegeName || "",

        course:
          req.body.course || "",

        semester:
          req.body.semester || "",

        gender:
          req.body.gender || "",

        specialization:
          req.body.specialization || "",

        graduationYear:
          req.body.graduationYear ||
          null,

        tenthPercentage:
          req.body.tenthPercentage ||
          null,

        twelfthPercentage:
          req.body.twelfthPercentage ||
          null,

        graduationPercentage:
          req.body.graduationPercentage ||
          null,

        currentCGPA:
          req.body.currentCGPA ||
          null,

        technicalSkills:
          req.body.technicalSkills ||
          [],

        softSkills:
          req.body.softSkills ||
          [],

        programmingLanguages:
          req.body.programmingLanguages ||
          [],

        projects:
          req.body.projects ||
          [],

        certifications:
          req.body.certifications ||
          [],

        linkedinUrl:
          req.body.linkedinUrl ||
          "",

        githubUrl:
          req.body.githubUrl ||
          "",

        portfolioUrl:
          req.body.portfolioUrl ||
          "",

        resumeUrl:
          req.body.resumeUrl ||
          "",

        placementStatus:
          req.body.placementStatus ||
          "Looking for Opportunities",
      });

    const completion =
      calculateProfileCompletion(
        profile
      );

    profile.profileCompletion =
      completion.percentage;

    profile.isProfileComplete =
      completion.isComplete;

    await profile.save();

    const populatedProfile =
      await StudentProfile.findById(
        profile._id
      ).populate(
        "user",
        "-password"
      );

    return res.status(201).json({
      success: true,
      message:
        "Student profile created successfully.",
      profile: populatedProfile,
    });
  } catch (error) {
    console.error(
      "Create Student Profile Error:",
      error
    );

    return res.status(500).json({
      success: false,
      message:
        "Server error while creating profile.",
    });
  }
};

// =====================================================
// UPDATE STUDENT PROFILE
// =====================================================

const updateStudentProfile = async (req, res) => {
  try {
    const userId = req.user._id || req.user.id || req.user.userId;
    const profile = await StudentProfile.findOne({ user: userId });
    if (!profile) return res.status(404).json({ success: false, message: "Student profile not found." });

    const prevSnapshot = {
      updatedAt: profile.updatedAt || new Date(),
      fullName: profile.fullName || "",
      phone: profile.phone || "",
      course: profile.course || "",
      semester: profile.semester || "",
      specialization: profile.specialization || "",
      graduationYear: profile.graduationYear ?? null,
      currentCGPA: profile.currentCGPA ?? null,
      tenthPercentage: profile.tenthPercentage ?? null,
      twelfthPercentage: profile.twelfthPercentage ?? null,
      graduationPercentage: profile.graduationPercentage ?? null,
      backlogs: profile.backlogs ?? 0,
      placementStatus: profile.placementStatus || "",
      technicalSkills: Array.isArray(profile.technicalSkills) ? [...profile.technicalSkills] : [],
      programmingLanguages: Array.isArray(profile.programmingLanguages) ? [...profile.programmingLanguages] : [],
      softSkills: Array.isArray(profile.softSkills) ? [...profile.softSkills] : [],
      professionalSummary: profile.professionalSummary || "",
      projectsCount: Array.isArray(profile.projects) ? profile.projects.length : 0,
      certificationsCount: Array.isArray(profile.certifications) ? profile.certifications.length : 0,
      resumeUrl: profile.resumeUrl || "",
    };

    const body = req.body || {};
    const stringFields = [
      "fatherName", "motherName", "dateOfBirth", "profilePhoto", "alternatePhone",
      "address", "city", "state", "country", "pinCode",
      "collegeName", "universityName", "department", "className", "academicSession",
      "universityRegistrationNumber", "course", "semester", "specialization",
      "professionalSummary", "linkedinUrl", "githubUrl", "portfolioUrl", "resumeUrl",
      "enrollmentNumber", "gender", "expectedSalary", "jobType", "workMode", "availability", "placementStatus",
    ];
    for (const field of stringFields) {
      if (body[field] !== undefined) profile[field] = String(body[field] ?? "").trim();
    }

    const fullName = body.fullName ?? body.name;
    if (fullName !== undefined) {
      const cleanName = String(fullName).trim();
      if (cleanName.length < 2 || cleanName.length > 100) return res.status(400).json({ success: false, message: "Enter a valid full name." });
      profile.fullName = cleanName;
    }
    if (body.phone !== undefined) {
      const phone = String(body.phone).trim().replace(/^\+91\s?/, "");
      if (phone !== String(profile.phone || "") && !/^[6-9]\d{9}$/.test(phone)) {
        return res.status(400).json({ success: false, message: "Enter a valid 10-digit Indian mobile number." });
      }
      profile.phone = phone;
    }

    const numericFields = {
      currentCGPA: body.currentCGPA ?? body.cgpa,
      tenthPercentage: body.tenthPercentage,
      twelfthPercentage: body.twelfthPercentage,
      graduationPercentage: body.graduationPercentage,
      backlogs: body.backlogs,
      graduationYear: body.graduationYear,
      admissionYear: body.admissionYear,
      expectedPassingYear: body.expectedPassingYear,
    };
    for (const [field, value] of Object.entries(numericFields)) {
      if (value === undefined) continue;
      if (value === null || value === "") {
        profile[field] = null;
        continue;
      }
      const number = Number(value);
      if (!Number.isFinite(number) || number < 0) return res.status(400).json({ success: false, message: `Invalid value for ${field}.` });
      if (field === "currentCGPA" && (number < 1 || number > 10)) return res.status(400).json({ success: false, message: "CGPA must be between 1 and 10, or left blank." });
      if (["tenthPercentage", "twelfthPercentage", "graduationPercentage"].includes(field) && number > 100) return res.status(400).json({ success: false, message: `${field} cannot exceed 100.` });
      profile[field] = number;
    }

    const toStringArray = (val) => Array.isArray(val) ? val.map(String).map((x) => x.trim()).filter(Boolean) : String(val || "").split(",").map((x) => x.trim()).filter(Boolean);
    const skills = body.technicalSkills ?? body.skills;
    if (skills !== undefined) profile.technicalSkills = toStringArray(skills);
    if (body.softSkills !== undefined) profile.softSkills = toStringArray(body.softSkills);
    if (body.programmingLanguages !== undefined) profile.programmingLanguages = toStringArray(body.programmingLanguages);
    if (body.toolsAndTechnologies !== undefined) profile.toolsAndTechnologies = toStringArray(body.toolsAndTechnologies);
    if (body.languagesKnown !== undefined) profile.languagesKnown = toStringArray(body.languagesKnown);
    if (body.achievements !== undefined) profile.achievements = toStringArray(body.achievements);
    if (body.preferredRoles !== undefined) profile.preferredRoles = toStringArray(body.preferredRoles);
    if (body.preferredIndustries !== undefined) profile.preferredIndustries = toStringArray(body.preferredIndustries);
    if (body.preferredLocations !== undefined) profile.preferredLocations = toStringArray(body.preferredLocations);

    if (body.educationRecords !== undefined) {
      const validLevels = ["10th", "12th", "Diploma", "Graduation", "Postgraduation", "Other"];
      profile.educationRecords = Array.isArray(body.educationRecords)
        ? body.educationRecords.map((item) => ({
            level: validLevels.includes(item.level) ? item.level : "Other",
            institution: String(item.institution || "").trim(),
            boardOrUniversity: String(item.boardOrUniversity || "").trim(),
            stream: String(item.stream || "").trim(),
            passingYear: item.passingYear ? Number(item.passingYear) : null,
            marksObtained: String(item.marksObtained || "").trim(),
            percentage: item.percentage !== "" && item.percentage !== null && item.percentage !== undefined ? Number(item.percentage) : null,
            cgpa: item.cgpa !== "" && item.cgpa !== null && item.cgpa !== undefined ? Number(item.cgpa) : null,
          }))
        : [];
    }

    if (body.internships !== undefined) {
      profile.internships = Array.isArray(body.internships)
        ? body.internships.map((item) => ({
            company: String(item.company || "").trim(),
            role: String(item.role || "").trim(),
            duration: String(item.duration || "").trim(),
            description: String(item.description || "").trim(),
            link: String(item.link || "").trim(),
          }))
        : [];
    }

    if (body.workExperience !== undefined) {
      profile.workExperience = Array.isArray(body.workExperience)
        ? body.workExperience.map((item) => ({
            company: String(item.company || "").trim(),
            role: String(item.role || "").trim(),
            duration: String(item.duration || "").trim(),
            description: String(item.description || "").trim(),
          }))
        : [];
    }

    if (body.projects !== undefined) {
      profile.projects = Array.isArray(body.projects)
        ? body.projects.map((item) => ({
            title: String(item.title || "").trim(),
            description: String(item.description || "").trim(),
            technologies: Array.isArray(item.technologies) ? item.technologies : (Array.isArray(item.techStack) ? item.techStack : toStringArray(item.techStack || item.technologies)),
            githubUrl: String(item.githubUrl || "").trim(),
            liveUrl: String(item.liveUrl || "").trim(),
          }))
        : [];
    }

    if (body.certifications !== undefined) {
      profile.certifications = Array.isArray(body.certifications)
        ? body.certifications.map((item) => ({
            name: String(item.name || item.title || "").trim(),
            issuer: String(item.issuer || "").trim(),
            year: item.year ? Number(item.year) : (item.issueDate ? Number(String(item.issueDate).slice(0, 4)) : null),
            credentialUrl: String(item.credentialUrl || "").trim(),
            isDemo: Boolean(item.isDemo),
          }))
        : [];
    }

    if (body.documents !== undefined && Array.isArray(body.documents)) {
      profile.documents = body.documents.map((d) => ({
        category: String(d.category || "Other").trim(),
        title: String(d.title || "").trim(),
        fileUrl: String(d.fileUrl || "").trim(),
        publicId: String(d.publicId || "").trim(),
        status: String(d.status || "Pending").trim(),
        uploadedAt: d.uploadedAt ? new Date(d.uploadedAt) : new Date(),
        isDemo: Boolean(d.isDemo),
      }));
    }

    const hasPreviousDetails = Boolean(
      prevSnapshot.course ||
      prevSnapshot.currentCGPA !== null ||
      prevSnapshot.technicalSkills.length > 0 ||
      prevSnapshot.professionalSummary ||
      prevSnapshot.projectsCount > 0
    );
    const snapshotKeys = [
      "fullName", "phone", "course", "semester", "specialization",
      "graduationYear", "currentCGPA", "tenthPercentage", "twelfthPercentage",
      "graduationPercentage", "backlogs", "placementStatus", "professionalSummary", "resumeUrl",
    ];
    const changed = hasPreviousDetails && (
      snapshotKeys.some((k) => String(prevSnapshot[k] ?? "") !== String(profile[k] ?? "")) ||
      JSON.stringify(prevSnapshot.technicalSkills) !== JSON.stringify(profile.technicalSkills || []) ||
      JSON.stringify(prevSnapshot.programmingLanguages) !== JSON.stringify(profile.programmingLanguages || []) ||
      prevSnapshot.projectsCount !== (profile.projects?.length || 0) ||
      prevSnapshot.certificationsCount !== (profile.certifications?.length || 0)
    );
    if (changed) {
      const history = Array.isArray(profile.profileHistory) ? profile.profileHistory : [];
      history.push(prevSnapshot);
      profile.profileHistory = history.slice(-25);
    }

    const completion = calculateProfileCompletion(profile);
    profile.profileCompletion = completion.percentage;
    profile.isProfileComplete = completion.isComplete;
    await profile.save();

    const user = await User.findById(userId);
    if (user) {
      if (fullName !== undefined) user.name = profile.fullName;
      if (body.phone !== undefined) user.phone = profile.phone;
      if (body.course !== undefined) user.course = profile.course;
      if (body.semester !== undefined) user.semester = profile.semester;
      if (body.collegeName !== undefined) user.college = profile.collegeName;
      if (body.resumeUrl !== undefined) user.resumeUrl = profile.resumeUrl;
      await user.save();
    }

    const updatedProfile = await StudentProfile.findById(profile._id).populate("user", "name email phone");
    return res.status(200).json({ success: true, message: "Student profile updated successfully.", profile: updatedProfile });
  } catch (error) {
    console.error("Update Student Profile Error:", error);
    return res.status(500).json({ success: false, message: "Server error while updating profile." });
  }
};

// =====================================================
// DELETE STUDENT PROFILE
// =====================================================

const deleteStudentProfile = async (
  req,
  res
) => {
  try {
    const userId =
      req.user.userId || req.user.id;

    const profile =
      await StudentProfile.findOneAndDelete({
        user: userId,
      });

    if (!profile) {
      return res.status(404).json({
        success: false,
        message:
          "Student profile not found.",
      });
    }

    return res.status(200).json({
      success: true,
      message:
        "Student profile deleted successfully.",
    });
  } catch (error) {
    console.error(
      "Delete Student Profile Error:",
      error
    );

    return res.status(500).json({
      success: false,
      message:
        "Server error while deleting profile.",
    });
  }
};

// =====================================================
// EXPORT
// =====================================================

module.exports = {
  getStudentProfile,
  createStudentProfile,
  updateStudentProfile,
  deleteStudentProfile,
};