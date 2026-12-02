import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { after } from 'next/server';
import {
  applyWorkspaceAction,
  getInitialWorkspace,
  scopeWorkspaceForActor,
  type PersistedWorkspace,
  type ReducerResult,
  type WorkspaceAction,
  type WorkspaceActor,
} from '../repositories/workspace-reducer';
export { scopeWorkspaceForActor };
import { calculatePaymentBreakdown } from '../business-rules/payment-calculator';
import { calculateBlendedGst } from '../business-rules/solar-calculator';
import {
  computeQuotation,
  type QuotationDraft,
} from '../quotations/quotation-model';
import {
  computeInvoice,
  type InvoiceDraft,
} from '../quotations/invoice-model';
import type { AnnexureDraft } from '../quotations/annexure-model';
import type { Lead, Payment, Project } from '../../types/index';

export const CLOUD_BUCKET = 'grace-solar-cloud';
const WORKSPACE_OBJECT_PATH = 'workspace/state.json';

export type DraftDocType = 'quotation' | 'invoice' | 'annexure';

const DRAFT_PATHS: Record<DraftDocType, string> = {
  quotation: 'drafts/quotations.json',
  invoice: 'drafts/invoices.json',
  annexure: 'drafts/annexures.json',
};

export interface CloudDraftsBundle {
  quotations: Record<string, unknown>;
  invoices: Record<string, unknown>;
  annexures: Record<string, unknown>;
}

export interface CloudStoredFileItem {
  path: string;
  name: string;
  size: number;
  updatedAt: string;
  contentType: string;
  branch?: string;
  docType?: string;
  leadId?: string;
  paymentId?: string;
  uploadedBy?: string;
}

let cachedAdminClient: SupabaseClient | null = null;
let cachedBucketReady = false;
let writeQueue: Promise<unknown> = Promise.resolve();

