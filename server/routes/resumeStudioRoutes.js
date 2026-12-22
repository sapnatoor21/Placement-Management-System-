const express = require('express');
const mongoose = require('mongoose');
const crypto = require('crypto');
const auth = require('../middleware/authMiddleware');
const roles = require('../middleware/roleMiddleware');
const ResumeStudioDocument = require('../models/ResumeStudioDocument');
const StudentProfile = require('../models/StudentProfile');
const {
  normalizeStructuredResume,
  analyzeResumeWithGemini,
  generateReferenceResumeWithGemini,
  generateResumeFromProfileWithGemini,
  regenerateSectionWithGemini,
  matchJobDescriptionWithGemini,
  generateResumeInterviewQuestionsWithGemini,
  getSkillGapRoadmapWithGemini,
  polishBulletWithGemini,
} = require('../utils/resumeAiService');
const { runDeterministicAtsAudit } = require('../utils/resumeAnalyzer');

const router = express.Router();

router.get('/shared/:token', async (req, res) => {
  const doc = await ResumeStudioDocument.findOne({ 'share.token': req.params.token, 'share.enabled': true })
    .select('title template data share creationMethod')
    .lean();
  if (!doc || (doc.share.expiresAt && doc.share.expiresAt < new Date())) {
    return res.status(404).json({ success: false, message: 'This resume share link is invalid or expired.' });
  }
  res.json({
    success: true,
    resume: { title: doc.title, template: doc.template, data: doc.data, creationMethod: doc.creationMethod },
    permissions: doc.share.permissions,
  });
});

router.use(auth, roles('student'));

// List saved resumes for authenticated student
router.get('/', async (req, res) => {
  const resumes = await ResumeStudioDocument.find({ studentId: req.user._id })
    .select('title template creationMethod targetRole isDraft sourceResumeId version isDefault latestAnalysis.estimatedAtsScore analysisHistory updatedAt createdAt')
    .sort({ updatedAt: -1 })
    .lean();
  res.json({ success: true, resumes });
});

// Create new resume
router.post('/', async (req, res) => {
  try {
    const {
      title,
      data,
      template,
      creationMethod,
      targetRole,
      isDraft,
      sourceResumeId,
      latestAnalysis,
      referenceResumeData,
      versionNote,
    } = req.body;

    if (!data || typeof data !== 'object' || Array.isArray(data)) {
      return res.status(400).json({ success: false, message: 'Resume content is required.' });
    }

    const normalized = normalizeStructuredResume(data);
    const effectiveTemplate = String(template || req.body.templateId || normalized.style?.template || 'ats-classic');
    const method = ['Self-Made', 'AI-Generated', 'AI-Improved', 'Uploaded'].includes(creationMethod)
      ? creationMethod
      : 'Self-Made';

    const doc = await ResumeStudioDocument.create({
      studentId: req.user._id,
      title: String(title || 'My Resume').trim().slice(0, 120) || 'My Resume',
      template: effectiveTemplate,
      creationMethod: method,
      targetRole: String(targetRole || '').trim().slice(0, 120),
      isDraft: Boolean(isDraft),
      sourceResumeId: mongoose.isValidObjectId(sourceResumeId) ? sourceResumeId : null,
      originalData: req.body.originalData ? normalizeStructuredResume(req.body.originalData) : normalized,
      data: normalized,
      latestAnalysis: latestAnalysis || null,
      referenceResumeData: referenceResumeData || null,
      analysisHistory: latestAnalysis?.estimatedAtsScore !== undefined
        ? [{
            score: latestAnalysis.estimatedAtsScore,
            analysedAt: latestAnalysis.analysedAt || new Date().toISOString(),
            targetRole: String(targetRole || ''),
            issueCount: Array.isArray(latestAnalysis.issues) ? latestAnalysis.issues.length : 0,
          }]
        : [],
      version: 1,
      versions: [
        {
          version: 1,
          title: String(title || 'My Resume').trim().slice(0, 120) || 'My Resume',
          data: normalized,
          template: effectiveTemplate,
          creationMethod: method,
          atsScore: latestAnalysis?.estimatedAtsScore ?? null,
          note: String(versionNote || (isDraft ? 'Initial draft' : 'Initial save')).slice(0, 200),
        },
      ],
    });

    res.status(201).json({ success: true, resume: doc });
  } catch (e) {
    res.status(400).json({ success: false, message: e.message || 'Unable to create resume.' });
  }
});

// Get full resume with versions
router.get('/:id', async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ success: false, message: 'Invalid resume ID.' });
  }
  const resume = await ResumeStudioDocument.findOne({ _id: req.params.id, studentId: req.user._id }).lean();
  if (!resume) return res.status(404).json({ success: false, message: 'Resume not found.' });
  res.json({ success: true, resume });
});

