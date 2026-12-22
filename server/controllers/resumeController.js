const fs = require("fs");
const path = require("path");
const Resume = require("../models/Resume");
const StudentProfile = require("../models/StudentProfile");
const cloudinary = require("../config/cloudinary");
const { PDFParse } = require("pdf-parse");
const mammoth = require("mammoth");
const archiver = require("archiver");
const streamifier = require("streamifier");
const {
  analyzeResumeWithGemini,
  extractResumeStructureWithGemini,
  generateReferenceResumeWithGemini,
} = require("../utils/resumeAiService");
const {
  parseResumeTextDeterministically,
  runDeterministicAtsAudit,
} = require("../utils/resumeAnalyzer");

const LOCAL_UPLOAD_DIR = path.join(__dirname, "..", "uploads", "resumes");

const mongoose = require("mongoose");

function isCloudinaryConfigured() {
  return cloudinary.ensureCloudinaryConfigured().configured;
}

function getAuthenticatedResumeUrl(publicId, ttlSeconds = 180) {
  return cloudinary.utils.private_download_url(publicId, undefined, {
    resource_type: "raw",
    type: "authenticated",
    expires_at: Math.floor(Date.now() / 1000) + ttlSeconds,
  });
}

async function resolveCloudinaryResumeUrl(resume, ttlSeconds = 180) {
  if (resume.fileUrl && /^https?:\/\//i.test(resume.fileUrl)) {
    return resume.fileUrl;
  }
  if (resume.storageType === "cloudinary" && resume.publicId && isCloudinaryConfigured()) {
    return getAuthenticatedResumeUrl(resume.publicId, ttlSeconds);
  }
  return "";
}

async function destroyCloudinaryResumeAsset(publicId) {
  if (!publicId || !isCloudinaryConfigured()) return false;
  for (const type of ["authenticated", "upload"]) {
    try {
      const r = await cloudinary.uploader.destroy(publicId, { resource_type: "raw", type });
      if (r?.result === "ok") return true;
    } catch {}
  }
  return false;
}

function getFileType(file) {
  if (!file) return "";
  const lowerName = String(file.originalname || "").toLowerCase();
  if (file.mimetype === "application/pdf" || lowerName.endsWith(".pdf")) return "pdf";
  if (file.mimetype === "application/msword" || lowerName.endsWith(".doc")) return "doc";
  if (
    file.mimetype === "application/vnd.openxmlformats-officedocument.wordprocessingml.document" ||
    lowerName.endsWith(".docx")
  ) {
    return "docx";
  }
  return "";
}

function cleanExtractedText(text) {
  if (!text) return "";
  return String(text)
    .replace(/\r/g, "\n")
    .replace(/^\s*--\s*\d+\s+of\s+\d+\s*--\s*$/gm, "")
    .replace(/[ \t]+/g, " ")
    .replace(/\n\s*\n+/g, "\n")
    .trim();
}

async function extractTextAndMetaFromFile(file, fileType) {
  if (!file || !file.buffer) return { text: "", pageCount: 1 };
  try {
    if (fileType === "pdf") {
      let parser = null;
      try {
        parser = new PDFParse({ data: file.buffer });
        const result = await parser.getText();
        const text = cleanExtractedText(result?.text || "");
        const rawPages = Number(result?.total || result?.numpages || (Array.isArray(result?.pages) ? result.pages.length : 1));
        const pageCount = Number.isFinite(rawPages) && rawPages >= 1 ? rawPages : 1;
        return { text, pageCount };
      } finally {
        if (parser) {
          try {
            await parser.destroy();
          } catch {}
        }
      }
    }
    if (fileType === "docx") {
      const result = await mammoth.extractRawText({ buffer: file.buffer });
      const text = cleanExtractedText(result?.value || "");
      const wordCount = text ? text.split(/\s+/).filter(Boolean).length : 0;
      return { text, pageCount: Math.max(1, Math.ceil(wordCount / 500)) };
    }
    if (fileType === "doc") {
      // Binary .doc best-effort readable ASCII extraction
      const ascii = file.buffer.toString("latin1").replace(/[^\x20-\x7E\n\r\t]/g, " ");
      const cleaned = cleanExtractedText(ascii);
      const text = cleaned.length > 40 ? cleaned : "";
      const wordCount = text ? text.split(/\s+/).filter(Boolean).length : 0;
      return { text, pageCount: Math.max(1, Math.ceil(wordCount / 500)) };
    }
    return { text: "", pageCount: 1 };
  } catch (error) {
    const rawMsg = String(error?.message || "");
    console.error("TEXT EXTRACTION ERROR:", rawMsg);
    const isPassword = /password|encrypted|security/i.test(rawMsg);
    const isCorrupt = /invalid pdf|corrupt|bad xref|unexpected end|not a pdf/i.test(rawMsg);
    return {
      text: "",
      pageCount: 1,
      extractionError: isPassword
        ? "This PDF appears to be password-protected. Please upload an unlocked PDF to extract text and run ATS analysis."
        : isCorrupt
          ? "This PDF appears corrupted or unreadable. Please re-export it as a standard PDF and upload again."
          : "",
    };
  }
}

