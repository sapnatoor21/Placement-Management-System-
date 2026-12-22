import React, { useEffect, useState } from 'react';
import {
  BarChart,
  Bar,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import { Code2, CheckCircle2, Flame, Trophy, LoaderCircle, Eye } from 'lucide-react';
import { api } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { Modal } from '../common/Modal';

const COLORS = ['#16A34A', '#D97706', '#DC2626', '#3154B8'];

export const CodingPerformancePanel = ({ scope = '' }) => {
  const { showToast } = useAuth();
  const [analytics, setAnalytics] = useState(null);
  const [submissions, setSubmissions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [viewSub, setViewSub] = useState(null);

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      try {
        const [a, s] = await Promise.all([
          api.coding.getAnalytics(scope),
          api.coding.listSubmissions(),
        ]);
        if (!active) return;
        setAnalytics(a);
        setSubmissions(s);
      } catch (err) {
        if (active) showToast(err.message || 'Unable to load coding analytics.', 'error');
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    return () => { active = false; };
  }, [scope, showToast]);

  const openSubmission = async (subId) => {
    try {
      const res = await api.coding.getSubmission(subId);
      setViewSub(res.submission || null);
    } catch (err) {
      showToast(err.message || 'Could not load submission details.', 'error');
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center rounded-2xl border border-[#DCE3F5] bg-white py-14 text-sm text-[#66739A]">
        <LoaderCircle size={18} className="mr-2 animate-spin" /> Loading coding performance...
      </div>
    );
  }

  const a = analytics || {
    totalSubmissions: 0,
    acceptedCount: 0,
    failedCount: 0,
    acceptanceRate: 0,
    solvedCount: 0,
    totalProblems: 0,
    streakDays: 0,
    difficultyBreakdown: [],
    languageBreakdown: [],
    assessmentStats: { attempted: 0, completed: 0, avgPercentage: 0 },
  };

  return (
    <div className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-[#DCE3F5] bg-white p-4">
          <p className="flex items-center gap-1.5 text-xs font-semibold text-[#66739A]"><CheckCircle2 size={14} className="text-emerald-600" /> Problems Solved</p>
          <p className="mt-2 text-2xl font-extrabold tabular-nums text-[#20245B]">{a.solvedCount} / {a.totalProblems}</p>
        </div>
        <div className="rounded-2xl border border-[#DCE3F5] bg-white p-4">
          <p className="flex items-center gap-1.5 text-xs font-semibold text-[#66739A]"><Code2 size={14} className="text-[#3154B8]" /> Acceptance Rate</p>
          <p className="mt-2 text-2xl font-extrabold tabular-nums text-[#20245B]">{a.acceptanceRate}%</p>
          <p className="text-[11px] tabular-nums text-slate-500">{a.acceptedCount} accepted · {a.failedCount} non-accepted</p>
        </div>
        <div className="rounded-2xl border border-[#DCE3F5] bg-white p-4">
          <p className="flex items-center gap-1.5 text-xs font-semibold text-[#66739A]"><Flame size={14} className="text-amber-600" /> Coding Streak</p>
          <p className="mt-2 text-2xl font-extrabold tabular-nums text-[#20245B]">{a.streakDays} day{a.streakDays === 1 ? '' : 's'}</p>
        </div>
        <div className="rounded-2xl border border-[#DCE3F5] bg-white p-4">
          <p className="flex items-center gap-1.5 text-xs font-semibold text-[#66739A]"><Trophy size={14} className="text-[#3154B8]" /> Assessments Avg</p>
          <p className="mt-2 text-2xl font-extrabold tabular-nums text-[#20245B]">{a.assessmentStats?.avgPercentage || 0}%</p>
          <p className="text-[11px] tabular-nums text-slate-500">{a.assessmentStats?.completed || 0} completed</p>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-2xl border border-[#DCE3F5] bg-white p-5">
          <h4 className="text-sm font-bold text-[#20245B]">Solved by Difficulty</h4>
          <div className="mt-3 h-56">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={a.difficultyBreakdown || []} dataKey="value" nameKey="name" cx="50%" cy="50%" innerRadius={48} outerRadius={80} label>
                  {(a.difficultyBreakdown || []).map((_, idx) => (
                    <Cell key={idx} fill={COLORS[idx % COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-2xl border border-[#DCE3F5] bg-white p-5">
          <h4 className="text-sm font-bold text-[#20245B]">Submissions by Language</h4>
          <div className="mt-3 h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={a.languageBreakdown || []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E5EAF8" />
                <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                <Tooltip />
                <Bar dataKey="count" fill="#3154B8" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      <div className="rounded-2xl border border-[#DCE3F5] bg-white p-5">
        <h4 className="text-sm font-bold text-[#20245B]">Recent Submissions ({submissions.length})</h4>
        {submissions.length === 0 ? (
          <p className="mt-3 text-xs text-slate-500">No submissions recorded yet. Solve and submit a problem in the Problems &amp; Editor tab to populate your history.</p>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#EDF0F7] text-[#66739A]">
                  <th className="py-2 pr-3 font-semibold">Problem</th>
                  <th className="py-2 pr-3 font-semibold">Language</th>
                  <th className="py-2 pr-3 font-semibold">Verdict</th>
                  <th className="py-2 pr-3 font-semibold">Tests</th>
                  <th className="py-2 pr-3 font-semibold">Time</th>
                  <th className="py-2 pr-3 font-semibold">Submitted</th>
                  <th className="py-2 font-semibold text-right">Code</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EDF0F7]">
                {submissions.map((s) => (
                  <tr key={s._id} className="hover:bg-[#F8FAFF]">
                    <td className="py-2.5 pr-3 font-semibold text-[#20245B]">{s.problemTitle || s.problemId}</td>
                    <td className="py-2.5 pr-3 uppercase text-slate-600">{s.language}</td>
                    <td className={`py-2.5 pr-3 font-bold ${s.verdict === 'Accepted' ? 'text-emerald-700' : 'text-rose-700'}`}>{s.verdict}</td>
                    <td className="py-2.5 pr-3 tabular-nums text-slate-600">{s.passedCount}/{s.totalCount}</td>
                    <td className="py-2.5 pr-3 tabular-nums text-slate-600">{s.time || '—'}</td>
                    <td className="py-2.5 pr-3 tabular-nums text-slate-500">{s.createdAt ? new Date(s.createdAt).toLocaleString() : '—'}</td>
                    <td className="py-2.5 text-right">
                      <button
                        type="button"
                        onClick={() => openSubmission(s._id)}
                        className="inline-flex items-center gap-1 rounded-lg border border-[#DCE3F5] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#3154B8] hover:bg-[#EEF2FF]"
                      >
                        <Eye size={12} /> View
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <Modal isOpen={Boolean(viewSub)} onClose={() => setViewSub(null)} title={viewSub ? `Submission · ${viewSub.problemTitle}` : 'Submission'} size="lg">
        {viewSub && (
          <div className="space-y-3 text-xs">
            <p className="font-semibold text-[#20245B]">
              {viewSub.language?.toUpperCase()} · <span className={viewSub.verdict === 'Accepted' ? 'text-emerald-700' : 'text-rose-700'}>{viewSub.verdict}</span> · {viewSub.passedCount}/{viewSub.totalCount} tests · Score {viewSub.score}
            </p>
            <pre className="max-h-96 overflow-auto rounded-xl bg-[#16193B] p-4 font-mono text-[11px] leading-relaxed text-slate-100">
              {viewSub.sourceCode}
            </pre>
            {viewSub.compileOutput && (
              <pre className="overflow-auto rounded-lg border border-amber-200 bg-amber-50 p-3 font-mono text-[11px] text-amber-900">{viewSub.compileOutput}</pre>
            )}
            {viewSub.stderr && (
              <pre className="overflow-auto rounded-lg border border-rose-200 bg-rose-50 p-3 font-mono text-[11px] text-rose-900">{viewSub.stderr}</pre>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
};
