import crypto from 'node:crypto';
import {
  AUTHORIZED_ACCOUNT_LIST,
  resolveAccountPassword,
  toAccountMeta,
  type AuthorizedAccountMeta,
} from './account-list.ts';

export type { AuthorizedAccountMeta };

function timingSafeComparePassword(input: string, expected: string): boolean {
  const inputHash = crypto.createHash('sha256').update(input).digest();
  const expectedHash = crypto.createHash('sha256').update(expected).digest();
  return crypto.timingSafeEqual(inputHash, expectedHash);
}

export function resolveAuthorizedAccount(
  email: string
): AuthorizedAccountMeta | null {
  const normalized = (email || '').trim().toLowerCase();
  const found = AUTHORIZED_ACCOUNT_LIST.find((acc) => acc.email === normalized);
  return found ? toAccountMeta(found) : null;
}

export function authenticateWithPassword(
  email: string,
  password: string
): AuthorizedAccountMeta | null {
  const normalized = (email || '').trim().toLowerCase();
  const found = AUTHORIZED_ACCOUNT_LIST.find((acc) => acc.email === normalized);
  if (!found || !password) return null;

  const expected = resolveAccountPassword(found);
  if (!timingSafeComparePassword(password, expected)) {
    return null;
  }

  return toAccountMeta(found);
}
