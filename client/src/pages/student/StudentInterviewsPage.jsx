import React, { useEffect, useState } from 'react';
import { Video, Calendar, CheckCircle2, Clock, RefreshCw, Play, Award } from 'lucide-react';
import { api } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { LiveInterviewRoom } from '../../components/interviews/LiveInterviewRoom';

export const StudentInterviewsPage = () => {
  const { user, showToast } = useAuth();
  const [loading, setLoading] = useState(true);
  const [interviews, setInterviews] = useState([]);
  const [analytics, setAnalytics] = useState(null);
  const [activeRoomId, setActiveRoomId] = useState(null);

  const [reschedOpenId, setReschedOpenId] = useState(null);
  const [reschedForm, setReschedForm] = useState({ proposedAt: '', reason: '' });

  const loadData = async () => {
    setLoading(true);
    try {
      const res = await api.interviews.getHistory();
      setInterviews(res.interviews || []);
      setAnalytics(res.analytics || null);
    } catch (err) {
      showToast?.(err.message || 'Unable to load interviews.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleAccept = async (id) => {
    try {
      await api.interviews.acceptInvitation(id);
      showToast?.('Interview invitation accepted.', 'success');
      await loadData();
    } catch (err) {
      showToast?.(err.message || 'Unable to accept invitation.', 'error');
    }
  };

  const handleRequestReschedule = async (e, id) => {
    e.preventDefault();
    if (!reschedForm.proposedAt || !reschedForm.reason.trim()) {
      showToast?.('Proposed date/time and reason are required.', 'error');
      return;
    }
    try {
      await api.interviews.requestReschedule(id, {
        proposedAt: new Date(reschedForm.proposedAt).toISOString(),
        reason: reschedForm.reason.trim(),
      });
      showToast?.('Reschedule request sent to recruiter.', 'success');
      setReschedOpenId(null);
      setReschedForm({ proposedAt: '', reason: '' });
      await loadData();
    } catch (err) {
      showToast?.(err.message || 'Unable to request reschedule.', 'error');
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
          loadData();
        }}
      />
    );
  }

  return (
    <div className="space-y-6">
      {analytics && (
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <div className="rounded-xl border border-[#DCE3F5] bg-white p-5">
            <p className="text-xs font-semibold text-[#66739A]">Total Invitations</p>
            <p className="mt-2 text-3xl font-extrabold text-[#20245B] tabular-nums">{analytics.totalInterviews}</p>
          </div>
          <div className="rounded-xl border border-[#DCE3F5] bg-white p-5">
            <p className="text-xs font-semibold text-[#66739A]">Upcoming / Live</p>
            <p className="mt-2 text-3xl font-extrabold text-[#3154B8] tabular-nums">{analytics.upcomingInterviews}</p>
          </div>
          <div className="rounded-xl border border-[#DCE3F5] bg-white p-5">
            <p className="text-xs font-semibold text-[#66739A]">Completed Interviews</p>
            <p className="mt-2 text-3xl font-extrabold text-emerald-700 tabular-nums">{analytics.completedInterviews}</p>
          </div>
          <div className="rounded-xl border border-[#DCE3F5] bg-white p-5">
            <p className="text-xs font-semibold text-[#66739A]">Rounds Completed</p>
            <p className="mt-2 text-3xl font-extrabold text-[#20245B] tabular-nums">{analytics.completedRoundsCount}</p>
          </div>
        </div>
      )}

      {loading ? (
        <div className="rounded-xl border border-[#DCE3F5] bg-white p-10 text-center text-xs text-[#66739A]">
          Loading your live interviews & history...
        </div>
      ) : interviews.length === 0 ? (
        <div className="rounded-xl border border-[#DCE3F5] bg-white p-12 text-center space-y-2">
          <Video className="mx-auto h-9 w-9 text-[#3154B8]" />
          <h3 className="text-base font-bold text-[#20245B]">No Live Interviews Scheduled</h3>
          <p className="mx-auto max-w-md text-xs text-[#66739A]">
            When recruiters invite you to an online placement interview, you can accept invitations, request reschedules, and join the built-in LiveKit video room directly here.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {interviews.map((iv) => (
            <div key={iv._id} className="rounded-xl border border-[#DCE3F5] bg-white p-5 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-bold text-[#3154B8]">{iv.companyName || 'Company Interview'}</span>
                    <span>·</span>
                    <span className="capitalize font-semibold text-[#20245B]">{iv.status.replace('_', ' ')}</span>
                    <span>·</span>
                    <span className="text-[#66739A]">Invitation: {iv.invitationStatus}</span>
                    {iv.finalDecision && iv.finalDecision !== 'pending' && (
                      <>
                        <span>·</span>
                        <span className="font-bold text-emerald-700">Outcome: {iv.finalDecision}</span>
                      </>
                    )}
                  </div>
                  <h4 className="text-base font-bold text-[#20245B]">{iv.title}</h4>
                  {iv.drive && (
                    <p className="text-xs text-[#66739A]">
                      Drive: {iv.drive.companyName} — {iv.drive.jobRole}
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {iv.invitationStatus === 'pending' && iv.status !== 'cancelled' && iv.status !== 'completed' && (
                    <button
                      type="button"
                      onClick={() => handleAccept(iv._id)}
                      className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-700"
                    >
                      <CheckCircle2 size={13} /> Accept Invitation
                    </button>
                  )}
                  {iv.status !== 'cancelled' && iv.status !== 'completed' && (
                    <>
                      <button
                        type="button"
                        onClick={() => setReschedOpenId(reschedOpenId === iv._id ? null : iv._id)}
                        className="inline-flex items-center gap-1 rounded-lg border border-[#DCE3F5] px-3 py-2 text-xs font-semibold text-[#20245B] hover:bg-[#F5F6FF]"
                      >
                        <RefreshCw size={13} /> Request Reschedule
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveRoomId(iv._id)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#3154B8] px-4 py-2 text-xs font-bold text-white hover:bg-[#263B91]"
                      >
                        <Play size={13} /> Join Built-in Room
                      </button>
                    </>
                  )}
                  {(iv.status === 'completed' || iv.status === 'cancelled') && (
                    <button
                      type="button"
                      onClick={() => setActiveRoomId(iv._id)}
                      className="rounded-lg border border-[#DCE3F5] px-3 py-2 text-xs font-semibold text-[#20245B] hover:bg-[#F5F6FF]"
                    >
                      View Shared Notes & Chat
                    </button>
                  )}
                </div>
              </div>

              {reschedOpenId === iv._id && (
                <form
                  onSubmit={(e) => handleRequestReschedule(e, iv._id)}
                  className="rounded-lg border border-[#DCE3F5] bg-[#F8FAFF] p-4 grid grid-cols-1 gap-3 md:grid-cols-3 items-end"
                >
                  <label className="text-xs font-semibold text-[#46527F]">
                    Preferred Date & Time
                    <input
                      type="datetime-local"
                      required
                      value={reschedForm.proposedAt}
                      onChange={(e) => setReschedForm((p) => ({ ...p, proposedAt: e.target.value }))}
                      className="mt-1 w-full rounded-lg border border-[#DCE3F5] bg-white px-3 py-1.5 text-xs"
                    />
                  </label>
                  <label className="text-xs font-semibold text-[#46527F]">
                    Reason
                    <input
                      type="text"
                      required
                      value={reschedForm.reason}
                      onChange={(e) => setReschedForm((p) => ({ ...p, reason: e.target.value }))}
                      placeholder="e.g., University practical exam clash"
                      className="mt-1 w-full rounded-lg border border-[#DCE3F5] bg-white px-3 py-1.5 text-xs"
                    />
                  </label>
                  <div className="flex gap-2">
                    <button type="submit" className="rounded-lg bg-[#3154B8] px-4 py-2 text-xs font-bold text-white">
                      Submit Request
                    </button>
                    <button
                      type="button"
                      onClick={() => setReschedOpenId(null)}
                      className="rounded-lg border border-[#DCE3F5] bg-white px-3 py-2 text-xs font-semibold text-[#46527F]"
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              )}

              {/* Round Progression */}
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {(iv.rounds || []).map((r, idx) => (
                  <div key={r.roundNumber || idx} className="rounded-lg border border-[#EDF0F7] bg-[#F8FAFF] p-3 text-xs">
                    <div className="flex items-center justify-between">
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
                    {r.instructions && <p className="mt-1 text-[11px] text-[#66739A]">{r.instructions}</p>}
                  </div>
                ))}
              </div>

              {(iv.evaluations || []).length > 0 && (
                <div className="border-t border-[#EDF0F7] pt-3 space-y-2">
                  <p className="text-xs font-bold text-[#20245B]">Published Interview Feedback</p>
                  {iv.evaluations.map((ev) => (
                    <div key={ev._id} className="rounded-lg border border-[#EDF0F7] bg-emerald-50/40 p-3 text-xs space-y-1">
                      <p className="font-bold text-[#20245B]">
                        Round {ev.roundNumber} · {ev.recommendation} · {ev.overallRating}%
                      </p>
                      {ev.strengths && <p className="text-emerald-700">Strengths: {ev.strengths}</p>}
                      {ev.weaknesses && <p className="text-amber-700">Areas to improve: {ev.weaknesses}</p>}
                      {ev.feedback && <p className="text-[#46527F]">{ev.feedback}</p>}
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default StudentInterviewsPage;
