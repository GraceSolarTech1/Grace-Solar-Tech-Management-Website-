import { NextResponse } from 'next/server';
import { authenticateWithPassword } from '@/lib/auth/accounts';
import {
  AUTH_SESSION_COOKIE,
  DEMO_PREVIEW_COOKIE,
  OTP_CHALLENGE_COOKIE,
  OTP_SESSION_COOKIE,
  signToken,
} from '@/lib/auth/otp-crypto';
import type { PasswordSessionPayload } from '@/lib/auth/edge-token';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const SESSION_DURATION_MS = 24 * 60 * 60 * 1000; // 24 hours

export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as {
    email?: string;
    password?: string;
  };

  const email = (body.email || '').trim().toLowerCase();
  const password = body.password || '';

  if (!email || !password) {
    return NextResponse.json(
      { error: 'Please enter both email and password.' },
      { status: 400 }
    );
  }

  const account = authenticateWithPassword(email, password);
  if (!account) {
    return NextResponse.json(
      { error: 'Invalid email address or password.' },
      { status: 401 }
    );
  }

  const now = Date.now();
  const payload: PasswordSessionPayload = {
    userId: account.userId,
    email: account.email,
    name: account.name,
    role: account.role,
    loginRoleLabel: account.loginRoleLabel,
    assignedBranch: account.assignedBranch,
    issuedAt: now,
    expiresAt: now + SESSION_DURATION_MS,
  };

  const token = signToken(payload);
  const isHttps =
    request.headers.get('x-forwarded-proto') === 'https' ||
    request.url.startsWith('https://');

  const res = NextResponse.json({
    ok: true,
    redirectTo: '/home',
    user: account,
  });

  res.cookies.set(AUTH_SESSION_COOKIE, token, {
    httpOnly: true,
    secure: isHttps,
    sameSite: 'lax',
    path: '/',
    maxAge: SESSION_DURATION_MS / 1000,
  });

  // Clear any legacy OAuth / OTP / demo cookies
  res.cookies.delete(OTP_SESSION_COOKIE);
  res.cookies.delete(OTP_CHALLENGE_COOKIE);
  res.cookies.delete(DEMO_PREVIEW_COOKIE);
  res.cookies.delete('gst_demo_pending');

  return res;
}
