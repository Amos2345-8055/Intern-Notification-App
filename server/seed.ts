import {hashPassword} from './auth.ts';
import {db} from './store.ts';
import type {UserRecord} from './types.ts';

export const DEFAULT_ADMIN_EMAIL = 'admin.schoenen@gmail.com';
export const DEFAULT_INTERN_EMAIL = 'amoscarmel7@gmail.com';

export async function seedPrimaryIntern(
  _admin: UserRecord,
  internPassword: string,
): Promise<void> {
  const existing = await db.users.findByEmail(DEFAULT_INTERN_EMAIL);
  if (existing) return;

  const passwordHash = await hashPassword(internPassword);
  await db.users.create({
    name: 'Amos',
    email: DEFAULT_INTERN_EMAIL,
    passwordHash,
    role: 'intern',
    department: 'Backend developer',
    title: 'Intern',
    avatarUrl: '',
    isActive: true,
    lastActiveAt: null,
  });
}
