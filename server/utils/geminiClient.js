const {
  SCHEMA_TYPE,
  DEFAULT_GEMINI_MODEL,
  isPlaceholderValue,
  inspectProvider,
  getAllProvidersHealth,
  getActiveProviderChain,
  generateStructuredJson,
} = require("./aiProviderService");

const DEFAULT_MODEL = DEFAULT_GEMINI_MODEL;

function resolveModel() {
  const chain = getActiveProviderChain();
  if (chain.length > 0 && chain[0].cfg?.model) {
    return chain[0].cfg.model;
  }
  const configured = String(process.env.AI_MODEL || "").trim();
  if (
    !configured ||
    /^gemini-(1\.5|2\.0|pro$|3\.8-flash$)/i.test(configured)
  ) {
    return DEFAULT_MODEL;
  }
  return configured;
}

function getApiKey() {
  return String(
    process.env.MY_GEMINI_API_KEY || process.env.GEMINI_API_KEY || process.env.AI_API_KEY || ""
  ).trim();
}

function isPlaceholderApiKey(key) {
  return isPlaceholderValue(key);
}

function getGeminiConfigStatus() {
  const info = inspectProvider("gemini");
  if (!info) {
    return { configured: false, status: "missing", model: DEFAULT_MODEL, keySource: "none" };
  }
  return {
    configured: info.configured,
    status: info.configStatus === "not_configured" ? "missing" : info.configStatus,
    model: info.model || DEFAULT_MODEL,
    keySource: info.keySource || "none",
  };
}

function getAiConfigStatus() {
  return getAllProvidersHealth();
}

async function createClient() {
  const health = getAllProvidersHealth();
  if (!health.configured) {
    const details = health.providers
      .filter((p) => p.configStatus === "placeholder" || p.configStatus === "missing_model")
      .map((p) => `${p.label}: ${p.reason}`)
      .join(" ");
    const err = new Error(
      details
        ? `No AI provider is ready. ${details}`
        : "No AI provider is configured. Set MY_GEMINI_API_KEY (free tier), OPENROUTER_API_KEY + OPENROUTER_MODEL, GROQ_API_KEY + GROQ_MODEL, or OPENAI_API_KEY + OPENAI_MODEL in Settings > Secrets."
    );
    err.status = 503;
    err.statusCode = 503;
    throw err;
  }
  // Return provider-independent schema Type shim so callers work across OpenRouter, Groq, Gemini, and OpenAI
  return {
    ai: null,
    Type: SCHEMA_TYPE,
    activeProvider: health.activeProvider,
    activeModel: health.activeModel,
  };
}

async function generateAIJson(systemInstruction, userPrompt, responseSchema = undefined, options = {}) {
  return generateStructuredJson(systemInstruction, userPrompt, responseSchema, options);
}

