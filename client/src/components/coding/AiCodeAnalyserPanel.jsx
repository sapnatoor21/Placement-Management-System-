import React, { useEffect, useState } from 'react';
import {
  Sparkles,
  LoaderCircle,
  AlertTriangle,
  Copy,
  Check,
  Info,
  Wrench,
  BookOpen,
  Wand2,
  Languages,
  CornerDownLeft,
} from 'lucide-react';
import { api } from '../../services/api';
import { useAuth } from '../../context/AuthContext';

const ACTIONS = [
  { id: 'explain', label: 'AI Explain', Icon: BookOpen, highlight: 'primary' },
  { id: 'fix-error', label: 'AI Fix Error', Icon: Wrench, highlight: 'error' },
  { id: 'generate-solution', label: 'AI Generate Solution', Icon: Wand2, highlight: 'solution' },
  { id: 'analyse', label: 'Analyse' },
  { id: 'bugs', label: 'Find Bugs' },
  { id: 'optimize', label: 'Optimize' },
  { id: 'complexity', label: 'Complexity' },
  { id: 'algorithm', label: 'Algorithm' },
  { id: 'docs', label: 'Generate Docs' },
  { id: 'best-practices', label: 'Best Practices' },
];

export const AiCodeAnalyserPanel = ({
  code,
  language,
  problemId,
  stderr = '',
  compileOutput = '',
  aiConfigured = true,
  geminiStatus = '',
  onApplyCode,
  externalTrigger = null,
}) => {
  const { showToast } = useAuth();
  const [busyAction, setBusyAction] = useState('');
  const [explainLanguage, setExplainLanguage] = useState('en');
  const [customPrompt, setCustomPrompt] = useState('');
  const [analysis, setAnalysis] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [copied, setCopied] = useState(false);

  const hasExecutionError = Boolean(String(compileOutput || '').trim() || String(stderr || '').trim());

  const runAction = async (actionId, overrideExplainLang = explainLanguage) => {
    const isGenerate = actionId === 'generate-solution';
    if (!isGenerate && !String(code || '').trim()) {
      return showToast('Write or paste code in the editor before running AI analysis.', 'error');
    }
    if (isGenerate && !problemId && !String(customPrompt || '').trim() && !String(code || '').trim()) {
      return showToast('Enter a coding question prompt below before generating a solution.', 'error');
    }

    setBusyAction(actionId);
    setErrorMsg('');
    try {
      const res = await api.coding.analyse({
        code,
        language,
        action: actionId,
        explainLanguage: overrideExplainLang,
        problemId,
        problemDescription: !problemId ? customPrompt : undefined,
        stderr,
        compileOutput,
      });
      setAnalysis(res.analysis || null);
      showToast(
        actionId === 'fix-error'
          ? 'AI error analysis ready.'
          : actionId === 'generate-solution'
            ? 'AI solution generated.'
            : 'AI code review completed.',
        'success'
      );
    } catch (err) {
      setErrorMsg(err.message || 'AI code analysis failed.');
      showToast(err.message || 'AI code analysis failed.', 'error');
    } finally {
      setBusyAction('');
    }
  };

  // Clear stale AI output when switching coding problems
  useEffect(() => {
    setAnalysis(null);
    setErrorMsg('');
  }, [problemId]);

  // Support quick-action trigger buttons located beside the editor/console
  useEffect(() => {
    if (!externalTrigger?.id) return;
    if (externalTrigger.explainLanguage) {
      setExplainLanguage(externalTrigger.explainLanguage);
    }
    runAction(externalTrigger.action, externalTrigger.explainLanguage || explainLanguage);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [externalTrigger?.id]);

  const copyImproved = async () => {
    if (!analysis?.improvedCode) return;
    try {
      await navigator.clipboard.writeText(analysis.improvedCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      showToast('Copy failed. Select and copy manually.', 'error');
    }
  };

  const applyImproved = () => {
    if (!analysis?.improvedCode || !onApplyCode) return;
    onApplyCode(analysis.improvedCode);
    showToast('Updated editor with AI code suggestion.', 'success');
  };

  return (
    <div className="space-y-4 rounded-2xl border border-[#DCE3F5] bg-white p-5">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#EDF0F7] pb-3">
        <div>
          <h3 className="flex items-center gap-2 text-base font-bold text-[#20245B]">
            <Sparkles size={17} className="text-[#3154B8]" /> Gemini AI Code Assistant
          </h3>
          <p className="mt-0.5 text-xs text-[#66739A]">
            Explain code in English or Hinglish, analyze real compiler/runtime errors, or generate solutions with complexity estimates. Never fakes execution results.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            className="inline-flex items-center rounded-lg border border-[#DCE3F5] bg-[#F8FAFF] p-0.5 text-[11px] font-semibold"
            role="group"
            aria-label="Explanation language"
          >
            <Languages size={13} className="ml-1.5 mr-1 text-[#3154B8]" />
            <button
              type="button"
              onClick={() => setExplainLanguage('en')}
              className={`rounded-md px-2 py-1 transition ${
                explainLanguage === 'en' ? 'bg-[#20245B] text-white' : 'text-[#20245B] hover:bg-white'
              }`}
            >
              English
            </button>
            <button
              type="button"
              onClick={() => setExplainLanguage('hinglish')}
              className={`rounded-md px-2 py-1 transition ${
                explainLanguage === 'hinglish' ? 'bg-[#20245B] text-white' : 'text-[#20245B] hover:bg-white'
              }`}
            >
              Hinglish
            </button>
          </div>

          {!aiConfigured && (
            <span className="text-[11px] font-semibold text-amber-700">
              {geminiStatus === 'placeholder'
                ? 'MY_GEMINI_API_KEY is missing or placeholder in Secrets'
                : 'Requires MY_GEMINI_API_KEY in Settings > Secrets'}
            </span>
          )}
        </div>
      </div>

      {!problemId && (
        <label className="block text-xs font-semibold text-[#20245B]">
          Coding question prompt (optional — used by AI Generate Solution)
          <input
            type="text"
            value={customPrompt}
            onChange={(e) => setCustomPrompt(e.target.value)}
            placeholder="e.g., Check if a string is a palindrome ignoring spaces and case"
            className="mt-1.5 w-full rounded-xl border border-[#DCE3F5] bg-[#FBFCFF] px-3 py-2 text-xs text-slate-800 outline-none focus:border-[#3154B8]"
          />
        </label>
      )}

      <div className="flex flex-wrap gap-2">
        {ACTIONS.map((a) => {
          const IconComp = a.Icon || Sparkles;
          const isActive = analysis?.action === a.id;
          const isErrorHighlight = a.highlight === 'error' && hasExecutionError;
          let tone = 'border-[#DCE3F5] bg-[#F8FAFF] text-[#20245B] hover:bg-[#EEF2FF]';
          if (isActive) {
            tone = 'border-[#3154B8] bg-[#3154B8] text-white';
          } else if (isErrorHighlight) {
            tone = 'border-rose-300 bg-rose-50 text-rose-800 hover:bg-rose-100';
          } else if (a.highlight === 'primary') {
            tone = 'border-[#20245B]/25 bg-[#EEF2FF] text-[#20245B] hover:bg-[#E0E7FF]';
          } else if (a.highlight === 'solution') {
            tone = 'border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100';
          }
          return (
            <button
              key={a.id}
              type="button"
              disabled={Boolean(busyAction)}
              onClick={() => runAction(a.id)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition whitespace-nowrap shrink-0 disabled:opacity-50 ${tone}`}
            >
              {busyAction === a.id ? <LoaderCircle size={12} className="animate-spin" /> : <IconComp size={12} />}
              {a.label}
            </button>
          );
        })}
      </div>

      {hasExecutionError && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-[11px] text-rose-900">
          <span>Actual compiler/runtime error detected from your last run. Click <strong>AI Fix Error</strong> to diagnose it.</span>
          <button
            type="button"
            disabled={Boolean(busyAction)}
            onClick={() => runAction('fix-error')}
            className="inline-flex items-center gap-1 rounded-lg bg-rose-700 px-2.5 py-1 font-bold text-white hover:bg-rose-600 disabled:opacity-50"
          >
            <Wrench size={11} /> Fix This Error
          </button>
        </div>
      )}

      {errorMsg && (
        <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
          <AlertTriangle size={15} className="mt-0.5 shrink-0" />
          <div>
            <p className="font-bold">AI Assistant Unavailable</p>
            <p className="mt-0.5">{errorMsg}</p>
          </div>
        </div>
      )}

      {!analysis && !busyAction && !errorMsg && (
        <div className="rounded-xl border border-dashed border-[#DCE3F5] bg-[#FBFCFF] p-6 text-center text-xs text-[#66739A]">
          Use <strong>AI Explain</strong> (English / Hinglish), <strong>AI Fix Error</strong> (analyzes real compiler/runtime errors), or <strong>AI Generate Solution</strong> to learn faster with Gemini.
        </div>
      )}

      {analysis && (
        <div className="space-y-4 text-xs text-slate-700">
          <div className="flex items-start gap-2 rounded-lg bg-[#EEF2FF] px-3 py-2 text-[11px] text-[#20245B]">
            <Info size={14} className="mt-0.5 shrink-0 text-[#3154B8]" />
            <span>
              {analysis.complexityDisclaimer || 'Complexity figures are reasoned estimates based on static code inspection.'}
              {analysis.explainLanguage === 'hinglish' ? ' · Explanation language: Hinglish.' : ''}
              {analysis.provider ? ` · Provider: ${analysis.provider} (${analysis.model})` : ''}
            </span>
          </div>

          <div className="grid gap-3 md:grid-cols-2">
            <div className="rounded-xl border border-[#DCE3F5] bg-[#FBFCFF] p-3.5">
              <p className="font-bold text-[#20245B]">
                1. {analysis.action === 'fix-error' ? 'Error Root Cause' : analysis.action === 'generate-solution' ? 'Solution Overview' : 'Code Review Summary'}
              </p>
              <p className="mt-1.5 leading-relaxed">{analysis.summary || 'No summary provided.'}</p>
            </div>
            <div className="rounded-xl border border-[#DCE3F5] bg-[#FBFCFF] p-3.5">
              <p className="font-bold text-[#20245B]">2. Estimated Time &amp; Space Complexity</p>
              <div className="mt-2 flex flex-wrap gap-4 font-mono text-xs tabular-nums text-[#3154B8]">
                <span><strong>Time (est.):</strong> {analysis.complexityEstimate?.time}</span>
                <span><strong>Space (est.):</strong> {analysis.complexityEstimate?.space}</span>
              </div>
              {analysis.complexityEstimate?.reasoning && (
                <p className="mt-1.5 leading-relaxed text-slate-600">{analysis.complexityEstimate.reasoning}</p>
              )}
            </div>
          </div>

          <div className="rounded-xl border border-[#DCE3F5] bg-white p-3.5">
            <p className="font-bold text-[#20245B]">3. Step-by-Step Explanation</p>
            <p className="mt-1.5 whitespace-pre-wrap leading-relaxed">{analysis.explanation}</p>
          </div>

          <div className="rounded-xl border border-[#DCE3F5] bg-white p-3.5">
            <p className="font-bold text-[#20245B]">4. Bugs &amp; Edge Cases Found ({analysis.bugsFound?.length || 0})</p>
            {!analysis.bugsFound?.length ? (
              <p className="mt-1 text-emerald-700">No obvious bugs flagged by static inspection.</p>
            ) : (
              <div className="mt-2 space-y-2">
                {analysis.bugsFound.map((b, idx) => (
                  <div key={idx} className="rounded-lg border border-rose-200 bg-rose-50/50 p-2.5">
                    <p className="font-bold text-rose-900">
                      {b.severity} · {b.lineHint}
                    </p>
                    <p className="mt-0.5 text-rose-800">{b.issue}</p>
                    <p className="mt-1 text-slate-700"><strong>Suggested Fix:</strong> {b.fix}</p>
                  </div>
                ))}
              </div>
            )}
          </div>

          {analysis.improvedCode && (
            <div className="rounded-xl border border-[#DCE3F5] bg-[#16193B] p-3.5 text-slate-100">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-bold text-indigo-200">
                  {analysis.action === 'fix-error'
                    ? 'Suggested Fixed Code'
                    : analysis.action === 'generate-solution'
                      ? 'Generated Solution Code'
                      : 'Refactored / Documented Code Suggestion'}
                </p>
                <div className="flex items-center gap-1.5">
                  {onApplyCode && (
                    <button
                      type="button"
                      onClick={applyImproved}
                      className="inline-flex items-center gap-1 rounded-md bg-emerald-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-500"
                    >
                      <CornerDownLeft size={12} /> Apply to Editor
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={copyImproved}
                    className="inline-flex items-center gap-1 rounded-md bg-white/10 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-white/20"
                  >
                    {copied ? <Check size={12} /> : <Copy size={12} />} {copied ? 'Copied' : 'Copy'}
                  </button>
                </div>
              </div>
              <pre className="max-h-80 overflow-auto font-mono text-[11px] leading-relaxed">{analysis.improvedCode}</pre>
            </div>
          )}

          <div className="grid gap-3 md:grid-cols-2">
            <div className="rounded-xl border border-[#DCE3F5] bg-white p-3.5">
              <p className="font-bold text-[#20245B]">5. Suggested Improvements</p>
              <ul className="mt-1.5 list-disc space-y-1 pl-4">
                {(analysis.improvements || []).map((item, idx) => <li key={idx}>{item}</li>)}
              </ul>
            </div>
            <div className="rounded-xl border border-[#DCE3F5] bg-white p-3.5">
              <p className="font-bold text-[#20245B]">6. Optimization Opportunities</p>
              <ul className="mt-1.5 list-disc space-y-1 pl-4">
                {(analysis.optimizationSuggestions || []).map((item, idx) => <li key={idx}>{item}</li>)}
              </ul>
            </div>
          </div>

          <div className="grid gap-3 md:grid-cols-2">
            <div className="rounded-xl border border-[#DCE3F5] bg-white p-3.5">
              <p className="font-bold text-[#20245B]">7. Algorithm &amp; Approach Breakdown</p>
              <p className="mt-1.5 whitespace-pre-wrap leading-relaxed">{analysis.algorithmBreakdown}</p>
            </div>
            <div className="rounded-xl border border-[#DCE3F5] bg-white p-3.5">
              <p className="font-bold text-[#20245B]">8. Language Best Practices</p>
              <ul className="mt-1.5 list-disc space-y-1 pl-4">
                {(analysis.bestPractices || []).map((item, idx) => <li key={idx}>{item}</li>)}
              </ul>
            </div>
          </div>

          <div className="rounded-xl border border-[#DCE3F5] bg-white p-3.5">
            <p className="font-bold text-[#20245B]">9. Documentation &amp; Comments</p>
            <p className="mt-1.5 whitespace-pre-wrap leading-relaxed">{analysis.documentation}</p>
          </div>
        </div>
      )}
    </div>
  );
};
