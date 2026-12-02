'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  Calendar,
  Cloud,
  Download,
  Eye,
  FileSpreadsheet,
  FileText,
  Layers,
  RefreshCw,
} from 'lucide-react';
import { ModuleGuard } from '@/components/layout/AppShell';
import { Badge, Card } from '@/components/common/ui';
import { useGraceStore } from '@/lib/repositories/grace-store';
import {
  AnnexureDocumentPreview,
  InvoiceDocumentPreview,
  QuotationDocumentPreview,
} from '@/components/documents/DocumentPreviews';
import {
  buildCompiledBookEntries,
  downloadCompiledBookDocx,
  downloadCompiledBookPdf,
  type BookArrangeMode,
  type BookDocFilter,
  type CompiledSubDocEntry,
} from '@/lib/quotations/document-book-compiler';
import {
  archiveWorkbookXlsxToCloud,
  buildInventoryAndEmployeesSheets,
  buildLeadsExcelSheets,
  buildPaymentsLedgerSheets,
  buildProjectsExcelSheets,
  compileCustomerPackages,
  downloadWorkbookXlsx,
  extractAvailablePeriods,
  formatMonthLabel,
  matchesPeriodFilter,
  type ExcelSheetSpec,
  type ReportGranularity,
  type SavedDraftOverrides,
  type SpreadsheetDatasetKey,
} from '@/lib/utils/excel-exporter';
import { archiveQuotationPdfToCloud } from '@/lib/quotations/quotation-exporters';
import { archiveInvoicePdfToCloud } from '@/lib/quotations/invoice-exporters';
import { archiveAnnexurePdfToCloud } from '@/lib/quotations/annexure-exporters';
import {
  fetchAllCloudDrafts,
  saveCloudDraftById,
  type CloudDraftsMap,
} from '@/lib/cloud/client-drafts';
import type { Lead } from '@/types';

export default function DataBackupPage() {
  return (
    <ModuleGuard module="data-backup">
      <DataBackupContent />
    </ModuleGuard>
  );
}

const BOOK_FILTERS: { key: BookDocFilter; label: string }[] = [
  { key: 'all_5', label: 'All 5 Docs' },
  { key: 'invoices', label: 'Invoices' },
  { key: 'quotations', label: 'Quotations' },
  { key: 'annexures', label: 'All Annexures (A1–A3)' },
  { key: 'a1', label: 'Annexure 1' },
  { key: 'a2', label: 'Annexure 2' },
  { key: 'a3', label: 'Annexure 3' },
];

