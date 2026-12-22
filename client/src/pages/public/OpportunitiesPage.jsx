import React, { useEffect, useMemo, useState } from 'react';
import { Search, MapPin, BriefcaseBusiness, CalendarDays, ArrowRight, Building2, X, Bookmark, BookmarkCheck, Users } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { api } from '../../services/api';

const STANDARD_INDUSTRIES = [
  'IT & Software',
  'Banking & Finance',
  'Consulting',
  'E-Commerce',
  'EdTech',
  'Healthcare',
  'Manufacturing',
  'Core Engineering',
];

const STANDARD_JOB_TYPES = ['Full-time', 'Internship', 'Part-time', 'Contract'];

const STANDARD_COURSES = ['BCA', 'MCA', 'B.Sc IT', 'M.Sc IT', 'B.Tech CSE', 'B.Com', 'BBA', 'BA'];

export const OpportunitiesPage = () => {
  const { user, setAuthModal, showToast } = useAuth();
  const [drives, setDrives] = useState([]);
  const [drivesTotal, setDrivesTotal] = useState(0);
  const [applications, setApplications] = useState([]);
  const [recommendations, setRecommendations] = useState([]);
  const [savedIds, setSavedIds] = useState(new Set());
  const [savedOnly, setSavedOnly] = useState(false);
  const [savingId, setSavingId] = useState('');
  const [search, setSearch] = useState('');
  const [industry, setIndustry] = useState('All');
  const [jobType, setJobType] = useState('All');
  const [course, setCourse] = useState('All');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [studentWarning, setStudentWarning] = useState('');
  const [applyingId, setApplyingId] = useState('');

  const PAGE_SIZE = 12;

  const load = async () => {
    setLoading(true);
    setError('');
    setStudentWarning('');
    try {
      const isStudent = user?.role === 'student';
      const [drivesRes, appsRes, recsRes, savedRes] = await Promise.allSettled([
        api.drives.searchDrives({ limit: 100 }),
        isStudent ? api.student.getApplications() : Promise.resolve([]),
        isStudent ? api.career.getRecommendations() : Promise.resolve([]),
        isStudent ? api.student.getSavedJobs() : Promise.resolve([]),
      ]);

      if (drivesRes.status === 'fulfilled') {
        const list = Array.isArray(drivesRes.value?.drives) ? drivesRes.value.drives : [];
        setDrives(list);
        setDrivesTotal(
          typeof drivesRes.value?.total === 'number' ? drivesRes.value.total : list.length
        );
      } else {
        setDrives([]);
        setDrivesTotal(0);
        setError(drivesRes.reason?.message || 'Unable to load placement drives.');
      }

      const failedStudentParts = [];
      if (appsRes.status === 'fulfilled') {
        setApplications(Array.isArray(appsRes.value) ? appsRes.value : []);
      } else {
        setApplications([]);
        if (isStudent) failedStudentParts.push('application status');
      }

      if (recsRes.status === 'fulfilled') {
        setRecommendations(Array.isArray(recsRes.value) ? recsRes.value : []);
      } else {
        setRecommendations([]);
        if (isStudent) failedStudentParts.push('recommendations');
      }

      if (savedRes.status === 'fulfilled') {
        const savedRows = Array.isArray(savedRes.value) ? savedRes.value : [];
        setSavedIds(new Set(savedRows.map((d) => String(d._id || d.id))));
      } else {
        setSavedIds(new Set());
        if (isStudent) failedStudentParts.push('saved jobs');
      }

      if (failedStudentParts.length > 0 && drivesRes.status === 'fulfilled') {
        setStudentWarning(
          `Drives loaded, but we could not load your ${failedStudentParts.join(', ')}. Try refreshing or signing in again.`
        );
      }
    } catch (e) {
      setError(e.message || 'Unable to load placement drives.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [user?.id, user?.role]);

  useEffect(() => {
    setPage(1);
  }, [search, industry, jobType, course, savedOnly]);

  const industryOptions = useMemo(() => {
    const seen = new Map();
    STANDARD_INDUSTRIES.forEach((item) => seen.set(item.toLowerCase(), item));
    drives.forEach((d) => {
      const val = String(d.industry || '').trim();
      if (val && !seen.has(val.toLowerCase())) seen.set(val.toLowerCase(), val);
    });
    return Array.from(seen.values());
  }, [drives]);

  const jobTypeOptions = useMemo(() => {
    const seen = new Map();
    STANDARD_JOB_TYPES.forEach((item) => seen.set(item.toLowerCase(), item));
    drives.forEach((d) => {
      const val = String(d.jobType || d.opportunityType || '').trim();
      if (val && val.toLowerCase() !== 'all' && !seen.has(val.toLowerCase())) {
        seen.set(val.toLowerCase(), val);
      }
    });
    return Array.from(seen.values());
  }, [drives]);

  const courseOptions = useMemo(() => {
    const seen = new Map();
    STANDARD_COURSES.forEach((item) => seen.set(item.toLowerCase(), item));
    drives.forEach((d) => {
      (Array.isArray(d.eligibleCourses) ? d.eligibleCourses : []).forEach((c) => {
        const val = String(c || '').trim();
        if (val && !seen.has(val.toLowerCase())) seen.set(val.toLowerCase(), val);
      });
    });
    return Array.from(seen.values());
  }, [drives]);

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return drives.filter((d) => {
      const title = d.jobRole || d.jobTitle || '';
      const skills = Array.isArray(d.skills) ? d.skills.join(' ') : '';
      const eligible = Array.isArray(d.eligibleCourses) ? d.eligibleCourses : [];
      const driveIndustry = String(d.industry || '').trim();
      const driveJobType = String(d.jobType || d.opportunityType || '').trim();

      const matchesSearch =
        !term ||
        `${title} ${d.companyName || ''} ${driveIndustry} ${d.location || ''} ${d.description || ''} ${skills}`
          .toLowerCase()
          .includes(term);

      const matchesIndustry =
        industry === 'All' || driveIndustry.toLowerCase() === industry.toLowerCase();

      const matchesType =
        jobType === 'All' || driveJobType.toLowerCase() === jobType.toLowerCase();

      const matchesCourse =
        course === 'All' ||
        eligible.some((c) => String(c || '').toLowerCase().includes(course.toLowerCase()));

      const matchesSaved = !savedOnly || savedIds.has(String(d._id || d.id));

      return matchesSearch && matchesIndustry && matchesType && matchesCourse && matchesSaved;
    });
  }, [drives, search, industry, jobType, course, savedOnly, savedIds]);

  const hasActiveFilters = Boolean(
    search.trim() || industry !== 'All' || jobType !== 'All' || course !== 'All' || savedOnly
  );

  const clearFilters = () => {
    setSearch('');
    setIndustry('All');
    setJobType('All');
    setCourse('All');
    setSavedOnly(false);
    setPage(1);
  };

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageStart = filtered.length === 0 ? 0 : (safePage - 1) * PAGE_SIZE + 1;
  const pageEnd = Math.min(safePage * PAGE_SIZE, filtered.length);
  const pagedDrives = useMemo(
    () => filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE),
    [filtered, safePage]
  );

  const toggleSave = async (drive) => {
    if (!user) {
      setAuthModal('login');
      return;
    }
    if (user.role !== 'student') {
      showToast('Only student accounts can bookmark jobs.', 'error');
      return;
    }
    const id = String(drive._id || drive.id);
    setSavingId(id);
    try {
      if (savedIds.has(id)) {
        await api.student.unsaveJob(id);
        setSavedIds((prev) => { const next = new Set(prev); next.delete(id); return next; });
        showToast('Removed from saved jobs.', 'success');
      } else {
        await api.student.saveJob(id);
        setSavedIds((prev) => { const next = new Set(prev); next.add(id); return next; });
        showToast('Job saved to your profile.', 'success');
      }
    } catch (e) {
      showToast(e.message || 'Unable to update saved jobs.', 'error');
    } finally {
      setSavingId('');
    }
  };

  const apply = async (drive) => {
    if (!user) {
      setAuthModal('login');
      return;
    }
    if (user.role !== 'student') {
      showToast('Only student accounts can apply to placement drives.', 'error');
      return;
    }
    const id = drive._id || drive.id;
    setApplyingId(id);
    try {
      await api.applications.apply(id);
      showToast('Application submitted successfully.', 'success');
      await load();
    } catch (e) {
      showToast(e.message || 'Unable to submit application.', 'error');
    } finally {
      setApplyingId('');
    }
  };

  const recommended = new Set(recommendations.map((d) => String(d._id || d.id)));
  const applied = new Set(applications.map((a) => String(a.driveId?._id || a.driveId || a.drive?._id || '')));

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-7">
      <header className="border-b border-[#DCE3F5] pb-6">
        <p className="text-xs font-bold uppercase tracking-wider text-[#3154B8]">Campus Opportunities</p>
        <h1 className="mt-1 text-3xl font-extrabold text-[#20245B]">Institutional Placement Drives</h1>
        <p className="mt-2 text-sm text-[#66739A]">
          Search and filter placement drives by company name, industry, job type, or eligible program.
        </p>
      </header>

      <div className="rounded-2xl border border-[#DCE3F5] bg-white p-5 space-y-3 shadow-xs">
        <div className="grid md:grid-cols-12 gap-3">
          <div className="relative md:col-span-5">
            <Search className="absolute left-3 top-3 h-4 w-4 text-[#66739A]" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search company name, role, industry or skills…"
              aria-label="Search placement drives by company name, role, industry or skills"
              className="w-full rounded-xl border border-[#DCE3F5] bg-[#F5F6FF] py-2.5 pl-9 pr-3 text-sm text-[#252B63] outline-none focus:border-[#3154B8]"
            />
          </div>

          <div className="md:col-span-3">
            <select
              value={industry}
              onChange={(e) => setIndustry(e.target.value)}
              aria-label="Filter by industry"
              className="w-full rounded-xl border border-[#DCE3F5] bg-[#F5F6FF] px-3 py-2.5 text-sm text-[#252B63]"
            >
              <option value="All">All Industries</option>
              {industryOptions.map((ind) => (
                <option key={ind} value={ind}>
                  {ind}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-2">
            <select
              value={jobType}
              onChange={(e) => setJobType(e.target.value)}
              aria-label="Filter by job type"
              className="w-full rounded-xl border border-[#DCE3F5] bg-[#F5F6FF] px-3 py-2.5 text-sm text-[#252B63]"
            >
              <option value="All">All Job Types</option>
              {jobTypeOptions.map((type) => (
                <option key={type} value={type}>
                  {type}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-2">
            <select
              value={course}
              onChange={(e) => setCourse(e.target.value)}
              aria-label="Filter by eligible course"
              className="w-full rounded-xl border border-[#DCE3F5] bg-[#F5F6FF] px-3 py-2.5 text-sm text-[#252B63]"
            >
              <option value="All">All Courses</option>
              {courseOptions.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#66739A]">
          <span>
            Showing{' '}
            <strong className="text-[#20245B]">
              {filtered.length === 0 ? '0' : `${pageStart}–${pageEnd}`}
            </strong>{' '}
            of <strong className="text-[#20245B]">{filtered.length}</strong> placement drives
            {hasActiveFilters && drivesTotal > 0 ? ` (from ${drivesTotal} total)` : ''}
          </span>
          <div className="flex items-center gap-2">
            {user?.role === 'student' && (
              <button
                type="button"
                onClick={() => setSavedOnly((v) => !v)}
                className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-semibold ${savedOnly ? 'border-amber-400 bg-amber-50 text-amber-800' : 'border-[#DCE3F5] text-[#252B63] hover:bg-[#F5F6FF]'}`}
              >
                <Bookmark className="h-3.5 w-3.5" /> Saved Only ({savedIds.size})
              </button>
            )}
            {hasActiveFilters && (
              <button
                type="button"
                onClick={clearFilters}
                className="inline-flex items-center gap-1 rounded-lg border border-[#DCE3F5] px-2.5 py-1 text-xs font-semibold text-[#3154B8] hover:bg-[#F5F6FF]"
              >
                <X className="h-3.5 w-3.5" /> Clear filters
              </button>
            )}
          </div>
        </div>
      </div>

      {studentWarning && !error && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-800">
          <span>{studentWarning}</span>
          <button type="button" onClick={load} className="font-bold underline">
            Retry
          </button>
        </div>
      )}

      {loading ? (
        <p className="rounded-xl border border-[#DCE3F5] bg-white p-6 text-sm text-[#66739A]">
          Loading placement drives…
        </p>
      ) : error ? (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-5 text-sm text-rose-700">
          {error}
          <button type="button" onClick={load} className="ml-3 font-bold underline">
            Retry
          </button>
        </div>
      ) : filtered.length ? (
        <>
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-5">
            {pagedDrives.map((d) => {
            const id = d._id || d.id;
            const hasApplied = applied.has(String(id));
            const typeLabel = d.jobType || d.opportunityType || 'Opportunity';
            return (
              <article key={id} className="rounded-2xl border border-[#DCE3F5] bg-white p-5 flex flex-col">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#F5F6FF] font-bold text-[#20245B]">
                    {(d.companyName || 'C').slice(0, 1)}
                  </div>
                  <div className="flex flex-col items-end gap-1">
                    <div className="flex items-center gap-1.5">
                      <span className="rounded-full bg-blue-50 px-2.5 py-1 text-[10px] font-bold text-[#3154B8]">
                        {d.status}
                      </span>
                      {user?.role === 'student' && (
                        <button
                          type="button"
                          onClick={() => toggleSave(d)}
                          disabled={savingId === String(id)}
                          aria-label={savedIds.has(String(id)) ? 'Remove from saved jobs' : 'Save job'}
                          className={`rounded-lg border p-1.5 ${savedIds.has(String(id)) ? 'border-amber-300 bg-amber-50 text-amber-700' : 'border-[#DCE3F5] text-[#66739A] hover:text-[#20245B]'}`}
                        >
                          {savedIds.has(String(id)) ? <BookmarkCheck className="h-3.5 w-3.5" /> : <Bookmark className="h-3.5 w-3.5" />}
                        </button>
                      )}
                    </div>
                    {d.isDemoData && (
                      <span className="rounded-full bg-amber-50 border border-amber-200 px-2 py-0.5 text-[9px] font-bold text-amber-800">
                        DEMO / SAMPLE
                      </span>
                    )}
                    {recommended.has(String(id)) && (
                      <span className="rounded-full bg-emerald-50 px-2 py-1 text-[9px] font-bold text-emerald-700">
                        Recommended for you
                      </span>
                    )}
                  </div>
                </div>
                <h2 className="mt-4 font-bold text-[#252B63]">{d.jobRole || d.jobTitle}</h2>
                <p className="mt-1 text-sm font-semibold text-[#3154B8]">{d.companyName}</p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  <span className="inline-flex w-fit rounded-full bg-blue-50 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-[#3154B8]">
                    {typeLabel}
                  </span>
                  {d.industry && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#F5F6FF] border border-[#DCE3F5] px-2.5 py-1 text-[10px] font-semibold text-[#252B63]">
                      <Building2 className="h-3 w-3 text-[#3154B8]" />
                      {d.industry}
                    </span>
                  )}
                </div>
                <div className="mt-4 space-y-2 border-y border-[#DCE3F5] py-3 text-xs text-[#66739A]">
                  <p className="flex items-center gap-2">
                    <BriefcaseBusiness className="h-3.5 w-3.5" />
                    {typeLabel}{d.workMode ? ` • ${d.workMode}` : ''}
                  </p>
                  <p className="flex items-center gap-2">
                    <MapPin className="h-3.5 w-3.5" />
                    {d.location || 'Location not specified'}
                  </p>
                  {d.vacancies > 0 && (
                    <p className="flex items-center gap-2">
                      <Users className="h-3.5 w-3.5" />
                      {d.vacancies} {d.vacancies === 1 ? 'opening' : 'openings'}
                    </p>
                  )}
                  <p className="flex items-center gap-2">
                    <CalendarDays className="h-3.5 w-3.5" />
                    Apply by:{' '}
                    {d.applicationDeadline
                      ? new Date(d.applicationDeadline).toLocaleDateString()
                      : 'Not specified'}
                  </p>
                  <p>
                    <b className="text-[#252B63]">Package:</b>{' '}
                    {d.package || (d.ctc ? `${d.ctc} LPA` : 'Not specified')}
                  </p>
                </div>
                <p className="mt-3 line-clamp-3 text-xs leading-5 text-[#66739A]">{d.description}</p>
                <button
                  disabled={hasApplied || applyingId === id || d.status !== 'Open'}
                  onClick={() => apply(d)}
                  className="mt-auto pt-5"
                >
                  <span
                    className={`flex w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold ${
                      hasApplied
                        ? 'bg-emerald-50 text-emerald-700'
                        : 'bg-[#20245B] text-white disabled:opacity-50'
                    }`}
                  >
                    {hasApplied ? 'Already Applied' : applyingId === id ? 'Submitting…' : 'Apply Now'}{' '}
                    <ArrowRight className="h-3.5 w-3.5" />
                  </span>
                </button>
              </article>
            );
          })}
          </div>
          {totalPages > 1 && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#DCE3F5] bg-white px-4 py-3 text-xs text-[#66739A]">
              <span>
                Page <strong className="text-[#20245B]">{safePage}</strong> of{' '}
                <strong className="text-[#20245B]">{totalPages}</strong>
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={safePage <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="rounded-lg border border-[#DCE3F5] px-3 py-1.5 font-semibold text-[#252B63] hover:bg-[#F5F6FF] disabled:opacity-40"
                >
                  Previous
                </button>
                <button
                  type="button"
                  disabled={safePage >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="rounded-lg border border-[#DCE3F5] px-3 py-1.5 font-semibold text-[#252B63] hover:bg-[#F5F6FF] disabled:opacity-40"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </>
      ) : (
        <div className="rounded-2xl border border-dashed border-[#BFC9E6] bg-white py-14 text-center">
          <BriefcaseBusiness className="mx-auto h-8 w-8 text-[#66739A]" />
          <h2 className="mt-3 font-semibold text-[#252B63]">No placement drives found</h2>
          <p className="mt-1 text-sm text-[#66739A]">
            Try adjusting your search or filter criteria, or check back later.
          </p>
          <button
            onClick={clearFilters}
            className="mt-4 text-xs font-semibold text-[#3154B8] underline"
          >
            Clear filters
          </button>
        </div>
      )}
    </div>
  );
};
