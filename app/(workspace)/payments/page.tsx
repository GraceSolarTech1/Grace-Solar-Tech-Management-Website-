'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  CreditCard,
  Download,
  FileSpreadsheet,
  FileText,
  Plus,
  Receipt,
  Search,
  Settings2,
  Trash2,
} from 'lucide-react';
import { ModuleGuard } from '@/components/layout/AppShell';
import { Badge, Card, EmptyState, Modal } from '@/components/common/ui';
import { QuotationModal } from '@/components/modals/QuotationModal';
import { InvoiceModal } from '@/components/modals/InvoiceModal';
import { AnnexureModal } from '@/components/modals/AnnexureModal';
import type { AnnexureType } from '@/lib/quotations/annexure-model';
import { useGraceStore } from '@/lib/repositories/grace-store';
import {
  calculatePaymentBreakdown,
  DEFAULT_PAYMENT_RULES,
  type PaymentBreakdown,
} from '@/lib/business-rules/payment-calculator';
import {
  calculateBlendedGst,
  reverseCalculateBaseFromTotal,
} from '@/lib/business-rules/solar-calculator';
import { downloadCsv, formatDate, formatINR } from '@/lib/utils';
import type {
  BankProcessingStatus,
  BankReleaseStatus,
  BranchFilter,
  Payment,
  PaymentReceipt,
} from '@/types';

const BANK_PROCESSING_OPTIONS: BankProcessingStatus[] = [
  'Not Submitted',
  'Application Sent',
  'Under Processing',
  'Partially Disbursed',
  'Received',
];

function resolveBankProcessingStatus(
  payment: Payment,
  breakdown: PaymentBreakdown
): BankProcessingStatus {
  if (payment.fundingType === 'Self-Funded') return 'Not Applicable';
  if (payment.bankProcessingStatus && payment.bankProcessingStatus !== 'Not Applicable') {
    return payment.bankProcessingStatus;
  }
  if (breakdown.totalBankPending === 0 && breakdown.loanAmount > 0) return 'Received';
  if (breakdown.totalBankReleased > 0) return 'Partially Disbursed';
  return 'Not Submitted';
}

function getReleaseStatusTone(status: BankReleaseStatus) {
  switch (status) {
    case 'Fully Disbursed':
      return 'green';
    case 'First Release Received':
      return 'forest';
    case 'Documents Pending':
    case 'Tracking Not Set':
      return 'error';
    default:
      return 'warning';
  }
}

export default function PaymentsPage() {
  return (
    <ModuleGuard module="payments">
      <PaymentsContent />
    </ModuleGuard>
  );
}

