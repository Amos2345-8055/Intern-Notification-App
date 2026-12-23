import {z} from 'zod';
import {
  INTERN_EDITABLE_STATUSES,
  TASK_PRIORITIES,
  USER_ROLES,
} from './types.ts';

export const setupAdminSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(120),
  email: z.string().trim().email('Enter a valid email address').max(180),
  password: z.string().min(8, 'Password must be at least 8 characters').max(128),
  department: z.string().trim().min(2).max(80).optional(),
  title: z.string().trim().min(2).max(80).optional(),
  seedSampleData: z.boolean().optional(),
  sampleInternPassword: z.string().min(8, 'Sample intern password must be at least 8 characters').max(128).optional(),
});

export const loginSchema = z.object({
  email: z.string().trim().email('Enter a valid email address').max(180),
  password: z.string().min(1, 'Password is required').max(128),
  expectedRole: z.enum(USER_ROLES).optional(),
  rememberMe: z.boolean().optional(),
});

export const forgotPasswordSchema = z.object({
  email: z.string().trim().email('Enter a valid email address').max(180),
});

export const consumeAuthTokenSchema = z.object({
  token: z.string().trim().min(16, 'Invalid or expired link').max(256),
  password: z.string().min(8, 'Password must be at least 8 characters').max(128),
});

export const updateProfileSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(120).optional(),
  collegeName: z.string().trim().max(180).optional(),
  phone: z.string().trim().max(40).optional(),
  department: z.string().trim().min(2).max(80).optional(),
  title: z.string().trim().min(2).max(80).optional(),
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Current password is required').max(128),
  newPassword: z.string().min(8, 'New password must be at least 8 characters').max(128),
});

export const updatePreferencesSchema = z.object({
  emailOnTaskAssigned: z.boolean().optional(),
  emailOnUpdates: z.boolean().optional(),
  emailOnDeadlines: z.boolean().optional(),
  inAppEnabled: z.boolean().optional(),
});

export const createInternSchema = z.object({
  name: z.string().trim().min(2, 'Full name must be at least 2 characters').max(120),
  email: z.string().trim().email('Enter a valid email address').max(180),
  password: z.string().min(8, 'Password must be at least 8 characters').max(128),
  collegeName: z.string().trim().min(2, 'College name is required').max(180),
  dateOfJoining: z
    .string()
    .refine((val) => !Number.isNaN(Date.parse(val)), 'Enter a valid joining date'),
  department: z.string().trim().min(2).max(80).default('Software Engineering'),
  title: z.string().trim().min(2).max(80).default('Intern'),
});

export const updateInternSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  email: z.string().trim().email().max(180).optional(),
  collegeName: z.string().trim().max(180).optional(),
  dateOfJoining: z
    .string()
    .refine((val) => !Number.isNaN(Date.parse(val)), 'Enter a valid joining date')
    .optional(),
  phone: z.string().trim().max(40).optional(),
  department: z.string().trim().min(2).max(80).optional(),
  title: z.string().trim().min(2).max(80).optional(),
  isActive: z.boolean().optional(),
  password: z.string().min(8).max(128).optional(),
});

export const createTaskSchema = z.object({
  title: z.string().trim().min(3, 'Title must be at least 3 characters').max(180),
  description: z.string().trim().max(5000).default(''),
  instructions: z.string().trim().max(3000).default(''),
  priority: z.enum(TASK_PRIORITIES).default('Medium'),
  startDate: z
    .string()
    .refine((val) => !val || !Number.isNaN(Date.parse(val)), 'Enter a valid start date')
    .optional(),
  deadline: z.string().refine((val) => !Number.isNaN(Date.parse(val)), 'Enter a valid deadline'),
  assigneeIds: z.array(z.string().trim().min(1)).min(1, 'Assign at least one intern'),
});

export const updateTaskSchema = z.object({
  title: z.string().trim().min(3).max(180).optional(),
  description: z.string().trim().max(5000).optional(),
  instructions: z.string().trim().max(3000).optional(),
  priority: z.enum(TASK_PRIORITIES).optional(),
  startDate: z
    .string()
    .refine((val) => !Number.isNaN(Date.parse(val)), 'Enter a valid start date')
    .optional(),
  deadline: z
    .string()
    .refine((val) => !Number.isNaN(Date.parse(val)), 'Enter a valid deadline')
    .optional(),
  assigneeIds: z.array(z.string().trim().min(1)).min(1).optional(),
});

export const updateProgressSchema = z.object({
  status: z.enum(INTERN_EDITABLE_STATUSES),
  progress: z.coerce.number().int().min(0).max(100),
  submissionNote: z.string().trim().max(3000).optional(),
});

export const commentSchema = z.object({
  internId: z.string().trim().min(1).optional(),
  body: z.string().trim().min(1, 'Comment cannot be empty').max(2000),
});

export const reviewTaskSchema = z.object({
  internId: z.string().trim().min(1, 'Intern ID is required'),
  decision: z.enum(['Approved', 'Changes Requested']),
  comment: z.string().trim().max(2000).default(''),
});

export const announcementSchema = z.object({
  title: z.string().trim().min(3, 'Title must be at least 3 characters').max(180),
  body: z.string().trim().min(5, 'Message must be at least 5 characters').max(4000),
  targetAll: z.boolean().default(true),
  recipientIds: z.array(z.string().trim().min(1)).default([]),
});

export const createInvitationSchema = z.object({
  email: z.string().trim().email('Enter a valid intern email address').max(180),
  name: z.string().trim().max(120).default(''),
  department: z.string().trim().min(2, 'Department is required').max(80).default('Software Engineering'),
  title: z.string().trim().min(2, 'Role title is required').max(80).default('Intern'),
});

export const acceptInvitationSchema = z.object({
  token: z.string().trim().min(16, 'Invalid invitation token').max(256),
  name: z.string().trim().min(2, 'Enter your full name').max(120),
  password: z.string().min(8, 'Password must be at least 8 characters').max(128),
});

export function parseAssigneeIds(raw: unknown): string[] {
  if (Array.isArray(raw)) {
    return Array.from(new Set(raw.map((v) => String(v).trim()).filter(Boolean)));
  }
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed) return [];
    if (trimmed.startsWith('[')) {
      try {
        const parsed = JSON.parse(trimmed);
        if (Array.isArray(parsed)) {
          return Array.from(new Set(parsed.map((v) => String(v).trim()).filter(Boolean)));
        }
      } catch {
        return [];
      }
    }
    return Array.from(new Set(trimmed.split(',').map((s) => s.trim()).filter(Boolean)));
  }
  return [];
}
