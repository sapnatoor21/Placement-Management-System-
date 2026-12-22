const express = require("express");
const unifiedAuth = require("../middleware/unifiedAuth");
const allowRoles = require("../middleware/roleMiddleware");
const { createRateLimiter } = require("../utils/rateLimiter");
const {
  findAll,
  findOne,
  findById,
  createDoc,
  updateById,
  deleteById,
} = require("../utils/dualStore");
const {
  getExecutionProviderConfig,
  getSupportedCodingLanguages,
  resolveExecutionLanguage,
  checkExecutionHealth,
  executeCode,
  evaluateCodingTestCases,
} = require("../utils/codeExecutionService");
const { analyzeCodeWithGemini, getAiConfigStatus, getGeminiConfigStatus } = require("../utils/geminiClient");
const { DEFAULT_CODING_PROBLEMS } = require("../utils/codingLabDefaults");

const router = express.Router();

const execRateLimit = createRateLimiter({
  windowMs: 60_000,
  max: 30,
  message: "Execution rate limit reached. Please wait a minute before running again.",
});
const aiRateLimit = createRateLimiter({
  windowMs: 60_000,
  max: 15,
  message: "AI Code Analyser rate limit reached. Please wait a minute.",
});

let seedingPromise = null;
async function ensureDefaultProblems() {
  if (seedingPromise) return seedingPromise;
  seedingPromise = (async () => {
    const existing = await findAll("codingProblems", {});
    if (existing.length > 0) return;
    for (const p of DEFAULT_CODING_PROBLEMS) {
      await createDoc("codingProblems", p);
    }
  })().finally(() => {
    seedingPromise = null;
  });
  return seedingPromise;
}

function sanitizeProblemForStudent(problem) {
  if (!problem) return null;
  return {
    _id: problem._id,
    slug: problem.slug,
    title: problem.title,
    difficulty: problem.difficulty,
    topic: problem.topic,
    tags: problem.tags || [],
    description: problem.description,
    inputFormat: problem.inputFormat || "",
    outputFormat: problem.outputFormat || "",
    constraints: problem.constraints || [],
    supportedLanguages: Array.from(
      new Set([...(problem.supportedLanguages || ["python", "java", "c", "cpp", "javascript"]), "c"])
    ),
    starterCode: problem.starterCode || {},
    sampleTestCases: (problem.sampleTestCases || []).map((tc) => ({
      input: tc.input || "",
      expectedOutput: tc.expectedOutput || "",
      explanation: tc.explanation || "",
      isHidden: false,
    })),
    hiddenTestCount: Array.isArray(problem.hiddenTestCases) ? problem.hiddenTestCases.length : 0,
    timeLimitSec: problem.timeLimitSec || 2,
    memoryLimitKb: problem.memoryLimitKb || 128000,
    marks: problem.marks || 100,
    isPublished: problem.isPublished !== false,
    createdAt: problem.createdAt,
  };
}

function getEffectiveUserId(req) {
  return String(req.user?._id || req.userId || "");
}

function getUserRole(req) {
  return String(req.user?.role || req.userRole || "").toLowerCase();
}

function isStaff(req) {
  const r = getUserRole(req);
  return r === "admin" || r === "recruiter";
}

function sanitizeTestResultsForStudent(results = []) {
  return (Array.isArray(results) ? results : []).map((r) => ({
    index: r.index,
    isHidden: Boolean(r.isHidden),
    passed: Boolean(r.passed),
    status: r.status || "Pending",
    time: r.time || null,
    memory: r.memory || null,
    input: r.isHidden ? "[Hidden]" : r.input,
    expectedOutput: r.isHidden ? "[Hidden]" : r.expectedOutput,
    stdout: r.isHidden ? undefined : r.stdout,
    stderr: r.isHidden ? (r.stderr ? "Runtime error on hidden test case." : "") : r.stderr,
    compileOutput: r.compileOutput || "",
  }));
}

async function finalizeAssessmentResult(assessment, result, reason = "submitted") {
  if (!result || result.status === "submitted" || result.status === "auto_submitted") {
    return result;
  }
  const problems = await findAll("codingProblems", {});
  const problemMap = new Map(problems.map((p) => [String(p._id), p]));
  const ids = Array.isArray(assessment?.problemIds) ? assessment.problemIds.map(String) : [];
  const maxScore = ids.reduce((sum, id) => sum + Number(problemMap.get(id)?.marks || 100), 0) || Number(assessment?.totalMarks || 100);
  const scoreMap = result.problemScores || {};
  const totalScore = Object.values(scoreMap).reduce((sum, s) => sum + Number(s || 0), 0);
  const percentage = maxScore > 0 ? Math.min(100, Math.round((totalScore / maxScore) * 100)) : 0;

  const updated = await updateById("assessmentResults", result._id, {
    status: reason === "submitted" ? "submitted" : "auto_submitted",
    submittedAt: new Date().toISOString(),
    totalScore,
    maxScore,
    percentage,
    submissionReason: reason,
  });

  await createDoc("assessmentActivityLogs", {
    assessmentId: String(assessment._id),
    resultId: String(result._id),
    studentId: String(result.studentId),
    eventType: reason === "submitted" ? "submitted" : "auto_submitted",
    detail: `Assessment finalized (${reason}). Score: ${totalScore}/${maxScore}.`,
    timestamp: new Date().toISOString(),
  });

  return updated;
}

// ==================== PUBLIC CONFIG / STATUS (AUTH REQUIRED) ====================
router.use(unifiedAuth);