async function extractTextFromFile(file, fileType) {
  const { text } = await extractTextAndMetaFromFile(file, fileType);
  return text;
}

function detectSkills(text) {
  if (!text) return [];
  const skills = [
    "JavaScript", "TypeScript", "React", "Node.js", "Express", "MongoDB", "MySQL", "PostgreSQL",
    "Python", "Java", "C++", "C#", "HTML", "CSS", "Tailwind CSS", "Git", "GitHub", "SQL",
    "Machine Learning", "Deep Learning", "Artificial Intelligence", "Data Science", "Data Analytics",
    "Power BI", "Tableau", "Excel", "PHP", "REST API", "JWT", "Docker", "Kubernetes", "AWS", "Next.js",
  ];
  const lowerText = text.toLowerCase();
  return skills.filter((skill) => lowerText.includes(skill.toLowerCase()));
}

function uploadToCloudinary(file, userId) {
  return new Promise((resolve, reject) => {
    const publicId = `resume_${userId}_${Date.now()}`;
    const uploadStream = cloudinary.uploader.upload_stream(
      {
        folder: "kmv-placement-cell/resumes",
        public_id: publicId,
        resource_type: "raw",
        type: "authenticated",
      },
      (error, result) => (error ? reject(error) : resolve(result))
    );
    streamifier.createReadStream(file.buffer).pipe(uploadStream);
  });
}

function saveLocalResumeFile(file, userId, fileType) {
  fs.mkdirSync(LOCAL_UPLOAD_DIR, { recursive: true });
  const base = String(file.originalname || "resume")
    .replace(/\.[^/.]+$/, "")
    .replace(/[^a-z0-9_-]/gi, "_")
    .slice(0, 60);
  const filename = `${userId}_${Date.now()}_${base}.${fileType}`;
  const fullPath = path.join(LOCAL_UPLOAD_DIR, filename);
  fs.writeFileSync(fullPath, file.buffer);
  return { filename, fullPath };
}

