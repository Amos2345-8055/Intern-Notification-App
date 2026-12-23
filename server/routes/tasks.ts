import crypto from 'node:crypto';
import {Router, type NextFunction, type Response} from 'express';
import {requireAuth, requireRole, type AuthedRequest} from '../auth.ts';
import {buildAdminDashboardUrl, buildInternDashboardUrl} from '../config.ts';
import {buildActionEmailHtml, sendEmailNotification} from '../mailer.ts';
import {
  broadcastTaskSync,
  createAndPushNotification,
  notifyAllAdmins,
} from '../notifier.ts';
import {db} from '../store.ts';
import {
  isAssignmentOverdue,
  type SafeUser,
  type TaskRecord,
  type UserRecord,
} from '../types.ts';
import {filesToAttachments, removeStoredFile, uploadMiddleware} from '../uploads.ts';
import {
  commentSchema,
  createTaskSchema,
  parseAssigneeIds,
  reviewTaskSchema,
  updateProgressSchema,
  updateTaskSchema,
} from '../validation.ts';

export const tasksRouter = Router();

tasksRouter.use(requireAuth);

function serializeTaskForUser(
  task: TaskRecord,
  viewer: SafeUser,
  userMap: Map<string, UserRecord>,
) {
  const creator = userMap.get(task.createdBy);
  const relevantAssignments =
    viewer.role === 'admin'
      ? task.assignments
      : task.assignments.filter((a) => a.internId === viewer._id);

  const enrichedAssignments = relevantAssignments.map((a) => {
    const intern = userMap.get(a.internId);
    const overdue = isAssignmentOverdue(a.status, task.deadline);
    return {
      internId: a.internId,
      internCode: intern?.internCode || '',
      internName: intern?.name || 'Former Intern',
      internEmail: intern?.email || '',
      internDepartment: intern?.department || '',
      internCollegeName: intern?.collegeName || '',
      internAvatarUrl: intern?.avatarUrl || '',
      internIsActive: intern?.isActive ?? false,
      status: a.status,
      progress: a.progress,
      isOverdue: overdue,
      viewedAt: a.viewedAt,
      submissions: a.submissions.map((s) => ({
        ...s,
        attachments: s.attachments.map(({storedName: _hidden, ...meta}) => {
          void _hidden;
          return meta;
        }),
      })),
      review: a.review,
      comments: a.comments,
      lastUpdatedAt: a.lastUpdatedAt,
    };
  });

  const avgProgress =
    enrichedAssignments.length > 0
      ? Math.round(
          enrichedAssignments.reduce((acc, item) => acc + item.progress, 0) /
            enrichedAssignments.length,
        )
      : 0;

  const hasOverdue = enrichedAssignments.some((a) => a.isOverdue);

  return {
    _id: task._id,
    taskCode: task.taskCode,
    title: task.title,
    description: task.description,
    instructions: task.instructions || '',
    priority: task.priority,
    startDate: task.startDate || task.createdAt,
    deadline: task.deadline,
    createdBy: task.createdBy,
    createdByName: creator?.name || 'Admin',
    attachments: task.attachments.map(({storedName: _hidden, ...meta}) => {
      void _hidden;
      return meta;
    }),
    assignments: enrichedAssignments,
    avgProgress,
    hasOverdue,
    createdAt: task.createdAt,
    updatedAt: task.updatedAt,
  };
}

function handleUploadError(
  err: unknown,
  res: {status: (code: number) => {json: (body: unknown) => void}},
): boolean {
  if (!err) return false;
  if (err instanceof Error) {
    res.status(400).json({error: err.message});
    return true;
  }
  res.status(400).json({error: 'Invalid file upload'});
  return true;
}

function maybeUploadAttachments(
  req: AuthedRequest,
  res: Response,
  next: NextFunction,
): void {
  const ct = String(req.headers['content-type'] || '');
  if (!ct.toLowerCase().includes('multipart/form-data')) {
    next();
    return;
  }
  uploadMiddleware.array('attachments', 5)(req, res, (err: unknown) => {
    if (handleUploadError(err, res)) return;
    next();
  });
}

// Chronological Task History (Admin: all interns; Intern: strictly own records)
tasksRouter.get('/history', async (req: AuthedRequest, res) => {
  try {
    const viewer = req.user!;
    const internFilter =
      viewer.role === 'admin' && typeof req.query.internId === 'string' && req.query.internId !== 'all'
        ? req.query.internId.trim()
        : viewer.role === 'intern'
          ? viewer._id
          : undefined;
    const taskFilter =
      typeof req.query.taskId === 'string' && req.query.taskId !== 'all'
        ? req.query.taskId.trim()
        : undefined;
    const q = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';

    let entries = await db.taskHistory.list({
      internId: internFilter,
      taskId: taskFilter,
      limit: 300,
    });

    if (q) {
      entries = entries.filter(
        (e) =>
          e.taskCode.toLowerCase().includes(q) ||
          e.taskTitle.toLowerCase().includes(q) ||
          e.internName.toLowerCase().includes(q) ||
          e.updatedByName.toLowerCase().includes(q) ||
          e.comment.toLowerCase().includes(q) ||
          e.adminFeedback.toLowerCase().includes(q),
      );
    }

    res.json({history: entries});
  } catch (err) {
    console.error('Task history error:', err);
    res.status(500).json({error: 'Failed to load task history'});
  }
});