// Update / Save New Version / Autosave
router.patch('/:id', async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid resume ID.' });
    }
    const doc = await ResumeStudioDocument.findOne({ _id: req.params.id, studentId: req.user._id });
    if (!doc) return res.status(404).json({ success: false, message: 'Resume not found.' });

    if (req.body.title !== undefined) {
      doc.title = String(req.body.title || doc.title).trim().slice(0, 120) || doc.title;
    }
    if (req.body.template !== undefined || req.body.templateId !== undefined) {
      doc.template = String(req.body.template || req.body.templateId || doc.template);
    }
    if (req.body.targetRole !== undefined) {
      doc.targetRole = String(req.body.targetRole || '').trim().slice(0, 120);
    }
    if (req.body.isDraft !== undefined) {
      doc.isDraft = Boolean(req.body.isDraft);
    }
    if (req.body.creationMethod && ['Self-Made', 'AI-Generated', 'AI-Improved', 'Uploaded'].includes(req.body.creationMethod)) {
      doc.creationMethod = req.body.creationMethod;
    }
    if (req.body.latestAnalysis !== undefined) {
      doc.latestAnalysis = req.body.latestAnalysis;
    }
    if (req.body.referenceResumeData !== undefined) {
      doc.referenceResumeData = req.body.referenceResumeData;
    }
    if (req.body.originalData !== undefined) {
      doc.originalData = req.body.originalData ? normalizeStructuredResume(req.body.originalData) : doc.originalData;
    }

    let normalizedForVersion = doc.data;
    if (req.body.data !== undefined) {
      if (!req.body.data || typeof req.body.data !== 'object' || Array.isArray(req.body.data)) {
        return res.status(400).json({ success: false, message: 'Resume content must be an object.' });
      }
      const normalized = normalizeStructuredResume(req.body.data);
      if (!doc.originalData) doc.originalData = doc.data || normalized;
      doc.data = normalized;
      normalizedForVersion = normalized;
    }

    const isAutosave = Boolean(req.body.autosave || req.body.isAutosave);
    const createNewVersion = req.body.createNewVersion !== undefined
      ? Boolean(req.body.createNewVersion)
      : (req.body.data !== undefined && !isAutosave);

    if (createNewVersion) {
      doc.version += 1;
      doc.versions.push({
        version: doc.version,
        title: doc.title,
        data: normalizedForVersion,
        template: doc.template,
        creationMethod: doc.creationMethod,
        atsScore: doc.latestAnalysis?.estimatedAtsScore ?? null,
        note: String(req.body.versionNote || `Saved version ${doc.version}`).slice(0, 200),
      });
      if (doc.versions.length > 40) doc.versions = doc.versions.slice(-40);
    }

    await doc.save();
    res.json({ success: true, resume: doc });
  } catch (e) {
    res.status(400).json({ success: false, message: e.message || 'Unable to update resume.' });
  }
});

// Duplicate resume
router.post('/:id/duplicate', async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ success: false, message: 'Invalid resume ID.' });
  }
  const source = await ResumeStudioDocument.findOne({ _id: req.params.id, studentId: req.user._id });
  if (!source) return res.status(404).json({ success: false, message: 'Resume not found.' });

  const copy = await ResumeStudioDocument.create({
    studentId: req.user._id,
    title: `${source.title} (Copy)`.slice(0, 120),
    template: source.template,
    creationMethod: source.creationMethod || 'Self-Made',
    targetRole: source.targetRole || '',
    isDraft: source.isDraft,
    data: source.data,
    latestAnalysis: source.latestAnalysis || null,
    referenceResumeData: source.referenceResumeData || null,
    analysisHistory: source.analysisHistory || [],
    version: 1,
    versions: [
      {
        version: 1,
        title: `${source.title} (Copy)`.slice(0, 120),
        data: source.data,
        template: source.template,
        creationMethod: source.creationMethod || 'Self-Made',
        note: `Duplicated from ${source.title}`,
      },
    ],
  });
  res.status(201).json({ success: true, resume: copy });
});

// Restore previous version (never overwrites original; creates a new version)
router.post('/:id/restore/:version', async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ success: false, message: 'Invalid resume ID.' });
  }
  const doc = await ResumeStudioDocument.findOne({ _id: req.params.id, studentId: req.user._id });
  if (!doc) return res.status(404).json({ success: false, message: 'Resume not found.' });
  const targetVer = Number(req.params.version);
  const version = doc.versions.find((v) => v.version === targetVer);
  if (!version) return res.status(404).json({ success: false, message: 'Version not found.' });

  doc.data = version.data;
  doc.template = version.template || doc.template;
  doc.version += 1;
  doc.versions.push({
    version: doc.version,
    title: doc.title,
    data: version.data,
    template: doc.template,
    creationMethod: doc.creationMethod,
    note: `Restored from v${targetVer}`,
  });
  await doc.save();
  res.json({ success: true, resume: doc });
});

