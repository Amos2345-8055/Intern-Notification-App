import crypto from 'node:crypto';
import {Router, type Request} from 'express';
import {
  hashPassword,
  requireAuth,
  requireRole,
  signToken,
  type AuthedRequest,
} from '../auth.ts';
import {sendEmailNotification} from '../mailer.ts';
import {notifyAllAdmins} from '../notifier.ts';
import {db} from '../store.ts';
import {toSafeUser, type InvitationRecord} from '../types.ts';
import {acceptInvitationSchema, createInvitationSchema} from '../validation.ts';

export const invitationsRouter = Router();

const INVITE_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

function hashInviteToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

function buildInviteUrl(req: Request, rawToken: string): string {
  const configured = (process.env.APP_URL || '').trim().replace(/\/+$/, '');
  let baseUrl = '';
  if (configured && /^https?:\/\//i.test(configured)) {
    baseUrl = configured;
  } else {
    const rawProto = String(req.headers['x-forwarded-proto'] || req.protocol || 'http')
      .split(',')[0]
      .trim()
      .toLowerCase();
    const proto = rawProto === 'https' ? 'https' : 'http';
    const host = String(req.headers['x-forwarded-host'] || req.get('host') || 'localhost:3000')
      .split(',')[0]
      .trim();
    baseUrl = `${proto}://${host}`;
  }
  return `${baseUrl}/?invite=${encodeURIComponent(rawToken)}`;
}

function serializeInvitation(inv: InvitationRecord) {
  const isExpired = inv.status === 'pending' && new Date(inv.expiresAt).getTime() < Date.now();
  return {
    _id: inv._id,
    email: inv.email,
    name: inv.name,
    department: inv.department,
    title: inv.title,
    status: inv.status,
    isExpired,
    invitedByName: inv.invitedByName,
    expiresAt: inv.expiresAt,
    acceptedAt: inv.acceptedAt,
    createdAt: inv.createdAt,
  };
}

// Public: Verify invite token so intern can confirm email ID and create password
invitationsRouter.get('/verify', async (req, res) => {
  const rawToken = typeof req.query.token === 'string' ? req.query.token.trim() : '';
  if (rawToken.length < 16) {
    res.status(400).json({valid: false, error: 'Invalid invitation link'});
    return;
  }

  try {
    const tokenHash = hashInviteToken(rawToken);
    const inv = await db.invitations.findByTokenHash(tokenHash);
    if (!inv || inv.status !== 'pending') {
      res.status(404).json({
        valid: false,
        error: 'This invitation link is no longer active or has already been used.',
      });
      return;
    }
    if (new Date(inv.expiresAt).getTime() < Date.now()) {
      res.status(410).json({
        valid: false,
        error: 'This invitation link has expired. Ask your Admin to resend it.',
      });
      return;
    }
    res.json({
      valid: true,
      invitation: {
        email: inv.email,
        name: inv.name,
        department: inv.department,
        title: inv.title,
        invitedByName: inv.invitedByName,
        expiresAt: inv.expiresAt,
      },
    });
  } catch (err) {
    console.error('Verify invite error:', err);
    res.status(500).json({valid: false, error: 'Unable to verify invitation link'});
  }
});

// Public: Accept invite, create intern account with chosen password, and return JWT
const acceptInFlight = new Set<string>();

invitationsRouter.post('/accept', async (req, res) => {
  const parsed = acceptInvitationSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({error: parsed.error.issues[0]?.message || 'Invalid registration data'});
    return;
  }

  const tokenHash = hashInviteToken(parsed.data.token);
  if (acceptInFlight.has(tokenHash)) {
    res.status(409).json({error: 'Invitation acceptance is already in progress'});
    return;
  }

  acceptInFlight.add(tokenHash);
  try {
    const inv = await db.invitations.findByTokenHash(tokenHash);
    if (!inv || inv.status !== 'pending') {
      res.status(400).json({
        error: 'This invitation link is invalid or has already been used.',
      });
      return;
    }

    if (new Date(inv.expiresAt).getTime() < Date.now()) {
      res.status(410).json({
        error: 'This invitation link has expired. Ask your Admin to resend it.',
      });
      return;
    }

    const existingUser = await db.users.findByEmail(inv.email);
    if (existingUser) {
      res.status(409).json({
        error: 'An account with this email already exists. Please sign in instead.',
      });
      return;
    }

    const now = new Date().toISOString();
    const passwordHash = await hashPassword(parsed.data.password);
    const createdUser = await db.users.create({
      name: parsed.data.name.trim(),
      email: inv.email,
      passwordHash,
      role: 'intern',
      department: inv.department,
      title: inv.title,
      avatarUrl: '',
      isActive: true,
      lastActiveAt: now,
    });

    await db.invitations.update(inv._id, {
      status: 'accepted',
      name: createdUser.name,
      acceptedAt: now,
    });

    await notifyAllAdmins({
      type: 'comment',
      title: `Intern joined: ${createdUser.name}`,
      message: `${createdUser.email} accepted the invitation and created their password.`,
    });

    const token = signToken(createdUser);
    res.status(201).json({
      token,
      user: toSafeUser(createdUser),
    });
  } catch (err) {
    console.error('Accept invite error:', err);
    res.status(500).json({error: 'Unable to complete registration'});
  } finally {
    acceptInFlight.delete(tokenHash);
  }
});

