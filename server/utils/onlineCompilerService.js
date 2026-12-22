const ONLINECOMPILER_API_BASE = "https://api.onlinecompiler.io";
const RUN_SYNC_URL = `${ONLINECOMPILER_API_BASE}/api/run-code-sync/`;
const COMPILERS_URL = `${ONLINECOMPILER_API_BASE}/api/compilers/`;

// Documented free-tier concurrent limit on OnlineCompiler.io is 4 runs/account
const MAX_CONCURRENT_RUNS = Math.max(1, Number(process.env.ONLINECOMPILER_MAX_CONCURRENT || 4));
const DEFAULT_TIMEOUT_MS = Math.max(5000, Math.min(30000, Number(process.env.ONLINECOMPILER_TIMEOUT_MS || 25000)));
const CACHE_TTL_MS = 10 * 60 * 1000;

let inFlightRuns = 0;
let cachedCompilers = null;
let cachedCompilersAt = 0;

// Compiler IDs verified directly against https://api.onlinecompiler.io/api/compilers/
const SUPPORTED_ONLINECOMPILER_LANGUAGES = [
  { id: "python", label: "Python 3.14", compilerId: "python-3.14", judge0Id: 71, monaco: "python", ext: "py", core: true },
  { id: "java", label: "Java (OpenJDK 25)", compilerId: "openjdk-25", judge0Id: 62, monaco: "java", ext: "java", core: true },
  { id: "c", label: "C (GCC 15)", compilerId: "gcc-15", judge0Id: 50, monaco: "c", ext: "c", core: true },
  { id: "cpp", label: "C++ (G++ 15)", compilerId: "g++-15", judge0Id: 54, monaco: "cpp", ext: "cpp", core: true },
  { id: "javascript", label: "JavaScript (Node.js 24)", compilerId: "nodejs-24", judge0Id: 97, monaco: "javascript", ext: "js", core: true },
  { id: "typescript", label: "TypeScript (Deno)", compilerId: "typescript-deno", judge0Id: null, monaco: "typescript", ext: "ts", core: false },
  { id: "go", label: "Go 1.26", compilerId: "go-1.26", judge0Id: null, monaco: "go", ext: "go", core: false },
  { id: "rust", label: "Rust 1.93", compilerId: "rust-1.93", judge0Id: null, monaco: "rust", ext: "rs", core: false },
  { id: "csharp", label: "C# (.NET 10)", compilerId: "dotnet-csharp-10", judge0Id: null, monaco: "csharp", ext: "cs", core: false },
  { id: "kotlin", label: "Kotlin 2.4", compilerId: "kotlin-2.4", judge0Id: null, monaco: "kotlin", ext: "kt", core: false },
  { id: "php", label: "PHP 8.5", compilerId: "php-8.5", judge0Id: null, monaco: "php", ext: "php", core: false },
  { id: "ruby", label: "Ruby 4.0", compilerId: "ruby-4.0", judge0Id: null, monaco: "ruby", ext: "rb", core: false },
  { id: "sql", label: "SQL (SQLite 3)", compilerId: "sqlite-3", judge0Id: null, monaco: "sql", ext: "sql", core: false },
  { id: "bash", label: "Bash 5.2", compilerId: "bash-5.2", judge0Id: null, monaco: "shell", ext: "sh", core: false },
];

