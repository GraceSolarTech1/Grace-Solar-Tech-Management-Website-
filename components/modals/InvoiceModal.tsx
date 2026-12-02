'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Download, FileText, Lock, Plus, RotateCcw, Save, Trash2 } from 'lucide-react';
import { Modal } from '@/components/common/ui';
import { useGraceStore } from '@/lib/repositories/grace-store';
import {
  deleteCloudDraftById,
  fetchCloudDraftById,
  saveCloudDraftById,
} from '@/lib/cloud/client-drafts';
import { COMPANY_INFO } from '@/lib/quotations/quotation-model';
import {
  buildDefaultInvoiceLines,
  buildInitialInvoiceDraft,
  computeInvoice,
  formatInvoiceDateShort,
  type InvoiceDraft,
  type InvoiceTaxType,
} from '@/lib/quotations/invoice-model';
import {
  archiveInvoicePdfToCloud,
  downloadInvoiceDocx,
  downloadInvoicePdf,
} from '@/lib/quotations/invoice-exporters';
import type { Lead, Payment, Project } from '@/types';

interface InvoiceModalProps {
  open: boolean;
  onClose: () => void;
  payment: Payment | null;
  lead?: Lead;
  project?: Project;
  sequenceIndex: number;
  onDownloaded?: (format: 'pdf' | 'docx', filename: string) => void;
}

const INVOICE_BANK_PRESETS = [
  {
    id: 'bob-0024',
    label: 'BOB Bhimadole — 59470400000024',
    bankBranchLine: 'BANK OF BARODA, BHIMADOLE BRANCH.',
    bankAccountName: 'GRACE HOME NEEDS',
    bankAccountNo: '59470400000024',
    bankIfsc: 'BARB0BHIMAD',
  },
  {
    id: 'bob-0190',
    label: 'BOB Bhimadole — 59470200000190',
    bankBranchLine: 'BANK OF BARODA, BHIMADOLE BRANCH.',
    bankAccountName: 'GRACE HOME NEEDS',
    bankAccountNo: '59470200000190',
    bankIfsc: 'BARB0BHIMAD',
  },
] as const;

function fmt(amount: number, decimals = 2): string {
  if (!Number.isFinite(amount)) return '0';
  return new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(amount);
}

