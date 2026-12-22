import React, { useCallback, useEffect, useState } from 'react';
import { Code2, Plus, Trash2, ClipboardCheck, BarChart3, Eye, LoaderCircle } from 'lucide-react';
import { api } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { Modal } from '../../components/common/Modal';
import { CodingPerformancePanel } from '../../components/coding/CodingPerformancePanel';

export const ManageCodingLabPage = () => {
  const { showToast } = useAuth();
  const [tab, setTab] = useState('problems');
  const [problems, setProblems] = useState([]);
  const [assessments, setAssessments] = useState([]);
  const [loading, setLoading] = useState(true);

  // Create problem modal
  const [probOpen, setProbOpen] = useState(false);
  const [probForm, setProbForm] = useState({
    title: '',
    difficulty: 'Easy',
    topic: 'Arrays',
    description: '',
    inputFormat: '',
    outputFormat: '',
    marks: 100,
    timeLimitSec: 2,
    sampleInput: '',
    sampleExpected: '',
    hiddenInput: '',
    hiddenExpected: '',
  });

  // Create assessment modal
  const [assessOpen, setAssessOpen] = useState(false);
  const [assessForm, setAssessForm] = useState({
    title: '',
    companyName: '',
    description: '',
    difficulty: 'Mixed',
    durationMinutes: 60,
    maxWarnings: 5,
    showResultsToStudent: true,
    problemIds: [],
  });

  // Results modal
  const [resultsData, setResultsData] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [p, a] = await Promise.all([api.coding.listProblems(), api.coding.listAssessments()]);
      setProblems(p);
      setAssessments(a);
    } catch (err) {
      showToast(err.message || 'Failed to load coding lab.', 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    load();
  }, [load]);

  const createProblem = async (e) => {
    e.preventDefault();
    try {
      await api.coding.createProblem({
        title: probForm.title,
        difficulty: probForm.difficulty,
        topic: probForm.topic,
        description: probForm.description,
        inputFormat: probForm.inputFormat,
        outputFormat: probForm.outputFormat,
        marks: Number(probForm.marks) || 100,
        timeLimitSec: Number(probForm.timeLimitSec) || 2,
        sampleTestCases: probForm.sampleExpected
          ? [{ input: probForm.sampleInput, expectedOutput: probForm.sampleExpected }]
          : [],
        hiddenTestCases: probForm.hiddenExpected
          ? [{ input: probForm.hiddenInput, expectedOutput: probForm.hiddenExpected }]
          : [],
      });
      showToast('Coding problem created.', 'success');
      setProbOpen(false);
      setProbForm({
        title: '', difficulty: 'Easy', topic: 'Arrays', description: '', inputFormat: '', outputFormat: '',
        marks: 100, timeLimitSec: 2, sampleInput: '', sampleExpected: '', hiddenInput: '', hiddenExpected: '',
      });
      await load();
    } catch (err) {
      showToast(err.message || 'Failed to create problem.', 'error');
    }
  };

  const deleteProblem = async (id) => {
    if (!window.confirm('Delete this coding problem?')) return;
    try {
      await api.coding.deleteProblem(id);
      showToast('Problem deleted.', 'success');
      await load();
    } catch (err) {
      showToast(err.message || 'Failed to delete problem.', 'error');
    }
  };

  const createAssessment = async (e) => {
    e.preventDefault();
    try {
      await api.coding.createAssessment({
        title: assessForm.title,
        companyName: assessForm.companyName,
        description: assessForm.description,
        difficulty: assessForm.difficulty,
        durationMinutes: Number(assessForm.durationMinutes) || 60,
        problemIds: assessForm.problemIds,
        showResultsToStudent: assessForm.showResultsToStudent,
        security: {
          requireFullscreen: true,
          logTabSwitch: true,
          logWindowBlur: true,
          logCopyPaste: true,
          maxWarnings: Number(assessForm.maxWarnings) || 5,
          autoSubmitOnLimit: true,
        },
      });
      showToast('Coding assessment created.', 'success');
      setAssessOpen(false);
      setAssessForm({
        title: '', companyName: '', description: '', difficulty: 'Mixed', durationMinutes: 60, maxWarnings: 5, showResultsToStudent: true, problemIds: [],
      });
      await load();
    } catch (err) {
      showToast(err.message || 'Failed to create assessment.', 'error');
    }
  };

  const openResults = async (id) => {
    try {
      const res = await api.coding.getAssessmentResults(id);
      setResultsData(res);
    } catch (err) {
      showToast(err.message || 'Failed to fetch results.', 'error');
    }
  };

  const toggleProblemPick = (id) => {
    setAssessForm((prev) => ({
      ...prev,
      problemIds: prev.problemIds.includes(id)
        ? prev.problemIds.filter((x) => x !== id)
        : [...prev.problemIds, id],
    }));
  };

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-[#DCE3F5] pb-4">
        <div>
          <span className="text-xs font-bold uppercase tracking-wider text-[#3154B8]">Coding Lab Administration</span>
          <h2 className="mt-1 text-2xl font-bold text-[#20245B]">Problems, Assessments &amp; Results</h2>
          <p className="text-sm text-[#66739A]">Manage problems with server-side hidden tests, publish timed coding assessments, and inspect candidate scores.</p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {[
            { id: 'problems', label: 'Problems', Icon: Code2 },
            { id: 'assessments', label: 'Assessments', Icon: ClipboardCheck },
            { id: 'analytics', label: 'Cohort Analytics', Icon: BarChart3 },
          ].map(({ id, label, Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold whitespace-nowrap shrink-0 ${
                tab === id ? 'bg-[#20245B] text-white' : 'border border-[#DCE3F5] bg-white text-[#20245B]'
              }`}
            >
              <Icon size={14} /> {label}
            </button>
          ))}
        </div>
      </header>

      {loading ? (
        <div className="flex items-center justify-center rounded-2xl border border-[#DCE3F5] bg-white py-14 text-sm text-[#66739A]">
          <LoaderCircle size={18} className="mr-2 animate-spin" /> Loading Coding Lab...
        </div>
      ) : tab === 'problems' ? (
        <div className="space-y-4">
          <div className="flex justify-end">
            <button type="button" onClick={() => setProbOpen(true)} className="inline-flex items-center gap-1.5 rounded-xl bg-[#20245B] px-4 py-2 text-xs font-bold text-white">
              <Plus size={14} /> Add Coding Problem
            </button>
          </div>
          <div className="rounded-2xl border border-[#DCE3F5] bg-white p-4 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#EDF0F7] text-[#66739A]">
                  <th className="py-2 pr-3 font-semibold">Title</th>
                  <th className="py-2 pr-3 font-semibold">Difficulty</th>
                  <th className="py-2 pr-3 font-semibold">Topic</th>
                  <th className="py-2 pr-3 font-semibold">Sample / Hidden Tests</th>
                  <th className="py-2 pr-3 font-semibold">Marks</th>
                  <th className="py-2 text-right font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EDF0F7]">
                {problems.map((p) => (
                  <tr key={p._id}>
                    <td className="py-2.5 pr-3 font-bold text-[#20245B]">{p.title}</td>
                    <td className="py-2.5 pr-3">{p.difficulty}</td>
                    <td className="py-2.5 pr-3 text-slate-600">{p.topic}</td>
                    <td className="py-2.5 pr-3 tabular-nums text-slate-600">
                      {(p.sampleTestCases || []).length} sample · {(p.hiddenTestCases || []).length} hidden
                    </td>
                    <td className="py-2.5 pr-3 tabular-nums">{p.marks || 100}</td>
                    <td className="py-2.5 text-right">
                      <button type="button" onClick={() => deleteProblem(p._id)} className="rounded p-1.5 text-rose-600 hover:bg-rose-50" title="Delete problem">
                        <Trash2 size={14} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : tab === 'assessments' ? (
        <div className="space-y-4">
          <div className="flex justify-end">
            <button type="button" onClick={() => setAssessOpen(true)} className="inline-flex items-center gap-1.5 rounded-xl bg-[#20245B] px-4 py-2 text-xs font-bold text-white">
              <Plus size={14} /> Create Coding Assessment
            </button>
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            {assessments.length === 0 && (
              <div className="col-span-full rounded-2xl border border-dashed border-[#DCE3F5] bg-white p-10 text-center text-sm text-[#66739A]">
                No coding assessments created yet.
              </div>
            )}
            {assessments.map((a) => (
              <div key={a._id} className="rounded-2xl border border-[#DCE3F5] bg-white p-5">
                <h4 className="text-base font-bold text-[#20245B]">{a.title}</h4>
                <p className="mt-1 text-xs text-[#66739A]">
                  {[a.companyName || 'Campus Drive', a.difficulty, `${a.durationMinutes} min`, `${a.problemIds?.length || 0} problems`, `${a.totalAttempts || 0} attempts`].join(' · ')}
                </p>
                {a.description && <p className="mt-2 text-xs text-slate-600">{a.description}</p>}
                <button
                  type="button"
                  onClick={() => openResults(a._id)}
                  className="mt-4 inline-flex items-center gap-1.5 rounded-lg border border-[#DCE3F5] bg-[#F8FAFF] px-3 py-1.5 text-xs font-semibold text-[#3154B8]"
                >
                  <Eye size={13} /> View Results &amp; Activity Logs
                </button>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <CodingPerformancePanel scope="cohort" />
      )}

      <Modal isOpen={probOpen} onClose={() => setProbOpen(false)} title="Create Coding Problem" size="lg">
        <form onSubmit={createProblem} className="space-y-3 text-xs">
          <div className="grid gap-3 sm:grid-cols-3">
            <input required value={probForm.title} onChange={(e) => setProbForm({ ...probForm, title: e.target.value })} placeholder="Problem Title" className="rounded-lg border border-[#DCE3F5] p-2.5 sm:col-span-2" />
            <select value={probForm.difficulty} onChange={(e) => setProbForm({ ...probForm, difficulty: e.target.value })} className="rounded-lg border border-[#DCE3F5] p-2.5">
              <option>Easy</option><option>Medium</option><option>Hard</option>
            </select>
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <input value={probForm.topic} onChange={(e) => setProbForm({ ...probForm, topic: e.target.value })} placeholder="Topic (e.g. Arrays)" className="rounded-lg border border-[#DCE3F5] p-2.5" />
            <input type="number" value={probForm.marks} onChange={(e) => setProbForm({ ...probForm, marks: e.target.value })} placeholder="Marks" className="rounded-lg border border-[#DCE3F5] p-2.5" />
            <input type="number" value={probForm.timeLimitSec} onChange={(e) => setProbForm({ ...probForm, timeLimitSec: e.target.value })} placeholder="Time limit (s)" className="rounded-lg border border-[#DCE3F5] p-2.5" />
          </div>
          <textarea required rows={3} value={probForm.description} onChange={(e) => setProbForm({ ...probForm, description: e.target.value })} placeholder="Full problem description..." className="w-full rounded-lg border border-[#DCE3F5] p-2.5" />
          <div className="grid gap-3 sm:grid-cols-2">
            <textarea rows={2} value={probForm.sampleInput} onChange={(e) => setProbForm({ ...probForm, sampleInput: e.target.value })} placeholder="Public Sample Input (stdin)" className="rounded-lg border border-[#DCE3F5] p-2 font-mono" />
            <textarea rows={2} value={probForm.sampleExpected} onChange={(e) => setProbForm({ ...probForm, sampleExpected: e.target.value })} placeholder="Public Sample Expected Output" className="rounded-lg border border-[#DCE3F5] p-2 font-mono" />
            <textarea rows={2} value={probForm.hiddenInput} onChange={(e) => setProbForm({ ...probForm, hiddenInput: e.target.value })} placeholder="Hidden Test Input (server-only)" className="rounded-lg border border-[#DCE3F5] p-2 font-mono" />
            <textarea rows={2} value={probForm.hiddenExpected} onChange={(e) => setProbForm({ ...probForm, hiddenExpected: e.target.value })} placeholder="Hidden Expected Output (server-only)" className="rounded-lg border border-[#DCE3F5] p-2 font-mono" />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setProbOpen(false)} className="rounded-lg border border-[#DCE3F5] px-3 py-2">Cancel</button>
            <button type="submit" className="rounded-lg bg-[#20245B] px-4 py-2 font-bold text-white">Create Problem</button>
          </div>
        </form>
      </Modal>

      <Modal isOpen={assessOpen} onClose={() => setAssessOpen(false)} title="Create Coding Assessment" size="lg">
        <form onSubmit={createAssessment} className="space-y-3 text-xs">
          <div className="grid gap-3 sm:grid-cols-2">
            <input required value={assessForm.title} onChange={(e) => setAssessForm({ ...assessForm, title: e.target.value })} placeholder="Assessment Title" className="rounded-lg border border-[#DCE3F5] p-2.5" />
            <input value={assessForm.companyName} onChange={(e) => setAssessForm({ ...assessForm, companyName: e.target.value })} placeholder="Company / Drive Name" className="rounded-lg border border-[#DCE3F5] p-2.5" />
          </div>
          <textarea rows={2} value={assessForm.description} onChange={(e) => setAssessForm({ ...assessForm, description: e.target.value })} placeholder="Instructions for students..." className="w-full rounded-lg border border-[#DCE3F5] p-2.5" />
          <div className="grid gap-3 sm:grid-cols-3">
            <input type="number" min={5} max={300} value={assessForm.durationMinutes} onChange={(e) => setAssessForm({ ...assessForm, durationMinutes: e.target.value })} placeholder="Duration (min)" className="rounded-lg border border-[#DCE3F5] p-2.5" />
            <input type="number" min={1} max={50} value={assessForm.maxWarnings} onChange={(e) => setAssessForm({ ...assessForm, maxWarnings: e.target.value })} placeholder="Max Warnings" className="rounded-lg border border-[#DCE3F5] p-2.5" />
            <select value={assessForm.difficulty} onChange={(e) => setAssessForm({ ...assessForm, difficulty: e.target.value })} className="rounded-lg border border-[#DCE3F5] p-2.5">
              <option>Mixed</option><option>Easy</option><option>Medium</option><option>Hard</option>
            </select>
          </div>
          <div>
            <p className="mb-1.5 font-bold text-[#20245B]">Select Problems ({assessForm.problemIds.length} selected)</p>
            <div className="max-h-40 space-y-1 overflow-y-auto rounded-lg border border-[#DCE3F5] p-2">
              {problems.map((p) => (
                <label key={p._id} className="flex cursor-pointer items-center gap-2 rounded p-1.5 hover:bg-[#F4F6FC]">
                  <input type="checkbox" checked={assessForm.problemIds.includes(p._id)} onChange={() => toggleProblemPick(p._id)} />
                  <span className="font-semibold text-[#20245B]">{p.title}</span>
                  <span className="text-slate-500">({p.difficulty})</span>
                </label>
              ))}
            </div>
          </div>
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={assessForm.showResultsToStudent} onChange={(e) => setAssessForm({ ...assessForm, showResultsToStudent: e.target.checked })} />
            Show final score to students after submission
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setAssessOpen(false)} className="rounded-lg border border-[#DCE3F5] px-3 py-2">Cancel</button>
            <button type="submit" disabled={assessForm.problemIds.length === 0} className="rounded-lg bg-[#20245B] px-4 py-2 font-bold text-white disabled:opacity-40">Publish Assessment</button>
          </div>
        </form>
      </Modal>

      <Modal isOpen={Boolean(resultsData)} onClose={() => setResultsData(null)} title={resultsData ? `Results · ${resultsData.assessment?.title}` : 'Results'} size="lg">
        {resultsData && (
          <div className="space-y-4 text-xs">
            <p className="font-bold text-[#20245B]">Student Attempts ({resultsData.results?.length || 0})</p>
            {!resultsData.results?.length ? (
              <p className="text-slate-500">No students have started this assessment yet.</p>
            ) : (
              <table className="w-full text-left">
                <thead>
                  <tr className="border-b border-[#EDF0F7] text-[#66739A]">
                    <th className="py-1.5">Student</th>
                    <th className="py-1.5">Status</th>
                    <th className="py-1.5">Score</th>
                    <th className="py-1.5">Warnings</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EDF0F7]">
                  {resultsData.results.map((r) => (
                    <tr key={r._id}>
                      <td className="py-2 font-semibold text-[#20245B]">{r.studentName}</td>
                      <td className="py-2">{r.status}</td>
                      <td className="py-2 tabular-nums">{r.totalScore}/{r.maxScore} ({r.percentage}%)</td>
                      <td className="py-2 tabular-nums">{r.warningCount}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            <p className="font-bold text-[#20245B]">Recent Activity Logs ({resultsData.activityLogs?.length || 0})</p>
            <div className="max-h-48 space-y-1 overflow-y-auto rounded-lg bg-[#F8FAFF] p-3">
              {(resultsData.activityLogs || []).slice(0, 30).map((log) => (
                <p key={log._id} className="text-[11px] text-slate-600">
                  <span className="font-mono text-slate-400">{new Date(log.timestamp).toLocaleTimeString()}</span> · <strong>{log.eventType}</strong> · {log.detail}
                </p>
              ))}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
