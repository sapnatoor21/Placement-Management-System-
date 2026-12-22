import React, { useEffect, useState } from 'react';
import { Bell, Trash2, CheckCircle2, CalendarClock } from 'lucide-react';
import { api } from '../../services/api';
import { useAuth } from '../../context/AuthContext';

export default function ManageRemindersPage() {
  const { user, showToast } = useAuth();
  const [rows, setRows] = useState([]);
  const [students, setStudents] = useState([]);
  const [title, setTitle] = useState('');
  const [dueAt, setDueAt] = useState('');
  const [description, setDescription] = useState('');
  const [targetStudentId, setTargetStudentId] = useState('all');
  const [busy, setBusy] = useState(false);

  const load = async () => {
    try {
      const [remindersList, recipientsList] = await Promise.all([
        api.reminders.list(),
        api.staffMail.getRecipients().catch(() => []),
      ]);
      setRows(remindersList);
      setStudents(recipientsList);
    } catch (e) {
      showToast(e.message || 'Unable to load reminders.', 'error');
    }
  };

  useEffect(() => {
    load();
  }, []);

  const add = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await api.reminders.create({
        title,
        dueAt,
        description,
        targetStudentId,
      });
      setTitle('');
      setDueAt('');
      setDescription('');
      setTargetStudentId('all');
      await load();
      showToast('Reminder published to student dashboard.', 'success');
    } catch (err) {
      showToast(err.message || 'Unable to create reminder.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const markComplete = async (id) => {
    try {
      await api.reminders.update(id, { status: 'completed' });
      await load();
      showToast('Reminder marked as completed.', 'success');
    } catch (e) {
      showToast(e.message || 'Unable to update reminder.', 'error');
    }
  };

  const remove = async (id) => {
    try {
      await api.reminders.remove(id);
      await load();
      showToast('Reminder deleted.', 'success');
    } catch (e) {
      showToast(e.message || 'Unable to delete reminder.', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-[#DCE3F5] bg-white p-6 shadow-xs">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#EEF0FF] text-[#3154B8]">
            <Bell size={18} />
          </div>
          <div>
            <h3 className="font-bold text-base text-[#20245B]">Create Student Reminder</h3>
            <p className="text-xs text-[#66739A]">
              Reminders created here appear immediately on the Student Dashboard under Reminders and in student notification bells.
            </p>
          </div>
        </div>

        <form onSubmit={add} className="mt-5 grid gap-3 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-semibold text-[#252B63] mb-1">Reminder Title *</label>
            <input
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Resume submission deadline for TCS Drive"
              className="w-full rounded-xl border border-[#DCE3F5] bg-[#F5F6FF] p-3 text-sm text-[#252B63]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#252B63] mb-1">Due Date &amp; Time *</label>
            <input
              required
              type="datetime-local"
              value={dueAt}
              onChange={(e) => setDueAt(e.target.value)}
              className="w-full rounded-xl border border-[#DCE3F5] bg-[#F5F6FF] p-3 text-sm text-[#252B63]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#252B63] mb-1">Target Students</label>
            <select
              value={targetStudentId}
              onChange={(e) => setTargetStudentId(e.target.value)}
              className="w-full rounded-xl border border-[#DCE3F5] bg-[#F5F6FF] p-3 text-sm text-[#252B63]"
            >
              <option value="all">All Students</option>
              {students.map((s) => (
                <option key={s._id || s.id} value={s._id || s.id}>
                  {s.name} ({s.email})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#252B63] mb-1">Notes / Instructions (optional)</label>
            <input
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Add venue, link, or preparation instructions"
              className="w-full rounded-xl border border-[#DCE3F5] bg-[#F5F6FF] p-3 text-sm text-[#252B63]"
            />
          </div>
          <button
            disabled={busy}
            className="rounded-xl bg-[#20245B] hover:bg-[#3154B8] px-4 py-3 text-sm font-semibold text-white transition-colors sm:col-span-2 disabled:opacity-60 cursor-pointer"
          >
            {busy ? 'Publishing Reminder…' : 'Send Reminder to Students'}
          </button>
        </form>
      </section>

      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="font-bold text-sm text-[#20245B]">
            Published Reminders ({rows.length})
          </h3>
          <span className="text-xs text-[#66739A]">
            Signed in as {user?.role === 'admin' ? 'Administrator' : user?.companyName || 'Recruiter'}
          </span>
        </div>

        {rows.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[#C9D5EC] bg-white p-10 text-center">
            <CalendarClock className="mx-auto h-8 w-8 text-slate-300" />
            <p className="mt-3 text-sm font-semibold text-[#20245B]">No reminders created yet</p>
            <p className="mt-1 text-xs text-[#66739A]">
              Create a reminder above and it will automatically appear in the Student Dashboard.
            </p>
          </div>
        ) : (
          <div className="space-y-2.5">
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
                          : 'bg-blue-50 text-[#3154B8]'
                      }`}
                    >
                      {r.status}
                    </span>
                    <span className="rounded-full bg-[#F5F6FF] px-2.5 py-0.5 text-[10px] font-semibold text-[#66739A]">
                      {r.targetAudience === 'student' ? 'Specific Student' : 'All Students'}
                    </span>
                  </div>
                  <p className="text-xs text-[#66739A]">
                    Due: {new Date(r.dueAt).toLocaleString()} · By {r.creatorName || r.creatorRole}
                    {r.companyName ? ` (${r.companyName})` : ''}
                  </p>
                  {r.description && <p className="text-xs text-slate-600">{r.description}</p>}
                </div>
                <div className="flex items-center gap-2">
                  {r.status !== 'completed' && (
                    <button
                      onClick={() => markComplete(r._id)}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#DCE3F5] px-3 py-2 text-xs font-semibold text-[#252B63] hover:bg-[#F5F6FF]"
                    >
                      <CheckCircle2 size={14} className="text-emerald-600" /> Complete
                    </button>
                  )}
                  <button
                    onClick={() => remove(r._id)}
                    aria-label="Delete reminder"
                    className="rounded-lg border border-rose-200 px-3 py-2 text-rose-600 hover:bg-rose-50"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