// Share / Revoke Share
router.post('/:id/share', async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ success: false, message: 'Invalid resume ID.' });
  }
  const doc = await ResumeStudioDocument.findOne({ _id: req.params.id, studentId: req.user._id });
  if (!doc) return res.status(404).json({ success: false, message: 'Resume not found.' });
  doc.share = {
    enabled: true,
    token: crypto.randomBytes(32).toString('hex'),
    expiresAt: req.body.expiresAt ? new Date(req.body.expiresAt) : null,
    permissions: req.body.permissions === 'download' ? 'download' : 'view',
  };
  await doc.save();
  const originBase = (
    req.headers.origin ||
    process.env.CLIENT_URL ||
    `${req.protocol}://${req.get('host')}`
  )
    .split(',')[0]
    .trim()
    .replace(/\/$/, '');
  const apiBase = (process.env.SERVER_PUBLIC_URL || `${req.protocol}://${req.get('host')}`).replace(/\/$/, '');
  res.json({
    success: true,
    shareToken: doc.share.token,
    shareUrl: `${originBase}/?sharedResume=${doc.share.token}`,
    apiShareUrl: `${apiBase}/api/resume-studio/shared/${doc.share.token}`,
    permissions: doc.share.permissions,
    expiresAt: doc.share.expiresAt,
  });
});

router.delete('/:id/share', async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ success: false, message: 'Invalid resume ID.' });
  }
  const doc = await ResumeStudioDocument.findOne({ _id: req.params.id, studentId: req.user._id });
  if (!doc) return res.status(404).json({ success: false, message: 'Resume not found.' });
  doc.share.enabled = false;
  doc.share.token = '';
  await doc.save();
  res.json({ success: true });
});

router.delete('/:id', async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ success: false, message: 'Invalid resume ID.' });
  }
  const r = await ResumeStudioDocument.deleteOne({ _id: req.params.id, studentId: req.user._id });
  res.json({ success: r.deletedCount === 1 });
});

// ==================== DETERMINISTIC ATS & JD AUDIT ====================

router.post('/ats-check', async (req, res) => {
  try {
    const { resumeId, resumeData, rawText, targetRole, jobDescription, pageCount } = req.body || {};
    if (!resumeData && !rawText) {
      return res.status(400).json({ success: false, message: 'Resume content is required for ATS check.' });
    }
    const audit = runDeterministicAtsAudit({
      resumeData,
      rawText,
      targetRole,
      jobDescription,
      pageCount,
    });

    if (resumeId && mongoose.isValidObjectId(resumeId)) {
      await ResumeStudioDocument.updateOne(
        { _id: resumeId, studentId: req.user._id },
        { $set: { deterministicAnalysis: audit } }
      ).catch(() => {});
    }

    return res.json({ success: true, audit });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message || 'Unable to run ATS check.' });
  }
});

// ==================== AI CAREERCRAFT ENDPOINTS (GEMINI) ====================
const { createRateLimiter } = require('../utils/rateLimiter');
const studioAiLimit = createRateLimiter({
  windowMs: 60_000,
  max: 20,
  message: 'AI Resume Studio rate limit reached. Please wait a minute before trying again.',
});
router.use('/ai', studioAiLimit);

router.post('/ai/analyze', async (req, res) => {
  try {
    const { resumeId, resumeData, rawText, targetRole } = req.body || {};
    if (!resumeData && !rawText) {
      return res.status(400).json({ success: false, message: 'Resume content is required for analysis.' });
    }
    const analysis = await analyzeResumeWithGemini({ resumeData, rawText, targetRole });

    if (resumeId && mongoose.isValidObjectId(resumeId)) {
      const doc = await ResumeStudioDocument.findOne({ _id: resumeId, studentId: req.user._id });
      if (doc) {
        doc.latestAnalysis = analysis;
        doc.analysisHistory = [
          ...(Array.isArray(doc.analysisHistory) ? doc.analysisHistory : []),
          {
            score: analysis.estimatedAtsScore,
            analysedAt: analysis.analysedAt,
            targetRole: String(targetRole || doc.targetRole || ''),
            issueCount: analysis.issues.length,
          },
        ].slice(-25);
        await doc.save();
      }
    }

    return res.json({ success: true, analysis });
  } catch (error) {
    console.error('AI RESUME ANALYSIS ERROR:', error.message);
    return res.status(error.statusCode || 502).json({ success: false, message: error.message || 'AI resume analysis failed.' });
  }
});

