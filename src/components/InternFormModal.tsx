import {useEffect, useState, type FormEvent} from 'react';
import {AlertCircle, CheckCircle2, Eye, EyeOff, UserPlus, X} from 'lucide-react';
import {apiRequest} from '../api';
import type {InternWithStats, User} from '../types';

interface CreateInternResponse {
  intern: User;
  dashboardUrl: string;
  emailDelivery: 'sent_smtp' | 'queued_preview' | 'failed' | null;
  emailError: string | null;
}

interface InternFormModalProps {
  open: boolean;
  intern: InternWithStats | null;
  onClose: () => void;
  onSaved: () => void;
}

function todayDateInput(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function toDateInput(iso: string | null | undefined): string {
  if (!iso) return todayDateInput();
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return todayDateInput();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function InternFormModal({open, intern, onClose, onSaved}: InternFormModalProps) {
  const isEditing = Boolean(intern);

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [collegeName, setCollegeName] = useState('');
  const [dateOfJoining, setDateOfJoining] = useState(todayDateInput());
  const [department, setDepartment] = useState('Software Engineering');
  const [title, setTitle] = useState('Software Engineering Intern');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [createdResult, setCreatedResult] = useState<CreateInternResponse | null>(null);

  useEffect(() => {
    if (!open) return;
    setError('');
    setCreatedResult(null);
    setPassword('');
    setConfirmPassword('');
    setShowPassword(false);
    if (intern) {
      setName(intern.name);
      setEmail(intern.email);
      setCollegeName(intern.collegeName || '');
      setDateOfJoining(toDateInput(intern.dateOfJoining));
      setDepartment(intern.department || 'Software Engineering');
      setTitle(intern.title || 'Intern');
    } else {
      setName('');
      setEmail('');
      setCollegeName('');
      setDateOfJoining(todayDateInput());
      setDepartment('Software Engineering');
      setTitle('Software Engineering Intern');
    }
  }, [open, intern]);

  if (!open) return null;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');

    if (!isEditing) {
      if (password.length < 8) {
        setError('Password must be at least 8 characters.');
        return;
      }
      if (password !== confirmPassword) {
        setError('Passwords do not match.');
        return;
      }
    } else if (password) {
      if (password.length < 8) {
        setError('New password must be at least 8 characters.');
        return;
      }
      if (password !== confirmPassword) {
        setError('New passwords do not match.');
        return;
      }
    }

    setSubmitting(true);
    try {
      if (isEditing && intern) {
        const payload: Record<string, string> = {
          name: name.trim(),
          email: email.trim(),
          collegeName: collegeName.trim(),
          dateOfJoining,
          department: department.trim() || 'Software Engineering',
          title: title.trim() || 'Intern',
        };
        if (password) payload.password = password;
        await apiRequest(`/api/interns/${encodeURIComponent(intern._id)}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
        onSaved();
        onClose();
      } else {
        const res = await apiRequest<CreateInternResponse>('/api/interns', {
          method: 'POST',
          body: JSON.stringify({
            name: name.trim(),
            email: email.trim(),
            password,
            collegeName: collegeName.trim(),
            dateOfJoining,
            department: department.trim() || 'Software Engineering',
            title: title.trim() || 'Intern',
          }),
        });
        setCreatedResult(res);
        setPassword('');
        setConfirmPassword('');
        onSaved();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save intern account');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 px-4 py-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="intern-modal-title"
    >
      <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white overflow-hidden max-h-[92vh] flex flex-col">
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-6 py-4 shrink-0">
          <div>
            <h2 id="intern-modal-title" className="text-base font-semibold text-slate-900">
              {createdResult
                ? 'Intern account created'
                : isEditing
                  ? 'Edit Intern Details'
                  : 'Create Intern'}
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              {createdResult
                ? 'The intern account is active immediately—no invitation link needed.'
                : isEditing
                  ? `Updating account ${intern?.internCode}.`
                  : 'Set the intern’s email and password so they can sign in right away.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {createdResult ? (
          <div className="p-6 space-y-5 overflow-y-auto">
            <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3.5 text-xs text-emerald-900 flex items-start gap-2.5">
              <CheckCircle2 className="h-4 w-4 mt-0.5 shrink-0 text-emerald-700" />
              <div className="space-y-1">
                <p className="font-semibold">
                  {createdResult.intern.name} ({createdResult.intern.internCode}) is active and ready.
                </p>
                <p>
                  Email: <strong className="font-mono">{createdResult.intern.email}</strong>
                </p>
                <p>
                  Share the password you created privately with the intern so they can sign in on the{' '}
                  <strong>Intern Login</strong> portal.
                </p>
              </div>
            </div>

            <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-700 space-y-1">
              <p className="font-semibold text-slate-900">Email notification status</p>
              <p>
                {createdResult.emailDelivery === 'sent_smtp'
                  ? `Welcome email with Intern Dashboard link delivered to ${createdResult.intern.email}.`
                  : createdResult.emailDelivery === 'failed'
                    ? `SMTP error: ${createdResult.emailError || 'Check Gmail App Password'}.`
                    : `Logged in Email Logs. Add SMTP_USER and SMTP_PASS (Gmail App Password) in Settings → Secrets so task & welcome emails arrive directly in Gmail.`}
              </p>
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg bg-blue-700 px-4 py-2 text-xs font-medium text-white hover:bg-blue-800"
              >
                Done
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="p-6 space-y-4 overflow-y-auto">
            {error && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700"
              >
                <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <div>
              <label htmlFor="cf-name" className="block text-xs font-medium text-slate-700 mb-1.5">
                Full Name
              </label>
              <input
                id="cf-name"
                type="text"
                required
                minLength={2}
                autoFocus
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Amos Carmel"
                className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20"
              />
            </div>

            <div>
              <label htmlFor="cf-email" className="block text-xs font-medium text-slate-700 mb-1.5">
                Email Address
              </label>
              <input
                id="cf-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="intern@gmail.com"
                className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20"
              />
            </div>

            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="cf-password"
                  className="block text-xs font-medium text-slate-700 mb-1.5"
                >
                  {isEditing ? 'New Password (optional)' : 'Password'}
                </label>
                <div className="relative">
                  <input
                    id="cf-password"
                    type={showPassword ? 'text' : 'password'}
                    required={!isEditing}
                    minLength={isEditing && !password ? undefined : 8}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={isEditing ? 'Leave blank to keep' : 'Min 8 characters'}
                    autoComplete="new-password"
                    className="w-full rounded-lg border border-slate-300 pl-3.5 pr-9 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label
                  htmlFor="cf-confirm-password"
                  className="block text-xs font-medium text-slate-700 mb-1.5"
                >
                  {isEditing ? 'Confirm New Password' : 'Confirm Password'}
                </label>
                <input
                  id="cf-confirm-password"
                  type={showPassword ? 'text' : 'password'}
                  required={!isEditing || Boolean(password)}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter password"
                  autoComplete="new-password"
                  className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20"
                />
              </div>
            </div>

            <div>
              <label htmlFor="cf-college" className="block text-xs font-medium text-slate-700 mb-1.5">
                College Name
              </label>
              <input
                id="cf-college"
                type="text"
                required
                minLength={2}
                value={collegeName}
                onChange={(e) => setCollegeName(e.target.value)}
                placeholder="e.g. Anna University / NIT Trichy"
                className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20"
              />
            </div>

            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="cf-joining" className="block text-xs font-medium text-slate-700 mb-1.5">
                  Date of Joining
                </label>
                <input
                  id="cf-joining"
                  type="date"
                  required
                  value={dateOfJoining}
                  onChange={(e) => setDateOfJoining(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20"
                />
              </div>

              <div>
                <label htmlFor="cf-dept" className="block text-xs font-medium text-slate-700 mb-1.5">
                  Department
                </label>
                <input
                  id="cf-dept"
                  type="text"
                  value={department}
                  onChange={(e) => setDepartment(e.target.value)}
                  placeholder="Software Engineering"
                  className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20"
                />
              </div>
            </div>

            <div>
              <label htmlFor="cf-title" className="block text-xs font-medium text-slate-700 mb-1.5">
                Role Title
              </label>
              <input
                id="cf-title"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Software Engineering Intern"
                className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-4 py-2 text-xs font-medium text-white hover:bg-blue-800 disabled:opacity-60"
              >
                <UserPlus className="h-3.5 w-3.5" />
                {submitting
                  ? isEditing
                    ? 'Saving...'
                    : 'Creating Account...'
                  : isEditing
                    ? 'Save Changes'
                    : 'Create Account'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
