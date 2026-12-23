import {useState} from 'react';
import {Bell, CheckCheck, Megaphone} from 'lucide-react';
import {useAuth} from '../context/AuthContext';
import {useSocket} from '../context/SocketContext';
import type {InternWithStats, NotificationType} from '../types';
import {AnnouncementsView} from './AnnouncementsView';
import {formatDateTime} from './StatusLabel';

interface NotificationsViewProps {
  interns: InternWithStats[];
  onOpenTask: (taskId: string) => void;
  onOpenEmailLogs?: () => void;
}

const TYPE_LABEL: Record<NotificationType, string> = {
  account_created: 'Account Created',
  account_activated: 'Account Activated',
  task_assigned: 'Task Assigned',
  task_updated: 'Task Updated',
  deadline_reminder: 'Deadline Reminder',
  feedback: 'Admin Feedback',
  announcement: 'Announcement',
  progress_update: 'Progress Update',
  submission: 'Awaiting Approval',
  status_changed: 'Status Changed',
  comment: 'Comment',
  overdue: 'Overdue Alert',
  system: 'System',
};

export function NotificationsView({
  interns,
  onOpenTask,
  onOpenEmailLogs,
}: NotificationsViewProps) {
  const {user} = useAuth();
  const isAdmin = user?.role === 'admin';
  const {notifications, unreadCount, markRead, markAllRead} = useSocket();

  const [tab, setTab] = useState<'history' | 'announcements'>('history');
  const [filter, setFilter] = useState<'all' | 'unread'>('all');

  const displayed =
    filter === 'unread' ? notifications.filter((n) => !n.isRead) : notifications;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Notifications</h1>
          <p className="mt-1 text-sm text-slate-600">
            Real-time alert history ({unreadCount} unread).
          </p>
        </div>

        <div className="flex items-center gap-2">
          {isAdmin && onOpenEmailLogs && (
            <button
              type="button"
              onClick={onOpenEmailLogs}
              className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              Open Email Logs
            </button>
          )}
          {tab === 'history' && unreadCount > 0 && (
            <button
              type="button"
              onClick={() => void markAllRead()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-800 whitespace-nowrap shrink-0"
            >
              <CheckCheck className="h-3.5 w-3.5" />
              Mark all read
            </button>
          )}
        </div>
      </div>

      {/* Controls Row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
          <button
            type="button"
            onClick={() => setTab('history')}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              tab === 'history' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            Alerts ({notifications.length})
          </button>
          {isAdmin && (
            <button
              type="button"
              onClick={() => setTab('announcements')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                tab === 'announcements' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              <Megaphone className="h-3.5 w-3.5" />
              Announcements
            </button>
          )}
        </div>

        {tab === 'history' && (
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            <button
              type="button"
              onClick={() => setFilter('all')}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                filter === 'all' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              All
            </button>
            <button
              type="button"
              onClick={() => setFilter('unread')}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                filter === 'unread' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              Unread ({unreadCount})
            </button>
          </div>
        )}
      </div>

      {tab === 'announcements' && isAdmin ? (
        <AnnouncementsView interns={interns} />
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          {displayed.length === 0 ? (
            <div className="px-6 py-16 text-center">
              <Bell className="h-8 w-8 text-slate-300 mx-auto mb-3" />
              <p className="text-sm font-medium text-slate-800">
                {filter === 'unread' ? 'No unread notifications' : 'No notifications yet'}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Updates arrive automatically as accounts, tasks, and feedback change.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {displayed.map((n) => (
                <div
                  key={n._id}
                  className={`px-6 py-4 flex flex-wrap sm:flex-nowrap items-start justify-between gap-4 ${
                    n.isRead ? 'bg-white' : 'bg-blue-50/40'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      if (!n.isRead) void markRead(n._id);
                      if (n.taskId) onOpenTask(n.taskId);
                    }}
                    className="text-left min-w-0 flex-1"
                  >
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                      <span
                        className={
                          n.type === 'overdue'
                            ? 'text-red-600 font-semibold'
                            : 'text-slate-700 font-medium'
                        }
                      >
                        {TYPE_LABEL[n.type] || n.type}
                      </span>
                      {!n.isRead && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-blue-700 font-semibold">Unread</span>
                        </>
                      )}
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">{formatDateTime(n.createdAt)}</span>
                    </div>
                    <p
                      className={`mt-1 text-sm ${
                        n.isRead ? 'font-normal text-slate-800' : 'font-semibold text-slate-900'
                      }`}
                    >
                      {n.title}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-600 leading-relaxed">{n.message}</p>
                  </button>

                  {!n.isRead && (
                    <button
                      type="button"
                      onClick={() => void markRead(n._id)}
                      className="text-xs font-medium text-blue-700 hover:underline whitespace-nowrap shrink-0"
                    >
                      Mark read
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
