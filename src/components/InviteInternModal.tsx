import {useState, type FormEvent} from 'react';
import {AlertCircle, Check, CheckCircle2, Copy, Mail, X} from 'lucide-react';
import {apiRequest} from '../api';
import type {InvitationDispatchResponse} from '../types';

interface InviteInternModalProps {
  open: boolean;
  onClose: () => void;
  onSent: () => void;
}

export function InviteInternModal({open, onClose, onSent}: InviteInternModalProps) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [department, setDepartment] = useState('Software Engineering');
  const [title, setTitle] = useState('Intern');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<InvitationDispatchResponse | null>(null);
  const [copied, setCopied] = useState(false);

  if (!open) return null;

  function resetAndClose() {
    setName('');
    setEmail('');
    setDepartment('Software Engineering');
    setTitle('Intern');
    setError('');
    setResult(null);
    setCopied(false);
    onClose();
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const res = await apiRequest<InvitationDispatchResponse>('/api/invitations', {
        method: 'POST',
        body: JSON.stringify({
          name: name.trim(),
          email: email.trim(),
          department: department.trim() || 'Software Engineering',
          title: title.trim() || 'Intern',
        }),
      });
      setResult(res);
      onSent();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send invitation');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCopy() {
    if (!result?.inviteUrl) return;
    try {
      await navigator.clipboard.writeText(result.inviteUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback: input remains selectable
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 px-4 py-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="invite-intern-title"
    >
      <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-6 py-4">
          <div>
            <h2 id="invite-intern-title" className="text-base font-semibold text-slate-900">
              {result ? 'Invitation created' : 'Invite intern by email'}
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              {result
                ? 'Share the link below or let the intern open it from their email inbox.'
                : 'Send a secure link so the intern confirms their email ID and creates a password.'}
            </p>
          </div>
          <button
            type="button"
            onClick={resetAndClose}
            aria-label="Close modal"
            className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {result ? (
          <div className="p-6 space-y-5">
            <div
              className={`flex items-start gap-2.5 rounded-lg border px-3.5 py-3 text-xs leading-relaxed ${
                result.emailDelivery === 'sent_smtp'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                  : result.emailDelivery === 'failed'
                    ? 'border-red-200 bg-red-50 text-red-800'
                    : 'border-amber-200 bg-amber-50 text-amber-900'
              }`}
            >
              {result.emailDelivery === 'sent_smtp' ? (
                <CheckCircle2 className="h-4 w-4 mt-0.5 shrink-0 text-emerald-700" />
              ) : (
                <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" />
              )}
              <div className="space-y-1">
                {result.emailDelivery === 'sent_smtp' ? (
                  <p>
                    Invitation email delivered to <strong>{result.invitation.email}</strong>.
                  </p>
                ) : result.emailDelivery === 'failed' ? (
                  <p>
                    Invitation link was created, but SMTP delivery failed:{' '}
                    {result.emailError || 'Check your Gmail App Password.'} Copy the link below to share manually.
                  </p>
                ) : (
                  <p>
                    Recorded in Email Dispatch Log for <strong>{result.invitation.email}</strong>. Add{' '}
                    <code className="font-mono bg-white/70 px-1 rounded">SMTP_USER</code> and{' '}
                    <code className="font-mono bg-white/70 px-1 rounded">SMTP_PASS</code> in Settings → Secrets for automatic Gmail delivery, or copy the link below now.
                  </p>
                )}
              </div>
            </div>

            <div>
              <label
                htmlFor="generated-invite-url"
                className="block text-xs font-medium text-slate-700 mb-1.5"
              >
                One-time invitation link (valid for 7 days)
              </label>
              <div className="flex items-center gap-2">
                <input
                  id="generated-invite-url"
                  type="text"
                  readOnly
                  value={result.inviteUrl}
                  onFocus={(e) => e.currentTarget.select()}
                  className="flex-1 min-w-0 rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 font-mono text-xs text-slate-800 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                />
                <button
                  type="button"
                  onClick={() => void handleCopy()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap shrink-0"
                >
                  {copied ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-700" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      Copy link
                    </>
                  )}
                </button>
              </div>
              <p className="mt-1.5 text-[11px] text-slate-500">
                For security, this link is only shown once. Use Resend in the Invitations table anytime to issue a fresh link.
              </p>
            </div>

            <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-600 space-y-1">
              <p>
                <span className="font-medium text-slate-800">Email ID:</span>{' '}
                <span className="font-mono">{result.invitation.email}</span>
              </p>
              <p>
                <span className="font-medium text-slate-800">Role:</span>{' '}
                {result.invitation.title} · {result.invitation.department}
              </p>
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  setResult(null);
                  setName('');
                  setEmail('');
                  setCopied(false);
                }}
                className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50"
              >
                Invite another
              </button>
              <button
                type="button"
                onClick={resetAndClose}
                className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800"
              >
                Done
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="p-6 space-y-4">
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
              <label
                htmlFor="invite-email"
                className="block text-xs font-medium text-slate-700 mb-1.5"
              >
                Intern email ID
              </label>
              <input
                id="invite-email"
                type="email"
                required
                autoFocus
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="intern@example.com"
                className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              />
            </div>

            <div>
              <label
                htmlFor="invite-name"
                className="block text-xs font-medium text-slate-700 mb-1.5"
              >
                Full name <span className="font-normal text-slate-400">(optional)</span>
              </label>
              <input
                id="invite-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Pre-fill name for the intern"
                className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              />
            </div>

            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="invite-dept"
                  className="block text-xs font-medium text-slate-700 mb-1.5"
                >
                  Department
                </label>
                <input
                  id="invite-dept"
                  type="text"
                  value={department}
                  onChange={(e) => setDepartment(e.target.value)}
                  placeholder="Software Engineering"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                />
              </div>

              <div>
                <label
                  htmlFor="invite-role"
                  className="block text-xs font-medium text-slate-700 mb-1.5"
                >
                  Role title
                </label>
                <input
                  id="invite-role"
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Intern"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={resetAndClose}
                className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-60"
              >
                <Mail className="h-3.5 w-3.5" />
                {submitting ? 'Sending...' : 'Send invitation'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