tasksRouter.get('/', async (req: AuthedRequest, res) => {
  try {
    const viewer = req.user!;
    const [allTasks, allUsers] = await Promise.all([db.tasks.list(), db.users.list()]);
    const userMap = new Map(allUsers.map((u) => [u._id, u]));

    const q = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';
    const internFilter = typeof req.query.internId === 'string' ? req.query.internId.trim() : '';
    const statusFilter = typeof req.query.status === 'string' ? req.query.status.trim() : '';
    const priorityFilter = typeof req.query.priority === 'string' ? req.query.priority.trim() : '';
    const dateFrom = typeof req.query.dateFrom === 'string' ? req.query.dateFrom.trim() : '';
    const dateTo = typeof req.query.dateTo === 'string' ? req.query.dateTo.trim() : '';
    const sort = typeof req.query.sort === 'string' ? req.query.sort.trim() : 'deadline_asc';

    let result = allTasks
      .map((t) => serializeTaskForUser(t, viewer, userMap))
      .filter((t) => t.assignments.length > 0);

    if (viewer.role === 'admin' && internFilter && internFilter !== 'all') {
      result = result.filter((t) => t.assignments.some((a) => a.internId === internFilter));
    }

    if (priorityFilter && priorityFilter !== 'all') {
      result = result.filter((t) => t.priority === priorityFilter);
    }

    if (statusFilter && statusFilter !== 'all') {
      if (statusFilter === 'Overdue') {
        result = result.filter((t) => t.assignments.some((a) => a.isOverdue));
      } else {
        result = result.filter((t) => t.assignments.some((a) => a.status === statusFilter));
      }
    }

    if (dateFrom) {
      const fromMs = Date.parse(dateFrom);
      if (!Number.isNaN(fromMs)) {
        result = result.filter((t) => new Date(t.deadline).getTime() >= fromMs);
      }
    }

    if (dateTo) {
      const toMs = Date.parse(dateTo);
      if (!Number.isNaN(toMs)) {
        const endOfDay = toMs + 24 * 60 * 60 * 1000 - 1;
        result = result.filter((t) => new Date(t.deadline).getTime() <= endOfDay);
      }
    }

    if (q) {
      result = result.filter(
        (t) =>
          t.taskCode.toLowerCase().includes(q) ||
          t.title.toLowerCase().includes(q) ||
          t.description.toLowerCase().includes(q) ||
          t.instructions.toLowerCase().includes(q) ||
          t.assignments.some(
            (a) =>
              a.internName.toLowerCase().includes(q) ||
              a.internCode.toLowerCase().includes(q) ||
              a.internDepartment.toLowerCase().includes(q),
          ),
      );
    }

    const priorityRank = {High: 3, Medium: 2, Low: 1};
    result.sort((a, b) => {
      if (sort === 'deadline_desc') {
        return new Date(b.deadline).getTime() - new Date(a.deadline).getTime();
      }
      if (sort === 'priority_desc') {
        return priorityRank[b.priority] - priorityRank[a.priority];
      }
      if (sort === 'updated_desc') {
        return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
      }
      return new Date(a.deadline).getTime() - new Date(b.deadline).getTime();
    });

    res.json({tasks: result});
  } catch (err) {
    console.error('List tasks error:', err);
    res.status(500).json({error: 'Failed to load tasks'});
  }
});

tasksRouter.get('/:id', async (req: AuthedRequest, res) => {
  try {
    const viewer = req.user!;
    const task = await db.tasks.findById(req.params.id);
    if (!task) {
      res.status(404).json({error: 'Task not found'});
      return;
    }

    const myAssignment =
      viewer.role === 'intern'
        ? task.assignments.find((a) => a.internId === viewer._id)
        : null;

    if (viewer.role === 'intern' && !myAssignment) {
      res.status(403).json({error: 'You are not assigned to this task'});
      return;
    }

    // Automatically advance Assigned -> Viewed when the intern opens the task
    if (viewer.role === 'intern' && myAssignment && myAssignment.status === 'Assigned') {
      const now = new Date().toISOString();
      myAssignment.status = 'Viewed';
      myAssignment.viewedAt = now;
      myAssignment.lastUpdatedAt = now;
      await db.tasks.replace(task._id, task);

      await db.taskHistory.create({
        taskId: task._id,
        taskCode: task.taskCode,
        taskTitle: task.title,
        internId: viewer._id,
        internName: viewer.name,
        previousStatus: 'Assigned',
        newStatus: 'Viewed',
        updatedBy: viewer._id,
        updatedByName: viewer.name,
        updatedByRole: 'intern',
        comment: 'Opened and viewed task details.',
        adminFeedback: '',
      });

      await notifyAllAdmins({
        type: 'status_changed',
        title: `Task viewed: ${task.title}`,
        message: `${viewer.name} viewed ${task.taskCode}.`,
        taskId: task._id,
      });

      const allUsersForEmail = await db.users.list();
      const activeAdmins = allUsersForEmail.filter((u) => u.role === 'admin' && u.isActive);
      const adminUrl = buildAdminDashboardUrl(req, task._id);
      await Promise.all(
        activeAdmins.map((admin) =>
          sendEmailNotification({
            toEmail: admin.email,
            toName: admin.name,
            subject: `[Intern Notification System] Task viewed (${task.taskCode}): ${task.title}`,
            body: `Hi ${admin.name},\n\n${viewer.name} (${viewer.internCode}) opened and viewed "${task.title}" (${task.taskCode}).\nStatus changed: Assigned -> Viewed.\n\nOpen Admin Dashboard:\n${adminUrl}`,
            html: buildActionEmailHtml({
              heading: `Task Viewed: ${task.taskCode}`,
              greeting: `Hi ${admin.name},`,
              intro: `${viewer.name} opened and viewed the assigned task.`,
              details: [
                {label: 'Task ID', value: task.taskCode},
                {label: 'Title', value: task.title},
                {label: 'Intern', value: `${viewer.name} (${viewer.internCode})`},
                {label: 'Status', value: 'Viewed'},
              ],
              ctaLabel: 'Open Admin Dashboard',
              ctaUrl: adminUrl,
            }),
            kind: 'progress_update',
            taskId: task._id,
          }),
        ),
      );

      broadcastTaskSync(task._id, [viewer._id]);
    }

    const users = await db.users.list();
    const userMap = new Map(users.map((u) => [u._id, u]));
    res.json({task: serializeTaskForUser(task, viewer, userMap)});
  } catch (err) {
    console.error('Get task error:', err);
    res.status(500).json({error: 'Failed to load task'});
  }
});

