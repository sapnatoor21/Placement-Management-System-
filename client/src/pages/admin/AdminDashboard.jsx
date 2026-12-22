import React, { useState, useEffect, useCallback } from 'react';
import { useAuth } from '../../context/AuthContext';
import { api } from '../../services/api';
import { StatCard } from '../../components/common/StatCard';
import {
  Users,
  Building,
  Briefcase,
  Award,
  Megaphone,
  ArrowRight,
  ShieldCheck,
  Calendar,
  FileText,
  CheckCircle2,
} from 'lucide-react';

export const AdminDashboard = ({ onSelectTab }) => {
  const { user } = useAuth();
  const [analytics, setAnalytics] = useState(null);
  const [dashStats, setDashStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const loadAdminMetrics = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const [statsRes, dashRes] = await Promise.allSettled([
        api.admin.getAnalytics(),
        api.admin.getDashboard(),
      ]);

      const failed = [];
      if (statsRes.status === 'fulfilled') {
        setAnalytics(statsRes.value);
      } else {
        setAnalytics(null);
        failed.push('analytics');
      }

      if (dashRes.status === 'fulfilled') {
        const dash = dashRes.value;
        setDashStats(dash?.statistics || dash?.stats || dash || null);
      } else {
        setDashStats(null);
        failed.push('dashboard statistics');
      }

      if (failed.length > 0) {
        const reason =
          (statsRes.status === 'rejected' && statsRes.reason?.message) ||
          (dashRes.status === 'rejected' && dashRes.reason?.message) ||
          '';
        setLoadError(
          `Could not load ${failed.join(' and ')}.${reason ? ` ${reason}` : ''}`
        );
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAdminMetrics();
  }, [loadAdminMetrics]);

  return (
    <div className="space-y-8">
      <div className="bg-[#20245B] rounded-2xl p-6 sm:p-8 text-white flex flex-col md:flex-row md:items-center justify-between gap-6 shadow-md border border-slate-700">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full bg-white/10 text-xs font-semibold text-blue-200">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Kanya Maha Vidyalaya • Dean of Placement Services</span>
            </div>
            {user?.isDemoData && (
              <span className="px-2.5 py-1 rounded-full bg-amber-400/20 border border-amber-300/40 text-xs font-bold text-amber-200">
                DEMO ADMIN
              </span>
            )}
          </div>
          <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
            Placement Cell Administration Console
          </h2>
          <p className="text-xs sm:text-sm text-slate-300 max-w-xl leading-relaxed">
            Monitor real-time institutional recruitment performance, verified offer letters, candidate eligibility compliance, and recruiter engagements.
          </p>
        </div>
        <div className="flex items-center gap-2 flex-shrink-0">
          <button
            onClick={() => onSelectTab('announcements')}
            className="px-4 py-2.5 rounded-xl bg-[#3154B8] hover:bg-[#4268D5] text-white font-semibold text-xs transition-colors flex items-center gap-1.5 shadow-xs"
          >
            <Megaphone className="w-4 h-4" />
            <span>Post Notice Circular</span>
          </button>
        </div>
      </div>

      {loading && <p className="text-xs text-[#66739A]">Loading institutional metrics...</p>}

      {loadError && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-700">
          <span>{loadError}</span>
          <button
            type="button"
            onClick={loadAdminMetrics}
            className="rounded-lg border border-rose-300 bg-white px-3 py-1.5 font-bold text-rose-700 hover:bg-rose-100"
          >
            Retry
          </button>
        </div>
      )}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6">
        <StatCard title="Registered Students" value={analytics?.totalStudents ?? dashStats?.students ?? 0} subtitle="Total student profiles" icon={Users} variant="blue" />
        <StatCard title="Corporate Partners" value={analytics?.totalRecruiters ?? dashStats?.recruiters ?? 0} subtitle={`${dashStats?.verifiedRecruiters ?? 0} verified companies`} icon={Building} variant="navy" />
        <StatCard title="Placement Drives" value={analytics?.totalDrives ?? dashStats?.drives ?? 0} subtitle={`${dashStats?.activeDrives ?? analytics?.openDrives ?? 0} active • ${dashStats?.pendingDrives ?? 0} pending`} icon={Briefcase} variant="emerald" />
        <StatCard title="Selected / Placed" value={analytics?.selectedCount ?? dashStats?.selected ?? 0} subtitle={`${analytics?.placementRate ?? 0}% selection ratio`} icon={Award} variant="amber" />
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-[#DCE3F5] bg-white p-4 flex items-center gap-3">
          <FileText className="w-5 h-5 text-[#3154B8]" />
          <div><p className="text-[11px] text-[#66739A]">Total Applications</p><p className="font-bold text-lg text-[#20245B]">{analytics?.totalApplications ?? dashStats?.applications ?? 0}</p></div>
        </div>
        <div className="rounded-xl border border-[#DCE3F5] bg-white p-4 flex items-center gap-3">
          <CheckCircle2 className="w-5 h-5 text-emerald-600" />
          <div><p className="text-[11px] text-[#66739A]">Shortlisted</p><p className="font-bold text-lg text-[#20245B]">{dashStats?.shortlisted ?? 0}</p></div>
        </div>
        <div className="rounded-xl border border-[#DCE3F5] bg-white p-4 flex items-center gap-3">
          <Calendar className="w-5 h-5 text-amber-600" />
          <div><p className="text-[11px] text-[#66739A]">Upcoming Interviews</p><p className="font-bold text-lg text-[#20245B]">{dashStats?.upcomingInterviews ?? 0}</p></div>
        </div>
        <div className="rounded-xl border border-[#DCE3F5] bg-white p-4 flex items-center gap-3">
          <Briefcase className="w-5 h-5 text-[#20245B]" />
          <div><p className="text-[11px] text-[#66739A]">Pending Approval</p><p className="font-bold text-lg text-[#20245B]">{dashStats?.pendingDrives ?? 0}</p></div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        <div className="lg:col-span-6 bg-white rounded-2xl border border-[#DCE3F5] p-6 shadow-xs space-y-4">
          <h3 className="font-bold text-base text-[#20245B] pb-2 border-b border-[#DCE3F5]">Cell Management Modules</h3>
          <div className="space-y-3">
            {[
              { id: 'students', title: 'Student Directory & Eligibility Verification', desc: 'Edit student records, verify academics, toggle eligibility, export CSV.' },
              { id: 'enquiries', title: 'Official Enquiries', desc: 'Review messages sent by students and recruiters from the public website.' },
              { id: 'recruiters', title: 'Recruiter Partner Accounts', desc: 'Approve, verify, edit, or deactivate corporate partners.' },
              { id: 'placement-drives', title: 'All Placement Drives', desc: 'Approve, reject, close, reopen, or delete campus job postings.' },
              { id: 'resume-intelligence', title: 'Resume Intelligence & Screening', desc: 'Bulk ZIP upload, JD-based AI screening, candidate rankings, and batch readiness analytics.' },
              { id: 'analytics', title: 'Placement Records, Analytics & Reports', desc: 'View selected students, company/course breakdowns, and export CSV.' },
            ].map((item) => (
              <button
                key={item.id}
                onClick={() => onSelectTab(item.id)}
                className="w-full p-4 rounded-xl bg-[#F5F6FF] border border-[#DCE3F5] hover:border-[#3154B8] transition-all flex items-center justify-between text-left group cursor-pointer"
              >
                <div>
                  <h4 className="font-bold text-xs text-[#252B63] group-hover:text-[#3154B8]">{item.title}</h4>
                  <p className="text-[11px] text-[#66739A] mt-0.5">{item.desc}</p>
                </div>
                <ArrowRight className="w-4 h-4 text-[#66739A] group-hover:text-[#3154B8] group-hover:translate-x-1 transition-all" />
              </button>
            ))}
          </div>
        </div>

        <div className="lg:col-span-6 bg-white rounded-2xl border border-[#DCE3F5] p-6 shadow-xs space-y-4">
          <h3 className="font-bold text-base text-[#20245B] pb-2 border-b border-[#DCE3F5]">Top Corporate Drives by Applicant Volume</h3>
          <div className="space-y-3">
            {(analytics?.topCompanies || []).map((comp, idx) => (
              <div key={idx} className="p-3.5 rounded-xl border border-[#DCE3F5] bg-white flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <span className="w-6 h-6 rounded-md bg-[#20245B] text-white flex items-center justify-center font-bold text-xs">{idx + 1}</span>
                  <div>
                    <p className="font-bold text-xs text-[#252B63]">{comp.name}</p>
                    <p className="text-[11px] text-[#66739A]">Campus Recruiting Partner</p>
                  </div>
                </div>
                <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-[#3154B8]/10 text-[#3154B8]">{comp.count} Submissions</span>
              </div>
            ))}
            {(!analytics?.topCompanies || analytics.topCompanies.length === 0) && (
              <p className="text-xs text-[#66739A] py-4">No company application data yet.</p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
