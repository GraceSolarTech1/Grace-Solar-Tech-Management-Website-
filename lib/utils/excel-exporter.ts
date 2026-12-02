import * as XLSX from 'xlsx';
import { archiveBlobToCloud } from '../cloud/client-files.ts';
import { calculatePaymentBreakdown } from '../business-rules/payment-calculator.ts';
import {
  buildInitialQuotationDraft,
  computeQuotation,
  type QuotationComputed,
  type QuotationDraft,
} from '../quotations/quotation-model.ts';
import {
  buildInitialInvoiceDraft,
  computeInvoice,
  type InvoiceComputed,
  type InvoiceDraft,
} from '../quotations/invoice-model.ts';
import {
  buildInitialAnnexureDraft,
  parsePanelSerials,
  type AnnexureDraft,
} from '../quotations/annexure-model.ts';
import type {
  BranchStockBalance,
  Employee,
  InventoryItem,
  Lead,
  Payment,
  PaymentRulesConfig,
  Project,
  StockMovement,
} from '../../types/index.ts';

export type ReportGranularity = 'all' | 'weekly' | 'monthly' | 'yearly';
export type SpreadsheetDatasetKey =
  | 'leads'
  | 'projects'
  | 'payments_ledger'
  | 'inventory_employees';

export interface ExcelSheetSpec {
  id: string;
  name: string;
  label: string;
  columns: string[];
  rows: (string | number)[][];
}

export interface PeriodOption {
  key: string;
  label: string;
}

export interface AvailablePeriods {
  weeks: PeriodOption[];
  months: PeriodOption[];
  years: PeriodOption[];
}

export interface SavedDraftOverrides {
  quotations?: Record<string, Partial<QuotationDraft>>;
  invoices?: Record<string, Partial<InvoiceDraft>>;
  annexures?: Record<string, Partial<AnnexureDraft>>;
}

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

function parseIsoYmd(dateStr: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec((dateStr || '').trim());
  if (!m) return null;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  return Number.isNaN(d.getTime()) ? null : d;
}

export function getMonthKey(dateStr: string): string {
  const m = /^(\d{4})-(\d{2})/.exec((dateStr || '').trim());
  return m ? `${m[1]}-${m[2]}` : '';
}

export function getYearKey(dateStr: string): string {
  const m = /^(\d{4})/.exec((dateStr || '').trim());
  return m ? m[1] : '';
}

