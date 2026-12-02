'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileText,
  Printer,
  RotateCcw,
  Save,
} from 'lucide-react';
import { Modal } from '@/components/common/ui';
import {
  deleteCloudDraftById,
  fetchCloudDraftById,
  saveCloudDraftById,
} from '@/lib/cloud/client-drafts';
import {
  ABOUT_BULLETS,
  buildInitialQuotationDraft,
  COMPANY_INFO,
  computeQuotation,
  formatQuotationDateDDMMYYYY,
  getTermsPreset,
  type QuotationDraft,
  type QuotationTermsPreset,
} from '@/lib/quotations/quotation-model';
import {
  archiveQuotationPdfToCloud,
  downloadQuotationDocx,
  downloadQuotationPdf,
} from '@/lib/quotations/quotation-exporters';
import { formatINR } from '@/lib/utils';
import type { Lead, Payment, PaymentRulesConfig, Project } from '@/types';

interface QuotationModalProps {
  open: boolean;
  onClose: () => void;
  payment: Payment | null;
  lead?: Lead;
  project?: Project;
  rules: PaymentRulesConfig;
  sequenceIndex: number;
  onDownloaded?: (format: 'pdf' | 'docx', filename: string) => void;
}

const QUOTATION_BANK_PRESETS = [
  {
    id: 'bob-0024',
    label: 'BOB Bhimadole — 59470400000024',
    bankAccountName: 'M/s GRACE HOME NEEDS',
    bankName: 'Bank Of Baroda',
    bankBranch: 'Bhimadole Branch',
    bankAccountNo: '59470400000024',
    bankIfsc: 'BARB0BHIMAD',
  },
  {
    id: 'bob-0190',
    label: 'BOB Bhimadole — 59470200000190',
    bankAccountName: 'M/s GRACE HOME NEEDS',
    bankName: 'Bank Of Baroda',
    bankBranch: 'Bhimadole Branch',
    bankAccountNo: '59470200000190',
    bankIfsc: 'BARB0BHIMAD',
  },
] as const;

