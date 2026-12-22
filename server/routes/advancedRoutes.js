const express = require("express");

const router = express.Router();

const authMiddleware = require("../middleware/authMiddleware");
const MockInterviewEvaluation = require("../models/MockInterviewEvaluation");
const CodingSubmission = require("../models/CodingSubmission");
const { generateAIJson, evaluateMockInterviewAnswer } = require("../utils/geminiClient");
const { executeCode, resolveExecutionLanguage } = require("../utils/codeExecutionService");

function getUserId(req) {
  return req.user?._id || req.user?.id || req.user?.userId || null;
}

const { createRateLimiter } = require("../utils/rateLimiter");
const publicAiLimit = createRateLimiter({
  windowMs: 60_000,
  max: 15,
  message: "AI Career Helper rate limit reached. Please wait a minute before asking again.",
});
const authAiLimit = createRateLimiter({
  windowMs: 60_000,
  max: 20,
  message: "AI rate limit reached. Please wait a minute before trying again.",
});

// 1. AI CAREER HELPER
router.post("/ask-ai", publicAiLimit, async (req, res) => {
  try {
    const question =
      req.body?.question || req.body?.prompt || req.body?.message || "";

    if (!question.trim()) {
      return res.status(400).json({
        success: false,
        message: "Please enter a question.",
      });
    }
    if (String(question).length > 2000) {
      return res.status(400).json({
        success: false,
        message: "Question exceeds 2,000 characters limit.",
      });
    }

    const systemPrompt = `You are the AI Career Helper for the Placement Management System.
Help college students with placement preparation, resumes, interviews, aptitude, technical concepts, and career planning.
Give practical, clear, structured answers in simple English. Do not invent company vacancies or statistics.
Return valid JSON:
{
  "answer": "Your complete helpful answer",
  "suggestions": ["First related suggestion", "Second related suggestion", "Third related suggestion"]
}`;

    const metaRes = await generateAIJson(systemPrompt, question.trim(), undefined, {
      returnMeta: true,
    });
    const result = metaRes.parsed || {};

    return res.status(200).json({
      success: true,
      answer: result.answer || result.response || result.feedback || "",
      suggestions: Array.isArray(result.suggestions) ? result.suggestions : [],
      aiMeta: {
        provider: metaRes.provider,
        model: metaRes.model,
        latencyMs: metaRes.latencyMs,
        usage: metaRes.usage || null,
      },
      data: result,
    });
  } catch (error) {
    console.error("Home AI helper failed:", error.message);
    return res.status(error.statusCode || 502).json({
      success: false,
      message: error.message || "AI Career Helper is temporarily unavailable.",
    });
  }
});

// 2. MOCK INTERVIEW EVALUATION
router.post("/mock-interview/evaluate", authMiddleware, authAiLimit, async (req, res) => {
  try {
    const userId = getUserId(req);
    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "User authentication required.",
      });
    }

    const { question, answer, role, interviewType, category } = req.body;
    if (!question || !answer) {
      return res.status(400).json({
        success: false,
        message: "Question and answer are required.",
      });
    }

    const result = await evaluateMockInterviewAnswer({
      question,
      answer,
      role,
      interviewType,
      category,
    });

    try {
      await MockInterviewEvaluation.create({
        studentId: userId,
        question,
        answer,
        category:
          (interviewType || category || "technical").toLowerCase().includes("hr") ||
          (interviewType || category || "").toLowerCase().includes("behavior")
            ? "hr"
            : "technical",
        company: req.body.company || "",
        role: role || "General",
        evaluation: result,
      });
    } catch (saveError) {
      console.error("Mock interview history save failed:", saveError.message);
    }

    return res.status(200).json({
      success: true,
      message: "Interview answer evaluated successfully.",
      evaluation: result,
      data: result,
    });
  } catch (error) {
    console.error("Mock interview evaluation failed:", error.message);
    return res.status(error.statusCode || 502).json({
      success: false,
      message: error.message || "Mock interview evaluation failed.",
    });
  }
});

// 3. MOCK INTERVIEW HISTORY
router.get("/mock-interview/history", authMiddleware, async (req, res) => {
  try {
    const userId = getUserId(req);
    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "User authentication required.",
      });
    }

    const history = await MockInterviewEvaluation.find({ studentId: userId })
      .sort({ createdAt: -1 })
      .limit(50)
      .lean();

    return res.status(200).json({
      success: true,
      count: history.length,
      history,
      data: history,
    });
  } catch (error) {
    console.error("Mock interview history error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Unable to load mock interview history.",
    });
  }
});

