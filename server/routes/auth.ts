import crypto from 'node:crypto';
import {Router, type Request} from 'express';
import {
  ADMIN_INITIAL_PASSWORD,
  EMAIL_PROVIDER,
  IS_SMTP_CONFIGURED,
} from '../config.ts';
import {
  hashPassword,
  requireAuth,
  signToken,
  verifyPassword,
  type AuthedRequest,
} from '../auth.ts';
import {sendEmailNotification} from '../mailer.ts';
import {createAndPushNotification, notifyAllAdmins} from '../notifier.ts';
import {seedPrimaryIntern} from '../seed.ts';
import {db, getStorageMode} from '../store.ts';
import {toSafeUser} from '../types.ts';
import {
  changePasswordSchema,
  consumeAuthTokenSchema,
  forgotPasswordSchema,
  loginSchema,
  setupAdminSchema,
  updatePreferencesSchema,
  updateProfileSchema,
} from '../validation.ts';

export const authRouter = Router();

const RESET_TTL_MS = 60 * 60 * 1000; // 1 hour

export function hashAuthToken(raw: string): string {
  return crypto.createHash('sha256').update(raw).digest('hex');
}

export function buildAppUrl(req: Request, queryParam: string, rawToken: string): string {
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
  return `${baseUrl}/?${queryParam}=${encodeURIComponent(rawToken)}`;
}

authRouter.get('/bootstrap-status', async (_req, res) => {
  try {
    const adminCount = await db.users.countByRole('admin');
    const needsSetup = adminCount === 0 && !ADMIN_INITIAL_PASSWORD;
    res.json({
      needsSetup,
      adminCount,
      storageMode: getStorageMode(),
      smtpConfigured: IS_SMTP_CONFIGURED,
      emailProvider: EMAIL_PROVIDER,
    });
  } catch {
    res.status(500).json({error: 'Failed to check workspace status'});
  }
});

let setupInFlight = false;

authRouter.post('/setup', async (req, res) => {
  if (setupInFlight) {
    res.status(409).json({error: 'Workspace setup is already in progress'});
    return;
  }
  const parsed = setupAdminSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({error: parsed.error.issues[0]?.message || 'Invalid setup data'});
    return;
  }

  setupInFlight = true;
  try {
    const adminCount = await db.users.countByRole('admin');
    if (adminCount > 0 || ADMIN_INITIAL_PASSWORD) {
      res.status(403).json({
        error: 'Initial admin account has already been configured. Please sign in instead.',
      });
      return;
    }

    const existing = await db.users.findByEmail(parsed.data.email);
    if (existing) {
      res.status(409).json({error: 'An account with this email already exists'});
      return;
    }

    const passwordHash = await hashPassword(parsed.data.password);
    const admin = await db.users.create({
      name: parsed.data.name,
      email: parsed.data.email,
      passwordHash,
      role: 'admin',
      department: parsed.data.department || 'Operations',
      title: parsed.data.title || 'Program Administrator',
      avatarUrl: '',
      isActive: true,
      accountActivated: true,
      lastActiveAt: new Date().toISOString(),
    });

    const shouldSeed = parsed.data.seedSampleData !== false;
    if (shouldSeed) {
      const samplePw = parsed.data.sampleInternPassword || parsed.data.password;
      await seedPrimaryIntern(admin, samplePw);
    }

    const token = signToken(admin);
    res.status(201).json({
      token,
      user: toSafeUser(admin),
      seededSampleData: shouldSeed,
    });
  } catch (err) {
    console.error('Setup error:', err);
    res.status(500).json({error: 'Unable to initialize workspace'});
  } finally {
    setupInFlight = false;
  }
});

