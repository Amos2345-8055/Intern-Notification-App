import {buildAdminDashboardUrl, buildInternDashboardUrl} from './config.ts';
import {buildActionEmailHtml, sendEmailNotification} from './mailer.ts';
import {createAndPushNotification, notifyAllAdmins} from './notifier.ts';
import {db} from './store.ts';

const DAY_MS = 24 * 60 * 60 * 1000;
const CHECK_INTERVAL_MS = 5 * 60 * 1000; // Every 5 minutes

export async function runDeadlineSweep(): Promise<void> {
  const [tasks, users] = await Promise.all([db.tasks.list(), db.users.list()]);
  const userMap = new Map(users.map((u) => [u._id, u]));
  const now = Date.now();

  for (const task of tasks) {
    const deadlineMs = new Date(task.deadline).getTime();
    const diffMs = deadlineMs - now;
    let taskChanged = false;

    for (const assignment of task.assignments) {
      if (assignment.status === 'Completed') continue;
      const intern = userMap.get(assignment.internId);
      if (!intern || !intern.isActive) continue;

      // 24-hour approaching deadline reminder (between 0 and 24 hours remaining)
      if (diffMs > 0 && diffMs <= DAY_MS && !assignment.reminder24hSent) {
        assignment.reminder24hSent = true;
        taskChanged = true;

        const dueLabel = new Date(task.deadline).toLocaleString('en-US', {
          month: 'short',
          day: 'numeric',
          hour: 'numeric',
          minute: '2-digit',
        });

        await createAndPushNotification({
          recipientId: intern._id,
          type: 'deadline_reminder',
          title: `Deadline in under 24h: ${task.title}`,
          message: `This task is due on ${dueLabel}. Current progress: ${assignment.progress}%.`,
          taskId: task._id,
        });

        const dashboardUrl = buildInternDashboardUrl(undefined, task._id);
        await sendEmailNotification({
          toEmail: intern.email,
          toName: intern.name,
          subject: `[Intern Notification System] Deadline reminder (${task.taskCode}): ${task.title}`,
          body: `Hi ${intern.name},\n\nYour assigned task "${task.title}" (${task.taskCode}, ${task.priority} priority) is due on ${dueLabel}.\nCurrent status: ${assignment.status} (${assignment.progress}%).\n\nOpen your Intern Dashboard to update progress or submit your work:\n${dashboardUrl}`,
          html: buildActionEmailHtml({
            heading: `Deadline Reminder: ${task.taskCode}`,
            greeting: `Hi ${intern.name},`,
            intro: 'This task is due in less than 24 hours. Open your Intern Dashboard to update your progress or submit your completed work.',
            details: [
              {label: 'Task ID', value: task.taskCode},
              {label: 'Title', value: task.title},
              {label: 'Priority', value: task.priority},
              {label: 'Deadline', value: dueLabel},
              {label: 'Current Status', value: `${assignment.status} (${assignment.progress}%)`},
            ],
            ctaLabel: 'Open My Dashboard & Task',
            ctaUrl: dashboardUrl,
          }),
          kind: 'deadline_reminder',
          taskId: task._id,
        });
      }

      // Overdue alert for Admins (computed from deadline, never stored as a task status)
      if (diffMs < 0 && !assignment.overdueNotified) {
        assignment.overdueNotified = true;
        taskChanged = true;

        const dueLabel = new Date(task.deadline).toLocaleString('en-US', {
          month: 'short',
          day: 'numeric',
          hour: 'numeric',
          minute: '2-digit',
        });

        await notifyAllAdmins({
          type: 'overdue',
          title: `Task overdue: ${task.title}`,
          message: `${intern.name} has not completed this task (due ${dueLabel}, status: ${assignment.status}).`,
          taskId: task._id,
        });

        const admins = users.filter((u) => u.role === 'admin' && u.isActive);
        const adminUrl = buildAdminDashboardUrl(undefined, task._id);
        await Promise.all(
          admins.map((admin) =>
            sendEmailNotification({
              toEmail: admin.email,
              toName: admin.name,
              subject: `[Intern Notification System] Task overdue (${task.taskCode}): ${task.title}`,
              body: `Hi ${admin.name},\n\n${intern.name}'s assigned task "${task.title}" (${task.taskCode}) is now overdue (due ${dueLabel}, status: ${assignment.status}, progress: ${assignment.progress}%).\n\nOpen your Admin Dashboard:\n${adminUrl}`,
              html: buildActionEmailHtml({
                heading: `Task Overdue: ${task.taskCode}`,
                greeting: `Hi ${admin.name},`,
                intro: `${intern.name} has not yet completed this task past its deadline.`,
                details: [
                  {label: 'Task ID', value: task.taskCode},
                  {label: 'Title', value: task.title},
                  {label: 'Intern', value: intern.name},
                  {label: 'Deadline', value: dueLabel},
                  {label: 'Current Status', value: `${assignment.status} (${assignment.progress}%)`},
                ],
                ctaLabel: 'Open Admin Dashboard',
                ctaUrl: adminUrl,
              }),
              kind: 'deadline_reminder',
              taskId: task._id,
            }),
          ),
        );
      }
    }

    if (taskChanged) {
      await db.tasks.replace(task._id, task);
    }
  }
}

let timer: NodeJS.Timeout | null = null;

export function startDeadlineScheduler(): void {
  if (timer) return;
  void runDeadlineSweep().catch((err) => {
    console.warn('Initial deadline sweep failed:', err instanceof Error ? err.message : err);
  });
  timer = setInterval(() => {
    void runDeadlineSweep().catch((err) => {
      console.warn('Deadline sweep error:', err instanceof Error ? err.message : err);
    });
  }, CHECK_INTERVAL_MS);
  if (typeof timer.unref === 'function') {
    timer.unref();
  }
}
