import type { BranchFilter, EmployeeRole, LoginRoleOption } from '../../types/index.ts';

export interface AuthorizedAccountMeta {
  userId: string;
  email: string;
  name: string;
  role: EmployeeRole;
  loginRoleLabel: LoginRoleOption;
  assignedBranch: BranchFilter;
}

export interface AccountEntry extends AuthorizedAccountMeta {
  passwordEnvKey: string;
  defaultPassword: string;
}

export const AUTHORIZED_ACCOUNT_LIST: AccountEntry[] = [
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

export function resolveAccountPassword(entry: AccountEntry): string {
  switch (entry.passwordEnvKey) {
    case 'ADMIN_PASSWORD':
      return process.env.ADMIN_PASSWORD || entry.defaultPassword;
    case 'OPERATOR_ELURU_PASSWORD':
      return process.env.OPERATOR_ELURU_PASSWORD || entry.defaultPassword;
    case 'OPERATOR_CHINTALAPUDI_PASSWORD':
      return process.env.OPERATOR_CHINTALAPUDI_PASSWORD || entry.defaultPassword;
    case 'OPERATOR_JANGAREDDYGUDEM_PASSWORD':
      return process.env.OPERATOR_JANGAREDDYGUDEM_PASSWORD || entry.defaultPassword;
    case 'OPERATOR_B2B_PASSWORD':
      return process.env.OPERATOR_B2B_PASSWORD || entry.defaultPassword;
    default:
      return entry.defaultPassword;
  }
}

export function toAccountMeta(entry: AccountEntry): AuthorizedAccountMeta {
  return {
    userId: entry.userId,
    email: entry.email,
    name: entry.name,
    role: entry.role,
    loginRoleLabel: entry.loginRoleLabel,
    assignedBranch: entry.assignedBranch,
  };
}
