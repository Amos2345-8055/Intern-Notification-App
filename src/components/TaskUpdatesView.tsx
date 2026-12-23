import {useCallback, useEffect, useState} from 'react';
import {CheckCircle2, Paperclip, Play, RefreshCw} from 'lucide-react';
import {apiRequest} from '../api';
import {useSocket} from '../context/SocketContext';
import type {InternEditableStatus, TaskItem} from '../types';
import {PriorityText, StatusBadge, formatShortDate} from './StatusLabel';

interface TaskUpdatesViewProps {
  onOpenTask: (task: TaskItem) => void;
}

function TaskUpdateCard({
  task,
  onOpenTask,
  onSaved,
}: {
  task: TaskItem;
  onOpenTask: (task: TaskItem) => void;
  onSaved: () => void;
}) {
  const assignment = task.assignments[0];
  const initialStatus: InternEditableStatus =
    assignment?.status === 'Viewed' ||
    assignment?.status === 'In Progress' ||
    assignment?.status === 'Awaiting Approval'
      ? assignment.status
      : 'In Progress';

  const [status, setStatus] = useState<InternEditableStatus>(initialStatus);
  const [progress, setProgress] = useState(assignment?.progress ?? 0);
  const [note, setNote] = useState('');
  const [files, setFiles] = useState<File[]>([]);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    setStatus(initialStatus);
    setProgress(assignment?.progress ?? 0);
  }, [initialStatus, assignment?.progress]);

  if (!assignment) return null;

  const isCompleted = assignment.status === 'Completed';
  const canStart = assignment.status === 'Assigned' || assignment.status === 'Viewed';

  async function save(nextStatus: InternEditableStatus, nextProgress: number, msg: string) {
    setSaving(true);
    setFeedback('');
    setError('');
    try {
      const form = new FormData();
      form.append('status', nextStatus);
      form.append('progress', String(nextProgress));
      if (note.trim()) form.append('submissionNote', note.trim());
      for (const f of files) {
        form.append('attachments', f);
      }

      await apiRequest(`/api/tasks/${encodeURIComponent(task._id)}/progress`, {
        method: 'PATCH',
        body: form,
      });
      setNote('');
      setFiles([]);
      setFeedback(msg);
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save update');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="font-mono font-semibold text-blue-700">{task.taskCode}</span>
            <span aria-hidden="true" className="text-slate-300">·</span>
            <PriorityText priority={task.priority} />
            <span aria-hidden="true" className="text-slate-300">·</span>
            <span
              className={`font-mono tabular-nums ${
                assignment.isOverdue ? 'text-red-600 font-semibold' : 'text-slate-500'
              }`}
            >
              Due {formatShortDate(task.deadline)}
            </span>
          </div>
          <button
            type="button"
            onClick={() => onOpenTask(task)}
            className="mt-1 text-left text-base font-semibold text-slate-900 hover:text-blue-700 transition-colors"
          >
            {task.title}
          </button>
          {task.description && (
            <p className="mt-1 text-xs text-slate-600 line-clamp-2">{task.description}</p>
          )}
        </div>
        <div className="flex items-center gap-3 shrink-0">
          <StatusBadge status={assignment.status} isOverdue={assignment.isOverdue} />
          <button
            type="button"
            onClick={() => onOpenTask(task)}
            className="text-xs font-medium text-blue-700 hover:underline whitespace-nowrap"
          >
            Full Details
          </button>
        </div>
      </div>

      {assignment.review?.decision === 'Changes Requested' && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900">
          <span className="font-semibold">Changes Requested:</span>{' '}
          {assignment.review.comment || 'Please review feedback and resubmit.'}
        </div>
      )}

      {isCompleted ? (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-800">
          Approved and completed.
        </div>
      ) : (
        <div className="space-y-3 border-t border-slate-100 pt-4">
          <div className="grid sm:grid-cols-12 gap-3 items-center">
            <select
              aria-label={`Status for ${task.title}`}
              value={status}
              onChange={(e) => {
                const next = e.target.value as InternEditableStatus;
                setStatus(next);
                if (next === 'Awaiting Approval') setProgress(100);
              }}
              className="sm:col-span-4 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20"
            >
              <option value="Viewed">Viewed</option>
              <option value="In Progress">In Progress</option>
              <option value="Awaiting Approval">Awaiting Approval</option>
            </select>

            <div className="sm:col-span-8 flex items-center gap-3">
              <input
                type="range"
                aria-label={`Progress for ${task.title}`}
                min={0}
                max={100}
                step={5}
                value={progress}
                onChange={(e) => setProgress(Number(e.target.value))}
                className="flex-1 accent-blue-700"
              />
              <span className="font-mono text-xs font-semibold text-slate-900 tabular-nums w-10 text-right">
                {progress}%
              </span>
            </div>
          </div>

          <input
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Write a progress comment or summary of completed work..."
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20"
          />

          <div className="flex flex-wrap items-center justify-between gap-3">
            <label className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer">
              <Paperclip className="h-3.5 w-3.5" />
              <span>{files.length > 0 ? `${files.length} file(s) attached` : 'Attach work'}</span>
              <input
                type="file"
                multiple
                accept=".pdf,.png,.jpg,.jpeg,.webp,.txt,.csv,.doc,.docx,.zip"
                onChange={(e) => setFiles(Array.from(e.target.files || []).slice(0, 5))}
                className="sr-only"
              />
            </label>

            <div className="flex flex-wrap items-center gap-2">
              {canStart && (
                <button
                  type="button"
                  disabled={saving}
                  onClick={() =>
                    void save('In Progress', Math.max(progress, 10), 'Task started.')
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-medium text-blue-800 hover:bg-blue-100 disabled:opacity-60"
                >
                  <Play className="h-3.5 w-3.5" />
                  Start Task
                </button>
              )}
              <button
                type="button"
                disabled={saving}
                onClick={() =>
                  void save(
                    status,
                    status === 'Awaiting Approval' ? 100 : progress,
                    status === 'Awaiting Approval'
                      ? 'Submitted — now Awaiting Approval.'
                      : 'Progress update saved.',
                  )
                }
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-60"
              >
                {saving ? 'Saving...' : 'Save Update'}
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() =>
                  void save(
                    'Awaiting Approval',
                    100,
                    'Completed work submitted for Admin approval.',
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-60"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                Submit Completed Work
              </button>
            </div>
          </div>

          {files.length > 0 && (
            <p className="text-[11px] text-slate-500">
              Ready to upload: {files.map((f) => f.name).join(', ')}
            </p>
          )}
          {error && <p className="text-xs text-red-600">{error}</p>}
          {feedback && <p className="text-xs text-emerald-700 font-medium">{feedback}</p>}
        </div>
      )}
    </div>
  );
}

export function TaskUpdatesView({onOpenTask}: TaskUpdatesViewProps) {
  const {dataVersion, bumpDataVersion} = useSocket();
  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showCompleted, setShowCompleted] = useState(false);

  const loadTasks = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiRequest<{tasks: TaskItem[]}>('/api/tasks?sort=deadline_asc');
      setTasks(res.tasks);
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load assigned tasks');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadTasks();
  }, [loadTasks, dataVersion]);

  const displayed = showCompleted
    ? tasks
    : tasks.filter((t) => t.assignments[0]?.status !== 'Completed');

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Task Updates</h1>
          <p className="mt-1 text-sm text-slate-600">
            Post quick progress updates, attach deliverables, and submit completed tasks for Admin approval.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            <button
              type="button"
              onClick={() => setShowCompleted(false)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                !showCompleted ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              Active
            </button>
            <button
              type="button"
              onClick={() => setShowCompleted(true)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                showCompleted ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              All ({tasks.length})
            </button>
          </div>
          <button
            type="button"
            onClick={() => void loadTasks()}
            aria-label="Refresh tasks"
            className="rounded-lg border border-slate-300 bg-white p-2 text-slate-600 hover:bg-slate-50"
          >
            <RefreshCw className="h-4 w-4" />
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700">
          {error}
        </div>
      )}

      {loading ? (
        <div className="space-y-4">
          {Array.from({length: 3}).map((_, idx) => (
            <div key={idx} className="h-40 rounded-xl bg-white border border-slate-200 animate-pulse" />
          ))}
        </div>
      ) : displayed.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl px-6 py-16 text-center">
          <p className="text-sm font-medium text-slate-800">
            {showCompleted ? 'No tasks assigned yet' : 'All active tasks are completed'}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {showCompleted
              ? 'New tasks assigned by your administrator will appear here.'
              : 'Switch to All to review completed tasks.'}
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {displayed.map((task) => (
            <TaskUpdateCard
              key={task._id}
              task={task}
              onOpenTask={onOpenTask}
              onSaved={() => {
                bumpDataVersion();
                void loadTasks();
              }}
            />
          ))}
        </div>
      )}
    </div>
  );
}
