import crypto from 'node:crypto';
import fs from 'node:fs';
import mongoose from 'mongoose';
import {DATA_DIR, DB_FILE_PATH, MONGODB_URI} from './config.ts';
import {AnnouncementModel} from './models/Announcement.ts';
import {AuthTokenModel} from './models/AuthToken.ts';
import {EmailLogModel} from './models/EmailLog.ts';
import {InvitationModel} from './models/Invitation.ts';
import {NotificationModel} from './models/Notification.ts';
import {TaskModel} from './models/Task.ts';
import {TaskHistoryModel} from './models/TaskHistory.ts';
import {UserModel} from './models/User.ts';
import {
  DEFAULT_NOTIFICATION_PREFS,
  EMAIL_LOG_KINDS,
  normalizeTaskStatus,
  type AnnouncementRecord,
  type AuthTokenRecord,
  type EmailLogKind,
  type EmailLogRecord,
  type InvitationRecord,
  type NotificationPrefs,
  type NotificationRecord,
  type TaskHistoryRecord,
  type TaskRecord,
  type UserRecord,
  type UserRole,
} from './types.ts';

interface LocalSnapshot {
  users: UserRecord[];
  tasks: TaskRecord[];
  taskHistory: TaskHistoryRecord[];
  notifications: NotificationRecord[];
  announcements: AnnouncementRecord[];
  emailLogs: EmailLogRecord[];
  invitations: InvitationRecord[];
  authTokens: AuthTokenRecord[];
}

export type StorageMode = 'mongodb' | 'local-file';

let storageMode: StorageMode = 'local-file';
let localData: LocalSnapshot = {
  users: [],
  tasks: [],
  taskHistory: [],
  notifications: [],
  announcements: [],
  emailLogs: [],
  invitations: [],
  authTokens: [],
};

function generateId(): string {
  return crypto.randomBytes(12).toString('hex');
}

function isValidObjectId(id: string): boolean {
  return typeof id === 'string' && /^[a-f0-9]{24}$/i.test(id);
}

function normalizeIso(val: unknown): string {
  if (!val) return new Date().toISOString();
  if (val instanceof Date) return val.toISOString();
  if (typeof val === 'string') return val;
  return new Date().toISOString();
}

function normalizePrefs(raw: unknown): NotificationPrefs {
  if (!raw || typeof raw !== 'object') return {...DEFAULT_NOTIFICATION_PREFS};
  const p = raw as Record<string, unknown>;
  return {
    emailOnTaskAssigned: p.emailOnTaskAssigned !== false,
    emailOnUpdates: p.emailOnUpdates !== false,
    emailOnDeadlines: p.emailOnDeadlines !== false,
    inAppEnabled: p.inAppEnabled !== false,
  };
}

function makeInternCode(seq: number, year = new Date().getFullYear()): string {
  return `INT-${year}-${String(seq).padStart(3, '0')}`;
}

function makeTaskCode(seq: number): string {
  return `TSK-${1000 + seq}`;
}

function normalizeUserDoc(doc: Record<string, unknown>): UserRecord {
  const createdAt = normalizeIso(doc.createdAt);
  const role: UserRole = doc.role === 'admin' ? 'admin' : 'intern';
  return {
    _id: String(doc._id),
    internCode: String(doc.internCode || ''),
    name: String(doc.name || ''),
    email: String(doc.email || '').toLowerCase(),
    passwordHash: String(doc.passwordHash || ''),
    role,
    department: String(doc.department || 'Software Engineering'),
    title: String(doc.title || (role === 'admin' ? 'Administrator' : 'Intern')),
    collegeName: String(doc.collegeName || ''),
    dateOfJoining: doc.dateOfJoining ? normalizeIso(doc.dateOfJoining) : createdAt,
    phone: String(doc.phone || ''),
    avatarUrl: String(doc.avatarUrl || ''),
    isActive: doc.isActive !== false,
    accountActivated: doc.accountActivated !== false,
    notificationPrefs: normalizePrefs(doc.notificationPrefs),
    lastActiveAt: doc.lastActiveAt ? normalizeIso(doc.lastActiveAt) : null,
    createdAt,
    updatedAt: normalizeIso(doc.updatedAt),
  };
}

function normalizeAttachment(att: Record<string, unknown>) {
  return {
    id: String(att.id || ''),
    originalName: String(att.originalName || ''),
    storedName: String(att.storedName || ''),
    mimeType: String(att.mimeType || 'application/octet-stream'),
    size: Number(att.size || 0),
    uploadedBy: String(att.uploadedBy || ''),
    uploadedAt: normalizeIso(att.uploadedAt),
  };
}