const uploadResume = async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ success: false, message: "Please select a PDF, DOC, or DOCX resume file (max 5 MB)." });
    }
    const userId = req.user._id;
    const fileType = getFileType(req.file);
    if (!fileType) {
      return res.status(400).json({ success: false, message: "Only PDF, DOC and DOCX files are allowed." });
    }

    const { text: extractedText, pageCount, extractionError } = await extractTextAndMetaFromFile(req.file, fileType);
    const fallbackStructured = extractedText.trim() ? parseResumeTextDeterministically(extractedText) : null;
    const deterministicAnalysis = extractedText.trim()
      ? runDeterministicAtsAudit({
          rawText: extractedText,
          resumeData: fallbackStructured,
          targetRole: req.body?.targetRole || "",
          jobDescription: req.body?.jobDescription || "",
          pageCount,
        })
      : null;
    const extractedSkills = Array.from(
      new Set([...(detectSkills(extractedText) || []), ...(deterministicAnalysis?.extractedSkills || [])])
    );

    const existingResumes = await Resume.find({ user: userId }).sort({ version: -1 });
    const version = existingResumes.length > 0 ? existingResumes[0].version + 1 : 1;
    const isFirstResume = existingResumes.length === 0;

    let storageType = "local";
    let fileUrl = "";
    let publicId = "";
    let localFilePath = "";

    if (isCloudinaryConfigured()) {
      const cloudRes = await uploadToCloudinary(req.file, userId);
      storageType = "cloudinary";
      fileUrl = ""; // Private authenticated asset; served via authorized /api/resume/:id/file and /preview
      publicId = cloudRes.public_id || "";
    } else {
      const localRes = saveLocalResumeFile(req.file, userId, fileType);
      storageType = "local";
      localFilePath = localRes.fullPath;
    }

    let aiAnalysis = null;
    let structuredData = fallbackStructured;
    let analysisType = deterministicAnalysis ? "rule-based" : "not-analysed";
    let atsScore = deterministicAnalysis?.atsScore || 0;
    let aiFeedback = deterministicAnalysis?.verdict || "";
    let aiError = "";
    let grammarIssues = (deterministicAnalysis?.writingIssues || []).map((w) => w.phrase);

    if (extractedText.trim()) {
      try {
        const [analysis, structured] = await Promise.all([
          analyzeResumeWithGemini({ rawText: extractedText, targetRole: req.body?.targetRole || "" }),
          extractResumeStructureWithGemini({ rawText: extractedText }).catch(() => null),
        ]);
        aiAnalysis = analysis;
        structuredData = structured || fallbackStructured;
        analysisType = "ai";
        atsScore = analysis.estimatedAtsScore;
        aiFeedback = analysis.overallVerdict;
        grammarIssues = analysis.grammarAndSpellingIssues || [];
      } catch (err) {
        aiError = err.message || "Gemini AI analysis is unavailable.";
        if (!aiFeedback) aiFeedback = aiError;
      }
    } else {
      aiFeedback =
        extractionError ||
        "No readable text was extracted. Scanned/image PDFs or binary .doc files require readable text before analysis.";
    }

    const resume = await Resume.create({
      user: userId,
      title: req.body.title || req.file.originalname.replace(/\.[^/.]+$/, ""),
      originalName: req.file.originalname,
      fileUrl,
      publicId,
      storageType,
      localFilePath,
      fileType,
      version,
      isDefault: isFirstResume,
      isVisible: true,
      approvalStatus: "Pending",
      adminComment: "",
      atsScore,
      aiFeedback,
      analysisType,
      aiAnalysis,
      deterministicAnalysis,
      pageCount,
      structuredData,
      grammarIssues,
      extractedSkills,
      parsedData: { text: extractedText.substring(0, 15000) },
    });

    if (!resume.fileUrl) {
      resume.fileUrl = `/api/resume/${resume._id}/file`;
      await resume.save();
    }

    if (isFirstResume) {
      await Resume.updateMany({ user: userId, _id: { $ne: resume._id } }, { $set: { isDefault: false } });
    }

    const cloudinaryUploaded = storageType === "cloudinary";
    const storageWarning = cloudinaryUploaded
      ? undefined
      : "Cloudinary is not configured or has an invalid cloud name. This resume was saved to local server storage fallback — not Cloudinary.";

    return res.status(201).json({
      success: true,
      storageType,
      cloudinaryUploaded,
      storageWarning,
      message: aiError
        ? "Resume uploaded, sections extracted, and ATS audit completed. Gemini deep AI review unavailable."
        : "Resume uploaded, parsed, and analysed with ATS Audit + Gemini AI.",
      resume,
      extractedText,
      pageCount,
      structuredData,
      deterministicAnalysis,
      aiAnalysis,
      aiError: aiError || undefined,
    });
  } catch (error) {
    const isCloudErr = Boolean(error?.http_code || /cloud_name|api_key|signature|cloudinary/i.test(String(error?.message || "")));
    if (isCloudErr) {
      const safe = cloudinary.sanitizeCloudinaryError(error);
      console.error("UPLOAD RESUME ERROR:", safe.code);
      return res.status(safe.httpCode >= 400 && safe.httpCode < 600 ? safe.httpCode : 502).json({
        success: false,
        code: safe.code,
        message: safe.message,
      });
    }
    console.error("UPLOAD RESUME ERROR:", error?.message || "unknown");
    return res.status(500).json({ success: false, message: "Unable to upload resume." });
  }
};

