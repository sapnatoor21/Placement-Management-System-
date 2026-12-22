import React, { useCallback, useEffect, useState } from 'react';
import { Code2, ClipboardCheck, Terminal, BarChart3, Search, LoaderCircle, CheckCircle2 } from 'lucide-react';
import { api } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { CodeEditorWorkspace } from '../../components/coding/CodeEditorWorkspace';
import { CodingPlayground } from '../../components/coding/CodingPlayground';
import { CodingAssessmentsPanel } from '../../components/coding/CodingAssessmentsPanel';
import { CodingPerformancePanel } from '../../components/coding/CodingPerformancePanel';

const TABS = [
  { id: 'playground', label: 'Playground', Icon: Terminal },
  { id: 'practice', label: 'Problems & Editor', Icon: Code2 },
  { id: 'assessments', label: 'Coding Assessments', Icon: ClipboardCheck },
  { id: 'performance', label: 'History & Performance', Icon: BarChart3 },
];

export const CodingArenaPage = () => {
  const { showToast } = useAuth();
  const [tab, setTab] = useState('practice');
  const [config, setConfig] = useState({ judge0Configured: false, aiConfigured: false });
  const [problems, setProblems] = useState([]);
  const [selectedProblem, setSelectedProblem] = useState(null);
  const [difficulty, setDifficulty] = useState('All');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [cfg, list] = await Promise.all([
        api.coding.getConfig().catch(() => ({ judge0Configured: false, aiConfigured: false })),
        api.coding.listProblems({ difficulty, search }),
      ]);
      setConfig(cfg);
      setProblems(list);
      setSelectedProblem((prev) => {
        if (prev && list.some((p) => p._id === prev._id)) {
          return list.find((p) => p._id === prev._id);
        }
        return list[0] || null;
      });
    } catch (err) {
      showToast(err.message || 'Unable to load Online Coding Lab.', 'error');
    } finally {
      setLoading(false);
    }
  }, [difficulty, search, showToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-[#DCE3F5] pb-4">
        <div>
          <span className="text-xs font-bold uppercase tracking-wider text-[#3154B8]">
            Online Coding Lab · {config.executionProviderLabel || 'OnlineCompiler.io Sandbox'}
          </span>
          <h2 className="mt-1 text-2xl font-bold text-[#20245B]">CodeForge Lab</h2>
          <p className="text-sm text-[#66739A]">
            Write, compile, and run Python, Java, C, C++, JavaScript, and more with custom input, Gemini AI Explain / Fix Error / Generate Solution, hidden test submissions, timed assessments, and performance tracking.
          </p>
        </div>

        <nav className="flex flex-wrap gap-1.5" aria-label="Coding Lab tabs">
          {TABS.map(({ id, label, Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold whitespace-nowrap shrink-0 transition ${
                tab === id
                  ? 'bg-[#20245B] text-white'
                  : 'border border-[#DCE3F5] bg-white text-[#20245B] hover:bg-[#F4F6FC]'
              }`}
            >
              <Icon size={14} /> {label}
            </button>
          ))}
        </nav>
      </header>

      {tab === 'playground' && (
        <CodingPlayground
          executionProviderLabel={config.executionProviderLabel || config.judge0Provider || 'OnlineCompiler.io Sandbox'}
          executionProvider={config.executionProvider || 'onlinecompiler'}
          availableLanguages={config.languages}
          aiConfigured={Boolean(config.aiConfigured)}
          geminiStatus={config.geminiStatus || ''}
        />
      )}

      {tab === 'practice' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#DCE3F5] bg-white p-3.5">
            <div className="flex flex-wrap items-center gap-1.5">
              {['All', 'Easy', 'Medium', 'Hard'].map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => setDifficulty(d)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                    difficulty === d ? 'bg-[#3154B8] text-white' : 'bg-[#F4F6FC] text-[#20245B] hover:bg-[#E7ECFB]'
                  }`}
                >
                  {d}
                </button>
              ))}
            </div>
            <label className="relative flex w-full max-w-xs items-center">
              <Search size={14} className="pointer-events-none absolute left-3 text-slate-400" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search title, topic, or tag..."
                className="w-full rounded-lg border border-[#DCE3F5] bg-[#FBFCFF] py-1.5 pl-8 pr-3 text-xs text-[#20245B] outline-none focus:border-[#3154B8]"
              />
            </label>
          </div>

          {loading ? (
            <div className="flex items-center justify-center rounded-2xl border border-[#DCE3F5] bg-white py-16 text-sm text-[#66739A]">
              <LoaderCircle size={18} className="mr-2 animate-spin" /> Loading coding problems...
            </div>
          ) : problems.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#DCE3F5] bg-white p-10 text-center text-sm text-[#66739A]">
              No coding problems match your filter.
            </div>
          ) : (
            <>
              <div className="flex gap-2 overflow-x-auto pb-1">
                {problems.map((p) => {
                  const active = selectedProblem?._id === p._id;
                  return (
                    <button
                      key={p._id}
                      type="button"
                      onClick={() => setSelectedProblem(p)}
                      className={`flex items-center gap-2 rounded-xl border px-3.5 py-2 text-left text-xs whitespace-nowrap shrink-0 transition ${
                        active
                          ? 'border-[#20245B] bg-[#20245B] text-white'
                          : 'border-[#DCE3F5] bg-white text-[#20245B] hover:bg-[#F4F6FC]'
                      }`}
                    >
                      {p.solved && <CheckCircle2 size={13} className={active ? 'text-emerald-300' : 'text-emerald-600'} />}
                      <span className="font-bold">{p.title}</span>
                      <span className={active ? 'text-indigo-200' : 'text-[#66739A]'}>{p.difficulty}</span>
                    </button>
                  );
                })}
              </div>

              {selectedProblem && (
                <CodeEditorWorkspace
                  problem={selectedProblem}
                  judge0Configured={Boolean(config.executionConfigured ?? config.judge0Configured)}
                  executionProviderLabel={config.executionProviderLabel || config.judge0Provider || 'OnlineCompiler.io Sandbox'}
                  aiConfigured={Boolean(config.aiConfigured)}
                  geminiStatus={config.geminiStatus || ''}
                  onSubmitted={() => loadData()}
                />
              )}
            </>
          )}
        </div>
      )}

      {tab === 'assessments' && (
        <CodingAssessmentsPanel
          judge0Configured={Boolean(config.executionConfigured ?? config.judge0Configured)}
          aiConfigured={Boolean(config.aiConfigured)}
        />
      )}

      {tab === 'performance' && <CodingPerformancePanel />}
    </div>
  );
};