router.get("/config", async (_req, res) => {
  await ensureDefaultProblems();
  const cfg = getExecutionProviderConfig();
  const aiStatus = getAiConfigStatus();
  const geminiStatus = getGeminiConfigStatus();
  res.json({
    success: true,
    executionConfigured: cfg.configured,
    executionProvider: cfg.primaryProvider,
    executionProviderLabel: cfg.primaryLabel,
    fallbackEnabled: false,
    onlineCompilerConfigured: cfg.onlineCompiler.configured,
    onlineCompilerStatus: cfg.onlineCompiler.status,
    judge0Configured: cfg.configured,
    judge0Mode: "onlinecompiler",
    judge0Provider: cfg.primaryLabel,
    judge0BaseUrl: cfg.onlineCompiler.apiUrl,
    languages: cfg.languages,
    aiConfigured: aiStatus.configured,
    aiActiveProvider: aiStatus.activeProvider,
    aiActiveModel: aiStatus.activeModel,
    geminiConfigured: geminiStatus.configured,
    geminiStatus: geminiStatus.status,
    geminiModel: geminiStatus.model,
    geminiKeySource: geminiStatus.keySource,
    disclaimer: "Code executes remotely in isolated OnlineCompiler.io sandboxes (never inside the application server).",
  });
});

router.get("/status", async (_req, res) => {
  const health = await checkExecutionHealth();
  res.json({ success: true, ...health });
});

// ==================== PROBLEMS ====================
router.get("/problems", async (req, res) => {
  try {
    await ensureDefaultProblems();
    const { difficulty, topic, search } = req.query;
    let problems = await findAll("codingProblems", {}, { sort: { createdAt: 1 } });

    if (!isStaff(req)) {
      problems = problems.filter((p) => p.isPublished !== false);
    }
    if (difficulty && difficulty !== "All") {
      problems = problems.filter((p) => p.difficulty === difficulty);
    }
    if (topic && topic !== "All") {
      problems = problems.filter((p) => String(p.topic || "").toLowerCase() === String(topic).toLowerCase());
    }
    if (search) {
      const q = String(search).toLowerCase();
      problems = problems.filter(
        (p) =>
          String(p.title || "").toLowerCase().includes(q) ||
          String(p.topic || "").toLowerCase().includes(q) ||
          (p.tags || []).some((t) => String(t).toLowerCase().includes(q))
      );
    }

    const uid = getEffectiveUserId(req);
    const mySubs = await findAll("codingSubmissions", { studentId: uid });
    const solvedSet = new Set(mySubs.filter((s) => s.verdict === "Accepted").map((s) => String(s.problemId)));
    const attemptedSet = new Set(mySubs.map((s) => String(s.problemId)));

    const payload = problems.map((p) => {
      const base = isStaff(req) ? p : sanitizeProblemForStudent(p);
      return {
        ...base,
        solved: solvedSet.has(String(p._id)) || solvedSet.has(String(p.slug)),
        attempted: attemptedSet.has(String(p._id)) || attemptedSet.has(String(p.slug)),
      };
    });

    res.json({ success: true, problems: payload });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message || "Failed to load coding problems." });
  }
});

router.get("/problems/:id", async (req, res) => {
  try {
    await ensureDefaultProblems();
    let problem = await findById("codingProblems", req.params.id);
    if (!problem) {
      problem = await findOne("codingProblems", { slug: req.params.id });
    }
    if (!problem) {
      return res.status(404).json({ success: false, message: "Problem not found." });
    }
    if (!isStaff(req) && problem.isPublished === false) {
      return res.status(403).json({ success: false, message: "This problem is not published." });
    }
    return res.json({
      success: true,
      problem: isStaff(req) ? problem : sanitizeProblemForStudent(problem),
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message || "Unable to fetch problem." });
  }
});

router.post("/problems", allowRoles("admin", "recruiter"), async (req, res) => {
  try {
    const body = req.body || {};
    if (!String(body.title || "").trim() || !String(body.description || "").trim()) {
      return res.status(400).json({ success: false, message: "Title and description are required." });
    }
    const slug = String(body.slug || body.title)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 80) || `problem-${Date.now()}`;

    const sampleTestCases = Array.isArray(body.sampleTestCases)
      ? body.sampleTestCases
          .filter((tc) => tc && (tc.input !== undefined || tc.expectedOutput !== undefined))
          .map((tc) => ({
            input: String(tc.input ?? ""),
            expectedOutput: String(tc.expectedOutput ?? ""),
            explanation: String(tc.explanation ?? ""),
            isHidden: false,
          }))
      : [];

    const hiddenTestCases = Array.isArray(body.hiddenTestCases)
      ? body.hiddenTestCases
          .filter((tc) => tc && (tc.input !== undefined || tc.expectedOutput !== undefined))
          .map((tc) => ({
            input: String(tc.input ?? ""),
            expectedOutput: String(tc.expectedOutput ?? ""),
            explanation: "",
            isHidden: true,
          }))
      : [];

    const doc = await createDoc("codingProblems", {
      slug,
      title: String(body.title).trim().slice(0, 160),
      difficulty: ["Easy", "Medium", "Hard"].includes(body.difficulty) ? body.difficulty : "Easy",
      topic: String(body.topic || "General").trim(),
      tags: Array.isArray(body.tags) ? body.tags.map(String).filter(Boolean) : [],
      description: String(body.description).trim(),
      inputFormat: String(body.inputFormat || ""),
      outputFormat: String(body.outputFormat || ""),
      constraints: Array.isArray(body.constraints) ? body.constraints.map(String).filter(Boolean) : [],
      supportedLanguages: Array.isArray(body.supportedLanguages) && body.supportedLanguages.length
        ? body.supportedLanguages
        : ["python", "java", "c", "cpp", "javascript"],
      starterCode: body.starterCode || {},
      sampleTestCases,
      hiddenTestCases,
      timeLimitSec: Math.max(1, Math.min(10, Number(body.timeLimitSec) || 2)),
      memoryLimitKb: Math.max(32000, Math.min(512000, Number(body.memoryLimitKb) || 128000)),
      marks: Math.max(10, Number(body.marks) || 100),
      isPublished: body.isPublished !== false,
      createdBy: getEffectiveUserId(req),
    });

    res.status(201).json({ success: true, problem: doc });
  } catch (err) {
    res.status(400).json({ success: false, message: err.message || "Failed to create problem." });
  }
});