authRouter.post('/login', async (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({error: parsed.error.issues[0]?.message || 'Invalid credentials'});
    return;
  }

  try {
    const {email, password, expectedRole, rememberMe} = parsed.data;
    let user = await db.users.findByEmail(email);

    if (!user && ADMIN_INITIAL_PASSWORD && expectedRole !== 'intern') {
      const adminCount = await db.users.countByRole('admin');
      if (adminCount === 0 && password === ADMIN_INITIAL_PASSWORD) {
        const passwordHash = await hashPassword(password);
        user = await db.users.create({
          name: 'Workspace Admin',
          email,
          passwordHash,
          role: 'admin',
          department: 'Operations',
          title: 'Program Administrator',
          avatarUrl: '',
          isActive: true,
          accountActivated: true,
          lastActiveAt: new Date().toISOString(),
        });
      }
    }

    if (!user) {
      res.status(401).json({error: 'Invalid email or password'});
      return;
    }

    if (expectedRole && user.role !== expectedRole) {
      res.status(403).json({
        error:
          expectedRole === 'admin'
            ? 'This email belongs to an Intern account. Please switch to Intern Login.'
            : 'This email belongs to an Admin account. Please switch to Admin Login.',
      });
      return;
    }

    if (!user.accountActivated) {
      res.status(403).json({
        error:
          'Your account has not been activated yet. Open the activation link sent to your email to set your password.',
      });
      return;
    }

    if (!user.isActive) {
      res.status(403).json({
        error: 'This account has been deactivated. Contact your administrator.',
      });
      return;
    }

    let valid = await verifyPassword(password, user.passwordHash);
    if (!valid && user.role === 'admin' && ADMIN_INITIAL_PASSWORD && password === ADMIN_INITIAL_PASSWORD) {
      valid = true;
    }

    if (!valid) {
      res.status(401).json({error: 'Invalid email or password'});
      return;
    }

    const now = new Date().toISOString();
    await db.users.update(user._id, {lastActiveAt: now});
    const token = signToken(user, Boolean(rememberMe));
    res.json({
      token,
      user: toSafeUser({...user, lastActiveAt: now}),
    });
  } catch (err) {
    console.error('Login error:', err);
    res.status(500).json({error: 'Sign in failed'});
  }
});

authRouter.get('/me', requireAuth, async (req: AuthedRequest, res) => {
  res.json({
    user: req.user,
    storageMode: getStorageMode(),
    smtpConfigured: IS_SMTP_CONFIGURED,
  });
});

// Forgot password: always return generic success to avoid email enumeration
authRouter.post('/forgot-password', async (req, res) => {
  const parsed = forgotPasswordSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({error: parsed.error.issues[0]?.message || 'Enter a valid email address'});
    return;
  }

  try {
    const email = parsed.data.email.trim().toLowerCase();
    const user = await db.users.findByEmail(email);

    if (user && user.isActive) {
      await db.authTokens.invalidateForUser(user._id, 'password_reset');
      const rawToken = crypto.randomBytes(32).toString('hex');
      const tokenHash = hashAuthToken(rawToken);
      const expiresAt = new Date(Date.now() + RESET_TTL_MS).toISOString();

      await db.authTokens.create({
        userId: user._id,
        email: user.email,
        purpose: 'password_reset',
        tokenHash,
        expiresAt,
        usedAt: null,
      });

      const resetUrl = buildAppUrl(req, 'reset', rawToken);
      await sendEmailNotification({
        toEmail: user.email,
        toName: user.name,
        subject: '[Intern Notification System] Reset your password',
        body: `Hi ${user.name},\n\nWe received a request to reset the password for your account (${user.email}).\n\nOpen this secure link within 1 hour to choose a new password:\n${resetUrl}\n\nIf you did not request this, you can safely ignore this email.`,
        kind: 'password_reset',
        taskId: null,
      });
    }

    res.json({
      message: IS_SMTP_CONFIGURED
        ? 'If an active account matches that email, a password reset link has been sent to the inbox.'
        : 'If an active account matches that email, a password reset link has been generated and recorded in Email Logs.',
      smtpConfigured: IS_SMTP_CONFIGURED,
    });
  } catch (err) {
    console.error('Forgot password error:', err);
    res.status(500).json({error: 'Unable to process password reset request'});
  }
});

