import React, { useEffect, useRef, useState } from 'react';
import Editor from '@monaco-editor/react';
import {
  Play,
  Send,
  RotateCcw,
  Download,
  Save,
  Maximize2,
  Minimize2,
  Sun,
  Moon,
  AlertTriangle,
  CheckCircle2,
  LoaderCircle,
  Columns,
  Rows,
  XCircle,
  Code2,
  BookOpen,
  Wrench,
  Wand2,
  Copy,
  Check,
  Trash2,
} from 'lucide-react';
import { api } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { AiCodeAnalyserPanel } from './AiCodeAnalyserPanel';
import {
  CORE_CODING_LANGUAGES as LANGUAGES,
  PROBLEM_FALLBACK_CODE,
  formatExecTime,
  formatExecMemory,
} from './codingLanguages';

export const CodeEditorWorkspace = ({
  problem,
  assessmentId = null,
  judge0Configured = false,
  executionProviderLabel = 'OnlineCompiler.io Sandbox',
  aiConfigured = true,
  geminiStatus = '',
  onSubmitted,
  showAiAnalyser = true,
}) => {
  const { showToast } = useAuth();
  const containerRef = useRef(null);
  const editorRef = useRef(null);
  const [language, setLanguage] = useState('python');
  const [code, setCode] = useState('');
  const [savedSnapshot, setSavedSnapshot] = useState('');
  const [stdin, setStdin] = useState('');
  const [useSamples, setUseSamples] = useState(true);
  const [theme, setTheme] = useState('vs-dark');
  const [fontSize, setFontSize] = useState(13);
  const [layout, setLayout] = useState('split');
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [busyMode, setBusyMode] = useState('');
  const [runResult, setRunResult] = useState(null);
  const [lastErrorMeta, setLastErrorMeta] = useState({ stderr: '', compileOutput: '' });
  const [pendingLangSwitch, setPendingLangSwitch] = useState(null);
  const [aiTrigger, setAiTrigger] = useState(null);
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedOut, setCopiedOut] = useState(false);
  const aiPanelRef = useRef(null);

  const triggerAiAction = (action, explainLanguage = 'en') => {
    setAiTrigger({ id: Date.now(), action, explainLanguage });
    setTimeout(() => {
      aiPanelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 60);
  };

  const storageKey = `kmv_code_${assessmentId || 'practice'}_${problem?._id || problem?.slug}_${language}`;

  useEffect(() => {
    if (!problem) return;
    const saved = localStorage.getItem(storageKey);
    const starter =
      problem.starterCode?.[language] ||
      PROBLEM_FALLBACK_CODE[language] ||
      `// Write your ${language} solution here\n`;
    const initial = saved !== null ? saved : starter;
    setCode(initial);
    setSavedSnapshot(initial);
    setRunResult(null);
    setLastErrorMeta({ stderr: '', compileOutput: '' });
  }, [problem?._id, language, storageKey]);

  const applyLanguageSwitch = (nextLang) => {
    setLanguage(nextLang);
    setPendingLangSwitch(null);
  };

  const handleLanguageChange = (nextLang) => {
    if (nextLang === language) return;
    if (code !== savedSnapshot) {
      setPendingLangSwitch(nextLang);
      return;
    }
    applyLanguageSwitch(nextLang);
  };

  const handleSaveDraft = () => {
    localStorage.setItem(storageKey, code);
    setSavedSnapshot(code);
    showToast('Code draft saved locally.', 'success');
  };

  const handleReset = () => {
    const starter = problem?.starterCode?.[language] || PROBLEM_FALLBACK_CODE[language] || '';
    setCode(starter);
    setSavedSnapshot(starter);
    localStorage.removeItem(storageKey);
    showToast('Reset to starter boilerplate.', 'success');
  };

  const handleClear = () => {
    setCode('');
    setRunResult(null);
    showToast('Editor cleared.', 'info');
  };

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 1500);
      showToast('Code copied to clipboard.', 'success');
    } catch {
      showToast('Unable to copy code.', 'error');
    }
  };

  const handleCopyOutput = async () => {
    const text =
      runResult?.type === 'submit'
        ? `${runResult.submission.verdict}\n${runResult.submission.compileOutput || ''}\n${runResult.submission.stderr || ''}`.trim()
        : [runResult?.result?.stdout, runResult?.result?.compileOutput, runResult?.result?.stderr, runResult?.message]
            .filter(Boolean)
            .join('\n')
            .trim();
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedOut(true);
      setTimeout(() => setCopiedOut(false), 1500);
      showToast('Output copied to clipboard.', 'success');
    } catch {
      showToast('Unable to copy output.', 'error');
    }
  };

  const handleDownload = () => {
    const langMeta = LANGUAGES.find((l) => l.id === language) || LANGUAGES[0];
    const blob = new Blob([code], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${problem?.slug || 'solution'}.${langMeta.ext}`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement && containerRef.current) {
        await containerRef.current.requestFullscreen();
        setIsFullscreen(true);
      } else if (document.fullscreenElement) {
        await document.exitFullscreen();
        setIsFullscreen(false);
      }
    } catch {
      setIsFullscreen((v) => !v);
    }
  };

  const handleFormat = () => {
    editorRef.current?.getAction('editor.action.formatDocument')?.run();
  };

  const handleRun = async () => {
    if (!code.trim()) return showToast('Write your solution code first.', 'error');
    setBusyMode('run');
    setRunResult(null);
    try {
      const langMeta = LANGUAGES.find((l) => l.id === language);
      const res = await api.coding.run({
        problemId: problem._id,
        language,
        languageId: langMeta.judge0Id,
        sourceCode: code,
        stdin,
        useSamples,
      });
      setRunResult({ type: 'run', ...res });
      const errOut = res.result?.stderr || (res.results || []).find((r) => r.stderr)?.stderr || '';
      const cmpOut = res.result?.compileOutput || (res.results || []).find((r) => r.compileOutput)?.compileOutput || '';
      setLastErrorMeta({ stderr: errOut, compileOutput: cmpOut });
      showToast(`Run completed: ${res.status}`, res.status === 'Accepted' ? 'success' : 'info');
    } catch (err) {
      setRunResult({ type: 'error', message: err.message });
      showToast(err.message || 'Code execution failed.', 'error');
    } finally {
      setBusyMode('');
    }
  };

  const handleSubmit = async () => {
    if (!code.trim()) return showToast('Write your solution code first.', 'error');
    setBusyMode('submit');
    setRunResult(null);
    try {
      const langMeta = LANGUAGES.find((l) => l.id === language);
      const res = await api.coding.submit({
        problemId: problem._id,
        language,
        languageId: langMeta.judge0Id,
        sourceCode: code,
        assessmentId,
      });
      const sub = res.submission;
      setRunResult({ type: 'submit', submission: sub });
      setLastErrorMeta({ stderr: sub.stderr || '', compileOutput: sub.compileOutput || '' });
      showToast(`Submission verdict: ${sub.verdict} (${sub.passedCount}/${sub.totalCount})`, sub.verdict === 'Accepted' ? 'success' : 'info');
      onSubmitted?.(sub);
    } catch (err) {
      setRunResult({ type: 'error', message: err.message });
      showToast(err.message || 'Submission failed.', 'error');
    } finally {
      setBusyMode('');
    }
  };

  if (!problem) return null;

  return (
    <div ref={containerRef} className={`space-y-4 ${isFullscreen ? 'bg-[#F4F5FC] p-4 overflow-y-auto h-screen' : ''}`}>
      {!judge0Configured && (
        <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
          <AlertTriangle size={15} className="mt-0.5 shrink-0" />
          <div>
            <p className="font-bold">Code Execution Unavailable</p>
            <p className="mt-0.5">
              No external execution provider is configured on this server. Set <code className="font-mono">ONLINECOMPILER_API_KEY</code> in Settings &gt; Secrets. This platform never executes untrusted code inside Node.js or fabricates outputs.
            </p>
          </div>
        </div>
      )}

      {pendingLangSwitch && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs text-amber-900">
          <span>You have unsaved changes in <strong>{language}</strong>. Save or discard before switching to <strong>{pendingLangSwitch}</strong>?</span>
          <div className="flex gap-2">
            <button type="button" onClick={() => { handleSaveDraft(); applyLanguageSwitch(pendingLangSwitch); }} className="rounded-lg bg-[#20245B] px-3 py-1 font-semibold text-white">Save &amp; Switch</button>
            <button type="button" onClick={() => applyLanguageSwitch(pendingLangSwitch)} className="rounded-lg border border-amber-400 bg-white px-3 py-1 font-semibold text-amber-900">Discard &amp; Switch</button>
            <button type="button" onClick={() => setPendingLangSwitch(null)} className="rounded-lg px-2 py-1 text-slate-600">Cancel</button>
          </div>
        </div>
      )}

      <div className={`grid gap-4 ${layout === 'split' ? 'lg:grid-cols-[0.44fr_0.56fr]' : 'grid-cols-1'}`}>
        {/* Problem Statement */}
        <section className="flex flex-col rounded-2xl border border-[#DCE3F5] bg-white p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EDF0F7] pb-3">
            <div>
              <h3 className="text-lg font-bold text-[#20245B]">{problem.title}</h3>
              <p className="mt-0.5 text-[11px] font-medium text-[#66739A]">
                {problem.difficulty} · {problem.topic} · {problem.marks || 100} marks · Time limit {problem.timeLimitSec || 2}s
              </p>
            </div>
            {problem.solved && (
              <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700">
                <CheckCircle2 size={14} /> Solved
              </span>
            )}
          </div>

          <p className="mt-4 whitespace-pre-wrap text-sm leading-relaxed text-slate-700">{problem.description}</p>

          {(problem.inputFormat || problem.outputFormat) && (
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              {problem.inputFormat && (
                <div className="rounded-xl bg-[#F8FAFF] p-3 text-xs">
                  <p className="font-bold text-[#20245B]">Input Format</p>
                  <p className="mt-1 whitespace-pre-wrap text-slate-600">{problem.inputFormat}</p>
                </div>
              )}
              {problem.outputFormat && (
                <div className="rounded-xl bg-[#F8FAFF] p-3 text-xs">
                  <p className="font-bold text-[#20245B]">Output Format</p>
                  <p className="mt-1 whitespace-pre-wrap text-slate-600">{problem.outputFormat}</p>
                </div>
              )}
            </div>
          )}

          {Array.isArray(problem.constraints) && problem.constraints.length > 0 && (
            <div className="mt-4">
              <p className="text-xs font-bold text-[#20245B]">Constraints</p>
              <ul className="mt-1.5 list-disc space-y-0.5 pl-4 font-mono text-[11px] text-slate-600">
                {problem.constraints.map((c, idx) => <li key={idx}>{c}</li>)}
              </ul>
            </div>
          )}

          <div className="mt-4 space-y-2.5">
            <p className="text-xs font-bold text-[#20245B]">
              Sample Test Cases ({problem.sampleTestCases?.length || 0} public · {problem.hiddenTestCount ?? 0} hidden evaluated on Submit)
            </p>
            {(problem.sampleTestCases || []).map((tc, idx) => (
              <div key={idx} className="rounded-xl border border-[#DCE3F5] bg-[#FBFCFF] p-3 text-xs">
                <p className="font-bold text-[#3154B8]">Sample #{idx + 1}</p>
                <div className="mt-1.5 grid gap-2 sm:grid-cols-2">
                  <div>
                    <span className="text-[10px] font-semibold uppercase text-slate-500">Input</span>
                    <pre className="mt-0.5 overflow-x-auto rounded bg-slate-100 p-2 font-mono text-[11px]">{tc.input}</pre>
                  </div>
                  <div>
                    <span className="text-[10px] font-semibold uppercase text-slate-500">Expected Output</span>
                    <pre className="mt-0.5 overflow-x-auto rounded bg-slate-100 p-2 font-mono text-[11px]">{tc.expectedOutput}</pre>
                  </div>
                </div>
                {tc.explanation && <p className="mt-1.5 text-[11px] text-slate-600">{tc.explanation}</p>}
              </div>
            ))}
          </div>
        </section>

        {/* Monaco Code Editor */}
        <section className="flex flex-col rounded-2xl border border-[#20245B]/20 bg-[#1B1F4B] p-4 text-white">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/15 pb-3">
            <div className="flex items-center gap-2 text-sm font-semibold">
              <Code2 size={16} className="text-sky-300" />
              <select
                value={language}
                onChange={(e) => handleLanguageChange(e.target.value)}
                className="rounded-lg border border-white/20 bg-white/10 px-2.5 py-1.5 text-xs font-semibold text-white outline-none"
              >
                {LANGUAGES.map((l) => (
                  <option key={l.id} value={l.id} className="text-slate-900">{l.label}</option>
                ))}
              </select>
              {code !== savedSnapshot && <span className="text-[10px] text-amber-300">Unsaved</span>}
              <span className="hidden text-[10px] font-normal text-indigo-200/80 sm:inline">{executionProviderLabel}</span>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <select
                value={fontSize}
                onChange={(e) => setFontSize(Number(e.target.value))}
                className="rounded-lg border border-white/15 bg-white/10 px-2 py-1 text-[11px] text-white"
                title="Font size"
              >
                {[12, 13, 14, 15, 16].map((sz) => <option key={sz} value={sz} className="text-slate-900">{sz}px</option>)}
              </select>
              <button type="button" onClick={handleFormat} className="rounded-lg border border-white/15 bg-white/10 px-2 py-1 text-[11px] hover:bg-white/20">Format</button>
              <button type="button" onClick={() => setTheme((t) => (t === 'vs-dark' ? 'light' : 'vs-dark'))} className="rounded-lg border border-white/15 bg-white/10 p-1.5 hover:bg-white/20" title="Toggle editor theme">
                {theme === 'vs-dark' ? <Sun size={13} /> : <Moon size={13} />}
              </button>
              <button type="button" onClick={() => setLayout((l) => (l === 'split' ? 'stack' : 'split'))} className="rounded-lg border border-white/15 bg-white/10 p-1.5 hover:bg-white/20" title="Toggle split/stack layout">
                {layout === 'split' ? <Rows size={13} /> : <Columns size={13} />}
              </button>
              <button type="button" onClick={toggleFullscreen} className="rounded-lg border border-white/15 bg-white/10 p-1.5 hover:bg-white/20" title="Full-screen">
                {isFullscreen ? <Minimize2 size={13} /> : <Maximize2 size={13} />}
              </button>
            </div>
          </div>

          <div className="mt-3 overflow-hidden rounded-lg border border-white/10">
            <Editor
              height={layout === 'split' ? '400px' : '460px'}
              language={(LANGUAGES.find((l) => l.id === language) || LANGUAGES[0]).monaco}
              value={code}
              onChange={(val) => setCode(val || '')}
              onMount={(editor) => { editorRef.current = editor; }}
              theme={theme}
              options={{
                minimap: { enabled: false },
                fontSize,
                wordWrap: 'on',
                automaticLayout: true,
                scrollBeyondLastLine: false,
                bracketPairColorization: { enabled: true },
                tabSize: 4,
              }}
            />
          </div>

          {/* Input Mode & Controls */}
          <div className="mt-3 rounded-xl bg-white/5 p-3 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-3">
                <label className="flex cursor-pointer items-center gap-1.5">
                  <input type="radio" checked={useSamples} onChange={() => setUseSamples(true)} />
                  Sample test cases
                </label>
                <label className="flex cursor-pointer items-center gap-1.5">
                  <input type="radio" checked={!useSamples} onChange={() => setUseSamples(false)} />
                  Custom stdin
                </label>
              </div>
              <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-300">
                <button type="button" onClick={handleCopyCode} className="inline-flex items-center gap-1 hover:text-white">
                  {copiedCode ? <Check size={12} className="text-emerald-300" /> : <Copy size={12} />} {copiedCode ? 'Copied' : 'Copy'}
                </button>
                <button type="button" onClick={handleSaveDraft} className="inline-flex items-center gap-1 hover:text-white"><Save size={12} /> Save</button>
                <button type="button" onClick={handleDownload} className="inline-flex items-center gap-1 hover:text-white"><Download size={12} /> Download</button>
                <button type="button" onClick={handleClear} className="inline-flex items-center gap-1 hover:text-white"><Trash2 size={12} /> Clear</button>
                <button type="button" onClick={handleReset} className="inline-flex items-center gap-1 hover:text-white"><RotateCcw size={12} /> Reset</button>
              </div>
            </div>
            {!useSamples && (
              <textarea
                rows={3}
                value={stdin}
                onChange={(e) => setStdin(e.target.value)}
                placeholder="Enter custom stdin input..."
                className="mt-2 w-full rounded-lg border border-white/15 bg-black/25 p-2 font-mono text-[11px] text-white outline-none"
              />
            )}
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            {showAiAnalyser ? (
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => triggerAiAction('explain', 'en')}
                  className="inline-flex items-center gap-1 rounded-lg border border-white/20 bg-white/10 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-white/20"
                >
                  <BookOpen size={12} /> AI Explain
                </button>
                <button
                  type="button"
                  onClick={() => triggerAiAction('generate-solution')}
                  className="inline-flex items-center gap-1 rounded-lg border border-emerald-400/30 bg-emerald-500/15 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-200 hover:bg-emerald-500/25"
                >
                  <Wand2 size={12} /> AI Solution
                </button>
                {(lastErrorMeta.compileOutput || lastErrorMeta.stderr) && (
                  <button
                    type="button"
                    onClick={() => triggerAiAction('fix-error')}
                    className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-rose-500"
                  >
                    <Wrench size={12} /> AI Fix Error
                  </button>
                )}
              </div>
            ) : <span />}

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={Boolean(busyMode)}
                onClick={handleRun}
                className="inline-flex items-center gap-1.5 rounded-xl border border-white/25 bg-white/10 px-4 py-2 text-xs font-bold text-white hover:bg-white/20 disabled:opacity-50"
              >
                {busyMode === 'run' ? <LoaderCircle size={14} className="animate-spin" /> : <Play size={14} />}
                Run {useSamples ? 'Samples' : 'Custom Input'}
              </button>
              <button
                type="button"
                disabled={Boolean(busyMode)}
                onClick={handleSubmit}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-500 disabled:opacity-50"
              >
                {busyMode === 'submit' ? <LoaderCircle size={14} className="animate-spin" /> : <Send size={14} />}
                Submit Solution
              </button>
            </div>
          </div>

          {/* Output Console */}
          {runResult && (
            <div className={`mt-3 rounded-xl border p-3.5 text-xs ${
              runResult.type === 'error'
                ? 'border-amber-400/50 bg-amber-950/50 text-amber-100'
                : 'border-white/15 bg-black/30 text-slate-100'
            }`}>
              {runResult.type === 'error' ? (
                <div className="flex items-start gap-2">
                  <AlertTriangle size={15} className="mt-0.5 shrink-0" />
                  <div>
                    <p className="font-bold">Execution Error</p>
                    <p className="mt-0.5">{runResult.message}</p>
                  </div>
                </div>
              ) : runResult.type === 'submit' ? (
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className={`flex items-center gap-1.5 font-bold ${runResult.submission.verdict === 'Accepted' ? 'text-emerald-300' : 'text-rose-300'}`}>
                      {runResult.submission.verdict === 'Accepted' ? <CheckCircle2 size={15} /> : <XCircle size={15} />}
                      {runResult.submission.verdict}
                    </span>
                    <span className="tabular-nums text-[11px] text-slate-300">
                      {runResult.submission.passedCount}/{runResult.submission.totalCount} test cases passed · Score {runResult.submission.score} · Time {formatExecTime(runResult.submission.time)} · Mem {formatExecMemory(runResult.submission.memory)}
                    </span>
                  </div>
                  {runResult.submission.compileOutput && (
                    <pre className="overflow-auto rounded bg-amber-950/60 p-2 font-mono text-[11px] text-amber-200">{runResult.submission.compileOutput}</pre>
                  )}
                  <div className="grid gap-1.5 sm:grid-cols-2">
                    {(runResult.submission.testCaseResults || []).map((tc) => (
                      <div key={tc.index} className={`rounded-lg border px-2.5 py-1.5 text-[11px] ${tc.passed ? 'border-emerald-500/40 bg-emerald-950/40 text-emerald-200' : 'border-rose-500/40 bg-rose-950/40 text-rose-200'}`}>
                        Case #{tc.index} {tc.isHidden ? '(Hidden)' : '(Sample)'} · {tc.status}
                        {(tc.time || tc.memory) && (
                          <span className="ml-1.5 text-[10px] opacity-80 tabular-nums">
                            ({formatExecTime(tc.time)} / {formatExecMemory(tc.memory)})
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-bold text-sky-200">
                      {runResult.status}
                      {runResult.mode === 'samples' ? ` · ${runResult.passedCount}/${runResult.totalCount} samples passed` : ''}
                    </p>
                    <span className="inline-flex flex-wrap items-center gap-2 tabular-nums text-[11px] text-slate-300">
                      <span>
                        OnlineCompiler.io
                        {runResult.result?.exitCode !== null && runResult.result?.exitCode !== undefined ? ` · Exit ${runResult.result.exitCode}` : ''}
                        {' · '}Time {formatExecTime(runResult.mode === 'samples' ? runResult.maxTimeMs : runResult.result?.time)} · Mem {formatExecMemory(runResult.mode === 'samples' ? runResult.maxMemoryKb : runResult.result?.memory)}
                      </span>
                      <button type="button" onClick={handleCopyOutput} className="inline-flex items-center gap-1 rounded border border-white/20 px-1.5 py-0.5 text-[10px] hover:bg-white/10">
                        {copiedOut ? <Check size={11} className="text-emerald-300" /> : <Copy size={11} />} {copiedOut ? 'Copied' : 'Copy'}
                      </button>
                    </span>
                  </div>
                  {runResult.result?.truncated && (
                    <p className="text-[11px] text-amber-200">Output was truncated by the execution sandbox due to size limit.</p>
                  )}
                  {runResult.note && <p className="text-[11px] text-slate-300">{runResult.note}</p>}
                  {runResult.result?.stdout && <pre className="overflow-auto rounded bg-white/10 p-2 font-mono text-[11px]">{runResult.result.stdout}</pre>}
                  {runResult.result?.stderr && <pre className="overflow-auto rounded bg-rose-950/60 p-2 font-mono text-[11px] text-rose-200">{runResult.result.stderr}</pre>}
                  {runResult.result?.compileOutput && <pre className="overflow-auto rounded bg-amber-950/60 p-2 font-mono text-[11px] text-amber-200">{runResult.result.compileOutput}</pre>}
                  {Array.isArray(runResult.results) && runResult.results.map((r) => (
                    <div key={r.index} className="rounded bg-white/5 p-2 font-mono text-[11px]">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className={r.passed ? 'text-emerald-300' : 'text-rose-300'}>Sample #{r.index}: {r.status}</span>
                        <span className="text-[10px] text-slate-400 tabular-nums">
                          {formatExecTime(r.time)} · {formatExecMemory(r.memory)}
                        </span>
                      </div>
                      {r.stdout !== undefined && <p className="mt-0.5 text-slate-300">Out: {String(r.stdout).trim()}</p>}
                      {r.compileOutput && <p className="mt-0.5 text-amber-200">{r.compileOutput}</p>}
                      {r.stderr && <p className="mt-0.5 text-rose-200">{r.stderr}</p>}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </section>
      </div>

      {showAiAnalyser && (
        <div ref={aiPanelRef}>
          <AiCodeAnalyserPanel
            code={code}
            language={language}
            problemId={problem._id}
            stderr={lastErrorMeta.stderr}
            compileOutput={lastErrorMeta.compileOutput}
            aiConfigured={aiConfigured}
            geminiStatus={geminiStatus}
            onApplyCode={(nextCode) => setCode(nextCode)}
            externalTrigger={aiTrigger}
          />
        </div>
      )}
    </div>
  );
};
