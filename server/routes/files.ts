import fs from 'node:fs';
import {Router} from 'express';
import {requireAuth, type AuthedRequest} from '../auth.ts';
import {db} from '../store.ts';
import type {AttachmentRecord} from '../types.ts';
import {resolveSafeUploadPath} from '../uploads.ts';

export const filesRouter = Router();

filesRouter.get('/:fileId/download', requireAuth, async (req: AuthedRequest, res) => {
  try {
    const fileId = req.params.fileId;
    const viewer = req.user!;
    const tasks = await db.tasks.list();

    let foundFile: AttachmentRecord | null = null;
    let authorized = false;

    for (const task of tasks) {
      const isAssigned = task.assignments.some((a) => a.internId === viewer._id);
      const taskAtt = task.attachments.find((a) => a.id === fileId);
      if (taskAtt) {
        foundFile = taskAtt;
        authorized = viewer.role === 'admin' || isAssigned;
        break;
      }
      for (const a of task.assignments) {
        for (const sub of a.submissions) {
          const subAtt = sub.attachments.find((x) => x.id === fileId);
          if (subAtt) {
            foundFile = subAtt;
            authorized = viewer.role === 'admin' || a.internId === viewer._id;
            break;
          }
        }
        if (foundFile) break;
      }
      if (foundFile) break;
    }

    if (!foundFile) {
      res.status(404).json({error: 'File not found'});
      return;
    }
    if (!authorized) {
      res.status(403).json({error: 'You do not have access to this file'});
      return;
    }

    const filePath = resolveSafeUploadPath(foundFile.storedName);
    if (!filePath || !fs.existsSync(filePath)) {
      res.status(404).json({error: 'Stored file is unavailable'});
      return;
    }

    const safeDownloadName = foundFile.originalName.replace(/["\r\n]/g, '_');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Disposition', `attachment; filename="${safeDownloadName}"`);
    res.setHeader('Content-Type', foundFile.mimeType || 'application/octet-stream');
    fs.createReadStream(filePath).pipe(res);
  } catch (err) {
    console.error('File download error:', err);
    res.status(500).json({error: 'Failed to download file'});
  }
});
