import crypto from 'node:crypto';
import type { BranchFilter, EmployeeRole, LoginRoleOption } from '../../types/index.ts';

export interface AuthorizedAccountMeta {
  userId: string;
  email: string;
  name: string;
  role: EmployeeRole;
  loginRoleLabel: LoginRoleOption;
  assignedBranch: BranchFilter;
}

interface AccountEntry extends AuthorizedAccountMeta {
  passwordEnvKey: string;
  defaultPassword: string;
}

const AUTHORIZED_ACCOUNT_LIST: AccountEntry[] = [
  {
    userId: 'admin-gracehomeneeds',
    email: 'gracehomeneeds@gmail.com',
    name: 'Admin (Grace Home Needs)',
    role: 'Super Admin',
    loginRoleLabel: 'Admin',
    assignedBranch: 'All Branches',
    passwordEnvKey: 'ADMIN_PASSWORD',
    defaultPassword: 'GraceAdmin@2026',
  },
  {
    userId: 'admin-gracesolartechma',
    email: 'gracesolartechma@gmail.com',
    name: 'Admin (Grace Solar Tech)',
    role: 'Super Admin',
    loginRoleLabel: 'Admin',
    assignedBranch: 'All Branches',
    passwordEnvKey: 'ADMIN_PASSWORD',
    defaultPassword: 'GraceAdmin@2026',
  },
  {
    userId: 'op-eluru',
    email: 'gracesolartechtl@gmail.com',
    name: 'Operator - Eluru',
    role: 'Branch Operator',
    loginRoleLabel: 'Operator - Eluru',
    assignedBranch: 'Eluru',
    passwordEnvKey: 'OPERATOR_ELURU_PASSWORD',
    defaultPassword: 'GraceEluru@2026',
  },
  {
    userId: 'op-chintalapudi',
    email: 'gracesolartechctp@gmail.com',
    name: 'Operator - Chintalapudi',
    role: 'Branch Operator',
    loginRoleLabel: 'Operator - Chintalapudi',
    assignedBranch: 'Chintalapudi',
    passwordEnvKey: 'OPERATOR_CHINTALAPUDI_PASSWORD',
    defaultPassword: 'GraceCtp@2026',
  },
  {
    userId: 'op-jangareddygudem',
    email: 'gracesolartechjrg@gmail.com',
    name: 'Operator - Jangareddygudem',
    role: 'Branch Operator',
    loginRoleLabel: 'Operator - Jangareddygudem',
    assignedBranch: 'Jangareddygudem',
    passwordEnvKey: 'OPERATOR_JANGAREDDYGUDEM_PASSWORD',
    defaultPassword: 'GraceJrg@2026',
  },
  {
    userId: 'op-b2b',
    email: 'rishwinmarketing@gmail.com',
    name: 'Operator - B2B',
    role: 'Branch Operator',
    loginRoleLabel: 'Operator - B2B',
    assignedBranch: 'B2B',
    passwordEnvKey: 'OPERATOR_B2B_PASSWORD',
    defaultPassword: 'GraceB2B@2026',
  },
];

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
  if (!found) return null;
  return {
    userId: found.userId,
    email: found.email,
    name: found.name,
    role: found.role,
    loginRoleLabel: found.loginRoleLabel,
    assignedBranch: found.assignedBranch,
  };
}

export function authenticateWithPassword(
  email: string,
  password: string
): AuthorizedAccountMeta | null {
  const normalized = (email || '').trim().toLowerCase();
  const found = AUTHORIZED_ACCOUNT_LIST.find((acc) => acc.email === normalized);
  if (!found || !password) return null;

  const expected = process.env[found.passwordEnvKey] || found.defaultPassword;
  if (!timingSafeComparePassword(password, expected)) {
    return null;
  }

  return {
    userId: found.userId,
    email: found.email,
    name: found.name,
    role: found.role,
    loginRoleLabel: found.loginRoleLabel,
    assignedBranch: found.assignedBranch,
  };
}
