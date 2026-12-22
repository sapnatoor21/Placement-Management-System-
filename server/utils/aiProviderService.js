const DEFAULT_TIMEOUT_MS = Number(process.env.AI_REQUEST_TIMEOUT_MS || 45000);
const DEFAULT_GEMINI_MODEL = "gemini-helium";

const SCHEMA_TYPE = Object.freeze({
  OBJECT: "object",
  STRING: "string",
  INTEGER: "integer",
  NUMBER: "number",
  BOOLEAN: "boolean",
  ARRAY: "array",
});

const PROVIDER_IDS = ["openrouter", "groq", "gemini", "openai"];

// In-memory runtime health telemetry (never stores keys or secrets)
const providerTelemetry = new Map(
  PROVIDER_IDS.map((id) => [
    id,
    {
      lastStatus: "untested", // "untested" | "working" | "unavailable" | "error"
      lastCheckedAt: null,
      lastLatencyMs: null,
      lastError: "",
      lastModel: "",
      successCount: 0,
      failureCount: 0,
    },
  ])
);

function recordTelemetry(providerId, { ok, latencyMs, model, errorMessage }) {
  const entry = providerTelemetry.get(providerId);
  if (!entry) return;
  entry.lastCheckedAt = new Date().toISOString();
  entry.lastLatencyMs = typeof latencyMs === "number" ? Math.round(latencyMs) : null;
  entry.lastModel = String(model || "");
  if (ok) {
    entry.lastStatus = "working";
    entry.lastError = "";
    entry.successCount += 1;
  } else {
    entry.lastStatus = "unavailable";
    entry.lastError = sanitizeErrorMessage(errorMessage);
    entry.failureCount += 1;
  }
}

function sanitizeErrorMessage(msg) {
  let clean = String(msg || "Unknown provider error.").slice(0, 400);
  // Redact anything resembling API keys or bearer tokens
  clean = clean
    .replace(/\b(sk-[A-Za-z0-9_-]{12,}|gsk_[A-Za-z0-9_-]{12,}|AIza[A-Za-z0-9_-]{12,}|AQ\.[A-Za-z0-9_.-]{12,})\b/g, "[REDACTED]")
    .replace(/Bearer\s+[A-Za-z0-9._-]+/gi, "Bearer [REDACTED]");
  return clean;
}

function isPlaceholderValue(val) {
  const k = String(val || "").trim();
  if (!k) return false;
  return (
    /^(MY_API_KEY|MY_GEMINI_API_KEY|MY_KEY|YOUR_|REPLACE_WITH|PLACEHOLDER|ENTER_|INSERT_|GEMINI_API_KEY|OPENROUTER_API_KEY|GROQ_API_KEY|OPENAI_API_KEY|TODO)/i.test(k) ||
    k.length < 18
  );
}

function normalizeProviderId(val) {
  const p = String(val || "").trim().toLowerCase();
  return PROVIDER_IDS.includes(p) ? p : "";
}

