import type {TaskPriority, TaskStatus} from '../types';

const STATUS_BADGE: Record<TaskStatus, {text: string; bg: string; border: string}> = {
  Assigned: {text: 'text-slate-700', bg: 'bg-slate-100', border: 'border-slate-200'},
  Viewed: {text: 'text-sky-700', bg: 'bg-sky-50', border: 'border-sky-200'},
  'In Progress': {text: 'text-blue-700', bg: 'bg-blue-50', border: 'border-blue-200'},
  'Awaiting Approval': {text: 'text-amber-700', bg: 'bg-amber-50', border: 'border-amber-200'},
  Completed: {text: 'text-emerald-700', bg: 'bg-emerald-50', border: 'border-emerald-200'},
};

const STATUS_TEXT_COLOR: Record<TaskStatus, string> = {
  Assigned: 'text-slate-700',
  Viewed: 'text-sky-700',
  'In Progress': 'text-blue-700',
  'Awaiting Approval': 'text-amber-700',
  Completed: 'text-emerald-700',
};

const PRIORITY_STYLE: Record<TaskPriority, string> = {
  Low: 'text-slate-600',
  Medium: 'text-amber-700',
  High: 'text-red-700',
};

export function StatusText({
  status,
  isOverdue = false,
}: {
  status: TaskStatus;
  isOverdue?: boolean;
}) {
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap shrink-0">
      <span className={STATUS_TEXT_COLOR[status] || 'text-slate-700'}>{status}</span>
      {isOverdue && (
        <>
          <span className="text-slate-300" aria-hidden="true">·</span>
          <span className="text-red-600 font-semibold">Overdue</span>
        </>
      )}
    </span>
  );
}

export function StatusBadge({
  status,
  isOverdue = false,
}: {
  status: TaskStatus;
  isOverdue?: boolean;
}) {
  const s = STATUS_BADGE[status] || STATUS_BADGE.Assigned;
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0">
      <span
        className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-semibold ${s.bg} ${s.border} ${s.text}`}
      >
        {status}
      </span>
      {isOverdue && (
        <span className="text-[11px] font-semibold text-red-600">Overdue</span>
      )}
    </span>
  );
}

export function PriorityText({priority}: {priority: TaskPriority}) {
  return (
    <span className={`text-xs font-medium whitespace-nowrap shrink-0 ${PRIORITY_STYLE[priority]}`}>
      {priority}
    </span>
  );
}

export function BrandLogo({
  compact = false,
  dark = false,
}: {
  compact?: boolean;
  dark?: boolean;
}) {
  return (
    <span className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0">
      <svg
        width="28"
        height="28"
        viewBox="0 0 32 32"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="shrink-0"
        aria-hidden="true"
      >
        <rect width="32" height="32" rx="8" fill={dark ? '#2563EB' : '#1D4ED8'} />
        <path
          d="M9.5 11.5H22.5M9.5 16.5H17.5M9.5 21.5H14.5"
          stroke="white"
          strokeWidth="2.4"
          strokeLinecap="round"
        />
        <circle cx="21.5" cy="20" r="3" fill="white" />
      </svg>
      {!compact && (
        <span
          className={`font-display text-sm font-bold tracking-tight ${
            dark ? 'text-white' : 'text-slate-900'
          }`}
        >
          Intern Notification System
        </span>
      )}
    </span>
  );
}

export function formatShortDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-US', {month: 'short', day: 'numeric', year: 'numeric'});
}

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function formatRelativeTime(iso: string | null | undefined): string {
  if (!iso) return 'Never';
  const ms = new Date(iso).getTime();
  if (Number.isNaN(ms)) return '—';
  const diffSec = Math.round((Date.now() - ms) / 1000);
  if (Math.abs(diffSec) < 60) return 'Just now';
  if (diffSec > 0) {
    const mins = Math.floor(diffSec / 60);
    if (mins < 60) return `${mins}m ago`;
    const hours = Math.floor(mins / 60);
    if (hours < 24) return `${hours}h ago`;
    const days = Math.floor(hours / 24);
    if (days < 14) return `${days}d ago`;
    return formatShortDate(iso);
  }
  const mins = Math.floor(Math.abs(diffSec) / 60);
  if (mins < 60) return `In ${mins}m`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `In ${hours}h`;
  const days = Math.floor(hours / 24);
  return `In ${days}d`;
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
