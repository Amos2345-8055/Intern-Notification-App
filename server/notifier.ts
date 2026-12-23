import type {Server as SocketIOServer} from 'socket.io';
import {db} from './store.ts';
import type {NotificationRecord, NotificationType} from './types.ts';

let ioInstance: SocketIOServer | null = null;

export function setSocketServer(io: SocketIOServer): void {
  ioInstance = io;
}

export async function createAndPushNotification(input: {
  recipientId: string;
  type: NotificationType;
  title: string;
  message: string;
  taskId?: string | null;
  announcementId?: string | null;
}): Promise<NotificationRecord> {
  const created = await db.notifications.create({
    recipientId: input.recipientId,
    type: input.type,
    title: input.title,
    message: input.message,
    taskId: input.taskId ?? null,
    announcementId: input.announcementId ?? null,
    isRead: false,
    readAt: null,
  });

  if (ioInstance) {
    ioInstance.to(`user:${input.recipientId}`).emit('notification:created', created);
  }
  return created;
}

export async function notifyAllAdmins(input: {
  type: NotificationType;
  title: string;
  message: string;
  taskId?: string | null;
}): Promise<void> {
  const users = await db.users.list();
  const admins = users.filter((u) => u.role === 'admin' && u.isActive);
  await Promise.all(
    admins.map((admin) =>
      createAndPushNotification({
        recipientId: admin._id,
        type: input.type,
        title: input.title,
        message: input.message,
        taskId: input.taskId ?? null,
      }),
    ),
  );
}

export function broadcastTaskSync(taskId: string, affectedUserIds: string[]): void {
  if (!ioInstance) return;
  const payload = {taskId, updatedAt: new Date().toISOString()};
  ioInstance.to('role:admin').emit('task:changed', payload);
  for (const uid of affectedUserIds) {
    ioInstance.to(`user:${uid}`).emit('task:changed', payload);
  }
}

export function broadcastAnnouncementSync(recipientIds: string[], announcementId: string): void {
  if (!ioInstance) return;
  const payload = {announcementId, createdAt: new Date().toISOString()};
  ioInstance.to('role:admin').emit('announcement:created', payload);
  for (const uid of recipientIds) {
    ioInstance.to(`user:${uid}`).emit('announcement:created', payload);
  }
}
