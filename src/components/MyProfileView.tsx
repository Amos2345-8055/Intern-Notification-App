import {useState, type FormEvent} from 'react';
import {AlertCircle, CheckCircle2, Eye, EyeOff} from 'lucide-react';
import {apiRequest} from '../api';
import {useAuth} from '../context/AuthContext';
import type {User} from '../types';
import {Avatar} from './Avatar';
import {formatShortDate} from './StatusLabel';

export function MyProfileView() {
  const {user, updateCurrentUser} = useAuth();

  const [name, setName] = useState(user?.name || '');
  const [collegeName, setCollegeName] = useState(user?.collegeName || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const [saving, setSaving] = useState(false);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [pwMsg, setPwMsg] = useState('');
  const [pwErr, setPwErr] = useState('');
  const [savingPw, setSavingPw] = useState(false);

  async function saveProfile(e: FormEvent) {
    e.preventDefault();
    setMsg('');
    setErr('');
    setSaving(true);
    try {
      const res = await apiRequest<{user: User}>('/api/auth/profile', {
        method: 'PATCH',
        body: JSON.stringify({
          name: name.trim(),
          collegeName: collegeName.trim(),
          phone: phone.trim(),
        }),
      });
      updateCurrentUser(res.user);
      setMsg('Personal information updated.');
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Unable to save profile');
    } finally {
      setSaving(false);
    }
  }

  async function changePassword(e: FormEvent) {
    e.preventDefault();
    setPwMsg('');
    setPwErr('');
    if (newPassword.length < 8) {
      setPwErr('New password must be at least 8 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPwErr('Passwords do not match.');
      return;
    }
    setSavingPw(true);
    try {
      await apiRequest('/api/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({currentPassword, newPassword}),
      });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setPwMsg('Password changed successfully.');
    } catch (error) {
      setPwErr(error instanceof Error ? error.message : 'Unable to change password');
    } finally {
      setSavingPw(false);
    }
  }

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">My Profile</h1>
        <p className="mt-1 text-sm text-slate-600">
          View your internship account details and update permitted personal information.
        </p>
      </div>

      {/* Header Identity Summary */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-wrap items-center gap-5">
        <Avatar name={user?.name || 'Intern'} size="lg" />
        <div className="space-y-1 min-w-0">
          <h2 className="text-lg font-semibold text-slate-900">{user?.name}</h2>
          <p className="text-xs text-slate-600">
            Intern ID: <span className="font-mono font-semibold text-blue-700">{user?.internCode}</span> · {user?.title || 'Intern'} · {user?.department}
          </p>
          <p className="text-xs text-slate-500">
            Account Status:{' '}
            <span className={user?.isActive ? 'text-emerald-700 font-semibold' : 'text-slate-500 font-semibold'}>
              {user?.isActive ? 'Active' : 'Inactive'}
            </span>{' '}
            · Joined {formatShortDate(user?.dateOfJoining)}
          </p>
        </div>
      </div>

      {/* Editable Personal Info */}
      <form
        onSubmit={saveProfile}
        className="bg-white border border-slate-200 rounded-xl p-6 space-y-4"
      >
        <div>
          <h3 className="text-base font-semibold text-slate-900">Personal Information</h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Your Intern ID, email address, joining date, and account role are managed by your administrator.
          </p>
        </div>

        {err && (
          <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700">
            <AlertCircle className="h-4 w-4 shrink-0" />
            {err}
          </div>
        )}
        {msg && (
          <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-800">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            {msg}
          </div>
        )}

        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="p-name" className="block text-xs font-medium text-slate-700 mb-1.5">
              Full Name
            </label>
            <input
              id="p-name"
              type="text"
              required
              minLength={2}
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20"
            />
          </div>

          <div>
            <label htmlFor="p-code" className="block text-xs font-medium text-slate-700 mb-1.5">
              Intern ID (locked)
            </label>
            <input
              id="p-code"
              type="text"
              readOnly
              value={user?.internCode || ''}
              className="w-full rounded-lg border border-slate-200 bg-slate-100 px-3.5 py-2 text-sm font-mono text-slate-600 cursor-not-allowed"
            />
          </div>

          <div>
            <label htmlFor="p-email" className="block text-xs font-medium text-slate-700 mb-1.5">
              Email Address (locked)
            </label>
            <input
              id="p-email"
              type="email"
              readOnly
              value={user?.email || ''}
              className="w-full rounded-lg border border-slate-200 bg-slate-100 px-3.5 py-2 text-sm font-mono text-slate-600 cursor-not-allowed"
            />
          </div>

          <div>
            <label htmlFor="p-college" className="block text-xs font-medium text-slate-700 mb-1.5">
              College Name
            </label>
            <input
              id="p-college"
              type="text"
              value={collegeName}
              onChange={(e) => setCollegeName(e.target.value)}
              placeholder="Enter your college or university"
              className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20"
            />
          </div>

          <div>
            <label htmlFor="p-phone" className="block text-xs font-medium text-slate-700 mb-1.5">
              Phone Number
            </label>
            <input
              id="p-phone"
              type="text"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="Optional contact number"
              className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20"
            />
          </div>

          <div>
            <label htmlFor="p-join" className="block text-xs font-medium text-slate-700 mb-1.5">
              Date of Joining (locked)
            </label>
            <input
              id="p-join"
              type="text"
              readOnly
              value={formatShortDate(user?.dateOfJoining)}
              className="w-full rounded-lg border border-slate-200 bg-slate-100 px-3.5 py-2 text-sm text-slate-600 cursor-not-allowed"
            />
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="rounded-lg bg-blue-700 px-4 py-2 text-xs font-medium text-white hover:bg-blue-800 disabled:opacity-60"
          >
            {saving ? 'Saving...' : 'Save Changes'}
          </button>
        </div>
      </form>

      {/* Change Password */}
      <form
        onSubmit={changePassword}
        className="bg-white border border-slate-200 rounded-xl p-6 space-y-4"
      >
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-base font-semibold text-slate-900">Change Password</h3>
            <p className="text-xs text-slate-500 mt-0.5">Update your Intern Portal sign-in password.</p>
          </div>
          <button
            type="button"
            onClick={() => setShowPw((p) => !p)}
            className="inline-flex items-center gap-1 text-xs text-slate-600 hover:text-slate-900"
          >
            {showPw ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
            {showPw ? 'Hide' : 'Show'}
          </button>
        </div>

        {pwErr && (
          <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700">
            <AlertCircle className="h-4 w-4 shrink-0" />
            {pwErr}
          </div>
        )}
        {pwMsg && (
          <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-800">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            {pwMsg}
          </div>
        )}

        <div className="grid sm:grid-cols-3 gap-4">
          <div>
            <label htmlFor="ip-curr" className="block text-xs font-medium text-slate-700 mb-1.5">
              Current Password
            </label>
            <input
              id="ip-curr"
              type={showPw ? 'text' : 'password'}
              required
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20"
            />
          </div>
          <div>
            <label htmlFor="ip-new" className="block text-xs font-medium text-slate-700 mb-1.5">
              New Password
            </label>
            <input
              id="ip-new"
              type={showPw ? 'text' : 'password'}
              required
              minLength={8}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20"
            />
          </div>
          <div>
            <label htmlFor="ip-conf" className="block text-xs font-medium text-slate-700 mb-1.5">
              Confirm Password
            </label>
            <input
              id="ip-conf"
              type={showPw ? 'text' : 'password'}
              required
              minLength={8}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20"
            />
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={savingPw}
            className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-60"
          >
            {savingPw ? 'Updating...' : 'Update Password'}
          </button>
        </div>
      </form>
    </div>
  );
}
