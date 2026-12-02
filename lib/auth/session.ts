import { cookies } from 'next/headers';
import type { AuthSession } from '@/types';
import { resolveAuthorizedAccount } from './accounts';
import { AUTH_SESSION_COOKIE, verifyToken } from './otp-crypto';
import type { PasswordSessionPayload } from './edge-token';

export async function getServerAuthSession(): Promise<AuthSession | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(AUTH_SESSION_COOKIE)?.value;
  if (!token) return null;

  const payload = verifyToken<PasswordSessionPayload>(token);
  if (!payload || !payload.email || payload.expiresAt <= Date.now()) {
    return null;
  }

  const authoritative = resolveAuthorizedAccount(payload.email);
  if (!authoritative) {
    return null;
  }

  return {
    userId: authoritative.userId,
    email: authoritative.email,
    name: authoritative.name,
    role: authoritative.role,
    loginRoleLabel: authoritative.loginRoleLabel,
    assignedBranch: authoritative.assignedBranch,
    googleAuthenticated: false,
    otpVerified: true,
    authMode: 'password',
  };
}