const runAtsCheckOnUploaded = async (req, res) => {
  try {
    const resume = await Resume.findOne({ _id: req.params.id, user: req.user._id });
    if (!resume) return res.status(404).json({ success: false, message: "Uploaded resume not found." });
    const rawText = resume.parsedData?.text || "";
    if (!rawText.trim() && !resume.structuredData) {
      return res.status(400).json({ success: false, message: "No readable text was extracted from this file." });
    }
    if (!resume.structuredData && rawText.trim()) {
      resume.structuredData = parseResumeTextDeterministically(rawText);
    }
    const audit = runDeterministicAtsAudit({
      rawText,
      resumeData: resume.structuredData,
      targetRole: req.body?.targetRole || "",
      jobDescription: req.body?.jobDescription || "",
      pageCount: resume.pageCount || 1,
    });
    resume.deterministicAnalysis = audit;
    if (!resume.aiAnalysis) {
      resume.atsScore = audit.atsScore;
      resume.analysisType = "rule-based";
      resume.aiFeedback = audit.verdict;
      resume.grammarIssues = (audit.writingIssues || []).map((w) => w.phrase);
    }
    resume.extractedSkills = Array.from(
      new Set([...(resume.extractedSkills || []), ...(audit.extractedSkills || [])])
    );
    await resume.save();
    return res.json({
      success: true,
      audit,
      structuredData: resume.structuredData,
      resume,
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message || "Unable to run ATS check." });
  }
};

const analyzeUploadedResume = async (req, res) => {
  try {
    const resume = await Resume.findOne({ _id: req.params.id, user: req.user._id });
    if (!resume) return res.status(404).json({ success: false, message: "Uploaded resume not found." });
    const rawText = resume.parsedData?.text || "";
    if (!rawText.trim()) {
      return res.status(400).json({ success: false, message: "No readable text was extracted from this file." });
    }
    const [analysis, structured] = await Promise.all([
      analyzeResumeWithGemini({ rawText, targetRole: req.body?.targetRole || "" }),
      resume.structuredData
        ? Promise.resolve(resume.structuredData)
        : extractResumeStructureWithGemini({ rawText }).catch(() => parseResumeTextDeterministically(rawText)),
    ]);
    resume.aiAnalysis = analysis;
    if (structured) resume.structuredData = structured;
    resume.analysisType = "ai";
    resume.atsScore = analysis.estimatedAtsScore;
    resume.aiFeedback = analysis.overallVerdict;
    resume.grammarIssues = analysis.grammarAndSpellingIssues || [];
    await resume.save();
    return res.json({ success: true, resume, aiAnalysis: analysis, structuredData: resume.structuredData });
  } catch (error) {
    return res.status(error.statusCode || error.status || 502).json({ success: false, message: error.message || "AI analysis failed." });
  }
};

const generateUploadedReferenceResume = async (req, res) => {
  try {
    const resume = await Resume.findOne({ _id: req.params.id, user: req.user._id });
    if (!resume) return res.status(404).json({ success: false, message: "Uploaded resume not found." });
    const studentProfile = await StudentProfile.findOne({ user: req.user._id }).lean().catch(() => null);
    let baseData = resume.structuredData;
    if (!baseData && resume.parsedData?.text) {
      baseData = await extractResumeStructureWithGemini({ rawText: resume.parsedData.text }).catch(() =>
        parseResumeTextDeterministically(resume.parsedData.text)
      );
      resume.structuredData = baseData;
    }
    if (!baseData) {
      return res.status(400).json({ success: false, message: "No readable resume structure available." });
    }
    const result = await generateReferenceResumeWithGemini({
      resumeData: baseData,
      analysisResult: resume.aiAnalysis,
      studentProfile,
      user: req.user,
      targetRole: req.body?.targetRole || "",
    });
    resume.referenceResumeData = result;
    await resume.save();
    return res.json({ success: true, ...result, structuredData: baseData });
  } catch (error) {
    return res.status(error.statusCode || error.status || 502).json({ success: false, message: error.message || "Unable to generate AI reference resume." });
  }
};