const COMPILER_ALIASES = {
  py: "python-3.14",
  python: "python-3.14",
  python3: "python-3.14",
  "python-3.14": "python-3.14",
  "python-3.15": "python-3.15",
  java: "openjdk-25",
  "openjdk-25": "openjdk-25",
  c: "gcc-15",
  "gcc-15": "gcc-15",
  cpp: "g++-15",
  "c++": "g++-15",
  "g++-15": "g++-15",
  "cpp20": "g++-15-cpp20",
  "g++-15-cpp20": "g++-15-cpp20",
  "g++-15-cpp23": "g++-15-cpp23",
  js: "nodejs-24",
  node: "nodejs-24",
  nodejs: "nodejs-24",
  javascript: "nodejs-24",
  "nodejs-24": "nodejs-24",
  "nodejs-26": "nodejs-26",
  ts: "typescript-deno",
  typescript: "typescript-deno",
  "typescript-deno": "typescript-deno",
  go: "go-1.26",
  golang: "go-1.26",
  "go-1.26": "go-1.26",
  rust: "rust-1.93",
  rs: "rust-1.93",
  "rust-1.93": "rust-1.93",
  cs: "dotnet-csharp-10",
  csharp: "dotnet-csharp-10",
  "c#": "dotnet-csharp-10",
  "dotnet-csharp-10": "dotnet-csharp-10",
  kt: "kotlin-2.4",
  kotlin: "kotlin-2.4",
  "kotlin-2.4": "kotlin-2.4",
  php: "php-8.5",
  "php-8.5": "php-8.5",
  rb: "ruby-4.0",
  ruby: "ruby-4.0",
  "ruby-4.0": "ruby-4.0",
  sql: "sqlite-3",
  sqlite: "sqlite-3",
  "sqlite-3": "sqlite-3",
  sh: "bash-5.2",
  bash: "bash-5.2",
  "bash-5.2": "bash-5.2",
  // Judge0 numeric IDs mapped cleanly for backward compatibility
  "71": "python-3.14",
  "92": "python-3.14",
  "100": "python-3.14",
  "109": "python-3.14",
  "62": "openjdk-25",
  "48": "gcc-15",
  "49": "gcc-15",
  "50": "gcc-15",
  "103": "gcc-15",
  "52": "g++-15",
  "53": "g++-15",
  "54": "g++-15",
  "105": "g++-15",
  "63": "nodejs-24",
  "93": "nodejs-24",
  "97": "nodejs-24",
  "102": "nodejs-24",
};

function isPlaceholderKey(raw) {
  const key = String(raw || "").trim();
  if (!key) return false;
  return (
    /^(MY_|YOUR_|REPLACE_WITH|PLACEHOLDER|ENTER_|INSERT_|ONLINECOMPILER_API_KEY|TODO)/i.test(key) ||
    key.length < 10
  );
}

function getOnlineCompilerConfig() {
  const apiKey = String(process.env.ONLINECOMPILER_API_KEY || "").trim();
  if (!apiKey) {
    return {
      configured: false,
      status: "missing",
      mode: "onlinecompiler",
      apiUrl: RUN_SYNC_URL,
      maxConcurrent: MAX_CONCURRENT_RUNS,
    };
  }
  if (isPlaceholderKey(apiKey)) {
    return {
      configured: false,
      status: "placeholder",
      mode: "onlinecompiler",
      apiUrl: RUN_SYNC_URL,
      maxConcurrent: MAX_CONCURRENT_RUNS,
    };
  }
  return {
    configured: true,
    status: "configured",
    mode: "onlinecompiler",
    apiUrl: RUN_SYNC_URL,
    maxConcurrent: MAX_CONCURRENT_RUNS,
  };
}

function resolveCompilerId(languageOrId) {
  if (languageOrId === null || languageOrId === undefined) return null;
  const key = String(languageOrId).trim().toLowerCase();
  if (!key) return null;
  if (COMPILER_ALIASES[key]) return COMPILER_ALIASES[key];
  const matched = SUPPORTED_ONLINECOMPILER_LANGUAGES.find(
    (l) => l.id === key || l.compilerId.toLowerCase() === key
  );
  if (matched) return matched.compilerId;
  // Allow exact compiler IDs returned by the cached /api/compilers/ catalog
  if (Array.isArray(cachedCompilers)) {
    const found = cachedCompilers.find((c) => String(c.id).toLowerCase() === key);
    if (found) return found.id;
  }
  return null;
}

function getLanguageMetaByCompiler(compilerIdOrLang) {
  const resolved = resolveCompilerId(compilerIdOrLang);
  if (!resolved) return null;
  return (
    SUPPORTED_ONLINECOMPILER_LANGUAGES.find((l) => l.compilerId === resolved) || {
      id: resolved,
      label: resolved,
      compilerId: resolved,
      judge0Id: null,
      monaco: "plaintext",
      ext: "txt",
      core: false,
    }
  );
}