tasksRouter.post(
  '/',
  requireRole('admin'),
  (req: AuthedRequest, res, next) => maybeUploadAttachments(req, res, next),
  async (req: AuthedRequest, res) => {
    const parsed = createTaskSchema.safeParse({
      title: req.body?.title,
      description: req.body?.description ?? '',
      instructions: req.body?.instructions ?? '',
      priority: req.body?.priority ?? 'Medium',
      startDate: req.body?.startDate || undefined,
      deadline: req.body?.deadline,
      assigneeIds: parseAssigneeIds(req.body?.assigneeIds),
    });

    const uploadedFiles = req.files as Express.Multer.File[] | undefined;
    if (!parsed.success) {
      for (const f of uploadedFiles || []) removeStoredFile(f.filename);
      res.status(400).json({error: parsed.error.issues[0]?.message || 'Invalid task data'});
      return;
    }

    try {
      const users = await db.users.list();
      const validInterns = users.filter(
        (u) => u.role === 'intern' && u.isActive && parsed.data.assigneeIds.includes(u._id),
      );
      if (validInterns.length === 0) {
        for (const f of uploadedFiles || []) removeStoredFile(f.filename);
        res.status(400).json({error: 'Select at least one active intern to assign'});
        return;
      }

      const now = new Date().toISOString();
      const startIso = parsed.data.startDate
        ? new Date(parsed.data.startDate).toISOString()
        : now;
      const deadlineIso = new Date(parsed.data.deadline).toISOString();
      const attachments = filesToAttachments(uploadedFiles, req.user!._id);

      const task = await db.tasks.create({
        title: parsed.data.title,
        description: parsed.data.description,
        instructions: parsed.data.instructions,
        priority: parsed.data.priority,
        startDate: startIso,
        deadline: deadlineIso,
        createdBy: req.user!._id,
        attachments,
        assignments: validInterns.map((intern) => ({
          internId: intern._id,
          status: 'Assigned',
          progress: 0,
          submissions: [],
          review: null,
          comments: [],
          reminder24hSent: false,
          overdueNotified: false,
          viewedAt: null,
          lastUpdatedAt: now,
        })),
      });

      const dueLabel = new Date(deadlineIso).toLocaleString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
      });

      const dashboardUrl = buildInternDashboardUrl(req, task._id);
      const emailResults = await Promise.all(
        validInterns.map(async (intern) => {
          await db.taskHistory.create({
            taskId: task._id,
            taskCode: task.taskCode,
            taskTitle: task.title,
            internId: intern._id,
            internName: intern.name,
            previousStatus: '—',
            newStatus: 'Assigned',
            updatedBy: req.user!._id,
            updatedByName: req.user!.name,
            updatedByRole: 'admin',
            comment: task.instructions || 'Task assigned to intern.',
            adminFeedback: '',
          });

          await createAndPushNotification({
            recipientId: intern._id,
            type: 'task_assigned',
            title: `New task assigned: ${task.title}`,
            message: `${task.taskCode} · ${task.priority} priority · Due ${dueLabel}. Assigned by ${req.user!.name}.`,
            taskId: task._id,
          });

          const plainBody = `Hi ${intern.name},\n\n${req.user!.name} assigned you a new task in the Intern Notification System:\n\nTask ID: ${task.taskCode}\nTitle: ${task.title}\nPriority: ${task.priority}\nDeadline: ${dueLabel}\n\nDescription:\n${task.description || 'See your dashboard for details.'}${task.instructions ? `\n\nInstructions:\n${task.instructions}` : ''}\n\nOpen your Intern Dashboard to view and start this task:\n${dashboardUrl}`;
          const htmlBody = buildActionEmailHtml({
            heading: `New Task Assigned: ${task.taskCode}`,
            greeting: `Hi ${intern.name},`,
            intro: `${req.user!.name} has assigned a new task to you. Click the button below to open your Intern Dashboard and view full details.`,
            details: [
              {label: 'Task ID', value: task.taskCode},
              {label: 'Title', value: task.title},
              {label: 'Priority', value: task.priority},
              {label: 'Deadline', value: dueLabel},
            ],
            description: task.description || undefined,
            instructions: task.instructions || undefined,
            ctaLabel: 'Open My Dashboard & Task',
            ctaUrl: dashboardUrl,
          });

          return sendEmailNotification({
            toEmail: intern.email,
            toName: intern.name,
            subject: `[Intern Notification System] New Task (${task.taskCode}): ${task.title}`,
            body: plainBody,
            html: htmlBody,
            kind: 'task_assigned',
            taskId: task._id,
          });
        }),
      );

      const emailSummary = {
        total: emailResults.length,
        sent: emailResults.filter((r) => r.deliveryStatus === 'sent_smtp').length,
        queued: emailResults.filter((r) => r.deliveryStatus === 'queued_preview').length,
        failed: emailResults.filter((r) => r.deliveryStatus === 'failed').length,
        lastError: emailResults.find((r) => r.errorMessage)?.errorMessage ?? null,
        dashboardUrl,
      };

      broadcastTaskSync(
        task._id,
        validInterns.map((i) => i._id),
      );

      const userMap = new Map(users.map((u) => [u._id, u]));
      res.status(201).json({
        task: serializeTaskForUser(task, req.user!, userMap),
        emailSummary,
      });
    } catch (err) {
      for (const f of uploadedFiles || []) removeStoredFile(f.filename);
      console.error('Create task error:', err);
      res.status(500).json({error: 'Failed to create task'});
    }
  },
);

