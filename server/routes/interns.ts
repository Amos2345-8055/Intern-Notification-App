import {Router} from 'express';
import {hashPassword, requireAuth, requireRole, type AuthedRequest} from '../auth.ts';
import {buildInternDashboardUrl} from '../config.ts';
import {buildActionEmailHtml, sendEmailNotification} from '../mailer.ts';
import {broadcastTaskSync, notifyAllAdmins} from '../notifier.ts';
import {db} from '../store.ts';
import {isAssignmentOverdue, toSafeUser, type UserRecord} from '../types.ts';
import {createInternSchema, updateInternSchema} from '../validation.ts';

export const internsRouter = Router();

internsRouter.use(requireAuth, requireRole('admin'));

function buildInternStats(
  intern: UserRecord,
  tasks: Awaited<ReturnType<typeof db.tasks.list>>,
) {
  let totalTasks = 0;
  let pendingCount = 0;
  let inProgressCount = 0;
  let submittedCount = 0;
  let completedCount = 0;
  let overdueCount = 0;
  let progressSum = 0;
  let latestUpdate: string | null = intern.lastActiveAt;

  for (const task of tasks) {
    const assignment = task.assignments.find((a) => a.internId === intern._id);
    if (!assignment) continue;
    totalTasks += 1;
    progressSum += assignment.progress;
    if (assignment.status === 'Assigned' || assignment.status === 'Viewed') pendingCount += 1;
    else if (assignment.status === 'In Progress') inProgressCount += 1;
    else if (assignment.status === 'Awaiting Approval') submittedCount += 1;
    else if (assignment.status === 'Completed') completedCount += 1;

    if (isAssignmentOverdue(assignment.status, task.deadline)) overdueCount += 1;
    if (!latestUpdate || new Date(assignment.lastUpdatedAt).getTime() > new Date(latestUpdate).getTime()) {
      latestUpdate = assignment.lastUpdatedAt;
    }
  }

  return {
    totalTasks,
    pendingCount,
    inProgressCount,
    submittedCount,
    changesRequestedCount: 0,
    completedCount,
    overdueCount,
    avgProgress: totalTasks > 0 ? Math.round(progressSum / totalTasks) : 0,
    lastUpdate: latestUpdate,
  };
}

internsRouter.get('/', async (_req: AuthedRequest, res) => {
  try {
    const [users, tasks] = await Promise.all([db.users.list(), db.tasks.list()]);
    const interns = users.filter((u) => u.role === 'intern');

    const enriched = interns.map((intern) => ({
      ...toSafeUser(intern),
      stats: buildInternStats(intern, tasks),
    }));

    res.json({interns: enriched});
  } catch (err) {
    console.error('List interns error:', err);
    res.status(500).json({error: 'Failed to load interns'});
  }
});

// Complete Intern Details view (profile + stats + assigned tasks + task history)
internsRouter.get('/:id', async (req: AuthedRequest, res) => {
  try {
    const intern = await db.users.findById(req.params.id);
    if (!intern || intern.role !== 'intern') {
      res.status(404).json({error: 'Intern account not found'});
      return;
    }

    const [tasks, history] = await Promise.all([
      db.tasks.list(),
      db.taskHistory.list({internId: intern._id, limit: 100}),
    ]);

    const assignedTasks = tasks
      .map((t) => {
        const assignment = t.assignments.find((a) => a.internId === intern._id);
        if (!assignment) return null;
        return {
          _id: t._id,
          taskCode: t.taskCode,
          title: t.title,
          priority: t.priority,
          startDate: t.startDate,
          deadline: t.deadline,
          status: assignment.status,
          progress: assignment.progress,
          isOverdue: isAssignmentOverdue(assignment.status, t.deadline),
          lastUpdatedAt: assignment.lastUpdatedAt,
        };
      })
      .filter(Boolean);

    res.json({
      intern: {
        ...toSafeUser(intern),
        stats: buildInternStats(intern, tasks),
      },
      tasks: assignedTasks,
      history,
    });
  } catch (err) {
    console.error('Get intern details error:', err);
    res.status(500).json({error: 'Failed to load intern details'});
  }
});