export function getIsoWeekKey(dateStr: string): string {
  const d = parseIsoYmd(dateStr);
  if (!d) return '';
  const target = new Date(d.getTime());
  const dayNr = (target.getUTCDay() + 6) % 7;
  target.setUTCDate(target.getUTCDate() - dayNr + 3);
  const firstThursday = new Date(Date.UTC(target.getUTCFullYear(), 0, 4));
  const diff = target.getTime() - firstThursday.getTime();
  const weekNo = 1 + Math.round(diff / 604800000);
  return `${target.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

function formatWeekLabel(weekKey: string): string {
  const m = /^(\d{4})-W(\d{2})$/.exec(weekKey);
  if (!m) return weekKey;
  const year = Number(m[1]);
  const week = Number(m[2]);
  const jan4 = new Date(Date.UTC(year, 0, 4));
  const dayNr = (jan4.getUTCDay() + 6) % 7;
  const monWeek1 = new Date(jan4.getTime() - dayNr * 86400000);
  const start = new Date(monWeek1.getTime() + (week - 1) * 7 * 86400000);
  const end = new Date(start.getTime() + 6 * 86400000);
  const fmt = (dt: Date) =>
    `${String(dt.getUTCDate()).padStart(2, '0')} ${MONTH_NAMES[dt.getUTCMonth()].slice(0, 3)}`;
  return `${weekKey} (${fmt(start)} – ${fmt(end)})`;
}

export function formatMonthLabel(monthKey: string): string {
  const m = /^(\d{4})-(\d{2})$/.exec(monthKey);
  if (!m) return monthKey;
  return `${MONTH_NAMES[Number(m[2]) - 1] || m[2]} ${m[1]}`;
}

export function extractAvailablePeriods(dateStrings: string[]): AvailablePeriods {
  const weekSet = new Set<string>();
  const monthSet = new Set<string>();
  const yearSet = new Set<string>();

  for (const ds of dateStrings) {
    const w = getIsoWeekKey(ds);
    const m = getMonthKey(ds);
    const y = getYearKey(ds);
    if (w) weekSet.add(w);
    if (m) monthSet.add(m);
    if (y) yearSet.add(y);
  }

  return {
    weeks: Array.from(weekSet)
      .sort()
      .reverse()
      .map((key) => ({ key, label: formatWeekLabel(key) })),
    months: Array.from(monthSet)
      .sort()
      .reverse()
      .map((key) => ({ key, label: formatMonthLabel(key) })),
    years: Array.from(yearSet)
      .sort()
      .reverse()
      .map((key) => ({ key, label: key })),
  };
}

export function matchesPeriodFilter(
  dateStr: string,
  granularity: ReportGranularity,
  selectedKey: string
): boolean {
  if (granularity === 'all' || !selectedKey) return true;
  if (granularity === 'weekly') return getIsoWeekKey(dateStr) === selectedKey;
  if (granularity === 'monthly') return getMonthKey(dateStr) === selectedKey;
  if (granularity === 'yearly') return getYearKey(dateStr) === selectedKey;
  return true;
}

export function sanitizeSheetName(raw: string, usedNames: Set<string>): string {
  const cleaned = (raw || 'Sheet')
    .replace(/[:\\/?*\[\]]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const base = (cleaned || 'Sheet').slice(0, 31);
  if (!usedNames.has(base)) {
    usedNames.add(base);
    return base;
  }
  let counter = 2;
  while (true) {
    const suffix = `_${counter}`;
    const candidate = `${base.slice(0, 31 - suffix.length)}${suffix}`;
    if (!usedNames.has(candidate)) {
      usedNames.add(candidate);
      return candidate;
    }
    counter += 1;
  }
}

function loadSavedDraftMaps(overrides?: SavedDraftOverrides): {
  quotations: Record<string, Partial<QuotationDraft>>;
  invoices: Record<string, Partial<InvoiceDraft>>;
  annexures: Record<string, Partial<AnnexureDraft>>;
} {
  if (overrides) {
    return {
      quotations: overrides.quotations || {},
      invoices: overrides.invoices || {},
      annexures: overrides.annexures || {},
    };
  }
  const result: {
    quotations: Record<string, Partial<QuotationDraft>>;
    invoices: Record<string, Partial<InvoiceDraft>>;
    annexures: Record<string, Partial<AnnexureDraft>>;
  } = { quotations: {}, invoices: {}, annexures: {} };

  if (typeof window === 'undefined') return result;
  try {
    const qRaw = window.localStorage.getItem('grace_solar_quotation_drafts_v1');
    if (qRaw) result.quotations = JSON.parse(qRaw);
  } catch {
    // Ignore storage read error
  }
  try {
    const iRaw = window.localStorage.getItem('grace_solar_invoice_drafts_v1');
    if (iRaw) result.invoices = JSON.parse(iRaw);
  } catch {
    // Ignore storage read error
  }
  try {
    const aRaw = window.localStorage.getItem('grace_solar_annexure_drafts_v1');
    if (aRaw) result.annexures = JSON.parse(aRaw);
  } catch {
    // Ignore storage read error
  }
  return result;
}

export interface CompiledCustomerPackage {
  payment: Payment;
  lead?: Lead;
  project?: Project;
  breakdown: ReturnType<typeof calculatePaymentBreakdown>;
  quotationDraft: QuotationDraft;
  quotationComputed: QuotationComputed;
  invoiceDraft: InvoiceDraft;
  invoiceComputed: InvoiceComputed;
  annexureDraft: AnnexureDraft;
  panelSerials: string[];
  effectiveDate: string;
}

export function compileCustomerPackages(params: {
  payments: Payment[];
  leads: Lead[];
  projects: Project[];
  paymentRules: PaymentRulesConfig;
  draftOverrides?: SavedDraftOverrides;
}): CompiledCustomerPackage[] {
  const { payments, leads, projects, paymentRules, draftOverrides } = params;
  const saved = loadSavedDraftMaps(draftOverrides);

  return payments.map((payment, idx) => {
    const lead = leads.find((l) => l.id === payment.leadId);
    const project = projects.find((p) => p.leadId === payment.leadId);
    const breakdown = calculatePaymentBreakdown(payment, paymentRules);

    const qBase = buildInitialQuotationDraft({
      payment,
      lead,
      project,
      rules: paymentRules,
      sequenceIndex: idx + 1,
    });
    const quotationDraft: QuotationDraft = saved.quotations[payment.id]
      ? { ...qBase, ...saved.quotations[payment.id] }
      : qBase;
    const quotationComputed = computeQuotation(quotationDraft);

    const iBase = buildInitialInvoiceDraft({
      payment,
      lead,
      project,
      sequenceIndex: idx + 1,
    });
    const invoiceDraft: InvoiceDraft = saved.invoices[payment.id]
      ? { ...iBase, ...saved.invoices[payment.id] }
      : iBase;
    const invoiceComputed = computeInvoice(invoiceDraft);

    const aBase = buildInitialAnnexureDraft({ payment, lead, project });
    const annexureDraft: AnnexureDraft = saved.annexures[payment.id]
      ? { ...aBase, ...saved.annexures[payment.id] }
      : aBase;
    const panelSerials = parsePanelSerials(annexureDraft.panelSerialNumbersText);

    return {
      payment,
      lead,
      project,
      breakdown,
      quotationDraft,
      quotationComputed,
      invoiceDraft,
      invoiceComputed,
      annexureDraft,
      panelSerials,
      effectiveDate: lead?.leadDate || payment.lastUpdated || '',
    };
  });
}

export function buildPaymentsLedgerSheets(
  packages: CompiledCustomerPackage[]
): ExcelSheetSpec[] {
  const used = new Set<string>();
  return [
    {
      id: 'payments-ledger',
      name: sanitizeSheetName('Payments Ledger', used),
      label: 'Payments Ledger',
      columns: [
        'S.No',
        'Payment ID',
        'Lead ID',
        'Customer Name',
        'Phone',
        'Branch',
        'Lead Date',
        'Capacity (kW)',
        'Project Value (INR)',
        'Funding Type',
        'Bank Share (INR)',
        'Customer Share (INR)',
        'Customer Paid (INR)',
        'Customer Pending (INR)',
        'Bank Release Status',
        'Bank Released (INR)',
        'Bank Pending (INR)',
        'Total Collected (INR)',
        'Total Outstanding (INR)',
        'Last Updated',
      ],
      rows: packages.map((pkg, idx) => [
        idx + 1,
        pkg.payment.id,
        pkg.payment.leadId,
        pkg.payment.customerName,
        pkg.lead?.phoneNumber || pkg.project?.phoneNumber || '',
        pkg.payment.branch,
        pkg.lead?.leadDate || '',
        pkg.quotationComputed.capacityKw,
        pkg.breakdown.projectValue,
        pkg.payment.fundingType,
        pkg.breakdown.loanAmount,
        pkg.breakdown.customerContributionRequired,
        pkg.breakdown.customerPaid,
        pkg.breakdown.customerPending,
        pkg.payment.bankProcessingStatus || pkg.breakdown.bankReleaseStatus,
        pkg.breakdown.totalBankReleased,
        pkg.breakdown.totalBankPending,
        pkg.breakdown.totalReceived,
        pkg.breakdown.totalOutstanding,
        pkg.payment.lastUpdated,
      ]),
    },
  ];
}

export function buildLeadsExcelSheets(leads: Lead[]): ExcelSheetSpec[] {
  const used = new Set<string>();
  return [
    {
      id: 'leads-main',
      name: sanitizeSheetName('Leads Register', used),
      label: 'Leads Register',
      columns: [
        'Lead ID',
        'Lead Date',
        'Customer Name',
        'Phone',
        'Email',
        'Branch',
        'Address',
        'Service No.',
        'Panel Brand',
        'Capacity (kW)',
        'Quote Value (INR)',
        'Stage',
        'Source',
        'Referred By',
        'Sales Owner',
        'Meter Name',
        'Loan Status',
        'Installation',
        'Net Meter',
        'Subsidy',
      ],
      rows: leads.map((l) => [
        l.id,
        l.leadDate,
        l.customerName,
        l.phoneNumber,
        l.email || '',
        l.branch,
        l.address || '',
        l.serviceNumber || '',
        l.panelBrand || '',
        l.systemCapacityKw,
        l.quoteOrderValue,
        l.salesStage,
        l.leadSource,
        l.referredBy || '',
        l.salesOwnerName,
        l.meterNameChangeStatus,
        l.loanStatus,
        l.installationStatus,
        l.netMeterStatus,
        l.subsidyStatus,
      ]),
    },
  ];
}

export function buildProjectsExcelSheets(projects: Project[]): ExcelSheetSpec[] {
  const used = new Set<string>();
  return [
    {
      id: 'projects-main',
      name: sanitizeSheetName('Projects Register', used),
      label: 'Projects Register',
      columns: [
        'Project ID',
        'Lead ID',
        'Customer Name',
        'Phone',
        'Branch',
        'Start Date',
        'Capacity (kW)',
        'Project Value (INR)',
        'Manager',
        'Meter Name Change',
        'Civil Work',
        'Installation',
        'Net Meter',
        'Subsidy',
        'Overall Progress %',
        'Last Updated',
      ],
      rows: projects.map((p) => [
        p.id,
        p.leadId,
        p.customerName,
        p.phoneNumber || '',
        p.branch,
        p.startDate,
        p.systemCapacityKw,
        p.projectValue,
        p.assignedEmployeeName,
        p.meterNameChange.status,
        p.civilWork.status,
        p.installation.status,
        p.netMeter.status,
        p.subsidy.status,
        p.overallProgress,
        p.lastUpdated,
      ]),
    },
  ];
}

export function buildInventoryAndEmployeesSheets(params: {
  inventoryItems: InventoryItem[];
  stockBalances: BranchStockBalance[];
  stockMovements: StockMovement[];
  employees: Employee[];
}): ExcelSheetSpec[] {
  const { inventoryItems, stockBalances, stockMovements, employees } = params;
  const used = new Set<string>();
  const balMap = new Map<string, { home: number; office: number }>();
  for (const b of stockBalances) {
    const entry = balMap.get(b.itemId) || { home: 0, office: 0 };
    if (b.branch === 'POTHUNURU (HOME)') entry.home += b.onHand;
    if (b.branch === 'ELURU (OFFICE)') entry.office += b.onHand;
    balMap.set(b.itemId, entry);
  }

  return [
    {
      id: 'inv-balances',
      name: sanitizeSheetName('Stock Balances', used),
      label: 'Stock Balances (Home & Office)',
      columns: [
        'SKU',
        'Category',
        'Brand',
        'Model / Specification',
        'Unit',
        'POTHUNURU (HOME)',
        'ELURU (OFFICE)',
        'Total On Hand',
        'Reorder Level',
      ],
      rows: inventoryItems.map((it) => {
        const b = balMap.get(it.id) || { home: 0, office: 0 };
        return [
          it.sku,
          it.category,
          it.brand,
          it.modelSpec,
          it.unit,
          b.home,
          b.office,
          b.home + b.office,
          it.reorderLevel,
        ];
      }),
    },
    {
      id: 'inv-movements',
      name: sanitizeSheetName('Stock Movements', used),
      label: 'Stock Movements Log',
      columns: [
        'Movement ID',
        'Date / Time',
        'Branch',
        'Item',
        'Type',
        'Source',
        'Quantity',
        'Balance After',
        'Updated By',
        'Reference',
      ],
      rows: stockMovements.map((m) => [
        m.id,
        m.timestamp,
        m.branch,
        m.itemLabel,
        m.movementType,
        m.source,
        m.quantity,
        m.balanceAfter,
        m.operatorName,
        m.referenceLabel || m.notes || '',
      ]),
    },
    {
      id: 'employees-main',
      name: sanitizeSheetName('Employees', used),
      label: 'Employees Directory',
      columns: [
        'Employee Code',
        'Name',
        'Designation',
        'Role',
        'Assigned Branch',
        'Phone',
        'Email',
        'Joining Date',
        'Status',
      ],
      rows: employees.map((e) => [
        e.employeeCode,
        e.name,
        e.designation,
        e.role,
        e.assignedBranch,
        e.phone,
        e.email,
        e.joiningDate,
        e.status,
      ]),
    },
  ];
}

export function buildWorkbookXlsxPayload(
  sheets: ExcelSheetSpec[],
  filename: string
): { wb: XLSX.WorkBook; blob: Blob; filename: string } {
  const wb = XLSX.utils.book_new();
  const usedNames = new Set<string>();

  for (const sheet of sheets) {
    const aoa: (string | number)[][] = [sheet.columns, ...sheet.rows];
    const ws = XLSX.utils.aoa_to_sheet(aoa);
    const colWidths = sheet.columns.map((col, colIdx) => {
      let maxLen = String(col).length;
      for (const r of sheet.rows) {
        const cellVal = r[colIdx];
        const len = cellVal === undefined || cellVal === null ? 0 : String(cellVal).length;
        if (len > maxLen && len < 60) maxLen = len;
      }
      return { wch: Math.min(44, Math.max(11, maxLen + 3)) };
    });
    ws['!cols'] = colWidths;

    const finalName = sanitizeSheetName(sheet.name, usedNames);
    XLSX.utils.book_append_sheet(wb, ws, finalName);
  }

  const finalFilename = filename.endsWith('.xlsx') ? filename : `${filename}.xlsx`;
  const arrayBuf = XLSX.write(wb, { bookType: 'xlsx', type: 'array' }) as ArrayBuffer;
  const blob = new Blob([arrayBuf], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  return { wb, blob, filename: finalFilename };
}

export async function archiveWorkbookXlsxToCloud(
  sheets: ExcelSheetSpec[],
  filename: string
): Promise<boolean> {
  const { blob, filename: finalFilename } = buildWorkbookXlsxPayload(sheets, filename);
  return archiveBlobToCloud({ blob, filename: finalFilename, folder: 'spreadsheets' });
}

export function downloadWorkbookXlsx(
  sheets: ExcelSheetSpec[],
  filename: string
): void {
  const { wb, blob, filename: finalFilename } = buildWorkbookXlsxPayload(sheets, filename);
  XLSX.writeFile(wb, finalFilename);
  if (typeof window !== 'undefined') {
    void archiveBlobToCloud({ blob, filename: finalFilename, folder: 'spreadsheets' });
  }
}