router.post('/ai/reference', async (req, res) => {
  try {
    const { resumeId, resumeData, analysisResult, targetRole } = req.body || {};
    if (!resumeData) {
      return res.status(400).json({ success: false, message: 'Original resume data is required.' });
    }
    const studentProfile = await StudentProfile.findOne({ user: req.user._id }).lean().catch(() => null);
    const result = await generateReferenceResumeWithGemini({
      resumeData,
      analysisResult,
      studentProfile,
      user: req.user,
      targetRole,
    });

    if (resumeId && mongoose.isValidObjectId(resumeId)) {
      await ResumeStudioDocument.updateOne(
        { _id: resumeId, studentId: req.user._id },
        { $set: { referenceResumeData: result } }
      ).catch(() => {});
    }

    return res.json({ success: true, ...result });
  } catch (error) {
    console.error('AI REFERENCE RESUME ERROR:', error.message);
    return res.status(error.statusCode || 502).json({ success: false, message: error.message || 'Unable to generate AI reference resume.' });
  }
});

router.post('/ai/generate', async (req, res) => {
  try {
    const { profileData, targetRole } = req.body || {};
    if (!String(targetRole || '').trim()) {
      return res.status(400).json({ success: false, message: 'Please select or enter a target career goal.' });
    }
    const dbProfile = await StudentProfile.findOne({ user: req.user._id }).lean().catch(() => ({}));
    const mergedProfile = { ...(dbProfile || {}), ...(profileData || {}) };
    const result = await generateResumeFromProfileWithGemini({
      profileData: mergedProfile,
      user: req.user,
      targetRole: String(targetRole).trim(),
    });
    return res.json({ success: true, ...result });
  } catch (error) {
    console.error('AI RESUME GENERATE ERROR:', error.message);
    return res.status(error.statusCode || 502).json({ success: false, message: error.message || 'Unable to generate resume with AI.' });
  }
});

router.post('/ai/regenerate-section', async (req, res) => {
  try {
    const { resumeData, sectionKey, targetRole, instruction } = req.body || {};
    if (!resumeData || !sectionKey) {
      return res.status(400).json({ success: false, message: 'Resume data and section key are required.' });
    }
    const result = await regenerateSectionWithGemini({ resumeData, sectionKey, targetRole, instruction });
    return res.json({ success: true, ...result });
  } catch (error) {
    console.error('AI REGENERATE SECTION ERROR:', error.message);
    return res.status(error.statusCode || 502).json({ success: false, message: error.message || 'Unable to regenerate section.' });
  }
});

router.post('/ai/match-jd', async (req, res) => {
  try {
    const { resumeData, jobDescription } = req.body || {};
    if (!resumeData || String(jobDescription || '').trim().length < 20) {
      return res.status(400).json({
        success: false,
        message: 'Provide your resume and a job description (at least 20 characters).',
      });
    }
    const match = await matchJobDescriptionWithGemini({ resumeData, jobDescription });
    return res.json({ success: true, match });
  } catch (error) {
    console.error('AI JD MATCH ERROR:', error.message);
    return res.status(error.statusCode || 502).json({ success: false, message: error.message || 'Job description matching failed.' });
  }
});

router.post('/ai/skill-gap', async (req, res) => {
  try {
    const { resumeData, targetRole } = req.body || {};
    if (!resumeData) {
      return res.status(400).json({ success: false, message: 'Resume data is required.' });
    }
    const roadmap = await getSkillGapRoadmapWithGemini({ resumeData, targetRole });
    return res.json({ success: true, roadmap });
  } catch (error) {
    console.error('AI SKILL GAP ERROR:', error.message);
    return res.status(error.statusCode || 502).json({ success: false, message: error.message || 'Skill gap roadmap failed.' });
  }
});

router.post('/ai/interview-questions', async (req, res) => {
  try {
    const { resumeData, targetRole } = req.body || {};
    if (!resumeData) {
      return res.status(400).json({ success: false, message: 'Resume data is required.' });
    }
    const result = await generateResumeInterviewQuestionsWithGemini({ resumeData, targetRole });
    return res.json({ success: true, ...result });
  } catch (error) {
    console.error('AI INTERVIEW QUESTIONS ERROR:', error.message);
    return res.status(error.statusCode || 502).json({ success: false, message: error.message || 'Unable to generate resume-based interview questions.' });
  }
});

router.post('/ai/polish-bullet', async (req, res) => {
  try {
    const { text, fieldLabel, context, targetRole } = req.body || {};
    if (!String(text || '').trim()) {
      return res.status(400).json({ success: false, message: 'Enter text in this field before polishing.' });
    }
    const result = await polishBulletWithGemini({ text, fieldLabel, context, targetRole });
    return res.json({ success: true, ...result });
  } catch (error) {
    console.error('AI BULLET POLISH ERROR:', error.message);
    return res.status(error.statusCode || 502).json({ success: false, message: error.message || 'Unable to polish bullet point.' });
  }
});

module.exports = router;
