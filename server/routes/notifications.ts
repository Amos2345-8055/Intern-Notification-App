import {Router} from 'express';
import {requireAuth, requireRole, type AuthedRequest} from '../auth.ts';
import {EMAIL_PROVIDER, IS_SMTP_CONFIGURED} from '../config.ts';
import {sendEmailNotification} from '../mailer.ts';
import {db} from '../store.ts';

export const notificationsRouter = Router();

notificationsRouter.use(requireAuth);

notificationsRouter.get('/', async (req: AuthedRequest, res) => {
  try {
    const all = await db.notifications.listByRecipient(req.user!._id);
    const filter = req.query.filter === 'unread' ? 'unread' : 'all';
    const unreadCount = all.filter((n) => !n.isRead).length;
    const notifications = filter === 'unread' ? all.filter((n) => !n.isRead) : all;

    res.json({notifications, unreadCount});
  } catch (err) {
    console.error('List notifications error:', err);
    res.status(500).json({error: 'Failed to load notifications'});
  }
});

notificationsRouter.patch('/read-all', async (req: AuthedRequest, res) => {
  try {
    const updatedCount = await db.notifications.markAllRead(req.user!._id);
    res.json({updatedCount, unreadCount: 0});
  } catch (err) {
    console.error('Mark all read error:', err);
    res.status(500).json({error: 'Failed to mark notifications as read'});
  }
});

notificationsRouter.patch('/:id/read', async (req: AuthedRequest, res) => {
  try {
    const updated = await db.notifications.markRead(req.params.id, req.user!._id);
    if (!updated) {
      res.status(404).json({error: 'Notification not found'});
      return;
    }
    const all = await db.notifications.listByRecipient(req.user!._id);
    const unreadCount = all.filter((n) => !n.isRead).length;
    res.json({notification: updated, unreadCount});
  } catch (err) {
    console.error('Mark read error:', err);
    res.status(500).json({error: 'Failed to mark notification as read'});
  }
});

notificationsRouter.get('/emails', requireRole('admin'), async (req: AuthedRequest, res) => {
  try {
    let logs = await db.emailLogs.list();
    const q = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';
    const kind = typeof req.query.kind === 'string' ? req.query.kind.trim() : '';
    const status = typeof req.query.status === 'string' ? req.query.status.trim() : '';

    if (kind && kind !== 'all') {
      logs = logs.filter((l) => l.kind === kind);
    }
    if (status && status !== 'all') {
      logs = logs.filter((l) => l.deliveryStatus === status);
    }
    if (q) {
      logs = logs.filter(
        (l) =>
          l.toEmail.toLowerCase().includes(q) ||
          l.toName.toLowerCase().includes(q) ||
          l.subject.toLowerCase().includes(q),
      );
    }
    res.json({logs, smtpConfigured: IS_SMTP_CONFIGURED, emailProvider: EMAIL_PROVIDER});
  } catch (err) {
    console.error('Email logs error:', err);
    res.status(500).json({error: 'Failed to load email logs'});
  }
});

notificationsRouter.post('/test-email', requireRole('admin'), async (req: AuthedRequest, res) => {
  try {
    const users = await db.users.list();
    const intern = users.find((u) => u.role === 'intern' && u.isActive);
    const targetEmail =
      typeof req.body?.toEmail === 'string' && req.body.toEmail.trim().includes('@')
        ? req.body.toEmail.trim()
        : intern?.email || req.user!.email;
    const targetName = intern && intern.email === targetEmail ? intern.name : targetEmail;

    const result = await sendEmailNotification({
      toEmail: targetEmail,
      toName: targetName,
      subject: '[Intern Notification System] Test email notification',
      body: `Hi ${targetName},\n\nThis is a test email from the Intern Notification System confirming email notifications are configured and working.`,
      kind: 'task_assigned',
      taskId: null,
    });

    res.json({
      toEmail: targetEmail,
      deliveryStatus: result.deliveryStatus,
      errorMessage: result.errorMessage,
      smtpConfigured: IS_SMTP_CONFIGURED,
      emailProvider: EMAIL_PROVIDER,
    });
  } catch (err) {
    console.error('Test email error:', err);
    res.status(500).json({error: 'Failed to send test email'});
  }
});
