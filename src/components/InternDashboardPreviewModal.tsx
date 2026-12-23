import {useEffect, useState} from 'react';
import {X} from 'lucide-react';
import {apiRequest} from '../api';
import type {InternWithStats, TaskItem} from '../types';
import {Avatar} from './Avatar';
import {PriorityText, StatusBadge, formatRelativeTime, formatShortDate} from './StatusLabel';

interface InternDashboardPreviewModalProps {
  intern: InternWithStats | null;
  onClose: () => void;
  onOpenTask: (taskId: string, internId: string) => void;
}

export function InternDashboardPreviewModal({
  intern,
  onClose,
  onOpenTask,
}: InternDashboardPreviewModalProps) {
  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!intern) return;
    let active = true;
    setLoading(true);
    setError('');
    apiRequest<{tasks: TaskItem[]}>(`/api/tasks?internId=${encodeURIComponent(intern._id)}`)
      .then((res) => {
        if (active) setTasks(res.tasks);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Unable to load intern tasks');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [intern]);

  if (!intern) return null;

  const kpis = [
    {label: 'Assigned', value: intern.stats.totalTasks, tone: 'text-slate-900'},
    {label: 'Pending', value: intern.stats.pendingCount, tone: 'text-sky-700'},
    {label: 'In Progress', value: intern.stats.inProgressCount, tone: 'text-blue-700'},
    {label: 'Awaiting Appr.', value: intern.stats.submittedCount, tone: 'text-amber-700'},
    {label: 'Completed', value: intern.stats.completedCount, tone: 'text-emerald-700'},
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="fixed inset-0 bg-slate-900/35" onClick={onClose} aria-hidden="true" />
      <div className="relative z-10 w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden rounded-xl bg-white border border-slate-200 shadow-xl">
        <div className="flex items-center justify-between gap-4 border-b border-slate-200 px-6 py-4">
          <div className="flex items-center gap-3 min-w-0">
            <Avatar name={intern.name} size="md" />
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="text-base font-semibold text-slate-900 truncate">
                  {intern.name}
                </h2>
                {intern.internCode && (
                  <span className="font-mono text-xs font-semibold text-blue-700">
                    {intern.internCode}
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500 truncate">
                {intern.email} · {intern.collegeName || intern.department} · Avg progress{' '}
                <span className="font-mono tabular-nums">{intern.stats.avgProgress}%</span>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close intern preview"
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          <div className="grid grid-cols-2 sm:grid-cols-5 border border-slate-200 rounded-xl bg-white divide-y sm:divide-y-0 sm:divide-x divide-slate-200 overflow-hidden">
            {kpis.map((item) => (
              <div key={item.label} className="px-4 py-3">
                <p className="text-[11px] font-medium text-slate-500">{item.label}</p>
                <p className={`mt-1 font-mono text-xl font-semibold tabular-nums ${item.tone}`}>
                  {item.value}
                </p>
              </div>
            ))}
          </div>

          <div className="border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
              <h3 className="text-xs font-semibold text-slate-800">Assigned tasks</h3>
              <span className="text-[11px] text-slate-500">
                Last active: {formatRelativeTime(intern.stats.lastUpdate)}
              </span>
            </div>

            {loading ? (
              <div className="px-5 py-8 text-center text-xs text-slate-500">Loading tasks...</div>
            ) : error ? (
              <div className="px-5 py-6 text-xs text-red-600">{error}</div>
            ) : tasks.length === 0 ? (
              <div className="px-5 py-10 text-center text-xs text-slate-500">
                No tasks assigned to {intern.name} yet.
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {tasks.map((task) => {
                  const assignment = task.assignments.find((a) => a.internId === intern._id);
                  if (!assignment) return null;
                  return (
                    <button
                      key={task._id}
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenTask(task._id, intern._id);
                      }}
                      className="w-full text-left px-5 py-3.5 hover:bg-slate-50 transition-colors flex items-center justify-between gap-4"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-[11px] text-slate-500">
                            {task.taskCode}
                          </span>
                          <p className="text-sm font-medium text-slate-900 truncate">
                            {task.title}
                          </p>
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                          <StatusBadge
                            status={assignment.status}
                            isOverdue={assignment.isOverdue}
                          />
                          <span aria-hidden="true">·</span>
                          <PriorityText priority={task.priority} />
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">
                            Due {formatShortDate(task.deadline)}
                          </span>
                        </div>
                      </div>
                      <span className="font-mono text-sm font-semibold text-slate-800 tabular-nums shrink-0">
                        {assignment.progress}%
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
