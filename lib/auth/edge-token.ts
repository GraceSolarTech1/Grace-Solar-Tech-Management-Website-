import type { BranchFilter, EmployeeRole, LoginRoleOption } from '@/types';

export const AUTH_SESSION_COOKIE = 'gst_auth_session';
export const OTP_CHALLENGE_COOKIE = 'gst_otp_challenge';
export const OTP_SESSION_COOKIE = 'gst_otp_verified';
export const DEMO_PREVIEW_COOKIE = 'gst_demo_preview';

export interface PasswordSessionPayload {
  userId: string;
  email: string;
  name: string;
  role: EmployeeRole;
  loginRoleLabel: LoginRoleOption;
  assignedBranch: BranchFilter;
  issuedAt: number;
  expiresAt: number;
}

export interface VerifiedSessionPayload {
  email: string;
  userId: string;
  name: string;
  verifiedAt: number;
  expiresAt: number;
}

async function getEdgeSigningSecret(): Promise<string> {
  const secret = process.env.AUTH_SESSION_SECRET || process.env.OTP_SIGNING_SECRET;
  if (secret && secret.length >= 16 && !secret.includes('replace-with')) {
    return secret;
  }
  const fallbackSource =
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 'gst-unconfigured-ephemeral-key';
  const digest = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(fallbackSource)
  );
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function base64UrlToBytes(input: string): Uint8Array {
  const base64 = input.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (base64.length % 4)) % 4;
  const padded = base64 + '='.repeat(padLen);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export async function verifySignedTokenEdge<T extends object>(
  token: string | undefined
): Promise<T | null> {
  if (!token || !token.includes('.')) return null;
  const [encoded, signature] = token.split('.');
  if (!encoded || !signature) return null;

  try {
    const secret = await getEdgeSigningSecret();
    const key = await crypto.subtle.importKey(
      'raw',
      new TextEncoder().encode(secret),
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['verify']
    );
    const sigBytes = base64UrlToBytes(signature);
    const dataBytes = new TextEncoder().encode(encoded);
    const valid = await crypto.subtle.verify(
      'HMAC',
      key,
      sigBytes.buffer as ArrayBuffer,
      dataBytes
    );
    if (!valid) return null;

    const jsonStr = new TextDecoder().decode(base64UrlToBytes(encoded));
    return JSON.parse(jsonStr) as T;
  } catch {
    return null;
  }
}
