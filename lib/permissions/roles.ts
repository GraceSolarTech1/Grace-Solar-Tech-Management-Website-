import type {
  EmployeeRole,
  ModuleKey,
  PermissionAction,
  RolePermissionMatrix,
} from '@/types';

export const ALL_ROLES: EmployeeRole[] = [
  'Super Admin',
  'Branch Operator',
  'Branch Manager',
  'Sales Executive',
  'Project Manager',
  'Finance Executive',
  'Marketing Executive',
];

export const ALL_MODULES: { key: ModuleKey; label: string }[] = [
  { key: 'home', label: 'Home' },
  { key: 'leads', label: 'Leads Management' },
  { key: 'projects', label: 'Project Management' },
  { key: 'payments', label: 'Payments Management' },
  { key: 'inventory', label: 'Inventory Management' },
  { key: 'marketing', label: 'Marketing' },
  { key: 'employees', label: 'Employee Management' },
  { key: 'data-backup', label: 'Data & Backup' },
];

export const DEFAULT_ROLE_PERMISSIONS: RolePermissionMatrix = {
  'Super Admin': {
    home: ['view', 'export', 'configure'],
    leads: ['view', 'create', 'edit', 'delete', 'export'],
    projects: ['view', 'create', 'edit', 'delete', 'export'],
    payments: ['view', 'create', 'edit', 'delete', 'export', 'configure'],
    inventory: ['view', 'create', 'edit', 'delete', 'export', 'configure'],
    marketing: ['view', 'create', 'edit', 'delete', 'export'],
    employees: ['view', 'create', 'edit', 'delete', 'export', 'configure'],
    'data-backup': ['view', 'create', 'export', 'configure'],
  },
  'Branch Operator': {
    home: ['view', 'export'],
    leads: ['view', 'create', 'edit', 'delete', 'export'],
    projects: ['view', 'create', 'edit', 'export'],
    payments: ['view', 'create', 'edit', 'export'],
    inventory: [],
    marketing: ['view', 'create', 'edit', 'export'],
    employees: [],
    'data-backup': ['view', 'create', 'export'],
  },
  'Branch Manager': {
    home: ['view', 'export'],
    leads: ['view', 'create', 'edit', 'export'],
    projects: ['view', 'create', 'edit', 'export'],
    payments: ['view', 'create', 'edit', 'export'],
    inventory: [],
    marketing: ['view', 'create', 'edit', 'export'],
    employees: ['view', 'edit'],
    'data-backup': ['view', 'export'],
  },
  'Sales Executive': {
    home: ['view'],
    leads: ['view', 'create', 'edit', 'export'],
    projects: ['view'],
    payments: ['view'],
    inventory: [],
    marketing: ['view'],
    employees: [],
    'data-backup': [],
  },
  'Project Manager': {
    home: ['view'],
    leads: ['view'],
    projects: ['view', 'create', 'edit', 'export'],
    payments: ['view'],
    inventory: [],
    marketing: [],
    employees: ['view'],
    'data-backup': [],
  },
  'Finance Executive': {
    home: ['view', 'export'],
    leads: ['view'],
    projects: ['view'],
    payments: ['view', 'create', 'edit', 'export', 'configure'],
    inventory: [],
    marketing: ['view'],
    employees: [],
    'data-backup': ['view', 'export'],
  },
  'Marketing Executive': {
    home: ['view'],
    leads: ['view', 'create'],
    projects: [],
    payments: [],
    inventory: [],
    marketing: ['view', 'create', 'edit', 'export'],
    employees: [],
    'data-backup': [],
  },
};

export function hasPermission(
  matrix: RolePermissionMatrix,
  role: EmployeeRole,
  module: ModuleKey,
  action: PermissionAction = 'view'
): boolean {
  const modulePerms = matrix[role]?.[module] ?? [];
  return modulePerms.includes(action);
}

export function getAuthorizedModules(
  matrix: RolePermissionMatrix,
  role: EmployeeRole
): ModuleKey[] {
  return ALL_MODULES.map((m) => m.key).filter((mod) =>
    hasPermission(matrix, role, mod, 'view')
  );
}
