import {useState} from 'react';
import {Search, Trash2, UserPlus, X} from 'lucide-react';
import {apiRequest} from '../api';
import type {InternWithStats} from '../types';
import {Avatar} from './Avatar';
import {formatShortDate} from './StatusLabel';

interface InternsViewProps {
  interns: InternWithStats[];
  loading: boolean;
  onAdd: () => void;
  onEdit: (intern: InternWithStats) => void;
  onViewDetails: (intern: InternWithStats) => void;
  onAssignTask: (internId: string) => void;
  onViewHistory: (internId: string) => void;
  onRefresh: () => void;
}

export function InternsView({
  interns,
  loading,
  onAdd,
  onEdit,
  onViewDetails,
  onAssignTask,
  onViewHistory,
  onRefresh,
}: InternsViewProps) {
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [confirmDelete, setConfirmDelete] = useState<InternWithStats | null>(null);

  const filtered = interns.filter((i) => {
    if (statusFilter === 'active' && !i.isActive) return false;
    if (statusFilter === 'inactive' && i.isActive) return false;
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return (
      i.name.toLowerCase().includes(q) ||
      i.email.toLowerCase().includes(q) ||
      (i.internCode || '').toLowerCase().includes(q) ||
      (i.collegeName || '').toLowerCase().includes(q)
    );
  });

  async function toggleActive(intern: InternWithStats) {
    setError('');
    setMessage('');
    setBusyId(intern._id);
    try {
      await apiRequest(`/api/interns/${encodeURIComponent(intern._id)}`, {
        method: 'PATCH',
        body: JSON.stringify({isActive: !intern.isActive}),
      });
      setMessage(
        intern.isActive
          ? `${intern.name} deactivated. Task history is preserved.`
          : `${intern.name} reactivated.`,
      );
      onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update account status');
    } finally {
      setBusyId(null);
    }
  }

  async function handlePermanentDelete(intern: InternWithStats) {
    setError('');
    setMessage('');
    setBusyId(intern._id);
    try {
      await apiRequest(`/api/interns/${encodeURIComponent(intern._id)}?permanent=true`, {
        method: 'DELETE',
      });
      setConfirmDelete(null);
      setMessage(`Intern account "${intern.name}" (${intern.email}) was permanently deleted.`);
      onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete intern account');
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Intern Management
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Create intern accounts with an email and password, assign tasks, and track progress.
          </p>
        </div>
        <button
          type="button"
          onClick={onAdd}
          className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-800 whitespace-nowrap shrink-0"
        >
          <UserPlus className="h-3.5 w-3.5" />
          Create Intern
        </button>
      </div>

      {/* Search & Status Filter */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 flex-1 min-w-0">
          <div className="relative w-full sm:max-w-sm">
            <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search by Intern ID, name, email, or college..."
              className="w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20"
            />
          </div>
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {(['all', 'active', 'inactive'] as const).map((status) => (
              <button
                key={status}
                type="button"
                onClick={() => setStatusFilter(status)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium capitalize transition-colors whitespace-nowrap shrink-0 ${
                  statusFilter === status
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {status === 'all' ? 'All' : status}
              </button>
            ))}
          </div>
        </div>
        <span className="text-xs text-slate-500 font-mono tabular-nums whitespace-nowrap shrink-0">
          {interns.filter((i) => i.isActive).length} active · {interns.length} total
        </span>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700">
          {error}
        </div>
      )}

      {message && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-800">
          {message}
        </div>
      )}

      {/* Interns Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {loading ? (
          <div className="p-6 space-y-3">
            {Array.from({length: 3}).map((_, idx) => (
              <div key={idx} className="h-14 rounded-lg bg-slate-100 animate-pulse" />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="px-6 py-16 text-center space-y-3">
            <p className="text-sm font-medium text-slate-800">No intern accounts yet</p>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              {query || statusFilter !== 'all'
                ? 'Try clearing your search or status filter.'
                : 'Click Create Intern to add an intern account with their email and password.'}
            </p>
            {!query && statusFilter === 'all' && (
              <button
                type="button"
                onClick={onAdd}
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-4 py-2 text-xs font-medium text-white hover:bg-blue-800"
              >
                <UserPlus className="h-3.5 w-3.5" />
                Create Intern
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                  <th className="py-3 px-6">Intern ID</th>
                  <th className="py-3 px-4">Full Name</th>
                  <th className="py-3 px-4">Email</th>
                  <th className="py-3 px-4">College Name</th>
                  <th className="py-3 px-4">Date of Joining</th>
                  <th className="py-3 px-4">Account Status</th>
                  <th className="py-3 px-6 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((intern) => (
                  <tr key={intern._id} className="hover:bg-slate-50/70">
                    <td className="py-3.5 px-6 font-mono text-xs font-semibold text-blue-700 whitespace-nowrap">
                      {intern.internCode || '—'}
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-2.5">
                        <Avatar name={intern.name} size="sm" />
                        <div className="min-w-0">
                          <button
                            type="button"
                            onClick={() => onViewDetails(intern)}
                            className="font-medium text-slate-900 hover:text-blue-700 hover:underline truncate block text-left"
                          >
                            {intern.name}
                          </button>
                          <p className="text-[11px] text-slate-500">
                            {intern.stats.totalTasks} tasks · {intern.stats.avgProgress}% avg
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="py-3.5 px-4 font-mono text-xs text-slate-600 whitespace-nowrap">
                      {intern.email}
                    </td>
                    <td className="py-3.5 px-4 text-xs text-slate-700">
                      {intern.collegeName || <span className="text-slate-400">Not set</span>}
                    </td>
                    <td className="py-3.5 px-4 font-mono text-xs text-slate-500 tabular-nums whitespace-nowrap">
                      {formatShortDate(intern.dateOfJoining)}
                    </td>
                    <td className="py-3.5 px-4 text-xs whitespace-nowrap">
                      <span
                        className={
                          intern.isActive
                            ? 'font-semibold text-emerald-700'
                            : 'font-semibold text-slate-500'
                        }
                      >
                        {intern.isActive ? 'Active' : 'Inactive'}
                      </span>
                    </td>
                    <td className="py-3.5 px-6 text-right whitespace-nowrap">
                      <div className="inline-flex flex-wrap justify-end items-center gap-3 text-xs font-medium">
                        <button
                          type="button"
                          onClick={() => onViewDetails(intern)}
                          className="text-blue-700 hover:underline"
                        >
                          View Details
                        </button>
                        <button
                          type="button"
                          onClick={() => onEdit(intern)}
                          className="text-slate-700 hover:text-slate-900 hover:underline"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => onAssignTask(intern._id)}
                          className="text-slate-700 hover:text-blue-700 hover:underline"
                        >
                          Assign Task
                        </button>
                        <button
                          type="button"
                          onClick={() => onViewHistory(intern._id)}
                          className="text-slate-600 hover:text-slate-900 hover:underline"
                        >
                          History
                        </button>
                        <button
                          type="button"
                          disabled={busyId === intern._id}
                          onClick={() => void toggleActive(intern)}
                          className={
                            intern.isActive
                              ? 'text-amber-700 hover:underline disabled:opacity-50'
                              : 'text-emerald-700 hover:underline disabled:opacity-50'
                          }
                        >
                          {intern.isActive ? 'Deactivate' : 'Activate'}
                        </button>
                        <button
                          type="button"
                          disabled={busyId === intern._id}
                          onClick={() => setConfirmDelete(intern)}
                          className="inline-flex items-center gap-1 text-red-600 hover:underline disabled:opacity-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Confirm Permanent Delete Modal */}
      {confirmDelete && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 px-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white overflow-hidden">
            <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-6 py-4">
              <h2 className="text-base font-semibold text-slate-900">Delete intern account?</h2>
              <button
                type="button"
                onClick={() => setConfirmDelete(null)}
                aria-label="Close modal"
                className="rounded-md p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="p-6 space-y-4">
              <p className="text-xs text-slate-600 leading-relaxed">
                This will permanently remove <strong>{confirmDelete.name}</strong> (
                <span className="font-mono">{confirmDelete.email}</span>) and remove them from
                assigned tasks. This action cannot be undone.
              </p>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmDelete(null)}
                  className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={busyId === confirmDelete._id}
                  onClick={() => void handlePermanentDelete(confirmDelete)}
                  className="rounded-lg bg-red-600 px-4 py-2 text-xs font-medium text-white hover:bg-red-700 disabled:opacity-60"
                >
                  {busyId === confirmDelete._id ? 'Deleting...' : 'Delete Permanently'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