// Admin-only invitation management routes
invitationsRouter.get('/', requireAuth, requireRole('admin'), async (_req: AuthedRequest, res) => {
  try {
    const all = await db.invitations.list();
    res.json({invitations: all.map(serializeInvitation)});
  } catch (err) {
    console.error('List invitations error:', err);
    res.status(500).json({error: 'Failed to load invitations'});
  }
});

invitationsRouter.post('/', requireAuth, requireRole('admin'), async (req: AuthedRequest, res) => {
  const parsed = createInvitationSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({error: parsed.error.issues[0]?.message || 'Invalid invitation details'});
    return;
  }

  try {
    const normalizedEmail = parsed.data.email.trim().toLowerCase();
    const existingUser = await db.users.findByEmail(normalizedEmail);
    if (existingUser) {
      res.status(409).json({
        error: 'An account with this email already exists in your workspace.',
      });
      return;
    }

    const existingPending = await db.invitations.findPendingByEmail(normalizedEmail);
    if (existingPending) {
      await db.invitations.update(existingPending._id, {status: 'revoked'});
    }

    const rawToken = crypto.randomBytes(32).toString('hex');
    const tokenHash = hashInviteToken(rawToken);
    const expiresAt = new Date(Date.now() + INVITE_TTL_MS).toISOString();

    const created = await db.invitations.create({
      email: normalizedEmail,
      name: parsed.data.name.trim(),
      department: parsed.data.department.trim(),
      title: parsed.data.title.trim(),
      tokenHash,
      status: 'pending',
      invitedBy: req.user!._id,
      invitedByName: req.user!.name,
      expiresAt,
      acceptedAt: null,
    });

    const inviteUrl = buildInviteUrl(req, rawToken);
    const dueLabel = new Date(expiresAt).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });

    const emailResult = await sendEmailNotification({
      toEmail: created.email,
      toName: created.name || created.email,
      subject: '[Cadence] You are invited to join as an Intern',
      body: `Hi ${created.name || 'there'},\n\n${req.user!.name} invited you to join Cadence as ${created.title} (${created.department}).\n\nYour registered email ID: ${created.email}\n\nOpen the secure link below to create your password and access your Intern Dashboard:\n${inviteUrl}\n\nThis invitation link expires on ${dueLabel}.`,
      kind: 'invitation',
      taskId: null,
    });

    res.status(201).json({
      invitation: serializeInvitation(created),
      inviteUrl,
      emailDelivery: emailResult.deliveryStatus,
      emailError: emailResult.errorMessage,
    });
  } catch (err) {
    console.error('Create invitation error:', err);
    res.status(500).json({error: 'Failed to send invitation'});
  }
});

invitationsRouter.post(
  '/:id/resend',
  requireAuth,
  requireRole('admin'),
  async (req: AuthedRequest, res) => {
    try {
      const inv = await db.invitations.findById(req.params.id);
      if (!inv) {
        res.status(404).json({error: 'Invitation not found'});
        return;
      }
      if (inv.status === 'accepted') {
        res.status(400).json({error: 'This invitation has already been accepted'});
        return;
      }

      const rawToken = crypto.randomBytes(32).toString('hex');
      const tokenHash = hashInviteToken(rawToken);
      const expiresAt = new Date(Date.now() + INVITE_TTL_MS).toISOString();

      const updated = await db.invitations.update(inv._id, {
        status: 'pending',
        tokenHash,
        expiresAt,
      });
      if (!updated) {
        res.status(404).json({error: 'Invitation not found'});
        return;
      }

      const inviteUrl = buildInviteUrl(req, rawToken);
      const dueLabel = new Date(expiresAt).toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      });

      const emailResult = await sendEmailNotification({
        toEmail: updated.email,
        toName: updated.name || updated.email,
        subject: '[Cadence] Reminder: Set up your Intern account',
        body: `Hi ${updated.name || 'there'},\n\nHere is your updated invitation link for Cadence (${updated.email}):\n${inviteUrl}\n\nClick the link to create your password and access your Intern Dashboard. This link expires on ${dueLabel}.`,
        kind: 'invitation',
        taskId: null,
      });

      res.json({
        invitation: serializeInvitation(updated),
        inviteUrl,
        emailDelivery: emailResult.deliveryStatus,
        emailError: emailResult.errorMessage,
      });
    } catch (err) {
      console.error('Resend invitation error:', err);
      res.status(500).json({error: 'Failed to resend invitation'});
    }
  },
);

invitationsRouter.delete(
  '/:id',
  requireAuth,
  requireRole('admin'),
  async (req: AuthedRequest, res) => {
    try {
      const inv = await db.invitations.findById(req.params.id);
      if (!inv) {
        res.status(404).json({error: 'Invitation not found'});
        return;
      }
      if (inv.status === 'accepted') {
        res.status(400).json({error: 'Accepted invitations cannot be revoked'});
        return;
      }
      const updated = await db.invitations.update(inv._id, {status: 'revoked'});
      res.json({invitation: updated ? serializeInvitation(updated) : null});
    } catch (err) {
      console.error('Revoke invitation error:', err);
      res.status(500).json({error: 'Failed to revoke invitation'});
    }
  },
);
