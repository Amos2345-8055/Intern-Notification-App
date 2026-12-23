import {useCallback, useEffect, useState} from 'react';
import {ArrowRight, History, Search} from 'lucide-react';
import {apiRequest} from '../api';
import {useAuth} from '../context/AuthContext';
import {useSocket} from '../context/SocketContext';
import type {InternWithStats, TaskHistoryItem, TaskStatus} from '../types';
import {StatusBadge, formatDateTime} from './StatusLabel';

interface TaskHistoryViewProps {
  interns: InternWithStats[];
  initialInternFilter?: string;
  onOpenTask: (taskId: string, internId?: string) => void;
}

const KNOWN_STATUSES = new Set<string>([
  'Assigned',
  'Viewed',
  'In Progress',
  'Awaiting Approval',
  'Completed',
]);

export function TaskHistoryView({
  interns,
  initialInternFilter = 'all',
  onOpenTask,
}: TaskHistoryViewProps) {
  const {user} = useAuth();
  const isAdmin = user?.role === 'admin';
  const {dataVersion} = useSocket();

  const [history, setHistory] = useState<TaskHistoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');
  const [internId, setInternId] = useState(initialInternFilter);

  useEffect(() => {
    setInternId(initialInternFilter);
  }, [initialInternFilter]);

  const loadHistory = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (isAdmin && internId !== 'all') params.set('internId', internId);
      if (query.trim()) params.set('q', query.trim());
      const res = await apiRequest<{history: TaskHistoryItem[]}>(
        `/api/tasks/history?${params.toString()}`,
      );
      setHistory(res.history);
    } catch {
      // Keep previous entries
    } finally {
      setLoading(false);
    }
  }, [isAdmin, internId, query]);

  useEffect(() => {
    void loadHistory();
  }, [loadHistory, dataVersion]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Task History</h1>
        <p className="mt-1 text-sm text-slate-600">
          {isAdmin
            ? 'Chronological timeline of task assignments, status transitions, comments, and approvals across all interns.'
            : 'Chronological timeline of activity, progress updates, and admin feedback on your assigned tasks.'}
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <div className="relative w-full sm:max-w-sm">
          <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by Task ID, title, intern, or comment..."
            className="w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20"
          />
        </div>

        {isAdmin && (
          <select
            value={internId}
            onChange={(e) => setInternId(e.target.value)}
            aria-label="Filter history by intern"
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-800 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20"
          >
            <option value="all">All interns</option>
            {interns.map((i) => (
              <option key={i._id} value={i._id}>
                {i.name} ({i.internCode})
              </option>
            ))}
          </select>
        )}

        <span className="ml-auto text-xs font-mono text-slate-500 tabular-nums">
          {history.length} events
        </span>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {loading ? (
          <div className="p-6 space-y-4">
            {Array.from({length: 4}).map((_, idx) => (
              <div key={idx} className="h-16 rounded-lg bg-slate-100 animate-pulse" />
            ))}
          </div>
        ) : history.length === 0 ? (
          <div className="px-6 py-16 text-center">
            <History className="h-8 w-8 text-slate-300 mx-auto mb-3" />
            <p className="text-sm font-medium text-slate-800">No task history yet</p>
            <p className="mt-1 text-xs text-slate-500">
              Every assignment, view, progress update, submission, and admin review is recorded chronologically.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {history.map((entry) => (
              <div key={entry._id} className="px-6 py-4 hover:bg-slate-50/70 transition-colors">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                      <span className="font-mono font-medium text-slate-700">
                        {entry.taskCode || 'TASK'}
                      </span>
                      <span aria-hidden="true">·</span>
                      <button
                        type="button"
                        onClick={() => onOpenTask(entry.taskId, entry.internId)}
                        className="font-semibold text-slate-900 hover:text-blue-700 hover:underline text-left"
                      >
                        {entry.taskTitle}
                      </button>
                      {isAdmin && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>Intern: {entry.internName}</span>
                        </>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="text-slate-500">
                        {entry.previousStatus || '—'}
                      </span>
                      <ArrowRight className="h-3 w-3 text-slate-400" />
                      {KNOWN_STATUSES.has(entry.newStatus) ? (
                        <StatusBadge status={entry.newStatus as TaskStatus} />
                      ) : (
                        <span className="font-medium text-slate-800">{entry.newStatus}</span>
                      )}
                      <span className="text-slate-300" aria-hidden="true">·</span>
                      <span className="text-slate-600">
                        Updated by <strong className="font-medium text-slate-800">{entry.updatedByName}</strong> ({entry.updatedByRole})
                      </span>
                    </div>

                    {entry.comment && (
                      <p className="text-xs text-slate-700 leading-relaxed">
                        <span className="font-medium text-slate-500">Comment:</span> {entry.comment}
                      </p>
                    )}

                    {entry.adminFeedback && (
                      <p className="text-xs text-blue-900 bg-blue-50 border border-blue-100 rounded-lg px-3 py-2 leading-relaxed">
                        <span className="font-semibold">Admin Feedback:</span> {entry.adminFeedback}
                      </p>
                    )}
                  </div>

                  <span className="font-mono text-xs text-slate-500 tabular-nums whitespace-nowrap shrink-0">
                    {formatDateTime(entry.createdAt)}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
