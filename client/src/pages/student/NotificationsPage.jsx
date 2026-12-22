import React, { useCallback, useEffect, useState } from 'react';
import {
  Bell,
  CheckCheck,
  CheckCircle2,
  Clock,
  History,
  LoaderCircle,
  Search,
  Trash2,
} from 'lucide-react';
import { api } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { io } from 'socket.io-client';

const CATEGORY_OPTIONS = [
  { value: 'all', label: 'All Categories' },
  { value: 'general', label: 'General' },
  { value: 'application', label: 'Applications' },
  { value: 'interview', label: 'Interviews' },
  { value: 'assessment', label: 'Assessments' },
  { value: 'skillproof', label: 'SkillProof' },
  { value: 'resume', label: 'Resume' },
  { value: 'announcement', label: 'Announcements' },
];

const PAGE_LIMIT = 20;

export const NotificationsPage = () => {
  const { showToast } = useAuth();
  const [items, setItems] = useState([]);
  const [counts, setCounts] = useState({ total: 0, unread: 0, read: 0 });
  const [statusTab, setStatusTab] = useState('all'); // 'all' | 'unread' | 'read'
  const [category, setCategory] = useState('all');
  const [searchInput, setSearchInput] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [busyMarkAll, setBusyMarkAll] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const t = setTimeout(() => {
      setSearchTerm(searchInput.trim());
      setPage(1);
    }, 250);
    return () => clearTimeout(t);
  }, [searchInput]);

  const loadNotifications = useCallback(
    async ({ targetPage = 1, append = false } = {}) => {
      if (append) setLoadingMore(true);
      else setLoading(true);
      setError('');
      try {
        const res = await api.notifications.getHistory({
          status: statusTab,
          category,
          search: searchTerm,
          page: targetPage,
          limit: PAGE_LIMIT,
        });
        const list = Array.isArray(res?.notifications) ? res.notifications : [];
        setItems((prev) => {
          if (!append) return list;
          const seen = new Set(prev.map((n) => String(n._id || n.id)));
          return [...prev, ...list.filter((n) => !seen.has(String(n._id || n.id)))];
        });
        setCounts({
          total: Number(res?.totalCount ?? list.length),
          unread: Number(res?.unreadCount ?? list.filter((n) => !n.isRead).length),
          read: Number(
            res?.readCount ??
              Math.max(0, Number(res?.totalCount ?? list.length) - Number(res?.unreadCount ?? 0))
          ),
        });
        setPage(Number(res?.page ?? targetPage));
        setHasMore(Boolean(res?.hasMore));
      } catch (e) {
        setError(e.message || 'Unable to load notifications.');
      } finally {
        setLoading(false);
        setLoadingMore(false);
      }
    },
    [statusTab, category, searchTerm]
  );

  useEffect(() => {
    loadNotifications({ targetPage: 1, append: false });
  }, [loadNotifications]);

  useEffect(() => {
    const token = localStorage.getItem('kmv_placement_auth_token');
    const apiUrl = import.meta.env.VITE_API_URL
      ? import.meta.env.VITE_API_URL.replace(/\/api\/?$/, '')
      : window.location.origin;
    if (!token) return undefined;
    const socket = io(apiUrl, { auth: { token }, transports: ['websocket', 'polling'], reconnection: true });
    socket.on('notification:new', (notification) => {
      setCounts((prev) => ({ ...prev, total: prev.total + 1, unread: prev.unread + 1 }));
      if (statusTab !== 'read') {
        setItems((prev) => [
          notification,
          ...prev.filter((item) => String(item._id || item.id) !== String(notification._id || notification.id)),
        ]);
      }
    });
    socket.on('application:updated', () => loadNotifications({ targetPage: 1, append: false }));
    return () => socket.disconnect();
  }, [statusTab, loadNotifications]);

  const markAll = async () => {
    setBusyMarkAll(true);
    try {
      await api.notifications.markAllRead();
      showToast('All notifications marked as read and kept in your Notification History.', 'success');
      await loadNotifications({ targetPage: 1, append: false });
    } catch (e) {
      showToast(e.message || 'Unable to mark notifications as read.', 'error');
    } finally {
      setBusyMarkAll(false);
    }
  };

  const markRead = async (id) => {
    try {
      const res = await api.notifications.markRead(id);
      const readAt = res?.notification?.readAt || new Date().toISOString();
      setCounts((prev) => ({
        ...prev,
        unread: Math.max(0, prev.unread - 1),
        read: prev.read + 1,
      }));
      if (statusTab === 'unread') {
        setItems((prev) => prev.filter((n) => String(n._id || n.id) !== String(id)));
      } else {
        setItems((prev) =>
          prev.map((n) =>
            String(n._id || n.id) === String(id) ? { ...n, isRead: true, readAt } : n
          )
        );
      }
    } catch (e) {
      showToast(e.message || 'Unable to update notification.', 'error');
    }
  };

  const remove = async (item) => {
    const id = item._id || item.id;
    try {
      await api.notifications.remove(id);
      setItems((prev) => prev.filter((n) => String(n._id || n.id) !== String(id)));
      setCounts((prev) => ({
        total: Math.max(0, prev.total - 1),
        unread: item.isRead ? prev.unread : Math.max(0, prev.unread - 1),
        read: item.isRead ? Math.max(0, prev.read - 1) : prev.read,
      }));
      showToast('Notification deleted.', 'info');
    } catch (e) {
      showToast(e.message || 'Unable to delete notification.', 'error');
    }
  };

  return (
    <div className="space-y-5">
      {/* Header & Summary */}
      <div className="flex flex-col gap-3 rounded-2xl border border-[#DCE3F5] bg-white p-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-extrabold text-[#20245B]">Notifications &amp; History</h2>
          <p className="mt-1 text-xs text-[#66739A]">
            Marking notifications as read never deletes them — older alerts stay permanently accessible in your{' '}
            <b className="text-[#20245B]">Notification History</b>.
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
            <span className="rounded-lg border border-[#DCE3F5] bg-[#F8FAFF] px-2.5 py-1 font-bold tabular-nums text-[#20245B]">
              Total: {counts.total}
            </span>
            <span className="rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1 font-bold tabular-nums text-[#3154B8]">
              Unread: {counts.unread}
            </span>
            <span className="rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 font-bold tabular-nums text-emerald-800">
              History (Read): {counts.read}
            </span>
          </div>
        </div>
        <button
          type="button"
          onClick={markAll}
          disabled={busyMarkAll || counts.unread === 0}
          className="inline-flex items-center justify-center gap-2 rounded-xl border border-[#DCE3F5] bg-[#20245B] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#171b47] disabled:opacity-40 whitespace-nowrap shrink-0"
        >
          {busyMarkAll ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <CheckCheck className="h-4 w-4" />}
          Mark All as Read
        </button>
      </div>

      {/* Tabs + Search + Category Filter */}
      <div className="flex flex-col gap-3 rounded-2xl border border-[#DCE3F5] bg-white p-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          {[
            { id: 'all', label: `All (${counts.total})`, icon: Bell },
            { id: 'unread', label: `Unread (${counts.unread})`, icon: Clock },
            { id: 'read', label: `Notification History (${counts.read})`, icon: History },
          ].map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => {
                setStatusTab(id);
                setPage(1);
              }}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold whitespace-nowrap shrink-0 transition-colors ${
                statusTab === id
                  ? 'bg-[#3154B8] text-white'
                  : 'border border-[#DCE3F5] bg-[#F8FAFF] text-[#20245B] hover:bg-[#EEF0FF]'
              }`}
            >
              <Icon size={13} />
              {label}
            </button>
          ))}
        </div>

        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="relative">
            <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#66739A]" />
            <input
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search title or message…"
              className="w-full rounded-xl border border-[#DCE3F5] bg-[#FBFCFF] py-2 pl-9 pr-3 text-xs text-[#20245B] outline-none focus:border-[#3154B8] sm:w-56"
            />
          </div>
          <select
            value={category}
            onChange={(e) => {
              setCategory(e.target.value);
              setPage(1);
            }}
            className="rounded-xl border border-[#DCE3F5] bg-[#FBFCFF] px-3 py-2 text-xs font-semibold text-[#20245B] outline-none focus:border-[#3154B8]"
          >
            {CATEGORY_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* List */}
      {loading ? (
        <div className="flex items-center justify-center gap-2 rounded-2xl border border-[#DCE3F5] bg-white p-10 text-xs font-semibold text-[#66739A]">
          <LoaderCircle size={18} className="animate-spin text-[#3154B8]" /> Loading notifications…
        </div>
      ) : error ? (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-5 text-sm text-rose-700">
          {error}
          <button
            type="button"
            onClick={() => loadNotifications({ targetPage: 1, append: false })}
            className="ml-3 font-bold underline"
          >
            Retry
          </button>
        </div>
      ) : items.length ? (
        <div className="space-y-3">
          {items.map((n) => {
            const id = n._id || n.id;
            const categoryLabel = String(n.type || 'general').replace(/[_-]+/g, ' ');
            return (
              <article
                key={String(id)}
                className={`flex items-start gap-3 rounded-2xl border p-4 transition-colors ${
                  n.isRead ? 'border-[#DCE3F5] bg-white' : 'border-blue-200 bg-blue-50/50'
                }`}
              >
                <div
                  className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${
                    n.isRead ? 'bg-slate-100 text-slate-500' : 'bg-[#EEF0FF] text-[#3154B8]'
                  }`}
                >
                  {n.isRead ? <CheckCircle2 size={16} /> : <Bell size={16} />}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-sm font-bold text-[#20245B]">{n.title}</h3>
                    <span className="rounded border border-[#DCE3F5] bg-[#F8FAFF] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-[#46527F]">
                      {categoryLabel}
                    </span>
                    <span
                      className={`rounded px-2 py-0.5 text-[10px] font-bold ${
                        n.isRead
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          : 'bg-[#3154B8] text-white'
                      }`}
                    >
                      {n.isRead ? 'Read' : 'Unread'}
                    </span>
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed text-[#46527F]">{n.message}</p>
                  <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[10px] text-[#66739A]">
                    <span>Received: {n.createdAt ? new Date(n.createdAt).toLocaleString() : '—'}</span>
                    {n.isRead && n.readAt && (
                      <span>Read: {new Date(n.readAt).toLocaleString()}</span>
                    )}
                  </div>
                </div>
                <div className="flex shrink-0 flex-col items-end gap-2 sm:flex-row sm:items-center">
                  {!n.isRead && (
                    <button
                      type="button"
                      onClick={() => markRead(id)}
                      className="rounded-lg border border-[#3154B8]/30 bg-white px-2.5 py-1.5 text-[11px] font-bold text-[#3154B8] hover:bg-[#EEF0FF] whitespace-nowrap"
                    >
                      Mark read
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => remove(n)}
                    aria-label="Delete notification"
                    title="Delete notification permanently"
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </article>
            );
          })}

          {hasMore && (
            <div className="pt-2 text-center">
              <button
                type="button"
                disabled={loadingMore}
                onClick={() => loadNotifications({ targetPage: page + 1, append: true })}
                className="inline-flex items-center gap-2 rounded-xl border border-[#DCE3F5] bg-white px-5 py-2.5 text-xs font-bold text-[#20245B] hover:bg-[#F8FAFF] disabled:opacity-50"
              >
                {loadingMore && <LoaderCircle size={14} className="animate-spin" />}
                Load More Notifications
              </button>
            </div>
          )}
        </div>
      ) : (
        <div className="rounded-2xl border border-dashed border-[#BFC9E6] bg-white py-14 text-center px-4">
          {statusTab === 'read' ? (
            <History className="mx-auto h-8 w-8 text-[#66739A]" />
          ) : (
            <Bell className="mx-auto h-8 w-8 text-[#66739A]" />
          )}
          <h3 className="mt-3 font-semibold text-[#252B63]">
            {searchTerm || category !== 'all'
              ? 'No matching notifications found'
              : statusTab === 'unread'
                ? 'You are all caught up'
                : statusTab === 'read'
                  ? 'No read notification history yet'
                  : 'No notifications yet'}
          </h3>
          <p className="mt-1 text-sm text-[#66739A]">
            {searchTerm || category !== 'all'
              ? 'Try clearing your search or choosing a different category filter.'
              : statusTab === 'unread'
                ? 'Check the Notification History tab to review previously read alerts.'
                : 'New application, interview, assessment, and campus updates will appear here.'}
          </p>
        </div>
      )}
    </div>
  );
};