const downloadPreservedResumeFile = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: "Invalid resume ID." });
    }
    const resume = await Resume.findById(req.params.id);
    if (!resume) return res.status(404).json({ success: false, message: "Resume not found." });
    const isOwner = String(resume.user) === String(req.user._id);
    const role = String(req.user.role || "").toLowerCase();
    const isAdmin = role === "admin";
    const isAuthorizedRecruiter = role === "recruiter" && resume.isVisible && resume.approvalStatus === "Approved";
    if (!isOwner && !isAdmin && !isAuthorizedRecruiter) {
      return res.status(403).json({ success: false, message: "Access denied." });
    }
    const mimeMap = {
      pdf: "application/pdf",
      doc: "application/msword",
      docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    };
    const contentType = mimeMap[resume.fileType] || "application/octet-stream";
    const baseDir = path.resolve(LOCAL_UPLOAD_DIR);
    if (resume.storageType === "local" && resume.localFilePath) {
      const resolved = path.resolve(resume.localFilePath);
      if (resolved.startsWith(baseDir + path.sep) && fs.existsSync(resolved)) {
        res.setHeader("Content-Type", contentType);
        res.setHeader("X-Content-Type-Options", "nosniff");
        return res.download(resolved, resume.originalName || `resume.${resume.fileType}`);
      }
      return res.status(404).json({
        success: false,
        code: "FILE_MISSING",
        message: "Original resume file is missing from server storage. Please re-upload your resume; your metadata and extracted text are preserved.",
      });
    }
    const remoteUrl = await resolveCloudinaryResumeUrl(resume, 180);
    if (remoteUrl) {
      const response = await fetch(remoteUrl);
      if (!response.ok) return res.status(502).json({ success: false, message: "Unable to fetch file from cloud storage." });
      const buffer = Buffer.from(await response.arrayBuffer());
      res.setHeader("Content-Type", contentType);
      res.setHeader("X-Content-Type-Options", "nosniff");
      res.setHeader("Cache-Control", "private, max-age=60");
      res.setHeader("Content-Disposition", `attachment; filename="${String(resume.originalName || `resume.${resume.fileType || "pdf"}`).replace(/["\r\n]/g, "")}"`);
      return res.send(buffer);
    }
    return res.status(404).json({
      success: false,
      code: "FILE_MISSING",
      message: "Original resume file is missing from server storage. Please re-upload your resume; your metadata and extracted text are preserved.",
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: "Unable to download preserved resume." });
  }
};

function attachFileAvailability(doc) {
  const obj = typeof doc?.toObject === "function" ? doc.toObject() : { ...doc };
  const baseDir = path.resolve(LOCAL_UPLOAD_DIR);
  let fileAvailable = false;
  if (obj.storageType === "local" && obj.localFilePath) {
    const resolved = path.resolve(obj.localFilePath);
    fileAvailable = resolved.startsWith(baseDir + path.sep) && fs.existsSync(resolved);
  } else if (obj.storageType === "cloudinary" && obj.publicId) {
    fileAvailable = isCloudinaryConfigured();
  } else if (obj.fileUrl && /^https?:\/\//i.test(obj.fileUrl)) {
    fileAvailable = true;
  }
  return {
    ...obj,
    fileAvailable,
    fileStatus: fileAvailable ? "available" : "missing",
  };
}

const getResume = async (req, res) => {
  try {
    const raw = await Resume.find({ user: req.user._id }).sort({ isDefault: -1, createdAt: -1 });
    const resumes = raw.map(attachFileAvailability);
    return res.json({ success: true, resumes });
  } catch (error) {
    return res.status(500).json({ success: false, message: "Unable to load resumes." });
  }
};

const getDefaultResume = async (req, res) => {
  try {
    const resume = await Resume.findOne({ user: req.user._id, isDefault: true });
    if (!resume) return res.status(404).json({ success: false, message: "Default resume not found." });
    return res.json({ success: true, resume });
  } catch (error) {
    return res.status(500).json({ success: false, message: "Unable to load default resume." });
  }
};

const setDefaultResume = async (req, res) => {
  try {
    const resume = await Resume.findOne({ _id: req.params.id, user: req.user._id });
    if (!resume) return res.status(404).json({ success: false, message: "Resume not found." });
    await Resume.updateMany({ user: req.user._id }, { $set: { isDefault: false } });
    resume.isDefault = true;
    await resume.save();
    return res.json({ success: true, message: "Default resume updated.", resume });
  } catch (error) {
    return res.status(500).json({ success: false, message: "Unable to update default resume." });
  }
};