function getSupabaseAdminClient(): SupabaseClient {
  if (cachedAdminClient) return cachedAdminClient;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const secretKey =
    process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY;
  if (!url || !secretKey) {
    throw new Error(
      'Supabase cloud configuration missing (NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY).'
    );
  }
  cachedAdminClient = createClient(url, secretKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return cachedAdminClient;
}

function scheduleBackground(fn: () => Promise<void>): void {
  try {
    after(async () => {
      try {
        await fn();
      } catch (err) {
        console.warn('[Supabase background] warning:', err);
      }
    });
  } catch {
    void fn().catch((err) => {
      console.warn('[Supabase background] warning:', err);
    });
  }
}

export function isCloudStorageConfigured(): boolean {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const secretKey =
    process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY;
  return Boolean(
    url &&
      secretKey &&
      !url.includes('your-project-ref') &&
      !secretKey.includes('your-supabase')
  );
}

function withWriteLock<T>(fn: () => Promise<T>): Promise<T> {
  const next = writeQueue.then(fn, fn);
  writeQueue = next.catch(() => undefined);
  return next;
}

export async function ensureCloudBucket(): Promise<SupabaseClient> {
  // Fast zero-network path: bucket is verified lazily only on upload failure
  return getSupabaseAdminClient();
}

async function ensureCloudBucketExistsNow(
  supabase: SupabaseClient
): Promise<void> {
  if (cachedBucketReady) return;
  const { data: buckets, error: listErr } = await supabase.storage.listBuckets();
  if (listErr) {
    throw new Error(`Failed to verify Supabase bucket: ${listErr.message}`);
  }
  const exists = (buckets || []).some((b) => b.name === CLOUD_BUCKET);
  if (!exists) {
    const { error: createErr } = await supabase.storage.createBucket(CLOUD_BUCKET, {
      public: false,
    });
    if (createErr && !createErr.message.toLowerCase().includes('already')) {
      throw new Error(`Failed to create Supabase bucket: ${createErr.message}`);
    }
  }
  cachedBucketReady = true;
}

async function downloadJsonObject<T>(
  supabase: SupabaseClient,
  path: string
): Promise<T | null> {
  const { data, error } = await supabase.storage.from(CLOUD_BUCKET).download(path);
  if (error || !data) return null;
  const text = await data.text();
  return JSON.parse(text) as T;
}

async function uploadJsonObject(
  supabase: SupabaseClient,
  path: string,
  payload: unknown
): Promise<void> {
  const bytes = Buffer.from(JSON.stringify(payload), 'utf8');
  let { error } = await supabase.storage.from(CLOUD_BUCKET).upload(path, bytes, {
    contentType: 'application/json',
    upsert: true,
    cacheControl: '0',
  });
  if (error && error.message.toLowerCase().includes('not found')) {
    await ensureCloudBucketExistsNow(supabase);
    ({ error } = await supabase.storage.from(CLOUD_BUCKET).upload(path, bytes, {
      contentType: 'application/json',
      upsert: true,
      cacheControl: '0',
    }));
  }
  if (error) {
    throw new Error(`Supabase cloud save failed (${path}): ${error.message}`);
  }
}

let cachedSqlTablesReady: { value: boolean; checkedAt: number } | null = {
  value: true,
  checkedAt: Date.now(),
};
let cachedExtendedSqlTablesReady: { value: boolean; checkedAt: number } | null = {
  value: true,
  checkedAt: Date.now(),
};
let cachedFullColumnsReady: { value: boolean; checkedAt: number } | null = {
  value: true,
  checkedAt: Date.now(),
};
let cachedNormalized005Ready: { value: boolean; checkedAt: number } | null = {
  value: true,
  checkedAt: Date.now(),
};
let extendedSqlBackfilled = true;
let fullColumnsBackfilled = true;
let normalized005Backfilled = true;
let cloudFileBranchesBackfilled = true;

async function areSqlTablesPresent(_supabase: SupabaseClient): Promise<boolean> {
  return cachedSqlTablesReady?.value ?? true;
}

async function areExtendedSqlTablesPresent(
  _supabase: SupabaseClient
): Promise<boolean> {
  return cachedExtendedSqlTablesReady?.value ?? true;
}

async function areFullColumnsPresent(
  _supabase: SupabaseClient
): Promise<boolean> {
  return cachedFullColumnsReady?.value ?? true;
}

async function areNormalized005TablesPresent(
  _supabase: SupabaseClient
): Promise<boolean> {
  return cachedNormalized005Ready?.value ?? true;
}

async function emitSyncPulse(
  supabase: SupabaseClient,
  params: {
    revision?: number;
    entityType: 'workspace' | 'draft' | 'file';
    entityId?: string;
    branch?: string;
    updatedBy?: string;
  }
): Promise<void> {
  try {
    const rev = params.revision || Date.now();
    await supabase.from('grace_sync_events').upsert({
      id: 'global',
      revision: rev,
      entity_type: params.entityType,
      entity_id: params.entityId || '',
      branch: params.branch || 'All Branches',
      updated_by: params.updatedBy || '',
      updated_at: new Date().toISOString(),
    });
  } catch (err) {
    console.warn('[Supabase Realtime pulse] warning:', err);
  }
}

export async function readCloudWorkspaceRevision(): Promise<number | null> {
  const supabase = getSupabaseAdminClient();
  const { data, error } = await supabase
    .from('grace_workspace_state')
    .select('revision')
    .eq('id', 'main')
    .maybeSingle();
  if (error || !data) return null;
  return Number((data as { revision?: number }).revision || 1);
}

async function readSqlWorkspace(
  supabase: SupabaseClient
): Promise<PersistedWorkspace | null> {
  const { data, error } = await supabase
    .from('grace_workspace_state')
    .select('payload')
    .eq('id', 'main')
    .maybeSingle();
  if (error || !data?.payload) {
    if (error?.code === 'PGRST205') {
      cachedSqlTablesReady = { value: false, checkedAt: Date.now() };
    }
    return null;
  }
  const parsed = data.payload as PersistedWorkspace;
  return Array.isArray(parsed.leads) ? parsed : null;
}

async function pruneStaleRows(
  supabase: SupabaseClient,
  table: string,
  keepIds: Set<string>,
  idColumn = 'id'
): Promise<void> {
  const { data, error } = await supabase.from(table).select(idColumn);
  if (error || !data) return;
  const staleIds = (data as unknown as Array<Record<string, string>>)
    .map((row) => row[idColumn])
    .filter((id) => id && !keepIds.has(id));
  if (staleIds.length > 0) {
    await supabase.from(table).delete().in(idColumn, staleIds);
  }
}

function getSyncScopeForAction(action?: WorkspaceAction): {
  core: boolean;
  inventory: boolean;
  employees: boolean;
  marketing: boolean;
  settings: boolean;
  backups: boolean;
  notifications: boolean;
} {
  if (!action) {
    return {
      core: true,
      inventory: true,
      employees: true,
      marketing: true,
      settings: true,
      backups: true,
      notifications: true,
    };
  }
  switch (action.type) {
    case 'addLead':
    case 'updateLead':
    case 'deleteLead':
    case 'addFollowUp':
    case 'updateFollowUp':
    case 'deleteFollowUp':
    case 'updateLeadNotes':
    case 'updateProject':
    case 'createProjectFromLead':
    case 'updatePayment':
    case 'addPaymentReceipt':
    case 'deletePaymentReceipt':
    case 'importLeadsBatch':
    case 'mergeLocalLeads':
      return {
        core: true,
        inventory: false,
        employees: false,
        marketing: false,
        settings: false,
        backups: false,
        notifications: false,
      };
    case 'addInventoryItem':
    case 'recordStockMovement':
    case 'transferBranchStock':
    case 'recordStockCount':
      return {
        core: false,
        inventory: true,
        employees: false,
        marketing: false,
        settings: false,
        backups: false,
        notifications: false,
      };
    case 'addEmployee':
    case 'updateEmployee':
      return {
        core: false,
        inventory: false,
        employees: true,
        marketing: false,
        settings: false,
        backups: false,
        notifications: false,
      };
    case 'addMarketingSpend':
      return {
        core: false,
        inventory: false,
        employees: false,
        marketing: true,
        settings: false,
        backups: false,
        notifications: false,
      };
    case 'updatePaymentRules':
    case 'updateRolePermissions':
      return {
        core: false,
        inventory: false,
        employees: false,
        marketing: false,
        settings: true,
        backups: false,
        notifications: false,
      };
    case 'createBackupSnapshot':
      return {
        core: false,
        inventory: false,
        employees: false,
        marketing: false,
        settings: false,
        backups: true,
        notifications: false,
      };
    case 'markNotificationRead':
    case 'markAllNotificationsRead':
      return {
        core: false,
        inventory: false,
        employees: false,
        marketing: false,
        settings: false,
        backups: false,
        notifications: true,
      };
    case 'restoreBackupData':
    default:
      return {
        core: true,
        inventory: true,
        employees: true,
        marketing: true,
        settings: true,
        backups: true,
        notifications: true,
      };
  }
}

async function syncWorkspaceToSqlTables(
  supabase: SupabaseClient,
  state: PersistedWorkspace,
  options?: { action?: WorkspaceAction; skipStateTable?: boolean; strict?: boolean }
): Promise<void> {
  if (!(await areSqlTablesPresent(supabase))) return;
  const strict = Boolean(options?.strict);
  const scope = getSyncScopeForAction(options?.action);

  const assertOk = (label: string, error: { message: string } | null) => {
    if (error) {
      if (strict) throw new Error(`PostgreSQL sync failed (${label}): ${error.message}`);
      console.error(`[Supabase SQL sync] ${label} error:`, error.message);
    }
  };

  try {
    const nowIso = state.updatedAt || new Date().toISOString();
    const [hasFullCols, has005] = await Promise.all([
      areFullColumnsPresent(supabase),
      areNormalized005TablesPresent(supabase),
    ]);
    const leadMap = new Map(state.leads.map((l) => [l.id, l]));
    const projectByLeadMap = new Map(state.projects.map((p) => [p.leadId, p]));

    if (!options?.skipStateTable) {
      const { error } = await supabase.from('grace_workspace_state').upsert({
        id: 'main',
        revision: state.revision ?? 1,
        updated_at: nowIso,
        payload: state,
      });
      assertOk('grace_workspace_state', error);
    }

    if (scope.core) {
      // 1. Leads
      if (state.leads.length > 0) {
        const { error } = await supabase.from('grace_leads').upsert(
          state.leads.map((l) => ({
            id: l.id,
            customer_name: l.customerName,
            phone_number: l.phoneNumber || '',
            branch: l.branch,
            system_capacity_kw: Number(l.systemCapacityKw) || 0,
            quote_order_value: Number(l.quoteOrderValue) || 0,
            sales_stage: l.salesStage,
            loan_status: l.loanStatus,
            lead_date: l.leadDate || '',
            updated_at: nowIso,
            ...(hasFullCols
              ? {
                  email: l.email || '',
                  address: l.address || '',
                  service_number: l.serviceNumber || '',
                  panel_brand: l.panelBrand || '',
                  lead_source: l.leadSource || '',
                  referred_by: l.referredBy || '',
                  lead_owner: l.salesOwnerName || '',
                  next_follow_up: l.nextFollowUpDate || '',
                  notes: l.notes || '',
                }
              : {}),
            ...(has005
              ? {
                  customer_id: l.customerId || '',
                  customer_gstin: l.customerGstin || '',
                  invoice_number: l.invoiceNumber || '',
                  referrer_phone: l.referrerPhone || '',
                  sales_owner_id: l.salesOwnerId || '',
                  current_name_on_electricity_meter:
                    l.currentNameOnElectricityMeter || '',
                  meter_name_change_status: l.meterNameChangeStatus || 'Not reviewed',
                  installation_status: l.installationStatus || 'Not scheduled',
                  civil_work_status: l.civilWorkStatus || 'Not required',
                  net_meter_status: l.netMeterStatus || 'Not scheduled',
                  subsidy_status: l.subsidyStatus || 'Pending',
                  created_at: l.createdAt || nowIso,
                }
              : {}),
            data: l,
          }))
        );
        assertOk('grace_leads', error);
      }
      await pruneStaleRows(
        supabase,
        'grace_leads',
        new Set(state.leads.map((l) => l.id))
      );

      // 1b. Lead Follow-ups (005)
      if (has005) {
        const followUpRows = state.leads.flatMap((l) =>
          (l.followUpHistory || []).map((f) => ({
            id: f.id,
            lead_id: l.id,
            branch: l.branch,
            follow_up_date: f.date || '',
            by_employee_id: f.byEmployeeId || '',
            by_employee_name: f.byEmployeeName || '',
            channel: f.channel || 'Phone',
            summary: f.summary || '',
            next_follow_up_date: f.nextFollowUpDate || '',
          }))
        );
        if (followUpRows.length > 0) {
          const { error } = await supabase
            .from('grace_lead_followups')
            .upsert(followUpRows);
          assertOk('grace_lead_followups', error);
        }
        await pruneStaleRows(
          supabase,
          'grace_lead_followups',
          new Set(followUpRows.map((r) => r.id))
        );
      }

      // 2. Projects
      if (state.projects.length > 0) {
        const { error } = await supabase.from('grace_projects').upsert(
          state.projects.map((p) => ({
            id: p.id,
            lead_id: p.leadId || '',
            customer_name: p.customerName,
            branch: p.branch,
            system_capacity_kw: Number(p.systemCapacityKw) || 0,
            project_value: Number(p.projectValue) || 0,
            overall_progress: Number(p.overallProgress) || 0,
            last_updated: p.lastUpdated || '',
            ...(hasFullCols
              ? {
                  phone: p.phoneNumber || leadMap.get(p.leadId)?.phoneNumber || '',
                  start_date: p.startDate || '',
                  manager: p.assignedEmployeeName || '',
                  meter_name_change: p.meterNameChange?.status || '',
                  civil_work: p.civilWork?.status || '',
                  installation: p.installation?.status || '',
                  net_meter: p.netMeter?.status || '',
                  subsidy: p.subsidy?.status || '',
                }
              : {}),
            ...(has005
              ? {
                  assigned_employee_id: p.assignedEmployeeId || '',
                  expected_completion_date: p.expectedCompletionDate || '',
                  internal_notes: p.internalNotes || '',
                  pending_tasks: p.pendingTasks || [],
                  updated_at: nowIso,
                }
              : {}),
            data: p,
          }))
        );
        assertOk('grace_projects', error);
      }
      await pruneStaleRows(
        supabase,
        'grace_projects',
        new Set(state.projects.map((p) => p.id))
      );

      // 2b. Normalized BOM Header & BOM Line Items (005)
      if (has005) {
        const bomRows: Array<Record<string, unknown>> = [];
        const bomItemRows: Array<Record<string, unknown>> = [];

        for (const p of state.projects) {
          if (!p.bom) continue;
          const bomId = `BOM-${p.id}`;
          const items = p.bom.items || [];
          const baseCost = items.reduce(
            (sum, it) => sum + (Number(it.qty) || 0) * (Number(it.unitPrice) || 0),
            0
          );
          const totalWatts = items
            .filter((it) => it.category === 'Panels')
            .reduce(
              (sum, it) =>
                sum + (Number(it.qty) || 0) * (Number(it.wattagePerUnit) || 0),
              0
            );
          const gst = calculateBlendedGst({
            baseCost,
            bankCoveragePct: p.bom.bankCoveragePct ?? 90,
            insuranceBorneBy: p.bom.insuranceBorneBy || 'Company',
          });

          bomRows.push({
            id: bomId,
            project_id: p.id,
            lead_id: p.leadId,
            customer_name: p.customerName,
            branch: p.branch,
            customer_type: p.bom.customerType || 'Residential',
            lock_total_budget: Boolean(p.bom.lockTotalBudget),
            locked_total_budget_inr: Number(p.bom.lockedTotalBudgetInr) || 0,
            bank_coverage_pct: Number(p.bom.bankCoveragePct) || 90,
            insurance_borne_by: p.bom.insuranceBorneBy || 'Company',
            tariff_inr_per_unit: Number(p.bom.tariffInrPerUnit) || 10,
            total_watts: totalWatts,
            base_cost_inr: Math.round(baseCost),
            total_gst_inr: Math.round(gst.totalGst),
            insurance_inr: Math.round(gst.insuranceAddedToCustomer),
            grand_total_inr: Math.round(gst.totalOnRoadCost),
            items_count: items.length,
            updated_at: nowIso,
          });

          items.forEach((item, idx) => {
            const qty = Number(item.qty) || 0;
            const unitPrice = Number(item.unitPrice) || 0;
            bomItemRows.push({
              id: `${p.id}:${item.id}`,
              bom_id: bomId,
              project_id: p.id,
              lead_id: p.leadId,
              branch: p.branch,
              line_order: idx + 1,
              item_key: item.id,
              category: item.category,
              item_name: item.itemName,
              brand: item.brand || '',
              spec: item.spec || '',
              dimension: item.dimension || '',
              qty,
              wattage_per_unit: Number(item.wattagePerUnit) || 0,
              unit_price: unitPrice,
              line_total: Math.round(qty * unitPrice),
              updated_at: nowIso,
            });
          });
        }

        if (bomRows.length > 0) {
          const { error } = await supabase.from('grace_boms').upsert(bomRows);
          assertOk('grace_boms', error);
        }
        await pruneStaleRows(
          supabase,
          'grace_boms',
          new Set(bomRows.map((r) => String(r.id)))
        );

        if (bomItemRows.length > 0) {
          const { error } = await supabase.from('grace_bom_items').upsert(bomItemRows);
          assertOk('grace_bom_items', error);
        }
        await pruneStaleRows(
          supabase,
          'grace_bom_items',
          new Set(bomItemRows.map((r) => String(r.id)))
        );
      }

      // 3. Payments & Receipts
      if (state.payments.length > 0) {
        const { error } = await supabase.from('grace_payments').upsert(
          state.payments.map((pay) => {
            const lead = leadMap.get(pay.leadId);
            const proj = projectByLeadMap.get(pay.leadId);
            const bd = calculatePaymentBreakdown(pay, state.paymentRules);
            return {
              id: pay.id,
              lead_id: pay.leadId || '',
              customer_name: pay.customerName,
              branch: pay.branch,
              project_value: Number(pay.projectValue) || 0,
              funding_type: pay.fundingType || 'Bank Loan',
              bank_coverage_pct: Number(pay.bankCoveragePct) || 90,
              bank_processing_status: pay.bankProcessingStatus || 'Not Submitted',
              last_updated: pay.lastUpdated || '',
              ...(hasFullCols
                ? {
                    phone: lead?.phoneNumber || proj?.phoneNumber || '',
                    lead_date: lead?.leadDate || '',
                    capacity_kw:
                      Number(proj?.systemCapacityKw ?? lead?.systemCapacityKw) || 0,
                    bank_share_inr: Math.round(bd.loanAmount),
                    customer_share_inr: Math.round(bd.customerContributionRequired),
                    customer_paid_inr: Math.round(bd.customerPaid),
                    customer_pending_inr: Math.round(bd.customerPending),
                    bank_released_inr: Math.round(bd.totalBankReleased),
                    bank_pending_inr: Math.round(bd.totalBankPending),
                    bank_name: pay.bankName || '',
                    bank_branch: pay.bankBranch || '',
                    bank_release_plan: pay.bankReleasePlan || '',
                    invoice_submitted_on: pay.invoiceSubmittedOn || '',
                    site_photos_submitted_on: pay.sitePhotosSubmittedOn || '',
                    receipts_count: (pay.receipts || []).length,
                  }
                : {}),
              ...(has005
                ? {
                    base_cost: Math.round(bd.baseCost),
                    gst_bank_amount: Math.round(bd.gstBankAmount),
                    gst_individual_amount: Math.round(bd.gstIndividualAmount),
                    gst_total_amount: Math.round(bd.gstTotalAmount),
                    insurance_amount: Math.round(bd.insuranceAmount),
                    insurance_borne_by: pay.insuranceBorneBy || 'Company',
                    tracking_configured: Boolean(pay.trackingConfigured),
                    document_notes: pay.documentNotes || '',
                    updated_at: nowIso,
                  }
                : {}),
              data: pay,
            };
          })
        );
        assertOk('grace_payments', error);
      }
      await pruneStaleRows(
        supabase,
        'grace_payments',
        new Set(state.payments.map((pay) => pay.id))
      );

      if (has005) {
        const receiptRows = state.payments.flatMap((pay) =>
          (pay.receipts || []).map((r) => ({
            id: r.id,
            payment_id: pay.id,
            lead_id: pay.leadId,
            branch: pay.branch,
            customer_name: pay.customerName,
            category: r.category,
            amount_received: Number(r.amountReceived) || 0,
            date_received: r.dateReceived || '',
            payment_reference: r.paymentReference || '',
            payment_notes: r.paymentNotes || '',
            recorded_by: r.recordedBy || '',
          }))
        );
        if (receiptRows.length > 0) {
          const { error } = await supabase
            .from('grace_payment_receipts')
            .upsert(receiptRows);
          assertOk('grace_payment_receipts', error);
        }
        await pruneStaleRows(
          supabase,
          'grace_payment_receipts',
          new Set(receiptRows.map((r) => r.id))
        );
      }
    }

    if (
      scope.inventory ||
      scope.employees ||
      scope.marketing ||
      !options?.action
    ) {
      await syncExtendedWorkspaceToSqlTables(supabase, state, {
        strict,
        inventory: scope.inventory || !options?.action,
        employees: scope.employees || !options?.action,
        marketing: scope.marketing || !options?.action,
      });
    }

    // 005 operational tables: settings, activity logs, backups, notifications
    if (has005) {
      if (scope.settings) {
        const { error } = await supabase.from('grace_workspace_settings').upsert([
          {
            key: 'payment_rules',
            value: state.paymentRules,
            updated_at: nowIso,
          },
          {
            key: 'role_permissions',
            value: state.rolePermissions,
            updated_at: nowIso,
          },
        ]);
        assertOk('grace_workspace_settings', error);
      }

      if (state.activityLogs.length > 0) {
        const recentLogs = state.activityLogs.slice(0, 100);
        const { error } = await supabase.from('grace_activity_logs').upsert(
          recentLogs.map((a) => ({
            id: a.id,
            employee_id: a.employeeId || '',
            employee_name: a.employeeName || '',
            action: a.action || '',
            module: a.module || '',
            record_id: a.recordId || '',
            record_label: a.recordLabel || '',
            branch: a.branch || '',
            timestamp: a.timestamp || nowIso,
          }))
        );
        assertOk('grace_activity_logs', error);
      }

      if (scope.backups && state.backups.length > 0) {
        const { error } = await supabase.from('grace_backups').upsert(
          state.backups.map((b) => ({
            id: b.id,
            created_at: b.createdAt || nowIso,
            created_by: b.createdBy || '',
            scope: b.scope || '',
            record_count: Number(b.recordCount) || 0,
            size_label: b.sizeLabel || '',
            mode: b.mode || 'Cloud Backup',
            notes: b.notes || '',
          }))
        );
        assertOk('grace_backups', error);
      }

      if (scope.notifications && state.notifications.length > 0) {
        const { error } = await supabase.from('grace_notifications').upsert(
          state.notifications.map((n) => ({
            id: n.id,
            title: n.title || '',
            message: n.message || '',
            severity: n.severity || 'info',
            branch: n.branch || 'All Branches',
            module: n.module || 'home',
            timestamp: n.timestamp || nowIso,
            read: Boolean(n.read),
          }))
        );
        assertOk('grace_notifications', error);
      }
    }

    if (hasFullCols) fullColumnsBackfilled = true;
    if (has005) normalized005Backfilled = true;
  } catch (err) {
    if (strict) throw err;
    console.error('[Supabase SQL sync] workspace mirror error:', err);
  }
}

async function syncExtendedWorkspaceToSqlTables(
  supabase: SupabaseClient,
  state: PersistedWorkspace,
  flags = { strict: false, inventory: true, employees: true, marketing: true }
): Promise<void> {
  if (!(await areExtendedSqlTablesPresent(supabase))) return;
  const assertOk = (label: string, error: { message: string } | null) => {
    if (error) {
      if (flags.strict) throw new Error(`PostgreSQL sync failed (${label}): ${error.message}`);
      console.error(`[Supabase SQL sync] ${label} error:`, error.message);
    }
  };
  try {
    const [hasFullCols, has005] = await Promise.all([
      areFullColumnsPresent(supabase),
      areNormalized005TablesPresent(supabase),
    ]);
    const nowIso = state.updatedAt || new Date().toISOString();

    if (flags.inventory) {
      if (state.inventoryItems.length > 0) {
        const { error } = await supabase.from('grace_inventory_items').upsert(
          state.inventoryItems.map((item) => {
            const homeQty =
              state.stockBalances.find(
                (b) => b.itemId === item.id && b.branch === 'POTHUNURU (HOME)'
              )?.onHand ?? 0;
            const officeQty =
              state.stockBalances.find(
                (b) => b.itemId === item.id && b.branch === 'ELURU (OFFICE)'
              )?.onHand ?? 0;
            return {
              id: item.id,
              sku: item.sku,
              category: item.category,
              brand: item.brand,
              model_spec: item.modelSpec,
              unit: item.unit,
              reorder_level: Number(item.reorderLevel) || 0,
              ...(hasFullCols
                ? {
                    pothunuru_home_qty: Number(homeQty) || 0,
                    eluru_office_qty: Number(officeQty) || 0,
                    total_on_hand: (Number(homeQty) || 0) + (Number(officeQty) || 0),
                  }
                : {}),
              data: item,
            };
          })
        );
        assertOk('grace_inventory_items', error);
      }
      await pruneStaleRows(
        supabase,
        'grace_inventory_items',
        new Set(state.inventoryItems.map((i) => i.id))
      );

      if (state.stockBalances.length > 0) {
        const { error } = await supabase.from('grace_inventory_balances').upsert(
          state.stockBalances.map((b) => ({
            id: b.id,
            item_id: b.itemId,
            branch: b.branch,
            on_hand: Number(b.onHand) || 0,
            reserved: Number(b.reserved) || 0,
            last_movement_at: b.lastMovementAt || '',
            last_updated_by: b.lastUpdatedBy || '',
            ...(has005 ? { updated_at: nowIso } : {}),
            data: b,
          }))
        );
        assertOk('grace_inventory_balances', error);
      }
      await pruneStaleRows(
        supabase,
        'grace_inventory_balances',
        new Set(state.stockBalances.map((b) => b.id))
      );

      if (state.stockMovements.length > 0) {
        const { error } = await supabase.from('grace_stock_movements').upsert(
          state.stockMovements.map((m) => ({
            id: m.id,
            item_id: m.itemId,
            item_label: m.itemLabel,
            branch: m.branch,
            movement_type: m.movementType,
            quantity: Number(m.quantity) || 0,
            balance_after: Number(m.balanceAfter) || 0,
            source: m.source,
            reference_label: m.referenceLabel || '',
            operator_name: m.operatorName || '',
            timestamp: m.timestamp || '',
            ...(has005
              ? {
                  notes: m.notes || '',
                  operator_id: m.operatorId || '',
                }
              : {}),
            data: m,
          }))
        );
        assertOk('grace_stock_movements', error);
      }
      await pruneStaleRows(
        supabase,
        'grace_stock_movements',
        new Set(state.stockMovements.map((m) => m.id))
      );

      if (state.stockCounts.length > 0) {
        const { error } = await supabase.from('grace_stock_counts').upsert(
          state.stockCounts.map((c) => ({
            id: c.id,
            date: c.date,
            branch: c.branch,
            item_id: c.itemId,
            item_label: c.itemLabel,
            system_qty: Number(c.systemQty) || 0,
            counted_qty: Number(c.countedQty) || 0,
            variance: Number(c.variance) || 0,
            counted_by: c.countedBy || '',
            ...(has005 ? { notes: c.notes || '' } : {}),
            data: c,
          }))
        );
        assertOk('grace_stock_counts', error);
      }
      await pruneStaleRows(
        supabase,
        'grace_stock_counts',
        new Set(state.stockCounts.map((c) => c.id))
      );
    }

    if (flags.employees) {
      if (state.employees.length > 0) {
        const { error } = await supabase.from('grace_employees').upsert(
          state.employees.map((e) => ({
            id: e.id,
            employee_code: e.employeeCode,
            name: e.name,
            email: e.email,
            phone: e.phone || '',
            designation: e.designation || '',
            role: e.role,
            assigned_branch: e.assignedBranch,
            status: e.status,
            ...(has005
              ? {
                  joining_date: e.joiningDate || '',
                  avatar_initials: e.avatarInitials || '',
                  responsibilities: e.responsibilities || [],
                  updated_at: nowIso,
                }
              : {}),
            data: e,
          }))
        );
        assertOk('grace_employees', error);
      }
      await pruneStaleRows(
        supabase,
        'grace_employees',
        new Set(state.employees.map((e) => e.id))
      );
    }

    if (flags.marketing) {
      if (state.marketingSpends.length > 0) {
        const { error } = await supabase.from('grace_marketing_spends').upsert(
          state.marketingSpends.map((s) => ({
            id: s.id,
            date: s.date,
            source: s.source,
            campaign_name: s.campaignName || '',
            amount: Number(s.amount) || 0,
            branch: s.branch,
            created_by: s.createdBy || '',
            ...(has005 ? { notes: s.notes || '', updated_at: nowIso } : {}),
            data: s,
          }))
        );
        assertOk('grace_marketing_spends', error);
      }
      await pruneStaleRows(
        supabase,
        'grace_marketing_spends',
        new Set(state.marketingSpends.map((s) => s.id))
      );
    }

    extendedSqlBackfilled = true;
  } catch (err) {
    if (flags.strict) throw err;
    console.error('[Supabase SQL sync] extended tables mirror error:', err);
  }
}

async function ensureBackfills(
  supabase: SupabaseClient,
  state: PersistedWorkspace
): Promise<void> {
  const has005 = await areNormalized005TablesPresent(supabase);
  if (has005 && !normalized005Backfilled) {
    const { data: bomRow } = await supabase
      .from('grace_boms')
      .select('id')
      .limit(1)
      .maybeSingle();
    if (!bomRow && state.projects.some((p) => Boolean(p.bom))) {
      await syncWorkspaceToSqlTables(supabase, state);
      await backfillSqlExtrasFromStorage(supabase, state);
      return;
    }
    normalized005Backfilled = true;
  }

  if (!fullColumnsBackfilled && (await areFullColumnsPresent(supabase))) {
    const { data: leadRow } = await supabase
      .from('grace_leads')
      .select('id, lead_source')
      .limit(1)
      .maybeSingle();
    if (!leadRow || !(leadRow as { lead_source?: string }).lead_source) {
      await syncWorkspaceToSqlTables(supabase, state);
      await backfillSqlExtrasFromStorage(supabase, state);
      return;
    }
    fullColumnsBackfilled = true;
  }

  if (!cloudFileBranchesBackfilled && (await areFullColumnsPresent(supabase))) {
    const { data: blankBranchFile } = await supabase
      .from('grace_cloud_files')
      .select('path')
      .eq('branch', '')
      .limit(1)
      .maybeSingle();
    if (blankBranchFile) {
      await backfillSqlExtrasFromStorage(supabase, state);
    }
    cloudFileBranchesBackfilled = true;
  }

  if (extendedSqlBackfilled) return;
  if (!(await areExtendedSqlTablesPresent(supabase))) return;
  const { data, error } = await supabase
    .from('grace_inventory_items')
    .select('id')
    .limit(1);
  if (!error && (!data || data.length === 0)) {
    await syncExtendedWorkspaceToSqlTables(supabase, state);
  } else if (!error) {
    extendedSqlBackfilled = true;
  }
}

function buildDraftSqlMetadata(
  docType: DraftDocType,
  id: string,
  draft: unknown,
  updatedBy?: string,
  workspace?: PersistedWorkspace | null,
  include005 = false
): Record<string, unknown> {
  const payment = workspace?.payments.find((p) => p.id === id);
  const project = payment
    ? workspace?.projects.find((p) => p.leadId === payment.leadId)
    : undefined;
  const d = (draft || {}) as Record<string, unknown>;

  const relCols = include005
    ? {
        lead_id: payment?.leadId || (d.leadId as string) || '',
        payment_id: payment?.id || id,
      }
    : {};

  if (docType === 'quotation') {
    const q = d as unknown as QuotationDraft;
    const kw = Number(
      (((Number(q.panelWatts) || 0) * (Number(q.panelCount) || 0)) / 1000).toFixed(2)
    );
    let total = Number(q.contractTotalInput) || 0;
    try {
      total = computeQuotation(q).grandTotal;
    } catch {
      // Fallback to contractTotalInput
    }
    return {
      customer_name: q.customerName || payment?.customerName || '',
      branch: q.branch || payment?.branch || '',
      document_number: q.quotationNo || '',
      system_capacity_kw: kw || Number(project?.systemCapacityKw) || 0,
      total_amount_inr: Math.round(total),
      updated_by: updatedBy || '',
      ...relCols,
    };
  }

  if (docType === 'invoice') {
    const inv = d as unknown as InvoiceDraft;
    let total = Number(inv.contractTotalInput) || 0;
    try {
      total = computeInvoice(inv).totalAmountAfterTax;
    } catch {
      // Fallback
    }
    return {
      customer_name: inv.customerName || payment?.customerName || '',
      branch: payment?.branch || '',
      document_number: inv.invoiceNo || '',
      system_capacity_kw: Number(project?.systemCapacityKw) || 0,
      total_amount_inr: Math.round(total),
      updated_by: updatedBy || '',
      ...relCols,
    };
  }

  const anx = d as unknown as AnnexureDraft;
  return {
    customer_name: anx.customerName || payment?.customerName || '',
    branch: payment?.branch || '',
    document_number: anx.pmSuryaAppRefNo || anx.discomRegNo || 'A1-A2-A3',
    system_capacity_kw: Number(anx.installedKw) || Number(project?.systemCapacityKw) || 0,
    total_amount_inr: Number(payment?.projectValue) || 0,
    updated_by: updatedBy || '',
    ...relCols,
  };
}

async function syncDraftToSqlTable(
  supabase: SupabaseClient,
  docType: DraftDocType,
  id: string,
  draft: unknown,
  updatedBy?: string,
  workspace?: PersistedWorkspace | null
): Promise<string> {
  let ws = workspace;
  interface PayMetaRow {
    id: string;
    lead_id: string;
    branch: string;
    customer_name: string;
    project_value: number;
    capacity_kw?: number;
  }
  let payMeta: PayMetaRow | null = null;

  if (!ws) {
    const { data: payRow } = await supabase
      .from('grace_payments')
      .select('id, lead_id, branch, customer_name, project_value, capacity_kw')
      .eq('id', id)
      .maybeSingle();
    payMeta = (payRow as PayMetaRow | null) || null;
  }

  let metadata: Record<string, unknown>;
  if (ws) {
    metadata = buildDraftSqlMetadata(docType, id, draft, updatedBy, ws, true);
  } else {
    const d = (draft || {}) as Record<string, unknown>;
    const minimalWs = payMeta
      ? ({
          payments: [
            {
              id: payMeta.id,
              leadId: payMeta.lead_id,
              branch: payMeta.branch,
              customerName: payMeta.customer_name,
              projectValue: payMeta.project_value,
            },
          ],
          projects: [
            {
              leadId: payMeta.lead_id,
              systemCapacityKw: payMeta.capacity_kw || 0,
            },
          ],
        } as unknown as PersistedWorkspace)
      : null;
    metadata = buildDraftSqlMetadata(
      docType,
      id,
      draft,
      updatedBy,
      minimalWs,
      true
    );
    if (!metadata.branch && typeof d.branch === 'string') {
      metadata.branch = d.branch;
    }
  }

  const { error } = await supabase.from('grace_document_drafts').upsert({
    key: `${docType}:${id}`,
    doc_type: docType,
    account_id: id,
    draft,
    ...metadata,
    updated_at: new Date().toISOString(),
  });
  if (error) {
    throw new Error(`Failed to persist document draft to PostgreSQL: ${error.message}`);
  }
  return String(metadata.branch || 'All Branches');
}

async function removeDraftFromSqlTable(
  supabase: SupabaseClient,
  docType: DraftDocType,
  id: string
): Promise<void> {
  if (!(await areSqlTablesPresent(supabase))) return;
  const { error } = await supabase
    .from('grace_document_drafts')
    .delete()
    .eq('key', `${docType}:${id}`);
  if (error) {
    throw new Error(`Failed to delete document draft from PostgreSQL: ${error.message}`);
  }
}

async function syncBomUpdatesToDrafts(
  supabase: SupabaseClient,
  state: PersistedWorkspace,
  leadId: string,
  actorName: string
): Promise<void> {
  if (!(await areSqlTablesPresent(supabase))) return;
  const project = state.projects.find((p) => p.leadId === leadId);
  const payment = state.payments.find((p) => p.leadId === leadId);
  if (!project || !payment || !project.bom) return;

  const { data: rows } = await supabase
    .from('grace_document_drafts')
    .select('key, doc_type, account_id, draft')
    .eq('account_id', payment.id);

  if (!rows || rows.length === 0) return;

  const panelItem = project.bom.items.find((i) => i.category === 'Panels');
  const inverterItem = project.bom.items.find((i) => i.category === 'Inverter');
  const totalPanelWatts = project.bom.items
    .filter((i) => i.category === 'Panels')
    .reduce(
      (sum, i) => sum + (Number(i.qty) || 0) * (Number(i.wattagePerUnit) || 0),
      0
    );

  for (const row of rows as Array<{
    key: string;
    doc_type: DraftDocType;
    account_id: string;
    draft: Record<string, unknown>;
  }>) {
    if (row.doc_type === 'quotation') {
      const nextDraft: Record<string, unknown> = {
        ...row.draft,
        customerType: project.bom.customerType,
        pricingMode: 'from_contract',
        contractTotalInput: project.projectValue,
        bankCoveragePct: project.bom.bankCoveragePct,
        insuranceBorneBy: project.bom.insuranceBorneBy,
        ...(panelItem
          ? {
              panelBrand: panelItem.brand || row.draft.panelBrand,
              panelModel: panelItem.itemName || row.draft.panelModel,
              panelWatts: panelItem.wattagePerUnit || row.draft.panelWatts,
              panelCount: panelItem.qty || row.draft.panelCount,
            }
          : {}),
        ...(inverterItem
          ? { inverterSpec: `${inverterItem.brand} ${inverterItem.spec}`.trim() }
          : {}),
      };
      await syncDraftToSqlTable(
        supabase,
        'quotation',
        payment.id,
        nextDraft,
        actorName,
        state
      );
      try {
        const cur =
          (await downloadJsonObject<Record<string, unknown>>(
            supabase,
            DRAFT_PATHS.quotation
          )) || {};
        await uploadJsonObject(supabase, DRAFT_PATHS.quotation, {
          ...cur,
          [payment.id]: nextDraft,
        });
      } catch {
        // Storage mirror optional
      }
    } else if (row.doc_type === 'annexure') {
      const nextDraft: Record<string, unknown> = {
        ...row.draft,
        installedKw:
          totalPanelWatts > 0
            ? Number((totalPanelWatts / 1000).toFixed(2)).toString()
            : String(project.systemCapacityKw),
        ...(panelItem
          ? {
              moduleWattageWp: String(panelItem.wattagePerUnit || row.draft.moduleWattageWp || ''),
              moduleCount: String(panelItem.qty || row.draft.moduleCount || ''),
              moduleMake: panelItem.brand || row.draft.moduleMake,
            }
          : {}),
      };
      await syncDraftToSqlTable(
        supabase,
        'annexure',
        payment.id,
        nextDraft,
        actorName,
        state
      );
    }
  }
}

function inferBranchAndCustomerFromPath(
  filename: string,
  workspace?: PersistedWorkspace | null
): { branch: string; leadId: string; paymentId: string } {
  const norm = filename.toUpperCase().replace(/[^A-Z0-9]+/g, ' ').trim();
  if (workspace) {
    for (const pay of workspace.payments) {
      const custNorm = pay.customerName
        .toUpperCase()
        .replace(/[^A-Z0-9]+/g, ' ')
        .trim();
      if (custNorm && custNorm.length >= 4 && norm.includes(custNorm)) {
        return {
          branch: pay.branch,
          leadId: pay.leadId,
          paymentId: pay.id,
        };
      }
    }
  }
  if (norm.includes('ALL BRANCHES')) {
    return { branch: 'All Branches', leadId: '', paymentId: '' };
  }
  if (norm.includes('CHINTALAPUDI')) {
    return { branch: 'Chintalapudi', leadId: '', paymentId: '' };
  }
  if (norm.includes('JANGAREDDYGUDEM')) {
    return { branch: 'Jangareddygudem', leadId: '', paymentId: '' };
  }
  if (norm.includes('ELURU')) {
    return { branch: 'Eluru', leadId: '', paymentId: '' };
  }
  if (norm.includes('B2B')) {
    return { branch: 'B2B', leadId: '', paymentId: '' };
  }
  return { branch: '', leadId: '', paymentId: '' };
}

async function syncFileToSqlTable(
  supabase: SupabaseClient,
  params: {
    path: string;
    folder: string;
    filename: string;
    contentType: string;
    sizeBytes: number;
    uploadedAt?: string;
    branch?: string;
    leadId?: string;
    paymentId?: string;
    uploadedBy?: string;
  }
): Promise<void> {
  if (!(await areSqlTablesPresent(supabase))) return;
  const [hasFullCols, has005] = await Promise.all([
    areFullColumnsPresent(supabase),
    areNormalized005TablesPresent(supabase),
  ]);
  const ws = !params.branch ? await readSqlWorkspace(supabase) : null;
  const inferred = !params.branch
    ? inferBranchAndCustomerFromPath(params.filename, ws)
    : { branch: params.branch, leadId: params.leadId || '', paymentId: params.paymentId || '' };

  const { error } = await supabase.from('grace_cloud_files').upsert({
    path: params.path,
    folder: params.folder,
    filename: params.filename,
    content_type: params.contentType,
    size_bytes: params.sizeBytes,
    ...(hasFullCols
      ? {
          doc_type: params.folder,
          branch: params.branch || inferred.branch || '',
          view_path: `/api/cloud/files?view=${encodeURIComponent(params.path)}`,
        }
      : {}),
    ...(has005
      ? {
          lead_id: params.leadId || inferred.leadId || '',
          payment_id: params.paymentId || inferred.paymentId || '',
          uploaded_by: params.uploadedBy || '',
        }
      : {}),
    uploaded_at: params.uploadedAt || new Date().toISOString(),
  });
  if (error) {
    console.error('[Supabase SQL sync] file mirror error:', error.message);
  }
}

async function listStorageFilesFallback(
  supabase: SupabaseClient
): Promise<CloudStoredFileItem[]> {
  const { data: folders, error } = await supabase.storage
    .from(CLOUD_BUCKET)
    .list('documents', { limit: 200 });
  if (error || !folders) return [];

  const results: CloudStoredFileItem[] = [];
  for (const entry of folders) {
    if (entry.id) {
      results.push({
        path: `documents/${entry.name}`,
        name: entry.name,
        size: Number((entry.metadata as { size?: number } | null)?.size || 0),
        updatedAt: entry.updated_at || entry.created_at || '',
        contentType:
          (entry.metadata as { mimetype?: string } | null)?.mimetype ||
          'application/octet-stream',
      });
    } else {
      const { data: children } = await supabase.storage
        .from(CLOUD_BUCKET)
        .list(`documents/${entry.name}`, {
          limit: 500,
          sortBy: { column: 'updated_at', order: 'desc' },
        });
      for (const child of children || []) {
        if (!child.id) continue;
        results.push({
          path: `documents/${entry.name}/${child.name}`,
          name: `${entry.name}/${child.name}`,
          size: Number((child.metadata as { size?: number } | null)?.size || 0),
          updatedAt: child.updated_at || child.created_at || '',
          contentType:
            (child.metadata as { mimetype?: string } | null)?.mimetype ||
            'application/octet-stream',
        });
      }
    }
  }
  return results.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

async function backfillSqlExtrasFromStorage(
  supabase: SupabaseClient,
  workspace?: PersistedWorkspace | null
): Promise<void> {
  if (!(await areSqlTablesPresent(supabase))) return;
  try {
    const [hasFullCols, has005] = await Promise.all([
      areFullColumnsPresent(supabase),
      areNormalized005TablesPresent(supabase),
    ]);
    const ws =
      workspace ||
      (await readSqlWorkspace(supabase)) ||
      (await downloadJsonObject<PersistedWorkspace>(
        supabase,
        WORKSPACE_OBJECT_PATH
      ));
    const types: DraftDocType[] = ['quotation', 'invoice', 'annexure'];
    for (const docType of types) {
      const map = await downloadJsonObject<Record<string, unknown>>(
        supabase,
        DRAFT_PATHS[docType]
      );
      if (map) {
        const rows = Object.entries(map).map(([accountId, draft]) => ({
          key: `${docType}:${accountId}`,
          doc_type: docType,
          account_id: accountId,
          draft,
          ...(hasFullCols
            ? buildDraftSqlMetadata(docType, accountId, draft, undefined, ws, has005)
            : {}),
          updated_at: new Date().toISOString(),
        }));
        if (rows.length > 0) {
          await supabase.from('grace_document_drafts').upsert(rows);
        }
      }
    }
    const files = await listStorageFilesFallback(supabase);
    if (files.length > 0) {
      await supabase.from('grace_cloud_files').upsert(
        files.map((f) => {
          const parts = f.path.split('/');
          const folder = parts.length > 2 ? parts[1] : 'general';
          const inferred = inferBranchAndCustomerFromPath(f.name, ws);
          return {
            path: f.path,
            folder,
            filename: f.name.split('/').pop() || f.name,
            content_type: f.contentType,
            size_bytes: f.size,
            ...(hasFullCols
              ? {
                  doc_type: folder,
                  branch: inferred.branch || '',
                  view_path: `/api/cloud/files?view=${encodeURIComponent(f.path)}`,
                }
              : {}),
            ...(has005
              ? {
                  lead_id: inferred.leadId || '',
                  payment_id: inferred.paymentId || '',
                }
              : {}),
            uploaded_at: f.updatedAt || new Date().toISOString(),
          };
        })
      );
    }
  } catch (err) {
    console.error('[Supabase SQL sync] backfill extras error:', err);
  }
}

function mapLeadToSqlRow(l: Lead, nowIso: string) {
  return {
    id: l.id,
    customer_name: l.customerName,
    phone_number: l.phoneNumber || '',
    branch: l.branch,
    system_capacity_kw: Number(l.systemCapacityKw) || 0,
    quote_order_value: Number(l.quoteOrderValue) || 0,
    sales_stage: l.salesStage,
    loan_status: l.loanStatus,
    lead_date: l.leadDate || '',
    updated_at: nowIso,
    email: l.email || '',
    address: l.address || '',
    service_number: l.serviceNumber || '',
    panel_brand: l.panelBrand || '',
    lead_source: l.leadSource || '',
    referred_by: l.referredBy || '',
    lead_owner: l.salesOwnerName || '',
    next_follow_up: l.nextFollowUpDate || '',
    notes: l.notes || '',
    customer_id: l.customerId || '',
    customer_gstin: l.customerGstin || '',
    invoice_number: l.invoiceNumber || '',
    referrer_phone: l.referrerPhone || '',
    sales_owner_id: l.salesOwnerId || '',
    current_name_on_electricity_meter: l.currentNameOnElectricityMeter || '',
    meter_name_change_status: l.meterNameChangeStatus || 'Not reviewed',
    installation_status: l.installationStatus || 'Not scheduled',
    civil_work_status: l.civilWorkStatus || 'Not required',
    net_meter_status: l.netMeterStatus || 'Not scheduled',
    subsidy_status: l.subsidyStatus || 'Pending',
    created_at: l.createdAt || nowIso,
    data: l,
  };
}

function mapProjectToSqlRow(p: Project, lead: Lead | undefined, nowIso: string) {
  return {
    id: p.id,
    lead_id: p.leadId || '',
    customer_name: p.customerName,
    branch: p.branch,
    system_capacity_kw: Number(p.systemCapacityKw) || 0,
    project_value: Number(p.projectValue) || 0,
    overall_progress: Number(p.overallProgress) || 0,
    last_updated: p.lastUpdated || '',
    phone: p.phoneNumber || lead?.phoneNumber || '',
    start_date: p.startDate || '',
    manager: p.assignedEmployeeName || '',
    meter_name_change: p.meterNameChange?.status || '',
    civil_work: p.civilWork?.status || '',
    installation: p.installation?.status || '',
    net_meter: p.netMeter?.status || '',
    subsidy: p.subsidy?.status || '',
    assigned_employee_id: p.assignedEmployeeId || '',
    expected_completion_date: p.expectedCompletionDate || '',
    internal_notes: p.internalNotes || '',
    pending_tasks: p.pendingTasks || [],
    updated_at: nowIso,
    data: p,
  };
}

function mapPaymentToSqlRow(
  pay: Payment,
  lead: Lead | undefined,
  proj: Project | undefined,
  state: PersistedWorkspace,
  nowIso: string
) {
  const bd = calculatePaymentBreakdown(pay, state.paymentRules);
  return {
    id: pay.id,
    lead_id: pay.leadId || '',
    customer_name: pay.customerName,
    branch: pay.branch,
    project_value: Number(pay.projectValue) || 0,
    funding_type: pay.fundingType || 'Bank Loan',
    bank_coverage_pct: Number(pay.bankCoveragePct) || 90,
    bank_processing_status: pay.bankProcessingStatus || 'Not Submitted',
    last_updated: pay.lastUpdated || '',
    phone: lead?.phoneNumber || proj?.phoneNumber || '',
    lead_date: lead?.leadDate || '',
    capacity_kw: Number(proj?.systemCapacityKw ?? lead?.systemCapacityKw) || 0,
    bank_share_inr: Math.round(bd.loanAmount),
    customer_share_inr: Math.round(bd.customerContributionRequired),
    customer_paid_inr: Math.round(bd.customerPaid),
    customer_pending_inr: Math.round(bd.customerPending),
    bank_released_inr: Math.round(bd.totalBankReleased),
    bank_pending_inr: Math.round(bd.totalBankPending),
    bank_name: pay.bankName || '',
    bank_branch: pay.bankBranch || '',
    bank_release_plan: pay.bankReleasePlan || '',
    invoice_submitted_on: pay.invoiceSubmittedOn || '',
    site_photos_submitted_on: pay.sitePhotosSubmittedOn || '',
    receipts_count: (pay.receipts || []).length,
    base_cost: Math.round(bd.baseCost),
    gst_bank_amount: Math.round(bd.gstBankAmount),
    gst_individual_amount: Math.round(bd.gstIndividualAmount),
    gst_total_amount: Math.round(bd.gstTotalAmount),
    insurance_amount: Math.round(bd.insuranceAmount),
    insurance_borne_by: pay.insuranceBorneBy || 'Company',
    tracking_configured: Boolean(pay.trackingConfigured),
    document_notes: pay.documentNotes || '',
    updated_at: nowIso,
    data: pay,
  };
}

async function syncLeadRelatedRows(
  supabase: SupabaseClient,
  state: PersistedWorkspace,
  leadId: string,
  nowIso: string
): Promise<void> {
  const lead = state.leads.find((l) => l.id === leadId);
  const project = state.projects.find((p) => p.leadId === leadId);
  const payment = state.payments.find((p) => p.leadId === leadId);

  const ops: PromiseLike<unknown>[] = [];
  if (lead) {
    ops.push(supabase.from('grace_leads').upsert(mapLeadToSqlRow(lead, nowIso)));
    const followUps = (lead.followUpHistory || []).map((f) => ({
      id: f.id,
      lead_id: lead.id,
      branch: lead.branch,
      follow_up_date: f.date || '',
      by_employee_id: f.byEmployeeId || '',
      by_employee_name: f.byEmployeeName || '',
      channel: f.channel || 'Phone',
      summary: f.summary || '',
      next_follow_up_date: f.nextFollowUpDate || '',
    }));
    if (followUps.length > 0) {
      ops.push(supabase.from('grace_lead_followups').upsert(followUps));
    }
  }
  if (project) {
    ops.push(
      supabase
        .from('grace_projects')
        .upsert(mapProjectToSqlRow(project, lead, nowIso))
    );
    if (project.bom) {
      const bomId = `BOM-${project.id}`;
      const items = project.bom.items || [];
      const baseCost = items.reduce(
        (sum, it) => sum + (Number(it.qty) || 0) * (Number(it.unitPrice) || 0),
        0
      );
      const totalWatts = items
        .filter((it) => it.category === 'Panels')
        .reduce(
          (sum, it) =>
            sum + (Number(it.qty) || 0) * (Number(it.wattagePerUnit) || 0),
          0
        );
      const gst = calculateBlendedGst({
        baseCost,
        bankCoveragePct: project.bom.bankCoveragePct ?? 90,
        insuranceBorneBy: project.bom.insuranceBorneBy || 'Company',
      });
      ops.push(
        supabase.from('grace_boms').upsert({
          id: bomId,
          project_id: project.id,
          lead_id: project.leadId,
          customer_name: project.customerName,
          branch: project.branch,
          customer_type: project.bom.customerType || 'Residential',
          lock_total_budget: Boolean(project.bom.lockTotalBudget),
          locked_total_budget_inr: Number(project.bom.lockedTotalBudgetInr) || 0,
          bank_coverage_pct: Number(project.bom.bankCoveragePct) || 90,
          insurance_borne_by: project.bom.insuranceBorneBy || 'Company',
          tariff_inr_per_unit: Number(project.bom.tariffInrPerUnit) || 10,
          total_watts: totalWatts,
          base_cost_inr: Math.round(baseCost),
          total_gst_inr: Math.round(gst.totalGst),
          insurance_inr: Math.round(gst.insuranceAddedToCustomer),
          grand_total_inr: Math.round(gst.totalOnRoadCost),
          items_count: items.length,
          updated_at: nowIso,
        })
      );
      const itemRows = items.map((item, idx) => {
        const qty = Number(item.qty) || 0;
        const unitPrice = Number(item.unitPrice) || 0;
        return {
          id: `${project.id}:${item.id}`,
          bom_id: bomId,
          project_id: project.id,
          lead_id: project.leadId,
          branch: project.branch,
          line_order: idx + 1,
          item_key: item.id,
          category: item.category,
          item_name: item.itemName,
          brand: item.brand || '',
          spec: item.spec || '',
          dimension: item.dimension || '',
          qty,
          wattage_per_unit: Number(item.wattagePerUnit) || 0,
          unit_price: unitPrice,
          line_total: Math.round(qty * unitPrice),
          updated_at: nowIso,
        };
      });
      ops.push(
        (async () => {
          await supabase.from('grace_bom_items').delete().eq('project_id', project.id);
          if (itemRows.length > 0) {
            await supabase.from('grace_bom_items').upsert(itemRows);
          }
        })()
      );
    }
  }
  if (payment) {
    ops.push(
      supabase
        .from('grace_payments')
        .upsert(mapPaymentToSqlRow(payment, lead, project, state, nowIso))
    );
    const receiptRows = (payment.receipts || []).map((r) => ({
      id: r.id,
      payment_id: payment.id,
      lead_id: payment.leadId,
      branch: payment.branch,
      customer_name: payment.customerName,
      category: r.category,
      amount_received: Number(r.amountReceived) || 0,
      date_received: r.dateReceived || '',
      payment_reference: r.paymentReference || '',
      payment_notes: r.paymentNotes || '',
      recorded_by: r.recordedBy || '',
    }));
    ops.push(
      (async () => {
        await supabase
          .from('grace_payment_receipts')
          .delete()
          .eq('payment_id', payment.id);
        if (receiptRows.length > 0) {
          await supabase.from('grace_payment_receipts').upsert(receiptRows);
        }
      })()
    );
  }
  await Promise.all(ops);
}

async function syncActionIncrementalToSql(
  supabase: SupabaseClient,
  state: PersistedWorkspace,
  action: WorkspaceAction
): Promise<void> {
  const nowIso = state.updatedAt || new Date().toISOString();

  switch (action.type) {
    case 'addLead':
    case 'updateLead':
    case 'createProjectFromLead':
      await syncLeadRelatedRows(supabase, state, action.lead.id, nowIso);
      return;

    case 'addFollowUp':
    case 'updateFollowUp':
    case 'updateLeadNotes':
      await syncLeadRelatedRows(supabase, state, action.leadId, nowIso);
      return;

    case 'deleteFollowUp': {
      await Promise.all([
        supabase.from('grace_lead_followups').delete().eq('id', action.followUpId),
        syncLeadRelatedRows(supabase, state, action.leadId, nowIso),
      ]);
      return;
    }

    case 'deleteLead': {
      await Promise.all([
        supabase.from('grace_bom_items').delete().eq('lead_id', action.leadId),
        supabase.from('grace_boms').delete().eq('lead_id', action.leadId),
        supabase.from('grace_payment_receipts').delete().eq('lead_id', action.leadId),
        supabase.from('grace_lead_followups').delete().eq('lead_id', action.leadId),
        supabase.from('grace_payments').delete().eq('lead_id', action.leadId),
        supabase.from('grace_projects').delete().eq('lead_id', action.leadId),
      ]);
      await supabase.from('grace_leads').delete().eq('id', action.leadId);
      return;
    }

    case 'updateProject':
      await syncLeadRelatedRows(supabase, state, action.project.leadId, nowIso);
      return;

    case 'updatePayment':
      await syncLeadRelatedRows(supabase, state, action.payment.leadId, nowIso);
      return;

    case 'addPaymentReceipt':
    case 'deletePaymentReceipt': {
      const pay = state.payments.find((p) => p.id === action.paymentId);
      if (pay) {
        await syncLeadRelatedRows(supabase, state, pay.leadId, nowIso);
      }
      return;
    }

    case 'addInventoryItem':
    case 'recordStockMovement':
    case 'transferBranchStock':
    case 'recordStockCount': {
      const itemId =
        action.type === 'addInventoryItem' ? action.item.id : action.params.itemId;
      const item = state.inventoryItems.find((i) => i.id === itemId);
      const itemBalances = state.stockBalances.filter((b) => b.itemId === itemId);
      const homeQty =
        itemBalances.find((b) => b.branch === 'POTHUNURU (HOME)')?.onHand ?? 0;
      const officeQty =
        itemBalances.find((b) => b.branch === 'ELURU (OFFICE)')?.onHand ?? 0;

      const ops: PromiseLike<unknown>[] = [];
      if (item) {
        ops.push(
          supabase.from('grace_inventory_items').upsert({
            id: item.id,
            sku: item.sku,
            category: item.category,
            brand: item.brand,
            model_spec: item.modelSpec,
            unit: item.unit,
            reorder_level: Number(item.reorderLevel) || 0,
            pothunuru_home_qty: Number(homeQty) || 0,
            eluru_office_qty: Number(officeQty) || 0,
            total_on_hand: (Number(homeQty) || 0) + (Number(officeQty) || 0),
            data: item,
          })
        );
      }
      if (itemBalances.length > 0) {
        ops.push(
          supabase.from('grace_inventory_balances').upsert(
            itemBalances.map((b) => ({
              id: b.id,
              item_id: b.itemId,
              branch: b.branch,
              on_hand: Number(b.onHand) || 0,
              reserved: Number(b.reserved) || 0,
              last_movement_at: b.lastMovementAt || '',
              last_updated_by: b.lastUpdatedBy || '',
              updated_at: nowIso,
              data: b,
            }))
          )
        );
      }
      if (action.type === 'recordStockMovement' || action.type === 'transferBranchStock') {
        const recentMovements = state.stockMovements.slice(0, 2);
        if (recentMovements.length > 0) {
          ops.push(
            supabase.from('grace_stock_movements').upsert(
              recentMovements.map((m) => ({
                id: m.id,
                item_id: m.itemId,
                item_label: m.itemLabel,
                branch: m.branch,
                movement_type: m.movementType,
                quantity: Number(m.quantity) || 0,
                balance_after: Number(m.balanceAfter) || 0,
                source: m.source,
                reference_label: m.referenceLabel || '',
                operator_name: m.operatorName || '',
                timestamp: m.timestamp || '',
                notes: m.notes || '',
                operator_id: m.operatorId || '',
                data: m,
              }))
            )
          );
        }
      }
      if (action.type === 'recordStockCount' && state.stockCounts[0]) {
        const c = state.stockCounts[0];
        ops.push(
          supabase.from('grace_stock_counts').upsert({
            id: c.id,
            date: c.date,
            branch: c.branch,
            item_id: c.itemId,
            item_label: c.itemLabel,
            system_qty: Number(c.systemQty) || 0,
            counted_qty: Number(c.countedQty) || 0,
            variance: Number(c.variance) || 0,
            counted_by: c.countedBy || '',
            notes: c.notes || '',
            data: c,
          })
        );
      }
      await Promise.all(ops);
      return;
    }

    case 'addEmployee':
    case 'updateEmployee': {
      const e = action.employee;
      await supabase.from('grace_employees').upsert({
        id: e.id,
        employee_code: e.employeeCode,
        name: e.name,
        email: e.email,
        phone: e.phone || '',
        designation: e.designation || '',
        role: e.role,
        assigned_branch: e.assignedBranch,
        status: e.status,
        joining_date: e.joiningDate || '',
        avatar_initials: e.avatarInitials || '',
        responsibilities: e.responsibilities || [],
        updated_at: nowIso,
        data: e,
      });
      return;
    }

    case 'addMarketingSpend': {
      const s = action.spend;
      await supabase.from('grace_marketing_spends').upsert({
        id: s.id,
        date: s.date,
        source: s.source,
        campaign_name: s.campaignName || '',
        amount: Number(s.amount) || 0,
        branch: s.branch,
        created_by: s.createdBy || '',
        notes: s.notes || '',
        updated_at: nowIso,
        data: s,
      });
      return;
    }

    case 'updatePaymentRules':
    case 'updateRolePermissions':
      await supabase.from('grace_workspace_settings').upsert([
        { key: 'payment_rules', value: state.paymentRules, updated_at: nowIso },
        { key: 'role_permissions', value: state.rolePermissions, updated_at: nowIso },
      ]);
      return;

    case 'createBackupSnapshot':
      if (state.backups[0]) {
        const b = state.backups[0];
        await supabase.from('grace_backups').upsert({
          id: b.id,
          created_at: b.createdAt || nowIso,
          created_by: b.createdBy || '',
          scope: b.scope || '',
          record_count: Number(b.recordCount) || 0,
          size_label: b.sizeLabel || '',
          mode: b.mode || 'Cloud Backup',
          notes: b.notes || '',
        });
      }
      return;

    case 'markNotificationRead':
    case 'markAllNotificationsRead':
      if (state.notifications.length > 0) {
        await supabase.from('grace_notifications').upsert(
          state.notifications.map((n) => ({
            id: n.id,
            title: n.title || '',
            message: n.message || '',
            severity: n.severity || 'info',
            branch: n.branch || 'All Branches',
            module: n.module || 'home',
            timestamp: n.timestamp || nowIso,
            read: Boolean(n.read),
          }))
        );
      }
      return;

    case 'importLeadsBatch':
    case 'mergeLocalLeads':
    case 'restoreBackupData':
    default:
      await syncWorkspaceToSqlTables(supabase, state, {
        action,
        skipStateTable: true,
        strict: true,
      });
  }
}

export async function readCloudWorkspace(): Promise<PersistedWorkspace> {
  const supabase = getSupabaseAdminClient();

  // Fast 1-query PostgreSQL read
  const sqlState = await readSqlWorkspace(supabase);
  if (sqlState && Array.isArray(sqlState.leads)) {
    return sqlState;
  }

  // Fallback / initial migration from Storage if SQL table has no row yet
  const storageState = await downloadJsonObject<PersistedWorkspace>(
    supabase,
    WORKSPACE_OBJECT_PATH
  );
  if (storageState && Array.isArray(storageState.leads)) {
    scheduleBackground(async () => {
      await syncWorkspaceToSqlTables(supabase, storageState);
      await backfillSqlExtrasFromStorage(supabase, storageState);
    });
    return storageState;
  }

  return withWriteLock(async () => {
    const recheckSql = await readSqlWorkspace(supabase);
    if (recheckSql && Array.isArray(recheckSql.leads)) {
      return recheckSql;
    }
    const seedState = getInitialWorkspace();
    await syncWorkspaceToSqlTables(supabase, seedState, { strict: true });
    scheduleBackground(async () => {
      await uploadJsonObject(supabase, WORKSPACE_OBJECT_PATH, seedState);
    });
    return seedState;
  });
}

export async function mutateCloudWorkspace(
  action: WorkspaceAction,
  actor: WorkspaceActor
): Promise<ReducerResult> {
  return withWriteLock(async () => {
    const supabase = getSupabaseAdminClient();
    const MAX_ATTEMPTS = 3;
    let finalResult: ReducerResult | null = null;

    for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
      let current = await readSqlWorkspace(supabase);
      if (!current || !Array.isArray(current.leads)) {
        const storageFallback = await downloadJsonObject<PersistedWorkspace>(
          supabase,
          WORKSPACE_OBJECT_PATH
        );
        current =
          storageFallback && Array.isArray(storageFallback.leads)
            ? storageFallback
            : getInitialWorkspace();
        await supabase.from('grace_workspace_state').upsert({
          id: 'main',
          revision: current.revision ?? 1,
          updated_at: current.updatedAt || new Date().toISOString(),
          payload: current,
        });
      }

      const expectedRevision = current.revision ?? 1;
      const result = applyWorkspaceAction(current, action, actor);
      if (!result.ok) {
        return result;
      }

      // Optimistic concurrency lock on PostgreSQL grace_workspace_state
      const { data: updatedRows, error: lockErr } = await supabase
        .from('grace_workspace_state')
        .update({
          revision: result.state.revision ?? expectedRevision + 1,
          updated_at: result.state.updatedAt || new Date().toISOString(),
          payload: result.state,
        })
        .eq('id', 'main')
        .eq('revision', expectedRevision)
        .select('revision');

      if (lockErr) {
        throw new Error(`PostgreSQL update failed: ${lockErr.message}`);
      }
      if (!updatedRows || updatedRows.length === 0) {
        continue;
      }

      finalResult = result;
      break;
    }

    if (!finalResult) {
      throw new Error(
        'Concurrent workspace modification conflict — please retry.'
      );
    }

    // Run Realtime sync pulse, normalized SQL mirror, draft sync, activity log & Storage snapshot via Next.js after()
    const snapshotState = finalResult.state;
    const latestActivity = snapshotState.activityLogs[0];
    scheduleBackground(async () => {
      const tasks: Promise<unknown>[] = [
        emitSyncPulse(supabase, {
          revision: snapshotState.revision,
          entityType: 'workspace',
          entityId: action.type,
          branch: actor.assignedBranch,
          updatedBy: actor.name,
        }),
        syncActionIncrementalToSql(supabase, snapshotState, action),
        uploadJsonObject(supabase, WORKSPACE_OBJECT_PATH, snapshotState),
      ];
      if (action.type === 'updateProject') {
        tasks.push(
          syncBomUpdatesToDrafts(
            supabase,
            snapshotState,
            action.project.leadId,
            actor.name
          )
        );
      }
      if (latestActivity) {
        tasks.push(
          Promise.resolve(
            supabase.from('grace_activity_logs').upsert({
              id: latestActivity.id,
              employee_id: latestActivity.employeeId || '',
              employee_name: latestActivity.employeeName || '',
              action: latestActivity.action || '',
              module: latestActivity.module || '',
              record_id: latestActivity.recordId || '',
              record_label: latestActivity.recordLabel || '',
              branch: latestActivity.branch || '',
              timestamp: latestActivity.timestamp || new Date().toISOString(),
            })
          )
        );
      }
      await Promise.all(tasks);
    });

    return finalResult;
  });
}

export async function readCloudDrafts(
  scopedBranch?: string
): Promise<CloudDraftsBundle> {
  const supabase = getSupabaseAdminClient();
  let query = supabase
    .from('grace_document_drafts')
    .select('doc_type, account_id, branch, draft');
  if (scopedBranch && scopedBranch !== 'All Branches') {
    query = query.eq('branch', scopedBranch);
  }
  const { data, error } = await query;
  if (!error && Array.isArray(data)) {
    const bundle: CloudDraftsBundle = {
      quotations: {},
      invoices: {},
      annexures: {},
    };
    for (const row of data as Array<{
      doc_type: DraftDocType;
      account_id: string;
      draft: unknown;
    }>) {
      if (row.doc_type === 'quotation') {
        bundle.quotations[row.account_id] = row.draft;
      } else if (row.doc_type === 'invoice') {
        bundle.invoices[row.account_id] = row.draft;
      } else if (row.doc_type === 'annexure') {
        bundle.annexures[row.account_id] = row.draft;
      }
    }
    return bundle;
  }

  const [quotations, invoices, annexures] = await Promise.all([
    downloadJsonObject<Record<string, unknown>>(supabase, DRAFT_PATHS.quotation),
    downloadJsonObject<Record<string, unknown>>(supabase, DRAFT_PATHS.invoice),
    downloadJsonObject<Record<string, unknown>>(supabase, DRAFT_PATHS.annexure),
  ]);
  return {
    quotations: quotations || {},
    invoices: invoices || {},
    annexures: annexures || {},
  };
}

export async function verifyDraftBranchAccess(
  paymentId: string,
  actorBranch: string,
  isAdmin: boolean
): Promise<{ allowed: boolean; branch?: string }> {
  if (isAdmin || actorBranch === 'All Branches') return { allowed: true };
  const supabase = await ensureCloudBucket();
  if (await areSqlTablesPresent(supabase)) {
    const { data } = await supabase
      .from('grace_payments')
      .select('branch')
      .eq('id', paymentId)
      .maybeSingle();
    if (data && (data as { branch?: string }).branch) {
      const rowBranch = (data as { branch: string }).branch;
      return { allowed: rowBranch === actorBranch, branch: rowBranch };
    }
  }
  const ws = await readCloudWorkspace();
  const pay = ws.payments.find((p) => p.id === paymentId);
  if (!pay) return { allowed: true };
  return { allowed: pay.branch === actorBranch, branch: pay.branch };
}

export async function saveCloudDraft(
  type: DraftDocType,
  id: string,
  draft: unknown,
  updatedBy?: string
): Promise<Record<string, unknown>> {
  return withWriteLock(async () => {
    const supabase = getSupabaseAdminClient();
    const branch = await syncDraftToSqlTable(supabase, type, id, draft, updatedBy);

    await emitSyncPulse(supabase, {
      entityType: 'draft',
      entityId: `${type}:${id}`,
      branch: branch || 'All Branches',
      updatedBy,
    });

    scheduleBackground(async () => {
      const path = DRAFT_PATHS[type];
      const current =
        (await downloadJsonObject<Record<string, unknown>>(supabase, path)) || {};
      await uploadJsonObject(supabase, path, { ...current, [id]: draft });
    });

    return { [id]: draft };
  });
}

export async function deleteCloudDraft(
  type: DraftDocType,
  id: string,
  updatedBy?: string
): Promise<Record<string, unknown>> {
  return withWriteLock(async () => {
    const supabase = getSupabaseAdminClient();
    await Promise.all([
      removeDraftFromSqlTable(supabase, type, id),
      emitSyncPulse(supabase, {
        entityType: 'draft',
        entityId: `${type}:${id}`,
        branch: 'All Branches',
        updatedBy,
      }),
    ]);

    scheduleBackground(async () => {
      const path = DRAFT_PATHS[type];
      const current =
        (await downloadJsonObject<Record<string, unknown>>(supabase, path)) || {};
      const next = { ...current };
      delete next[id];
      await uploadJsonObject(supabase, path, next);
    });

    return {};
  });
}

export async function uploadCloudDocumentFile(params: {
  folder: string;
  filename: string;
  contentType: string;
  bytes: Uint8Array;
  branch?: string;
  leadId?: string;
  paymentId?: string;
  uploadedBy?: string;
}): Promise<string> {
  const supabase = getSupabaseAdminClient();
  const safeFolder =
    params.folder
      .replace(/[^a-zA-Z0-9_-]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'general';
  const safeName = params.filename
    .replace(/[^a-zA-Z0-9._-]+/g, '_')
    .slice(0, 120);
  const objectPath = `documents/${safeFolder}/${safeName}`;

  let { error } = await supabase.storage
    .from(CLOUD_BUCKET)
    .upload(objectPath, params.bytes, {
      contentType: params.contentType || 'application/octet-stream',
      upsert: true,
    });
  if (error && error.message.toLowerCase().includes('not found')) {
    await ensureCloudBucketExistsNow(supabase);
    ({ error } = await supabase.storage
      .from(CLOUD_BUCKET)
      .upload(objectPath, params.bytes, {
        contentType: params.contentType || 'application/octet-stream',
        upsert: true,
      }));
  }
  if (error) {
    throw new Error(`Cloud file upload failed: ${error.message}`);
  }

  let resolvedBranch = params.branch || '';
  if (!resolvedBranch) {
    resolvedBranch = inferBranchAndCustomerFromPath(safeName, null).branch;
  }

  await Promise.all([
    supabase.from('grace_cloud_files').upsert({
      path: objectPath,
      folder: safeFolder,
      filename: safeName,
      content_type: params.contentType || 'application/octet-stream',
      size_bytes: params.bytes.byteLength,
      doc_type: safeFolder,
      branch: resolvedBranch,
      view_path: `/api/cloud/files?view=${encodeURIComponent(objectPath)}`,
      lead_id: params.leadId || '',
      payment_id: params.paymentId || '',
      uploaded_by: params.uploadedBy || '',
      uploaded_at: new Date().toISOString(),
    }),
    emitSyncPulse(supabase, {
      entityType: 'file',
      entityId: objectPath,
      branch: resolvedBranch || 'All Branches',
      updatedBy: params.uploadedBy,
    }),
  ]);

  return objectPath;
}

export async function listCloudDocumentFiles(
  scopedBranch?: string
): Promise<CloudStoredFileItem[]> {
  const supabase = getSupabaseAdminClient();
  let query = supabase
    .from('grace_cloud_files')
    .select(
      'path, folder, filename, content_type, size_bytes, uploaded_at, doc_type, branch, lead_id, payment_id, uploaded_by'
    )
    .order('uploaded_at', { ascending: false })
    .limit(500);

  if (scopedBranch && scopedBranch !== 'All Branches') {
    query = query.eq('branch', scopedBranch);
  }

  const { data, error } = await query;
  if (!error && Array.isArray(data)) {
    return (data as unknown as Array<Record<string, unknown>>).map((row) => ({
      path: String(row.path || ''),
      name: `${String(row.folder || 'general')}/${String(row.filename || '')}`,
      size: Number(row.size_bytes) || 0,
      updatedAt: String(row.uploaded_at || ''),
      contentType: String(row.content_type || 'application/octet-stream'),
      branch: row.branch ? String(row.branch) : undefined,
      docType: row.doc_type ? String(row.doc_type) : undefined,
      leadId: row.lead_id ? String(row.lead_id) : undefined,
      paymentId: row.payment_id ? String(row.payment_id) : undefined,
      uploadedBy: row.uploaded_by ? String(row.uploaded_by) : undefined,
    }));
  }

  if (scopedBranch && scopedBranch !== 'All Branches') {
    return [];
  }
  return listStorageFilesFallback(supabase);
}

export async function downloadCloudDocumentFile(
  objectPath: string,
  scopedBranch?: string
): Promise<
  | { bytes: ArrayBuffer; contentType: string; filename: string }
  | { forbidden: true }
  | null
> {
  if (!objectPath.startsWith('documents/') || objectPath.includes('..')) {
    return null;
  }
  const supabase = await ensureCloudBucket();

  if (scopedBranch && scopedBranch !== 'All Branches' && (await areFullColumnsPresent(supabase))) {
    const { data: meta } = await supabase
      .from('grace_cloud_files')
      .select('branch')
      .eq('path', objectPath)
      .maybeSingle();
    const fileBranch = (meta as { branch?: string } | null)?.branch;
    if (fileBranch !== scopedBranch) {
      return { forbidden: true };
    }
  }

  const { data, error } = await supabase.storage
    .from(CLOUD_BUCKET)
    .download(objectPath);
  if (error || !data) return null;
  const filename = objectPath.split('/').pop() || 'document';
  return {
    bytes: await data.arrayBuffer(),
    contentType: data.type || 'application/octet-stream',
    filename,
  };
}