router.patch("/problems/:id", allowRoles("admin", "recruiter"), async (req, res) => {
  try {
    const existing = await findById("codingProblems", req.params.id);
    if (!existing) return res.status(404).json({ success: false, message: "Problem not found." });
    const body = req.body || {};
    const patch = {};
    for (const field of [
      "title",
      "difficulty",
      "topic",
      "tags",
      "description",
      "inputFormat",
      "outputFormat",
      "constraints",
      "supportedLanguages",
      "starterCode",
      "timeLimitSec",
      "memoryLimitKb",
      "marks",
      "isPublished",
    ]) {
      if (body[field] !== undefined) patch[field] = body[field];
    }
    if (Array.isArray(body.sampleTestCases)) {
      patch.sampleTestCases = body.sampleTestCases.map((tc) => ({
        input: String(tc.input ?? ""),
        expectedOutput: String(tc.expectedOutput ?? ""),
        explanation: String(tc.explanation ?? ""),
        isHidden: false,
      }));
    }
    if (Array.isArray(body.hiddenTestCases)) {
      patch.hiddenTestCases = body.hiddenTestCases.map((tc) => ({
        input: String(tc.input ?? ""),
        expectedOutput: String(tc.expectedOutput ?? ""),
        explanation: "",
        isHidden: true,
      }));
    }
    const updated = await updateById("codingProblems", existing._id, patch);
    res.json({ success: true, problem: updated });
  } catch (err) {
    res.status(400).json({ success: false, message: err.message || "Failed to update problem." });
  }
});

router.delete("/problems/:id", allowRoles("admin", "recruiter"), async (req, res) => {
  const deleted = await deleteById("codingProblems", req.params.id);
  if (!deleted) return res.status(404).json({ success: false, message: "Problem not found." });
  res.json({ success: true });
});

// ==================== CODE EXECUTION (RUN SAMPLE / CUSTOM STDIN) ====================
router.post("/run", execRateLimit, async (req, res) => {
  try {
    const { problemId, language = "javascript", languageId, sourceCode, stdin = "", useSamples = false } = req.body || {};
    if (!String(sourceCode || "").trim()) {
      return res.status(400).json({ success: false, message: "Source code is required." });
    }
    if (String(sourceCode).length > 50000) {
      return res.status(400).json({ success: false, message: "Source code exceeds 50,000 characters limit." });
    }

    if (String(stdin || "").length > 10000) {
      return res.status(400).json({ success: false, message: "Custom input exceeds 10,000 characters limit." });
    }

    const resolved = resolveExecutionLanguage(language || languageId);
    if (!resolved.valid) {
      const supportedNames = getSupportedCodingLanguages().map((l) => l.label).join(", ");
      return res.status(400).json({
        success: false,
        message: `Unsupported language. Supported: ${supportedNames}.`,
      });
    }

    const cfg = getExecutionProviderConfig();
    if (!cfg.configured) {
      return res.status(503).json({
        success: false,
        code: "EXECUTION_NOT_CONFIGURED",
        message: "No code execution service is currently configured on this server.",
      });
    }

    let problem = null;
    if (problemId) {
      problem = (await findById("codingProblems", problemId)) || (await findOne("codingProblems", { slug: problemId }));
    }

    if (useSamples && problem && Array.isArray(problem.sampleTestCases) && problem.sampleTestCases.length > 0) {
      const evaluation = await evaluateCodingTestCases({
        sourceCode,
        language,
        languageId: resolved.judge0Id || languageId,
        testCases: problem.sampleTestCases.map((tc) => ({ ...tc, isHidden: false })),
        cpuTimeLimit: problem.timeLimitSec || 2,
        memoryLimit: problem.memoryLimitKb || 128000,
      });
      return res.json({
        success: true,
        mode: "samples",
        provider: evaluation.provider || cfg.primaryProvider,
        fallbackUsed: Boolean(evaluation.fallbackUsed),
        status: evaluation.overallStatus,
        passedCount: evaluation.passedCount,
        totalCount: evaluation.totalCount,
        maxTimeMs: evaluation.maxTimeMs,
        maxMemoryKb: evaluation.maxMemoryKb,
        results: evaluation.results,
        note: "Sample test check only — click Submit to grade against hidden test cases.",
      });
    }

    const result = await executeCode({
      sourceCode,
      language,
      languageId: resolved.judge0Id || languageId,
      stdin: String(stdin || ""),
      cpuTimeLimit: problem?.timeLimitSec || 2,
      memoryLimit: problem?.memoryLimitKb || 128000,
    });

    return res.json({
      success: true,
      mode: "custom",
      provider: result.provider || cfg.primaryProvider,
      compiler: result.compiler || resolved.compilerId || undefined,
      fallbackUsed: Boolean(result.fallbackUsed),
      status: result.normalizedStatus || result.status?.description || "Completed",
      result: {
        status: result.normalizedStatus || result.status?.description || "Completed",
        stdout: result.stdout || "",
        stderr: result.stderr || "",
        compileOutput: result.compile_output || result.compileOutput || "",
        exitCode: result.exitCode ?? result.exit_code ?? null,
        signal: result.signal ?? null,
        truncated: Boolean(result.truncated),
        time: result.time || null,
        memory: result.memory || null,
      },
    });
  } catch (err) {
    return res.status(err.status || 502).json({
      success: false,
      errorCode: err.code || undefined,
      retryable: Boolean(err.retryable),
      message: err.message || "Code execution failed.",
    });
  }
});

