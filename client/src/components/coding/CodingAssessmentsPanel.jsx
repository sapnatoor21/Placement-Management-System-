import React, { useCallback, useEffect, useState } from 'react';
import {
  Clock,
  ShieldAlert,
  Play,
  CheckCircle2,
  LoaderCircle,
  Send,
  AlertTriangle,
} from 'lucide-react';
import { api } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { Modal } from '../common/Modal';
import { CodeEditorWorkspace } from './CodeEditorWorkspace';

function formatCountdown(sec) {
  const s = Math.max(0, Number(sec) || 0);
  const mm = Math.floor(s / 60).toString().padStart(2, '0');
  const ss = (s % 60).toString().padStart(2, '0');
  return `${mm}:${ss}`;
}

export const CodingAssessmentsPanel = ({ judge0Configured = false, aiConfigured = false }) => {
  const { showToast } = useAuth();
  const [assessments, setAssessments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [consentTarget, setConsentTarget] = useState(null);
  const [consentChecked, setConsentChecked] = useState(false);

  // Active exam state
  const [activeExam, setActiveExam] = useState(null);
  const [activeProblemIdx, setActiveProblemIdx] = useState(0);
  const [remainingSeconds, setRemainingSeconds] = useState(0);
  const [warningCount, setWarningCount] = useState(0);
  const [submitting, setSubmitting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const list = await api.coding.listAssessments();
      setAssessments(list);
    } catch (err) {
      showToast(err.message || 'Unable to load coding assessments.', 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    load();
  }, [load]);

  const finishAssessment = useCallback(
    async (assessmentId, reasonMsg = 'Assessment submitted.') => {
      setSubmitting(true);
      try {
        await api.coding.submitAssessment(assessmentId);
        showToast(reasonMsg, 'success');
        setActiveExam(null);
        await load();
      } catch (err) {
        showToast(err.message || 'Submission failed.', 'error');
      } finally {
        setSubmitting(false);
      }
    },
    [load, showToast]
  );

  // Server-synced countdown timer
  useEffect(() => {
    if (!activeExam) return undefined;
    const id = setInterval(() => {
      setRemainingSeconds((prev) => {
        if (prev <= 1) {
          clearInterval(id);
          finishAssessment(activeExam.assessment._id, 'Time expired — assessment auto-submitted.');
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(id);
  }, [activeExam, finishAssessment]);

  // Transparent consent-based browser activity monitoring during active assessment
  useEffect(() => {
    if (!activeExam) return undefined;
    const aid = activeExam.assessment._id;
    const sec = activeExam.assessment.security || {};

    const report = async (eventType, detail) => {
      try {
        const res = await api.coding.logActivity(aid, eventType, detail);
        if (res.warningCount !== undefined) setWarningCount(res.warningCount);
        if (res.autoSubmitted) {
          showToast('Warning limit reached — assessment was auto-submitted.', 'error');
          setActiveExam(null);
          await load();
        }
      } catch {}
    };

    const onVisibility = () => {
      if (document.hidden && sec.logTabSwitch !== false) {
        report('tab_switch', 'Browser tab switched or minimized.');
      }
    };
    const onBlur = () => {
      if (sec.logWindowBlur !== false) {
        report('window_blur', 'Browser window lost focus.');
      }
    };
    const onFullscreen = () => {
      if (!document.fullscreenElement && sec.requireFullscreen) {
        report('fullscreen_exit', 'Exited full-screen mode.');
      }
    };
    const onPaste = () => {
      if (sec.logCopyPaste !== false) {
        report('paste', 'Paste event detected in assessment.');
      }
    };

    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('blur', onBlur);
    document.addEventListener('fullscreenchange', onFullscreen);
    document.addEventListener('paste', onPaste);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('blur', onBlur);
      document.removeEventListener('fullscreenchange', onFullscreen);
      document.removeEventListener('paste', onPaste);
    };
  }, [activeExam, load, showToast]);

  const startAssessment = async () => {
    if (!consentTarget || !consentChecked) return;
    try {
      const res = await api.coding.startAssessment(consentTarget._id, true);
      if (res.assessment.security?.requireFullscreen) {
        document.documentElement.requestFullscreen?.().catch(() => {});
      }
      setActiveExam(res);
      setActiveProblemIdx(0);
      setRemainingSeconds(res.remainingSeconds);
      setWarningCount(res.attempt?.warningCount || 0);
      setConsentTarget(null);
      setConsentChecked(false);
    } catch (err) {
      showToast(err.message || 'Unable to start assessment.', 'error');
    }
  };

  if (activeExam) {
    const problems = activeExam.problems || [];
    const currentProblem = problems[activeProblemIdx];
    const maxWarnings = activeExam.assessment.security?.maxWarnings || 5;

    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#20245B]/20 bg-[#20245B] px-5 py-3 text-white">
          <div>
            <p className="text-sm font-bold">{activeExam.assessment.title}</p>
            <p className="text-[11px] text-indigo-200">
              Timed Assessment · Browser activity monitoring active (not foolproof proctoring)
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 text-xs">
            <span className={`inline-flex items-center gap-1 font-bold tabular-nums ${warningCount >= maxWarnings - 1 ? 'text-rose-300' : 'text-amber-300'}`}>
              <ShieldAlert size={14} /> Warnings: {warningCount}/{maxWarnings}
            </span>
            <span className={`inline-flex items-center gap-1 font-mono font-bold tabular-nums ${remainingSeconds < 300 ? 'text-rose-300' : 'text-sky-200'}`}>
              <Clock size={14} /> {formatCountdown(remainingSeconds)}
            </span>
            <button
              type="button"
              disabled={submitting}
              onClick={() => finishAssessment(activeExam.assessment._id)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-emerald-500 disabled:opacity-50"
            >
              {submitting ? <LoaderCircle size={13} className="animate-spin" /> : <Send size={13} />}
              Finish &amp; Submit
            </button>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          {problems.map((p, idx) => (
            <button
              key={p._id}
              type="button"
              onClick={() => setActiveProblemIdx(idx)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                activeProblemIdx === idx ? 'bg-[#3154B8] text-white' : 'border border-[#DCE3F5] bg-white text-[#20245B]'
              }`}
            >
              Q{idx + 1}. {p.title}
            </button>
          ))}
        </div>

        {currentProblem && (
          <CodeEditorWorkspace
            problem={currentProblem}
            assessmentId={activeExam.assessment._id}
            judge0Configured={judge0Configured}
            aiConfigured={aiConfigured}
            showAiAnalyser={false}
          />
        )}
      </div>
    );
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center rounded-2xl border border-[#DCE3F5] bg-white py-14 text-sm text-[#66739A]">
        <LoaderCircle size={18} className="mr-2 animate-spin" /> Loading coding assessments...
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-[#DCE3F5] bg-[#EEF2FF] px-4 py-3 text-xs text-[#20245B]">
        Timed assessments validate remaining time strictly on the server and include transparent, consent-based browser activity logging. Browser monitoring is a deterrent, not foolproof proctoring.
      </div>

      {assessments.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#DCE3F5] bg-white p-10 text-center text-sm text-[#66739A]">
          No coding assessments are assigned right now. Practice problems remain available in the Problems &amp; Editor tab.
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {assessments.map((a) => {
            const done = a.myAttempt?.status === 'submitted' || a.myAttempt?.status === 'auto_submitted';
            return (
              <div key={a._id} className="flex flex-col justify-between rounded-2xl border border-[#DCE3F5] bg-white p-5">
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h4 className="text-base font-bold text-[#20245B]">{a.title}</h4>
                      <p className="mt-0.5 text-xs text-[#66739A]">
                        {[a.companyName || 'Campus Assessment', a.difficulty, `${a.durationMinutes} min`, `${a.problemIds?.length || 0} problems`].join(' · ')}
                      </p>
                    </div>
                    {done && (
                      <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700">
                        <CheckCircle2 size={14} /> Completed
                      </span>
                    )}
                  </div>
                  {a.description && <p className="mt-3 text-xs leading-relaxed text-slate-600">{a.description}</p>}
                  {a.myAttempt && done && (
                    <div className="mt-3 rounded-lg bg-[#F8FAFF] p-3 text-xs tabular-nums text-[#20245B]">
                      {a.showResultsToStudent ? (
                        <>Score: <strong>{a.myAttempt.totalScore} / {a.myAttempt.maxScore}</strong> ({a.myAttempt.percentage}%) · Warnings: {a.myAttempt.warningCount}</>
                      ) : (
                        <>Submitted successfully. Results will be released by the recruiter/admin.</>
                      )}
                    </div>
                  )}
                </div>

                {!done && (
                  <button
                    type="button"
                    onClick={() => { setConsentTarget(a); setConsentChecked(false); }}
                    className="mt-4 inline-flex w-fit items-center gap-1.5 rounded-xl bg-[#20245B] px-4 py-2 text-xs font-bold text-white hover:bg-[#171b47]"
                  >
                    <Play size={13} /> {a.myAttempt?.status === 'in_progress' ? 'Resume Assessment' : 'Start Assessment'}
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}

      <Modal isOpen={Boolean(consentTarget)} onClose={() => setConsentTarget(null)} title="Assessment Monitoring Consent">
        {consentTarget && (
          <div className="space-y-4 text-xs text-slate-700">
            <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-amber-900">
              <AlertTriangle size={15} className="mt-0.5 shrink-0" />
              <p>
                This timed assessment uses transparent browser-based activity logging. Please note that browser monitoring is <strong>not foolproof proctoring</strong>.
              </p>
            </div>
            <ul className="list-disc space-y-1 pl-5">
              <li>Duration: <strong>{consentTarget.durationMinutes} minutes</strong> (server-enforced countdown).</li>
              <li>Events logged: tab switches, window blur, fullscreen exits, and paste events.</li>
              <li>Maximum warnings before automatic submission: <strong>{consentTarget.security?.maxWarnings || 5}</strong>.</li>
            </ul>
            <label className="flex cursor-pointer items-start gap-2 rounded-lg border border-[#DCE3F5] bg-[#F8FAFF] p-3">
              <input type="checkbox" checked={consentChecked} onChange={(e) => setConsentChecked(e.target.checked)} className="mt-0.5" />
              <span>I understand and consent to these browser monitoring logs for <strong>{consentTarget.title}</strong>.</span>
            </label>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setConsentTarget(null)} className="rounded-lg border border-[#DCE3F5] px-3 py-2 font-semibold text-slate-600">Cancel</button>
              <button type="button" disabled={!consentChecked} onClick={startAssessment} className="rounded-lg bg-[#20245B] px-4 py-2 font-bold text-white disabled:opacity-40">Agree &amp; Begin</button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
