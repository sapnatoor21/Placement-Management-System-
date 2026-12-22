import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext';
import { api } from '../../services/api';
import { StatusBadge } from '../../components/common/Badge';
import { Modal } from '../../components/common/Modal';
import { Search, RefreshCw } from 'lucide-react';

export const ApplicantsPage = ({ initialStatus = 'All' }) => {
  const { user, showToast } = useAuth();
  const [drives, setDrives] = useState([]);
  const [selectedDriveId, setSelectedDriveId] = useState('All');
  const [applicants, setApplicants] = useState([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState(initialStatus);
  const [selectedCandidate, setSelectedCandidate] = useState(null);

  const [updatingApp, setUpdatingApp] = useState(null);
  const [newStatus, setNewStatus] = useState('shortlisted');
  const [feedbackNote, setFeedbackNote] = useState('');
  const [internalNotes, setInternalNotes] = useState('');
  const [interviewResult, setInterviewResult] = useState('');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);
  const [interviewDate, setInterviewDate] = useState('');
  const [interviewTime, setInterviewTime] = useState('');
  const [interviewLink, setInterviewLink] = useState('');

  useEffect(() => {
    setStatusFilter(initialStatus);
  }, [initialStatus]);

  useEffect(() => {
    let active = true;
    const loadData = async () => {
      setLoading(true);
      setLoadError('');
      try {
        if (!user) return;
        if (user.role === 'admin') {
          const [allDrives, allApps] = await Promise.all([api.admin.getDrives(), api.admin.getApplications()]);
          if (active) {
            setDrives(allDrives);
            setApplicants(allApps);
          }
        } else {
          const [myDrives, allApps] = await Promise.all([
            api.recruiter.getMyDrives(user.id),
            api.recruiter.getApplications(),
          ]);
          if (active) {
            setDrives(myDrives);
            setApplicants(allApps);
          }
        }
      } catch (error) {
        console.error('Unable to load recruiter applications:', error);
        if (active) setLoadError(error.message || 'Applicants could not be loaded.');
      } finally {
        if (active) setLoading(false);
      }
    };
    loadData();
    return () => {
      active = false;
    };
  }, [user, reloadKey]);

  const filteredApplicants = applicants.filter((app) => {
    const matchesDrive = selectedDriveId === 'All' || app.driveId === selectedDriveId;
    const matchesStatus =
      statusFilter === 'All' ||
      (statusFilter === 'shortlisted'
        ? ['shortlisted', 'assessment_round', 'interview_scheduled', 'selected'].includes(app.status)
        : app.status === statusFilter);
    const studentName = app.student?.name || '';
    const enrollment = app.studentProfile?.enrollmentNumber || '';
    const matchesSearch =
      studentName.toLowerCase().includes(search.toLowerCase()) ||
      enrollment.toLowerCase().includes(search.toLowerCase()) ||
      (app.drive?.jobTitle || '').toLowerCase().includes(search.toLowerCase());
    return matchesDrive && matchesStatus && matchesSearch;
  });

  const handleOpenStatusModal = (app) => {
    setUpdatingApp(app);
    setNewStatus(app.status);
    setFeedbackNote(app.recruiterFeedback || '');
    setInternalNotes(app.internalNotes || '');
    setInterviewResult(app.interviewResult || '');
    setInterviewDate('');
    setInterviewTime('');
    setInterviewLink('');
  };

  const handleSaveStatus = async () => {
    if (!updatingApp) return;
    if (newStatus === 'interview_scheduled' && (!interviewDate || !interviewTime.trim())) {
      showToast('Enter the interview date and time before scheduling.', 'error');
      return;
    }
    try {
      const interviewDetails =
        newStatus === 'interview_scheduled'
          ? {
              scheduledDate: interviewDate,
              timeString: interviewTime,
              roundName: 'Technical & Coding Round 1',
              meetingLink: interviewLink,
            }
          : undefined;

      if (user.role === 'admin') {
        await api.admin.updateApplicantStatus(updatingApp.id, newStatus, feedbackNote, interviewDetails);
      } else {
        await api.recruiter.updateApplicantStatus(updatingApp.id, newStatus, feedbackNote, interviewDetails, {
          internalNotes,
          interviewResult,
        });
      }

      setApplicants((prev) =>
        prev.map((a) =>
          a.id === updatingApp.id
            ? { ...a, status: newStatus, recruiterFeedback: feedbackNote, internalNotes, interviewResult, interviewDetails }
            : a
        )
      );
      showToast(`Candidate status updated to '${newStatus.replace('_', ' ').toUpperCase()}'.`, 'success');
      setUpdatingApp(null);
    } catch (err) {
      showToast(err.message || 'Failed to update applicant status', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#DCE3F5] pb-4">
        <div>
          <h2 className="text-xl font-bold text-[#20245B]">Candidate Screening &amp; Evaluation</h2>
          <p className="text-xs text-[#66739A]">
            Review verified student profiles, evaluate project portfolios, and update recruitment round outcomes.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setReloadKey((k) => k + 1)}
          className="inline-flex items-center gap-1.5 rounded-xl border border-[#DCE3F5] bg-white px-3 py-2 text-xs font-semibold text-[#252B63] hover:border-[#3154B8]"
        >
          <RefreshCw className="h-3.5 w-3.5" /> Refresh
        </button>
      </div>

      <div className="bg-white rounded-2xl border border-[#DCE3F5] p-5 shadow-xs space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
          <div className="md:col-span-5 relative">
            <Search className="w-4 h-4 text-[#66739A] absolute left-3 top-3" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search candidate name, roll number, or role..."
              className="w-full pl-9 pr-3 py-2 bg-[#F5F6FF] border border-[#DCE3F5] rounded-xl text-xs text-[#252B63]"
            />
          </div>
          <div className="md:col-span-4">
            <select
              value={selectedDriveId}
              onChange={(e) => setSelectedDriveId(e.target.value)}
              className="w-full px-3 py-2 bg-[#F5F6FF] border border-[#DCE3F5] rounded-xl text-xs text-[#252B63]"
            >
              <option value="All">All Drives ({drives.length})</option>
              {drives.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.jobTitle}
                </option>
              ))}
            </select>
          </div>
          <div className="md:col-span-3">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="w-full px-3 py-2 bg-[#F5F6FF] border border-[#DCE3F5] rounded-xl text-xs text-[#252B63]"
            >
              <option value="All">All Statuses</option>
              <option value="applied">Applied</option>
              <option value="shortlisted">Shortlisted</option>
              <option value="interview_scheduled">Interview Scheduled</option>
              <option value="selected">Selected</option>
              <option value="rejected">Rejected</option>
            </select>
          </div>
        </div>
      </div>

      {loadError && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-700 flex items-center justify-between">
          <span>{loadError}</span>
          <button onClick={() => setReloadKey((k) => k + 1)} className="font-bold underline">
            Retry
          </button>
        </div>
      )}

      <div className="bg-white rounded-2xl border border-[#DCE3F5] shadow-xs overflow-hidden">
        {loading ? (
          <div className="py-16 text-center text-xs text-[#66739A]">Loading candidate applications...</div>
        ) : filteredApplicants.length === 0 ? (
          <div className="py-16 text-center text-xs text-[#66739A]">
            No candidate applications match your current filters.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F5F6FF] border-b border-[#DCE3F5] text-[#66739A] uppercase font-bold text-[10px] tracking-wider">
                <tr>
                  <th className="px-6 py-3.5">Candidate</th>
                  <th className="px-6 py-3.5">Drive / Role</th>
                  <th className="px-6 py-3.5">Academic Transcript</th>
                  <th className="px-6 py-3.5">Status</th>
                  <th className="px-6 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DCE3F5]">
                {filteredApplicants.map((app) => (
                  <tr key={app.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-full bg-[#20245B] text-white flex items-center justify-center font-bold text-xs">
                          {app.student?.name?.charAt(0) || 'S'}
                        </div>
                        <div>
                          <p className="font-bold text-[#252B63]">{app.student?.name}</p>
                          <p className="text-[11px] text-[#66739A]">
                            {app.studentProfile?.enrollmentNumber || 'Student'}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <p className="font-semibold text-[#252B63]">{app.drive?.jobTitle}</p>
                      <p className="text-[11px] text-[#66739A]">{app.drive?.companyName}</p>
                    </td>
                    <td className="px-6 py-4">
                      <p className="font-bold text-[#3154B8]">CGPA: {app.studentProfile?.cgpa ?? '—'}</p>
                      <p className="text-[11px] text-[#66739A]">
                        {app.studentProfile?.course || 'Course N/A'} • Backlogs:{' '}
                        {app.studentProfile?.backlogs ?? '—'}
                      </p>
                    </td>
                    <td className="px-6 py-4">
                      <StatusBadge status={app.status} />
                    </td>
                    <td className="px-6 py-4 text-right space-x-2">
                      <button
                        onClick={() => setSelectedCandidate(app)}
                        className="px-3 py-1.5 rounded-lg border border-[#DCE3F5] text-[#252B63] font-semibold hover:border-[#3154B8] hover:text-[#3154B8]"
                      >
                        Profile
                      </button>
                      <button
                        onClick={() => handleOpenStatusModal(app)}
                        className="px-3 py-1.5 rounded-lg bg-[#3154B8] text-white font-semibold hover:bg-[#4268D5]"
                      >
                        Update
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <Modal
        isOpen={!!selectedCandidate}
        onClose={() => setSelectedCandidate(null)}
        title={selectedCandidate?.student?.name || 'Candidate Transcript'}
        subtitle={`Enrollment / Roll: ${selectedCandidate?.studentProfile?.enrollmentNumber || 'Not specified'}`}
        maxWidth="lg"
      >
        {selectedCandidate && (
          <div className="space-y-5">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-4 rounded-xl bg-[#F5F6FF] border border-[#DCE3F5] text-xs">
              <div>
                <span className="text-[#66739A] block">Course</span>
                <span className="font-bold text-[#20245B]">{selectedCandidate.studentProfile?.course || '—'}</span>
              </div>
              <div>
                <span className="text-[#66739A] block">CGPA</span>
                <span className="font-bold text-[#3154B8]">{selectedCandidate.studentProfile?.cgpa ?? '—'}</span>
              </div>
              <div>
                <span className="text-[#66739A] block">10th / 12th</span>
                <span className="font-bold text-[#20245B]">
                  {selectedCandidate.studentProfile?.tenthPercentage ?? '—'}% /{' '}
                  {selectedCandidate.studentProfile?.twelfthPercentage ?? '—'}%
                </span>
              </div>
              <div>
                <span className="text-[#66739A] block">Backlogs</span>
                <span className="font-bold text-emerald-600">{selectedCandidate.studentProfile?.backlogs ?? '—'}</span>
              </div>
            </div>
            <div>
              <span className="text-xs font-bold uppercase text-[#20245B] block mb-1.5">Technical Skills</span>
              <div className="flex flex-wrap gap-1.5">
                {(selectedCandidate.studentProfile?.skills || []).map((sk, i) => (
                  <span
                    key={i}
                    className="px-2.5 py-0.5 rounded-md bg-blue-50 text-[#3154B8] text-xs font-semibold border border-blue-200"
                  >
                    {sk}
                  </span>
                ))}
              </div>
            </div>
            {selectedCandidate.studentProfile?.projects?.length > 0 && (
              <div>
                <span className="text-xs font-bold uppercase text-[#20245B] block mb-1.5">Applied Projects</span>
                <div className="space-y-2">
                  {selectedCandidate.studentProfile.projects.map((proj, i) => (
                    <div key={i} className="p-3 bg-slate-50 rounded-xl border border-slate-100 text-xs">
                      <p className="font-bold text-[#252B63]">{proj.title}</p>
                      <p className="text-slate-600 mt-0.5">{proj.description}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </Modal>

      <Modal
        isOpen={!!updatingApp}
        onClose={() => setUpdatingApp(null)}
        title="Update Candidate Recruitment Status"
        subtitle={`Candidate: ${updatingApp?.student?.name || ''}`}
        maxWidth="md"
      >
        {updatingApp && (
          <div className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-[#252B63] mb-1">Recruitment Stage</label>
              <select
                value={newStatus}
                onChange={(e) => setNewStatus(e.target.value)}
                className="w-full px-3.5 py-2.5 bg-[#F5F6FF] border border-[#DCE3F5] rounded-xl text-xs text-[#252B63]"
              >
                <option value="under_review">Under Review</option>
                <option value="shortlisted">Shortlisted for Test</option>
                <option value="assessment_round">Assessment Round</option>
                <option value="interview_scheduled">Interview Scheduled</option>
                <option value="selected">Selected / Offer Extended</option>
                <option value="rejected">Not Shortlisted (Reject)</option>
              </select>
            </div>
            {newStatus === 'interview_scheduled' && (
              <div className="p-4 rounded-xl bg-amber-50/80 border border-amber-200 space-y-3">
                <span className="text-xs font-bold text-amber-900 block">Interview Scheduling Details</span>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] text-amber-900 mb-0.5">Date</label>
                    <input
                      type="date"
                      value={interviewDate}
                      onChange={(e) => setInterviewDate(e.target.value)}
                      className="w-full px-2.5 py-1.5 bg-white border border-amber-300 rounded-lg text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-amber-900 mb-0.5">Time</label>
                    <input
                      type="text"
                      value={interviewTime}
                      onChange={(e) => setInterviewTime(e.target.value)}
                      placeholder="e.g. 11:30 AM IST"
                      className="w-full px-2.5 py-1.5 bg-white border border-amber-300 rounded-lg text-xs"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-[11px] text-amber-900 mb-0.5">Meeting / Video Link</label>
                  <input
                    type="url"
                    value={interviewLink}
                    onChange={(e) => setInterviewLink(e.target.value)}
                    placeholder="https://meet.google.com/..."
                    className="w-full px-2.5 py-1.5 bg-white border border-amber-300 rounded-lg text-xs"
                  />
                </div>
              </div>
            )}
            <div>
              <label className="block text-xs font-semibold text-[#252B63] mb-1">
                Recruiter Feedback &amp; Notes (Visible to candidate)
              </label>
              <textarea
                rows={3}
                value={feedbackNote}
                onChange={(e) => setFeedbackNote(e.target.value)}
                placeholder="e.g. Cleared technical screening. Proceeding to virtual panel..."
                className="w-full px-3.5 py-2.5 bg-[#F5F6FF] border border-[#DCE3F5] rounded-xl text-xs text-[#252B63]"
              />
            </div>
            {user?.role !== 'admin' && (
              <>
                <div>
                  <label className="block text-xs font-semibold text-[#252B63] mb-1">
                    Interview Result Summary
                  </label>
                  <input
                    type="text"
                    value={interviewResult}
                    onChange={(e) => setInterviewResult(e.target.value)}
                    placeholder="e.g. Strong SQL, Cleared Round 1, Hold, Not Selected"
                    className="w-full px-3.5 py-2 bg-[#F5F6FF] border border-[#DCE3F5] rounded-xl text-xs text-[#252B63]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#252B63] mb-1">
                    Internal Evaluation Notes (Recruiter Only — Not Shown to Student)
                  </label>
                  <textarea
                    rows={2}
                    value={internalNotes}
                    onChange={(e) => setInternalNotes(e.target.value)}
                    placeholder="Internal hiring notes..."
                    className="w-full px-3.5 py-2 bg-[#F5F6FF] border border-[#DCE3F5] rounded-xl text-xs text-[#252B63]"
                  />
                </div>
              </>
            )}
            <div className="pt-3 border-t border-[#DCE3F5] flex items-center justify-between">
              <button
                type="button"
                onClick={() => setUpdatingApp(null)}
                className="px-4 py-2 rounded-lg border border-[#DCE3F5] text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSaveStatus}
                className="px-5 py-2.5 rounded-lg bg-[#3154B8] text-white text-xs font-semibold hover:bg-[#4268D5]"
              >
                Save Status
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
