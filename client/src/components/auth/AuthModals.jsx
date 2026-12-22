import React, { useEffect, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { api } from '../../services/api';
import { Modal } from '../common/Modal';
import { Login } from './Login';
import { Lock, Mail, User as UserIcon, Phone, GraduationCap, Building2, Eye, EyeOff } from 'lucide-react';

const fieldClass = 'w-full rounded-lg border border-[#DCE3F5] bg-white px-3 py-2.5 text-sm text-[#252B63] placeholder:text-[#66739A] focus:border-[#3154B8] focus:outline-none';

const courses = [
  ['BCA', 'Bachelor of Computer Applications (BCA)'],
  ['MCA', 'Master of Computer Applications (MCA)'],
  ['B.Tech CSE', 'B.Tech Computer Science & Engineering'],
  ['B.Sc IT', 'B.Sc Information Technology'],
  ['M.Sc IT', 'M.Sc Information Technology'],
  ['B.Com', 'B.Com'],
  ['BBA', 'Bachelor of Business Administration (BBA)'],
  ['B.Voc', 'Bachelor of Vocation (B.Voc)'],
  ['B.Sc', 'Bachelor of Science (B.Sc)'],
  ['M.Sc', 'Master of Science (M.Sc)'],
  ['BA', 'Bachelor of Arts (BA)'],
  ['M.Com', 'Master of Commerce (M.Com)'],
];

export const AuthModals = () => {
  const { authModal, setAuthModal, login, loginWithOTP, verifyEmailWithOTP, registerStudent, showToast } = useAuth();
  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotStep, setForgotStep] = useState(1);
  const [forgotOtp, setForgotOtp] = useState('');
  const [forgotNewPass, setForgotNewPass] = useState('');
  const [forgotConfirmPass, setForgotConfirmPass] = useState('');
  const [forgotBusy, setForgotBusy] = useState(false);
  const [forgotCooldown, setForgotCooldown] = useState(0);
  const [forgotError, setForgotError] = useState('');
  const [forgotNotice, setForgotNotice] = useState('');
  const [forgotDomainRestriction, setForgotDomainRestriction] = useState(false);

  useEffect(() => {
    if (forgotCooldown <= 0) return undefined;
    const timer = setInterval(() => {
      setForgotCooldown((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [forgotCooldown]);
  const [regData, setRegData] = useState({
    name: '',
    email: '',
    phone: '',
    password: '',
    confirmPassword: '',
    course: '',
    semester: '',
    enrollmentNumber: '',
    collegeName: '',
    termsAccepted: false,
  });
  const [courseOther, setCourseOther] = useState('');
  const [semesterOther, setSemesterOther] = useState('');
  const [showRegPass, setShowRegPass] = useState(false);
  const [regLoading, setRegLoading] = useState(false);
  const [regError, setRegError] = useState('');

  const update = (key, value) => setRegData((previous) => ({ ...previous, [key]: value }));

  const handleRegSubmit = async (event) => {
    event.preventDefault();
    setRegError('');

    if (!regData.name.trim() || !regData.email.trim() || !regData.phone.trim() || !regData.password || !regData.enrollmentNumber.trim()) {
      setRegError('Please fill in all required fields.');
      return;
    }
    if (regData.password !== regData.confirmPassword) {
      setRegError('Passwords do not match.');
      return;
    }
    if (regData.password.length < 6) {
      setRegError('Password must be at least 6 characters long.');
      return;
    }
    if (regData.course === 'Other' && !courseOther.trim()) {
      setRegError('Please write your course / program.');
      return;
    }
    if (regData.semester === 'Other' && !semesterOther.trim()) {
      setRegError('Please write your semester / year.');
      return;
    }
    if (!regData.termsAccepted) {
      setRegError('You must accept the Placement Management System code of conduct.');
      return;
    }

    setRegLoading(true);
    try {
      await registerStudent({
        ...regData,
        email: regData.email.trim().toLowerCase(),
        course: regData.course === 'Other' ? courseOther.trim() : regData.course,
        semester: regData.semester === 'Other' ? semesterOther.trim() : regData.semester,
      });
    } catch (error) {
      setRegError(error.message || 'Registration failed. Please try again.');
    } finally {
      setRegLoading(false);
    }
  };

  const handleForgotPassword = async (emailValue) => {
    const email = String(emailValue || '').trim().toLowerCase();
    setForgotEmail(email);
    setForgotStep(1);
    setForgotOtp('');
    setForgotNewPass('');
    setForgotConfirmPass('');
    setForgotError('');
    setForgotNotice('');
    setForgotDomainRestriction(false);
    setForgotCooldown(0);
    setAuthModal('forgot');
  };

  const handleSendResetOtp = async (e) => {
    e.preventDefault();
    const email = forgotEmail.trim().toLowerCase();
    if (!email) {
      setForgotError('Enter your registered email address.');
      return;
    }
    setForgotBusy(true);
    setForgotError('');
    setForgotNotice('');
    setForgotDomainRestriction(false);
    try {
      const res = await api.auth.forgotPassword(email);
      setForgotNotice(res.message || 'Password reset OTP sent to your email. It expires in 5 minutes.');
      setForgotCooldown(Number(res.resendAfterSeconds || 60));
      setForgotStep(2);
    } catch (error) {
      setForgotNotice('');
      if (error?.retryAfterSeconds) {
        setForgotCooldown(Number(error.retryAfterSeconds));
      }
      setForgotDomainRestriction(Boolean(error?.isDomainRestriction || error?.code === 'RESEND_DOMAIN_RESTRICTION'));
      setForgotError(error.message || 'Unable to send password reset OTP.');
    } finally {
      setForgotBusy(false);
    }
  };

  const handleResetPasswordSubmit = async (e) => {
    e.preventDefault();
    setForgotError('');
    if (!forgotOtp.trim()) {
      setForgotError('Enter the OTP sent to your email.');
      return;
    }
    if (forgotNewPass.length < 6) {
      setForgotError('Password must be at least 6 characters.');
      return;
    }
    if (forgotNewPass !== forgotConfirmPass) {
      setForgotError('Passwords do not match.');
      return;
    }
    setForgotBusy(true);
    try {
      await api.auth.verifyForgotPasswordOTP(forgotEmail.trim().toLowerCase(), forgotOtp.trim());
      await api.auth.resetPassword(forgotEmail.trim().toLowerCase(), forgotOtp.trim(), forgotNewPass, forgotConfirmPass);
      showToast('Password reset successfully. Please sign in.', 'success');
      setAuthModal('login');
    } catch (error) {
      setForgotError(error.message || 'Password reset failed.');
    } finally {
      setForgotBusy(false);
    }
  };

  return (
    <>
      <Modal
        isOpen={authModal === 'login'}
        onClose={() => setAuthModal(null)}
        title="Sign In to Placement Management System"
        subtitle="An Integrated Platform for Campus Recruitment and Career Development"
        maxWidth="md"
      >
        <Login
          login={login}
          loginWithOTP={loginWithOTP}
          verifyEmailWithOTP={verifyEmailWithOTP}
          onForgotPassword={handleForgotPassword}
          onRegister={() => { setRegError(''); setAuthModal('register'); }}
        />
      </Modal>

      <Modal
        isOpen={authModal === 'register'}
        onClose={() => { setAuthModal(null); setRegError(''); }}
        title="Student Registration"
        subtitle="Create your student account to access the placement portal"
        maxWidth="lg"
      >
        {regError && <div className="mb-4 rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700" role="alert">{regError}</div>}
        <form onSubmit={handleRegSubmit} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <label className="block text-xs font-semibold text-[#252B63]">Full Name *
              <span className="relative mt-1 block"><UserIcon className="absolute left-3 top-3 h-4 w-4 text-[#66739A]"/><input className={`${fieldClass} pl-9`} value={regData.name} onChange={(e) => update('name', e.target.value)} placeholder="e.g. Priya Sharma" required/></span>
            </label>
            <label className="block text-xs font-semibold text-[#252B63]">Enrollment / Roll No. *
              <span className="relative mt-1 block"><GraduationCap className="absolute left-3 top-3 h-4 w-4 text-[#66739A]"/><input className={`${fieldClass} pl-9`} value={regData.enrollmentNumber} onChange={(e) => update('enrollmentNumber', e.target.value)} placeholder="e.g. 2025/MCA/001" required/></span>
            </label>
            <label className="block text-xs font-semibold text-[#252B63]">Email Address *
              <span className="relative mt-1 block"><Mail className="absolute left-3 top-3 h-4 w-4 text-[#66739A]"/><input type="email" className={`${fieldClass} pl-9`} value={regData.email} onChange={(e) => update('email', e.target.value)} placeholder="your-email@gmail.com" required/></span>
            </label>
            <label className="block text-xs font-semibold text-[#252B63]">Mobile Number *
              <span className="relative mt-1 block"><Phone className="absolute left-3 top-3 h-4 w-4 text-[#66739A]"/><input type="tel" className={`${fieldClass} pl-9`} value={regData.phone} onChange={(e) => update('phone', e.target.value)} placeholder="+91 98765 00000" required/></span>
            </label>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#252B63]">Course / Program *</label>
              <select required className={fieldClass} value={regData.course} onChange={(e) => update('course', e.target.value)}>
                <option value="" disabled>Select course / program</option>
                {courses.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                <option value="Other">Other — Write your own</option>
              </select>
              {regData.course === 'Other' && <input className={`${fieldClass} mt-2`} value={courseOther} onChange={(e) => setCourseOther(e.target.value)} placeholder="Write your course / program" required/>}
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#252B63]">Current Class / Semester *</label>
              <select required className={fieldClass} value={regData.semester} onChange={(e) => update('semester', e.target.value)}>
                <option value="" disabled>Select class / semester</option>
                {Array.from({ length: 8 }, (_, index) => <option key={index + 1} value={`Semester ${index + 1}`}>Semester {index + 1}</option>)}
                <option value="Other">Other — Write your own</option>
              </select>
              {regData.semester === 'Other' && <input className={`${fieldClass} mt-2`} value={semesterOther} onChange={(e) => setSemesterOther(e.target.value)} placeholder="Write your class / semester / year" required/>}
            </div>
          </div>

          <label className="block text-xs font-semibold text-[#252B63]">College / University Name
            <span className="relative mt-1 block"><Building2 className="absolute left-3 top-3 h-4 w-4 text-[#66739A]"/><input className={`${fieldClass} pl-9`} value={regData.collegeName} onChange={(e) => update('collegeName', e.target.value)} placeholder="Enter your college / university name"/></span>
          </label>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <label className="block text-xs font-semibold text-[#252B63]">Password (minimum 6 characters) *
              <span className="relative mt-1 block"><Lock className="absolute left-3 top-3 h-4 w-4 text-[#66739A]"/><input type={showRegPass ? 'text' : 'password'} className={`${fieldClass} pl-9 pr-10`} value={regData.password} onChange={(e) => update('password', e.target.value)} placeholder="Create password" required/><button type="button" onClick={() => setShowRegPass((value) => !value)} className="absolute right-3 top-2.5 text-[#66739A]" aria-label="Show or hide password">{showRegPass ? <EyeOff size={16}/> : <Eye size={16}/>}</button></span>
            </label>
            <label className="block text-xs font-semibold text-[#252B63]">Confirm Password *
              <span className="relative mt-1 block"><Lock className="absolute left-3 top-3 h-4 w-4 text-[#66739A]"/><input type={showRegPass ? 'text' : 'password'} className={`${fieldClass} pl-9`} value={regData.confirmPassword} onChange={(e) => update('confirmPassword', e.target.value)} placeholder="Confirm password" required/></span>
            </label>
          </div>

          <label className="flex items-start gap-2.5 rounded-lg border border-[#DCE3F5] bg-[#F5F6FF] p-3 text-xs leading-5 text-[#252B63]">
            <input type="checkbox" className="mt-1" checked={regData.termsAccepted} onChange={(e) => update('termsAccepted', e.target.checked)}/>
            <span>I confirm that the details provided are correct and agree to follow the Placement Management System rules and placement guidelines.</span>
          </label>

          <button type="submit" disabled={regLoading} className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#3154B8] px-4 py-3 text-sm font-semibold text-white transition hover:bg-[#25469e] disabled:cursor-not-allowed disabled:opacity-60">
            {regLoading ? 'Creating account…' : 'Create Account & Sign In'}
          </button>
          <p className="text-center text-xs text-[#66739A]">Already registered? <button type="button" onClick={() => setAuthModal('login')} className="font-semibold text-[#3154B8] hover:underline">Sign in here</button></p>
        </form>
      </Modal>

      <Modal
        isOpen={authModal === 'forgot'}
        onClose={() => setAuthModal(null)}
        title="Reset Account Password"
        subtitle="Verify your registered email address with a one-time password"
        maxWidth="md"
      >
        {forgotError && (
          <div className="mb-4 space-y-2">
            <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700" role="alert">{forgotError}</div>
            {forgotDomainRestriction && (
              <div className="rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-xs leading-5 text-amber-900">
                In testing mode, OTPs can only be delivered to the email address registered on the Resend account. For production delivery to all users, verify a custom domain in Resend and update <span className="font-mono font-semibold">MAIL_FROM</span> in Settings &gt; Secrets.
              </div>
            )}
          </div>
        )}
        {forgotNotice && <div className="mb-4 rounded-lg border border-blue-200 bg-blue-50 p-3 text-sm text-blue-800" role="status">{forgotNotice}</div>}
        {forgotStep === 1 ? (
          <form onSubmit={handleSendResetOtp} className="space-y-4">
            <label className="block text-xs font-semibold text-[#252B63]">Registered Email Address *
              <span className="relative mt-1 block"><Mail className="absolute left-3 top-3 h-4 w-4 text-[#66739A]"/><input type="email" className={`${fieldClass} pl-9`} value={forgotEmail} onChange={(e) => setForgotEmail(e.target.value)} placeholder="you@example.com" required/></span>
            </label>
            <button type="submit" disabled={forgotBusy} className="w-full rounded-lg bg-[#3154B8] px-4 py-3 text-sm font-semibold text-white transition hover:bg-[#25469e] disabled:opacity-60">
              {forgotBusy ? 'Sending OTP…' : 'Send Password Reset OTP'}
            </button>
            <p className="text-center text-xs text-[#66739A]"><button type="button" onClick={() => setAuthModal('login')} className="font-semibold text-[#3154B8] hover:underline">Back to Sign In</button></p>
          </form>
        ) : (
          <form onSubmit={handleResetPasswordSubmit} className="space-y-4">
            <label className="block text-xs font-semibold text-[#252B63]">6-digit Reset OTP *
              <input className={fieldClass} value={forgotOtp} onChange={(e) => setForgotOtp(e.target.value.replace(/\D/g, '').slice(0, 6))} placeholder="Enter 6-digit OTP" required/>
            </label>
            <label className="block text-xs font-semibold text-[#252B63]">New Password (min 6 chars) *
              <input type="password" className={fieldClass} value={forgotNewPass} onChange={(e) => setForgotNewPass(e.target.value)} placeholder="Enter new password" required/>
            </label>
            <label className="block text-xs font-semibold text-[#252B63]">Confirm New Password *
              <input type="password" className={fieldClass} value={forgotConfirmPass} onChange={(e) => setForgotConfirmPass(e.target.value)} placeholder="Confirm new password" required/>
            </label>
            <button type="submit" disabled={forgotBusy} className="w-full rounded-lg bg-[#3154B8] px-4 py-3 text-sm font-semibold text-white transition hover:bg-[#25469e] disabled:opacity-60">
              {forgotBusy ? 'Resetting…' : 'Verify OTP & Reset Password'}
            </button>
            <div className="flex items-center justify-between text-xs text-[#66739A]">
              <button
                type="button"
                disabled={forgotBusy || forgotCooldown > 0}
                onClick={handleSendResetOtp}
                className="font-semibold text-[#3154B8] hover:underline disabled:opacity-50 disabled:cursor-not-allowed tabular-nums"
              >
                {forgotCooldown > 0 ? `Resend OTP (${forgotCooldown}s)` : 'Resend OTP'}
              </button>
              <button type="button" onClick={() => setForgotStep(1)} className="font-semibold text-[#66739A] hover:underline">
                Change email
              </button>
            </div>
          </form>
        )}
      </Modal>
    </>
  );
};