function getProviderConfig(providerId) {
  switch (providerId) {
    case "openrouter": {
      const apiKey = String(process.env.OPENROUTER_API_KEY || "").trim();
      const model = String(process.env.OPENROUTER_MODEL || "").trim();
      return {
        id: "openrouter",
        label: "OpenRouter",
        endpoint: "https://openrouter.ai/api/v1/chat/completions",
        apiKeyEnv: "OPENROUTER_API_KEY",
        modelEnv: "OPENROUTER_MODEL",
        apiKey,
        model,
        requiresExplicitModel: true,
      };
    }
    case "groq": {
      const apiKey = String(process.env.GROQ_API_KEY || "").trim();
      const model = String(process.env.GROQ_MODEL || "").trim();
      return {
        id: "groq",
        label: "Groq",
        endpoint: "https://api.groq.com/openai/v1/chat/completions",
        apiKeyEnv: "GROQ_API_KEY",
        modelEnv: "GROQ_MODEL",
        apiKey,
        model,
        requiresExplicitModel: true,
      };
    }
    case "openai": {
      const apiKey = String(process.env.OPENAI_API_KEY || "").trim();
      const model = String(process.env.OPENAI_MODEL || "").trim();
      return {
        id: "openai",
        label: "OpenAI",
        endpoint: "https://api.openai.com/v1/chat/completions",
        apiKeyEnv: "OPENAI_API_KEY",
        modelEnv: "OPENAI_MODEL",
        apiKey,
        model,
        requiresExplicitModel: true,
      };
    }
    case "gemini": {
      const myGeminiKey = String(process.env.MY_GEMINI_API_KEY || "").trim();
      const reservedGeminiKey = String(process.env.GEMINI_API_KEY || "").trim();
      const legacyAiKey = String(process.env.AI_API_KEY || "").trim();

      let apiKey = "";
      let keySource = "none";
      if (myGeminiKey && !isPlaceholderValue(myGeminiKey)) {
        apiKey = myGeminiKey;
        keySource = "MY_GEMINI_API_KEY";
      } else if (reservedGeminiKey && !isPlaceholderValue(reservedGeminiKey)) {
        apiKey = reservedGeminiKey;
        keySource = "GEMINI_API_KEY";
      } else if (legacyAiKey && !isPlaceholderValue(legacyAiKey)) {
        apiKey = legacyAiKey;
        keySource = "AI_API_KEY";
      } else if (myGeminiKey) {
        apiKey = myGeminiKey;
        keySource = "MY_GEMINI_API_KEY";
      } else if (reservedGeminiKey) {
        apiKey = reservedGeminiKey;
        keySource = "GEMINI_API_KEY";
      } else if (legacyAiKey) {
        apiKey = legacyAiKey;
        keySource = "AI_API_KEY";
      }

      const configuredModel = String(process.env.AI_MODEL || "").trim();
      const model =
        !configuredModel || /^gemini-(1\.5|2\.0|pro$|3\.8-flash$)/i.test(configuredModel)
          ? DEFAULT_GEMINI_MODEL
          : configuredModel;
      return {
        id: "gemini",
        label: "Google Gemini",
        endpoint: "Interactions API (@google/genai)",
        apiKeyEnv: keySource === "none" ? "MY_GEMINI_API_KEY" : keySource,
        keySource,
        modelEnv: "AI_MODEL",
        apiKey,
        model,
        requiresExplicitModel: false,
      };
    }
    default:
      return null;
  }
}

function inspectProvider(providerId) {
  const cfg = getProviderConfig(providerId);
  if (!cfg) return null;
  const telemetry = providerTelemetry.get(providerId) || {};

  let configStatus = "configured";
  let reason = "";
  let configured = true;

  if (!cfg.apiKey) {
    configured = false;
    configStatus = "not_configured";
    reason = `Missing ${cfg.apiKeyEnv}.`;
  } else if (isPlaceholderValue(cfg.apiKey)) {
    configured = false;
    configStatus = "placeholder";
    reason = `${cfg.apiKeyEnv} is set to a placeholder or invalid value. Update it in Settings > Secrets.`;
  } else if (cfg.requiresExplicitModel && !cfg.model) {
    configured = false;
    configStatus = "missing_model";
    reason = `Missing ${cfg.modelEnv}. Set an explicit model ID for ${cfg.label}.`;
  }

  // Truthful combined status: never call an integration "working" merely because a key exists
  const runtimeStatus = !configured
    ? configStatus
    : telemetry.lastStatus === "working"
      ? "working"
      : telemetry.lastStatus === "unavailable"
        ? "unavailable"
        : "configured";

  return {
    id: cfg.id,
    label: cfg.label,
    endpoint: cfg.endpoint,
    apiKeyEnv: cfg.apiKeyEnv,
    keySource: cfg.keySource || cfg.apiKeyEnv,
    modelEnv: cfg.modelEnv,
    configured,
    configStatus,
    runtimeStatus,
    model: cfg.model || "",
    reason,
    telemetry: {
      lastStatus: telemetry.lastStatus || "untested",
      lastCheckedAt: telemetry.lastCheckedAt || null,
      lastLatencyMs: telemetry.lastLatencyMs ?? null,
      lastError: telemetry.lastError || "",
      successCount: telemetry.successCount || 0,
      failureCount: telemetry.failureCount || 0,
    },
  };
}

