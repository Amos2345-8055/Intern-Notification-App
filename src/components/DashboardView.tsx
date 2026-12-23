import {useEffect, useState} from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ArrowRight,
  Bell,
  Clock,
  FilePlus2,
  Megaphone,
  UserPlus,
} from 'lucide-react';
import {apiRequest} from '../api';
import {useAuth} from '../context/AuthContext';
import {useSocket} from '../context/SocketContext';
import type {
  AppView,
  DashboardSummary,
  TaskStatus,
} from '../types';
import {Avatar} from './Avatar';
import {
  PriorityText,
  StatusBadge,
  formatDateTime,
  formatRelativeTime,
  formatShortDate,
} from './StatusLabel';

interface DashboardViewProps {
  onOpenTask: (taskId: string, internId?: string) => void;
  onNavigate: (view: AppView) => void;
  onCreateIntern: () => void;
  onCreateTask: () => void;
  onViewIntern: (internId: string) => void;
}

const KNOWN_STATUSES = new Set<string>([
  'Assigned',
  'Viewed',
  'In Progress',
  'Awaiting Approval',
  'Completed',
]);

export function DashboardView({
  onOpenTask,
  onNavigate,
  onCreateIntern,
  onCreateTask,
  onViewIntern,
}: DashboardViewProps) {
  const {user} = useAuth();
  const {dataVersion} = useSocket();
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const res = await apiRequest<DashboardSummary>('/api/dashboard/summary');
        if (active) {
          setSummary(res);
          setError('');
        }
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : 'Unable to load dashboard');
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [dataVersion]);

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {Array.from({length: 8}).map((_, i) => (
            <div key={i} className="h-24 rounded-xl bg-white border border-slate-200 animate-pulse" />
          ))}
        </div>
        <div className="h-72 rounded-xl bg-white border border-slate-200 animate-pulse" />
      </div>
    );
  }

  if (error || !summary) {
    return (
      <div className="rounded-xl bg-white border border-red-200 p-6 text-sm text-red-700">
        {error || 'Dashboard data unavailable.'}
      </div>
    );
  }

  // ------------------------------------------------------------------
  // INTERN DASHBOARD
  // ------------------------------------------------------------------
  if (summary.role === 'intern') {
    const kpis = [
      {label: 'Assigned', value: summary.counts.totalTasks, tone: 'text-slate-900'},
      {label: 'Pending', value: summary.counts.pending, tone: 'text-sky-700'},
      {label: 'In Progress', value: summary.counts.inProgress, tone: 'text-blue-700'},
      {label: 'Awaiting Approval', value: summary.counts.awaitingApproval, tone: 'text-amber-700'},
      {label: 'Completed', value: summary.counts.completed, tone: 'text-emerald-700'},
    ];

    const progressTotal = summary.counts.totalTasks || 1;
    const progressSegments = [
      {label: 'Completed', count: summary.counts.completed, color: 'bg-emerald-600'},
      {label: 'Awaiting Approval', count: summary.counts.awaitingApproval, color: 'bg-amber-500'},
      {label: 'In Progress', count: summary.counts.inProgress, color: 'bg-blue-600'},
      {label: 'Viewed', count: summary.counts.viewed, color: 'bg-sky-500'},
      {label: 'Assigned', count: summary.counts.assigned, color: 'bg-slate-400'},
    ];

    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
                Welcome back, {user?.name.split(' ')[0]}
              </h1>
              {user?.internCode && (
                <span className="rounded-md border border-blue-200 bg-blue-50 px-2 py-0.5 font-mono text-xs font-semibold text-blue-700">
                  {user.internCode}
                </span>
              )}
            </div>
            <p className="mt-1 text-sm text-slate-600">
              {user?.collegeName ? `${user.collegeName} · ` : ''}
              Average task completion:{' '}
              <span className="font-mono font-semibold text-slate-900 tabular-nums">
                {summary.counts.avgProgress}%
              </span>
              {summary.counts.overdue > 0 && (
                <>
                  {' '}·{' '}
                  <span className="font-semibold text-red-600">
                    {summary.counts.overdue} overdue
                  </span>
                </>
              )}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onNavigate('task-updates')}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-800 whitespace-nowrap shrink-0"
            >
              Update Task Progress
            </button>
            <button
              type="button"
              onClick={() => onNavigate('tasks')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              View All Tasks
            </button>
          </div>
        </div>

        {/* 5 KPI Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
          {kpis.map((item) => (
            <div key={item.label} className="bg-white border border-slate-200 rounded-xl px-5 py-4">
              <p className="text-xs font-medium text-slate-500">{item.label}</p>
              <p className={`mt-1.5 font-mono text-2xl font-semibold tabular-nums ${item.tone}`}>
                {item.value}
              </p>
            </div>
          ))}
        </div>

        {/* Task Progress Overview */}
        <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-slate-900">Task Progress Overview</h2>
            <span className="font-mono text-xs font-semibold text-slate-700 tabular-nums">
              {summary.counts.avgProgress}% overall
            </span>
          </div>
          <div className="h-2.5 w-full rounded-full bg-slate-100 overflow-hidden flex">
            {summary.counts.totalTasks > 0 &&
              progressSegments.map((seg) =>
                seg.count > 0 ? (
                  <div
                    key={seg.label}
                    className={`h-full ${seg.color}`}
                    style={{width: `${(seg.count / progressTotal) * 100}%`}}
                    title={`${seg.label}: ${seg.count}`}
                  />
                ) : null,
              )}
          </div>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs text-slate-600">
            {progressSegments.map((seg) => (
              <span key={seg.label} className="inline-flex items-center gap-1.5">
                <span className={`h-2 w-2 rounded-full ${seg.color}`} aria-hidden="true" />
                <span>{seg.label}:</span>
                <span className="font-mono font-semibold text-slate-900 tabular-nums">
                  {seg.count}
                </span>
              </span>
            ))}
          </div>
        </section>

        {/* Recent Tasks + Upcoming Deadlines */}
        <div className="grid lg:grid-cols-12 gap-6">
          <section className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
              <h2 className="text-sm font-semibold text-slate-900">Recent Tasks</h2>
              <button
                type="button"
                onClick={() => onNavigate('tasks')}
                className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:underline whitespace-nowrap shrink-0"
              >
                All tasks
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
            {summary.recentTasks.length === 0 ? (
              <div className="px-6 py-12 text-center text-sm text-slate-500">
                No tasks assigned yet. New tasks from your administrator will appear here.
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {summary.recentTasks.map((task) => (
                  <button
                    key={task.taskId}
                    type="button"
                    onClick={() => onOpenTask(task.taskId)}
                    className="w-full text-left px-6 py-3.5 hover:bg-slate-50 transition-colors flex flex-wrap items-center justify-between gap-3"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-[11px] font-medium text-slate-500">
                          {task.taskCode}
                        </span>
                        <span className="text-sm font-semibold text-slate-900 truncate">
                          {task.title}
                        </span>
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                        <StatusBadge status={task.status} isOverdue={task.isOverdue} />
                        <span aria-hidden="true">·</span>
                        <PriorityText priority={task.priority} />
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">
                          Due {formatShortDate(task.deadline)}
                        </span>
                      </div>
                    </div>
                    <span className="font-mono text-xs font-semibold text-slate-800 tabular-nums shrink-0">
                      {task.progress}%
                    </span>
                  </button>
                ))}
              </div>
            )}
          </section>

          <section className="lg:col-span-5 bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
              <h2 className="text-sm font-semibold text-slate-900 inline-flex items-center gap-1.5">
                <Clock className="h-4 w-4 text-slate-500" />
                Upcoming Deadlines
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('task-updates')}
                className="text-xs font-medium text-blue-700 hover:underline whitespace-nowrap shrink-0"
              >
                Update
              </button>
            </div>
            {summary.upcomingDeadlines.length === 0 ? (
              <div className="px-6 py-12 text-center text-sm text-slate-500">
                No pending deadlines right now.
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {summary.upcomingDeadlines.map((item) => (
                  <button
                    key={item.taskId}
                    type="button"
                    onClick={() => onOpenTask(item.taskId)}
                    className="w-full text-left px-6 py-3.5 hover:bg-slate-50 transition-colors flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-900 truncate">{item.title}</p>
                      <div className="mt-1 flex items-center gap-2 text-xs text-slate-500">
                        <PriorityText priority={item.priority} />
                        <span aria-hidden="true">·</span>
                        <span
                          className={`font-mono tabular-nums ${
                            item.isOverdue ? 'text-red-600 font-semibold' : 'text-slate-600'
                          }`}
                        >
                          {item.isOverdue ? 'Overdue · ' : ''}
                          {formatShortDate(item.deadline)}
                        </span>
                      </div>
                    </div>
                    <span className="font-mono text-xs font-semibold text-slate-700 tabular-nums shrink-0">
                      {item.progress}%
                    </span>
                  </button>
                ))}
              </div>
            )}
          </section>
        </div>

        {/* Recent Notifications */}
        <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
            <h2 className="text-sm font-semibold text-slate-900 inline-flex items-center gap-1.5">
              <Bell className="h-4 w-4 text-slate-500" />
              Recent Notifications
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('notifications')}
              className="text-xs font-medium text-blue-700 hover:underline whitespace-nowrap shrink-0"
            >
              View all
            </button>
          </div>
          {summary.recentNotifications.length === 0 ? (
            <div className="px-6 py-10 text-center text-sm text-slate-500">
              No notifications yet.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {summary.recentNotifications.map((n) => (
                <div key={n._id} className="px-6 py-3.5 flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-slate-900">{n.title}</p>
                    <p className="mt-0.5 text-xs text-slate-600 line-clamp-2">{n.message}</p>
                  </div>
                  <span className="font-mono text-[11px] text-slate-500 tabular-nums whitespace-nowrap shrink-0">
                    {formatRelativeTime(n.createdAt)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    );
  }

  // ------------------------------------------------------------------
  // ADMIN DASHBOARD
  // ------------------------------------------------------------------
  const adminKpis = [
    {label: 'Total Interns', value: summary.counts.totalInterns, tone: 'text-slate-900'},
    {label: 'Active Interns', value: summary.counts.activeInterns, tone: 'text-emerald-700'},
    {label: 'Inactive Interns', value: summary.counts.inactiveInterns, tone: 'text-slate-600'},
    {label: 'Total Assigned Tasks', value: summary.counts.totalAssignments, tone: 'text-slate-900'},
    {label: 'Pending Tasks', value: summary.counts.pending, tone: 'text-sky-700'},
    {label: 'In Progress Tasks', value: summary.counts.inProgress, tone: 'text-blue-700'},
    {label: 'Awaiting Approval', value: summary.counts.awaitingApproval, tone: 'text-amber-700'},
    {label: 'Completed Tasks', value: summary.counts.completed, tone: 'text-emerald-700'},
  ];

  const statusChartData = [
    {name: 'Assigned', count: summary.counts.assigned, color: '#64748b'},
    {name: 'Viewed', count: summary.counts.viewed, color: '#0284c7'},
    {name: 'In Progress', count: summary.counts.inProgress, color: '#2563eb'},
    {name: 'Awaiting Appr.', count: summary.counts.awaitingApproval, color: '#d97706'},
    {name: 'Completed', count: summary.counts.completed, color: '#16a34a'},
    {name: 'Overdue', count: summary.counts.overdue, color: '#dc2626'},
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Admin Dashboard
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            {summary.counts.activeInterns} active interns · {summary.counts.awaitingApproval} awaiting approval ·{' '}
            <span className="font-mono tabular-nums">{summary.counts.avgProgress}%</span> average completion
            {summary.counts.overdue > 0 && (
              <>
                {' '}·{' '}
                <span className="font-semibold text-red-600">{summary.counts.overdue} overdue</span>
              </>
            )}
          </p>
        </div>

        {/* Quick Actions */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onCreateIntern}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3 py-2 text-xs font-medium text-white hover:bg-blue-800 whitespace-nowrap shrink-0"
          >
            <UserPlus className="h-3.5 w-3.5" />
            Create Intern
          </button>
          <button
            type="button"
            onClick={onCreateTask}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            <FilePlus2 className="h-3.5 w-3.5" />
            Assign Task
          </button>
          <button
            type="button"
            onClick={() => onNavigate('announcements')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            <Megaphone className="h-3.5 w-3.5" />
            Announcement
          </button>
        </div>
      </div>

      {/* 8 Statistic Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {adminKpis.map((item) => (
          <div key={item.label} className="bg-white border border-slate-200 rounded-xl px-5 py-4">
            <p className="text-xs font-medium text-slate-500">{item.label}</p>
            <p className={`mt-1.5 font-mono text-2xl font-semibold tabular-nums ${item.tone}`}>
              {item.value}
            </p>
          </div>
        ))}
      </div>

      {/* Task Status Overview + Review Queue */}
      <div className="grid lg:grid-cols-12 gap-6 items-stretch">
        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 flex flex-col">
          <div className="flex items-center justify-between mb-5">
            <h2 className="text-sm font-semibold text-slate-900">Task Status Overview</h2>
            <span className="text-xs text-slate-500">Live counts</span>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={statusChartData} margin={{top: 8, right: 8, left: -20, bottom: 0}}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis
                  dataKey="name"
                  tick={{fontSize: 11, fill: '#475569'}}
                  axisLine={{stroke: '#e2e8f0'}}
                  tickLine={false}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{fontSize: 11, fill: '#64748b'}}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  cursor={{fill: '#f1f5f9'}}
                  contentStyle={{
                    borderRadius: '8px',
                    border: '1px solid #e2e8f0',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="count" radius={[4, 4, 0, 0]} maxBarSize={44}>
                  {statusChartData.map((entry) => (
                    <Cell key={entry.name} fill={entry.color} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="lg:col-span-5 bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col">
          <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
            <h2 className="text-sm font-semibold text-slate-900">Awaiting Approval</h2>
            <button
              type="button"
              onClick={() => onNavigate('tasks')}
              className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:underline whitespace-nowrap shrink-0"
            >
              All tasks
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
          {summary.reviewQueue.length === 0 ? (
            <div className="flex-1 flex items-center justify-center px-6 py-12 text-center text-sm text-slate-500">
              No submissions waiting for approval.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {summary.reviewQueue.map((item) => (
                <button
                  key={`${item.taskId}-${item.internId}`}
                  type="button"
                  onClick={() => onOpenTask(item.taskId, item.internId)}
                  className="w-full text-left px-6 py-3.5 hover:bg-slate-50 transition-colors flex items-center gap-3"
                >
                  <Avatar name={item.internName} size="sm" />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-slate-900 truncate">
                      {item.taskTitle}
                    </p>
                    <p className="text-xs text-slate-500 truncate">
                      <span className="font-mono">{item.taskCode}</span> · {item.internName} ·{' '}
                      {formatRelativeTime(item.submittedAt)}
                    </p>
                  </div>
                  <span className="text-xs font-semibold text-amber-700 shrink-0">Review</span>
                </button>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Recent Interns + Recent Task Activities */}
      <div className="grid lg:grid-cols-12 gap-6">
        <section className="lg:col-span-6 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
            <h2 className="text-sm font-semibold text-slate-900">Recent Interns</h2>
            <button
              type="button"
              onClick={() => onNavigate('interns')}
              className="text-xs font-medium text-blue-700 hover:underline whitespace-nowrap shrink-0"
            >
              Manage interns
            </button>
          </div>
          {summary.recentInterns.length === 0 ? (
            <div className="px-6 py-12 text-center text-sm text-slate-500">
              No interns added yet. Click <strong>Create Intern</strong> to add your first intern.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {summary.recentInterns.map((intern) => (
                <button
                  key={intern._id}
                  type="button"
                  onClick={() => onViewIntern(intern._id)}
                  className="w-full text-left px-6 py-3.5 hover:bg-slate-50/80 transition-colors flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <Avatar name={intern.name} size="sm" />
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <p className="text-sm font-medium text-slate-900 truncate">
                          {intern.name}
                        </p>
                        <span className="font-mono text-[11px] font-semibold text-blue-700 shrink-0">
                          {intern.internCode}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 truncate">
                        {intern.collegeName || intern.email}
                      </p>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <span
                      className={`text-xs font-semibold ${
                        intern.isActive ? 'text-emerald-700' : 'text-slate-500'
                      }`}
                    >
                      {intern.isActive ? 'Active' : 'Inactive'}
                    </span>
                    <p className="font-mono text-[11px] text-slate-500 tabular-nums">
                      {intern.avgProgress}% avg
                    </p>
                  </div>
                </button>
              ))}
            </div>
          )}
        </section>

        <section className="lg:col-span-6 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
            <h2 className="text-sm font-semibold text-slate-900">Recent Task Activities</h2>
            <button
              type="button"
              onClick={() => onNavigate('history')}
              className="text-xs font-medium text-blue-700 hover:underline whitespace-nowrap shrink-0"
            >
              Full history
            </button>
          </div>
          {summary.recentActivities.length === 0 ? (
            <div className="px-6 py-12 text-center text-sm text-slate-500">
              No task activity recorded yet.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {summary.recentActivities.slice(0, 6).map((act) => (
                <button
                  key={act._id}
                  type="button"
                  onClick={() => onOpenTask(act.taskId, act.internId)}
                  className="w-full text-left px-6 py-3.5 hover:bg-slate-50/80 transition-colors"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5 text-xs">
                        <span className="font-mono text-slate-500">{act.taskCode}</span>
                        <span className="font-semibold text-slate-900 truncate">
                          {act.taskTitle}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-600">
                        <span>{act.updatedByName}</span>
                        <span aria-hidden="true">→</span>
                        {KNOWN_STATUSES.has(act.newStatus) ? (
                          <StatusBadge status={act.newStatus as TaskStatus} />
                        ) : (
                          <span className="font-medium text-slate-800">{act.newStatus}</span>
                        )}
                      </div>
                    </div>
                    <span className="font-mono text-[11px] text-slate-500 tabular-nums whitespace-nowrap shrink-0">
                      {formatDateTime(act.createdAt)}
                    </span>
                  </div>
                </button>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Recent Notifications + Overdue & Due Soon */}
      <div className="grid lg:grid-cols-12 gap-6">
        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
            <h2 className="text-sm font-semibold text-slate-900 inline-flex items-center gap-1.5">
              <Bell className="h-4 w-4 text-slate-500" />
              Recent Notifications
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('notifications')}
              className="text-xs font-medium text-blue-700 hover:underline whitespace-nowrap shrink-0"
            >
              View all
            </button>
          </div>
          {summary.recentNotifications.length === 0 ? (
            <div className="px-6 py-10 text-center text-sm text-slate-500">
              No notifications yet.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {summary.recentNotifications.map((n) => (
                <div key={n._id} className="px-6 py-3.5 flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900">{n.title}</p>
                    <p className="mt-0.5 text-xs text-slate-600 line-clamp-2">{n.message}</p>
                  </div>
                  <span className="font-mono text-[11px] text-slate-500 tabular-nums whitespace-nowrap shrink-0">
                    {formatRelativeTime(n.createdAt)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="lg:col-span-5 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200">
            <h2 className="text-sm font-semibold text-slate-900">Overdue & Due Soon</h2>
          </div>
          {summary.upcomingDeadlines.length === 0 ? (
            <div className="px-6 py-10 text-center text-sm text-slate-500">
              No urgent or overdue deadlines.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {summary.upcomingDeadlines.map((item) => (
                <button
                  key={item.taskId}
                  type="button"
                  onClick={() => onOpenTask(item.taskId)}
                  className="w-full text-left px-6 py-3.5 hover:bg-slate-50 transition-colors flex items-center justify-between gap-4"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900 truncate">{item.title}</p>
                    <div className="mt-1 flex items-center gap-2 text-xs text-slate-500">
                      <PriorityText priority={item.priority} />
                      <span aria-hidden="true">·</span>
                      <span
                        className={`font-mono tabular-nums ${
                          item.isOverdue ? 'text-red-600 font-semibold' : 'text-amber-700'
                        }`}
                      >
                        {item.isOverdue ? 'Overdue · ' : ''}
                        {formatShortDate(item.deadline)}
                      </span>
                    </div>
                  </div>
                  <span className="font-mono text-xs font-semibold text-slate-700 tabular-nums shrink-0">
                    {item.avgProgress}%
                  </span>
                </button>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
