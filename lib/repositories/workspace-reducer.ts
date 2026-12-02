import type {
  ActivityLog,
  AppNotification,
  BackupRecord,
  BranchFilter,
  BranchStockBalance,
  Employee,
  EmployeeRole,
  InventoryItem,
  InventoryLocation,
  Lead,
  MarketingSpend,
  ModuleKey,
  Payment,
  PaymentReceipt,
  PaymentRulesConfig,
  PermissionAction,
  Project,
  RolePermissionMatrix,
  StockCountEntry,
  StockMovement,
  StockMovementSource,
} from '../../types/index.ts';
import {
  buildPaymentFromLead,
  buildProjectFromLead,
  computeLeadProjectProgress,
  SEED_ACTIVITY_LOGS,
  SEED_BACKUPS,
  SEED_EMPLOYEES,
  SEED_INVENTORY_ITEMS,
  SEED_LEADS,
  SEED_MARKETING_SPEND,
  SEED_NOTIFICATIONS,
  SEED_PAYMENTS,
  SEED_PROJECTS,
  SEED_STOCK_BALANCES,
  SEED_STOCK_COUNTS,
  SEED_STOCK_MOVEMENTS,
} from '../mock-data/seed.ts';
import { DEFAULT_ROLE_PERMISSIONS } from '../permissions/roles.ts';
import {
  calculatePaymentBreakdown,
  DEFAULT_PAYMENT_RULES,
} from '../business-rules/payment-calculator.ts';
import { calculateBlendedGst } from '../business-rules/solar-calculator.ts';

export interface PersistedWorkspace {
  revision?: number;
  updatedAt?: string;
  leads: Lead[];
  projects: Project[];
  payments: Payment[];
  marketingSpends: MarketingSpend[];
  employees: Employee[];
  inventoryItems: InventoryItem[];
  stockBalances: BranchStockBalance[];
  stockMovements: StockMovement[];
  stockCounts: StockCountEntry[];
  rolePermissions: RolePermissionMatrix;
  paymentRules: PaymentRulesConfig;
  activityLogs: ActivityLog[];
  backups: BackupRecord[];
  notifications: AppNotification[];
  split90Migrated?: boolean;
}

export interface WorkspaceActor {
  userId: string;
  name: string;
  role: EmployeeRole;
  assignedBranch: BranchFilter;
  isAdmin: boolean;
}

export type WorkspaceAction =
  | { type: 'addLead'; lead: Lead }
  | { type: 'updateLead'; lead: Lead }
  | { type: 'deleteLead'; leadId: string }
  | {
      type: 'addFollowUp';
      leadId: string;
      summary: string;
      channel: 'Phone' | 'Site Visit' | 'WhatsApp' | 'Office Meeting';
      nextFollowUpDate?: string;
    }
  | {
      type: 'updateFollowUp';
      leadId: string;
      followUpId: string;
      updates: {
        summary: string;
        channel: 'Phone' | 'Site Visit' | 'WhatsApp' | 'Office Meeting';
        date: string;
        nextFollowUpDate?: string;
      };
    }
  | { type: 'deleteFollowUp'; leadId: string; followUpId: string }
  | { type: 'updateLeadNotes'; leadId: string; notes: string }
  | { type: 'updateProject'; project: Project }
  | { type: 'createProjectFromLead'; lead: Lead }
  | { type: 'updatePayment'; payment: Payment }
  | {
      type: 'addPaymentReceipt';
      paymentId: string;
      receipt: Omit<PaymentReceipt, 'id' | 'recordedBy'>;
    }
  | { type: 'deletePaymentReceipt'; paymentId: string; receiptId: string }
  | { type: 'updatePaymentRules'; rules: PaymentRulesConfig }
  | { type: 'addMarketingSpend'; spend: MarketingSpend }
  | { type: 'addEmployee'; employee: Employee }
  | { type: 'updateEmployee'; employee: Employee }
  | {
      type: 'updateRolePermissions';
      role: EmployeeRole;
      module: ModuleKey;
      actions: PermissionAction[];
    }
  | { type: 'addInventoryItem'; item: InventoryItem }
  | {
      type: 'recordStockMovement';
      params: {
        branch: InventoryLocation;
        itemId: string;
        movementType: 'Stock In' | 'Stock Out' | 'Adjustment';
        quantity: number;
        source: StockMovementSource;
        referenceLabel?: string;
        notes?: string;
        operatorName?: string;
      };
    }
  | {
      type: 'transferBranchStock';
      params: {
        fromBranch: InventoryLocation;
        toBranch: InventoryLocation;
        itemId: string;
        quantity: number;
        notes?: string;
        operatorName?: string;
      };
    }
  | {
      type: 'recordStockCount';
      params: {
        branch: InventoryLocation;
        itemId: string;
        countedQty: number;
        notes?: string;
      };
    }
  | { type: 'createBackupSnapshot'; notes?: string }
  | { type: 'restoreBackupData'; payload: Partial<PersistedWorkspace> }
  | { type: 'importLeadsBatch'; newLeads: Lead[] }
  | {
      type: 'mergeLocalLeads';
      leads: Lead[];
      projects: Project[];
      payments: Payment[];
    }
  | { type: 'markNotificationRead'; id: string }
  | { type: 'markAllNotificationsRead' };

export interface ReducerResult {
  ok: boolean;
  error?: string;
  state: PersistedWorkspace;
  extra?: Record<string, unknown>;
}

export function getInitialWorkspace(): PersistedWorkspace {
  return {
    revision: 1,
    updatedAt: new Date().toISOString(),
    leads: SEED_LEADS,
    projects: SEED_PROJECTS,
    payments: SEED_PAYMENTS,
    marketingSpends: SEED_MARKETING_SPEND,
    employees: SEED_EMPLOYEES,
    inventoryItems: SEED_INVENTORY_ITEMS,
    stockBalances: SEED_STOCK_BALANCES,
    stockMovements: SEED_STOCK_MOVEMENTS,
    stockCounts: SEED_STOCK_COUNTS,
    rolePermissions: DEFAULT_ROLE_PERMISSIONS,
    paymentRules: DEFAULT_PAYMENT_RULES,
    activityLogs: SEED_ACTIVITY_LOGS,
    backups: SEED_BACKUPS,
    notifications: SEED_NOTIFICATIONS,
    split90Migrated: true,
  };
}

