import React, { useEffect, useMemo, useState } from 'react';
import { Mail, RefreshCw, Send, Search, CheckCircle2, AlertCircle, ShieldAlert } from 'lucide-react';
import { api } from '../../services/api';
import { useAuth } from '../../context/AuthContext';

export default function StaffEmailPage() {
  const { user, showToast } = useAuth();
  const [students, setStudents] = useState([]);
  const [history, setHistory] = useState([]);
  const [mailStatus, setMailStatus] = useState(null);
  const [selected, setSelected] = useState([]);
  const [search, setSearch] = useState('');
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [result, setResult] = useState(null);

  const load = async () => {
    setLoading(true);
    try {
      const [rows, logs, status] = await Promise.all([
        api.staffMail.getRecipients(),
        api.staffMail.getHistory(),
        api.staffMail.getStatus().catch(() => null),
      ]);
      setStudents(rows);
      setHistory(logs);
      if (status) setMailStatus(status);
    } catch (e) {
      showToast(e.message || 'Unable to load email workspace.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const visible = useMemo(
    () => students.filter((s) => `${s.name} ${s.email} ${s.course || ''}`.toLowerCase().includes(search.toLowerCase())),
    [students, search]
  );

  const toggle = (id) =>
    setSelected((current) => (current.includes(id) ? current.filter((x) => x !== id) : [...current, id]));

  const toggleVisible = () => {
    const ids = visible.map((s) => s._id);
    const all = ids.length && ids.every((id) => selected.includes(id));
    setSelected((current) => (all ? current.filter((id) => !ids.includes(id)) : [...new Set([...current, ...ids])]));
  };

  const send = async (e) => {
    e.preventDefault();
    if (!selected.length) return showToast('Select at least one student.', 'error');
    setSending(true);
    setResult(null);
    try {
      const r = await api.staffMail.send({ recipientIds: selected, subject, body });
      setResult({ ok: true, ...r });
      setSubject('');
      setBody('');
      setSelected([]);
      showToast(r.message || 'Email sending completed.', r.failed ? 'warning' : 'success');
      await load();
    } catch (err) {
      const message = err.message || 'Email could not be sent.';
      setResult({ ok: false, message, sent: 0, failed: selected.length });
      showToast(message, 'error');
      await load();
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="space-y-6">
      {mailStatus && (
        <div
          className={`flex flex-col gap-3 rounded-2xl border p-4 sm:flex-row sm:items-center sm:justify-between ${
            mailStatus.verified
              ? 'border-emerald-200 bg-emerald-50/70 text-emerald-900'
              : 'border-amber-200 bg-amber-50/80 text-amber-900'
          }`}
        >
          <div className="flex items-start gap-3">
            {mailStatus.verified ? (
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
            ) : (
              <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
            )}
            <div className="text-xs sm:text-sm">
              <p className="font-bold">
                {mailStatus.verified
                  ? `Email delivery active (${mailStatus.provider || 'SMTP'})`
                  : 'Email delivery not configured on server'}
              </p>
              <p className="mt-0.5 opacity-90">{mailStatus.message}</p>
              {!mailStatus.verified && (
                <p className="mt-1 text-[11px] opacity-80">
                  Set <code className="rounded bg-amber-100 px-1 py-0.5">SMTP_HOST</code>,{' '}
                  <code className="rounded bg-amber-100 px-1 py-0.5">SMTP_USER</code>,{' '}
                  <code className="rounded bg-amber-100 px-1 py-0.5">SMTP_PASS</code>, and{' '}
                  <code className="rounded bg-amber-100 px-1 py-0.5">MAIL_FROM</code> (or{' '}
                  <code className="rounded bg-amber-100 px-1 py-0.5">RESEND_API_KEY</code>) in{' '}
                  <code className="rounded bg-amber-100 px-1 py-0.5">server/.env</code> to send real emails.
                </p>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={load}
            className="inline-flex shrink-0 items-center gap-1.5 self-start rounded-lg border border-current/20 bg-white/80 px-3 py-1.5 text-xs font-semibold hover:bg-white sm:self-center"
          >
            <RefreshCw size={13} /> Check Status
          </button>
        </div>
      )}

      <section className="rounded-2xl border border-[#DCE8F7] bg-white p-5 sm:p-7">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-[#0D6EFD]">Official Communication</p>
            <h2 className="mt-1 text-xl font-bold text-[#16345C]">Email Students</h2>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-[#6B85A8]">
              Send an individual email to selected students. Sent and failed messages are recorded in email history.
            </p>
          </div>
          <button
            onClick={load}
            className="inline-flex items-center justify-center gap-2 rounded-lg border border-[#DCE8F7] px-3 py-2 text-sm font-semibold text-[#2563EB]"
          >
            <RefreshCw size={15} /> Refresh
          </button>
        </div>
        <div className="mt-5 grid gap-5 lg:grid-cols-[.95fr_1.05fr]">
          <div className="min-w-0">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <h3 className="text-sm font-bold text-[#16345C]">Recipients ({selected.length} selected)</h3>
              <button type="button" onClick={toggleVisible} className="text-left text-xs font-semibold text-[#2563EB]">
                Select / deselect visible
              </button>
            </div>
            <label className="relative mt-3 block">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search student name, email or course"
                className="w-full rounded-xl border border-[#DCE8F7] py-3 pl-9 pr-3 text-sm outline-none focus:border-[#2563EB]"
              />
            </label>
            <div className="mt-3 max-h-[360px] space-y-2 overflow-y-auto rounded-xl border border-[#DCE8F7] p-2">
              {loading ? (
                <p className="p-5 text-center text-sm text-slate-500">Loading eligible students…</p>
              ) : visible.length ? (
                visible.map((student) => (
                  <label key={student._id} className="flex cursor-pointer items-start gap-3 rounded-lg p-3 hover:bg-[#F3F7FC]">
                    <input
                      type="checkbox"
                      checked={selected.includes(student._id)}
                      onChange={() => toggle(student._id)}
                      className="mt-1 h-4 w-4 accent-[#0D6EFD]"
                    />
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-semibold text-[#16345C]">{student.name}</span>
                      <span className="block break-all text-xs text-[#6B85A8]">{student.email}</span>
                      <span className="mt-0.5 block text-[11px] text-[#8AA0BE]">
                        {student.course || 'Course not set'}
                        {student.semester ? ` · ${student.semester}` : ''}
                      </span>
                    </span>
                  </label>
                ))
              ) : (
                <p className="p-5 text-center text-sm text-slate-500">No eligible students found.</p>
              )}
            </div>
            <p className="mt-2 text-[11px] leading-5 text-[#8AA0BE]">
              {user?.role === 'admin'
                ? 'Admin can email all active student accounts.'
                : 'Recruiter can email only students who applied to drives managed by their company account.'}{' '}
              Maximum 50 recipients per send.
            </p>
          </div>
          <form onSubmit={send} className="space-y-3">
            <h3 className="text-sm font-bold text-[#16345C]">Compose message</h3>
            <label className="block text-xs font-semibold text-[#16345C]">
              Subject
              <input
                required
                maxLength={180}
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="Enter email subject"
                className="mt-1 w-full rounded-xl border border-[#DCE8F7] px-3 py-3 text-sm outline-none focus:border-[#2563EB]"
              />
            </label>
            <label className="block text-xs font-semibold text-[#16345C]">
              Message
              <textarea
                required
                minLength={2}
                maxLength={10000}
                rows={10}
                value={body}
                onChange={(e) => setBody(e.target.value)}
                placeholder="Write your official message to students…"
                className="mt-1 w-full rounded-xl border border-[#DCE8F7] px-3 py-3 text-sm leading-6 outline-none focus:border-[#2563EB]"
              />
            </label>
            <button
              type="submit"
              disabled={sending || loading || !selected.length}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#102B50] px-4 py-3 text-sm font-semibold text-white disabled:opacity-50"
            >
              {sending ? (
                'Sending emails…'
              ) : (
                <>
                  <Send size={15} /> Send to {selected.length} student(s)
                </>
              )}
            </button>
            {result && (
              <div
                className={`rounded-xl border p-3 text-sm ${
                  result.ok === false
                    ? 'border-rose-200 bg-rose-50 text-rose-900'
                    : 'border-[#DCE8F7] bg-[#F3F7FC] text-[#16345C]'
                }`}
              >
                <p className="font-semibold">{result.message}</p>
                <p className="mt-1 text-xs opacity-80">
                  Sent: {result.sent ?? 0} · Failed: {result.failed ?? 0}
                </p>
              </div>
            )}
          </form>
        </div>
      </section>

      <section className="rounded-2xl border border-[#DCE8F7] bg-white p-5 sm:p-7">
        <h2 className="text-lg font-bold text-[#16345C]">Email History</h2>
        <p className="mt-1 text-sm text-[#6B85A8]">Previously sent and failed messages.</p>
        <div className="mt-4 space-y-3">
          {history.length ? (
            history.map((item) => (
              <article
                key={item._id}
                className="flex flex-col gap-2 rounded-xl border border-[#DCE8F7] p-4 sm:flex-row sm:items-start sm:justify-between"
              >
                <div className="min-w-0">
                  <p className="break-words text-sm font-semibold text-[#16345C]">{item.subject}</p>
                  <p className="mt-1 break-all text-xs text-[#6B85A8]">
                    To: {item.recipientName || item.recipientEmail} · {item.recipientEmail}
                  </p>
                  <p className="mt-1 line-clamp-2 whitespace-pre-wrap text-xs text-[#8AA0BE]">{item.body}</p>
                  {item.errorMessage && (
                    <p className="mt-1 text-xs font-medium text-rose-600">{item.errorMessage}</p>
                  )}
                  <p className="mt-2 text-[11px] text-[#8AA0BE]">{new Date(item.createdAt).toLocaleString()}</p>
                </div>
                <span
                  className={`inline-flex shrink-0 items-center gap-1 self-start rounded-full px-2.5 py-1 text-[11px] font-bold ${
                    item.status === 'sent' ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'
                  }`}
                >
                  {item.status === 'sent' ? <CheckCircle2 size={12} /> : <AlertCircle size={12} />} {item.status}
                </span>
              </article>
            ))
          ) : (
            <div className="rounded-xl border border-dashed border-[#DCE8F7] p-8 text-center text-sm text-[#8AA0BE]">
              <Mail className="mx-auto mb-2" />
              No email history yet.
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
