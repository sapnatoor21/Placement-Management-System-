const path = require("path");
require("dotenv").config({ path: path.join(__dirname, "..", ".env") });
require("dotenv").config({ path: path.join(__dirname, "..", "..", ".env") });
const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");

const User = require("../models/User");
const StudentProfile = require("../models/StudentProfile");
const PlacementDrive = require("../models/PlacementDrive");
const Application = require("../models/Application");
const Notification = require("../models/Notification");

const DEMO_STUDENT_EMAIL = process.env.DEMO_STUDENT_EMAIL || "dimple.demo@placement-demo.local";
const DEMO_STUDENT_PASSWORD = process.env.DEMO_STUDENT_PASSWORD || "DemoStudent!2026";
const DEMO_RECRUITER_EMAIL = process.env.DEMO_RECRUITER_EMAIL || "recruiter.demo@placement-demo.local";
const DEMO_RECRUITER_PASSWORD = process.env.DEMO_RECRUITER_PASSWORD || "DemoRecruiter!2026";
const DEMO_ADMIN_EMAIL = process.env.DEMO_ADMIN_EMAIL || "admin.demo@placement-demo.local";
const DEMO_ADMIN_PASSWORD = process.env.DEMO_ADMIN_PASSWORD || "DemoAdmin!2026";

const futureDate = (daysAhead) => {
  const d = new Date();
  d.setDate(d.getDate() + daysAhead);
  return d;
};