tasksRouter.patch(
  '/:id',
  requireRole('admin'),
  (req: AuthedRequest, res, next) => maybeUploadAttachments(req, res, next),
  async (req: AuthedRequest, res) => {
    const uploadedFiles = req.files as Express.Multer.File[] | undefined;
    const rawPatch: Record<string, unknown> = {};
    if (req.body?.title !== undefined) rawPatch.title = req.body.title;
    if (req.body?.description !== undefined) rawPatch.description = req.body.description;
    if (req.body?.instructions !== undefined) rawPatch.instructions = req.body.instructions;
    if (req.body?.priority !== undefined) rawPatch.priority = req.body.priority;
    if (req.body?.startDate !== undefined) rawPatch.startDate = req.body.startDate;
    if (req.body?.deadline !== undefined) rawPatch.deadline = req.body.deadline;
    if (req.body?.assigneeIds !== undefined) {
      rawPatch.assigneeIds = parseAssigneeIds(req.body.assigneeIds);
    }

    const parsed = updateTaskSchema.safeParse(rawPatch);
    if (!parsed.success) {
      for (const f of uploadedFiles || []) removeStoredFile(f.filename);
      res.status(400).json({error: parsed.error.issues[0]?.message || 'Invalid task update'});
      return;
    }

    try {
      const existing = await db.tasks.findById(req.params.id);
      if (!existing) {
        for (const f of uploadedFiles || []) removeStoredFile(f.filename);
        res.status(404).json({error: 'Task not found'});
        return;
      }

      const users = await db.users.list();
      const userMap = new Map(users.map((u) => [u._id, u]));
      const previousInternIds = new Set(existing.assignments.map((a) => a.internId));
      const addedInterns: UserRecord[] = [];
      let deadlineChanged = false;

      if (parsed.data.title !== undefined) existing.title = parsed.data.title;
      if (parsed.data.description !== undefined) existing.description = parsed.data.description;
      if (parsed.data.instructions !== undefined) existing.instructions = parsed.data.instructions;
      if (parsed.data.priority !== undefined) existing.priority = parsed.data.priority;
      if (parsed.data.startDate !== undefined) {
        existing.startDate = new Date(parsed.data.startDate).toISOString();
      }
      if (parsed.data.deadline !== undefined) {
        const nextIso = new Date(parsed.data.deadline).toISOString();
        if (nextIso !== existing.deadline) {
          deadlineChanged = true;
          existing.deadline = nextIso;
          for (const a of existing.assignments) {
            a.reminder24hSent = false;
            a.overdueNotified = false;
          }
        }
      }

      if (uploadedFiles && uploadedFiles.length > 0) {
        existing.attachments.push(...filesToAttachments(uploadedFiles, req.user!._id));
      }

      if (parsed.data.assigneeIds !== undefined) {
        const activeValidIds = parsed.data.assigneeIds.filter((id) => {
          const u = userMap.get(id);
          return u && u.role === 'intern';
        });
        if (activeValidIds.length === 0) {
          res.status(400).json({error: 'Task must remain assigned to at least one intern'});
          return;
        }
        const now = new Date().toISOString();
        const retained = existing.assignments.filter((a) => activeValidIds.includes(a.internId));
        for (const id of activeValidIds) {
          if (!retained.some((a) => a.internId === id)) {
            retained.push({
              internId: id,
              status: 'Assigned',
              progress: 0,
              submissions: [],
              review: null,
              comments: [],
              reminder24hSent: false,
              overdueNotified: false,
              viewedAt: null,
              lastUpdatedAt: now,
            });
            const u = userMap.get(id);
            if (u && u.isActive) addedInterns.push(u);
          }
        }
        existing.assignments = retained;
      }

      const updated = await db.tasks.replace(existing._id, existing);
      if (!updated) {
        res.status(404).json({error: 'Task not found'});
        return;
      }

      const dueLabel = new Date(updated.deadline).toLocaleString('en-US', {
        month: 'short',
        day: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
      });

      const addedDashboardUrl = buildInternDashboardUrl(req, updated._id);
      for (const intern of addedInterns) {
        await db.taskHistory.create({
          taskId: updated._id,
          taskCode: updated.taskCode,
          taskTitle: updated.title,
          internId: intern._id,
          internName: intern.name,
          previousStatus: '—',
          newStatus: 'Assigned',
          updatedBy: req.user!._id,
          updatedByName: req.user!.name,
          updatedByRole: 'admin',
          comment: 'Added as assignee.',
          adminFeedback: '',
        });

        await createAndPushNotification({
          recipientId: intern._id,
          type: 'task_assigned',
          title: `New task assigned: ${updated.title}`,
          message: `${updated.taskCode} · ${updated.priority} priority · Due ${dueLabel}.`,
          taskId: updated._id,
        });

        await sendEmailNotification({
          toEmail: intern.email,
          toName: intern.name,
          subject: `[Intern Notification System] New Task (${updated.taskCode}): ${updated.title}`,
          body: `Hi ${intern.name},\n\nYou have been assigned to "${updated.title}" (${updated.taskCode}, ${updated.priority} priority, due ${dueLabel}).\n\nOpen your Intern Dashboard to view and start this task:\n${addedDashboardUrl}`,
          html: buildActionEmailHtml({
            heading: `New Task Assigned: ${updated.taskCode}`,
            greeting: `Hi ${intern.name},`,
            intro: `${req.user!.name} assigned you to this task. Click below to open your Intern Dashboard.`,
            details: [
              {label: 'Task ID', value: updated.taskCode},
              {label: 'Title', value: updated.title},
              {label: 'Priority', value: updated.priority},
              {label: 'Deadline', value: dueLabel},
            ],
            description: updated.description || undefined,
            instructions: updated.instructions || undefined,
            ctaLabel: 'Open My Dashboard & Task',
            ctaUrl: addedDashboardUrl,
          }),
          kind: 'task_assigned',
          taskId: updated._id,
        });
      }

      for (const a of updated.assignments) {
        if (!previousInternIds.has(a.internId)) continue;
        const msg = deadlineChanged
          ? `Deadline updated to ${dueLabel}. Review the task details.`
          : `${req.user!.name} updated ${updated.taskCode}.`;
        await createAndPushNotification({
          recipientId: a.internId,
          type: 'task_updated',
          title: `Task updated: ${updated.title}`,
          message: msg,
          taskId: updated._id,
        });
        const existingIntern = userMap.get(a.internId);
        if (existingIntern && existingIntern.isActive) {
          await sendEmailNotification({
            toEmail: existingIntern.email,
            toName: existingIntern.name,
            subject: `[Intern Notification System] Task updated (${updated.taskCode}): ${updated.title}`,
            body: `Hi ${existingIntern.name},\n\n${msg}\n\nOpen your Intern Dashboard:\n${addedDashboardUrl}`,
            html: buildActionEmailHtml({
              heading: `Task Updated: ${updated.taskCode}`,
              greeting: `Hi ${existingIntern.name},`,
              intro: msg,
              details: [
                {label: 'Task ID', value: updated.taskCode},
                {label: 'Title', value: updated.title},
                {label: 'Priority', value: updated.priority},
                {label: 'Deadline', value: dueLabel},
              ],
              description: updated.description || undefined,
              instructions: updated.instructions || undefined,
              ctaLabel: 'Open My Dashboard & Task',
              ctaUrl: addedDashboardUrl,
            }),
            kind: 'task_assigned',
            taskId: updated._id,
          });
        }
      }

      const allAffectedIds = Array.from(
        new Set([...previousInternIds, ...updated.assignments.map((a) => a.internId)]),
      );
      broadcastTaskSync(updated._id, allAffectedIds);

      res.json({task: serializeTaskForUser(updated, req.user!, userMap)});
    } catch (err) {
      for (const f of uploadedFiles || []) removeStoredFile(f.filename);
      console.error('Update task error:', err);
      res.status(500).json({error: 'Failed to update task'});
    }
  },
);