// ==================== CODE SUBMIT (STRICTLY HIDDEN + ALL TEST CASES) ====================
router.post("/submit", execRateLimit, async (req, res) => {
  try {
    const { problemId, language = "javascript", languageId, sourceCode, assessmentId = null } = req.body || {};
    if (!problemId || !String(sourceCode || "").trim()) {
      return res.status(400).json({ success: false, message: "Problem ID and source code are required." });
    }
    const resolved = resolveExecutionLanguage(language || languageId);
    if (!resolved.valid) {
      return res.status(400).json({ success: false, message: "Unsupported programming language." });
    }

    const problem =
      (await findById("codingProblems", problemId)) ||
      (await findOne("codingProblems", { slug: problemId }));
    if (!problem) {
      return res.status(404).json({ success: false, message: "Coding problem not found." });
    }

    // If part of an assessment, enforce server-side timing
    let assessment = null;
    let activeResult = null;
    const uid = getEffectiveUserId(req);
    if (assessmentId) {
      assessment = await findById("codingAssessments", assessmentId);
      if (!assessment) return res.status(404).json({ success: false, message: "Assessment not found." });
      activeResult = await findOne("assessmentResults", {
        assessmentId: String(assessment._id),
        studentId: uid,
      });
      if (!activeResult || activeResult.status !== "in_progress") {
        return res.status(400).json({ success: false, message: "No active assessment attempt found." });
      }
      if (new Date(activeResult.expiresAt).getTime() <= Date.now()) {
        await finalizeAssessmentResult(assessment, activeResult, "time_expired");
        return res.status(403).json({
          success: false,
          code: "ASSESSMENT_EXPIRED",
          message: "Assessment time has expired. Your attempt has been automatically submitted.",
        });
      }
    }

    if (String(sourceCode).length > 50000) {
      return res.status(400).json({ success: false, message: "Source code exceeds 50,000 characters limit." });
    }

    const cfg = getExecutionProviderConfig();
    if (!cfg.configured) {
      return res.status(503).json({
        success: false,
        code: "EXECUTION_NOT_CONFIGURED",
        message: "No code execution service is currently configured on this server.",
      });
    }

    const hiddenCases = (problem.hiddenTestCases || []).map((tc) => ({ ...tc, isHidden: true }));
    if (hiddenCases.length === 0) {
      return res.status(422).json({
        success: false,
        message: "This problem has no hidden test cases configured yet. Cannot issue an Accepted verdict.",
      });
    }

    const sampleCases = (problem.sampleTestCases || []).map((tc) => ({ ...tc, isHidden: false }));
    const allCases = [...sampleCases, ...hiddenCases];

    const evaluation = await evaluateCodingTestCases({
      sourceCode,
      language,
      languageId: resolved.judge0Id || languageId,
      testCases: allCases,
      cpuTimeLimit: problem.timeLimitSec || 2,
      memoryLimit: problem.memoryLimitKb || 128000,
    });

    const earnedScore =
      allCases.length > 0
        ? Math.round((evaluation.passedCount / allCases.length) * Number(problem.marks || 100))
        : 0;

    const firstCompile = evaluation.results.find((r) => r.compileOutput)?.compileOutput || "";
    const firstStderr = evaluation.results.find((r) => r.stderr)?.stderr || "";

    const submission = await createDoc("codingSubmissions", {
      studentId: uid,
      studentName: req.user?.name || "Student",
      problemId: String(problem._id),
      problemTitle: problem.title,
      difficulty: problem.difficulty,
      assessmentId: assessment ? String(assessment._id) : null,
      mode: assessment ? "assessment" : "practice",
      language: String(language || "javascript"),
      languageId: resolved.judge0Id || 0,
      executionProvider: evaluation.provider || cfg.primaryProvider,
      sourceCode: String(sourceCode).slice(0, 50000),
      status: "Evaluated",
      verdict: evaluation.overallStatus,
      passedCount: evaluation.passedCount,
      totalCount: evaluation.totalCount,
      score: earnedScore,
      testCaseResults: sanitizeTestResultsForStudent(evaluation.results),
      stdout: evaluation.results.find((r) => !r.isHidden && r.stdout)?.stdout || "",
      stderr: firstStderr,
      compileOutput: firstCompile,
      time: evaluation.maxTimeMs ? `${evaluation.maxTimeMs} ms` : "",
      memory: evaluation.maxMemoryKb || null,
    });

    if (assessment && activeResult) {
      const scoreMap = { ...(activeResult.problemScores || {}) };
      const prev = Number(scoreMap[String(problem._id)] || 0);
      if (earnedScore > prev) scoreMap[String(problem._id)] = earnedScore;
      const submissionsArr = Array.isArray(activeResult.submissions) ? [...activeResult.submissions] : [];
      submissionsArr.push({
        submissionId: String(submission._id),
        problemId: String(problem._id),
        language: submission.language,
        verdict: submission.verdict,
        score: earnedScore,
        passedCount: evaluation.passedCount,
        totalCount: evaluation.totalCount,
        submittedAt: new Date().toISOString(),
      });
      await updateById("assessmentResults", activeResult._id, {
        problemScores: scoreMap,
        submissions: submissionsArr,
      });
    }

    return res.status(201).json({
      success: true,
      submission: {
        ...submission,
        testCaseResults: sanitizeTestResultsForStudent(submission.testCaseResults),
      },
    });
  } catch (err) {
    return res.status(err.status || 502).json({
      success: false,
      errorCode: err.code || undefined,
      retryable: Boolean(err.retryable),
      message: err.message || "Submission evaluation failed.",
    });
  }
});