async function evaluateMockInterviewAnswer({
  question,
  answer,
  role = "General",
  interviewType = "",
  category = "",
}) {
  const { Type } = await createClient();
  const effectiveType = interviewType || category || "General";

  const systemInstruction = `You are an experienced technical and HR campus placement interviewer evaluating a college student's mock interview answer.

Carefully analyze the student's answer against the exact question asked:
1. Assign a realistic, evidence-based accuracy/correctness percentage from 0 to 100 ("score" and "accuracyPercentage") reflecting how much of the answer is technically/professionally right, relevant, and complete. Do not inflate scores for short, vague, or off-topic answers.
2. Clearly identify specific mistakes, inaccuracies, weak explanations, or omissions in the student's answer ("mistakes" and "improvements") so the student knows exactly where they went wrong.
3. List what the student got right ("strengths") and key concepts/points left out ("missingPoints").
4. Provide a complete, clear, interview-ready model correct answer ("idealAnswer") specifically written for this exact question so the student can learn the right answer.
5. For behavioral, HR, or project questions, evaluate STAR (Situation, Task, Action, Result) each from 0 to 20. For pure technical definition/concept questions where STAR does not apply, set each STAR field to -1.
6. Return valid JSON matching the schema.`;

  const userPrompt = `Interview Role: ${role}
Round / Category: ${effectiveType}

Interview Question:
${question}

Student's Submitted Answer:
${answer}`;

  const schema = {
    type: Type.OBJECT,
    properties: {
      score: { type: Type.INTEGER, description: "Overall correctness and quality percentage from 0 to 100." },
      accuracyPercentage: { type: Type.INTEGER, description: "Exact percentage (0 to 100) showing how correct the student's answer is." },
      rating: { type: Type.STRING },
      summary: { type: Type.STRING },
      strengths: { type: Type.ARRAY, items: { type: Type.STRING } },
      mistakes: { type: Type.ARRAY, items: { type: Type.STRING } },
      improvements: { type: Type.ARRAY, items: { type: Type.STRING } },
      missingPoints: { type: Type.ARRAY, items: { type: Type.STRING } },
      feedback: { type: Type.STRING },
      idealAnswer: { type: Type.STRING },
      communicationTips: { type: Type.ARRAY, items: { type: Type.STRING } },
      starBreakdown: {
        type: Type.OBJECT,
        properties: {
          situation: { type: Type.INTEGER },
          task: { type: Type.INTEGER },
          action: { type: Type.INTEGER },
          result: { type: Type.INTEGER },
        },
        required: ["situation", "task", "action", "result"],
      },
    },
    required: [
      "score",
      "accuracyPercentage",
      "rating",
      "summary",
      "strengths",
      "mistakes",
      "improvements",
      "missingPoints",
      "feedback",
      "idealAnswer",
      "communicationTips",
      "starBreakdown",
    ],
  };

  const { parsed, provider, model, latencyMs, usage } = await generateAIJson(
    systemInstruction,
    userPrompt,
    schema,
    { returnMeta: true }
  );
  const clampedScore = Math.max(
    0,
    Math.min(100, Math.round(Number(parsed.accuracyPercentage ?? parsed.score) || 0))
  );

  const normalizeStar = (value) => {
    const num = Number(value);
    if (!Number.isFinite(num) || num < 0) return null;
    return Math.max(0, Math.min(20, Math.round(num)));
  };

  const rawStar = parsed.starBreakdown || {};
  const starBreakdown = {
    situation: normalizeStar(rawStar.situation),
    task: normalizeStar(rawStar.task),
    action: normalizeStar(rawStar.action),
    result: normalizeStar(rawStar.result),
  };
  const hasStar = Object.values(starBreakdown).some((v) => v !== null);

  return {
    score: clampedScore,
    accuracyPercentage: clampedScore,
    rating: parsed.rating || (clampedScore >= 80 ? "Strong" : clampedScore >= 55 ? "Good" : "Needs Improvement"),
    summary: parsed.summary || "",
    strengths: Array.isArray(parsed.strengths) ? parsed.strengths : [],
    mistakes: Array.isArray(parsed.mistakes) ? parsed.mistakes : [],
    improvements: Array.isArray(parsed.improvements) ? parsed.improvements : [],
    missingPoints: Array.isArray(parsed.missingPoints) ? parsed.missingPoints : [],
    feedback: parsed.feedback || "",
    idealAnswer: parsed.idealAnswer || "",
    communicationTips: Array.isArray(parsed.communicationTips) ? parsed.communicationTips : [],
    starBreakdown: hasStar ? starBreakdown : null,
    aiMeta: { provider, model, latencyMs, usage: usage || null },
  };
}

