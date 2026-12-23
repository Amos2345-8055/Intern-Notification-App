import {useCallback, useEffect, useState} from 'react';
import {Eye, Mail, Search, X} from 'lucide-react';
import {apiRequest} from '../api';
import type {EmailLogItem, EmailLogKind} from '../types';
import {formatDateTime} from './StatusLabel';

const KIND_LABEL: Record<EmailLogKind, string> = {
  account_activation: 'Account Activation',
  password_reset: 'Password Reset',
  task_assigned: 'Task Assigned',
  deadline_reminder: 'Deadline Reminder',
  progress_update: 'Progress Update',
  submission: 'Task Submission',
  feedback: 'Admin Feedback',
  invitation: 'Invitation',
};

const PROVIDER_LABEL: Record<string, string> = {
  gmail_api: 'Gmail API (HTTPS)',
  webhook: 'Gmail HTTPS Relay',
  resend: 'Resend API (HTTPS)',
  smtp: 'Gmail SMTP',
};

export function EmailLogsView() {
  const [logs, setLogs] = useState<EmailLogItem[]>([]);
  const [smtpConfigured, setSmtpConfigured] = useState(false);
  const [emailProvider, setEmailProvider] = useState<string>('none');
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');
  const [kindFilter, setKindFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [testStatus, setTestStatus] = useState('');
  const [sendingTest, setSendingTest] = useState(false);
  const [previewLog, setPreviewLog] = useState<EmailLogItem | null>(null);

  const loadLogs = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (query.trim()) params.set('q', query.trim());
      if (kindFilter !== 'all') params.set('kind', kindFilter);
      if (statusFilter !== 'all') params.set('status', statusFilter);
      const res = await apiRequest<{
        logs: EmailLogItem[];
        smtpConfigured: boolean;
        emailProvider?: string;
      }>(`/api/notifications/emails?${params.toString()}`);
      setLogs(res.logs);
      setSmtpConfigured(res.smtpConfigured);
      setEmailProvider(res.emailProvider || 'none');
    } catch {
      // Keep current state
    } finally {
      setLoading(false);
    }
  }, [query, kindFilter, statusFilter]);

  useEffect(() => {
    void loadLogs();
  }, [loadLogs]);

  async function sendTestEmail() {
    setSendingTest(true);
    setTestStatus('');
    try {
      const res = await apiRequest<{
        toEmail: string;
        deliveryStatus: 'sent_smtp' | 'queued_preview' | 'failed';
        errorMessage: string | null;
      }>('/api/notifications/test-email', {
        method: 'POST',
        body: JSON.stringify({}),
      });
      if (res.deliveryStatus === 'sent_smtp') {
        setTestStatus(`Test email delivered to ${res.toEmail}.`);
      } else if (res.deliveryStatus === 'failed') {
        setTestStatus(`Email error: ${res.errorMessage || 'Check your email configuration'}`);
      } else {
        setTestStatus(
          `Test email logged for ${res.toEmail}. Connect Gmail HTTPS Relay, Gmail API, or SMTP in your host environment settings for live delivery.`,
        );
      }
      await loadLogs();
    } catch (err) {
      setTestStatus(err instanceof Error ? err.message : 'Unable to send test email');
    } finally {
      setSendingTest(false);
    }
  }

  const activeProviderLabel = PROVIDER_LABEL[emailProvider] || 'Configured Mail Service';

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Email Logs</h1>
          <p className="mt-1 text-sm text-slate-600">
            Track activation emails, task notifications, deadline reminders, and password recovery dispatches.
          </p>
        </div>
        <button
          type="button"
          disabled={sendingTest}
          onClick={() => void sendTestEmail()}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-60 whitespace-nowrap shrink-0"
        >
          <Mail className="h-3.5 w-3.5" />
          {sendingTest ? 'Sending...' : 'Send Test Email'}
        </button>
      </div>

      <div
        className={`rounded-xl border px-4 py-3 text-xs leading-relaxed ${
          smtpConfigured
            ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
            : 'border-amber-200 bg-amber-50 text-amber-900'
        }`}
      >
        {smtpConfigured ? (
          <p>
            Live email delivery is active via <strong>{activeProviderLabel}</strong>. Every email below was dispatched to the recipient&apos;s inbox.
          </p>
        ) : (
          <p>
            <strong>Preview mode:</strong> Emails are recorded here with full links and content. For live Gmail delivery on free hosts (like Render Free), configure <code className="font-mono bg-white/70 px-1 rounded">EMAIL_WEBHOOK_URL</code> + <code className="font-mono bg-white/70 px-1 rounded">EMAIL_WEBHOOK_SECRET</code> (or Gmail API OAuth / Resend API). On AI Studio or paid hosts, <code className="font-mono bg-white/70 px-1 rounded">SMTP_USER</code> + <code className="font-mono bg-white/70 px-1 rounded">SMTP_PASS</code> also works.
          </p>
        )}
      </div>

      {testStatus && <p className="text-xs font-medium text-slate-700">{testStatus}</p>}

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative w-full sm:max-w-xs">
          <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search recipient or subject..."
            className="w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20"
          />
        </div>

        <select
          value={kindFilter}
          onChange={(e) => setKindFilter(e.target.value)}
          aria-label="Filter by email type"
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-800 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20"
        >
          <option value="all">All types</option>
          {Object.entries(KIND_LABEL).map(([val, label]) => (
            <option key={val} value={val}>
              {label}
            </option>
          ))}
        </select>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          aria-label="Filter by sending status"
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-800 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20"
        >
          <option value="all">All statuses</option>
          <option value="sent_smtp">Sent</option>
          <option value="queued_preview">Logged (SMTP unset)</option>
          <option value="failed">Failed</option>
        </select>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {loading ? (
          <div className="p-6 space-y-3">
            {Array.from({length: 4}).map((_, idx) => (
              <div key={idx} className="h-12 rounded-lg bg-slate-100 animate-pulse" />
            ))}
          </div>
        ) : logs.length === 0 ? (
          <div className="px-6 py-16 text-center">
            <Mail className="h-8 w-8 text-slate-300 mx-auto mb-3" />
            <p className="text-sm font-medium text-slate-800">No email logs found</p>
            <p className="mt-1 text-xs text-slate-500">
              Email dispatches appear automatically when accounts are created, tasks assigned, or passwords reset.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                  <th className="py-3 px-6">Recipient Email</th>
                  <th className="py-3 px-4">Email Subject</th>
                  <th className="py-3 px-4">Email Type</th>
                  <th className="py-3 px-4">Sent Date</th>
                  <th className="py-3 px-4">Sending Status</th>
                  <th className="py-3 px-4">Error Details</th>
                  <th className="py-3 px-6 text-right">View</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {logs.map((log) => (
                  <tr key={log._id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-6 text-xs">
                      <p className="font-medium text-slate-900">{log.toName}</p>
                      <p className="font-mono text-slate-500">{log.toEmail}</p>
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-800 max-w-xs truncate">
                      {log.subject}
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600 whitespace-nowrap">
                      {KIND_LABEL[log.kind] || log.kind}
                    </td>
                    <td className="py-3 px-4 font-mono text-xs text-slate-500 tabular-nums whitespace-nowrap">
                      {formatDateTime(log.createdAt)}
                    </td>
                    <td className="py-3 px-4 text-xs font-medium whitespace-nowrap">
                      <span
                        className={
                          log.deliveryStatus === 'sent_smtp'
                            ? 'text-emerald-700'
                            : log.deliveryStatus === 'failed'
                              ? 'text-red-600'
                              : 'text-amber-700'
                        }
                      >
                        {log.deliveryStatus === 'sent_smtp'
                          ? 'Sent'
                          : log.deliveryStatus === 'failed'
                            ? 'Failed'
                            : 'Logged (Preview)'}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-xs text-red-600 max-w-[200px] truncate">
                      {log.errorMessage || <span className="text-slate-400">—</span>}
                    </td>
                    <td className="py-3 px-6 text-right">
                      <button
                        type="button"
                        onClick={() => setPreviewLog(log)}
                        className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:underline whitespace-nowrap"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        Preview
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Email Body Preview Modal */}
      {previewLog && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 px-4 py-6"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-xl rounded-xl border border-slate-200 bg-white overflow-hidden">
            <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-6 py-4">
              <div className="min-w-0">
                <h2 className="text-sm font-semibold text-slate-900 truncate">
                  {previewLog.subject}
                </h2>
                <p className="mt-0.5 text-xs text-slate-500 font-mono">
                  To: {previewLog.toEmail} · {formatDateTime(previewLog.createdAt)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewLog(null)}
                aria-label="Close preview"
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="p-6 space-y-4">
              <pre className="whitespace-pre-wrap break-words rounded-lg border border-slate-200 bg-slate-50 p-4 font-mono text-xs text-slate-800 leading-relaxed max-h-[60vh] overflow-y-auto">
                {previewLog.body}
              </pre>
              {previewLog.errorMessage && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700">
                  <strong>SMTP Error:</strong> {previewLog.errorMessage}
                </div>
              )}
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => setPreviewLog(null)}
                  className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