function sanitizeErrorText(text) {
  let clean = String(text || "");
  const key = String(process.env.ONLINECOMPILER_API_KEY || "").trim();
  if (key && key.length >= 6) {
    clean = clean.split(key).join("[REDACTED]");
  }
  return clean
    .replace(/Bearer\s+[A-Za-z0-9._-]+/gi, "Bearer [REDACTED]")
    .replace(/Authorization:\s*[^\s,;]+/gi, "Authorization: [REDACTED]")
    .slice(0, 400);
}

async function fetchWithTimeout(url, options = {}, timeoutMs = DEFAULT_TIMEOUT_MS) {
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

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function looksLikeCompilationError(compilerId, errorText, rawStatus = "") {
  const s = String(rawStatus || "").toLowerCase();
  if (s.includes("compil")) return true;
  const err = String(errorText || "");
  if (!err.trim()) return false;
  if (/^(gcc|g\+\+|openjdk|rust|go|dotnet|kotlin|typescript|fsharp)/i.test(compilerId || "")) {
    if (
      /\berror:\s/i.test(err) ||
      /fatal error:/i.test(err) ||
      /undefined reference/i.test(err) ||
      /expected\s+[';)}]/i.test(err) ||
      /cannot find symbol/i.test(err) ||
      /error\[E\d+\]/i.test(err) ||
      /compilation failed/i.test(err) ||
      /error CS\d+/i.test(err) ||
      /syntaxerror|ts\d+:/i.test(err)
    ) {
      return true;
    }
  }
  if (/^(python|nodejs|php|ruby)/i.test(compilerId || "")) {
    if (/\b(SyntaxError|IndentationError|TabError|Parse error)\b/.test(err)) {
      return true;
    }
  }
  return false;
}

function normalizeOnlineCompilerResult(data, compilerId) {
  const output = String(data?.output ?? "");
  const rawError = String(data?.error ?? "");
  const rawStatus = String(data?.status ?? "").trim().toLowerCase();
  const exitCode =
    data?.exit_code !== undefined && data?.exit_code !== null ? Number(data.exit_code) : null;
  const signal = data?.signal ?? null;
  const truncated = Boolean(data?.truncated);

  let normalizedStatus = "Accepted";
  let compileOutput = "";
  let stderr = "";

  const isTimeout =
    rawStatus === "timeout" ||
    rawStatus === "time_limit_exceeded" ||
    rawStatus.includes("time limit") ||
    (signal && /SIGKILL|SIGXCPU/i.test(String(signal)) && /time/i.test(rawError || rawStatus));
  const isOom =
    rawStatus === "memory_limit_exceeded" ||
    rawStatus.includes("memory") ||
    /out of memory|bad_alloc|MemoryError|SIGSEGV.*memory/i.test(rawError);

  if (isTimeout) {
    normalizedStatus = "Time Limit Exceeded";
    stderr = rawError || "Execution exceeded the time limit.";
  } else if (isOom) {
    normalizedStatus = "Memory Limit Exceeded";
    stderr = rawError || "Execution exceeded the memory limit.";
  } else if (exitCode === 0 && (rawStatus === "success" || !rawStatus) && !rawError.trim()) {
    normalizedStatus = "Accepted";
  } else if (exitCode === 0 && (rawStatus === "success" || !rawStatus) && rawError.trim()) {
    // Program succeeded with warnings/output on stderr (e.g., compiler warnings or debug logs)
    normalizedStatus = "Accepted";
    stderr = rawError;
  } else if (looksLikeCompilationError(compilerId, rawError, rawStatus)) {
    normalizedStatus = "Compilation Error";
    compileOutput = rawError;
  } else if (signal) {
    normalizedStatus = `Runtime Error (${signal})`;
    stderr = rawError || `Process terminated by signal ${signal}.`;
  } else if (exitCode !== null && exitCode !== 0) {
    normalizedStatus = "Runtime Error";
    stderr = rawError || `Process exited with code ${exitCode}.`;
  } else if (rawStatus && rawStatus !== "success") {
    normalizedStatus = rawStatus.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
    stderr = rawError;
  } else if (rawError.trim()) {
    normalizedStatus = "Runtime Error";
    stderr = rawError;
  }

  const timeSec =
    data?.time !== undefined && data?.time !== null && data?.time !== ""
      ? String(data.time)
      : data?.total !== undefined && data?.total !== null && data?.total !== ""
        ? String(data.total)
        : null;

  const memoryVal =
    data?.memory !== undefined && data?.memory !== null && data?.memory !== ""
      ? Number(data.memory)
      : null;

  return {
    provider: "onlinecompiler",
    compiler: compilerId,
    stdout: output,
    stderr,
    compile_output: compileOutput,
    compileOutput,
    status: {
      id: normalizedStatus === "Accepted" ? 3 : normalizedStatus === "Compilation Error" ? 6 : 11,
      description: normalizedStatus,
    },
    normalizedStatus,
    exitCode,
    exit_code: exitCode,
    signal,
    truncated,
    time: timeSec,
    memory: Number.isFinite(memoryVal) ? memoryVal : null,
  };
}

function buildUpstreamError(status, data, text, retryAfterHeader = "") {
  const isHtml = /^\s*</.test(text || "");
  const detail = sanitizeErrorText(data?.error || data?.message || data?.detail || "");

  if (
    status === 401 ||
    status === 403 ||
    (status === 404 && /invalid|inactive|api\s*key/i.test(detail))
  ) {
    const err = new Error(
      "OnlineCompiler.io authentication failed (invalid or inactive API key). Verify ONLINECOMPILER_API_KEY in Settings > Secrets."
    );
    err.status = 502;
    err.code = "ONLINECOMPILER_AUTH_ERROR";
    err.retryable = false;
    err.allowFallback = false;
    return err;
  }

  if (status === 429) {
    const waitHint = retryAfterHeader ? ` Please retry after ${retryAfterHeader} seconds.` : " Please wait a few seconds and try again.";
    const err = new Error(
      `OnlineCompiler.io rate limit or free-plan concurrency cap reached (HTTP 429).${waitHint}`
    );
    err.status = 429;
    err.code = "ONLINECOMPILER_RATE_LIMITED";
    err.retryable = true;
    err.allowFallback = true;
    return err;
  }

  if (status === 400 || status === 422) {
    const err = new Error(detail || `OnlineCompiler.io rejected the request (HTTP ${status}).`);
    err.status = 400;
    err.code = "ONLINECOMPILER_VALIDATION_ERROR";
    err.retryable = false;
    err.allowFallback = false;
    return err;
  }

  if (status === 502 || status === 503 || status === 504 || isHtml) {
    const err = new Error(
      `OnlineCompiler.io is temporarily unavailable (HTTP ${status || 503}). No fake output is shown.`
    );
    err.status = 503;
    err.code = "ONLINECOMPILER_UNAVAILABLE";
    err.providerStatus = status;
    err.retryable = true;
    err.allowFallback = true;
    return err;
  }

  const err = new Error(
    detail
      ? `OnlineCompiler.io error (HTTP ${status}): ${detail}`
      : `OnlineCompiler.io returned HTTP ${status}.`
  );
  err.status = 502;
  err.code = "ONLINECOMPILER_API_ERROR";
  err.providerStatus = status;
  err.retryable = status >= 500;
  err.allowFallback = status >= 500;
  return err;
}

function normalizeNetworkError(err) {
  if (err?.code && String(err.code).startsWith("ONLINECOMPILER_")) return err;
  if (err?.name === "AbortError") {
    const timeoutErr = new Error(
      "OnlineCompiler.io execution timed out. Simplify your program or retry shortly."
    );
    timeoutErr.status = 504;
    timeoutErr.code = "ONLINECOMPILER_TIMEOUT";
    timeoutErr.retryable = true;
    timeoutErr.allowFallback = false;
    return timeoutErr;
  }
  const netErr = new Error(
    "Could not reach OnlineCompiler.io execution service. Check connectivity or try again shortly."
  );
  netErr.status = 503;
  netErr.code = "ONLINECOMPILER_UNREACHABLE";
  netErr.retryable = true;
  netErr.allowFallback = true;
  return netErr;
}

async function fetchOnlineCompilerList() {
  if (cachedCompilers && Date.now() - cachedCompilersAt < CACHE_TTL_MS) {
    return cachedCompilers;
  }
  try {
    const res = await fetchWithTimeout(COMPILERS_URL, { method: "GET" }, 8000);
    const { data, isJson } = await safeReadJsonOrText(res);
    if (res.ok && isJson && Array.isArray(data?.compilers)) {
      cachedCompilers = data.compilers.map((c) => ({
        id: String(c.id || ""),
        name: String(c.name || ""),
      }));
      cachedCompilersAt = Date.now();
      return cachedCompilers;
    }
  } catch {
    // Non-fatal: fallback to verified static catalog
  }
  return SUPPORTED_ONLINECOMPILER_LANGUAGES.map((l) => ({ id: l.compilerId, name: l.label }));
}

async function checkOnlineCompilerHealth() {
  const cfg = getOnlineCompilerConfig();
  try {
    const res = await fetchWithTimeout(COMPILERS_URL, { method: "GET" }, 6000);
    const { data, isJson } = await safeReadJsonOrText(res);
    const compilerCount = isJson && Array.isArray(data?.compilers) ? data.compilers.length : 0;
    return {
      configured: cfg.configured,
      status: cfg.status,
      apiUrl: RUN_SYNC_URL,
      reachable: res.ok,
      httpStatus: res.status,
      compilerCount,
      maxConcurrent: cfg.maxConcurrent,
    };
  } catch (err) {
    return {
      configured: cfg.configured,
      status: cfg.status,
      apiUrl: RUN_SYNC_URL,
      reachable: false,
      error: err?.name === "AbortError" ? "Timeout" : "Unreachable",
      maxConcurrent: cfg.maxConcurrent,
    };
  }
}

async function executeWithOnlineCompiler({
  sourceCode,
  languageId,
  language,
  stdin = "",
  timeoutMs = DEFAULT_TIMEOUT_MS,
}) {
  const cfg = getOnlineCompilerConfig();
  if (!cfg.configured) {
    const err = new Error(
      cfg.status === "placeholder"
        ? "ONLINECOMPILER_API_KEY is set to a placeholder value. Update it in Settings > Secrets."
        : "ONLINECOMPILER_API_KEY is not configured in backend environment secrets."
    );
    err.status = 503;
    err.code = "ONLINECOMPILER_NOT_CONFIGURED";
    err.allowFallback = true;
    throw err;
  }

  const compilerId = resolveCompilerId(language || languageId);
  if (!compilerId) {
    const err = new Error(
      "Unsupported language for OnlineCompiler.io. Supported: Python, Java, C, C++, JavaScript, TypeScript, Go, Rust, C#, Kotlin, PHP, Ruby, SQL, Bash."
    );
    err.status = 400;
    err.code = "ONLINECOMPILER_UNSUPPORTED_LANGUAGE";
    err.allowFallback = false;
    throw err;
  }

  if (inFlightRuns >= MAX_CONCURRENT_RUNS) {
    const busyErr = new Error(
      `OnlineCompiler.io concurrency limit reached (${MAX_CONCURRENT_RUNS} active runs on current plan). Please wait a few seconds and retry.`
    );
    busyErr.status = 429;
    busyErr.code = "ONLINECOMPILER_QUEUE_FULL";
    busyErr.retryable = true;
    busyErr.allowFallback = false;
    throw busyErr;
  }

  const payload = {
    compiler: compilerId,
    code: String(sourceCode || ""),
    input: String(stdin ?? ""),
  };

  const apiKey = String(process.env.ONLINECOMPILER_API_KEY || "").trim();
  const maxRetries = 1;

  inFlightRuns += 1;
  try {
    let lastError = null;
    for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
      try {
        const response = await fetchWithTimeout(
          RUN_SYNC_URL,
          {
            method: "POST",
            headers: {
              // OnlineCompiler.io expects the raw API key in the Authorization header (no Bearer prefix)
              Authorization: apiKey,
              "Content-Type": "application/json",
              Accept: "application/json",
            },
            body: JSON.stringify(payload),
          },
          timeoutMs
        );

        const { data, text, isJson } = await safeReadJsonOrText(response);
        if (!response.ok || !isJson) {
          throw buildUpstreamError(
            response.status,
            data,
            text,
            response.headers.get("retry-after") || ""
          );
        }

        return normalizeOnlineCompilerResult(data, compilerId);
      } catch (err) {
        lastError = normalizeNetworkError(err);
        if (
          lastError.retryable &&
          attempt < maxRetries &&
          lastError.code === "ONLINECOMPILER_UNAVAILABLE"
        ) {
          await sleep(600);
          continue;
        }
        throw lastError;
      }
    }
    throw lastError;
  } finally {
    inFlightRuns = Math.max(0, inFlightRuns - 1);
  }
}

async function evaluateOnlineCompilerTestCases({
  sourceCode,
  languageId,
  language,
  testCases = [],
  timeoutMs = DEFAULT_TIMEOUT_MS,
}) {
  const results = [];
  let passedCount = 0;
  let overallStatus = "Accepted";
  let maxTimeMs = 0;
  let maxMemoryKb = 0;

  for (let i = 0; i < testCases.length; i += 1) {
    const tc = testCases[i];
    const exec = await executeWithOnlineCompiler({
      sourceCode,
      languageId,
      language,
      stdin: tc.input || "",
      timeoutMs,
    });

    const actualOut = String(exec.stdout || "").trim();
    const expectedOut = String(tc.expectedOutput || "").trim();
    const statusLabel = exec.normalizedStatus || "Runtime Error";
    const execOk =
      statusLabel === "Accepted" &&
      !exec.compileOutput &&
      (exec.exitCode === 0 || exec.exitCode === null);

    const passed = execOk && actualOut === expectedOut;

    if (passed) {
      passedCount += 1;
    } else if (overallStatus === "Accepted") {
      overallStatus = execOk ? "Wrong Answer" : statusLabel;
    }

    const tVal = exec.time ? Number(exec.time) * 1000 : 0;
    if (Number.isFinite(tVal) && tVal > maxTimeMs) maxTimeMs = tVal;
    const mVal = exec.memory ? Number(exec.memory) : 0;
    if (Number.isFinite(mVal) && mVal > maxMemoryKb) maxMemoryKb = mVal;

    results.push({
      index: i + 1,
      isHidden: Boolean(tc.isHidden),
      passed,
      status: passed ? "Accepted" : execOk ? "Wrong Answer" : statusLabel,
      time: exec.time || null,
      memory: exec.memory || null,
      exitCode: exec.exitCode,
      stdout: tc.isHidden ? undefined : exec.stdout || "",
      stderr: tc.isHidden
        ? exec.stderr
          ? "Runtime error occurred on hidden test case."
          : ""
        : exec.stderr || "",
      compileOutput: exec.compileOutput || "",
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
    provider: "onlinecompiler",
    mode: "onlinecompiler",
    overallStatus: passedCount === testCases.length && testCases.length > 0 ? "Accepted" : overallStatus,
    passedCount,
    totalCount: testCases.length,
    maxTimeMs: Math.round(maxTimeMs * 10) / 10,
    maxMemoryKb,
    results,
  };
}

module.exports = {
  ONLINECOMPILER_API_BASE,
  RUN_SYNC_URL,
  COMPILERS_URL,
  SUPPORTED_ONLINECOMPILER_LANGUAGES,
  getOnlineCompilerConfig,
  resolveCompilerId,
  getLanguageMetaByCompiler,
  normalizeOnlineCompilerResult,
  fetchOnlineCompilerList,
  checkOnlineCompilerHealth,
  executeWithOnlineCompiler,
  evaluateOnlineCompilerTestCases,
};