const DEMO_JOBS = [
  {
    jobRole: "[DEMO/SAMPLE] Software Developer",
    industry: "Information Technology",
    jobType: "Full-time",
    workMode: "Hybrid",
    location: "Mohali / Chandigarh",
    package: "4.5 - 6.0 LPA",
    ctc: 5.25,
    vacancies: 4,
    qualification: "BCA / B.Sc. (IT/CS) / MCA / B.Tech (CSE/IT)",
    eligibleCourses: ["BCA", "MCA", "B.Sc. IT", "B.Tech CSE"],
    eligibleSemesters: ["Semester 5", "Semester 6", "Final Year"],
    requiredExperience: "Fresher (0-1 years)",
    minCGPA: 6.5,
    maxBacklogs: 0,
    skills: ["JavaScript", "React", "Node.js", "SQL", "Git", "REST APIs"],
    description:
      "SAMPLE/DEMO campus recruitment listing for entry-level software developers to design, build, test, and maintain responsive web applications alongside experienced mentors.",
    responsibilities:
      "Develop clean frontend and backend modules; participate in code reviews; write unit tests; collaborate with QA and product teams to resolve defects.",
    selectionProcess: ["Online Aptitude & Coding Test", "Technical Interview", "HR Discussion"],
    requiredDocuments: ["Updated Resume", "Academic Transcripts", "College ID Card"],
    applicationDeadline: futureDate(35),
  },
  {
    jobRole: "[DEMO/SAMPLE] Junior Web Developer",
    industry: "Web & Digital Engineering",
    jobType: "Full-time",
    workMode: "On-site",
    location: "Jalandhar / Ludhiana",
    package: "3.2 - 4.5 LPA",
    ctc: 3.85,
    vacancies: 3,
    qualification: "BCA / B.Sc. (CS/IT) / PGDCA / MCA",
    eligibleCourses: ["BCA", "B.Sc. IT", "PGDCA", "MCA"],
    eligibleSemesters: ["Semester 6", "Final Year"],
    requiredExperience: "Fresher",
    minCGPA: 6.0,
    maxBacklogs: 1,
    skills: ["HTML5", "CSS3", "Tailwind CSS", "JavaScript", "React", "Responsive Design"],
    description:
      "SAMPLE/DEMO opportunity for web developers passionate about accessible, fast, mobile-first interfaces and modern component frameworks.",
    responsibilities:
      "Build landing pages and dashboard screens; convert UI wireframes into responsive code; maintain cross-browser compatibility and performance.",
    selectionProcess: ["Portfolio / Project Review", "Practical HTML/JS Round", "HR Interview"],
    requiredDocuments: ["Resume", "GitHub or Portfolio Link (optional)", "10th & 12th Marksheets"],
    applicationDeadline: futureDate(40),
  },
  {
    jobRole: "[DEMO/SAMPLE] Python Developer",
    industry: "Software & Automation",
    jobType: "Full-time",
    workMode: "Hybrid",
    location: "Chandigarh / Remote",
    package: "4.0 - 5.5 LPA",
    ctc: 4.75,
    vacancies: 3,
    qualification: "BCA / MCA / B.Sc. (CS/IT/Data Science) / B.Tech",
    eligibleCourses: ["BCA", "MCA", "B.Sc. CS", "B.Tech CSE"],
    eligibleSemesters: ["Semester 6", "Final Year"],
    requiredExperience: "Fresher (0-1 years)",
    minCGPA: 6.5,
    maxBacklogs: 0,
    skills: ["Python", "Flask", "FastAPI", "REST APIs", "PostgreSQL", "Git"],
    description:
      "SAMPLE/DEMO role focused on backend automation scripts, API endpoints, and internal tooling using Python.",
    responsibilities:
      "Write maintainable Python services and automation scripts; integrate SQL databases; debug API issues and document endpoints.",
    selectionProcess: ["Python Coding Challenge", "Technical Round", "Final HR Call"],
    requiredDocuments: ["Updated Resume", "Semester Marksheets"],
    applicationDeadline: futureDate(32),
  },
  {
    jobRole: "[DEMO/SAMPLE] Data Analyst",
    industry: "Analytics & Business Intelligence",
    jobType: "Full-time",
    workMode: "Hybrid",
    location: "Gurugram / Mohali",
    package: "3.8 - 5.2 LPA",
    ctc: 4.5,
    vacancies: 2,
    qualification: "BCA / B.Sc. (Stats/Maths/IT) / BBA / MCA / MBA",
    eligibleCourses: ["BCA", "B.Sc. IT", "BBA", "MCA", "MBA"],
    eligibleSemesters: ["Semester 6", "Final Year"],
    requiredExperience: "Fresher",
    minCGPA: 6.5,
    maxBacklogs: 0,
    skills: ["Microsoft Excel", "SQL", "Python", "Power BI", "Data Cleaning", "Statistics"],
    description:
      "SAMPLE/DEMO analyst role turning raw operational datasets into clear KPI dashboards and actionable business reports.",
    responsibilities:
      "Clean and validate datasets; build weekly Power BI / Excel dashboards; write SQL queries for business stakeholders; summarize trends accurately.",
    selectionProcess: ["Excel & SQL Assessment", "Case Study Discussion", "HR Round"],
    requiredDocuments: ["Resume", "Academic Records"],
    applicationDeadline: futureDate(38),
  },
  {
    jobRole: "[DEMO/SAMPLE] AI/ML Intern",
    industry: "Artificial Intelligence",
    jobType: "Internship",
    workMode: "Remote",
    location: "Remote (India)",
    package: "₹15,000 / month (Stipend)",
    stipend: "₹15,000 / month",
    ctc: 1.8,
    vacancies: 5,
    qualification: "BCA / MCA / B.Sc. (CS/Data Science) / B.Tech (CSE/AI)",
    eligibleCourses: ["BCA", "MCA", "B.Sc. CS", "B.Tech CSE"],
    eligibleSemesters: ["Semester 4", "Semester 5", "Semester 6", "Final Year"],
    requiredExperience: "Fresher / Academic Projects",
    minCGPA: 7.0,
    maxBacklogs: 0,
    skills: ["Python", "NumPy", "Pandas", "Scikit-learn", "Machine Learning", "Jupyter"],
    description:
      "SAMPLE/DEMO 6-month internship introducing students to supervised learning pipelines, prompt evaluation, and model benchmarking.",
    responsibilities:
      "Prepare labeled datasets; run baseline ML experiments; document accuracy/precision/recall metrics; present findings to engineering mentors.",
    selectionProcess: ["Python & Math Quiz", "Project Discussion", "Mentor Interview"],
    requiredDocuments: ["Resume", "College NOC / Bonafide (for internship)"],
    applicationDeadline: futureDate(28),
  },
  {
    jobRole: "[DEMO/SAMPLE] Data Science Intern",
    industry: "Data Science & Research",
    jobType: "Internship",
    workMode: "Hybrid",
    location: "Chandigarh / Remote",
    package: "₹12,000 / month (Stipend)",
    stipend: "₹12,000 / month",
    ctc: 1.44,
    vacancies: 4,
    qualification: "BCA / B.Sc. (CS/Maths/Stats) / MCA / M.Sc. IT",
    eligibleCourses: ["BCA", "MCA", "B.Sc. IT", "M.Sc. IT"],
    eligibleSemesters: ["Semester 4", "Semester 5", "Semester 6"],
    requiredExperience: "Fresher",
    minCGPA: 6.5,
    maxBacklogs: 0,
    skills: ["Python", "Pandas", "Matplotlib", "SQL", "EDA", "Statistics"],
    description:
      "SAMPLE/DEMO structured internship covering exploratory data analysis, feature engineering, visualization, and reporting.",
    responsibilities:
      "Perform exploratory data analysis; visualize distributions and anomalies; assist senior analysts with reproducible notebooks.",
    selectionProcess: ["Data Interpretation Test", "Technical Interview"],
    requiredDocuments: ["Resume", "Academic Transcript"],
    applicationDeadline: futureDate(30),
  },
  {
    jobRole: "[DEMO/SAMPLE] Computer Operator",
    industry: "Office Operations & Administration",
    jobType: "Full-time",
    workMode: "On-site",
    location: "Jalandhar",
    package: "2.2 - 2.8 LPA",
    ctc: 2.5,
    vacancies: 4,
    qualification: "Graduate / Diploma / PGDCA / BCA / B.Com",
    eligibleCourses: ["BCA", "B.Com", "BA", "PGDCA", "B.Sc. IT"],
    eligibleSemesters: ["Semester 6", "Final Year"],
    requiredExperience: "Fresher",
    minCGPA: 5.5,
    maxBacklogs: 2,
    skills: ["MS Office", "Excel", "Typing (35+ WPM)", "File Management", "Email Etiquette"],
    description:
      "SAMPLE/DEMO role managing daily office computing tasks, document formatting, record digitization, and basic spreadsheet reporting.",
    responsibilities:
      "Maintain digital records and spreadsheets; generate daily status logs; coordinate printing/scanning and office IT documentation.",
    selectionProcess: ["Typing & MS Office Practical", "Personal Interview"],
    requiredDocuments: ["Resume", "Qualification Certificates", "ID Proof"],
    applicationDeadline: futureDate(45),
  },
  {
    jobRole: "[DEMO/SAMPLE] Data Entry Operator",
    industry: "Business Process Operations",
    jobType: "Full-time",
    workMode: "On-site",
    location: "Jalandhar / Amritsar",
    package: "2.0 - 2.6 LPA",
    ctc: 2.3,
    vacancies: 6,
    qualification: "12th / Graduate / Diploma in Computer Applications",
    eligibleCourses: ["BA", "B.Com", "BCA", "BBA", "PGDCA"],
    eligibleSemesters: ["Semester 6", "Final Year"],
    requiredExperience: "Fresher",
    minCGPA: 5.0,
    maxBacklogs: 2,
    skills: ["Microsoft Excel", "Google Sheets", "Data Accuracy", "Fast Typing", "Attention to Detail"],
    description:
      "SAMPLE/DEMO position centered on accurate entry, verification, and periodic audit of customer and inventory records.",
    responsibilities:
      "Enter and verify structured records in ERP/spreadsheets; flag duplicates or missing values; maintain confidentiality of records.",
    selectionProcess: ["Speed & Accuracy Test", "HR Interview"],
    requiredDocuments: ["Resume", "ID Proof"],
    applicationDeadline: futureDate(42),
  },
  {
    jobRole: "[DEMO/SAMPLE] IT Support Assistant",
    industry: "IT Infrastructure & Support",
    jobType: "Full-time",
    workMode: "On-site",
    location: "Mohali / Jalandhar",
    package: "2.6 - 3.4 LPA",
    ctc: 3.0,
    vacancies: 3,
    qualification: "BCA / B.Sc. (IT/CS) / Diploma in IT / PGDCA",
    eligibleCourses: ["BCA", "B.Sc. IT", "PGDCA", "MCA"],
    eligibleSemesters: ["Semester 6", "Final Year"],
    requiredExperience: "Fresher",
    minCGPA: 5.8,
    maxBacklogs: 1,
    skills: ["Windows/Linux Basics", "Networking Fundamentals", "Hardware Troubleshooting", "Ticketing Tools", "Communication"],
    description:
      "SAMPLE/DEMO L1 support position assisting employees with software installations, account setup, Wi-Fi connectivity, and basic troubleshooting.",
    responsibilities:
      "Log and resolve L1 support tickets; set up workstations and email accounts; escalate hardware or security incidents promptly.",
    selectionProcess: ["IT Basics Assessment", "Technical Q&A", "HR Interview"],
    requiredDocuments: ["Resume", "Academic Transcripts"],
    applicationDeadline: futureDate(36),
  },
  {
    jobRole: "[DEMO/SAMPLE] Technical Assistant",
    industry: "EdTech & IT Services",
    jobType: "Full-time",
    workMode: "On-site",
    location: "Jalandhar",
    package: "2.8 - 3.6 LPA",
    ctc: 3.2,
    vacancies: 2,
    qualification: "BCA / B.Sc. (CS/IT) / MCA / PGDCA",
    eligibleCourses: ["BCA", "B.Sc. IT", "MCA", "PGDCA"],
    eligibleSemesters: ["Semester 6", "Final Year"],
    requiredExperience: "Fresher",
    minCGPA: 6.0,
    maxBacklogs: 1,
    skills: ["LMS Administration", "MS Office", "Basic SQL", "Troubleshooting", "Documentation"],
    description:
      "SAMPLE/DEMO campus-friendly technical assistant supporting lab systems, digital classroom tools, and database maintenance tasks.",
    responsibilities:
      "Support lab hardware and software updates; assist staff with technical documentation and reports; maintain inventory records.",
    selectionProcess: ["Practical System Test", "Panel Interview"],
    requiredDocuments: ["Resume", "College Marksheets"],
    applicationDeadline: futureDate(44),
  },
  {
    jobRole: "[DEMO/SAMPLE] Junior Business Analyst",
    industry: "Consulting & SaaS",
    jobType: "Full-time",
    workMode: "Hybrid",
    location: "Chandigarh / Noida",
    package: "3.8 - 5.0 LPA",
    ctc: 4.4,
    vacancies: 2,
    qualification: "BBA / MBA / BCA / B.Com / MCA",
    eligibleCourses: ["BBA", "MBA", "BCA", "B.Com", "MCA"],
    eligibleSemesters: ["Semester 6", "Final Year"],
    requiredExperience: "Fresher",
    minCGPA: 6.5,
    maxBacklogs: 0,
    skills: ["Requirement Gathering", "Excel", "SQL Basics", "Documentation", "Stakeholder Communication", "Presentations"],
    description:
      "SAMPLE/DEMO junior analyst role bridging business teams and developers through structured requirement specs, UAT checklists, and KPI tracking.",
    responsibilities:
      "Draft user stories and workflow notes; coordinate requirement clarification calls; assist in user acceptance testing and weekly reporting.",
    selectionProcess: ["Aptitude & Communication Test", "Case Interview", "HR Discussion"],
    requiredDocuments: ["Resume", "Academic Records"],
    applicationDeadline: futureDate(37),
  },
  {
    jobRole: "[DEMO/SAMPLE] Digital Operations / Management Trainee",
    industry: "Digital Operations & E-Commerce",
    jobType: "Full-time",
    workMode: "Hybrid",
    location: "Mohali / Ludhiana",
    package: "3.0 - 4.2 LPA",
    ctc: 3.6,
    vacancies: 5,
    qualification: "Any Graduate (BBA / B.Com / BCA / BA / MBA)",
    eligibleCourses: ["BBA", "B.Com", "BCA", "BA", "MBA"],
    eligibleSemesters: ["Semester 6", "Final Year"],
    requiredExperience: "Fresher",
    minCGPA: 6.0,
    maxBacklogs: 1,
    skills: ["Operations Planning", "Excel", "CRM Basics", "Social Media Operations", "Communication", "Reporting"],
    description:
      "SAMPLE/DEMO rotational trainee program covering catalog operations, vendor coordination, campaign tracking, and process improvement.",
    responsibilities:
      "Track daily digital order/campaign workflows; maintain partner MIS dashboards; collaborate across marketing and customer support teams.",
    selectionProcess: ["Group Discussion / Communication Check", "Manager Interview", "HR Round"],
    requiredDocuments: ["Resume", "Academic Transcripts"],
    applicationDeadline: futureDate(48),
  },
];

