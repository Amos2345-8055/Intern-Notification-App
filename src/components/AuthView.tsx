import {useCallback, useEffect, useState, type FormEvent} from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  Mail,
  Moon,
  ShieldCheck,
  Sun,
  UserCheck,
} from 'lucide-react';
import {apiRequest} from '../api';
import {useAuth} from '../context/AuthContext';
import {useTheme} from '../context/ThemeContext';
import type {UserRole, VerifiedInvitation} from '../types';
import {BrandLogo} from './StatusLabel';

type AuthMode =
  | 'login'
  | 'forgot'
  | 'reset'
  | 'activate'
  | 'invite';

interface VerifiedAccount {
  name: string;
  email: string;
  internCode: string;
  collegeName: string;
  role: UserRole;
}

const REMEMBER_EMAIL_KEY = 'ins_remembered_email';
const REMEMBER_ROLE_KEY = 'ins_remembered_role';

function clearUrlParams(...keys: string[]) {
  if (typeof window === 'undefined') return;
  const url = new URL(window.location.href);
  let changed = false;
  for (const key of keys) {
    if (url.searchParams.has(key)) {
      url.searchParams.delete(key);
      changed = true;
    }
  }
  if (changed) {
    window.history.replaceState({}, '', `${url.pathname}${url.search}${url.hash}`);
  }
}