tasksRouter.delete('/:id', requireRole('admin'), async (req: AuthedRequest, res) => {
  try {
    const removed = await db.tasks.delete(req.params.id);
    if (!removed) {
      res.status(404).json({error: 'Task not found'});
      return;
    }

    for (const att of removed.attachments) removeStoredFile(att.storedName);
    for (const a of removed.assignments) {
      for (const s of a.submissions) {
        for (const att of s.attachments) removeStoredFile(att.storedName);
      }
    }

    broadcastTaskSync(
      removed._id,
      removed.assignments.map((a) => a.internId),
    );
    res.json({deleted: true, id: removed._id});
  } catch (err) {
    console.error('Delete task error:', err);
    res.status(500).json({error: 'Failed to delete task'});
  }
});

// Intern updates their own status, progress %, optional work files & submission note
tasksRouter.patch(
  '/:id/progress',
  requireRole('intern'),
  (req: AuthedRequest, res, next) => maybeUploadAttachments(req, res, next),
  async (req: AuthedRequest, res) => {
    const uploadedFiles = req.files as Express.Multer.File[] | undefined;
    const parsed = updateProgressSchema.safeParse({
      status: req.body?.status,
      progress: req.body?.progress,
      submissionNote: req.body?.submissionNote,
    });

    if (!parsed.success) {
      for (const f of uploadedFiles || []) removeStoredFile(f.filename);
      res.status(400).json({error: parsed.error.issues[0]?.message || 'Invalid progress update'});
      return;
    }

    try {
      const task = await db.tasks.findById(req.params.id);
      if (!task) {
        for (const f of uploadedFiles || []) removeStoredFile(f.filename);
        res.status(404).json({error: 'Task not found'});
        return;
      }

      const assignment = task.assignments.find((a) => a.internId === req.user!._id);
      if (!assignment) {
        for (const f of uploadedFiles || []) removeStoredFile(f.filename);
        res.status(403).json({error: 'You can only update your own assigned tasks'});
        return;
      }

      const now = new Date().toISOString();
      const prevStatus = assignment.status;
      const prevProgress = assignment.progress;

      assignment.status = parsed.data.status;
      assignment.progress =
        parsed.data.status === 'Awaiting Approval' && parsed.data.progress < 100
          ? 100
          : parsed.data.progress;
      assignment.lastUpdatedAt = now;

      const noteText = parsed.data.submissionNote?.trim() || '';
      const hasSubmissionContent =
        parsed.data.status === 'Awaiting Approval' ||
        noteText.length > 0 ||
        (uploadedFiles && uploadedFiles.length > 0);

      if (hasSubmissionContent) {
        assignment.submissions.unshift({
          id: crypto.randomUUID(),
          note: noteText,
          attachments: filesToAttachments(uploadedFiles, req.user!._id),
          submittedAt: now,
        });
      }

      const updated = await db.tasks.replace(task._id, task);
      await db.users.update(req.user!._id, {lastActiveAt: now});

      await db.taskHistory.create({
        taskId: task._id,
        taskCode: task.taskCode,
        taskTitle: task.title,
        internId: req.user!._id,
        internName: req.user!.name,
        previousStatus: prevStatus,
        newStatus: assignment.status,
        updatedBy: req.user!._id,
        updatedByName: req.user!.name,
        updatedByRole: 'intern',
        comment:
          noteText ||
          (assignment.status === 'Awaiting Approval'
            ? `Submitted completed work for admin review (${assignment.progress}%).`
            : `Updated progress from ${prevProgress}% to ${assignment.progress}%.`),
        adminFeedback: '',
      });

      const users = await db.users.list();
      const admins = users.filter((u) => u.role === 'admin' && u.isActive);

      const adminDashboardUrl = buildAdminDashboardUrl(req, task._id);
      if (parsed.data.status === 'Awaiting Approval') {
        await notifyAllAdmins({
          type: 'submission',
          title: `Awaiting approval: ${task.title}`,
          message: `${req.user!.name} submitted ${task.taskCode} for review (${assignment.progress}%).`,
          taskId: task._id,
        });
        await Promise.all(
          admins.map((admin) =>
            sendEmailNotification({
              toEmail: admin.email,
              toName: admin.name,
              subject: `[Intern Notification System] Task awaiting approval (${task.taskCode}): ${task.title}`,
              body: `Hi ${admin.name},\n\n${req.user!.name} (${req.user!.internCode}) submitted "${task.title}" (${task.taskCode}) for your approval.${
                noteText ? `\n\nSubmission note:\n${noteText}` : ''
              }\n\nOpen the Admin Dashboard to review, approve, or request changes:\n${adminDashboardUrl}`,
              html: buildActionEmailHtml({
                heading: `Awaiting Approval: ${task.taskCode}`,
                greeting: `Hi ${admin.name},`,
                intro: `${req.user!.name} submitted completed work for your review and approval.`,
                details: [
                  {label: 'Task ID', value: task.taskCode},
                  {label: 'Title', value: task.title},
                  {label: 'Intern', value: `${req.user!.name} (${req.user!.internCode})`},
                  {label: 'Status', value: `Awaiting Approval (${assignment.progress}%)`},
                ],
                description: noteText || undefined,
                ctaLabel: 'Review on Admin Dashboard',
                ctaUrl: adminDashboardUrl,
              }),
              kind: 'submission',
              taskId: task._id,
            }),
          ),
        );
      } else if (prevStatus !== assignment.status || prevProgress !== assignment.progress || noteText) {
        await notifyAllAdmins({
          type: 'progress_update',
          title: `Progress updated: ${task.title}`,
          message: `${req.user!.name} set ${task.taskCode} to ${assignment.status} (${assignment.progress}%).`,
          taskId: task._id,
        });
        await Promise.all(
          admins.map((admin) =>
            sendEmailNotification({
              toEmail: admin.email,
              toName: admin.name,
              subject: `[Intern Notification System] Progress update (${task.taskCode}): ${task.title}`,
              body: `Hi ${admin.name},\n\n${req.user!.name} (${req.user!.internCode}) updated "${task.title}" to ${assignment.status} (${assignment.progress}%).${
                noteText ? `\n\nUpdate note:\n${noteText}` : ''
              }\n\nOpen Admin Dashboard:\n${adminDashboardUrl}`,
              html: buildActionEmailHtml({
                heading: `Progress Update: ${task.taskCode}`,
                greeting: `Hi ${admin.name},`,
                intro: `${req.user!.name} posted a progress update on this task.`,
                details: [
                  {label: 'Task ID', value: task.taskCode},
                  {label: 'Title', value: task.title},
                  {label: 'Intern', value: `${req.user!.name} (${req.user!.internCode})`},
                  {label: 'Status', value: `${assignment.status} (${assignment.progress}%)`},
                ],
                description: noteText || undefined,
                ctaLabel: 'Open Admin Dashboard',
                ctaUrl: adminDashboardUrl,
              }),
              kind: 'progress_update',
              taskId: task._id,
            }),
          ),
        );
      }

      broadcastTaskSync(task._id, [req.user!._id]);

      const userMap = new Map(users.map((u) => [u._id, u]));
      res.json({task: serializeTaskForUser(updated || task, req.user!, userMap)});
    } catch (err) {
      for (const f of uploadedFiles || []) removeStoredFile(f.filename);
      console.error('Update progress error:', err);
      res.status(500).json({error: 'Failed to update progress'});
    }
  },
);