// 4. AI CAREER GUIDANCE
router.post("/career-guidance", authMiddleware, authAiLimit, async (req, res) => {
  try {
    const {
      education,
      course,
      semester,
      skills,
      interests,
      careerGoal,
      experience,
    } = req.body;

    const systemPrompt = `You are a professional student career counsellor working with Placement Management System.
Provide realistic career guidance based on the student's education, skills, interests and goals.
Do not guarantee jobs, salaries or placements or invent job vacancies.
Return valid JSON:
{
  "careerPaths": [],
  "recommendedSkills": [],
  "learningRoadmap": [],
  "projectIdeas": [],
  "internshipAdvice": [],
  "interviewPreparation": [],
  "actionPlan": [],
  "summary": ""
}`;

    const userPrompt = `Education: ${education || "Not provided"}
Course: ${course || "Not provided"}
Semester: ${semester || "Not provided"}
Skills: ${skills || "Not provided"}
Interests: ${interests || "Not provided"}
Career goal: ${careerGoal || "Not provided"}
Experience: ${experience || "Not provided"}`;

    const guidance = await generateAIJson(systemPrompt, userPrompt);

    return res.status(200).json({
      success: true,
      message: "Career guidance generated successfully.",
      guidance,
      data: guidance,
    });
  } catch (error) {
    console.error("Career guidance failed:", error.message);
    return res.status(502).json({
      success: false,
      message: error.message || "Career guidance is temporarily unavailable.",
    });
  }
});

// 5. RUN CODE USING JUDGE0
const legacyCodeExecLimit = require("../utils/rateLimiter").createRateLimiter({
  windowMs: 60_000,
  max: 30,
  message: "Execution rate limit reached. Please wait a minute before running again.",
});

router.post("/coding/run", authMiddleware, legacyCodeExecLimit, async (req, res) => {
  try {
    const userId = getUserId(req);
    const { sourceCode, code, languageId, language, stdin } = req.body || {};
    const finalSource = sourceCode ?? code ?? "";
    const finalLang = languageId ?? language ?? "";

    if (!String(finalSource).trim() || !finalLang) {
      return res.status(400).json({
        success: false,
        message: "Source code and language ID are required.",
      });
    }
    if (String(finalSource).length > 50000) {
      return res.status(400).json({ success: false, message: "Source code exceeds 50,000 characters limit." });
    }
    if (String(stdin || "").length > 10000) {
      return res.status(400).json({ success: false, message: "Custom input exceeds 10,000 characters limit." });
    }

    const resolved = resolveExecutionLanguage(finalLang);
    if (!resolved.valid) {
      return res.status(400).json({
        success: false,
        message: "Unsupported language. Choose Python, Java, C, C++, JavaScript, or another supported OnlineCompiler language.",
      });
    }

    const execData = await executeCode({
      sourceCode: finalSource,
      language: typeof finalLang === "string" ? finalLang : undefined,
      languageId: resolved.judge0Id || finalLang,
      stdin: stdin || "",
    });

    try {
      await CodingSubmission.create({
        studentId: userId,
        problemId: String(req.body.problemId || "custom"),
        sourceCode: String(finalSource).slice(0, 50000),
        languageId: resolved.judge0Id || 0,
        language: String(language || resolved.compilerId || finalLang),
        status: execData.normalizedStatus || execData.status?.description || "Submitted",
        verdict: execData.normalizedStatus || execData.status?.description || "Pending",
        stdout: execData.stdout || "",
        stderr: execData.stderr || "",
        compileOutput: execData.compile_output || execData.compileOutput || "",
        time: execData.time || "",
        memory: execData.memory || null,
      });
    } catch (saveError) {
      console.error("Coding submission save failed:", saveError.message);
    }

    return res.status(200).json({
      success: true,
      message: "Code execution completed.",
      provider: execData.provider,
      result: execData,
      data: execData,
    });
  } catch (error) {
    console.error("Code execution failed:", error.message);
    return res.status(error.status || 502).json({
      success: false,
      errorCode: error.code || undefined,
      retryable: Boolean(error.retryable),
      message: error.message || "Unable to execute code.",
    });
  }
});

// 6. CODING SUBMISSION HISTORY
router.get("/coding/history", authMiddleware, async (req, res) => {
  try {
    const userId = getUserId(req);
    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "User authentication required.",
      });
    }

    const history = await CodingSubmission.find({ studentId: userId })
      .sort({ createdAt: -1 })
      .limit(50)
      .lean();

    return res.status(200).json({
      success: true,
      count: history.length,
      history,
      data: history,
    });
  } catch (error) {
    console.error("Coding history error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Unable to load coding history.",
    });
  }
});

module.exports = router;
