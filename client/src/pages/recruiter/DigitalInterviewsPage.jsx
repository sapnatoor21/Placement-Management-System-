import React, { useEffect, useMemo, useState } from 'react';
import {
  Video,
  Plus,
  Calendar,
  Clock,
  CheckCircle2,
  XCircle,
  Play,
  Trash2,
  BarChart3,
  SlidersHorizontal,
  AlertTriangle,
} from 'lucide-react';
import { api } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { LiveInterviewRoom } from '../../components/interviews/LiveInterviewRoom';

function defaultLocalDatetime(hoursOffset = 2) {
  const d = new Date(Date.now() + hoursOffset * 60 * 60 * 1000);
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export const DigitalInterviewsPage = ({ adminMode = false }) => {
  const { user, showToast } = useAuth();
  const [activeTab, setActiveTab] = useState('list');
  const [loading, setLoading] = useState(true);
  const [activeRoomId, setActiveRoomId] = useState(null);

  const [statusInfo, setStatusInfo] = useState(null);
  const [interviews, setInterviews] = useState([]);
  const [analytics, setAnalytics] = useState(null);
  const [types, setTypes] = useState([]);
  const [students, setStudents] = useState([]);
  const [drives, setDrives] = useState([]);

  // Schedule form state
  const [schedForm, setSchedForm] = useState({
    studentId: '',
    driveId: '',
    title: '',
    description: '',
    codingPrompt: '',
    ignoreConflicts: false,
    rounds: [
      {
        roundName: 'Round 1 — Technical Screening',
        interviewTypeName: 'Technical Interview',
        format: 'coding_video',
        interviewerName: user?.name || '',
        interviewerEmail: user?.email || '',
        scheduledAt: defaultLocalDatetime(2),
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Kolkata',
        durationMinutes: 45,
        instructions: 'Join 5 minutes early. Keep your camera and microphone ready.',
        evaluationCriteria: [
          { name: 'Problem Solving', maxScore: 10, description: '' },
          { name: 'Technical Depth', maxScore: 10, description: '' },
          { name: 'Communication', maxScore: 10, description: '' },
        ],
      },
    ],
  });
  const [savingSchedule, setSavingSchedule] = useState(false);

  // Custom interview type state
  const [typeForm, setTypeForm] = useState({
    name: '',
    description: '',
    instructions: '',
    durationMinutes: 45,
    format: 'coding_video',
    criteriaText: 'Coding Accuracy:10, System Thinking:10, Communication:10',
  });
  const [savingType, setSavingType] = useState(false);

  // Reschedule review note
  const [rescheduleNotes, setRescheduleNotes] = useState({});

  const loadAll = async () => {
    setLoading(true);
    try {
      const [st, hist, typeList, stuList, drvList] = await Promise.all([
        api.interviews.getStatus(),
        api.interviews.getHistory(),
        api.interviews.getTypes(),
        api.skillProof.getStudentsDirectory(),
        adminMode ? api.admin.getDrives().catch(() => []) : api.recruiter.getDrives().catch(() => []),
      ]);
      setStatusInfo(st);
      setInterviews(hist.interviews || []);
      setAnalytics(hist.analytics || null);
      setTypes(typeList || []);
      setStudents(stuList || []);
      setDrives(Array.isArray(drvList) ? drvList : []);
    } catch (err) {
      showToast?.(err.message || 'Unable to load Digital Placement Experience.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const addRoundToForm = () => {
    setSchedForm((p) => {
      const nextNum = p.rounds.length + 1;
      return {
        ...p,
        rounds: [
          ...p.rounds,
          {
            roundName: `Round ${nextNum}`,
            interviewTypeName: types[0]?.name || 'Technical Interview',
            format: types[0]?.format || 'video',
            interviewerName: user?.name || '',
            interviewerEmail: user?.email || '',
            scheduledAt: defaultLocalDatetime(24 * nextNum),
            timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Kolkata',
            durationMinutes: types[0]?.durationMinutes || 45,
            instructions: types[0]?.instructions || '',
            evaluationCriteria: types[0]?.evaluationCriteria || [{ name: 'Overall Performance', maxScore: 10 }],
          },
        ],
      };
    });
  };

  const applyTypeToRound = (idx, typeId) => {
    const t = types.find((x) => String(x._id) === String(typeId));
    if (!t) return;
    setSchedForm((p) => {
      const next = [...p.rounds];
      next[idx] = {
        ...next[idx],
        interviewTypeName: t.name,
        format: t.format || 'video',
        durationMinutes: t.durationMinutes || 45,
        instructions: t.instructions || next[idx].instructions,
        evaluationCriteria: t.evaluationCriteria?.length ? t.evaluationCriteria : next[idx].evaluationCriteria,
      };
      return { ...p, rounds: next };
    });
  };

  const handleScheduleSubmit = async (e) => {
    e.preventDefault();
    if (!schedForm.studentId) {
      showToast?.('Please select a candidate.', 'error');
      return;
    }
    setSavingSchedule(true);
    try {
      await api.interviews.schedule({
        ...schedForm,
        driveId: schedForm.driveId || null,
        rounds: schedForm.rounds.map((r) => ({
          ...r,
          scheduledAt: new Date(r.scheduledAt).toISOString(),
        })),
      });
      showToast?.('Interview scheduled & invitation sent to student.', 'success');
      setActiveTab('list');
      await loadAll();
    } catch (err) {
      showToast?.(err.message || 'Could not schedule interview.', 'error');
    } finally {
      setSavingSchedule(false);
    }
  };

  const handleCreateCustomType = async (e) => {
    e.preventDefault();
    if (!typeForm.name.trim()) return;
    setSavingType(true);
    try {
      const evaluationCriteria = typeForm.criteriaText
        .split(',')
        .map((chunk) => chunk.trim())
        .filter(Boolean)
        .map((chunk) => {
          const [name, max] = chunk.split(':');
          return { name: name.trim(), maxScore: Number(max || 10), description: '' };
        });

      await api.interviews.createType({
        name: typeForm.name.trim(),
        description: typeForm.description.trim(),
        instructions: typeForm.instructions.trim(),
        durationMinutes: Number(typeForm.durationMinutes || 45),
        format: typeForm.format,
        evaluationCriteria,
      });
      showToast?.('Custom company interview type saved.', 'success');
      setTypeForm({
        name: '',
        description: '',
        instructions: '',
        durationMinutes: 45,
        format: 'coding_video',
        criteriaText: 'Coding Accuracy:10, System Thinking:10, Communication:10',
      });
      await loadAll();
    } catch (err) {
      showToast?.(err.message || 'Unable to create custom interview type.', 'error');
    } finally {
      setSavingType(false);
    }
  };

  const handleResolveReschedule = async (interviewId, reqId, decision) => {
    try {
      await api.interviews.resolveReschedule(interviewId, reqId, {
        decision,
        responseNote: rescheduleNotes[reqId] || '',
      });
      showToast?.(`Reschedule request ${decision}.`, 'success');
      await loadAll();
    } catch (err) {
      showToast?.(err.message || 'Unable to resolve reschedule request.', 'error');
    }
  };

  const handleStartAndEnter = async (iv) => {
    try {
      await api.interviews.startRound(iv._id, iv.currentRoundIndex || 0);
      setActiveRoomId(iv._id);
    } catch (err) {
      showToast?.(err.message || 'Could not start interview room.', 'error');
    }
  };

  const handleCancelInterview = async (id) => {
    try {
      await api.interviews.cancel(id, 'Cancelled by interviewer.');
      showToast?.('Interview cancelled.', 'info');
      await loadAll();
    } catch (err) {
      showToast?.(err.message || 'Unable to cancel interview.', 'error');
    }
  };

  if (activeRoomId) {
    return (
      <LiveInterviewRoom
        interviewId={activeRoomId}
        user={user}
        showToast={showToast}
        onExit={() => {
          setActiveRoomId(null);
          loadAll();
        }}
      />
    );
  }

  return (
    <div className="space-y-6">
      {statusInfo && (!statusInfo.livekit?.configured || !(statusInfo.executionConfigured ?? statusInfo.judge0Configured)) && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <AlertTriangle size={15} className="shrink-0" />
            <span>
              <strong>Infrastructure Status:</strong>{' '}
              LiveKit WebRTC Video ({statusInfo.livekit?.configured ? 'Configured' : 'Needs LIVEKIT_URL, LIVEKIT_API_KEY, LIVEKIT_API_SECRET'}) ·{' '}
              In-Room Code Execution ({(statusInfo.executionConfigured ?? statusInfo.judge0Configured) ? (statusInfo.executionProviderLabel || 'OnlineCompiler.io Sandbox') : 'Needs ONLINECOMPILER_API_KEY'}).{' '}
              Scheduling, chat, collaborative editor, whiteboard &amp; rubric evaluations are ready.
            </span>
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#DCE3F5] pb-3">
        <div className="flex flex-wrap items-center gap-2">
          {[
            ['list', `Interviews (${interviews.length})`],
            ['schedule', 'Schedule Multi-Round Interview'],
            ['types', `Interview Types (${types.length})`],
            ['analytics', 'Pipeline & Workload Analytics'],
          ].map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setActiveTab(id)}
              className={`rounded-lg px-4 py-2 text-xs font-bold whitespace-nowrap shrink-0 ${
                activeTab === id
                  ? 'bg-[#20245B] text-white'
                  : 'border border-[#DCE3F5] bg-white text-[#46527F] hover:bg-[#F5F6FF]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={() => setActiveTab('schedule')}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#3154B8] px-4 py-2 text-xs font-bold text-white hover:bg-[#263B91] whitespace-nowrap shrink-0"
        >
          <Plus size={14} /> Schedule Interview
        </button>
      </div>

      {activeTab === 'list' && (
        <div className="space-y-4">
          {loading ? (
            <div className="rounded-xl border border-[#DCE3F5] bg-white p-10 text-center text-xs text-[#66739A]">
              Loading interviews...
            </div>
          ) : interviews.length === 0 ? (
            <div className="rounded-xl border border-[#DCE3F5] bg-white p-12 text-center space-y-3">
              <Video className="mx-auto h-9 w-9 text-[#3154B8]" />
              <h3 className="text-base font-bold text-[#20245B]">No Interviews Scheduled Yet</h3>
              <p className="mx-auto max-w-md text-xs text-[#66739A]">
                Schedule single or multi-round live video interviews with built-in LiveKit rooms, shared code execution, whiteboard, and structured rubrics.
              </p>
              <button
                type="button"
                onClick={() => setActiveTab('schedule')}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#3154B8] px-4 py-2 text-xs font-bold text-white"
              >
                <Plus size={14} /> Schedule First Interview
              </button>
            </div>
          ) : (
            interviews.map((iv) => {
              const curRound = iv.rounds?.[iv.currentRoundIndex || 0] || iv.rounds?.[0];
              const pendingReschedules = (iv.rescheduleRequests || []).filter((r) => r.status === 'pending');

              return (
                <div key={iv._id} className="rounded-xl border border-[#DCE3F5] bg-white p-5 space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="font-bold text-[#3154B8]">{iv.companyName || 'Interview'}</span>
                        <span>·</span>
                        <span className="capitalize font-semibold text-[#20245B]">{iv.status.replace('_', ' ')}</span>
                        <span>·</span>
                        <span className="text-[#66739A]">Invitation: {iv.invitationStatus}</span>
                        {iv.finalDecision && iv.finalDecision !== 'pending' && (
                          <>
                            <span>·</span>
                            <span className="font-bold text-emerald-700">Decision: {iv.finalDecision}</span>
                          </>
                        )}
                      </div>
                      <h4 className="text-base font-bold text-[#20245B]">{iv.title}</h4>
                      <p className="text-xs text-[#66739A]">
                        Candidate: <strong className="text-[#20245B]">{iv.student?.name}</strong> ({iv.student?.email})
                        {iv.drive ? ` · Drive: ${iv.drive.jobRole}` : ''}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {iv.status !== 'cancelled' && iv.status !== 'completed' && (
                        <>
                          <button
                            type="button"
                            onClick={() => handleStartAndEnter(iv)}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-[#3154B8] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#263B91]"
                          >
                            <Play size={13} /> {iv.status === 'in_progress' ? 'Join Live Room' : 'Start & Enter Room'}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleCancelInterview(iv._id)}
                            className="rounded-lg border border-rose-200 px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-50"
                          >
                            Cancel
                          </button>
                        </>
                      )}
                      {(iv.status === 'completed' || iv.status === 'cancelled') && (
                        <button
                          type="button"
                          onClick={() => setActiveRoomId(iv._id)}
                          className="rounded-lg border border-[#DCE3F5] px-3 py-2 text-xs font-semibold text-[#20245B] hover:bg-[#F5F6FF]"
                        >
                          Open Notes & Evaluations
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Round progression */}
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                    {(iv.rounds || []).map((r, idx) => (
                      <div key={r.roundNumber || idx} className="rounded-lg border border-[#EDF0F7] bg-[#F8FAFF] p-3 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-[#20245B]">{r.roundName}</span>
                          <span className="capitalize text-[11px] font-semibold text-[#3154B8]">
                            {r.status.replace('_', ' ')}
                          </span>
                        </div>
                        <p className="mt-1 text-[11px] text-[#66739A]">
                          {r.interviewTypeName} · {r.durationMinutes} mins
                        </p>
                        <p className="mt-0.5 text-[11px] text-[#46527F] tabular-nums">
                          {new Date(r.scheduledAt).toLocaleString()} ({r.timezone})
                        </p>
                        {r.summaryDecision && r.summaryDecision !== 'pending' && (
                          <p className="mt-1 text-[11px] font-bold text-emerald-700">Result: {r.summaryDecision}</p>
                        )}
                      </div>
                    ))}
                  </div>

                  {pendingReschedules.length > 0 && (
                    <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 space-y-2 text-xs">
                      <p className="font-bold text-amber-900">Pending Candidate Reschedule Request</p>
                      {pendingReschedules.map((reqItem) => (
                        <div key={reqItem._id} className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <p className="text-amber-900">
                              Proposed: <strong>{new Date(reqItem.proposedAt).toLocaleString()}</strong> · Reason: {reqItem.reason}
                            </p>
                          </div>
                          <div className="flex flex-wrap items-center gap-2">
                            <input
                              type="text"
                              value={rescheduleNotes[reqItem._id] || ''}
                              onChange={(e) =>
                                setRescheduleNotes((p) => ({ ...p, [reqItem._id]: e.target.value }))
                              }
                              placeholder="Optional note..."
                              className="rounded border border-amber-300 bg-white px-2.5 py-1 text-xs"
                            />
                            <button
                              type="button"
                              onClick={() => handleResolveReschedule(iv._id, reqItem._id, 'approved')}
                              className="rounded-lg bg-emerald-600 px-3 py-1 text-xs font-bold text-white"
                            >
                              Approve
                            </button>
                            <button
                              type="button"
                              onClick={() => handleResolveReschedule(iv._id, reqItem._id, 'rejected')}
                              className="rounded-lg bg-rose-600 px-3 py-1 text-xs font-bold text-white"
                            >
                              Reject
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}

      {activeTab === 'schedule' && (
        <form onSubmit={handleScheduleSubmit} className="rounded-xl border border-[#DCE3F5] bg-white p-6 space-y-5">
          <div className="border-b border-[#EDF0F7] pb-3">
            <h3 className="text-base font-bold text-[#20245B]">Schedule Single or Multi-Round Interview</h3>
            <p className="text-xs text-[#66739A]">
              Automatic scheduling conflict checks protect candidate and interviewer time slots.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <label className="text-xs font-semibold text-[#46527F]">
              Select Candidate *
              <select
                required
                value={schedForm.studentId}
                onChange={(e) => setSchedForm((p) => ({ ...p, studentId: e.target.value }))}
                className="mt-1 w-full rounded-lg border border-[#DCE3F5] px-3 py-2 text-xs"
              >
                <option value="">Choose student...</option>
                {students.map((s) => (
                  <option key={s._id} value={s._id}>
                    {s.name} ({s.course || s.email})
                  </option>
                ))}
              </select>
            </label>

            <label className="text-xs font-semibold text-[#46527F]">
              Linked Placement Drive (Optional)
              <select
                value={schedForm.driveId}
                onChange={(e) => setSchedForm((p) => ({ ...p, driveId: e.target.value }))}
                className="mt-1 w-full rounded-lg border border-[#DCE3F5] px-3 py-2 text-xs"
              >
                <option value="">Standalone Interview</option>
                {drives.map((d) => (
                  <option key={d._id || d.id} value={d._id || d.id}>
                    {d.companyName} — {d.jobRole || d.jobTitle}
                  </option>
                ))}
              </select>
            </label>

            <label className="text-xs font-semibold text-[#46527F]">
              Interview Title
              <input
                type="text"
                value={schedForm.title}
                onChange={(e) => setSchedForm((p) => ({ ...p, title: e.target.value }))}
                placeholder="e.g., SDE Campus Hiring Interview"
                className="mt-1 w-full rounded-lg border border-[#DCE3F5] px-3 py-2 text-xs"
              />
            </label>
          </div>

          <label className="block text-xs font-semibold text-[#46527F]">
            Initial Coding Prompt for Live Shared Editor (Optional)
            <input
              type="text"
              value={schedForm.codingPrompt}
              onChange={(e) => setSchedForm((p) => ({ ...p, codingPrompt: e.target.value }))}
              placeholder="e.g., Implement an LRU Cache or SQL aggregation review"
              className="mt-1 w-full rounded-lg border border-[#DCE3F5] px-3 py-2 text-xs"
            />
          </label>

          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-bold text-[#20245B]">Interview Rounds ({schedForm.rounds.length})</h4>
              <button
                type="button"
                onClick={addRoundToForm}
                className="inline-flex items-center gap-1 rounded-lg border border-[#DCE3F5] px-3 py-1.5 text-xs font-bold text-[#3154B8] hover:bg-[#F5F6FF]"
              >
                <Plus size={13} /> Add Round
              </button>
            </div>

            {schedForm.rounds.map((r, idx) => (
              <div key={idx} className="rounded-xl border border-[#DCE3F5] bg-[#F8FAFF] p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[#20245B]">Round {idx + 1}</span>
                  {schedForm.rounds.length > 1 && (
                    <button
                      type="button"
                      onClick={() =>
                        setSchedForm((p) => ({ ...p, rounds: p.rounds.filter((_, i) => i !== idx) }))
                      }
                      className="text-xs text-rose-600 hover:underline"
                    >
                      Remove Round
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
                  <label className="text-xs font-semibold text-[#46527F]">
                    Round Name
                    <input
                      type="text"
                      value={r.roundName}
                      onChange={(e) => {
                        const next = [...schedForm.rounds];
                        next[idx] = { ...next[idx], roundName: e.target.value };
                        setSchedForm((p) => ({ ...p, rounds: next }));
                      }}
                      className="mt-1 w-full rounded-lg border border-[#DCE3F5] bg-white px-3 py-1.5 text-xs"
                    />
                  </label>
                  <label className="text-xs font-semibold text-[#46527F]">
                    Interview Type Template
                    <select
                      onChange={(e) => applyTypeToRound(idx, e.target.value)}
                      className="mt-1 w-full rounded-lg border border-[#DCE3F5] bg-white px-3 py-1.5 text-xs"
                    >
                      <option value="">Choose type ({r.interviewTypeName})...</option>
                      {types.map((t) => (
                        <option key={t._id} value={t._id}>
                          {t.name} ({t.durationMinutes}m)
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="text-xs font-semibold text-[#46527F]">
                    Date & Time *
                    <input
                      type="datetime-local"
                      required
                      value={r.scheduledAt}
                      onChange={(e) => {
                        const next = [...schedForm.rounds];
                        next[idx] = { ...next[idx], scheduledAt: e.target.value };
                        setSchedForm((p) => ({ ...p, rounds: next }));
                      }}
                      className="mt-1 w-full rounded-lg border border-[#DCE3F5] bg-white px-3 py-1.5 text-xs"
                    />
                  </label>
                  <label className="text-xs font-semibold text-[#46527F]">
                    Duration (Minutes)
                    <input
                      type="number"
                      min="10"
                      max="240"
                      value={r.durationMinutes}
                      onChange={(e) => {
                        const next = [...schedForm.rounds];
                        next[idx] = { ...next[idx], durationMinutes: Number(e.target.value) };
                        setSchedForm((p) => ({ ...p, rounds: next }));
                      }}
                      className="mt-1 w-full rounded-lg border border-[#DCE3F5] bg-white px-3 py-1.5 text-xs tabular-nums"
                    />
                  </label>
                </div>

                <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                  <label className="text-xs font-semibold text-[#46527F]">
                    Interviewer Name
                    <input
                      type="text"
                      value={r.interviewerName}
                      onChange={(e) => {
                        const next = [...schedForm.rounds];
                        next[idx] = { ...next[idx], interviewerName: e.target.value };
                        setSchedForm((p) => ({ ...p, rounds: next }));
                      }}
                      className="mt-1 w-full rounded-lg border border-[#DCE3F5] bg-white px-3 py-1.5 text-xs"
                    />
                  </label>
                  <label className="text-xs font-semibold text-[#46527F]">
                    Timezone
                    <input
                      type="text"
                      value={r.timezone}
                      onChange={(e) => {
                        const next = [...schedForm.rounds];
                        next[idx] = { ...next[idx], timezone: e.target.value };
                        setSchedForm((p) => ({ ...p, rounds: next }));
                      }}
                      className="mt-1 w-full rounded-lg border border-[#DCE3F5] bg-white px-3 py-1.5 text-xs"
                    />
                  </label>
                  <label className="text-xs font-semibold text-[#46527F]">
                    Instructions
                    <input
                      type="text"
                      value={r.instructions}
                      onChange={(e) => {
                        const next = [...schedForm.rounds];
                        next[idx] = { ...next[idx], instructions: e.target.value };
                        setSchedForm((p) => ({ ...p, rounds: next }));
                      }}
                      className="mt-1 w-full rounded-lg border border-[#DCE3F5] bg-white px-3 py-1.5 text-xs"
                    />
                  </label>
                </div>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <label className="flex items-center gap-2 text-xs text-[#46527F] cursor-pointer">
              <input
                type="checkbox"
                checked={schedForm.ignoreConflicts}
                onChange={(e) => setSchedForm((p) => ({ ...p, ignoreConflicts: e.target.checked }))}
              />
              <span>Override overlapping slot conflict warning if intentional</span>
            </label>
            <button
              type="submit"
              disabled={savingSchedule}
              className="rounded-lg bg-[#3154B8] px-6 py-2.5 text-xs font-bold text-white hover:bg-[#263B91] disabled:opacity-50"
            >
              {savingSchedule ? 'Scheduling...' : 'Create & Send Invitation'}
            </button>
          </div>
        </form>
      )}

      {activeTab === 'types' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <form onSubmit={handleCreateCustomType} className="lg:col-span-5 rounded-xl border border-[#DCE3F5] bg-white p-5 space-y-3 h-fit">
            <h3 className="text-sm font-bold text-[#20245B]">Create Custom Company Interview Type</h3>
            <p className="text-xs text-[#66739A]">
              Customize round formats, durations, instructions, and rubric criteria for your hiring pipeline.
            </p>
            <label className="block text-xs font-semibold text-[#46527F]">
              Type Name *
              <input
                type="text"
                required
                value={typeForm.name}
                onChange={(e) => setTypeForm((p) => ({ ...p, name: e.target.value }))}
                placeholder="e.g., Backend Architecture & Live SQL"
                className="mt-1 w-full rounded-lg border border-[#DCE3F5] px-3 py-2 text-xs"
              />
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label className="text-xs font-semibold text-[#46527F]">
                Format
                <select
                  value={typeForm.format}
                  onChange={(e) => setTypeForm((p) => ({ ...p, format: e.target.value }))}
                  className="mt-1 w-full rounded-lg border border-[#DCE3F5] px-3 py-2 text-xs"
                >
                  <option value="video">Video Interview</option>
                  <option value="coding_video">Video + Live Code</option>
                  <option value="whiteboard_video">Video + Whiteboard</option>
                  <option value="panel">Panel Interview</option>
                  <option value="group_discussion">Group Discussion</option>
                </select>
              </label>
              <label className="text-xs font-semibold text-[#46527F]">
                Default Duration (mins)
                <input
                  type="number"
                  min="10"
                  max="240"
                  value={typeForm.durationMinutes}
                  onChange={(e) => setTypeForm((p) => ({ ...p, durationMinutes: Number(e.target.value) }))}
                  className="mt-1 w-full rounded-lg border border-[#DCE3F5] px-3 py-2 text-xs tabular-nums"
                />
              </label>
            </div>
            <label className="block text-xs font-semibold text-[#46527F]">
              Description
              <input
                type="text"
                value={typeForm.description}
                onChange={(e) => setTypeForm((p) => ({ ...p, description: e.target.value }))}
                className="mt-1 w-full rounded-lg border border-[#DCE3F5] px-3 py-2 text-xs"
              />
            </label>
            <label className="block text-xs font-semibold text-[#46527F]">
              Default Candidate Instructions
              <textarea
                rows={2}
                value={typeForm.instructions}
                onChange={(e) => setTypeForm((p) => ({ ...p, instructions: e.target.value }))}
                className="mt-1 w-full rounded-lg border border-[#DCE3F5] px-3 py-2 text-xs"
              />
            </label>
            <label className="block text-xs font-semibold text-[#46527F]">
              Rubric Criteria (Name:MaxScore, comma separated)
              <input
                type="text"
                value={typeForm.criteriaText}
                onChange={(e) => setTypeForm((p) => ({ ...p, criteriaText: e.target.value }))}
                className="mt-1 w-full rounded-lg border border-[#DCE3F5] px-3 py-2 text-xs"
              />
            </label>
            <button
              type="submit"
              disabled={savingType}
              className="w-full rounded-lg bg-[#3154B8] px-4 py-2 text-xs font-bold text-white"
            >
              {savingType ? 'Saving...' : 'Save Custom Interview Type'}
            </button>
          </form>

          <div className="lg:col-span-7 space-y-3">
            {types.map((t) => (
              <div key={t._id} className="rounded-xl border border-[#DCE3F5] bg-white p-4 flex items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <h4 className="text-sm font-bold text-[#20245B]">{t.name}</h4>
                    <span className="text-[11px] font-semibold text-[#3154B8]">
                      {t.isPredefined ? 'Predefined' : 'Company Custom'}
                    </span>
                  </div>
                  <p className="text-xs text-[#66739A]">
                    Format: {t.format} · {t.durationMinutes} mins
                  </p>
                  {t.description && <p className="text-xs text-[#46527F]">{t.description}</p>}
                  {(t.evaluationCriteria || []).length > 0 && (
                    <p className="text-[11px] text-[#7380A2]">
                      Rubric: {t.evaluationCriteria.map((c) => `${c.name} (${c.maxScore})`).join(' · ')}
                    </p>
                  )}
                </div>
                {!t.isPredefined && (
                  <button
                    type="button"
                    onClick={async () => {
                      await api.interviews.deleteType(t._id);
                      showToast?.('Custom interview type deleted.', 'info');
                      loadAll();
                    }}
                    className="rounded-lg border border-rose-200 p-1.5 text-rose-700 hover:bg-rose-50"
                  >
                    <Trash2 size={13} />
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {activeTab === 'analytics' && analytics && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <div className="rounded-xl border border-[#DCE3F5] bg-white p-5">
              <p className="text-xs font-semibold text-[#66739A]">Total Interviews</p>
              <p className="mt-2 text-3xl font-extrabold text-[#20245B] tabular-nums">{analytics.totalInterviews}</p>
            </div>
            <div className="rounded-xl border border-[#DCE3F5] bg-white p-5">
              <p className="text-xs font-semibold text-[#66739A]">Upcoming / Active</p>
              <p className="mt-2 text-3xl font-extrabold text-[#3154B8] tabular-nums">{analytics.upcomingInterviews}</p>
            </div>
            <div className="rounded-xl border border-[#DCE3F5] bg-white p-5">
              <p className="text-xs font-semibold text-[#66739A]">Completed Rounds</p>
              <p className="mt-2 text-3xl font-extrabold text-emerald-700 tabular-nums">{analytics.completedRoundsCount}</p>
            </div>
            <div className="rounded-xl border border-[#DCE3F5] bg-white p-5">
              <p className="text-xs font-semibold text-[#66739A]">Candidates Selected</p>
              <p className="mt-2 text-3xl font-extrabold text-emerald-700 tabular-nums">
                {analytics.pipelineBreakdown?.selected ?? 0}
              </p>
            </div>
          </div>

          <div className="rounded-xl border border-[#DCE3F5] bg-white p-5 space-y-3">
            <h3 className="text-sm font-bold text-[#20245B]">Interviewer Workload Distribution</h3>
            {!analytics.interviewerWorkload?.length ? (
              <p className="text-xs text-[#66739A]">No interviewer workload data recorded yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[#EDF0F7] text-[11px] uppercase text-[#66739A]">
                    <tr>
                      <th className="py-2 pr-4">Interviewer</th>
                      <th className="py-2 pr-4">Total Rounds</th>
                      <th className="py-2 pr-4">Upcoming</th>
                      <th className="py-2">Completed</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EDF0F7] tabular-nums">
                    {analytics.interviewerWorkload.map((w) => (
                      <tr key={w.interviewer}>
                        <td className="py-2.5 pr-4 font-bold text-[#20245B]">{w.interviewer}</td>
                        <td className="py-2.5 pr-4">{w.totalRounds}</td>
                        <td className="py-2.5 pr-4 text-[#3154B8] font-semibold">{w.upcoming}</td>
                        <td className="py-2.5 text-emerald-700 font-semibold">{w.completed}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default DigitalInterviewsPage;
