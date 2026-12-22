import React, { useEffect, useState } from 'react';
import {
  Mail,
  Lock,
  ShieldCheck,
  Eye,
  EyeOff,
  RotateCcw,
  GraduationCap,
  Briefcase,
  Shield,
  KeyRound,
  ArrowLeft,
} from 'lucide-react';
import { api } from '../../services/api';
import './Login.css';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

const ROLE_OPTIONS = [
  { value: 'student', label: 'Student', icon: GraduationCap },
  { value: 'recruiter', label: 'Recruiter', icon: Briefcase },
  { value: 'admin', label: 'Admin', icon: Shield },
];

export const Login = ({ login, loginWithOTP, verifyEmailWithOTP, onForgotPassword, onRegister }) => {
  const [role, setRole] = useState('student');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [otp, setOtp] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [mode, setMode] = useState('password'); // 'password' | 'otp' | 'recruiter-setup'
  const [needsVerification, setNeedsVerification] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [domainRestriction, setDomainRestriction] = useState(false);

  // Recruiter first-time onboarding state (within the single common login modal)
  const [setupStep, setSetupStep] = useState(1); // 1: email+OTP verify, 2: set own password
  const [setupOtp, setSetupOtp] = useState('');
  const [setupOtpSent, setSetupOtpSent] = useState(false);
  const [setupToken, setSetupToken] = useState('');
  const [setupName, setSetupName] = useState('');
  const [setupCompany, setSetupCompany] = useState('');
  const [setupPassword, setSetupPassword] = useState('');
  const [setupConfirmPassword, setSetupConfirmPassword] = useState('');
  const [showSetupPassword, setShowSetupPassword] = useState(false);

  useEffect(() => {
    if (cooldown <= 0) return undefined;
    const timer = setInterval(() => {
      setCooldown((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [cooldown]);

  const changeMode = (nextMode) => {
    setMode(nextMode);
    setOtpSent(false);
    setOtp('');
    setCooldown(0);
    setError('');
    setNotice('');
    setDomainRestriction(false);
    setNeedsVerification(false);
    if (nextMode === 'recruiter-setup') {
      setRole('recruiter');
      setSetupStep(1);
      setSetupOtp('');
      setSetupOtpSent(false);
      setSetupToken('');
      setSetupPassword('');
      setSetupConfirmPassword('');
    }
  };

  const handleChangeEmail = () => {
    setOtpSent(false);
    setOtp('');
    setSetupOtpSent(false);
    setSetupOtp('');
    setError('');
    setNotice('');
    setDomainRestriction(false);
  };

  const requestOTP = async () => {
    const cleanEmail = email.trim().toLowerCase();
    if (!EMAIL_RE.test(cleanEmail)) {
      setError('Enter a valid registered email address first.');
      return;
    }
    if (cooldown > 0) return;

    setBusy(true);
    setError('');
    setNotice('');
    setDomainRestriction(false);
    try {
      const result = needsVerification
        ? await api.auth.sendVerificationOTP(cleanEmail)
        : await api.auth.sendLoginOTP(cleanEmail, role);
      setOtpSent(true);
      setOtp('');
      setCooldown(Number(result?.resendAfterSeconds || 60));
      setNotice(
        result?.message ||
          (needsVerification
            ? 'A 6-digit verification OTP has been sent to your email address. It expires in 5 minutes.'
            : 'A 6-digit OTP has been sent to your email address. It expires in 5 minutes.')
      );
    } catch (e) {
      setOtpSent(false);
      setNotice('');
      if (e?.requiresVerification) {
        setNeedsVerification(true);
        setMode('otp');
      }
      if (e?.retryAfterSeconds) {
        setCooldown(Number(e.retryAfterSeconds));
      }
      setDomainRestriction(Boolean(e?.isDomainRestriction || e?.code === 'RESEND_DOMAIN_RESTRICTION'));
      setError(e.message || 'Unable to send email OTP. Check email provider configuration.');
    } finally {
      setBusy(false);
    }
  };

  const requestRecruiterSetupOTP = async () => {
    const cleanEmail = email.trim().toLowerCase();
    if (!EMAIL_RE.test(cleanEmail)) {
      setError('Enter the official email address invited by the Placement Cell.');
      return;
    }
    if (cooldown > 0) return;

    setBusy(true);
    setError('');
    setNotice('');
    setDomainRestriction(false);
    try {
      const res = await api.auth.sendRecruiterSetupOTP(cleanEmail);
      setSetupOtpSent(true);
      setSetupOtp('');
      setCooldown(Number(res?.resendAfterSeconds || 60));
      setNotice(res?.message || 'Verification OTP sent to your official email. It expires in 15 minutes.');
    } catch (e) {
      if (e?.retryAfterSeconds) setCooldown(Number(e.retryAfterSeconds));
      setDomainRestriction(Boolean(e?.isDomainRestriction || e?.code === 'RESEND_DOMAIN_RESTRICTION'));
      setError(e.message || 'Unable to send verification OTP.');
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyRecruiterOTP = async (e) => {
    e.preventDefault();
    const cleanEmail = email.trim().toLowerCase();
    if (!EMAIL_RE.test(cleanEmail)) {
      setError('Enter your official invited email address.');
      return;
    }
    if (!/^\d{6}$/.test(setupOtp.trim())) {
      setError('Enter the 6-digit verification OTP sent to your email.');
      return;
    }
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const res = await api.auth.verifyRecruiterSetupOTP(cleanEmail, setupOtp.trim());
      setSetupToken(res.setupToken);
      setSetupName(res.name || '');
      setSetupCompany(res.companyName || '');
      setSetupStep(2);
      setNotice(res.message || 'Email verified! Create your own password to complete setup.');
    } catch (err) {
      setError(err.message || 'OTP verification failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleSetRecruiterPassword = async (e) => {
    e.preventDefault();
    setError('');
    setNotice('');
    if (setupPassword.length < 8) {
      setError('Password must be at least 8 characters long.');
      return;
    }
    if (setupPassword !== setupConfirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    setBusy(true);
    try {
      const res = await api.auth.setRecruiterPassword({
        email: email.trim().toLowerCase(),
        setupToken,
        newPassword: setupPassword,
        confirmPassword: setupConfirmPassword,
      });
      setMode('password');
      setRole('recruiter');
      setPassword('');
      setSetupStep(1);
      setSetupOtp('');
      setSetupToken('');
      setSetupPassword('');
      setSetupConfirmPassword('');
      setNotice(
        res?.message ||
          'Password set successfully! You can now sign in with your email, password, and role Recruiter.'
      );
    } catch (err) {
      setError(err.message || 'Unable to set password.');
    } finally {
      setBusy(false);
    }
  };

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const cleanEmail = email.trim().toLowerCase();
      if (!EMAIL_RE.test(cleanEmail)) throw new Error('Enter a valid email address.');
      if (mode === 'otp') {
        if (!/^\d{6}$/.test(otp.trim())) throw new Error('Enter the 6-digit OTP sent to your email.');
        if (needsVerification && typeof verifyEmailWithOTP === 'function') {
          await verifyEmailWithOTP(cleanEmail, otp.trim());
        } else {
          await loginWithOTP(cleanEmail, otp.trim(), role);
        }
      } else {
        if (!password) throw new Error('Enter your email and password.');
        await login(cleanEmail, password, role);
      }
    } catch (e2) {
      if (/first-time email OTP verification|recruiter onboarding/i.test(e2?.message || '')) {
        setMode('recruiter-setup');
        setRole('recruiter');
        setSetupStep(1);
        setSetupOtpSent(true);
      } else if (e2?.requiresVerification) {
        setNeedsVerification(true);
        setMode('otp');
        setOtpSent(false);
        setOtp('');
      }
      setError(e2.message || 'Sign in failed.');
    } finally {
      setBusy(false);
    }
  };

  if (mode === 'recruiter-setup') {
    return (
      <div className="kmv-login">
        <button
          type="button"
          onClick={() => changeMode('password')}
          className="mb-3 inline-flex items-center gap-1.5 text-xs font-semibold text-[#3154B8] hover:underline"
        >
          <ArrowLeft size={14} /> Back to Sign In
        </button>

        <div className="mb-3 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2.5 text-xs leading-5 text-blue-900">
          <strong>Invited Recruiter Setup:</strong>{' '}
          {setupStep === 1
            ? 'Verify your official email with the 6-digit OTP from your Admin invitation (or request a fresh OTP below).'
            : `Email verified${setupCompany ? ` for ${setupCompany}` : ''}. Create your own password to sign in independently anytime.`}
        </div>

        {error && (
          <div className="mb-3 space-y-1.5">
            <p className="kmv-login-error" role="alert">{error}</p>
            {domainRestriction && (
              <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] leading-4 text-amber-900">
                Email delivery is currently restricted to the verified test recipient until a custom sending domain is verified in Resend.
              </p>
            )}
          </div>
        )}
        {notice && <p className="kmv-login-notice" role="status">{notice}</p>}

        {setupStep === 1 ? (
          <form onSubmit={handleVerifyRecruiterOTP} className="space-y-4">
            <label className="block text-xs font-semibold text-[#252B63]">
              Official Email Address
              <span className="kmv-login-input">
                <Mail size={16} />
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="hr@company.com"
                  autoComplete="email"
                  required
                />
              </span>
            </label>

            <label className="block text-xs font-semibold text-[#252B63]">
              6-digit Invitation OTP
              <span className="kmv-login-input">
                <ShieldCheck size={16} />
                <input
                  inputMode="numeric"
                  pattern="[0-9]{6}"
                  maxLength={6}
                  autoComplete="one-time-code"
                  value={setupOtp}
                  onChange={(e) => setSetupOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="Enter 6-digit OTP"
                  required
                />
              </span>
            </label>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <button
                type="button"
                onClick={requestRecruiterSetupOTP}
                disabled={busy || cooldown > 0}
                className="kmv-login-secondary tabular-nums"
              >
                {busy
                  ? 'Sending…'
                  : cooldown > 0
                    ? `Resend OTP (${cooldown}s)`
                    : setupOtpSent
                      ? 'Resend OTP'
                      : 'Send / Resend OTP'}
              </button>
              <button type="submit" disabled={busy || setupOtp.length !== 6} className="kmv-login-primary">
                {busy ? 'Verifying…' : 'Verify OTP'}
              </button>
            </div>
          </form>
        ) : (
          <form onSubmit={handleSetRecruiterPassword} className="space-y-4">
            {setupName && (
              <p className="text-xs text-[#66739A]">
                Setting password for <strong className="text-[#252B63]">{setupName}</strong> ({email.trim().toLowerCase()})
              </p>
            )}
            <label className="block text-xs font-semibold text-[#252B63]">
              Create Password (minimum 8 characters)
              <span className="kmv-login-input">
                <KeyRound size={16} />
                <input
                  type={showSetupPassword ? 'text' : 'password'}
                  value={setupPassword}
                  minLength={8}
                  onChange={(e) => setSetupPassword(e.target.value)}
                  placeholder="Create a strong password"
                  autoComplete="new-password"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowSetupPassword((v) => !v)}
                  aria-label="Show or hide password"
                >
                  {showSetupPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </span>
            </label>

            <label className="block text-xs font-semibold text-[#252B63]">
              Confirm Password
              <span className="kmv-login-input">
                <Lock size={16} />
                <input
                  type={showSetupPassword ? 'text' : 'password'}
                  value={setupConfirmPassword}
                  minLength={8}
                  onChange={(e) => setSetupConfirmPassword(e.target.value)}
                  placeholder="Re-enter your password"
                  autoComplete="new-password"
                  required
                />
              </span>
            </label>

            <button type="submit" disabled={busy} className="kmv-login-primary">
              {busy ? 'Saving password…' : 'Set Password & Complete Setup'}
            </button>
          </form>
        )}
      </div>
    );
  }

  return (
    <div className="kmv-login">
      <div className="mb-3">
        <span className="mb-1.5 block text-xs font-semibold text-[#252B63]">Login As</span>
        <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Login As">
          {ROLE_OPTIONS.map(({ value, label, icon: Icon }) => {
            const active = role === value;
            return (
              <button
                key={value}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => {
                  setRole(value);
                  setError('');
                }}
                className={`flex items-center justify-center gap-1.5 rounded-lg border px-2 py-2 text-xs font-semibold transition ${
                  active
                    ? 'border-[#3154B8] bg-[#EEF2FF] text-[#20245B] shadow-2xs'
                    : 'border-[#DCE3F5] bg-white text-[#66739A] hover:border-[#B8C7FF] hover:text-[#252B63]'
                }`}
              >
                <Icon size={14} />
                <span>{label}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="kmv-login-tabs">
        <button type="button" className={mode === 'password' ? 'active' : ''} onClick={() => changeMode('password')}>
          Password
        </button>
        <button type="button" className={mode === 'otp' ? 'active' : ''} onClick={() => changeMode('otp')}>
          Email OTP
        </button>
      </div>

      {mode === 'otp' && needsVerification && (
        <div className="mb-3 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-xs leading-5 text-blue-900">
          Your account needs email verification before signing in. Click <strong>Send Verification OTP</strong> below to receive a 6-digit code.
        </div>
      )}
      {error && (
        <div className="mb-3 space-y-1.5">
          <p className="kmv-login-error" role="alert">{error}</p>
          {domainRestriction && (
            <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] leading-4 text-amber-900">
              In Resend testing mode, OTPs can only be delivered to the permitted testing email address. Sending to other email addresses requires a verified sending domain and an updated <span className="font-mono font-semibold">MAIL_FROM</span>.
            </p>
          )}
        </div>
      )}
      {notice && <p className="kmv-login-notice" role="status">{notice}</p>}

      <form onSubmit={submit} className="space-y-4">
        <label className="block text-xs font-semibold text-[#252B63]">
          <span className="flex items-center justify-between">
            <span>Email address</span>
            {mode === 'otp' && otpSent && (
              <button
                type="button"
                onClick={handleChangeEmail}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#3154B8] hover:underline"
              >
                <RotateCcw size={11} /> Change email
              </button>
            )}
          </span>
          <span className="kmv-login-input">
            <Mail size={16} />
            <input
              type="email"
              value={email}
              disabled={mode === 'otp' && otpSent}
              onChange={(e) => {
                setEmail(e.target.value);
                setOtpSent(false);
              }}
              placeholder={role === 'recruiter' ? 'hr@company.com' : 'you@example.com'}
              autoComplete="email"
              required
            />
          </span>
        </label>

        {mode === 'password' ? (
          <label className="block text-xs font-semibold text-[#252B63]">
            Password
            <span className="kmv-login-input">
              <Lock size={16} />
              <input
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                autoComplete="current-password"
                required
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label="Show or hide password"
              >
                {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </span>
          </label>
        ) : (
          <label className="block text-xs font-semibold text-[#252B63]">
            6-digit email OTP
            <span className="kmv-login-input">
              <ShieldCheck size={16} />
              <input
                inputMode="numeric"
                pattern="[0-9]{6}"
                maxLength={6}
                autoComplete="one-time-code"
                value={otp}
                disabled={!otpSent}
                onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder={otpSent ? 'Enter 6-digit OTP' : 'Click Send OTP first'}
                required={otpSent}
              />
            </span>
          </label>
        )}

        {mode === 'password' ? (
          <button type="submit" disabled={busy} className="kmv-login-primary">
            {busy ? 'Signing in…' : `Login as ${ROLE_OPTIONS.find((r) => r.value === role)?.label || 'User'}`}
          </button>
        ) : (
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <button
              type="button"
              onClick={requestOTP}
              disabled={busy || cooldown > 0}
              className="kmv-login-secondary tabular-nums"
            >
              {busy
                ? 'Sending…'
                : cooldown > 0
                  ? `Resend OTP (${cooldown}s)`
                  : otpSent
                    ? 'Resend OTP'
                    : needsVerification
                      ? 'Send Verification OTP'
                      : 'Send OTP'}
            </button>
            <button type="submit" disabled={busy || !otpSent || otp.length !== 6} className="kmv-login-primary">
              {busy ? 'Verifying…' : needsVerification ? 'Verify Email & Sign In' : 'Verify & Sign In'}
            </button>
          </div>
        )}
      </form>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        {mode === 'password' ? (
          <button
            type="button"
            onClick={() => onForgotPassword(email)}
            className="text-xs font-semibold text-[#3154B8] hover:underline"
          >
            Forgot password?
          </button>
        ) : <span />}
        {role === 'recruiter' && (
          <button
            type="button"
            onClick={() => changeMode('recruiter-setup')}
            className="text-xs font-semibold text-[#3154B8] hover:underline"
          >
            Invited recruiter? Verify email &amp; set password
          </button>
        )}
      </div>

      <div className="mt-5 border-t border-[#DCE3F5] pt-4 text-center text-xs text-[#66739A]">
        {role === 'student' ? (
          <>
            New student?{' '}
            <button type="button" onClick={onRegister} className="font-semibold text-[#3154B8] hover:underline">
              Register here
            </button>
          </>
        ) : role === 'recruiter' ? (
          <span>
            Recruiter accounts are created exclusively by the Placement Cell Administrator.
          </span>
        ) : (
          <span>
            Administrator access is provisioned securely by system configuration.
          </span>
        )}
      </div>
    </div>
  );
};
