import React, { useEffect, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { api } from '../../services/api';
import { PlusCircle } from 'lucide-react';

const INDUSTRY_OPTIONS = [
  'IT & Software',
  'Banking & Finance',
  'Consulting',
  'E-Commerce',
  'EdTech',
  'Healthcare',
  'Manufacturing',
  'Core Engineering',
];

export const CreateDrivePage = ({ onSelectTab }) => {
  const { user, showToast } = useAuth();
  const [formData, setFormData] = useState({
    jobTitle: '',
    companyName: user?.companyName || '',
    industry: INDUSTRY_OPTIONS.includes(user?.industry) ? user.industry : user?.industry ? 'other' : 'IT & Software',
    jobRole: '',
    jobType: 'Full-Time',
    workMode: 'Hybrid',
    vacancies: 1,
    location: user?.location || '',
    ctcSalary: '',
    stipend: 'N/A',
    qualification: '',
    requiredExperience: 'Fresher',
    minCgpa: 6.5,
    allowedCourses: [],
    maxBacklogs: 0,
    graduationYear: 2026,
    skillsRequired: '',
    requiredDocuments: 'Updated Resume, Academic Marksheets',
    responsibilities: '',
    description: '',
    selectionRounds: 'Online Aptitude & Coding Test, Technical Interview, HR Interview',
    applicationDeadline: '',
  });
  const [customJobType, setCustomJobType] = useState('');
  const [customIndustry, setCustomIndustry] = useState(
    user?.industry && !INDUSTRY_OPTIONS.includes(user.industry) ? user.industry : ''
  );
  const [loading, setLoading] = useState(false);
  const [allowedCourseOther, setAllowedCourseOther] = useState('');

  useEffect(() => {
    if (!user) return;
    setFormData((prev) => ({
      ...prev,
      companyName: prev.companyName || user.companyName || '',
      location: prev.location || user.location || '',
      industry:
        prev.industry ||
        (INDUSTRY_OPTIONS.includes(user.industry) ? user.industry : user.industry ? 'other' : 'IT & Software'),
    }));
    if (user.industry && !INDUSTRY_OPTIONS.includes(user.industry) && !customIndustry) {
      setCustomIndustry(user.industry);
    }
  }, [user]);

  const handleSubmit = async (e, submitStatus = 'open') => {
    if (e && e.preventDefault) e.preventDefault();
    const resolvedJobType = formData.jobType === 'other' ? customJobType.trim() : formData.jobType;
    const resolvedIndustry = formData.industry === 'other' ? customIndustry.trim() : formData.industry;

    if (!formData.jobTitle || !formData.ctcSalary || !formData.description) {
      showToast('Please provide all mandatory drive details.', 'error');
      return;
    }
    if (!resolvedJobType) {
      showToast('Please enter a custom job type.', 'error');
      return;
    }
    if (!resolvedIndustry) {
      showToast('Please enter a custom industry.', 'error');
      return;
    }

    setLoading(true);
    try {
      const skills = formData.skillsRequired
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const rounds = formData.selectionRounds
        .split(',')
        .map((r) => r.trim())
        .filter(Boolean);
      const requiredDocuments = formData.requiredDocuments
        .split(',')
        .map((r) => r.trim())
        .filter(Boolean);

      await api.recruiter.createDrive(user?.id || 'usr_recruiter_1', {
        companyName: formData.companyName,
        industry: resolvedIndustry,
        jobTitle: formData.jobTitle,
        jobRole: formData.jobRole,
        jobType: resolvedJobType,
        workMode: formData.workMode,
        vacancies: Number(formData.vacancies) || 1,
        qualification: formData.qualification,
        responsibilities: formData.responsibilities,
        requiredExperience: formData.requiredExperience,
        requiredDocuments,
        opportunityType: resolvedJobType,
        location: formData.location,
        ctcSalary: formData.ctcSalary,
        stipend: formData.stipend,
        eligibilityCriteria: {
          minCgpa: Number(formData.minCgpa),
          allowedCourses: [
            ...formData.allowedCourses,
            ...(allowedCourseOther.trim() ? [allowedCourseOther.trim()] : []),
          ],
          maxBacklogs: Number(formData.maxBacklogs),
          graduationYear: Number(formData.graduationYear),
        },
        skillsRequired: skills,
        description: formData.description,
        selectionProcess: rounds,
        selectionRounds: rounds,
        applicationDeadline: formData.applicationDeadline,
        driveDate: new Date().toISOString(),
        status: submitStatus,
      });
      showToast(
        submitStatus === 'draft'
          ? 'Job saved as Draft. You can publish it anytime from My Drives.'
          : 'Placement drive published successfully! Eligible students can now apply.',
        'success'
      );
      onSelectTab('my-drives');
    } catch (err) {
      showToast(err.message || 'Failed to create drive', 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleToggleCourse = (course) => {
    if (formData.allowedCourses.includes(course)) {
      setFormData({
        ...formData,
        allowedCourses: formData.allowedCourses.filter((c) => c !== course),
      });
    } else {
      setFormData({
        ...formData,
        allowedCourses: [...formData.allowedCourses, course],
      });
    }
  };

  return (
    <div className="bg-white rounded-2xl border border-[#DCE3F5] p-6 sm:p-8 shadow-xs max-w-4xl space-y-6">
      <div className="border-b border-[#DCE3F5] pb-4">
        <h2 className="text-xl font-bold text-[#20245B]">Post a Campus Placement Drive</h2>
        <p className="text-xs text-[#66739A]">
          Specify role requirements, compensation, academic eligibility, and selection rounds.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-[#252B63] mb-1">Job Title / Designation *</label>
            <input
              type="text"
              required
              placeholder="e.g. Associate Software Engineer (Full-Stack)"
              value={formData.jobTitle}
              onChange={(e) => setFormData({ ...formData, jobTitle: e.target.value })}
              className="w-full px-3.5 py-2.5 bg-[#F5F6FF] border border-[#DCE3F5] rounded-xl text-xs text-[#252B63] focus:border-[#3154B8]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#252B63] mb-1">Company Name *</label>
            <input
              type="text"
              required
              value={formData.companyName}
              onChange={(e) => setFormData({ ...formData, companyName: e.target.value })}
              className="w-full px-3.5 py-2.5 bg-[#F5F6FF] border border-[#DCE3F5] rounded-xl text-xs text-[#252B63] focus:border-[#3154B8]"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <label className="block text-xs font-semibold text-[#252B63] mb-1">Industry *</label>
            <select
              value={formData.industry}
              onChange={(e) => setFormData({ ...formData, industry: e.target.value })}
              className="w-full px-3.5 py-2.5 bg-[#F5F6FF] border border-[#DCE3F5] rounded-xl text-xs text-[#252B63]"
            >
              {INDUSTRY_OPTIONS.map((ind) => (
                <option key={ind} value={ind}>
                  {ind}
                </option>
              ))}
              <option value="other">Other — Write your own</option>
            </select>
            {formData.industry === 'other' && (
              <input
                type="text"
                required
                value={customIndustry}
                onChange={(e) => setCustomIndustry(e.target.value)}
                placeholder="Write custom industry"
                className="mt-2 w-full px-3 py-2 bg-white border border-[#3154B8]/40 rounded-lg text-xs text-[#252B63]"
              />
            )}
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#252B63] mb-1">Job Type *</label>
            <select
              value={formData.jobType}
              onChange={(e) => setFormData({ ...formData, jobType: e.target.value })}
              className="w-full px-3.5 py-2.5 bg-[#F5F6FF] border border-[#DCE3F5] rounded-xl text-xs text-[#252B63]"
            >
              <option value="Full-Time">Full-Time (Direct Hire)</option>
              <option value="Part-time">Part-time</option>
              <option value="Internship">Internship Only</option>
              <option value="Contract">Contract</option>
              <option value="other">Other — Write your own</option>
            </select>
            {formData.jobType === 'other' && (
              <input
                type="text"
                required
                value={customJobType}
                onChange={(e) => setCustomJobType(e.target.value)}
                placeholder="Write custom job type"
                className="mt-2 w-full px-3 py-2 bg-white border border-[#3154B8]/40 rounded-lg text-xs text-[#252B63]"
              />
            )}
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#252B63] mb-1">CTC Package (Salary) *</label>
            <input
              type="text"
              required
              placeholder="e.g. 7.5 LPA"
              value={formData.ctcSalary}
              onChange={(e) => setFormData({ ...formData, ctcSalary: e.target.value })}
              className="w-full px-3.5 py-2.5 bg-[#F5F6FF] border border-[#DCE3F5] rounded-xl text-xs text-[#252B63]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#252B63] mb-1">Job Location *</label>
            <input
              type="text"
              required
              placeholder="e.g. Mohali / Gurgaon / Pan India"
              value={formData.location}
              onChange={(e) => setFormData({ ...formData, location: e.target.value })}
              className="w-full px-3.5 py-2.5 bg-[#F5F6FF] border border-[#DCE3F5] rounded-xl text-xs text-[#252B63]"
            />
          </div>
        </div>

        <div className="p-5 rounded-xl bg-[#F5F6FF] border border-[#DCE3F5] space-y-4">
          <h3 className="font-bold text-xs uppercase tracking-wider text-[#20245B]">
            Eligibility &amp; Academic Prerequisites
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#252B63] mb-1">Minimum CGPA (0 - 10)</label>
              <input
                type="number"
                step="0.1"
                min="0"
                max="10"
                value={formData.minCgpa}
                onChange={(e) => setFormData({ ...formData, minCgpa: parseFloat(e.target.value) || 0 })}
                className="w-full px-3 py-2 bg-white border border-[#DCE3F5] rounded-lg text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#252B63] mb-1">Maximum Active Backlogs</label>
              <input
                type="number"
                min="0"
                max="5"
                value={formData.maxBacklogs}
                onChange={(e) => setFormData({ ...formData, maxBacklogs: parseInt(e.target.value, 10) || 0 })}
                className="w-full px-3 py-2 bg-white border border-[#DCE3F5] rounded-lg text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#252B63] mb-1">Application Deadline *</label>
              <input
                type="date"
                required
                value={formData.applicationDeadline}
                onChange={(e) => setFormData({ ...formData, applicationDeadline: e.target.value })}
                className="w-full px-3 py-2 bg-white border border-[#DCE3F5] rounded-lg text-xs"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#252B63] mb-1.5">
              Eligible Academic Programs (Select all allowed)
            </label>
            <div className="flex flex-wrap gap-2">
              {['BCA', 'MCA', 'B.Tech CSE', 'B.Sc IT', 'M.Sc IT', 'B.Com', 'BBA'].map((c) => {
                const isSelected = formData.allowedCourses.includes(c);
                return (
                  <button
                    key={c}
                    type="button"
                    onClick={() => handleToggleCourse(c)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-[#3154B8] text-white shadow-2xs'
                        : 'bg-white border border-[#DCE3F5] text-[#252B63]'
                    }`}
                  >
                    {isSelected ? '✓ ' : '+ '} {c}
                  </button>
                );
              })}
            </div>
            <input
              type="text"
              value={allowedCourseOther}
              onChange={(e) => setAllowedCourseOther(e.target.value)}
              placeholder="Other — write your own eligible course / program (optional)"
              className="mt-3 w-full rounded-lg border border-[#DCE3F5] bg-white px-3 py-2 text-xs"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#252B63] mb-1">
            Required Skills (Comma separated)
          </label>
          <input
            type="text"
            value={formData.skillsRequired}
            onChange={(e) => setFormData({ ...formData, skillsRequired: e.target.value })}
            placeholder="e.g. Java, Python, SQL, REST APIs, Git"
            className="w-full px-3.5 py-2.5 bg-[#F5F6FF] border border-[#DCE3F5] rounded-xl text-xs text-[#252B63]"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#252B63] mb-1">
            Recruitment Selection Rounds (Comma separated)
          </label>
          <input
            type="text"
            value={formData.selectionRounds}
            onChange={(e) => setFormData({ ...formData, selectionRounds: e.target.value })}
            placeholder="e.g. Aptitude Test, Technical Interview, HR Interview"
            className="w-full px-3.5 py-2.5 bg-[#F5F6FF] border border-[#DCE3F5] rounded-xl text-xs text-[#252B63]"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-semibold text-[#252B63] mb-1">Work Mode</label>
            <select
              value={formData.workMode}
              onChange={(e) => setFormData({ ...formData, workMode: e.target.value })}
              className="w-full px-3.5 py-2.5 bg-[#F5F6FF] border border-[#DCE3F5] rounded-xl text-xs text-[#252B63]"
            >
              <option value="Hybrid">Hybrid</option>
              <option value="On-site">On-site</option>
              <option value="Remote">Remote</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#252B63] mb-1">Openings / Vacancies</label>
            <input
              type="number"
              min="1"
              value={formData.vacancies}
              onChange={(e) => setFormData({ ...formData, vacancies: e.target.value })}
              className="w-full px-3.5 py-2.5 bg-[#F5F6FF] border border-[#DCE3F5] rounded-xl text-xs text-[#252B63]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#252B63] mb-1">Experience Required</label>
            <input
              type="text"
              value={formData.requiredExperience}
              onChange={(e) => setFormData({ ...formData, requiredExperience: e.target.value })}
              placeholder="e.g. Fresher (0-1 yr)"
              className="w-full px-3.5 py-2.5 bg-[#F5F6FF] border border-[#DCE3F5] rounded-xl text-xs text-[#252B63]"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-[#252B63] mb-1">Qualification</label>
            <input
              type="text"
              value={formData.qualification}
              onChange={(e) => setFormData({ ...formData, qualification: e.target.value })}
              placeholder="e.g. BCA / MCA / B.Sc IT"
              className="w-full px-3.5 py-2.5 bg-[#F5F6FF] border border-[#DCE3F5] rounded-xl text-xs text-[#252B63]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#252B63] mb-1">Required Documents (Comma separated)</label>
            <input
              type="text"
              value={formData.requiredDocuments}
              onChange={(e) => setFormData({ ...formData, requiredDocuments: e.target.value })}
              className="w-full px-3.5 py-2.5 bg-[#F5F6FF] border border-[#DCE3F5] rounded-xl text-xs text-[#252B63]"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#252B63] mb-1">Key Responsibilities</label>
          <textarea
            rows={3}
            value={formData.responsibilities}
            onChange={(e) => setFormData({ ...formData, responsibilities: e.target.value })}
            placeholder="Outline day-to-day responsibilities and deliverables..."
            className="w-full px-3.5 py-2.5 bg-[#F5F6FF] border border-[#DCE3F5] rounded-xl text-xs text-[#252B63]"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#252B63] mb-1">
            Job Description &amp; Overview *
          </label>
          <textarea
            required
            rows={4}
            value={formData.description}
            onChange={(e) => setFormData({ ...formData, description: e.target.value })}
            placeholder="Provide full description of job role, expected technical stack, learning opportunities, and work culture..."
            className="w-full px-3.5 py-2.5 bg-[#F5F6FF] border border-[#DCE3F5] rounded-xl text-xs text-[#252B63]"
          />
        </div>

        <div className="pt-4 border-t border-[#DCE3F5] flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => onSelectTab('my-drives')}
            className="px-4 py-2 rounded-xl border border-[#DCE3F5] text-xs font-semibold text-[#252B63]"
          >
            Cancel
          </button>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={loading}
              onClick={(e) => handleSubmit(e, 'draft')}
              className="px-4 py-2.5 rounded-xl border border-[#3154B8] text-[#3154B8] bg-white hover:bg-[#F5F6FF] text-xs font-semibold cursor-pointer disabled:opacity-50"
            >
              Save as Draft
            </button>
            <button
              type="submit"
              disabled={loading}
              className="px-6 py-2.5 rounded-xl bg-[#3154B8] hover:bg-[#4268D5] text-white text-xs font-semibold flex items-center gap-2 shadow-xs cursor-pointer disabled:opacity-50"
            >
              <PlusCircle className="w-4 h-4" />
              <span>{loading ? 'Saving...' : 'Publish Campus Drive'}</span>
            </button>
          </div>
        </div>
      </form>
    </div>
  );
};
