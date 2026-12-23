import {useCallback, useEffect, useState} from 'react';
import {LayoutGrid, List, Plus, Search, X} from 'lucide-react';
import {apiRequest} from '../api';
import {useAuth} from '../context/AuthContext';
import {useSocket} from '../context/SocketContext';
import type {InternWithStats, TaskItem} from '../types';
import {Avatar} from './Avatar';
import {PriorityText, StatusBadge, formatRelativeTime, formatShortDate} from './StatusLabel';

interface TasksViewProps {
  interns: InternWithStats[];
  onOpenTask: (task: TaskItem, internId?: string) => void;
  onCreateTask: () => void;
}

export function TasksView({interns, onOpenTask, onCreateTask}: TasksViewProps) {
  const {user} = useAuth();
  const {dataVersion} = useSocket();
  const isAdmin = user?.role === 'admin';

  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [layoutMode, setLayoutMode] = useState<'table' | 'cards'>(isAdmin ? 'table' : 'cards');

  const [q, setQ] = useState('');
  const [internId, setInternId] = useState('all');
  const [status, setStatus] = useState('all');
  const [priority, setPriority] = useState('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [sort, setSort] = useState('deadline_asc');

  const fetchTasks = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (q.trim()) params.set('q', q.trim());
      if (isAdmin && internId !== 'all') params.set('internId', internId);
      if (status !== 'all') params.set('status', status);
      if (priority !== 'all') params.set('priority', priority);
      if (dateFrom) params.set('dateFrom', dateFrom);
      if (dateTo) params.set('dateTo', dateTo);
      params.set('sort', sort);

      const res = await apiRequest<{tasks: TaskItem[]}>(`/api/tasks?${params.toString()}`);
      setTasks(res.tasks);
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load tasks');
    } finally {
      setLoading(false);
    }
  }, [q, isAdmin, internId, status, priority, dateFrom, dateTo, sort]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void fetchTasks();
    }, 150);
    return () => window.clearTimeout(timer);
  }, [fetchTasks, dataVersion]);

  const hasFilters =
    q.trim() !== '' ||
    internId !== 'all' ||
    status !== 'all' ||
    priority !== 'all' ||
    dateFrom !== '' ||
    dateTo !== '';

  function resetFilters() {
    setQ('');
    setInternId('all');
    setStatus('all');
    setPriority('all');
    setDateFrom('');
    setDateTo('');
    setSort('deadline_asc');
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            {isAdmin ? 'Task Management' : 'My Tasks'}
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            {isAdmin
              ? 'Assign, track, and review tasks across the 5-step workflow (Assigned → Viewed → In Progress → Awaiting Approval → Completed).'
              : 'View assigned tasks, read instructions, upload work, and submit for approval.'}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            <button
              type="button"
              onClick={() => setLayoutMode('table')}
              aria-label="Table view"
              className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors ${
                layoutMode === 'table'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <List className="h-3.5 w-3.5" />
              Table
            </button>
            <button
              type="button"
              onClick={() => setLayoutMode('cards')}
              aria-label="Cards view"
              className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors ${
                layoutMode === 'cards'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5" />
              Cards
            </button>
          </div>

          {isAdmin && (
            <button
              type="button"
              onClick={onCreateTask}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-800 whitespace-nowrap shrink-0"
            >
              <Plus className="h-3.5 w-3.5" />
              Assign Task
            </button>
          )}
        </div>
      </div>

      {/* Filter Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
        <div className="grid sm:grid-cols-2 lg:grid-cols-6 gap-3">
          <div className="sm:col-span-2 relative">
            <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search Task ID, title, description, or intern..."
              className="w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20"
            />
          </div>

          {isAdmin && (
            <select
              aria-label="Filter by intern"
              value={internId}
              onChange={(e) => setInternId(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20"
            >
              <option value="all">All interns</option>
              {interns.map((i) => (
                <option key={i._id} value={i._id}>
                  {i.name} ({i.internCode})
                </option>
              ))}
            </select>
          )}

          <select
            aria-label="Filter by status"
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20"
          >
            <option value="all">All statuses</option>
            <option value="Assigned">Assigned</option>
            <option value="Viewed">Viewed</option>
            <option value="In Progress">In Progress</option>
            <option value="Awaiting Approval">Awaiting Approval</option>
            <option value="Completed">Completed</option>
            {isAdmin && <option value="Overdue">Overdue (computed)</option>}
          </select>

          <select
            aria-label="Filter by priority"
            value={priority}
            onChange={(e) => setPriority(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20"
          >
            <option value="all">All priorities</option>
            <option value="High">High</option>
            <option value="Medium">Medium</option>
            <option value="Low">Low</option>
          </select>

          <select
            aria-label="Sort tasks"
            value={sort}
            onChange={(e) => setSort(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-700/20"
          >
            <option value="deadline_asc">Deadline: soonest</option>
            <option value="deadline_desc">Deadline: latest</option>
            <option value="priority_desc">Priority: highest</option>
            <option value="updated_desc">Recently updated</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
            <span>Deadline range:</span>
            <input
              type="date"
              aria-label="Deadline from"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="rounded-md border border-slate-300 px-2.5 py-1 text-xs font-mono text-slate-800"
            />
            <span className="text-slate-400">to</span>
            <input
              type="date"
              aria-label="Deadline to"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="rounded-md border border-slate-300 px-2.5 py-1 text-xs font-mono text-slate-800"
            />
          </div>

          {hasFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900"
            >
              <X className="h-3.5 w-3.5" />
              Clear filters
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* Task Results */}
      {loading ? (
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
          {Array.from({length: 5}).map((_, i) => (
            <div key={i} className="h-12 rounded-lg bg-slate-100 animate-pulse" />
          ))}
        </div>
      ) : tasks.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl px-6 py-16 text-center">
          <p className="text-sm font-medium text-slate-800">No tasks match your view</p>
          <p className="mt-1 text-xs text-slate-500">
            {hasFilters
              ? 'Try clearing your search or adjusting filter selections.'
              : isAdmin
                ? 'Create your first task and assign it to one or more interns.'
                : 'You currently have no assigned tasks.'}
          </p>
          {isAdmin && !hasFilters && (
            <button
              type="button"
              onClick={onCreateTask}
              className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-4 py-2 text-xs font-medium text-white hover:bg-blue-800"
            >
              <Plus className="h-3.5 w-3.5" />
              Assign first task
            </button>
          )}
        </div>
      ) : layoutMode === 'cards' ? (
        <div className="grid md:grid-cols-2 gap-4">
          {tasks.map((task) => {
            const primary = task.assignments[0];
            return (
              <button
                key={task._id}
                type="button"
                onClick={() => onOpenTask(task, primary?.internId)}
                className="text-left bg-white border border-slate-200 rounded-xl p-5 hover:border-blue-300 transition-colors flex flex-col gap-3"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <span className="font-mono text-[11px] font-semibold text-blue-700">
                      {task.taskCode}
                    </span>
                    <h3 className="mt-0.5 text-sm font-semibold text-slate-900 line-clamp-1">
                      {task.title}
                    </h3>
                  </div>
                  {primary && (
                    <StatusBadge status={primary.status} isOverdue={task.hasOverdue} />
                  )}
                </div>

                <p className="text-xs text-slate-600 line-clamp-2 leading-relaxed">
                  {task.description || 'No description provided.'}
                </p>

                {task.instructions && (
                  <p className="text-[11px] text-slate-500 bg-slate-50 border border-slate-100 rounded-lg px-2.5 py-1.5 line-clamp-1">
                    Instructions: {task.instructions}
                  </p>
                )}

                <div className="space-y-1.5 pt-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-500">Progress</span>
                    <span className="font-mono font-semibold text-slate-800 tabular-nums">
                      {task.avgProgress}%
                    </span>
                  </div>
                  <div className="h-1.5 rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className={`h-full ${
                        task.hasOverdue
                          ? 'bg-red-600'
                          : task.avgProgress === 100
                            ? 'bg-emerald-600'
                            : 'bg-blue-600'
                      }`}
                      style={{width: `${task.avgProgress}%`}}
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 text-xs text-slate-500">
                  <div className="flex items-center gap-2">
                    <PriorityText priority={task.priority} />
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">
                      Start {formatShortDate(task.startDate)}
                    </span>
                  </div>
                  <span
                    className={`font-mono tabular-nums ${
                      task.hasOverdue ? 'text-red-600 font-semibold' : 'text-slate-600'
                    }`}
                  >
                    Due {formatShortDate(task.deadline)}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                  <th className="py-3 px-6">Task ID</th>
                  <th className="py-3 px-4">Task</th>
                  {isAdmin && <th className="py-3 px-4">Assignees</th>}
                  <th className="py-3 px-4">Priority</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Progress</th>
                  <th className="py-3 px-4">Start Date</th>
                  <th className="py-3 px-6 text-right">Deadline</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {tasks.map((task) => {
                  const primary = task.assignments[0];
                  const latestUpdated = task.assignments.reduce(
                    (max, a) =>
                      new Date(a.lastUpdatedAt).getTime() > new Date(max).getTime()
                        ? a.lastUpdatedAt
                        : max,
                    task.updatedAt,
                  );

                  return (
                    <tr
                      key={task._id}
                      onClick={() => onOpenTask(task, primary?.internId)}
                      className="hover:bg-slate-50/80 cursor-pointer transition-colors"
                    >
                      <td className="py-3.5 px-6 font-mono text-xs font-semibold text-blue-700 whitespace-nowrap">
                        {task.taskCode}
                      </td>
                      <td className="py-3.5 px-4 max-w-sm">
                        <p className="font-medium text-slate-900 truncate">{task.title}</p>
                        <p className="mt-0.5 text-xs text-slate-500 truncate">
                          Updated {formatRelativeTime(latestUpdated)}
                          {task.attachments.length > 0 &&
                            ` · ${task.attachments.length} file${task.attachments.length === 1 ? '' : 's'}`}
                        </p>
                      </td>

                      {isAdmin && (
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <div className="flex items-center gap-2">
                            <div className="flex -space-x-2">
                              {task.assignments.slice(0, 3).map((a) => (
                                <Avatar key={a.internId} name={a.internName} size="xs" />
                              ))}
                            </div>
                            <span className="text-xs text-slate-700">
                              {task.assignments.length === 1
                                ? task.assignments[0].internName
                                : `${task.assignments.length} interns`}
                            </span>
                          </div>
                        </td>
                      )}

                      <td className="py-3.5 px-4">
                        <PriorityText priority={task.priority} />
                      </td>

                      <td className="py-3.5 px-4">
                        {primary ? (
                          <StatusBadge status={primary.status} isOverdue={task.hasOverdue} />
                        ) : (
                          '—'
                        )}
                      </td>

                      <td className="py-3.5 px-4 min-w-[130px]">
                        <div className="flex items-center gap-2">
                          <div className="h-1.5 flex-1 rounded-full bg-slate-100 overflow-hidden">
                            <div
                              className={`h-full ${
                                task.hasOverdue ? 'bg-red-600' : 'bg-blue-600'
                              }`}
                              style={{width: `${task.avgProgress}%`}}
                            />
                          </div>
                          <span className="font-mono text-xs text-slate-700 tabular-nums w-9 text-right">
                            {task.avgProgress}%
                          </span>
                        </div>
                      </td>

                      <td className="py-3.5 px-4 font-mono text-xs text-slate-500 tabular-nums whitespace-nowrap">
                        {formatShortDate(task.startDate)}
                      </td>

                      <td className="py-3.5 px-6 text-right font-mono text-xs tabular-nums whitespace-nowrap">
                        <span
                          className={
                            task.hasOverdue ? 'text-red-600 font-semibold' : 'text-slate-600'
                          }
                        >
                          {formatShortDate(task.deadline)}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