function normalizeTaskDoc(doc: Record<string, unknown>): TaskRecord {
  const rawAttachments = Array.isArray(doc.attachments) ? doc.attachments : [];
  const rawAssignments = Array.isArray(doc.assignments) ? doc.assignments : [];
  const createdAt = normalizeIso(doc.createdAt);

  return {
    _id: String(doc._id),
    taskCode: String(doc.taskCode || ''),
    title: String(doc.title || ''),
    description: String(doc.description || ''),
    instructions: String(doc.instructions || ''),
    priority: doc.priority === 'Low' || doc.priority === 'High' ? doc.priority : 'Medium',
    startDate: doc.startDate ? normalizeIso(doc.startDate) : createdAt,
    deadline: normalizeIso(doc.deadline),
    createdBy: String(doc.createdBy || ''),
    attachments: rawAttachments.map((a) => normalizeAttachment(a as Record<string, unknown>)),
    assignments: rawAssignments.map((raw) => {
      const a = raw as Record<string, unknown>;
      const subs = Array.isArray(a.submissions) ? a.submissions : [];
      const comments = Array.isArray(a.comments) ? a.comments : [];
      const rev = a.review as Record<string, unknown> | null | undefined;
      return {
        internId: String(a.internId || ''),
        status: normalizeTaskStatus(a.status),
        progress: Math.max(0, Math.min(100, Math.round(Number(a.progress || 0)))),
        submissions: subs.map((s) => {
          const sr = s as Record<string, unknown>;
          const sAtts = Array.isArray(sr.attachments) ? sr.attachments : [];
          return {
            id: String(sr.id || ''),
            note: String(sr.note || ''),
            attachments: sAtts.map((x) => normalizeAttachment(x as Record<string, unknown>)),
            submittedAt: normalizeIso(sr.submittedAt),
          };
        }),
        review: rev
          ? {
              decision: rev.decision === 'Approved' ? 'Approved' : 'Changes Requested',
              comment: String(rev.comment || ''),
              reviewedBy: String(rev.reviewedBy || ''),
              reviewedByName: String(rev.reviewedByName || ''),
              reviewedAt: normalizeIso(rev.reviewedAt),
            }
          : null,
        comments: comments.map((c) => {
          const cr = c as Record<string, unknown>;
          return {
            id: String(cr.id || ''),
            authorId: String(cr.authorId || ''),
            authorName: String(cr.authorName || ''),
            authorRole: cr.authorRole === 'admin' ? 'admin' : 'intern',
            body: String(cr.body || ''),
            createdAt: normalizeIso(cr.createdAt),
          };
        }),
        reminder24hSent: Boolean(a.reminder24hSent),
        overdueNotified: Boolean(a.overdueNotified),
        viewedAt: a.viewedAt ? normalizeIso(a.viewedAt) : null,
        lastUpdatedAt: normalizeIso(a.lastUpdatedAt),
      };
    }),
    createdAt,
    updatedAt: normalizeIso(doc.updatedAt),
  };
}

function normalizeTaskHistoryDoc(doc: Record<string, unknown>): TaskHistoryRecord {
  return {
    _id: String(doc._id),
    taskId: String(doc.taskId || ''),
    taskCode: String(doc.taskCode || ''),
    taskTitle: String(doc.taskTitle || ''),
    internId: String(doc.internId || ''),
    internName: String(doc.internName || ''),
    previousStatus: String(doc.previousStatus || '—'),
    newStatus: String(doc.newStatus || ''),
    updatedBy: String(doc.updatedBy || ''),
    updatedByName: String(doc.updatedByName || ''),
    updatedByRole: doc.updatedByRole === 'admin' ? 'admin' : 'intern',
    comment: String(doc.comment || ''),
    adminFeedback: String(doc.adminFeedback || ''),
    createdAt: normalizeIso(doc.createdAt),
  };
}

function normalizeAuthTokenDoc(doc: Record<string, unknown>): AuthTokenRecord {
  return {
    _id: String(doc._id),
    userId: String(doc.userId || ''),
    email: String(doc.email || '').toLowerCase(),
    purpose: doc.purpose === 'activation' ? 'activation' : 'password_reset',
    tokenHash: String(doc.tokenHash || ''),
    expiresAt: normalizeIso(doc.expiresAt),
    usedAt: doc.usedAt ? normalizeIso(doc.usedAt) : null,
    createdAt: normalizeIso(doc.createdAt),
  };
}

function normalizeNotificationDoc(doc: Record<string, unknown>): NotificationRecord {
  return {
    _id: String(doc._id),
    recipientId: String(doc.recipientId || ''),
    type: doc.type as NotificationRecord['type'],
    title: String(doc.title || ''),
    message: String(doc.message || ''),
    taskId: doc.taskId ? String(doc.taskId) : null,
    announcementId: doc.announcementId ? String(doc.announcementId) : null,
    isRead: Boolean(doc.isRead),
    readAt: doc.readAt ? normalizeIso(doc.readAt) : null,
    createdAt: normalizeIso(doc.createdAt),
  };
}

function normalizeAnnouncementDoc(doc: Record<string, unknown>): AnnouncementRecord {
  return {
    _id: String(doc._id),
    title: String(doc.title || ''),
    body: String(doc.body || ''),
    targetAll: Boolean(doc.targetAll),
    recipientIds: Array.isArray(doc.recipientIds) ? doc.recipientIds.map(String) : [],
    sentBy: String(doc.sentBy || ''),
    sentByName: String(doc.sentByName || ''),
    createdAt: normalizeIso(doc.createdAt),
  };
}

