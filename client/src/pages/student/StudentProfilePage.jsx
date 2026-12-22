import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext';
import { api } from '../../services/api';
import {
  User,
  GraduationCap,
  Code,
  Award,
  FolderGit2,
  FileText,
  Lock,
  Plus,
  Trash2,
  Save,
  Briefcase,
  Bookmark,
  ShieldCheck,
  RotateCcw,
} from 'lucide-react';

const KNOWN_COURSES = ['BCA', 'MCA', 'B.Tech CSE', 'B.Sc IT', 'M.Sc IT', 'B.Com', 'BBA', 'B.Voc', 'B.Sc', 'M.Sc', 'BA', 'M.Com'];
const KNOWN_SEMESTERS = Array.from({ length: 8 }, (_, i) => `Semester ${i + 1}`);
const EDU_LEVELS = ['10th', '12th', 'Diploma', 'Graduation', 'Postgraduation', 'Other'];

const inputCls =
  'w-full rounded-xl border border-[#DCE3F5] bg-[#F5F6FF] px-3 py-2 text-sm text-[#252B63] outline-none focus:border-[#3154B8]';
const labelCls = 'block text-xs font-semibold text-[#252B63] mb-1';

const TagEditor = ({ label, items, onChange, placeholder }) => {
  const [val, setVal] = useState('');
  const add = () => {
    const clean = val.trim();
    if (!clean) return;
    if (!items.includes(clean)) onChange([...items, clean]);
    setVal('');
  };
  return (
    <div className="space-y-2">
      <label className={labelCls}>{label}</label>
      <div className="flex gap-2">
        <input
          value={val}
          onChange={(e) => setVal(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              add();
            }
          }}
          placeholder={placeholder}
          className={inputCls}
        />
        <button
          type="button"
          onClick={add}
          className="px-3 py-2 rounded-xl bg-[#20245B] text-white text-xs font-semibold shrink-0 flex items-center gap-1"
        >
          <Plus className="w-3.5 h-3.5" /> Add
        </button>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {items.map((item) => (
          <span
            key={item}
            className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 border border-[#DCE3F5] px-2.5 py-1 text-xs font-medium text-[#20245B]"
          >
            {item}
            <button
              type="button"
              onClick={() => onChange(items.filter((x) => x !== item))}
              className="text-rose-500 hover:text-rose-700"
              aria-label={`Remove ${item}`}
            >
              ×
            </button>
          </span>
        ))}
        {items.length === 0 && <span className="text-xs text-[#66739A]">None added yet.</span>}
      </div>
    </div>
  );
};

