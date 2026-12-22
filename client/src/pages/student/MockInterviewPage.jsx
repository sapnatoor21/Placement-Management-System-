import React, { useEffect, useMemo, useState } from 'react';
import {
  Sparkles,
  MessageSquare,
  ChevronRight,
  ChevronDown,
  LoaderCircle,
  Mic,
  MicOff,
  AlertTriangle,
  CheckCircle2,
  BookOpenCheck,
  History,
  FileText,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { api } from '../../services/api';

const QUESTIONS = [
  {
    id: 1,
    type: 'technical',
    company: 'TCS',
    role: 'Assistant System Engineer',
    question:
      'Explain the difference between SQL and NoSQL databases. When would you choose MongoDB over MySQL?',
    tips: 'Compare relational structure, schema flexibility, transactions, indexing and scaling.',
  },
  {
    id: 2,
    type: 'hr',
    company: 'Deloitte',
    role: 'Associate Analyst',
    question:
      'Tell me about a challenging situation in a team project where team members had conflicting opinions. How did you resolve it?',
    tips: 'Use Situation, Task, Action and Result. Focus on your own contribution.',
  },
  {
    id: 3,
    type: 'technical',
    company: 'Infosys',
    role: 'Specialist Programmer',
    question:
      'How does indexing work in a relational database? What are the tradeoffs of adding too many indexes?',
    tips: 'Discuss B-tree indexes, read performance, storage and write overhead.',
  },
  {
    id: 4,
    type: 'hr',
    company: 'Wipro',
    role: 'Project Engineer',
    question:
      'Why do you want to join our organization, and where do you see yourself in the next three to five years?',
    tips: 'Connect your genuine interests, current skills and realistic learning goals.',
  },
  {
    id: 5,
    type: 'behavioral',
    company: 'General',
    role: 'Behavioral Round',
    question:
      'Describe a time you had to learn a new skill quickly to complete a task. What did you do and what was the result?',
    tips: 'Use Situation, Task, Action and Result. Be clear about your own contribution.',
  },
  {
    id: 6,
    type: 'project',
    company: 'Project Review',
    role: 'Project-Based Interview',
    question:
      'Explain the architecture of one project you built, the problem it solves, your contribution and one challenge you faced.',
    tips: 'Explain the real project, technology choices, your work and verifiable outcomes.',
  },
  {
    id: 7,
    type: 'company',
    company: 'Company Research',
    role: 'Company-Specific Round',
    question:
      'What do you understand about this company and how does this role align with your current skills and learning goals?',
    tips: 'Research the employer and adapt your answer; do not invent company facts.',
  },
];

const FRAMEWORK_STEPS = [
  {
    key: 'situation',
    letter: 'S',
    title: 'Situation — Set the context',
    summary: 'Briefly describe the background, project, team size, or deadline so the interviewer understands the scenario.',
    checklist: [
      'Keep context concise (20% of your answer).',
      'Mention when and where it happened (college project, internship, hackathon).',
      'Highlight what was at stake or why the problem mattered.',
    ],
    example:
      'Example: "During my final-year BCA capstone project with a 4-member team, two teammates disagreed on whether to build the backend with REST APIs or GraphQL just two weeks before submission."',
  },
  {
    key: 'task',
    letter: 'T',
    title: 'Task — Explain your responsibility',
    summary: 'Clarify your exact role, goal, or ownership in that situation.',
    checklist: [
      'Use "I" statements instead of only "we".',
      'State the specific target or constraint (time, accuracy, performance).',
      'Show accountability for resolving the challenge.',
    ],
    example:
      'Example: "As the backend lead, my responsibility was to finalize an architecture everyone could implement cleanly and deliver the API endpoints on time."',
  },
  {
    key: 'action',
    letter: 'A',
    title: 'Action — Describe what you did',
    summary: 'Walk step-by-step through the concrete actions, technical decisions, or communication steps you took.',
    checklist: [
      'Focus 50% of your answer on specific actions you took.',
      'Explain why you chose one approach over alternatives.',
      'Mention tools, frameworks, or collaboration habits used.',
    ],
    example:
      'Example: "I scheduled a 20-minute review, compared setup complexity and team familiarity in a quick matrix, built a working Express + JWT prototype endpoint, and paired with teammates to document the routes."',
  },
  {
    key: 'result',
    letter: 'R',
    title: 'Result — Share the outcome',
    summary: 'End with measurable impact, what improved, and what you learned.',
    checklist: [
      'Quantify results whenever possible (e.g., reduced latency by 40%, finished 2 days early).',
      'Mention positive feedback, grade, or team takeaway.',
      'Connect the lesson to how you work in a company team.',
    ],
    example:
      'Example: "We completed all APIs 3 days ahead of the deadline, scored an A+ in evaluation, and avoided integration bugs during final testing."',
  },
];

export const MockInterviewPage = () => {
  const { showToast } = useAuth();
  const [category, setCategory] = useState('all');
  const [index, setIndex] = useState(0);
  const [answer, setAnswer] = useState('');
  const [evaluation, setEvaluation] = useState(null);
  const [evaluatedQuestion, setEvaluatedQuestion] = useState('');
  const [evalError, setEvalError] = useState('');
  const [busy, setBusy] = useState(false);
  const [listening, setListening] = useState(false);
  const [history, setHistory] = useState([]);
  const [resumeQuestions, setResumeQuestions] = useState([]);
  const [resumeMeta, setResumeMeta] = useState(null);
  const [loadingResumeQs, setLoadingResumeQs] = useState(false);
  const [openFramework, setOpenFramework] = useState({
    situation: true,
    task: false,
    action: false,
    result: false,
  });

  useEffect(() => {
    api.advanced
      .getMockInterviewHistory()
      .then(setHistory)
      .catch(() => setHistory([]));

    try {
      const raw = sessionStorage.getItem('kmv_resume_interview_questions');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed?.questions) && parsed.questions.length > 0) {
          setResumeQuestions(parsed.questions);
          setResumeMeta({
            targetRole: parsed.targetRole || 'Your Resume',
            resumeTitle: parsed.resumeTitle || 'Saved Resume',
            count: parsed.questions.length,
          });
          setCategory('resume');
          setIndex(0);
        }
      }
    } catch {
      // Ignore malformed sessionStorage payload
    }
  }, []);

  const loadQuestionsFromLatestResume = async () => {
    setLoadingResumeQs(true);
    try {
      const saved = await api.resumeStudio.list();
      if (!saved.length) {
        return showToast('Save a resume in AI CareerCraft first to generate personalized questions.', 'error');
      }
      const full = await api.resumeStudio.get(saved[0]._id || saved[0].id);
      const doc = full?.resume;
      if (!doc?.data) {
        return showToast('No resume content found in your latest saved resume.', 'error');
      }
      const role = doc.targetRole || doc.data?.personalInfo?.professionalTitle || 'Campus Placement Role';
      const res = await api.resumeStudio.generateInterviewQuestions({
        resumeData: doc.data,
        targetRole: role,
      });
      const qs = res.questions || [];
      if (!qs.length) {
        return showToast('No questions were generated from the resume.', 'error');
      }
      setResumeQuestions(qs);
      setResumeMeta({ targetRole: role, resumeTitle: doc.title, count: qs.length });
      sessionStorage.setItem(
        'kmv_resume_interview_questions',
        JSON.stringify({ questions: qs, targetRole: role, resumeTitle: doc.title, generatedAt: new Date().toISOString() })
      );
      setCategory('resume');
      setIndex(0);
      setAnswer('');
      setEvaluation(null);
      setEvalError('');
      showToast(`Loaded ${qs.length} personalized questions from "${doc.title}".`, 'success');
    } catch (err) {
      showToast(err.message || 'Unable to generate questions from your resume.', 'error');
    } finally {
      setLoadingResumeQs(false);
    }
  };

  const questions = useMemo(() => {
    if (category === 'resume') {
      return resumeQuestions.length > 0 ? resumeQuestions : QUESTIONS;
    }
    const pool = [...resumeQuestions, ...QUESTIONS];
    const filtered = pool.filter((q) => category === 'all' || q.type === category);
    return filtered.length > 0 ? filtered : QUESTIONS;
  }, [category, resumeQuestions]);
  const question = questions[index % questions.length];

  const evaluate = async () => {
    if (answer.trim().length < 30) {
      return showToast('Please write at least 30 characters before evaluation.', 'error');
    }
    setBusy(true);
    setEvaluation(null);
    setEvalError('');
    try {
      const result = await api.advanced.evaluateMockInterview({
        question: question.question,
        answer,
        category: question.type,
        interviewType: question.type,
        company: question.company,
        role: question.role,
      });
      setEvaluation(result.evaluation);
      setEvaluatedQuestion(question.question);
      setHistory(await api.advanced.getMockInterviewHistory().catch(() => []));
      showToast('Your answer was evaluated by AI and saved.', 'success');
    } catch (error) {
      const msg = error.message || 'AI evaluation is unavailable.';
      setEvalError(msg);
      showToast(msg, 'error');
    } finally {
      setBusy(false);
    }
  };

  const startVoice = () => {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      return showToast('Speech recognition is not supported in this browser. You can type your answer instead.', 'error');
    }
    const recognition = new SpeechRecognition();
    recognition.lang = 'en-IN';
    recognition.interimResults = false;
    recognition.onstart = () => setListening(true);
    recognition.onend = () => setListening(false);
    recognition.onerror = () => {
      setListening(false);
      showToast('Microphone recognition failed. Check browser microphone permission.', 'error');
    };
    recognition.onresult = (event) =>
      setAnswer((old) => `${old}${old ? ' ' : ''}${event.results[0][0].transcript}`);
    recognition.start();
  };

  const next = () => {
    setIndex((v) => (v + 1) % questions.length);
    setAnswer('');
    setEvaluation(null);
    setEvaluatedQuestion('');
    setEvalError('');
  };

  const toggleFrameworkStep = (key) => {
    setOpenFramework((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const allFrameworkOpen = FRAMEWORK_STEPS.every((s) => openFramework[s.key]);
  const toggleAllFramework = () => {
    const nextState = !allFrameworkOpen;
    setOpenFramework({
      situation: nextState,
      task: nextState,
      action: nextState,
      result: nextState,
    });
  };

  const loadHistoryItem = (item) => {
    if (!item?.evaluation) return;
    setEvaluation(item.evaluation);
    setEvaluatedQuestion(item.question || '');
    setEvalError('');
    if (item.answer) setAnswer(item.answer);
  };

  const accuracyPct = evaluation
    ? Number(evaluation.accuracyPercentage ?? evaluation.score ?? 0)
    : 0;
  const mistakesList = evaluation
    ? (Array.isArray(evaluation.mistakes) && evaluation.mistakes.length > 0
        ? evaluation.mistakes
        : evaluation.improvements || [])
    : [];

  return (
    <div className="space-y-6">
      <header className="border-b border-[#DCE3F5] pb-4">
        <span className="text-xs font-bold uppercase tracking-wider text-[#3154B8]">
          Simulated Mock Interviews
        </span>
        <h2 className="mt-1 text-2xl font-bold text-[#20245B]">
          Technical &amp; HR Mock Interview Simulator
        </h2>
        <p className="text-sm text-slate-500">
          Submit your answer to get an AI accuracy percentage, specific mistakes to fix, and the model correct answer for each question.
        </p>
      </header>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {[
            ['all', 'All Categories'],
            ...(resumeQuestions.length > 0 ? [['resume', `Resume-Based (${resumeQuestions.length})`]] : []),
            ['technical', 'Technical'],
            ['hr', 'HR'],
            ['behavioral', 'Behavioral (STAR)'],
            ['project', 'Project-Based'],
            ['company', 'Company-Specific'],
          ].map(([value, label]) => (
            <button
              key={value}
              onClick={() => {
                setCategory(value);
                setIndex(0);
                setEvaluation(null);
                setEvaluatedQuestion('');
                setEvalError('');
                setAnswer('');
              }}
              className={`rounded-lg px-3 py-2 text-xs font-semibold cursor-pointer ${
                category === value
                  ? 'bg-[#20245B] text-white'
                  : 'border border-[#DCE3F5] bg-white text-[#20245B]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <button
          type="button"
          disabled={loadingResumeQs}
          onClick={loadQuestionsFromLatestResume}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#3154B8]/40 bg-[#EEF0FF] px-3 py-2 text-xs font-bold text-[#3154B8] hover:bg-[#e1e6ff] disabled:opacity-50"
        >
          {loadingResumeQs ? <LoaderCircle size={13} className="animate-spin" /> : <FileText size={13} />}
          {loadingResumeQs ? 'Generating from Resume…' : 'Generate Questions from My Resume'}
        </button>
      </div>

      {resumeMeta && (
        <div className="rounded-xl border border-[#3154B8]/30 bg-[#F5F7FF] px-4 py-3 text-xs text-[#20245B]">
          <b>AI CareerCraft Interview Mode:</b> Practicing {resumeMeta.count} personalized questions generated from{' '}
          <b>{resumeMeta.resumeTitle}</b> (Target Role: <b>{resumeMeta.targetRole}</b>).
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-12">
        <div className="space-y-5 lg:col-span-7">
          <section className="space-y-4 rounded-2xl border border-[#DCE3F5] bg-white p-5">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <div>
                <span className="rounded bg-[#20245B] px-2 py-1 text-xs font-bold text-white">
                  {question.company}
                </span>
                <span className="ml-2 text-xs text-slate-500">{question.role}</span>
              </div>
              <span className="text-xs font-bold uppercase text-[#3154B8]">
                Question {(index % questions.length) + 1} of {questions.length} · {question.type}
              </span>
            </div>

            <div className="rounded-xl border border-[#DCE3F5] bg-[#F5F6FF] p-4">
              <div className="mb-2 flex items-center gap-2 text-xs font-bold uppercase text-[#3154B8]">
                <MessageSquare size={15} /> Interviewer Prompt
              </div>
              <h3 className="font-semibold leading-relaxed text-[#20245B]">“{question.question}”</h3>
              <p className="mt-3 text-xs leading-5 text-slate-600">
                <b>Interviewer tip:</b> {question.tips}
              </p>
            </div>

            <label className="block text-sm font-semibold text-[#20245B]">
              Your proposed answer
              <textarea
                rows={8}
                value={answer}
                onChange={(e) => setAnswer(e.target.value)}
                placeholder="Write your answer here. Use clear examples and explain your own contribution."
                className="mt-2 w-full rounded-xl border border-[#DCE3F5] bg-white p-3 text-sm outline-none focus:border-[#3154B8]"
              />
            </label>

            <button
              type="button"
              onClick={startVoice}
              className="flex items-center gap-2 rounded-lg border border-[#DCE3F5] px-3 py-2 text-xs font-semibold text-[#20245B] cursor-pointer"
            >
              {listening ? <MicOff size={14} /> : <Mic size={14} />}{' '}
              {listening ? 'Listening…' : 'Answer with microphone'}
            </button>

            <div className="flex flex-wrap justify-between gap-3">
              <button
                type="button"
                onClick={next}
                className="rounded-lg border border-[#DCE3F5] px-4 py-2 text-sm font-semibold text-[#20245B] cursor-pointer"
              >
                Skip / Next Question
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={evaluate}
                className="flex items-center gap-2 rounded-lg bg-[#20245B] px-5 py-2 text-sm font-semibold text-white disabled:opacity-60 cursor-pointer"
              >
                {busy ? <LoaderCircle className="animate-spin" size={16} /> : <Sparkles size={16} />}{' '}
                {busy ? 'Evaluating with AI…' : 'Evaluate My Answer'}
              </button>
            </div>
          </section>

          {history.length > 0 && (
            <section className="rounded-2xl border border-[#DCE3F5] bg-white p-5 space-y-3">
              <div className="flex items-center justify-between border-b border-[#DCE3F5] pb-3">
                <h3 className="flex items-center gap-2 text-sm font-bold text-[#20245B]">
                  <History size={16} className="text-[#3154B8]" />
                  Evaluated Question History ({history.length})
                </h3>
                <span className="text-[11px] text-[#66739A]">Click any item to view its AI feedback</span>
              </div>
              <div className="divide-y divide-[#DCE3F5] max-h-72 overflow-y-auto">
                {history.map((item, i) => {
                  const pct = Number(
                    item.evaluation?.accuracyPercentage ?? item.evaluation?.score ?? 0
                  );
                  return (
                    <button
                      key={item._id || item.id || i}
                      type="button"
                      onClick={() => loadHistoryItem(item)}
                      className="w-full py-3 px-2 text-left hover:bg-[#F5F6FF] rounded-lg transition-colors flex items-start justify-between gap-3 cursor-pointer"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-[#20245B] line-clamp-2">{item.question}</p>
                        <p className="mt-1 text-[11px] text-[#66739A]">
                          {item.company || item.category || 'Interview'} ·{' '}
                          {item.createdAt ? new Date(item.createdAt).toLocaleDateString() : ''}
                        </p>
                      </div>
                      <span
                        className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-extrabold ${
                          pct >= 75
                            ? 'bg-emerald-50 text-emerald-700'
                            : pct >= 50
                              ? 'bg-amber-50 text-amber-800'
                              : 'bg-rose-50 text-rose-700'
                        }`}
                      >
                        {pct}% Correct
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>
          )}
        </div>

        <aside className="space-y-4 lg:col-span-5">
          <section className="rounded-2xl border border-[#DCE3F5] bg-white p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-[#DCE3F5] pb-3">
              <h3 className="font-bold text-[#20245B]">Structured AI Evaluation</h3>
              {evaluation?.rating && (
                <span className="rounded-full bg-[#EEF0FF] px-2.5 py-0.5 text-[11px] font-bold text-[#3154B8]">
                  {evaluation.rating}
                </span>
              )}
            </div>

            {evalError && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-xs text-rose-800 flex items-start gap-2">
                <AlertTriangle size={16} className="shrink-0 mt-0.5 text-rose-600" />
                <div>
                  <p className="font-bold">AI Evaluation Unavailable</p>
                  <p className="mt-0.5 leading-relaxed">{evalError}</p>
                </div>
              </div>
            )}

            {evaluation ? (
              <div className="space-y-4 text-sm">
                {evaluatedQuestion && (
                  <p className="text-xs text-[#66739A] bg-[#F5F6FF] rounded-lg px-3 py-2 border border-[#DCE3F5]">
                    <b>Question:</b> {evaluatedQuestion}
                  </p>
                )}

                <div className="rounded-xl border border-[#DCE3F5] bg-[#F5F6FF] p-4 space-y-2">
                  <div className="flex items-baseline justify-between">
                    <span className="text-xs font-bold uppercase tracking-wider text-[#3154B8]">
                      Answer Accuracy
                    </span>
                    <span className="text-3xl font-extrabold text-[#20245B]">{accuracyPct}%</span>
                  </div>
                  <div className="h-2.5 w-full rounded-full bg-white overflow-hidden border border-[#DCE3F5]">
                    <div
                      className={`h-full rounded-full transition-all ${
                        accuracyPct >= 75
                          ? 'bg-emerald-500'
                          : accuracyPct >= 50
                            ? 'bg-amber-500'
                            : 'bg-rose-500'
                      }`}
                      style={{ width: `${Math.min(100, Math.max(0, accuracyPct))}%` }}
                    />
                  </div>
                  <p className="text-xs text-[#66739A]">
                    {accuracyPct}% of your response matches interviewer expectations ({accuracyPct}/100 marks).
                  </p>
                </div>

                {evaluation.summary && (
                  <p className="text-xs leading-relaxed text-slate-700">{evaluation.summary}</p>
                )}

                {mistakesList.length > 0 && (
                  <div className="rounded-xl border border-rose-200 bg-rose-50/70 p-3.5 space-y-1.5">
                    <h4 className="flex items-center gap-1.5 text-xs font-bold text-rose-900">
                      <AlertTriangle size={14} className="text-rose-600" />
                      Where Mistakes Were Made / What to Fix
                    </h4>
                    <ul className="list-disc space-y-1 pl-5 text-xs text-rose-900/90">
                      {mistakesList.map((item, i) => (
                        <li key={i}>{item}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {Array.isArray(evaluation.missingPoints) && evaluation.missingPoints.length > 0 && (
                  <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3.5 space-y-1.5">
                    <h4 className="text-xs font-bold text-amber-900">Missing Key Points</h4>
                    <ul className="list-disc space-y-1 pl-5 text-xs text-amber-900/90">
                      {evaluation.missingPoints.map((item, i) => (
                        <li key={i}>{item}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {Array.isArray(evaluation.strengths) && evaluation.strengths.length > 0 && (
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-3.5 space-y-1.5">
                    <h4 className="flex items-center gap-1.5 text-xs font-bold text-emerald-900">
                      <CheckCircle2 size={14} className="text-emerald-600" />
                      What You Got Right
                    </h4>
                    <ul className="list-disc space-y-1 pl-5 text-xs text-emerald-900/90">
                      {evaluation.strengths.map((item, i) => (
                        <li key={i}>{item}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {Array.isArray(evaluation.improvements) &&
                  evaluation.improvements.length > 0 &&
                  Array.isArray(evaluation.mistakes) &&
                  evaluation.mistakes.length > 0 && (
                    <div>
                      <h4 className="text-xs font-bold text-[#20245B]">How to Improve</h4>
                      <ul className="mt-1 list-disc space-y-1 pl-5 text-xs text-slate-600">
                        {evaluation.improvements.map((item, i) => (
                          <li key={i}>{item}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                {evaluation.starBreakdown && (
                  <div>
                    <h4 className="text-xs font-bold text-[#20245B] mb-2">STAR Structure Score</h4>
                    <div className="grid grid-cols-2 gap-2">
                      {Object.entries(evaluation.starBreakdown).map(([part, value]) => (
                        <div key={part} className="rounded-lg bg-[#F5F6FF] p-2 border border-[#DCE3F5]">
                          <p className="text-[10px] font-bold uppercase text-[#3154B8]">{part}</p>
                          <p className="text-sm font-bold text-[#20245B]">
                            {value === null ? 'N/A' : `${value}/20`}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {evaluation.feedback && (
                  <p className="text-xs leading-relaxed text-slate-600">
                    <b className="text-[#20245B]">Interviewer Feedback:</b> {evaluation.feedback}
                  </p>
                )}

                {evaluation.idealAnswer && (
                  <div className="rounded-xl border border-[#3154B8]/25 bg-[#F5F6FF] p-4 space-y-1.5">
                    <h4 className="flex items-center gap-1.5 text-xs font-bold text-[#20245B]">
                      <BookOpenCheck size={15} className="text-[#3154B8]" />
                      AI Correct Answer (Model Response)
                    </h4>
                    <p className="whitespace-pre-wrap text-xs leading-relaxed text-[#252B63]">
                      {evaluation.idealAnswer}
                    </p>
                  </div>
                )}
              </div>
            ) : (
              !evalError && (
                <p className="text-xs leading-6 text-slate-500">
                  Write your answer and click <b>Evaluate My Answer</b> to receive an AI correctness percentage, exact mistakes made, missing points, and the correct model answer for this question.
                </p>
              )
            )}
          </section>

          <section className="rounded-2xl border border-[#DCE3F5] bg-white p-5">
            <div className="flex items-center justify-between gap-2 border-b border-[#DCE3F5] pb-3">
              <div>
                <h3 className="font-bold text-[#20245B]">Interview Framework (STAR)</h3>
                <p className="text-[11px] text-[#66739A]">Click any arrow to expand detailed guidance</p>
              </div>
              <button
                type="button"
                onClick={toggleAllFramework}
                className="rounded-lg border border-[#DCE3F5] px-2.5 py-1 text-[11px] font-semibold text-[#3154B8] hover:bg-[#F5F6FF] cursor-pointer"
              >
                {allFrameworkOpen ? 'Collapse All' : 'Expand All'}
              </button>
            </div>

            <ol className="mt-3 space-y-2.5">
              {FRAMEWORK_STEPS.map((step) => {
                const isOpen = !!openFramework[step.key];
                return (
                  <li
                    key={step.key}
                    className="rounded-xl border border-[#DCE3F5] bg-[#FBFCFF] overflow-hidden"
                  >
                    <button
                      type="button"
                      onClick={() => toggleFrameworkStep(step.key)}
                      aria-expanded={isOpen}
                      className="flex w-full items-center justify-between gap-2 px-3.5 py-3 text-left hover:bg-[#F5F6FF] transition-colors cursor-pointer"
                    >
                      <span className="flex items-center gap-2.5 text-xs font-bold text-[#20245B]">
                        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-[#3154B8] text-[11px] font-extrabold text-white">
                          {step.letter}
                        </span>
                        {step.title}
                      </span>
                      {isOpen ? (
                        <ChevronDown size={16} className="shrink-0 text-[#3154B8]" />
                      ) : (
                        <ChevronRight size={16} className="shrink-0 text-[#3154B8]" />
                      )}
                    </button>

                    {isOpen && (
                      <div className="border-t border-[#DCE3F5] bg-white px-3.5 py-3 space-y-2 text-xs text-slate-600">
                        <p className="leading-relaxed text-[#252B63] font-medium">{step.summary}</p>
                        <ul className="list-disc pl-4 space-y-1 text-[11px] text-slate-600">
                          {step.checklist.map((tip, i) => (
                            <li key={i}>{tip}</li>
                          ))}
                        </ul>
                        <p className="rounded-lg bg-[#F5F6FF] p-2.5 text-[11px] leading-relaxed text-[#20245B] border border-[#DCE3F5]">
                          {step.example}
                        </p>
                      </div>
                    )}
                  </li>
                );
              })}
            </ol>
          </section>
        </aside>
      </div>
    </div>
  );
};