const toggleVisibility = async (req, res) => {
  try {
    const resume = await Resume.findOne({ _id: req.params.id, user: req.user._id });
    if (!resume) return res.status(404).json({ success: false, message: "Resume not found." });
    resume.isVisible = !resume.isVisible;
    await resume.save();
    return res.json({
      success: true,
      message: resume.isVisible ? "Resume is now visible to recruiters." : "Resume is now hidden from recruiters.",
      resume,
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: "Unable to change resume visibility." });
  }
};

const updateResume = async (req, res) => {
  try {
    const resume = await Resume.findOne({ _id: req.params.id, user: req.user._id });
    if (!resume) return res.status(404).json({ success: false, message: "Resume not found." });
    if (req.body.title !== undefined) resume.title = req.body.title.trim();
    await resume.save();
    return res.json({ success: true, message: "Resume updated successfully.", resume });
  } catch (error) {
    return res.status(500).json({ success: false, message: "Unable to update resume." });
  }
};

const replaceResumeFile = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: "Invalid resume ID." });
    }
    const resume = await Resume.findOne({ _id: req.params.id, user: req.user._id });
    if (!resume) return res.status(404).json({ success: false, message: "Resume not found." });
    if (!req.file) {
      return res.status(400).json({ success: false, message: "Please select a PDF, DOC, or DOCX resume file (max 5 MB)." });
    }
    const fileType = getFileType(req.file);
    if (!fileType) {
      return res.status(400).json({ success: false, message: "Only PDF, DOC and DOCX files are allowed." });
    }

    const oldPublicId = resume.publicId;
    const oldLocalPath = resume.localFilePath;

    let storageType = "local";
    let publicId = "";
    let localFilePath = "";
    if (isCloudinaryConfigured()) {
      const cloudRes = await uploadToCloudinary(req.file, req.user._id);
      storageType = "cloudinary";
      publicId = cloudRes.public_id || "";
    } else {
      const localRes = saveLocalResumeFile(req.file, req.user._id, fileType);
      storageType = "local";
      localFilePath = localRes.fullPath;
    }

    const { text: extractedText, pageCount } = await extractTextAndMetaFromFile(req.file, fileType);
    resume.originalName = req.file.originalname;
    resume.fileType = fileType;
    resume.storageType = storageType;
    resume.publicId = publicId;
    resume.localFilePath = localFilePath;
    resume.fileUrl = `/api/resume/${resume._id}/file`;
    resume.version = Number(resume.version || 1) + 1;
    resume.pageCount = pageCount;
    if (extractedText.trim()) {
      resume.parsedData = { ...(resume.parsedData || {}), text: extractedText.substring(0, 15000) };
      resume.extractedSkills = detectSkills(extractedText);
    }
    await resume.save();

    if (oldPublicId && oldPublicId !== publicId) {
      await destroyCloudinaryResumeAsset(oldPublicId);
    }
    if (oldLocalPath && oldLocalPath !== localFilePath && fs.existsSync(oldLocalPath)) {
      try { fs.unlinkSync(oldLocalPath); } catch {}
    }

    const cloudinaryUploaded = storageType === "cloudinary";
    return res.json({
      success: true,
      storageType,
      cloudinaryUploaded,
      storageWarning: cloudinaryUploaded
        ? undefined
        : "Cloudinary is not configured or has an invalid cloud name. Replaced file was saved to local server storage fallback — not Cloudinary.",
      message: "Resume file replaced successfully.",
      resume: attachFileAvailability(resume),
    });
  } catch (error) {
    const isCloudErr = Boolean(error?.http_code || /cloud_name|api_key|signature|cloudinary/i.test(String(error?.message || "")));
    if (isCloudErr) {
      const safe = cloudinary.sanitizeCloudinaryError(error);
      return res.status(safe.httpCode >= 400 && safe.httpCode < 600 ? safe.httpCode : 502).json({
        success: false,
        code: safe.code,
        message: safe.message,
      });
    }
    return res.status(500).json({ success: false, message: "Unable to replace resume file." });
  }
};

