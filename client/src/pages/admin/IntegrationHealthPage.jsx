import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  AlertCircle,
  CheckCircle2,
  Cloud,
  Code2,
  Cpu,
  Database,
  FileText,
  KeyRound,
  LoaderCircle,
  Mail,
  RefreshCw,
  ShieldAlert,
  Video,
  XCircle,
} from 'lucide-react';
import { api } from '../../services/api';

const STATUS_META = {
  working: { label: 'Passed', cls: 'border-emerald-200 bg-emerald-50 text-emerald-800', icon: CheckCircle2 },
  passed: { label: 'Passed', cls: 'border-emerald-200 bg-emerald-50 text-emerald-800', icon: CheckCircle2 },
  failed: { label: 'Failed', cls: 'border-rose-200 bg-rose-50 text-rose-800', icon: XCircle },
  documentation_required: { label: 'Documentation Required', cls: 'border-amber-200 bg-amber-50 text-amber-900', icon: FileText },
  confirmation_required: { label: 'Admin Confirm Required', cls: 'border-amber-200 bg-amber-50 text-amber-900', icon: ShieldAlert },
  configured: { label: 'Configured (untested)', cls: 'border-blue-200 bg-blue-50 text-blue-800', icon: Activity },
  dev_persistent: { label: 'Dev Persistent File', cls: 'border-blue-200 bg-blue-50 text-blue-800', icon: KeyRound },
  offline_fallback: { label: 'Offline JSON Fallback', cls: 'border-amber-200 bg-amber-50 text-amber-800', icon: Database },
  local_fallback: { label: 'Local Disk Fallback', cls: 'border-amber-200 bg-amber-50 text-amber-800', icon: Cloud },
  placeholder: { label: 'Placeholder Key', cls: 'border-rose-200 bg-rose-50 text-rose-800', icon: ShieldAlert },
  missing_model: { label: 'Model Missing', cls: 'border-amber-200 bg-amber-50 text-amber-800', icon: AlertCircle },
  unavailable: { label: 'Failed / Unavailable', cls: 'border-rose-200 bg-rose-50 text-rose-800', icon: XCircle },
  auth_failed: { label: 'Auth Failed', cls: 'border-rose-200 bg-rose-50 text-rose-800', icon: XCircle },
  not_configured: { label: 'Not Configured', cls: 'border-slate-200 bg-slate-50 text-slate-700', icon: AlertCircle },
};

const AI_BUTTON_LABELS = {
  gemini: 'Test Gemini',
  groq: 'Test Groq',
  openrouter: 'Test OpenRouter',
  openai: 'Test OpenAI',
};