// Create intern directly with an Admin-assigned password (no invitation/activation link needed)
internsRouter.post('/', async (req: AuthedRequest, res) => {
  const parsed = createInternSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({error: parsed.error.issues[0]?.message || 'Invalid intern details'});
    return;
  }

  try {
    const existing = await db.users.findByEmail(parsed.data.email);
    if (existing) {
      res.status(409).json({error: 'An account with this email already exists'});
      return;
    }

    const passwordHash = await hashPassword(parsed.data.password);

    const created = await db.users.create({
      name: parsed.data.name,
      email: parsed.data.email,
      passwordHash,
      role: 'intern',
      collegeName: parsed.data.collegeName,
      dateOfJoining: new Date(parsed.data.dateOfJoining).toISOString(),
      department: parsed.data.department || 'Software Engineering',
      title: parsed.data.title || 'Intern',
      avatarUrl: '',
      isActive: true,
      accountActivated: true,
      lastActiveAt: null,
    });

    const dashboardUrl = buildInternDashboardUrl(req);
    const subject = `[Intern Notification System] Your Intern Account is Ready (${created.internCode})`;
    const body = `Hi ${created.name},\n\nYour administrator has created your Intern Notification System account.\n\nIntern ID: ${created.internCode}\nEmail: ${created.email}\nCollege: ${created.collegeName}\n\nOpen your Intern Dashboard using the link below and sign in with your email and the password provided by your administrator:\n${dashboardUrl}`;
    const html = buildActionEmailHtml({
      heading: 'Your Intern Account is Ready',
      greeting: `Hi ${created.name},`,
      intro:
        'Your administrator created your Intern Notification System account. Sign in to the Intern Login portal with your email and the password provided by your administrator.',
      details: [
        {label: 'Intern ID', value: created.internCode},
        {label: 'Email', value: created.email},
        {label: 'College', value: created.collegeName || '—'},
        {label: 'Role', value: `${created.title} · ${created.department}`},
      ],
      ctaLabel: 'Open Intern Dashboard',
      ctaUrl: dashboardUrl,
      footer: 'For security, passwords are never included in emails.',
    });

    const emailResult = await sendEmailNotification({
      toEmail: created.email,
      toName: created.name,
      subject,
      body,
      html,
      kind: 'account_activation',
      taskId: null,
    });

    await notifyAllAdmins({
      type: 'account_created',
      title: `Intern account created: ${created.name}`,
      message: `${created.internCode} (${created.email}) is active and ready to sign in.`,
    });

    res.status(201).json({
      intern: toSafeUser(created),
      dashboardUrl,
      emailDelivery: emailResult.deliveryStatus,
      emailError: emailResult.errorMessage,
    });
  } catch (err) {
    console.error('Create intern error:', err);
    res.status(500).json({error: 'Failed to create intern account'});
  }
});

internsRouter.patch('/:id', async (req: AuthedRequest, res) => {
  const parsed = updateInternSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({error: parsed.error.issues[0]?.message || 'Invalid update data'});
    return;
  }

  try {
    const target = await db.users.findById(req.params.id);
    if (!target || target.role !== 'intern') {
      res.status(404).json({error: 'Intern account not found'});
      return;
    }

    if (parsed.data.email && parsed.data.email.toLowerCase() !== target.email.toLowerCase()) {
      const collision = await db.users.findByEmail(parsed.data.email);
      if (collision) {
        res.status(409).json({error: 'Another account already uses this email address'});
        return;
      }
    }

    const patch: Parameters<typeof db.users.update>[1] = {};
    if (parsed.data.name !== undefined) patch.name = parsed.data.name;
    if (parsed.data.email !== undefined) patch.email = parsed.data.email;
    if (parsed.data.collegeName !== undefined) patch.collegeName = parsed.data.collegeName;
    if (parsed.data.dateOfJoining !== undefined) {
      patch.dateOfJoining = new Date(parsed.data.dateOfJoining).toISOString();
    }
    if (parsed.data.phone !== undefined) patch.phone = parsed.data.phone;
    if (parsed.data.department !== undefined) patch.department = parsed.data.department;
    if (parsed.data.title !== undefined) patch.title = parsed.data.title;
    if (parsed.data.isActive !== undefined) patch.isActive = parsed.data.isActive;
    if (parsed.data.password !== undefined) {
      patch.passwordHash = await hashPassword(parsed.data.password);
      patch.accountActivated = true;
    }

    const updated = await db.users.update(target._id, patch);
    if (!updated) {
      res.status(404).json({error: 'Intern account not found'});
      return;
    }
    res.json({intern: toSafeUser(updated)});
  } catch (err) {
    console.error('Update intern error:', err);
    res.status(500).json({error: 'Failed to update intern account'});
  }
});

// Delete intern permanently (removes their assignment rows from tasks cleanly) or deactivate when permanent != true
internsRouter.delete('/:id', async (req: AuthedRequest, res) => {
  try {
    const target = await db.users.findById(req.params.id);
    if (!target || target.role !== 'intern') {
      res.status(404).json({error: 'Intern account not found'});
      return;
    }
    if (req.query.permanent === 'true') {
      const tasks = await db.tasks.list();
      for (const task of tasks) {
        if (!task.assignments.some((a) => a.internId === target._id)) continue;
        const remaining = task.assignments.filter((a) => a.internId !== target._id);
        if (remaining.length === 0) {
          await db.tasks.delete(task._id);
        } else {
          task.assignments = remaining;
          await db.tasks.replace(task._id, task);
        }
        broadcastTaskSync(task._id, [target._id]);
      }

      await db.authTokens.invalidateForUser(target._id, 'activation');
      await db.authTokens.invalidateForUser(target._id, 'password_reset');
      await db.users.delete(target._id);

      res.json({deleted: true, id: target._id});
      return;
    }
    const updated = await db.users.update(target._id, {isActive: false});
    res.json({intern: updated ? toSafeUser(updated) : null});
  } catch (err) {
    console.error('Delete intern error:', err);
    res.status(500).json({error: 'Failed to delete intern account'});
  }
});
