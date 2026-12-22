let cachedLanguages = null;
let cachedAt = 0;
const CACHE_TTL_MS = 10 * 60 * 1000;

const PUBLIC_JUDGE0_CE_URL = "https://ce.judge0.com";
const DEFAULT_RAPIDAPI_URL = "https://judge0-ce.p.rapidapi.com";

const MAX_CONCURRENT_SUBMISSIONS = 6;
let inFlightSubmissions = 0;

// Official free public Judge0 CE language IDs (no RapidAPI key required)
const SUPPORTED_CODING_LANGUAGES = [
  { id: "python", label: "Python 3 (3.8)", judge0Id: 71, monaco: "python", ext: "py" },
  { id: "java", label: "Java (OpenJDK 13)", judge0Id: 62, monaco: "java", ext: "java" },
  { id: "c", label: "C (GCC 9.2)", judge0Id: 50, monaco: "c", ext: "c" },
  { id: "cpp", label: "C++ (GCC 9.2)", judge0Id: 54, monaco: "cpp", ext: "cpp" },
  { id: "javascript", label: "JavaScript (Node.js 20)", judge0Id: 97, monaco: "javascript", ext: "js" },
];

// Accepted Judge0 CE language ID aliases for backward compatibility with older submissions
const LANGUAGE_ID_ALIASES = {
  py: 71,
  python3: 71,
  js: 97,
  node: 97,
  nodejs: 97,
  "c++": 54,
};

const VALID_EXTRA_IDS = new Set([48, 49, 50, 52, 53, 54, 62, 63, 71, 92, 93, 97, 100, 102, 103, 105, 109, 113]);

const STATUS_MAP = {
  1: "In Queue",
  2: "Processing",
  3: "Accepted",
  4: "Wrong Answer",
  5: "Time Limit Exceeded",
  6: "Compilation Error",
  7: "Runtime Error (SIGSEGV)",
  8: "Runtime Error (SIGXFSZ)",
  9: "Runtime Error (SIGFPE)",
  10: "Runtime Error (SIGABRT)",
  11: "Runtime Error (NZEC)",
  12: "Runtime Error",
  13: "Internal Error",
  14: "Exec Format Error",
};

function mapJudge0Status(statusObj, stderr = "", compileOutput = "") {
  const id = Number(statusObj?.id || 0);
  const desc = String(statusObj?.description || "").trim();
  if (/memory/i.test(desc) || /out of memory|bad_alloc|MemoryError/i.test(stderr)) {
    return "Memory Limit Exceeded";
  }
  if (id === 5 || /time limit/i.test(desc)) return "Time Limit Exceeded";
  if (id === 6 || /compilation/i.test(desc) || (compileOutput && !stderr && id !== 3)) {
    return "Compilation Error";
  }
  if (id >= 7 && id <= 12) {
    return STATUS_MAP[id] || desc || "Runtime Error";
  }
  if (id === 3) return "Accepted";
  if (id === 4) return "Wrong Answer";
  return STATUS_MAP[id] || desc || "Runtime Error";
}

function getJudge0Config() {
  const apiKey = String(process.env.JUDGE0_API_KEY || "").trim();
  const apiHost = String(process.env.JUDGE0_API_HOST || "").trim();
  const customUrl = String(process.env.JUDGE0_API_URL || "").trim().replace(/\/$/, "");
  const isPlaceholderKey =
    !apiKey || /^(your-|my_|replace_with|placeholder|todo)/i.test(apiKey) || apiKey.length < 10;

  if (!isPlaceholderKey) {
    return {
      configured: true,
      mode: customUrl && !/rapidapi\.com/i.test(customUrl) ? "self_hosted" : "rapidapi",
      apiUrl: customUrl || DEFAULT_RAPIDAPI_URL,
      apiKey,
      apiHost,
    };
  }

  const disablePublic = String(process.env.JUDGE0_DISABLE_PUBLIC_CE || "").toLowerCase() === "true";
  if (disablePublic) {
    return {
      configured: false,
      mode: "unconfigured",
      apiUrl: customUrl || PUBLIC_JUDGE0_CE_URL,
      apiKey: "",
      apiHost: "",
    };
  }

  return {
    configured: true,
    mode: "public_ce",
    apiUrl: customUrl && !/rapidapi\.com/i.test(customUrl) ? customUrl : PUBLIC_JUDGE0_CE_URL,
    apiKey: "",
    apiHost: "",
  };
}

function buildHeaders(cfg) {
  const headers = {
    "Content-Type": "application/json",
    Accept: "application/json",
  };
  if (cfg.apiKey) headers["X-RapidAPI-Key"] = cfg.apiKey;
  if (cfg.apiHost) headers["X-RapidAPI-Host"] = cfg.apiHost;
  return headers;
}

