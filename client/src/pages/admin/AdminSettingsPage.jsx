import React, { useEffect, useState } from 'react';
import { ShieldCheck, Lock, Mail, CheckCircle2, AlertCircle, RefreshCw, Save } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { api } from '../../services/api';

const inputCls = 'w-full px-3.5 py-2.5 bg-[#F5F6FF] border border-[#DCE3F5] rounded-xl text-xs text-[#252B63] outline-none focus:border-[#3154B8]';

export const AdminSettingsPage = () => {
  const { user, showToast, refreshUser } = useAuth();
  const [name, setName] = useState(user?.name || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [designation, setDesignation] = useState('');
  const [institutionName, setInstitutionName] = useState('');
  const [profilePhoto, setProfilePhoto] = useState('');
  const [permissions, setPermissions] = useState([]);
  const [isDemoData, setIsDemoData] = useState(false);
  const [notificationSettings, setNotificationSettings] = useState({
    emailAlerts: true,
    applicationUpdates: true,
    interviewReminders: true,
    announcements: true,
  });
  const [savingProfile, setSavingProfile] = useState(false);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);

  const [emailStatus, setEmailStatus] = useState(null);
  const [checkingEmail, setCheckingEmail] = useState(false);

  const checkEmailStatus = async () => {
    setCheckingEmail(true);
    try {
      const res = await api.admin.getEmailStatus();
      setEmailStatus(res);
    } catch (error) {
      setEmailStatus({ configured: false, verified: false, message: error.message || 'Unable to check email status.' });
    } finally {
      setCheckingEmail(false);
    }
  };

  useEffect(() => {
    checkEmailStatus();
    api.admin.getProfile().then((prof) => {
      if (!prof) return;
      setName(prof.name || '');
      setPhone(prof.phone || '');
      setDesignation(prof.designation || '');
      setInstitutionName(prof.institutionName || prof.college || '');
      setProfilePhoto(prof.profilePhoto || '');
      setPermissions(Array.isArray(prof.adminPermissions) ? prof.adminPermissions : []);
      setIsDemoData(Boolean(prof.isDemoData));
      if (prof.notificationSettings) {
        setNotificationSettings({
          emailAlerts: Boolean(prof.notificationSettings.emailAlerts),
          applicationUpdates: Boolean(prof.notificationSettings.applicationUpdates),
          interviewReminders: Boolean(prof.notificationSettings.interviewReminders),
          announcements: Boolean(prof.notificationSettings.announcements),
        });
      }
    }).catch(() => {});
  }, []);

  const handleProfileSave = async (e) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      await api.admin.updateProfile({
        name: name.trim(),
        phone: phone.trim(),
        designation: designation.trim(),
        institutionName: institutionName.trim(),
        profilePhoto: profilePhoto.trim(),
        notificationSettings,
      });
      if (refreshUser) await refreshUser();
      showToast('Admin profile & notification preferences saved.', 'success');
    } catch (err) {
      showToast(err.message || 'Unable to save admin profile.', 'error');
    } finally {
      setSavingProfile(false);
    }
  };

  const handlePasswordSubmit = async (e) => {
    e.preventDefault();
    if (newPassword.length < 6) {
      showToast('New password must be at least 6 characters.', 'error');
      return;
    }
    if (newPassword !== confirmPassword) {
      showToast('New passwords do not match.', 'error');
      return;
    }
    setSavingPassword(true);
    try {
      const res = await api.auth.changePassword(user?.email, currentPassword, newPassword);
      showToast(res.message || 'Admin password updated successfully.', 'success');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (error) {
      showToast(error.message || 'Failed to update password.', 'error');
    } finally {
      setSavingPassword(false);
    }
  };

  return (
    <div className="space-y-6 max-w-5xl">
      <div className="border-b border-[#DCE3F5] pb-4">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-xl font-bold text-[#20245B]">Admin Profile &amp; Portal Settings</h2>
          {isDemoData && (
            <span className="rounded-full bg-amber-100 border border-amber-300 px-2.5 py-0.5 text-[10px] font-bold text-amber-800">
              DEMO ADMIN ACCOUNT
            </span>
          )}
        </div>
        <p className="text-xs text-[#66739A]">
          Update administrator details, notification preferences, security credentials, and mail delivery status. Public admin signup is disabled for security.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="rounded-2xl border border-[#DCE3F5] bg-white p-6 shadow-xs space-y-4">
          <div className="flex items-center gap-3 border-b border-[#DCE3F5] pb-3">
            <div className="rounded-xl bg-[#EEF0FF] p-2.5 text-[#3154B8]">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <h3 className="font-bold text-sm text-[#20245B]">Administrator Profile</h3>
              <p className="text-[11px] text-[#66739A]">Saved securely in MongoDB</p>
            </div>
          </div>
          <form onSubmit={handleProfileSave} className="space-y-3">
            <div><label className="block text-xs font-semibold text-[#252B63] mb-1">Full Name</label><input value={name} onChange={(e) => setName(e.target.value)} className={inputCls} /></div>
            <div><label className="block text-xs font-semibold text-[#252B63] mb-1">Email (Read-only)</label><input disabled value={user?.email || ''} className={`${inputCls} opacity-60`} /></div>
            <div><label className="block text-xs font-semibold text-[#252B63] mb-1">Designation</label><input value={designation} onChange={(e) => setDesignation(e.target.value)} placeholder="Training & Placement Officer" className={inputCls} /></div>
            <div><label className="block text-xs font-semibold text-[#252B63] mb-1">Contact Phone</label><input value={phone} onChange={(e) => setPhone(e.target.value)} className={inputCls} /></div>
            <div><label className="block text-xs font-semibold text-[#252B63] mb-1">Institution Name</label><input value={institutionName} onChange={(e) => setInstitutionName(e.target.value)} className={inputCls} /></div>
            <div><label className="block text-xs font-semibold text-[#252B63] mb-1">Profile Photo URL</label><input value={profilePhoto} onChange={(e) => setProfilePhoto(e.target.value)} placeholder="https://..." className={inputCls} /></div>
            {permissions.length > 0 && (
              <div>
                <p className="text-xs font-semibold text-[#252B63] mb-1">Assigned Permissions</p>
                <div className="flex flex-wrap gap-1.5">
                  {permissions.map((p) => (
                    <span key={p} className="rounded-full bg-[#EEF0FF] px-2 py-0.5 text-[10px] font-semibold text-[#3154B8]">{p}</span>
                  ))}
                </div>
              </div>
            )}
            <div className="border-t border-[#DCE3F5] pt-3 space-y-2 text-xs">
              <p className="font-semibold text-[#252B63]">Notification Preferences</p>
              {[
                ['emailAlerts', 'Email Alerts'],
                ['applicationUpdates', 'Application Updates'],
                ['interviewReminders', 'Interview Reminders'],
                ['announcements', 'Announcements'],
              ].map(([key, label]) => (
                <label key={key} className="flex items-center gap-2 text-[#252B63]">
                  <input
                    type="checkbox"
                    checked={notificationSettings[key]}
                    onChange={(e) => setNotificationSettings((prev) => ({ ...prev, [key]: e.target.checked }))}
                  />
                  {label}
                </label>
              ))}
            </div>
            <button
              type="submit"
              disabled={savingProfile}
              className="w-full py-2.5 px-4 rounded-xl bg-[#20245B] text-white text-xs font-semibold flex items-center justify-center gap-2 disabled:opacity-60"
            >
              <Save className="w-3.5 h-3.5" /> {savingProfile ? 'Saving...' : 'Save Admin Profile'}
            </button>
          </form>
        </section>

        <section className="rounded-2xl border border-[#DCE3F5] bg-white p-6 shadow-xs space-y-4">
          <div className="flex items-center gap-3 border-b border-[#DCE3F5] pb-3">
            <div className="rounded-xl bg-[#EEF0FF] p-2.5 text-[#3154B8]">
              <Lock className="h-5 w-5" />
            </div>
            <div>
              <h3 className="font-bold text-sm text-[#20245B]">Change Admin Password</h3>
              <p className="text-[11px] text-[#66739A]">Update your Placement Cell login credentials</p>
            </div>
          </div>
          <form onSubmit={handlePasswordSubmit} className="space-y-3">
            <div><label className="block text-xs font-semibold text-[#252B63] mb-1">Current Password *</label><input type="password" required value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} className={inputCls} /></div>
            <div><label className="block text-xs font-semibold text-[#252B63] mb-1">New Password (min 6 chars) *</label><input type="password" required value={newPassword} onChange={(e) => setNewPassword(e.target.value)} className={inputCls} /></div>
            <div><label className="block text-xs font-semibold text-[#252B63] mb-1">Confirm New Password *</label><input type="password" required value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} className={inputCls} /></div>
            <button type="submit" disabled={savingPassword} className="w-full py-2.5 px-4 rounded-xl bg-[#3154B8] text-white text-xs font-semibold hover:bg-[#4268D5] disabled:opacity-60">
              {savingPassword ? 'Updating Password…' : 'Update Password'}
            </button>
          </form>
        </section>
      </div>

      <section className="rounded-2xl border border-[#DCE3F5] bg-white p-6 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#DCE3F5] pb-3">
          <div className="flex items-center gap-3">
            <div className="rounded-xl bg-[#EEF0FF] p-2.5 text-[#3154B8]">
              <Mail className="h-5 w-5" />
            </div>
            <div>
              <h3 className="font-bold text-sm text-[#20245B]">Email OTP &amp; Mail Delivery Status</h3>
              <p className="text-[11px] text-[#66739A]">Verifies current configured mail provider in server environment</p>
            </div>
          </div>
          <button
            type="button"
            onClick={checkEmailStatus}
            disabled={checkingEmail}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#DCE3F5] px-3 py-2 text-xs font-semibold text-[#252B63] hover:border-[#3154B8]"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${checkingEmail ? 'animate-spin' : ''}`} />
            Re-check Status
          </button>
        </div>

        {emailStatus && (
          <div className={`flex items-start gap-3 rounded-xl border p-4 text-xs ${emailStatus.verified ? 'border-emerald-200 bg-emerald-50 text-emerald-800' : 'border-amber-200 bg-amber-50 text-amber-900'}`}>
            {emailStatus.verified ? <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" /> : <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />}
            <div className="space-y-1">
              <p className="font-bold">
                {emailStatus.verified ? `Connected (${emailStatus.provider || 'smtp'})` : 'Email delivery not fully configured'}
              </p>
              <p>{emailStatus.message}</p>
            </div>
          </div>
        )}
      </section>
    </div>
  );
};

export default AdminSettingsPage;
