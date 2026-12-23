import {useState, type ReactNode} from 'react';
import {
  Bell,
  CheckSquare,
  ClipboardEdit,
  History,
  LayoutDashboard,
  LogOut,
  Mail,
  Menu,
  Moon,
  Plus,
  Settings,
  Sun,
  UserCircle,
  Users,
  X,
} from 'lucide-react';
import {useAuth} from '../context/AuthContext';
import {useSocket} from '../context/SocketContext';
import {useTheme} from '../context/ThemeContext';
import type {AppView} from '../types';
import {Avatar} from './Avatar';
import {NotificationDrawer} from './NotificationDrawer';
import {BrandLogo} from './StatusLabel';

interface AppShellProps {
  activeView: AppView;
  onNavigate: (view: AppView) => void;
  onCreateTask: () => void;
  onOpenTaskById: (taskId: string) => void;
  children: ReactNode;
}

const VIEW_TITLES: Record<AppView, string> = {
  dashboard: 'Dashboard',
  interns: 'Intern Management',
  'intern-detail': 'Intern Details',
  tasks: 'Task Management',
  'task-updates': 'Task Updates',
  history: 'Task History',
  profile: 'My Profile',
  announcements: 'Announcements',
  notifications: 'Notifications',
  'email-logs': 'Email Logs',
  settings: 'Settings',
};