// ==================== AI CODE ANALYSER (GEMINI) ====================
router.post("/analyse", aiRateLimit, async (req, res) => {
  try {
    const {
      code = "",
      language = "javascript",
      action = "analyse",
      explainLanguage = "en",
      problemId = "",
      problemDescription: customPrompt = "",
      stderr = "",
      compileOutput = "",
    } = req.body || {};

    const isGenerate = action === "generate-solution";
    if (!isGenerate && !String(code || "").trim()) {
      return res.status(400).json({ success: false, message: "Paste or write code before running AI analysis." });
    }
    if (isGenerate && !String(code || "").trim() && !problemId && !String(customPrompt || "").trim()) {
      return res.status(400).json({
        success: false,
        message: "Provide a coding question or select a problem before generating a solution.",
      });
    }
    if (String(code).length > 30000) {
      return res.status(400).json({ success: false, message: "Code exceeds 30,000 characters limit for AI analysis." });
    }

    let problemTitle = "";
    let problemDescription = String(customPrompt || "").slice(0, 4000);
    if (problemId) {
      const problem =
        (await findById("codingProblems", problemId)) ||
        (await findOne("codingProblems", { slug: problemId }));
      if (problem) {
        problemTitle = problem.title;
        problemDescription = [
          problem.description,
          problem.inputFormat ? `Input Format: ${problem.inputFormat}` : "",
          problem.outputFormat ? `Output Format: ${problem.outputFormat}` : "",
          Array.isArray(problem.constraints) && problem.constraints.length
            ? `Constraints: ${problem.constraints.join("; ")}`
            : "",
        ]
          .filter(Boolean)
          .join("\n");
      }
    }

    const analysis = await analyzeCodeWithGemini({
      code,
      language,
      action,
      explainLanguage: explainLanguage === "hinglish" ? "hinglish" : "en",
      problemTitle,
      problemDescription,
      stderr: String(stderr || "").slice(0, 4000),
      compileOutput: String(compileOutput || "").slice(0, 4000),
    });

    return res.json({ success: true, analysis });
  } catch (err) {
    return res.status(err.status || 502).json({
      success: false,
      message: err.message || "AI code analysis failed.",
    });
  }
});

// ==================== SUBMISSIONS HISTORY & ANALYTICS ====================
router.get("/submissions", async (req, res) => {
  try {
    const uid = getEffectiveUserId(req);
    const { problemId, studentId } = req.query;
    const query = {};
    if (isStaff(req) && studentId) {
      query.studentId = String(studentId);
    } else if (!isStaff(req)) {
      query.studentId = uid;
    }
    if (problemId) query.problemId = String(problemId);

    const submissions = await findAll("codingSubmissions", query, { sort: { createdAt: -1 }, limit: 100 });
    res.json({
      success: true,
      submissions: submissions.map((s) => ({
        ...s,
        testCaseResults: sanitizeTestResultsForStudent(s.testCaseResults),
      })),
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message || "Failed to load submissions." });
  }
});

router.get("/submissions/:id", async (req, res) => {
  const sub = await findById("codingSubmissions", req.params.id);
  if (!sub) return res.status(404).json({ success: false, message: "Submission not found." });
  if (!isStaff(req) && String(sub.studentId) !== getEffectiveUserId(req)) {
    return res.status(403).json({ success: false, message: "Access denied." });
  }
  return res.json({
    success: true,
    submission: {
      ...sub,
      testCaseResults: sanitizeTestResultsForStudent(sub.testCaseResults),
    },
  });
});