function getProviderOrder() {
  const primary = normalizeProviderId(process.env.AI_PRIMARY_PROVIDER) || "openrouter";
  const fallback = normalizeProviderId(process.env.AI_FALLBACK_PROVIDER) || "groq";
  const rawOrder = [primary, fallback, "openrouter", "groq", "gemini", "openai"];
  return Array.from(new Set(rawOrder.filter(Boolean)));
}

function getActiveProviderChain() {
  return getProviderOrder()
    .map((id) => ({ id, cfg: getProviderConfig(id), info: inspectProvider(id) }))
    .filter((item) => item.info && item.info.configured);
}

function getAllProvidersHealth() {
  const primary = normalizeProviderId(process.env.AI_PRIMARY_PROVIDER) || "openrouter";
  const fallback = normalizeProviderId(process.env.AI_FALLBACK_PROVIDER) || "groq";
  const providers = getProviderOrder().map((id) => inspectProvider(id));
  const configuredProviders = providers.filter((p) => p.configured);
  const workingProviders = providers.filter((p) => p.runtimeStatus === "working");
  return {
    primaryProvider: primary,
    fallbackProvider: fallback,
    configured: configuredProviders.length > 0,
    activeProvider: configuredProviders[0]?.id || null,
    activeModel: configuredProviders[0]?.model || null,
    workingCount: workingProviders.length,
    configuredCount: configuredProviders.length,
    providers,
  };
}

function parseJsonResponse(text) {
  if (!text) return {};
  const cleaned = String(text)
    .trim()
    .replace(/^```json\s*/i, "")
    .replace(/^```\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();

  try {
    return JSON.parse(cleaned);
  } catch {
    const firstBrace = cleaned.indexOf("{");
    const lastBrace = cleaned.lastIndexOf("}");
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      return JSON.parse(cleaned.substring(firstBrace, lastBrace + 1));
    }
    const err = new Error("AI response was not valid JSON.");
    err.status = 502;
    err.statusCode = 502;
    throw err;
  }
}

function toJsonSchema(schema) {
  if (!schema || typeof schema !== "object") return undefined;
  const out = {};
  if (schema.type) {
    const t = String(schema.type).toLowerCase();
    out.type = ["object", "string", "integer", "number", "boolean", "array"].includes(t)
      ? t
      : "string";
  }
  if (schema.description) out.description = String(schema.description);
  if (Array.isArray(schema.enum) && schema.enum.length > 0) out.enum = schema.enum;
  if (schema.properties && typeof schema.properties === "object") {
    const props = {};
    for (const [k, v] of Object.entries(schema.properties)) {
      const converted = toJsonSchema(v);
      if (converted) props[k] = converted;
    }
    if (Object.keys(props).length > 0) {
      out.properties = props;
      if (Array.isArray(schema.required)) {
        const validReq = schema.required.filter((key) =>
          Object.prototype.hasOwnProperty.call(props, key)
        );
        if (validReq.length > 0) out.required = validReq;
      }
    } else if (out.type === "object") {
      return undefined;
    }
  } else if (out.type === "object") {
    return undefined;
  }
  if (schema.items) {
    const itemSchema = toJsonSchema(schema.items);
    if (itemSchema) {
      out.items = itemSchema;
    } else if (out.type === "array") {
      out.items = { type: "string" };
    }
  }
  return out;
}