export function AppShell({
  activeView,
  onNavigate,
  onCreateTask,
  onOpenTaskById,
  children,
}: AppShellProps) {
  const {user, logout} = useAuth();
  const {unreadCount, latestToast, dismissToast, markRead} = useSocket();
  const {isDark, toggleTheme} = useTheme();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const isAdmin = user?.role === 'admin';

  const navItems: Array<{id: AppView; label: string; icon: typeof LayoutDashboard}> = isAdmin
    ? [
        {id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard},
        {id: 'interns', label: 'Intern Management', icon: Users},
        {id: 'tasks', label: 'Task Management', icon: CheckSquare},
        {id: 'history', label: 'Task History', icon: History},
        {id: 'notifications', label: 'Notifications', icon: Bell},
        {id: 'email-logs', label: 'Email Logs', icon: Mail},
        {id: 'settings', label: 'Settings', icon: Settings},
      ]
    : [
        {id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard},
        {id: 'profile', label: 'My Profile', icon: UserCircle},
        {id: 'tasks', label: 'My Tasks', icon: CheckSquare},
        {id: 'task-updates', label: 'Task Updates', icon: ClipboardEdit},
        {id: 'notifications', label: 'Notifications', icon: Bell},
        {id: 'history', label: 'Task History', icon: History},
      ];

  function selectView(view: AppView) {
    onNavigate(view);
    setMobileNavOpen(false);
  }

  const resolvedTitle =
    activeView === 'tasks' && !isAdmin
      ? 'My Tasks'
      : VIEW_TITLES[activeView];

  const isNavActive = (itemId: AppView) =>
    activeView === itemId || (itemId === 'interns' && activeView === 'intern-detail');

  return (
    <div className="min-h-screen bg-slate-50 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 bg-white border-r border-slate-200 z-20">
        <div className="flex h-16 items-center px-5 border-b border-slate-200">
          <BrandLogo />
        </div>

        <nav className="flex-1 px-3 py-5 space-y-1 overflow-y-auto">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = isNavActive(item.id);
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => selectView(item.id)}
                className={`w-full flex items-center justify-between gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-blue-50 text-blue-700'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                <span className="inline-flex items-center gap-2.5">
                  <Icon className={`h-4 w-4 ${active ? 'text-blue-700' : 'text-slate-400'}`} />
                  {item.label}
                </span>
                {item.id === 'notifications' && unreadCount > 0 && (
                  <span className="font-mono text-xs font-semibold text-blue-700 tabular-nums">
                    {unreadCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="border-t border-slate-200 p-4">
          <div className="flex items-center gap-3 min-w-0">
            <Avatar name={user?.name || 'User'} src={user?.avatarUrl} size="sm" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium text-slate-900">{user?.name}</p>
              <p className="truncate text-xs text-slate-500">
                {user?.internCode ? `${user.internCode} · ` : ''}
                {isAdmin ? 'Admin' : 'Intern'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={toggleTheme}
            className="mt-3 w-full inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors"
          >
            {isDark ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
            {isDark ? 'Light Theme' : 'Dark Theme'}
          </button>
          <button
            type="button"
            onClick={logout}
            className="mt-2 w-full inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors"
          >
            <LogOut className="h-3.5 w-3.5" />
            Logout
          </button>
        </div>
      </aside>

      {/* Mobile Drawer Nav */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/30"
            onClick={() => setMobileNavOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-72 max-w-[85vw] bg-white border-r border-slate-200 flex flex-col">
            <div className="flex h-16 items-center justify-between px-5 border-b border-slate-200">
              <BrandLogo />
              <button
                type="button"
                onClick={() => setMobileNavOpen(false)}
                aria-label="Close navigation"
                className="p-1.5 text-slate-500 hover:text-slate-900"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = isNavActive(item.id);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => selectView(item.id)}
                    className={`w-full flex items-center justify-between gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
                      active ? 'bg-blue-50 text-blue-700' : 'text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <span className="inline-flex items-center gap-2.5">
                      <Icon className={`h-4 w-4 ${active ? 'text-blue-700' : 'text-slate-400'}`} />
                      {item.label}
                    </span>
                    {item.id === 'notifications' && unreadCount > 0 && (
                      <span className="font-mono text-xs font-semibold text-blue-700 tabular-nums">
                        {unreadCount}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>
            <div className="border-t border-slate-200 p-4">
              <div className="flex items-center gap-3">
                <Avatar name={user?.name || 'User'} src={user?.avatarUrl} size="sm" />
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-slate-900">{user?.name}</p>
                  <p className="truncate text-xs text-slate-500 capitalize">
                    {isAdmin ? 'Admin Portal' : 'Intern Portal'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={toggleTheme}
                className="mt-3 w-full inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                {isDark ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
                {isDark ? 'Light Theme' : 'Dark Theme'}
              </button>
              <button
                type="button"
                onClick={logout}
                className="mt-2 w-full inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <LogOut className="h-3.5 w-3.5" />
                Logout
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0 lg:pl-64">
        <header className="sticky top-0 z-10 h-16 bg-white/95 backdrop-blur-sm border-b border-slate-200 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open menu"
              className="lg:hidden rounded-lg p-2 text-slate-600 hover:bg-slate-100"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0 truncate">
              <span className="hidden sm:inline text-slate-400">
                {isAdmin ? 'Admin Portal' : 'Intern Portal'}
              </span>
              <span className="hidden sm:inline text-slate-300" aria-hidden="true">/</span>
              <span className="font-display font-semibold text-slate-900 truncate">
                {resolvedTitle}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
              title={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 transition-colors shrink-0"
            >
              {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label={`Notifications (${unreadCount} unread)`}
              className="relative inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 transition-colors shrink-0"
            >
              <Bell className="h-4 w-4" />
              {unreadCount > 0 && (
                <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-red-600 text-[10px] font-mono font-semibold text-white flex items-center justify-center tabular-nums">
                  {unreadCount > 99 ? '99+' : unreadCount}
                </span>
              )}
            </button>

            {isAdmin && (
              <button
                type="button"
                onClick={onCreateTask}
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0"
              >
                <Plus className="h-3.5 w-3.5" />
                Assign Task
              </button>
            )}
          </div>
        </header>

        <main className="flex-1 w-full max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8 py-6 lg:py-8">
          {children}
        </main>
      </div>

      {/* Real-time Incoming Notification Toast */}
      {latestToast && (
        <div
          role="status"
          className="fixed bottom-5 right-5 z-40 w-[340px] max-w-[calc(100vw-2.5rem)] rounded-lg border border-slate-200 bg-white shadow-lg p-4"
        >
          <div className="flex items-start justify-between gap-3">
            <button
              type="button"
              onClick={() => {
                void markRead(latestToast._id);
                if (latestToast.taskId) onOpenTaskById(latestToast.taskId);
                dismissToast();
              }}
              className="text-left min-w-0 flex-1"
            >
              <p className="text-xs font-medium text-blue-700">New notification</p>
              <p className="mt-1 text-sm font-semibold text-slate-900 truncate">
                {latestToast.title}
              </p>
              <p className="mt-0.5 text-xs text-slate-600 line-clamp-2">
                {latestToast.message}
              </p>
            </button>
            <button
              type="button"
              onClick={dismissToast}
              aria-label="Dismiss notification"
              className="p-1 text-slate-400 hover:text-slate-700 shrink-0"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      <NotificationDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        onOpenTask={onOpenTaskById}
        onViewAll={() => onNavigate('notifications')}
      />
    </div>
  );
}