export function AuthView() {
  const {bootstrap, login, setupAdmin, acceptInvite, sessionMessage} = useAuth();
  const {isDark, toggleTheme} = useTheme();
  const isSetupMode = Boolean(bootstrap?.needsSetup);

  const [portalRole, setPortalRole] = useState<UserRole>(() => {
    try {
      const p = new URLSearchParams(window.location.search).get('portal');
      if (p === 'intern') return 'intern';
      if (p === 'admin') return 'admin';
      return localStorage.getItem(REMEMBER_ROLE_KEY) === 'intern' ? 'intern' : 'admin';
    } catch {
      return 'admin';
    }
  });
  const [mode, setMode] = useState<AuthMode>('login');

  // Login / Setup fields
  const [name, setName] = useState('Admin');
  const [email, setEmail] = useState(() => {
    try {
      return localStorage.getItem(REMEMBER_EMAIL_KEY) || '';
    } catch {
      return '';
    }
  });
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(() => {
    try {
      return Boolean(localStorage.getItem(REMEMBER_EMAIL_KEY));
    } catch {
      return false;
    }
  });
  const [department, setDepartment] = useState('Operations');
  const [title, setTitle] = useState('Program Administrator');
  const [seedSampleData, setSeedSampleData] = useState(true);
  const [showPassword, setShowPassword] = useState(false);

  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Token-based flows: activate / reset / invite
  const [actionToken, setActionToken] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [verifiedAccount, setVerifiedAccount] = useState<VerifiedAccount | null>(null);
  const [verifiedInvite, setVerifiedInvite] = useState<VerifiedInvitation | null>(null);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [inviteName, setInviteName] = useState('');
  const [tokenDone, setTokenDone] = useState(false);

  const verifyAuthLink = useCallback(async (purpose: 'activation' | 'password_reset', rawToken: string) => {
    setError('');
    setSuccessMsg('');
    setTokenDone(false);
    setVerifying(true);
    setMode(purpose === 'activation' ? 'activate' : 'reset');
    try {
      const res = await apiRequest<{valid: boolean; account: VerifiedAccount}>(
        `/api/auth/verify-token?purpose=${purpose}&token=${encodeURIComponent(rawToken)}`,
      );
      if (res.valid && res.account) {
        setActionToken(rawToken);
        setVerifiedAccount(res.account);
        setNewPassword('');
        setConfirmPassword('');
        setShowPassword(false);
      } else {
        setVerifiedAccount(null);
        setError('This link is no longer valid.');
      }
    } catch (err) {
      setVerifiedAccount(null);
      setError(err instanceof Error ? err.message : 'Unable to verify link.');
    } finally {
      setVerifying(false);
    }
  }, []);

  const verifyInviteLink = useCallback(async (rawToken: string) => {
    setError('');
    setSuccessMsg('');
    setVerifying(true);
    setMode('invite');
    try {
      const res = await apiRequest<{valid: boolean; invitation: VerifiedInvitation}>(
        `/api/invitations/verify?token=${encodeURIComponent(rawToken)}`,
      );
      if (res.valid && res.invitation) {
        setActionToken(rawToken);
        setVerifiedInvite(res.invitation);
        setInviteName(res.invitation.name || '');
        setNewPassword('');
        setConfirmPassword('');
        setShowPassword(false);
      } else {
        setVerifiedInvite(null);
        setError('This invitation link is invalid or has expired.');
      }
    } catch (err) {
      setVerifiedInvite(null);
      setError(err instanceof Error ? err.message : 'Unable to verify invitation link.');
    } finally {
      setVerifying(false);
    }
  }, []);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const activateTok = params.get('activate');
    const resetTok = params.get('reset');
    const inviteTok = params.get('invite');
    const portalParam = params.get('portal');

    if (portalParam === 'intern' || portalParam === 'admin') {
      setPortalRole(portalParam);
    }

    if (activateTok) {
      void verifyAuthLink('activation', activateTok);
    } else if (resetTok) {
      void verifyAuthLink('password_reset', resetTok);
    } else if (inviteTok) {
      void verifyInviteLink(inviteTok);
    }
  }, [verifyAuthLink, verifyInviteLink]);

  function backToLogin(targetRole?: UserRole) {
    setMode('login');
    setError('');
    setSuccessMsg('');
    setTokenDone(false);
    setActionToken('');
    setVerifiedAccount(null);
    setVerifiedInvite(null);
    setNewPassword('');
    setConfirmPassword('');
    if (targetRole) setPortalRole(targetRole);
    clearUrlParams('activate', 'reset', 'invite');
  }

  async function handleLoginSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');
    setSuccessMsg('');
    setSubmitting(true);
    try {
      if (isSetupMode) {
        await setupAdmin({
          name,
          email,
          password,
          department,
          title,
          seedSampleData,
          sampleInternPassword: password,
        });
      } else {
        await login(email.trim(), password, {expectedRole: portalRole, rememberMe});
        try {
          if (rememberMe) {
            localStorage.setItem(REMEMBER_EMAIL_KEY, email.trim());
            localStorage.setItem(REMEMBER_ROLE_KEY, portalRole);
          } else {
            localStorage.removeItem(REMEMBER_EMAIL_KEY);
            localStorage.removeItem(REMEMBER_ROLE_KEY);
          }
        } catch {
          // Ignore storage restrictions
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid email or password');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleForgotSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');
    setSuccessMsg('');
    setSubmitting(true);
    try {
      const res = await apiRequest<{message: string}>('/api/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({email: email.trim()}),
      });
      setSuccessMsg(res.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send reset link');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleActivateSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');
    if (newPassword.length < 8) {
      setError('Password must be at least 8 characters long.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await apiRequest<{activated: boolean; email: string; internCode: string}>(
        '/api/auth/activate-account',
        {
          method: 'POST',
          body: JSON.stringify({token: actionToken, password: newPassword}),
        },
      );
      setTokenDone(true);
      setEmail(res.email);
      setPortalRole('intern');
      setSuccessMsg(
        `Your account (${res.internCode}) is now activated. You can sign in using the Intern Login portal.`,
      );
      clearUrlParams('activate');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to activate account');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleResetSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');
    if (newPassword.length < 8) {
      setError('Password must be at least 8 characters long.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await apiRequest<{reset: boolean; role: UserRole; email: string}>(
        '/api/auth/reset-password',
        {
          method: 'POST',
          body: JSON.stringify({token: actionToken, password: newPassword}),
        },
      );
      setTokenDone(true);
      setEmail(res.email);
      setPortalRole(res.role);
      setSuccessMsg('Your password has been updated. Please sign in with your new password.');
      clearUrlParams('reset');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reset password');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleAcceptInviteSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');
    if (inviteName.trim().length < 2) {
      setError('Enter your full name (at least 2 characters).');
      return;
    }
    if (newPassword.length < 8) {
      setError('Password must be at least 8 characters long.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    setSubmitting(true);
    try {
      await acceptInvite({token: actionToken, name: inviteName.trim(), password: newPassword});
      clearUrlParams('invite');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create account');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 grid lg:grid-cols-12">
      {/* Left: Form Panel */}
      <div className="lg:col-span-7 flex flex-col justify-center px-6 py-10 sm:px-12 lg:px-20 bg-white border-r border-slate-200">
        <div className="w-full max-w-md mx-auto">
          <BrandLogo />

          <div className="mt-8 mb-6">
            {verifying ? (
              <>
                <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900">
                  Verifying link...
                </h1>
                <p className="mt-2 text-sm text-slate-600">
                  Please wait while we validate your secure link.
                </p>
              </>
            ) : mode === 'activate' ? (
              <>
                <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900">
                  {tokenDone ? 'Account activated' : 'Set your password'}
                </h1>
                <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                  {tokenDone
                    ? 'Your intern account is ready to use.'
                    : verifiedAccount
                      ? `Welcome ${verifiedAccount.name} (${verifiedAccount.internCode}). Create a password to activate your account.`
                      : 'Open a valid activation link from your welcome email to continue.'}
                </p>
              </>
            ) : mode === 'reset' ? (
              <>
                <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900">
                  {tokenDone ? 'Password updated' : 'Create a new password'}
                </h1>
                <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                  {tokenDone
                    ? 'You can now sign in with your updated password.'
                    : verifiedAccount
                      ? `Resetting password for ${verifiedAccount.email}.`
                      : 'Request a fresh password reset link if yours expired.'}
                </p>
              </>
            ) : mode === 'forgot' ? (
              <>
                <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900">
                  Forgot password
                </h1>
                <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                  Enter your registered email address and we will send you a secure password reset link.
                </p>
              </>
            ) : mode === 'invite' ? (
              <>
                <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900">
                  Accept invitation
                </h1>
                <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                  {verifiedInvite
                    ? `${verifiedInvite.invitedByName} invited you to join as ${verifiedInvite.title} (${verifiedInvite.department}).`
                    : 'Confirm your email ID and create your password.'}
                </p>
              </>
            ) : (
              <>
                <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 text-balance">
                  {isSetupMode ? 'Set up administrator account' : 'Sign in to your portal'}
                </h1>
                <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                  {isSetupMode
                    ? 'Claim the initial Admin account to start managing interns and assigning tasks.'
                    : 'Select your portal role and sign in with your company credentials.'}
                </p>
              </>
            )}
          </div>

          {!error && !successMsg && mode === 'login' && sessionMessage && (
            <div
              role="status"
              className="mb-5 flex items-start gap-2.5 rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-3 text-sm text-amber-800"
            >
              <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" />
              <span>{sessionMessage}</span>
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="mb-5 flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 px-3.5 py-3 text-sm text-red-700"
            >
              <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {successMsg && (
            <div
              role="status"
              className="mb-5 flex items-start gap-2.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-3 text-sm text-emerald-800"
            >
              <CheckCircle2 className="h-4 w-4 mt-0.5 shrink-0" />
              <span>{successMsg}</span>
            </div>
          )}

          {verifying ? (
            <div className="space-y-3">
              <div className="h-11 rounded-lg bg-slate-100 animate-pulse" />
              <div className="h-11 rounded-lg bg-slate-100 animate-pulse" />
            </div>
          ) : (mode === 'activate' || mode === 'reset') && tokenDone ? (
            <button
              type="button"
              onClick={() => backToLogin(mode === 'activate' ? 'intern' : portalRole)}
              className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-medium text-white hover:bg-blue-800 transition-colors"
            >
              <span>
                {mode === 'activate' ? 'Go to Intern Login' : 'Back to Sign In'}
              </span>
              <ArrowRight className="h-4 w-4" />
            </button>
          ) : (mode === 'activate' || mode === 'reset') && !verifiedAccount ? (
            <button
              type="button"
              onClick={() => backToLogin(mode === 'activate' ? 'intern' : 'admin')}
              className="w-full inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-800 hover:bg-slate-50 transition-colors"
            >
              <ArrowLeft className="h-4 w-4" />
              Back to Login
            </button>
          ) : mode === 'activate' || mode === 'reset' ? (
            <form
              onSubmit={mode === 'activate' ? handleActivateSubmit : handleResetSubmit}
              className="space-y-4"
            >
              {verifiedAccount && (
                <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-700 space-y-1">
                  <p>
                    <span className="font-medium text-slate-900">Email:</span>{' '}
                    <span className="font-mono">{verifiedAccount.email}</span>
                  </p>
                  {verifiedAccount.internCode && mode === 'activate' && (
                    <p>
                      <span className="font-medium text-slate-900">Intern ID:</span>{' '}
                      <span className="font-mono">{verifiedAccount.internCode}</span>
                    </p>
                  )}
                </div>
              )}

              <div>
                <label htmlFor="new-pw" className="block text-xs font-medium text-slate-700 mb-1.5">
                  New Password
                </label>
                <div className="relative">
                  <input
                    id="new-pw"
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={8}
                    autoComplete="new-password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Minimum 8 characters"
                    className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 pr-10 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((p) => !p)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label htmlFor="confirm-pw" className="block text-xs font-medium text-slate-700 mb-1.5">
                  Confirm Password
                </label>
                <input
                  id="confirm-pw"
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={8}
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter your password"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-medium text-white hover:bg-blue-800 disabled:opacity-60 transition-colors"
              >
                <span>
                  {submitting
                    ? 'Saving...'
                    : mode === 'activate'
                      ? 'Activate Account'
                      : 'Reset Password'}
                </span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </form>
          ) : mode === 'invite' && verifiedInvite ? (
            <form onSubmit={handleAcceptInviteSubmit} className="space-y-4">
              <div>
                <label htmlFor="inv-email" className="block text-xs font-medium text-slate-700 mb-1.5">
                  Invited Email ID
                </label>
                <input
                  id="inv-email"
                  type="email"
                  readOnly
                  value={verifiedInvite.email}
                  className="w-full rounded-lg border border-slate-200 bg-slate-100 px-3.5 py-2.5 text-sm font-mono text-slate-700 cursor-not-allowed"
                />
              </div>
              <div>
                <label htmlFor="inv-name" className="block text-xs font-medium text-slate-700 mb-1.5">
                  Full Name
                </label>
                <input
                  id="inv-name"
                  type="text"
                  required
                  minLength={2}
                  value={inviteName}
                  onChange={(e) => setInviteName(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20"
                />
              </div>
              <div>
                <label htmlFor="inv-pw" className="block text-xs font-medium text-slate-700 mb-1.5">
                  Create Password
                </label>
                <div className="relative">
                  <input
                    id="inv-pw"
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={8}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Minimum 8 characters"
                    className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 pr-10 text-sm text-slate-900 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((p) => !p)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>
              <div>
                <label htmlFor="inv-cpw" className="block text-xs font-medium text-slate-700 mb-1.5">
                  Confirm Password
                </label>
                <input
                  id="inv-cpw"
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={8}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20"
                />
              </div>
              <button
                type="submit"
                disabled={submitting}
                className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-medium text-white hover:bg-blue-800 disabled:opacity-60"
              >
                {submitting ? 'Creating account...' : 'Create Account & Open Dashboard'}
              </button>
              <button
                type="button"
                onClick={() => backToLogin('intern')}
                className="w-full inline-flex items-center justify-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Back to Login
              </button>
            </form>
          ) : mode === 'forgot' ? (
            <form onSubmit={handleForgotSubmit} className="space-y-4">
              <div>
                <label htmlFor="forgot-email" className="block text-xs font-medium text-slate-700 mb-1.5">
                  Registered Email Address
                </label>
                <input
                  id="forgot-email"
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Enter your registered email"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-medium text-white hover:bg-blue-800 disabled:opacity-60 transition-colors"
              >
                <Mail className="h-4 w-4" />
                <span>{submitting ? 'Sending reset link...' : 'Send Password Reset Link'}</span>
              </button>

              <button
                type="button"
                onClick={() => backToLogin()}
                className="w-full inline-flex items-center justify-center gap-1.5 pt-1 text-xs font-medium text-slate-600 hover:text-slate-900"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Back to Login
              </button>
            </form>
          ) : (
            <>
              {!isSetupMode && (
                <div
                  role="tablist"
                  aria-label="Select login portal"
                  className="mb-5 grid grid-cols-2 gap-1 rounded-lg bg-slate-100 p-1"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={portalRole === 'admin'}
                    onClick={() => {
                      setPortalRole('admin');
                      setError('');
                    }}
                    className={`inline-flex items-center justify-center gap-2 rounded-md px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                      portalRole === 'admin'
                        ? 'bg-white text-blue-700 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <ShieldCheck className="h-3.5 w-3.5" />
                    Admin Login
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={portalRole === 'intern'}
                    onClick={() => {
                      setPortalRole('intern');
                      setError('');
                    }}
                    className={`inline-flex items-center justify-center gap-2 rounded-md px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                      portalRole === 'intern'
                        ? 'bg-white text-blue-700 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <UserCheck className="h-3.5 w-3.5" />
                    Intern Login
                  </button>
                </div>
              )}

              <form onSubmit={handleLoginSubmit} className="space-y-4">
                {isSetupMode && (
                  <div className="grid sm:grid-cols-2 gap-4">
                    <div>
                      <label htmlFor="admin-name" className="block text-xs font-medium text-slate-700 mb-1.5">
                        Full Name
                      </label>
                      <input
                        id="admin-name"
                        type="text"
                        required
                        minLength={2}
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20"
                      />
                    </div>
                    <div>
                      <label htmlFor="admin-title" className="block text-xs font-medium text-slate-700 mb-1.5">
                        Role Title
                      </label>
                      <input
                        id="admin-title"
                        type="text"
                        value={title}
                        onChange={(e) => setTitle(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20"
                      />
                    </div>
                  </div>
                )}

                <div>
                  <label htmlFor="auth-email" className="block text-xs font-medium text-slate-700 mb-1.5">
                    Email Address
                  </label>
                  <input
                    id="auth-email"
                    type="email"
                    required
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="Enter your email address"
                    className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20"
                  />
                </div>

                <div>
                  <label htmlFor="auth-password" className="block text-xs font-medium text-slate-700 mb-1.5">
                    Password
                  </label>
                  <div className="relative">
                    <input
                      id="auth-password"
                      type={showPassword ? 'text' : 'password'}
                      required
                      minLength={isSetupMode ? 8 : 1}
                      autoComplete={isSetupMode ? 'new-password' : 'current-password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder={isSetupMode ? 'Minimum 8 characters' : 'Enter your password'}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 pr-10 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((p) => !p)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700"
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                {isSetupMode ? (
                  <>
                    <div>
                      <label htmlFor="admin-dept" className="block text-xs font-medium text-slate-700 mb-1.5">
                        Department
                      </label>
                      <input
                        id="admin-dept"
                        type="text"
                        value={department}
                        onChange={(e) => setDepartment(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20"
                      />
                    </div>
                    <label className="flex items-start gap-2.5 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={seedSampleData}
                        onChange={(e) => setSeedSampleData(e.target.checked)}
                        className="mt-0.5 h-4 w-4 rounded border-slate-300 text-blue-700 focus:ring-blue-700"
                      />
                      <span className="text-xs text-slate-600 leading-relaxed">
                        Include starter sample intern account ready for task assignments.
                      </span>
                    </label>
                  </>
                ) : (
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <label className="inline-flex items-center gap-2 cursor-pointer select-none text-slate-600">
                      <input
                        type="checkbox"
                        checked={rememberMe}
                        onChange={(e) => setRememberMe(e.target.checked)}
                        className="h-4 w-4 rounded border-slate-300 text-blue-700 focus:ring-blue-700"
                      />
                      Remember Me
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setError('');
                        setSuccessMsg('');
                        setMode('forgot');
                      }}
                      className="font-medium text-blue-700 hover:underline"
                    >
                      Forgot Password?
                    </button>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="mt-2 w-full inline-flex items-center justify-center gap-2 rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-medium text-white hover:bg-blue-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700 focus-visible:ring-offset-2 disabled:opacity-60 transition-colors"
                >
                  <span>
                    {submitting
                      ? isSetupMode
                        ? 'Creating workspace...'
                        : 'Signing in...'
                      : isSetupMode
                        ? 'Create Admin Account'
                        : portalRole === 'admin'
                          ? 'Login to Admin Portal'
                          : 'Login to Intern Portal'}
                  </span>
                  <ArrowRight className="h-4 w-4" />
                </button>
                <div className="mt-5 flex justify-center">
                  <button
                    type="button"
                    onClick={toggleTheme}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
                  >
                    {isDark ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
                    {isDark ? 'Switch to Light Theme' : 'Switch to Dark Theme'}
                  </button>
                </div>
              </form>
            </>
          )}
        </div>
      </div>

      {/* Right: Corporate Summary Panel */}
      <div className="hidden lg:flex lg:col-span-5 flex-col justify-between bg-slate-900 px-14 py-14 text-slate-100">
        <div>
          <p className="text-xs font-medium text-blue-300">Enterprise Internship Portal</p>
          <h2 className="mt-4 text-2xl font-semibold tracking-tight text-white text-balance leading-snug">
            Unified task management, account activation, and real-time notifications for engineering cohorts.
          </h2>
        </div>

        <div className="space-y-6 border-t border-slate-800 pt-8">
          <div className="flex items-start gap-3">
            <CheckCircle2 className="h-4 w-4 text-blue-400 mt-1 shrink-0" />
            <div>
              <p className="text-sm font-medium text-white">Dedicated Admin & Intern portals</p>
              <p className="mt-1 text-xs text-slate-400 leading-relaxed">
                Separate dashboards, navigation menus, and strict server-side role enforcement keep every workflow focused and secure.
              </p>
            </div>
          </div>
          <div className="flex items-start gap-3">
            <CheckCircle2 className="h-4 w-4 text-blue-400 mt-1 shrink-0" />
            <div>
              <p className="text-sm font-medium text-white">End-to-end 5-step task workflow</p>
              <p className="mt-1 text-xs text-slate-400 leading-relaxed">
                Track every assignment from Assigned and Viewed through In Progress, Awaiting Approval, and Completed with full task history.
              </p>
            </div>
          </div>
          <div className="flex items-start gap-3">
            <CheckCircle2 className="h-4 w-4 text-blue-400 mt-1 shrink-0" />
            <div>
              <p className="text-sm font-medium text-white">Account activation & email logs</p>
              <p className="mt-1 text-xs text-slate-400 leading-relaxed">
                Onboard interns with unique Intern IDs, welcome activation emails, password recovery, and live notification history.
              </p>
            </div>
          </div>
        </div>

        <p className="text-xs text-slate-500">
          Intern Notification System · Secure Role-Based Access
        </p>
      </div>
    </div>
  );
}
