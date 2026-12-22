import React, { useEffect, useMemo, useRef, useState } from 'react';
import Editor from '@monaco-editor/react';
import {
  Clock,
  ChevronLeft,
  ChevronRight,
  Flag,
  Play,
  Send,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Database,
  Code2,
  LoaderCircle,
} from 'lucide-react';
import { api } from '../../services/api';

const FALLBACK_LANG_LIST = [
  { id: 63, name: 'JavaScript (Node.js)' },
  { id: 71, name: 'Python 3' },
  { id: 62, name: 'Java' },
  { id: 54, name: 'C++' },
  { id: 50, name: 'C' },
];

function monacoLangFromName(name = '') {
  const n = String(name).toLowerCase();
  if (n.includes('python')) return 'python';
  if (n.includes('java') && !n.includes('javascript')) return 'java';
  if (n.includes('c++') || n.includes('cpp')) return 'cpp';
  if (n.startsWith('c ') || n === 'c') return 'c';
  if (n.includes('typescript')) return 'typescript';
  if (n.includes('php')) return 'php';
  if (n.includes('c#')) return 'csharp';
  return 'javascript';
}

export const AssessmentPlayer = ({
  assessmentId,
  initialAttemptId = null,
  onExit,
  onCompleted,
  showToast,
}) => {
  const [stage, setStage] = useState(initialAttemptId ? 'loading' : 'instructions');
  const [assessment, setAssessment] = useState(null);
  const [questions, setQuestions] = useState([]);
  const [attempt, setAttempt] = useState(null);
  const [answersMap, setAnswersMap] = useState({});
  const [currentIndex, setCurrentIndex] = useState(0);
  const [secondsLeft, setSecondsLeft] = useState(null);
  const [saving, setSaving] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);

  const [judgeLanguages, setJudgeLanguages] = useState([]);
  const [judgeConfigured, setJudgeConfigured] = useState(false);
  const [codeRunOutput, setCodeRunOutput] = useState(null);
  const [sqlRunOutput, setSqlRunOutput] = useState(null);
  const [runningCode, setRunningCode] = useState(false);
  const [runningSql, setRunningSql] = useState(false);
  const [retryingEval, setRetryingEval] = useState(false);
  const autoSubmittedRef = useRef(false);

  const handleRetryEvaluation = async () => {
    if (!attempt?._id) return;
    setRetryingEval(true);
    try {
      const res = await api.skillProof.retryEvaluation(attempt._id);
      if (res.attempt) {
        setAttempt(res.attempt);
        const map = {};
        for (const a of res.attempt.answers || []) {
          map[String(a.questionId)] = a;
        }
        setAnswersMap(map);
      }
      if (res.attempt?.status === 'evaluated') {
        showToast?.(
          res.attempt.passed
            ? 'AI evaluation completed — SkillProof badge verified!'
            : 'AI evaluation completed.',
          'success'
        );
        onCompleted?.(res.attempt);
      } else if (res.attempt?.status === 'evaluation_failed') {
        showToast?.(
          res.attempt.aiEvaluationError || 'AI evaluation failed again. Please check AI provider configuration.',
          'error'
        );
      } else {
        showToast?.('Evaluation status refreshed.', 'info');
      }
    } catch (err) {
      showToast?.(err.message || 'Could not retry evaluation.', 'error');
    } finally {
      setRetryingEval(false);
    }
  };

  useEffect(() => {
    let active = true;
    async function loadMeta() {
      try {
        if (initialAttemptId) {
          const res = await api.skillProof.getAttemptResult(initialAttemptId);
          if (!active) return;
          setAssessment(res.assessment);
          setAttempt(res.attempt);
          setQuestions(res.questions || []);
          const map = {};
          for (const a of res.attempt?.answers || []) {
            map[String(a.questionId)] = a;
          }
          setAnswersMap(map);
          if (res.attempt?.status === 'in_progress') {
            setStage('running');
          } else {
            setStage('result');
          }
        } else {
          const res = await api.skillProof.getAssessment(assessmentId);
          if (!active) return;
          setAssessment(res.assessment);
          setQuestions(res.questions || []);
          setStage('instructions');
        }
      } catch (err) {
        showToast?.(err.message || 'Unable to load assessment.', 'error');
        onExit?.();
      }
    }
    loadMeta();
    api.skillProof
      .getCodeLanguages()
      .then((res) => {
        if (!active) return;
        setJudgeConfigured(Boolean(res.configured));
        setJudgeLanguages(res.languages?.length ? res.languages : FALLBACK_LANG_LIST);
      })
      .catch(() => {
        if (active) setJudgeLanguages(FALLBACK_LANG_LIST);
      });
    return () => {
      active = false;
    };
  }, [assessmentId, initialAttemptId]);

  useEffect(() => {
    if (stage !== 'running' || !attempt?.expiresAt) return;
    const tick = () => {
      const diff = Math.max(0, Math.floor((new Date(attempt.expiresAt).getTime() - Date.now()) / 1000));
      setSecondsLeft(diff);
      if (diff <= 0 && !autoSubmittedRef.current) {
        autoSubmittedRef.current = true;
        handleSubmit(true);
      }
    };
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [stage, attempt?.expiresAt]);

  const startTest = async () => {
    setSaving(true);
    try {
      const res = await api.skillProof.startAssessment(assessmentId);
      setAttempt(res.attempt);
      setAssessment(res.assessment);
      setQuestions(res.questions || []);
      const map = {};
      for (const a of res.attempt?.answers || []) {
        map[String(a.questionId)] = a;
      }
      setAnswersMap(map);
      setCurrentIndex(0);
      setStage('running');
    } catch (err) {
      showToast?.(err.message || 'Could not start assessment.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const currentQuestion = questions[currentIndex] || null;
  const currentAnswer = currentQuestion ? answersMap[String(currentQuestion._id)] || {} : {};

  const updateLocalAnswer = (qId, patch) => {
    setAnswersMap((prev) => ({
      ...prev,
      [String(qId)]: { ...(prev[String(qId)] || { questionId: String(qId) }), ...patch },
    }));
  };

  const persistCurrentAnswer = async (overrides = {}) => {
    if (!attempt || !currentQuestion || attempt.status !== 'in_progress') return;
    const qId = String(currentQuestion._id);
    const merged = { ...(answersMap[qId] || {}), ...overrides, questionId: qId };
    updateLocalAnswer(qId, overrides);
    setSaving(true);
    try {
      await api.skillProof.saveAttemptAnswer(attempt._id, merged);
    } catch (err) {
      showToast?.(err.message || 'Could not save answer.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleRunCode = async () => {
    if (!currentQuestion || !attempt) return;
    const langId = Number(currentAnswer.languageId || currentQuestion.codingConfig?.languageIds?.[0] || 63);
    const sourceCode = currentAnswer.codeAnswer ?? currentQuestion.codingConfig?.starterCode?.[langId] ?? '';
    if (!String(sourceCode).trim()) {
      showToast?.('Write some code before running.', 'error');
      return;
    }
    setRunningCode(true);
    setCodeRunOutput(null);
    try {
      const res = await api.skillProof.runAttemptCode(attempt._id, {
        questionId: currentQuestion._id,
        sourceCode,
        languageId: langId,
      });
      setCodeRunOutput(res);
    } catch (err) {
      setCodeRunOutput({ error: err.message || 'Code execution unavailable.' });
    } finally {
      setRunningCode(false);
    }
  };

  const handleRunSql = async () => {
    if (!currentQuestion || !attempt) return;
    const sqlQuery = String(currentAnswer.sqlAnswer || '').trim();
    if (!sqlQuery) {
      showToast?.('Enter a SQL query to run.', 'error');
      return;
    }
    setRunningSql(true);
    setSqlRunOutput(null);
    try {
      const res = await api.skillProof.runAttemptSql(attempt._id, {
        questionId: currentQuestion._id,
        sqlQuery,
      });
      setSqlRunOutput(res.result);
    } catch (err) {
      setSqlRunOutput({ error: err.message || 'SQL execution failed.' });
    } finally {
      setRunningSql(false);
    }
  };

  const handleSubmit = async (autoSubmitted = false) => {
    if (!attempt || submitting) return;
    setSubmitting(true);
    setConfirmOpen(false);
    try {
      const payloadAnswers = Object.values(answersMap);
      await api.skillProof.submitAttempt(attempt._id, {
        answers: payloadAnswers,
        autoSubmitted,
      });
      const fullRes = await api.skillProof.getAttemptResult(attempt._id);
      setAttempt(fullRes.attempt);
      setAssessment(fullRes.assessment);
      setQuestions(fullRes.questions || []);
      setStage('result');
      onCompleted?.(fullRes.attempt);
      showToast?.(
        autoSubmitted ? 'Time expired: assessment auto-submitted.' : 'Assessment submitted and evaluated!',
        'success'
      );
    } catch (err) {
      showToast?.(err.message || 'Failed to submit assessment.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const formattedClock = useMemo(() => {
    if (secondsLeft === null) return '--:--';
    const m = Math.floor(secondsLeft / 60);
    const s = secondsLeft % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }, [secondsLeft]);

  if (stage === 'loading' || !assessment) {
    return (
      <div className="rounded-xl border border-[#DCE3F5] bg-white p-10 text-center text-xs text-[#66739A]">
        Loading assessment environment...
      </div>
    );
  }

  if (stage === 'instructions') {
    return (
      <div className="rounded-xl border border-[#DCE3F5] bg-white p-6 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EDF0F7] pb-4">
          <div>
            <p className="text-xs font-semibold text-[#3154B8]">
              {assessment.assessmentKind === 'platform_standard'
                ? 'Platform Standard Assessment'
                : `${assessment.companyName} · Company Assessment`}
            </p>
            <h3 className="mt-1 text-xl font-bold text-[#20245B]">{assessment.title}</h3>
          </div>
          <button
            type="button"
            onClick={onExit}
            className="rounded-lg border border-[#DCE3F5] px-3 py-2 text-xs font-semibold text-[#46527F] hover:bg-[#F5F6FF]"
          >
            Back to Catalog
          </button>
        </div>

        <p className="text-sm text-[#46527F] leading-relaxed">{assessment.description}</p>

        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4 border-y border-[#EDF0F7] py-4 tabular-nums">
          <div>
            <p className="text-[11px] text-[#7380A2]">Target Skill</p>
            <p className="mt-0.5 text-sm font-bold text-[#20245B]">{assessment.targetSkill}</p>
          </div>
          <div>
            <p className="text-[11px] text-[#7380A2]">Duration</p>
            <p className="mt-0.5 text-sm font-bold text-[#20245B]">{assessment.durationMinutes} minutes</p>
          </div>
          <div>
            <p className="text-[11px] text-[#7380A2]">Questions · Max Marks</p>
            <p className="mt-0.5 text-sm font-bold text-[#20245B]">
              {assessment.questionCount} · {assessment.maxMarks}
            </p>
          </div>
          <div>
            <p className="text-[11px] text-[#7380A2]">Passing Score</p>
            <p className="mt-0.5 text-sm font-bold text-[#20245B]">{assessment.passingPercentage}%</p>
          </div>
        </div>

        <div className="rounded-lg bg-[#F5F6FF] p-4 space-y-2">
          <h4 className="text-xs font-bold text-[#20245B]">Assessment Instructions</h4>
          <p className="text-xs text-[#46527F] whitespace-pre-line">
            {assessment.instructions ||
              'Read each question carefully. Your answers are saved as you progress, and the test will auto-submit when the countdown timer expires.'}
          </p>
          {assessment.negativeMarkingEnabled && (
            <p className="text-xs font-semibold text-amber-700">
              Negative marking enabled: -{assessment.negativeMarksPerWrong} mark(s) for incorrect objective responses.
            </p>
          )}
        </div>

        <div className="flex justify-end gap-3">
          <button
            type="button"
            onClick={startTest}
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-lg bg-[#3154B8] px-5 py-2.5 text-xs font-bold text-white hover:bg-[#263B91] disabled:opacity-60"
          >
            <Play size={14} /> {saving ? 'Preparing Test...' : 'Start Assessment'}
          </button>
        </div>
      </div>
    );
  }

  if (stage === 'result') {
    const ansById = new Map((attempt?.answers || []).map((a) => [String(a.questionId), a]));
    const isEvalFailed = attempt.status === 'evaluation_failed';
    const isProcessing = attempt.status === 'processing' || attempt.status === 'pending_manual_review';
    const isPassed = attempt.status === 'evaluated' && Boolean(attempt.passed);
    const statusText = isEvalFailed
      ? 'Evaluation Failed'
      : isProcessing
      ? 'Evaluation Processing'
      : isPassed
      ? 'Passed – SkillProof Verified'
      : 'Not Passed – Retake Available';
    const statusClass = isEvalFailed
      ? 'text-rose-700'
      : isProcessing
      ? 'text-amber-700'
      : isPassed
      ? 'text-emerald-700'
      : 'text-rose-700';

    const evalBadge = (a) => {
      if (a.evaluationMethod === 'ai') return { text: 'AI Evaluated', cls: 'bg-[#EEF0FF] text-[#3154B8] border-[#DCE3F5]' };
      if (a.evaluationMethod === 'auto') return { text: 'Auto Evaluated', cls: 'bg-slate-50 text-[#46527F] border-[#DCE3F5]' };
      if (a.evaluationMethod === 'unanswered') return { text: 'Unanswered · 0 marks', cls: 'bg-slate-100 text-[#66739A] border-slate-200' };
      if (a.evaluationMethod === 'failed') return { text: 'AI Evaluation Failed', cls: 'bg-rose-50 text-rose-700 border-rose-200' };
      if (a.evaluationMethod === 'manual') return { text: 'Manual Override', cls: 'bg-amber-50 text-amber-800 border-amber-200' };
      if (a.needsManualEvaluation) return { text: 'Evaluation Processing', cls: 'bg-amber-50 text-amber-700 border-amber-200' };
      return null;
    };

    return (
      <div className="space-y-6">
        <div className="rounded-xl border border-[#DCE3F5] bg-white p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EDF0F7] pb-4">
            <div>
              <p className="text-xs font-semibold text-[#3154B8]">{assessment.title}</p>
              <h3 className="mt-0.5 text-xl font-bold text-[#20245B]">Assessment Result Summary</h3>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {isEvalFailed && (
                <button
                  type="button"
                  disabled={retryingEval}
                  onClick={handleRetryEvaluation}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#3154B8] px-4 py-2 text-xs font-bold text-white hover:bg-[#263B91] disabled:opacity-60"
                >
                  {retryingEval ? <LoaderCircle size={13} className="animate-spin" /> : null}
                  {retryingEval ? 'Retrying AI Evaluation...' : 'Retry AI Evaluation'}
                </button>
              )}
              <button
                type="button"
                onClick={onExit}
                className="rounded-lg bg-[#20245B] px-4 py-2 text-xs font-bold text-white hover:bg-[#3154B8]"
              >
                Return to SkillProof
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4 tabular-nums">
            <div className="rounded-lg bg-[#F5F6FF] p-4">
              <p className="text-[11px] text-[#7380A2]">Status</p>
              <p className={`mt-1 text-sm font-bold ${statusClass}`}>{statusText}</p>
            </div>
            <div className="rounded-lg bg-[#F5F6FF] p-4">
              <p className="text-[11px] text-[#7380A2]">Score</p>
              <p className="mt-1 text-base font-bold text-[#20245B]">
                {attempt.totalScore} / {attempt.maxMarks} ({attempt.percentage}%)
              </p>
            </div>
            <div className="rounded-lg bg-[#F5F6FF] p-4">
              <p className="text-[11px] text-[#7380A2]">Time Taken</p>
              <p className="mt-1 text-base font-bold text-[#20245B]">
                {Math.floor((attempt.timeTakenSeconds || 0) / 60)}m {(attempt.timeTakenSeconds || 0) % 60}s
              </p>
            </div>
            <div className="rounded-lg bg-[#F5F6FF] p-4">
              <p className="text-[11px] text-[#7380A2]">Attempt</p>
              <p className="mt-1 text-base font-bold text-[#20245B]">#{attempt.attemptNumber}</p>
            </div>
          </div>

          {isPassed && attempt.certificateId && (
            <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-4 flex flex-wrap items-center justify-between gap-2 text-xs text-emerald-900">
              <div className="flex items-center gap-2 font-bold">
                <CheckCircle2 size={16} className="text-emerald-700" />
                <span>SkillProof Verified Badge Issued · {assessment.targetSkill}</span>
              </div>
              <span className="font-mono font-bold text-emerald-800">{attempt.certificateId}</span>
            </div>
          )}

          {isEvalFailed && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 p-4 text-xs text-rose-800 space-y-1">
              <p className="font-bold flex items-center gap-1.5">
                <AlertTriangle size={14} /> Automatic AI evaluation could not be completed.
              </p>
              <p>
                {attempt.aiEvaluationError ||
                  'No configured AI provider was available to grade descriptive answers. Your answers are safely saved — click Retry AI Evaluation once the provider is active.'}
              </p>
            </div>
          )}

          {attempt.overallFeedback && (
            <div className="rounded-lg border border-[#DCE3F5] bg-[#F8FAFF] p-4 text-xs text-[#20245B]">
              <p className="font-bold">Evaluator Feedback</p>
              <p className="mt-1 text-[#46527F]">{attempt.overallFeedback}</p>
            </div>
          )}

          <div className="space-y-3 pt-2">
            <h4 className="text-sm font-bold text-[#20245B]">Question Breakdown</h4>
            {questions.map((q, idx) => {
              const a = ansById.get(String(q._id)) || {};
              const badge = evalBadge(a);
              return (
                <div key={String(q._id)} className="rounded-lg border border-[#EDF0F7] p-4 space-y-2">
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-1 min-w-0">
                      <p className="text-xs font-bold text-[#20245B]">
                        Q{idx + 1}. {q.statement}
                      </p>
                      {badge && (
                        <span className={`inline-block rounded border px-2 py-0.5 text-[10px] font-semibold ${badge.cls}`}>
                          {badge.text}
                        </span>
                      )}
                    </div>
                    <span className="text-xs font-bold tabular-nums whitespace-nowrap">
                      {a.evaluationMethod === 'failed'
                        ? 'Eval Failed'
                        : a.needsManualEvaluation
                        ? 'Processing'
                        : `${a.manualMarks ?? a.autoMarks ?? 0} / ${q.marks}`}
                    </span>
                  </div>
                  {a.evaluatorFeedback && (
                    <p className="text-xs text-[#3154B8]">Feedback: {a.evaluatorFeedback}</p>
                  )}
                  {a.evaluationError && (
                    <p className="text-xs text-rose-700">Error: {a.evaluationError}</p>
                  )}
                  {q.explanation && (
                    <p className="text-xs text-[#66739A]">Explanation: {q.explanation}</p>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  // RUNNING STAGE
  const totalQ = questions.length;
  const isCodeQ = currentQuestion && ['code_writing', 'debugging'].includes(currentQuestion.type);
  const isSqlQ = currentQuestion && currentQuestion.type === 'sql_query';
  const availableLangs = currentQuestion?.codingConfig?.languageIds?.length
    ? judgeLanguages.filter((l) => currentQuestion.codingConfig.languageIds.includes(l.id))
    : judgeLanguages;
  const activeLangList = availableLangs.length ? availableLangs : judgeLanguages;
  const selectedLangId = Number(currentAnswer.languageId || activeLangList[0]?.id || 63);
  const activeLangMeta = activeLangList.find((l) => l.id === selectedLangId) || activeLangList[0];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#DCE3F5] bg-white px-5 py-3.5">
        <div className="min-w-0">
          <p className="truncate text-sm font-bold text-[#20245B]">{assessment.title}</p>
          <p className="text-xs text-[#66739A] tabular-nums">
            Question {currentIndex + 1} of {totalQ} · {assessment.targetSkill}
          </p>
        </div>
        <div className="flex items-center gap-3">
          <div className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold tabular-nums ${secondsLeft !== null && secondsLeft < 120 ? 'bg-rose-50 text-rose-700' : 'bg-[#F5F6FF] text-[#20245B]'}`}>
            <Clock size={14} /> {formattedClock}
          </div>
          <button
            type="button"
            onClick={() => setConfirmOpen(true)}
            disabled={submitting}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#3154B8] px-4 py-2 text-xs font-bold text-white hover:bg-[#263B91] whitespace-nowrap shrink-0"
          >
            <Send size={13} /> Submit Test
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-9 rounded-xl border border-[#DCE3F5] bg-white p-6 space-y-5">
          {currentQuestion && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EDF0F7] pb-3">
                <span className="text-xs font-semibold text-[#3154B8]">
                  {currentQuestion.type.replaceAll('_', ' ').toUpperCase()} · {currentQuestion.difficulty}
                </span>
                <span className="text-xs font-bold text-[#20245B] tabular-nums">
                  {currentQuestion.marks} marks
                </span>
              </div>

              <div className="space-y-3">
                <p className="text-sm font-semibold text-[#20245B] leading-relaxed whitespace-pre-line">
                  {currentQuestion.statement}
                </p>
                {currentQuestion.codeSnippet && !isCodeQ && (
                  <pre className="overflow-x-auto rounded-lg bg-[#1E293B] p-4 text-xs text-slate-100 font-mono">
                    {currentQuestion.codeSnippet}
                  </pre>
                )}
              </div>

              {/* MCQ / TRUE_FALSE */}
              {['mcq', 'true_false'].includes(currentQuestion.type) && (
                <div className="space-y-2.5">
                  {(currentQuestion.options || []).map((opt, idx) => {
                    const checked = currentAnswer.selectedOption === opt;
                    return (
                      <label
                        key={idx}
                        className={`flex items-center gap-3 rounded-lg border p-3.5 text-xs cursor-pointer transition-colors ${
                          checked ? 'border-[#3154B8] bg-[#EEF2FF] font-semibold text-[#20245B]' : 'border-[#DCE3F5] hover:bg-[#F8FAFF]'
                        }`}
                      >
                        <input
                          type="radio"
                          name={`q-${currentQuestion._id}`}
                          checked={checked}
                          onChange={() => persistCurrentAnswer({ selectedOption: opt })}
                        />
                        <span>{opt}</span>
                      </label>
                    );
                  })}
                </div>
              )}

              {/* MULTIPLE SELECT */}
              {currentQuestion.type === 'multiple_select' && (
                <div className="space-y-2.5">
                  {(currentQuestion.options || []).map((opt, idx) => {
                    const selectedArr = Array.isArray(currentAnswer.selectedOptions) ? currentAnswer.selectedOptions : [];
                    const checked = selectedArr.includes(opt);
                    const toggle = () => {
                      const next = checked ? selectedArr.filter((x) => x !== opt) : [...selectedArr, opt];
                      persistCurrentAnswer({ selectedOptions: next });
                    };
                    return (
                      <label
                        key={idx}
                        className={`flex items-center gap-3 rounded-lg border p-3.5 text-xs cursor-pointer ${
                          checked ? 'border-[#3154B8] bg-[#EEF2FF] font-semibold text-[#20245B]' : 'border-[#DCE3F5] hover:bg-[#F8FAFF]'
                        }`}
                      >
                        <input type="checkbox" checked={checked} onChange={toggle} />
                        <span>{opt}</span>
                      </label>
                    );
                  })}
                </div>
              )}

              {/* OUTPUT PREDICTION */}
              {currentQuestion.type === 'output_prediction' && (
                <div className="space-y-3">
                  {currentQuestion.options?.length > 0 ? (
                    currentQuestion.options.map((opt, idx) => (
                      <label
                        key={idx}
                        className={`flex items-center gap-3 rounded-lg border p-3.5 text-xs cursor-pointer ${
                          currentAnswer.selectedOption === opt ? 'border-[#3154B8] bg-[#EEF2FF] font-semibold text-[#20245B]' : 'border-[#DCE3F5]'
                        }`}
                      >
                        <input
                          type="radio"
                          name={`q-${currentQuestion._id}`}
                          checked={currentAnswer.selectedOption === opt}
                          onChange={() => persistCurrentAnswer({ selectedOption: opt })}
                        />
                        <span className="font-mono">{opt}</span>
                      </label>
                    ))
                  ) : (
                    <input
                      type="text"
                      value={currentAnswer.selectedOption || currentAnswer.textAnswer || ''}
                      onChange={(e) => updateLocalAnswer(currentQuestion._id, { selectedOption: e.target.value, textAnswer: e.target.value })}
                      onBlur={() => persistCurrentAnswer()}
                      placeholder="Enter exact predicted output..."
                      className="w-full rounded-lg border border-[#DCE3F5] px-3.5 py-2.5 font-mono text-xs"
                    />
                  )}
                </div>
              )}

              {/* CODE WRITING & DEBUGGING */}
              {isCodeQ && (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs font-semibold text-[#20245B]">
                      <Code2 size={15} className="text-[#3154B8]" />
                      <span>Code Editor</span>
                      {!judgeConfigured && (
                        <span className="text-[11px] font-normal text-amber-700">
                          (Code execution sandbox not configured on server; submission will be saved for manual evaluation)
                        </span>
                      )}
                    </div>
                    <select
                      value={selectedLangId}
                      onChange={(e) => {
                        const newLangId = Number(e.target.value);
                        const starter = currentQuestion.codingConfig?.starterCode?.[newLangId] || '';
                        persistCurrentAnswer({
                          languageId: newLangId,
                          codeAnswer: currentAnswer.codeAnswer || starter,
                        });
                      }}
                      className="rounded-lg border border-[#DCE3F5] bg-white px-3 py-1.5 text-xs"
                    >
                      {activeLangList.map((l) => (
                        <option key={l.id} value={l.id}>
                          {l.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="overflow-hidden rounded-lg border border-[#DCE3F5]">
                    <Editor
                      height="310px"
                      language={monacoLangFromName(activeLangMeta?.name)}
                      value={currentAnswer.codeAnswer ?? currentQuestion.codingConfig?.starterCode?.[selectedLangId] ?? ''}
                      onChange={(val) => updateLocalAnswer(currentQuestion._id, { codeAnswer: val || '', languageId: selectedLangId })}
                      theme="vs-dark"
                      options={{ minimap: { enabled: false }, fontSize: 13, automaticLayout: true }}
                    />
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => persistCurrentAnswer()}
                      className="rounded-lg border border-[#DCE3F5] px-3 py-2 text-xs font-semibold text-[#20245B] hover:bg-[#F5F6FF]"
                    >
                      Save Code
                    </button>
                    <button
                      type="button"
                      onClick={handleRunCode}
                      disabled={runningCode}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#20245B] px-4 py-2 text-xs font-bold text-white hover:bg-[#3154B8] disabled:opacity-60"
                    >
                      {runningCode ? <LoaderCircle size={14} className="animate-spin" /> : <Play size={14} />}
                      Run Sample Tests
                    </button>
                  </div>

                  {codeRunOutput && (
                    <div className="rounded-lg border border-[#DCE3F5] bg-[#F8FAFF] p-3 text-xs space-y-2">
                      {codeRunOutput.error ? (
                        <p className="text-amber-700 font-semibold">{codeRunOutput.error}</p>
                      ) : codeRunOutput.mode === 'sample_tests' ? (
                        <div className="space-y-1.5">
                          <p className="font-bold text-[#20245B]">
                            Sample Tests: {codeRunOutput.passedCount} / {codeRunOutput.totalCount} passed
                          </p>
                          {(codeRunOutput.results || []).map((r) => (
                            <div key={r.index} className="flex items-center justify-between text-[11px] border-t border-[#EDF0F7] pt-1">
                              <span>Test #{r.index}: {r.status}</span>
                              <span className={r.passed ? 'font-bold text-emerald-700' : 'font-bold text-rose-700'}>
                                {r.passed ? 'Passed' : 'Failed'} {r.time ? `· ${r.time}s` : ''} {r.memory ? `· ${r.memory}KB` : ''}
                              </span>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <div>
                          <p className="font-bold text-[#20245B]">{codeRunOutput.result?.status?.description || 'Executed'}</p>
                          {codeRunOutput.result?.stdout && <pre className="mt-1 font-mono text-[11px]">{codeRunOutput.result.stdout}</pre>}
                          {codeRunOutput.result?.stderr && <pre className="mt-1 font-mono text-[11px] text-rose-700">{codeRunOutput.result.stderr}</pre>}
                          {codeRunOutput.result?.compile_output && <pre className="mt-1 font-mono text-[11px] text-amber-700">{codeRunOutput.result.compile_output}</pre>}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* SQL QUERY WRITING */}
              {isSqlQ && (
                <div className="space-y-3">
                  {currentQuestion.sqlConfig?.sampleTablesDescription && (
                    <div className="rounded-lg bg-[#F5F6FF] p-3 text-xs text-[#20245B] flex items-start gap-2">
                      <Database size={15} className="text-[#3154B8] mt-0.5 shrink-0" />
                      <div>
                        <p className="font-bold">Isolated SQL Schema</p>
                        <p className="text-[#46527F] font-mono text-[11px] mt-0.5">
                          {currentQuestion.sqlConfig.sampleTablesDescription}
                        </p>
                      </div>
                    </div>
                  )}
                  <div className="overflow-hidden rounded-lg border border-[#DCE3F5]">
                    <Editor
                      height="210px"
                      language="sql"
                      value={currentAnswer.sqlAnswer || ''}
                      onChange={(val) => updateLocalAnswer(currentQuestion._id, { sqlAnswer: val || '' })}
                      theme="vs-dark"
                      options={{ minimap: { enabled: false }, fontSize: 13, automaticLayout: true }}
                    />
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => persistCurrentAnswer()}
                      className="rounded-lg border border-[#DCE3F5] px-3 py-2 text-xs font-semibold text-[#20245B]"
                    >
                      Save SQL
                    </button>
                    <button
                      type="button"
                      onClick={handleRunSql}
                      disabled={runningSql}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#20245B] px-4 py-2 text-xs font-bold text-white hover:bg-[#3154B8] disabled:opacity-60"
                    >
                      {runningSql ? <LoaderCircle size={14} className="animate-spin" /> : <Play size={14} />}
                      Execute in SQL Sandbox
                    </button>
                  </div>
                  {sqlRunOutput && (
                    <div className="rounded-lg border border-[#DCE3F5] bg-[#F8FAFF] p-3 text-xs">
                      {sqlRunOutput.error ? (
                        <p className="text-rose-700 font-semibold">{sqlRunOutput.error}</p>
                      ) : (
                        <div className="overflow-x-auto">
                          <p className="mb-2 font-semibold text-[#20245B]">
                            Returned {sqlRunOutput.rowCount} row(s) · {sqlRunOutput.isolatedEngine}
                          </p>
                          {sqlRunOutput.columns?.length > 0 && (
                            <table className="w-full text-left text-[11px] border-collapse">
                              <thead>
                                <tr className="border-b border-[#DCE3F5]">
                                  {sqlRunOutput.columns.map((c) => (
                                    <th key={c} className="py-1.5 pr-3 font-bold text-[#20245B]">{c}</th>
                                  ))}
                                </tr>
                              </thead>
                              <tbody>
                                {(sqlRunOutput.rows || []).map((row, rIdx) => (
                                  <tr key={rIdx} className="border-b border-[#EDF0F7]">
                                    {row.map((cell, cIdx) => (
                                      <td key={cIdx} className="py-1 pr-3 font-mono text-[#46527F]">{String(cell ?? 'NULL')}</td>
                                    ))}
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* SHORT ANSWER / PRACTICAL TASK */}
              {['short_answer', 'practical_task'].includes(currentQuestion.type) && (
                <textarea
                  rows={5}
                  value={currentAnswer.textAnswer || ''}
                  onChange={(e) => updateLocalAnswer(currentQuestion._id, { textAnswer: e.target.value })}
                  onBlur={() => persistCurrentAnswer()}
                  placeholder="Write a clear, structured answer..."
                  className="w-full rounded-lg border border-[#DCE3F5] p-3.5 text-xs"
                />
              )}

              {/* PROJECT TASK */}
              {currentQuestion.type === 'project_task' && (
                <div className="space-y-3">
                  <label className="block text-xs font-semibold text-[#20245B]">
                    Project Repository / Demo URL
                    <input
                      type="url"
                      value={currentAnswer.projectUrl || ''}
                      onChange={(e) => updateLocalAnswer(currentQuestion._id, { projectUrl: e.target.value })}
                      onBlur={() => persistCurrentAnswer()}
                      placeholder="https://github.com/..."
                      className="mt-1 w-full rounded-lg border border-[#DCE3F5] px-3 py-2 text-xs"
                    />
                  </label>
                  <label className="block text-xs font-semibold text-[#20245B]">
                    Submission Notes / Walkthrough
                    <textarea
                      rows={4}
                      value={currentAnswer.textAnswer || ''}
                      onChange={(e) => updateLocalAnswer(currentQuestion._id, { textAnswer: e.target.value })}
                      onBlur={() => persistCurrentAnswer()}
                      placeholder="Describe your implementation, architecture, and key results..."
                      className="mt-1 w-full rounded-lg border border-[#DCE3F5] p-3 text-xs"
                    />
                  </label>
                </div>
              )}

              {/* NAVIGATION FOOTER */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#EDF0F7] pt-4">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => persistCurrentAnswer({ markedForReview: !currentAnswer.markedForReview })}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold ${
                      currentAnswer.markedForReview
                        ? 'border-amber-300 bg-amber-50 text-amber-800'
                        : 'border-[#DCE3F5] text-[#46527F] hover:bg-[#F5F6FF]'
                    }`}
                  >
                    <Flag size={13} /> {currentAnswer.markedForReview ? 'Marked for Review' : 'Mark for Review'}
                  </button>
                  <button
                    type="button"
                    onClick={() => persistCurrentAnswer()}
                    disabled={saving}
                    className="rounded-lg border border-[#DCE3F5] px-3 py-2 text-xs font-semibold text-[#20245B] hover:bg-[#F5F6FF]"
                  >
                    {saving ? 'Saving...' : 'Save Answer'}
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={currentIndex === 0}
                    onClick={() => {
                      persistCurrentAnswer();
                      setCodeRunOutput(null);
                      setSqlRunOutput(null);
                      setCurrentIndex((i) => Math.max(0, i - 1));
                    }}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#DCE3F5] px-3 py-2 text-xs font-semibold text-[#20245B] disabled:opacity-40"
                  >
                    <ChevronLeft size={14} /> Previous
                  </button>
                  <button
                    type="button"
                    disabled={currentIndex >= totalQ - 1}
                    onClick={() => {
                      persistCurrentAnswer();
                      setCodeRunOutput(null);
                      setSqlRunOutput(null);
                      setCurrentIndex((i) => Math.min(totalQ - 1, i + 1));
                    }}
                    className="inline-flex items-center gap-1 rounded-lg bg-[#20245B] px-3.5 py-2 text-xs font-bold text-white disabled:opacity-40"
                  >
                    Next <ChevronRight size={14} />
                  </button>
                </div>
              </div>
            </>
          )}
        </div>

        <aside className="lg:col-span-3 rounded-xl border border-[#DCE3F5] bg-white p-5 space-y-4 h-fit">
          <h4 className="text-xs font-bold uppercase tracking-wider text-[#66739A]">
            Question Navigator
          </h4>
          <div className="grid grid-cols-5 gap-2">
            {questions.map((q, idx) => {
              const ans = answersMap[String(q._id)] || {};
              const hasResp = Boolean(
                ans.selectedOption ||
                  (ans.selectedOptions && ans.selectedOptions.length) ||
                  ans.textAnswer ||
                  ans.codeAnswer ||
                  ans.sqlAnswer ||
                  ans.projectUrl
              );
              const isCurrent = idx === currentIndex;
              return (
                <button
                  key={String(q._id)}
                  type="button"
                  onClick={() => {
                    persistCurrentAnswer();
                    setCodeRunOutput(null);
                    setSqlRunOutput(null);
                    setCurrentIndex(idx);
                  }}
                  className={`h-9 rounded-lg text-xs font-bold tabular-nums border transition-colors ${
                    isCurrent
                      ? 'border-[#20245B] bg-[#20245B] text-white'
                      : ans.markedForReview
                      ? 'border-amber-300 bg-amber-50 text-amber-800'
                      : hasResp
                      ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                      : 'border-[#DCE3F5] bg-white text-[#46527F]'
                  }`}
                >
                  {idx + 1}
                </button>
              );
            })}
          </div>
          <div className="space-y-1.5 border-t border-[#EDF0F7] pt-3 text-[11px] text-[#66739A]">
            <p>Dark Navy: Current</p>
            <p>Green: Answered</p>
            <p>Amber: Marked for Review</p>
          </div>
        </aside>
      </div>

      {confirmOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-xl border border-[#DCE3F5] bg-white p-6 space-y-4">
            <h4 className="text-base font-bold text-[#20245B]">Submit Assessment?</h4>
            <p className="text-xs text-[#46527F]">
              Once submitted, answers cannot be edited. Objective, SQL, and configured coding tests will be graded automatically.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmOpen(false)}
                className="rounded-lg border border-[#DCE3F5] px-4 py-2 text-xs font-semibold text-[#46527F]"
              >
                Continue Test
              </button>
              <button
                type="button"
                onClick={() => handleSubmit(false)}
                disabled={submitting}
                className="rounded-lg bg-[#3154B8] px-4 py-2 text-xs font-bold text-white"
              >
                {submitting ? 'Submitting...' : 'Confirm & Submit'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
