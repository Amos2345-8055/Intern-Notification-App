import {useEffect, useState, type FormEvent} from 'react';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Download,
  Paperclip,
  Pencil,
  Play,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import {apiRequest, downloadProtectedFile} from '../api';
import {useAuth} from '../context/AuthContext';
import type {
  InternEditableStatus,
  TaskHistoryItem,
  TaskItem,
  TaskStatus,
} from '../types';
import {Avatar} from './Avatar';
import {
  PriorityText,
  StatusBadge,
  formatDateTime,
  formatFileSize,
  formatRelativeTime,
  formatShortDate,
} from './StatusLabel';

interface TaskDetailModalProps {
  task: TaskItem | null;
  initialInternId?: string | null;
  onClose: () => void;
  onUpdated: (task: TaskItem) => void;
  onEditTask: (task: TaskItem) => void;
  onDeleteTask: (taskId: string) => Promise<void>;
}

const KNOWN_STATUSES = new Set<string>([
  'Assigned',
  'Viewed',
  'In Progress',
  'Awaiting Approval',
  'Completed',
]);

export function TaskDetailModal({
  task,
  initialInternId,
  onClose,
  onUpdated,
  onEditTask,
  onDeleteTask,
}: TaskDetailModalProps) {
  const {user} = useAuth();
  const isAdmin = user?.role === 'admin';

  const [selectedInternId, setSelectedInternId] = useState<string>('');
  const [activeTab, setActiveTab] = useState<'details' | 'history'>('details');
  const [history, setHistory] = useState<TaskHistoryItem[]>([]);
  const [commentBody, setCommentBody] = useState('');
  const [reviewComment, setReviewComment] = useState('');
  const [status, setStatus] = useState<InternEditableStatus>('In Progress');
  const [progress, setProgress] = useState(0);
  const [submissionNote, setSubmissionNote] = useState('');
  const [uploadFiles, setUploadFiles] = useState<File[]>([]);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    if (!task) return;
    setError('');
    setNotice('');
    setConfirmDelete(false);
    setActiveTab('details');
    const defaultId =
      (initialInternId && task.assignments.some((a) => a.internId === initialInternId)
        ? initialInternId
        : task.assignments[0]?.internId) || '';
    setSelectedInternId(defaultId);
  }, [task?._id, initialInternId]);

  const activeAssignment =
    task?.assignments.find((a) => a.internId === selectedInternId) || task?.assignments[0] || null;

  useEffect(() => {
    if (!activeAssignment) return;
    const editable: InternEditableStatus =
      activeAssignment.status === 'Viewed' ||
      activeAssignment.status === 'In Progress' ||
      activeAssignment.status === 'Awaiting Approval'
        ? activeAssignment.status
        : 'In Progress';
    setStatus(editable);
    setProgress(activeAssignment.progress);
    setSubmissionNote('');
    setUploadFiles([]);
    setReviewComment('');
  }, [activeAssignment?.internId, activeAssignment?.status, activeAssignment?.progress]);

  useEffect(() => {
    if (!task || activeTab !== 'history') return;
    const params = new URLSearchParams({taskId: task._id});
    if (isAdmin && activeAssignment?.internId) {
      params.set('internId', activeAssignment.internId);
    }
    apiRequest<{history: TaskHistoryItem[]}>(`/api/tasks/history?${params.toString()}`)
      .then((res) => setHistory(res.history))
      .catch(() => setHistory([]));
  }, [task, activeTab, isAdmin, activeAssignment?.internId, task?.updatedAt]);

  if (!task) return null;

  async function submitProgressUpdate(
    nextStatus: InternEditableStatus,
    nextProgress: number,
    successMessage: string,
  ) {
    if (!task) return;
    setError('');
    setNotice('');
    setBusy(true);
    try {
      const formData = new FormData();
      formData.append('status', nextStatus);
      formData.append('progress', String(nextProgress));
      if (submissionNote.trim()) {
        formData.append('submissionNote', submissionNote.trim());
      }
      for (const f of uploadFiles) {
        formData.append('attachments', f);
      }

      const res = await apiRequest<{task: TaskItem}>(
        `/api/tasks/${encodeURIComponent(task._id)}/progress`,
        {method: 'PATCH', body: formData},
      );
      setNotice(successMessage);
      setSubmissionNote('');
      setUploadFiles([]);
      onUpdated(res.task);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update progress');
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveProgress(e: FormEvent) {
    e.preventDefault();
    await submitProgressUpdate(
      status,
      status === 'Awaiting Approval' ? 100 : progress,
      status === 'Awaiting Approval'
        ? 'Work submitted — now Awaiting Approval.'
        : 'Progress update saved.',
    );
  }

  async function handleReview(decision: 'Approved' | 'Changes Requested') {
    if (!task || !activeAssignment) return;
    if (decision === 'Changes Requested' && !reviewComment.trim()) {
      setError('Please include feedback explaining the requested changes.');
      return;
    }
    setError('');
    setNotice('');
    setBusy(true);
    try {
      const res = await apiRequest<{task: TaskItem}>(
        `/api/tasks/${encodeURIComponent(task._id)}/review`,
        {
          method: 'POST',
          body: JSON.stringify({
            internId: activeAssignment.internId,
            decision,
            comment: reviewComment.trim(),
          }),
        },
      );
      setReviewComment('');
      setNotice(
        decision === 'Approved'
          ? 'Task approved and marked Completed.'
          : 'Returned to In Progress with your feedback.',
      );
      onUpdated(res.task);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit review');
    } finally {
      setBusy(false);
    }
  }

  async function handleComment(e: FormEvent) {
    e.preventDefault();
    if (!task || !activeAssignment || !commentBody.trim()) return;
    setError('');
    setBusy(true);
    try {
      const res = await apiRequest<{task: TaskItem}>(
        `/api/tasks/${encodeURIComponent(task._id)}/comments`,
        {
          method: 'POST',
          body: JSON.stringify({
            internId: isAdmin ? activeAssignment.internId : undefined,
            body: commentBody.trim(),
          }),
        },
      );
      setCommentBody('');
      onUpdated(res.task);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to post comment');
    } finally {
      setBusy(false);
    }
  }

  async function handleDownload(fileId: string, originalName: string) {
    setError('');
    try {
      await downloadProtectedFile(fileId, originalName);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Download failed');
    }
  }

  async function handleDeleteConfirmed() {
    if (!task) return;
    setBusy(true);
    try {
      await onDeleteTask(task._id);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete task');
      setBusy(false);
    }
  }

  const canStartTask =
    !isAdmin &&
    activeAssignment &&
    (activeAssignment.status === 'Assigned' || activeAssignment.status === 'Viewed');

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6">
      <div className="fixed inset-0 bg-slate-900/35" onClick={onClose} aria-hidden="true" />
      <div className="relative z-10 flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-xl bg-white border border-slate-200 shadow-xl">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-6 py-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <span className="font-mono font-semibold text-blue-700">{task.taskCode}</span>
              <span aria-hidden="true">·</span>
              <PriorityText priority={task.priority} />
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">
                Start {formatShortDate(task.startDate)}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">
                Due {formatDateTime(task.deadline)}
              </span>
            </div>
            <h2 className="mt-1 text-lg font-semibold text-slate-900 leading-snug">
              {task.title}
            </h2>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {isAdmin && (
              <>
                <button
                  type="button"
                  onClick={() => onEditTask(task)}
                  aria-label="Edit task"
                  className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                >
                  <Pencil className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDelete((v) => !v)}
                  aria-label="Delete task"
                  className="rounded-lg p-2 text-slate-500 hover:bg-red-50 hover:text-red-600"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close task detail"
              className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Modal Sub-tabs */}
        <div className="px-6 py-2.5 border-b border-slate-200 bg-slate-50/70 flex items-center justify-between gap-3">
          <div className="flex items-center gap-1 p-0.5 bg-slate-200/70 rounded-lg">
            <button
              type="button"
              onClick={() => setActiveTab('details')}
              className={`rounded-md px-3 py-1 text-xs font-medium transition-colors ${
                activeTab === 'details'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Details & Workflow
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('history')}
              className={`rounded-md px-3 py-1 text-xs font-medium transition-colors ${
                activeTab === 'history'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              History Timeline
            </button>
          </div>
          <span className="text-xs text-slate-500">Assigned by {task.createdByName}</span>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6">
          {confirmDelete && isAdmin && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
              <span>Delete this task and all uploaded attachments permanently?</span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  className="rounded-md border border-red-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleDeleteConfirmed()}
                  className="rounded-md bg-red-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-red-700 disabled:opacity-60"
                >
                  Confirm delete
                </button>
              </div>
            </div>
          )}

          {error && (
            <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
              <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" />
              <span>{error}</span>
            </div>
          )}
          {notice && (
            <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm text-emerald-800">
              {notice}
            </div>
          )}

          {activeTab === 'history' ? (
            <div className="space-y-3">
              {history.length === 0 ? (
                <p className="text-xs text-slate-500 py-8 text-center">
                  No status transitions or comments logged yet.
                </p>
              ) : (
                <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
                  {history.map((h) => (
                    <div key={h._id} className="px-5 py-3.5 text-xs space-y-1.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-slate-500">{h.previousStatus || '—'}</span>
                          <ArrowRight className="h-3 w-3 text-slate-400" />
                          {KNOWN_STATUSES.has(h.newStatus) ? (
                            <StatusBadge status={h.newStatus as TaskStatus} />
                          ) : (
                            <span className="font-medium text-slate-800">{h.newStatus}</span>
                          )}
                          <span className="text-slate-400">·</span>
                          <span className="text-slate-700">
                            <strong>{h.updatedByName}</strong> ({h.updatedByRole})
                          </span>
                        </div>
                        <span className="font-mono text-slate-500 tabular-nums">
                          {formatDateTime(h.createdAt)}
                        </span>
                      </div>
                      {h.comment && <p className="text-slate-700">{h.comment}</p>}
                      {h.adminFeedback && (
                        <p className="text-blue-900 bg-blue-50 border border-blue-100 rounded-lg px-3 py-2">
                          <span className="font-semibold">Admin Feedback:</span> {h.adminFeedback}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <>
              {/* Description & Instructions & Reference Attachments */}
              <div className="space-y-3">
                <p className="text-sm text-slate-700 leading-relaxed whitespace-pre-wrap">
                  {task.description || 'No description provided.'}
                </p>

                {task.instructions && (
                  <div className="rounded-lg border border-blue-200 bg-blue-50/60 px-4 py-3">
                    <p className="text-xs font-semibold text-blue-900">Additional Instructions</p>
                    <p className="mt-1 text-xs text-blue-900/90 leading-relaxed whitespace-pre-wrap">
                      {task.instructions}
                    </p>
                  </div>
                )}

                {task.attachments.length > 0 && (
                  <div className="pt-1">
                    <p className="text-xs font-medium text-slate-500 mb-2">Task attachments</p>
                    <div className="flex flex-wrap gap-2">
                      {task.attachments.map((att) => (
                        <button
                          key={att.id}
                          type="button"
                          onClick={() => void handleDownload(att.id, att.originalName)}
                          className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs text-slate-800 hover:bg-slate-100"
                        >
                          <Download className="h-3.5 w-3.5 text-slate-500" />
                          <span className="max-w-[200px] truncate">{att.originalName}</span>
                          <span className="text-slate-400 font-mono">
                            {formatFileSize(att.size)}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Multi-intern switcher (Admin) */}
              {isAdmin && task.assignments.length > 1 && (
                <div className="border-t border-slate-200 pt-5">
                  <p className="text-xs font-medium text-slate-500 mb-2.5">Assigned interns</p>
                  <div className="flex flex-wrap gap-1.5 p-1 bg-slate-100 rounded-lg w-fit">
                    {task.assignments.map((a) => {
                      const selected = activeAssignment?.internId === a.internId;
                      return (
                        <button
                          key={a.internId}
                          type="button"
                          onClick={() => setSelectedInternId(a.internId)}
                          className={`inline-flex items-center gap-2 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                            selected
                              ? 'bg-white text-slate-900 shadow-sm'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          <Avatar name={a.internName} size="xs" />
                          <span>{a.internName}</span>
                          <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                            {a.progress}%
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Active Assignment Details */}
              {activeAssignment && (
                <div className="grid lg:grid-cols-12 gap-8 border-t border-slate-200 pt-5">
                  {/* Left 7 cols: Progress / Review / Submissions */}
                  <div className="lg:col-span-7 space-y-6">
                    <div className="flex items-center justify-between gap-4">
                      <div className="flex items-center gap-3 min-w-0">
                        <Avatar name={activeAssignment.internName} size="md" />
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-slate-900 truncate">
                            {activeAssignment.internName}
                            {activeAssignment.internCode && (
                              <span className="ml-2 font-mono text-xs font-medium text-blue-700">
                                {activeAssignment.internCode}
                              </span>
                            )}
                          </p>
                          <p className="text-xs text-slate-500">
                            Updated {formatRelativeTime(activeAssignment.lastUpdatedAt)}
                            {activeAssignment.viewedAt &&
                              ` · Viewed ${formatRelativeTime(activeAssignment.viewedAt)}`}
                          </p>
                        </div>
                      </div>
                      <div className="text-right">
                        <StatusBadge
                          status={activeAssignment.status}
                          isOverdue={activeAssignment.isOverdue}
                        />
                        <p className="font-mono text-sm font-semibold text-slate-900 tabular-nums mt-1">
                          {activeAssignment.progress}%
                        </p>
                      </div>
                    </div>

                    {/* Progress Bar */}
                    <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className={`h-full transition-all duration-200 ${
                          activeAssignment.status === 'Completed'
                            ? 'bg-emerald-600'
                            : activeAssignment.isOverdue
                              ? 'bg-red-600'
                              : 'bg-blue-600'
                        }`}
                        style={{width: `${activeAssignment.progress}%`}}
                      />
                    </div>

                    {/* Latest Review Feedback */}
                    {activeAssignment.review && (
                      <div
                        className={`rounded-lg border px-4 py-3 ${
                          activeAssignment.review.decision === 'Approved'
                            ? 'border-emerald-200 bg-emerald-50'
                            : 'border-amber-200 bg-amber-50'
                        }`}
                      >
                        <div className="flex items-center justify-between text-xs">
                          <span
                            className={`font-semibold ${
                              activeAssignment.review.decision === 'Approved'
                                ? 'text-emerald-800'
                                : 'text-amber-800'
                            }`}
                          >
                            Admin Review: {activeAssignment.review.decision}
                          </span>
                          <span className="text-slate-600 font-mono tabular-nums">
                            {formatRelativeTime(activeAssignment.review.reviewedAt)}
                          </span>
                        </div>
                        <p className="mt-1.5 text-sm text-slate-800 leading-relaxed">
                          {activeAssignment.review.comment || 'No comment provided.'}
                        </p>
                        <p className="mt-1 text-xs text-slate-600">
                          — {activeAssignment.review.reviewedByName}
                        </p>
                      </div>
                    )}

                    {/* Intern Controls */}
                    {!isAdmin && activeAssignment.status !== 'Completed' && (
                      <form
                        onSubmit={handleSaveProgress}
                        className="space-y-4 border-t border-slate-200 pt-5"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <h3 className="text-sm font-semibold text-slate-900">
                            Update Task Progress
                          </h3>
                          {canStartTask && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() =>
                                void submitProgressUpdate(
                                  'In Progress',
                                  Math.max(progress, 10),
                                  'Task started and moved to In Progress.',
                                )
                              }
                              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-800 disabled:opacity-60"
                            >
                              <Play className="h-3.5 w-3.5" />
                              Start Task
                            </button>
                          )}
                        </div>

                        <div className="grid sm:grid-cols-2 gap-4">
                          <div>
                            <label
                              htmlFor="progress-status"
                              className="block text-xs font-medium text-slate-700 mb-1.5"
                            >
                              Status
                            </label>
                            <select
                              id="progress-status"
                              value={status}
                              onChange={(e) => {
                                const val = e.target.value as InternEditableStatus;
                                setStatus(val);
                                if (val === 'Awaiting Approval') setProgress(100);
                              }}
                              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20"
                            >
                              <option value="Viewed">Viewed</option>
                              <option value="In Progress">In Progress</option>
                              <option value="Awaiting Approval">Awaiting Approval</option>
                            </select>
                          </div>

                          <div>
                            <label
                              htmlFor="progress-pct"
                              className="flex items-center justify-between text-xs font-medium text-slate-700 mb-1.5"
                            >
                              <span>Completion</span>
                              <span className="font-mono tabular-nums text-slate-900">
                                {progress}%
                              </span>
                            </label>
                            <input
                              id="progress-pct"
                              type="range"
                              min={0}
                              max={100}
                              step={5}
                              value={progress}
                              onChange={(e) => setProgress(Number(e.target.value))}
                              className="w-full mt-2 accent-blue-700"
                            />
                          </div>
                        </div>

                        <div>
                          <label
                            htmlFor="submission-note"
                            className="block text-xs font-medium text-slate-700 mb-1.5"
                          >
                            Progress / Completion Note
                          </label>
                          <textarea
                            id="submission-note"
                            rows={3}
                            value={submissionNote}
                            onChange={(e) => setSubmissionNote(e.target.value)}
                            placeholder="Describe what you completed, key results, or links to review..."
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20"
                          />
                        </div>

                        <div>
                          <label className="inline-flex items-center gap-2 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer">
                            <Paperclip className="h-3.5 w-3.5" />
                            <span>Upload work files</span>
                            <input
                              type="file"
                              multiple
                              accept=".pdf,.png,.jpg,.jpeg,.webp,.txt,.csv,.doc,.docx,.zip"
                              onChange={(e) =>
                                setUploadFiles(Array.from(e.target.files || []).slice(0, 5))
                              }
                              className="sr-only"
                            />
                          </label>
                          {uploadFiles.length > 0 && (
                            <ul className="mt-2 space-y-1 text-xs text-slate-700">
                              {uploadFiles.map((f, idx) => (
                                <li
                                  key={`${f.name}-${idx}`}
                                  className="flex items-center justify-between"
                                >
                                  <span className="truncate">{f.name}</span>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setUploadFiles((prev) => prev.filter((_, i) => i !== idx))
                                    }
                                    className="text-slate-400 hover:text-red-600"
                                  >
                                    Remove
                                  </button>
                                </li>
                              ))}
                            </ul>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-2.5">
                          <button
                            type="submit"
                            disabled={busy}
                            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-60"
                          >
                            {busy ? 'Saving...' : 'Save Progress'}
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() =>
                              void submitProgressUpdate(
                                'Awaiting Approval',
                                100,
                                'Completed work submitted — now Awaiting Approval.',
                              )
                            }
                            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-60"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            {activeAssignment.review?.decision === 'Changes Requested'
                              ? 'Resubmit Completed Work'
                              : 'Submit Completed Work'}
                          </button>
                        </div>
                      </form>
                    )}

                    {/* Completed banner for Intern */}
                    {!isAdmin && activeAssignment.status === 'Completed' && (
                      <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-800">
                        This task has been approved and completed.
                      </div>
                    )}

                    {/* Admin Controls: Approve / Request Changes */}
                    {isAdmin && (
                      <div className="space-y-3 border-t border-slate-200 pt-5">
                        <h3 className="text-sm font-semibold text-slate-900">Admin Review</h3>
                        <textarea
                          rows={3}
                          value={reviewComment}
                          onChange={(e) => setReviewComment(e.target.value)}
                          placeholder="Add approval notes or describe changes needed (changes return the task to In Progress)..."
                          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20"
                        />
                        <div className="flex flex-wrap items-center gap-2.5">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleReview('Approved')}
                            className="rounded-lg bg-emerald-700 px-4 py-2 text-xs font-medium text-white hover:bg-emerald-800 disabled:opacity-60"
                          >
                            Approve Completion
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleReview('Changes Requested')}
                            className="rounded-lg border border-amber-300 bg-amber-50 px-4 py-2 text-xs font-medium text-amber-800 hover:bg-amber-100 disabled:opacity-60"
                          >
                            Request Changes
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Submission History */}
                    <div className="border-t border-slate-200 pt-5">
                      <h3 className="text-xs font-medium text-slate-500 mb-3">
                        Submissions ({activeAssignment.submissions.length})
                      </h3>
                      {activeAssignment.submissions.length === 0 ? (
                        <p className="text-xs text-slate-500">No work submitted yet.</p>
                      ) : (
                        <div className="space-y-3">
                          {activeAssignment.submissions.map((sub) => (
                            <div
                              key={sub.id}
                              className="border-b border-slate-100 pb-3 last:border-b-0"
                            >
                              <p className="text-[11px] font-mono text-slate-500 tabular-nums">
                                {formatDateTime(sub.submittedAt)}
                              </p>
                              {sub.note && (
                                <p className="mt-1 text-sm text-slate-700 leading-relaxed whitespace-pre-wrap">
                                  {sub.note}
                                </p>
                              )}
                              {sub.attachments.length > 0 && (
                                <div className="mt-2 flex flex-wrap gap-2">
                                  {sub.attachments.map((att) => (
                                    <button
                                      key={att.id}
                                      type="button"
                                      onClick={() =>
                                        void handleDownload(att.id, att.originalName)
                                      }
                                      className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 px-2.5 py-1 text-xs text-slate-700 hover:bg-slate-50"
                                    >
                                      <Download className="h-3 w-3 text-slate-400" />
                                      <span className="max-w-[160px] truncate">
                                        {att.originalName}
                                      </span>
                                    </button>
                                  ))}
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Right 5 cols: Comments Thread */}
                  <div className="lg:col-span-5 flex flex-col border-t lg:border-t-0 lg:border-l border-slate-200 pt-5 lg:pt-0 lg:pl-6">
                    <h3 className="text-sm font-semibold text-slate-900 mb-3">
                      Comments ({activeAssignment.comments.length})
                    </h3>
                    <div className="flex-1 space-y-3 max-h-72 overflow-y-auto pr-1">
                      {activeAssignment.comments.length === 0 ? (
                        <p className="text-xs text-slate-500 py-4">
                          No comments yet. Use this thread for questions or quick updates.
                        </p>
                      ) : (
                        activeAssignment.comments.map((c) => (
                          <div
                            key={c.id}
                            className="border-b border-slate-100 pb-3 last:border-b-0"
                          >
                            <div className="flex items-center justify-between gap-2 text-xs">
                              <span className="font-medium text-slate-900">
                                {c.authorName}
                                <span className="text-slate-400 font-normal"> · {c.authorRole}</span>
                              </span>
                              <span className="text-[11px] font-mono text-slate-400 tabular-nums shrink-0">
                                {formatRelativeTime(c.createdAt)}
                              </span>
                            </div>
                            <p className="mt-1 text-sm text-slate-700 leading-relaxed whitespace-pre-wrap">
                              {c.body}
                            </p>
                          </div>
                        ))
                      )}
                    </div>

                    <form
                      onSubmit={handleComment}
                      className="mt-4 pt-3 border-t border-slate-200 flex gap-2"
                    >
                      <input
                        type="text"
                        value={commentBody}
                        onChange={(e) => setCommentBody(e.target.value)}
                        placeholder="Add a comment..."
                        className="flex-1 min-w-0 rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20"
                      />
                      <button
                        type="submit"
                        disabled={busy || !commentBody.trim()}
                        aria-label="Send comment"
                        className="inline-flex items-center justify-center rounded-lg bg-slate-900 px-3 py-2 text-white hover:bg-slate-800 disabled:opacity-50 shrink-0"
                      >
                        <Send className="h-3.5 w-3.5" />
                      </button>
                    </form>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
