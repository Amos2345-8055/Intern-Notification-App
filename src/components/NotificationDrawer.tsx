import {Bell, CheckCheck, X} from 'lucide-react';
import {useSocket} from '../context/SocketContext';
import type {NotificationType} from '../types';
import {formatRelativeTime} from './StatusLabel';

interface NotificationDrawerProps {
  open: boolean;
  onClose: () => void;
  onOpenTask: (taskId: string) => void;
  onViewAll: () => void;
}

const TYPE_LABEL: Record<NotificationType, string> = {
  account_created: 'Account Created',
  account_activated: 'Account Activated',
  task_assigned: 'Assigned',
  task_updated: 'Task Updated',
  deadline_reminder: 'Deadline',
  feedback: 'Admin Feedback',
  announcement: 'Announcement',
  progress_update: 'Progress',
  submission: 'Awaiting Approval',
  status_changed: 'Status Changed',
  comment: 'Comment',
  overdue: 'Overdue Alert',
  system: 'System',
};

const TYPE_COLOR: Record<NotificationType, string> = {
  account_created: 'text-blue-700',
  account_activated: 'text-emerald-700',
  task_assigned: 'text-blue-700',
  task_updated: 'text-slate-600',
  deadline_reminder: 'text-amber-700',
  feedback: 'text-violet-700',
  announcement: 'text-slate-800',
  progress_update: 'text-blue-700',
  submission: 'text-amber-700',
  status_changed: 'text-sky-700',
  comment: 'text-slate-700',
  overdue: 'text-red-600',
  system: 'text-slate-600',
};

export function NotificationDrawer({
  open,
  onClose,
  onOpenTask,
  onViewAll,
}: NotificationDrawerProps) {
  const {notifications, unreadCount, markRead, markAllRead} = useSocket();

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div
        className="fixed inset-0 bg-slate-900/25 backdrop-blur-[1px]"
        onClick={onClose}
        aria-hidden="true"
      />
      <aside
        aria-label="Notifications"
        className="relative z-10 flex h-full w-full max-w-md flex-col bg-white border-l border-slate-200 shadow-xl"
      >
        <div className="flex items-center justify-between gap-4 border-b border-slate-200 px-5 py-4">
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-slate-900">Notifications</h2>
            <p className="text-xs text-slate-500 tabular-nums">
              {unreadCount} unread
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={() => void markAllRead()}
                className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-blue-700 hover:bg-blue-50 transition-colors whitespace-nowrap shrink-0"
              >
                <CheckCheck className="h-3.5 w-3.5" />
                Mark all read
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close notifications"
              className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 transition-colors"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
          {notifications.length === 0 ? (
            <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
              <Bell className="h-8 w-8 text-slate-300 mb-3" />
              <p className="text-sm font-medium text-slate-800">All caught up</p>
              <p className="mt-1 text-xs text-slate-500">
                Task assignments, progress updates, feedback, and deadline alerts will appear here in real time.
              </p>
            </div>
          ) : (
            notifications.slice(0, 30).map((item) => (
              <button
                key={item._id}
                type="button"
                onClick={() => {
                  if (!item.isRead) void markRead(item._id);
                  if (item.taskId) {
                    onOpenTask(item.taskId);
                    onClose();
                  }
                }}
                className={`w-full text-left px-5 py-4 transition-colors hover:bg-slate-50 ${
                  item.isRead ? 'bg-white' : 'bg-blue-50/40'
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className={`font-medium ${TYPE_COLOR[item.type]}`}>
                    {TYPE_LABEL[item.type]}
                    {!item.isRead && (
                      <span className="text-blue-700 font-semibold"> · Unread</span>
                    )}
                  </span>
                  <span className="text-slate-500 font-mono tabular-nums whitespace-nowrap shrink-0">
                    {formatRelativeTime(item.createdAt)}
                  </span>
                </div>
                <p
                  className={`mt-1 text-sm leading-snug ${
                    item.isRead ? 'font-normal text-slate-800' : 'font-semibold text-slate-900'
                  }`}
                >
                  {item.title}
                </p>
                <p className="mt-1 text-xs text-slate-600 leading-relaxed line-clamp-2">
                  {item.message}
                </p>
              </button>
            ))
          )}
        </div>

        <div className="border-t border-slate-200 px-5 py-3">
          <button
            type="button"
            onClick={() => {
              onViewAll();
              onClose();
            }}
            className="w-full rounded-lg border border-slate-200 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors"
          >
            View full notification history
          </button>
        </div>
      </aside>
    </div>
  );
}