function computeProjectOverallProgress(
  p: Pick<Project, 'meterNameChange' | 'civilWork' | 'installation' | 'netMeter' | 'subsidy'>
): number {
  return computeLeadProjectProgress({
    meterNameChangeStatus: p.meterNameChange.status,
    civilWorkStatus: p.civilWork.status,
    installationStatus: p.installation.status,
    netMeterStatus: p.netMeter.status,
    subsidyStatus: p.subsidy.status,
  });
}

function buildActivity(
  prev: PersistedWorkspace,
  actor: WorkspaceActor,
  action: string,
  module: ModuleKey,
  recordId: string,
  recordLabel: string,
  branch: BranchFilter | InventoryLocation
): ActivityLog[] {
  const entry: ActivityLog = {
    id: `ACT-${Date.now().toString().slice(-6)}`,
    employeeId: actor.userId,
    employeeName: actor.name,
    action,
    module,
    recordId,
    recordLabel,
    branch,
    timestamp: new Date().toISOString(),
  };
  return [entry, ...prev.activityLogs].slice(0, 100);
}

function withRevision(state: PersistedWorkspace, prevRevision?: number): PersistedWorkspace {
  return {
    ...state,
    revision: (prevRevision || 1) + 1,
    updatedAt: new Date().toISOString(),
  };
}

