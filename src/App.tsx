/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {useCallback, useEffect, useState} from 'react';
import {apiRequest} from './api';
import {AnnouncementsView} from './components/AnnouncementsView';
import {AppShell} from './components/AppShell';
import {AuthView} from './components/AuthView';
import {DashboardView} from './components/DashboardView';
import {EmailLogsView} from './components/EmailLogsView';
import {InternDetailView} from './components/InternDetailView';
import {InternFormModal} from './components/InternFormModal';
import {InternsView} from './components/InternsView';
import {MyProfileView} from './components/MyProfileView';
import {NotificationsView} from './components/NotificationsView';
import {SettingsView} from './components/SettingsView';
import {TaskDetailModal} from './components/TaskDetailModal';
import {TaskFormModal, type TaskEmailSummary} from './components/TaskFormModal';
import {TaskHistoryView} from './components/TaskHistoryView';
import {TaskUpdatesView} from './components/TaskUpdatesView';
import {TasksView} from './components/TasksView';
import {AuthProvider, useAuth} from './context/AuthContext';
import {SocketProvider, useSocket} from './context/SocketContext';
import {ThemeProvider} from './context/ThemeContext';
import type {AppView, InternWithStats, TaskItem} from './types';

const ADMIN_ONLY_VIEWS = new Set<AppView>([
  'interns',
  'intern-detail',
  'email-logs',
  'settings',
  'announcements',
]);

const INTERN_ONLY_VIEWS = new Set<AppView>(['profile', 'task-updates']);