async function analyzeCodeWithGemini({
  code,
  language = "javascript",
  action = "analyse",
  explainLanguage = "en",
  problemTitle = "",
  problemDescription = "",
  stderr = "",
  compileOutput = "",
}) {
  const { Type } = await createClient();

  const normalizedExplainLang = String(explainLanguage || "en").toLowerCase() === "hinglish" ? "hinglish" : "en";

  const actionDirectives = {
    analyse: "Provide a complete engineering code review covering correctness, readability, bugs, optimizations, complexity, algorithms, docs, and best practices.",
    explain:
      normalizedExplainLang === "hinglish"
        ? "Explain step by step in very simple, friendly Hinglish (Hindi written in Roman script mixed with English technical terms like loop, array, function, complexity). Keep code blocks, variable names, and Big-O notation in English."
        : "Focus primarily on explaining how the code works step by step in very simple, beginner-friendly English.",
    "fix-error":
      "Carefully diagnose the actual compiler error or runtime error provided. Explain the exact root cause clearly, pinpoint the faulty line/expression in bugsFound, and provide the complete corrected, runnable source code in improvedCode.",
    "generate-solution":
      "Generate a clean, complete, well-structured, runnable solution in the requested programming language for the given problem statement or prompt. Explain the intuition, step-by-step approach, edge cases, and estimated time/space complexity. Put the full runnable solution in improvedCode.",
    bugs: "Focus primarily on identifying syntax bugs, logic flaws, edge-case failures, and off-by-one or null/empty input issues.",
    improve: "Focus on concrete maintainability, naming, modularity, and error-handling improvements.",
    optimize: "Focus on algorithmic and data-structure optimizations to reduce time or memory usage, providing optimized code in improvedCode.",
    complexity: "Focus deeply on reasoned Time Complexity and Space Complexity estimates for best, average, and worst cases.",
    algorithm: "Break down the algorithm, data structures used, invariants, and alternative algorithmic approaches.",
    docs: "Generate clear inline comments, docstrings, and usage documentation for the provided code.",
    "best-practices": "Audit adherence to language-specific idioms, edge-case safety, and clean coding standards.",
  };

  const directive = actionDirectives[action] || actionDirectives.analyse;
  const languageToneRule =
    normalizedExplainLang === "hinglish"
      ? "- Write all natural-language explanations (summary, explanation, bugsFound descriptions, improvements, optimizationSuggestions, algorithmBreakdown, documentation, bestPractices) in clear, friendly Hinglish (Roman Hindi + English technical terms). Never write Devanagari script; keep code and Big-O notation in English."
      : "- Write all explanations in clear, simple English suitable for college placement preparation.";

  const systemInstruction = `You are a senior software engineer and competitive programming mentor reviewing a student's code inside CodeForge Lab (an Online Coding Lab).

CRITICAL RULES:
- Base your response strictly on the actual code, problem statement, and error output provided.
- Never fabricate execution results or pretend you compiled or ran the code on hidden tests.
- Clearly frame Time and Space Complexity as reasoned estimates ("estimated").
${languageToneRule}
- Action focus: ${directive}
- Return strictly valid JSON matching the schema with all 9 structured sections populated clearly.`;

  const codeBlock = String(code || "").trim()
    ? `\nStudent Source Code:\n\`\`\`${language}\n${String(code || "").slice(0, 20000)}\n\`\`\``
    : "\nStudent Source Code: (No code written yet — use the problem statement or prompt above.)";

  const userPrompt = `Language: ${language}
Explanation Language: ${normalizedExplainLang === "hinglish" ? "Hinglish (Roman script)" : "Simple English"}
Requested Action: ${action}
${problemTitle ? `Problem: ${problemTitle}\n` : ""}${problemDescription ? `Problem Statement / Prompt:\n${String(problemDescription).slice(0, 4000)}\n` : ""}${compileOutput ? `Actual Compiler Output:\n${String(compileOutput).slice(0, 3000)}\n` : ""}${stderr ? `Actual Runtime Error / Stderr:\n${String(stderr).slice(0, 3000)}\n` : ""}${codeBlock}`;

  const schema = {
    type: Type.OBJECT,
    properties: {
      summary: { type: Type.STRING, description: "Concise overall assessment, error root cause, or solution overview." },
      explanation: { type: Type.STRING, description: "Step-by-step walkthrough in the requested language (English or Hinglish)." },
      bugsFound: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            severity: { type: Type.STRING },
            lineHint: { type: Type.STRING },
            issue: { type: Type.STRING },
            fix: { type: Type.STRING },
          },
          required: ["severity", "lineHint", "issue", "fix"],
        },
      },
      improvements: { type: Type.ARRAY, items: { type: Type.STRING } },
      optimizationSuggestions: { type: Type.ARRAY, items: { type: Type.STRING } },
      complexityEstimate: {
        type: Type.OBJECT,
        properties: {
          time: { type: Type.STRING },
          space: { type: Type.STRING },
          reasoning: { type: Type.STRING },
        },
        required: ["time", "space", "reasoning"],
      },
      algorithmBreakdown: { type: Type.STRING },
      documentation: { type: Type.STRING },
      bestPractices: { type: Type.ARRAY, items: { type: Type.STRING } },
      improvedCode: { type: Type.STRING, description: "Complete corrected, optimized, or generated runnable code." },
    },
    required: [
      "summary",
      "explanation",
      "bugsFound",
      "improvements",
      "optimizationSuggestions",
      "complexityEstimate",
      "algorithmBreakdown",
      "documentation",
      "bestPractices",
      "improvedCode",
    ],
  };

  const { parsed, provider, model, latencyMs, usage } = await generateAIJson(
    systemInstruction,
    userPrompt,
    schema,
    { returnMeta: true }
  );
  return {
    action,
    language,
    explainLanguage: normalizedExplainLang,
    provider,
    model,
    latencyMs,
    usage: usage || null,
    analysedAt: new Date().toISOString(),
    complexityDisclaimer:
      "Time and space complexity values are reasoned estimates based on static code inspection, not live benchmark measurements.",
    summary: String(parsed.summary || ""),
    explanation: String(parsed.explanation || ""),
    bugsFound: Array.isArray(parsed.bugsFound) ? parsed.bugsFound : [],
    improvements: Array.isArray(parsed.improvements) ? parsed.improvements : [],
    optimizationSuggestions: Array.isArray(parsed.optimizationSuggestions) ? parsed.optimizationSuggestions : [],
    complexityEstimate: {
      time: String(parsed.complexityEstimate?.time || "Unable to determine"),
      space: String(parsed.complexityEstimate?.space || "Unable to determine"),
      reasoning: String(parsed.complexityEstimate?.reasoning || ""),
    },
    algorithmBreakdown: String(parsed.algorithmBreakdown || ""),
    documentation: String(parsed.documentation || ""),
    bestPractices: Array.isArray(parsed.bestPractices) ? parsed.bestPractices : [],
    improvedCode: String(parsed.improvedCode || ""),
  };
}

module.exports = {
  DEFAULT_MODEL,
  resolveModel,
  getApiKey,
  isPlaceholderApiKey,
  getGeminiConfigStatus,
  getAiConfigStatus,
  createClient,
  generateAIJson,
  evaluateMockInterviewAnswer,
  analyzeCodeWithGemini,
};
