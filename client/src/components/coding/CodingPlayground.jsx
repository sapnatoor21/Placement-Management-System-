import React, { useMemo, useRef, useState } from 'react';
import Editor from '@monaco-editor/react';
import {
  Play,
  RotateCcw,
  Download,
  Sun,
  Moon,
  LoaderCircle,
  Terminal,
  Clock,
  Cpu,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  Code2,
  BookOpen,
  Wrench,
} from 'lucide-react';
import { api } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { AiCodeAnalyserPanel } from './AiCodeAnalyserPanel';
import {
  CODING_LANGUAGES,
  CORE_CODING_LANGUAGES,
  PLAYGROUND_STARTER_CODE,
  formatExecTime,
  formatExecMemory,
} from './codingLanguages';

export const CodingPlayground = ({
  executionProviderLabel = 'OnlineCompiler.io Sandbox',
  executionProvider = 'onlinecompiler',
  availableLanguages = null,
  aiConfigured = false,
  geminiStatus = '',
}) => {
  const { showToast } = useAuth();
  const editorRef = useRef(null);
  const aiPanelRef = useRef(null);

  const languages = useMemo(() => {
    if (Array.isArray(availableLanguages) && availableLanguages.length > 0) {
      return availableLanguages.map((lang) => {
        const local = CODING_LANGUAGES.find((l) => l.id === lang.id);
        return local ? { ...local, ...lang } : lang;
      });
    }
    return executionProvider === 'onlinecompiler' ? CODING_LANGUAGES : CORE_CODING_LANGUAGES;
  }, [availableLanguages, executionProvider]);

  const [language, setLanguage] = useState('python');
  const [codes, setCodes] = useState(() => ({ ...PLAYGROUND_STARTER_CODE }));
  const [stdin, setStdin] = useState('Placement Student');
  const [theme, setTheme] = useState('vs-dark');
  const [fontSize, setFontSize] = useState(14);
  const [running, setRunning] = useState(false);
  const [output, setOutput] = useState(null);
  const [aiTrigger, setAiTrigger] = useState(null);

  const langMeta = languages.find((l) => l.id === language) || languages[0] || CODING_LANGUAGES[0];
  const currentCode = codes[language] ?? PLAYGROUND_STARTER_CODE[language] ?? '';

  const updateCode = (val) => {
    setCodes((prev) => ({ ...prev, [language]: val ?? '' }));
  };

  const triggerAiAction = (action, explainLanguage = 'en') => {
    setAiTrigger({ id: Date.now(), action, explainLanguage });
    setTimeout(() => {
      aiPanelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 60);
  };

  const handleReset = () => {
    setCodes((prev) => ({ ...prev, [language]: PLAYGROUND_STARTER_CODE[language] || '' }));
    setOutput(null);
    showToast(`Reset ${langMeta.label} starter code.`, 'success');
  };

  const handleDownload = () => {
    const blob = new Blob([currentCode], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `playground.${langMeta.ext || 'txt'}`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleFormat = () => {
    editorRef.current?.getAction('editor.action.formatDocument')?.run();
  };

  const handleRun = async () => {
    if (!currentCode.trim()) {
      showToast('Write some code before running.', 'error');
      return;
    }
    setRunning(true);
    setOutput(null);
    try {
      const res = await api.coding.run({
        language,
        languageId: langMeta.judge0Id || undefined,
        sourceCode: currentCode,
        stdin,
        useSamples: false,
      });
      setOutput({
        type: 'result',
        provider: res.provider || executionProvider,
        compiler: res.compiler || langMeta.compilerId || '',
        fallbackUsed: Boolean(res.fallbackUsed),
        status: res.status || res.result?.status || 'Completed',
        stdout: res.result?.stdout || '',
        stderr: res.result?.stderr || '',
        compileOutput: res.result?.compileOutput || '',
        exitCode: res.result?.exitCode ?? null,
        signal: res.result?.signal ?? null,
        truncated: Boolean(res.result?.truncated),
        time: res.result?.time ?? null,
        memory: res.result?.memory ?? null,
      });
    } catch (err) {
      setOutput({
        type: 'error',
        code: err.code || '',
        status: err.status || 502,
        message: err.message || 'Unable to execute code right now.',
      });
      showToast(err.message || 'Code execution failed.', 'error');
    } finally {
      setRunning(false);
    }
  };

  const isSuccess = output?.type === 'result' && output.status === 'Accepted';
  const hasRealError =
    output?.type === 'result' && (Boolean(output.compileOutput) || Boolean(output.stderr));

  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-[0.62fr_0.38fr]">
        {/* Editor Card */}
        <section className="flex flex-col rounded-2xl border border-[#20245B]/20 bg-[#1B1F4B] p-4 text-white">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/15 pb-3">
            <div className="flex items-center gap-2 text-sm font-semibold">
              <Code2 size={16} className="text-sky-300" />
              <select
                value={language}
                onChange={(e) => {
                  setLanguage(e.target.value);
                  setOutput(null);
                }}
                aria-label="Programming language"
                className="rounded-lg border border-white/20 bg-white/10 px-2.5 py-1.5 text-xs font-semibold text-white outline-none"
              >
                {languages.map((l) => (
                  <option key={l.id} value={l.id} className="text-slate-900">
                    {l.label}
                  </option>
                ))}
              </select>
              <span className="hidden text-[11px] font-normal text-indigo-200 sm:inline">
                {executionProviderLabel}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <select
                value={fontSize}
                onChange={(e) => setFontSize(Number(e.target.value))}
                aria-label="Font size"
                className="rounded-lg border border-white/15 bg-white/10 px-2 py-1 text-[11px] text-white"
              >
                {[12, 13, 14, 15, 16, 18].map((sz) => (
                  <option key={sz} value={sz} className="text-slate-900">
                    {sz}px
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={handleFormat}
                className="rounded-lg border border-white/15 bg-white/10 px-2 py-1 text-[11px] hover:bg-white/20"
              >
                Format
              </button>
              <button
                type="button"
                onClick={() => setTheme((t) => (t === 'vs-dark' ? 'light' : 'vs-dark'))}
                className="rounded-lg border border-white/15 bg-white/10 p-1.5 hover:bg-white/20"
                title="Toggle editor theme"
              >
                {theme === 'vs-dark' ? <Sun size={13} /> : <Moon size={13} />}
              </button>
              <button
                type="button"
                onClick={handleDownload}
                className="rounded-lg border border-white/15 bg-white/10 p-1.5 hover:bg-white/20"
                title="Download source file"
              >
                <Download size={13} />
              </button>
              <button
                type="button"
                onClick={handleReset}
                className="rounded-lg border border-white/15 bg-white/10 p-1.5 hover:bg-white/20"
                title="Reset starter code"
              >
                <RotateCcw size={13} />
              </button>
            </div>
          </div>

          <div className="mt-3 overflow-hidden rounded-lg border border-white/10">
            <Editor
              height="440px"
              language={langMeta.monaco || 'plaintext'}
              value={currentCode}
              onChange={updateCode}
              onMount={(editor) => {
                editorRef.current = editor;
              }}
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

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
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
                onClick={() => triggerAiAction('explain', 'hinglish')}
                className="inline-flex items-center gap-1 rounded-lg border border-white/20 bg-white/10 px-2.5 py-1.5 text-[11px] font-semibold text-indigo-100 hover:bg-white/20"
              >
                Explain (Hinglish)
              </button>
              {hasRealError && (
                <button
                  type="button"
                  onClick={() => triggerAiAction('fix-error')}
                  className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-rose-500"
                >
                  <Wrench size={12} /> AI Fix Error
                </button>
              )}
            </div>

            <button
              type="button"
              disabled={running}
              onClick={handleRun}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-5 py-2 text-xs font-bold text-white hover:bg-emerald-500 disabled:opacity-50"
            >
              {running ? <LoaderCircle size={14} className="animate-spin" /> : <Play size={14} />}
              {running ? 'Executing…' : 'Run Code'}
            </button>
          </div>
          <p className="mt-2 text-[11px] text-indigo-200/80">
            Executes remotely via {executionProviderLabel}. Never runs untrusted code on the application server.
          </p>
        </section>

        {/* Stdin & Output Panel */}
        <section className="flex flex-col gap-4">
          <div className="rounded-2xl border border-[#DCE3F5] bg-white p-4">
            <label className="block text-xs font-bold text-[#20245B]">
              Custom Input (stdin)
              <textarea
                rows={4}
                value={stdin}
                onChange={(e) => setStdin(e.target.value)}
                placeholder="Enter input passed to your program's stdin…"
                className="mt-2 w-full rounded-xl border border-[#DCE3F5] bg-[#FBFCFF] p-3 font-mono text-xs text-slate-800 outline-none focus:border-[#3154B8]"
              />
            </label>
          </div>

          <div className="flex-1 rounded-2xl border border-[#DCE3F5] bg-white p-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EDF0F7] pb-2.5">
              <h3 className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#20245B]">
                <Terminal size={14} className="text-[#3154B8]" /> Execution Output
              </h3>
              {output?.type === 'result' && (
                <div className="flex items-center gap-3 text-[11px] font-semibold text-[#66739A] tabular-nums">
                  <span className="inline-flex items-center gap-1" title="Execution time">
                    <Clock size={12} /> {formatExecTime(output.time)}
                  </span>
                  <span className="inline-flex items-center gap-1" title="Memory usage">
                    <Cpu size={12} /> {formatExecMemory(output.memory)}
                  </span>
                </div>
              )}
            </div>

            {running && (
              <div className="flex items-center gap-2 py-8 text-xs text-[#66739A]">
                <LoaderCircle size={16} className="animate-spin text-[#3154B8]" />
                Submitting to {executionProviderLabel} and waiting for real output…
              </div>
            )}

            {!running && !output && (
              <p className="py-8 text-xs text-[#66739A]">
                Click <strong>Run Code</strong> to compile and execute your {langMeta.label} program remotely. Real stdout, compilation errors, runtime errors, exit code, time, and memory appear here.
              </p>
            )}

            {!running && output?.type === 'error' && (
              <div className="mt-3 rounded-xl border border-amber-300 bg-amber-50 p-3.5 text-xs text-amber-950" role="alert">
                <div className="flex items-start gap-2">
                  <AlertTriangle size={15} className="mt-0.5 shrink-0 text-amber-700" />
                  <div className="space-y-1">
                    <p className="font-bold">
                      {output.code?.includes('RATE_LIMITED') || output.code?.includes('QUEUE_FULL')
                        ? 'Rate Limit / Plan Concurrency Reached'
                        : output.code?.includes('AUTH_ERROR')
                          ? 'Execution API Key Error'
                          : 'Execution Unavailable'}
                    </p>
                    <p className="leading-5">{output.message}</p>
                  </div>
                </div>
              </div>
            )}

            {!running && output?.type === 'result' && (
              <div className="mt-3 space-y-3 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div
                    className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 font-bold ${
                      isSuccess
                        ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                        : 'bg-rose-50 text-rose-800 border border-rose-200'
                    }`}
                  >
                    {isSuccess ? <CheckCircle2 size={14} /> : <XCircle size={14} />}
                    {output.status}
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#66739A] tabular-nums">
                    {output.exitCode !== null && output.exitCode !== undefined && (
                      <span>Exit: <strong>{output.exitCode}</strong></span>
                    )}
                    {output.provider && (
                      <span className="capitalize">
                        {output.provider === 'onlinecompiler' ? 'OnlineCompiler.io' : 'Judge0 CE'}
                        {output.fallbackUsed ? ' (fallback)' : ''}
                      </span>
                    )}
                  </div>
                </div>

                {output.truncated && (
                  <p className="rounded-lg bg-amber-50 px-2.5 py-1.5 text-[11px] text-amber-900">
                    Output was truncated by the execution sandbox due to size limit.
                  </p>
                )}

                {output.compileOutput && (
                  <div>
                    <div className="mb-1 flex items-center justify-between">
                      <p className="text-[11px] font-bold uppercase text-amber-800">Compilation Output</p>
                      <button
                        type="button"
                        onClick={() => triggerAiAction('fix-error')}
                        className="inline-flex items-center gap-1 text-[11px] font-bold text-[#3154B8] hover:underline"
                      >
                        <Wrench size={11} /> AI Fix Error
                      </button>
                    </div>
                    <pre className="max-h-56 overflow-auto rounded-xl border border-amber-200 bg-amber-50 p-3 font-mono text-[11px] text-amber-950 whitespace-pre-wrap">
                      {output.compileOutput}
                    </pre>
                  </div>
                )}

                {output.stderr && (
                  <div>
                    <div className="mb-1 flex items-center justify-between">
                      <p className="text-[11px] font-bold uppercase text-rose-800">Runtime Error (stderr)</p>
                      <button
                        type="button"
                        onClick={() => triggerAiAction('fix-error')}
                        className="inline-flex items-center gap-1 text-[11px] font-bold text-[#3154B8] hover:underline"
                      >
                        <Wrench size={11} /> AI Fix Error
                      </button>
                    </div>
                    <pre className="max-h-56 overflow-auto rounded-xl border border-rose-200 bg-rose-50 p-3 font-mono text-[11px] text-rose-950 whitespace-pre-wrap">
                      {output.stderr}
                    </pre>
                  </div>
                )}

                <div>
                  <p className="mb-1 text-[11px] font-bold uppercase text-slate-500">Standard Output (stdout)</p>
                  <pre className="max-h-64 min-h-[72px] overflow-auto rounded-xl border border-[#DCE3F5] bg-slate-950 p-3 font-mono text-[11px] text-emerald-200 whitespace-pre-wrap">
                    {output.stdout ? output.stdout : '(No output printed to stdout)'}
                  </pre>
                </div>
              </div>
            )}
          </div>
        </section>
      </div>

      <div ref={aiPanelRef}>
        <AiCodeAnalyserPanel
          code={currentCode}
          language={language}
          stderr={output?.type === 'result' ? output.stderr : ''}
          compileOutput={output?.type === 'result' ? output.compileOutput : ''}
          aiConfigured={aiConfigured}
          geminiStatus={geminiStatus}
          onApplyCode={updateCode}
          externalTrigger={aiTrigger}
        />
      </div>
    </div>
  );
};