export function QuotationModal({
  open,
  onClose,
  payment,
  lead,
  project,
  rules,
  sequenceIndex,
  onDownloaded,
}: QuotationModalProps) {
  const [draft, setDraft] = useState<QuotationDraft | null>(null);
  const [exportingFormat, setExportingFormat] = useState<'pdf' | 'docx' | null>(
    null
  );
  const [editorTab, setEditorTab] = useState<'customer' | 'system' | 'commercial'>(
    'customer'
  );
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const skipCloudSaveRef = useRef(true);
  const dirtyRef = useRef(false);
  const lastDraftRef = useRef<{ paymentId: string; draft: QuotationDraft } | null>(null);

  const DRAFT_KEY = 'grace_solar_quotation_drafts_v1';

  useEffect(() => {
    let active = true;
    if (open && payment) {
      skipCloudSaveRef.current = true;
      dirtyRef.current = false;
      let restored: QuotationDraft | null = null;
      try {
        const raw = window.localStorage.getItem(DRAFT_KEY);
        if (raw) {
          const map = JSON.parse(raw) as Record<string, QuotationDraft>;
          if (map[payment.id]) {
            restored = map[payment.id];
          }
        }
      } catch {
        // Ignore corrupt local draft storage
      }
      const base = buildInitialQuotationDraft({
        payment,
        lead,
        project,
        rules,
        sequenceIndex,
      });
      setDraft(restored ? { ...base, ...restored } : base);
      setSavedAt(restored ? 'Loading cloud draft...' : null);
      setEditorTab('customer');
      setExportingFormat(null);

      void fetchCloudDraftById<Partial<QuotationDraft>>('quotation', payment.id).then((cloudDraft) => {
        if (!active) return;
        skipCloudSaveRef.current = true;
        dirtyRef.current = false;
        if (cloudDraft) {
          const merged = { ...base, ...cloudDraft };
          setDraft(merged);
          try {
            const raw = window.localStorage.getItem(DRAFT_KEY);
            const map = raw ? (JSON.parse(raw) as Record<string, QuotationDraft>) : {};
            map[payment.id] = merged;
            window.localStorage.setItem(DRAFT_KEY, JSON.stringify(map));
          } catch {
            // Ignore storage quota errors
          }
          setSavedAt('Synced from Supabase cloud');
        } else {
          // Cloud is authoritative: remove stale local draft if not in cloud
          setDraft(base);
          try {
            const raw = window.localStorage.getItem(DRAFT_KEY);
            if (raw) {
              const map = JSON.parse(raw) as Record<string, QuotationDraft>;
              if (map[payment.id]) {
                delete map[payment.id];
                window.localStorage.setItem(DRAFT_KEY, JSON.stringify(map));
              }
            }
          } catch {
            // Ignore
          }
          setSavedAt(null);
        }
      });
    } else if (!open) {
      if (dirtyRef.current && lastDraftRef.current) {
        const { paymentId: prevId, draft: prevDraft } = lastDraftRef.current;
        dirtyRef.current = false;
        void saveCloudDraftById('quotation', prevId, prevDraft);
        void archiveQuotationPdfToCloud(prevDraft, computeQuotation(prevDraft)).catch(
          () => false
        );
      }
      setDraft(null);
    }
    return () => {
      active = false;
    };
  }, [open, payment, lead, project, rules, sequenceIndex]);

  useEffect(() => {
    if (!open || !payment || !draft) return;
    lastDraftRef.current = { paymentId: payment.id, draft };
    try {
      const raw = window.localStorage.getItem(DRAFT_KEY);
      const map = raw ? (JSON.parse(raw) as Record<string, QuotationDraft>) : {};
      map[payment.id] = draft;
      window.localStorage.setItem(DRAFT_KEY, JSON.stringify(map));
    } catch {
      // Ignore storage quota errors
    }
    if (skipCloudSaveRef.current) {
      skipCloudSaveRef.current = false;
      return;
    }
    dirtyRef.current = true;
    const timer = setTimeout(() => {
      void saveCloudDraftById('quotation', payment.id, draft).then((ok) => {
        if (ok) {
          setSavedAt(
            `Cloud synced ${new Date().toLocaleTimeString('en-IN', {
              hour: '2-digit',
              minute: '2-digit',
            })}`
          );
        }
      });
    }, 500);
    return () => clearTimeout(timer);
  }, [open, payment, draft]);

  const handleManualSaveDraft = async () => {
    if (!payment || !draft) return;
    try {
      const raw = window.localStorage.getItem(DRAFT_KEY);
      const map = raw ? (JSON.parse(raw) as Record<string, QuotationDraft>) : {};
      map[payment.id] = draft;
      window.localStorage.setItem(DRAFT_KEY, JSON.stringify(map));
    } catch {
      // Ignore storage errors
    }
    setSavedAt('Saving draft & PDF to cloud...');
    const [draftOk, pdfOk] = await Promise.all([
      saveCloudDraftById('quotation', payment.id, draft),
      archiveQuotationPdfToCloud(draft, computeQuotation(draft)).catch(() => false),
    ]);
    if (draftOk && pdfOk) {
      dirtyRef.current = false;
    }
    const timeStr = new Date().toLocaleTimeString('en-IN', {
      hour: '2-digit',
      minute: '2-digit',
    });
    setSavedAt(
      draftOk && pdfOk
        ? `Saved draft & PDF to cloud at ${timeStr}`
        : draftOk
          ? `Saved draft to cloud at ${timeStr}`
          : `Saved locally at ${timeStr}`
    );
  };

  const handleResetDraft = () => {
    if (!payment) return;
    skipCloudSaveRef.current = true;
    try {
      const raw = window.localStorage.getItem(DRAFT_KEY);
      if (raw) {
        const map = JSON.parse(raw) as Record<string, QuotationDraft>;
        delete map[payment.id];
        window.localStorage.setItem(DRAFT_KEY, JSON.stringify(map));
      }
    } catch {
      // Ignore
    }
    void deleteCloudDraftById('quotation', payment.id);
    setDraft(
      buildInitialQuotationDraft({
        payment,
        lead,
        project,
        rules,
        sequenceIndex,
      })
    );
    setSavedAt('Reset to account defaults');
  };

  const computed = useMemo(() => {
    if (!draft) return null;
    return computeQuotation(draft);
  }, [draft]);

  if (!open || !payment || !draft || !computed) return null;

  const handleDownload = async (format: 'pdf' | 'docx') => {
    setExportingFormat(format);
    try {
      const filename =
        format === 'pdf'
          ? await downloadQuotationPdf(draft, computed)
          : await downloadQuotationDocx(draft, computed);
      onDownloaded?.(format, filename);
    } finally {
      setExportingFormat(null);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`Quotation Builder & Live Preview — ${draft.customerName}`}
      maxWidth="max-w-7xl"
    >
      <div className="flex flex-col h-[78vh] -m-6">
        {/* Main Two-Column Body */}
        <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 min-h-0 overflow-hidden">
          {/* LEFT: Form / Manual Input Completion */}
          <div className="lg:col-span-5 border-b lg:border-b-0 lg:border-r border-gst-border flex flex-col min-h-0 bg-gst-canvas">
            {/* Missing Fields Indicator */}
            {computed.missingFields.length > 0 ? (
              <div className="px-4 py-2.5 bg-amber-500/10 border-b border-amber-500/30 flex items-start gap-2 text-xs">
                <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                <div>
                  <span className="font-semibold text-amber-600">
                    Missing / Recommended Details:{' '}
                  </span>
                  <span className="text-gst-ink">
                    {computed.missingFields.join(', ')}. Enter them below before
                    downloading.
                  </span>
                </div>
              </div>
            ) : (
              <div className="px-4 py-2 bg-gst-light/60 border-b border-gst-border flex items-center gap-2 text-xs text-gst-forest">
                <CheckCircle2 className="w-4 h-4 text-gst-primary shrink-0" />
                <span>All customer &amp; quotation details ready for export.</span>
              </div>
            )}

            {/* Compact Tab Bar */}
            <div className="flex border-b border-gst-border bg-gst-surface px-3 pt-2 gap-1 shrink-0">
              {(
                [
                  { id: 'customer', label: 'Customer & Doc' },
                  { id: 'commercial', label: 'Pricing & GST' },
                  { id: 'system', label: 'BOM & Terms' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setEditorTab(tab.id)}
                  className={`px-3 py-2 text-xs font-semibold rounded-t-lg border-b-2 transition-colors cursor-pointer ${
                    editorTab === tab.id
                      ? 'border-gst-primary text-gst-primary bg-gst-canvas'
                      : 'border-transparent text-gst-muted hover:text-gst-ink'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {/* Scrollable Editor Controls */}
            <div className="flex-1 overflow-y-auto p-4 space-y-3.5 text-xs">
              {editorTab === 'customer' && (
                <>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-medium text-gst-ink mb-1">
                        Quotation No.
                      </label>
                      <input
                        type="text"
                        value={draft.quotationNo}
                        onChange={(e) =>
                          setDraft({ ...draft, quotationNo: e.target.value })
                        }
                        className="w-full rounded-lg border border-gst-border bg-gst-surface px-2.5 py-1.5 text-xs text-gst-ink"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-gst-ink mb-1">
                        Quotation Date
                      </label>
                      <input
                        type="date"
                        value={draft.quotationDate}
                        onChange={(e) =>
                          setDraft({ ...draft, quotationDate: e.target.value })
                        }
                        className="w-full rounded-lg border border-gst-border bg-gst-surface px-2.5 py-1.5 text-xs text-gst-ink"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-medium text-gst-ink mb-1">
                      Customer Name
                    </label>
                    <input
                      type="text"
                      value={draft.customerName}
                      onChange={(e) =>
                        setDraft({ ...draft, customerName: e.target.value })
                      }
                      className="w-full rounded-lg border border-gst-border bg-gst-surface px-2.5 py-1.5 text-xs text-gst-ink"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-medium text-gst-ink mb-1">
                      Full Site Address
                    </label>
                    <textarea
                      rows={2}
                      value={draft.address}
                      onChange={(e) =>
                        setDraft({ ...draft, address: e.target.value })
                      }
                      placeholder="Door No., Street, Village/Town, District, AP - PIN"
                      className="w-full rounded-lg border border-gst-border bg-gst-surface px-2.5 py-1.5 text-xs text-gst-ink"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-medium text-gst-ink mb-1">
                        Contact Phone
                      </label>
                      <input
                        type="text"
                        value={draft.contactNo}
                        onChange={(e) =>
                          setDraft({ ...draft, contactNo: e.target.value })
                        }
                        placeholder="10-digit mobile"
                        className="w-full rounded-lg border border-gst-border bg-gst-surface px-2.5 py-1.5 text-xs text-gst-ink"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-gst-ink mb-1">
                        APEPDCL Service No.
                      </label>
                      <input
                        type="text"
                        value={draft.serviceNo}
                        onChange={(e) =>
                          setDraft({ ...draft, serviceNo: e.target.value })
                        }
                        placeholder="e.g. 1516834025000439"
                        className="w-full rounded-lg border border-gst-border bg-gst-surface px-2.5 py-1.5 text-xs text-gst-ink"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-medium text-gst-ink mb-1">
                        Customer Type
                      </label>
                      <select
                        value={draft.customerType}
                        onChange={(e) =>
                          setDraft({
                            ...draft,
                            customerType: e.target.value as
                              | 'Residential'
                              | 'Commercial',
                          })
                        }
                        className="w-full rounded-lg border border-gst-border bg-gst-surface px-2.5 py-1.5 text-xs text-gst-ink"
                      >
                        <option value="Residential">Residential</option>
                        <option value="Commercial">Commercial / B2B</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-gst-ink mb-1">
                        Customer GSTIN
                      </label>
                      <input
                        type="text"
                        value={draft.customerGstin}
                        onChange={(e) =>
                          setDraft({ ...draft, customerGstin: e.target.value })
                        }
                        placeholder="URP or 15-digit GSTIN"
                        className="w-full rounded-lg border border-gst-border bg-gst-surface px-2.5 py-1.5 text-xs text-gst-ink"
                      />
                    </div>
                  </div>
                </>
              )}

              {editorTab === 'commercial' && (
                <>
                  <div>
                    <label className="block text-[11px] font-medium text-gst-ink mb-1">
                      Pricing Calculation Mode
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          setDraft({ ...draft, pricingMode: 'from_contract' })
                        }
                        className={`px-2.5 py-2 rounded-lg border text-left cursor-pointer ${
                          draft.pricingMode === 'from_contract'
                            ? 'border-gst-primary bg-gst-primary text-gst-on-primary font-semibold'
                            : 'border-gst-border bg-gst-surface text-gst-ink'
                        }`}
                      >
                        Contract Total (Reverse GST)
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setDraft({ ...draft, pricingMode: 'from_base' })
                        }
                        className={`px-2.5 py-2 rounded-lg border text-left cursor-pointer ${
                          draft.pricingMode === 'from_base'
                            ? 'border-gst-primary bg-gst-primary text-gst-on-primary font-semibold'
                            : 'border-gst-border bg-gst-surface text-gst-ink'
                        }`}
                      >
                        ₹/Watt Base Rate + GST
                      </button>
                    </div>
                  </div>

                  {draft.pricingMode === 'from_contract' ? (
                    <div>
                      <label className="block text-[11px] font-medium text-gst-ink mb-1">
                        All-Inclusive Project Value (INR)
                      </label>
                      <input
                        type="number"
                        min={0}
                        step={500}
                        value={draft.contractTotalInput}
                        onChange={(e) =>
                          setDraft({
                            ...draft,
                            contractTotalInput: Number(e.target.value) || 0,
                          })
                        }
                        className="w-full rounded-lg border border-gst-border bg-gst-surface px-2.5 py-1.5 text-xs font-semibold text-gst-ink"
                      />
                    </div>
                  ) : (
                    <div>
                      <label className="block text-[11px] font-medium text-gst-ink mb-1">
                        Base Rate per Watt (INR / Wp, pre-GST)
                      </label>
                      <input
                        type="number"
                        min={1}
                        step={0.5}
                        value={draft.ratePerWattInput}
                        onChange={(e) =>
                          setDraft({
                            ...draft,
                            ratePerWattInput: Number(e.target.value) || 0,
                          })
                        }
                        className="w-full rounded-lg border border-gst-border bg-gst-surface px-2.5 py-1.5 text-xs font-semibold text-gst-ink"
                      />
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-medium text-gst-ink mb-1">
                        5% GST Portion (Bank / SRTPV %)
                      </label>
                      <div className="flex gap-1.5">
                        <input
                          type="number"
                          min={0}
                          max={100}
                          value={draft.bankCoveragePct}
                          onChange={(e) =>
                            setDraft({
                              ...draft,
                              bankCoveragePct: Math.min(
                                100,
                                Math.max(0, Number(e.target.value) || 0)
                              ),
                            })
                          }
                          className="w-full rounded-lg border border-gst-border bg-gst-surface px-2.5 py-1.5 text-xs text-gst-ink"
                        />
                        <button
                          type="button"
                          onClick={() => setDraft({ ...draft, bankCoveragePct: 90 })}
                          className="px-2 py-1 rounded border border-gst-border bg-gst-surface text-[10px] font-semibold text-gst-ink hover:bg-gst-light cursor-pointer"
                        >
                          90%
                        </button>
                        <button
                          type="button"
                          onClick={() => setDraft({ ...draft, bankCoveragePct: 0 })}
                          className="px-2 py-1 rounded border border-gst-border bg-gst-surface text-[10px] font-semibold text-gst-ink hover:bg-gst-light cursor-pointer"
                        >
                          0%
                        </button>
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] font-medium text-gst-ink mb-1">
                        Insurance Borne By
                      </label>
                      <select
                        value={draft.insuranceBorneBy}
                        onChange={(e) =>
                          setDraft({
                            ...draft,
                            insuranceBorneBy: e.target.value as
                              | 'Company'
                              | 'Customer',
                          })
                        }
                        className="w-full rounded-lg border border-gst-border bg-gst-surface px-2.5 py-1.5 text-xs text-gst-ink"
                      >
                        <option value="Company">Company (Included)</option>
                        <option value="Customer">Customer (+0.4% added)</option>
                      </select>
                    </div>
                  </div>

                  <div className="rounded-xl border border-gst-border bg-gst-surface p-3 space-y-1.5 text-[11px]">
                    <div className="flex justify-between">
                      <span className="text-gst-muted">
                        Capacity ({draft.panelCount} × {draft.panelWatts}W)
                      </span>
                      <span className="font-semibold text-gst-ink">
                        {computed.capacityKw} kWp ({computed.totalWatts} W)
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-gst-muted">
                        Base Cost (@ ₹{computed.ratePerWatt.toFixed(2)}/W)
                      </span>
                      <span className="font-semibold text-gst-ink">
                        {formatINR(computed.baseCost)}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-gst-muted">
                        GST 5% (on {computed.bankCoveragePct}%) + 18% (on{' '}
                        {computed.individualPct}%)
                      </span>
                      <span className="font-semibold text-gst-ink">
                        {formatINR(computed.gstAt5Pct)} +{' '}
                        {formatINR(computed.gstAt18Pct)} ={' '}
                        {formatINR(computed.totalGst)}
                      </span>
                    </div>
                    <div className="flex justify-between border-t border-gst-border pt-1.5">
                      <span className="font-bold text-gst-forest">
                        Grand Total (Eff. {computed.effectiveGstPct.toFixed(1)}% GST)
                      </span>
                      <span className="font-bold text-gst-primary">
                        {formatINR(computed.grandTotal)}
                      </span>
                    </div>
                  </div>

                  <div className="rounded-lg border border-gst-border bg-gst-surface p-3 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <label className="text-[11px] font-semibold text-gst-forest">
                        Bank Account Details (Preset + Manual)
                      </label>
                      <select
                        aria-label="Bank account preset"
                        value={
                          QUOTATION_BANK_PRESETS.find(
                            (p) => p.bankAccountNo === draft.bankAccountNo
                          )?.id || 'custom'
                        }
                        onChange={(e) => {
                          const preset = QUOTATION_BANK_PRESETS.find(
                            (p) => p.id === e.target.value
                          );
                          if (preset) {
                            setDraft({
                              ...draft,
                              bankAccountName: preset.bankAccountName,
                              bankName: preset.bankName,
                              bankBranch: preset.bankBranch,
                              bankAccountNo: preset.bankAccountNo,
                              bankIfsc: preset.bankIfsc,
                            });
                          }
                        }}
                        className="rounded-lg border border-gst-border bg-gst-canvas px-2 py-1 text-[11px] text-gst-ink"
                      >
                        {QUOTATION_BANK_PRESETS.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.label}
                          </option>
                        ))}
                        <option value="custom">Custom / Manual Entry</option>
                      </select>
                    </div>
                    <div className="grid grid-cols-2 gap-2.5">
                      <div className="col-span-2">
                        <label className="block text-[10px] font-medium text-gst-muted mb-0.5">
                          Account Holder Name
                        </label>
                        <input
                          type="text"
                          value={draft.bankAccountName}
                          onChange={(e) =>
                            setDraft({ ...draft, bankAccountName: e.target.value })
                          }
                          placeholder="e.g., M/s GRACE HOME NEEDS"
                          className="w-full rounded-lg border border-gst-border bg-gst-canvas px-2.5 py-1.5 text-xs text-gst-ink"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-medium text-gst-muted mb-0.5">
                          Bank Name
                        </label>
                        <input
                          type="text"
                          value={draft.bankName}
                          onChange={(e) =>
                            setDraft({ ...draft, bankName: e.target.value })
                          }
                          placeholder="e.g., Bank Of Baroda"
                          className="w-full rounded-lg border border-gst-border bg-gst-canvas px-2.5 py-1.5 text-xs text-gst-ink"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-medium text-gst-muted mb-0.5">
                          Bank Branch
                        </label>
                        <input
                          type="text"
                          value={draft.bankBranch}
                          onChange={(e) =>
                            setDraft({ ...draft, bankBranch: e.target.value })
                          }
                          placeholder="e.g., Bhimadole Branch"
                          className="w-full rounded-lg border border-gst-border bg-gst-canvas px-2.5 py-1.5 text-xs text-gst-ink"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-medium text-gst-muted mb-0.5">
                          Account Number
                        </label>
                        <input
                          type="text"
                          value={draft.bankAccountNo}
                          onChange={(e) =>
                            setDraft({ ...draft, bankAccountNo: e.target.value })
                          }
                          placeholder="Account Number"
                          className="w-full rounded-lg border border-gst-border bg-gst-canvas px-2.5 py-1.5 text-xs text-gst-ink"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-medium text-gst-muted mb-0.5">
                          IFSC Code
                        </label>
                        <input
                          type="text"
                          value={draft.bankIfsc}
                          onChange={(e) =>
                            setDraft({ ...draft, bankIfsc: e.target.value.toUpperCase() })
                          }
                          placeholder="e.g., BARB0BHIMAD"
                          className="w-full rounded-lg border border-gst-border bg-gst-canvas px-2.5 py-1.5 text-xs text-gst-ink"
                        />
                      </div>
                    </div>
                  </div>
                </>
              )}

              {editorTab === 'system' && (
                <>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-medium text-gst-ink mb-1">
                        Panel Brand
                      </label>
                      <input
                        type="text"
                        value={draft.panelBrand}
                        onChange={(e) =>
                          setDraft({ ...draft, panelBrand: e.target.value })
                        }
                        className="w-full rounded-lg border border-gst-border bg-gst-surface px-2.5 py-1.5 text-xs text-gst-ink"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-gst-ink mb-1">
                        Panel Model / Spec
                      </label>
                      <input
                        type="text"
                        value={draft.panelModel}
                        onChange={(e) =>
                          setDraft({ ...draft, panelModel: e.target.value })
                        }
                        className="w-full rounded-lg border border-gst-border bg-gst-surface px-2.5 py-1.5 text-xs text-gst-ink"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-medium text-gst-ink mb-1">
                        Wattage per Panel (Wp)
                      </label>
                      <input
                        type="number"
                        min={100}
                        value={draft.panelWatts}
                        onChange={(e) =>
                          setDraft({
                            ...draft,
                            panelWatts: Math.max(100, Number(e.target.value) || 585),
                          })
                        }
                        className="w-full rounded-lg border border-gst-border bg-gst-surface px-2.5 py-1.5 text-xs text-gst-ink"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-gst-ink mb-1">
                        Number of Panels (Qty)
                      </label>
                      <input
                        type="number"
                        min={1}
                        value={draft.panelCount}
                        onChange={(e) =>
                          setDraft({
                            ...draft,
                            panelCount: Math.max(1, Number(e.target.value) || 1),
                          })
                        }
                        className="w-full rounded-lg border border-gst-border bg-gst-surface px-2.5 py-1.5 text-xs text-gst-ink"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-medium text-gst-ink mb-1">
                      Inverter Specification
                    </label>
                    <input
                      type="text"
                      value={draft.inverterSpec}
                      onChange={(e) =>
                        setDraft({ ...draft, inverterSpec: e.target.value })
                      }
                      className="w-full rounded-lg border border-gst-border bg-gst-surface px-2.5 py-1.5 text-xs text-gst-ink"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-medium text-gst-ink mb-1">
                      Mounting Structure Lines (1 per line)
                    </label>
                    <textarea
                      rows={2}
                      value={draft.structureDetails.join('\n')}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          structureDetails: e.target.value
                            .split('\n')
                            .filter(Boolean),
                        })
                      }
                      className="w-full rounded-lg border border-gst-border bg-gst-surface px-2.5 py-1.5 text-xs text-gst-ink"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-medium text-gst-ink mb-1">
                      Terms Preset
                    </label>
                    <select
                      value={draft.termsPreset}
                      onChange={(e) => {
                        const preset = e.target.value as QuotationTermsPreset;
                        setDraft({
                          ...draft,
                          termsPreset: preset,
                          termsLines: getTermsPreset(preset),
                        });
                      }}
                      className="w-full rounded-lg border border-gst-border bg-gst-surface px-2.5 py-1.5 text-xs text-gst-ink"
                    >
                      <option value="loan_residential">
                        Residential — Bank Loan (90% Bank / 10% Self)
                      </option>
                      <option value="self_residential">
                        Residential — Self-Funded (50% / 40% / 10%)
                      </option>
                      <option value="commercial_50_40_10">
                        Commercial / B2B (50% / 40% / 10% + GST)
                      </option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-medium text-gst-ink mb-1">
                      Terms &amp; Conditions (1 per line)
                    </label>
                    <textarea
                      rows={4}
                      value={draft.termsLines.join('\n')}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          termsLines: e.target.value.split('\n').filter(Boolean),
                        })
                      }
                      className="w-full rounded-lg border border-gst-border bg-gst-surface px-2.5 py-1.5 text-xs text-gst-ink"
                    />
                  </div>
                </>
              )}
            </div>
          </div>

          {/* RIGHT: Live 3-Page Corporate A4 Preview on Centered Letterhead */}
          <div className="lg:col-span-7 overflow-y-auto bg-slate-200/80 p-4 sm:p-6 space-y-6">
            {/* ==================== PAGE 1 ==================== */}
            <div className="mx-auto max-w-[740px] bg-white text-slate-900 shadow-lg border border-slate-300 rounded-sm px-8 py-7 text-[11.5px] leading-relaxed font-sans">
              {/* Centered Letterhead */}
              <div className="text-center pb-3.5 border-b-2 border-slate-800">
                <img
                  src="/letterhead-logo.png"
                  alt="Grace Solar Tech"
                  className="w-16 h-14 object-contain mx-auto mb-1.5"
                />
                <div className="text-xl font-extrabold tracking-wide text-[#034286]">
                  {COMPANY_INFO.name}
                </div>
                <div className="text-[11px] font-semibold text-slate-700 mt-0.5">
                  {COMPANY_INFO.tagline}
                </div>
                <div className="text-[10.5px] text-slate-500 mt-0.5">
                  {COMPANY_INFO.address}
                </div>
                <div className="text-[10.5px] font-semibold text-slate-700 mt-1">
                  {COMPANY_INFO.legalEntity} &nbsp;•&nbsp; GSTIN:{' '}
                  {COMPANY_INFO.gstin} &nbsp;•&nbsp; PAN: {COMPANY_INFO.pan}{' '}
                  &nbsp;•&nbsp; State: {COMPANY_INFO.stateName} (Code{' '}
                  {COMPANY_INFO.stateCode})
                </div>
                <div className="text-[10.5px] font-bold text-[#034286] mt-0.5">
                  Branches: {COMPANY_INFO.branchesLine}
                </div>
              </div>

              {/* Main Document Title */}
              <div className="mt-4 text-center">
                <div className="text-sm font-bold tracking-wide text-slate-900 uppercase">
                  {draft.proposalTitle}
                </div>
              </div>

              {/* Quotation Meta Bar */}
              <div className="flex items-center justify-between text-[11px] font-semibold text-slate-800 mt-3 pb-2 border-b border-slate-300">
                <span>Quotation No: {draft.quotationNo}</span>
                <span>
                  Date: {formatQuotationDateDDMMYYYY(draft.quotationDate)}
                </span>
              </div>

              {/* 1. Customer & Consumer Details */}
              <div className="mt-4">
                <div className="text-xs font-bold text-slate-900 border-b border-slate-700 pb-0.5 mb-2">
                  1. CUSTOMER &amp; CONSUMER DETAILS
                </div>
                <table className="w-full border-collapse border border-slate-300 text-[11px]">
                  <tbody>
                    <tr>
                      <td className="w-44 bg-slate-50 font-semibold px-2.5 py-1.5 border border-slate-300 text-slate-800">
                        Customer / Entity Name
                      </td>
                      <td className="px-2.5 py-1.5 border border-slate-300 font-semibold text-slate-900">
                        {draft.customerName || '—'}
                      </td>
                    </tr>
                    <tr>
                      <td className="bg-slate-50 font-semibold px-2.5 py-1.5 border border-slate-300 text-slate-800">
                        Site Address
                      </td>
                      <td className="px-2.5 py-1.5 border border-slate-300">
                        {draft.address || '—'}
                      </td>
                    </tr>
                    <tr>
                      <td className="bg-slate-50 font-semibold px-2.5 py-1.5 border border-slate-300 text-slate-800">
                        Contact Number
                      </td>
                      <td className="px-2.5 py-1.5 border border-slate-300">
                        {draft.contactNo || '—'}
                      </td>
                    </tr>
                    <tr>
                      <td className="bg-slate-50 font-semibold px-2.5 py-1.5 border border-slate-300 text-slate-800">
                        Electricity Service No.
                      </td>
                      <td className="px-2.5 py-1.5 border border-slate-300">
                        {draft.serviceNo || 'To be updated'}
                      </td>
                    </tr>
                    <tr>
                      <td className="bg-slate-50 font-semibold px-2.5 py-1.5 border border-slate-300 text-slate-800">
                        Category &amp; GSTIN
                      </td>
                      <td className="px-2.5 py-1.5 border border-slate-300">
                        {draft.customerType} &nbsp;|&nbsp; GSTIN:{' '}
                        {draft.customerGstin || 'URP'}
                      </td>
                    </tr>
                    <tr>
                      <td className="bg-slate-50 font-semibold px-2.5 py-1.5 border border-slate-300 text-slate-800">
                        Executing Branch
                      </td>
                      <td className="px-2.5 py-1.5 border border-slate-300">
                        {draft.branch}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>

              {/* 2. System Overview */}
              <div className="mt-4">
                <div className="text-xs font-bold text-slate-900 border-b border-slate-700 pb-0.5 mb-2">
                  2. SYSTEM OVERVIEW
                </div>
                <table className="w-full border-collapse border border-slate-300 text-[11px]">
                  <thead>
                    <tr className="bg-slate-100 text-slate-900">
                      <th className="text-left px-2.5 py-1.5 border border-slate-300 font-bold">
                        PROPOSED SYSTEM CAPACITY
                      </th>
                      <th className="text-left px-2.5 py-1.5 border border-slate-300 font-bold">
                        ALL-INCLUSIVE CONTRACT VALUE
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td className="px-2.5 py-2 border border-slate-300 font-bold text-slate-900">
                        {computed.capacityKw} kWp ({draft.panelCount} ×{' '}
                        {draft.panelWatts}Wp {draft.panelBrand})
                      </td>
                      <td className="px-2.5 py-2 border border-slate-300 font-bold text-slate-900">
                        {formatINR(computed.grandTotal)} (@ ₹
                        {computed.ratePerWatt.toFixed(2)}/Watt base + GST)
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>

              {/* 3. About Grace Solar Tech */}
              <div className="mt-4">
                <div className="text-xs font-bold text-slate-900 border-b border-slate-700 pb-0.5">
                  3. ABOUT GRACE SOLAR TECH
                </div>
                <div className="text-[10.5px] font-semibold text-slate-500 mt-0.5 mb-1.5">
                  Company Profile, Credentials &amp; Regional Presence
                </div>
                <p className="text-[11px] text-slate-700 mb-1.5">
                  Grace Solar Tech (legal entity: M/s Grace Home Needs) is a
                  full-spectrum solar EPC partner backed by nearly three decades
                  of power sector expertise across Coastal Andhra Pradesh.
                </p>
                <ul className="list-disc list-inside space-y-0.5 text-[10.5px] text-slate-700">
                  {ABOUT_BULLETS.map((bullet, idx) => (
                    <li key={idx}>{bullet}</li>
                  ))}
                </ul>
              </div>

              {/* Page 1 Footer */}
              <div className="mt-5 pt-2 border-t border-slate-300 flex items-center justify-between text-[10px] text-slate-500">
                <div className="flex items-center gap-1.5">
                  <img
                    src="/letterhead-logo.png"
                    alt=""
                    className="w-4 h-4 object-contain"
                  />
                  <span>
                    Mobile: {COMPANY_INFO.mobile} • {COMPANY_INFO.email} •{' '}
                    {COMPANY_INFO.website} • GSTIN: {COMPANY_INFO.gstin}
                  </span>
                </div>
                <span className="font-semibold">Page 1 of 3</span>
              </div>
            </div>

            {/* ==================== PAGE 2 ==================== */}
            <div className="mx-auto max-w-[740px] bg-white text-slate-900 shadow-lg border border-slate-300 rounded-sm px-8 py-7 text-[11.5px] leading-relaxed font-sans">
              {/* Running Logo Header */}
              <div className="flex items-center justify-between pb-2 border-b border-slate-300">
                <div className="flex items-center gap-2.5">
                  <img
                    src="/letterhead-logo.png"
                    alt="Grace Solar Tech"
                    className="w-8 h-7 object-contain"
                  />
                  <div>
                    <div className="text-xs font-bold text-[#034286]">
                      {COMPANY_INFO.name} • {COMPANY_INFO.legalEntity}
                    </div>
                    <div className="text-[10px] text-slate-500">
                      GSTIN: {COMPANY_INFO.gstin} | PAN: {COMPANY_INFO.pan}
                    </div>
                  </div>
                </div>
                <div className="text-right text-[10px] text-slate-600">
                  <div className="font-semibold text-slate-800">
                    Quotation: {draft.quotationNo}
                  </div>
                  <div>Date: {formatQuotationDateDDMMYYYY(draft.quotationDate)}</div>
                </div>
              </div>

              {/* 4. Technical Specification */}
              <div className="mt-4">
                <div className="text-xs font-bold text-slate-900 border-b border-slate-700 pb-0.5">
                  4. TECHNICAL SPECIFICATION
                </div>
                <div className="text-[10.5px] font-semibold text-slate-500 mt-0.5 mb-1.5">
                  Major Equipment, Structural Engineering &amp; Balance of System
                </div>
                <table className="w-full border-collapse border border-slate-300 text-[10.8px]">
                  <thead>
                    <tr className="bg-slate-100 text-slate-900">
                      <th className="w-44 text-left px-2.5 py-1.5 border border-slate-300 font-bold">
                        Component Category
                      </th>
                      <th className="text-left px-2.5 py-1.5 border border-slate-300 font-bold">
                        Detailed Technical Specification
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td className="bg-slate-50 font-semibold px-2.5 py-1.5 border border-slate-300">
                        4.1 Solar PV Modules
                      </td>
                      <td className="px-2.5 py-1.5 border border-slate-300">
                        {draft.panelBrand} {draft.panelModel} — {draft.panelWatts}Wp
                        × {draft.panelCount} Nos. (Total {computed.capacityKw} kWp)
                      </td>
                    </tr>
                    <tr>
                      <td className="bg-slate-50 font-semibold px-2.5 py-1.5 border border-slate-300">
                        4.2 On-Grid Inverter
                      </td>
                      <td className="px-2.5 py-1.5 border border-slate-300">
                        {draft.inverterSpec}
                      </td>
                    </tr>
                    <tr>
                      <td className="bg-slate-50 font-semibold px-2.5 py-1.5 border border-slate-300">
                        4.3 AC / DC Protection
                      </td>
                      <td className="px-2.5 py-1.5 border border-slate-300">
                        {draft.acdbSpec} | {draft.dcdbSpec}
                      </td>
                    </tr>
                    <tr>
                      <td className="bg-slate-50 font-semibold px-2.5 py-1.5 border border-slate-300">
                        4.4 Mounting Structure
                      </td>
                      <td className="px-2.5 py-1.5 border border-slate-300">
                        {draft.structureDetails.join(' • ')}
                      </td>
                    </tr>
                    <tr>
                      <td className="bg-slate-50 font-semibold px-2.5 py-1.5 border border-slate-300">
                        4.5 Cables &amp; Earthing
                      </td>
                      <td className="px-2.5 py-1.5 border border-slate-300">
                        {draft.cablesEarthingDetails.join(' • ')}
                      </td>
                    </tr>
                    <tr>
                      <td className="bg-slate-50 font-semibold px-2.5 py-1.5 border border-slate-300">
                        4.6 Civil Foundations
                      </td>
                      <td className="px-2.5 py-1.5 border border-slate-300">
                        {draft.civilWorkDetails.join(' • ')}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>

              {/* 5. Service, Insurance & Warranty */}
              <div className="mt-4">
                <div className="text-xs font-bold text-slate-900 border-b border-slate-700 pb-0.5 mb-2">
                  5. SERVICE, INSURANCE &amp; WARRANTY
                </div>
                <table className="w-full border-collapse border border-slate-300 text-[10.8px]">
                  <tbody>
                    <tr>
                      <td className="w-44 bg-slate-50 font-semibold px-2.5 py-1.5 border border-slate-300">
                        Preventive Service
                      </td>
                      <td className="px-2.5 py-1.5 border border-slate-300">
                        {draft.serviceCommitment}
                      </td>
                    </tr>
                    <tr>
                      <td className="bg-slate-50 font-semibold px-2.5 py-1.5 border border-slate-300">
                        Natural Calamity Insurance
                      </td>
                      <td className="px-2.5 py-1.5 border border-slate-300">
                        {draft.insuranceBorneBy === 'Customer'
                          ? 'Borne by customer'
                          : 'Covered by company'}{' '}
                        (annual ref. {formatINR(computed.insuranceRefAnnual)}) for
                        Fire, Storms, Hail, Earthquakes &amp; Lightning.
                      </td>
                    </tr>
                    <tr>
                      <td className="bg-slate-50 font-semibold px-2.5 py-1.5 border border-slate-300">
                        Solar Module Warranty
                      </td>
                      <td className="px-2.5 py-1.5 border border-slate-300">
                        {draft.panelWarranty}
                      </td>
                    </tr>
                    <tr>
                      <td className="bg-slate-50 font-semibold px-2.5 py-1.5 border border-slate-300">
                        Inverter Warranty
                      </td>
                      <td className="px-2.5 py-1.5 border border-slate-300">
                        {draft.inverterWarranty}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>

              {/* 6. Commercial Offer & Statutory HSN Split */}
              <div className="mt-4">
                <div className="text-xs font-bold text-slate-900 border-b border-slate-700 pb-0.5">
                  6. COMMERCIAL OFFER &amp; TAX BREAKDOWN
                </div>
                <div className="text-[10.5px] font-semibold text-slate-500 mt-0.5 mb-1.5">
                  Pricing Schedule, Blended GST &amp; HSN Summary
                </div>
                <table className="w-full border-collapse border border-slate-300 text-[10.8px]">
                  <thead>
                    <tr className="bg-slate-100 text-slate-900">
                      <th className="text-left px-2.5 py-1.5 border border-slate-300 font-bold">
                        Particulars
                      </th>
                      <th className="text-right px-2.5 py-1.5 border border-slate-300 font-bold">
                        Amount (INR)
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td className="px-2.5 py-1 border border-slate-300">
                        Base Rate per Watt
                      </td>
                      <td className="px-2.5 py-1 border border-slate-300 text-right">
                        ₹{computed.ratePerWatt.toFixed(2)} / Watt
                      </td>
                    </tr>
                    <tr>
                      <td className="px-2.5 py-1 border border-slate-300">
                        Project Cost (Taxable Base Value)
                      </td>
                      <td className="px-2.5 py-1 border border-slate-300 text-right">
                        {formatINR(computed.baseCost)}
                      </td>
                    </tr>
                    <tr>
                      <td className="px-2.5 py-1 border border-slate-300">
                        GST @ 5% (on {computed.bankCoveragePct}% Equipment / Bank
                        Portion)
                      </td>
                      <td className="px-2.5 py-1 border border-slate-300 text-right">
                        {formatINR(computed.gstAt5Pct)}
                      </td>
                    </tr>
                    <tr>
                      <td className="px-2.5 py-1 border border-slate-300">
                        GST @ 18% (on {computed.individualPct}% Installation /
                        Individual Portion)
                      </td>
                      <td className="px-2.5 py-1 border border-slate-300 text-right">
                        {formatINR(computed.gstAt18Pct)}
                      </td>
                    </tr>
                    <tr>
                      <td className="px-2.5 py-1 border border-slate-300">
                        Insurance ({draft.insuranceBorneBy} Borne)
                      </td>
                      <td className="px-2.5 py-1 border border-slate-300 text-right">
                        {draft.insuranceBorneBy === 'Customer'
                          ? formatINR(computed.insuranceAddedToCustomer)
                          : `${formatINR(computed.insuranceRefAnnual)} (Included)`}
                      </td>
                    </tr>
                    <tr className="bg-slate-100 font-bold text-slate-900">
                      <td className="px-2.5 py-1.5 border border-slate-300">
                        Grand Total (All-Inclusive Contract Value)
                      </td>
                      <td className="px-2.5 py-1.5 border border-slate-300 text-right">
                        {formatINR(computed.grandTotal)}
                      </td>
                    </tr>
                    <tr>
                      <td className="px-2.5 py-1 border border-slate-300 font-semibold">
                        Amount in Words
                      </td>
                      <td className="px-2.5 py-1 border border-slate-300 text-right italic">
                        {computed.grandTotalWords}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>

              {/* Page 2 Footer */}
              <div className="mt-5 pt-2 border-t border-slate-300 flex items-center justify-between text-[10px] text-slate-500">
                <div className="flex items-center gap-1.5">
                  <img
                    src="/letterhead-logo.png"
                    alt=""
                    className="w-4 h-4 object-contain"
                  />
                  <span>
                    Mobile: {COMPANY_INFO.mobile} • {COMPANY_INFO.email} •{' '}
                    {COMPANY_INFO.website} • GSTIN: {COMPANY_INFO.gstin}
                  </span>
                </div>
                <span className="font-semibold">Page 2 of 3</span>
              </div>
            </div>

            {/* ==================== PAGE 3 ==================== */}
            <div className="mx-auto max-w-[740px] bg-white text-slate-900 shadow-lg border border-slate-300 rounded-sm px-8 py-7 text-[11.5px] leading-relaxed font-sans">
              {/* Running Logo Header */}
              <div className="flex items-center justify-between pb-2 border-b border-slate-300">
                <div className="flex items-center gap-2.5">
                  <img
                    src="/letterhead-logo.png"
                    alt="Grace Solar Tech"
                    className="w-8 h-7 object-contain"
                  />
                  <div>
                    <div className="text-xs font-bold text-[#034286]">
                      {COMPANY_INFO.name} • {COMPANY_INFO.legalEntity}
                    </div>
                    <div className="text-[10px] text-slate-500">
                      GSTIN: {COMPANY_INFO.gstin} | PAN: {COMPANY_INFO.pan}
                    </div>
                  </div>
                </div>
                <div className="text-right text-[10px] text-slate-600">
                  <div className="font-semibold text-slate-800">
                    Quotation: {draft.quotationNo}
                  </div>
                  <div>Date: {formatQuotationDateDDMMYYYY(draft.quotationDate)}</div>
                </div>
              </div>

              {/* 7. Terms & Conditions */}
              <div className="mt-4">
                <div className="text-xs font-bold text-slate-900 border-b border-slate-700 pb-0.5 mb-2">
                  7. TERMS &amp; CONDITIONS
                </div>
                <ol className="list-decimal list-inside space-y-1 text-[11px] text-slate-800">
                  {draft.termsLines.map((line, i) => (
                    <li key={i}>{line}</li>
                  ))}
                </ol>
              </div>

              {/* 8. Full Bank Details, GSTIN/PAN & Authorization */}
              <div className="mt-5">
                <div className="text-xs font-bold text-slate-900 border-b border-slate-700 pb-0.5">
                  8. BANK ACCOUNT DETAILS, TAX IDS &amp; AUTHORIZATION
                </div>
                <div className="text-[10.5px] font-semibold text-slate-500 mt-0.5 mb-1.5">
                  For NEFT / RTGS / Cheque Remittance &amp; Official Validation
                </div>
                <table className="w-full border-collapse border border-slate-300 text-[10.8px]">
                  <thead>
                    <tr className="bg-slate-100 text-slate-900">
                      <th className="w-3/5 text-left px-2.5 py-1.5 border border-slate-300 font-bold">
                        Beneficiary Bank &amp; Statutory Tax Details
                      </th>
                      <th className="w-2/5 text-center px-2.5 py-1.5 border border-slate-300 font-bold">
                        Authorized Signatory
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td className="px-2.5 py-2 border border-slate-300 space-y-0.5">
                        <div>
                          <span className="font-semibold">Account Holder:</span>{' '}
                          {draft.bankAccountName}
                        </div>
                        <div>
                          <span className="font-semibold">Bank &amp; Branch:</span>{' '}
                          {draft.bankName}, {draft.bankBranch}
                        </div>
                        <div>
                          <span className="font-semibold">Account Number:</span>{' '}
                          <span className="font-bold">{draft.bankAccountNo}</span>
                        </div>
                        <div>
                          <span className="font-semibold">IFSC Code:</span>{' '}
                          <span className="font-bold">{draft.bankIfsc}</span>
                        </div>
                        <div>
                          <span className="font-semibold">GSTIN:</span>{' '}
                          {COMPANY_INFO.gstin} &nbsp;|&nbsp;{' '}
                          <span className="font-semibold">PAN:</span>{' '}
                          {COMPANY_INFO.pan}
                        </div>
                        <div>
                          <span className="font-semibold">State:</span>{' '}
                          {COMPANY_INFO.stateName} (State Code:{' '}
                          {COMPANY_INFO.stateCode})
                        </div>
                      </td>
                      <td className="px-2.5 py-2 border border-slate-300 text-center align-bottom">
                        <div className="font-semibold text-slate-700">
                          For {COMPANY_INFO.legalEntity}
                        </div>
                        <div className="text-[10px] text-slate-500 mb-6">
                          ({COMPANY_INFO.name})
                        </div>
                        <div className="border-t border-slate-400 pt-1 font-semibold">
                          {COMPANY_INFO.proprietor}
                        </div>
                        <div className="text-[10px] text-slate-500">Proprietor</div>
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>

              {/* Page 3 Footer */}
              <div className="mt-5 pt-2 border-t border-slate-300 flex items-center justify-between text-[10px] text-slate-500">
                <div className="flex items-center gap-1.5">
                  <img
                    src="/letterhead-logo.png"
                    alt=""
                    className="w-4 h-4 object-contain"
                  />
                  <span>
                    Mobile: {COMPANY_INFO.mobile} • {COMPANY_INFO.email} •{' '}
                    {COMPANY_INFO.website} • GSTIN: {COMPANY_INFO.gstin}
                  </span>
                </div>
                <span className="font-semibold">Page 3 of 3</span>
              </div>
            </div>
          </div>
        </div>

        {/* Sticky Bottom Download Action Prompt */}
        <div className="px-6 py-3.5 border-t border-gst-border bg-gst-surface flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2 text-xs text-gst-muted">
            <Printer className="w-4 h-4 text-gst-primary shrink-0" />
            <span>{savedAt || 'Auto-saving draft locally'}</span>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={handleResetDraft}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-gst-border text-xs font-medium text-gst-muted hover:text-gst-ink hover:bg-gst-canvas cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset</span>
            </button>
            <button
              type="button"
              onClick={handleManualSaveDraft}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-gst-border bg-gst-surface text-xs font-semibold text-gst-ink hover:bg-gst-canvas cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              <span>Save Draft</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 rounded-lg border border-gst-border text-xs font-medium text-gst-ink hover:bg-gst-canvas cursor-pointer"
            >
              Close
            </button>
            <button
              type="button"
              disabled={exportingFormat !== null}
              onClick={() => handleDownload('docx')}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-gst-primary bg-gst-surface text-gst-primary hover:bg-gst-light text-xs font-semibold cursor-pointer disabled:opacity-50"
            >
              <FileText className="w-3.5 h-3.5" />
              <span>
                {exportingFormat === 'docx'
                  ? 'Generating DOCX...'
                  : 'Download DOCX (.docx)'}
              </span>
            </button>
            <button
              type="button"
              disabled={exportingFormat !== null}
              onClick={() => handleDownload('pdf')}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-gst-primary hover:bg-gst-deep text-gst-on-primary text-xs font-semibold shadow-sm cursor-pointer disabled:opacity-50"
            >
              <Download className="w-3.5 h-3.5" />
              <span>
                {exportingFormat === 'pdf'
                  ? 'Generating PDF...'
                  : 'Download PDF (.pdf)'}
              </span>
            </button>
          </div>
        </div>
      </div>
    </Modal>
  );
}
