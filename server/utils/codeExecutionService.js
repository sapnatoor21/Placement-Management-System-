const {
  SUPPORTED_ONLINECOMPILER_LANGUAGES,
  getOnlineCompilerConfig,
  resolveCompilerId,
  checkOnlineCompilerHealth,
  executeWithOnlineCompiler,
  evaluateOnlineCompilerTestCases,
} = require("./onlineCompilerService");

const {
  SUPPORTED_CODING_LANGUAGES: JUDGE0_LANGUAGES,
  getJudge0Config,
  resolveLanguageId: resolveJudge0LanguageId,
  checkJudge0Health,
  executeWithJudge0,
  evaluateCodingTestCases: evaluateJudge0TestCases,
} = require("./judge0Service");

function allowJudge0Fallback() {
  return String(process.env.CODE_EXEC_FALLBACK_JUDGE0 || "true").toLowerCase() !== "false";
}

function getExecutionProviderConfig() {
  const oc = getOnlineCompilerConfig();
  const j0 = getJudge0Config();

  const primaryProvider = oc.configured ? "onlinecompiler" : j0.configured ? "judge0" : "none";
  const primaryLabel =
    primaryProvider === "onlinecompiler"
      ? "OnlineCompiler.io Sandbox"
      : primaryProvider === "judge0"
        ? j0.mode === "public_ce"
          ? "Judge0 CE (Free Public Sandbox)"
          : "Judge0 Sandbox"
        : "Not Configured";

  return {
    configured: oc.configured || j0.configured,
    primaryProvider,
    primaryLabel,
    fallbackEnabled: allowJudge0Fallback() && j0.configured,
    onlineCompiler: oc,
    judge0: j0,
    languages: oc.configured ? SUPPORTED_ONLINECOMPILER_LANGUAGES : JUDGE0_LANGUAGES,
  };
}

function getSupportedCodingLanguages() {
  const cfg = getExecutionProviderConfig();
  return cfg.languages;
}

function resolveExecutionLanguage(languageOrId) {
  const cfg = getExecutionProviderConfig();
  if (cfg.primaryProvider === "onlinecompiler") {
    const compilerId = resolveCompilerId(languageOrId);
    if (compilerId) {
      const judge0Id = resolveJudge0LanguageId(languageOrId);
      return { valid: true, provider: "onlinecompiler", compilerId, judge0Id };
    }
  }
  const judge0Id = resolveJudge0LanguageId(languageOrId);
  if (judge0Id) {
    return {
      valid: true,
      provider: cfg.primaryProvider === "onlinecompiler" ? "onlinecompiler" : "judge0",
      compilerId: resolveCompilerId(languageOrId),
      judge0Id,
    };
  }
  return { valid: false, provider: cfg.primaryProvider, compilerId: null, judge0Id: null };
}

async function checkExecutionHealth() {
  const [onlineCompiler, judge0] = await Promise.all([
    checkOnlineCompilerHealth(),
    checkJudge0Health(),
  ]);
  const cfg = getExecutionProviderConfig();
  return {
    primaryProvider: cfg.primaryProvider,
    primaryLabel: cfg.primaryLabel,
    configured: cfg.configured,
    onlineCompiler,
    judge0,
    languages: cfg.languages,
  };
}

async function executeCode({
  sourceCode,
  language,
  languageId,
  stdin = "",
  expectedOutput,
  cpuTimeLimit = 2,
  memoryLimit = 128000,
}) {
  const cfg = getExecutionProviderConfig();
  const preferredLang = language || languageId;

  if (cfg.onlineCompiler.configured) {
    try {
      const res = await executeWithOnlineCompiler({
        sourceCode,
        language: preferredLang,
        languageId,
        stdin,
      });
      return res;
    } catch (ocErr) {
      const canFallback =
        allowJudge0Fallback() &&
        cfg.judge0.configured &&
        ocErr?.allowFallback === true;
      const judge0Id = resolveJudge0LanguageId(languageId || language);
      if (canFallback && judge0Id) {
        try {
          const j0Res = await executeWithJudge0({
            sourceCode,
            languageId: judge0Id,
            stdin,
            expectedOutput,
            cpuTimeLimit,
            memoryLimit,
          });
          return {
            ...j0Res,
            provider: "judge0",
            fallbackUsed: true,
            fallbackReason: ocErr.code || "ONLINECOMPILER_UNAVAILABLE",
          };
        } catch {
          // Return original primary provider error so diagnostics stay accurate
          throw ocErr;
        }
      }
      throw ocErr;
    }
  }

  if (!cfg.judge0.configured) {
    const err = new Error(
      "No code execution provider is configured. Set ONLINECOMPILER_API_KEY in Settings > Secrets."
    );
    err.status = 503;
    err.code = "EXECUTION_NOT_CONFIGURED";
    throw err;
  }

  const resolvedId = resolveJudge0LanguageId(languageId || language);
  const j0Res = await executeWithJudge0({
    sourceCode,
    languageId: resolvedId,
    stdin,
    expectedOutput,
    cpuTimeLimit,
    memoryLimit,
  });
  return {
    ...j0Res,
    provider: "judge0",
    exitCode: j0Res.normalizedStatus === "Accepted" ? 0 : null,
  };
}

async function evaluateCodingTestCases({
  sourceCode,
  language,
  languageId,
  testCases = [],
  cpuTimeLimit = 2,
  memoryLimit = 128000,
}) {
  const cfg = getExecutionProviderConfig();
  const preferredLang = language || languageId;

  if (cfg.onlineCompiler.configured) {
    try {
      return await evaluateOnlineCompilerTestCases({
        sourceCode,
        language: preferredLang,
        languageId,
        testCases,
      });
    } catch (ocErr) {
      const canFallback =
        allowJudge0Fallback() &&
        cfg.judge0.configured &&
        ocErr?.allowFallback === true;
      const judge0Id = resolveJudge0LanguageId(languageId || language);
      if (canFallback && judge0Id) {
        try {
          const j0Eval = await evaluateJudge0TestCases({
            sourceCode,
            languageId: judge0Id,
            testCases,
            cpuTimeLimit,
            memoryLimit,
          });
          return {
            ...j0Eval,
            provider: "judge0",
            fallbackUsed: true,
            fallbackReason: ocErr.code || "ONLINECOMPILER_UNAVAILABLE",
          };
        } catch {
          throw ocErr;
        }
      }
      throw ocErr;
    }
  }

  const resolvedId = resolveJudge0LanguageId(languageId || language);
  const j0Eval = await evaluateJudge0TestCases({
    sourceCode,
    languageId: resolvedId,
    testCases,
    cpuTimeLimit,
    memoryLimit,
  });
  return {
    ...j0Eval,
    provider: "judge0",
  };
}

module.exports = {
  getExecutionProviderConfig,
  getSupportedCodingLanguages,
  resolveExecutionLanguage,
  checkExecutionHealth,
  executeCode,
  evaluateCodingTestCases,
  SUPPORTED_ONLINECOMPILER_LANGUAGES,
};