// Verify activation or password reset link
authRouter.get('/verify-token', async (req, res) => {
  const rawToken = typeof req.query.token === 'string' ? req.query.token.trim() : '';
  const purpose =
    req.query.purpose === 'activation' || req.query.purpose === 'password_reset'
      ? req.query.purpose
      : null;

  if (rawToken.length < 16 || !purpose) {
    res.status(400).json({valid: false, error: 'Invalid link.'});
    return;
  }

  try {
    const tokenHash = hashAuthToken(rawToken);
    const record = await db.authTokens.findByTokenHash(tokenHash, purpose);
    if (!record || record.usedAt) {
      res.status(404).json({
        valid: false,
        error:
          purpose === 'activation'
            ? 'This activation link is invalid or has already been used.'
            : 'This password reset link is invalid or has already been used.',
      });
      return;
    }

    if (new Date(record.expiresAt).getTime() < Date.now()) {
      res.status(410).json({
        valid: false,
        error:
          purpose === 'activation'
            ? 'This activation link has expired. Ask your Admin to resend it.'
            : 'This password reset link has expired. Request a new one from Forgot Password.',
      });
      return;
    }

    const user = await db.users.findById(record.userId);
    if (!user) {
      res.status(404).json({valid: false, error: 'Account not found.'});
      return;
    }

    res.json({
      valid: true,
      account: {
        name: user.name,
        email: user.email,
        internCode: user.internCode,
        collegeName: user.collegeName,
        role: user.role,
      },
    });
  } catch (err) {
    console.error('Verify token error:', err);
    res.status(500).json({valid: false, error: 'Unable to verify link.'});
  }
});

// Activate intern account (set password from welcome email link)
authRouter.post('/activate-account', async (req, res) => {
  const parsed = consumeAuthTokenSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({error: parsed.error.issues[0]?.message || 'Invalid activation request'});
    return;
  }

  try {
    const tokenHash = hashAuthToken(parsed.data.token);
    const record = await db.authTokens.findByTokenHash(tokenHash, 'activation');
    if (!record || record.usedAt) {
      res.status(400).json({error: 'This activation link is invalid or has already been used.'});
      return;
    }
    if (new Date(record.expiresAt).getTime() < Date.now()) {
      res.status(410).json({error: 'This activation link has expired. Ask your Admin to resend it.'});
      return;
    }

    const user = await db.users.findById(record.userId);
    if (!user) {
      res.status(404).json({error: 'Account not found.'});
      return;
    }

    const passwordHash = await hashPassword(parsed.data.password);
    const now = new Date().toISOString();
    await db.users.update(user._id, {
      passwordHash,
      accountActivated: true,
      isActive: true,
      lastActiveAt: now,
    });
    await db.authTokens.markUsed(record._id);

    await createAndPushNotification({
      recipientId: user._id,
      type: 'account_activated',
      title: 'Account activated successfully',
      message: `Welcome ${user.name}! Your Intern ID is ${user.internCode}. You can now view tasks and submit updates.`,
    });

    await notifyAllAdmins({
      type: 'account_activated',
      title: `Intern account activated: ${user.name}`,
      message: `${user.internCode} (${user.email}) activated their account and set a password.`,
    });

    res.json({
      activated: true,
      email: user.email,
      internCode: user.internCode,
      name: user.name,
    });
  } catch (err) {
    console.error('Activate account error:', err);
    res.status(500).json({error: 'Unable to activate account.'});
  }
});