tasksRouter.post('/:id/comments', async (req: AuthedRequest, res) => {
  const parsed = commentSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({error: parsed.error.issues[0]?.message || 'Invalid comment'});
    return;
  }

  try {
    const viewer = req.user!;
    const task = await db.tasks.findById(req.params.id);
    if (!task) {
      res.status(404).json({error: 'Task not found'});
      return;
    }

    const targetInternId = viewer.role === 'intern' ? viewer._id : parsed.data.internId;
    if (!targetInternId) {
      res.status(400).json({error: 'Select an intern thread to comment on'});
      return;
    }

    const assignment = task.assignments.find((a) => a.internId === targetInternId);
    if (!assignment) {
      res.status(403).json({
        error:
          viewer.role === 'intern'
            ? 'You can only comment on your own assigned tasks'
            : 'That intern is not assigned to this task',
      });
      return;
    }

    const now = new Date().toISOString();
    assignment.comments.push({
      id: crypto.randomUUID(),
      authorId: viewer._id,
      authorName: viewer.name,
      authorRole: viewer.role,
      body: parsed.data.body,
      createdAt: now,
    });
    assignment.lastUpdatedAt = now;

    const updated = await db.tasks.replace(task._id, task);

    const users = await db.users.list();
    const userMap = new Map(users.map((u) => [u._id, u]));
    const internName = userMap.get(targetInternId)?.name || 'Intern';

    await db.taskHistory.create({
      taskId: task._id,
      taskCode: task.taskCode,
      taskTitle: task.title,
      internId: targetInternId,
      internName,
      previousStatus: assignment.status,
      newStatus: assignment.status,
      updatedBy: viewer._id,
      updatedByName: viewer.name,
      updatedByRole: viewer.role,
      comment: viewer.role === 'intern' ? parsed.data.body : '',
      adminFeedback: viewer.role === 'admin' ? parsed.data.body : '',
    });

    if (viewer.role === 'intern') {
      await notifyAllAdmins({
        type: 'comment',
        title: `New comment on ${task.title}`,
        message: `${viewer.name}: "${parsed.data.body.slice(0, 140)}"`,
        taskId: task._id,
      });
      const adminUrl = buildAdminDashboardUrl(req, task._id);
      const activeAdmins = users.filter((u) => u.role === 'admin' && u.isActive);
      await Promise.all(
        activeAdmins.map((admin) =>
          sendEmailNotification({
            toEmail: admin.email,
            toName: admin.name,
            subject: `[Intern Notification System] New comment (${task.taskCode}): ${task.title}`,
            body: `Hi ${admin.name},\n\n${viewer.name} commented on "${task.title}" (${task.taskCode}):\n"${parsed.data.body}"\n\nOpen Admin Dashboard to reply:\n${adminUrl}`,
            html: buildActionEmailHtml({
              heading: `New Comment: ${task.taskCode}`,
              greeting: `Hi ${admin.name},`,
              intro: `${viewer.name} added a comment on this task.`,
              details: [
                {label: 'Task ID', value: task.taskCode},
                {label: 'Title', value: task.title},
                {label: 'From', value: `${viewer.name} (Intern)`},
              ],
              description: parsed.data.body,
              ctaLabel: 'Open Admin Dashboard & Reply',
              ctaUrl: adminUrl,
            }),
            kind: 'progress_update',
            taskId: task._id,
          }),
        ),
      );
    } else {
      await createAndPushNotification({
        recipientId: targetInternId,
        type: 'feedback',
        title: `Feedback from ${viewer.name}: ${task.title}`,
        message: parsed.data.body.slice(0, 160),
        taskId: task._id,
      });
      const targetIntern = userMap.get(targetInternId);
      if (targetIntern && targetIntern.isActive) {
        const internUrl = buildInternDashboardUrl(req, task._id);
        await sendEmailNotification({
          toEmail: targetIntern.email,
          toName: targetIntern.name,
          subject: `[Intern Notification System] Admin comment (${task.taskCode}): ${task.title}`,
          body: `Hi ${targetIntern.name},\n\n${viewer.name} commented on "${task.title}" (${task.taskCode}):\n"${parsed.data.body}"\n\nOpen your Intern Dashboard to reply:\n${internUrl}`,
          html: buildActionEmailHtml({
            heading: `New Feedback: ${task.taskCode}`,
            greeting: `Hi ${targetIntern.name},`,
            intro: `${viewer.name} left a comment on your assigned task.`,
            details: [
              {label: 'Task ID', value: task.taskCode},
              {label: 'Title', value: task.title},
              {label: 'From', value: `${viewer.name} (Admin)`},
            ],
            description: parsed.data.body,
            ctaLabel: 'Open My Dashboard & Reply',
            ctaUrl: internUrl,
          }),
          kind: 'feedback',
          taskId: task._id,
        });
      }
    }

    broadcastTaskSync(task._id, [targetInternId]);

    res.status(201).json({task: serializeTaskForUser(updated || task, viewer, userMap)});
  } catch (err) {
    console.error('Add comment error:', err);
    res.status(500).json({error: 'Failed to post comment'});
  }
});

