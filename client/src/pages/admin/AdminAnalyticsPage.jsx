import React, { useEffect, useState } from 'react';
import { Download } from 'lucide-react';
import { api } from '../../services/api';

export const AdminAnalyticsPage = () => {
  const [data, setData] = useState(null);
  const [placements, setPlacements] = useState({ records: [], courseWise: [], companyWise: [] });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const [stats, placeData] = await Promise.all([
        api.admin.getAnalytics(),
        api.admin.getPlacements().catch(() => ({ records: [], courseWise: [], companyWise: [] })),
      ]);
      setData(stats);
      setPlacements({
        records: placeData?.records || [],
        courseWise: placeData?.courseWise || [],
        companyWise: placeData?.companyWise || [],
      });
    } catch (e) {
      setError(e.message || 'Unable to load placement analytics.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const exportPlacementsCsv = () => {
    const header = ['Student Name', 'Email', 'Enrollment', 'Course', 'Semester', 'CGPA', 'Company', 'Role', 'Package', 'Location', 'Selected Date', 'Demo Data'];
    const rows = placements.records.map((r) => [
      r.studentName,
      r.studentEmail,
      r.enrollmentNumber,
      r.course,
      r.semester,
      r.cgpa ?? '',
      r.companyName,
      r.jobRole,
      r.package,
      r.location,
      r.selectedAt ? new Date(r.selectedAt).toLocaleDateString() : '',
      r.isDemoData ? 'DEMO/SAMPLE' : 'Live',
    ]);
    const csv = [header, ...rows].map((row) => row.map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'placement_records.csv';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const statuses = data?.byStatus || [];
  const companies = data?.topCompanies || [];
  const cards = [
    ['Registered Students', data?.totalStudents],
    ['Corporate Partners', data?.totalRecruiters],
    ['Placement Drives', data?.totalDrives],
    ['Total Applications', data?.totalApplications],
  ];

  return (
    <div className="space-y-7">
      <header className="border-b border-[#DCE3F5] pb-5 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-[#3154B8]">Institutional Metrics</p>
          <h2 className="mt-1 text-2xl font-bold text-[#20245B]">Placement Records, Analytics &amp; Reports</h2>
          <p className="mt-2 text-sm text-[#66739A]">
            Calculated from live MongoDB records. Demo/sample selections are explicitly marked.
          </p>
        </div>
        <button
          type="button"
          onClick={exportPlacementsCsv}
          className="px-4 py-2 rounded-xl bg-[#20245B] text-white text-xs font-semibold flex items-center gap-1.5"
        >
          <Download className="w-4 h-4" /> Export Placement Records CSV
        </button>
      </header>

      {loading ? (
        <p className="rounded-xl border border-[#DCE3F5] bg-white p-5 text-sm text-[#66739A]">Loading analytics…</p>
      ) : error ? (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-5 text-sm text-rose-700">
          {error}<button onClick={load} className="ml-3 font-bold underline">Retry</button>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {cards.map(([label, value]) => (
              <div key={label} className="rounded-xl border border-[#DCE3F5] bg-white p-5">
                <p className="text-xs font-semibold text-[#66739A]">{label}</p>
                <p className="mt-2 text-3xl font-extrabold text-[#20245B]">{Number(value || 0).toLocaleString()}</p>
              </div>
            ))}
          </div>

          <div className="grid md:grid-cols-2 gap-5">
            <section className="rounded-2xl border border-[#DCE3F5] bg-white p-5">
              <h3 className="font-bold text-[#20245B]">Applications by Status</h3>
              {statuses.length ? (
                <div className="mt-4 space-y-3">
                  {statuses.map((row) => (
                    <div key={row._id} className="flex items-center justify-between border-b border-[#DCE3F5] pb-2 text-sm">
                      <span className="text-[#252B63]">{row._id}</span>
                      <b className="text-[#3154B8]">{row.count}</b>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="mt-4 text-sm text-[#66739A]">No application records available.</p>
              )}
            </section>
            <section className="rounded-2xl border border-[#DCE3F5] bg-white p-5">
              <h3 className="font-bold text-[#20245B]">Companies by Application Volume</h3>
              {companies.length ? (
                <div className="mt-4 space-y-3">
                  {companies.map((row, i) => (
                    <div key={`${row.name}-${i}`} className="flex items-center justify-between border-b border-[#DCE3F5] pb-2 text-sm">
                      <span className="text-[#252B63]">{row.name}</span>
                      <b className="text-[#3154B8]">{row.count}</b>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="mt-4 text-sm text-[#66739A]">No company application data available.</p>
              )}
            </section>
          </div>

          <div className="grid md:grid-cols-2 gap-5">
            <section className="rounded-2xl border border-[#DCE3F5] bg-white p-5">
              <h3 className="font-bold text-[#20245B]">Course-Wise Selections</h3>
              {placements.courseWise.length ? (
                <div className="mt-3 space-y-2 text-sm">
                  {placements.courseWise.map((c) => (
                    <div key={c.course} className="flex justify-between border-b border-[#DCE3F5] pb-1.5">
                      <span>{c.course}</span><b className="text-emerald-700">{c.count}</b>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="mt-3 text-xs text-[#66739A]">No selections recorded yet.</p>
              )}
            </section>
            <section className="rounded-2xl border border-[#DCE3F5] bg-white p-5">
              <h3 className="font-bold text-[#20245B]">Company-Wise Selections</h3>
              {placements.companyWise.length ? (
                <div className="mt-3 space-y-2 text-sm">
                  {placements.companyWise.map((c) => (
                    <div key={c.company} className="flex justify-between border-b border-[#DCE3F5] pb-1.5">
                      <span>{c.company}</span><b className="text-emerald-700">{c.count}</b>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="mt-3 text-xs text-[#66739A]">No selections recorded yet.</p>
              )}
            </section>
          </div>

          <section className="rounded-2xl border border-[#DCE3F5] bg-white overflow-hidden">
            <div className="p-5 border-b border-[#DCE3F5]">
              <h3 className="font-bold text-[#20245B]">Selection &amp; Placement Records ({placements.records.length})</h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#F5F6FF] border-b border-[#DCE3F5] text-[#66739A] uppercase text-[10px] font-bold">
                  <tr>
                    <th className="px-5 py-3">Student</th>
                    <th className="px-5 py-3">Course</th>
                    <th className="px-5 py-3">Company</th>
                    <th className="px-5 py-3">Role</th>
                    <th className="px-5 py-3">Package</th>
                    <th className="px-5 py-3">Tag</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#DCE3F5]">
                  {placements.records.map((r) => (
                    <tr key={r.id}>
                      <td className="px-5 py-3"><p className="font-bold text-[#20245B]">{r.studentName}</p><p className="text-[11px] text-[#66739A]">{r.enrollmentNumber || r.studentEmail}</p></td>
                      <td className="px-5 py-3">{r.course}</td>
                      <td className="px-5 py-3 font-semibold">{r.companyName}</td>
                      <td className="px-5 py-3">{r.jobRole}</td>
                      <td className="px-5 py-3">{r.package || '—'}</td>
                      <td className="px-5 py-3">
                        {r.isDemoData ? (
                          <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">DEMO / SAMPLE</span>
                        ) : (
                          <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700">Live</span>
                        )}
                      </td>
                    </tr>
                  ))}
                  {!placements.records.length && (
                    <tr><td colSpan={6} className="px-5 py-8 text-center text-[#66739A]">No student selection records yet.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>

          <p className="text-xs text-[#66739A]">
            Selected applications: {data?.selectedCount || 0} · Current selection-to-student ratio: {data?.placementRate || 0}% (not an audited institutional placement rate).
          </p>
        </>
      )}
    </div>
  );
};