function normalizeEmailLogDoc(doc: Record<string, unknown>): EmailLogRecord {
  const rawKind = String(doc.kind || 'task_assigned');
  const kind = (EMAIL_LOG_KINDS.includes(rawKind as EmailLogKind)
    ? rawKind
    : 'task_assigned') as EmailLogKind;
  return {
    _id: String(doc._id),
    toEmail: String(doc.toEmail || ''),
    toName: String(doc.toName || ''),
    subject: String(doc.subject || ''),
    body: String(doc.body || ''),
    kind,
    taskId: doc.taskId ? String(doc.taskId) : null,
    deliveryStatus:
      doc.deliveryStatus === 'sent_smtp' || doc.deliveryStatus === 'failed'
        ? doc.deliveryStatus
        : 'queued_preview',
    errorMessage: doc.errorMessage ? String(doc.errorMessage) : null,
    createdAt: normalizeIso(doc.createdAt),
  };
}

function normalizeInvitationDoc(doc: Record<string, unknown>): InvitationRecord {
  const rawStatus = String(doc.status || 'pending');
  return {
    _id: String(doc._id),
    email: String(doc.email || '').toLowerCase(),
    name: String(doc.name || ''),
    department: String(doc.department || 'Software Engineering'),
    title: String(doc.title || 'Intern'),
    tokenHash: String(doc.tokenHash || ''),
    status: rawStatus === 'accepted' || rawStatus === 'revoked' ? rawStatus : 'pending',
    invitedBy: String(doc.invitedBy || ''),
    invitedByName: String(doc.invitedByName || 'Admin'),
    expiresAt: normalizeIso(doc.expiresAt),
    acceptedAt: doc.acceptedAt ? normalizeIso(doc.acceptedAt) : null,
    createdAt: normalizeIso(doc.createdAt),
    updatedAt: normalizeIso(doc.updatedAt),
  };
}

function backfillLocalCodes(): boolean {
  let dirty = false;
  let internSeq = 0;
  let adminSeq = 0;
  for (const u of localData.users) {
    if (!u.internCode) {
      if (u.role === 'admin') {
        adminSeq += 1;
        u.internCode = `ADM-${String(adminSeq).padStart(3, '0')}`;
      } else {
        internSeq += 1;
        const yr = new Date(u.createdAt || Date.now()).getFullYear();
        u.internCode = makeInternCode(internSeq, yr);
      }
      dirty = true;
    } else if (u.role === 'intern') {
      const m = /-(\d+)$/.exec(u.internCode);
      if (m) internSeq = Math.max(internSeq, Number(m[1]));
    }
    if (u.collegeName === undefined) {
      u.collegeName = '';
      dirty = true;
    }
    if (!u.dateOfJoining) {
      u.dateOfJoining = u.createdAt || new Date().toISOString();
      dirty = true;
    }
    if (u.phone === undefined) {
      u.phone = '';
      dirty = true;
    }
    if (u.accountActivated === undefined) {
      u.accountActivated = true;
      dirty = true;
    }
    if (!u.notificationPrefs) {
      u.notificationPrefs = {...DEFAULT_NOTIFICATION_PREFS};
      dirty = true;
    }
  }

  let taskSeq = 0;
  for (const t of localData.tasks) {
    if (!t.taskCode) {
      taskSeq += 1;
      t.taskCode = makeTaskCode(taskSeq);
      dirty = true;
    } else {
      const m = /(\d+)$/.exec(t.taskCode);
      if (m) taskSeq = Math.max(taskSeq, Number(m[1]) - 1000);
    }
    if (t.instructions === undefined) {
      t.instructions = '';
      dirty = true;
    }
    if (!t.startDate) {
      t.startDate = t.createdAt || new Date().toISOString();
      dirty = true;
    }
    for (const a of t.assignments) {
      const nextStatus = normalizeTaskStatus(a.status);
      if (nextStatus !== a.status) {
        a.status = nextStatus;
        dirty = true;
      }
      if (a.viewedAt === undefined) {
        a.viewedAt = null;
        dirty = true;
      }
    }
  }
  return dirty;
}

function loadLocalSnapshot(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, {recursive: true});
  }
  if (!fs.existsSync(DB_FILE_PATH)) {
    localData = {
      users: [],
      tasks: [],
      taskHistory: [],
      notifications: [],
      announcements: [],
      emailLogs: [],
      invitations: [],
      authTokens: [],
    };
    saveLocalSnapshot();
    return;
  }
  try {
    const raw = fs.readFileSync(DB_FILE_PATH, 'utf8');
    const parsed = JSON.parse(raw) as Partial<LocalSnapshot>;
    localData = {
      users: Array.isArray(parsed.users) ? parsed.users : [],
      tasks: Array.isArray(parsed.tasks) ? parsed.tasks : [],
      taskHistory: Array.isArray(parsed.taskHistory) ? parsed.taskHistory : [],
      notifications: Array.isArray(parsed.notifications) ? parsed.notifications : [],
      announcements: Array.isArray(parsed.announcements) ? parsed.announcements : [],
      emailLogs: Array.isArray(parsed.emailLogs) ? parsed.emailLogs : [],
      invitations: Array.isArray(parsed.invitations) ? parsed.invitations : [],
      authTokens: Array.isArray(parsed.authTokens) ? parsed.authTokens : [],
    };
    if (backfillLocalCodes()) {
      saveLocalSnapshot();
    }
  } catch {
    localData = {
      users: [],
      tasks: [],
      taskHistory: [],
      notifications: [],
      announcements: [],
      emailLogs: [],
      invitations: [],
      authTokens: [],
    };
  }
}

