import {Router} from 'express';
import {requireAuth, requireRole, type AuthedRequest} from '../auth.ts';
import {buildInternDashboardUrl} from '../config.ts';
import {buildActionEmailHtml, sendEmailNotification} from '../mailer.ts';
import {broadcastAnnouncementSync, createAndPushNotification} from '../notifier.ts';
import {db} from '../store.ts';
import {announcementSchema} from '../validation.ts';

export const announcementsRouter = Router();

announcementsRouter.use(requireAuth);

announcementsRouter.get('/', async (req: AuthedRequest, res) => {
  try {
    const viewer = req.user!;
    const [all, users] = await Promise.all([db.announcements.list(), db.users.list()]);
    const userMap = new Map(users.map((u) => [u._id, u]));

    const visible =
      viewer.role === 'admin'
        ? all
        : all.filter((a) => a.targetAll || a.recipientIds.includes(viewer._id));

    const enriched = visible.map((a) => ({
      ...a,
      recipientNames: a.targetAll
        ? ['All interns']
        : a.recipientIds.map((id) => userMap.get(id)?.name || 'Former Intern'),
    }));

    res.json({announcements: enriched});
  } catch (err) {
    console.error('List announcements error:', err);
    res.status(500).json({error: 'Failed to load announcements'});
  }
});

announcementsRouter.post('/', requireRole('admin'), async (req: AuthedRequest, res) => {
  const parsed = announcementSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({error: parsed.error.issues[0]?.message || 'Invalid announcement'});
    return;
  }

  try {
    const users = await db.users.list();
    const activeInterns = users.filter((u) => u.role === 'intern' && u.isActive);

    const targets = parsed.data.targetAll
      ? activeInterns
      : activeInterns.filter((u) => parsed.data.recipientIds.includes(u._id));

    if (targets.length === 0) {
      res.status(400).json({error: 'Select at least one active intern recipient'});
      return;
    }

    const recipientIds = targets.map((t) => t._id);
    const announcement = await db.announcements.create({
      title: parsed.data.title,
      body: parsed.data.body,
      targetAll: parsed.data.targetAll,
      recipientIds,
      sentBy: req.user!._id,
      sentByName: req.user!.name,
    });

    const dashboardUrl = buildInternDashboardUrl(req);
    await Promise.all(
      targets.map(async (intern) => {
        await createAndPushNotification({
          recipientId: intern._id,
          type: 'announcement',
          title: `Announcement: ${announcement.title}`,
          message: announcement.body.slice(0, 200),
          announcementId: announcement._id,
        });

        await sendEmailNotification({
          toEmail: intern.email,
          toName: intern.name,
          subject: `[Intern Notification System] Announcement: ${announcement.title}`,
          body: `Hi ${intern.name},\n\n${req.user!.name} sent a new announcement:\n\n${announcement.title}\n${announcement.body}\n\nOpen your Intern Dashboard:\n${dashboardUrl}`,
          html: buildActionEmailHtml({
            heading: announcement.title,
            greeting: `Hi ${intern.name},`,
            intro: `${req.user!.name} posted a new announcement for your team.`,
            details: [
              {label: 'From', value: req.user!.name},
              {label: 'Subject', value: announcement.title},
            ],
            description: announcement.body,
            ctaLabel: 'Open Intern Dashboard',
            ctaUrl: dashboardUrl,
          }),
          kind: 'feedback',
          taskId: null,
        });
      }),
    );

    broadcastAnnouncementSync(recipientIds, announcement._id);

    res.status(201).json({
      announcement: {
        ...announcement,
        recipientNames: announcement.targetAll
          ? ['All interns']
          : targets.map((t) => t.name),
      },
    });
  } catch (err) {
    console.error('Create announcement error:', err);
    res.status(500).json({error: 'Failed to send announcement'});
  }
});