// Admin approves completion (Completed) OR requests changes (returns to In Progress!)
tasksRouter.post('/:id/review', requireRole('admin'), async (req: AuthedRequest, res) => {
  const parsed = reviewTaskSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({error: parsed.error.issues[0]?.message || 'Invalid review data'});
    return;
  }

  try {
    const task = await db.tasks.findById(req.params.id);
    if (!task) {
      res.status(404).json({error: 'Task not found'});
      return;
    }

    const assignment = task.assignments.find((a) => a.internId === parsed.data.internId);
    if (!assignment) {
      res.status(404).json({error: 'Assignment not found for this intern'});
      return;
    }

    const now = new Date().toISOString();
    const prevStatus = assignment.status;
    assignment.review = {
      decision: parsed.data.decision,
      comment: parsed.data.comment,
      reviewedBy: req.user!._id,
      reviewedByName: req.user!.name,
      reviewedAt: now,
    };

    if (parsed.data.decision === 'Approved') {
      assignment.status = 'Completed';
      assignment.progress = 100;
    } else {
      // Return task to In Progress per workflow specification
      assignment.status = 'In Progress';
      if (assignment.progress >= 100) assignment.progress = 75;
    }
    assignment.lastUpdatedAt = now;

    if (parsed.data.comment.trim()) {
      assignment.comments.push({
        id: crypto.randomUUID(),
        authorId: req.user!._id,
        authorName: req.user!.name,
        authorRole: 'admin',
        body: `[Review · ${parsed.data.decision}] ${parsed.data.comment.trim()}`,
        createdAt: now,
      });
    }

    const updated = await db.tasks.replace(task._id, task);

    const users = await db.users.list();
    const userMap = new Map(users.map((u) => [u._id, u]));
    const intern = userMap.get(assignment.internId);

    const feedbackMessage =
      parsed.data.comment.trim() ||
      (parsed.data.decision === 'Approved'
        ? `${req.user!.name} approved your submission.`
        : `${req.user!.name} requested changes. Task returned to In Progress.`);

    await db.taskHistory.create({
      taskId: task._id,
      taskCode: task.taskCode,
      taskTitle: task.title,
      internId: assignment.internId,
      internName: intern?.name || 'Intern',
      previousStatus: prevStatus,
      newStatus: assignment.status,
      updatedBy: req.user!._id,
      updatedByName: req.user!.name,
      updatedByRole: 'admin',
      comment:
        parsed.data.decision === 'Approved'
          ? 'Admin approved completed task.'
          : 'Admin requested changes and returned task to In Progress.',
      adminFeedback: feedbackMessage,
    });

    await createAndPushNotification({
      recipientId: assignment.internId,
      type: 'feedback',
      title:
        parsed.data.decision === 'Approved'
          ? `Task approved: ${task.title}`
          : `Changes requested: ${task.title}`,
      message: feedbackMessage,
      taskId: task._id,
    });

    if (intern) {
      const internUrl = buildInternDashboardUrl(req, task._id);
      await sendEmailNotification({
        toEmail: intern.email,
        toName: intern.name,
        subject:
          parsed.data.decision === 'Approved'
            ? `[Intern Notification System] Task approved (${task.taskCode}): ${task.title}`
            : `[Intern Notification System] Changes requested (${task.taskCode}): ${task.title}`,
        body: `Hi ${intern.name},\n\n${req.user!.name} reviewed your work on "${task.title}" (${task.taskCode}):\nDecision: ${parsed.data.decision}\nStatus: ${assignment.status}\n\nFeedback:\n${feedbackMessage}\n\nOpen your Intern Dashboard:\n${internUrl}`,
        html: buildActionEmailHtml({
          heading:
            parsed.data.decision === 'Approved'
              ? `Task Approved: ${task.taskCode}`
              : `Changes Requested: ${task.taskCode}`,
          greeting: `Hi ${intern.name},`,
          intro: `${req.user!.name} reviewed your submission for this task.`,
          details: [
            {label: 'Task ID', value: task.taskCode},
            {label: 'Title', value: task.title},
            {label: 'Decision', value: parsed.data.decision},
            {label: 'Status', value: assignment.status},
          ],
          description: feedbackMessage,
          ctaLabel: 'Open My Dashboard & Task',
          ctaUrl: internUrl,
        }),
        kind: 'feedback',
        taskId: task._id,
      });
    }

    broadcastTaskSync(task._id, [assignment.internId]);

    res.json({task: serializeTaskForUser(updated || task, req.user!, userMap)});
  } catch (err) {
    console.error('Review task error:', err);
    res.status(500).json({error: 'Failed to submit review'});
  }
});
