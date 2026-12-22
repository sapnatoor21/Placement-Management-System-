import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  AlertCircle,
  CheckCircle2,
  Cloud,
  Code2,
  Cpu,
  Database,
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
  working: { label: 'Working', cls: 'border-emerald-200 bg-emerald-50 text-emerald-800', icon: CheckCircle2 },
  configured: { label: 'Configured (untested)', cls: 'border-blue-200 bg-blue-50 text-blue-800', icon: Activity },
  dev_persistent: { label: 'Dev Persistent File', cls: 'border-blue-200 bg-blue-50 text-blue-800', icon: KeyRound },
  offline_fallback: { label: 'Offline JSON Fallback', cls: 'border-amber-200 bg-amber-50 text-amber-800', icon: Database },
  local_fallback: { label: 'Local Disk Fallback', cls: 'border-amber-200 bg-amber-50 text-amber-800', icon: Cloud },
  placeholder: { label: 'Placeholder Key', cls: 'border-rose-200 bg-rose-50 text-rose-800', icon: ShieldAlert },
  missing_model: { label: 'Model Missing', cls: 'border-amber-200 bg-amber-50 text-amber-800', icon: AlertCircle },
  unavailable: { label: 'Unavailable', cls: 'border-rose-200 bg-rose-50 text-rose-800', icon: XCircle },
  not_configured: { label: 'Not Configured', cls: 'border-slate-200 bg-slate-50 text-slate-700', icon: AlertCircle },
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