function isRetryableStatusOrError(status, message) {
  if (status === 400 || status === 401 || status === 403 || status === 422) {
    return false;
  }
  if (status === 408 || status === 429 || (status >= 500 && status <= 504)) {
    return true;
  }
  return /timeout|timed out|abort|ECONNRESET|ETIMEDOUT|ENOTFOUND|EAI_AGAIN|fetch failed|overloaded|rate.?limit|quota/i.test(
    String(message || "")
  );
}

function buildProviderHttpError(providerLabel, status, rawMessage) {
  const safeMsg = sanitizeErrorMessage(rawMessage);
  let userMessage = `${providerLabel} request failed.`;
  if (status === 401) {
    userMessage = `${providerLabel} authentication failed. Verify the configured API key in Settings > Secrets.`;
  } else if (status === 403) {
    userMessage = `${providerLabel} denied access for this key or model. Check project permissions and model availability.`;
  } else if (status === 404) {
    userMessage = `${providerLabel} model or endpoint was not found. Verify the configured model name.`;
  } else if (status === 429) {
    userMessage = `${providerLabel} rate limit or quota exceeded. Please try again later.`;
  } else if (status === 400) {
    userMessage = `${providerLabel} rejected the request: ${safeMsg}`;
  } else if (status >= 500 && status <= 504) {
    userMessage = `${providerLabel} is temporarily unavailable (HTTP ${status}).`;
  } else if (safeMsg) {
    userMessage = `${providerLabel}: ${safeMsg}`;
  }
  const err = new Error(userMessage);
  err.status = status >= 400 && status < 600 ? status : 502;
  err.statusCode = err.status;
  return err;
}

function extractGeminiText(interaction) {
  if (!interaction) return "";
  if (typeof interaction.output_text === "string" && interaction.output_text.trim()) {
    return interaction.output_text.trim();
  }
  const chunks = [];
  if (Array.isArray(interaction.steps)) {
    for (const step of interaction.steps) {
      if (Array.isArray(step?.outputs)) {
        for (const out of step.outputs) {
          if (typeof out?.text === "string" && out.text.trim()) chunks.push(out.text);
        }
      }
      if (typeof step?.text === "string" && step.text.trim()) chunks.push(step.text);
    }
  }
  if (Array.isArray(interaction.outputs)) {
    for (const out of interaction.outputs) {
      if (typeof out?.text === "string" && out.text.trim()) chunks.push(out.text);
    }
  }
  if (typeof interaction.text === "string" && interaction.text.trim()) {
    chunks.push(interaction.text);
  }
  return chunks.join("\n").trim();
}