export function applyWorkspaceAction(
  prev: PersistedWorkspace,
  action: WorkspaceAction,
  actor: WorkspaceActor
): ReducerResult {
  const rev = prev.revision || 1;
  const assertBranchScope = (recordBranch: BranchFilter): string | null => {
    if (
      !actor.isAdmin &&
      actor.assignedBranch !== 'All Branches' &&
      recordBranch !== actor.assignedBranch
    ) {
      return `Access restricted: your account can only modify ${actor.assignedBranch} records.`;
    }
    return null;
  };

  switch (action.type) {
    case 'addLead': {
      const scopedLead: Lead =
        !actor.isAdmin && actor.assignedBranch !== 'All Branches'
          ? { ...action.lead, branch: actor.assignedBranch }
          : action.lead;
      const shouldSyncPayment =
        scopedLead.salesStage === 'Won' ||
        scopedLead.salesStage === 'Loan pending' ||
        scopedLead.salesStage === 'Name changing';

      const dedupedLeads = prev.leads.some((l) => l.id === scopedLead.id)
        ? prev.leads.map((l) => (l.id === scopedLead.id ? scopedLead : l))
        : [scopedLead, ...prev.leads];
      const nextProj = buildProjectFromLead(scopedLead);
      const dedupedProjects = prev.projects.some((p) => p.leadId === scopedLead.id)
        ? prev.projects
        : [nextProj, ...prev.projects];
      const nextPay = buildPaymentFromLead(scopedLead);
      const dedupedPayments =
        shouldSyncPayment && !prev.payments.some((p) => p.leadId === scopedLead.id)
          ? [nextPay, ...prev.payments]
          : prev.payments;

      return {
        ok: true,
        state: withRevision(
          {
            ...prev,
            leads: dedupedLeads,
            projects: dedupedProjects,
            payments: dedupedPayments,
            activityLogs: buildActivity(
              prev,
              actor,
              'Created Lead',
              'leads',
              scopedLead.id,
              `${scopedLead.customerName} (${scopedLead.systemCapacityKw} kW)`,
              scopedLead.branch
            ),
          },
          rev
        ),
      };
    }

    case 'updateLead': {
      const existing = prev.leads.find((l) => l.id === action.lead.id);
      const err = existing ? assertBranchScope(existing.branch) : assertBranchScope(action.lead.branch);
      if (err) return { ok: false, error: err, state: prev };

      const updated: Lead =
        !actor.isAdmin && actor.assignedBranch !== 'All Branches'
          ? { ...action.lead, branch: actor.assignedBranch }
          : action.lead;
      const shouldSyncOps =
        updated.salesStage === 'Won' ||
        updated.salesStage === 'Loan pending' ||
        updated.salesStage === 'Name changing';

      const hasProject = prev.projects.some((p) => p.leadId === updated.id);
      const hasPayment = prev.payments.some((p) => p.leadId === updated.id);

      let nextProjects = prev.projects.map((p) =>
        p.leadId === updated.id
          ? {
              ...p,
              customerName: updated.customerName,
              phoneNumber: updated.phoneNumber,
              branch: updated.branch,
              systemCapacityKw: updated.systemCapacityKw,
              projectValue: updated.quoteOrderValue,
              assignedEmployeeName: updated.salesOwnerName,
              meterNameChange: { ...p.meterNameChange, status: updated.meterNameChangeStatus },
              civilWork: { ...p.civilWork, status: updated.civilWorkStatus },
              installation: { ...p.installation, status: updated.installationStatus },
              netMeter: { ...p.netMeter, status: updated.netMeterStatus },
              subsidy: { ...p.subsidy, status: updated.subsidyStatus },
              overallProgress: computeLeadProjectProgress(updated),
              internalNotes: updated.notes,
              lastUpdated: new Date().toISOString().slice(0, 10),
            }
          : p
      );
      if (shouldSyncOps && !hasProject) {
        nextProjects = [buildProjectFromLead(updated), ...nextProjects];
      }

      let nextPayments = prev.payments.map((pay) => {
        if (pay.leadId !== updated.id) return pay;
        const isSelfFunded =
          updated.loanStatus === 'Not needed' || updated.loanStatus === 'Self-Funded';
        const bankCoveragePct = isSelfFunded
          ? 0
          : typeof pay.bankCoveragePct === 'number' && pay.bankCoveragePct > 0
          ? pay.bankCoveragePct
          : Math.round((prev.paymentRules?.bankLoanRatio ?? 0.9) * 100);
        const gst = calculateBlendedGst({
          baseCost:
            typeof pay.baseCost === 'number' && pay.baseCost > 0
              ? pay.baseCost
              : Math.round(updated.quoteOrderValue / (1 + (bankCoveragePct * 0.05 + (100 - bankCoveragePct) * 0.18) / 100)),
          bankCoveragePct,
          insuranceBorneBy: pay.insuranceBorneBy || 'Company',
        });
        return {
          ...pay,
          customerName: updated.customerName,
          branch: updated.branch,
          projectValue: updated.quoteOrderValue,
          baseCost: gst.baseCost,
          bankCoveragePct,
          gstBankAmount: gst.bankGstAt5Pct,
          gstIndividualAmount: gst.individualGstAt18Pct,
          gstTotalAmount: gst.totalGst,
          fundingType: isSelfFunded ? ('Self-Funded' as const) : ('Bank Loan' as const),
          bankProcessingStatus: isSelfFunded
            ? ('Not Applicable' as const)
            : updated.loanStatus === 'Disbursed'
            ? ('Received' as const)
            : updated.loanStatus === 'Sanctioned'
            ? ('Under Processing' as const)
            : updated.loanStatus === 'Applied' || updated.loanStatus === 'Submitted'
            ? ('Application Sent' as const)
            : pay.bankProcessingStatus || ('Not Submitted' as const),
          lastUpdated: new Date().toISOString().slice(0, 10),
        };
      });
      if (shouldSyncOps && !hasPayment) {
        nextPayments = [buildPaymentFromLead(updated), ...nextPayments];
      }

      return {
        ok: true,
        state: withRevision(
          {
            ...prev,
            leads: prev.leads.map((l) => (l.id === updated.id ? updated : l)),
            projects: nextProjects,
            payments: nextPayments,
            activityLogs: buildActivity(
              prev,
              actor,
              'Updated Lead',
              'leads',
              updated.id,
              `${updated.customerName} — Stage: ${updated.salesStage}`,
              updated.branch
            ),
          },
          rev
        ),
      };
    }

    case 'deleteLead': {
      const target = prev.leads.find((l) => l.id === action.leadId);
      if (!target) return { ok: true, state: prev };
      const err = assertBranchScope(target.branch);
      if (err) return { ok: false, error: err, state: prev };

      return {
        ok: true,
        state: withRevision(
          {
            ...prev,
            leads: prev.leads.filter((l) => l.id !== action.leadId),
            projects: prev.projects.filter((p) => p.leadId !== action.leadId),
            payments: prev.payments.filter((p) => p.leadId !== action.leadId),
            activityLogs: buildActivity(
              prev,
              actor,
              'Deleted Lead',
              'leads',
              action.leadId,
              target.customerName,
              target.branch
            ),
          },
          rev
        ),
      };
    }

    case 'addFollowUp': {
      const target = prev.leads.find((l) => l.id === action.leadId);
      if (!target) return { ok: false, error: 'Lead not found.', state: prev };
      const err = assertBranchScope(target.branch);
      if (err) return { ok: false, error: err, state: prev };

      const nextEntry = {
        id: `fu-${Date.now()}`,
        date: new Date().toISOString().slice(0, 10),
        byEmployeeId: actor.userId,
        byEmployeeName: actor.name,
        channel: action.channel,
        summary: action.summary,
        nextFollowUpDate: action.nextFollowUpDate,
      };
      return {
        ok: true,
        state: withRevision(
          {
            ...prev,
            leads: prev.leads.map((l) =>
              l.id === action.leadId
                ? {
                    ...l,
                    nextFollowUpDate: action.nextFollowUpDate || l.nextFollowUpDate,
                    updatedAt: new Date().toISOString(),
                    followUpHistory: [nextEntry, ...l.followUpHistory],
                  }
                : l
            ),
            activityLogs: buildActivity(
              prev,
              actor,
              'Logged Follow-up',
              'leads',
              action.leadId,
              `${target.customerName} (${action.channel})`,
              target.branch
            ),
          },
          rev
        ),
      };
    }

    case 'updateFollowUp': {
      const target = prev.leads.find((l) => l.id === action.leadId);
      if (!target) return { ok: false, error: 'Lead not found.', state: prev };
      const err = assertBranchScope(target.branch);
      if (err) return { ok: false, error: err, state: prev };

      return {
        ok: true,
        state: withRevision(
          {
            ...prev,
            leads: prev.leads.map((l) =>
              l.id === action.leadId
                ? {
                    ...l,
                    nextFollowUpDate: action.updates.nextFollowUpDate || l.nextFollowUpDate,
                    updatedAt: new Date().toISOString(),
                    followUpHistory: l.followUpHistory.map((fu) =>
                      fu.id === action.followUpId
                        ? {
                            ...fu,
                            summary: action.updates.summary,
                            channel: action.updates.channel,
                            date: action.updates.date,
                            nextFollowUpDate: action.updates.nextFollowUpDate,
                          }
                        : fu
                    ),
                  }
                : l
            ),
            activityLogs: buildActivity(
              prev,
              actor,
              'Updated Follow-up',
              'leads',
              action.leadId,
              `${target.customerName} (${action.updates.channel})`,
              target.branch
            ),
          },
          rev
        ),
      };
    }

    case 'deleteFollowUp': {
      const target = prev.leads.find((l) => l.id === action.leadId);
      if (!target) return { ok: false, error: 'Lead not found.', state: prev };
      const err = assertBranchScope(target.branch);
      if (err) return { ok: false, error: err, state: prev };

      return {
        ok: true,
        state: withRevision(
          {
            ...prev,
            leads: prev.leads.map((l) =>
              l.id === action.leadId
                ? {
                    ...l,
                    updatedAt: new Date().toISOString(),
                    followUpHistory: l.followUpHistory.filter((fu) => fu.id !== action.followUpId),
                  }
                : l
            ),
            activityLogs: buildActivity(
              prev,
              actor,
              'Deleted Follow-up',
              'leads',
              action.leadId,
              target.customerName,
              target.branch
            ),
          },
          rev
        ),
      };
    }

    case 'updateLeadNotes': {
      const target = prev.leads.find((l) => l.id === action.leadId);
      if (!target) return { ok: false, error: 'Lead not found.', state: prev };
      const err = assertBranchScope(target.branch);
      if (err) return { ok: false, error: err, state: prev };

      return {
        ok: true,
        state: withRevision(
          {
            ...prev,
            leads: prev.leads.map((l) =>
              l.id === action.leadId
                ? { ...l, notes: action.notes, updatedAt: new Date().toISOString() }
                : l
            ),
            projects: prev.projects.map((p) =>
              p.leadId === action.leadId ? { ...p, internalNotes: action.notes } : p
            ),
            activityLogs: buildActivity(
              prev,
              actor,
              'Updated Lead Notes',
              'leads',
              action.leadId,
              target.customerName,
              target.branch
            ),
          },
          rev
        ),
      };
    }

    case 'updateProject': {
      const project = action.project;
      const existing = prev.projects.find((p) => p.id === project.id);
      const err = assertBranchScope(existing?.branch || project.branch);
      if (err) return { ok: false, error: err, state: prev };

      const nextProgress = computeProjectOverallProgress(project);
      let computedProjectValue = project.projectValue;
      let computedKw = project.systemCapacityKw;
      let bomPaymentSync: Partial<Payment> | null = null;

      if (project.bom) {
        const totalPanelWatts = project.bom.items
          .filter((it) => it.category === 'Panels')
          .reduce((sum, it) => sum + (it.wattagePerUnit || 0) * it.qty, 0);
        if (totalPanelWatts > 0) {
          computedKw = Number((totalPanelWatts / 1000).toFixed(2));
        }

        const effectiveBase = project.bom.items.reduce(
          (sum, it) => sum + it.qty * it.unitPrice,
          0
        );

        const gst = calculateBlendedGst({
          baseCost: effectiveBase,
          bankCoveragePct: project.bom.bankCoveragePct,
          insuranceBorneBy: project.bom.insuranceBorneBy,
        });

        computedProjectValue = gst.totalOnRoadCost;
        const isSelfFunded = project.bom.bankCoveragePct === 0;
        bomPaymentSync = {
          projectValue: gst.totalOnRoadCost,
          baseCost: gst.baseCost,
          bankCoveragePct: project.bom.bankCoveragePct,
          gstBankAmount: gst.bankGstAt5Pct,
          gstIndividualAmount: gst.individualGstAt18Pct,
          gstTotalAmount: gst.totalGst,
          insuranceAmount: gst.insuranceRefAnnual,
          insuranceBorneBy: project.bom.insuranceBorneBy,
          fundingType: isSelfFunded ? 'Self-Funded' : 'Bank Loan',
          bankReleasePlan: isSelfFunded
            ? 'Self-Funded Upfront (18% GST)'
            : `70% First / 30% Final on ${project.bom.bankCoveragePct}% Bank Loan (5% Bank GST + 18% Individual GST)`,
          lastUpdated: new Date().toISOString().slice(0, 10),
        };
      }

      const nextProject: Project = {
        ...project,
        bom: project.bom
          ? {
              ...project.bom,
              lockTotalBudget: false,
              lockedTotalBudgetInr: computedProjectValue,
            }
          : undefined,
        systemCapacityKw: computedKw,
        projectValue: computedProjectValue,
        overallProgress: nextProgress,
        lastUpdated: new Date().toISOString().slice(0, 10),
      };

      const matchedLead = prev.leads.find((l) => l.id === project.leadId);
      const nextLeads = prev.leads.map((l) => {
        if (l.id !== project.leadId) return l;
        const isSelfFundedBom = project.bom ? project.bom.bankCoveragePct === 0 : false;
        const nextLoanStatus =
          project.bom && isSelfFundedBom
            ? ('Self-Funded' as const)
            : project.bom &&
              (l.loanStatus === 'Self-Funded' || l.loanStatus === 'Not needed')
            ? ('Applied' as const)
            : l.loanStatus;
        return {
          ...l,
          systemCapacityKw: computedKw,
          quoteOrderValue: computedProjectValue,
          loanStatus: nextLoanStatus,
          meterNameChangeStatus: nextProject.meterNameChange.status,
          civilWorkStatus: nextProject.civilWork.status,
          installationStatus: nextProject.installation.status,
          netMeterStatus: nextProject.netMeter.status,
          subsidyStatus: nextProject.subsidy.status,
          updatedAt: new Date().toISOString(),
        };
      });

      let nextPayments = prev.payments;
      if (bomPaymentSync) {
        const hasPayment = prev.payments.some((pay) => pay.leadId === project.leadId);
        if (hasPayment) {
          nextPayments = prev.payments.map((pay) =>
            pay.leadId === project.leadId ? { ...pay, ...bomPaymentSync } : pay
          );
        } else if (computedProjectValue > 0 && matchedLead) {
          const updatedLeadForPay =
            nextLeads.find((l) => l.id === project.leadId) || matchedLead;
          nextPayments = [
            { ...buildPaymentFromLead(updatedLeadForPay), ...bomPaymentSync },
            ...prev.payments,
          ];
        }
      }

      return {
        ok: true,
        state: withRevision(
          {
            ...prev,
            projects: prev.projects.map((p) => (p.id === project.id ? nextProject : p)),
            leads: nextLeads,
            payments: nextPayments,
            activityLogs: buildActivity(
              prev,
              actor,
              'Updated Project & BOM Costing',
              'projects',
              project.id,
              `${project.customerName} (${nextProgress}% · ₹${computedProjectValue.toLocaleString('en-IN')})`,
              project.branch
            ),
          },
          rev
        ),
        extra: { computedProjectValue },
      };
    }

    case 'createProjectFromLead': {
      const lead = action.lead;
      const err = assertBranchScope(lead.branch);
      if (err) return { ok: false, error: err, state: prev };
      if (prev.projects.some((p) => p.leadId === lead.id)) {
        return { ok: true, state: prev };
      }
      const newProj = buildProjectFromLead(lead);
      const newPayment = buildPaymentFromLead(lead);

      return {
        ok: true,
        state: withRevision(
          {
            ...prev,
            projects: [newProj, ...prev.projects],
            payments: prev.payments.some((pay) => pay.leadId === lead.id)
              ? prev.payments
              : [newPayment, ...prev.payments],
            activityLogs: buildActivity(
              prev,
              actor,
              'Initialized Project & Payment Record',
              'projects',
              newProj.id,
              lead.customerName,
              lead.branch
            ),
          },
          rev
        ),
      };
    }

    case 'updatePayment': {
      const payment = action.payment;
      const existing = prev.payments.find((p) => p.id === payment.id);
      const err = assertBranchScope(existing?.branch || payment.branch);
      if (err) return { ok: false, error: err, state: prev };

      const next: Payment = {
        ...payment,
        lastUpdated: new Date().toISOString().slice(0, 10),
      };

      return {
        ok: true,
        state: withRevision(
          {
            ...prev,
            payments: prev.payments.map((p) => (p.id === payment.id ? next : p)),
            leads: prev.leads.map((l) => {
              if (l.id !== payment.leadId) return l;
              const nextLoanStatus =
                next.fundingType === 'Self-Funded'
                  ? ('Not needed' as const)
                  : next.bankProcessingStatus === 'Received'
                  ? ('Disbursed' as const)
                  : next.bankProcessingStatus === 'Under Processing' ||
                    next.bankProcessingStatus === 'Partially Disbursed'
                  ? ('Sanctioned' as const)
                  : next.bankProcessingStatus === 'Application Sent'
                  ? ('Applied' as const)
                  : l.loanStatus;
              return {
                ...l,
                customerName: next.customerName,
                branch: next.branch,
                quoteOrderValue: next.projectValue,
                loanStatus: nextLoanStatus,
                updatedAt: new Date().toISOString(),
              };
            }),
            projects: prev.projects.map((pr) =>
              pr.leadId === payment.leadId
                ? {
                    ...pr,
                    customerName: next.customerName,
                    branch: next.branch,
                    projectValue: next.projectValue,
                    lastUpdated: next.lastUpdated,
                  }
                : pr
            ),
            activityLogs: buildActivity(
              prev,
              actor,
              'Updated Payment Tracking',
              'payments',
              payment.id,
              payment.customerName,
              payment.branch
            ),
          },
          rev
        ),
      };
    }

    case 'addPaymentReceipt': {
      const target = prev.payments.find((p) => p.id === action.paymentId);
      if (!target) return { ok: false, error: 'Payment account not found.', state: prev };
      const err = assertBranchScope(target.branch);
      if (err) return { ok: false, error: err, state: prev };

      const fullReceipt: PaymentReceipt = {
        ...action.receipt,
        id: `rcpt-${Date.now()}`,
        recordedBy: actor.name,
      };
      const candidatePayment: Payment = {
        ...target,
        trackingConfigured: true,
        lastUpdated: new Date().toISOString().slice(0, 10),
        receipts: [...target.receipts, fullReceipt],
      };
      const breakdown = calculatePaymentBreakdown(
        candidatePayment,
        prev.paymentRules || DEFAULT_PAYMENT_RULES
      );
      const autoStatus =
        candidatePayment.fundingType === 'Self-Funded'
          ? ('Not Applicable' as const)
          : breakdown.totalBankPending === 0 && breakdown.loanAmount > 0
          ? ('Received' as const)
          : breakdown.totalBankReleased > 0
          ? ('Partially Disbursed' as const)
          : candidatePayment.bankProcessingStatus || ('Under Processing' as const);

      const finalizedPayment: Payment = {
        ...candidatePayment,
        bankProcessingStatus: autoStatus,
      };

      return {
        ok: true,
        state: withRevision(
          {
            ...prev,
            payments: prev.payments.map((p) =>
              p.id === action.paymentId ? finalizedPayment : p
            ),
            leads: prev.leads.map((l) => {
              if (l.id !== target.leadId) return l;
              if (autoStatus === 'Received') {
                return { ...l, loanStatus: 'Disbursed' as const, updatedAt: new Date().toISOString() };
              }
              if (autoStatus === 'Partially Disbursed' && l.loanStatus !== 'Disbursed') {
                return { ...l, loanStatus: 'Sanctioned' as const, updatedAt: new Date().toISOString() };
              }
              return l;
            }),
            activityLogs: buildActivity(
              prev,
              actor,
              'Added Payment Receipt',
              'payments',
              action.paymentId,
              `${target.customerName} — ₹${action.receipt.amountReceived.toLocaleString('en-IN')} (${action.receipt.category})`,
              target.branch
            ),
          },
          rev
        ),
      };
    }

    case 'deletePaymentReceipt': {
      const target = prev.payments.find((p) => p.id === action.paymentId);
      if (!target) return { ok: false, error: 'Payment account not found.', state: prev };
      const err = assertBranchScope(target.branch);
      if (err) return { ok: false, error: err, state: prev };

      const removed = target.receipts.find((r) => r.id === action.receiptId);
      const candidatePayment: Payment = {
        ...target,
        lastUpdated: new Date().toISOString().slice(0, 10),
        receipts: target.receipts.filter((r) => r.id !== action.receiptId),
      };
      const breakdown = calculatePaymentBreakdown(
        candidatePayment,
        prev.paymentRules || DEFAULT_PAYMENT_RULES
      );
      const nextStatus =
        candidatePayment.fundingType === 'Self-Funded'
          ? ('Not Applicable' as const)
          : breakdown.totalBankPending === 0 && breakdown.loanAmount > 0
          ? ('Received' as const)
          : breakdown.totalBankReleased > 0
          ? ('Partially Disbursed' as const)
          : target.bankProcessingStatus === 'Received' ||
            target.bankProcessingStatus === 'Partially Disbursed'
          ? ('Under Processing' as const)
          : target.bankProcessingStatus || ('Under Processing' as const);

      const finalizedPayment: Payment = {
        ...candidatePayment,
        bankProcessingStatus: nextStatus,
      };

      return {
        ok: true,
        state: withRevision(
          {
            ...prev,
            payments: prev.payments.map((p) =>
              p.id === action.paymentId ? finalizedPayment : p
            ),
            activityLogs: buildActivity(
              prev,
              actor,
              'Removed Payment Receipt',
              'payments',
              action.paymentId,
              removed
                ? `${target.customerName} — ₹${removed.amountReceived.toLocaleString('en-IN')} (${removed.category})`
                : target.customerName,
              target.branch
            ),
          },
          rev
        ),
      };
    }

    case 'updatePaymentRules': {
      if (!actor.isAdmin) {
        return { ok: false, error: 'Only Admin can configure payment rules.', state: prev };
      }
      return {
        ok: true,
        state: withRevision(
          {
            ...prev,
            paymentRules: action.rules,
            activityLogs: buildActivity(
              prev,
              actor,
              'Updated Payment Rules',
              'payments',
              'RULES-CONFIG',
              `Customer ${Math.round(action.rules.customerContributionRatio * 100)}% / Loan ${Math.round(action.rules.bankLoanRatio * 100)}%`,
              'All Branches'
            ),
          },
          rev
        ),
      };
    }

    case 'addMarketingSpend': {
      const scopedSpend: MarketingSpend =
        !actor.isAdmin && actor.assignedBranch !== 'All Branches'
          ? { ...action.spend, branch: actor.assignedBranch }
          : action.spend;
      return {
        ok: true,
        state: withRevision(
          {
            ...prev,
            marketingSpends: [scopedSpend, ...prev.marketingSpends],
            activityLogs: buildActivity(
              prev,
              actor,
              'Recorded Marketing Spend',
              'marketing',
              scopedSpend.id,
              `${scopedSpend.source} — ${scopedSpend.campaignName}`,
              scopedSpend.branch
            ),
          },
          rev
        ),
      };
    }

    case 'addEmployee': {
      if (!actor.isAdmin) {
        return { ok: false, error: 'Only Admin can manage employees.', state: prev };
      }
      return {
        ok: true,
        state: withRevision(
          {
            ...prev,
            employees: [action.employee, ...prev.employees],
            activityLogs: buildActivity(
              prev,
              actor,
              'Added Employee',
              'employees',
              action.employee.employeeCode,
              `${action.employee.name} (${action.employee.role})`,
              action.employee.assignedBranch
            ),
          },
          rev
        ),
      };
    }

    case 'updateEmployee': {
      if (!actor.isAdmin) {
        return { ok: false, error: 'Only Admin can manage employees.', state: prev };
      }
      return {
        ok: true,
        state: withRevision(
          {
            ...prev,
            employees: prev.employees.map((e) =>
              e.id === action.employee.id ? action.employee : e
            ),
            activityLogs: buildActivity(
              prev,
              actor,
              'Updated Employee',
              'employees',
              action.employee.employeeCode,
              `${action.employee.name} (${action.employee.status})`,
              action.employee.assignedBranch
            ),
          },
          rev
        ),
      };
    }

    case 'updateRolePermissions': {
      if (!actor.isAdmin) {
        return { ok: false, error: 'Only Admin can update role permissions.', state: prev };
      }
      return {
        ok: true,
        state: withRevision(
          {
            ...prev,
            rolePermissions: {
              ...prev.rolePermissions,
              [action.role]: {
                ...prev.rolePermissions[action.role],
                [action.module]: action.actions,
              },
            },
            activityLogs: buildActivity(
              prev,
              actor,
              'Updated Role Permissions',
              'employees',
              action.role,
              `${action.role} -> ${action.module}`,
              'All Branches'
            ),
          },
          rev
        ),
      };
    }

    case 'addInventoryItem': {
      if (!actor.isAdmin) {
        return { ok: false, error: 'Only Admin can manage inventory.', state: prev };
      }
      return {
        ok: true,
        state: withRevision(
          {
            ...prev,
            inventoryItems: [action.item, ...prev.inventoryItems],
            activityLogs: buildActivity(
              prev,
              actor,
              'Added Inventory Item',
              'inventory',
              action.item.sku,
              `${action.item.category} · ${action.item.brand} · ${action.item.modelSpec}`,
              'All Branches'
            ),
          },
          rev
        ),
      };
    }

    case 'recordStockMovement': {
      if (!actor.isAdmin) {
        return { ok: false, error: 'Only Admin can manage inventory.', state: prev };
      }
      const { params } = action;
      const qty = Math.abs(Math.round(params.quantity));
      if (qty <= 0) {
        return { ok: false, error: 'Quantity must be greater than zero.', state: prev };
      }
      const item = prev.inventoryItems.find((i) => i.id === params.itemId);
      if (!item) return { ok: false, error: 'Inventory SKU not found.', state: prev };

      const existingBal = prev.stockBalances.find(
        (b) => b.branch === params.branch && b.itemId === params.itemId
      );
      const currentOnHand = existingBal?.onHand ?? 0;
      if (params.movementType === 'Stock Out' && qty > currentOnHand) {
        return {
          ok: false,
          error: `Insufficient stock in ${params.branch} (On hand: ${currentOnHand}).`,
          state: prev,
        };
      }

      const delta =
        params.movementType === 'Stock In'
          ? qty
          : params.movementType === 'Stock Out'
          ? -qty
          : params.quantity;
      const nextOnHand = Math.max(0, currentOnHand + delta);
      const nowIso = new Date().toISOString();
      const operator = params.operatorName?.trim() || actor.name;
      const itemLabel = `${item.category} · ${item.brand} · ${item.modelSpec}`;

      const hasBal = prev.stockBalances.some(
        (b) => b.branch === params.branch && b.itemId === params.itemId
      );
      const updatedBalances: BranchStockBalance[] = hasBal
        ? prev.stockBalances.map((b) =>
            b.branch === params.branch && b.itemId === params.itemId
              ? { ...b, onHand: nextOnHand, lastMovementAt: nowIso, lastUpdatedBy: operator }
              : b
          )
        : [
            {
              id: `bal-${Date.now()}`,
              itemId: params.itemId,
              branch: params.branch,
              onHand: nextOnHand,
              reserved: 0,
              lastMovementAt: nowIso,
              lastUpdatedBy: operator,
            },
            ...prev.stockBalances,
          ];

      const movement: StockMovement = {
        id: `MOV-${Date.now().toString().slice(-5)}`,
        itemId: params.itemId,
        itemLabel,
        branch: params.branch,
        movementType: params.movementType,
        quantity: delta,
        balanceAfter: nextOnHand,
        source: params.source,
        referenceLabel: params.referenceLabel?.trim() || undefined,
        notes: params.notes?.trim() || '',
        operatorId: actor.userId,
        operatorName: operator,
        timestamp: nowIso,
      };

      return {
        ok: true,
        state: withRevision(
          {
            ...prev,
            stockBalances: updatedBalances,
            stockMovements: [movement, ...prev.stockMovements],
            activityLogs: buildActivity(
              prev,
              actor,
              `Inventory ${params.movementType}`,
              'inventory',
              movement.id,
              `${itemLabel} (${delta > 0 ? `+${delta}` : delta})`,
              params.branch
            ),
          },
          rev
        ),
      };
    }

    case 'transferBranchStock': {
      if (!actor.isAdmin) {
        return { ok: false, error: 'Only Admin can manage inventory.', state: prev };
      }
      const { params } = action;
      if (params.fromBranch === params.toBranch) {
        return { ok: false, error: 'Source and destination branches must differ.', state: prev };
      }
      const qty = Math.abs(Math.round(params.quantity));
      if (qty <= 0) {
        return { ok: false, error: 'Transfer quantity must be greater than zero.', state: prev };
      }
      const item = prev.inventoryItems.find((i) => i.id === params.itemId);
      if (!item) return { ok: false, error: 'Inventory SKU not found.', state: prev };

      const srcBal = prev.stockBalances.find(
        (b) => b.branch === params.fromBranch && b.itemId === params.itemId
      );
      const srcOnHand = srcBal?.onHand ?? 0;
      if (qty > srcOnHand) {
        return {
          ok: false,
          error: `Insufficient stock in ${params.fromBranch} (On hand: ${srcOnHand}).`,
          state: prev,
        };
      }

      const dstBal = prev.stockBalances.find(
        (b) => b.branch === params.toBranch && b.itemId === params.itemId
      );
      const dstOnHand = dstBal?.onHand ?? 0;
      const nowIso = new Date().toISOString();
      const operator = params.operatorName?.trim() || actor.name;
      const itemLabel = `${item.category} · ${item.brand} · ${item.modelSpec}`;

      let updated = prev.stockBalances.map((b) => {
        if (b.branch === params.fromBranch && b.itemId === params.itemId) {
          return { ...b, onHand: srcOnHand - qty, lastMovementAt: nowIso, lastUpdatedBy: operator };
        }
        if (b.branch === params.toBranch && b.itemId === params.itemId) {
          return { ...b, onHand: dstOnHand + qty, lastMovementAt: nowIso, lastUpdatedBy: operator };
        }
        return b;
      });
      if (!dstBal) {
        updated = [
          {
            id: `bal-${Date.now()}-dst`,
            itemId: params.itemId,
            branch: params.toBranch,
            onHand: qty,
            reserved: 0,
            lastMovementAt: nowIso,
            lastUpdatedBy: operator,
          },
          ...updated,
        ];
      }

      const outMov: StockMovement = {
        id: `MOV-${Date.now().toString().slice(-5)}-OUT`,
        itemId: params.itemId,
        itemLabel,
        branch: params.fromBranch,
        movementType: 'Transfer Out',
        quantity: -qty,
        balanceAfter: srcOnHand - qty,
        source: 'Inter-branch Transfer',
        referenceLabel: `To ${params.toBranch}`,
        notes: params.notes?.trim() || '',
        operatorId: actor.userId,
        operatorName: operator,
        timestamp: nowIso,
      };
      const inMov: StockMovement = {
        id: `MOV-${Date.now().toString().slice(-5)}-IN`,
        itemId: params.itemId,
        itemLabel,
        branch: params.toBranch,
        movementType: 'Transfer In',
        quantity: qty,
        balanceAfter: dstOnHand + qty,
        source: 'Inter-branch Transfer',
        referenceLabel: `From ${params.fromBranch}`,
        notes: params.notes?.trim() || '',
        operatorId: actor.userId,
        operatorName: operator,
        timestamp: nowIso,
      };

      return {
        ok: true,
        state: withRevision(
          {
            ...prev,
            stockBalances: updated,
            stockMovements: [inMov, outMov, ...prev.stockMovements],
            activityLogs: buildActivity(
              prev,
              actor,
              'Branch Stock Transfer',
              'inventory',
              item.sku,
              `${qty} ${item.unit}: ${params.fromBranch} -> ${params.toBranch}`,
              params.fromBranch
            ),
          },
          rev
        ),
      };
    }

    case 'recordStockCount': {
      if (!actor.isAdmin) {
        return { ok: false, error: 'Only Admin can manage inventory.', state: prev };
      }
      const { params } = action;
      const item = prev.inventoryItems.find((i) => i.id === params.itemId);
      if (!item) return { ok: false, error: 'Inventory SKU not found.', state: prev };

      const bal = prev.stockBalances.find(
        (b) => b.branch === params.branch && b.itemId === params.itemId
      );
      const systemQty = bal?.onHand ?? 0;
      const countedQty = Math.max(0, Math.round(params.countedQty));
      const variance = countedQty - systemQty;
      const entry: StockCountEntry = {
        id: `CNT-${Date.now().toString().slice(-5)}`,
        date: new Date().toISOString().slice(0, 10),
        branch: params.branch,
        itemId: params.itemId,
        itemLabel: `${item.category} · ${item.brand} · ${item.modelSpec}`,
        systemQty,
        countedQty,
        variance,
        countedBy: actor.name,
        notes: params.notes?.trim() || '',
      };
      return {
        ok: true,
        state: withRevision(
          {
            ...prev,
            stockCounts: [entry, ...prev.stockCounts],
            activityLogs: buildActivity(
              prev,
              actor,
              'Recorded Physical Stock Count',
              'inventory',
              entry.id,
              `${item.sku} (${params.branch}, var: ${variance})`,
              params.branch
            ),
          },
          rev
        ),
      };
    }

    case 'createBackupSnapshot': {
      const recordCount =
        prev.leads.length +
        prev.projects.length +
        prev.payments.length +
        prev.marketingSpends.length +
        prev.employees.length;
      const jsonSizeKb = Math.max(1, Math.round(JSON.stringify(prev).length / 1024));
      const bkp: BackupRecord = {
        id: `BKP-${Date.now().toString().slice(-8)}`,
        createdAt: new Date().toISOString(),
        createdBy: actor.name,
        scope: 'Cloud Workspace Snapshot',
        recordCount,
        sizeLabel: `${jsonSizeKb} KB (JSON)`,
        mode: 'Cloud Backup',
        notes: action.notes || 'Cloud workspace snapshot',
      };
      return {
        ok: true,
        state: withRevision(
          {
            ...prev,
            backups: [bkp, ...prev.backups],
            activityLogs: buildActivity(
              prev,
              actor,
              'Created Cloud Backup Snapshot',
              'data-backup',
              bkp.id,
              `${recordCount} records`,
              'All Branches'
            ),
          },
          rev
        ),
        extra: { backup: bkp },
      };
    }

    case 'restoreBackupData': {
      if (!actor.isAdmin) {
        return { ok: false, error: 'Only Admin can restore workspace backups.', state: prev };
      }
      const { payload } = action;
      return {
        ok: true,
        state: withRevision(
          {
            ...prev,
            leads: Array.isArray(payload.leads) ? payload.leads : prev.leads,
            projects: Array.isArray(payload.projects) ? payload.projects : prev.projects,
            payments: Array.isArray(payload.payments) ? payload.payments : prev.payments,
            marketingSpends: Array.isArray(payload.marketingSpends)
              ? payload.marketingSpends
              : prev.marketingSpends,
            employees: Array.isArray(payload.employees) ? payload.employees : prev.employees,
            activityLogs: buildActivity(
              prev,
              actor,
              'Restored Cloud Snapshot',
              'data-backup',
              'RESTORE',
              'Workspace snapshot restored to cloud',
              'All Branches'
            ),
          },
          rev
        ),
      };
    }

    case 'importLeadsBatch': {
      const scopedIncoming =
        !actor.isAdmin && actor.assignedBranch !== 'All Branches'
          ? action.newLeads.map((l) => ({ ...l, branch: actor.assignedBranch as Lead['branch'] }))
          : action.newLeads;
      const existingIds = new Set(prev.leads.map((l) => l.id));
      const existingPhones = new Set(prev.leads.map((l) => l.phoneNumber.replace(/\D/g, '')));
      const unique = scopedIncoming.filter((l) => {
        const normPhone = l.phoneNumber.replace(/\D/g, '');
        return !existingIds.has(l.id) && (!normPhone || !existingPhones.has(normPhone));
      });
      if (unique.length === 0) return { ok: true, state: prev, extra: { addedCount: 0 } };
      const opsLeads = unique.filter(
        (l) =>
          l.salesStage === 'Won' ||
          l.salesStage === 'Loan pending' ||
          l.salesStage === 'Name changing'
      );
      return {
        ok: true,
        state: withRevision(
          {
            ...prev,
            leads: [...unique, ...prev.leads],
            projects: [...opsLeads.map(buildProjectFromLead), ...prev.projects],
            payments: [...opsLeads.map(buildPaymentFromLead), ...prev.payments],
            activityLogs: buildActivity(
              prev,
              actor,
              'Imported Leads CSV',
              'data-backup',
              'CSV-IMPORT',
              `${unique.length} new leads imported`,
              !actor.isAdmin && actor.assignedBranch !== 'All Branches'
                ? actor.assignedBranch
                : 'All Branches'
            ),
          },
          rev
        ),
        extra: { addedCount: unique.length },
      };
    }

    case 'mergeLocalLeads': {
      const existingIds = new Set(prev.leads.map((l) => l.id));
      const branchRestricted =
        !actor.isAdmin && actor.assignedBranch !== 'All Branches';
      const newLeads = action.leads
        .filter((l) => !existingIds.has(l.id))
        .filter(
          (l) => !branchRestricted || l.branch === actor.assignedBranch
        );
      if (newLeads.length === 0) {
        return { ok: true, state: prev, extra: { mergedCount: 0 } };
      }
      const newLeadIds = new Set(newLeads.map((l) => l.id));
      const newProjects = action.projects.filter(
        (p) =>
          newLeadIds.has(p.leadId) &&
          !prev.projects.some((ep) => ep.id === p.id) &&
          (!branchRestricted || p.branch === actor.assignedBranch)
      );
      const newPayments = action.payments.filter(
        (p) =>
          newLeadIds.has(p.leadId) &&
          !prev.payments.some((ep) => ep.id === p.id) &&
          (!branchRestricted || p.branch === actor.assignedBranch)
      );
      return {
        ok: true,
        state: withRevision(
          {
            ...prev,
            leads: [...newLeads, ...prev.leads],
            projects: [...newProjects, ...prev.projects],
            payments: [...newPayments, ...prev.payments],
          },
          rev
        ),
        extra: { mergedCount: newLeads.length },
      };
    }

    case 'markNotificationRead': {
      return {
        ok: true,
        state: withRevision(
          {
            ...prev,
            notifications: prev.notifications.map((n) =>
              n.id === action.id ? { ...n, read: true } : n
            ),
          },
          rev
        ),
      };
    }

    case 'markAllNotificationsRead': {
      return {
        ok: true,
        state: withRevision(
          {
            ...prev,
            notifications: prev.notifications.map((n) => ({ ...n, read: true })),
          },
          rev
        ),
      };
    }

    default:
      return { ok: false, error: 'Unsupported workspace action.', state: prev };
  }
}

export function scopeWorkspaceForActor(
  workspace: PersistedWorkspace,
  actor: Pick<WorkspaceActor, 'isAdmin' | 'assignedBranch'>
): PersistedWorkspace {
  if (actor.isAdmin || actor.assignedBranch === 'All Branches') {
    return workspace;
  }
  const branch = actor.assignedBranch;
  return {
    ...workspace,
    leads: workspace.leads.filter((l) => l.branch === branch),
    projects: workspace.projects.filter((p) => p.branch === branch),
    payments: workspace.payments.filter((p) => p.branch === branch),
    marketingSpends: workspace.marketingSpends.filter(
      (m) => m.branch === 'All Branches' || m.branch === branch
    ),
    employees: workspace.employees.filter(
      (e) => e.assignedBranch === 'All Branches' || e.assignedBranch === branch
    ),
    // Keep catalog SKU names for BOM autofill, redact warehouse stock balances & movements
    stockBalances: [],
    stockMovements: [],
    stockCounts: [],
    activityLogs: workspace.activityLogs.filter(
      (a) => a.branch === 'All Branches' || a.branch === branch
    ),
    backups: [],
    notifications: workspace.notifications.filter(
      (n) => n.branch === 'All Branches' || n.branch === branch
    ),
  };
}
