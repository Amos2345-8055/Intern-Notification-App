import {Router} from 'express';
import {requireAuth, type AuthedRequest} from '../auth.ts';
import {db} from '../store.ts';
import {isAssignmentOverdue, toSafeUser} from '../types.ts';

export const dashboardRouter = Router();

dashboardRouter.use(requireAuth);

dashboardRouter.get('/summary', async (req: AuthedRequest, res) => {
  try {
    const viewer = req.user!;
    const [tasks, users, notifications, history] = await Promise.all([
      db.tasks.list(),
      db.users.list(),
      db.notifications.listByRecipient(viewer._id),
      db.taskHistory.list(
        viewer.role === 'admin' ? {limit: 12} : {internId: viewer._id, limit: 10},
      ),
    ]);
    const userMap = new Map(users.map((u) => [u._id, u]));
    const unreadNotifications = notifications.filter((n) => !n.isRead).length;

    const now = Date.now();
    const next48h = now + 48 * 60 * 60 * 1000;

    if (viewer.role === 'admin') {
      let totalAssignments = 0;
      let assigned = 0;
      let viewed = 0;
      let inProgress = 0;
      let awaitingApproval = 0;
      let completed = 0;
      let overdue = 0;
      let progressTotal = 0;

      const byPriority = {Low: 0, Medium: 0, High: 0};
      const upcoming: Array<{
        taskId: string;
        taskCode: string;
        title: string;
        priority: string;
        deadline: string;
        internCount: number;
        avgProgress: number;
        isOverdue: boolean;
      }> = [];

      const reviewQueue: Array<{
        taskId: string;
        taskCode: string;
        taskTitle: string;
        internId: string;
        internName: string;
        internAvatarUrl: string;
        progress: number;
        submittedAt: string;
        deadline: string;
      }> = [];

      for (const task of tasks) {
        if (task.assignments.length === 0) continue;
        byPriority[task.priority] += 1;

        let taskOverdue = false;
        let taskProgSum = 0;

        for (const a of task.assignments) {
          totalAssignments += 1;
          progressTotal += a.progress;
          taskProgSum += a.progress;

          if (a.status === 'Assigned') assigned += 1;
          else if (a.status === 'Viewed') viewed += 1;
          else if (a.status === 'In Progress') inProgress += 1;
          else if (a.status === 'Awaiting Approval') {
            awaitingApproval += 1;
            const intern = userMap.get(a.internId);
            reviewQueue.push({
              taskId: task._id,
              taskCode: task.taskCode,
              taskTitle: task.title,
              internId: a.internId,
              internName: intern?.name || 'Intern',
              internAvatarUrl: intern?.avatarUrl || '',
              progress: a.progress,
              submittedAt: a.submissions[0]?.submittedAt || a.lastUpdatedAt,
              deadline: task.deadline,
            });
          } else if (a.status === 'Completed') completed += 1;

          if (isAssignmentOverdue(a.status, task.deadline)) {
            overdue += 1;
            taskOverdue = true;
          }
        }

        const deadlineMs = new Date(task.deadline).getTime();
        const hasOpenWork = task.assignments.some((a) => a.status !== 'Completed');
        if (hasOpenWork && (taskOverdue || deadlineMs <= next48h)) {
          upcoming.push({
            taskId: task._id,
            taskCode: task.taskCode,
            title: task.title,
            priority: task.priority,
            deadline: task.deadline,
            internCount: task.assignments.length,
            avgProgress: Math.round(taskProgSum / task.assignments.length),
            isOverdue: taskOverdue,
          });
        }
      }

      upcoming.sort((a, b) => new Date(a.deadline).getTime() - new Date(b.deadline).getTime());
      reviewQueue.sort(
        (a, b) => new Date(b.submittedAt).getTime() - new Date(a.submittedAt).getTime(),
      );

      const interns = users
        .filter((u) => u.role === 'intern')
        .map((intern) => {
          let total = 0;
          let comp = 0;
          let ov = 0;
          let progSum = 0;
          let latest: string | null = intern.lastActiveAt;

          for (const task of tasks) {
            const a = task.assignments.find((x) => x.internId === intern._id);
            if (!a) continue;
            total += 1;
            progSum += a.progress;
            if (a.status === 'Completed') comp += 1;
            if (isAssignmentOverdue(a.status, task.deadline)) ov += 1;
            if (!latest || new Date(a.lastUpdatedAt).getTime() > new Date(latest).getTime()) {
              latest = a.lastUpdatedAt;
            }
          }

          return {
            ...toSafeUser(intern),
            totalTasks: total,
            completedTasks: comp,
            overdueTasks: ov,
            avgProgress: total > 0 ? Math.round(progSum / total) : 0,
            lastUpdate: latest,
          };
        });

      const recentInterns = [...interns]
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
        .slice(0, 5);

      const activeInterns = interns.filter((i) => i.isActive).length;
      const inactiveInterns = interns.length - activeInterns;

      res.json({
        role: 'admin',
        counts: {
          totalInterns: interns.length,
          activeInterns,
          inactiveInterns,
          totalTasks: tasks.length,
          totalAssignments,
          assigned,
          viewed,
          pending: assigned + viewed,
          inProgress,
          awaitingApproval,
          completed,
          overdue,
          avgProgress: totalAssignments > 0 ? Math.round(progressTotal / totalAssignments) : 0,
          unreadNotifications,
        },
        byPriority,
        internProgress: interns,
        recentInterns,
        recentActivities: history,
        reviewQueue: reviewQueue.slice(0, 6),
        upcomingDeadlines: upcoming.slice(0, 8),
        recentNotifications: notifications.slice(0, 6),
      });
      return;
    }

    // Intern personal summary
    let assigned = 0;
    let viewed = 0;
    let inProgress = 0;
    let awaitingApproval = 0;
    let completed = 0;
    let overdue = 0;
    let total = 0;
    let progSum = 0;

    const myUpcoming: Array<{
      taskId: string;
      taskCode: string;
      title: string;
      priority: string;
      deadline: string;
      status: string;
      progress: number;
      isOverdue: boolean;
    }> = [];

    const recentTasks: Array<{
      taskId: string;
      taskCode: string;
      title: string;
      priority: string;
      deadline: string;
      status: string;
      progress: number;
      isOverdue: boolean;
      createdAt: string;
    }> = [];

    for (const task of tasks) {
      const a = task.assignments.find((x) => x.internId === viewer._id);
      if (!a) continue;
      total += 1;
      progSum += a.progress;
      const isOv = isAssignmentOverdue(a.status, task.deadline);

      if (a.status === 'Assigned') assigned += 1;
      else if (a.status === 'Viewed') viewed += 1;
      else if (a.status === 'In Progress') inProgress += 1;
      else if (a.status === 'Awaiting Approval') awaitingApproval += 1;
      else if (a.status === 'Completed') completed += 1;

      if (isOv) overdue += 1;

      recentTasks.push({
        taskId: task._id,
        taskCode: task.taskCode,
        title: task.title,
        priority: task.priority,
        deadline: task.deadline,
        status: a.status,
        progress: a.progress,
        isOverdue: isOv,
        createdAt: task.createdAt,
      });

      if (a.status !== 'Completed') {
        myUpcoming.push({
          taskId: task._id,
          taskCode: task.taskCode,
          title: task.title,
          priority: task.priority,
          deadline: task.deadline,
          status: a.status,
          progress: a.progress,
          isOverdue: isOv,
        });
      }
    }

    myUpcoming.sort((a, b) => new Date(a.deadline).getTime() - new Date(b.deadline).getTime());

    res.json({
      role: 'intern',
      counts: {
        totalTasks: total,
        assigned,
        viewed,
        pending: assigned + viewed,
        inProgress,
        awaitingApproval,
        completed,
        overdue,
        avgProgress: total > 0 ? Math.round(progSum / total) : 0,
        unreadNotifications,
      },
      recentTasks: recentTasks.slice(0, 6),
      upcomingDeadlines: myUpcoming.slice(0, 8),
      recentNotifications: notifications.slice(0, 6),
    });
  } catch (err) {
    console.error('Dashboard summary error:', err);
    res.status(500).json({error: 'Failed to load dashboard summary'});
  }
});