function resolveLanguageId(languageOrId) {
  if (typeof languageOrId === "number" && Number.isFinite(languageOrId)) {
    return VALID_EXTRA_IDS.has(languageOrId) ? languageOrId : null;
  }
  const numeric = Number(languageOrId);
  if (Number.isFinite(numeric) && numeric > 0) {
    return VALID_EXTRA_IDS.has(numeric) ? numeric : null;
  }
  const key = String(languageOrId || "").trim().toLowerCase();
  const found = SUPPORTED_CODING_LANGUAGES.find((l) => l.id === key);
  if (found) return found.judge0Id;
  return LANGUAGE_ID_ALIASES[key] || null;
}

function encodeBase64(text) {
  return Buffer.from(String(text ?? ""), "utf8").toString("base64");
}

function decodeBase64(value) {
  if (value === null || value === undefined || value === "") return "";
  const str = String(value);
  try {
    return Buffer.from(str, "base64").toString("utf8");
  } catch {
    return str;
  }
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchWithTimeout(url, options = {}, timeoutMs = 15000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function safeReadJsonOrText(response) {
  const text = await response.text().catch(() => "");
  if (!text) return { data: null, text: "", isJson: false };
  try {
    return { data: JSON.parse(text), text, isJson: true };
  } catch {
    return { data: null, text, isJson: false };
  }
}

function buildUpstreamError(status, data, text, cfg) {
  const isHtml = /^\s*</.test(text || "");
  const detail = String(data?.message || data?.error || data?.detail || data?.title || "").trim();

  if (status === 429) {
    const err = new Error(
      "The public Judge0 CE server is currently rate-limiting requests. Please wait a few seconds and try again."
    );
    err.status = 429;
    err.code = "JUDGE0_RATE_LIMITED";
    err.retryable = true;
    return err;
  }

  if (status === 502 || status === 503 || status === 504 || isHtml || /bad gateway|overloaded|origin_/i.test(detail)) {
    const label = cfg.mode === "public_ce" ? "public Judge0 CE server (ce.judge0.com)" : "Judge0 execution server";
    const err = new Error(
      `The ${label} is temporarily overloaded or unavailable (HTTP ${status || 503}). Your code was not executed—no fake output is shown. Please retry in a moment.`
    );
    err.status = 503;
    err.code = "JUDGE0_OVERLOADED";
    err.providerStatus = status;
    err.retryable = true;
    return err;
  }

  if (status === 400 || status === 422) {
    const err = new Error(detail || `Judge0 rejected the submission payload (HTTP ${status}).`);
    err.status = 400;
    err.code = "JUDGE0_VALIDATION_ERROR";
    err.retryable = false;
    return err;
  }

  const err = new Error(
    detail
      ? `Judge0 execution error (${status}): ${detail.slice(0, 260)}`
      : `Judge0 execution server returned HTTP ${status}. Please try again shortly.`
  );
  err.status = 502;
  err.code = "JUDGE0_API_ERROR";
  err.providerStatus = status;
  err.retryable = status >= 500;
  return err;
}

function normalizeNetworkError(err, cfg) {
  if (err?.code && String(err.code).startsWith("JUDGE0_")) return err;
  if (err?.name === "AbortError") {
    const timeoutErr = new Error(
      "Execution timed out while waiting for the public Judge0 CE server. The queue may be busy—please try again."
    );
    timeoutErr.status = 504;
    timeoutErr.code = "JUDGE0_TIMEOUT";
    timeoutErr.retryable = true;
    return timeoutErr;
  }
  const label = cfg.mode === "public_ce" ? "public Judge0 CE server (ce.judge0.com)" : "Judge0 server";
  const netErr = new Error(
    `Could not reach the ${label}. Please check connectivity or try again shortly.`
  );
  netErr.status = 503;
  netErr.code = "JUDGE0_UNREACHABLE";
  netErr.retryable = true;
  return netErr;
}

function decodeJudge0Submission(data, encoded = true) {
  if (!data || typeof data !== "object") return data;
  const stdout = encoded ? decodeBase64(data.stdout) : String(data.stdout || "");
  const stderr = encoded ? decodeBase64(data.stderr) : String(data.stderr || "");
  const compileOutput = encoded ? decodeBase64(data.compile_output) : String(data.compile_output || "");
  const message = encoded ? decodeBase64(data.message) : String(data.message || "");
  return {
    ...data,
    stdout,
    stderr,
    compile_output: compileOutput,
    message,
    normalizedStatus: mapJudge0Status(data.status, stderr, compileOutput),
  };
}

async function checkJudge0Health() {
  const cfg = getJudge0Config();
  if (!cfg.configured) {
    return { configured: false, mode: cfg.mode, reachable: false, apiUrl: cfg.apiUrl };
  }
  try {
    const res = await fetchWithTimeout(`${cfg.apiUrl}/about`, { headers: buildHeaders(cfg) }, 6000);
    const { data, isJson } = await safeReadJsonOrText(res);
    return {
      configured: true,
      mode: cfg.mode,
      apiUrl: cfg.apiUrl,
      reachable: res.ok,
      status: res.status,
      version: isJson ? String(data?.version || "") : "",
    };
  } catch (err) {
    return {
      configured: true,
      mode: cfg.mode,
      apiUrl: cfg.apiUrl,
      reachable: false,
      error: err?.name === "AbortError" ? "Timeout" : "Unreachable",
    };
  }
}

async function fetchJudge0Languages() {
  const cfg = getJudge0Config();
  if (!cfg.configured) {
    return {
      configured: false,
      languages: SUPPORTED_CODING_LANGUAGES,
      message: "Judge0 execution is disabled on this server.",
    };
  }

  if (cachedLanguages && Date.now() - cachedAt < CACHE_TTL_MS) {
    return { configured: true, mode: cfg.mode, apiUrl: cfg.apiUrl, languages: cachedLanguages };
  }

  try {
    const response = await fetchWithTimeout(
      `${cfg.apiUrl}/languages`,
      { method: "GET", headers: buildHeaders(cfg) },
      10000
    );
    const { data, text } = await safeReadJsonOrText(response);
    if (!response.ok || !Array.isArray(data)) {
      throw buildUpstreamError(response.status, data, text, cfg);
    }
    const languages = data.map((lang) => ({ id: Number(lang.id), name: String(lang.name || "") }));
    cachedLanguages = languages;
    cachedAt = Date.now();
    return { configured: true, mode: cfg.mode, apiUrl: cfg.apiUrl, languages };
  } catch (err) {
    throw normalizeNetworkError(err, cfg);
  }
}

async function pollSubmissionToken(cfg, token, { maxAttempts = 12, intervalMs = 800, base64 = true } = {}) {
  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    await sleep(intervalMs);
    let response;
    try {
      response = await fetchWithTimeout(
        `${cfg.apiUrl}/submissions/${encodeURIComponent(token)}?base64_encoded=${base64 ? "true" : "false"}`,
        { method: "GET", headers: buildHeaders(cfg) },
        10000
      );
    } catch (err) {
      if (attempt < maxAttempts - 1) continue;
      throw normalizeNetworkError(err, cfg);
    }
    const { data, text, isJson } = await safeReadJsonOrText(response);
    if (!response.ok || !isJson) {
      const upstream = buildUpstreamError(response.status, data, text, cfg);
      if (upstream.retryable && attempt < 2) continue;
      throw upstream;
    }
    const statusId = Number(data?.status?.id || 0);
    if (statusId > 2) return data;
  }
  const timeoutErr = new Error(
    "Judge0 CE queue is busy and execution timed out while polling for the result. Please retry shortly."
  );
  timeoutErr.status = 504;
  timeoutErr.code = "JUDGE0_TIMEOUT";
  timeoutErr.retryable = true;
  throw timeoutErr;
}

async function executeWithJudge0({
  sourceCode,
  languageId,
  stdin = "",
  expectedOutput,
  cpuTimeLimit = 2,
  memoryLimit = 128000,
  asyncPoll = false,
}) {
  const cfg = getJudge0Config();
  if (!cfg.configured) {
    const err = new Error("Judge0 code execution is disabled on this server.");
    err.status = 503;
    err.code = "JUDGE0_NOT_CONFIGURED";
    throw err;
  }

  const resolvedId = resolveLanguageId(languageId);
  if (!resolvedId) {
    const err = new Error(
      "Unsupported programming language. Supported languages: Python, Java, C, C++, and JavaScript."
    );
    err.status = 400;
    err.code = "JUDGE0_UNSUPPORTED_LANGUAGE";
    throw err;
  }

  if (inFlightSubmissions >= MAX_CONCURRENT_SUBMISSIONS) {
    const busyErr = new Error(
      "The Coding Lab execution queue is currently busy. Please wait a few seconds and run again."
    );
    busyErr.status = 429;
    busyErr.code = "JUDGE0_QUEUE_FULL";
    busyErr.retryable = true;
    throw busyErr;
  }

  const useBase64 = true;
  const body = {
    source_code: encodeBase64(sourceCode || ""),
    language_id: resolvedId,
    stdin: encodeBase64(stdin || ""),
    cpu_time_limit: Math.max(1, Math.min(10, Number(cpuTimeLimit) || 2)),
    memory_limit: Math.max(32000, Math.min(512000, Number(memoryLimit) || 128000)),
  };
  if (expectedOutput !== undefined && expectedOutput !== null) {
    body.expected_output = encodeBase64(expectedOutput);
  }

  const waitParam = asyncPoll ? "false" : "true";
  const maxRetries = 1;

  inFlightSubmissions += 1;
  try {
    let lastError = null;
    for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
      try {
        const response = await fetchWithTimeout(
          `${cfg.apiUrl}/submissions?base64_encoded=${useBase64 ? "true" : "false"}&wait=${waitParam}`,
          {
            method: "POST",
            headers: buildHeaders(cfg),
            body: JSON.stringify(body),
          },
          18000
        );
        const { data, text, isJson } = await safeReadJsonOrText(response);
        if (!response.ok || !isJson) {
          throw buildUpstreamError(response.status, data, text, cfg);
        }

        let finalData = data;
        if (finalData?.token && (!finalData.status || Number(finalData.status.id) <= 2)) {
          finalData = await pollSubmissionToken(cfg, finalData.token, { base64: useBase64 });
        }

        return decodeJudge0Submission(finalData, useBase64);
      } catch (err) {
        lastError = normalizeNetworkError(err, cfg);
        if (lastError.retryable && attempt < maxRetries && lastError.code !== "JUDGE0_TIMEOUT") {
          await sleep(700);
          continue;
        }
        throw lastError;
      }
    }
    throw lastError;
  } finally {
    inFlightSubmissions = Math.max(0, inFlightSubmissions - 1);
  }
}

