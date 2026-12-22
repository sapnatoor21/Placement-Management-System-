import React, { useEffect, useState } from 'react';
import { Mail, Lock, ShieldCheck, Eye, EyeOff, RotateCcw } from 'lucide-react';
import { api } from '../../services/api';
import './Login.css';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export const Login = ({ login, loginWithOTP, verifyEmailWithOTP, onForgotPassword, onRegister }) => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [otp, setOtp] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [mode, setMode] = useState('password');
  const [needsVerification, setNeedsVerification] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [domainRestriction, setDomainRestriction] = useState(false);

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
  };

  const handleChangeEmail = () => {
    setOtpSent(false);
    setOtp('');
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
        : await api.auth.sendLoginOTP(cleanEmail);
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
          await loginWithOTP(cleanEmail, otp.trim());
        }
      } else {
        if (!password) throw new Error('Enter your email and password.');
        await login(cleanEmail, password);
      }
    } catch (e2) {
      if (e2?.requiresVerification) {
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

  return (
    <div className="kmv-login">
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
              placeholder="you@example.com"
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
            {busy ? 'Signing in…' : 'Sign In'}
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
      {mode === 'password' && (
        <button
          type="button"
          onClick={() => onForgotPassword(email)}
          className="mt-3 text-xs font-semibold text-[#3154B8] hover:underline"
        >
          Forgot password?
        </button>
      )}
      <div className="mt-5 border-t border-[#DCE3F5] pt-4 text-center text-xs text-[#66739A]">
        New student?{' '}
        <button type="button" onClick={onRegister} className="font-semibold text-[#3154B8] hover:underline">
          Register here
        </button>
      </div>
      <p className="mt-3 text-[11px] leading-5 text-slate-500">
        Sign in using your registered email and password, or request a 6-digit one-time verification code (valid for 5 minutes).
      </p>
    </div>
  );
};
