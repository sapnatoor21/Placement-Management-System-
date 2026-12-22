const {
  SUPPORTED_ONLINECOMPILER_LANGUAGES,
  getOnlineCompilerConfig,
  resolveCompilerId,
  fetchOnlineCompilerList,
  checkOnlineCompilerHealth,
  executeWithOnlineCompiler,
  evaluateOnlineCompilerTestCases,
} = require("./onlineCompilerService");

function getExecutionProviderConfig() {
  const oc = getOnlineCompilerConfig();

  return {
    configured: oc.configured,
    primaryProvider: oc.configured ? "onlinecompiler" : "none",
    primaryLabel: oc.configured ? "OnlineCompiler.io Sandbox" : "Not Configured",
    fallbackEnabled: false,
    onlineCompiler: oc,
    languages: SUPPORTED_ONLINECOMPILER_LANGUAGES,
  };
}

function getSupportedCodingLanguages() {
  return SUPPORTED_ONLINECOMPILER_LANGUAGES;
}

function resolveExecutionLanguage(languageOrId) {
  const compilerId = resolveCompilerId(languageOrId);
  if (compilerId) {
    return {
      valid: true,
      provider: "onlinecompiler",
      compilerId,
    };
  }
  return {
    valid: false,
    provider: "onlinecompiler",
    compilerId: null,
  };
}

async function checkExecutionHealth() {
  const [onlineCompiler, compilers] = await Promise.all([
    checkOnlineCompilerHealth(),
    fetchOnlineCompilerList(),
  ]);
  const cfg = getExecutionProviderConfig();
  return {
    primaryProvider: cfg.primaryProvider,
    primaryLabel: cfg.primaryLabel,
    configured: cfg.configured,
    onlineCompiler: {
      ...onlineCompiler,
      compilerCount: onlineCompiler.compilerCount || compilers.length,
    },
    languages: cfg.languages,
    totalProviderCompilers: compilers.length,
  };
}

async function executeCode({
  sourceCode,
  language,
  languageId,
  stdin = "",
  cpuTimeLimit,
}) {
  const cfg = getExecutionProviderConfig();
  if (!cfg.configured) {
    const err = new Error(
      cfg.onlineCompiler.status === "placeholder"
        ? "ONLINECOMPILER_API_KEY is set to a placeholder value. Update it in backend secrets."
        : "No code execution provider is configured. Set ONLINECOMPILER_API_KEY in backend secrets."
    );
    err.status = 503;
    err.code = "EXECUTION_NOT_CONFIGURED";
    throw err;
  }

  return executeWithOnlineCompiler({
    sourceCode,
    language: language || languageId,
    languageId,
    stdin,
    timeoutMs: cpuTimeLimit
      ? Math.max(8000, Math.min(30000, Number(cpuTimeLimit) * 1000 + 15000))
      : undefined,
  });
}

async function evaluateCodingTestCases({
  sourceCode,
  language,
  languageId,
  testCases = [],
  cpuTimeLimit,
}) {
  const cfg = getExecutionProviderConfig();
  if (!cfg.configured) {
    const err = new Error(
      "No code execution provider is configured. Set ONLINECOMPILER_API_KEY in backend secrets."
    );
    err.status = 503;
    err.code = "EXECUTION_NOT_CONFIGURED";
    throw err;
  }

  return evaluateOnlineCompilerTestCases({
    sourceCode,
    language: language || languageId,
    languageId,
    testCases,
    timeoutMs: cpuTimeLimit
      ? Math.max(8000, Math.min(30000, Number(cpuTimeLimit) * 1000 + 15000))
      : undefined,
  });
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