router.get("/analytics", async (req, res) => {
  try {
    await ensureDefaultProblems();
    const uid = getEffectiveUserId(req);
    const scopeAll = isStaff(req) && req.query.scope === "cohort";
    const subs = await findAll("codingSubmissions", scopeAll ? {} : { studentId: uid }, { sort: { createdAt: -1 } });
    const problems = await findAll("codingProblems", {});
    const problemMap = new Map(problems.map((p) => [String(p._id), p]));

    const solvedSet = new Set();
    const difficultyCount = { Easy: 0, Medium: 0, Hard: 0 };
    const languageMap = {};
    const statusMap = {};
    const daySet = new Set();

    let acceptedCount = 0;
    let totalTimeMs = 0;
    let timedCount = 0;

    for (const s of subs) {
      const lang = s.language || "unknown";
      languageMap[lang] = (languageMap[lang] || 0) + 1;
      const v = s.verdict || s.status || "Pending";
      statusMap[v] = (statusMap[v] || 0) + 1;
      if (s.createdAt) {
        daySet.add(new Date(s.createdAt).toISOString().slice(0, 10));
      }
      if (s.time) {
        const num = parseFloat(String(s.time));
        if (Number.isFinite(num)) {
          totalTimeMs += num;
          timedCount += 1;
        }
      }
      if (v === "Accepted") {
        acceptedCount += 1;
        const pid = String(s.problemId);
        if (!solvedSet.has(pid)) {
          solvedSet.add(pid);
          const diff = s.difficulty || problemMap.get(pid)?.difficulty || "Easy";
          if (difficultyCount[diff] !== undefined) difficultyCount[diff] += 1;
        }
      }
    }

    // Streak calculation (consecutive days ending today/yesterday)
    let streak = 0;
    const cursor = new Date();
    for (let i = 0; i < 60; i += 1) {
      const iso = cursor.toISOString().slice(0, 10);
      if (daySet.has(iso)) {
        streak += 1;
        cursor.setDate(cursor.getDate() - 1);
      } else if (i === 0) {
        cursor.setDate(cursor.getDate() - 1);
      } else {
        break;
      }
    }

    const assessments = await findAll("assessmentResults", scopeAll ? {} : { studentId: uid });

    res.json({
      success: true,
      analytics: {
        totalSubmissions: subs.length,
        acceptedCount,
        failedCount: subs.length - acceptedCount,
        acceptanceRate: subs.length ? Math.round((acceptedCount / subs.length) * 100) : 0,
        solvedCount: solvedSet.size,
        totalProblems: problems.length,
        streakDays: streak,
        avgTimeMs: timedCount ? Math.round((totalTimeMs / timedCount) * 10) / 10 : null,
        difficultyBreakdown: [
          { name: "Easy", value: difficultyCount.Easy },
          { name: "Medium", value: difficultyCount.Medium },
          { name: "Hard", value: difficultyCount.Hard },
        ],
        languageBreakdown: Object.entries(languageMap).map(([name, count]) => ({ name, count })),
        verdictBreakdown: Object.entries(statusMap).map(([name, count]) => ({ name, count })),
        assessmentStats: {
          attempted: assessments.length,
          completed: assessments.filter((a) => a.status === "submitted" || a.status === "auto_submitted").length,
          avgPercentage: assessments.length
            ? Math.round(assessments.reduce((s, a) => s + Number(a.percentage || 0), 0) / assessments.length)
            : 0,
        },
        recentSubmissions: subs.slice(0, 12).map((s) => ({
          _id: s._id,
          problemId: s.problemId,
          problemTitle: s.problemTitle,
          difficulty: s.difficulty,
          language: s.language,
          verdict: s.verdict,
          score: s.score,
          passedCount: s.passedCount,
          totalCount: s.totalCount,
          time: s.time,
          createdAt: s.createdAt,
        })),
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message || "Failed to compute coding analytics." });
  }
});

// ==================== CODING ASSESSMENTS ====================
router.get("/assessments", async (req, res) => {
  try {
    await ensureDefaultProblems();
    const uid = getEffectiveUserId(req);
    let assessments = await findAll("codingAssessments", {}, { sort: { createdAt: -1 } });

    if (!isStaff(req)) {
      assessments = assessments.filter((a) => {
        if (a.status === "Draft") return false;
        const assigned = Array.isArray(a.assignedStudentIds) ? a.assignedStudentIds : [];
        return assigned.length === 0 || assigned.map(String).includes(uid);
      });
    }

    const myResults = await findAll("assessmentResults", isStaff(req) ? {} : { studentId: uid });
    const payload = assessments.map((a) => {
      const myRes = myResults.find((r) => String(r.assessmentId) === String(a._id) && String(r.studentId) === uid);
      return {
        ...a,
        myAttempt: myRes
          ? {
              _id: myRes._id,
              status: myRes.status,
              startedAt: myRes.startedAt,
              expiresAt: myRes.expiresAt,
              totalScore: a.showResultsToStudent || isStaff(req) ? myRes.totalScore : null,
              maxScore: myRes.maxScore,
              percentage: a.showResultsToStudent || isStaff(req) ? myRes.percentage : null,
              warningCount: myRes.warningCount,
            }
          : null,
        totalAttempts: isStaff(req) ? myResults.filter((r) => String(r.assessmentId) === String(a._id)).length : undefined,
      };
    });

    res.json({ success: true, assessments: payload });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message || "Failed to load assessments." });
  }
});

router.post("/assessments", allowRoles("admin", "recruiter"), async (req, res) => {
  try {
    const body = req.body || {};
    if (!String(body.title || "").trim()) {
      return res.status(400).json({ success: false, message: "Assessment title is required." });
    }
    const problemIds = Array.isArray(body.problemIds) ? body.problemIds.map(String).filter(Boolean) : [];
    if (problemIds.length === 0) {
      return res.status(400).json({ success: false, message: "Select at least one coding problem." });
    }

    const doc = await createDoc("codingAssessments", {
      title: String(body.title).trim().slice(0, 180),
      description: String(body.description || ""),
      companyName: String(body.companyName || ""),
      difficulty: ["Easy", "Medium", "Hard", "Mixed"].includes(body.difficulty) ? body.difficulty : "Mixed",
      problemIds,
      durationMinutes: Math.max(5, Math.min(300, Number(body.durationMinutes) || 60)),
      startDate: body.startDate || null,
      endDate: body.endDate || null,
      totalMarks: Math.max(10, Number(body.totalMarks) || problemIds.length * 100),
      assignedStudentIds: Array.isArray(body.assignedStudentIds) ? body.assignedStudentIds.map(String) : [],
      showResultsToStudent: body.showResultsToStudent !== false,
      security: {
        requireFullscreen: body.security?.requireFullscreen !== false,
        logTabSwitch: body.security?.logTabSwitch !== false,
        logWindowBlur: body.security?.logWindowBlur !== false,
        logCopyPaste: body.security?.logCopyPaste !== false,
        maxWarnings: Math.max(1, Math.min(50, Number(body.security?.maxWarnings) || 5)),
        autoSubmitOnLimit: body.security?.autoSubmitOnLimit !== false,
      },
      status: ["Draft", "Active", "Closed"].includes(body.status) ? body.status : "Active",
      createdBy: getEffectiveUserId(req),
      createdByName: req.user?.name || "Staff",
    });
    if (doc.status === "Active" && doc.assignedStudentIds?.length) {
      const { sendAssessmentInviteEmail } = require("../utils/emailService");
      for (const sid of doc.assignedStudentIds) {
        findById("users", sid)
          .then((stu) => {
            if (stu?.email) {
              return sendAssessmentInviteEmail({
                to: stu.email,
                studentName: stu.name || "Student",
                companyName: doc.companyName || "",
                title: doc.title,
                targetSkill: `${doc.difficulty} Coding (${doc.problemIds.length} problem${doc.problemIds.length === 1 ? "" : "s"})`,
                durationMinutes: doc.durationMinutes || 0,
                deadline: doc.endDate || "",
                kind: "coding",
                recipientId: stu._id,
                senderId: getEffectiveUserId(req),
                senderRole: req.user?.role || "recruiter",
                senderName: req.user?.name || doc.companyName || "Placement Cell",
              });
            }
          })
          .catch((err) => console.warn("CODING ASSESSMENT INVITE EMAIL SKIPPED:", err.message));
      }
    }
    res.status(201).json({ success: true, assessment: doc });
  } catch (err) {
    res.status(400).json({ success: false, message: err.message || "Failed to create assessment." });
  }
});

