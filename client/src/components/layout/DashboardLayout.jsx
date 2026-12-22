import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { Sidebar } from './Sidebar';
import { Menu, Bell, Globe, Check, X, ChevronRight, GraduationCap, User, LogOut, ChevronDown, Megaphone } from 'lucide-react';
import { api } from '../../services/api';
import { io } from 'socket.io-client';

export const DashboardLayout = ({ currentTab, onSelectTab, title, subtitle, children, actions }) => {
  const { user, navigate, logout } = useAuth();
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [notices, setNotices] = useState([]);
  const profileMenuRef = useRef(null);
  const notifMenuRef = useRef(null);

  useEffect(() => {
    let active = true;
    async function loadBellFeed() {
      try {
        const [notifItems, noticeItems] = await Promise.all([
          api.notifications.getMyNotifications(user?.id || user?._id).catch(() => []),
          api.announcements.getAnnouncements().catch(() => []),
        ]);
        if (!active) return;
        setNotifications(Array.isArray(notifItems) ? notifItems : []);
        setNotices(Array.isArray(noticeItems) ? noticeItems : []);
      } catch (error) {
        console.error('Could not load notifications:', error);
        if (active) {
          setNotifications([]);
          setNotices([]);
        }
      }
    }
    if (user?.id || user?._id) void loadBellFeed();
    else {
      setNotifications([]);
      setNotices([]);
    }
    return () => { active = false; };
  }, [user?.id, user?._id]);

  useEffect(() => {
    const token = localStorage.getItem('kmv_placement_auth_token');
    if (!token || (!user?._id && !user?.id)) return;
    const apiUrl = import.meta.env.VITE_API_URL
      ? import.meta.env.VITE_API_URL.replace(/\/api\/?$/, '')
      : window.location.origin;
    const socket = io(apiUrl, { auth: { token }, transports: ['websocket', 'polling'], reconnection: true });
    socket.on('notification:new', (notification) => {
      setNotifications((items) => [
        notification,
        ...items.filter((item) => String(item._id || item.id) !== String(notification._id || notification.id)),
      ]);
      api.announcements.getAnnouncements().then((items) => setNotices(Array.isArray(items) ? items : [])).catch(() => {});
    });
    socket.on('application:updated', () =>
      api.notifications.getMyNotifications().then((items) => setNotifications(Array.isArray(items) ? items : [])).catch(() => {})
    );
    return () => socket.disconnect();
  }, [user?._id, user?.id]);

  useEffect(() => {
    const handlePointerDown = (event) => {
      if (profileMenuRef.current && !profileMenuRef.current.contains(event.target)) {
        setProfileMenuOpen(false);
      }
      if (notifMenuRef.current && !notifMenuRef.current.contains(event.target)) {
        setNotifOpen(false);
      }
    };
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        setProfileMenuOpen(false);
        setNotifOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  const unreadCount = useMemo(
    () => notifications.filter((item) => !(item.isRead ?? item.read)).length,
    [notifications]
  );

  const badgeCount = unreadCount > 0 ? unreadCount : notices.length;

  const markRead = async (id) => {
    try {
      await api.notifications.markRead(id);
      setNotifications((items) =>
        items.map((item) =>
          String(item.id || item._id) === String(id)
            ? { ...item, read: true, isRead: true, readAt: item.readAt || new Date().toISOString() }
            : item
        )
      );
    } catch (error) {
      console.error('Could not mark notification as read:', error);
    }
  };

  const markAllRead = async () => {
    try {
      await api.notifications.markAllRead();
      const nowIso = new Date().toISOString();
      setNotifications((items) =>
        items.map((item) => ({ ...item, read: true, isRead: true, readAt: item.readAt || nowIso }))
      );
    } catch (error) {
      console.error('Could not mark all notifications as read:', error);
    }
  };

  const role = (user?.role || 'student').toLowerCase();
  const roleLabel = role.toUpperCase();
  const profileTab = role === 'student' ? 'profile' : role === 'recruiter' ? 'company-profile' : 'settings';
  const initial = (user?.name || 'S').charAt(0).toUpperCase();

  const handleViewProfile = () => {
    setProfileMenuOpen(false);
    onSelectTab(profileTab);
  };

  const handleLogout = () => {
    setProfileMenuOpen(false);
    logout();
  };

  const handleOpenAllNotices = () => {
    setNotifOpen(false);
    if (role === 'admin') onSelectTab('announcements');
    else navigate('notices');
  };

  return (
    <div className="kmv-app-shell flex min-h-screen">
      <div className="sticky top-0 hidden h-screen shrink-0 lg:block">
        <Sidebar currentTab={currentTab} onSelectTab={onSelectTab} />
      </div>
      {mobileSidebarOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <button
            aria-label="Close navigation"
            className="absolute inset-0 bg-[#10143f]/60 backdrop-blur-[2px]"
            onClick={() => setMobileSidebarOpen(false)}
          />
          <div className="relative z-10 h-full max-w-[86vw] shadow-2xl">
            <Sidebar
              currentTab={currentTab}
              onSelectTab={onSelectTab}
              onCloseMobile={() => setMobileSidebarOpen(false)}
            />
          </div>
        </div>
      )}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="kmv-topbar sticky top-0 z-30 flex min-h-[72px] items-center justify-between px-4 sm:px-7">
          <div className="flex min-w-0 items-center gap-3">
            <button
              onClick={() => setMobileSidebarOpen(true)}
              className="rounded-xl border border-[#e2e6f3] p-2 text-[#20245B] hover:bg-[#f4f5fc] lg:hidden"
              aria-label="Open navigation"
            >
              <Menu size={19} />
            </button>
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#eef0ff] text-[#3154b8] sm:hidden">
              <GraduationCap size={19} />
            </div>
            <div className="min-w-0">
              <p className="truncate text-[11px] font-extrabold tracking-[.12em] text-[#20245B]">
                PLACEMENT MANAGEMENT SYSTEM
              </p>
              <p className="mt-0.5 text-[8px] leading-tight font-medium text-[#8791ae]">
                An Integrated Platform for Campus Recruitment and Career Development
              </p>
              <p className="mt-0.5 text-[10px] font-medium text-[#8791ae]">{roleLabel} WORKSPACE</p>
            </div>
          </div>
          <div className="flex items-center gap-2 sm:gap-3">
            <button
              onClick={() => navigate('home')}
              className="hidden items-center gap-2 rounded-lg border border-[#e1e5f1] px-3 py-2 text-[11px] font-bold text-[#46527f] hover:border-[#bfc9eb] hover:bg-[#f8f9ff] sm:flex"
            >
              <Globe size={14} /> Public Website
            </button>
            <div className="relative" ref={notifMenuRef}>
              <button
                onClick={() => {
                  const next = !notifOpen;
                  setNotifOpen(next);
                  setProfileMenuOpen(false);
                  if (next) {
                    api.announcements.getAnnouncements().then((items) => setNotices(Array.isArray(items) ? items : [])).catch(() => {});
                  }
                }}
                className="relative rounded-xl border border-[#e1e5f1] p-2.5 text-[#4c5680] hover:bg-[#f7f8ff]"
                aria-label="Notifications and Campus Notices"
                aria-expanded={notifOpen}
              >
                <Bell size={17} />
                {badgeCount > 0 && (
                  <span className="absolute -right-1 -top-1 flex h-[17px] min-w-[17px] items-center justify-center rounded-full bg-[#e34d6b] px-1 text-[9px] font-extrabold text-white">
                    {badgeCount}
                  </span>
                )}
              </button>
              {notifOpen && (
                <div className="absolute right-0 mt-3 w-[min(390px,92vw)] rounded-2xl border border-[#e0e4f1] bg-white p-4 shadow-2xl z-40">
                  <div className="flex items-center justify-between border-b border-[#edf0f7] pb-3">
                    <div>
                      <p className="text-sm font-extrabold text-[#20245B]">Notices & Notifications</p>
                      <p className="mt-0.5 text-[10px] text-[#8791ae]">Campus notices and your portal updates</p>
                    </div>
                    <button
                      onClick={() => setNotifOpen(false)}
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
                      aria-label="Close"
                    >
                      <X size={16} />
                    </button>
                  </div>

                  <div className="mt-2 max-h-96 space-y-4 overflow-y-auto pr-1">
                    <div>
                      <div className="mb-1.5 flex items-center justify-between">
                        <span className="inline-flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wider text-[#3154B8]">
                          <Megaphone size={12} /> Campus Notices ({notices.length})
                        </span>
                        <button
                          type="button"
                          onClick={handleOpenAllNotices}
                          className="text-[11px] font-semibold text-[#3154B8] hover:underline"
                        >
                          View All
                        </button>
                      </div>
                      {notices.length === 0 ? (
                        <p className="rounded-xl bg-[#F8FAFF] py-3 text-center text-[11px] text-[#8791ae]">
                          No campus notices published yet.
                        </p>
                      ) : (
                        <div className="space-y-2">
                          {notices.slice(0, 5).map((noticeItem, idx) => (
                            <div
                              key={String(noticeItem._id || noticeItem.id || `notice-${idx}`)}
                              className="rounded-xl border border-[#e8ecf8] bg-[#F8FAFF] p-3"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="rounded-md bg-[#EEF0FF] px-2 py-0.5 text-[10px] font-bold text-[#3154B8]">
                                  {noticeItem.category || 'Notice'}
                                </span>
                                {noticeItem.createdAt && (
                                  <span className="text-[10px] text-[#8791ae]">
                                    {new Date(noticeItem.createdAt).toLocaleDateString()}
                                  </span>
                                )}
                              </div>
                              <p className="mt-1.5 text-xs font-bold text-[#20245B]">{noticeItem.title}</p>
                              {noticeItem.message && (
                                <p className="mt-1 line-clamp-2 text-[11px] leading-relaxed text-[#66739A]">
                                  {noticeItem.message}
                                </p>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="border-t border-[#edf0f7] pt-3">
                      <div className="mb-1.5 flex items-center justify-between gap-2">
                        <p className="text-[10px] font-extrabold uppercase tracking-wider text-[#4c5680]">
                          Portal Alerts ({unreadCount} unread · {notifications.length} total)
                        </p>
                        <div className="flex items-center gap-2">
                          {unreadCount > 0 && (
                            <button
                              type="button"
                              onClick={markAllRead}
                              className="text-[10px] font-bold text-[#3154B8] hover:underline whitespace-nowrap"
                            >
                              Mark all read
                            </button>
                          )}
                          {role === 'student' && (
                            <button
                              type="button"
                              onClick={() => {
                                setNotifOpen(false);
                                onSelectTab('notifications');
                              }}
                              className="text-[10px] font-bold text-[#20245B] hover:underline whitespace-nowrap"
                            >
                              History
                            </button>
                          )}
                        </div>
                      </div>
                      <div className="divide-y divide-[#edf0f7]">
                        {notifications.length === 0 ? (
                          <p className="py-4 text-center text-xs text-[#8791ae]">No portal alerts yet.</p>
                        ) : (
                          notifications.slice(0, 8).map((item, index) => {
                            const id = item.id || item._id || `notification-${index}`;
                            const isRead = Boolean(item.isRead ?? item.read);
                            return (
                              <div
                                key={String(id)}
                                className={`flex items-start gap-3 py-2.5 ${isRead ? 'opacity-70' : ''}`}
                              >
                                <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${isRead ? 'bg-slate-300' : 'bg-[#526bc4]'}`} />
                                <div className="min-w-0 flex-1">
                                  <p className="text-xs font-bold text-[#30396f]">{item.title}</p>
                                  <p className="mt-0.5 text-[11px] leading-relaxed text-[#7380a2]">{item.message}</p>
                                  {item.createdAt && (
                                    <p className="mt-1 text-[10px] text-[#a1a9bf]">
                                      {new Date(item.createdAt).toLocaleDateString()}
                                    </p>
                                  )}
                                </div>
                                {!(item.isRead ?? item.read) && (
                                  <button
                                    onClick={() => markRead(id)}
                                    title="Mark as read"
                                    className="rounded-md p-1 text-[#3154b8] hover:bg-[#eef0ff]"
                                  >
                                    <Check size={14} />
                                  </button>
                                )}
                              </div>
                            );
                          })
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>

            <div className="relative border-l border-[#e4e7f1] pl-3 sm:pl-4" ref={profileMenuRef}>
              <button
                type="button"
                onClick={() => {
                  setProfileMenuOpen((v) => !v);
                  setNotifOpen(false);
                }}
                aria-haspopup="menu"
                aria-expanded={profileMenuOpen}
                aria-label="Open account menu"
                className="flex items-center gap-2 rounded-xl p-1 pr-2 transition-colors hover:bg-[#f4f6ff] focus:outline-none focus:ring-2 focus:ring-[#3154b8]/30 cursor-pointer"
              >
                <div className="flex h-9 w-9 items-center justify-center rounded-full border border-[#d9def3] bg-[#eef0ff] text-xs font-extrabold text-[#3154b8]">
                  {initial}
                </div>
                <div className="hidden max-w-[150px] text-left sm:block">
                  <p className="truncate text-xs font-extrabold text-[#30396f]">{user?.name || 'User'}</p>
                  <p className="mt-0.5 text-[10px] capitalize text-[#8791ae]">{user?.role || 'student'}</p>
                </div>
                <ChevronDown
                  size={14}
                  className={`text-[#66739A] transition-transform ${profileMenuOpen ? 'rotate-180' : ''}`}
                />
              </button>

              {profileMenuOpen && (
                <div
                  role="menu"
                  aria-label="Account menu"
                  className="absolute right-0 mt-2.5 w-60 rounded-2xl border border-[#e0e4f1] bg-white p-2 shadow-2xl z-40"
                >
                  <div className="border-b border-[#edf0f7] px-3 py-2.5">
                    <div className="flex items-center gap-2.5">
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#20245B] text-xs font-extrabold text-white">
                        {initial}
                      </div>
                      <div className="min-w-0">
                        <p className="truncate text-xs font-extrabold text-[#20245B]">{user?.name || 'User'}</p>
                        <p className="truncate text-[11px] text-[#66739A]">{user?.email || ''}</p>
                      </div>
                    </div>
                    <span className="mt-2 inline-block rounded-full bg-[#eef0ff] px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#3154b8]">
                      {roleLabel}
                    </span>
                  </div>

                  <div className="mt-1.5 space-y-1">
                    <button
                      type="button"
                      role="menuitem"
                      onClick={handleViewProfile}
                      className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-semibold text-[#252B63] hover:bg-[#F5F6FF] hover:text-[#3154B8] cursor-pointer"
                    >
                      <User size={15} className="text-[#3154B8]" />
                      <span>View Profile</span>
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={handleLogout}
                      className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-semibold text-rose-600 hover:bg-rose-50 cursor-pointer"
                    >
                      <LogOut size={15} />
                      <span>Logout</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>
        <section className="kmv-page-heading px-4 py-5 sm:px-7 sm:py-6">
          <div className="kmv-content flex flex-col justify-between gap-3 md:flex-row md:items-center">
            <div className="min-w-0">
              <div className="mb-2 flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[.13em] text-[#929bb5]">
                <span>Workspace</span>
                <ChevronRight size={12} />
                <span className="text-[#5263a2]">{currentTab.replaceAll('-', ' ')}</span>
              </div>
              <h1 className="kmv-mobile-heading text-[25px] font-extrabold leading-tight text-[#20245B] sm:text-[28px]">
                {title}
              </h1>
              {subtitle && (
                <p className="mt-1.5 max-w-2xl text-xs leading-relaxed text-[#7883a4] sm:text-[13px]">
                  {subtitle}
                </p>
              )}
            </div>
            {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
          </div>
        </section>
        <main className="kmv-content w-full flex-1 px-4 py-5 sm:px-7 sm:py-7">{children}</main>
        <footer className="border-t border-[#e2e6f1] bg-white/70 px-4 py-3 text-center text-[10px] text-[#9aa3ba] sm:px-7">
          Placement Management System · Kanya Maha Vidyalaya, Jalandhar · Est. 1886
        </footer>
      </div>
    </div>
  );
};