const deleteResume = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: "Invalid resume ID." });
    }
    const resume = await Resume.findOne({ _id: req.params.id, user: req.user._id });
    if (!resume) return res.status(404).json({ success: false, message: "Resume not found." });
    const wasDefault = resume.isDefault;
    let cloudDeleted = false;
    if (resume.publicId) {
      cloudDeleted = await destroyCloudinaryResumeAsset(resume.publicId);
    }
    if (resume.localFilePath && fs.existsSync(resume.localFilePath)) {
      try {
        fs.unlinkSync(resume.localFilePath);
      } catch {}
    }
    await resume.deleteOne();
    if (wasDefault) {
      const nextResume = await Resume.findOne({ user: req.user._id }).sort({ createdAt: -1 });
      if (nextResume) {
        nextResume.isDefault = true;
        await nextResume.save();
      }
    }
    return res.json({ success: true, cloudDeleted, message: "Resume deleted successfully." });
  } catch (error) {
    return res.status(500).json({ success: false, message: "Unable to delete resume." });
  }
};

const previewResume = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: "Invalid resume ID." });
    }
    const resume = await Resume.findById(req.params.id);
    if (!resume) return res.status(404).json({ success: false, message: "Resume not found." });
    const isOwner = String(resume.user) === String(req.user._id);
    const role = String(req.user.role || "").toLowerCase();
    const isAdmin = role === "admin";
    const isAuthorizedRecruiter = role === "recruiter" && resume.isVisible && resume.approvalStatus === "Approved";
    if (!isOwner && !isAdmin && !isAuthorizedRecruiter) {
      return res.status(403).json({ success: false, message: "Access denied." });
    }
    if (resume.fileType !== "pdf") {
      return res.status(400).json({ success: false, message: "Preview is available only for PDF files." });
    }
    const safeName = String(resume.originalName || "resume.pdf").replace(/["\r\n]/g, "");
    const baseDir = path.resolve(LOCAL_UPLOAD_DIR);
    if (resume.storageType === "local" && resume.localFilePath) {
      const resolved = path.resolve(resume.localFilePath);
      if (resolved.startsWith(baseDir + path.sep) && fs.existsSync(resolved)) {
        res.setHeader("Content-Type", "application/pdf");
        res.setHeader("Content-Disposition", `inline; filename="${safeName}"`);
        res.setHeader("X-Content-Type-Options", "nosniff");
        res.setHeader("Cache-Control", "private, max-age=60");
        return res.sendFile(resolved);
      }
      return res.status(404).json({
        success: false,
        code: "FILE_MISSING",
        message: "Original PDF file is missing from server storage. Please re-upload your resume; your saved profile and extracted text remain intact.",
      });
    }
    const remoteUrl = await resolveCloudinaryResumeUrl(resume, 120);
    if (remoteUrl) {
      const response = await fetch(remoteUrl);
      if (!response.ok) return res.status(502).json({ success: false, message: "Unable to fetch resume file from cloud storage." });
      const buffer = Buffer.from(await response.arrayBuffer());
      res.setHeader("Content-Type", "application/pdf");
      res.setHeader("Content-Disposition", `inline; filename="${safeName}"`);
      res.setHeader("X-Content-Type-Options", "nosniff");
      res.setHeader("Cache-Control", "private, max-age=60");
      return res.send(buffer);
    }
    return res.status(404).json({
      success: false,
      code: "FILE_MISSING",
      message: "Original PDF file is missing from server storage. Please re-upload your resume; your saved profile and extracted text remain intact.",
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: "Unable to preview resume." });
  }
};

const getAllResumes = async (req, res) => {
  try {
    const resumes = await Resume.find({}).populate("user", "name email phone").sort({ createdAt: -1 });
    return res.json({ success: true, resumes });
  } catch (error) {
    return res.status(500).json({ success: false, message: "Unable to load resumes." });
  }
};

const updateApproval = async (req, res) => {
  try {
    const { approvalStatus, adminComment } = req.body;
    if (!["Pending", "Approved", "Rejected"].includes(approvalStatus)) {
      return res.status(400).json({ success: false, message: "Invalid approval status." });
    }
    const resume = await Resume.findByIdAndUpdate(
      req.params.id,
      { approvalStatus, adminComment: adminComment || "" },
      { new: true, runValidators: true }
    );
    if (!resume) return res.status(404).json({ success: false, message: "Resume not found." });
    return res.json({ success: true, message: "Resume approval updated.", resume });
  } catch (error) {
    return res.status(500).json({ success: false, message: "Unable to update approval." });
  }
};

