export type UserRole = 'admin' | 'intern';

export type TaskPriority = 'Low' | 'Medium' | 'High';

export type TaskStatus =
  | 'Assigned'
  | 'Viewed'
  | 'In Progress'
  | 'Awaiting Approval'
  | 'Completed';

export type InternEditableStatus = 'Viewed' | 'In Progress' | 'Awaiting Approval';

export type NotificationType =
  | 'account_created'
  | 'account_activated'
  | 'task_assigned'
  | 'task_updated'
  | 'deadline_reminder'
  | 'feedback'
  | 'announcement'
  | 'progress_update'
  | 'submission'
  | 'status_changed'
  | 'comment'
  | 'overdue'
  | 'system';

export type EmailLogKind =
  | 'account_activation'
  | 'password_reset'
  | 'task_assigned'
  | 'deadline_reminder'
  | 'progress_update'
  | 'submission'
  | 'feedback'
  | 'invitation';

export interface NotificationPrefs {
  emailOnTaskAssigned: boolean;
  emailOnUpdates: boolean;
  emailOnDeadlines: boolean;
  inAppEnabled: boolean;
}

export interface User {
  _id: string;
  internCode: string;
  name: string;
  email: string;
  role: UserRole;
  department: string;
  title: string;
  collegeName: string;
  dateOfJoining: string;
  phone: string;
  avatarUrl: string;
  isActive: boolean;
  accountActivated: boolean;
  notificationPrefs: NotificationPrefs;
  lastActiveAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface InternStats {
  totalTasks: number;
  pendingCount: number;
  inProgressCount: number;
  submittedCount: number;
  changesRequestedCount: number;
  completedCount: number;
  overdueCount: number;
  avgProgress: number;
  lastUpdate: string | null;
}

export interface InternWithStats extends User {
  stats: InternStats;
}

export interface InternAssignedTaskSummary {
  _id: string;
  taskCode: string;
  title: string;
  priority: TaskPriority;
  startDate: string;
  deadline: string;
  status: TaskStatus;
  progress: number;
  isOverdue: boolean;
  lastUpdatedAt: string;
}

export interface FileAttachment {
  id: string;
  originalName: string;
  mimeType: string;
  size: number;
  uploadedBy: string;
  uploadedAt: string;
}

export interface TaskSubmission {
  id: string;
  note: string;
  attachments: FileAttachment[];
  submittedAt: string;
}

export interface TaskReview {
  decision: 'Approved' | 'Changes Requested';
  comment: string;
  reviewedBy: string;
  reviewedByName: string;
  reviewedAt: string;
}

export interface TaskComment {
  id: string;
  authorId: string;
  authorName: string;
  authorRole: UserRole;
  body: string;
  createdAt: string;
}

export interface TaskAssignment {
  internId: string;
  internCode: string;
  internName: string;
  internEmail: string;
  internDepartment: string;
  internCollegeName: string;
  internAvatarUrl: string;
  internIsActive: boolean;
  status: TaskStatus;
  progress: number;
  isOverdue: boolean;
  viewedAt: string | null;
  submissions: TaskSubmission[];
  review: TaskReview | null;
  comments: TaskComment[];
  lastUpdatedAt: string;
}

export interface TaskItem {
  _id: string;
  taskCode: string;
  title: string;
  description: string;
  instructions: string;
  priority: TaskPriority;
  startDate: string;
  deadline: string;
  createdBy: string;
  createdByName: string;
  attachments: FileAttachment[];
  assignments: TaskAssignment[];
  avgProgress: number;
  hasOverdue: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface TaskHistoryItem {
  _id: string;
  taskId: string;
  taskCode: string;
  taskTitle: string;
  internId: string;
  internName: string;
  previousStatus: string;
  newStatus: string;
  updatedBy: string;
  updatedByName: string;
  updatedByRole: UserRole;
  comment: string;
  adminFeedback: string;
  createdAt: string;
}

export interface NotificationItem {
  _id: string;
  recipientId: string;
  type: NotificationType;
  title: string;
  message: string;
  taskId: string | null;
  announcementId: string | null;
  isRead: boolean;
  readAt: string | null;
  createdAt: string;
}

export interface AnnouncementItem {
  _id: string;
  title: string;
  body: string;
  targetAll: boolean;
  recipientIds: string[];
  recipientNames: string[];
  sentBy: string;
  sentByName: string;
  createdAt: string;
}

export interface EmailLogItem {
  _id: string;
  toEmail: string;
  toName: string;
  subject: string;
  body: string;
  kind: EmailLogKind;
  taskId: string | null;
  deliveryStatus: 'sent_smtp' | 'queued_preview' | 'failed';
  errorMessage: string | null;
  createdAt: string;
}

export type InvitationStatus = 'pending' | 'accepted' | 'revoked';

export interface InvitationItem {
  _id: string;
  email: string;
  name: string;
  department: string;
  title: string;
  status: InvitationStatus;
  isExpired: boolean;
  invitedByName: string;
  expiresAt: string;
  acceptedAt: string | null;
  createdAt: string;
}

export interface VerifiedInvitation {
  email: string;
  name: string;
  department: string;
  title: string;
  invitedByName: string;
  expiresAt: string;
}

export interface InvitationDispatchResponse {
  invitation: InvitationItem;
  inviteUrl: string;
  emailDelivery: 'sent_smtp' | 'queued_preview' | 'failed';
  emailError: string | null;
}

export interface AdminDashboardSummary {
  role: 'admin';
  counts: {
    totalInterns: number;
    activeInterns: number;
    inactiveInterns: number;
    totalTasks: number;
    totalAssignments: number;
    assigned: number;
    viewed: number;
    pending: number;
    inProgress: number;
    awaitingApproval: number;
    completed: number;
    overdue: number;
    avgProgress: number;
    unreadNotifications: number;
  };
  byPriority: { Low: number; Medium: number; High: number };
  internProgress: Array<
    User & {
      totalTasks: number;
      completedTasks: number;
      overdueTasks: number;
      avgProgress: number;
      lastUpdate: string | null;
    }
  >;
  recentInterns: Array<
    User & {
      totalTasks: number;
      completedTasks: number;
      overdueTasks: number;
      avgProgress: number;
      lastUpdate: string | null;
    }
  >;
  recentActivities: TaskHistoryItem[];
  reviewQueue: Array<{
    taskId: string;
    taskCode: string;
    taskTitle: string;
    internId: string;
    internName: string;
    internAvatarUrl: string;
    progress: number;
    submittedAt: string;
    deadline: string;
  }>;
  upcomingDeadlines: Array<{
    taskId: string;
    taskCode: string;
    title: string;
    priority: TaskPriority;
    deadline: string;
    internCount: number;
    avgProgress: number;
    isOverdue: boolean;
  }>;
  recentNotifications: NotificationItem[];
}

export interface InternDashboardSummary {
  role: 'intern';
  counts: {
    totalTasks: number;
    assigned: number;
    viewed: number;
    pending: number;
    inProgress: number;
    awaitingApproval: number;
    completed: number;
    overdue: number;
    avgProgress: number;
    unreadNotifications: number;
  };
  recentTasks: Array<{
    taskId: string;
    taskCode: string;
    title: string;
    priority: TaskPriority;
    deadline: string;
    status: TaskStatus;
    progress: number;
    isOverdue: boolean;
    createdAt: string;
  }>;
  upcomingDeadlines: Array<{
    taskId: string;
    taskCode: string;
    title: string;
    priority: TaskPriority;
    deadline: string;
    status: TaskStatus;
    progress: number;
    isOverdue: boolean;
  }>;
  recentNotifications: NotificationItem[];
}

export type DashboardSummary = AdminDashboardSummary | InternDashboardSummary;

export type AppView =
  | 'dashboard'
  | 'interns'
  | 'intern-detail'
  | 'tasks'
  | 'task-updates'
  | 'history'
  | 'profile'
  | 'announcements'
  | 'notifications'
  | 'email-logs'
  | 'settings';