function DataBackupContent() {
  const {
    leads,
    projects,
    payments,
    employees,
    inventoryItems,
    stockBalances,
    stockMovements,
    paymentRules,
    selectedBranch,
    can,
    showToast,
  } = useGraceStore();

  const [granularity, setGranularity] = useState<ReportGranularity>('all');
  const [selectedPeriodKey, setSelectedPeriodKey] = useState<string>('');
  const [bookFilter, setBookFilter] = useState<BookDocFilter>('all_5');
  const [arrangeMode, setArrangeMode] = useState<BookArrangeMode>('by_customer');
  const [activeEntryId, setActiveEntryId] = useState<string>('');
  const [exportingFormat, setExportingFormat] = useState<'docx' | 'pdf' | null>(null);

  // Tabular spreadsheets viewer (Leads / Projects / Payments Ledger / Inventory)
  const [activeSpreadsheet, setActiveSpreadsheet] =
    useState<SpreadsheetDatasetKey | null>(null);
  const [cloudFiles, setCloudFiles] = useState<
    { path: string; name: string; size: number; updatedAt: string; contentType: string }[]
  >([]);
  const [cloudDrafts, setCloudDrafts] = useState<CloudDraftsMap | null>(null);
  const [loadingCloudFiles, setLoadingCloudFiles] = useState(false);
  const [bulkSyncState, setBulkSyncState] = useState<{
    running: boolean;
    done: number;
    total: number;
  }>({ running: false, done: 0, total: 0 });

  async function refreshCloudFiles() {
    setLoadingCloudFiles(true);
    try {
      const [filesRes, drafts] = await Promise.all([
        fetch('/api/cloud/files', { cache: 'no-store' }),
        fetchAllCloudDrafts(),
      ]);
      if (drafts) {
        setCloudDrafts(drafts);
      }
      if (!filesRes.ok) return;
      const data = (await filesRes.json()) as {
        ok?: boolean;
        files?: { path: string; name: string; size: number; updatedAt: string; contentType: string }[];
      };
      if (data.ok && Array.isArray(data.files)) {
        setCloudFiles(data.files);
      }
    } finally {
      setLoadingCloudFiles(false);
    }
  }

  useEffect(() => {
    void refreshCloudFiles();
    const syncListener = () => {
      void refreshCloudFiles();
    };
    window.addEventListener('grace-cloud-updated', syncListener);
    window.addEventListener('focus', syncListener);
    const interval = window.setInterval(syncListener, 12000);
    return () => {
      window.removeEventListener('grace-cloud-updated', syncListener);
      window.removeEventListener('focus', syncListener);
      window.clearInterval(interval);
    };
  }, []);

  const canExport = can('data-backup', 'export');

  const availablePeriods = useMemo(() => {
    const allDates: string[] = [
      ...leads.map((l) => l.leadDate),
      ...projects.map((p) => p.startDate || p.lastUpdated),
      ...payments.map((p) => p.lastUpdated),
      ...stockMovements.map((m) => m.timestamp.slice(0, 10)),
    ].filter(Boolean);
    return extractAvailablePeriods(allDates);
  }, [leads, projects, payments, stockMovements]);

  const periodOptions = useMemo(() => {
    if (granularity === 'weekly') return availablePeriods.weeks;
    if (granularity === 'monthly') return availablePeriods.months;
    if (granularity === 'yearly') return availablePeriods.years;
    return [];
  }, [granularity, availablePeriods]);

  useEffect(() => {
    if (granularity === 'all') {
      setSelectedPeriodKey('');
      return;
    }
    if (periodOptions.length > 0 && !periodOptions.some((p) => p.key === selectedPeriodKey)) {
      setSelectedPeriodKey(periodOptions[0].key);
    }
  }, [granularity, periodOptions, selectedPeriodKey]);

  const leadById = useMemo(() => {
    const m = new Map<string, Lead>();
    for (const l of leads) m.set(l.id, l);
    return m;
  }, [leads]);

  const scopedLeads = useMemo(
    () =>
      leads.filter(
        (l) =>
          (selectedBranch === 'All Branches' || l.branch === selectedBranch) &&
          matchesPeriodFilter(l.leadDate, granularity, selectedPeriodKey)
      ),
    [leads, selectedBranch, granularity, selectedPeriodKey]
  );

  const scopedProjects = useMemo(
    () =>
      projects.filter((p) => {
        if (selectedBranch !== 'All Branches' && p.branch !== selectedBranch) return false;
        const d = p.startDate || leadById.get(p.leadId)?.leadDate || p.lastUpdated;
        return matchesPeriodFilter(d, granularity, selectedPeriodKey);
      }),
    [projects, selectedBranch, granularity, selectedPeriodKey, leadById]
  );

  const scopedPayments = useMemo(
    () =>
      payments.filter((p) => {
        if (selectedBranch !== 'All Branches' && p.branch !== selectedBranch) return false;
        const d = leadById.get(p.leadId)?.leadDate || p.lastUpdated;
        return matchesPeriodFilter(d, granularity, selectedPeriodKey);
      }),
    [payments, selectedBranch, granularity, selectedPeriodKey, leadById]
  );

  const scopedMovements = useMemo(
    () =>
      stockMovements.filter((m) =>
        matchesPeriodFilter(m.timestamp.slice(0, 10), granularity, selectedPeriodKey)
      ),
    [stockMovements, granularity, selectedPeriodKey]
  );

  const scopedEmployees = useMemo(
    () =>
      employees.filter(
        (e) =>
          selectedBranch === 'All Branches' ||
          e.assignedBranch === 'All Branches' ||
          e.assignedBranch === selectedBranch
      ),
    [employees, selectedBranch]
  );

  const compiledPackages = useMemo(
    () =>
      compileCustomerPackages({
        payments: scopedPayments,
        leads,
        projects,
        paymentRules,
        draftOverrides: (cloudDrafts as SavedDraftOverrides | null) || undefined,
      }),
    [scopedPayments, leads, projects, paymentRules, cloudDrafts]
  );

  const bookEntries = useMemo(
    () => buildCompiledBookEntries(compiledPackages, bookFilter, arrangeMode),
    [compiledPackages, bookFilter, arrangeMode]
  );

  useEffect(() => {
    if (
      bookEntries.length > 0 &&
      !bookEntries.some((e) => e.id === activeEntryId)
    ) {
      setActiveEntryId(bookEntries[0].id);
    }
  }, [bookEntries, activeEntryId]);

  const activeEntry = useMemo(
    () => bookEntries.find((e) => e.id === activeEntryId) || bookEntries[0] || null,
    [bookEntries, activeEntryId]
  );

  const periodLabel = useMemo(() => {
    if (granularity === 'all' || !selectedPeriodKey) return 'All-Dates';
    if (granularity === 'monthly') return formatMonthLabel(selectedPeriodKey);
    return selectedPeriodKey;
  }, [granularity, selectedPeriodKey]);

  const spreadsheetMap = useMemo<Record<SpreadsheetDatasetKey, ExcelSheetSpec[]>>(
    () => ({
      leads: buildLeadsExcelSheets(scopedLeads),
      projects: buildProjectsExcelSheets(scopedProjects),
      payments_ledger: buildPaymentsLedgerSheets(compiledPackages),
      inventory_employees: buildInventoryAndEmployeesSheets({
        inventoryItems,
        stockBalances,
        stockMovements: scopedMovements,
        employees: scopedEmployees,
      }),
    }),
    [
      scopedLeads,
      scopedProjects,
      compiledPackages,
      inventoryItems,
      stockBalances,
      scopedMovements,
      scopedEmployees,
    ]
  );

  async function handleDownloadCompiledBook(format: 'docx' | 'pdf') {
    if (!bookEntries.length) {
      showToast('No customer documents in the selected period.', 'info');
      return;
    }
    setExportingFormat(format);
    try {
      const params = {
        entries: bookEntries,
        filter: bookFilter,
        periodLabel,
        branchLabel: selectedBranch,
      };
      const filename =
        format === 'docx'
          ? await downloadCompiledBookDocx(params)
          : await downloadCompiledBookPdf(params);
      showToast(
        `Compiled "${filename}" (${bookEntries.length} sub-documents with logos & stamps).`
      );
    } finally {
      setExportingFormat(null);
    }
  }

  function handleDownloadSpreadsheet(key: SpreadsheetDatasetKey) {
    const sheets = spreadsheetMap[key];
    if (!sheets.length) return;
    const prefix: Record<SpreadsheetDatasetKey, string> = {
      leads: 'Grace-Solar-Leads',
      projects: 'Grace-Solar-Projects',
      payments_ledger: 'Grace-Solar-Payments-Register',
      inventory_employees: 'Grace-Solar-Inventory-Staff',
    };
    const branchSlug = selectedBranch.replace(/\s+/g, '-');
    const filename = `${prefix[key]}-${periodLabel.replace(/\s+/g, '-')}-${branchSlug}.xlsx`;
    downloadWorkbookXlsx(sheets, filename);
    showToast(`Downloaded "${filename}".`);
  }

  async function handleSyncAllToSupabase() {
    if (bulkSyncState.running) return;
    const total = compiledPackages.length + 4;
    setBulkSyncState({ running: true, done: 0, total });
    try {
      const sheetDefs: Array<[SpreadsheetDatasetKey, string]> = [
        ['leads', `Grace-Solar-Leads-${selectedBranch.replace(/\s+/g, '-')}.xlsx`],
        ['projects', `Grace-Solar-Projects-${selectedBranch.replace(/\s+/g, '-')}.xlsx`],
        ['payments_ledger', `Grace-Solar-Payments-Register-${selectedBranch.replace(/\s+/g, '-')}.xlsx`],
        ['inventory_employees', `Grace-Solar-Inventory-Staff-${selectedBranch.replace(/\s+/g, '-')}.xlsx`],
      ];
      let done = 0;
      for (const [key, filename] of sheetDefs) {
        const sheets = spreadsheetMap[key];
        if (sheets.length > 0) {
          await archiveWorkbookXlsxToCloud(sheets, filename);
        }
        done += 1;
        setBulkSyncState({ running: true, done, total });
      }

      for (const pkg of compiledPackages) {
        await Promise.all([
          saveCloudDraftById('quotation', pkg.payment.id, pkg.quotationDraft).catch(() => false),
          saveCloudDraftById('invoice', pkg.payment.id, pkg.invoiceDraft).catch(() => false),
          saveCloudDraftById('annexure', pkg.payment.id, pkg.annexureDraft).catch(() => false),
          archiveQuotationPdfToCloud(pkg.quotationDraft, pkg.quotationComputed).catch(() => false),
          archiveInvoicePdfToCloud(pkg.invoiceDraft, pkg.invoiceComputed).catch(() => false),
          archiveAnnexurePdfToCloud('A1', pkg.annexureDraft).catch(() => false),
          archiveAnnexurePdfToCloud('A2', pkg.annexureDraft).catch(() => false),
          archiveAnnexurePdfToCloud('A3', pkg.annexureDraft).catch(() => false),
        ]);
        done += 1;
        setBulkSyncState({ running: true, done, total });
      }

      await refreshCloudFiles();
      showToast(
        `Synced ${compiledPackages.length} customers' PDFs & drafts (Quotation, Invoice, A1–A3) + 4 Excel tables to Supabase Cloud.`
      );
    } finally {
      setBulkSyncState({ running: false, done: 0, total: 0 });
    }
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-gst-forest">
          Document Compiler &amp; Exports
        </h1>
      </div>

      {/* Period & Arrangement Controls */}
      <Card className="p-4 flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-gst-forest mr-1">
            <Calendar className="w-3.5 h-3.5 text-gst-forest" />
            <span>Period:</span>
          </span>
          {(
            [
              { key: 'all', label: 'All Dates' },
              { key: 'weekly', label: 'Week-wise' },
              { key: 'monthly', label: 'Month-wise' },
              { key: 'yearly', label: 'Year-wise' },
            ] as const
          ).map((g) => (
            <button
              key={g.key}
              type="button"
              onClick={() => setGranularity(g.key)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium border cursor-pointer transition-colors ${
                granularity === g.key
                  ? 'bg-gst-primary text-gst-on-primary border-gst-primary shadow-sm'
                  : 'bg-gst-accent-soft text-gst-forest border-gst-accent-border hover:bg-gst-primary hover:text-gst-on-primary'
              }`}
            >
              {g.label}
            </button>
          ))}

          {granularity !== 'all' && (
            <select
              aria-label="Select period"
              value={selectedPeriodKey}
              onChange={(e) => setSelectedPeriodKey(e.target.value)}
              className="rounded-lg border border-gst-border bg-gst-surface px-3 py-1.5 text-xs font-medium text-gst-ink"
            >
              {periodOptions.length === 0 ? (
                <option value="">No dated records</option>
              ) : (
                periodOptions.map((opt) => (
                  <option key={opt.key} value={opt.key}>
                    {opt.label}
                  </option>
                ))
              )}
            </select>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1 text-xs font-semibold text-gst-forest">
            <Layers className="w-3.5 h-3.5 text-gst-forest" />
            <span>Sub-Docs Order:</span>
          </span>
          <button
            type="button"
            onClick={() => setArrangeMode('by_customer')}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium border cursor-pointer ${
              arrangeMode === 'by_customer'
                ? 'bg-gst-primary text-gst-on-primary border-gst-primary shadow-sm'
                : 'bg-gst-accent-soft text-gst-forest border-gst-accent-border hover:bg-gst-primary hover:text-gst-on-primary'
            }`}
          >
            Customer-wise (5 Docs Each)
          </button>
          <button
            type="button"
            onClick={() => setArrangeMode('by_doc_type')}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium border cursor-pointer ${
              arrangeMode === 'by_doc_type'
                ? 'bg-gst-primary text-gst-on-primary border-gst-primary shadow-sm'
                : 'bg-gst-accent-soft text-gst-forest border-gst-accent-border hover:bg-gst-primary hover:text-gst-on-primary'
            }`}
          >
            Document-wise (A1 → A2 → A3 → Inv → Quote)
          </button>
        </div>
      </Card>

      {/* Main Compiled Book Panel (DOCX + PDF with Sub-Tabs Preview) */}
      <Card className="overflow-hidden">
        {/* Book Type Filter & One-Click Compile Download */}
        <div className="px-4 py-3.5 border-b border-gst-border bg-gst-canvas flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {BOOK_FILTERS.map((f) => (
              <button
                key={f.key}
                type="button"
                onClick={() => setBookFilter(f.key)}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-medium border cursor-pointer transition-colors ${
                  bookFilter === f.key
                    ? 'bg-gst-primary text-gst-on-primary border-gst-primary shadow-sm'
                    : 'bg-gst-accent-soft text-gst-forest border-gst-accent-border hover:bg-gst-primary hover:text-gst-on-primary'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2 shrink-0 flex-wrap">
            <Badge tone="green">
              {compiledPackages.length} customers · {bookEntries.length} sub-docs
            </Badge>
            <button
              type="button"
              disabled={!canExport || exportingFormat !== null || bookEntries.length === 0}
              onClick={() => handleDownloadCompiledBook('docx')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-gst-primary hover:bg-gst-deep text-gst-on-primary text-xs font-semibold cursor-pointer disabled:opacity-50"
            >
              <FileText className="w-3.5 h-3.5" />
              <span>
                {exportingFormat === 'docx'
                  ? 'Compiling DOCX...'
                  : 'Download Compiled DOCX'}
              </span>
            </button>
            <button
              type="button"
              disabled={!canExport || exportingFormat !== null || bookEntries.length === 0}
              onClick={() => handleDownloadCompiledBook('pdf')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-gst-primary hover:bg-gst-deep text-gst-on-primary text-xs font-semibold cursor-pointer disabled:opacity-50"
            >
              <Download className="w-3.5 h-3.5" />
              <span>
                {exportingFormat === 'pdf'
                  ? 'Compiling PDF...'
                  : 'Download Compiled PDF'}
              </span>
            </button>
          </div>
        </div>

        {/* Sub-Tabs Navigation + Real Visual Document Preview */}
        {bookEntries.length === 0 ? (
          <div className="p-10 text-center text-xs text-gst-muted">
            No customer records found for this branch / period.
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 min-h-[600px]">
            {/* Left Sidebar: Sub-Tabs List (mirrors Word/Google Docs Outline) */}
            <div className="lg:col-span-4 xl:col-span-3 border-b lg:border-b-0 lg:border-r border-gst-border bg-gst-surface overflow-y-auto max-h-[640px] p-2.5 space-y-1">
              <div className="px-2 py-1.5 text-[10.5px] font-bold uppercase tracking-wider text-gst-muted">
                Document Sub-Tabs ({bookEntries.length})
              </div>
              {bookEntries.map((entry, idx) => {
                const active = activeEntry?.id === entry.id;
                return (
                  <button
                    key={entry.id}
                    type="button"
                    onClick={() => setActiveEntryId(entry.id)}
                    className={`w-full text-left px-3 py-2 rounded-lg border text-xs transition-colors cursor-pointer ${
                      active
                        ? 'bg-gst-primary text-gst-on-primary border-gst-primary'
                        : 'bg-gst-canvas/70 text-gst-ink border-transparent hover:border-gst-border'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold truncate">
                        {idx + 1}. {entry.pkg.payment.customerName}
                      </span>
                      <span
                        className={`text-[10px] px-1.5 py-0.5 rounded font-medium shrink-0 ${
                          active
                            ? 'bg-black/15 text-gst-on-primary'
                            : 'bg-gst-light text-gst-forest'
                        }`}
                      >
                        {entry.kind.toUpperCase()}
                      </span>
                    </div>
                    <div
                      className={`text-[10.5px] mt-0.5 truncate ${
                        active ? 'text-gst-on-primary/80' : 'text-gst-muted'
                      }`}
                    >
                      {entry.refNo} · {entry.pkg.quotationComputed.capacityKw} kW · {entry.pkg.payment.branch}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Right Pane: Full Original White-Paper Preview (Exact 3-Page Quotation / Landscape Invoice / 3-Page A2 / A1 / A3) */}
            <div className="lg:col-span-8 xl:col-span-9 bg-slate-200/80 overflow-auto max-h-[700px] p-4 sm:p-6">
              {activeEntry && <VisualSubDocPreview entry={activeEntry} />}
            </div>
          </div>
        )}
      </Card>

      {/* Clean Tabular Data Exports (ONLY Leads, Projects, Payments Register, Inventory — NOT Documents) */}
      <div className="space-y-3">
        <div className="text-sm font-semibold text-gst-forest">
          Tabular Register Spreadsheets (.xlsx)
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {(
            [
              {
                key: 'leads' as const,
                title: 'Leads Register',
                count: `${scopedLeads.length} leads`,
                desc: 'Customer contact, source, capacity, quote value & stage.',
              },
              {
                key: 'projects' as const,
                title: 'Projects Register',
                count: `${scopedProjects.length} projects`,
                desc: 'Meter name, civil, installation, net meter & subsidy status.',
              },
              {
                key: 'payments_ledger' as const,
                title: 'Payments Register',
                count: `${compiledPackages.length} accounts`,
                desc: '90/10 bank vs customer paid & pending figures.',
              },
              {
                key: 'inventory_employees' as const,
                title: 'Inventory & Staff',
                count: `${inventoryItems.length} SKUs · ${scopedEmployees.length} staff`,
                desc: 'POTHUNURU (HOME) / ELURU (OFFICE) balances & staff list.',
              },
            ] as const
          ).map((item) => (
            <Card key={item.key} className="p-4 flex flex-col justify-between gap-3">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-sm font-semibold text-gst-forest">{item.title}</h2>
                  <Badge tone="neutral">{item.count}</Badge>
                </div>
                <p className="text-xs text-gst-muted mt-1">{item.desc}</p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setActiveSpreadsheet(activeSpreadsheet === item.key ? null : item.key)
                  }
                  className="flex-1 px-2.5 py-1.5 rounded-lg bg-gst-primary hover:bg-gst-deep text-xs font-medium text-gst-on-primary cursor-pointer"
                >
                  {activeSpreadsheet === item.key ? 'Hide Table' : 'View Table'}
                </button>
                <button
                  type="button"
                  disabled={!canExport}
                  onClick={() => handleDownloadSpreadsheet(item.key)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-gst-primary hover:bg-gst-deep disabled:opacity-50 text-xs font-medium text-gst-on-primary cursor-pointer"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                  <span>.xlsx</span>
                </button>
              </div>
            </Card>
          ))}
        </div>

        {activeSpreadsheet && spreadsheetMap[activeSpreadsheet]?.[0] && (
          <Card className="overflow-hidden">
            <div className="px-4 py-2.5 border-b border-gst-border bg-gst-canvas flex items-center justify-between">
              <span className="text-xs font-semibold text-gst-forest">
                {spreadsheetMap[activeSpreadsheet][0].label} (
                {spreadsheetMap[activeSpreadsheet][0].rows.length} rows)
              </span>
              <button
                type="button"
                onClick={() => handleDownloadSpreadsheet(activeSpreadsheet)}
                className="px-3 py-1.5 rounded-lg bg-gst-primary hover:bg-gst-deep text-gst-on-primary text-xs font-semibold cursor-pointer"
              >
                Download .xlsx
              </button>
            </div>
            <div className="overflow-auto max-h-80">
              <table className="w-full text-left text-xs whitespace-nowrap">
                <thead className="bg-gst-surface border-b border-gst-border text-gst-muted sticky top-0">
                  <tr>
                    {spreadsheetMap[activeSpreadsheet][0].columns.map((c, i) => (
                      <th key={i} className="py-2 px-3 font-semibold">
                        {c}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-gst-border">
                  {spreadsheetMap[activeSpreadsheet][0].rows.map((row, ri) => (
                    <tr key={ri} className="hover:bg-gst-canvas/50">
                      {row.map((cell, ci) => (
                        <td key={ci} className="py-2 px-3 text-gst-ink">
                          {cell ?? ''}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        )}
      </div>

      {/* Supabase Cloud Archived Documents */}
      <Card className="p-4 space-y-3">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2">
            <Cloud className="w-4 h-4 text-gst-figure" />
            <h2 className="text-sm font-semibold text-gst-forest">
              Supabase Cloud Stored Documents ({cloudFiles.length})
            </h2>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={() => void handleSyncAllToSupabase()}
              disabled={bulkSyncState.running || compiledPackages.length === 0}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-gst-primary hover:bg-gst-deep text-gst-on-primary text-xs font-semibold cursor-pointer disabled:opacity-50"
            >
              <Cloud className="w-3.5 h-3.5" />
              <span>
                {bulkSyncState.running
                  ? `Syncing to Supabase (${bulkSyncState.done}/${bulkSyncState.total})...`
                  : 'Sync All PDFs, Drafts & Excel to Cloud'}
              </span>
            </button>
            <button
              type="button"
              onClick={() => void refreshCloudFiles()}
              disabled={loadingCloudFiles}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-gst-accent-soft hover:bg-gst-primary text-gst-forest hover:text-gst-on-primary border border-gst-accent-border text-xs font-medium cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingCloudFiles ? 'animate-spin' : ''}`} />
              <span>{loadingCloudFiles ? 'Refreshing...' : 'Refresh Cloud Files'}</span>
            </button>
          </div>
        </div>
        {cloudFiles.length === 0 ? (
          <div className="rounded-lg border border-dashed border-gst-border p-4 text-center text-xs text-gst-muted">
            Downloaded Quotations, Tax Invoices, Annexures, Compiled Books, and .xlsx files are automatically archived here in Supabase Cloud Storage.
          </div>
        ) : (
          <div className="overflow-x-auto max-h-64">
            <table className="w-full text-left text-xs whitespace-nowrap">
              <thead className="bg-gst-canvas border-b border-gst-border text-gst-muted">
                <tr>
                  <th className="py-2 px-3 font-medium">Cloud Path</th>
                  <th className="py-2 px-3 font-medium">Size</th>
                  <th className="py-2 px-3 font-medium">Saved At</th>
                  <th className="py-2 px-3 font-medium text-right">Download</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gst-border">
                {cloudFiles.map((f) => (
                  <tr key={f.path} className="hover:bg-gst-canvas/50">
                    <td className="py-2 px-3 font-mono text-[11px] text-gst-forest">
                      {f.name}
                    </td>
                    <td className="py-2 px-3 text-gst-muted">
                      {Math.max(1, Math.round(f.size / 1024))} KB
                    </td>
                    <td className="py-2 px-3 text-gst-muted">
                      {f.updatedAt ? f.updatedAt.slice(0, 19).replace('T', ' ') : '—'}
                    </td>
                    <td className="py-2 px-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        {f.name.toLowerCase().endsWith('.pdf') && (
                          <a
                            href={`/api/cloud/files?view=${encodeURIComponent(f.path)}`}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-gst-accent-soft hover:bg-gst-primary text-gst-forest hover:text-gst-on-primary border border-gst-accent-border text-[11px] font-medium"
                          >
                            <Eye className="w-3 h-3" />
                            <span>View PDF</span>
                          </a>
                        )}
                        <a
                          href={`/api/cloud/files?download=${encodeURIComponent(f.path)}`}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-gst-primary hover:bg-gst-deep text-gst-on-primary text-[11px] font-medium"
                        >
                          <Download className="w-3 h-3" />
                          <span>Download</span>
                        </a>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}

// ============================================================================
// REAL VISUAL DOCUMENT PREVIEW (With Logos, Telugu Header & Cropped Stamp)
// ============================================================================

function VisualSubDocPreview({ entry }: { entry: CompiledSubDocEntry }) {
  const { pkg, kind } = entry;
  if (kind === 'quotation') {
    return (
      <QuotationDocumentPreview
        draft={pkg.quotationDraft}
        computed={pkg.quotationComputed}
      />
    );
  }
  if (kind === 'invoice') {
    return (
      <InvoiceDocumentPreview
        draft={pkg.invoiceDraft}
        computed={pkg.invoiceComputed}
      />
    );
  }
  return <AnnexureDocumentPreview type={kind} draft={pkg.annexureDraft} />;
}