// Reset password from email link
authRouter.post('/reset-password', async (req, res) => {
  const parsed = consumeAuthTokenSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({error: parsed.error.issues[0]?.message || 'Invalid password reset data'});
    return;
  }

  try {
    const tokenHash = hashAuthToken(parsed.data.token);
    const record = await db.authTokens.findByTokenHash(tokenHash, 'password_reset');
    if (!record || record.usedAt) {
      res.status(400).json({error: 'This password reset link is invalid or has already been used.'});
      return;
    }
    if (new Date(record.expiresAt).getTime() < Date.now()) {
      res.status(410).json({error: 'This password reset link has expired. Please request a new link.'});
      return;
    }

    const user = await db.users.findById(record.userId);
    if (!user) {
      res.status(404).json({error: 'Account not found.'});
      return;
    }

    const passwordHash = await hashPassword(parsed.data.password);
    await db.users.update(user._id, {passwordHash, accountActivated: true});
    await db.authTokens.markUsed(record._id);

    await createAndPushNotification({
      recipientId: user._id,
      type: 'system',
      title: 'Password updated',
      message: 'Your account password was successfully reset.',
    });

    res.json({reset: true, role: user.role, email: user.email});
  } catch (err) {
    console.error('Reset password error:', err);
    res.status(500).json({error: 'Unable to reset password.'});
  }
});

// Update logged-in user's permitted profile fields (never internCode, role, email, or isActive)
authRouter.patch('/profile', requireAuth, async (req: AuthedRequest, res) => {
  const parsed = updateProfileSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({error: parsed.error.issues[0]?.message || 'Invalid profile update'});
    return;
  }

  try {
    const current = req.user!;
    const patch: Parameters<typeof db.users.update>[1] = {};
    if (parsed.data.name !== undefined) patch.name = parsed.data.name;
    if (parsed.data.phone !== undefined) patch.phone = parsed.data.phone;
    if (parsed.data.collegeName !== undefined) patch.collegeName = parsed.data.collegeName;
    if (current.role === 'admin') {
      if (parsed.data.department !== undefined) patch.department = parsed.data.department;
      if (parsed.data.title !== undefined) patch.title = parsed.data.title;
    }

    const updated = await db.users.update(current._id, patch);
    if (!updated) {
      res.status(404).json({error: 'Account not found'});
      return;
    }
    res.json({user: toSafeUser(updated)});
  } catch (err) {
    console.error('Update profile error:', err);
    res.status(500).json({error: 'Unable to update profile'});
  }
});

// Change password while signed in
authRouter.post('/change-password', requireAuth, async (req: AuthedRequest, res) => {
  const parsed = changePasswordSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({error: parsed.error.issues[0]?.message || 'Invalid password details'});
    return;
  }

  try {
    const user = await db.users.findById(req.user!._id);
    if (!user) {
      res.status(404).json({error: 'Account not found'});
      return;
    }

    const matches = await verifyPassword(parsed.data.currentPassword, user.passwordHash);
    if (!matches) {
      res.status(400).json({error: 'Current password is incorrect'});
      return;
    }

    const passwordHash = await hashPassword(parsed.data.newPassword);
    await db.users.update(user._id, {passwordHash});
    res.json({updated: true});
  } catch (err) {
    console.error('Change password error:', err);
    res.status(500).json({error: 'Unable to change password'});
  }
});

// Update notification preferences
authRouter.patch('/preferences', requireAuth, async (req: AuthedRequest, res) => {
  const parsed = updatePreferencesSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({error: 'Invalid notification preferences'});
    return;
  }

  try {
    const user = await db.users.findById(req.user!._id);
    if (!user) {
      res.status(404).json({error: 'Account not found'});
      return;
    }

    const nextPrefs = {
      ...user.notificationPrefs,
      ...parsed.data,
    };

    const updated = await db.users.update(user._id, {notificationPrefs: nextPrefs});
    res.json({user: updated ? toSafeUser(updated) : toSafeUser(user)});
  } catch (err) {
    console.error('Update preferences error:', err);
    res.status(500).json({error: 'Unable to save preferences'});
  }
});