router.patch("/assessments/:id", allowRoles("admin", "recruiter"), async (req, res) => {
  const existing = await findById("codingAssessments", req.params.id);
  if (!existing) return res.status(404).json({ success: false, message: "Assessment not found." });
  const updated = await updateById("codingAssessments", existing._id, req.body || {});
  res.json({ success: true, assessment: updated });
});

router.post("/assessments/:id/start", allowRoles("student"), async (req, res) => {
  try {
    const assessment = await findById("codingAssessments", req.params.id);
    if (!assessment) return res.status(404).json({ success: false, message: "Assessment not found." });
    if (assessment.status !== "Active") {
      return res.status(400).json({ success: false, message: "This assessment is not currently active." });
    }
    if (assessment.endDate && new Date(assessment.endDate).getTime() < Date.now()) {
      return res.status(400).json({ success: false, message: "This assessment has closed." });
    }
    const uid = getEffectiveUserId(req);
    const assigned = Array.isArray(assessment.assignedStudentIds) ? assessment.assignedStudentIds : [];
    if (assigned.length > 0 && !assigned.map(String).includes(uid)) {
      return res.status(403).json({ success: false, message: "You are not assigned to this assessment." });
    }

    let attempt = await findOne("assessmentResults", { assessmentId: String(assessment._id), studentId: uid });
    if (!attempt) {
      if (!req.body?.consentAccepted) {
        return res.status(400).json({
          success: false,
          message: "Please review and accept the transparent browser monitoring consent before starting.",
        });
      }
      const startedAt = new Date();
      const expiresAt = new Date(startedAt.getTime() + Number(assessment.durationMinutes || 60) * 60_000);
      attempt = await createDoc("assessmentResults", {
        assessmentId: String(assessment._id),
        studentId: uid,
        studentName: req.user?.name || "Student",
        studentEmail: req.user?.email || "",
        status: "in_progress",
        consentAccepted: true,
        startedAt: startedAt.toISOString(),
        expiresAt: expiresAt.toISOString(),
        submissions: [],
        problemScores: {},
        totalScore: 0,
        maxScore: Number(assessment.totalMarks || 100),
        percentage: 0,
        warningCount: 0,
      });
      await createDoc("assessmentActivityLogs", {
        assessmentId: String(assessment._id),
        resultId: String(attempt._id),
        studentId: uid,
        eventType: "started",
        detail: "Student accepted monitoring consent and started assessment.",
        timestamp: startedAt.toISOString(),
      });
    } else if (attempt.status === "in_progress" && new Date(attempt.expiresAt).getTime() <= Date.now()) {
      attempt = await finalizeAssessmentResult(assessment, attempt, "time_expired");
    }

    const allProblems = await findAll("codingProblems", {});
    const assignedProblems = (assessment.problemIds || [])
      .map((pid) => allProblems.find((p) => String(p._id) === String(pid) || String(p.slug) === String(pid)))
      .filter(Boolean)
      .map(sanitizeProblemForStudent);

    const remainingSeconds = Math.max(
      0,
      Math.floor((new Date(attempt.expiresAt).getTime() - Date.now()) / 1000)
    );

    res.json({
      success: true,
      assessment,
      attempt,
      problems: assignedProblems,
      remainingSeconds,
      serverTime: new Date().toISOString(),
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message || "Unable to start assessment." });
  }
});

router.post("/assessments/:id/log-activity", allowRoles("student"), async (req, res) => {
  try {
    const assessment = await findById("codingAssessments", req.params.id);
    if (!assessment) return res.status(404).json({ success: false, message: "Assessment not found." });
    const uid = getEffectiveUserId(req);
    let attempt = await findOne("assessmentResults", { assessmentId: String(assessment._id), studentId: uid });
    if (!attempt || attempt.status !== "in_progress") {
      return res.json({ success: true, warningCount: attempt?.warningCount || 0, autoSubmitted: false });
    }

    const allowedEvents = ["tab_switch", "window_blur", "copy", "paste", "fullscreen_exit"];
    const eventType = allowedEvents.includes(req.body?.eventType) ? req.body.eventType : "tab_switch";
    const detail = String(req.body?.detail || "").slice(0, 240);

    await createDoc("assessmentActivityLogs", {
      assessmentId: String(assessment._id),
      resultId: String(attempt._id),
      studentId: uid,
      eventType,
      detail,
      timestamp: new Date().toISOString(),
    });

    const isWarningEvent = ["tab_switch", "window_blur", "fullscreen_exit", "paste"].includes(eventType);
    const nextWarnings = Number(attempt.warningCount || 0) + (isWarningEvent ? 1 : 0);
    attempt = await updateById("assessmentResults", attempt._id, { warningCount: nextWarnings });

    const maxWarnings = Number(assessment.security?.maxWarnings || 5);
    let autoSubmitted = false;
    if (assessment.security?.autoSubmitOnLimit && nextWarnings >= maxWarnings) {
      attempt = await finalizeAssessmentResult(assessment, attempt, "warning_threshold_exceeded");
      autoSubmitted = true;
    }

    res.json({
      success: true,
      warningCount: nextWarnings,
      maxWarnings,
      autoSubmitted,
      attempt: autoSubmitted ? attempt : undefined,
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message || "Failed to log activity." });
  }
});