export function InvoiceModal({
  open,
  onClose,
  payment,
  lead,
  project,
  sequenceIndex,
  onDownloaded,
}: InvoiceModalProps) {
  const { isAdmin } = useGraceStore();
  const [draft, setDraft] = useState<InvoiceDraft | null>(null);
  const [exportingFormat, setExportingFormat] = useState<'pdf' | 'docx' | null>(
    null
  );
  const [tab, setTab] = useState<'details' | 'items'>('details');
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const skipCloudSaveRef = useRef(true);
  const dirtyRef = useRef(false);
  const lastDraftRef = useRef<{ paymentId: string; draft: InvoiceDraft } | null>(null);

  const DRAFT_KEY = 'grace_solar_invoice_drafts_v1';

  useEffect(() => {
    let active = true;
    if (open && payment) {
      skipCloudSaveRef.current = true;
      dirtyRef.current = false;
      let restored: InvoiceDraft | null = null;
      try {
        const raw = window.localStorage.getItem(DRAFT_KEY);
        if (raw) {
          const map = JSON.parse(raw) as Record<string, InvoiceDraft>;
          if (map[payment.id]) {
            restored = map[payment.id];
          }
        }
      } catch {
        // Ignore corrupt local draft storage
      }
      const base = buildInitialInvoiceDraft({
        payment,
        lead,
        project,
        sequenceIndex,
      });
      setDraft(restored ? { ...base, ...restored } : base);
      setSavedAt(restored ? 'Loading cloud draft...' : null);
      setTab('details');
      setExportingFormat(null);

      void fetchCloudDraftById<Partial<InvoiceDraft>>('invoice', payment.id).then((cloudDraft) => {
        if (!active) return;
        skipCloudSaveRef.current = true;
        dirtyRef.current = false;
        if (cloudDraft) {
          const merged = { ...base, ...cloudDraft };
          setDraft(merged);
          try {
            const raw = window.localStorage.getItem(DRAFT_KEY);
            const map = raw ? (JSON.parse(raw) as Record<string, InvoiceDraft>) : {};
            map[payment.id] = merged;
            window.localStorage.setItem(DRAFT_KEY, JSON.stringify(map));
          } catch {
            // Ignore storage quota errors
          }
          setSavedAt('Synced from Supabase cloud');
        } else {
          setDraft(base);
          try {
            const raw = window.localStorage.getItem(DRAFT_KEY);
            if (raw) {
              const map = JSON.parse(raw) as Record<string, InvoiceDraft>;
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
      if (isAdmin && dirtyRef.current && lastDraftRef.current) {
        const { paymentId: prevId, draft: prevDraft } = lastDraftRef.current;
        dirtyRef.current = false;
        void saveCloudDraftById('invoice', prevId, prevDraft);
        void archiveInvoicePdfToCloud(prevDraft, computeInvoice(prevDraft)).catch(
          () => false
        );
      }
      setDraft(null);
    }
    return () => {
      active = false;
    };
  }, [isAdmin, open, payment, lead, project, sequenceIndex]);

  useEffect(() => {
    if (!isAdmin || !open || !payment || !draft) return;
    lastDraftRef.current = { paymentId: payment.id, draft };
    try {
      const raw = window.localStorage.getItem(DRAFT_KEY);
      const map = raw ? (JSON.parse(raw) as Record<string, InvoiceDraft>) : {};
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
      void saveCloudDraftById('invoice', payment.id, draft).then((ok) => {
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
  }, [isAdmin, open, payment, draft]);

  const handleManualSaveDraft = async () => {
    if (!isAdmin || !payment || !draft) return;
    try {
      const raw = window.localStorage.getItem(DRAFT_KEY);
      const map = raw ? (JSON.parse(raw) as Record<string, InvoiceDraft>) : {};
      map[payment.id] = draft;
      window.localStorage.setItem(DRAFT_KEY, JSON.stringify(map));
    } catch {
      // Ignore
    }
    setSavedAt('Saving draft & PDF to cloud...');
    const [draftOk, pdfOk] = await Promise.all([
      saveCloudDraftById('invoice', payment.id, draft),
      archiveInvoicePdfToCloud(draft, computeInvoice(draft)).catch(() => false),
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
    if (!isAdmin || !payment) return;
    skipCloudSaveRef.current = true;
    try {
      const raw = window.localStorage.getItem(DRAFT_KEY);
      if (raw) {
        const map = JSON.parse(raw) as Record<string, InvoiceDraft>;
        delete map[payment.id];
        window.localStorage.setItem(DRAFT_KEY, JSON.stringify(map));
      }
    } catch {
      // Ignore
    }
    void deleteCloudDraftById('invoice', payment.id);
    setDraft(
      buildInitialInvoiceDraft({
        payment,
        lead,
        project,
        sequenceIndex,
      })
    );
    setSavedAt('Reset to account defaults');
  };

  const computed = useMemo(() => {
    if (!draft) return null;
    return computeInvoice(draft);
  }, [draft]);

  if (!open || !payment || !draft || !computed) return null;

  const isIgst = draft.taxType === 'IGST';

  const applySplitPreset = (bankPct: number) => {
    if (!isAdmin) return;
    const capacityKw = project?.systemCapacityKw || lead?.systemCapacityKw || 3;
    const brand =
      lead?.panelBrand ||
      project?.bom?.items.find((i) => i.category === 'Panels')?.brand ||
      'WAAREE';
    setDraft({
      ...draft,
      pricingMode: 'percentage_split',
      bankSplitPct: bankPct,
      lines: buildDefaultInvoiceLines({ capacityKw, brand, bankPct }),
    });
  };

  const handleDownload = async (format: 'pdf' | 'docx') => {
    setExportingFormat(format);
    try {
      const filename =
        format === 'pdf'
          ? await downloadInvoicePdf(draft, computed)
          : await downloadInvoiceDocx(draft, computed);
      onDownloaded?.(format, filename);
    } finally {
      setExportingFormat(null);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`Tax Invoice Builder — ${draft.customerName}`}
      maxWidth="max-w-[92vw]"
    >
      <div className="flex flex-col h-[79vh] -m-6">
        {!isAdmin && (
          <div className="px-5 py-2.5 bg-gst-accent-soft border-b border-gst-accent-border flex items-center gap-2 text-xs font-medium text-gst-forest shrink-0">
            <Lock className="w-3.5 h-3.5 text-gst-figure shrink-0" />
            <span>
              View &amp; Download Only — Invoice editing is restricted to Admin only. Operators can preview and download PDF/DOCX invoices.
            </span>
          </div>
        )}
        <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 min-h-0 overflow-hidden">
          {/* LEFT: Compact Input Editor (Admin Only) */}
          {isAdmin && (
          <div className="lg:col-span-4 border-b lg:border-b-0 lg:border-r border-gst-border flex flex-col min-h-0 bg-gst-canvas">
            <div className="flex border-b border-gst-border bg-gst-surface px-3 pt-2 gap-1 shrink-0">
              <button
                type="button"
                onClick={() => setTab('details')}
                className={`px-3 py-2 text-xs font-semibold rounded-t-lg border-b-2 cursor-pointer ${
                  tab === 'details'
                    ? 'border-gst-primary text-gst-primary bg-gst-canvas'
                    : 'border-transparent text-gst-muted hover:text-gst-ink'
                }`}
              >
                Invoice &amp; Billed To
              </button>
              <button
                type="button"
                onClick={() => setTab('items')}
                className={`px-3 py-2 text-xs font-semibold rounded-t-lg border-b-2 cursor-pointer ${
                  tab === 'items'
                    ? 'border-gst-primary text-gst-primary bg-gst-canvas'
                    : 'border-transparent text-gst-muted hover:text-gst-ink'
                }`}
              >
                Split % &amp; Line Items
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-3 text-xs">
              {tab === 'details' ? (
                <>
                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-[11px] font-medium text-gst-ink mb-1">
                        Invoice No.
                      </label>
                      <input
                        type="text"
                        value={draft.invoiceNo}
                        onChange={(e) =>
                          setDraft({ ...draft, invoiceNo: e.target.value })
                        }
                        className="w-full rounded-lg border border-gst-border bg-gst-surface px-2.5 py-1.5 text-xs text-gst-ink"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-gst-ink mb-1">
                        Invoice Date
                      </label>
                      <input
                        type="date"
                        value={draft.invoiceDate}
                        onChange={(e) =>
                          setDraft({ ...draft, invoiceDate: e.target.value })
                        }
                        className="w-full rounded-lg border border-gst-border bg-gst-surface px-2.5 py-1.5 text-xs text-gst-ink"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-medium text-gst-ink mb-1">
                      Billed To Name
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
                      Address
                    </label>
                    <textarea
                      rows={2}
                      value={draft.address}
                      onChange={(e) =>
                        setDraft({ ...draft, address: e.target.value })
                      }
                      className="w-full rounded-lg border border-gst-border bg-gst-surface px-2.5 py-1.5 text-xs text-gst-ink"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-[11px] font-medium text-gst-ink mb-1">
                        Mobile
                      </label>
                      <input
                        type="text"
                        value={draft.mobile}
                        onChange={(e) =>
                          setDraft({ ...draft, mobile: e.target.value })
                        }
                        className="w-full rounded-lg border border-gst-border bg-gst-surface px-2.5 py-1.5 text-xs text-gst-ink"
                      />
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
                        className="w-full rounded-lg border border-gst-border bg-gst-surface px-2.5 py-1.5 text-xs text-gst-ink"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <label className="block text-[11px] font-medium text-gst-ink mb-1">
                        Service No.
                      </label>
                      <input
                        type="text"
                        value={draft.serviceNo}
                        onChange={(e) =>
                          setDraft({ ...draft, serviceNo: e.target.value })
                        }
                        className="w-full rounded-lg border border-gst-border bg-gst-surface px-2 py-1.5 text-xs text-gst-ink"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-gst-ink mb-1">
                        Vehicle No.
                      </label>
                      <input
                        type="text"
                        value={draft.vehicleNo}
                        onChange={(e) =>
                          setDraft({ ...draft, vehicleNo: e.target.value })
                        }
                        className="w-full rounded-lg border border-gst-border bg-gst-surface px-2 py-1.5 text-xs text-gst-ink"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-gst-ink mb-1">
                        Structure
                      </label>
                      <input
                        type="text"
                        value={draft.structureSpec}
                        onChange={(e) =>
                          setDraft({ ...draft, structureSpec: e.target.value })
                        }
                        className="w-full rounded-lg border border-gst-border bg-gst-surface px-2 py-1.5 text-xs text-gst-ink"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-medium text-gst-ink mb-1">
                      Tax Regime
                    </label>
                    <select
                      value={draft.taxType}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          taxType: e.target.value as InvoiceTaxType,
                        })
                      }
                      className="w-full rounded-lg border border-gst-border bg-gst-surface px-2.5 py-1.5 text-xs text-gst-ink"
                    >
                      <option value="CGST_SGST">CGST + SGST (AP)</option>
                      <option value="IGST">IGST (Inter-State)</option>
                    </select>
                  </div>

                  <div className="rounded-lg border border-gst-border bg-gst-surface p-2.5 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <label className="text-[11px] font-semibold text-gst-forest">
                        Bank Details (Preset + Manual)
                      </label>
                      <select
                        aria-label="Invoice bank preset"
                        value={
                          INVOICE_BANK_PRESETS.find(
                            (p) => p.bankAccountNo === draft.bankAccountNo
                          )?.id || 'custom'
                        }
                        onChange={(e) => {
                          const preset = INVOICE_BANK_PRESETS.find(
                            (p) => p.id === e.target.value
                          );
                          if (preset) {
                            setDraft({
                              ...draft,
                              bankBranchLine: preset.bankBranchLine,
                              bankAccountName: preset.bankAccountName,
                              bankAccountNo: preset.bankAccountNo,
                              bankIfsc: preset.bankIfsc,
                            });
                          }
                        }}
                        className="rounded-lg border border-gst-border bg-gst-canvas px-2 py-1 text-[11px] text-gst-ink"
                      >
                        {INVOICE_BANK_PRESETS.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.label}
                          </option>
                        ))}
                        <option value="custom">Custom / Manual Entry</option>
                      </select>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div className="col-span-2">
                        <label className="block text-[10px] font-medium text-gst-muted mb-0.5">
                          Bank &amp; Branch
                        </label>
                        <input
                          type="text"
                          value={draft.bankBranchLine}
                          onChange={(e) =>
                            setDraft({ ...draft, bankBranchLine: e.target.value })
                          }
                          placeholder="e.g., BANK OF BARODA, BHIMADOLE BRANCH."
                          className="w-full rounded-lg border border-gst-border bg-gst-canvas px-2 py-1 text-xs text-gst-ink"
                        />
                      </div>
                      <div className="col-span-2">
                        <label className="block text-[10px] font-medium text-gst-muted mb-0.5">
                          Name of The Account
                        </label>
                        <input
                          type="text"
                          value={draft.bankAccountName}
                          onChange={(e) =>
                            setDraft({ ...draft, bankAccountName: e.target.value })
                          }
                          placeholder="e.g., GRACE HOME NEEDS"
                          className="w-full rounded-lg border border-gst-border bg-gst-canvas px-2 py-1 text-xs text-gst-ink"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-medium text-gst-muted mb-0.5">
                          Bank A/C No
                        </label>
                        <input
                          type="text"
                          value={draft.bankAccountNo}
                          onChange={(e) =>
                            setDraft({ ...draft, bankAccountNo: e.target.value })
                          }
                          placeholder="Account Number"
                          className="w-full rounded-lg border border-gst-border bg-gst-canvas px-2 py-1 text-xs text-gst-ink"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-medium text-gst-muted mb-0.5">
                          Bank IFSC
                        </label>
                        <input
                          type="text"
                          value={draft.bankIfsc}
                          onChange={(e) =>
                            setDraft({ ...draft, bankIfsc: e.target.value.toUpperCase() })
                          }
                          placeholder="e.g., BARB0BHIMAD"
                          className="w-full rounded-lg border border-gst-border bg-gst-canvas px-2 py-1 text-xs text-gst-ink"
                        />
                      </div>
                    </div>
                  </div>
                </>
              ) : (
                <>
                  <div>
                    <label className="block text-[11px] font-medium text-gst-ink mb-1">
                      Contract Value (INR, After Tax)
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

                  <div>
                    <label className="block text-[11px] font-medium text-gst-ink mb-1">
                      Bank 5% / Individual 18% Split (%)
                    </label>
                    <div className="flex gap-1.5 items-center">
                      <input
                        type="number"
                        min={0}
                        max={100}
                        value={draft.bankSplitPct}
                        onChange={(e) =>
                          applySplitPreset(Number(e.target.value) || 0)
                        }
                        className="w-20 rounded-lg border border-gst-border bg-gst-surface px-2 py-1.5 text-xs text-gst-ink"
                      />
                      <button
                        type="button"
                        onClick={() => applySplitPreset(90)}
                        className="px-2.5 py-1.5 rounded-lg border border-gst-border bg-gst-surface text-[11px] font-semibold text-gst-ink hover:bg-gst-light cursor-pointer"
                      >
                        90 / 10 Default
                      </button>
                      <button
                        type="button"
                        onClick={() => applySplitPreset(0)}
                        className="px-2.5 py-1.5 rounded-lg border border-gst-border bg-gst-surface text-[11px] font-semibold hover:bg-gst-light cursor-pointer"
                      >
                        0 / 100 (18%)
                      </button>
                    </div>
                  </div>

                  <div className="space-y-2.5 pt-1">
                    {draft.lines.map((line, idx) => (
                      <div
                        key={line.id}
                        className="rounded-lg border border-gst-border bg-gst-surface p-2.5 space-y-2"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-semibold text-gst-forest">
                            Line #{idx + 1}
                          </span>
                          {draft.lines.length > 1 && (
                            <button
                              type="button"
                              onClick={() =>
                                setDraft({
                                  ...draft,
                                  lines: draft.lines.filter(
                                    (l) => l.id !== line.id
                                  ),
                                })
                              }
                              className="text-red-500 hover:text-red-600 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                        <input
                          type="text"
                          value={line.description}
                          onChange={(e) =>
                            setDraft({
                              ...draft,
                              lines: draft.lines.map((l) =>
                                l.id === line.id
                                  ? { ...l, description: e.target.value }
                                  : l
                              ),
                            })
                          }
                          className="w-full rounded border border-gst-border bg-gst-canvas px-2 py-1 text-xs text-gst-ink"
                        />
                        <div className="grid grid-cols-4 gap-1.5">
                          <div>
                            <label className="block text-[10px] text-gst-muted">
                              HSN
                            </label>
                            <input
                              type="text"
                              value={line.hsnSac}
                              onChange={(e) =>
                                setDraft({
                                  ...draft,
                                  lines: draft.lines.map((l) =>
                                    l.id === line.id
                                      ? { ...l, hsnSac: e.target.value }
                                      : l
                                  ),
                                })
                              }
                              className="w-full rounded border border-gst-border bg-gst-canvas px-1.5 py-1 text-[11px]"
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] text-gst-muted">
                              Qty
                            </label>
                            <input
                              type="number"
                              min={1}
                              value={line.qty}
                              onChange={(e) =>
                                setDraft({
                                  ...draft,
                                  lines: draft.lines.map((l) =>
                                    l.id === line.id
                                      ? { ...l, qty: Number(e.target.value) || 1 }
                                      : l
                                  ),
                                })
                              }
                              className="w-full rounded border border-gst-border bg-gst-canvas px-1.5 py-1 text-[11px]"
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] text-gst-muted">
                              Split %
                            </label>
                            <input
                              type="number"
                              min={0}
                              max={100}
                              value={line.contractPct}
                              onChange={(e) =>
                                setDraft({
                                  ...draft,
                                  lines: draft.lines.map((l) =>
                                    l.id === line.id
                                      ? {
                                          ...l,
                                          contractPct:
                                            Number(e.target.value) || 0,
                                        }
                                      : l
                                  ),
                                })
                              }
                              className="w-full rounded border border-gst-border bg-gst-canvas px-1.5 py-1 text-[11px]"
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] text-gst-muted">
                              GST %
                            </label>
                            <input
                              type="number"
                              min={0}
                              max={28}
                              value={line.gstRatePct}
                              onChange={(e) =>
                                setDraft({
                                  ...draft,
                                  lines: draft.lines.map((l) =>
                                    l.id === line.id
                                      ? {
                                          ...l,
                                          gstRatePct:
                                            Number(e.target.value) || 0,
                                        }
                                      : l
                                  ),
                                })
                              }
                              className="w-full rounded border border-gst-border bg-gst-canvas px-1.5 py-1 text-[11px]"
                            />
                          </div>
                        </div>
                      </div>
                    ))}
                    <button
                      type="button"
                      onClick={() =>
                        setDraft({
                          ...draft,
                          lines: [
                            ...draft.lines,
                            {
                              id: `inv-line-${Date.now()}`,
                              description: 'Solar BOS / Services',
                              hsnSac: '9954',
                              qty: 1,
                              contractPct: 0,
                              gstRatePct: 18,
                            },
                          ],
                        })
                      }
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-gst-primary hover:underline cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add Invoice Line</span>
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
          )}

          {/* RIGHT: Exact Excel Tax Invoice Format Live Preview */}
          <div className={`${isAdmin ? 'lg:col-span-8' : 'lg:col-span-12'} overflow-auto bg-slate-200/80 p-4`}>
            <div className="mx-auto min-w-[780px] max-w-[960px] bg-white text-slate-900 shadow-lg border border-slate-800 p-5 text-[11px] leading-snug font-sans">
              {/* Centered Legal Header */}
              <div className="relative text-center pb-2">
                <img
                  src="/letterhead-logo.png"
                  alt="Grace Solar Tech"
                  className="w-14 h-12 object-contain absolute left-2 top-0"
                />
                <div className="text-lg font-extrabold tracking-wide text-[#034286]">
                  {COMPANY_INFO.legalEntity}
                </div>
                <div className="text-[11px] font-bold text-[#B91C1C]">
                  20C-12-5/1, Konavari Veedhi, Opp PowerPeta
                </div>
                <div className="text-[11px] font-bold text-[#B91C1C]">
                  Railway Station Road ,Eluru District, A.P – 534002
                </div>
                <div className="flex justify-end gap-4 text-[10.5px] font-bold text-slate-900 mt-1">
                  <span>GSTIN: {COMPANY_INFO.gstin}</span>
                  <span>PAN: {COMPANY_INFO.pan}</span>
                </div>
              </div>

              {/* TAX INVOICE Box */}
              <div className="border border-slate-800 text-center font-bold text-sm py-1 tracking-wide">
                TAX INVOICE
              </div>

              {/* Invoice Metadata & Customer Table */}
              <table className="w-full border-collapse border-x border-b border-slate-800 text-[10.5px]">
                <tbody>
                  <tr>
                    <td className="w-32 px-2 py-0.5 font-semibold border border-slate-400">
                      Reverse Charge
                    </td>
                    <td className="px-2 py-0.5 border border-slate-400">
                      : {draft.reverseCharge}
                    </td>
                    <td className="w-28 px-2 py-0.5 font-semibold border border-slate-400">
                      Copy Type
                    </td>
                    <td className="px-2 py-0.5 border border-slate-400 text-slate-600">
                      : {draft.copyLabel}
                    </td>
                  </tr>
                  <tr>
                    <td className="px-2 py-0.5 font-semibold border border-slate-400">
                      Invoice No.
                    </td>
                    <td className="px-2 py-0.5 border border-slate-400 font-bold">
                      : {draft.invoiceNo}
                    </td>
                    <td className="px-2 py-0.5 font-semibold border border-slate-400">
                      Vehicle No
                    </td>
                    <td className="px-2 py-0.5 border border-slate-400 font-semibold">
                      : {draft.vehicleNo || '—'}
                    </td>
                  </tr>
                  <tr>
                    <td className="px-2 py-0.5 font-semibold border border-slate-400">
                      Invoice Date
                    </td>
                    <td className="px-2 py-0.5 border border-slate-400 font-semibold">
                      : {formatInvoiceDateShort(draft.invoiceDate)}
                    </td>
                    <td className="px-2 py-0.5 font-semibold border border-slate-400">
                      Service No
                    </td>
                    <td className="px-2 py-0.5 border border-slate-400 font-semibold">
                      : {draft.serviceNo || '—'}
                    </td>
                  </tr>
                  <tr>
                    <td className="px-2 py-0.5 font-semibold border border-slate-400">
                      State
                    </td>
                    <td className="px-2 py-0.5 border border-slate-400">
                      : {draft.stateName} (State Code: {draft.stateCode})
                    </td>
                    <td className="px-2 py-0.5 font-semibold border border-slate-400">
                      Structure
                    </td>
                    <td className="px-2 py-0.5 border border-slate-400 font-semibold">
                      : {draft.structureSpec || '—'}
                    </td>
                  </tr>
                  <tr className="bg-slate-100">
                    <td
                      colSpan={4}
                      className="px-2 py-1 font-bold border border-slate-500"
                    >
                      Details of Service Receiver / Billed To:
                    </td>
                  </tr>
                  <tr>
                    <td className="px-2 py-0.5 font-semibold border border-slate-400">
                      Name
                    </td>
                    <td className="px-2 py-0.5 border border-slate-400 font-bold">
                      : {draft.customerName}
                    </td>
                    <td className="px-2 py-0.5 font-semibold border border-slate-400">
                      GSTIN
                    </td>
                    <td className="px-2 py-0.5 border border-slate-400 font-semibold">
                      : {draft.customerGstin || 'URP'}
                    </td>
                  </tr>
                  <tr>
                    <td className="px-2 py-0.5 font-semibold border border-slate-400">
                      Address
                    </td>
                    <td className="px-2 py-0.5 border border-slate-400">
                      : {draft.address}
                    </td>
                    <td className="px-2 py-0.5 font-semibold border border-slate-400">
                      State
                    </td>
                    <td className="px-2 py-0.5 border border-slate-400">
                      : {draft.customerState} (Code: {draft.customerStateCode})
                    </td>
                  </tr>
                  <tr>
                    <td className="px-2 py-0.5 font-semibold border border-slate-400">
                      Mobile
                    </td>
                    <td className="px-2 py-0.5 border border-slate-400">
                      : {draft.mobile || '—'}
                    </td>
                    <td className="px-2 py-0.5 font-semibold border border-slate-400">
                      Tax Mode
                    </td>
                    <td className="px-2 py-0.5 border border-slate-400">
                      : {isIgst ? 'IGST' : 'CGST + SGST'}
                    </td>
                  </tr>
                </tbody>
              </table>

              {/* 13-Column Tax Line Table */}
              <table className="w-full border-collapse border-x border-b border-slate-800 text-[10px] mt-1">
                <thead>
                  <tr className="bg-slate-100 text-slate-900 font-bold text-center">
                    <th rowSpan={2} className="border border-slate-600 px-1 py-1">
                      S. No
                    </th>
                    <th rowSpan={2} className="border border-slate-600 px-2 py-1">
                      Name of Product / Service
                    </th>
                    <th rowSpan={2} className="border border-slate-600 px-1 py-1">
                      HSN SAC
                    </th>
                    <th rowSpan={2} className="border border-slate-600 px-1 py-1">
                      Qty
                    </th>
                    <th rowSpan={2} className="border border-slate-600 px-1 py-1">
                      % Contract
                    </th>
                    <th rowSpan={2} className="border border-slate-600 px-1.5 py-1">
                      Rate
                    </th>
                    <th rowSpan={2} className="border border-slate-600 px-1.5 py-1">
                      Amount
                    </th>
                    <th rowSpan={2} className="border border-slate-600 px-1.5 py-1">
                      Taxable Value
                    </th>
                    {isIgst ? (
                      <th colSpan={2} className="border border-slate-600 px-1 py-0.5">
                        IGST
                      </th>
                    ) : (
                      <>
                        <th colSpan={2} className="border border-slate-600 px-1 py-0.5">
                          CGST
                        </th>
                        <th colSpan={2} className="border border-slate-600 px-1 py-0.5">
                          SGST
                        </th>
                      </>
                    )}
                    <th rowSpan={2} className="border border-slate-600 px-1.5 py-1">
                      Total
                    </th>
                  </tr>
                  <tr className="bg-slate-100 text-slate-900 font-bold text-center">
                    {isIgst ? (
                      <>
                        <th className="border border-slate-600 px-1 py-0.5">Rate</th>
                        <th className="border border-slate-600 px-1 py-0.5">Amount</th>
                      </>
                    ) : (
                      <>
                        <th className="border border-slate-600 px-1 py-0.5">Rate</th>
                        <th className="border border-slate-600 px-1 py-0.5">Amount</th>
                        <th className="border border-slate-600 px-1 py-0.5">Rate</th>
                        <th className="border border-slate-600 px-1 py-0.5">Amount</th>
                      </>
                    )}
                  </tr>
                </thead>
                <tbody>
                  {computed.lines.map((line) => (
                    <tr key={line.id}>
                      <td className="border border-slate-500 px-1 py-1 text-center">
                        {line.sNo}
                      </td>
                      <td className="border border-slate-500 px-2 py-1">
                        {line.description}
                      </td>
                      <td className="border border-slate-500 px-1 py-1 text-center">
                        {line.hsnSac}
                      </td>
                      <td className="border border-slate-500 px-1 py-1 text-center">
                        {line.qty}
                      </td>
                      <td className="border border-slate-500 px-1 py-1 text-center">
                        {line.contractPct}%
                      </td>
                      <td className="border border-slate-500 px-1.5 py-1 text-right">
                        {fmt(line.rate, 0)}
                      </td>
                      <td className="border border-slate-500 px-1.5 py-1 text-right">
                        {fmt(line.amount, 0)}
                      </td>
                      <td className="border border-slate-500 px-1.5 py-1 text-right">
                        {fmt(line.taxableValue, 2)}
                      </td>
                      {isIgst ? (
                        <>
                          <td className="border border-slate-500 px-1 py-1 text-center">
                            {line.igstRate}%
                          </td>
                          <td className="border border-slate-500 px-1.5 py-1 text-right">
                            {fmt(line.igstAmount, 2)}
                          </td>
                        </>
                      ) : (
                        <>
                          <td className="border border-slate-500 px-1 py-1 text-center">
                            {line.cgstRate}%
                          </td>
                          <td className="border border-slate-500 px-1.5 py-1 text-right">
                            {fmt(line.cgstAmount, 2)}
                          </td>
                          <td className="border border-slate-500 px-1 py-1 text-center">
                            {line.sgstRate}%
                          </td>
                          <td className="border border-slate-500 px-1.5 py-1 text-right">
                            {fmt(line.sgstAmount, 2)}
                          </td>
                        </>
                      )}
                      <td className="border border-slate-500 px-1.5 py-1 text-right font-semibold">
                        {fmt(line.lineTotal, 2)}
                      </td>
                    </tr>
                  ))}
                  <tr className="bg-slate-100 font-bold">
                    <td colSpan={3} className="border border-slate-600 px-2 py-1 text-right">
                      Total
                    </td>
                    <td className="border border-slate-600 px-1 py-1 text-center">
                      {computed.totalQty}
                    </td>
                    <td className="border border-slate-600 px-1 py-1 text-center">
                      {computed.totalContractPct}%
                    </td>
                    <td className="border border-slate-600 px-1 py-1" />
                    <td className="border border-slate-600 px-1.5 py-1 text-right">
                      {fmt(computed.totalAmountColumn, 0)}
                    </td>
                    <td className="border border-slate-600 px-1.5 py-1 text-right">
                      {fmt(computed.totalAmountBeforeTax, 2)}
                    </td>
                    {isIgst ? (
                      <>
                        <td className="border border-slate-600 px-1 py-1" />
                        <td className="border border-slate-600 px-1.5 py-1 text-right">
                          {fmt(computed.addIgst, 2)}
                        </td>
                      </>
                    ) : (
                      <>
                        <td className="border border-slate-600 px-1 py-1" />
                        <td className="border border-slate-600 px-1.5 py-1 text-right">
                          {fmt(computed.addCgst, 2)}
                        </td>
                        <td className="border border-slate-600 px-1 py-1" />
                        <td className="border border-slate-600 px-1.5 py-1 text-right">
                          {fmt(computed.addSgst, 2)}
                        </td>
                      </>
                    )}
                    <td className="border border-slate-600 px-1.5 py-1 text-right">
                      ₹ {fmt(computed.totalAmountAfterTax, 2)}
                    </td>
                  </tr>
                </tbody>
              </table>

              {/* Words + Bank Details + Right Summary Stack + Declaration */}
              <table className="w-full border-collapse border-x border-b border-slate-800 text-[10.5px]">
                <tbody>
                  <tr>
                    <td
                      rowSpan={isIgst ? 1 : 2}
                      className="w-[58%] border border-slate-600 px-3 py-2 text-center font-bold align-middle"
                    >
                      {computed.amountInWords}
                    </td>
                    <td className="w-[26%] border border-slate-600 px-2 py-1 font-bold">
                      Total Amount Before Tax
                    </td>
                    <td className="w-[16%] border border-slate-600 px-2 py-1 text-right font-bold">
                      {fmt(computed.totalAmountBeforeTax, 2)}
                    </td>
                  </tr>
                  {!isIgst && (
                    <tr>
                      <td className="border border-slate-600 px-2 py-1 font-bold">
                        Add : CGST
                      </td>
                      <td className="border border-slate-600 px-2 py-1 text-right font-bold">
                        {fmt(computed.addCgst, 2)}
                      </td>
                    </tr>
                  )}
                  <tr>
                    <td
                      rowSpan={4}
                      className="border border-slate-600 px-3 py-1.5 align-top space-y-0.5"
                    >
                      <div>
                        <span className="font-bold">• Bank Details:</span>{' '}
                        {draft.bankBranchLine}
                      </div>
                      <div>
                        <span className="font-bold">• Name of The Account:</span>{' '}
                        {draft.bankAccountName}
                      </div>
                      <div>
                        <span className="font-bold">• Bank A/C No:</span>{' '}
                        <span className="font-bold">{draft.bankAccountNo}</span>
                      </div>
                      <div>
                        <span className="font-bold">• Bank IFSC:</span>{' '}
                        <span className="font-bold">{draft.bankIfsc}</span>
                      </div>
                    </td>
                    <td className="border border-slate-600 px-2 py-1 font-bold">
                      {isIgst ? 'Add : IGST' : 'Add : SGST'}
                    </td>
                    <td className="border border-slate-600 px-2 py-1 text-right font-bold">
                      {fmt(isIgst ? computed.addIgst : computed.addSgst, 2)}
                    </td>
                  </tr>
                  <tr>
                    <td className="border border-slate-600 px-2 py-1 font-bold">
                      Tax Amount : GST
                    </td>
                    <td className="border border-slate-600 px-2 py-1 text-right font-bold">
                      {fmt(computed.taxAmountGst, 2)}
                    </td>
                  </tr>
                  <tr className="bg-slate-100">
                    <td className="border border-slate-600 px-2 py-1 font-bold">
                      Total Amount After Tax
                    </td>
                    <td className="border border-slate-600 px-2 py-1 text-right font-bold">
                      {fmt(computed.totalAmountAfterTax, 0)}
                    </td>
                  </tr>
                  <tr>
                    <td className="border border-slate-600 px-2 py-1 font-semibold">
                      GST Payable on Reverse Charge
                    </td>
                    <td className="border border-slate-600 px-2 py-1 text-right font-semibold">
                      {draft.reverseCharge}
                    </td>
                  </tr>
                  <tr>
                    <td className="border border-slate-600 px-3 py-3 align-top text-[10px]">
                      Certified that the particulars given above are true and
                      correct.
                    </td>
                    <td
                      colSpan={2}
                      className="border border-slate-600 px-3 py-2 text-center font-bold"
                    >
                      <div>For Grace Home Needs</div>
                      <div className="h-7" />
                      <div>({COMPANY_INFO.proprietor})</div>
                      <div>Proprietor</div>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* Sticky Footer Actions */}
        <div className="px-6 py-3.5 border-t border-gst-border bg-gst-surface flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0">
          <div className="text-xs font-medium text-gst-ink">
            Tax Invoice Total: ₹{fmt(computed.totalAmountAfterTax, 0)} (GST ₹
            {fmt(computed.taxAmountGst, 2)}){' '}
            <span className="text-gst-muted font-normal ml-2">
              {isAdmin ? (savedAt ? `• ${savedAt}` : '• Auto-saving draft') : '• Read-only mode'}
            </span>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            {isAdmin && (
              <>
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
              </>
            )}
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
                  ? 'Generating...'
                  : 'Download DOCX (.docx)'}
              </span>
            </button>
            <button
              type="button"
              disabled={exportingFormat !== null}
              onClick={() => handleDownload('pdf')}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-gst-primary hover:bg-gst-deep text-gst-on-primary text-xs font-semibold cursor-pointer disabled:opacity-50"
            >
              <Download className="w-3.5 h-3.5" />
              <span>
                {exportingFormat === 'pdf'
                  ? 'Generating...'
                  : 'Download PDF (.pdf)'}
              </span>
            </button>
          </div>
        </div>
      </div>
    </Modal>
  );
}
