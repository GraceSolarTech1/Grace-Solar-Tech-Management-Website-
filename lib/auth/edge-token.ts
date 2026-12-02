import type { BranchFilter, EmployeeRole, LoginRoleOption } from '@/types';
import {
  AUTHORIZED_ACCOUNT_LIST,
  resolveAccountPassword,
  toAccountMeta,
  type AuthorizedAccountMeta,
} from './account-list.ts';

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

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary)
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

export async function signSignedTokenEdge<T extends object>(
  payload: T
): Promise<string> {
  const jsonBytes = new TextEncoder().encode(JSON.stringify(payload));
  const encoded = bytesToBase64Url(jsonBytes);
  const secret = await getEdgeSigningSecret();
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sigBuf = await crypto.subtle.sign(
    'HMAC',
    key,
    new TextEncoder().encode(encoded)
  );
  const signature = bytesToBase64Url(new Uint8Array(sigBuf));
  return `${encoded}.${signature}`;
}

export async function authenticateWithPasswordEdge(
  email: string,
  password: string
): Promise<AuthorizedAccountMeta | null> {
  const normalized = (email || '').trim().toLowerCase();
  const found = AUTHORIZED_ACCOUNT_LIST.find((acc) => acc.email === normalized);
  if (!found || !password) return null;

  const expected = resolveAccountPassword(found);
  const encoder = new TextEncoder();
  const [inputBuf, expectedBuf] = await Promise.all([
    crypto.subtle.digest('SHA-256', encoder.encode(password)),
    crypto.subtle.digest('SHA-256', encoder.encode(expected)),
  ]);
  const a = new Uint8Array(inputBuf);
  const b = new Uint8Array(expectedBuf);
  let diff = a.length ^ b.length;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a[i] ^ b[i];
  }
  if (diff !== 0) return null;
  return toAccountMeta(found);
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
