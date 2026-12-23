export const USER_ROLES = ['admin', 'intern'] as const;
export type UserRole = (typeof USER_ROLES)[number];

export const TASK_PRIORITIES = ['Low', 'Medium', 'High'] as const;
export type TaskPriority = (typeof TASK_PRIORITIES)[number];

export const TASK_STATUSES = [
  'Assigned',
  'Viewed',
  'In Progress',
  'Awaiting Approval',
  'Completed',
] as const;
export type TaskStatus = (typeof TASK_STATUSES)[number];

export const INTERN_EDITABLE_STATUSES = [
  'Viewed',
  'In Progress',
  'Awaiting Approval',
] as const;
export type InternEditableStatus = (typeof INTERN_EDITABLE_STATUSES)[number];

export const NOTIFICATION_TYPES = [
  'account_created',
  'account_activated',
  'task_assigned',
  'task_updated',
  'deadline_reminder',
  'feedback',
  'announcement',
  'progress_update',
  'submission',
  'status_changed',
  'comment',
  'overdue',
  'system',
] as const;
export type NotificationType = (typeof NOTIFICATION_TYPES)[number];

export const EMAIL_LOG_KINDS = [
  'account_activation',
  'password_reset',
  'task_assigned',
  'deadline_reminder',
  'progress_update',
  'submission',
  'feedback',
  'invitation',
] as const;
export type EmailLogKind = (typeof EMAIL_LOG_KINDS)[number];

export interface NotificationPrefs {
  emailOnTaskAssigned: boolean;
  emailOnUpdates: boolean;
  emailOnDeadlines: boolean;
  inAppEnabled: boolean;
}

export const DEFAULT_NOTIFICATION_PREFS: NotificationPrefs = {
  emailOnTaskAssigned: true,
  emailOnUpdates: true,
  emailOnDeadlines: true,
  inAppEnabled: true,
};

export interface UserRecord {
  _id: string;
  internCode: string;
  name: string;
  email: string;
  passwordHash: string;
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

export interface SafeUser {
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

export interface AttachmentRecord {
  id: string;
  originalName: string;
  storedName: string;
  mimeType: string;
  size: number;
  uploadedBy: string;
  uploadedAt: string;
}

export interface SubmissionRecord {
  id: string;
  note: string;
  attachments: AttachmentRecord[];
  submittedAt: string;
}

export interface ReviewRecord {
  decision: 'Approved' | 'Changes Requested';
  comment: string;
  reviewedBy: string;
  reviewedByName: string;
  reviewedAt: string;
}

export interface CommentRecord {
  id: string;
  authorId: string;
  authorName: string;
  authorRole: UserRole;
  body: string;
  createdAt: string;
}

export interface TaskAssignmentRecord {
  internId: string;
  status: TaskStatus;
  progress: number;
  submissions: SubmissionRecord[];
  review: ReviewRecord | null;
  comments: CommentRecord[];
  reminder24hSent: boolean;
  overdueNotified: boolean;
  viewedAt: string | null;
  lastUpdatedAt: string;
}

export interface TaskRecord {
  _id: string;
  taskCode: string;
  title: string;
  description: string;
  instructions: string;
  priority: TaskPriority;
  startDate: string;
  deadline: string;
  createdBy: string;
  attachments: AttachmentRecord[];
  assignments: TaskAssignmentRecord[];
  createdAt: string;
  updatedAt: string;
}

export interface TaskHistoryRecord {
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

export interface AuthTokenRecord {
  _id: string;
  userId: string;
  email: string;
  purpose: 'activation' | 'password_reset';
  tokenHash: string;
  expiresAt: string;
  usedAt: string | null;
  createdAt: string;
}

export interface NotificationRecord {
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

export interface AnnouncementRecord {
  _id: string;
  title: string;
  body: string;
  targetAll: boolean;
  recipientIds: string[];
  sentBy: string;
  sentByName: string;
  createdAt: string;
}

export interface EmailLogRecord {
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

export interface InvitationRecord {
  _id: string;
  email: string;
  name: string;
  department: string;
  title: string;
  tokenHash: string;
  status: 'pending' | 'accepted' | 'revoked';
  invitedBy: string;
  invitedByName: string;
  expiresAt: string;
  acceptedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export function normalizeTaskStatus(raw: unknown): TaskStatus {
  const value = String(raw || '');
  if (value === 'Pending') return 'Assigned';
  if (value === 'Submitted') return 'Awaiting Approval';
  if (value === 'Changes Requested') return 'In Progress';
  if (
    value === 'Assigned' ||
    value === 'Viewed' ||
    value === 'In Progress' ||
    value === 'Awaiting Approval' ||
    value === 'Completed'
  ) {
    return value;
  }
  return 'Assigned';
}

export function isAssignmentOverdue(status: TaskStatus, deadline: string): boolean {
  if (status === 'Completed') return false;
  return new Date(deadline).getTime() < Date.now();
}

export function toSafeUser(user: UserRecord): SafeUser {
  const {passwordHash: _hidden, ...safe} = user;
  void _hidden;
  return safe;
}