router.post("/assessments/:id/submit", allowRoles("student"), async (req, res) => {
  try {
    const assessment = await findById("codingAssessments", req.params.id);
    if (!assessment) return res.status(404).json({ success: false, message: "Assessment not found." });
    const uid = getEffectiveUserId(req);
    const attempt = await findOne("assessmentResults", { assessmentId: String(assessment._id), studentId: uid });
    if (!attempt) return res.status(404).json({ success: false, message: "Assessment attempt not found." });

    const isExpired = new Date(attempt.expiresAt).getTime() <= Date.now();
    const finalized = await finalizeAssessmentResult(
      assessment,
      attempt,
      isExpired ? "time_expired" : "submitted"
    );

    res.json({
      success: true,
      result: assessment.showResultsToStudent
        ? finalized
        : { ...finalized, totalScore: null, percentage: null, problemScores: {} },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message || "Failed to submit assessment." });
  }
});

router.get("/assessments/:id/results", async (req, res) => {
  try {
    const assessment = await findById("codingAssessments", req.params.id);
    if (!assessment) return res.status(404).json({ success: false, message: "Assessment not found." });
    const uid = getEffectiveUserId(req);

    if (isStaff(req)) {
      const results = await findAll("assessmentResults", { assessmentId: String(assessment._id) }, { sort: { createdAt: -1 } });
      const logs = await findAll("assessmentActivityLogs", { assessmentId: String(assessment._id) }, { sort: { timestamp: -1 } });
      return res.json({ success: true, assessment, results, activityLogs: logs });
    }

    const mine = await findOne("assessmentResults", { assessmentId: String(assessment._id), studentId: uid });
    if (!mine) return res.status(404).json({ success: false, message: "No attempt found." });
    if (!assessment.showResultsToStudent) {
      return res.json({
        success: true,
        resultsHidden: true,
        result: { status: mine.status, submittedAt: mine.submittedAt, warningCount: mine.warningCount },
      });
    }
    return res.json({ success: true, result: mine });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message || "Failed to load assessment results." });
  }
});

// ==================== STUDENT SAVED CODE SNIPPETS (STRICT OWNER ISOLATION) ====================
router.get("/snippets", async (req, res) => {
  try {
    const uid = getEffectiveUserId(req);
    const snippets = await findAll("codingSnippets", { studentId: uid }, { sort: { updatedAt: -1 }, limit: 100 });
    return res.json({ success: true, snippets });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message || "Unable to load saved snippets." });
  }
});

router.post("/snippets", async (req, res) => {
  try {
    const uid = getEffectiveUserId(req);
    const body = req.body || {};
    const title = String(body.title || "").trim().slice(0, 140);
    const language = String(body.language || "python").trim().toLowerCase();
    const sourceCode = String(body.sourceCode || "");
    if (!title) return res.status(400).json({ success: false, message: "Snippet title is required." });
    if (!sourceCode.trim()) return res.status(400).json({ success: false, message: "Source code is required." });
    if (sourceCode.length > 50000) return res.status(400).json({ success: false, message: "Source code exceeds 50,000 characters." });
    const resolved = resolveExecutionLanguage(language);
    if (!resolved.valid) return res.status(400).json({ success: false, message: "Unsupported language." });

    const snippet = await createDoc("codingSnippets", {
      studentId: uid,
      title,
      language,
      sourceCode,
      stdin: String(body.stdin || "").slice(0, 10000),
      lastStatus: String(body.lastStatus || "").slice(0, 80),
      lastOutput: String(body.lastOutput || "").slice(0, 10000),
      lastError: String(body.lastError || "").slice(0, 10000),
      lastRunAt: body.lastRunAt ? new Date(body.lastRunAt).toISOString() : null,
    });
    return res.status(201).json({ success: true, snippet });
  } catch (err) {
    return res.status(400).json({ success: false, message: err.message || "Unable to save code snippet." });
  }
});

router.patch("/snippets/:id", async (req, res) => {
  try {
    const uid = getEffectiveUserId(req);
    const existing = await findById("codingSnippets", req.params.id);
    if (!existing) return res.status(404).json({ success: false, message: "Snippet not found." });
    if (String(existing.studentId) !== uid) {
      return res.status(403).json({ success: false, message: "Access denied. You can only modify your own snippets." });
    }
    const body = req.body || {};
    const patch = {};
    if (body.title !== undefined) patch.title = String(body.title).trim().slice(0, 140) || existing.title;
    if (body.language !== undefined) {
      const lang = String(body.language).trim().toLowerCase();
      if (!resolveExecutionLanguage(lang).valid) {
        return res.status(400).json({ success: false, message: "Unsupported language." });
      }
      patch.language = lang;
    }
    if (body.sourceCode !== undefined) {
      const src = String(body.sourceCode);
      if (src.length > 50000) return res.status(400).json({ success: false, message: "Source code exceeds 50,000 characters." });
      patch.sourceCode = src;
    }
    if (body.stdin !== undefined) patch.stdin = String(body.stdin).slice(0, 10000);
    if (body.lastStatus !== undefined) patch.lastStatus = String(body.lastStatus).slice(0, 80);
    if (body.lastOutput !== undefined) patch.lastOutput = String(body.lastOutput).slice(0, 10000);
    if (body.lastError !== undefined) patch.lastError = String(body.lastError).slice(0, 10000);
    if (body.lastRunAt !== undefined) patch.lastRunAt = body.lastRunAt ? new Date(body.lastRunAt).toISOString() : null;

    const updated = await updateById("codingSnippets", existing._id, patch);
    return res.json({ success: true, snippet: updated });
  } catch (err) {
    return res.status(400).json({ success: false, message: err.message || "Unable to update snippet." });
  }
});

router.delete("/snippets/:id", async (req, res) => {
  try {
    const uid = getEffectiveUserId(req);
    const existing = await findById("codingSnippets", req.params.id);
    if (!existing) return res.status(404).json({ success: false, message: "Snippet not found." });
    if (String(existing.studentId) !== uid) {
      return res.status(403).json({ success: false, message: "Access denied. You can only delete your own snippets." });
    }
    await deleteById("codingSnippets", existing._id);
    return res.json({ success: true });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message || "Unable to delete snippet." });
  }
});

module.exports = router;
