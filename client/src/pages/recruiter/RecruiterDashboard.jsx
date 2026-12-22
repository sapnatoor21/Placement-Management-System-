import React, { useState, useEffect, useCallback } from 'react';
import { useAuth } from '../../context/AuthContext';
import { api } from '../../services/api';
import { StatCard } from '../../components/common/StatCard';
import { StatusBadge } from '../../components/common/Badge';
import { Briefcase, Users, CheckSquare, PlusCircle, ArrowRight, Video, Building } from 'lucide-react';

export const RecruiterDashboard = ({ onSelectTab }) => {
  const { user } = useAuth();
  const [drives, setDrives] = useState([]);
  const [applicants, setApplicants] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const loadRecruiterData = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setLoadError('');
    try {
      const [myDrives, allApps] = await Promise.all([
        api.recruiter.getMyDrives(user.id),
        api.recruiter.getApplications(),
      ]);
      setDrives(Array.isArray(myDrives) ? myDrives : []);
      setApplicants(Array.isArray(allApps) ? allApps : []);
    } catch (err) {
      console.error('Error loading recruiter dashboard', err);
      setLoadError(err.message || 'Unable to load recruiter dashboard data.');
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    loadRecruiterData();
  }, [loadRecruiterData]);

  const shortlistedCount = applicants.filter((a) =>
    ['shortlisted', 'assessment_round', 'interview_scheduled', 'selected'].includes(a.status)
  ).length;
  const interviewsCount = applicants.filter((a) => a.status === 'interview_scheduled').length;
  const rejectedCount = applicants.filter((a) => a.status === 'rejected').length;
  const openDrivesCount = drives.filter((d) => String(d.status).toLowerCase() === 'open').length;
  const draftDrivesCount = drives.filter((d) => String(d.status).toLowerCase() === 'draft').length;
  const closedDrivesCount = drives.filter((d) => String(d.status).toLowerCase() === 'closed').length;

  return (
    <div className="space-y-8">
      <div className="bg-[#20245B] rounded-2xl p-6 sm:p-8 text-white flex flex-col md:flex-row md:items-center justify-between gap-6 shadow-md border border-slate-700">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full bg-white/10 text-xs font-semibold text-blue-200">
              <Building className="w-3.5 h-3.5" />
              <span>Corporate Recruitment Console</span>
            </div>
            {user?.companyName && (
              <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-emerald-500/20 text-xs font-semibold text-emerald-200">
                {user.companyName}
                {user.industry ? ` · ${user.industry}` : ''}
              </span>
            )}
            {user?.isDemoData && (
              <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-amber-400/20 border border-amber-300/40 text-xs font-bold text-amber-200">
                DEMO / SAMPLE COMPANY
              </span>
            )}
          </div>
          <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight">Welcome, {user?.name}!</h2>
          <p className="text-xs sm:text-sm text-slate-300 max-w-xl leading-relaxed">
            Manage your on-campus placement drives, screen eligible student transcripts, shortlist applicants, and schedule virtual interviews.
          </p>
        </div>
        <button
          onClick={() => onSelectTab('create-drive')}
          className="px-5 py-3 rounded-xl bg-[#3154B8] hover:bg-[#4268D5] text-white font-semibold text-xs transition-colors flex items-center gap-2 shadow-sm flex-shrink-0 cursor-pointer"
        >
          <PlusCircle className="w-4 h-4" />
          <span>Post New Placement Drive</span>
        </button>
      </div>

      {loadError && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-700">
          <span>{loadError}</span>
          <button
            type="button"
            onClick={loadRecruiterData}
            className="rounded-lg border border-rose-300 bg-white px-3 py-1.5 font-bold text-rose-700 hover:bg-rose-100"
          >
            Retry
          </button>
        </div>
      )}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6">
        <StatCard
          title="Active Jobs"
          value={openDrivesCount}
          subtitle={`${drives.length} total • ${draftDrivesCount} draft • ${closedDrivesCount} closed`}
          icon={Briefcase}
          variant="blue"
        />
        <StatCard
          title="Total Applicants"
          value={applicants.length}
          subtitle={`${rejectedCount} rejected`}
          icon={Users}
          variant="navy"
        />
        <StatCard
          title="Shortlisted"
          value={shortlistedCount}
          subtitle="Advancing to test / interview"
          icon={CheckSquare}
          variant="emerald"
        />
        <StatCard
          title="Interviews Set"
          value={interviewsCount}
          subtitle="Live interview links issued"
          icon={Video}
          variant="amber"
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        <div className="lg:col-span-6 bg-white rounded-2xl border border-[#DCE3F5] p-6 shadow-xs space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-[#DCE3F5]">
            <h3 className="font-bold text-base text-[#20245B]">My Placement Drives</h3>
            <button
              onClick={() => onSelectTab('my-drives')}
              className="text-xs font-semibold text-[#3154B8] hover:underline"
            >
              View All ({drives.length})
            </button>
          </div>
          {loading ? (
            <div className="py-12 text-center text-xs text-[#66739A]">Loading drives...</div>
          ) : drives.length === 0 ? (
            <div className="py-12 text-center text-[#66739A] space-y-2">
              <Briefcase className="w-8 h-8 text-slate-300 mx-auto" />
              <p className="text-xs">You have not posted any placement drives yet.</p>
              <button
                onClick={() => onSelectTab('create-drive')}
                className="mt-2 px-4 py-2 rounded-lg bg-[#3154B8] text-white text-xs font-semibold"
              >
                Create First Drive
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              {drives.slice(0, 6).map((d) => (
                <div
                  key={d.id}
                  className="p-4 rounded-xl bg-[#F5F6FF] border border-[#DCE3F5] flex items-center justify-between gap-2"
                >
                  <div className="space-y-0.5 min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <p className="font-bold text-xs text-[#252B63] truncate">{d.jobTitle}</p>
                      {d.isDemoData && <span className="rounded-full bg-amber-100 px-1.5 py-0.5 text-[9px] font-bold text-amber-800">DEMO</span>}
                    </div>
                    <p className="text-[11px] text-[#66739A]">
                      CTC: {d.ctcSalary} • {d.applicantsCount} Applicants
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <StatusBadge status={String(d.status || '').toLowerCase()} />
                    <button
                      onClick={() => onSelectTab('applicants')}
                      className="p-1.5 rounded-lg text-[#3154B8] hover:bg-white transition-colors"
                      title="Review Applicants"
                    >
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-6 bg-white rounded-2xl border border-[#DCE3F5] p-6 shadow-xs space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-[#DCE3F5]">
            <h3 className="font-bold text-base text-[#20245B]">Recent Candidates</h3>
            <button
              onClick={() => onSelectTab('applicants')}
              className="text-xs font-semibold text-[#3154B8] hover:underline"
            >
              Review All ({applicants.length})
            </button>
          </div>
          {loading ? (
            <div className="py-12 text-center text-xs text-[#66739A]">Loading applicants...</div>
          ) : applicants.length === 0 ? (
            <div className="py-12 text-center text-xs text-[#66739A]">
              No student applications submitted yet for your active drives.
            </div>
          ) : (
            <div className="space-y-3">
              {applicants.slice(0, 4).map((app) => (
                <div
                  key={app.id}
                  className="p-3.5 rounded-xl border border-[#DCE3F5] bg-white flex items-center justify-between"
                >
                  <div>
                    <p className="font-bold text-xs text-[#252B63]">{app.student?.name || 'Student'}</p>
                    <p className="text-[11px] text-[#66739A]">
                      {app.studentProfile?.course || 'Course not provided'} • CGPA{' '}
                      {app.studentProfile?.cgpa ?? '—'}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <StatusBadge status={app.status} />
                    <button
                      onClick={() => onSelectTab('applicants')}
                      className="px-2.5 py-1 rounded-md bg-[#20245B] text-white text-[11px] font-semibold"
                    >
                      Review
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