export const StudentProfilePage = () => {
  const { user, showToast, refreshUser } = useAuth();
  const [activeTab, setActiveTab] = useState('personal');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [loadedSnapshot, setLoadedSnapshot] = useState(null);

  // Meta flags
  const [isDemoData, setIsDemoData] = useState(false);
  const [isAcademicVerified, setIsAcademicVerified] = useState(false);
  const [isPlacementEligible, setIsPlacementEligible] = useState(true);

  // Personal
  const [name, setName] = useState(user?.name || '');
  const [fatherName, setFatherName] = useState('');
  const [motherName, setMotherName] = useState('');
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [gender, setGender] = useState('');
  const [profilePhoto, setProfilePhoto] = useState('');
  const [phone, setPhone] = useState(user?.phone || '');
  const [alternatePhone, setAlternatePhone] = useState('');
  const [address, setAddress] = useState('');
  const [city, setCity] = useState('');
  const [state, setState] = useState('');
  const [country, setCountry] = useState('India');
  const [pinCode, setPinCode] = useState('');

  // Academic
  const [collegeName, setCollegeName] = useState(user?.college || '');
  const [universityName, setUniversityName] = useState('');
  const [department, setDepartment] = useState('');
  const [className, setClassName] = useState('');
  const [enrollmentNumber, setEnrollmentNumber] = useState('');
  const [universityRegistrationNumber, setUniversityRegistrationNumber] = useState('');
  const [academicSession, setAcademicSession] = useState('');
  const [admissionYear, setAdmissionYear] = useState('');
  const [expectedPassingYear, setExpectedPassingYear] = useState('');
  const [course, setCourse] = useState('BCA');
  const [courseOther, setCourseOther] = useState('');
  const [semester, setSemester] = useState('Semester 6');
  const [semesterOther, setSemesterOther] = useState('');
  const [specialization, setSpecialization] = useState('');
  const [cgpa, setCgpa] = useState('');
  const [tenthPercentage, setTenthPercentage] = useState('');
  const [twelfthPercentage, setTwelfthPercentage] = useState('');
  const [graduationPercentage, setGraduationPercentage] = useState('');
  const [backlogs, setBacklogs] = useState(0);
  const [placementStatus, setPlacementStatus] = useState('Looking for Opportunities');

  // Education Records
  const [educationRecords, setEducationRecords] = useState([]);
  const [newEdu, setNewEdu] = useState({
    level: 'Graduation',
    institution: '',
    boardOrUniversity: '',
    stream: '',
    passingYear: '',
    marksObtained: '',
    percentage: '',
    cgpa: '',
  });

  // Skills & Bio
  const [bio, setBio] = useState('');
  const [skills, setSkills] = useState([]);
  const [programmingLanguages, setProgrammingLanguages] = useState([]);
  const [softSkills, setSoftSkills] = useState([]);
  const [toolsAndTechnologies, setToolsAndTechnologies] = useState([]);
  const [languagesKnown, setLanguagesKnown] = useState([]);
  const [achievements, setAchievements] = useState([]);
  const [newAchievement, setNewAchievement] = useState('');

  // Projects, Internships, Experience
  const [projects, setProjects] = useState([]);
  const [newProject, setNewProject] = useState({ title: '', description: '', techStack: '', githubUrl: '', liveUrl: '' });
  const [internships, setInternships] = useState([]);
  const [newInternship, setNewInternship] = useState({ company: '', role: '', duration: '', description: '', link: '' });
  const [workExperience, setWorkExperience] = useState([]);
  const [newExp, setNewExp] = useState({ company: '', role: '', duration: '', description: '' });

  // Certifications
  const [certifications, setCertifications] = useState([]);
  const [newCert, setNewCert] = useState({ title: '', issuer: '', issueDate: '', credentialUrl: '' });

  // Career preferences & Saved Jobs
  const [preferredRoles, setPreferredRoles] = useState([]);
  const [preferredIndustries, setPreferredIndustries] = useState([]);
  const [preferredLocations, setPreferredLocations] = useState([]);
  const [expectedSalary, setExpectedSalary] = useState('');
  const [jobType, setJobType] = useState('Full-time');
  const [workMode, setWorkMode] = useState('Hybrid');
  const [availability, setAvailability] = useState('Immediate');
  const [savedJobs, setSavedJobs] = useState([]);

  // Documents & Links
  const [linkedin, setLinkedin] = useState('');
  const [github, setGithub] = useState('');
  const [portfolioUrl, setPortfolioUrl] = useState('');
  const [resumeUrl, setResumeUrl] = useState('');
  const [documents, setDocuments] = useState([]);

  // Security
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');

  const applyProfileData = (prof) => {
    if (!prof) return;
    setLoadedSnapshot(prof);
    setIsDemoData(Boolean(prof.isDemoData));
    setIsAcademicVerified(Boolean(prof.isAcademicVerified));
    setIsPlacementEligible(prof.isPlacementEligible !== false);
    setName(prof.fullName || user?.name || '');
    setFatherName(prof.fatherName || '');
    setMotherName(prof.motherName || '');
    setDateOfBirth(prof.dateOfBirth || '');
    setGender(prof.gender || '');
    setProfilePhoto(prof.profilePhoto || '');
    setPhone(prof.phone || user?.phone || '');
    setAlternatePhone(prof.alternatePhone || '');
    setAddress(prof.address || '');
    setCity(prof.city || '');
    setState(prof.state || '');
    setCountry(prof.country || 'India');
    setPinCode(prof.pinCode || '');
    setCollegeName(prof.collegeName ?? user?.college ?? '');
    setUniversityName(prof.universityName || '');
    setDepartment(prof.department || '');
    setClassName(prof.className || '');
    setEnrollmentNumber(prof.enrollmentNumber || '');
    setUniversityRegistrationNumber(prof.universityRegistrationNumber || '');
    setAcademicSession(prof.academicSession || '');
    setAdmissionYear(prof.admissionYear ?? '');
    setExpectedPassingYear(prof.expectedPassingYear ?? prof.graduationYear ?? '');
    if (KNOWN_COURSES.includes(prof.course)) { setCourse(prof.course); setCourseOther(''); }
    else { setCourse(prof.course ? 'Other' : 'BCA'); setCourseOther(prof.course || ''); }
    if (KNOWN_SEMESTERS.includes(prof.semester)) { setSemester(prof.semester); setSemesterOther(''); }
    else { setSemester(prof.semester ? 'Other' : 'Semester 6'); setSemesterOther(prof.semester || ''); }
    setSpecialization(prof.specialization || '');
    setCgpa(prof.currentCGPA ?? prof.cgpa ?? '');
    setTenthPercentage(prof.tenthPercentage ?? '');
    setTwelfthPercentage(prof.twelfthPercentage ?? '');
    setGraduationPercentage(prof.graduationPercentage ?? '');
    setBacklogs(prof.backlogs || 0);
    setPlacementStatus(prof.placementStatus || 'Looking for Opportunities');
    setEducationRecords(Array.isArray(prof.educationRecords) ? prof.educationRecords : []);
    setBio(prof.professionalSummary || prof.bio || '');
    setSkills(prof.technicalSkills || prof.skills || []);
    setProgrammingLanguages(prof.programmingLanguages || []);
    setSoftSkills(prof.softSkills || []);
    setToolsAndTechnologies(prof.toolsAndTechnologies || []);
    setLanguagesKnown(prof.languagesKnown || []);
    setAchievements(prof.achievements || []);
    setProjects(prof.projects || []);
    setInternships(prof.internships || []);
    setWorkExperience(prof.workExperience || []);
    setCertifications(prof.certifications || []);
    setPreferredRoles(prof.preferredRoles || []);
    setPreferredIndustries(prof.preferredIndustries || []);
    setPreferredLocations(prof.preferredLocations || []);
    setExpectedSalary(prof.expectedSalary || '');
    setJobType(prof.jobType || 'Full-time');
    setWorkMode(prof.workMode || 'Hybrid');
    setAvailability(prof.availability || 'Immediate');
    setLinkedin(prof.linkedinUrl || prof.linkedin || '');
    setGithub(prof.githubUrl || prof.github || '');
    setPortfolioUrl(prof.portfolioUrl || '');
    setResumeUrl(prof.resumeUrl || '');
    setDocuments(Array.isArray(prof.documents) ? prof.documents : []);
  };

  useEffect(() => {
    if (!user) return;
    setLoading(true);
    Promise.all([
      api.student.getProfile(user.id).catch(() => null),
      api.student.getSavedJobs().catch(() => []),
    ])
      .then(([prof, saved]) => {
        applyProfileData(prof);
        setSavedJobs(saved || []);
      })
      .finally(() => setLoading(false));
  }, [user]);

  const handleSaveProfile = async () => {
    if (!user) return;
    if (course === 'Other' && !courseOther.trim()) { showToast('Please enter your course / degree.', 'error'); return; }
    if (semester === 'Other' && !semesterOther.trim()) { showToast('Please enter your current semester.', 'error'); return; }
    if (cgpa !== '' && (!Number.isFinite(Number(cgpa)) || Number(cgpa) < 1 || Number(cgpa) > 10)) {
      showToast('CGPA must be between 1 and 10, or left blank.', 'error');
      return;
    }
    setSaving(true);
    try {
      const updated = await api.student.updateProfile(user.id, {
        name: name.trim(),
        fullName: name.trim(),
        fatherName: fatherName.trim(),
        motherName: motherName.trim(),
        dateOfBirth,
        gender,
        profilePhoto: profilePhoto.trim(),
        phone: phone.trim(),
        alternatePhone: alternatePhone.trim(),
        address: address.trim(),
        city: city.trim(),
        state: state.trim(),
        country: country.trim(),
        pinCode: pinCode.trim(),
        collegeName: collegeName.trim(),
        universityName: universityName.trim(),
        department: department.trim(),
        className: className.trim(),
        enrollmentNumber: enrollmentNumber.trim(),
        universityRegistrationNumber: universityRegistrationNumber.trim(),
        academicSession: academicSession.trim(),
        admissionYear: admissionYear === '' ? null : Number(admissionYear),
        expectedPassingYear: expectedPassingYear === '' ? null : Number(expectedPassingYear),
        graduationYear: expectedPassingYear === '' ? null : Number(expectedPassingYear),
        course: course === 'Other' ? courseOther.trim() : course,
        semester: semester === 'Other' ? semesterOther.trim() : semester,
        specialization: specialization.trim(),
        cgpa: cgpa === '' ? null : Number(cgpa),
        currentCGPA: cgpa === '' ? null : Number(cgpa),
        tenthPercentage: tenthPercentage === '' ? null : Number(tenthPercentage),
        twelfthPercentage: twelfthPercentage === '' ? null : Number(twelfthPercentage),
        graduationPercentage: graduationPercentage === '' ? null : Number(graduationPercentage),
        backlogs: Number(backlogs) || 0,
        placementStatus,
        educationRecords,
        bio,
        professionalSummary: bio,
        skills,
        technicalSkills: skills,
        programmingLanguages,
        softSkills,
        toolsAndTechnologies,
        languagesKnown,
        achievements,
        projects,
        internships,
        workExperience,
        certifications,
        preferredRoles,
        preferredIndustries,
        preferredLocations,
        expectedSalary,
        jobType,
        workMode,
        availability,
        linkedin,
        github,
        portfolioUrl,
        resumeUrl,
        documents,
      });
      applyProfileData(updated);
      await refreshUser();
      showToast('Profile information saved and synchronized!', 'success');
    } catch (err) {
      showToast(err.message || 'Error updating profile', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleUnsaveJob = async (driveId) => {
    try {
      await api.student.unsaveJob(driveId);
      setSavedJobs((prev) => prev.filter((d) => String(d._id || d.id) !== String(driveId)));
      showToast('Job removed from saved list.', 'success');
    } catch (err) {
      showToast(err.message || 'Failed to remove saved job', 'error');
    }
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    if (newPassword !== confirmNewPassword) { showToast('New passwords do not match.', 'error'); return; }
    if (newPassword.length < 6) { showToast('New password must be at least 6 characters.', 'error'); return; }
    try {
      await api.auth.changePassword(user?.email || '', currentPassword, newPassword);
      showToast('Password changed successfully!', 'success');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmNewPassword('');
    } catch (err) {
      showToast(err.message || 'Failed to change password', 'error');
    }
  };

  const tabs = [
    { id: 'personal', label: 'Personal Details', icon: User },
    { id: 'academic', label: 'Academic & Education', icon: GraduationCap },
    { id: 'skills', label: 'Skills & Achievements', icon: Code },
    { id: 'experience', label: 'Projects & Experience', icon: FolderGit2 },
    { id: 'certifications', label: 'Certifications', icon: Award },
    { id: 'preferences', label: 'Career & Saved Jobs', icon: Bookmark },
    { id: 'resume', label: 'Documents & Links', icon: FileText },
    { id: 'security', label: 'Security', icon: Lock },
  ];

  if (loading) {
    return <div className="p-6 text-sm text-[#66739A]">Loading student profile...</div>;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-extrabold text-[#20245B]">Student Profile Management</h2>
          <div className="flex flex-wrap items-center gap-2 mt-1">
            {isDemoData && (
              <span className="rounded-full bg-amber-100 border border-amber-300 px-2.5 py-0.5 text-[11px] font-bold text-amber-800">
                DEMO / SAMPLE PROFILE
              </span>
            )}
            {isAcademicVerified && (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800">
                <ShieldCheck className="w-3 h-3" /> Academic Verified
              </span>
            )}
            <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${isPlacementEligible ? 'bg-blue-50 text-[#3154B8]' : 'bg-rose-100 text-rose-800'}`}>
              {isPlacementEligible ? 'Placement Eligible' : 'Eligibility Hold'}
            </span>
          </div>
        </div>
        {activeTab !== 'security' && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => applyProfileData(loadedSnapshot)}
              className="px-3.5 py-2 rounded-xl border border-[#DCE3F5] bg-white text-xs font-semibold text-[#252B63] flex items-center gap-1.5"
            >
              <RotateCcw className="w-3.5 h-3.5" /> Reset
            </button>
            <button
              type="button"
              onClick={handleSaveProfile}
              disabled={saving}
              className="px-4 py-2 rounded-xl bg-[#20245B] text-white text-xs font-semibold flex items-center gap-1.5 disabled:opacity-60"
            >
              <Save className="w-3.5 h-3.5" /> {saving ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        )}
      </div>

      <div className="flex items-center gap-1 overflow-x-auto pb-2 border-b border-[#DCE3F5]">
        {tabs.map((t) => {
          const Icon = t.icon;
          const active = activeTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              className={`shrink-0 px-3 py-2 rounded-t-xl text-xs font-semibold flex items-center gap-1.5 ${
                active ? 'bg-[#20245B] text-white' : 'text-[#66739A] hover:bg-[#F5F6FF] hover:text-[#20245B]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" /> {t.label}
            </button>
          );
        })}
      </div>

      <div className="rounded-2xl border border-[#DCE3F5] bg-white p-6 space-y-6">
        {activeTab === 'personal' && (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div><label className={labelCls}>Full Name</label><input value={name} onChange={(e) => setName(e.target.value)} className={inputCls} /></div>
            <div><label className={labelCls}>Father's Name</label><input value={fatherName} onChange={(e) => setFatherName(e.target.value)} className={inputCls} /></div>
            <div><label className={labelCls}>Mother's Name</label><input value={motherName} onChange={(e) => setMotherName(e.target.value)} className={inputCls} /></div>
            <div><label className={labelCls}>Email (Read-only)</label><input value={user?.email || ''} disabled className={`${inputCls} opacity-60`} /></div>
            <div><label className={labelCls}>Date of Birth</label><input type="date" value={dateOfBirth} onChange={(e) => setDateOfBirth(e.target.value)} className={inputCls} /></div>
            <div>
              <label className={labelCls}>Gender</label>
              <select value={gender} onChange={(e) => setGender(e.target.value)} className={inputCls}>
                <option value="">Select</option>
                <option value="Female">Female</option>
                <option value="Male">Male</option>
                <option value="Other">Other</option>
                <option value="Prefer not to say">Prefer not to say</option>
              </select>
            </div>
            <div><label className={labelCls}>Phone Number</label><input value={phone} onChange={(e) => setPhone(e.target.value)} className={inputCls} /></div>
            <div><label className={labelCls}>Alternate Phone</label><input value={alternatePhone} onChange={(e) => setAlternatePhone(e.target.value)} className={inputCls} /></div>
            <div><label className={labelCls}>Profile Photo URL</label><input value={profilePhoto} onChange={(e) => setProfilePhoto(e.target.value)} placeholder="https://..." className={inputCls} /></div>
            <div className="sm:col-span-2 lg:col-span-3"><label className={labelCls}>Street Address</label><input value={address} onChange={(e) => setAddress(e.target.value)} className={inputCls} /></div>
            <div><label className={labelCls}>City</label><input value={city} onChange={(e) => setCity(e.target.value)} className={inputCls} /></div>
            <div><label className={labelCls}>State</label><input value={state} onChange={(e) => setState(e.target.value)} className={inputCls} /></div>
            <div><label className={labelCls}>Country</label><input value={country} onChange={(e) => setCountry(e.target.value)} className={inputCls} /></div>
            <div><label className={labelCls}>PIN Code</label><input value={pinCode} onChange={(e) => setPinCode(e.target.value)} className={inputCls} /></div>
          </div>
        )}

        {activeTab === 'academic' && (
          <div className="space-y-8">
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <div><label className={labelCls}>College / Institute</label><input value={collegeName} onChange={(e) => setCollegeName(e.target.value)} className={inputCls} /></div>
              <div><label className={labelCls}>University</label><input value={universityName} onChange={(e) => setUniversityName(e.target.value)} className={inputCls} /></div>
              <div><label className={labelCls}>Department</label><input value={department} onChange={(e) => setDepartment(e.target.value)} className={inputCls} /></div>
              <div><label className={labelCls}>Class Name</label><input value={className} onChange={(e) => setClassName(e.target.value)} className={inputCls} /></div>
              <div><label className={labelCls}>Roll / Enrollment No.</label><input value={enrollmentNumber} onChange={(e) => setEnrollmentNumber(e.target.value)} className={inputCls} /></div>
              <div><label className={labelCls}>University Reg. No.</label><input value={universityRegistrationNumber} onChange={(e) => setUniversityRegistrationNumber(e.target.value)} className={inputCls} /></div>
              <div>
                <label className={labelCls}>Course / Degree</label>
                <select value={course} onChange={(e) => setCourse(e.target.value)} className={inputCls}>
                  {KNOWN_COURSES.map((c) => <option key={c} value={c}>{c}</option>)}
                  <option value="Other">Other</option>
                </select>
                {course === 'Other' && <input value={courseOther} onChange={(e) => setCourseOther(e.target.value)} placeholder="Enter course" className={`${inputCls} mt-2`} />}
              </div>
              <div>
                <label className={labelCls}>Current Semester</label>
                <select value={semester} onChange={(e) => setSemester(e.target.value)} className={inputCls}>
                  {KNOWN_SEMESTERS.map((s) => <option key={s} value={s}>{s}</option>)}
                  <option value="Other">Other</option>
                </select>
                {semester === 'Other' && <input value={semesterOther} onChange={(e) => setSemesterOther(e.target.value)} placeholder="Enter semester" className={`${inputCls} mt-2`} />}
              </div>
              <div><label className={labelCls}>Specialization</label><input value={specialization} onChange={(e) => setSpecialization(e.target.value)} className={inputCls} /></div>
              <div><label className={labelCls}>Academic Session</label><input value={academicSession} onChange={(e) => setAcademicSession(e.target.value)} placeholder="e.g. 2023-2026" className={inputCls} /></div>
              <div><label className={labelCls}>Admission Year</label><input type="number" value={admissionYear} onChange={(e) => setAdmissionYear(e.target.value)} className={inputCls} /></div>
              <div><label className={labelCls}>Expected Passing Year</label><input type="number" value={expectedPassingYear} onChange={(e) => setExpectedPassingYear(e.target.value)} className={inputCls} /></div>
              <div><label className={labelCls}>Current CGPA (1-10)</label><input type="number" step="0.01" min="1" max="10" value={cgpa} onChange={(e) => setCgpa(e.target.value)} className={inputCls} /></div>
              <div><label className={labelCls}>Active Backlogs</label><input type="number" min="0" value={backlogs} onChange={(e) => setBacklogs(e.target.value)} className={inputCls} /></div>
              <div>
                <label className={labelCls}>Placement Status</label>
                <select value={placementStatus} onChange={(e) => setPlacementStatus(e.target.value)} className={inputCls}>
                  <option value="Looking for Opportunities">Looking for Opportunities</option>
                  <option value="Actively Applying">Actively Applying</option>
                  <option value="Placed">Placed</option>
                  <option value="Higher Studies">Higher Studies</option>
                </select>
              </div>
              <div><label className={labelCls}>10th Percentage (%)</label><input type="number" step="0.01" value={tenthPercentage} onChange={(e) => setTenthPercentage(e.target.value)} className={inputCls} /></div>
              <div><label className={labelCls}>12th Percentage (%)</label><input type="number" step="0.01" value={twelfthPercentage} onChange={(e) => setTwelfthPercentage(e.target.value)} className={inputCls} /></div>
              <div><label className={labelCls}>Graduation %</label><input type="number" step="0.01" value={graduationPercentage} onChange={(e) => setGraduationPercentage(e.target.value)} className={inputCls} /></div>
            </div>

            <div className="border-t border-[#DCE3F5] pt-6 space-y-4">
              <h3 className="text-sm font-bold text-[#20245B]">Separate Education Records (10th / 12th / Diploma / Graduation / PG)</h3>
              <div className="space-y-2">
                {educationRecords.map((rec, idx) => (
                  <div key={idx} className="rounded-xl border border-[#DCE3F5] bg-[#F5F6FF] p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="text-xs space-y-0.5">
                      <p className="font-bold text-[#20245B]">{rec.level} — {rec.institution || 'Institution'} ({rec.passingYear || 'Year'})</p>
                      <p className="text-[#66739A]">{rec.boardOrUniversity} {rec.stream ? `• ${rec.stream}` : ''} {rec.percentage ? `• ${rec.percentage}%` : ''} {rec.cgpa ? `• CGPA ${rec.cgpa}` : ''}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => { if (window.confirm('Delete this education record?')) setEducationRecords(educationRecords.filter((_, i) => i !== idx)); }}
                      className="text-rose-600 hover:text-rose-800 text-xs font-semibold flex items-center gap-1 self-end sm:self-center"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> Delete
                    </button>
                  </div>
                ))}
                {educationRecords.length === 0 && <p className="text-xs text-[#66739A]">No separate education records added yet.</p>}
              </div>
              <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3 rounded-xl border border-dashed border-[#BFC9E6] p-4">
                <select value={newEdu.level} onChange={(e) => setNewEdu({ ...newEdu, level: e.target.value })} className={inputCls}>
                  {EDU_LEVELS.map((l) => <option key={l} value={l}>{l}</option>)}
                </select>
                <input value={newEdu.institution} onChange={(e) => setNewEdu({ ...newEdu, institution: e.target.value })} placeholder="School / College" className={inputCls} />
                <input value={newEdu.boardOrUniversity} onChange={(e) => setNewEdu({ ...newEdu, boardOrUniversity: e.target.value })} placeholder="Board / University" className={inputCls} />
                <input value={newEdu.stream} onChange={(e) => setNewEdu({ ...newEdu, stream: e.target.value })} placeholder="Stream / Branch" className={inputCls} />
                <input type="number" value={newEdu.passingYear} onChange={(e) => setNewEdu({ ...newEdu, passingYear: e.target.value })} placeholder="Passing Year" className={inputCls} />
                <input value={newEdu.marksObtained} onChange={(e) => setNewEdu({ ...newEdu, marksObtained: e.target.value })} placeholder="Marks Obtained" className={inputCls} />
                <input type="number" step="0.01" value={newEdu.percentage} onChange={(e) => setNewEdu({ ...newEdu, percentage: e.target.value })} placeholder="Percentage" className={inputCls} />
                <button
                  type="button"
                  onClick={() => {
                    if (!newEdu.institution.trim()) { showToast('Enter school or college name.', 'error'); return; }
                    setEducationRecords([...educationRecords, { ...newEdu, passingYear: newEdu.passingYear ? Number(newEdu.passingYear) : null, percentage: newEdu.percentage ? Number(newEdu.percentage) : null, cgpa: newEdu.cgpa ? Number(newEdu.cgpa) : null }]);
                    setNewEdu({ level: 'Graduation', institution: '', boardOrUniversity: '', stream: '', passingYear: '', marksObtained: '', percentage: '', cgpa: '' });
                  }}
                  className="rounded-xl bg-[#3154B8] text-white text-xs font-semibold px-3 py-2 flex items-center justify-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" /> Add Education
                </button>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'skills' && (
          <div className="space-y-6">
            <div>
              <label className={labelCls}>Professional Summary / Career Objective</label>
              <textarea rows={3} value={bio} onChange={(e) => setBio(e.target.value)} className={inputCls} placeholder="Brief summary of your skills and placement goals..." />
            </div>
            <div className="grid md:grid-cols-2 gap-6">
              <TagEditor label="Technical Skills" items={skills} onChange={setSkills} placeholder="e.g. React, SQL, REST APIs" />
              <TagEditor label="Programming Languages" items={programmingLanguages} onChange={setProgrammingLanguages} placeholder="e.g. Python, JavaScript, C++" />
              <TagEditor label="Soft Skills" items={softSkills} onChange={setSoftSkills} placeholder="e.g. Communication, Teamwork" />
              <TagEditor label="Tools & Technologies" items={toolsAndTechnologies} onChange={setToolsAndTechnologies} placeholder="e.g. Git, Excel, Power BI" />
              <TagEditor label="Languages Known" items={languagesKnown} onChange={setLanguagesKnown} placeholder="e.g. English, Hindi, Punjabi" />
            </div>
            <div className="border-t border-[#DCE3F5] pt-5 space-y-3">
              <label className={labelCls}>Achievements & Extracurriculars</label>
              <div className="flex gap-2">
                <input value={newAchievement} onChange={(e) => setNewAchievement(e.target.value)} placeholder="Add an award, hackathon, or club leadership role" className={inputCls} />
                <button
                  type="button"
                  onClick={() => {
                    if (!newAchievement.trim()) return;
                    setAchievements([...achievements, newAchievement.trim()]);
                    setNewAchievement('');
                  }}
                  className="px-3 py-2 rounded-xl bg-[#20245B] text-white text-xs font-semibold shrink-0"
                >
                  Add
                </button>
              </div>
              <ul className="space-y-2">
                {achievements.map((a, idx) => (
                  <li key={idx} className="flex items-center justify-between gap-2 rounded-xl bg-[#F5F6FF] px-3 py-2 text-xs text-[#252B63]">
                    <span>{a}</span>
                    <button type="button" onClick={() => setAchievements(achievements.filter((_, i) => i !== idx))} className="text-rose-600"><Trash2 className="w-3.5 h-3.5" /></button>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        )}

        {activeTab === 'experience' && (
          <div className="space-y-8">
            <div className="space-y-3">
              <h3 className="text-sm font-bold text-[#20245B]">Projects</h3>
              {projects.map((p, idx) => (
                <div key={idx} className="rounded-xl border border-[#DCE3F5] bg-[#F5F6FF] p-4 flex justify-between gap-3">
                  <div className="space-y-1 text-xs">
                    <p className="font-bold text-[#20245B]">{p.title}</p>
                    <p className="text-[#66739A]">{p.description}</p>
                    <p className="text-[#3154B8]">{(p.techStack || p.technologies || []).join(', ')}</p>
                    <div className="flex flex-wrap gap-3">
                      {p.githubUrl && <a href={p.githubUrl} target="_blank" rel="noopener noreferrer" className="underline text-[#3154B8]">GitHub</a>}
                      {p.liveUrl && <a href={p.liveUrl} target="_blank" rel="noopener noreferrer" className="underline text-emerald-700">Live Demo</a>}
                    </div>
                  </div>
                  <button type="button" onClick={() => setProjects(projects.filter((_, i) => i !== idx))} className="text-rose-600 self-start"><Trash2 className="w-4 h-4" /></button>
                </div>
              ))}
              <div className="grid sm:grid-cols-2 gap-3 rounded-xl border border-dashed border-[#BFC9E6] p-4">
                <input value={newProject.title} onChange={(e) => setNewProject({ ...newProject, title: e.target.value })} placeholder="Project Title" className={inputCls} />
                <input value={newProject.techStack} onChange={(e) => setNewProject({ ...newProject, techStack: e.target.value })} placeholder="Tech Stack (comma separated)" className={inputCls} />
                <input value={newProject.githubUrl} onChange={(e) => setNewProject({ ...newProject, githubUrl: e.target.value })} placeholder="GitHub Link (https://...)" className={inputCls} />
                <input value={newProject.liveUrl} onChange={(e) => setNewProject({ ...newProject, liveUrl: e.target.value })} placeholder="Live Demo Link (https://...)" className={inputCls} />
                <textarea rows={2} value={newProject.description} onChange={(e) => setNewProject({ ...newProject, description: e.target.value })} placeholder="Description" className={`${inputCls} sm:col-span-2`} />
                <button
                  type="button"
                  onClick={() => {
                    if (!newProject.title.trim() || !newProject.description.trim()) { showToast('Provide project title and description.', 'error'); return; }
                    setProjects([...projects, { ...newProject, techStack: newProject.techStack.split(',').map((s) => s.trim()).filter(Boolean) }]);
                    setNewProject({ title: '', description: '', techStack: '', githubUrl: '', liveUrl: '' });
                  }}
                  className="rounded-xl bg-[#3154B8] text-white text-xs font-semibold px-4 py-2 w-fit flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" /> Add Project
                </button>
              </div>
            </div>

            <div className="border-t border-[#DCE3F5] pt-6 space-y-3">
              <h3 className="text-sm font-bold text-[#20245B] flex items-center gap-1.5"><Briefcase className="w-4 h-4" /> Internships</h3>
              {internships.map((it, idx) => (
                <div key={idx} className="rounded-xl border border-[#DCE3F5] bg-[#F5F6FF] p-4 flex justify-between gap-3">
                  <div className="text-xs space-y-1">
                    <p className="font-bold text-[#20245B]">{it.role} — {it.company}</p>
                    <p className="text-[#66739A]">{it.duration}</p>
                    <p className="text-[#252B63]">{it.description}</p>
                  </div>
                  <button type="button" onClick={() => setInternships(internships.filter((_, i) => i !== idx))} className="text-rose-600 self-start"><Trash2 className="w-4 h-4" /></button>
                </div>
              ))}
              <div className="grid sm:grid-cols-3 gap-3 rounded-xl border border-dashed border-[#BFC9E6] p-4">
                <input value={newInternship.company} onChange={(e) => setNewInternship({ ...newInternship, company: e.target.value })} placeholder="Company" className={inputCls} />
                <input value={newInternship.role} onChange={(e) => setNewInternship({ ...newInternship, role: e.target.value })} placeholder="Role" className={inputCls} />
                <input value={newInternship.duration} onChange={(e) => setNewInternship({ ...newInternship, duration: e.target.value })} placeholder="Duration (e.g. Jun-Aug 2025)" className={inputCls} />
                <textarea rows={2} value={newInternship.description} onChange={(e) => setNewInternship({ ...newInternship, description: e.target.value })} placeholder="Responsibilities & impact" className={`${inputCls} sm:col-span-3`} />
                <button
                  type="button"
                  onClick={() => {
                    if (!newInternship.company.trim() || !newInternship.role.trim()) { showToast('Enter company and role.', 'error'); return; }
                    setInternships([...internships, { ...newInternship }]);
                    setNewInternship({ company: '', role: '', duration: '', description: '', link: '' });
                  }}
                  className="rounded-xl bg-[#3154B8] text-white text-xs font-semibold px-4 py-2 w-fit"
                >
                  Add Internship
                </button>
              </div>
            </div>

            <div className="border-t border-[#DCE3F5] pt-6 space-y-3">
              <h3 className="text-sm font-bold text-[#20245B]">Work Experience</h3>
              {workExperience.map((ex, idx) => (
                <div key={idx} className="rounded-xl border border-[#DCE3F5] bg-[#F5F6FF] p-4 flex justify-between gap-3">
                  <div className="text-xs space-y-1">
                    <p className="font-bold text-[#20245B]">{ex.role} — {ex.company}</p>
                    <p className="text-[#66739A]">{ex.duration}</p>
                    <p className="text-[#252B63]">{ex.description}</p>
                  </div>
                  <button type="button" onClick={() => setWorkExperience(workExperience.filter((_, i) => i !== idx))} className="text-rose-600 self-start"><Trash2 className="w-4 h-4" /></button>
                </div>
              ))}
              <div className="grid sm:grid-cols-3 gap-3 rounded-xl border border-dashed border-[#BFC9E6] p-4">
                <input value={newExp.company} onChange={(e) => setNewExp({ ...newExp, company: e.target.value })} placeholder="Company" className={inputCls} />
                <input value={newExp.role} onChange={(e) => setNewExp({ ...newExp, role: e.target.value })} placeholder="Role" className={inputCls} />
                <input value={newExp.duration} onChange={(e) => setNewExp({ ...newExp, duration: e.target.value })} placeholder="Duration" className={inputCls} />
                <textarea rows={2} value={newExp.description} onChange={(e) => setNewExp({ ...newExp, description: e.target.value })} placeholder="Summary" className={`${inputCls} sm:col-span-3`} />
                <button
                  type="button"
                  onClick={() => {
                    if (!newExp.company.trim() || !newExp.role.trim()) { showToast('Enter company and role.', 'error'); return; }
                    setWorkExperience([...workExperience, { ...newExp }]);
                    setNewExp({ company: '', role: '', duration: '', description: '' });
                  }}
                  className="rounded-xl bg-[#3154B8] text-white text-xs font-semibold px-4 py-2 w-fit"
                >
                  Add Experience
                </button>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'certifications' && (
          <div className="space-y-4">
            <div className="space-y-2">
              {certifications.map((c, idx) => (
                <div key={idx} className="rounded-xl border border-[#DCE3F5] bg-[#F5F6FF] p-3 flex items-center justify-between gap-3">
                  <div className="text-xs space-y-0.5">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-bold text-[#20245B]">{c.title || c.name}</span>
                      {c.isDemo && <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">DEMO / SAMPLE</span>}
                    </div>
                    <p className="text-[#66739A]">{c.issuer} {c.issueDate || c.year ? `• ${c.year || String(c.issueDate).slice(0, 4)}` : ''}</p>
                    {c.credentialUrl && <a href={c.credentialUrl} target="_blank" rel="noopener noreferrer" className="underline text-[#3154B8]">View Credential</a>}
                  </div>
                  <button type="button" onClick={() => setCertifications(certifications.filter((_, i) => i !== idx))} className="text-rose-600"><Trash2 className="w-4 h-4" /></button>
                </div>
              ))}
              {certifications.length === 0 && <p className="text-xs text-[#66739A]">No certifications added yet.</p>}
            </div>
            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3 rounded-xl border border-dashed border-[#BFC9E6] p-4">
              <input value={newCert.title} onChange={(e) => setNewCert({ ...newCert, title: e.target.value })} placeholder="Certificate Title" className={inputCls} />
              <input value={newCert.issuer} onChange={(e) => setNewCert({ ...newCert, issuer: e.target.value })} placeholder="Issuer Organization" className={inputCls} />
              <input type="date" value={newCert.issueDate} onChange={(e) => setNewCert({ ...newCert, issueDate: e.target.value })} className={inputCls} />
              <input value={newCert.credentialUrl} onChange={(e) => setNewCert({ ...newCert, credentialUrl: e.target.value })} placeholder="Credential URL (optional)" className={inputCls} />
              <button
                type="button"
                onClick={() => {
                  if (!newCert.title.trim() || !newCert.issuer.trim()) { showToast('Provide title and issuer.', 'error'); return; }
                  setCertifications([...certifications, { ...newCert, name: newCert.title }]);
                  setNewCert({ title: '', issuer: '', issueDate: '', credentialUrl: '' });
                }}
                className="rounded-xl bg-[#3154B8] text-white text-xs font-semibold px-4 py-2 w-fit"
              >
                Add Certification
              </button>
            </div>
          </div>
        )}

        {activeTab === 'preferences' && (
          <div className="space-y-8">
            <div className="grid md:grid-cols-2 gap-6">
              <TagEditor label="Preferred Job Roles" items={preferredRoles} onChange={setPreferredRoles} placeholder="e.g. Software Developer, Data Analyst" />
              <TagEditor label="Preferred Industries" items={preferredIndustries} onChange={setPreferredIndustries} placeholder="e.g. IT, EdTech, Analytics" />
              <TagEditor label="Preferred Locations" items={preferredLocations} onChange={setPreferredLocations} placeholder="e.g. Jalandhar, Chandigarh, Remote" />
              <div className="grid sm:grid-cols-2 gap-3">
                <div><label className={labelCls}>Expected Salary / Stipend</label><input value={expectedSalary} onChange={(e) => setExpectedSalary(e.target.value)} placeholder="e.g. 3.5 - 5.5 LPA" className={inputCls} /></div>
                <div><label className={labelCls}>Availability</label><input value={availability} onChange={(e) => setAvailability(e.target.value)} placeholder="e.g. Immediate" className={inputCls} /></div>
                <div>
                  <label className={labelCls}>Preferred Job Type</label>
                  <select value={jobType} onChange={(e) => setJobType(e.target.value)} className={inputCls}>
                    <option value="Full-time">Full-time</option>
                    <option value="Internship">Internship</option>
                    <option value="Part-time">Part-time</option>
                    <option value="Contract">Contract</option>
                  </select>
                </div>
                <div>
                  <label className={labelCls}>Preferred Work Mode</label>
                  <select value={workMode} onChange={(e) => setWorkMode(e.target.value)} className={inputCls}>
                    <option value="Hybrid">Hybrid</option>
                    <option value="On-site">On-site</option>
                    <option value="Remote">Remote</option>
                  </select>
                </div>
              </div>
            </div>

            <div className="border-t border-[#DCE3F5] pt-6 space-y-3">
              <h3 className="text-sm font-bold text-[#20245B]">Saved Jobs ({savedJobs.length})</h3>
              {savedJobs.length === 0 ? (
                <p className="text-xs text-[#66739A]">No saved jobs yet. Bookmark opportunities from the Drives page.</p>
              ) : (
                <div className="grid md:grid-cols-2 gap-3">
                  {savedJobs.map((d) => {
                    const id = String(d._id || d.id);
                    return (
                      <div key={id} className="rounded-xl border border-[#DCE3F5] bg-[#F5F6FF] p-3 flex items-center justify-between gap-3">
                        <div className="text-xs space-y-0.5">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="font-bold text-[#20245B]">{d.jobTitle || d.jobRole}</span>
                            {d.isDemoData && <span className="rounded-full bg-amber-100 px-1.5 py-0.5 text-[9px] font-bold text-amber-800">DEMO</span>}
                          </div>
                          <p className="text-[#66739A]">{d.companyName} • {d.location || 'TBD'} • {d.ctcSalary || d.package || ''}</p>
                        </div>
                        <button type="button" onClick={() => handleUnsaveJob(id)} className="text-rose-600 text-xs font-semibold">Remove</button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}

        {activeTab === 'resume' && (
          <div className="space-y-6">
            <div className="grid sm:grid-cols-2 gap-4">
              <div><label className={labelCls}>LinkedIn URL</label><input value={linkedin} onChange={(e) => setLinkedin(e.target.value)} placeholder="https://linkedin.com/in/..." className={inputCls} /></div>
              <div><label className={labelCls}>GitHub URL</label><input value={github} onChange={(e) => setGithub(e.target.value)} placeholder="https://github.com/..." className={inputCls} /></div>
              <div><label className={labelCls}>Portfolio URL</label><input value={portfolioUrl} onChange={(e) => setPortfolioUrl(e.target.value)} placeholder="https://..." className={inputCls} /></div>
              <div><label className={labelCls}>Primary Resume Link</label><input value={resumeUrl} onChange={(e) => setResumeUrl(e.target.value)} placeholder="https://... or upload via Resume Studio" className={inputCls} /></div>
            </div>
            <div className="border-t border-[#DCE3F5] pt-5 space-y-3">
              <h3 className="text-sm font-bold text-[#20245B]">Document Records</h3>
              <p className="text-xs text-[#66739A]">
                Note: Upload live PDF/DOCX resumes and certificates using <strong>Resume Builder</strong> and <strong>Private Cloud</strong>. Cloud uploads require a valid Cloudinary cloud name configuration.
              </p>
              {documents.map((doc, idx) => (
                <div key={idx} className="rounded-xl border border-[#DCE3F5] bg-[#F5F6FF] p-3 flex items-center justify-between gap-2 text-xs">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-[#20245B]">{doc.title || doc.category}</span>
                      {doc.isDemo && <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">DEMO PLACEHOLDER</span>}
                    </div>
                    <p className="text-[#66739A]">{doc.category} • {doc.status || 'Pending'}</p>
                  </div>
                  {doc.fileUrl && <a href={doc.fileUrl} target="_blank" rel="noopener noreferrer" className="text-[#3154B8] underline">Open</a>}
                </div>
              ))}
              {documents.length === 0 && <p className="text-xs text-[#66739A]">No document records saved yet.</p>}
            </div>
          </div>
        )}

        {activeTab === 'security' && (
          <form onSubmit={handleChangePassword} className="max-w-md space-y-4">
            <h3 className="text-sm font-bold text-[#20245B]">Change Account Password</h3>
            <div><label className={labelCls}>Current Password</label><input type="password" required value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} className={inputCls} /></div>
            <div><label className={labelCls}>New Password</label><input type="password" required minLength={6} value={newPassword} onChange={(e) => setNewPassword(e.target.value)} className={inputCls} /></div>
            <div><label className={labelCls}>Confirm New Password</label><input type="password" required minLength={6} value={confirmNewPassword} onChange={(e) => setConfirmNewPassword(e.target.value)} className={inputCls} /></div>
            <button type="submit" className="px-4 py-2 rounded-xl bg-[#20245B] text-white text-xs font-semibold">Update Password</button>
          </form>
        )}
      </div>
    </div>
  );
};
