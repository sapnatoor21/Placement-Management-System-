import React, { useEffect, useState } from 'react';
import { Bell, CalendarClock, CheckCircle2 } from 'lucide-react';
import { api } from '../../services/api';
import { useAuth } from '../../context/AuthContext';

export default function RemindersPage() {
  const { showToast } = useAuth();
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      setRows(await api.reminders.list());
    } catch (e) {
      showToast(e.message || 'Unable to load reminders.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const done = async (id) => {
    try {
      await api.reminders.update(id, { status: 'completed' });
      await load();
      showToast('Reminder marked as completed.', 'success');
    } catch (e) {
      showToast(e.message || 'Unable to update reminder.', 'error');
    }
  };

  return (
    <div className="space-y-5">
      <section className="rounded-2xl border border-[#DCE3F5] bg-white p-6">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#EEF0FF] text-[#3154B8]">
            <Bell size={18} />
          </div>
          <div>
            <h3 className="font-bold text-base text-[#20245B]">Placement Cell &amp; Recruiter Reminders</h3>
            <p className="text-xs text-[#66739A]">
              Official drive deadlines, interview reminders, and preparation alerts shared by the Placement Cell Admin and Recruiters.
            </p>
          </div>
        </div>
      </section>

      {loading ? (
        <div className="rounded-xl border border-[#DCE3F5] bg-white p-8 text-center text-xs text-[#66739A]">
          Loading reminders...
        </div>
      ) : rows.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#C9D5EC] bg-white p-12 text-center">
          <CalendarClock className="mx-auto h-8 w-8 text-slate-300" />
          <p className="mt-3 text-sm font-semibold text-[#20245B]">No active reminders</p>
          <p className="mt-1 text-xs text-[#66739A]">
            Reminders scheduled by Admin or Recruiters will appear here automatically.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {rows.map((r) => (
            <article
              key={r._id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#DCE3F5] bg-white p-4"
            >
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-bold text-sm text-[#20245B]">{r.title}</p>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                      r.status === 'completed'
                        ? 'bg-emerald-50 text-emerald-700'
                        : 'bg-amber-50 text-amber-800'
                    }`}
                  >
                    {r.status}
                  </span>
                  <span className="rounded-full bg-[#EEF0FF] px-2.5 py-0.5 text-[10px] font-bold uppercase text-[#3154B8]">
                    From {r.creatorRole === 'recruiter' ? r.companyName || 'Recruiter' : 'Admin'}
                  </span>
                </div>
                <p className="text-xs text-[#66739A]">
                  Due: {new Date(r.dueAt).toLocaleString()}
                  {r.creatorName ? ` · Sent by ${r.creatorName}` : ''}
                </p>
                {r.description && <p className="mt-1 text-xs text-slate-600">{r.description}</p>}
              </div>
              {r.status !== 'completed' && (
                <button
                  onClick={() => done(r._id)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#DCE3F5] bg-[#F5F6FF] px-3 py-2 text-xs font-semibold text-[#20245B] hover:border-[#3154B8] cursor-pointer"
                >
                  <CheckCircle2 size={14} className="text-emerald-600" /> Mark Done
                </button>
              )}
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