function PaymentsContent() {
  const {
    leads,
    projects,
    payments,
    paymentRules,
    selectedBranch,
    can,
    updatePayment,
    addPaymentReceipt,
    deletePaymentReceipt,
    updatePaymentRules,
    showToast,
  } = useGraceStore();

  const [quotationTarget, setQuotationTarget] = useState<{
    payment: Payment;
    sequenceIndex: number;
  } | null>(null);
  const [invoiceTarget, setInvoiceTarget] = useState<{
    payment: Payment;
    sequenceIndex: number;
  } | null>(null);
  const [annexureTarget, setAnnexureTarget] = useState<{
    payment: Payment;
    type: AnnexureType;
  } | null>(null);

  const [search, setSearch] = useState('');
  const [branchFilter, setBranchFilter] = useState<BranchFilter>('All Branches');
  const [statusFilter, setStatusFilter] = useState<'All' | BankProcessingStatus>('All');

  const [activePayment, setActivePayment] = useState<Payment | null>(null);
  const [draftPayment, setDraftPayment] = useState<Payment | null>(null);
  const [receiptForm, setReceiptForm] = useState<{
    category: PaymentReceipt['category'];
    amountReceived: string;
    dateReceived: string;
    paymentReference: string;
    paymentNotes: string;
  }>({
    category: 'Customer Contribution',
    amountReceived: '',
    dateReceived: '2026-11-29',
    paymentReference: '',
    paymentNotes: '',
  });
  const [receiptError, setReceiptError] = useState<string | null>(null);

  const [rulesModalOpen, setRulesModalOpen] = useState(false);
  const [rulesDraft, setRulesDraft] = useState({
    customerPct: String(Math.round(paymentRules.customerContributionRatio * 100)),
    loanPct: String(Math.round(paymentRules.bankLoanRatio * 100)),
    firstTranchePct: String(Math.round(paymentRules.firstBankReleaseRatioOfLoan * 100)),
    finalTranchePct: String(Math.round(paymentRules.finalBankReleaseRatioOfLoan * 100)),
  });
  const [rulesError, setRulesError] = useState<string | null>(null);

  const effectiveBranch =
    selectedBranch !== 'All Branches' ? selectedBranch : branchFilter;

  const enrichedPayments = useMemo(() => {
    return payments
      .filter((p) => effectiveBranch === 'All Branches' || p.branch === effectiveBranch)
      .map((payment) => ({
        payment,
        breakdown: calculatePaymentBreakdown(payment, paymentRules),
      }));
  }, [payments, effectiveBranch, paymentRules]);

  const kpis = useMemo(() => {
    let customerContributionPending = 0;
    let bankReleasePending = 0;
    let docsSubmittedBankPending = 0;
    let trackingNotSet = 0;

    for (const { payment, breakdown } of enrichedPayments) {
      customerContributionPending += breakdown.customerPending;
      bankReleasePending += breakdown.totalBankPending;
      if (
        payment.fundingType === 'Bank Loan' &&
        payment.invoiceSubmittedOn &&
        payment.sitePhotosSubmittedOn &&
        breakdown.totalBankPending > 0
      ) {
        docsSubmittedBankPending += 1;
      }
      if (!payment.trackingConfigured) {
        trackingNotSet += 1;
      }
    }

    return {
      customerContributionPending,
      bankReleasePending,
      docsSubmittedBankPending,
      trackingNotSet,
    };
  }, [enrichedPayments]);

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return enrichedPayments.filter(({ payment, breakdown }) => {
      const bankStatus = resolveBankProcessingStatus(payment, breakdown);
      if (statusFilter !== 'All' && bankStatus !== statusFilter) {
        return false;
      }
      if (q) {
        const hay = `${payment.customerName} ${payment.leadId} ${payment.bankName} ${payment.bankBranch}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [enrichedPayments, search, statusFilter]);

  function openManageModal(payment: Payment) {
    setActivePayment(payment);
    setDraftPayment(structuredClone(payment));
    setReceiptError(null);
    setReceiptForm({
      category: 'Customer Contribution',
      amountReceived: '',
      dateReceived: new Date().toISOString().slice(0, 10),
      paymentReference: '',
      paymentNotes: '',
    });
  }

  function handleSaveBankAndDocs(e: React.FormEvent) {
    e.preventDefault();
    if (!draftPayment) return;
    const latestInStore =
      payments.find((p) => p.id === draftPayment.id) || draftPayment;
    const bankPct =
      draftPayment.fundingType === 'Self-Funded'
        ? 0
        : draftPayment.bankCoveragePct ?? Math.round(paymentRules.bankLoanRatio * 100);
    const baseCost = reverseCalculateBaseFromTotal({
      totalOnRoadCost: draftPayment.projectValue,
      bankCoveragePct: bankPct,
      insuranceBorneBy: draftPayment.insuranceBorneBy || 'Company',
    });
    const gst = calculateBlendedGst({
      baseCost,
      bankCoveragePct: bankPct,
      insuranceBorneBy: draftPayment.insuranceBorneBy || 'Company',
    });
    const mergedCandidate: Payment = {
      ...latestInStore,
      ...draftPayment,
      receipts: latestInStore.receipts,
      bankCoveragePct: bankPct,
      baseCost: gst.baseCost,
      gstBankAmount: gst.bankGstAt5Pct,
      gstIndividualAmount: gst.individualGstAt18Pct,
      gstTotalAmount: gst.totalGst,
      insuranceAmount: gst.insuranceRefAnnual,
      trackingConfigured: true,
    };
    const nextBreakdown = calculatePaymentBreakdown(mergedCandidate, paymentRules);
    const nextStatus: BankProcessingStatus =
      mergedCandidate.fundingType === 'Self-Funded'
        ? 'Not Applicable'
        : nextBreakdown.totalBankPending === 0 && nextBreakdown.loanAmount > 0
        ? 'Received'
        : nextBreakdown.totalBankReleased > 0
        ? 'Partially Disbursed'
        : latestInStore.bankProcessingStatus &&
          latestInStore.bankProcessingStatus !== 'Not Applicable'
        ? latestInStore.bankProcessingStatus
        : 'Under Processing';
    const nextPayment: Payment = {
      ...mergedCandidate,
      bankProcessingStatus: nextStatus,
    };
    updatePayment(nextPayment);
    setActivePayment(nextPayment);
    setDraftPayment(nextPayment);
  }

  function handleAddReceipt(e: React.FormEvent) {
    e.preventDefault();
    if (!activePayment) return;
    const amt = Number(receiptForm.amountReceived);
    if (!Number.isFinite(amt) || amt <= 0) {
      setReceiptError('Enter a valid positive receipt amount.');
      return;
    }
    if (!receiptForm.dateReceived) {
      setReceiptError('Receipt date is required.');
      return;
    }
    if (!receiptForm.paymentReference.trim()) {
      setReceiptError('Payment reference (UTR / UPI / Cash ref) is required.');
      return;
    }
    setReceiptError(null);

    // Preserve any edited Bank Info / Document dates in the form before recording the receipt
    const latestInStore =
      payments.find((p) => p.id === activePayment.id) || activePayment;
    if (draftPayment) {
      const bankPct =
        draftPayment.fundingType === 'Self-Funded'
          ? 0
          : draftPayment.bankCoveragePct ?? Math.round(paymentRules.bankLoanRatio * 100);
      const bankDirty =
        draftPayment.fundingType !== latestInStore.fundingType ||
        bankPct !== (latestInStore.bankCoveragePct ?? 90) ||
        draftPayment.bankName !== latestInStore.bankName ||
        draftPayment.bankBranch !== latestInStore.bankBranch ||
        draftPayment.bankReleasePlan !== latestInStore.bankReleasePlan ||
        (draftPayment.invoiceSubmittedOn || '') !==
          (latestInStore.invoiceSubmittedOn || '') ||
        (draftPayment.sitePhotosSubmittedOn || '') !==
          (latestInStore.sitePhotosSubmittedOn || '') ||
        draftPayment.documentNotes !== latestInStore.documentNotes;

      if (bankDirty) {
        const baseCost = reverseCalculateBaseFromTotal({
          totalOnRoadCost: draftPayment.projectValue,
          bankCoveragePct: bankPct,
          insuranceBorneBy: draftPayment.insuranceBorneBy || 'Company',
        });
        const gst = calculateBlendedGst({
          baseCost,
          bankCoveragePct: bankPct,
          insuranceBorneBy: draftPayment.insuranceBorneBy || 'Company',
        });
        updatePayment({
          ...latestInStore,
          ...draftPayment,
          receipts: latestInStore.receipts,
          bankCoveragePct: bankPct,
          baseCost: gst.baseCost,
          gstBankAmount: gst.bankGstAt5Pct,
          gstIndividualAmount: gst.individualGstAt18Pct,
          gstTotalAmount: gst.totalGst,
          insuranceAmount: gst.insuranceRefAnnual,
          trackingConfigured: true,
        });
      }
    }

    const effectiveBankPct =
      draftPayment?.fundingType === 'Self-Funded'
        ? 0
        : draftPayment?.bankCoveragePct ?? latestInStore.bankCoveragePct ?? 90;
    const resolvedCategory: PaymentReceipt['category'] =
      effectiveBankPct === 100 && receiptForm.category === 'Customer Contribution'
        ? 'First Bank Release'
        : effectiveBankPct === 0 &&
          (receiptForm.category === 'First Bank Release' ||
            receiptForm.category === 'Final Bank Release')
        ? 'Customer Contribution'
        : receiptForm.category;

    addPaymentReceipt(activePayment.id, {
      category: resolvedCategory,
      amountReceived: amt,
      dateReceived: receiptForm.dateReceived,
      paymentReference: receiptForm.paymentReference.trim(),
      paymentNotes: receiptForm.paymentNotes.trim(),
    });
    setReceiptForm({
      ...receiptForm,
      amountReceived: '',
      paymentReference: '',
      paymentNotes: '',
    });
  }

  function handleSaveRules(e: React.FormEvent) {
    e.preventDefault();
    const c = Number(rulesDraft.customerPct);
    const l = Number(rulesDraft.loanPct);
    const f1 = Number(rulesDraft.firstTranchePct);
    const f2 = Number(rulesDraft.finalTranchePct);
    if (c + l !== 100) {
      setRulesError('Customer Contribution % + Bank Loan % must equal 100%.');
      return;
    }
    if (f1 + f2 !== 100) {
      setRulesError('First Bank Release % + Final Bank Release % (of Loan) must equal 100%.');
      return;
    }
    setRulesError(null);
    updatePaymentRules({
      customerContributionRatio: c / 100,
      bankLoanRatio: l / 100,
      firstBankReleaseRatioOfLoan: f1 / 100,
      finalBankReleaseRatioOfLoan: f2 / 100,
    });
    setRulesModalOpen(false);
  }

  function handleExportCsv() {
    downloadCsv(
      `grace-solar-payments-${new Date().toISOString().slice(0, 10)}.csv`,
      [
        'Lead ID',
        'Customer Name',
        'Branch',
        'Project Value',
        'Funding Type',
        'Bank Loan Share',
        'Bank Name',
        'Bank Branch',
        'Customer Paid',
        'Customer Pending',
        'Bank Tranche 1 Received',
        'Bank Final Tranche Received',
        'Total Bank Released',
        'Bank Release Pending',
        'Total Received',
        'Total Outstanding',
        'Bank Release Status',
        'Invoice Submitted On',
        'Site Photos Submitted On',
      ],
      filteredRows.map(({ payment, breakdown }) => [
        payment.leadId,
        payment.customerName,
        payment.branch,
        breakdown.projectValue,
        payment.fundingType,
        breakdown.loanAmount,
        payment.bankName,
        payment.bankBranch,
        breakdown.customerPaid,
        breakdown.customerPending,
        breakdown.firstReleaseReceived,
        breakdown.finalReleaseReceived,
        breakdown.totalBankReleased,
        breakdown.totalBankPending,
        breakdown.totalReceived,
        breakdown.totalOutstanding,
        resolveBankProcessingStatus(payment, breakdown),
        payment.invoiceSubmittedOn || 'Pending',
        payment.sitePhotosSubmittedOn || 'Pending',
      ])
    );
  }

  // Keep modal synchronized with latest receipts in store
  const liveActivePayment = activePayment
    ? payments.find((p) => p.id === activePayment.id) || activePayment
    : null;
  const liveBreakdown = liveActivePayment
    ? calculatePaymentBreakdown(liveActivePayment, paymentRules)
    : null;

  const canEdit = can('payments', 'edit');
  const canConfigure = can('payments', 'configure');

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-gst-forest">
            Payments Management
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canConfigure && (
            <button
              type="button"
              onClick={() => {
                setRulesDraft({
                  customerPct: String(Math.round(paymentRules.customerContributionRatio * 100)),
                  loanPct: String(Math.round(paymentRules.bankLoanRatio * 100)),
                  firstTranchePct: String(Math.round(paymentRules.firstBankReleaseRatioOfLoan * 100)),
                  finalTranchePct: String(Math.round(paymentRules.finalBankReleaseRatioOfLoan * 100)),
                });
                setRulesModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-gst-primary hover:bg-gst-deep text-xs font-medium text-gst-on-primary cursor-pointer"
            >
              <Settings2 className="w-3.5 h-3.5" />
              <span>Payment Rules</span>
            </button>
          )}
          {can('payments', 'export') && (
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-gst-primary hover:bg-gst-deep text-xs font-medium text-gst-on-primary cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export CSV</span>
            </button>
          )}
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="p-4">
          <div className="text-xs text-gst-muted">Customer Contribution Pending</div>
          <div className="text-2xl font-semibold text-gst-figure mt-1">
            {formatINR(kpis.customerContributionPending)}
          </div>
          <div className="text-[11px] text-gst-muted mt-1">
            Remaining customer share pending
          </div>
        </Card>
        <Card className="p-4">
          <div className="text-xs text-gst-muted">Bank Release Pending</div>
          <div className="text-2xl font-semibold text-gst-figure mt-1">
            {formatINR(kpis.bankReleasePending)}
          </div>
          <div className="text-[11px] text-gst-muted mt-1">
            Pending bank loan disbursements
          </div>
        </Card>
        <Card className="p-4">
          <div className="text-xs text-gst-muted">Documents Submitted / Bank Pending</div>
          <div className="text-2xl font-semibold text-gst-figure mt-1">
            {kpis.docsSubmittedBankPending}
          </div>
          <div className="text-[11px] text-gst-muted mt-1">
            Invoice &amp; photos uploaded, awaiting disbursement
          </div>
        </Card>
        <Card className="p-4">
          <div className="text-xs text-gst-muted">Payment Tracking Not Set</div>
          <div className="text-2xl font-semibold text-gst-error-text mt-1">
            {kpis.trackingNotSet}
          </div>
          <div className="text-[11px] text-gst-muted mt-1">
            Orders missing bank &amp; tranche configuration
          </div>
        </Card>
      </div>

      {/* Filter Bar */}
      <Card className="p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-1 flex-wrap gap-2.5">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="w-3.5 h-3.5 text-gst-muted absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search customer, Lead ID, bank name..."
              className="w-full pl-8 pr-3 py-2 rounded-lg border border-gst-border bg-gst-canvas focus:bg-gst-surface text-xs text-gst-ink focus:outline-none focus:border-gst-primary"
            />
          </div>

          <select
            aria-label="Filter payments by branch"
            value={effectiveBranch}
            disabled={selectedBranch !== 'All Branches'}
            onChange={(e) => setBranchFilter(e.target.value as BranchFilter)}
            className="rounded-lg border border-gst-border bg-gst-surface px-3 py-2 text-xs text-gst-ink disabled:bg-gst-canvas"
          >
            <option value="All Branches">All Branches</option>
            <option value="Eluru">Eluru</option>
            <option value="Chintalapudi">Chintalapudi</option>
            <option value="Jangareddygudem">Jangareddygudem</option>
            <option value="B2B">B2B</option>
          </select>

          <select
            aria-label="Filter payments by bank status"
            value={statusFilter}
            onChange={(e) =>
              setStatusFilter(e.target.value as 'All' | BankProcessingStatus)
            }
            className="rounded-lg border border-gst-border bg-gst-surface px-3 py-2 text-xs text-gst-ink"
          >
            <option value="All">All Bank Statuses</option>
            {BANK_PROCESSING_OPTIONS.map((opt) => (
              <option key={opt} value={opt}>
                {opt}
              </option>
            ))}
            <option value="Not Applicable">Self-Funded (Not Applicable)</option>
          </select>
        </div>

        <div className="text-xs text-gst-muted">
          Showing <strong className="text-gst-forest">{filteredRows.length}</strong> payment accounts
        </div>
      </Card>

      {/* Payments Table */}
      <Card className="overflow-hidden">
        {filteredRows.length === 0 ? (
          <EmptyState
            icon={<CreditCard className="w-6 h-6" />}
            title="No payment records found"
            description="No customer accounts match your current search or branch filters."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs whitespace-nowrap">
              <thead className="bg-gst-canvas border-b border-gst-border text-gst-muted">
                <tr>
                  <th className="py-3 px-3 font-medium">Customer Name</th>
                  <th className="py-3 px-3 font-medium">Lead ID</th>
                  <th className="py-3 px-3 font-medium">Branch</th>
                  <th className="py-3 px-3 font-medium">Project Value</th>
                  <th className="py-3 px-3 font-medium">Bank Loan</th>
                  <th className="py-3 px-3 font-medium">Bank Released</th>
                  <th className="py-3 px-3 font-medium">Customer Contribution</th>
                  <th className="py-3 px-3 font-medium">Total Outstanding</th>
                  <th className="py-3 px-3 font-medium">Bank Name</th>
                  <th className="py-3 px-3 font-medium">Bank Status</th>
                  <th className="py-3 px-4 font-medium text-right border-l border-gst-border">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gst-border">
                {filteredRows.map(({ payment, breakdown }) => (
                  <tr key={payment.id} className="hover:bg-gst-light/35">
                    <td className="py-3 px-3 font-semibold text-gst-forest">
                      {payment.customerName}
                    </td>
                    <td className="py-3 px-3 font-mono text-[11px] text-gst-muted">
                      <Link href={`/leads/${payment.leadId}`} className="hover:underline">
                        {payment.leadId}
                      </Link>
                    </td>
                    <td className="py-3 px-3 text-gst-ink">{payment.branch}</td>
                    <td className="py-3 px-3">
                      <div className="font-semibold text-gst-forest">
                        {formatINR(breakdown.projectValue)}
                      </div>
                    </td>
                    <td className="py-3 px-3 text-gst-ink">
                      {payment.fundingType === 'Bank Loan' ? (
                        <div className="font-medium text-gst-forest">
                          {formatINR(breakdown.loanAmount)}
                        </div>
                      ) : (
                        <span className="text-gst-ink">Self-Funded</span>
                      )}
                    </td>
                    <td className="py-3 px-3">
                      {payment.fundingType === 'Bank Loan' ? (
                        <div className="font-medium text-gst-forest">
                          {formatINR(breakdown.totalBankReleased)} / {formatINR(breakdown.loanAmount)}
                        </div>
                      ) : (
                        <span className="text-gst-muted">—</span>
                      )}
                    </td>
                    <td className="py-3 px-3">
                      <div className="font-medium text-gst-forest">
                        {formatINR(breakdown.customerPaid)} / {formatINR(breakdown.customerContributionRequired)}
                      </div>
                    </td>
                    <td className="py-3 px-3 font-semibold text-gst-forest">
                      {formatINR(breakdown.totalOutstanding)}
                    </td>
                    <td className="py-3 px-3 text-gst-ink">
                      {payment.bankName || '—'}
                    </td>
                    <td className="py-3 px-3">
                      {payment.fundingType === 'Bank Loan' ? (
                        <select
                          aria-label={`Bank status for ${payment.customerName}`}
                          disabled={!canEdit}
                          value={resolveBankProcessingStatus(payment, breakdown)}
                          onChange={(e) => {
                            const nextStatus = e.target.value as BankProcessingStatus;
                            updatePayment({
                              ...payment,
                              bankProcessingStatus: nextStatus,
                              trackingConfigured: nextStatus !== 'Not Submitted',
                              lastUpdated: new Date().toISOString().slice(0, 10),
                            });
                            showToast(
                              `${payment.customerName}: Bank status updated to ${nextStatus}.`
                            );
                          }}
                          className="rounded-md border border-gst-border bg-gst-canvas px-2 py-1 text-[11px] font-medium text-gst-ink cursor-pointer disabled:opacity-60"
                        >
                          {BANK_PROCESSING_OPTIONS.map((opt) => (
                            <option key={opt} value={opt}>
                              {opt}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <Badge tone="neutral">Self-Funded</Badge>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right border-l border-gst-border">
                      <div className="inline-flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => openManageModal(payment)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-gst-primary hover:bg-gst-deep text-[11px] font-medium text-gst-on-primary cursor-pointer"
                        >
                          <FileText className="w-3 h-3" />
                          <span>{canEdit ? 'Track Payments' : 'View'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const seqIdx =
                              payments.findIndex((p) => p.id === payment.id) + 1;
                            setQuotationTarget({
                              payment,
                              sequenceIndex: seqIdx > 0 ? seqIdx : 1,
                            });
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-gst-primary hover:bg-gst-deep text-gst-on-primary text-[11px] font-semibold cursor-pointer"
                        >
                          <FileSpreadsheet className="w-3 h-3" />
                          <span>Quotation</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const seqIdx =
                              payments.findIndex((p) => p.id === payment.id) + 1;
                            setInvoiceTarget({
                              payment,
                              sequenceIndex: seqIdx > 0 ? seqIdx : 1,
                            });
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-gst-primary hover:bg-gst-deep text-[11px] font-semibold text-gst-on-primary cursor-pointer"
                        >
                          <Receipt className="w-3 h-3" />
                          <span>Invoice</span>
                        </button>
                        {(['A1', 'A2', 'A3'] as AnnexureType[]).map((aType) => (
                          <button
                            key={aType}
                            type="button"
                            onClick={() =>
                              setAnnexureTarget({ payment, type: aType })
                            }
                            title={
                              aType === 'A1'
                                ? 'Generate A1 Synchronisation Certificate'
                                : aType === 'A2'
                                ? 'Generate A2 Project Completion Report'
                                : 'Generate A3 DCR Undertaking'
                            }
                            className="inline-flex items-center px-2 py-1.5 rounded-md bg-gst-primary hover:bg-gst-deep text-[11px] font-bold text-gst-on-primary cursor-pointer transition-colors"
                          >
                            {aType}
                          </button>
                        ))}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Payment Tracking Modal */}
      <Modal
        open={Boolean(liveActivePayment && draftPayment && liveBreakdown)}
        onClose={() => {
          setActivePayment(null);
          setDraftPayment(null);
        }}
        title={
          liveActivePayment
            ? `Payment Tracking — ${liveActivePayment.customerName} (${liveActivePayment.leadId})`
            : 'Payment Tracking'
        }
        maxWidth="max-w-4xl"
      >
        {liveActivePayment && draftPayment && liveBreakdown && (
          <div className="space-y-6 text-xs">
            {/* Consistent Financial Breakdown Banner */}
            <div className="rounded-xl bg-gst-light/70 border border-gst-tint-border p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="font-semibold text-gst-forest">
                  Financial Breakdown ({liveActivePayment.fundingType})
                </div>
                <Badge tone={getReleaseStatusTone(liveBreakdown.bankReleaseStatus)}>
                  {liveBreakdown.bankReleaseStatus}
                </Badge>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                <SummaryBox
                  label="Project Value"
                  value={formatINR(liveBreakdown.projectValue)}
                  sub={`Base: ${formatINR(liveBreakdown.baseCost)}`}
                />
                <SummaryBox
                  label={
                    liveBreakdown.bankCoveragePct === 0
                      ? 'Total GST (18%)'
                      : liveBreakdown.bankCoveragePct === 100
                      ? 'Total GST (5%)'
                      : 'Total GST (5% Bank + 18% Self)'
                  }
                  value={formatINR(liveBreakdown.gstTotalAmount)}
                  sub={`Bank 5%: ${formatINR(liveBreakdown.gstBankAmount)} | Self 18%: ${formatINR(liveBreakdown.gstIndividualAmount)}`}
                />
                <SummaryBox
                  label={`Self Share (${liveBreakdown.individualPct}%)`}
                  value={formatINR(liveBreakdown.customerContributionRequired)}
                  sub={`Paid: ${formatINR(liveBreakdown.customerPaid)} | Due: ${formatINR(liveBreakdown.customerPending)}`}
                />
                <SummaryBox
                  label={`Bank Loan (${liveBreakdown.bankCoveragePct}%)`}
                  value={formatINR(liveBreakdown.loanAmount)}
                  sub={`Released: ${formatINR(liveBreakdown.totalBankReleased)} | Due: ${formatINR(liveBreakdown.totalBankPending)}`}
                />
                <SummaryBox
                  label="Total Outstanding"
                  value={formatINR(liveBreakdown.totalOutstanding)}
                  sub={`Collected: ${formatINR(liveBreakdown.totalReceived)}`}
                  highlight={liveBreakdown.totalOutstanding > 0 ? 'error' : 'green'}
                />
              </div>
            </div>

            {/* Bank Info & Document Tracking Form */}
            <form
              onSubmit={handleSaveBankAndDocs}
              className="rounded-xl border border-gst-border p-4 space-y-4"
            >
              <div className="font-semibold text-gst-forest">
                Bank Information &amp; Document Tracking
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-5 gap-3">
                <div>
                  <label className="block text-[11px] font-medium text-gst-ink mb-1">
                    Funding Type
                  </label>
                  <select
                    disabled={!canEdit}
                    value={draftPayment.fundingType}
                    onChange={(e) => {
                      const nextType = e.target.value as 'Bank Loan' | 'Self-Funded';
                      const nextPct =
                        nextType === 'Self-Funded'
                          ? 0
                          : draftPayment.bankCoveragePct && draftPayment.bankCoveragePct > 0
                          ? draftPayment.bankCoveragePct
                          : 90;
                      setDraftPayment({
                        ...draftPayment,
                        fundingType: nextType,
                        bankCoveragePct: nextPct,
                        bankReleasePlan:
                          nextType === 'Self-Funded'
                            ? 'Self-Funded Upfront (18% GST)'
                            : `${nextPct}% Bank Loan / ${100 - nextPct}% Self Share`,
                      });
                    }}
                    className="w-full rounded-lg border border-gst-border px-2.5 py-2 text-xs bg-gst-surface"
                  >
                    <option value="Bank Loan">Bank Loan (5% Bank / 18% Self GST)</option>
                    <option value="Self-Funded">Self-Funded (18% GST)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-gst-ink mb-1">
                    Bank Coverage %
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    disabled={!canEdit || draftPayment.fundingType === 'Self-Funded'}
                    value={
                      draftPayment.fundingType === 'Self-Funded'
                        ? 0
                        : draftPayment.bankCoveragePct ?? 90
                    }
                    onChange={(e) => {
                      const nextPct = Math.min(100, Math.max(0, Number(e.target.value) || 0));
                      setDraftPayment({
                        ...draftPayment,
                        fundingType: nextPct === 0 ? 'Self-Funded' : 'Bank Loan',
                        bankCoveragePct: nextPct,
                        bankReleasePlan:
                          nextPct === 0
                            ? 'Self-Funded Upfront (18% GST)'
                            : `${nextPct}% Bank Loan / ${100 - nextPct}% Self Share`,
                      });
                    }}
                    className="w-full rounded-lg border border-gst-border px-2.5 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-gst-ink mb-1">
                    Bank Name
                  </label>
                  <input
                    type="text"
                    list="bank-name-presets"
                    disabled={!canEdit}
                    value={draftPayment.bankName}
                    onChange={(e) =>
                      setDraftPayment({ ...draftPayment, bankName: e.target.value })
                    }
                    placeholder="Select preset or enter manually"
                    className="w-full rounded-lg border border-gst-border px-2.5 py-2 text-xs"
                  />
                  <datalist id="bank-name-presets">
                    <option value="Bank of Baroda" />
                    <option value="State Bank of India" />
                    <option value="Union Bank of India" />
                    <option value="Canara Bank" />
                    <option value="HDFC Bank" />
                    <option value="ICICI Bank" />
                    <option value="Punjab National Bank" />
                  </datalist>
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-gst-ink mb-1">
                    Bank Branch
                  </label>
                  <input
                    type="text"
                    list="bank-branch-presets"
                    disabled={!canEdit}
                    value={draftPayment.bankBranch}
                    onChange={(e) =>
                      setDraftPayment({ ...draftPayment, bankBranch: e.target.value })
                    }
                    placeholder="Select preset or enter manually"
                    className="w-full rounded-lg border border-gst-border px-2.5 py-2 text-xs"
                  />
                  <datalist id="bank-branch-presets">
                    <option value="Bhimadole Branch" />
                    <option value="Eluru Main" />
                    <option value="Chintalapudi" />
                    <option value="Jangareddygudem" />
                  </datalist>
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-gst-ink mb-1">
                    Bank Release Plan
                  </label>
                  <input
                    type="text"
                    disabled={!canEdit}
                    value={draftPayment.bankReleasePlan}
                    onChange={(e) =>
                      setDraftPayment({
                        ...draftPayment,
                        bankReleasePlan: e.target.value,
                      })
                    }
                    className="w-full rounded-lg border border-gst-border px-2.5 py-2 text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] font-medium text-gst-ink mb-1">
                    Invoice Submitted On
                  </label>
                  <input
                    type="date"
                    disabled={!canEdit}
                    value={draftPayment.invoiceSubmittedOn || ''}
                    onChange={(e) =>
                      setDraftPayment({
                        ...draftPayment,
                        invoiceSubmittedOn: e.target.value,
                      })
                    }
                    className="w-full rounded-lg border border-gst-border px-2.5 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-gst-ink mb-1">
                    Site Photos Submitted On
                  </label>
                  <input
                    type="date"
                    disabled={!canEdit}
                    value={draftPayment.sitePhotosSubmittedOn || ''}
                    onChange={(e) =>
                      setDraftPayment({
                        ...draftPayment,
                        sitePhotosSubmittedOn: e.target.value,
                      })
                    }
                    className="w-full rounded-lg border border-gst-border px-2.5 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-gst-ink mb-1">
                    Payment / Document Notes
                  </label>
                  <input
                    type="text"
                    disabled={!canEdit}
                    value={draftPayment.documentNotes}
                    onChange={(e) =>
                      setDraftPayment({
                        ...draftPayment,
                        documentNotes: e.target.value,
                      })
                    }
                    className="w-full rounded-lg border border-gst-border px-2.5 py-2 text-xs"
                  />
                </div>
              </div>

              {canEdit && (
                <div className="flex justify-end">
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-lg bg-gst-primary hover:bg-gst-deep text-gst-on-primary text-xs font-medium cursor-pointer"
                  >
                    Save Bank &amp; Document Details
                  </button>
                </div>
              )}
            </form>

            {/* Partial Payment Receipts */}
            <div className="rounded-xl border border-gst-border p-4 space-y-4">
              <div className="font-semibold text-gst-forest">
                Payment Receipts ({liveActivePayment.receipts.length})
              </div>

              {canEdit && (
                <form
                  onSubmit={handleAddReceipt}
                  className="rounded-xl bg-gst-canvas border border-gst-border p-3.5 space-y-3"
                >
                  <div className="text-[11px] font-semibold text-gst-forest">
                    Add Payment Receipt (supports partial payments)
                  </div>
                  {receiptError && (
                    <div className="text-[11px] text-gst-error-text">{receiptError}</div>
                  )}
                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
                    <select
                      value={
                        liveBreakdown.individualPct === 0 &&
                        receiptForm.category === 'Customer Contribution'
                          ? 'First Bank Release'
                          : liveBreakdown.bankCoveragePct === 0 &&
                            (receiptForm.category === 'First Bank Release' ||
                              receiptForm.category === 'Final Bank Release')
                          ? 'Customer Contribution'
                          : receiptForm.category
                      }
                      onChange={(e) =>
                        setReceiptForm({
                          ...receiptForm,
                          category: e.target.value as PaymentReceipt['category'],
                        })
                      }
                      className="rounded-lg border border-gst-border bg-gst-surface px-2.5 py-2 text-xs"
                    >
                      {liveBreakdown.individualPct > 0 && (
                        <option value="Customer Contribution">
                          Customer Contribution (Self {liveBreakdown.individualPct}%)
                        </option>
                      )}
                      {liveBreakdown.bankCoveragePct > 0 && (
                        <>
                          <option value="First Bank Release">
                            Bank Loan Release ({liveBreakdown.bankCoveragePct}% Bank Share)
                          </option>
                          <option value="Final Bank Release">
                            Bank Final Settlement ({liveBreakdown.bankCoveragePct}% Bank Share)
                          </option>
                        </>
                      )}
                      <option value="Other">Other Receipt</option>
                    </select>
                    <input
                      type="number"
                      placeholder="Amount Received (₹)"
                      value={receiptForm.amountReceived}
                      onChange={(e) =>
                        setReceiptForm({
                          ...receiptForm,
                          amountReceived: e.target.value,
                        })
                      }
                      className="rounded-lg border border-gst-border bg-gst-surface px-2.5 py-2 text-xs"
                    />
                    <input
                      type="date"
                      value={receiptForm.dateReceived}
                      onChange={(e) =>
                        setReceiptForm({
                          ...receiptForm,
                          dateReceived: e.target.value,
                        })
                      }
                      className="rounded-lg border border-gst-border bg-gst-surface px-2.5 py-2 text-xs"
                    />
                    <input
                      type="text"
                      placeholder="Payment Reference / UTR"
                      value={receiptForm.paymentReference}
                      onChange={(e) =>
                        setReceiptForm({
                          ...receiptForm,
                          paymentReference: e.target.value,
                        })
                      }
                      className="rounded-lg border border-gst-border bg-gst-surface px-2.5 py-2 text-xs"
                    />
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      placeholder="Payment notes (optional)"
                      value={receiptForm.paymentNotes}
                      onChange={(e) =>
                        setReceiptForm({
                          ...receiptForm,
                          paymentNotes: e.target.value,
                        })
                      }
                      className="flex-1 rounded-lg border border-gst-border bg-gst-surface px-2.5 py-2 text-xs"
                    />
                    <button
                      type="submit"
                      className="inline-flex items-center gap-1 px-4 py-2 rounded-lg bg-gst-primary hover:bg-gst-deep text-gst-on-primary text-xs font-medium cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add Receipt</span>
                    </button>
                  </div>
                </form>
              )}

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-gst-border text-gst-muted">
                      <th className="py-2 pr-3 font-medium">Date</th>
                      <th className="py-2 px-3 font-medium">Category</th>
                      <th className="py-2 px-3 font-medium">Amount</th>
                      <th className="py-2 px-3 font-medium">Reference</th>
                      <th className="py-2 px-3 font-medium">Notes</th>
                      <th className="py-2 pl-3 font-medium">Recorded By</th>
                      {canEdit && <th className="py-2 pl-2 font-medium text-right">Remove</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gst-border">
                    {liveActivePayment.receipts.length === 0 ? (
                      <tr>
                        <td colSpan={canEdit ? 7 : 6} className="py-4 text-center text-gst-muted">
                          No payment receipts recorded yet.
                        </td>
                      </tr>
                    ) : (
                      liveActivePayment.receipts.map((r) => (
                        <tr key={r.id}>
                          <td className="py-2.5 pr-3 text-gst-muted">
                            {formatDate(r.dateReceived)}
                          </td>
                          <td className="py-2.5 px-3 font-medium text-gst-forest">
                            {r.category}
                          </td>
                          <td className="py-2.5 px-3 font-semibold text-gst-figure">
                            {formatINR(r.amountReceived)}
                          </td>
                          <td className="py-2.5 px-3 font-mono text-[11px]">
                            {r.paymentReference}
                          </td>
                          <td className="py-2.5 px-3 text-gst-muted">
                            {r.paymentNotes || '—'}
                          </td>
                          <td className="py-2.5 pl-3 text-gst-ink">{r.recordedBy}</td>
                          {canEdit && (
                            <td className="py-2.5 pl-2 text-right">
                              <button
                                type="button"
                                title="Delete receipt"
                                onClick={() =>
                                  deletePaymentReceipt(liveActivePayment.id, r.id)
                                }
                                className="p-1 rounded bg-gst-primary hover:bg-gst-deep text-gst-on-primary cursor-pointer"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            </td>
                          )}
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </Modal>

      {/* Configurable Payment Business Rules Modal */}
      <Modal
        open={rulesModalOpen}
        onClose={() => setRulesModalOpen(false)}
        title="Configure Payment & Bank Release Rules"
        maxWidth="max-w-md"
      >
        <form onSubmit={handleSaveRules} className="space-y-4 text-xs">
          {rulesError && (
            <div className="rounded-lg bg-[#C84D4D]/10 text-gst-error-text p-2.5">
              {rulesError}
            </div>
          )}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-medium text-gst-ink mb-1">
                Customer Contribution %
              </label>
              <input
                type="number"
                value={rulesDraft.customerPct}
                onChange={(e) =>
                  setRulesDraft({ ...rulesDraft, customerPct: e.target.value })
                }
                className="w-full rounded-lg border border-gst-border px-3 py-2"
              />
            </div>
            <div>
              <label className="block font-medium text-gst-ink mb-1">
                Bank Loan %
              </label>
              <input
                type="number"
                value={rulesDraft.loanPct}
                onChange={(e) =>
                  setRulesDraft({ ...rulesDraft, loanPct: e.target.value })
                }
                className="w-full rounded-lg border border-gst-border px-3 py-2"
              />
            </div>
            <div>
              <label className="block font-medium text-gst-ink mb-1">
                First Bank Release (% of Loan)
              </label>
              <input
                type="number"
                value={rulesDraft.firstTranchePct}
                onChange={(e) =>
                  setRulesDraft({ ...rulesDraft, firstTranchePct: e.target.value })
                }
                className="w-full rounded-lg border border-gst-border px-3 py-2"
              />
            </div>
            <div>
              <label className="block font-medium text-gst-ink mb-1">
                Final Bank Release (% of Loan)
              </label>
              <input
                type="number"
                value={rulesDraft.finalTranchePct}
                onChange={(e) =>
                  setRulesDraft({ ...rulesDraft, finalTranchePct: e.target.value })
                }
                className="w-full rounded-lg border border-gst-border px-3 py-2"
              />
            </div>
          </div>

          <div className="flex items-center justify-between pt-2">
            <button
              type="button"
              onClick={() => {
                updatePaymentRules(DEFAULT_PAYMENT_RULES);
                setRulesModalOpen(false);
              }}
              className="px-3 py-1.5 rounded-lg bg-gst-primary hover:bg-gst-deep text-gst-on-primary font-medium cursor-pointer"
            >
              Restore 10/90 Defaults
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-gst-primary hover:bg-gst-deep text-gst-on-primary font-medium cursor-pointer"
            >
              Apply Rules
            </button>
          </div>
        </form>
      </Modal>

      <QuotationModal
        open={Boolean(quotationTarget)}
        onClose={() => setQuotationTarget(null)}
        payment={quotationTarget?.payment ?? null}
        lead={
          quotationTarget
            ? leads.find((l) => l.id === quotationTarget.payment.leadId)
            : undefined
        }
        project={
          quotationTarget
            ? projects.find((pr) => pr.leadId === quotationTarget.payment.leadId)
            : undefined
        }
        rules={paymentRules}
        sequenceIndex={quotationTarget?.sequenceIndex ?? 1}
        onDownloaded={(format, filename) => {
          showToast(
            `${format.toUpperCase()} quotation "${filename}" downloaded.`
          );
        }}
      />

      <InvoiceModal
        open={Boolean(invoiceTarget)}
        onClose={() => setInvoiceTarget(null)}
        payment={invoiceTarget?.payment ?? null}
        lead={
          invoiceTarget
            ? leads.find((l) => l.id === invoiceTarget.payment.leadId)
            : undefined
        }
        project={
          invoiceTarget
            ? projects.find((pr) => pr.leadId === invoiceTarget.payment.leadId)
            : undefined
        }
        sequenceIndex={invoiceTarget?.sequenceIndex ?? 1}
        onDownloaded={(format, filename) => {
          showToast(
            `${format.toUpperCase()} tax invoice "${filename}" downloaded.`
          );
        }}
      />

      <AnnexureModal
        open={Boolean(annexureTarget)}
        initialType={annexureTarget?.type ?? 'A1'}
        onClose={() => setAnnexureTarget(null)}
        payment={annexureTarget?.payment ?? null}
        lead={
          annexureTarget
            ? leads.find((l) => l.id === annexureTarget.payment.leadId)
            : undefined
        }
        project={
          annexureTarget
            ? projects.find((pr) => pr.leadId === annexureTarget.payment.leadId)
            : undefined
        }
        onDownloaded={(type, format, filename) => {
          showToast(
            `${type} ${format.toUpperCase()} "${filename}" downloaded.`
          );
        }}
      />
    </div>
  );
}

function SummaryBox({
  label,
  value,
  sub,
  highlight = 'default',
}: {
  label: string;
  value: string;
  sub: string;
  highlight?: 'default' | 'green' | 'error';
}) {
  return (
    <div className="rounded-lg bg-gst-surface border border-gst-border p-2.5">
      <div className="text-[10px] text-gst-muted">{label}</div>
      <div
        className={`text-sm font-semibold mt-0.5 ${
          highlight === 'error'
            ? 'text-gst-error-text'
            : highlight === 'green'
            ? 'text-gst-figure'
            : 'text-gst-forest'
        }`}
      >
        {value}
      </div>
      <div className="text-[10px] text-gst-muted mt-0.5">{sub}</div>
    </div>
  );
}