function saveLocalSnapshot(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, {recursive: true});
  }
  const tmpPath = `${DB_FILE_PATH}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(localData, null, 2), 'utf8');
  fs.renameSync(tmpPath, DB_FILE_PATH);
}

export async function connectDatabase(): Promise<StorageMode> {
  if (MONGODB_URI) {
    try {
      await mongoose.connect(MONGODB_URI, {serverSelectionTimeoutMS: 5000});
      storageMode = 'mongodb';
      console.log('Connected to MongoDB via Mongoose.');
      return storageMode;
    } catch (err) {
      console.warn(
        'MongoDB connection failed; falling back to local persistent JSON store.',
        err instanceof Error ? err.message : err,
      );
    }
  }
  loadLocalSnapshot();
  storageMode = 'local-file';
  console.log(`Using local persistent store at ${DB_FILE_PATH} (set MONGODB_URI for MongoDB).`);
  return storageMode;
}

export function getStorageMode(): StorageMode {
  return storageMode;
}

async function nextInternCode(role: UserRole): Promise<string> {
  const users = await db.users.list();
  const sameRole = users.filter((u) => u.role === role);
  let max = 0;
  for (const u of sameRole) {
    const m = /-(\d+)$/.exec(u.internCode || '');
    if (m) max = Math.max(max, Number(m[1]));
  }
  const seq = Math.max(max, sameRole.length) + 1;
  if (role === 'admin') {
    return `ADM-${String(seq).padStart(3, '0')}`;
  }
  return makeInternCode(seq);
}

async function nextTaskCode(): Promise<string> {
  const tasks = await db.tasks.list();
  let max = 0;
  for (const t of tasks) {
    const m = /(\d+)$/.exec(t.taskCode || '');
    if (m) max = Math.max(max, Number(m[1]) - 1000);
  }
  return makeTaskCode(Math.max(max, tasks.length) + 1);
}

export const db = {
  users: {
    async list(): Promise<UserRecord[]> {
      if (storageMode === 'mongodb') {
        const docs = await UserModel.find().sort({createdAt: 1}).lean();
        return docs.map((d) => normalizeUserDoc(d as unknown as Record<string, unknown>));
      }
      return localData.users.map((u) => normalizeUserDoc(u as unknown as Record<string, unknown>));
    },

    async countByRole(role: UserRole): Promise<number> {
      if (storageMode === 'mongodb') {
        return UserModel.countDocuments({role});
      }
      return localData.users.filter((u) => u.role === role).length;
    },

    async findById(id: string): Promise<UserRecord | null> {
      if (storageMode === 'mongodb') {
        if (!isValidObjectId(id)) return null;
        const doc = await UserModel.findById(id).lean();
        return doc ? normalizeUserDoc(doc as unknown as Record<string, unknown>) : null;
      }
      const found = localData.users.find((u) => u._id === id);
      return found ? normalizeUserDoc(found as unknown as Record<string, unknown>) : null;
    },

    async findByEmail(email: string): Promise<UserRecord | null> {
      const normalized = email.trim().toLowerCase();
      if (storageMode === 'mongodb') {
        const doc = await UserModel.findOne({email: normalized}).lean();
        return doc ? normalizeUserDoc(doc as unknown as Record<string, unknown>) : null;
      }
      const found = localData.users.find((u) => u.email.toLowerCase() === normalized);
      return found ? normalizeUserDoc(found as unknown as Record<string, unknown>) : null;
    },

    async create(input: {
      internCode?: string;
      name: string;
      email: string;
      passwordHash: string;
      role: UserRole;
      department?: string;
      title?: string;
      collegeName?: string;
      dateOfJoining?: string;
      phone?: string;
      avatarUrl?: string;
      isActive?: boolean;
      accountActivated?: boolean;
      notificationPrefs?: NotificationPrefs;
      lastActiveAt?: string | null;
    }): Promise<UserRecord> {
      const normalizedEmail = input.email.trim().toLowerCase();
      const internCode = input.internCode?.trim() || (await nextInternCode(input.role));
      const now = new Date().toISOString();
      const dateOfJoining = input.dateOfJoining || now;
      const prefs = normalizePrefs(input.notificationPrefs);

      if (storageMode === 'mongodb') {
        const created = await UserModel.create({
          internCode,
          name: input.name.trim(),
          email: normalizedEmail,
          passwordHash: input.passwordHash,
          role: input.role,
          department: input.department?.trim() || 'Software Engineering',
          title: input.title?.trim() || (input.role === 'admin' ? 'Administrator' : 'Intern'),
          collegeName: input.collegeName?.trim() || '',
          dateOfJoining: new Date(dateOfJoining),
          phone: input.phone?.trim() || '',
          avatarUrl: input.avatarUrl || '',
          isActive: input.isActive !== false,
          accountActivated: input.accountActivated !== false,
          notificationPrefs: prefs,
          lastActiveAt: input.lastActiveAt ? new Date(input.lastActiveAt) : null,
        });
        return normalizeUserDoc(created.toObject() as unknown as Record<string, unknown>);
      }
      const record: UserRecord = {
        _id: generateId(),
        internCode,
        name: input.name.trim(),
        email: normalizedEmail,
        passwordHash: input.passwordHash,
        role: input.role,
        department: input.department?.trim() || 'Software Engineering',
        title: input.title?.trim() || (input.role === 'admin' ? 'Administrator' : 'Intern'),
        collegeName: input.collegeName?.trim() || '',
        dateOfJoining,
        phone: input.phone?.trim() || '',
        avatarUrl: input.avatarUrl || '',
        isActive: input.isActive !== false,
        accountActivated: input.accountActivated !== false,
        notificationPrefs: prefs,
        lastActiveAt: input.lastActiveAt ?? null,
        createdAt: now,
        updatedAt: now,
      };
      localData.users.push(record);
      saveLocalSnapshot();
      return {...record};
    },

    async update(
      id: string,
      patch: Partial<{
        name: string;
        email: string;
        passwordHash: string;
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
      }>,
    ): Promise<UserRecord | null> {
      if (storageMode === 'mongodb') {
        if (!isValidObjectId(id)) return null;
        const safePatch: Record<string, unknown> = {};
        if (patch.name !== undefined) safePatch.name = patch.name.trim();
        if (patch.email !== undefined) safePatch.email = patch.email.trim().toLowerCase();
        if (patch.passwordHash !== undefined) safePatch.passwordHash = patch.passwordHash;
        if (patch.department !== undefined) safePatch.department = patch.department.trim();
        if (patch.title !== undefined) safePatch.title = patch.title.trim();
        if (patch.collegeName !== undefined) safePatch.collegeName = patch.collegeName.trim();
        if (patch.dateOfJoining !== undefined) safePatch.dateOfJoining = new Date(patch.dateOfJoining);
        if (patch.phone !== undefined) safePatch.phone = patch.phone.trim();
        if (patch.avatarUrl !== undefined) safePatch.avatarUrl = patch.avatarUrl;
        if (patch.isActive !== undefined) safePatch.isActive = patch.isActive;
        if (patch.accountActivated !== undefined) safePatch.accountActivated = patch.accountActivated;
        if (patch.notificationPrefs !== undefined) safePatch.notificationPrefs = patch.notificationPrefs;
        if (patch.lastActiveAt !== undefined) {
          safePatch.lastActiveAt = patch.lastActiveAt ? new Date(patch.lastActiveAt) : null;
        }
        const doc = await UserModel.findByIdAndUpdate(id, {$set: safePatch}, {new: true}).lean();
        return doc ? normalizeUserDoc(doc as unknown as Record<string, unknown>) : null;
      }
      const user = localData.users.find((u) => u._id === id);
      if (!user) return null;
      if (patch.name !== undefined) user.name = patch.name.trim();
      if (patch.email !== undefined) user.email = patch.email.trim().toLowerCase();
      if (patch.passwordHash !== undefined) user.passwordHash = patch.passwordHash;
      if (patch.department !== undefined) user.department = patch.department.trim();
      if (patch.title !== undefined) user.title = patch.title.trim();
      if (patch.collegeName !== undefined) user.collegeName = patch.collegeName.trim();
      if (patch.dateOfJoining !== undefined) user.dateOfJoining = patch.dateOfJoining;
      if (patch.phone !== undefined) user.phone = patch.phone.trim();
      if (patch.avatarUrl !== undefined) user.avatarUrl = patch.avatarUrl;
      if (patch.isActive !== undefined) user.isActive = patch.isActive;
      if (patch.accountActivated !== undefined) user.accountActivated = patch.accountActivated;
      if (patch.notificationPrefs !== undefined) user.notificationPrefs = patch.notificationPrefs;
      if (patch.lastActiveAt !== undefined) user.lastActiveAt = patch.lastActiveAt;
      user.updatedAt = new Date().toISOString();
      saveLocalSnapshot();
      return normalizeUserDoc(user as unknown as Record<string, unknown>);
    },

    async delete(id: string): Promise<boolean> {
      if (storageMode === 'mongodb') {
        if (!isValidObjectId(id)) return false;
        const removed = await UserModel.findByIdAndDelete(id).lean();
        return Boolean(removed);
      }
      const idx = localData.users.findIndex((u) => u._id === id);
      if (idx === -1) return false;
      localData.users.splice(idx, 1);
      saveLocalSnapshot();
      return true;
    },
  },

  tasks: {
    async list(): Promise<TaskRecord[]> {
      if (storageMode === 'mongodb') {
        const docs = await TaskModel.find().sort({createdAt: -1}).lean();
        return docs.map((d) => normalizeTaskDoc(d as unknown as Record<string, unknown>));
      }
      return localData.tasks
        .map((t) => normalizeTaskDoc(t as unknown as Record<string, unknown>))
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    },

    async findById(id: string): Promise<TaskRecord | null> {
      if (storageMode === 'mongodb') {
        if (!isValidObjectId(id)) return null;
        const doc = await TaskModel.findById(id).lean();
        return doc ? normalizeTaskDoc(doc as unknown as Record<string, unknown>) : null;
      }
      const found = localData.tasks.find((t) => t._id === id);
      return found ? structuredClone(normalizeTaskDoc(found as unknown as Record<string, unknown>)) : null;
    },

    async create(
      input: Omit<TaskRecord, '_id' | 'taskCode' | 'createdAt' | 'updatedAt'> & {taskCode?: string},
    ): Promise<TaskRecord> {
      const taskCode = input.taskCode?.trim() || (await nextTaskCode());
      if (storageMode === 'mongodb') {
        const created = await TaskModel.create({
          ...input,
          taskCode,
          startDate: new Date(input.startDate),
          deadline: new Date(input.deadline),
        });
        return normalizeTaskDoc(created.toObject() as unknown as Record<string, unknown>);
      }
      const now = new Date().toISOString();
      const record: TaskRecord = {
        ...structuredClone(input),
        taskCode,
        _id: generateId(),
        createdAt: now,
        updatedAt: now,
      };
      localData.tasks.unshift(record);
      saveLocalSnapshot();
      return structuredClone(record);
    },

    async replace(id: string, next: TaskRecord): Promise<TaskRecord | null> {
      if (storageMode === 'mongodb') {
        if (!isValidObjectId(id)) return null;
        const doc = await TaskModel.findByIdAndUpdate(
          id,
          {
            $set: {
              taskCode: next.taskCode,
              title: next.title,
              description: next.description,
              instructions: next.instructions,
              priority: next.priority,
              startDate: new Date(next.startDate),
              deadline: new Date(next.deadline),
              attachments: next.attachments,
              assignments: next.assignments,
            },
          },
          {new: true},
        ).lean();
        return doc ? normalizeTaskDoc(doc as unknown as Record<string, unknown>) : null;
      }
      const idx = localData.tasks.findIndex((t) => t._id === id);
      if (idx === -1) return null;
      const updated: TaskRecord = {
        ...structuredClone(next),
        _id: id,
        updatedAt: new Date().toISOString(),
      };
      localData.tasks[idx] = updated;
      saveLocalSnapshot();
      return structuredClone(updated);
    },

    async delete(id: string): Promise<TaskRecord | null> {
      if (storageMode === 'mongodb') {
        if (!isValidObjectId(id)) return null;
        const doc = await TaskModel.findByIdAndDelete(id).lean();
        return doc ? normalizeTaskDoc(doc as unknown as Record<string, unknown>) : null;
      }
      const idx = localData.tasks.findIndex((t) => t._id === id);
      if (idx === -1) return null;
      const [removed] = localData.tasks.splice(idx, 1);
      saveLocalSnapshot();
      return removed;
    },
  },

  taskHistory: {
    async list(filter?: {internId?: string; taskId?: string; limit?: number}): Promise<TaskHistoryRecord[]> {
      const limit = filter?.limit ?? 300;
      if (storageMode === 'mongodb') {
        const query: Record<string, unknown> = {};
        if (filter?.internId) query.internId = filter.internId;
        if (filter?.taskId) query.taskId = filter.taskId;
        const docs = await TaskHistoryModel.find(query)
          .sort({createdAt: -1})
          .limit(limit)
          .lean();
        return docs.map((d) => normalizeTaskHistoryDoc(d as unknown as Record<string, unknown>));
      }
      return localData.taskHistory
        .filter((h) => {
          if (filter?.internId && h.internId !== filter.internId) return false;
          if (filter?.taskId && h.taskId !== filter.taskId) return false;
          return true;
        })
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
        .slice(0, limit);
    },

    async create(input: Omit<TaskHistoryRecord, '_id' | 'createdAt'>): Promise<TaskHistoryRecord> {
      if (storageMode === 'mongodb') {
        const created = await TaskHistoryModel.create(input);
        return normalizeTaskHistoryDoc(created.toObject() as unknown as Record<string, unknown>);
      }
      const record: TaskHistoryRecord = {
        ...input,
        _id: generateId(),
        createdAt: new Date().toISOString(),
      };
      localData.taskHistory.unshift(record);
      saveLocalSnapshot();
      return {...record};
    },
  },

  authTokens: {
    async findByTokenHash(
      tokenHash: string,
      purpose: 'activation' | 'password_reset',
    ): Promise<AuthTokenRecord | null> {
      if (storageMode === 'mongodb') {
        const doc = await AuthTokenModel.findOne({tokenHash, purpose}).lean();
        return doc ? normalizeAuthTokenDoc(doc as unknown as Record<string, unknown>) : null;
      }
      const found = localData.authTokens.find(
        (t) => t.tokenHash === tokenHash && t.purpose === purpose,
      );
      return found ? {...found} : null;
    },

    async invalidateForUser(
      userId: string,
      purpose: 'activation' | 'password_reset',
    ): Promise<void> {
      const now = new Date().toISOString();
      if (storageMode === 'mongodb') {
        await AuthTokenModel.updateMany({userId, purpose, usedAt: null}, {$set: {usedAt: new Date(now)}});
        return;
      }
      let dirty = false;
      for (const t of localData.authTokens) {
        if (t.userId === userId && t.purpose === purpose && !t.usedAt) {
          t.usedAt = now;
          dirty = true;
        }
      }
      if (dirty) saveLocalSnapshot();
    },

    async create(input: Omit<AuthTokenRecord, '_id' | 'createdAt'>): Promise<AuthTokenRecord> {
      if (storageMode === 'mongodb') {
        const created = await AuthTokenModel.create({
          ...input,
          expiresAt: new Date(input.expiresAt),
          usedAt: input.usedAt ? new Date(input.usedAt) : null,
        });
        return normalizeAuthTokenDoc(created.toObject() as unknown as Record<string, unknown>);
      }
      const record: AuthTokenRecord = {
        ...input,
        _id: generateId(),
        createdAt: new Date().toISOString(),
      };
      localData.authTokens.unshift(record);
      saveLocalSnapshot();
      return {...record};
    },

    async markUsed(id: string): Promise<void> {
      const now = new Date().toISOString();
      if (storageMode === 'mongodb') {
        if (!isValidObjectId(id)) return;
        await AuthTokenModel.findByIdAndUpdate(id, {$set: {usedAt: new Date(now)}});
        return;
      }
      const item = localData.authTokens.find((t) => t._id === id);
      if (item) {
        item.usedAt = now;
        saveLocalSnapshot();
      }
    },
  },

  notifications: {
    async listByRecipient(recipientId: string): Promise<NotificationRecord[]> {
      if (storageMode === 'mongodb') {
        if (!isValidObjectId(recipientId)) return [];
        const docs = await NotificationModel.find({recipientId})
          .sort({createdAt: -1})
          .limit(200)
          .lean();
        return docs.map((d) =>
          normalizeNotificationDoc(d as unknown as Record<string, unknown>),
        );
      }
      return localData.notifications
        .filter((n) => n.recipientId === recipientId)
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
        .slice(0, 200);
    },

    async create(
      input: Omit<NotificationRecord, '_id' | 'createdAt'>,
    ): Promise<NotificationRecord> {
      if (storageMode === 'mongodb') {
        const created = await NotificationModel.create(input);
        return normalizeNotificationDoc(created.toObject() as unknown as Record<string, unknown>);
      }
      const record: NotificationRecord = {
        ...input,
        _id: generateId(),
        createdAt: new Date().toISOString(),
      };
      localData.notifications.unshift(record);
      saveLocalSnapshot();
      return {...record};
    },

    async markRead(id: string, recipientId: string): Promise<NotificationRecord | null> {
      const now = new Date().toISOString();
      if (storageMode === 'mongodb') {
        if (!isValidObjectId(id) || !isValidObjectId(recipientId)) return null;
        const doc = await NotificationModel.findOneAndUpdate(
          {_id: id, recipientId},
          {$set: {isRead: true, readAt: new Date(now)}},
          {new: true},
        ).lean();
        return doc ? normalizeNotificationDoc(doc as unknown as Record<string, unknown>) : null;
      }
      const item = localData.notifications.find(
        (n) => n._id === id && n.recipientId === recipientId,
      );
      if (!item) return null;
      item.isRead = true;
      item.readAt = now;
      saveLocalSnapshot();
      return {...item};
    },

    async markAllRead(recipientId: string): Promise<number> {
      const now = new Date().toISOString();
      if (storageMode === 'mongodb') {
        if (!isValidObjectId(recipientId)) return 0;
        const res = await NotificationModel.updateMany(
          {recipientId, isRead: false},
          {$set: {isRead: true, readAt: new Date(now)}},
        );
        return res.modifiedCount;
      }
      let count = 0;
      for (const n of localData.notifications) {
        if (n.recipientId === recipientId && !n.isRead) {
          n.isRead = true;
          n.readAt = now;
          count += 1;
        }
      }
      if (count > 0) saveLocalSnapshot();
      return count;
    },
  },

  announcements: {
    async list(): Promise<AnnouncementRecord[]> {
      if (storageMode === 'mongodb') {
        const docs = await AnnouncementModel.find().sort({createdAt: -1}).limit(100).lean();
        return docs.map((d) =>
          normalizeAnnouncementDoc(d as unknown as Record<string, unknown>),
        );
      }
      return [...localData.announcements].sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
      );
    },

    async create(
      input: Omit<AnnouncementRecord, '_id' | 'createdAt'>,
    ): Promise<AnnouncementRecord> {
      if (storageMode === 'mongodb') {
        const created = await AnnouncementModel.create(input);
        return normalizeAnnouncementDoc(created.toObject() as unknown as Record<string, unknown>);
      }
      const record: AnnouncementRecord = {
        ...input,
        _id: generateId(),
        createdAt: new Date().toISOString(),
      };
      localData.announcements.unshift(record);
      saveLocalSnapshot();
      return {...record};
    },
  },

  emailLogs: {
    async list(): Promise<EmailLogRecord[]> {
      if (storageMode === 'mongodb') {
        const docs = await EmailLogModel.find().sort({createdAt: -1}).limit(250).lean();
        return docs.map((d) => normalizeEmailLogDoc(d as unknown as Record<string, unknown>));
      }
      return [...localData.emailLogs]
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
        .slice(0, 250);
    },

    async create(input: Omit<EmailLogRecord, '_id' | 'createdAt'>): Promise<EmailLogRecord> {
      if (storageMode === 'mongodb') {
        const created = await EmailLogModel.create(input);
        return normalizeEmailLogDoc(created.toObject() as unknown as Record<string, unknown>);
      }
      const record: EmailLogRecord = {
        ...input,
        _id: generateId(),
        createdAt: new Date().toISOString(),
      };
      localData.emailLogs.unshift(record);
      saveLocalSnapshot();
      return {...record};
    },
  },

  invitations: {
    async list(): Promise<InvitationRecord[]> {
      if (storageMode === 'mongodb') {
        const docs = await InvitationModel.find().sort({createdAt: -1}).limit(200).lean();
        return docs.map((d) =>
          normalizeInvitationDoc(d as unknown as Record<string, unknown>),
        );
      }
      return [...localData.invitations].sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
      );
    },

    async findById(id: string): Promise<InvitationRecord | null> {
      if (storageMode === 'mongodb') {
        if (!isValidObjectId(id)) return null;
        const doc = await InvitationModel.findById(id).lean();
        return doc ? normalizeInvitationDoc(doc as unknown as Record<string, unknown>) : null;
      }
      const found = localData.invitations.find((i) => i._id === id);
      return found ? {...found} : null;
    },

    async findByTokenHash(tokenHash: string): Promise<InvitationRecord | null> {
      if (storageMode === 'mongodb') {
        const doc = await InvitationModel.findOne({tokenHash}).lean();
        return doc ? normalizeInvitationDoc(doc as unknown as Record<string, unknown>) : null;
      }
      const found = localData.invitations.find((i) => i.tokenHash === tokenHash);
      return found ? {...found} : null;
    },

    async findPendingByEmail(email: string): Promise<InvitationRecord | null> {
      const normalized = email.trim().toLowerCase();
      if (storageMode === 'mongodb') {
        const doc = await InvitationModel.findOne({
          email: normalized,
          status: 'pending',
        }).lean();
        return doc ? normalizeInvitationDoc(doc as unknown as Record<string, unknown>) : null;
      }
      const found = localData.invitations.find(
        (i) => i.email.toLowerCase() === normalized && i.status === 'pending',
      );
      return found ? {...found} : null;
    },

    async create(
      input: Omit<InvitationRecord, '_id' | 'createdAt' | 'updatedAt'>,
    ): Promise<InvitationRecord> {
      const normalizedEmail = input.email.trim().toLowerCase();
      if (storageMode === 'mongodb') {
        const created = await InvitationModel.create({
          ...input,
          email: normalizedEmail,
          expiresAt: new Date(input.expiresAt),
          acceptedAt: input.acceptedAt ? new Date(input.acceptedAt) : null,
        });
        return normalizeInvitationDoc(created.toObject() as unknown as Record<string, unknown>);
      }
      const now = new Date().toISOString();
      const record: InvitationRecord = {
        ...input,
        email: normalizedEmail,
        _id: generateId(),
        createdAt: now,
        updatedAt: now,
      };
      localData.invitations.unshift(record);
      saveLocalSnapshot();
      return {...record};
    },

    async update(
      id: string,
      patch: Partial<
        Pick<InvitationRecord, 'status' | 'tokenHash' | 'expiresAt' | 'acceptedAt' | 'name'>
      >,
    ): Promise<InvitationRecord | null> {
      if (storageMode === 'mongodb') {
        if (!isValidObjectId(id)) return null;
        const safePatch: Record<string, unknown> = {};
        if (patch.status !== undefined) safePatch.status = patch.status;
        if (patch.tokenHash !== undefined) safePatch.tokenHash = patch.tokenHash;
        if (patch.name !== undefined) safePatch.name = patch.name;
        if (patch.expiresAt !== undefined) safePatch.expiresAt = new Date(patch.expiresAt);
        if (patch.acceptedAt !== undefined) {
          safePatch.acceptedAt = patch.acceptedAt ? new Date(patch.acceptedAt) : null;
        }
        const doc = await InvitationModel.findByIdAndUpdate(
          id,
          {$set: safePatch},
          {new: true},
        ).lean();
        return doc ? normalizeInvitationDoc(doc as unknown as Record<string, unknown>) : null;
      }
      const item = localData.invitations.find((i) => i._id === id);
      if (!item) return null;
      if (patch.status !== undefined) item.status = patch.status;
      if (patch.tokenHash !== undefined) item.tokenHash = patch.tokenHash;
      if (patch.name !== undefined) item.name = patch.name;
      if (patch.expiresAt !== undefined) item.expiresAt = patch.expiresAt;
      if (patch.acceptedAt !== undefined) item.acceptedAt = patch.acceptedAt;
      item.updatedAt = new Date().toISOString();
      saveLocalSnapshot();
      return {...item};
    },
  },
};
