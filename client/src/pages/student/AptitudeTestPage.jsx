import React, { useCallback, useEffect, useState } from 'react';
import { Clock, RotateCcw, Award, LoaderCircle, CheckCircle2, XCircle, MinusCircle } from 'lucide-react';
import { api } from '../../services/api';
import { useAuth } from '../../context/AuthContext';

const CATEGORIES = [
  'All',
  'Quantitative Aptitude',
  'Logical Reasoning',
  'English',
  'Computer Fundamentals',
  'DBMS',
  'OOP',
  'DSA',
];

export const AptitudeTestPage = () => {
  const { showToast } = useAuth();
  const [state, setState] = useState('intro');
  const [category, setCategory] = useState('All');
  const [questions, setQuestions] = useState([]);
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState({});
  const [seconds, setSeconds] = useState(600);
  const [result, setResult] = useState(null);
  const [history, setHistory] = useState([]);
  const [busy, setBusy] = useState(false);
  const [loadError, setLoadError] = useState('');

  const loadHistory = async () => {
    try {
      setHistory(await api.aptitude.getHistory());
    } catch (e) {
      setLoadError(e.message);
    }
  };

  useEffect(() => {
    loadHistory();
  }, []);

  const start = async () => {
    setBusy(true);
    setLoadError('');
    try {
      const qs = await api.aptitude.getQuestions(category, 10);
      if (!qs.length) {
        setLoadError(
          'No published questions are available in this category yet. Ask the placement administrator to add questions.'
        );
        return;
      }
      setQuestions(qs);
      setAnswers({});
      setIndex(0);
      setSeconds(600);
      setResult(null);
      setState('active');
    } catch (e) {
      setLoadError(e.message || 'Unable to load questions.');
    } finally {
      setBusy(false);
    }
  };

  const submit = useCallback(async () => {
    if (state !== 'active' || busy) return;
    setBusy(true);
    try {
      const response = await api.aptitude.submit({
        answers,
        questionIds: questions.map((q) => q._id),
        category,
        durationSeconds: 600 - seconds,
        title: `${category === 'All' ? 'Aptitude' : category} Practice`,
      });
      setResult(response.attempt);
      setState('completed');
      await loadHistory();
      showToast('Your aptitude result has been saved.', 'success');
    } catch (e) {
      showToast(e.message || 'Unable to submit your test.', 'error');
    } finally {
      setBusy(false);
    }
  }, [state, busy, answers, questions, category, seconds, showToast]);

  useEffect(() => {
    if (state !== 'active') return;
    if (seconds <= 0) {
      submit();
      return;
    }
    const timer = setTimeout(() => setSeconds((v) => v - 1), 1000);
    return () => clearTimeout(timer);
  }, [state, seconds, submit]);

  const formatTime = (n) => `${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}`;
  const current = questions[index];

  const correctCount = result ? Number(result.correctCount ?? result.score ?? 0) : 0;
  const totalMarks = result ? Number(result.totalMarks ?? questions.length ?? 0) : 0;
  const wrongCount = result
    ? Number(
        result.wrongCount ??
          (result.review || []).filter((q) => q.selectedAnswer !== null && !q.isCorrect).length
      )
    : 0;
  const unansweredCount = result
    ? Number(
        result.unansweredCount ??
          (result.review || []).filter((q) => q.selectedAnswer === null).length
      )
    : 0;

  return (
    <div className="space-y-5">
      <header className="border-b border-[#DCE3F5] pb-4">
        <span className="text-xs font-bold uppercase tracking-wider text-[#3154B8]">Aptitude Practice</span>
        <h2 className="mt-1 text-2xl font-bold text-[#20245B]">Timed Aptitude &amp; Reasoning Assessment</h2>
        <p className="text-sm text-slate-500">
          Random questions are loaded from the question bank. Your score and marks are calculated and saved on submission.
        </p>
      </header>

      {state === 'intro' && (
        <section className="space-y-5 rounded-2xl border border-[#DCE3F5] bg-white p-6">
          <div>
            <h3 className="text-lg font-bold text-[#20245B]">Choose a practice category</h3>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="mt-3 w-full max-w-md rounded-lg border border-[#DCE3F5] p-3 text-sm"
            >
              {CATEGORIES.map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div className="rounded-xl bg-[#F5F6FF] p-4">
              <p className="text-xs text-slate-500">Questions</p>
              <p className="mt-1 text-xl font-bold text-[#20245B]">Up to 10</p>
            </div>
            <div className="rounded-xl bg-[#F5F6FF] p-4">
              <p className="text-xs text-slate-500">Time limit</p>
              <p className="mt-1 text-xl font-bold text-[#20245B]">10 minutes</p>
            </div>
            <div className="rounded-xl bg-[#F5F6FF] p-4">
              <p className="text-xs text-slate-500">Scoring</p>
              <p className="mt-1 text-xl font-bold text-[#20245B]">1 mark / question</p>
            </div>
          </div>

          {loadError && <p className="text-sm text-rose-600">{loadError}</p>}

          <button
            disabled={busy}
            onClick={start}
            className="flex items-center gap-2 rounded-lg bg-[#20245B] px-5 py-3 text-sm font-semibold text-white disabled:opacity-50 cursor-pointer"
          >
            {busy ? <LoaderCircle className="animate-spin" size={16} /> : null}
            Start Practice
          </button>

          <div className="border-t pt-4">
            <h4 className="font-bold text-[#20245B]">Previous attempts</h4>
            {history.length ? (
              history.map((h) => (
                <div key={h._id || h.id} className="flex justify-between border-b py-2 text-xs">
                  <span>
                    {h.title} · {new Date(h.completedAt).toLocaleDateString()}
                  </span>
                  <b>
                    Marks: {h.score} / {h.totalMarks} ({h.percentage}%)
                  </b>
                </div>
              ))
            ) : (
              <p className="mt-2 text-sm text-slate-500">No attempts saved yet.</p>
            )}
          </div>
        </section>
      )}

      {state === 'active' && current && (
        <section className="space-y-5 rounded-2xl border border-[#DCE3F5] bg-white p-6">
          <div className="flex items-center justify-between border-b pb-4">
            <div>
              <span className="rounded bg-[#EEF0FF] px-2 py-1 text-xs font-bold text-[#3154B8]">
                Question {index + 1} of {questions.length}
              </span>
              <p className="mt-2 text-xs text-slate-500">
                {current.category} · {current.difficulty || 'Practice'}
              </p>
            </div>
            <div
              className={`flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-bold ${
                seconds < 120 ? 'bg-rose-100 text-rose-700' : 'bg-[#20245B] text-white'
              }`}
            >
              <Clock size={16} />
              {formatTime(seconds)}
            </div>
          </div>

          <h3 className="text-lg font-bold leading-7 text-[#20245B]">{current.question}</h3>

          <div className="space-y-2">
            {current.options.map((option, i) => (
              <button
                key={i}
                onClick={() => setAnswers((prev) => ({ ...prev, [current._id]: i }))}
                className={`w-full rounded-xl border p-4 text-left text-sm cursor-pointer ${
                  answers[current._id] === i
                    ? 'border-[#3154B8] bg-[#EEF0FF] text-[#20245B] font-semibold'
                    : 'border-[#DCE3F5] hover:bg-[#F5F6FF]'
                }`}
              >
                {String.fromCharCode(65 + i)}. {option}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-4">
            <button
              disabled={index === 0}
              onClick={() => setIndex((i) => i - 1)}
              className="rounded-lg border px-4 py-2 text-sm disabled:opacity-40"
            >
              Previous
            </button>
            <div className="flex gap-2">
              {index < questions.length - 1 ? (
                <button
                  onClick={() => setIndex((i) => i + 1)}
                  className="rounded-lg bg-[#20245B] px-4 py-2 text-sm font-semibold text-white"
                >
                  Next
                </button>
              ) : (
                <button
                  disabled={busy}
                  onClick={submit}
                  className="rounded-lg bg-[#3154B8] px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
                >
                  {busy ? 'Submitting…' : 'Submit Test'}
                </button>
              )}
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            {questions.map((q, i) => (
              <button
                key={q._id}
                onClick={() => setIndex(i)}
                className={`h-8 w-8 rounded-lg text-xs font-bold ${
                  index === i
                    ? 'bg-[#20245B] text-white'
                    : answers[q._id] !== undefined
                      ? 'bg-emerald-100 text-emerald-800'
                      : 'bg-[#F5F6FF] text-slate-500'
                }`}
              >
                {i + 1}
              </button>
            ))}
          </div>
        </section>
      )}

      {state === 'completed' && result && (
        <section className="space-y-6 rounded-2xl border border-[#DCE3F5] bg-white p-6">
          <div className="rounded-2xl bg-[#20245B] p-6 text-white text-center space-y-2">
            <Award className="mx-auto text-amber-300" size={42} />
            <h3 className="text-2xl font-extrabold">Assessment Completed</h3>
            <p className="text-xs text-indigo-200">
              Your marks and question review have been saved in your assessment history.
            </p>
            <div className="mt-4 inline-flex flex-wrap items-center justify-center gap-6 rounded-2xl bg-white/10 px-6 py-4">
              <div>
                <p className="text-[11px] uppercase tracking-wider text-indigo-200">Marks Obtained</p>
                <p className="text-3xl font-extrabold text-white">{result.score}</p>
              </div>
              <div className="h-10 w-px bg-white/20 hidden sm:block" />
              <div>
                <p className="text-[11px] uppercase tracking-wider text-indigo-200">Total Marks</p>
                <p className="text-3xl font-extrabold text-white">{totalMarks}</p>
              </div>
              <div className="h-10 w-px bg-white/20 hidden sm:block" />
              <div>
                <p className="text-[11px] uppercase tracking-wider text-indigo-200">Percentage Score</p>
                <p className="text-3xl font-extrabold text-emerald-300">{result.percentage}%</p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="rounded-xl border border-[#DCE3F5] bg-[#F5F6FF] p-4">
              <p className="text-xs text-[#66739A]">Your Score</p>
              <p className="mt-1 text-xl font-extrabold text-[#20245B]">
                {result.score} / {totalMarks}
              </p>
            </div>
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4">
              <p className="flex items-center gap-1.5 text-xs text-emerald-700 font-semibold">
                <CheckCircle2 size={14} /> Correct Answers
              </p>
              <p className="mt-1 text-xl font-extrabold text-emerald-800">{correctCount}</p>
            </div>
            <div className="rounded-xl border border-rose-200 bg-rose-50 p-4">
              <p className="flex items-center gap-1.5 text-xs text-rose-700 font-semibold">
                <XCircle size={14} /> Wrong Answers
              </p>
              <p className="mt-1 text-xl font-extrabold text-rose-800">{wrongCount}</p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
              <p className="flex items-center gap-1.5 text-xs text-slate-600 font-semibold">
                <MinusCircle size={14} /> Unanswered
              </p>
              <p className="mt-1 text-xl font-extrabold text-slate-800">{unansweredCount}</p>
            </div>
          </div>

          <div className="space-y-3">
            <h4 className="font-bold text-sm text-[#20245B]">Question-by-Question Review</h4>
            {(result.review || []).map((q, i) => (
              <article
                key={q.questionId || i}
                className={`rounded-xl border p-4 ${
                  q.isCorrect
                    ? 'border-emerald-200 bg-emerald-50/50'
                    : 'border-rose-200 bg-rose-50/50'
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <p className="text-sm font-bold text-[#20245B]">
                    Q{i + 1}. {q.question}
                  </p>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                      q.isCorrect
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-rose-100 text-rose-800'
                    }`}
                  >
                    {q.isCorrect ? '+1 Mark' : '0 Marks'}
                  </span>
                </div>
                <p className="mt-2 text-xs text-slate-700">
                  <b>Your answer:</b>{' '}
                  {q.selectedAnswer === null || q.selectedAnswer === undefined
                    ? 'Not answered'
                    : q.options[q.selectedAnswer]}
                </p>
                <p className="mt-0.5 text-xs font-semibold text-emerald-700">
                  <b>Correct answer:</b> {q.options[q.correctAnswer]}
                </p>
                {q.explanation && (
                  <p className="mt-2 text-xs leading-5 text-slate-600">{q.explanation}</p>
                )}
              </article>
            ))}
          </div>

          <button
            onClick={() => setState('intro')}
            className="flex items-center gap-2 rounded-lg bg-[#20245B] px-5 py-3 text-sm font-semibold text-white cursor-pointer"
          >
            <RotateCcw size={15} />
            Back to Practice
          </button>
        </section>
      )}
    </div>
  );
};
