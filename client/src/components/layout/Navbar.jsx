import React, { useEffect, useRef, useState } from 'react';
import { GraduationCap, Menu, X, ArrowRight, LogOut, LayoutDashboard, Bell, Megaphone } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { api } from '../../services/api';

export const Navbar = ({ activePage, onNavigate }) => {
  const { user, setAuthModal, logout } = useAuth();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [bellOpen, setBellOpen] = useState(false);
  const [notices, setNotices] = useState([]);
  const [noticeTicker, setNoticeTicker] = useState('Placement Cell announcements and recruitment updates.');
  const bellRef = useRef(null);

  const navLinks = [
    ['home', 'Home'],
    ['about', 'About KMV'],
    ['stories', 'Success Stories'],
    ['notices', 'Notices'],
    ['career-prep', 'Career Prep'],
    ['resources', 'Resources'],
    ['contact', 'Contact'],
  ];

  useEffect(() => {
    let live = true;
    api.announcements
      .getAnnouncements()
      .then((items) => {
        if (!live) return;
        const list = Array.isArray(items) ? items : [];
        setNotices(list);
        if (list.length) {
          setNoticeTicker(list[0].title + (list[0].message ? ` — ${list[0].message}` : ''));
        }
      })
      .catch(() => {
        if (live) setNoticeTicker('Placement Cell notices are temporarily unavailable.');
      });
    return () => {
      live = false;
    };
  }, []);

  useEffect(() => {
    const handleOutside = (event) => {
      if (bellRef.current && !bellRef.current.contains(event.target)) {
        setBellOpen(false);
      }
    };
    const handleEsc = (event) => {
      if (event.key === 'Escape') setBellOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, []);

  const route =
    user?.role === 'student'
      ? 'student/dashboard'
      : user?.role === 'recruiter'
        ? 'recruiter/dashboard'
        : user?.role === 'admin'
          ? 'admin/dashboard'
          : 'home';

  const go = (id) => {
    onNavigate(id);
    setMobileMenuOpen(false);
    setBellOpen(false);
  };

  return (
    <header className="sticky top-0 z-40 border-b border-[#DCE3F5] bg-white/95 backdrop-blur">
      <div className="bg-[#20245B] px-4 py-2 text-white">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 text-xs">
          <button
            type="button"
            onClick={() => go('notices')}
            className="flex min-w-0 items-center gap-2 text-left hover:opacity-90"
          >
            <span className="shrink-0 rounded bg-[#3154B8] px-2 py-1 text-[10px] font-bold uppercase">Notice</span>
            <span className="truncate">{noticeTicker}</span>
          </button>
          <div className="hidden shrink-0 items-center gap-4 text-slate-200 md:flex">
            <a href="tel:+911812296605">+91 181 2296605</a>
            <a href="mailto:placement@kmv.ac.in">placement@kmv.ac.in</a>
          </div>
        </div>
      </div>

      <div className="mx-auto flex h-[76px] max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        <button onClick={() => go('home')} className="flex items-center gap-3 text-left">
          <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#20245B] text-white">
            <GraduationCap size={25} />
          </span>
          <span>
            <span className="block text-sm font-extrabold tracking-tight text-[#20245B] sm:text-base">
              PLACEMENT MANAGEMENT SYSTEM <span className="text-[9px] font-bold text-[#3154B8]">AUTONOMOUS</span>
            </span>
            <span className="block text-[11px] text-[#66739A]">
              An Integrated Platform for Campus Recruitment and Career Development
            </span>
          </span>
        </button>

        <nav className="hidden items-center gap-1 xl:flex">
          {navLinks.map(([id, label]) => (
            <button
              key={id}
              onClick={() => go(id)}
              className={`rounded-lg px-2.5 py-2 text-xs font-semibold ${
                activePage === id ? 'bg-[#EEF0FF] text-[#3154B8]' : 'text-[#252B63] hover:bg-[#F5F6FF]'
              }`}
            >
              {label}
            </button>
          ))}
        </nav>

        <div className="flex items-center gap-2">
          <div className="relative" ref={bellRef}>
            <button
              type="button"
              onClick={() => {
                const next = !bellOpen;
                setBellOpen(next);
                if (next) {
                  api.announcements
                    .getAnnouncements()
                    .then((items) => setNotices(Array.isArray(items) ? items : []))
                    .catch(() => {});
                }
              }}
              aria-label="Campus Notices"
              aria-expanded={bellOpen}
              className="relative rounded-xl border border-[#DCE3F5] p-2 text-[#20245B] hover:bg-[#F5F6FF]"
            >
              <Bell size={18} />
              {notices.length > 0 && (
                <span className="absolute -right-1 -top-1 flex h-[17px] min-w-[17px] items-center justify-center rounded-full bg-[#e34d6b] px-1 text-[9px] font-extrabold text-white">
                  {notices.length}
                </span>
              )}
            </button>

            {bellOpen && (
              <div className="absolute right-0 mt-3 w-[min(360px,90vw)] rounded-2xl border border-[#DCE3F5] bg-white p-4 shadow-2xl z-50">
                <div className="flex items-center justify-between border-b border-[#edf0f7] pb-3">
                  <div className="flex items-center gap-2">
                    <Megaphone size={15} className="text-[#3154B8]" />
                    <div>
                      <p className="text-sm font-extrabold text-[#20245B]">Campus Notices</p>
                      <p className="text-[10px] text-[#66739A]">Latest Placement Cell announcements</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setBellOpen(false)}
                    className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
                    aria-label="Close notices"
                  >
                    <X size={15} />
                  </button>
                </div>

                <div className="mt-2 max-h-72 space-y-2 overflow-y-auto pr-1">
                  {notices.length === 0 ? (
                    <p className="py-6 text-center text-xs text-[#66739A]">No campus notices published right now.</p>
                  ) : (
                    notices.slice(0, 6).map((item, idx) => (
                      <div
                        key={String(item._id || item.id || `nav-notice-${idx}`)}
                        className="rounded-xl border border-[#e8ecf8] bg-[#F8FAFF] p-3"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="rounded bg-[#EEF0FF] px-2 py-0.5 text-[10px] font-bold text-[#3154B8]">
                            {item.category || 'Notice'}
                          </span>
                          {item.createdAt && (
                            <span className="text-[10px] text-[#66739A]">
                              {new Date(item.createdAt).toLocaleDateString()}
                            </span>
                          )}
                        </div>
                        <p className="mt-1.5 text-xs font-bold text-[#20245B]">{item.title}</p>
                        {item.message && (
                          <p className="mt-1 line-clamp-2 text-[11px] leading-relaxed text-[#66739A]">{item.message}</p>
                        )}
                      </div>
                    ))
                  )}
                </div>

                <div className="mt-3 border-t border-[#edf0f7] pt-3">
                  <button
                    type="button"
                    onClick={() => go('notices')}
                    className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#20245B] py-2 text-xs font-semibold text-white hover:bg-[#171b47]"
                  >
                    View All Notices <ArrowRight size={13} />
                  </button>
                </div>
              </div>
            )}
          </div>

          <div className="hidden items-center gap-2 sm:flex">
            {user ? (
              <>
                <button
                  onClick={() => go(route)}
                  className="flex items-center gap-2 rounded-lg bg-[#20245B] px-3 py-2 text-xs font-semibold text-white"
                >
                  <LayoutDashboard size={15} /> My Portal
                </button>
                <button
                  onClick={logout}
                  title="Sign out"
                  className="rounded-lg p-2 text-slate-500 hover:bg-rose-50 hover:text-rose-600"
                >
                  <LogOut size={17} />
                </button>
              </>
            ) : (
              <>
                <button
                  onClick={() => setAuthModal('login')}
                  className="rounded-lg px-3 py-2 text-xs font-semibold text-[#20245B] hover:bg-[#F5F6FF]"
                >
                  Sign In
                </button>
                <button
                  onClick={() => setAuthModal('register')}
                  className="flex items-center gap-1 rounded-lg bg-[#3154B8] px-3 py-2 text-xs font-semibold text-white"
                >
                  Student Register <ArrowRight size={14} />
                </button>
              </>
            )}
          </div>

          <button
            onClick={() => setMobileMenuOpen((v) => !v)}
            className="rounded-lg p-2 text-[#20245B] hover:bg-[#F5F6FF] xl:hidden"
            aria-label="Toggle navigation"
          >
            {mobileMenuOpen ? <X /> : <Menu />}
          </button>
        </div>
      </div>

      {mobileMenuOpen && (
        <div className="border-t border-[#DCE3F5] bg-white px-4 py-4 xl:hidden">
          <div className="grid grid-cols-2 gap-2">
            {navLinks.map(([id, label]) => (
              <button
                key={id}
                onClick={() => go(id)}
                className="rounded-lg px-3 py-2 text-left text-sm font-medium text-[#20245B] hover:bg-[#F5F6FF]"
              >
                {label}
              </button>
            ))}
          </div>
          <div className="mt-3 flex gap-2 border-t border-[#DCE3F5] pt-3">
            {user ? (
              <>
                <button onClick={() => go(route)} className="flex-1 rounded-lg bg-[#20245B] py-2 text-sm text-white">
                  My Portal
                </button>
                <button
                  onClick={() => {
                    logout();
                    setMobileMenuOpen(false);
                  }}
                  className="rounded-lg bg-rose-50 px-3 text-sm text-rose-600"
                >
                  Logout
                </button>
              </>
            ) : (
              <>
                <button
                  onClick={() => {
                    setAuthModal('login');
                    setMobileMenuOpen(false);
                  }}
                  className="flex-1 rounded-lg border py-2 text-sm"
                >
                  Sign In
                </button>
                <button
                  onClick={() => {
                    setAuthModal('register');
                    setMobileMenuOpen(false);
                  }}
                  className="flex-1 rounded-lg bg-[#3154B8] py-2 text-sm text-white"
                >
                  Student Register
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </header>
  );
};