const StatusBadge = ({ status }) => {
  const meta = STATUS_META[status] || STATUS_META.not_configured;
  const Icon = meta.icon;
  return (
    <span className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 text-[11px] font-bold whitespace-nowrap ${meta.cls}`}>
      <Icon size={12} />
      {meta.label}
    </span>
  );
};

const StepList = ({ steps }) => {
  if (!steps || typeof steps !== 'object') return null;
  const entries = Object.entries(steps);
  if (!entries.length) return null;
  return (
    <ul className="mt-2 space-y-1 text-[11px]">
      {entries.map(([key, step]) => (
        <li key={key} className="flex items-start gap-1.5">
          {step?.ok ? (
            <CheckCircle2 size={12} className="mt-0.5 shrink-0 text-emerald-600" />
          ) : (
            <XCircle size={12} className="mt-0.5 shrink-0 text-rose-600" />
          )}
          <span className="text-[#3C466B]">
            <strong className="capitalize">{key.replace(/([A-Z])/g, ' $1')}:</strong>{' '}
            {step?.detail || (step?.ok ? 'OK' : 'Failed')}
          </span>
        </li>
      ))}
    </ul>
  );
};

export const IntegrationHealthPage = () => {
  const [health, setHealth] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [probingId, setProbingId] = useState('');
  const [probeMessages, setProbeMessages] = useState({});
  const [confirmOpenAi, setConfirmOpenAi] = useState(false);

  const [cloudinaryBusy, setCloudinaryBusy] = useState(false);
  const [cloudinaryResult, setCloudinaryResult] = useState(null);

  const [livekitBusy, setLivekitBusy] = useState(false);
  const [livekitResult, setLivekitResult] = useState(null);

  const [bytelabsBusy, setBytelabsBusy] = useState(false);
  const [bytelabsResult, setBytelabsResult] = useState(null);

  const [ocBusy, setOcBusy] = useState(false);
  const [ocResult, setOcResult] = useState(null);

  const loadHealth = useCallback(async (checkEmail = false) => {
    setLoading(true);
    setError('');
    try {
      const res = await api.admin.getIntegrationHealth(checkEmail);
      setHealth(res);
    } catch (err) {
      setError(err?.message || 'Unable to load integration health.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadHealth(false);
  }, [loadHealth]);

  const handleProbeAi = async (providerId, confirmedPaid = false) => {
    if (providerId === 'openai' && !confirmedPaid) {
      setConfirmOpenAi(true);
      return;
    }
    setConfirmOpenAi(false);
    setProbingId(providerId);
    setProbeMessages((prev) => ({ ...prev, [providerId]: null }));
    try {
      const res = await api.admin.probeAiProvider(providerId, { confirmedPaid });
      const r = res?.result || res;
      setProbeMessages((prev) => ({
        ...prev,
        [providerId]: {
          status: r?.status || (r?.probeOk ? 'passed' : 'failed'),
          ok: Boolean(r?.probeOk),
          httpStatus: r?.httpStatus ?? null,
          checkedAt: r?.checkedAt || new Date().toISOString(),
          latencyMs: r?.probeLatencyMs ?? r?.telemetry?.lastLatencyMs ?? null,
          text: r?.message || 'Probe completed.',
        },
      }));
      await loadHealth(false);
    } catch (err) {
      setProbeMessages((prev) => ({
        ...prev,
        [providerId]: {
          status: 'failed',
          ok: false,
          httpStatus: err?.status || null,
          checkedAt: new Date().toISOString(),
          text: err?.message || 'Probe failed.',
        },
      }));
    } finally {
      setProbingId('');
    }
  };

  const handleTestCloudinary = async () => {
    setCloudinaryBusy(true);
    try {
      const res = await api.admin.testCloudinaryPdf();
      setCloudinaryResult(res?.result || res);
    } catch (err) {
      setCloudinaryResult({
        provider: 'cloudinary',
        status: 'failed',
        ok: false,
        httpStatus: err?.status || null,
        checkedAt: new Date().toISOString(),
        message: err?.message || 'Cloudinary PDF test failed.',
      });
    } finally {
      setCloudinaryBusy(false);
    }
  };

  const handleTestLiveKit = async () => {
    setLivekitBusy(true);
    try {
      const res = await api.admin.testLiveKit();
      setLivekitResult(res?.result || res);
    } catch (err) {
      setLivekitResult({
        provider: 'livekit',
        status: 'failed',
        ok: false,
        httpStatus: err?.status || null,
        checkedAt: new Date().toISOString(),
        twoParticipantVideoCallTested: false,
        message: err?.message || 'LiveKit test failed.',
      });
    } finally {
      setLivekitBusy(false);
    }
  };

  const handleTestOnlineCompiler = async () => {
    setOcBusy(true);
    try {
      const res = await api.admin.testOnlineCompiler();
      setOcResult(res?.result || res);
    } catch (err) {
      setOcResult({
        provider: 'onlinecompiler',
        status: 'failed',
        ok: false,
        checkedAt: new Date().toISOString(),
        message: err?.message || 'OnlineCompiler matrix test failed.',
        cases: [],
      });
    } finally {
      setOcBusy(false);
    }
  };

  const handleTestByteLabs = async () => {
    setBytelabsBusy(true);
    try {
      const res = await api.admin.testByteLabs();
      setBytelabsResult(res?.result || res);
    } catch (err) {
      setBytelabsResult({
        provider: 'bytelabs',
        status: 'failed',
        ok: false,
        httpStatus: err?.status || null,
        checkedAt: new Date().toISOString(),
        message: err?.message || 'ByteLabs status check failed.',
      });
    } finally {
      setBytelabsBusy(false);
    }
  };

  if (loading && !health) {
    return (
      <div className="flex flex-col items-center justify-center rounded-2xl border border-[#DCE3F5] bg-white py-16 text-xs text-[#66739A]">
        <LoaderCircle size={24} className="animate-spin text-[#3154B8]" />
        <p className="mt-2 font-semibold">Checking backend integration status…</p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#DCE3F5] bg-white p-5">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-[#3154B8]">Admin Diagnostics</p>
          <h2 className="mt-1 text-lg font-extrabold text-[#20245B]">Integration &amp; AI Provider Health</h2>
          <p className="text-xs text-[#66739A]">
            Secrets remain strictly on the backend. Every button runs a real Admin-only backend check — never mock responses.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={loading}
            onClick={() => loadHealth(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#DCE3F5] bg-[#F8FAFF] px-3 py-2 text-xs font-bold text-[#20245B] hover:bg-[#EEF0FF] disabled:opacity-50"
          >
            <Mail size={13} /> Verify Resend / SMTP
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={() => loadHealth(false)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#3154B8] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#264498] disabled:opacity-50"
          >
            <RefreshCw size={13} className={loading ? 'animate-spin' : ''} /> Refresh Status
          </button>
        </div>
      </section>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-800">
          {error}
        </div>
      )}

      {/* Multi-Provider AI Section */}
      {health?.ai && (
        <section className="rounded-2xl border border-[#DCE3F5] bg-white p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EDF0F7] pb-3">
            <div className="flex items-center gap-2">
              <Cpu size={18} className="text-[#3154B8]" />
              <div>
                <h3 className="text-sm font-extrabold text-[#20245B]">Multi-Provider AI Routing</h3>
                <p className="text-[11px] text-[#66739A]">
                  Primary: <strong>{health.ai.primaryProvider}</strong> · Fallback: <strong>{health.ai.fallbackProvider}</strong> · Active route:{' '}
                  <strong>{health.ai.activeProvider || 'None configured'}</strong>
                </p>
              </div>
            </div>
            <StatusBadge status={health.ai.workingCount > 0 ? 'working' : health.ai.configured ? 'configured' : 'not_configured'} />
          </div>

          <div className="grid gap-3 md:grid-cols-2">
            {(health.ai.providers || []).map((p) => {
              const probe = probeMessages[p.id];
              const badgeStatus = probe?.status || p.runtimeStatus;
              const isOpenAi = p.id === 'openai';
              return (
                <div key={p.id} className="rounded-xl border border-[#DCE3F5] bg-[#F8FAFF] p-4 space-y-2.5">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <h4 className="text-sm font-extrabold text-[#20245B]">
                        {p.label}
                        {isOpenAi && (
                          <span className="ml-2 rounded border border-amber-200 bg-amber-50 px-1.5 py-0.5 text-[10px] font-bold text-amber-800">
                            Paid API
                          </span>
                        )}
                      </h4>
                      <p className="text-[11px] text-[#66739A]">
                        Env: <code>{p.apiKeyEnv}</code> + <code>{p.modelEnv}</code>
                      </p>
                    </div>
                    <StatusBadge status={badgeStatus} />
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-[11px] text-[#4E5A82]">
                    <div>Model: <span className="font-semibold text-[#20245B]">{p.model || 'Not set'}</span></div>
                    <div>HTTP / Latency: <span className="font-semibold tabular-nums text-[#20245B]">{probe?.httpStatus ? `HTTP ${probe.httpStatus}` : '—'}{probe?.latencyMs != null ? ` · ${probe.latencyMs}ms` : p.telemetry?.lastLatencyMs != null ? ` · ${p.telemetry.lastLatencyMs}ms` : ''}</span></div>
                    <div>Success / Fail: <span className="font-semibold tabular-nums text-[#20245B]">{p.telemetry?.successCount || 0} / {p.telemetry?.failureCount || 0}</span></div>
                    <div>Last test: <span className="font-semibold text-[#20245B]">{(probe?.checkedAt || p.telemetry?.lastCheckedAt) ? new Date(probe?.checkedAt || p.telemetry.lastCheckedAt).toLocaleTimeString() : 'Never'}</span></div>
                  </div>
                  {p.reason && <p className="rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-[11px] text-amber-900">{p.reason}</p>}
                  {!probe && p.telemetry?.lastError && (
                    <p className="rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-[11px] text-rose-800">{p.telemetry.lastError}</p>
                  )}
                  {probe && (
                    <p className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold ${probe.ok ? 'border-emerald-200 bg-emerald-50 text-emerald-800' : 'border-rose-200 bg-rose-50 text-rose-800'}`}>
                      {probe.text}
                    </p>
                  )}

                  {isOpenAi && confirmOpenAi && (
                    <div className="rounded-lg border border-amber-300 bg-amber-50 p-2.5 text-[11px] text-amber-900 space-y-2">
                      <p className="font-semibold">
                        Confirm live OpenAI request? This sends a tiny prompt using your configured billing-enabled account.
                      </p>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleProbeAi('openai', true)}
                          className="rounded-lg bg-amber-700 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-amber-800"
                        >
                          Yes, Test OpenAI
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmOpenAi(false)}
                          className="rounded-lg border border-amber-300 bg-white px-2.5 py-1 text-[11px] font-bold text-amber-900"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  )}

                  <button
                    type="button"
                    disabled={!p.configured || probingId === p.id}
                    onClick={() => handleProbeAi(p.id, false)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#3154B8]/40 bg-white px-3 py-1.5 text-xs font-bold text-[#3154B8] hover:bg-[#EEF0FF] disabled:opacity-45"
                  >
                    {probingId === p.id ? <LoaderCircle size={12} className="animate-spin" /> : <Activity size={12} />}
                    {AI_BUTTON_LABELS[p.id] || 'Test Provider'}
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Core Infrastructure Grid */}
      <div className="grid gap-4 md:grid-cols-2">
        {/* Database */}
        {health?.database && (
          <section className="rounded-2xl border border-[#DCE3F5] bg-white p-5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Database size={18} className="text-[#3154B8]" />
                <h3 className="text-sm font-extrabold text-[#20245B]">Database (MongoDB Atlas)</h3>
              </div>
              <StatusBadge status={health.database.status} />
            </div>
            <p className="text-xs text-[#66739A]">
              Active mode: <strong>{health.database.mode === 'mongodb_atlas' ? 'MongoDB Atlas' : 'Offline JSON Fallback'}</strong>
              {health.database.connectedDbName ? ` · DB: ${health.database.connectedDbName}` : ''}
            </p>
            {health.database.offlineBackupExists && (
              <div className="rounded-xl border border-[#EDF0F7] bg-[#F8FAFF] p-3 text-[11px] text-[#4E5A82]">
                <p className="font-bold text-[#20245B] mb-1">Preserved offline store records</p>
                <div className="grid grid-cols-2 gap-x-3 gap-y-0.5 tabular-nums">
                  {Object.entries(health.database.offlineRecordCounts || {})
                    .filter(([, count]) => count > 0)
                    .map(([key, count]) => (
                      <div key={key}>{key}: <span className="font-bold text-[#20245B]">{count}</span></div>
                    ))}
                </div>
              </div>
            )}
          </section>
        )}

        {/* Storage / Cloudinary */}
        {health?.storage && (
          <section className="rounded-2xl border border-[#DCE3F5] bg-white p-5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Cloud size={18} className="text-[#3154B8]" />
                <h3 className="text-sm font-extrabold text-[#20245B]">File Storage (Cloudinary)</h3>
              </div>
              <StatusBadge status={cloudinaryResult?.status || health.storage.status} />
            </div>
            <p className="text-xs text-[#66739A]">
              Env: <code>CLOUDINARY_CLOUD_NAME</code>, <code>CLOUDINARY_API_KEY</code>, <code>CLOUDINARY_API_SECRET</code>
            </p>
            <p className="text-[11px] text-[#66739A]">
              Local files on disk: <strong className="tabular-nums">{health.storage.localUploadsCount}</strong> · Offline resume records: <strong className="tabular-nums">{health.storage.offlineResumeRecords}</strong>
            </p>
            {health.storage.missingEnv?.length > 0 && (
              <p className="text-[11px] text-[#66739A]">
                Missing: <code>{health.storage.missingEnv.join(', ')}</code>
              </p>
            )}
            {cloudinaryResult && (
              <div className={`rounded-lg border p-2.5 text-[11px] ${cloudinaryResult.ok ? 'border-emerald-200 bg-emerald-50 text-emerald-900' : 'border-rose-200 bg-rose-50 text-rose-800'}`}>
                <p className="font-semibold">{cloudinaryResult.message}</p>
                <p className="mt-1 opacity-80">
                  {cloudinaryResult.httpStatus ? `HTTP ${cloudinaryResult.httpStatus} · ` : ''}
                  {cloudinaryResult.latencyMs != null ? `${cloudinaryResult.latencyMs}ms · ` : ''}
                  {cloudinaryResult.checkedAt ? new Date(cloudinaryResult.checkedAt).toLocaleTimeString() : ''}
                </p>
                <StepList steps={cloudinaryResult.steps} />
              </div>
            )}
            <button
              type="button"
              disabled={cloudinaryBusy}
              onClick={handleTestCloudinary}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#3154B8]/40 bg-white px-3 py-1.5 text-xs font-bold text-[#3154B8] hover:bg-[#EEF0FF] disabled:opacity-45"
            >
              {cloudinaryBusy ? <LoaderCircle size={12} className="animate-spin" /> : <Cloud size={12} />}
              Test Cloudinary PDF Upload
            </button>
          </section>
        )}

        {/* OnlineCompiler.io */}
        {health?.onlineCompiler && (
          <section className="rounded-2xl border border-[#DCE3F5] bg-white p-5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Code2 size={18} className="text-[#3154B8]" />
                <h3 className="text-sm font-extrabold text-[#20245B]">OnlineCompiler.io (CodeForge)</h3>
              </div>
              <StatusBadge status={ocResult?.status || health.onlineCompiler.status} />
            </div>
            <p className="text-xs text-[#66739A]">
              Endpoint: <code>{health.onlineCompiler.apiUrl}</code> · Max concurrent: <strong className="tabular-nums">{health.onlineCompiler.maxConcurrent}</strong>
              {health.onlineCompiler.compilerCount ? ` · Live compilers: ${health.onlineCompiler.compilerCount}` : ''}
            </p>
            {health.onlineCompiler.missingEnv?.length > 0 && (
              <p className="text-[11px] text-[#66739A]">
                Missing: <code>{health.onlineCompiler.missingEnv.join(', ')}</code>
              </p>
            )}
            {ocResult && (
              <div className={`rounded-lg border p-2.5 text-[11px] space-y-1.5 ${ocResult.ok ? 'border-emerald-200 bg-emerald-50 text-emerald-900' : 'border-rose-200 bg-rose-50 text-rose-800'}`}>
                <p className="font-semibold">{ocResult.message}</p>
                {Array.isArray(ocResult.cases) && ocResult.cases.length > 0 && (
                  <ul className="space-y-1">
                    {ocResult.cases.map((c) => (
                      <li key={c.id} className="flex items-start gap-1.5">
                        <span className="font-bold">{c.ok ? '✓' : '✗'}</span>
                        <span>
                          <strong>{c.label}</strong> — {c.status}
                          {c.stdout ? ` (out: "${c.stdout}")` : ''}
                          {c.errorPreview && !c.ok ? ` (${c.errorPreview})` : ''}
                          {c.latencyMs != null ? ` · ${c.latencyMs}ms` : ''}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
            <button
              type="button"
              disabled={!health.onlineCompiler.configured || ocBusy}
              onClick={handleTestOnlineCompiler}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#3154B8]/40 bg-white px-3 py-1.5 text-xs font-bold text-[#3154B8] hover:bg-[#EEF0FF] disabled:opacity-45"
            >
              {ocBusy ? <LoaderCircle size={13} className="animate-spin" /> : <Code2 size={13} />}
              {ocBusy ? 'Testing Languages…' : 'Test Languages (Py/JS/Java/C/C++)'}
            </button>
          </section>
        )}

        {/* LiveKit */}
        {health?.livekit && (
          <section className="rounded-2xl border border-[#DCE3F5] bg-white p-5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Video size={18} className="text-[#3154B8]" />
                <h3 className="text-sm font-extrabold text-[#20245B]">LiveKit Video Rooms</h3>
              </div>
              <StatusBadge status={livekitResult?.status || health.livekit.status} />
            </div>
            <p className="text-xs text-[#66739A]">
              Env: <code>LIVEKIT_URL</code>, <code>LIVEKIT_API_KEY</code>, <code>LIVEKIT_API_SECRET</code>
            </p>
            <p className="text-[11px] text-[#66739A]">
              {health.livekit.recordingNotice}
            </p>
            {health.livekit.missingEnv?.length > 0 && (
              <p className="text-[11px] text-[#66739A]">
                Missing: <code>{health.livekit.missingEnv.join(', ')}</code>
              </p>
            )}
            {livekitResult && (
              <div className={`rounded-lg border p-2.5 text-[11px] ${livekitResult.ok ? 'border-emerald-200 bg-emerald-50 text-emerald-900' : 'border-rose-200 bg-rose-50 text-rose-800'}`}>
                <p className="font-semibold">{livekitResult.message}</p>
                <p className="mt-1 opacity-80">
                  {livekitResult.httpStatus ? `HTTP ${livekitResult.httpStatus} · ` : ''}
                  {livekitResult.latencyMs != null ? `${livekitResult.latencyMs}ms · ` : ''}
                  {livekitResult.checkedAt ? new Date(livekitResult.checkedAt).toLocaleTimeString() : ''}
                </p>
                <StepList steps={livekitResult.steps} />
                {livekitResult.note && (
                  <p className="mt-2 rounded border border-amber-200 bg-amber-50 px-2 py-1 text-[10px] font-medium text-amber-900">
                    {livekitResult.note}
                  </p>
                )}
              </div>
            )}
            <button
              type="button"
              disabled={livekitBusy}
              onClick={handleTestLiveKit}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#3154B8]/40 bg-white px-3 py-1.5 text-xs font-bold text-[#3154B8] hover:bg-[#EEF0FF] disabled:opacity-45"
            >
              {livekitBusy ? <LoaderCircle size={12} className="animate-spin" /> : <Video size={12} />}
              Test LiveKit
            </button>
          </section>
        )}

        {/* Transactional Email & ByteLabs */}
        {health?.email && (
          <section className="rounded-2xl border border-[#DCE3F5] bg-white p-5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Mail size={18} className="text-[#3154B8]" />
                <h3 className="text-sm font-extrabold text-[#20245B]">Transactional Email (Resend / ByteLabs)</h3>
              </div>
              <StatusBadge status={bytelabsResult?.status || health.email.status} />
            </div>
            <p className="text-xs text-[#66739A]">
              Active provider: <strong>{health.email.provider}</strong>
              {health.email.fromDomain ? ` · From domain: ${health.email.fromDomain}` : ''}
              {health.email.message ? ` · ${health.email.message}` : ''}
            </p>
            {bytelabsResult && (
              <div className="rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-[11px] text-amber-900 space-y-1.5">
                <p className="font-semibold">{bytelabsResult.message}</p>
                <p className="opacity-80">
                  Checked: {bytelabsResult.checkedAt ? new Date(bytelabsResult.checkedAt).toLocaleTimeString() : '—'}
                  {bytelabsResult.keyEnvFound ? ` · Secret: ${bytelabsResult.keyEnvFound}` : ''}
                  {bytelabsResult.activeFallbackProvider ? ` · Active fallback: ${bytelabsResult.activeFallbackProvider}` : ''}
                </p>
                {Array.isArray(bytelabsResult.missingDocs) && bytelabsResult.missingDocs.length > 0 && (
                  <ul className="list-disc pl-4 space-y-0.5 text-[10px]">
                    {bytelabsResult.missingDocs.map((doc) => (
                      <li key={doc}>{doc}</li>
                    ))}
                  </ul>
                )}
              </div>
            )}
            <button
              type="button"
              disabled={bytelabsBusy}
              onClick={handleTestByteLabs}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#3154B8]/40 bg-white px-3 py-1.5 text-xs font-bold text-[#3154B8] hover:bg-[#EEF0FF] disabled:opacity-45"
            >
              {bytelabsBusy ? <LoaderCircle size={12} className="animate-spin" /> : <Mail size={12} />}
              Test ByteLabs Email
            </button>
          </section>
        )}

        {/* JWT */}
        {health?.auth && (
          <section className="rounded-2xl border border-[#DCE3F5] bg-white p-5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <KeyRound size={18} className="text-[#3154B8]" />
                <h3 className="text-sm font-extrabold text-[#20245B]">JWT Session Security</h3>
              </div>
              <StatusBadge status={health.auth.status} />
            </div>
            <p className="text-xs text-[#66739A]">
              Environment: <strong>{health.environment}</strong> · Secret source: <code>{health.auth.jwtMode}</code>
            </p>
          </section>
        )}
      </div>

      {health?.checkedAt && (
        <p className="text-right text-[11px] text-[#66739A]">
          Last refreshed: {new Date(health.checkedAt).toLocaleString()}
        </p>
      )}
    </div>
  );
};

export default IntegrationHealthPage;