async function callOpenAiCompatibleProvider(cfg, systemInstruction, userPrompt, jsonSchema, timeoutMs) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  const schemaHint = jsonSchema
    ? `\n\nReturn strictly valid JSON matching this JSON schema:\n${JSON.stringify(jsonSchema)}`
    : "\n\nReturn strictly valid JSON only.";

  const headers = {
    "Content-Type": "application/json",
    Authorization: `Bearer ${cfg.apiKey}`,
  };
  if (cfg.id === "openrouter") {
    headers["HTTP-Referer"] = process.env.APP_URL || process.env.CLIENT_URL || "http://localhost:3000";
    headers["X-Title"] = "Placement Management System";
  }

  const body = {
    model: cfg.model,
    temperature: 0.2,
    messages: [
      {
        role: "system",
        content: `${String(systemInstruction || "You are a helpful career assistant.")}${schemaHint}`,
      },
      { role: "user", content: String(userPrompt || "") },
    ],
    response_format: { type: "json_object" },
  };

  try {
    const response = await fetch(cfg.endpoint, {
      method: "POST",
      headers,
      body: JSON.stringify(body),
      signal: controller.signal,
    });

    if (!response.ok) {
      let rawErr = `HTTP ${response.status}`;
      try {
        const errJson = await response.json();
        rawErr = errJson?.error?.message || errJson?.message || rawErr;
      } catch {
        rawErr = (await response.text().catch(() => rawErr)).slice(0, 300);
      }
      throw buildProviderHttpError(cfg.label, response.status, rawErr);
    }

    const data = await response.json();
    const content = data?.choices?.[0]?.message?.content;
    if (Array.isArray(content)) {
      return content.map((p) => p?.text || "").join("\n").trim();
    }
    return String(content || "").trim();
  } catch (err) {
    if (err?.name === "AbortError") {
      const timeoutErr = new Error(`${cfg.label} request timed out after ${timeoutMs}ms.`);
      timeoutErr.status = 504;
      timeoutErr.statusCode = 504;
      throw timeoutErr;
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

function extractGeminiUsage(interaction) {
  const u = interaction?.usage || interaction?.usage_metadata || interaction?.usageMetadata || null;
  if (!u || typeof u !== "object") return null;
  const inputTokens = Number(u.total_input_tokens ?? u.input_tokens ?? u.prompt_token_count ?? u.promptTokenCount ?? NaN);
  const outputTokens = Number(u.total_output_tokens ?? u.output_tokens ?? u.candidates_token_count ?? u.candidatesTokenCount ?? NaN);
  const thoughtTokens = Number(u.total_thought_tokens ?? u.thought_tokens ?? u.thoughts_token_count ?? NaN);
  const totalTokens = Number(u.total_tokens ?? u.totalTokenCount ?? NaN);
  const result = {};
  if (Number.isFinite(inputTokens)) result.inputTokens = inputTokens;
  if (Number.isFinite(outputTokens)) result.outputTokens = outputTokens;
  if (Number.isFinite(thoughtTokens)) result.thoughtTokens = thoughtTokens;
  if (Number.isFinite(totalTokens)) result.totalTokens = totalTokens;
  return Object.keys(result).length > 0 ? result : null;
}

async function callSingleGeminiModel(ai, modelName, systemInstruction, userPrompt, jsonSchema, timeoutMs) {
  const configuredThinking = String(process.env.GEMINI_THINKING_LEVEL || "low").trim().toLowerCase();
  const validThinking = ["minimal", "low", "medium", "high"].includes(configuredThinking)
    ? configuredThinking
    : "low";

  const payload = {
    model: modelName,
    input: String(userPrompt || ""),
    store: false,
    system_instruction: String(
      systemInstruction ||
        "You are a helpful placement and career development assistant. Respond with valid JSON only."
    ),
    ...(/^gemini-helium$/i.test(modelName)
      ? { generation_config: { thinking_level: validThinking } }
      : {}),
    ...(jsonSchema
      ? {
          response_format: {
            type: "text",
            mime_type: "application/json",
            schema: jsonSchema,
          },
        }
      : {
          response_format: {
            type: "text",
            mime_type: "application/json",
          },
        }),
  };

  let timer;
  const timeoutPromise = new Promise((_, reject) => {
    timer = setTimeout(() => {
      const err = new Error(`Google Gemini (${modelName}) request timed out after ${timeoutMs}ms.`);
      err.status = 504;
      err.statusCode = 504;
      reject(err);
    }, timeoutMs);
  });

  try {
    const interaction = await Promise.race([ai.interactions.create(payload), timeoutPromise]);
    return {
      text: extractGeminiText(interaction),
      usage: extractGeminiUsage(interaction),
      modelUsed: modelName,
    };
  } catch (err) {
    const status = Number(err?.status || err?.statusCode || err?.httpMeta?.response?.status || 0) || 502;
    const raw =
      err?.error?.message ||
      err?.message ||
      "Gemini request failed.";
    throw buildProviderHttpError("Google Gemini", status, raw);
  } finally {
    clearTimeout(timer);
  }
}

async function callGeminiProvider(cfg, systemInstruction, userPrompt, jsonSchema, timeoutMs) {
  const { GoogleGenAI } = await import("@google/genai");
  const ai = new GoogleGenAI({
    apiKey: cfg.apiKey,
    httpOptions: {
      headers: { "User-Agent": "aistudio-build" },
    },
  });

  const fallbackModels =
    /^gemini-helium$/i.test(cfg.model) ? [cfg.model, "gemini-3.5-flash-lite"] : [cfg.model];
  let lastErr = null;
  for (let i = 0; i < fallbackModels.length; i += 1) {
    const candidate = fallbackModels[i];
    const perModelTimeout = fallbackModels.length > 1 ? Math.min(timeoutMs, 22000) : timeoutMs;
    try {
      return await callSingleGeminiModel(ai, candidate, systemInstruction, userPrompt, jsonSchema, perModelTimeout);
    } catch (err) {
      lastErr = err;
      const status = Number(err?.status || err?.statusCode || 502);
      const canTryNext = i < fallbackModels.length - 1 && (status === 429 || status === 503 || status === 504);
      if (!canTryNext) throw err;
      console.warn(`[AI] Gemini model ${candidate} returned HTTP ${status}; trying free-tier fallback ${fallbackModels[i + 1]}.`);
    }
  }
  throw lastErr;
}

async function invokeSingleProvider(cfg, systemInstruction, userPrompt, jsonSchema, timeoutMs) {
  const maxAttempts = 2;
  let lastErr = null;
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    const t0 = Date.now();
    try {
      let rawText = "";
      let usage = null;
      let modelUsed = cfg.model;
      if (cfg.id === "gemini") {
        const gRes = await callGeminiProvider(cfg, systemInstruction, userPrompt, jsonSchema, timeoutMs);
        rawText = gRes.text;
        usage = gRes.usage || null;
        if (gRes.modelUsed) modelUsed = gRes.modelUsed;
      } else {
        rawText = await callOpenAiCompatibleProvider(cfg, systemInstruction, userPrompt, jsonSchema, timeoutMs);
      }

      if (!rawText) {
        const emptyErr = new Error(`${cfg.label} returned an empty response.`);
        emptyErr.status = 502;
        emptyErr.statusCode = 502;
        throw emptyErr;
      }

      const parsed = parseJsonResponse(rawText);
      const latencyMs = Date.now() - t0;
      recordTelemetry(cfg.id, { ok: true, latencyMs, model: modelUsed });
      return { parsed, provider: cfg.id, providerLabel: cfg.label, model: modelUsed, latencyMs, usage };
    } catch (err) {
      const latencyMs = Date.now() - t0;
      const status = Number(err?.status || err?.statusCode || 502);
      recordTelemetry(cfg.id, { ok: false, latencyMs, model: cfg.model, errorMessage: err?.message });
      lastErr = err;
      const canRetry =
        attempt < maxAttempts &&
        status !== 429 &&
        status !== 504 &&
        isRetryableStatusOrError(status, err?.message);
      if (!canRetry) break;
      await new Promise((r) => setTimeout(r, 700 * attempt));
    }
  }
  throw lastErr;
}

async function generateStructuredJson(systemInstruction, userPrompt, responseSchema = undefined, options = {}) {
  const chain = getActiveProviderChain();
  if (chain.length === 0) {
    const all = getAllProvidersHealth().providers;
    const summary = all
      .filter((p) => p.configStatus === "placeholder" || p.configStatus === "missing_model")
      .map((p) => `${p.label}: ${p.reason}`)
      .join(" ");
    const err = new Error(
      summary
        ? `No AI provider is ready. ${summary}`
        : "No AI provider is configured. Set MY_GEMINI_API_KEY (free tier), OPENROUTER_API_KEY + OPENROUTER_MODEL, GROQ_API_KEY + GROQ_MODEL, or OPENAI_API_KEY + OPENAI_MODEL in Settings > Secrets."
    );
    err.status = 503;
    err.statusCode = 503;
    throw err;
  }

  const jsonSchema = toJsonSchema(responseSchema);
  const timeoutMs = Number(options.timeoutMs || DEFAULT_TIMEOUT_MS);
  const errors = [];

  for (const item of chain) {
    try {
      const res = await invokeSingleProvider(
        item.cfg,
        systemInstruction,
        userPrompt,
        jsonSchema,
        timeoutMs
      );
      if (options.returnMeta) return res;
      return res.parsed;
    } catch (err) {
      const status = Number(err?.status || err?.statusCode || 502);
      const safeErrMsg = sanitizeErrorMessage(err?.message);
      errors.push(
        safeErrMsg.startsWith(item.cfg.label) ? safeErrMsg : `${item.cfg.label}: ${safeErrMsg}`
      );
      // Never fallback on invalid input or authentication errors
      if (status === 400 || status === 401 || status === 403 || status === 422) {
        throw err;
      }
      if (!isRetryableStatusOrError(status, err?.message)) {
        throw err;
      }
      console.warn(`[AI] ${item.cfg.label} unavailable (${status}); trying fallback provider if configured.`);
    }
  }

  const finalStatus = chain.length === 1 && /rate limit|quota exceeded/i.test(errors[0] || "") ? 429 : 503;
  const combinedErr = new Error(
    finalStatus === 429
      ? errors[0]
      : `All configured AI providers are temporarily unavailable. ${errors.join(" | ")}`
  );
  combinedErr.status = finalStatus;
  combinedErr.statusCode = finalStatus;
  throw combinedErr;
}

async function probeProvider(providerId, { confirmedPaid = false } = {}) {
  const id = normalizeProviderId(providerId);
  if (!id) {
    const err = new Error(`Unsupported AI provider: ${providerId}`);
    err.status = 400;
    err.statusCode = 400;
    throw err;
  }
  const info = inspectProvider(id);
  const checkedAt = new Date().toISOString();
  const isPaid = id === "openai";
  if (!info.configured) {
    return {
      ...info,
      provider: id,
      isPaid,
      status: "not_configured",
      httpStatus: null,
      checkedAt,
      probeOk: false,
      message: info.reason,
    };
  }
  if (isPaid && !confirmedPaid) {
    return {
      ...info,
      provider: id,
      isPaid: true,
      status: "confirmation_required",
      httpStatus: null,
      checkedAt,
      probeOk: false,
      requiresConfirmation: true,
      message: "OpenAI is a billed API. Confirm explicitly as Admin before sending a live test request.",
    };
  }
  const cfg = getProviderConfig(id);
  try {
    const result = await invokeSingleProvider(
      cfg,
      "Return strictly valid JSON with a boolean field ok set to true and a short string field status set to 'ready'.",
      "Ping health check.",
      {
        type: "object",
        properties: {
          ok: { type: "boolean" },
          status: { type: "string" },
        },
        required: ["ok", "status"],
      },
      15000
    );
    const probeOk = Boolean(result.parsed?.ok !== false);
    return {
      ...inspectProvider(id),
      provider: id,
      isPaid,
      status: probeOk ? "passed" : "failed",
      httpStatus: 200,
      modelUsed: result.model || cfg.model,
      checkedAt: new Date().toISOString(),
      probeOk,
      probeLatencyMs: result.latencyMs,
      message: `${cfg.label} (${result.model || cfg.model}) responded with valid JSON in ${result.latencyMs}ms.`,
    };
  } catch (err) {
    const statusCode = Number(err?.status || err?.statusCode || 0) || null;
    return {
      ...inspectProvider(id),
      provider: id,
      isPaid,
      status: "failed",
      httpStatus: statusCode,
      checkedAt: new Date().toISOString(),
      probeOk: false,
      message: sanitizeErrorMessage(err?.message),
    };
  }
}

module.exports = {
  PROVIDER_IDS,
  SCHEMA_TYPE,
  DEFAULT_GEMINI_MODEL,
  isPlaceholderValue,
  getProviderConfig,
  inspectProvider,
  getProviderOrder,
  getActiveProviderChain,
  getAllProvidersHealth,
  generateStructuredJson,
  probeProvider,
  sanitizeErrorMessage,
};
