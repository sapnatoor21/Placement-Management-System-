const mongoose = require("mongoose");

const studentProfileSchema = new mongoose.Schema(
  {
    // =====================================================
    // USER
    // =====================================================

    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      unique: true,
    },

    // =====================================================
    // PERSONAL INFORMATION
    // =====================================================

    fullName: {
      type: String,
      default: "",
      trim: true,
    },

    fatherName: { type: String, default: "", trim: true },
    motherName: { type: String, default: "", trim: true },
    dateOfBirth: { type: String, default: "", trim: true },
    profilePhoto: { type: String, default: "", trim: true },

    gender: {
      type: String,
      default: "",
      trim: true,
    },

    phone: {
      type: String,
      default: "",
      trim: true,
    },

    alternatePhone: { type: String, default: "", trim: true },

    address: {
      type: String,
      default: "",
      trim: true,
    },

    city: {
      type: String,
      default: "",
      trim: true,
    },

    state: {
      type: String,
      default: "",
      trim: true,
    },

    country: { type: String, default: "India", trim: true },
    pinCode: { type: String, default: "", trim: true },

    // =====================================================
    // ACADEMIC INFORMATION
    // =====================================================

    enrollmentNumber: {
      type: String,
      default: "",
      trim: true,
    },

    universityRegistrationNumber: { type: String, default: "", trim: true },
    collegeName: {
      type: String,
      default: "",
      trim: true,
    },
    universityName: { type: String, default: "", trim: true },
    department: { type: String, default: "", trim: true },
    className: { type: String, default: "", trim: true },
    academicSession: { type: String, default: "", trim: true },
    admissionYear: { type: Number, default: null },
    expectedPassingYear: { type: Number, default: null },

    course: {
      type: String,
      default: "",
      trim: true,
    },

    semester: {
      type: String,
      default: "",
      trim: true,
    },

    specialization: {
      type: String,
      default: "",
      trim: true,
    },

    graduationYear: {
      type: Number,
      default: null,
    },

    tenthPercentage: {
      type: Number,
      default: null,
    },

    twelfthPercentage: {
      type: Number,
      default: null,
    },

    graduationPercentage: {
      type: Number,
      default: null,
    },

    currentCGPA: {
      type: Number,
      default: null,
      min: 1,
      max: 10,
    },

    // =====================================================
    // SKILLS
    // =====================================================

    technicalSkills: {
      type: [String],
      default: [],
    },
    professionalSummary: { type: String, default: "", maxlength: 2000 },
    backlogs: { type: Number, default: 0, min: 0 },

    softSkills: {
      type: [String],
      default: [],
    },

    programmingLanguages: {
      type: [String],
      default: [],
    },
    toolsAndTechnologies: { type: [String], default: [] },
    languagesKnown: { type: [String], default: [] },
    achievements: { type: [String], default: [] },

    educationRecords: {
      type: [
        {
          level: { type: String, enum: ["10th", "12th", "Diploma", "Graduation", "Postgraduation", "Other"], default: "Graduation" },
          institution: { type: String, default: "", trim: true },
          boardOrUniversity: { type: String, default: "", trim: true },
          stream: { type: String, default: "", trim: true },
          passingYear: { type: Number, default: null },
          marksObtained: { type: String, default: "", trim: true },
          percentage: { type: Number, default: null },
          cgpa: { type: Number, default: null },
        },
      ],
      default: [],
    },

    internships: {
      type: [
        {
          company: { type: String, default: "", trim: true },
          role: { type: String, default: "", trim: true },
          duration: { type: String, default: "", trim: true },
          description: { type: String, default: "" },
          link: { type: String, default: "", trim: true },
        },
      ],
      default: [],
    },

    workExperience: {
      type: [
        {
          company: { type: String, default: "", trim: true },
          role: { type: String, default: "", trim: true },
          duration: { type: String, default: "", trim: true },
          description: { type: String, default: "" },
        },
      ],
      default: [],
    },

    // =====================================================
    // PROJECTS
    // =====================================================

    projects: {
      type: [
        {
          title: {
            type: String,
            default: "",
          },

          description: {
            type: String,
            default: "",
          },

          technologies: {
            type: [String],
            default: [],
          },
          githubUrl: { type: String, default: "", trim: true },
          liveUrl: { type: String, default: "", trim: true },
        },
      ],
      default: [],
    },

    // =====================================================
    // CERTIFICATIONS
    // =====================================================

    certifications: {
      type: [
        {
          name: {
            type: String,
            default: "",
          },

          issuer: {
            type: String,
            default: "",
          },

          year: {
            type: Number,
            default: null,
          },
          credentialUrl: { type: String, default: "", trim: true },
          isDemo: { type: Boolean, default: false },
        },
      ],
      default: [],
    },

    // =====================================================
    // SOCIAL / PORTFOLIO LINKS
    // =====================================================

    linkedinUrl: {
      type: String,
      default: "",
      trim: true,
    },

    githubUrl: {
      type: String,
      default: "",
      trim: true,
    },

    portfolioUrl: {
      type: String,
      default: "",
      trim: true,
    },

    // =====================================================
    // RESUME
    // =====================================================

    resumeUrl: {
      type: String,
      default: "",
      trim: true,
    },

    // =====================================================
    // PLACEMENT
    // =====================================================

    placementStatus: {
      type: String,
      default:
        "Looking for Opportunities",
      trim: true,
    },
    isPlacementEligible: { type: Boolean, default: true },
    isAcademicVerified: { type: Boolean, default: false },
    academicVerifiedAt: { type: Date, default: null },
    academicVerifiedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    preferredRoles: { type: [String], default: [] },
    preferredIndustries: { type: [String], default: [] },
    preferredLocations: { type: [String], default: [] },
    expectedSalary: { type: String, default: "", trim: true },
    jobType: { type: String, default: "Full-time", trim: true },
    workMode: { type: String, default: "Hybrid", trim: true },
    availability: { type: String, default: "Immediate", trim: true },
    savedJobs: {
      type: [{ type: mongoose.Schema.Types.ObjectId, ref: "PlacementDrive" }],
      default: [],
    },
    documents: {
      type: [
        {
          category: { type: String, default: "Other", trim: true },
          title: { type: String, default: "", trim: true },
          fileUrl: { type: String, default: "", trim: true },
          publicId: { type: String, default: "", trim: true },
          status: { type: String, default: "Pending", trim: true },
          uploadedAt: { type: Date, default: Date.now },
          isDemo: { type: Boolean, default: false },
        },
      ],
      default: [],
    },
    isDemoData: { type: Boolean, default: false },

    // =====================================================
    // PROFILE COMPLETION
    // =====================================================

    profileCompletion: {
      type: Number,
      default: 0,
      min: 0,
      max: 100,
    },

    isProfileComplete: {
      type: Boolean,
      default: false,
    },

    profileHistory: {
      type: [
        {
          updatedAt: { type: Date, default: Date.now },
          fullName: { type: String, default: "" },
          phone: { type: String, default: "" },
          course: { type: String, default: "" },
          semester: { type: String, default: "" },
          specialization: { type: String, default: "" },
          graduationYear: { type: Number, default: null },
          currentCGPA: { type: Number, default: null },
          tenthPercentage: { type: Number, default: null },
          twelfthPercentage: { type: Number, default: null },
          graduationPercentage: { type: Number, default: null },
          backlogs: { type: Number, default: 0 },
          placementStatus: { type: String, default: "" },
          technicalSkills: { type: [String], default: [] },
          programmingLanguages: { type: [String], default: [] },
          softSkills: { type: [String], default: [] },
          professionalSummary: { type: String, default: "" },
          projectsCount: { type: Number, default: 0 },
          certificationsCount: { type: Number, default: 0 },
          resumeUrl: { type: String, default: "" },
        },
      ],
      default: [],
    },
  },
  {
    timestamps: true,
  }
);

// =====================================================
// MODEL
// =====================================================

const StudentProfile =
  mongoose.model(
    "StudentProfile",
    studentProfileSchema
  );

module.exports =
  StudentProfile;