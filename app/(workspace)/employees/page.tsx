'use client';

import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Edit2,
  Eye,
  Plus,
  Search,
  UserCheck,
  UserX,
} from 'lucide-react';
import { ModuleGuard } from '@/components/layout/AppShell';
import { Badge, Card, EmptyState, Modal } from '@/components/common/ui';
import { useGraceStore } from '@/lib/repositories/grace-store';
import { ALL_ROLES } from '@/lib/permissions/roles';
import { formatDate, formatINR } from '@/lib/utils';
import type {
  BranchFilter,
  Employee,
  EmployeeRole,
  EmploymentStatus,
} from '@/types';

export default function EmployeesPage() {
  return (
    <ModuleGuard module="employees">
      <EmployeesContent />
    </ModuleGuard>
  );
}

function EmployeesContent() {
  const {
    employees,
    leads,
    projects,
    selectedBranch,
    can,
    addEmployee,
    updateEmployee,
  } = useGraceStore();

  const [activeTab, setActiveTab] = useState<'directory' | 'performance'>(
    'directory'
  );
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<'All' | EmployeeRole>('All');

  const [formOpen, setFormOpen] = useState(false);
  const [editingEmp, setEditingEmp] = useState<Employee | null>(null);
  const [profileEmp, setProfileEmp] = useState<Employee | null>(null);

  const [empForm, setEmpForm] = useState({
    employeeCode: '',
    name: '',
    phone: '',
    email: '',
    designation: '',
    role: 'Sales Executive' as EmployeeRole,
    assignedBranch: 'Eluru' as BranchFilter,
    joiningDate: '2026-11-29',
    status: 'Active' as EmploymentStatus,
    responsibilitiesText: '',
  });
  const [formError, setFormError] = useState<string | null>(null);

  const filteredEmployees = useMemo(() => {
    const q = search.trim().toLowerCase();
    return employees.filter((emp) => {
      if (
        selectedBranch !== 'All Branches' &&
        emp.assignedBranch !== 'All Branches' &&
        emp.assignedBranch !== selectedBranch
      ) {
        return false;
      }
      if (roleFilter !== 'All' && emp.role !== roleFilter) return false;
      if (q) {
        const hay = `${emp.name} ${emp.employeeCode} ${emp.email} ${emp.designation}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [employees, selectedBranch, roleFilter, search]);

  const employeeStats = useMemo(() => {
    const map = new Map<
      string,
      {
        leadsAssigned: number;
        leadsConverted: number;
        wonOrderValue: number;
        followUpsCompleted: number;
        projectsManaged: number;
        tasksPending: number;
      }
    >();

    for (const emp of employees) {
      const matchesBranchOperator = (branch: string, ownerId: string) =>
        ownerId === emp.id ||
        (emp.role === 'Branch Operator' &&
          emp.assignedBranch !== 'All Branches' &&
          branch === emp.assignedBranch);

      const empLeads = leads.filter((l) =>
        matchesBranchOperator(l.branch, l.salesOwnerId)
      );
      const wonLeads = empLeads.filter((l) => l.salesStage === 'Won');
      const followUpsCompleted = leads.reduce(
        (sum, l) =>
          sum +
          l.followUpHistory.filter(
            (fu) =>
              fu.byEmployeeId === emp.id ||
              (emp.role === 'Branch Operator' && l.branch === emp.assignedBranch)
          ).length,
        0
      );
      const empProjects = projects.filter((p) =>
        matchesBranchOperator(p.branch, p.assignedEmployeeId)
      );
      const tasksPending = empProjects.reduce(
        (sum, p) => sum + p.pendingTasks.length,
        0
      );

      map.set(emp.id, {
        leadsAssigned: empLeads.length,
        leadsConverted: wonLeads.length,
        wonOrderValue: wonLeads.reduce((s, l) => s + l.quoteOrderValue, 0),
        followUpsCompleted,
        projectsManaged: empProjects.length,
        tasksPending,
      });
    }
    return map;
  }, [employees, leads, projects]);

  function openNewEmployee() {
    setEditingEmp(null);
    setFormError(null);
    setEmpForm({
      employeeCode: `GST-EMP-${String(employees.length + 1).padStart(3, '0')}`,
      name: '',
      phone: '',
      email: '',
      designation: '',
      role: 'Sales Executive',
      assignedBranch: selectedBranch,
      joiningDate: new Date().toISOString().slice(0, 10),
      status: 'Active',
      responsibilitiesText: '',
    });
    setFormOpen(true);
  }

  function openEditEmployee(emp: Employee) {
    setEditingEmp(emp);
    setFormError(null);
    setEmpForm({
      employeeCode: emp.employeeCode,
      name: emp.name,
      phone: emp.phone,
      email: emp.email,
      designation: emp.designation,
      role: emp.role,
      assignedBranch: emp.assignedBranch,
      joiningDate: emp.joiningDate,
      status: emp.status,
      responsibilitiesText: emp.responsibilities.join(', '),
    });
    setFormOpen(true);
  }

  function handleSaveEmployee(e: React.FormEvent) {
    e.preventDefault();
    if (!empForm.name.trim() || !empForm.email.trim() || !empForm.designation.trim()) {
      setFormError('Name, email, and designation are required.');
      return;
    }
    const initials = empForm.name
      .trim()
      .split(' ')
      .map((p) => p[0])
      .join('')
      .slice(0, 2)
      .toUpperCase();

    const payload: Employee = {
      id: editingEmp?.id || `emp-${Date.now().toString().slice(-4)}`,
      employeeCode: empForm.employeeCode.trim(),
      name: empForm.name.trim(),
      phone: empForm.phone.trim(),
      email: empForm.email.trim().toLowerCase(),
      designation: empForm.designation.trim(),
      role: empForm.role,
      assignedBranch: empForm.assignedBranch,
      joiningDate: empForm.joiningDate,
      status: empForm.status,
      responsibilities: empForm.responsibilitiesText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
      avatarInitials: initials,
    };

    if (editingEmp) {
      updateEmployee(payload);
    } else {
      addEmployee(payload);
    }
    setFormOpen(false);
  }

  const canCreate = can('employees', 'create');
  const canEdit = can('employees', 'edit');

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-gst-forest">
            Employee Management
          </h1>
        </div>

        <button
          type="button"
          disabled={!canCreate}
          onClick={openNewEmployee}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-gst-primary hover:bg-gst-deep disabled:opacity-50 text-xs font-medium text-gst-on-primary self-start cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Add Employee</span>
        </button>
      </div>

      {/* Sub-navigation Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-gst-border pb-3">
        {(
          [
            { key: 'directory', label: 'Employee Directory' },
            { key: 'performance', label: 'Employee Performance' },
          ] as const
        ).map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setActiveTab(tab.key)}
            className={`px-3.5 py-2 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
              activeTab === tab.key
                ? 'bg-gst-primary text-gst-on-primary border-gst-primary shadow-sm'
                : 'bg-gst-accent-soft text-gst-forest border-gst-accent-border hover:bg-gst-primary hover:text-gst-on-primary'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {activeTab === 'directory' && (
        <>
          <Card className="p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-1 flex-wrap gap-2.5">
              <div className="relative flex-1 min-w-[220px]">
                <Search className="w-3.5 h-3.5 text-gst-muted absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search employee name, ID, email, or designation..."
                  className="w-full pl-8 pr-3 py-2 rounded-lg border border-gst-border bg-gst-canvas focus:bg-gst-surface text-xs"
                />
              </div>

              <select
                value={roleFilter}
                onChange={(e) => setRoleFilter(e.target.value as 'All' | EmployeeRole)}
                className="rounded-lg border border-gst-border bg-gst-surface px-3 py-2 text-xs"
              >
                <option value="All">All Roles</option>
                {ALL_ROLES.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </div>
            <span className="text-xs text-gst-muted">
              {filteredEmployees.length} employees
            </span>
          </Card>

          <Card className="overflow-hidden">
            {filteredEmployees.length === 0 ? (
              <EmptyState
                icon={<UserCheck className="w-6 h-6" />}
                title="No employees found"
                description="Adjust your role or branch filters."
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs whitespace-nowrap">
                  <thead className="bg-gst-canvas border-b border-gst-border text-gst-muted">
                    <tr>
                      <th className="py-3 px-4 font-medium">Employee</th>
                      <th className="py-3 px-3 font-medium">Employee ID</th>
                      <th className="py-3 px-3 font-medium">Phone</th>
                      <th className="py-3 px-3 font-medium">Email</th>
                      <th className="py-3 px-3 font-medium">Designation &amp; Role</th>
                      <th className="py-3 px-3 font-medium">Assigned Branch</th>
                      <th className="py-3 px-3 font-medium">Joining Date</th>
                      <th className="py-3 px-3 font-medium">Status</th>
                      <th className="py-3 px-4 font-medium text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gst-border">
                    {filteredEmployees.map((emp) => (
                      <tr key={emp.id} className="hover:bg-gst-light/35">
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-2.5">
                            <div className="w-8 h-8 rounded-lg bg-gst-primary text-gst-on-primary font-semibold flex items-center justify-center text-[11px]">
                              {emp.avatarInitials}
                            </div>
                            <span className="font-semibold text-gst-forest">
                              {emp.name}
                            </span>
                          </div>
                        </td>
                        <td className="py-3 px-3 font-mono text-[11px] text-gst-muted">
                          {emp.employeeCode}
                        </td>
                        <td className="py-3 px-3 text-gst-ink">{emp.phone}</td>
                        <td className="py-3 px-3 text-gst-muted">{emp.email}</td>
                        <td className="py-3 px-3">
                          <div className="font-medium text-gst-ink">
                            {emp.designation}
                          </div>
                          <div className="text-[10px] text-gst-figure">{emp.role}</div>
                        </td>
                        <td className="py-3 px-3 text-gst-ink">
                          {emp.assignedBranch}
                        </td>
                        <td className="py-3 px-3 text-gst-muted">
                          {formatDate(emp.joiningDate)}
                        </td>
                        <td className="py-3 px-3">
                          <Badge tone={emp.status === 'Active' ? 'green' : 'error'}>
                            {emp.status}
                          </Badge>
                        </td>
                        <td className="py-3 px-4 text-right">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => setProfileEmp(emp)}
                              title="View Employee Profile"
                              className="p-1.5 rounded-md bg-gst-primary hover:bg-gst-deep text-gst-on-primary cursor-pointer"
                            >
                              <Eye className="w-3.5 h-3.5" />
                            </button>
                            {canEdit && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => openEditEmployee(emp)}
                                  title="Edit Employee"
                                  className="p-1.5 rounded-md bg-gst-primary hover:bg-gst-deep text-gst-on-primary cursor-pointer"
                                >
                                  <Edit2 className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateEmployee({
                                      ...emp,
                                      status:
                                        emp.status === 'Active' ? 'Inactive' : 'Active',
                                    })
                                  }
                                  title={
                                    emp.status === 'Active'
                                      ? 'Deactivate Employee'
                                      : 'Activate Employee'
                                  }
                                  className="p-1.5 rounded-md bg-gst-primary hover:bg-gst-deep text-gst-on-primary cursor-pointer"
                                >
                                  {emp.status === 'Active' ? (
                                    <UserX className="w-3.5 h-3.5" />
                                  ) : (
                                    <CheckCircle2 className="w-3.5 h-3.5" />
                                  )}
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </>
      )}

      {activeTab === 'performance' && (
        <Card className="p-5 space-y-4">
          <h2 className="text-base font-semibold text-gst-forest">
            Employee Performance Metrics
          </h2>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs whitespace-nowrap">
              <thead className="bg-gst-canvas border-b border-gst-border text-gst-muted">
                <tr>
                  <th className="py-2.5 px-3 font-medium">Employee</th>
                  <th className="py-2.5 px-3 font-medium">Role &amp; Branch</th>
                  <th className="py-2.5 px-3 font-medium">Leads Assigned</th>
                  <th className="py-2.5 px-3 font-medium">Leads Converted</th>
                  <th className="py-2.5 px-3 font-medium">Won Order Value</th>
                  <th className="py-2.5 px-3 font-medium">Follow-ups Completed</th>
                  <th className="py-2.5 px-3 font-medium">Projects Managed</th>
                  <th className="py-2.5 px-3 font-medium">Tasks Pending</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gst-border">
                {filteredEmployees.map((emp) => {
                  const st = employeeStats.get(emp.id)!;
                  return (
                    <tr key={emp.id} className="hover:bg-gst-light/35">
                      <td className="py-3 px-3 font-semibold text-gst-forest">
                        {emp.name}
                      </td>
                      <td className="py-3 px-3 text-gst-muted">
                        {emp.role} &middot; {emp.assignedBranch}
                      </td>
                      <td className="py-3 px-3 font-medium">{st.leadsAssigned}</td>
                      <td className="py-3 px-3 font-semibold text-gst-figure">
                        {st.leadsConverted}
                      </td>
                      <td className="py-3 px-3 font-semibold text-gst-forest">
                        {formatINR(st.wonOrderValue)}
                      </td>
                      <td className="py-3 px-3">{st.followUpsCompleted}</td>
                      <td className="py-3 px-3">{st.projectsManaged}</td>
                      <td className="py-3 px-3">
                        <Badge tone={st.tasksPending > 0 ? 'warning' : 'green'}>
                          {st.tasksPending}
                        </Badge>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* Add / Edit Employee Modal */}
      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editingEmp ? `Edit Employee — ${editingEmp.name}` : 'Add New Employee'}
        maxWidth="max-w-xl"
      >
        <form onSubmit={handleSaveEmployee} className="space-y-4 text-xs">
          {formError && (
            <div className="rounded-lg bg-[#C84D4D]/10 text-gst-error-text p-2.5">
              {formError}
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-medium text-gst-ink mb-1">
                Employee ID
              </label>
              <input
                type="text"
                value={empForm.employeeCode}
                onChange={(e) =>
                  setEmpForm({ ...empForm, employeeCode: e.target.value })
                }
                className="w-full rounded-lg border border-gst-border px-3 py-2"
              />
            </div>
            <div>
              <label className="block font-medium text-gst-ink mb-1">
                Full Name
              </label>
              <input
                type="text"
                value={empForm.name}
                onChange={(e) => setEmpForm({ ...empForm, name: e.target.value })}
                className="w-full rounded-lg border border-gst-border px-3 py-2"
              />
            </div>
            <div>
              <label className="block font-medium text-gst-ink mb-1">
                Phone Number
              </label>
              <input
                type="text"
                value={empForm.phone}
                onChange={(e) => setEmpForm({ ...empForm, phone: e.target.value })}
                className="w-full rounded-lg border border-gst-border px-3 py-2"
              />
            </div>
            <div>
              <label className="block font-medium text-gst-ink mb-1">
                Email Address
              </label>
              <input
                type="email"
                value={empForm.email}
                onChange={(e) => setEmpForm({ ...empForm, email: e.target.value })}
                className="w-full rounded-lg border border-gst-border px-3 py-2"
              />
            </div>
            <div>
              <label className="block font-medium text-gst-ink mb-1">
                Designation
              </label>
              <input
                type="text"
                value={empForm.designation}
                onChange={(e) =>
                  setEmpForm({ ...empForm, designation: e.target.value })
                }
                className="w-full rounded-lg border border-gst-border px-3 py-2"
              />
            </div>
            <div>
              <label className="block font-medium text-gst-ink mb-1">Role</label>
              <select
                value={empForm.role}
                onChange={(e) =>
                  setEmpForm({ ...empForm, role: e.target.value as EmployeeRole })
                }
                className="w-full rounded-lg border border-gst-border px-3 py-2 bg-gst-surface"
              >
                {ALL_ROLES.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-medium text-gst-ink mb-1">
                Assigned Branch
              </label>
              <select
                value={empForm.assignedBranch}
                onChange={(e) =>
                  setEmpForm({
                    ...empForm,
                    assignedBranch: e.target.value as BranchFilter,
                  })
                }
                className="w-full rounded-lg border border-gst-border px-3 py-2 bg-gst-surface"
              >
                <option value="All Branches">All Branches</option>
                <option value="Eluru">Eluru</option>
                <option value="Chintalapudi">Chintalapudi</option>
                <option value="Jangareddygudem">Jangareddygudem</option>
                <option value="B2B">B2B</option>
              </select>
            </div>
            <div>
              <label className="block font-medium text-gst-ink mb-1">
                Joining Date
              </label>
              <input
                type="date"
                value={empForm.joiningDate}
                onChange={(e) =>
                  setEmpForm({ ...empForm, joiningDate: e.target.value })
                }
                className="w-full rounded-lg border border-gst-border px-3 py-2"
              />
            </div>
          </div>
          <div>
            <label className="block font-medium text-gst-ink mb-1">
              Responsibilities (comma-separated)
            </label>
            <input
              type="text"
              placeholder="Site Feasibility, DISCOM Coordination, Customer Onboarding"
              value={empForm.responsibilitiesText}
              onChange={(e) =>
                setEmpForm({ ...empForm, responsibilitiesText: e.target.value })
              }
              className="w-full rounded-lg border border-gst-border px-3 py-2"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="px-4 py-2 rounded-lg bg-gst-primary hover:bg-gst-deep text-gst-on-primary font-medium cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-gst-primary hover:bg-gst-deep text-gst-on-primary font-medium cursor-pointer"
            >
              {editingEmp ? 'Save Employee' : 'Create Employee'}
            </button>
          </div>
        </form>
      </Modal>

      {/* View Employee Profile Modal */}
      <Modal
        open={Boolean(profileEmp)}
        onClose={() => setProfileEmp(null)}
        title={profileEmp ? `Employee Profile — ${profileEmp.name}` : 'Employee Profile'}
        maxWidth="max-w-lg"
      >
        {profileEmp && (
          <div className="space-y-4 text-xs">
            <div className="flex items-center gap-3 p-4 rounded-xl bg-gst-canvas border border-gst-border">
              <div className="w-12 h-12 rounded-xl bg-gst-primary text-gst-on-primary font-semibold text-base flex items-center justify-center">
                {profileEmp.avatarInitials}
              </div>
              <div>
                <div className="text-sm font-semibold text-gst-forest">
                  {profileEmp.name}
                </div>
                <div className="text-gst-muted">
                  {profileEmp.designation} &middot; {profileEmp.employeeCode}
                </div>
                <div className="mt-1 flex gap-2">
                  <Badge tone="green">{profileEmp.role}</Badge>
                  <Badge tone="neutral">{profileEmp.assignedBranch}</Badge>
                </div>
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="font-semibold text-gst-forest">Responsibilities</div>
              <div className="flex flex-wrap gap-1.5">
                {profileEmp.responsibilities.map((r) => (
                  <Badge key={r} tone="neutral">
                    {r}
                  </Badge>
                ))}
              </div>
            </div>

            {employeeStats.get(profileEmp.id) && (
              <div className="grid grid-cols-3 gap-2.5">
                <div className="rounded-lg bg-gst-canvas border border-gst-border p-2.5">
                  <div className="text-gst-muted">Leads</div>
                  <div className="text-base font-semibold text-gst-forest">
                    {employeeStats.get(profileEmp.id)!.leadsAssigned}
                  </div>
                </div>
                <div className="rounded-lg bg-gst-canvas border border-gst-border p-2.5">
                  <div className="text-gst-muted">Converted</div>
                  <div className="text-base font-semibold text-gst-figure">
                    {employeeStats.get(profileEmp.id)!.leadsConverted}
                  </div>
                </div>
                <div className="rounded-lg bg-gst-canvas border border-gst-border p-2.5">
                  <div className="text-gst-muted">Projects</div>
                  <div className="text-base font-semibold text-gst-forest">
                    {employeeStats.get(profileEmp.id)!.projectsManaged}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