async function evaluateCodingTestCases({
  sourceCode,
  languageId,
  testCases = [],
  cpuTimeLimit = 2,
  memoryLimit = 128000,
}) {
  const cfg = getJudge0Config();
  if (!cfg.configured) {
    return {
      configured: false,
      evaluated: false,
      overallStatus: "Unavailable",
      passedCount: 0,
      totalCount: testCases.length,
      results: [],
      message: "Judge0 code execution is disabled on this server.",
    };
  }

  const results = [];
  let passedCount = 0;
  let overallStatus = "Accepted";
  let maxTimeMs = 0;
  let maxMemoryKb = 0;

  for (let i = 0; i < testCases.length; i += 1) {
    const tc = testCases[i];
    const exec = await executeWithJudge0({
      sourceCode,
      languageId,
      stdin: tc.input || "",
      expectedOutput: tc.expectedOutput || "",
      cpuTimeLimit,
      memoryLimit,
    });
    const actualOut = String(exec.stdout || "").trim();
    const expectedOut = String(tc.expectedOutput || "").trim();
    const statusLabel =
      exec.normalizedStatus || mapJudge0Status(exec.status, exec.stderr, exec.compile_output);
    const passed =
      statusLabel === "Accepted" ||
      (actualOut === expectedOut &&
        !exec.stderr &&
        !exec.compile_output &&
        statusLabel !== "Time Limit Exceeded" &&
        statusLabel !== "Memory Limit Exceeded");
    if (passed) {
      passedCount += 1;
    } else if (overallStatus === "Accepted") {
      overallStatus = statusLabel === "Accepted" ? "Wrong Answer" : statusLabel;
    }

    const tVal = exec.time ? Number(exec.time) * 1000 : 0;
    if (Number.isFinite(tVal) && tVal > maxTimeMs) maxTimeMs = tVal;
    const mVal = exec.memory ? Number(exec.memory) : 0;
    if (Number.isFinite(mVal) && mVal > maxMemoryKb) maxMemoryKb = mVal;

    results.push({
      index: i + 1,
      isHidden: Boolean(tc.isHidden),
      passed,
      status: passed ? "Accepted" : statusLabel,
      time: exec.time || null,
      memory: exec.memory || null,
      stdout: tc.isHidden ? undefined : exec.stdout || "",
      stderr: tc.isHidden
        ? exec.stderr
          ? "Runtime error occurred on hidden test case."
          : ""
        : exec.stderr || "",
      compileOutput: exec.compile_output || "",
      input: tc.isHidden ? "[Hidden]" : tc.input || "",
      expectedOutput: tc.isHidden ? "[Hidden]" : tc.expectedOutput || "",
    });

    if (statusLabel === "Compilation Error") {
      break;
    }
  }

  return {
    configured: true,
    evaluated: true,
    mode: cfg.mode,
    overallStatus: passedCount === testCases.length && testCases.length > 0 ? "Accepted" : overallStatus,
    passedCount,
    totalCount: testCases.length,
    maxTimeMs: Math.round(maxTimeMs * 10) / 10,
    maxMemoryKb,
    results,
  };
}

module.exports = {
  SUPPORTED_CODING_LANGUAGES,
  PUBLIC_JUDGE0_CE_URL,
  getJudge0Config,
  resolveLanguageId,
  mapJudge0Status,
  checkJudge0Health,
  fetchJudge0Languages,
  executeWithJudge0,
  evaluateCodingTestCases,
};
