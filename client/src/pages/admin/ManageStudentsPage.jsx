import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext';
import { api } from '../../services/api';
import { StatusBadge } from '../../components/common/Badge';
import { Modal } from '../../components/common/Modal';
import { Search, Plus, Download, Pencil, ShieldCheck } from 'lucide-react';

const PROGRAMS = [
  'BCA',
  'MCA',
  'B.Tech CSE',
  'B.Sc IT',
  'M.Sc IT',
  'B.Com',
  'M.Com',
  'BBA',
  'MBA',
  'B.Voc',
  'B.Sc',
  'M.Sc',
  'BA',
  'MA',
  'PGDCA',
];

export const ManageStudentsPage = () => {
  const { showToast } = useAuth();
  const [students, setStudents] = useState([]);
  const [search, setSearch] = useState('');
  const [courseFilter, setCourseFilter] = useState('All');
  const [courseFilterOther, setCourseFilterOther] = useState('');
  const [selectedStudent, setSelectedStudent] = useState(null);
  const [editingStudent, setEditingStudent] = useState(null);
  const [savingEdit, setSavingEdit] = useState(false);

  const [showAddModal, setShowAddModal] = useState(false);
  const [addName, setAddName] = useState('');
  const [addEmail, setAddEmail] = useState('');
  const [addPhone, setAddPhone] = useState('');
  const [addEnrollment, setAddEnrollment] = useState('');
  const [addCollegeName, setAddCollegeName] = useState('');
  const [addPassword, setAddPassword] = useState('');
  const [addCourse, setAddCourse] = useState('BCA');
  const [addCourseOther, setAddCourseOther] = useState('');
  const [addSemester, setAddSemester] = useState('Semester 1');
  const [addSemesterOther, setAddSemesterOther] = useState('');

  useEffect(() => {
    api.admin.getAllStudents().then((res) => setStudents(res));
  }, []);

  const handleToggleStatus = async (userId) => {
    try {
      const updated = await api.admin.toggleUserStatus(userId);
      setStudents((prev) =>
        prev.map((s) => (s.user.id === userId ? { ...s, user: { ...s.user, isActive: updated.isActive } } : s))
      );
      showToast(`Student account status is now ${updated.isActive ? 'Active' : 'Deactivated'}.`, 'success');
    } catch (err) {
      showToast(err.message || 'Status toggle failed', 'error');
    }
  };

  const handleSaveStudentEdit = async (e) => {
    e.preventDefault();
    if (!editingStudent) return;
    setSavingEdit(true);
    try {
      await api.admin.updateStudent(editingStudent.userId, {
        name: editingStudent.name,
        phone: editingStudent.phone,
        course: editingStudent.course,
        semester: editingStudent.semester,
        department: editingStudent.department,
        enrollmentNumber: editingStudent.enrollmentNumber,
        currentCGPA: editingStudent.currentCGPA === '' ? undefined : Number(editingStudent.currentCGPA),
        backlogs: Number(editingStudent.backlogs) || 0,
        placementStatus: editingStudent.placementStatus,
        isAcademicVerified: Boolean(editingStudent.isAcademicVerified),
        isPlacementEligible: Boolean(editingStudent.isPlacementEligible),
      });
      const res = await api.admin.getAllStudents();
      setStudents(res);
      setEditingStudent(null);
      showToast('Student record updated successfully.', 'success');
    } catch (err) {
      showToast(err.message || 'Failed to update student', 'error');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleExportCSV = () => {
    const header = ['Name', 'Email', 'Phone', 'Enrollment', 'Course', 'Semester', 'CGPA', 'Backlogs', 'Placement Status', 'Academic Verified', 'Eligible', 'Active'];
    const rows = filtered.map((item) => [
      item.user.name,
      item.user.email,
      item.user.phone || '',
      item.profile?.enrollmentNumber || '',
      item.profile?.course || '',
      item.profile?.semester || '',
      item.profile?.cgpa ?? '',
      item.profile?.backlogs ?? 0,
      item.profile?.placementStatus || '',
      item.profile?.isAcademicVerified ? 'Yes' : 'No',
      item.profile?.isPlacementEligible === false ? 'No' : 'Yes',
      item.user.isActive ? 'Yes' : 'No',
    ]);
    const csv = [header, ...rows].map((r) => r.map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'students_report.csv';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleCreateStudent = async (e) => {
    e.preventDefault();
    try {
      if (addCourse === 'Other' && !addCourseOther.trim()) {
        showToast('Write the course / program name.', 'error');
        return;
      }
      if (addSemester === 'Other' && !addSemesterOther.trim()) {
        showToast('Write the class / semester.', 'error');
        return;
      }
      if (!addPassword || addPassword.length < 6) {
        showToast('A temporary password of at least 6 characters is required.', 'error');
        return;
      }
      await api.auth.registerStudent({
        name: addName,
        email: addEmail,
        phone: addPhone,
        password: addPassword,
        confirmPassword: addPassword,
        enrollmentNumber: addEnrollment,
        course: addCourse === 'Other' ? addCourseOther.trim() : addCourse,
        semester: addSemester === 'Other' ? addSemesterOther.trim() : addSemester,
        collegeName: addCollegeName.trim(),
      });
      showToast('Student account created. Share the temporary password securely with the student.', 'success');
      setShowAddModal(false);
      const res = await api.admin.getAllStudents();
      setStudents(res);
      setAddName('');
      setAddEmail('');
      setAddPhone('');
      setAddEnrollment('');
      setAddCollegeName('');
      setAddPassword('');
      setAddCourse('BCA');
      setAddCourseOther('');
      setAddSemester('Semester 1');
      setAddSemesterOther('');
    } catch (err) {
      showToast(err.message || 'Failed to register student', 'error');
    }
  };

  const filtered = students.filter((s) => {
    const studentCourse = (s.profile?.course || '').toLowerCase();
    const matchCourse =
      courseFilter === 'All'
        ? true
        : courseFilter === 'Other'
          ? (!courseFilterOther.trim() || studentCourse.includes(courseFilterOther.trim().toLowerCase()))
          : studentCourse === courseFilter.toLowerCase();
    const matchSearch =
      s.user.name.toLowerCase().includes(search.toLowerCase()) ||
      s.user.email.toLowerCase().includes(search.toLowerCase()) ||
      s.profile?.enrollmentNumber?.toLowerCase().includes(search.toLowerCase());
    return matchCourse && matchSearch;
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#DCE3F5]">
        <div>
          <h2 className="text-xl font-bold text-[#20245B]">Student Management & Eligibility</h2>
          <p className="text-xs text-[#66739A]">
            Verify academic transcripts, review CGPA compliance, and activate or deactivate accounts.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportCSV}
            className="px-3.5 py-2 rounded-xl border border-[#DCE3F5] bg-white text-[#252B63] text-xs font-semibold flex items-center gap-1.5 cursor-pointer hover:border-[#3154B8]"
          >
            <Download className="w-4 h-4" /> Export CSV
          </button>
          <button
            onClick={() => setShowAddModal(true)}
            className="px-4 py-2 rounded-xl bg-[#3154B8] text-white text-xs font-semibold flex items-center gap-1.5 shadow-xs cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Provision Student Account</span>
          </button>
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-[#DCE3F5] p-4 shadow-xs flex flex-col sm:flex-row gap-3">
        <div className="flex-1 relative">
          <Search className="w-4 h-4 text-[#66739A] absolute left-3 top-3" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by student name, roll number, or email..."
            className="w-full pl-9 pr-3 py-2 bg-[#F5F6FF] border border-[#DCE3F5] rounded-xl text-xs text-[#252B63]"
          />
        </div>
        <div className="sm:w-64 flex flex-col gap-2">
          <select
            value={courseFilter}
            onChange={(e) => {
              setCourseFilter(e.target.value);
              if (e.target.value !== 'Other') setCourseFilterOther('');
            }}
            className="w-full px-3 py-2 bg-[#F5F6FF] border border-[#DCE3F5] rounded-xl text-xs text-[#252B63]"
          >
            <option value="All">All Academic Programs</option>
            {PROGRAMS.map((prog) => (
              <option key={prog} value={prog}>
                {prog}
              </option>
            ))}
            <option value="Other">Other — Write your own</option>
          </select>
          {courseFilter === 'Other' && (
            <input
              type="text"
              value={courseFilterOther}
              onChange={(e) => setCourseFilterOther(e.target.value)}
              placeholder="Write program name to filter..."
              className="w-full px-3 py-2 bg-white border border-[#DCE3F5] rounded-xl text-xs text-[#252B63]"
            />
          )}
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-[#DCE3F5] shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#F5F6FF] border-b border-[#DCE3F5] text-[#66739A] uppercase font-bold text-[10px] tracking-wider">
              <tr>
                <th className="px-6 py-3.5">Student</th>
                <th className="px-6 py-3.5">Enrollment No.</th>
                <th className="px-6 py-3.5">Program & CGPA</th>
                <th className="px-6 py-3.5">Placement Status</th>
                <th className="px-6 py-3.5">Account State</th>
                <th className="px-6 py-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#DCE3F5]">
              {filtered.map((item) => (
                <tr key={item.user.id} className="hover:bg-slate-50/70">
                  <td className="px-6 py-4">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <p className="font-bold text-[#252B63]">{item.user.name}</p>
                      {item.user.isDemoData && <span className="rounded-full bg-amber-100 px-1.5 py-0.5 text-[9px] font-bold text-amber-800">DEMO</span>}
                      {item.profile?.isAcademicVerified && <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" title="Academic Verified" />}
                    </div>
                    <p className="text-[11px] text-[#66739A]">{item.user.email}</p>
                  </td>
                  <td className="px-6 py-4 font-mono font-semibold text-[#20245B]">
                    {item.profile?.enrollmentNumber || 'N/A'}
                  </td>
                  <td className="px-6 py-4">
                    <p className="font-bold text-[#252B63]">{item.profile?.course || 'Not set'}</p>
                    <p className="text-[11px] text-[#3154B8] font-semibold">CGPA: {item.profile?.cgpa || 0}</p>
                  </td>
                  <td className="px-6 py-4">
                    <div className="flex flex-col gap-1 items-start">
                      <StatusBadge status={item.profile?.placementStatus || 'available'} />
                      {item.profile?.isPlacementEligible === false && (
                        <span className="text-[9px] font-bold text-rose-700">Eligibility Hold</span>
                      )}
                    </div>
                  </td>
                  <td className="px-6 py-4">
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        item.user.isActive
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          : 'bg-rose-50 text-rose-700 border border-rose-200'
                      }`}
                    >
                      {item.user.isActive ? 'Active' : 'Deactivated'}
                    </span>
                  </td>
                  <td className="px-6 py-4 text-right space-x-1.5 whitespace-nowrap">
                    <button
                      onClick={() => setEditingStudent({
                        userId: item.user.id,
                        name: item.user.name || '',
                        phone: item.user.phone || '',
                        course: item.profile?.course || '',
                        semester: item.profile?.semester || '',
                        department: item.profile?.department || '',
                        enrollmentNumber: item.profile?.enrollmentNumber || '',
                        currentCGPA: item.profile?.cgpa ?? '',
                        backlogs: item.profile?.backlogs ?? 0,
                        placementStatus: item.profile?.placementStatus || 'Looking for Opportunities',
                        isAcademicVerified: Boolean(item.profile?.isAcademicVerified),
                        isPlacementEligible: item.profile?.isPlacementEligible !== false,
                      })}
                      className="px-2.5 py-1.5 rounded-lg border border-[#DCE3F5] text-[#3154B8] font-semibold hover:bg-[#F5F6FF] inline-flex items-center gap-1"
                    >
                      <Pencil className="w-3 h-3" /> Edit
                    </button>
                    <button
                      onClick={() => setSelectedStudent(item)}
                      className="px-2.5 py-1.5 rounded-lg border border-[#DCE3F5] text-[#252B63] font-semibold hover:border-[#3154B8]"
                    >
                      Transcript
                    </button>
                    <button
                      onClick={() => handleToggleStatus(item.user.id)}
                      className={`px-2.5 py-1.5 rounded-lg font-semibold text-xs ${
                        item.user.isActive
                          ? 'text-rose-600 bg-rose-50 hover:bg-rose-100'
                          : 'text-emerald-700 bg-emerald-50 hover:bg-emerald-100'
                      }`}
                    >
                      {item.user.isActive ? 'Deactivate' : 'Activate'}
                    </button>
                  </td>
                </tr>
              ))}
              {!filtered.length && (
                <tr>
                  <td colSpan={6} className="px-6 py-8 text-center text-xs text-[#66739A]">
                    No student records match your current search or program filter.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <Modal
        isOpen={!!editingStudent}
        onClose={() => setEditingStudent(null)}
        title="Edit Student & Verify Academic Record"
        subtitle={editingStudent?.name || ''}
        maxWidth="md"
      >
        {editingStudent && (
          <form onSubmit={handleSaveStudentEdit} className="space-y-3 text-xs">
            <div className="grid sm:grid-cols-2 gap-3">
              <div><label className="font-semibold block mb-1">Full Name</label><input value={editingStudent.name} onChange={(e) => setEditingStudent({ ...editingStudent, name: e.target.value })} className="w-full px-3 py-2 bg-[#F5F6FF] border border-[#DCE3F5] rounded-lg" /></div>
              <div><label className="font-semibold block mb-1">Phone</label><input value={editingStudent.phone} onChange={(e) => setEditingStudent({ ...editingStudent, phone: e.target.value })} className="w-full px-3 py-2 bg-[#F5F6FF] border border-[#DCE3F5] rounded-lg" /></div>
              <div><label className="font-semibold block mb-1">Enrollment No.</label><input value={editingStudent.enrollmentNumber} onChange={(e) => setEditingStudent({ ...editingStudent, enrollmentNumber: e.target.value })} className="w-full px-3 py-2 bg-[#F5F6FF] border border-[#DCE3F5] rounded-lg" /></div>
              <div><label className="font-semibold block mb-1">Department</label><input value={editingStudent.department} onChange={(e) => setEditingStudent({ ...editingStudent, department: e.target.value })} className="w-full px-3 py-2 bg-[#F5F6FF] border border-[#DCE3F5] rounded-lg" /></div>
              <div><label className="font-semibold block mb-1">Course</label><input value={editingStudent.course} onChange={(e) => setEditingStudent({ ...editingStudent, course: e.target.value })} className="w-full px-3 py-2 bg-[#F5F6FF] border border-[#DCE3F5] rounded-lg" /></div>
              <div><label className="font-semibold block mb-1">Semester</label><input value={editingStudent.semester} onChange={(e) => setEditingStudent({ ...editingStudent, semester: e.target.value })} className="w-full px-3 py-2 bg-[#F5F6FF] border border-[#DCE3F5] rounded-lg" /></div>
              <div><label className="font-semibold block mb-1">CGPA</label><input type="number" step="0.01" min="0" max="10" value={editingStudent.currentCGPA} onChange={(e) => setEditingStudent({ ...editingStudent, currentCGPA: e.target.value })} className="w-full px-3 py-2 bg-[#F5F6FF] border border-[#DCE3F5] rounded-lg" /></div>
              <div><label className="font-semibold block mb-1">Backlogs</label><input type="number" min="0" value={editingStudent.backlogs} onChange={(e) => setEditingStudent({ ...editingStudent, backlogs: e.target.value })} className="w-full px-3 py-2 bg-[#F5F6FF] border border-[#DCE3F5] rounded-lg" /></div>
            </div>
            <div>
              <label className="font-semibold block mb-1">Placement Status</label>
              <select value={editingStudent.placementStatus} onChange={(e) => setEditingStudent({ ...editingStudent, placementStatus: e.target.value })} className="w-full px-3 py-2 bg-[#F5F6FF] border border-[#DCE3F5] rounded-lg">
                <option value="Looking for Opportunities">Looking for Opportunities</option>
                <option value="Actively Applying">Actively Applying</option>
                <option value="Placed">Placed</option>
                <option value="Higher Studies">Higher Studies</option>
              </select>
            </div>
            <div className="flex flex-wrap gap-4 pt-1">
              <label className="flex items-center gap-2 font-semibold">
                <input type="checkbox" checked={editingStudent.isAcademicVerified} onChange={(e) => setEditingStudent({ ...editingStudent, isAcademicVerified: e.target.checked })} />
                Academic Verified
              </label>
              <label className="flex items-center gap-2 font-semibold">
                <input type="checkbox" checked={editingStudent.isPlacementEligible} onChange={(e) => setEditingStudent({ ...editingStudent, isPlacementEligible: e.target.checked })} />
                Placement Eligible
              </label>
            </div>
            <div className="flex justify-end gap-2 pt-3 border-t border-[#DCE3F5]">
              <button type="button" onClick={() => setEditingStudent(null)} className="px-4 py-2 rounded-lg border border-[#DCE3F5] font-semibold">Cancel</button>
              <button type="submit" disabled={savingEdit} className="px-4 py-2 rounded-lg bg-[#3154B8] text-white font-semibold">{savingEdit ? 'Saving...' : 'Save Changes'}</button>
            </div>
          </form>
        )}
      </Modal>

      <Modal
        isOpen={showAddModal}
        onClose={() => setShowAddModal(false)}
        title="Provision Student Record"
        subtitle="Secure account creation by Placement Coordinator"
        maxWidth="md"
      >
        <form onSubmit={handleCreateStudent} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-[#252B63] mb-1">Full Name *</label>
            <input
              type="text"
              required
              value={addName}
              onChange={(e) => setAddName(e.target.value)}
              placeholder="e.g. Jaspreet Kaur"
              className="w-full px-3 py-2 bg-[#F5F6FF] border border-[#DCE3F5] rounded-lg text-xs"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#252B63] mb-1">Email *</label>
            <input
              type="email"
              required
              value={addEmail}
              onChange={(e) => setAddEmail(e.target.value)}
              placeholder="e.g. student@university.edu"
              className="w-full px-3 py-2 bg-[#F5F6FF] border border-[#DCE3F5] rounded-lg text-xs"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#252B63] mb-1">Enrollment No. *</label>
              <input
                type="text"
                required
                value={addEnrollment}
                onChange={(e) => setAddEnrollment(e.target.value)}
                placeholder="e.g. 2025/BCA/001"
                className="w-full px-3 py-2 bg-[#F5F6FF] border border-[#DCE3F5] rounded-lg text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#252B63] mb-1">Phone *</label>
              <input
                type="tel"
                required
                value={addPhone}
                onChange={(e) => setAddPhone(e.target.value)}
                placeholder="+91 98140..."
                className="w-full px-3 py-2 bg-[#F5F6FF] border border-[#DCE3F5] rounded-lg text-xs"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#252B63] mb-1">College / University Name</label>
            <input
              type="text"
              value={addCollegeName}
              onChange={(e) => setAddCollegeName(e.target.value)}
              placeholder="Enter college / university name"
              className="w-full px-3 py-2 bg-[#F5F6FF] border border-[#DCE3F5] rounded-lg text-xs"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#252B63] mb-1">Temporary Password (min 6 characters) *</label>
            <input
              type="password"
              required
              minLength={6}
              value={addPassword}
              onChange={(e) => setAddPassword(e.target.value)}
              placeholder="Set temporary password"
              className="w-full px-3 py-2 bg-[#F5F6FF] border border-[#DCE3F5] rounded-lg text-xs"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#252B63] mb-1">Course / Program</label>
            <select
              value={addCourse}
              onChange={(e) => setAddCourse(e.target.value)}
              className="w-full px-3 py-2 bg-[#F5F6FF] border border-[#DCE3F5] rounded-lg text-xs"
            >
              {PROGRAMS.map((prog) => (
                <option key={prog} value={prog}>
                  {prog}
                </option>
              ))}
              <option value="Other">Other — Write your own</option>
            </select>
            {addCourse === 'Other' && (
              <input
                type="text"
                required
                value={addCourseOther}
                onChange={(e) => setAddCourseOther(e.target.value)}
                placeholder="Write your course / program"
                className="mt-2 w-full px-3 py-2 bg-white border border-[#DCE3F5] rounded-lg text-xs"
              />
            )}
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#252B63] mb-1">Current Class / Semester</label>
            <select
              value={addSemester}
              onChange={(e) => setAddSemester(e.target.value)}
              className="w-full px-3 py-2 bg-[#F5F6FF] border border-[#DCE3F5] rounded-lg text-xs"
            >
              {Array.from({ length: 8 }, (_, i) => (
                <option key={`admin-sem-${i + 1}`} value={`Semester ${i + 1}`}>
                  Semester {i + 1}
                </option>
              ))}
              <option value="Other">Other — Write your own</option>
            </select>
            {addSemester === 'Other' && (
              <input
                type="text"
                required
                value={addSemesterOther}
                onChange={(e) => setAddSemesterOther(e.target.value)}
                placeholder="Write your class / semester / year"
                className="mt-2 w-full px-3 py-2 bg-white border border-[#DCE3F5] rounded-lg text-xs"
              />
            )}
          </div>
          <div className="pt-2 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowAddModal(false)}
              className="px-4 py-2 rounded-lg border border-[#DCE3F5] text-xs font-semibold"
            >
              Cancel
            </button>
            <button type="submit" className="px-5 py-2 rounded-lg bg-[#3154B8] text-white text-xs font-semibold">
              Create Account
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        isOpen={!!selectedStudent}
        onClose={() => setSelectedStudent(null)}
        title={selectedStudent?.user.name || 'Transcript'}
        subtitle={`Roll: ${selectedStudent?.profile?.enrollmentNumber || 'N/A'}`}
        maxWidth="md"
      >
        {selectedStudent && (
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-2 gap-3 p-4 bg-[#F5F6FF] rounded-xl border border-[#DCE3F5]">
              <div>
                <span className="text-[#66739A]">Program</span>
                <p className="font-bold text-[#20245B]">{selectedStudent.profile?.course || 'Not set'}</p>
              </div>
              <div>
                <span className="text-[#66739A]">Semester</span>
                <p className="font-bold text-[#20245B]">{selectedStudent.profile?.semester || 'Not set'}</p>
              </div>
              <div>
                <span className="text-[#66739A]">CGPA</span>
                <p className="font-bold text-[#3154B8]">{selectedStudent.profile?.cgpa || 0}</p>
              </div>
              <div>
                <span className="text-[#66739A]">Backlogs</span>
                <p className="font-bold text-emerald-600">{selectedStudent.profile?.backlogs ?? 0}</p>
              </div>
            </div>
            <div>
              <span className="font-bold text-[#20245B] block mb-1">Skills</span>
              <div className="flex flex-wrap gap-1">
                {selectedStudent.profile?.skills?.length ? (
                  selectedStudent.profile.skills.map((sk, i) => (
                    <span key={i} className="px-2 py-0.5 rounded bg-blue-50 text-[#3154B8] text-[11px] font-semibold">
                      {sk}
                    </span>
                  ))
                ) : (
                  <span className="text-[#66739A]">No skills added yet.</span>
                )}
              </div>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
