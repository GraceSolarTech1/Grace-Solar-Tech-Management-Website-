import crypto from 'node:crypto';

export const OTP_EXPIRY_SECONDS = 5 * 60; // 5 minutes
export const OTP_RESEND_COOLDOWN_SECONDS = 60; // 60 seconds
export const OTP_MAX_ATTEMPTS = 5;

export const AUTH_SESSION_COOKIE = 'gst_auth_session';
export const OTP_CHALLENGE_COOKIE = 'gst_otp_challenge';
export const OTP_SESSION_COOKIE = 'gst_otp_verified';
export const DEMO_PREVIEW_COOKIE = 'gst_demo_preview';

function getSigningSecret(): string {
  const secret = process.env.AUTH_SESSION_SECRET || process.env.OTP_SIGNING_SECRET;
  if (secret && secret.length >= 16 && !secret.includes('replace-with')) {
    return secret;
  }
  // Ephemeral fallback ONLY for unconfigured local builds; never persisted across restarts
  return crypto
    .createHash('sha256')
    .update(process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 'gst-unconfigured-ephemeral-key')
    .digest('hex');
}

export function generateSixDigitOtp(): string {
  return String(crypto.randomInt(100000, 1000000));
}

export function generateSalt(): string {
  return crypto.randomBytes(16).toString('hex');
}

export function hashOtpCode(email: string, otp: string, salt: string): string {
  const secret = getSigningSecret();
  return crypto
    .createHmac('sha256', secret)
    .update(`${email.toLowerCase().trim()}:${salt}:${otp.trim()}`)
    .digest('hex');
}

export function safeEqualHex(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export interface SignedChallengePayload {
  email: string;
  userId: string;
  salt: string;
  otpHash: string;
  expiresAt: number;
  resendAvailableAt: number;
  attempts: number;
  used: boolean;
}

export interface VerifiedSessionPayload {
  email: string;
  userId: string;
  name: string;
  verifiedAt: number;
  expiresAt: number;
}

export function signToken<T extends object>(payload: T): string {
  const json = JSON.stringify(payload);
  const encoded = Buffer.from(json, 'utf8').toString('base64url');
  const signature = crypto
    .createHmac('sha256', getSigningSecret())
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${signature}`;
}

export function verifyToken<T extends object>(token: string | undefined): T | null {
  if (!token || !token.includes('.')) return null;
  const [encoded, signature] = token.split('.');
  if (!encoded || !signature) return null;

  const expectedSig = crypto
    .createHmac('sha256', getSigningSecret())
    .update(encoded)
    .digest('base64url');

  if (!safeEqualHex(signature, expectedSig)) {
    return null;
  }

  try {
    const decoded = Buffer.from(encoded, 'base64url').toString('utf8');
    return JSON.parse(decoded) as T;
  } catch {
    return null;
  }
}

export function isEmailAuthorized(email: string): boolean {
  const normalized = email.toLowerCase().trim();
  const configured = process.env.AUTHORIZED_EMPLOYEE_EMAILS;
  if (!configured || !configured.trim()) {
    // If AUTHORIZED_EMPLOYEE_EMAILS is unset, check domain or deny unless explicitly configured
    return false;
  }
  const allowList = configured
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);

  return allowList.includes(normalized);
}