async function upsertUser({ email, password, role, defaults }) {
  let user = await User.findOne({ email });
  if (!user) {
    const hashedPassword = await bcrypt.hash(password, 10);
    user = await User.create({
      email,
      password: hashedPassword,
      role,
      isEmailVerified: true,
      isActive: true,
      isDemoData: true,
      ...defaults,
    });
    return { user, created: true };
  }
  // Only gently enrich fields if this is already a demo account — never touch non-demo users.
  if (user.isDemoData) {
    Object.assign(user, defaults);
    user.isActive = true;
    user.isEmailVerified = true;
    await user.save();
  }
  return { user, created: false };
}

async function seedDemoData() {
  // Reuse active Mongoose connection when called from server.js, otherwise connect standalone.
  let shouldClose = false;
  if (mongoose.connection.readyState !== 1) {
    if (!process.env.MONGODB_URI) {
      throw new Error("MONGODB_URI is missing in server/.env");
    }
    await mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 12000 });
    shouldClose = true;
  }
  console.log("Running idempotent DEMO/SAMPLE seeding...");

  // 1. Seed Demo Admin/TPO (script-only, never public signup)
  const { user: adminUser, created: adminCreated } = await upsertUser({
    email: DEMO_ADMIN_EMAIL,
    password: DEMO_ADMIN_PASSWORD,
    role: "admin",
    defaults: {
      name: "TPO Demo Administrator [DEMO]",
      phone: "0181-2296605",
      designation: "Training & Placement Officer (Demo Account)",
      institutionName: "Kanya Maha Vidyalaya (Autonomous), Jalandhar",
      college: "Kanya Maha Vidyalaya, Jalandhar",
      adminPermissions: [
        "manage_students",
        "manage_recruiters",
        "manage_jobs",
        "approve_jobs",
        "manage_placements",
        "send_announcements",
      ],
      notificationSettings: {
        emailAlerts: true,
        applicationUpdates: true,
        interviewReminders: true,
        announcements: true,
      },
    },
  });

  // 2. Seed Demo Recruiter + Sample Company
  const { user: recruiterUser, created: recruiterCreated } = await upsertUser({
    email: DEMO_RECRUITER_EMAIL,
    password: DEMO_RECRUITER_PASSWORD,
    role: "recruiter",
    defaults: {
      name: "Demo HR Team",
      phone: "+91 98000 00102",
      companyName: "Apex Campus Tech Labs (DEMO)",
      companyLogo: "",
      industry: "Information Technology & Digital Operations",
      website: "https://example.org/apex-campus-demo",
      location: "Mohali, Punjab",
      address: "Plot D-42, Quark City IT Park (Sample Address)",
      city: "Mohali",
      state: "Punjab",
      companySize: "201-500 employees",
      linkedinProfile: "https://linkedin.com/company/example-demo-only",
      contactPerson: "Ananya Sharma (DEMO HR)",
      designation: "Campus Recruitment Lead (DEMO)",
      aboutCompany:
        "Fictional DEMO/SAMPLE recruiting company used strictly to demonstrate campus recruitment workflows, job management, shortlisting, interviews, and placement reporting.",
      isCompanyVerified: true,
      verificationStatus: "Verified",
    },
  });

  // 3. Seed Demo Student: Dimple
  const { user: studentUser, created: studentCreated } = await upsertUser({
    email: DEMO_STUDENT_EMAIL,
    password: DEMO_STUDENT_PASSWORD,
    role: "student",
    defaults: {
      name: "Dimple",
      phone: "+91 98000 00101",
      course: "BCA",
      semester: "Semester 6",
      college: "Kanya Maha Vidyalaya, Jalandhar",
    },
  });

  // 4. Upsert all 12 DEMO/SAMPLE Job Listings owned by Demo Recruiter
  const seededDrives = [];
  let createdJobs = 0;
  for (const job of DEMO_JOBS) {
    const existing = await PlacementDrive.findOne({
      jobRole: job.jobRole,
      companyName: recruiterUser.companyName,
      isDemoData: true,
    });
    if (existing) {
      seededDrives.push(existing);
      continue;
    }
    const created = await PlacementDrive.create({
      companyName: recruiterUser.companyName,
      ...job,
      eligibility: `Min CGPA ${job.minCGPA}; Max Backlogs ${job.maxBacklogs}; Courses: ${job.eligibleCourses.join(", ")}`,
      opportunityType: job.jobType,
      status: "Open",
      approvalStatus: "Approved",
      isActive: true,
      isDemoData: true,
      recruiter: recruiterUser._id,
      createdBy: adminUser._id,
    });
    seededDrives.push(created);
    createdJobs += 1;
  }

  // 5. Upsert Dimple's complete fictional DEMO StudentProfile
  let profile = await StudentProfile.findOne({ user: studentUser._id });
  const savedJobIds = seededDrives.slice(0, 2).map((d) => d._id);
  const demoProfileData = {
    fullName: "Dimple",
    fatherName: "Rajesh Kumar (DEMO)",
    motherName: "Sunita Rani (DEMO)",
    dateOfBirth: "2004-08-14",
    gender: "Female",
    phone: "+91 98000 00101",
    alternatePhone: "+91 98000 00199",
    address: "House 124, Model Town (Sample Address)",
    city: "Jalandhar",
    state: "Punjab",
    country: "India",
    pinCode: "144003",
    enrollmentNumber: "DEMO-BCA-2023-041",
    universityRegistrationNumber: "DEMO-REG-2023-9041",
    collegeName: "Kanya Maha Vidyalaya (Autonomous), Jalandhar",
    universityName: "Guru Nanak Dev University (Sample Affiliation)",
    department: "PG Department of Computer Science & Applications",
    className: "BCA Final Year",
    academicSession: "2023-2026",
    admissionYear: 2023,
    expectedPassingYear: 2026,
    graduationYear: 2026,
    course: "BCA",
    semester: "Semester 6",
    specialization: "Web & Data Technologies",
    tenthPercentage: 88.4,
    twelfthPercentage: 86.2,
    graduationPercentage: 81.5,
    currentCGPA: 8.35,
    backlogs: 0,
    professionalSummary:
      "[DEMO PROFILE] Detail-oriented final-year BCA student with hands-on academic projects in full-stack web development, Python automation, and SQL analytics. Seeking entry-level software developer, web developer, or data analyst roles.",
    technicalSkills: ["HTML5", "CSS3", "Tailwind CSS", "React", "Node.js", "REST APIs", "SQL", "Git"],
    programmingLanguages: ["JavaScript", "Python", "C++", "SQL"],
    softSkills: ["Communication", "Team Collaboration", "Problem Solving", "Time Management", "Adaptability"],
    toolsAndTechnologies: ["VS Code", "GitHub", "Postman", "MongoDB Atlas", "Microsoft Excel", "Power BI"],
    languagesKnown: ["English", "Hindi", "Punjabi"],
    achievements: [
      "[DEMO] Secured 2nd place in Inter-College Web Design Challenge 2025",
      "[DEMO] Student Coordinator — Campus Coding Club (2024-2026)",
      "[DEMO] Maintained consistent distinction across 5 consecutive semesters",
    ],
    educationRecords: [
      {
        level: "10th",
        institution: "Sample Senior Secondary School, Jalandhar",
        boardOrUniversity: "CBSE",
        stream: "General",
        passingYear: 2021,
        marksObtained: "442 / 500",
        percentage: 88.4,
        cgpa: 9.3,
      },
      {
        level: "12th",
        institution: "Sample Senior Secondary School, Jalandhar",
        boardOrUniversity: "CBSE",
        stream: "Non-Medical / Computer Science",
        passingYear: 2023,
        marksObtained: "431 / 500",
        percentage: 86.2,
        cgpa: 9.1,
      },
      {
        level: "Graduation",
        institution: "Kanya Maha Vidyalaya (Autonomous), Jalandhar",
        boardOrUniversity: "Autonomous (Sample Record)",
        stream: "BCA (Computer Applications)",
        passingYear: 2026,
        marksObtained: "CGPA 8.35 / 10",
        percentage: 81.5,
        cgpa: 8.35,
      },
    ],
    internships: [
      {
        company: "NorthStar Web Solutions (DEMO)",
        role: "Frontend Web Intern",
        duration: "Jun 2025 - Aug 2025 (2 months)",
        description:
          "[DEMO] Built responsive React components, converted Figma screens into Tailwind layouts, and collaborated via Git pull requests.",
        link: "https://example.org/demo-internship-summary",
      },
    ],
    workExperience: [],
    projects: [
      {
        title: "Campus Placement Portal UI [DEMO]",
        description: "Responsive student dashboard mockup with profile tracking, saved drives, and application timeline views.",
        technologies: ["React", "Tailwind CSS", "Node.js", "MongoDB"],
        githubUrl: "https://github.com/example-demo/campus-placement-ui",
        liveUrl: "https://example.org/demo-placement-ui",
      },
      {
        title: "Student Expense & Budget Tracker [DEMO]",
        description: "Full-stack monthly budgeting tool featuring category summaries and CSV export.",
        technologies: ["JavaScript", "Express", "SQLite"],
        githubUrl: "https://github.com/example-demo/budget-tracker-demo",
        liveUrl: "",
      },
      {
        title: "Sales Data EDA Notebook [DEMO]",
        description: "Exploratory analysis and visualization of fictional retail sales datasets using Python and Pandas.",
        technologies: ["Python", "Pandas", "Matplotlib"],
        githubUrl: "https://github.com/example-demo/sales-eda-demo",
        liveUrl: "",
      },
    ],
    certifications: [
      {
        name: "[DEMO] Foundations of Python Programming (Sample Certificate)",
        issuer: "Demo Learning Academy",
        year: 2025,
        credentialUrl: "",
        isDemo: true,
      },
      {
        name: "[DEMO] SQL & Data Analytics Bootcamp (Sample Certificate)",
        issuer: "Demo Tech Institute",
        year: 2025,
        credentialUrl: "",
        isDemo: true,
      },
    ],
    linkedinUrl: "https://linkedin.com/in/dimple-demo-student",
    githubUrl: "https://github.com/dimple-demo-student",
    portfolioUrl: "https://example.org/dimple-demo-portfolio",
    placementStatus: "Actively Applying",
    isPlacementEligible: true,
    isAcademicVerified: true,
    academicVerifiedAt: new Date(),
    academicVerifiedBy: adminUser._id,
    preferredRoles: ["Software Developer", "Junior Web Developer", "Data Analyst", "Python Developer"],
    preferredIndustries: ["Information Technology", "Analytics & Business Intelligence", "EdTech"],
    preferredLocations: ["Jalandhar", "Chandigarh", "Mohali", "Remote"],
    expectedSalary: "3.5 - 5.5 LPA",
    jobType: "Full-time",
    workMode: "Hybrid",
    availability: "Immediate after Semester 6 Exams",
    savedJobs: savedJobIds,
    documents: [
      {
        category: "Resume",
        title: "[DEMO] Dimple_BCA_Resume_Placeholder.pdf (Upload real file in Resume Studio)",
        fileUrl: "",
        publicId: "",
        status: "Demo Placeholder",
        uploadedAt: new Date(),
        isDemo: true,
      },
      {
        category: "Academic Marksheet",
        title: "[DEMO] 10th & 12th Marksheet Placeholder (Upload real scan in Private Cloud)",
        fileUrl: "",
        publicId: "",
        status: "Demo Placeholder",
        uploadedAt: new Date(),
        isDemo: true,
      },
    ],
    profileCompletion: 100,
    isProfileComplete: true,
    isDemoData: true,
  };

  if (!profile) {
    profile = await StudentProfile.create({ user: studentUser._id, ...demoProfileData });
  } else if (profile.isDemoData) {
    Object.assign(profile, { ...demoProfileData, savedJobs: Array.from(new Set([...(profile.savedJobs || []).map(String), ...savedJobIds.map(String)])) });
    await profile.save();
  }

  // Ensure legacy conflicting unique indexes (e.g., student+drive or studentId-only) don't block multi-student applications.
  try {
    const appCol = mongoose.connection.collection("applications");
    const indexes = await appCol.indexes();
    for (const idx of indexes) {
      if (idx.name === "_id_") continue;
      const keys = Object.keys(idx.key || {});
      const isCorrectUnique = keys.length === 2 && idx.key.studentId === 1 && idx.key.driveId === 1;
      if (idx.unique && !isCorrectUnique) {
        console.log(`Dropping legacy conflicting unique index on applications: ${idx.name}`);
        await appCol.dropIndex(idx.name);
      }
    }
    await appCol.createIndex({ studentId: 1, driveId: 1 }, { unique: true, name: "studentId_1_driveId_1" });
  } catch (idxErr) {
    console.warn("Application index check warning:", idxErr?.message || idxErr);
  }

  // 6. Seed 5 sample Applications for Dimple (idempotent via unique {studentId, driveId})
  const appBlueprints = [
    { idx: 0, status: "Shortlisted", feedback: "[DEMO] Strong React and SQL fundamentals. Shortlisted for Technical Round.", internalNotes: "Good project portfolio — schedule technical panel.", interviewResult: "Pending Round" },
    {
      idx: 1,
      status: "Technical Interview",
      feedback: "[DEMO] Please join the technical interview using the scheduled slot.",
      internalNotes: "Evaluate responsive layout & JS DOM fundamentals.",
      interviewResult: "Scheduled",
      nextRound: {
        title: "Technical Interview — Round 1 (DEMO)",
        round: "Technical Interview",
        date: futureDate(4),
        time: "11:00 AM IST",
        venue: "Online Video Room (Sample)",
        meetLink: "https://example.org/demo-interview-room",
      },
    },
    { idx: 2, status: "Selected", feedback: "[DEMO] Congratulations! Sample selection record populated for Placement Records demo.", internalNotes: "DEMO final selection.", interviewResult: "Cleared — Selected" },
    { idx: 3, status: "Applied", feedback: "", internalNotes: "", interviewResult: "" },
    { idx: 4, status: "Rejected", feedback: "[DEMO] Position filled for this sample cycle.", internalNotes: "Keep in pipeline for future internship cohort.", interviewResult: "Not Selected" },
  ];

  let createdApps = 0;
  for (const bp of appBlueprints) {
    const drive = seededDrives[bp.idx];
    if (!drive) continue;
    const existingApp = await Application.findOne({ studentId: studentUser._id, driveId: drive._id });
    if (existingApp) continue;
    await Application.create({
      studentId: studentUser._id,
      driveId: drive._id,
      status: bp.status,
      recruiterFeedback: bp.feedback,
      internalNotes: bp.internalNotes,
      interviewResult: bp.interviewResult,
      nextRound: bp.nextRound || null,
      timeline: [
        { status: "Applied", date: new Date(Date.now() - 10 * 86400000), note: "[DEMO] Application submitted." },
        ...(bp.status !== "Applied" ? [{ status: bp.status, date: new Date(), note: bp.feedback || `[DEMO] Moved to ${bp.status}.` }] : []),
      ],
      statusUpdatedBy: recruiterUser._id,
      isDemoData: true,
    });
    createdApps += 1;
  }

  // 7. Seed 3 sample notifications for Dimple (idempotent by title + userId)
  const sampleNotifs = [
    {
      title: "[DEMO] Welcome to the Campus Placement Portal",
      message: "Your demo student profile (Dimple) is pre-populated with sample education, projects, and 12 active demo job openings.",
      type: "general",
      link: "/student/profile",
    },
    {
      title: "[DEMO] Shortlisted for Software Developer",
      message: "Apex Campus Tech Labs (DEMO) shortlisted your application for the [DEMO/SAMPLE] Software Developer role.",
      type: "application",
      link: "/student/applications",
    },
    {
      title: "[DEMO] Technical Interview Scheduled",
      message: "Your sample Technical Interview for [DEMO/SAMPLE] Junior Web Developer is scheduled at 11:00 AM IST (Sample Link).",
      type: "interview",
      link: "/student/applications",
    },
  ];
  let createdNotifs = 0;
  for (const n of sampleNotifs) {
    const exists = await Notification.findOne({ userId: studentUser._id, title: n.title });
    if (!exists) {
      await Notification.create({ userId: studentUser._id, ...n, isRead: false });
      createdNotifs += 1;
    }
  }

  const summary = {
    success: true,
    demoAdmin: { email: adminUser.email, created: adminCreated },
    demoRecruiter: { email: recruiterUser.email, created: recruiterCreated },
    demoStudent: { email: studentUser.email, created: studentCreated },
    demoJobsTotal: seededDrives.length,
    demoJobsCreatedThisRun: createdJobs,
    demoApplicationsCreatedThisRun: createdApps,
    demoNotificationsCreatedThisRun: createdNotifs,
  };
  console.log("DEMO SEED SUMMARY:", JSON.stringify(summary));

  if (shouldClose) {
    await mongoose.connection.close();
  }
  return summary;
}

module.exports = { seedDemoData };

if (require.main === module) {
  seedDemoData().catch(async (err) => {
    console.error("DEMO SEED FAILED:", err.message);
    try { await mongoose.connection.close(); } catch {}
    process.exit(1);
  });
}