const escapeRegex = (val) => String(val || "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const searchResumes = async (req, res) => {
  try {
    const { skill, cgpa, branch } = req.query;
    const query = { isVisible: true, approvalStatus: "Approved" };
    if (skill) query.extractedSkills = { $regex: escapeRegex(skill), $options: "i" };
    let resumes = await Resume.find(query).populate("user", "name email phone").sort({ atsScore: -1 });
    const userIds = resumes.map((resume) => resume.user?._id).filter(Boolean);
    if (cgpa || branch) {
      const profileQuery = { user: { $in: userIds } };
      if (cgpa) profileQuery.currentCGPA = { $gte: Number(cgpa) };
      if (branch) profileQuery.course = { $regex: escapeRegex(branch), $options: "i" };
      const profiles = await StudentProfile.find(profileQuery).select("user");
      const allowedUsers = new Set(profiles.map((profile) => profile.user.toString()));
      resumes = resumes.filter((resume) => resume.user && allowedUsers.has(resume.user._id.toString()));
    }
    return res.json({ success: true, resumes });
  } catch (error) {
    return res.status(500).json({ success: false, message: "Unable to search resumes." });
  }
};

const bulkDownload = async (req, res) => {
  try {
    const { skill, cgpa, branch } = req.query;
    const query = { isVisible: true, approvalStatus: "Approved" };
    if (skill) query.extractedSkills = { $regex: escapeRegex(skill), $options: "i" };
    let resumes = await Resume.find(query).populate("user", "name email");
    if (cgpa || branch) {
      const userIds = resumes.map((resume) => resume.user?._id).filter(Boolean);
      const profileQuery = { user: { $in: userIds } };
      if (cgpa) profileQuery.currentCGPA = { $gte: Number(cgpa) };
      if (branch) profileQuery.course = { $regex: escapeRegex(branch), $options: "i" };
      const profiles = await StudentProfile.find(profileQuery).select("user");
      const allowedUsers = new Set(profiles.map((profile) => profile.user.toString()));
      resumes = resumes.filter((resume) => resume.user && allowedUsers.has(resume.user._id.toString()));
    }
    res.setHeader("Content-Type", "application/zip");
    res.setHeader("Content-Disposition", 'attachment; filename="resumes.zip"');
    const archive = archiver("zip", { zlib: { level: 9 } });
    archive.on("error", () => { if (!res.headersSent) res.status(500).end(); });
    archive.pipe(res);
    const baseDir = path.resolve(LOCAL_UPLOAD_DIR);
    for (const resume of resumes) {
      try {
        const safeName = (resume.user?.name || "student").replace(/[^a-z0-9]/gi, "_");
        if (resume.storageType === "local" && resume.localFilePath) {
          const resolved = path.resolve(resume.localFilePath);
          if (resolved.startsWith(baseDir + path.sep) && fs.existsSync(resolved)) {
            archive.file(resolved, { name: `${safeName}_${resume.version}.${resume.fileType}` });
          }
        } else {
          const remoteUrl = await resolveCloudinaryResumeUrl(resume, 120);
          if (remoteUrl) {
            const response = await fetch(remoteUrl);
            if (response.ok) {
              const buffer = Buffer.from(await response.arrayBuffer());
              archive.append(buffer, { name: `${safeName}_${resume.version}.${resume.fileType}` });
            }
          }
        }
      } catch {}
    }
    await archive.finalize();
  } catch (error) {
    if (!res.headersSent) return res.status(500).json({ success: false, message: "Unable to create resume ZIP." });
  }
};

module.exports = {
  uploadResume,
  runAtsCheckOnUploaded,
  analyzeUploadedResume,
  generateUploadedReferenceResume,
  downloadPreservedResumeFile,
  getResume,
  getDefaultResume,
  setDefaultResume,
  toggleVisibility,
  updateResume,
  replaceResumeFile,
  deleteResume,
  previewResume,
  getAllResumes,
  updateApproval,
  searchResumes,
  bulkDownload,
  extractTextAndMetaFromFile,
  extractTextFromFile,
  getFileType,
  detectSkills,
  saveLocalResumeFile,
  uploadToCloudinary,
  isCloudinaryConfigured,
};