function Workspace() {
  const {user, loading} = useAuth();
  const {dataVersion, bumpDataVersion} = useSocket();

  const [activeView, setActiveView] = useState<AppView>('dashboard');
  const [selectedInternId, setSelectedInternId] = useState<string | null>(null);
  const [historyInternFilter, setHistoryInternFilter] = useState<string>('all');

  const [interns, setInterns] = useState<InternWithStats[]>([]);
  const [loadingInterns, setLoadingInterns] = useState(false);

  const [taskModalOpen, setTaskModalOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<TaskItem | null>(null);
  const [preselectedInternId, setPreselectedInternId] = useState<string | null>(null);

  const [detailTask, setDetailTask] = useState<TaskItem | null>(null);
  const [detailInternId, setDetailInternId] = useState<string | null>(null);

  const [internModalOpen, setInternModalOpen] = useState(false);
  const [editingIntern, setEditingIntern] = useState<InternWithStats | null>(null);
  const [bannerMessage, setBannerMessage] = useState('');

  const showBanner = useCallback((msg: string) => {
    setBannerMessage(msg);
    window.setTimeout(() => setBannerMessage(''), 6000);
  }, []);

  const isAdmin = user?.role === 'admin';

  const loadInterns = useCallback(async () => {
    if (!user || user.role !== 'admin') {
      setInterns([]);
      return;
    }
    setLoadingInterns(true);
    try {
      const res = await apiRequest<{interns: InternWithStats[]}>('/api/interns');
      setInterns(res.interns);
    } catch {
      // Handled gracefully
    } finally {
      setLoadingInterns(false);
    }
  }, [user]);

  useEffect(() => {
    void loadInterns();
  }, [loadInterns, dataVersion]);

  // Enforce strict role separation on views when switching accounts
  useEffect(() => {
    if (!user) return;
    if (user.role === 'intern' && ADMIN_ONLY_VIEWS.has(activeView)) {
      setActiveView('dashboard');
    } else if (user.role === 'admin' && INTERN_ONLY_VIEWS.has(activeView)) {
      setActiveView('dashboard');
    }
  }, [user, activeView]);

  const openTaskById = useCallback(
    async (taskId: string, internId?: string) => {
      try {
        const res = await apiRequest<{task: TaskItem}>(`/api/tasks/${encodeURIComponent(taskId)}`);
        setDetailInternId(internId ?? null);
        setDetailTask(res.task);
        // Refresh lists so automatic Assigned -> Viewed transition is reflected immediately
        if (user?.role === 'intern') {
          bumpDataVersion();
        }
      } catch {
        // Task may have been removed or user lacks permission
      }
    },
    [user?.role, bumpDataVersion],
  );

  // Open deep-linked task from email notifications (?task=<id>&portal=intern)
  useEffect(() => {
    if (!user) return;
    const url = new URL(window.location.href);
    const linkedTaskId = url.searchParams.get('task');
    if (!linkedTaskId) return;
    url.searchParams.delete('task');
    url.searchParams.delete('portal');
    window.history.replaceState({}, '', `${url.pathname}${url.search}${url.hash}`);
    setActiveView('dashboard');
    void openTaskById(linkedTaskId);
  }, [user, openTaskById]);

  const openCreateTask = useCallback((forInternId?: string) => {
    setEditingTask(null);
    setPreselectedInternId(forInternId ?? null);
    setTaskModalOpen(true);
  }, []);

  const handleDeleteTask = useCallback(
    async (taskId: string) => {
      await apiRequest(`/api/tasks/${encodeURIComponent(taskId)}`, {method: 'DELETE'});
      setDetailTask(null);
      bumpDataVersion();
    },
    [bumpDataVersion],
  );

  const handleNavigate = useCallback(
    (view: AppView) => {
      if (user?.role === 'intern' && ADMIN_ONLY_VIEWS.has(view)) {
        setActiveView('dashboard');
        return;
      }
      if (user?.role === 'admin' && INTERN_ONLY_VIEWS.has(view)) {
        setActiveView('dashboard');
        return;
      }
      if (view !== 'history') {
        setHistoryInternFilter('all');
      }
      setActiveView(view);
    },
    [user?.role],
  );

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <div className="text-sm font-medium text-slate-600">
          Loading Intern Notification System...
        </div>
      </div>
    );
  }

  if (!user) {
    return <AuthView />;
  }

  return (
    <AppShell
      activeView={activeView}
      onNavigate={handleNavigate}
      onCreateTask={() => openCreateTask()}
      onOpenTaskById={(taskId) => void openTaskById(taskId)}
    >
      {bannerMessage && (
        <div
          role="status"
          className="mb-5 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-800"
        >
          {bannerMessage}
        </div>
      )}

      {activeView === 'dashboard' && (
        <DashboardView
          onOpenTask={(taskId, internId) => void openTaskById(taskId, internId)}
          onNavigate={handleNavigate}
          onCreateIntern={() => {
            setEditingIntern(null);
            setInternModalOpen(true);
          }}
          onCreateTask={() => openCreateTask()}
          onViewIntern={(internId) => {
            setSelectedInternId(internId);
            setActiveView('intern-detail');
          }}
        />
      )}

      {activeView === 'tasks' && (
        <TasksView
          interns={interns}
          onOpenTask={(task, internId) => {
            // Route through GET /api/tasks/:id so Intern opening triggers Assigned -> Viewed
            void openTaskById(task._id, internId);
          }}
          onCreateTask={() => openCreateTask()}
        />
      )}

      {activeView === 'task-updates' && !isAdmin && (
        <TaskUpdatesView onOpenTask={(task) => void openTaskById(task._id)} />
      )}

      {activeView === 'history' && (
        <TaskHistoryView
          interns={interns}
          initialInternFilter={historyInternFilter}
          onOpenTask={(taskId, internId) => void openTaskById(taskId, internId)}
        />
      )}

      {activeView === 'profile' && !isAdmin && <MyProfileView />}

      {activeView === 'interns' && isAdmin && (
        <InternsView
          interns={interns}
          loading={loadingInterns}
          onAdd={() => {
            setEditingIntern(null);
            setInternModalOpen(true);
          }}
          onEdit={(intern) => {
            setEditingIntern(intern);
            setInternModalOpen(true);
          }}
          onViewDetails={(intern) => {
            setSelectedInternId(intern._id);
            setActiveView('intern-detail');
          }}
          onAssignTask={(internId) => openCreateTask(internId)}
          onViewHistory={(internId) => {
            setHistoryInternFilter(internId);
            setActiveView('history');
          }}
          onRefresh={() => {
            void loadInterns();
            bumpDataVersion();
          }}
        />
      )}

      {activeView === 'intern-detail' && isAdmin && selectedInternId && (
        <InternDetailView
          internId={selectedInternId}
          onBack={() => setActiveView('interns')}
          onAssignTask={(internId) => openCreateTask(internId)}
          onOpenTask={(taskId, internId) => void openTaskById(taskId, internId)}
        />
      )}

      {activeView === 'announcements' && isAdmin && <AnnouncementsView interns={interns} />}

      {activeView === 'notifications' && (
        <NotificationsView
          interns={interns}
          onOpenTask={(taskId) => void openTaskById(taskId)}
          onOpenEmailLogs={isAdmin ? () => handleNavigate('email-logs') : undefined}
        />
      )}

      {activeView === 'email-logs' && isAdmin && <EmailLogsView />}

      {activeView === 'settings' && isAdmin && <SettingsView />}

      {isAdmin && (
        <TaskFormModal
          open={taskModalOpen}
          task={editingTask}
          interns={interns}
          preselectedInternId={preselectedInternId}
          onClose={() => {
            setTaskModalOpen(false);
            setEditingTask(null);
            setPreselectedInternId(null);
          }}
          onSaved={(emailSummary?: TaskEmailSummary) => {
            bumpDataVersion();
            void loadInterns();
            if (editingTask) {
              showBanner('Task updated and assignees notified.');
            } else if (emailSummary?.sent && emailSummary.sent === emailSummary.total) {
              showBanner(
                `Task assigned and emailed to ${emailSummary.sent} intern(s) with a direct Intern Dashboard link.`,
              );
            } else if (emailSummary?.failed) {
              showBanner(
                `Task assigned, but Gmail delivery failed (${emailSummary.lastError || 'check App Password'}). See Email Logs.`,
              );
            } else if (emailSummary?.queued) {
              showBanner(
                'Task assigned and email logged in Email Logs with the Intern Dashboard link. Add SMTP_USER and SMTP_PASS in Settings → Secrets for live Gmail delivery.',
              );
            } else {
              showBanner('Task assigned successfully. Check Email Logs for email delivery status.');
            }
          }}
        />
      )}

      {isAdmin && (
        <InternFormModal
          open={internModalOpen}
          intern={editingIntern}
          onClose={() => {
            setInternModalOpen(false);
            setEditingIntern(null);
          }}
          onSaved={() => {
            void loadInterns();
            bumpDataVersion();
          }}
        />
      )}

      <TaskDetailModal
        task={detailTask}
        initialInternId={detailInternId}
        onClose={() => {
          setDetailTask(null);
          setDetailInternId(null);
        }}
        onUpdated={(updated) => {
          setDetailTask(updated);
          bumpDataVersion();
          void loadInterns();
        }}
        onEditTask={(task) => {
          setDetailTask(null);
          setEditingTask(task);
          setPreselectedInternId(null);
          setTaskModalOpen(true);
        }}
        onDeleteTask={handleDeleteTask}
      />
    </AppShell>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <SocketProvider>
          <Workspace />
        </SocketProvider>
      </AuthProvider>
    </ThemeProvider>
  );
}
