import { NextResponse } from 'next/server';
import {
  AUTH_SESSION_COOKIE,
  DEMO_PREVIEW_COOKIE,
  OTP_CHALLENGE_COOKIE,
  OTP_SESSION_COOKIE,
} from '@/lib/auth/otp-crypto';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST() {
  const res = NextResponse.json({ ok: true, redirectTo: '/login' });
  res.cookies.delete(AUTH_SESSION_COOKIE);
  res.cookies.delete(OTP_SESSION_COOKIE);
  res.cookies.delete(OTP_CHALLENGE_COOKIE);
  res.cookies.delete(DEMO_PREVIEW_COOKIE);
  res.cookies.delete('gst_demo_pending');
  return res;
}
