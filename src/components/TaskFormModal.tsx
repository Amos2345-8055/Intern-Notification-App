import {useEffect, useState, type FormEvent} from 'react';
import {AlertCircle, Paperclip, X} from 'lucide-react';
import {apiRequest} from '../api';
import type {InternWithStats, TaskItem, TaskPriority} from '../types';

export interface TaskEmailSummary {
  total: number;
  sent: number;
  queued: number;
  failed: number;
  lastError: string | null;
  dashboardUrl: string;
}

interface TaskFormModalProps {
  open: boolean;
  task: TaskItem | null;
  interns: InternWithStats[];
  preselectedInternId?: string | null;
  onClose: () => void;
  onSaved: (emailSummary?: TaskEmailSummary) => void;
}

function toDateInput(iso: string | null | undefined, offsetDays = 0): string {
  const d = iso ? new Date(iso) : new Date(Date.now() + offsetDays * 86400000);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function TaskFormModal({
  open,
  task,
  interns,
  preselectedInternId,
  onClose,
  onSaved,
}: TaskFormModalProps) {
  const isEditing = Boolean(task);
  const activeInterns = interns.filter((i) => i.isActive);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [instructions, setInstructions] = useState('');
  const [priority, setPriority] = useState<TaskPriority>('Medium');
  const [startDate, setStartDate] = useState(toDateInput(null, 0));
  const [deadline, setDeadline] = useState(toDateInput(null, 7));
  const [assigneeIds, setAssigneeIds] = useState<string[]>([]);
  const [files, setFiles] = useState<File[]>([]);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    setError('');
    setFiles([]);
    if (task) {
      setTitle(task.title);
      setDescription(task.description);
      setInstructions(task.instructions || '');
      setPriority(task.priority);
      setStartDate(toDateInput(task.startDate));
      setDeadline(toDateInput(task.deadline));
      setAssigneeIds(task.assignments.map((a) => a.internId));
    } else {
      setTitle('');
      setDescription('');
      setInstructions('');
      setPriority('Medium');
      setStartDate(toDateInput(null, 0));
      setDeadline(toDateInput(null, 7));
      setAssigneeIds(preselectedInternId ? [preselectedInternId] : []);
    }
  }, [open, task, preselectedInternId]);

  useEffect(() => {
    if (!open || task) return;
    if (assigneeIds.length === 0 && activeInterns.length === 1) {
      setAssigneeIds([activeInterns[0]._id]);
    }
  }, [open, task, activeInterns.length, assigneeIds.length]);

  if (!open) return null;

  function toggleAssignee(id: string) {
    setAssigneeIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');
    if (title.trim().length < 3) {
      setError('Task title must be at least 3 characters.');
      return;
    }
    if (!deadline) {
      setError('Please select a deadline date.');
      return;
    }
    if (assigneeIds.length === 0) {
      setError('Select at least one intern to assign this task.');
      return;
    }

    setSubmitting(true);
    try {
      const form = new FormData();
      form.append('title', title.trim());
      form.append('description', description.trim());
      form.append('instructions', instructions.trim());
      form.append('priority', priority);
      if (startDate) form.append('startDate', new Date(`${startDate}T09:00:00`).toISOString());
      form.append('deadline', new Date(`${deadline}T23:59:00`).toISOString());
      form.append('assigneeIds', JSON.stringify(assigneeIds));
      for (const file of files) {
        form.append('attachments', file);
      }

      if (isEditing && task) {
        await apiRequest(`/api/tasks/${encodeURIComponent(task._id)}`, {
          method: 'PATCH',
          body: form,
        });
        onSaved();
      } else {
        const res = await apiRequest<{task: TaskItem; emailSummary?: TaskEmailSummary}>(
          '/api/tasks',
          {
            method: 'POST',
            body: form,
          },
        );
        onSaved(res.emailSummary);
      }
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save task');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 px-4 py-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="task-form-title"
    >
      <div className="w-full max-w-2xl rounded-xl border border-slate-200 bg-white overflow-hidden max-h-[92vh] flex flex-col">
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-6 py-4 shrink-0">
          <div>
            <h2 id="task-form-title" className="text-base font-semibold text-slate-900">
              {isEditing ? `Edit Task (${task?.taskCode})` : 'Assign New Task'}
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Assigned interns are notified immediately by email and in-app notification.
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

        <form onSubmit={handleSubmit} className="p-6 space-y-4 overflow-y-auto">
          <div>
            <span className="block text-xs font-medium text-slate-700 mb-2">
              Select Intern(s)
            </span>
            {activeInterns.length === 0 ? (
              <div className="rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-800">
                No active interns available. Create an intern account in Intern Management first.
              </div>
            ) : (
              <div className="grid sm:grid-cols-2 gap-2 max-h-40 overflow-y-auto border border-slate-200 rounded-lg p-3 bg-slate-50/50">
                {activeInterns.map((intern) => {
                  const checked = assigneeIds.includes(intern._id);
                  return (
                    <label
                      key={intern._id}
                      className={`flex items-start gap-2.5 rounded-lg border px-3 py-2 cursor-pointer text-xs transition-colors ${
                        checked
                          ? 'border-blue-600 bg-blue-50 text-blue-900'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleAssignee(intern._id)}
                        className="mt-0.5 h-3.5 w-3.5 rounded border-slate-300 text-blue-700 focus:ring-blue-700"
                      />
                      <span className="min-w-0">
                        <span className="font-semibold block truncate">{intern.name}</span>
                        <span className="text-[11px] font-mono opacity-80 truncate block">
                          {intern.internCode} · {intern.email}
                        </span>
                      </span>
                    </label>
                  );
                })}
              </div>
            )}
          </div>

          <div>
            <label htmlFor="tf-title" className="block text-xs font-medium text-slate-700 mb-1.5">
              Task Title
            </label>
            <input
              id="tf-title"
              type="text"
              required
              minLength={3}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Build REST API validation middleware"
              className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20"
            />
          </div>

          <div>
            <label htmlFor="tf-desc" className="block text-xs font-medium text-slate-700 mb-1.5">
              Task Description
            </label>
            <textarea
              id="tf-desc"
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe deliverables, acceptance criteria, and context..."
              className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20"
            />
          </div>

          <div className="grid sm:grid-cols-3 gap-4">
            <div>
              <label htmlFor="tf-start" className="block text-xs font-medium text-slate-700 mb-1.5">
                Start Date
              </label>
              <input
                id="tf-start"
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20"
              />
            </div>
            <div>
              <label htmlFor="tf-deadline" className="block text-xs font-medium text-slate-700 mb-1.5">
                Deadline
              </label>
              <input
                id="tf-deadline"
                type="date"
                required
                value={deadline}
                onChange={(e) => setDeadline(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20"
              />
            </div>
            <div>
              <label htmlFor="tf-priority" className="block text-xs font-medium text-slate-700 mb-1.5">
                Priority
              </label>
              <select
                id="tf-priority"
                value={priority}
                onChange={(e) => setPriority(e.target.value as TaskPriority)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20"
              >
                <option value="Low">Low</option>
                <option value="Medium">Medium</option>
                <option value="High">High</option>
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="tf-instr" className="block text-xs font-medium text-slate-700 mb-1.5">
              Additional Instructions <span className="font-normal text-slate-400">(Admin Instructions)</span>
            </label>
            <textarea
              id="tf-instr"
              rows={2}
              value={instructions}
              onChange={(e) => setInstructions(e.target.value)}
              placeholder="Repository links, review guidelines, or submission format..."
              className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Attachments <span className="font-normal text-slate-400">(Optional, max 5 files, 5 MB each)</span>
            </label>
            <label className="inline-flex items-center gap-2 rounded-lg border border-dashed border-slate-300 bg-slate-50 px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer">
              <Paperclip className="h-3.5 w-3.5" />
              Choose files
              <input
                type="file"
                multiple
                className="sr-only"
                onChange={(e) => setFiles(Array.from(e.target.files || []).slice(0, 5))}
              />
            </label>
            {files.length > 0 && (
              <p className="mt-1.5 text-xs text-slate-600">
                Selected: {files.map((f) => f.name).join(', ')}
              </p>
            )}
          </div>

          {error && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700"
            >
              <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-lg bg-blue-700 px-4 py-2 text-xs font-medium text-white hover:bg-blue-800 disabled:opacity-60"
            >
              {submitting ? 'Saving...' : isEditing ? 'Save Changes' : 'Assign Task'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
