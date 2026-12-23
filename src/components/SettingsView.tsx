import {useState, type FormEvent} from 'react';
import {AlertCircle, CheckCircle2, Eye, EyeOff, LogOut} from 'lucide-react';
import {apiRequest} from '../api';
import {useAuth} from '../context/AuthContext';
import type {User} from '../types';
import {formatDateTime} from './StatusLabel';

export function SettingsView() {
  const {user, updateCurrentUser, logout} = useAuth();

  const [name, setName] = useState(user?.name || '');
  const [department, setDepartment] = useState(user?.department || '');
  const [title, setTitle] = useState(user?.title || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [profileMsg, setProfileMsg] = useState('');
  const [profileErr, setProfileErr] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [pwMsg, setPwMsg] = useState('');
  const [pwErr, setPwErr] = useState('');
  const [savingPw, setSavingPw] = useState(false);

  const [prefs, setPrefs] = useState({
    emailOnTaskAssigned: user?.notificationPrefs?.emailOnTaskAssigned !== false,
    emailOnUpdates: user?.notificationPrefs?.emailOnUpdates !== false,
    emailOnDeadlines: user?.notificationPrefs?.emailOnDeadlines !== false,
    inAppEnabled: user?.notificationPrefs?.inAppEnabled !== false,
  });
  const [prefMsg, setPrefMsg] = useState('');
  const [savingPrefs, setSavingPrefs] = useState(false);

  async function saveProfile(e: FormEvent) {
    e.preventDefault();
    setProfileMsg('');
    setProfileErr('');
    setSavingProfile(true);
    try {
      const res = await apiRequest<{user: User}>('/api/auth/profile', {
        method: 'PATCH',
        body: JSON.stringify({name: name.trim(), department: department.trim(), title: title.trim(), phone: phone.trim()}),
      });
      updateCurrentUser(res.user);
      setProfileMsg('Profile updated successfully.');
    } catch (err) {
      setProfileErr(err instanceof Error ? err.message : 'Unable to save profile');
    } finally {
      setSavingProfile(false);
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
      setPwErr('New passwords do not match.');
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
    } catch (err) {
      setPwErr(err instanceof Error ? err.message : 'Unable to change password');
    } finally {
      setSavingPw(false);
    }
  }

  async function savePreferences() {
    setPrefMsg('');
    setSavingPrefs(true);
    try {
      const res = await apiRequest<{user: User}>('/api/auth/preferences', {
        method: 'PATCH',
        body: JSON.stringify(prefs),
      });
      updateCurrentUser(res.user);
      setPrefMsg('Notification preferences saved.');
    } catch {
      setPrefMsg('Unable to save preferences.');
    } finally {
      setSavingPrefs(false);
    }
  }

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Settings</h1>
        <p className="mt-1 text-sm text-slate-600">
          Manage your administrator profile, security credentials, and notification preferences.
        </p>
      </div>

      {/* Admin Profile */}
      <form
        onSubmit={saveProfile}
        className="bg-white border border-slate-200 rounded-xl p-6 space-y-4"
      >
        <div>
          <h2 className="text-base font-semibold text-slate-900">Admin Profile</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Account ID: <span className="font-mono text-slate-700">{user?.internCode}</span> · Role: Administrator · Created {formatDateTime(user?.createdAt)}
          </p>
        </div>

        {profileErr && (
          <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700">
            <AlertCircle className="h-4 w-4 shrink-0" />
            {profileErr}
          </div>
        )}
        {profileMsg && (
          <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-800">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            {profileMsg}
          </div>
        )}

        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="s-name" className="block text-xs font-medium text-slate-700 mb-1.5">
              Full Name
            </label>
            <input
              id="s-name"
              type="text"
              required
              minLength={2}
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20"
            />
          </div>
          <div>
            <label htmlFor="s-email" className="block text-xs font-medium text-slate-700 mb-1.5">
              Email Address (read-only)
            </label>
            <input
              id="s-email"
              type="email"
              readOnly
              value={user?.email || ''}
              className="w-full rounded-lg border border-slate-200 bg-slate-100 px-3.5 py-2 text-sm font-mono text-slate-600 cursor-not-allowed"
            />
          </div>
          <div>
            <label htmlFor="s-dept" className="block text-xs font-medium text-slate-700 mb-1.5">
              Department
            </label>
            <input
              id="s-dept"
              type="text"
              value={department}
              onChange={(e) => setDepartment(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20"
            />
          </div>
          <div>
            <label htmlFor="s-title" className="block text-xs font-medium text-slate-700 mb-1.5">
              Role Title
            </label>
            <input
              id="s-title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20"
            />
          </div>
          <div>
            <label htmlFor="s-phone" className="block text-xs font-medium text-slate-700 mb-1.5">
              Phone Number
            </label>
            <input
              id="s-phone"
              type="text"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+1 (555) 010-0000"
              className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20"
            />
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={savingProfile}
            className="rounded-lg bg-blue-700 px-4 py-2 text-xs font-medium text-white hover:bg-blue-800 disabled:opacity-60"
          >
            {savingProfile ? 'Saving...' : 'Save Profile'}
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
            <h2 className="text-base font-semibold text-slate-900">Change Password</h2>
            <p className="text-xs text-slate-500 mt-0.5">Use a strong password of at least 8 characters.</p>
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
            <label htmlFor="pw-curr" className="block text-xs font-medium text-slate-700 mb-1.5">
              Current Password
            </label>
            <input
              id="pw-curr"
              type={showPw ? 'text' : 'password'}
              required
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20"
            />
          </div>
          <div>
            <label htmlFor="pw-new" className="block text-xs font-medium text-slate-700 mb-1.5">
              New Password
            </label>
            <input
              id="pw-new"
              type={showPw ? 'text' : 'password'}
              required
              minLength={8}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20"
            />
          </div>
          <div>
            <label htmlFor="pw-conf" className="block text-xs font-medium text-slate-700 mb-1.5">
              Confirm Password
            </label>
            <input
              id="pw-conf"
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

      {/* Notification Preferences */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900">Notification Preferences</h2>
          <p className="text-xs text-slate-500 mt-0.5">Choose which alerts you receive across email and in-app channels.</p>
        </div>

        <div className="space-y-3">
          {(
            [
              ['inAppEnabled', 'In-app real-time notification alerts'],
              ['emailOnUpdates', 'Email notifications when interns submit progress or completed tasks'],
              ['emailOnTaskAssigned', 'Email copies for task assignment notifications'],
              ['emailOnDeadlines', 'Automated 24-hour approaching deadline reminder alerts'],
            ] as const
          ).map(([key, label]) => (
            <label key={key} className="flex items-center gap-3 cursor-pointer select-none text-sm text-slate-700">
              <input
                type="checkbox"
                checked={prefs[key]}
                onChange={(e) => setPrefs((prev) => ({...prev, [key]: e.target.checked}))}
                className="h-4 w-4 rounded border-slate-300 text-blue-700 focus:ring-blue-700"
              />
              {label}
            </label>
          ))}
        </div>

        <div className="flex items-center justify-between pt-2">
          <span className="text-xs text-emerald-700 font-medium">{prefMsg}</span>
          <button
            type="button"
            disabled={savingPrefs}
            onClick={() => void savePreferences()}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-60"
          >
            {savingPrefs ? 'Saving...' : 'Save Preferences'}
          </button>
        </div>
      </div>

      {/* Account Session */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900">Account Session</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Signed in as <span className="font-mono text-slate-700">{user?.email}</span>.
          </p>
        </div>
        <button
          type="button"
          onClick={logout}
          className="inline-flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-2 text-xs font-medium text-red-700 hover:bg-red-100"
        >
          <LogOut className="h-3.5 w-3.5" />
          Logout
        </button>
      </div>
    </div>
  );
}