export const IntegrationHealthPage = () => {
  const [health, setHealth] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [probingId, setProbingId] = useState('');
  const [probeMessages, setProbeMessages] = useState({});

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

  const handleProbe = async (providerId) => {
    setProbingId(providerId);
    setProbeMessages((prev) => ({ ...prev, [providerId]: null }));
    try {
      const res = await api.admin.probeAiProvider(providerId);
      const r = res?.result || res;
      setProbeMessages((prev) => ({
        ...prev,
        [providerId]: { ok: Boolean(r?.probeOk), text: r?.message || 'Probe completed.' },
      }));
      await loadHealth(false);
    } catch (err) {
      setProbeMessages((prev) => ({
        ...prev,
        [providerId]: { ok: false, text: err?.message || 'Probe failed.' },
      }));
    } finally {
      setProbingId('');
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
            Secrets remain strictly on the backend. A provider is marked <strong>Working</strong> only after a real authenticated response succeeds.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={loading}
            onClick={() => loadHealth(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#DCE3F5] bg-[#F8FAFF] px-3 py-2 text-xs font-bold text-[#20245B] hover:bg-[#EEF0FF] disabled:opacity-50"
          >
            <Mail size={13} /> Verify SMTP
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
              return (
                <div key={p.id} className="rounded-xl border border-[#DCE3F5] bg-[#F8FAFF] p-4 space-y-2.5">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <h4 className="text-sm font-extrabold text-[#20245B]">{p.label}</h4>
                      <p className="text-[11px] text-[#66739A]">
                        Env: <code>{p.apiKeyEnv}</code> + <code>{p.modelEnv}</code>
                      </p>
                    </div>
                    <StatusBadge status={p.runtimeStatus} />
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-[11px] text-[#4E5A82]">
                    <div>Model: <span className="font-semibold text-[#20245B]">{p.model || 'Not set'}</span></div>
                    <div>Last latency: <span className="font-semibold tabular-nums text-[#20245B]">{p.telemetry?.lastLatencyMs != null ? `${p.telemetry.lastLatencyMs}ms` : '—'}</span></div>
                    <div>Success / Fail: <span className="font-semibold tabular-nums text-[#20245B]">{p.telemetry?.successCount || 0} / {p.telemetry?.failureCount || 0}</span></div>
                    <div>Last check: <span className="font-semibold text-[#20245B]">{p.telemetry?.lastCheckedAt ? new Date(p.telemetry.lastCheckedAt).toLocaleTimeString() : 'Never'}</span></div>
                  </div>
                  {p.reason && <p className="rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-[11px] text-amber-900">{p.reason}</p>}
                  {p.telemetry?.lastError && (
                    <p className="rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-[11px] text-rose-800">{p.telemetry.lastError}</p>
                  )}
                  {probe && (
                    <p className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold ${probe.ok ? 'border-emerald-200 bg-emerald-50 text-emerald-800' : 'border-rose-200 bg-rose-50 text-rose-800'}`}>
                      {probe.text}
                    </p>
                  )}
                  <button
                    type="button"
                    disabled={!p.configured || probingId === p.id}
                    onClick={() => handleProbe(p.id)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#3154B8]/40 bg-white px-3 py-1.5 text-xs font-bold text-[#3154B8] hover:bg-[#EEF0FF] disabled:opacity-45"
                  >
                    {probingId === p.id ? <LoaderCircle size={12} className="animate-spin" /> : <Activity size={12} />}
                    Test Provider Live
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
                <p className="mt-2 text-[10px] text-[#66739A]">
                  Migration command: <code>{health.database.migrationCommand}</code>
                </p>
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
              <StatusBadge status={health.storage.status} />
            </div>
            <p className="text-xs text-[#66739A]">
              Local files on disk: <strong className="tabular-nums">{health.storage.localUploadsCount}</strong> · Offline resume records: <strong className="tabular-nums">{health.storage.offlineResumeRecords}</strong>
            </p>
            {health.storage.missingResumeFiles > 0 && (
              <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] font-semibold text-amber-900">
                {health.storage.missingResumeFiles} uploaded resume record(s) reference a missing local file. Metadata is preserved; owners can re-upload.
              </p>
            )}
            {health.storage.missingEnv?.length > 0 && (
              <p className="text-[11px] text-[#66739A]">
                Missing in Settings &gt; Secrets: <code>{health.storage.missingEnv.join(', ')}</code>
              </p>
            )}
          </section>
        )}

        {/* OnlineCompiler.io */}
        {health?.onlineCompiler && (
          <section className="rounded-2xl border border-[#DCE3F5] bg-white p-5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Code2 size={18} className="text-[#3154B8]" />
                <h3 className="text-sm font-extrabold text-[#20245B]">OnlineCompiler.io (Primary Execution)</h3>
              </div>
              <StatusBadge status={health.onlineCompiler.status} />
            </div>
            <p className="text-xs text-[#66739A]">
              Endpoint: <code>{health.onlineCompiler.apiUrl}</code> · Max concurrent: <strong className="tabular-nums">{health.onlineCompiler.maxConcurrent}</strong>
            </p>
            {health.onlineCompiler.missingEnv?.length > 0 && (
              <p className="text-[11px] text-[#66739A]">
                Missing in Settings &gt; Secrets: <code>{health.onlineCompiler.missingEnv.join(', ')}</code>
              </p>
            )}
          </section>
        )}

        {/* Judge0 */}
        {health?.judge0 && (
          <section className="rounded-2xl border border-[#DCE3F5] bg-white p-5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Code2 size={18} className="text-[#3154B8]" />
                <h3 className="text-sm font-extrabold text-[#20245B]">Judge0 CE (Fallback Execution)</h3>
              </div>
              <StatusBadge status={health.judge0.status} />
            </div>
            <p className="text-xs text-[#66739A]">
              Endpoint: <code>{health.judge0.apiUrl}</code>
              {health.judge0.mode === 'public_ce' ? ' · Public Judge0 CE Sandbox (no API key required)' : ''}
            </p>
            {health.judge0.missingEnv?.length > 0 && (
              <p className="text-[11px] text-[#66739A]">
                Required: <code>{health.judge0.missingEnv.join(', ')}</code> · Optional: <code>{health.judge0.optionalEnv.join(', ')}</code>
              </p>
            )}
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
              <StatusBadge status={health.livekit.status} />
            </div>
            <p className="text-xs text-[#66739A]">
              {health.livekit.recordingNotice}
            </p>
            {health.livekit.missingEnv?.length > 0 && (
              <p className="text-[11px] text-[#66739A]">
                Required: <code>{health.livekit.missingEnv.join(', ')}</code>
              </p>
            )}
          </section>
        )}

        {/* Email & JWT */}
        {health?.email && (
          <section className="rounded-2xl border border-[#DCE3F5] bg-white p-5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Mail size={18} className="text-[#3154B8]" />
                <h3 className="text-sm font-extrabold text-[#20245B]">Transactional Email (Resend / SMTP)</h3>
              </div>
              <StatusBadge status={health.email.status} />
            </div>
            <p className="text-xs text-[#66739A]">
              Provider: <strong>{health.email.provider}</strong>{health.email.message ? ` · ${health.email.message}` : ''}
            </p>
          </section>
        )}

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
