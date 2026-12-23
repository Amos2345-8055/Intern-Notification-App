import {useCallback, useEffect, useState} from 'react';
import {ArrowLeft, ArrowRight, Plus} from 'lucide-react';
import {apiRequest} from '../api';
import {useSocket} from '../context/SocketContext';
import type {
  InternAssignedTaskSummary,
  InternWithStats,
  TaskHistoryItem,
  TaskStatus,
} from '../types';
import {Avatar} from './Avatar';
import {
  PriorityText,
  StatusBadge,
  formatDateTime,
  formatShortDate,
} from './StatusLabel';

interface InternDetailViewProps {
  internId: string;
  onBack: () => void;
  onAssignTask: (internId: string) => void;
  onOpenTask: (taskId: string, internId: string) => void;
}

export function InternDetailView({
  internId,
  onBack,
  onAssignTask,
  onOpenTask,
}: InternDetailViewProps) {
  const {dataVersion} = useSocket();
  const [intern, setIntern] = useState<InternWithStats | null>(null);
  const [tasks, setTasks] = useState<InternAssignedTaskSummary[]>([]);
  const [history, setHistory] = useState<TaskHistoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await apiRequest<{
        intern: InternWithStats;
        tasks: InternAssignedTaskSummary[];
        history: TaskHistoryItem[];
      }>(`/api/interns/${encodeURIComponent(internId)}`);
      setIntern(res.intern);
      setTasks(res.tasks);
      setHistory(res.history);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load intern details');
    } finally {
      setLoading(false);
    }
  }, [internId]);

  useEffect(() => {
    void load();
  }, [load, dataVersion]);

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="h-8 w-40 bg-slate-100 rounded-lg animate-pulse" />
        <div className="h-32 bg-white border border-slate-200 rounded-xl animate-pulse" />
        <div className="h-64 bg-white border border-slate-200 rounded-xl animate-pulse" />
      </div>
    );
  }

  if (error || !intern) {
    return (
      <div className="space-y-4">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Intern Management
        </button>
        <div className="rounded-xl border border-red-200 bg-red-50 px-5 py-4 text-sm text-red-700">
          {error || 'Intern not found.'}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Intern Management
        </button>
        <button
          type="button"
          onClick={() => onAssignTask(intern._id)}
          className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-800 whitespace-nowrap shrink-0"
        >
          <Plus className="h-3.5 w-3.5" />
          Assign Task
        </button>
      </div>

      {/* Profile Header */}
      <div className="bg-white border border-slate-200 rounded-xl p-6">
        <div className="flex flex-wrap items-start gap-5">
          <Avatar name={intern.name} size="lg" />
          <div className="flex-1 min-w-[240px]">
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="text-xl font-semibold text-slate-900">{intern.name}</h1>
              <span className="font-mono text-xs font-semibold text-blue-700">
                {intern.internCode}
              </span>
              <span
                className={`text-xs font-semibold ${
                  intern.isActive ? 'text-emerald-700' : 'text-slate-500'
                }`}
              >
                {intern.isActive ? 'Active' : 'Inactive'}
              </span>
              {!intern.accountActivated && (
                <span className="text-xs font-medium text-amber-700">
                  · Pending Activation
                </span>
              )}
            </div>
            <p className="mt-1 text-sm text-slate-600">{intern.email}</p>

            <div className="mt-4 grid sm:grid-cols-2 lg:grid-cols-4 gap-4 border-t border-slate-100 pt-4 text-xs">
              <div>
                <p className="text-slate-500">College Name</p>
                <p className="mt-0.5 font-medium text-slate-900">
                  {intern.collegeName || '—'}
                </p>
              </div>
              <div>
                <p className="text-slate-500">Date of Joining</p>
                <p className="mt-0.5 font-medium text-slate-900 font-mono tabular-nums">
                  {formatShortDate(intern.dateOfJoining)}
                </p>
              </div>
              <div>
                <p className="text-slate-500">Department & Role</p>
                <p className="mt-0.5 font-medium text-slate-900">
                  {intern.title} · {intern.department}
                </p>
              </div>
              <div>
                <p className="text-slate-500">Account Created</p>
                <p className="mt-0.5 font-medium text-slate-900 font-mono tabular-nums">
                  {formatDateTime(intern.createdAt)}
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Assigned Tasks</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {intern.stats.totalTasks}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Completed Tasks</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-emerald-700 tabular-nums">
            {intern.stats.completedCount}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Pending Tasks</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-amber-700 tabular-nums">
            {intern.stats.pendingCount + intern.stats.inProgressCount}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Current Progress</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-blue-700 tabular-nums">
            {intern.stats.avgProgress}%
          </p>
        </div>
      </div>

      {/* Assigned Tasks */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="border-b border-slate-200 px-6 py-4 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-900">Assigned Tasks</h2>
          <span className="font-mono text-xs text-slate-500 tabular-nums">{tasks.length}</span>
        </div>
        {tasks.length === 0 ? (
          <div className="px-6 py-10 text-center text-xs text-slate-500">
            No tasks assigned yet. Click <strong>Assign Task</strong> to assign the first task.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                  <th className="py-3 px-6">Task ID</th>
                  <th className="py-3 px-4">Title</th>
                  <th className="py-3 px-4">Priority</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Progress</th>
                  <th className="py-3 px-6 text-right">Deadline</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {tasks.map((t) => (
                  <tr
                    key={t._id}
                    onClick={() => onOpenTask(t._id, intern._id)}
                    className="hover:bg-slate-50 cursor-pointer"
                  >
                    <td className="py-3 px-6 font-mono text-xs text-slate-600">{t.taskCode}</td>
                    <td className="py-3 px-4 text-xs font-semibold text-slate-900">{t.title}</td>
                    <td className="py-3 px-4">
                      <PriorityText priority={t.priority} />
                    </td>
                    <td className="py-3 px-4">
                      <StatusBadge status={t.status} isOverdue={t.isOverdue} />
                    </td>
                    <td className="py-3 px-4 font-mono text-xs text-slate-700 tabular-nums">
                      {t.progress}%
                    </td>
                    <td className="py-3 px-6 text-right font-mono text-xs text-slate-500 tabular-nums">
                      {formatShortDate(t.deadline)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Task History */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="border-b border-slate-200 px-6 py-4 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-900">Recent Activity & Task History</h2>
          <span className="font-mono text-xs text-slate-500 tabular-nums">{history.length}</span>
        </div>
        {history.length === 0 ? (
          <div className="px-6 py-10 text-center text-xs text-slate-500">
            No task activity recorded for this intern yet.
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {history.map((h) => (
              <div key={h._id} className="px-6 py-3.5 flex flex-wrap items-start justify-between gap-3 text-xs">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-slate-600">{h.taskCode}</span>
                    <span className="font-semibold text-slate-900">{h.taskTitle}</span>
                    <span className="text-slate-400">·</span>
                    <span className="text-slate-500">{h.previousStatus}</span>
                    <ArrowRight className="h-3 w-3 text-slate-400" />
                    <StatusBadge status={h.newStatus as TaskStatus} />
                  </div>
                  {(h.comment || h.adminFeedback) && (
                    <p className="text-slate-600">{h.adminFeedback || h.comment}</p>
                  )}
                </div>
                <span className="font-mono text-slate-500 tabular-nums shrink-0">
                  {formatDateTime(h.createdAt)}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
