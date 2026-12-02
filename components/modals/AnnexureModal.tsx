'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileText,
  RotateCcw,
  Save,
} from 'lucide-react';
import { Modal } from '@/components/common/ui';
import { QuotationCenteredLetterhead } from '@/components/documents/DocumentPreviews';
import {
  deleteCloudDraftById,
  fetchCloudDraftById,
  saveCloudDraftById,
} from '@/lib/cloud/client-drafts';
import {
  buildInitialAnnexureDraft,
  formatAnnexureDateDDMMYYYY,
  getMissingAnnexureFields,
  parsePanelSerials,
  type AnnexureDraft,
  type AnnexureType,
} from '@/lib/quotations/annexure-model';
import {
  archiveAnnexurePdfToCloud,
  downloadAnnexureDocx,
  downloadAnnexurePdf,
} from '@/lib/quotations/annexure-exporters';
import type { Lead, Payment, Project } from '@/types';

interface AnnexureModalProps {
  open: boolean;
  initialType: AnnexureType;
  onClose: () => void;
  payment: Payment | null;
  lead?: Lead;
  project?: Project;
  onDownloaded?: (type: AnnexureType, format: 'pdf' | 'docx', filename: string) => void;
}

const DRAFT_KEY = 'grace_solar_annexure_drafts_v1';

const TYPE_TITLES: Record<AnnexureType, string> = {
  A1: 'A1 — DISCOM Synchronisation Certificate',
  A2: 'A2 — Project Completion & Commissioning Report',
  A3: 'A3 — DCR Fulfillment Undertaking (Annexure-A)',
};

function FieldInput({
  label,
  value,
  onChange,
  placeholder,
  type = 'text',
}: {
  label: string;
  value: string;
  onChange: (val: string) => void;
  placeholder?: string;
  type?: string;
}) {
  return (
    <div>
      <label className="block text-[11px] font-medium text-gst-ink mb-1">
        {label}
      </label>
      <input
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="w-full rounded-lg border border-gst-border bg-gst-surface px-2.5 py-1.5 text-xs"
      />
    </div>
  );
}

export function AnnexureModal({
  open,
  initialType,
  onClose,
  payment,
  lead,
  project,
  onDownloaded,
}: AnnexureModalProps) {
  const [activeType, setActiveType] = useState<AnnexureType>(initialType);
  const [draft, setDraft] = useState<AnnexureDraft | null>(null);
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const [exportingFormat, setExportingFormat] = useState<'pdf' | 'docx' | null>(null);
  const skipCloudSaveRef = useRef(true);
  const dirtyRef = useRef(false);
  const lastDraftRef = useRef<{ paymentId: string; draft: AnnexureDraft } | null>(null);

  useEffect(() => {
    setActiveType(initialType);
  }, [initialType]);

  useEffect(() => {
    let active = true;
    if (open && payment) {
      skipCloudSaveRef.current = true;
      dirtyRef.current = false;
      const base = buildInitialAnnexureDraft({ payment, lead, project });
      let restored: Partial<AnnexureDraft> | null = null;
      try {
        const raw = window.localStorage.getItem(DRAFT_KEY);
        if (raw) {
          const map = JSON.parse(raw) as Record<string, Partial<AnnexureDraft>>;
          if (map[payment.id]) {
            restored = map[payment.id];
          }
        }
      } catch {
        // Ignore parse error
      }
      setDraft(restored ? { ...base, ...restored } : base);
      setSavedAt(restored ? 'Restored saved annexure draft' : null);
      setExportingFormat(null);

      void fetchCloudDraftById<Partial<AnnexureDraft>>('annexure', payment.id).then(
        (cloudDraft) => {
          if (!active) return;
          skipCloudSaveRef.current = true;
          dirtyRef.current = false;
          if (cloudDraft) {
            const merged = { ...base, ...cloudDraft };
            setDraft(merged);
            try {
              const raw = window.localStorage.getItem(DRAFT_KEY);
              const map = raw ? (JSON.parse(raw) as Record<string, AnnexureDraft>) : {};
              map[payment.id] = merged;
              window.localStorage.setItem(DRAFT_KEY, JSON.stringify(map));
            } catch {
              // Ignore quota error
            }
            setSavedAt('Synced from Supabase cloud');
          } else {
            setDraft(base);
            try {
              const raw = window.localStorage.getItem(DRAFT_KEY);
              if (raw) {
                const map = JSON.parse(raw) as Record<string, AnnexureDraft>;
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
        }
      );
    } else if (!open) {
      if (dirtyRef.current && lastDraftRef.current) {
        const { paymentId: prevId, draft: prevDraft } = lastDraftRef.current;
        dirtyRef.current = false;
        void saveCloudDraftById('annexure', prevId, prevDraft);
        void archiveAnnexurePdfToCloud('A1', prevDraft).catch(() => false);
        void archiveAnnexurePdfToCloud('A2', prevDraft).catch(() => false);
        void archiveAnnexurePdfToCloud('A3', prevDraft).catch(() => false);
      }
      setDraft(null);
    }
    return () => {
      active = false;
    };
  }, [open, payment, lead, project]);

  useEffect(() => {
    if (!open || !payment || !draft) return;
    lastDraftRef.current = { paymentId: payment.id, draft };
    try {
      const raw = window.localStorage.getItem(DRAFT_KEY);
      const map = raw ? (JSON.parse(raw) as Record<string, AnnexureDraft>) : {};
      map[payment.id] = draft;
      window.localStorage.setItem(DRAFT_KEY, JSON.stringify(map));
    } catch {
      // Ignore quota error
    }
    if (skipCloudSaveRef.current) {
      skipCloudSaveRef.current = false;
      return;
    }
    dirtyRef.current = true;
    const timer = setTimeout(() => {
      void saveCloudDraftById('annexure', payment.id, draft).then((ok) => {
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

  const missingFields = useMemo(() => {
    if (!draft) return [];
    return getMissingAnnexureFields(draft, activeType);
  }, [draft, activeType]);

  if (!open || !payment || !draft) return null;

  const updateField = <K extends keyof AnnexureDraft>(
    key: K,
    val: AnnexureDraft[K]
  ) => {
    setDraft((prev) => (prev ? { ...prev, [key]: val } : prev));
  };

  const handleManualSaveDraft = async () => {
    try {
      const raw = window.localStorage.getItem(DRAFT_KEY);
      const map = raw ? (JSON.parse(raw) as Record<string, AnnexureDraft>) : {};
      map[payment.id] = draft;
      window.localStorage.setItem(DRAFT_KEY, JSON.stringify(map));
    } catch {
      // Ignore
    }
    setSavedAt('Saving draft & A1/A2/A3 PDFs to cloud...');
    const [draftOk, a1Ok, a2Ok, a3Ok] = await Promise.all([
      saveCloudDraftById('annexure', payment.id, draft),
      archiveAnnexurePdfToCloud('A1', draft).catch(() => false),
      archiveAnnexurePdfToCloud('A2', draft).catch(() => false),
      archiveAnnexurePdfToCloud('A3', draft).catch(() => false),
    ]);
    if (draftOk && (a1Ok || a2Ok || a3Ok)) {
      dirtyRef.current = false;
    }
    const timeStr = new Date().toLocaleTimeString('en-IN', {
      hour: '2-digit',
      minute: '2-digit',
    });
    setSavedAt(
      draftOk && (a1Ok || a2Ok || a3Ok)
        ? `Saved draft & A1/A2/A3 PDFs to cloud at ${timeStr}`
        : draftOk
          ? `Saved draft to cloud at ${timeStr}`
          : `Saved locally at ${timeStr}`
    );
  };

  const handleResetDraft = () => {
    skipCloudSaveRef.current = true;
    try {
      const raw = window.localStorage.getItem(DRAFT_KEY);
      if (raw) {
        const map = JSON.parse(raw) as Record<string, AnnexureDraft>;
        delete map[payment.id];
        window.localStorage.setItem(DRAFT_KEY, JSON.stringify(map));
      }
    } catch {
      // Ignore
    }
    void deleteCloudDraftById('annexure', payment.id);
    setDraft(buildInitialAnnexureDraft({ payment, lead, project }));
    setSavedAt('Reset to account defaults');
  };

  const handleDownload = async (format: 'pdf' | 'docx') => {
    setExportingFormat(format);
    try {
      const filename =
        format === 'pdf'
          ? await downloadAnnexurePdf(activeType, draft)
          : await downloadAnnexureDocx(activeType, draft);
      onDownloaded?.(activeType, format, filename);
    } finally {
      setExportingFormat(null);
    }
  };

  const serials = parsePanelSerials(draft.panelSerialNumbersText);
  const totalEarthPits =
    (Number(draft.earthingAcNos) || 0) +
    (Number(draft.earthingDcNos) || 0) +
    (Number(draft.earthingLaNos) || 0);

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`${TYPE_TITLES[activeType]} — ${draft.customerName}`}
      maxWidth="max-w-7xl"
    >
      <div className="flex flex-col h-[79vh] -m-6">
        {/* Top Switcher Bar */}
        <div className="px-4 py-2 border-b border-gst-border bg-gst-surface flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-1.5 flex-wrap">
            {(['A1', 'A2', 'A3'] as AnnexureType[]).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setActiveType(t)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer transition-colors ${
                  activeType === t
                    ? 'bg-gst-primary text-gst-on-primary border-gst-primary'
                    : 'bg-gst-canvas text-gst-ink border-gst-border hover:bg-gst-light'
                }`}
              >
                {t === 'A1'
                  ? 'A1 · Synchronisation'
                  : t === 'A2'
                  ? 'A2 · Completion Report'
                  : 'A3 · DCR Undertaking'}
              </button>
            ))}
            {activeType !== 'A1' && (
              <label className="ml-2 inline-flex items-center gap-1.5 text-[11px] font-medium text-gst-ink cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={draft.includeStampSignature}
                  onChange={(e) => updateField('includeStampSignature', e.target.checked)}
                  className="rounded border-gst-border accent-gst-primary"
                />
                <span>Include Vendor Stamp &amp; Signature</span>
              </label>
            )}
          </div>

          {missingFields.length > 0 ? (
            <div className="flex items-center gap-1.5 text-[11px] text-amber-600 font-medium">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              <span>Pending: {missingFields.join(', ')}</span>
            </div>
          ) : (
            <div className="flex items-center gap-1.5 text-[11px] text-gst-primary font-medium">
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
              <span>All required fields filled</span>
            </div>
          )}
        </div>

        {/* Split Editor + Live Document Preview */}
        <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 min-h-0 overflow-hidden">
          {/* LEFT: Form Inputs */}
          <div className="lg:col-span-5 border-b lg:border-b-0 lg:border-r border-gst-border overflow-y-auto p-4 space-y-3 text-xs bg-gst-canvas">
            <div className="text-[11px] font-bold text-gst-forest uppercase tracking-wide">
              Consumer &amp; Registration Details (Shared Across A1/A2/A3)
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <FieldInput
                label="Applicant / Consumer Name"
                value={draft.customerName}
                onChange={(v) => updateField('customerName', v)}
              />
              <FieldInput
                label="Consumer / SC No."
                value={draft.serviceNo}
                onChange={(v) => updateField('serviceNo', v)}
                placeholder="1512055220003008"
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <FieldInput
                label="DISCOM Reg / Application No."
                value={draft.discomRegNo}
                onChange={(v) => updateField('discomRegNo', v)}
                placeholder="S32610270318"
              />
              <FieldInput
                label="Installed SPV Capacity (KWp)"
                value={draft.installedKw}
                onChange={(v) => updateField('installedKw', v)}
                placeholder="3.51"
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <FieldInput
                label="Contracted Load (KWp)"
                value={draft.contractedLoadKw}
                onChange={(v) => updateField('contractedLoadKw', v)}
                placeholder="2.0"
              />
              <FieldInput
                label="Vendor Name"
                value={draft.vendorName}
                onChange={(v) => updateField('vendorName', v)}
              />
            </div>

            {/* A1-Specific Inputs */}
            {activeType === 'A1' && (
              <>
                <div className="pt-2 border-t border-gst-border text-[11px] font-bold text-gst-forest uppercase tracking-wide">
                  A1 · Synchronisation &amp; Meter Fields
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <FieldInput
                    label="Application Dated"
                    type="date"
                    value={draft.applicationDate}
                    onChange={(v) => updateField('applicationDate', v)}
                  />
                  <FieldInput
                    label="Seal / DT Date (Optional)"
                    type="date"
                    value={draft.dtDate}
                    onChange={(v) => updateField('dtDate', v)}
                  />
                </div>
                <FieldInput
                  label="Bearing Application No. in Body (Optional)"
                  value={draft.syncBearingAppNo}
                  onChange={(v) => updateField('syncBearingAppNo', v)}
                  placeholder="Leave blank for DISCOM line"
                />
                <div className="grid grid-cols-2 gap-2.5">
                  <FieldInput
                    label="Net Meter Details (Optional)"
                    value={draft.meterMake}
                    onChange={(v) => updateField('meterMake', v)}
                    placeholder="Leave blank if DISCOM fills"
                  />
                  <FieldInput
                    label="Meter Serial No. (Optional)"
                    value={draft.meterNo}
                    onChange={(v) => updateField('meterNo', v)}
                    placeholder="Leave blank if DISCOM fills"
                  />
                </div>
              </>
            )}

            {/* A2-Specific Inputs */}
            {activeType === 'A2' && (
              <>
                <div className="pt-2 border-t border-gst-border text-[11px] font-bold text-gst-forest uppercase tracking-wide">
                  A2 · Registration &amp; Consumer Profile
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <FieldInput
                    label="PM Surya Ghar Ref No."
                    value={draft.pmSuryaAppRefNo}
                    onChange={(v) => updateField('pmSuryaAppRefNo', v)}
                    placeholder="NP-APEPD26-..."
                  />
                  <FieldInput
                    label="DISCOM"
                    value={draft.discomName}
                    onChange={(v) => updateField('discomName', v)}
                    placeholder="APEPDCL"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-medium text-gst-ink mb-1">
                      Category
                    </label>
                    <select
                      value={draft.category}
                      onChange={(e) =>
                        updateField(
                          'category',
                          e.target.value as 'Residential' | 'Commercial'
                        )
                      }
                      className="w-full rounded-lg border border-gst-border bg-gst-surface px-2.5 py-1.5 text-xs"
                    >
                      <option value="Residential">Residential</option>
                      <option value="Commercial">Commercial</option>
                    </select>
                  </div>
                  <FieldInput
                    label="State"
                    value={draft.stateName}
                    onChange={(v) => updateField('stateName', v)}
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-gst-ink mb-1">
                    Address of Organization / Beneficiary
                  </label>
                  <textarea
                    rows={2}
                    value={draft.address}
                    onChange={(e) => updateField('address', e.target.value)}
                    className="w-full rounded-lg border border-gst-border bg-gst-surface px-2.5 py-1.5 text-xs"
                  />
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <FieldInput
                    label="Mobile"
                    value={draft.mobile}
                    onChange={(v) => updateField('mobile', v)}
                  />
                  <FieldInput
                    label="Email"
                    type="email"
                    value={draft.email}
                    onChange={(v) => updateField('email', v)}
                  />
                  <FieldInput
                    label="Aadhar Card No."
                    value={draft.aadharNo}
                    onChange={(v) => updateField('aadharNo', v)}
                    placeholder="XXXX-XXXX-XXXX"
                  />
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <FieldInput
                    label="Latitude"
                    value={draft.latitude}
                    onChange={(v) => updateField('latitude', v)}
                    placeholder="16.68311"
                  />
                  <FieldInput
                    label="Longitude"
                    value={draft.longitude}
                    onChange={(v) => updateField('longitude', v)}
                    placeholder="81.091784"
                  />
                  <FieldInput
                    label="Report Date"
                    type="date"
                    value={draft.reportDate}
                    onChange={(v) => updateField('reportDate', v)}
                  />
                </div>

                <div className="pt-2 border-t border-gst-border text-[11px] font-bold text-gst-forest uppercase tracking-wide">
                  1. Solar PV Module Specifications
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <FieldInput
                    label="Module Wp"
                    value={draft.moduleWattageWp}
                    onChange={(v) => updateField('moduleWattageWp', v)}
                  />
                  <FieldInput
                    label="No. of Modules"
                    value={draft.moduleCount}
                    onChange={(v) => updateField('moduleCount', v)}
                  />
                  <FieldInput
                    label="Module Make"
                    value={draft.moduleMake}
                    onChange={(v) => updateField('moduleMake', v)}
                  />
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <FieldInput
                    label="Cell Technology"
                    value={draft.cellTechnology}
                    onChange={(v) => updateField('cellTechnology', v)}
                  />
                  <FieldInput
                    label="Tilt Angle"
                    value={draft.tiltAngle}
                    onChange={(v) => updateField('tiltAngle', v)}
                  />
                  <FieldInput
                    label="Azimuth"
                    value={draft.azimuth}
                    onChange={(v) => updateField('azimuth', v)}
                  />
                </div>
                <div className="grid grid-cols-4 gap-2">
                  <FieldInput
                    label="Eff (%)"
                    value={draft.moduleEfficiencyPct}
                    onChange={(v) => updateField('moduleEfficiencyPct', v)}
                  />
                  <FieldInput
                    label="Cell Origin"
                    value={draft.cellOrigin}
                    onChange={(v) => updateField('cellOrigin', v)}
                  />
                  <FieldInput
                    label="Mod Origin"
                    value={draft.moduleOrigin}
                    onChange={(v) => updateField('moduleOrigin', v)}
                  />
                  <FieldInput
                    label="RFID"
                    value={draft.rfidPosition}
                    onChange={(v) => updateField('rfidPosition', v)}
                  />
                </div>

                <div className="pt-2 border-t border-gst-border text-[11px] font-bold text-gst-forest uppercase tracking-wide">
                  2. Inverters &amp; Grid Specs
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <FieldInput
                    label="Inverter Power (KVA)"
                    value={draft.inverterPowerKva}
                    onChange={(v) => updateField('inverterPowerKva', v)}
                  />
                  <FieldInput
                    label="No. of Inverters"
                    value={draft.inverterCount}
                    onChange={(v) => updateField('inverterCount', v)}
                  />
                  <FieldInput
                    label="Inverter Make"
                    value={draft.inverterMake}
                    onChange={(v) => updateField('inverterMake', v)}
                  />
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <FieldInput
                    label="Rated Cap (KVA)"
                    value={draft.inverterCapacityRatedKva}
                    onChange={(v) => updateField('inverterCapacityRatedKva', v)}
                  />
                  <FieldInput
                    label="Inverter Eff (%)"
                    value={draft.inverterEfficiencyPct}
                    onChange={(v) => updateField('inverterEfficiencyPct', v)}
                  />
                  <div>
                    <label className="block text-[11px] font-medium text-gst-ink mb-1">
                      Grid Phase &amp; V
                    </label>
                    <select
                      value={draft.gridPhase}
                      onChange={(e) => {
                        const phase = e.target.value as '1 Phase' | '3 Phase';
                        setDraft({
                          ...draft,
                          gridPhase: phase,
                          gridVoltage: phase === '3 Phase' ? '415 V' : '230 V',
                        });
                      }}
                      className="w-full rounded-lg border border-gst-border bg-gst-surface px-2 py-1.5 text-xs"
                    >
                      <option value="1 Phase">1 Phase (230 V)</option>
                      <option value="3 Phase">3 Phase (415 V)</option>
                    </select>
                  </div>
                </div>

                <div className="pt-2 border-t border-gst-border text-[11px] font-bold text-gst-forest uppercase tracking-wide">
                  3–6. Structure, Cables, Boards &amp; Earthing
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <FieldInput
                    label="Structure Type"
                    value={draft.structureType}
                    onChange={(v) => updateField('structureType', v)}
                  />
                  <FieldInput
                    label="Structure Finish"
                    value={draft.structureFinish}
                    onChange={(v) => updateField('structureFinish', v)}
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <FieldInput
                    label="Structure Material"
                    value={draft.structureMaterial}
                    onChange={(v) => updateField('structureMaterial', v)}
                  />
                  <FieldInput
                    label="Wind Speed Tolerance"
                    value={draft.windSpeedTolerance}
                    onChange={(v) => updateField('windSpeedTolerance', v)}
                  />
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <FieldInput
                    label="DC Cable"
                    value={draft.dcCableMake}
                    onChange={(v) => updateField('dcCableMake', v)}
                  />
                  <FieldInput
                    label="DC Size"
                    value={draft.dcCableSize}
                    onChange={(v) => updateField('dcCableSize', v)}
                  />
                  <FieldInput
                    label="Insulation"
                    value={draft.insulationType}
                    onChange={(v) => updateField('insulationType', v)}
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <FieldInput
                    label="AC Cable (Inv → ACDB)"
                    value={draft.acCableInvToAcdbMake}
                    onChange={(v) => updateField('acCableInvToAcdbMake', v)}
                  />
                  <FieldInput
                    label="AC (Inv → ACDB) Size"
                    value={draft.acCableInvToAcdbSize}
                    onChange={(v) => updateField('acCableInvToAcdbSize', v)}
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <FieldInput
                    label="AC Cable (ACDB → Panel)"
                    value={draft.acCableAcdbToPanelMake}
                    onChange={(v) => updateField('acCableAcdbToPanelMake', v)}
                  />
                  <FieldInput
                    label="AC (ACDB → Panel) Size"
                    value={draft.acCableAcdbToPanelSize}
                    onChange={(v) => updateField('acCableAcdbToPanelSize', v)}
                  />
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <FieldInput
                    label="ACDB Nos."
                    value={draft.acdbQty}
                    onChange={(v) => updateField('acdbQty', v)}
                  />
                  <FieldInput
                    label="DCDB Nos."
                    value={draft.dcdbQty}
                    onChange={(v) => updateField('dcdbQty', v)}
                  />
                  <FieldInput
                    label="LA Type"
                    value={draft.laType}
                    onChange={(v) => updateField('laType', v)}
                  />
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <FieldInput
                    label="AC Earth (Nos)"
                    value={draft.earthingAcNos}
                    onChange={(v) => updateField('earthingAcNos', v)}
                  />
                  <FieldInput
                    label="DC Earth (Nos)"
                    value={draft.earthingDcNos}
                    onChange={(v) => updateField('earthingDcNos', v)}
                  />
                  <FieldInput
                    label="LA Earth (Nos)"
                    value={draft.earthingLaNos}
                    onChange={(v) => updateField('earthingLaNos', v)}
                  />
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <FieldInput
                    label="AC Earth (Ω)"
                    value={draft.earthingAcOhm}
                    onChange={(v) => updateField('earthingAcOhm', v)}
                  />
                  <FieldInput
                    label="DC Earth (Ω)"
                    value={draft.earthingDcOhm}
                    onChange={(v) => updateField('earthingDcOhm', v)}
                  />
                  <FieldInput
                    label="LA Earth (Ω)"
                    value={draft.earthingLaOhm}
                    onChange={(v) => updateField('earthingLaOhm', v)}
                  />
                </div>

                <div className="pt-2 border-t border-gst-border text-[11px] font-bold text-gst-forest uppercase tracking-wide">
                  7–10 &amp; Commissioning Test Readings (Page 3)
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <FieldInput
                    label="Web Portal"
                    value={draft.monitoringWebPortal}
                    onChange={(v) => updateField('monitoringWebPortal', v)}
                  />
                  <FieldInput
                    label="User ID"
                    value={draft.monitoringUserId}
                    onChange={(v) => updateField('monitoringUserId', v)}
                  />
                  <FieldInput
                    label="Password"
                    value={draft.monitoringPassword}
                    onChange={(v) => updateField('monitoringPassword', v)}
                  />
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <FieldInput
                    label="Inverter Serial No."
                    value={draft.inverterSerialNo}
                    onChange={(v) => updateField('inverterSerialNo', v)}
                    placeholder="3K6100926-2629-100924746P"
                  />
                  <FieldInput
                    label="ACDB (V)"
                    value={draft.acdbVoltage}
                    onChange={(v) => updateField('acdbVoltage', v)}
                  />
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <FieldInput
                    label="String1 Voc"
                    value={draft.string1Voc}
                    onChange={(v) => updateField('string1Voc', v)}
                  />
                  <FieldInput
                    label="String2 Voc"
                    value={draft.string2Voc}
                    onChange={(v) => updateField('string2Voc', v)}
                  />
                  <FieldInput
                    label="Inverter AC (V)"
                    value={draft.inverterAcVoltage}
                    onChange={(v) => updateField('inverterAcVoltage', v)}
                  />
                </div>
              </>
            )}

            {/* A3-Specific Inputs */}
            {activeType === 'A3' && (
              <>
                <div className="pt-2 border-t border-gst-border text-[11px] font-bold text-gst-forest uppercase tracking-wide">
                  A3 · DCR Undertaking &amp; Panel Serial Numbers
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-gst-ink mb-1">
                    Site Address
                  </label>
                  <textarea
                    rows={2}
                    value={draft.address}
                    onChange={(e) => updateField('address', e.target.value)}
                    className="w-full rounded-lg border border-gst-border bg-gst-surface px-2.5 py-1.5 text-xs"
                  />
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <FieldInput
                    label="Module Wp"
                    value={draft.moduleWattageWp}
                    onChange={(v) => updateField('moduleWattageWp', v)}
                  />
                  <FieldInput
                    label="No. of Modules"
                    value={draft.moduleCount}
                    onChange={(v) => updateField('moduleCount', v)}
                  />
                  <FieldInput
                    label="PO Number"
                    value={draft.poNumber}
                    onChange={(v) => updateField('poNumber', v)}
                    placeholder="e.g. 107"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <FieldInput
                    label="Purchase Order Date"
                    type="date"
                    value={draft.poDate}
                    onChange={(v) => updateField('poDate', v)}
                  />
                  <FieldInput
                    label="III) PV Module Make"
                    value={draft.moduleMake}
                    onChange={(v) => updateField('moduleMake', v)}
                  />
                </div>
                <FieldInput
                  label="VI) Cell Manufacturer’s Name (Independently Editable)"
                  value={draft.cellManufacturer}
                  onChange={(v) => updateField('cellManufacturer', v)}
                  placeholder="Enter cell manufacturer name"
                />
                <div>
                  <label className="block text-[11px] font-medium text-gst-ink mb-1">
                    VII) Panel Serial Numbers (one per line or space-separated)
                  </label>
                  <textarea
                    rows={4}
                    value={draft.panelSerialNumbersText}
                    onChange={(e) =>
                      updateField('panelSerialNumbersText', e.target.value)
                    }
                    placeholder={'WS08269075478893\nWS08269076417997\n...'}
                    className="w-full rounded-lg border border-gst-border bg-gst-surface px-2.5 py-1.5 text-xs font-mono"
                  />
                </div>
              </>
            )}
          </div>

          {/* RIGHT: Crisp Exact Live Preview */}
          <div className="lg:col-span-7 overflow-y-auto bg-slate-200/80 p-4 sm:p-6">
            {activeType === 'A1' && (
              <div className="mx-auto max-w-[740px] bg-white text-slate-900 shadow-lg border border-slate-300 px-10 py-8 text-[12px] leading-relaxed font-sans">
                {/* Exact APEPDCL Header Image with Eastern Power logo + Telugu text */}
                <div className="w-full mb-4">
                  <img
                    src="/apepdcl-header.png"
                    alt="APEPDCL — Eastern Power Distribution Company of Andhra Pradesh Limited"
                    className="w-full h-auto object-contain"
                  />
                </div>

                <div className="text-center mt-4">
                  <div className="text-base font-extrabold underline tracking-wide">
                    SYNCHRONISATION CERTIFICATE
                  </div>
                  <div className="text-xs font-bold mt-2">
                    Synchronization with the DISCOM Grid, Installation of Meter(S) and COD
                  </div>
                  <div className="text-[11px] text-slate-700">
                    (To be filled by the DISCOM)
                  </div>
                </div>

                <div className="mt-6 space-y-2 text-[12px]">
                  <div>To,</div>
                  <div>
                    Applicant&rsquo;s Name:{' '}
                    <strong className="font-bold">{draft.customerName}</strong>
                  </div>
                  <div>
                    Consumer No:{' '}
                    <strong className="font-bold">
                      {draft.serviceNo || '__________________'}
                    </strong>
                  </div>
                  <div className="flex justify-between gap-4">
                    <span>
                      Ref: Your application No:{' '}
                      <strong>{draft.discomRegNo || '__________________'}</strong>
                    </span>
                    <span>
                      Dated:{' '}
                      <strong>
                        {formatAnnexureDateDDMMYYYY(draft.applicationDate)}
                      </strong>
                    </span>
                  </div>
                </div>

                <div className="mt-6 ml-4 space-y-1.5">
                  <div className="font-bold">Sir/Madam,</div>
                  <div className="font-bold ml-6">Sub:</div>
                  <ol className="list-decimal ml-14 space-y-0.5 text-[11.5px]">
                    <li>Synchronization with the DISCOM Grid;</li>
                    <li>Installation of Meter (s);</li>
                    <li>Commercial Operation Date.</li>
                  </ol>
                </div>

                <p className="mt-6 text-[12px] leading-7">
                  Synchronization test of Solar Rooftop PV system of{' '}
                  <strong>{draft.installedKw}KW</strong>, installed on the Roof of
                  your Installation by <strong>{draft.vendorName}</strong> Bearing
                  Application No:{' '}
                  <strong>{draft.syncBearingAppNo || '__________________'}</strong> has
                  been conducted and your RTSPV System found satisfactory and
                  successfully synchronized with the DISCOM&rsquo;s grid. Meter with{' '}
                  <strong>
                    {draft.meterMake ||
                      '....................................................................'}
                  </strong>{' '}
                  No <strong>{draft.meterNo || '______________________'}</strong> has
                  been installed and sealed on DT{' '}
                  <strong>
                    {formatAnnexureDateDDMMYYYY(draft.dtDate) ||
                      '__________________'}
                  </strong>
                  .
                </p>

                <div className="mt-8 space-y-8">
                  <div>Yours faithfully,</div>
                  <div className="space-y-2 pt-4">
                    <div>(Signature of Officer)</div>
                    <div>Name and Designation:</div>
                    <div>Date:</div>
                    <div>Stamp:</div>
                  </div>
                </div>
              </div>
            )}

            {activeType === 'A2' && (
              <div className="space-y-6 mx-auto max-w-[740px]">
                {/* Page 1 */}
                <div className="bg-white text-slate-900 shadow-lg border border-slate-300 px-8 py-6 text-[11px]">
                  <QuotationCenteredLetterhead />
                  <div className="text-center text-base font-bold underline mb-3">
                    Project Completion Report for Grid-Connected Rooftop
                  </div>
                  <table className="w-full border-collapse border border-slate-800 text-[10.5px]">
                    <tbody>
                      <tr>
                        <td className="w-[40%] border border-slate-600 px-2 py-1">
                          PM Surya Ghar Application Reference Number
                        </td>
                        <td colSpan={3} className="border border-slate-600 px-2 py-1 font-bold">
                          {draft.pmSuryaAppRefNo || '—'}
                        </td>
                      </tr>
                      <tr>
                        <td className="border border-slate-600 px-2 py-1">
                          DISCOM Solar Roof Top Registration No
                        </td>
                        <td colSpan={3} className="border border-slate-600 px-2 py-1 font-bold">
                          {draft.discomRegNo || '—'}
                        </td>
                      </tr>
                      <tr>
                        <td className="border border-slate-600 px-2 py-1">SC No.</td>
                        <td colSpan={3} className="border border-slate-600 px-2 py-1 font-bold">
                          {draft.serviceNo || '—'}
                        </td>
                      </tr>
                      <tr>
                        <td className="border border-slate-600 px-2 py-1">
                          Installed by Vendor:
                        </td>
                        <td colSpan={3} className="border border-slate-600 px-2 py-1 font-bold">
                          {draft.vendorName}
                        </td>
                      </tr>
                      <tr>
                        <td className="border border-slate-600 px-2 py-1">
                          Contracted Load (KWp)
                        </td>
                        <td className="border border-slate-600 px-2 py-1 font-bold text-center">
                          {draft.contractedLoadKw || '—'}
                        </td>
                        <td className="border border-slate-600 px-2 py-1">
                          Installed SPV Capacity (KWp)
                        </td>
                        <td className="border border-slate-600 px-2 py-1 font-bold text-center">
                          {draft.installedKw || '—'}
                        </td>
                      </tr>
                      <tr>
                        <td className="border border-slate-600 px-2 py-1">DISCOM</td>
                        <td colSpan={3} className="border border-slate-600 px-2 py-1 font-bold text-center">
                          {draft.discomName || 'APEPDCL'}
                        </td>
                      </tr>
                      <tr>
                        <td className="border border-slate-600 px-2 py-1">
                          Category of the organization/beneficiary
                        </td>
                        <td className="border border-slate-600 px-2 py-1 font-bold text-center">
                          {draft.category}
                        </td>
                        <td className="border border-slate-600 px-2 py-1">
                          Name of the Consumer
                        </td>
                        <td className="border border-slate-600 px-2 py-1 font-bold">
                          {draft.customerName}
                        </td>
                      </tr>
                      <tr>
                        <td className="border border-slate-600 px-2 py-1">
                          Address of the organization/beneficiary
                        </td>
                        <td colSpan={3} className="border border-slate-600 px-2 py-1 font-bold">
                          {draft.address}
                        </td>
                      </tr>
                      <tr>
                        <td className="border border-slate-600 px-2 py-1">State:</td>
                        <td colSpan={3} className="border border-slate-600 px-2 py-1 font-bold text-center">
                          {draft.stateName || 'Andhra Pradesh'}
                        </td>
                      </tr>
                      <tr>
                        <td className="border border-slate-600 px-2 py-1">Mobile:</td>
                        <td className="border border-slate-600 px-2 py-1 font-bold text-center">
                          {draft.mobile || '—'}
                        </td>
                        <td className="border border-slate-600 px-2 py-1 text-center">
                          Email:
                        </td>
                        <td className="border border-slate-600 px-2 py-1 text-center">
                          {draft.email || '—'}
                        </td>
                      </tr>
                      <tr>
                        <td className="border border-slate-600 px-2 py-1">
                          Aadhar Card Number
                        </td>
                        <td colSpan={3} className="border border-slate-600 px-2 py-1 font-bold text-center">
                          {draft.aadharNo || '—'}
                        </td>
                      </tr>
                      <tr>
                        <td className="border border-slate-600 px-2 py-1 text-right">
                          Latitude:
                        </td>
                        <td className="border border-slate-600 px-2 py-1 font-bold text-center">
                          {draft.latitude || '—'}
                        </td>
                        <td className="border border-slate-600 px-2 py-1 font-bold text-center">
                          Longitude:
                        </td>
                        <td className="border border-slate-600 px-2 py-1 font-bold text-center">
                          {draft.longitude || '—'}
                        </td>
                      </tr>
                    </tbody>
                  </table>

                  <table className="w-full border-collapse border border-slate-800 text-[10.5px] mt-3">
                    <tbody>
                      <tr className="bg-slate-100 font-bold text-center">
                        <td colSpan={4} className="border border-slate-600 px-2 py-1">
                          Technology Description &amp; System Design / Specification
                        </td>
                      </tr>
                      <tr>
                        <td colSpan={4} className="border border-slate-600 px-2 py-1 font-bold">
                          1. Solar PV Module:
                        </td>
                      </tr>
                      <tr>
                        <td className="w-[40%] border border-slate-600 px-2 py-1">
                          Power of each PV Module (Wp) / Nos / Make
                        </td>
                        <td colSpan={3} className="border border-slate-600 px-2 py-1 font-bold text-center">
                          {draft.moduleWattageWp} / {draft.moduleCount} / {draft.moduleMake}
                        </td>
                      </tr>
                      <tr>
                        <td className="border border-slate-600 px-2 py-1">
                          Cumulative Capacity of Modules (KWp):
                        </td>
                        <td colSpan={3} className="border border-slate-600 px-2 py-1 font-bold">
                          {draft.installedKw}
                        </td>
                      </tr>
                      <tr>
                        <td className="border border-slate-600 px-2 py-1">
                          Solar cell technology:
                        </td>
                        <td className="border border-slate-600 px-2 py-1 font-bold text-center">
                          {draft.cellTechnology}
                        </td>
                        <td className="border border-slate-600 px-2 py-1 text-center">
                          Tilt Angle of Modules:
                        </td>
                        <td className="border border-slate-600 px-2 py-1 font-bold text-center">
                          {draft.tiltAngle}
                        </td>
                      </tr>
                      <tr>
                        <td className="border border-slate-600 px-2 py-1">
                          Module efficiency (in %):
                        </td>
                        <td className="border border-slate-600 px-2 py-1 text-center">
                          {draft.moduleEfficiencyPct}
                        </td>
                        <td className="border border-slate-600 px-2 py-1 text-center">
                          Azimuth
                        </td>
                        <td className="border border-slate-600 px-2 py-1 font-bold text-center">
                          {draft.azimuth}
                        </td>
                      </tr>
                      <tr>
                        <td className="border border-slate-600 px-2 py-1">
                          Indigenous or imported (Cell)
                        </td>
                        <td className="border border-slate-600 px-2 py-1 text-center">
                          {draft.cellOrigin}
                        </td>
                        <td className="border border-slate-600 px-2 py-1 text-center">
                          RFID passed Inside or outside:
                        </td>
                        <td className="border border-slate-600 px-2 py-1 text-center">
                          {draft.rfidPosition}
                        </td>
                      </tr>
                      <tr>
                        <td className="border border-slate-600 px-2 py-1">
                          Indigenous or imported (Module)
                        </td>
                        <td className="border border-slate-600 px-2 py-1 text-center">
                          {draft.moduleOrigin}
                        </td>
                        <td colSpan={2} className="border border-slate-600 px-2 py-1 text-[9.5px]">
                          *Supported by Appropriate Documentation
                        </td>
                      </tr>
                      <tr>
                        <td colSpan={4} className="border border-slate-600 px-2 py-1 font-bold">
                          2. Inverters:
                        </td>
                      </tr>
                      <tr>
                        <td className="border border-slate-600 px-2 py-1">
                          Type of inverter:
                        </td>
                        <td colSpan={3} className="border border-slate-600 px-2 py-1 text-center">
                          {draft.inverterType}
                        </td>
                      </tr>
                      <tr>
                        <td className="border border-slate-600 px-2 py-1">
                          Power of each PCU / No&rsquo;s Of inverters (KVA) / Make
                        </td>
                        <td colSpan={3} className="border border-slate-600 px-2 py-1 font-bold text-center">
                          {draft.inverterPowerKva} / {draft.inverterCount} / {draft.inverterMake}
                        </td>
                      </tr>
                      <tr>
                        <td className="border border-slate-600 px-2 py-1">
                          Capacity / Power of PCU / inverters (KVA)
                        </td>
                        <td className="border border-slate-600 px-2 py-1 font-bold text-center">
                          {draft.inverterCapacityRatedKva}
                        </td>
                        <td className="border border-slate-600 px-2 py-1 text-center">
                          Type of Charge Controller / MPPT
                        </td>
                        <td className="border border-slate-600 px-2 py-1 font-bold text-center">
                          {draft.chargeControllerType}
                        </td>
                      </tr>
                      <tr>
                        <td className="border border-slate-600 px-2 py-1">
                          Inverter efficiency (in %)
                        </td>
                        <td colSpan={3} className="border border-slate-600 px-2 py-1">
                          {draft.inverterEfficiencyPct}
                        </td>
                      </tr>
                      <tr>
                        <td className="border border-slate-600 px-2 py-1">
                          Grid connectivity level phase
                        </td>
                        <td className="border border-slate-600 px-2 py-1 font-bold text-center">
                          {draft.gridPhase}
                        </td>
                        <td className="border border-slate-600 px-2 py-1 text-center">
                          Grid connectivity level Voltage
                        </td>
                        <td className="border border-slate-600 px-2 py-1 font-bold text-center">
                          {draft.gridVoltage}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>

                {/* Page 2: Sections 3 to 10 */}
                <div className="bg-white text-slate-900 shadow-lg border border-slate-300 px-8 py-6 text-[11px]">
                  <table className="w-full border-collapse border border-slate-800 text-[10.5px]">
                    <tbody>
                      <tr>
                        <td colSpan={4} className="border border-slate-600 px-2 py-1 font-bold">
                          3. Mounting Structures
                        </td>
                      </tr>
                      <tr>
                        <td className="w-[36%] border border-slate-600 px-2 py-1">Type</td>
                        <td className="w-[22%] border border-slate-600 px-2 py-1 text-center">
                          {draft.structureType}
                        </td>
                        <td className="w-[20%] border border-slate-600 px-2 py-1">
                          Surface Finish
                        </td>
                        <td className="w-[22%] border border-slate-600 px-2 py-1 text-center">
                          {draft.structureFinish}
                        </td>
                      </tr>
                      <tr>
                        <td className="border border-slate-600 px-2 py-1">Material</td>
                        <td className="border border-slate-600 px-2 py-1 text-center">
                          {draft.structureMaterial}
                        </td>
                        <td className="border border-slate-600 px-2 py-1">
                          Wind Speed Tolerance
                        </td>
                        <td className="border border-slate-600 px-2 py-1 text-center">
                          {draft.windSpeedTolerance}
                        </td>
                      </tr>
                      <tr>
                        <td colSpan={4} className="border border-slate-600 px-2 py-1 font-bold">
                          4. Cables:
                        </td>
                      </tr>
                      <tr>
                        <td className="border border-slate-600 px-2 py-1">DC Cable Make</td>
                        <td className="border border-slate-600 px-2 py-1 text-center">
                          {draft.dcCableMake}
                        </td>
                        <td className="border border-slate-600 px-2 py-1">Size</td>
                        <td className="border border-slate-600 px-2 py-1 text-center">
                          {draft.dcCableSize}
                        </td>
                      </tr>
                      <tr>
                        <td className="border border-slate-600 px-2 py-1">
                          AC Cable Make (Inverter to ACDB)
                        </td>
                        <td className="border border-slate-600 px-2 py-1 text-center">
                          {draft.acCableInvToAcdbMake}
                        </td>
                        <td className="border border-slate-600 px-2 py-1">Size</td>
                        <td className="border border-slate-600 px-2 py-1 text-center">
                          {draft.acCableInvToAcdbSize}
                        </td>
                      </tr>
                      <tr>
                        <td className="border border-slate-600 px-2 py-1">
                          AC Cable Make (ACDB to Electrical Panel)
                        </td>
                        <td className="border border-slate-600 px-2 py-1 text-center">
                          {draft.acCableAcdbToPanelMake}
                        </td>
                        <td className="border border-slate-600 px-2 py-1">Size</td>
                        <td className="border border-slate-600 px-2 py-1 text-center">
                          {draft.acCableAcdbToPanelSize}
                        </td>
                      </tr>
                      <tr>
                        <td className="border border-slate-600 px-2 py-1">Conductor</td>
                        <td className="border border-slate-600 px-2 py-1 text-center">
                          {draft.conductorType}
                        </td>
                        <td className="border border-slate-600 px-2 py-1">
                          Insulation/sheath
                        </td>
                        <td className="border border-slate-600 px-2 py-1 text-center">
                          {draft.insulationType}
                        </td>
                      </tr>
                      <tr>
                        <td colSpan={4} className="border border-slate-600 px-2 py-1 font-bold">
                          5. JUNCTION BOX &amp; DISTRIBUTION BOARDS
                        </td>
                      </tr>
                      <tr>
                        <td className="border border-slate-600 px-2 py-1">ACDB</td>
                        <td className="border border-slate-600 px-2 py-1 text-center">
                          {draft.acdbDesc}
                        </td>
                        <td className="border border-slate-600 px-2 py-1 text-center">Nos.</td>
                        <td className="border border-slate-600 px-2 py-1 font-bold text-center">
                          {draft.acdbQty}
                        </td>
                      </tr>
                      <tr>
                        <td className="border border-slate-600 px-2 py-1">DCDB</td>
                        <td className="border border-slate-600 px-2 py-1 text-center">
                          {draft.dcdbDesc}
                        </td>
                        <td className="border border-slate-600 px-2 py-1 text-center">Nos.</td>
                        <td className="border border-slate-600 px-2 py-1 font-bold text-center">
                          {draft.dcdbQty}
                        </td>
                      </tr>
                      <tr>
                        <td colSpan={4} className="border border-slate-600 px-2 py-1 font-bold">
                          6. EARTHING &amp; LIGHTNING PROTECTION
                        </td>
                      </tr>
                      <tr>
                        <td colSpan={4} className="border border-slate-600 px-2 py-1">
                          EQUIPMENT EARTHING
                        </td>
                      </tr>
                      <tr>
                        <td className="border border-slate-600 px-2 py-1">AC (Nos.)</td>
                        <td className="border border-slate-600 px-2 py-1 font-bold text-center">
                          {draft.earthingAcNos}
                        </td>
                        <td className="border border-slate-600 px-2 py-1 text-center">
                          Earth Resistance
                        </td>
                        <td className="border border-slate-600 px-2 py-1 font-bold text-center">
                          {draft.earthingAcOhm}
                        </td>
                      </tr>
                      <tr>
                        <td className="border border-slate-600 px-2 py-1">DC (Nos.)</td>
                        <td className="border border-slate-600 px-2 py-1 font-bold text-center">
                          {draft.earthingDcNos}
                        </td>
                        <td className="border border-slate-600 px-2 py-1 text-center">
                          Earth Resistance
                        </td>
                        <td className="border border-slate-600 px-2 py-1 font-bold text-center">
                          {draft.earthingDcOhm}
                        </td>
                      </tr>
                      <tr>
                        <td colSpan={4} className="border border-slate-600 px-2 py-1">
                          LIGHTNING ARRESTORS (LA)
                        </td>
                      </tr>
                      <tr>
                        <td className="border border-slate-600 px-2 py-1">Type</td>
                        <td colSpan={3} className="border border-slate-600 px-2 py-1">
                          {draft.laType}
                        </td>
                      </tr>
                      <tr>
                        <td className="border border-slate-600 px-2 py-1">LA (Nos.)</td>
                        <td className="border border-slate-600 px-2 py-1 font-bold text-center">
                          {draft.earthingLaNos}
                        </td>
                        <td className="border border-slate-600 px-2 py-1 text-center">
                          Earth Resistance
                        </td>
                        <td className="border border-slate-600 px-2 py-1 font-bold text-center">
                          {draft.earthingLaOhm}
                        </td>
                      </tr>
                      <tr>
                        <td colSpan={4} className="border border-slate-600 px-2 py-1 font-bold">
                          7. Online Monitoring Mechanism:
                        </td>
                      </tr>
                      <tr>
                        <td className="border border-slate-600 px-2 py-1">Web Portal:</td>
                        <td colSpan={3} className="border border-slate-600 px-2 py-1">
                          {draft.monitoringWebPortal}
                        </td>
                      </tr>
                      <tr>
                        <td className="border border-slate-600 px-2 py-1">USER ID:</td>
                        <td className="border border-slate-600 px-2 py-1">
                          {draft.monitoringUserId}
                        </td>
                        <td className="border border-slate-600 px-2 py-1 text-center">
                          Password :
                        </td>
                        <td className="border border-slate-600 px-2 py-1">
                          {draft.monitoringPassword}
                        </td>
                      </tr>
                      <tr>
                        <td colSpan={4} className="border border-slate-600 px-2 py-1 font-bold">
                          8. Weather Monitoring
                        </td>
                      </tr>
                      <tr>
                        <td className="border border-slate-600 px-2 py-1">
                          Solar Irradiance (Pyranometer- Class IInd or Better)
                        </td>
                        <td className="border border-slate-600 px-2 py-1 text-center">
                          {draft.pyranometerSpec}
                        </td>
                        <td className="border border-slate-600 px-2 py-1 text-center">
                          Temperature
                        </td>
                        <td className="border border-slate-600 px-2 py-1 text-center">
                          {draft.temperatureSpec}
                        </td>
                      </tr>
                      <tr>
                        <td className="border border-slate-600 px-2 py-1">
                          Wind Speed Sensor
                        </td>
                        <td className="border border-slate-600 px-2 py-1 text-center">
                          {draft.windSensorSpec}
                        </td>
                        <td className="border border-slate-600 px-2 py-1" />
                        <td className="border border-slate-600 px-2 py-1" />
                      </tr>
                      <tr>
                        <td className="border border-slate-600 px-2 py-1 font-medium">
                          9. Fire Fighting Device / System
                        </td>
                        <td className="border border-slate-600 px-2 py-1 text-center">
                          {draft.fireFightingSpec}
                        </td>
                        <td className="border border-slate-600 px-2 py-1" />
                        <td className="border border-slate-600 px-2 py-1" />
                      </tr>
                      <tr>
                        <td className="border border-slate-600 px-2 py-1 font-medium">
                          10. Danger Board
                        </td>
                        <td className="border border-slate-600 px-2 py-1 text-center">
                          {draft.dangerBoardSpec}
                        </td>
                        <td className="border border-slate-600 px-2 py-1 text-center">:</td>
                        <td className="border border-slate-600 px-2 py-1" />
                      </tr>
                    </tbody>
                  </table>

                  <div className="flex justify-between items-end mt-6 text-[10.5px]">
                    <div className="font-bold">
                      Date: {formatAnnexureDateDDMMYYYY(draft.reportDate)}
                    </div>
                    <div className="flex flex-col items-center">
                      {draft.includeStampSignature && (
                        <img
                          src="/grace-stamp.png"
                          alt="Grace Home Needs Stamp & Signature"
                          className="h-14 w-auto object-contain mb-1"
                        />
                      )}
                      <div>(Signature of Vendor)</div>
                      <div>With Stamp</div>
                    </div>
                  </div>
                </div>

                {/* Page 3: Commissioning Test Report */}
                <div className="bg-white text-slate-900 shadow-lg border border-slate-300 px-8 py-6 text-[11px]">
                  <div className="text-center text-sm font-bold underline mb-3">
                    Commissioning Test Report: Solar Project {draft.installedKw} KW
                  </div>

                  <div className="text-[10.5px] mb-1">
                    Inverter Testing (DC) Side: No. Of Inverters{' '}
                    {Number(draft.inverterCount) || 1} Nos
                  </div>
                  <table className="w-full border-collapse border border-slate-800 text-[10.5px] text-center">
                    <thead className="bg-slate-100 font-bold">
                      <tr>
                        <th className="border border-slate-600 px-2 py-1">Inverter S.No.</th>
                        <th className="border border-slate-600 px-2 py-1">Capacity</th>
                        <th className="border border-slate-600 px-2 py-1">String1: Voc</th>
                        <th className="border border-slate-600 px-2 py-1">String2: Voc</th>
                        <th className="border border-slate-600 px-2 py-1">Remark</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr className="font-bold">
                        <td className="border border-slate-600 px-2 py-1">
                          {draft.inverterSerialNo || '—'}
                        </td>
                        <td className="border border-slate-600 px-2 py-1">
                          {draft.inverterPowerKva}KW
                        </td>
                        <td className="border border-slate-600 px-2 py-1">{draft.string1Voc}</td>
                        <td className="border border-slate-600 px-2 py-1">{draft.string2Voc}</td>
                        <td className="border border-slate-600 px-2 py-1">-</td>
                      </tr>
                    </tbody>
                  </table>

                  <div className="text-[10.5px] mt-4 mb-1">
                    Inverter Testing (AC) Phase - {draft.gridPhase.toUpperCase()}
                  </div>
                  <table className="w-full border-collapse border border-slate-800 text-[10px] text-center">
                    <thead className="bg-slate-100 font-bold">
                      <tr>
                        <th className="border border-slate-600 px-1.5 py-1">Inverter S.No.</th>
                        <th className="border border-slate-600 px-1.5 py-1">Capacity</th>
                        <th className="border border-slate-600 px-1.5 py-1">R-Y / P-N</th>
                        <th className="border border-slate-600 px-1.5 py-1">Y-B</th>
                        <th className="border border-slate-600 px-1.5 py-1">B-R</th>
                        <th className="border border-slate-600 px-1.5 py-1">R-N</th>
                        <th className="border border-slate-600 px-1.5 py-1">Y-N</th>
                        <th className="border border-slate-600 px-1.5 py-1">B-N</th>
                        <th className="border border-slate-600 px-1.5 py-1">Remark</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr className="font-bold">
                        <td className="border border-slate-600 px-1.5 py-1">
                          {draft.inverterSerialNo || '—'}
                        </td>
                        <td className="border border-slate-600 px-1.5 py-1">
                          {draft.inverterPowerKva} KW
                        </td>
                        <td className="border border-slate-600 px-1.5 py-1">
                          {draft.inverterAcVoltage}
                        </td>
                        <td className="border border-slate-600 px-1.5 py-1" />
                        <td className="border border-slate-600 px-1.5 py-1" />
                        <td className="border border-slate-600 px-1.5 py-1" />
                        <td className="border border-slate-600 px-1.5 py-1" />
                        <td className="border border-slate-600 px-1.5 py-1" />
                        <td className="border border-slate-600 px-1.5 py-1">-</td>
                      </tr>
                    </tbody>
                  </table>

                  <div className="text-[10.5px] mt-4 mb-1">
                    ACDB &amp; Meter Panel Testing – {draft.gridPhase}
                  </div>
                  <table className="w-full border-collapse border border-slate-800 text-[10px] text-center">
                    <tbody>
                      <tr className="bg-slate-100 font-bold">
                        <td rowSpan={2} className="border border-slate-600 px-2 py-1 font-bold">
                          ACDB (V)
                        </td>
                        <td className="border border-slate-600 px-1.5 py-1">R-Y / P-N</td>
                        <td className="border border-slate-600 px-1.5 py-1">Y-B</td>
                        <td className="border border-slate-600 px-1.5 py-1">B-R</td>
                        <td className="border border-slate-600 px-1.5 py-1">R-N</td>
                        <td className="border border-slate-600 px-1.5 py-1">Y-N</td>
                        <td className="border border-slate-600 px-1.5 py-1">B-N</td>
                        <td className="border border-slate-600 px-1.5 py-1">Remark</td>
                      </tr>
                      <tr className="font-bold">
                        <td className="border border-slate-600 px-1.5 py-1">{draft.acdbVoltage}</td>
                        <td className="border border-slate-600 px-1.5 py-1" />
                        <td className="border border-slate-600 px-1.5 py-1" />
                        <td className="border border-slate-600 px-1.5 py-1" />
                        <td className="border border-slate-600 px-1.5 py-1" />
                        <td className="border border-slate-600 px-1.5 py-1" />
                        <td className="border border-slate-600 px-1.5 py-1">-</td>
                      </tr>
                    </tbody>
                  </table>

                  <div className="text-[10.5px] mt-4 mb-1">
                    Earthing Pit Details: No Of Earth Pits {totalEarthPits} No&rsquo;s
                  </div>
                  <table className="w-full border-collapse border border-slate-800 text-[10.5px] text-center">
                    <thead className="bg-slate-100 font-bold">
                      <tr>
                        <th className="border border-slate-600 px-2 py-1" />
                        <th className="border border-slate-600 px-2 py-1">Earthing AC</th>
                        <th className="border border-slate-600 px-2 py-1">Earthing DC</th>
                        <th className="border border-slate-600 px-2 py-1">Earthing LA</th>
                        <th className="border border-slate-600 px-2 py-1">Remark</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr className="font-bold">
                        <td className="border border-slate-600 px-2 py-1 font-normal">
                          Earth Test Value (Ohm)
                        </td>
                        <td className="border border-slate-600 px-2 py-1">{draft.earthingAcOhm}</td>
                        <td className="border border-slate-600 px-2 py-1">{draft.earthingDcOhm}</td>
                        <td className="border border-slate-600 px-2 py-1">{draft.earthingLaOhm}</td>
                        <td className="border border-slate-600 px-2 py-1">-</td>
                      </tr>
                    </tbody>
                  </table>

                  <div className="mt-5 text-[10.5px] font-bold">
                    Date: {formatAnnexureDateDDMMYYYY(draft.reportDate)}
                  </div>

                  <div className="flex justify-between items-end mt-4 text-[10.5px]">
                    <div className="flex flex-col items-center">
                      {draft.includeStampSignature && (
                        <img
                          src="/grace-stamp.png"
                          alt="Site Engineer Stamp & Signature"
                          className="h-14 w-auto object-contain mb-1"
                        />
                      )}
                      <div className="font-bold">Site Engineer.</div>
                    </div>
                    <div className="flex flex-col items-center">
                      {draft.includeStampSignature && (
                        <img
                          src="/grace-stamp.png"
                          alt="Grace Home Needs Stamp & Signature"
                          className="h-14 w-auto object-contain mb-1"
                        />
                      )}
                      <div>(Signature of Vendor)</div>
                      <div>With Stamp</div>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {activeType === 'A3' && (
              <div className="mx-auto max-w-[740px] bg-white text-slate-900 shadow-lg border border-slate-300 px-10 py-8 text-[11.5px] leading-relaxed font-sans">
                <QuotationCenteredLetterhead />
                <div className="text-center">
                  <div className="font-bold text-xs">Annexure–A</div>
                  <div className="font-bold text-sm mt-1">
                    Undertaking/Self – Declaration for domestic content requirement fulfillment
                  </div>
                </div>

                <p className="mt-5 text-[11.5px] leading-6">
                  This is to certify that <strong>{draft.vendorName}</strong> has
                  installed <strong>{draft.installedKw} KW [Capacity]</strong> Grid
                  Connected Rooftop Solar PV Power Plant for{' '}
                  <strong>{draft.customerName}</strong>, Address:{' '}
                  <strong>{draft.address}</strong>. It is hereby undertaken that the PV
                  modules installed for the above-mentioned project are domestically
                  manufactured using domestic manufactured solar cells. The details of
                  installed PV Modules are as follows:
                </p>

                <div className="mt-4 space-y-1 text-[11.5px]">
                  <div>
                    2. PV Module Capacity : <strong>{draft.moduleWattageWp} Wp</strong>
                  </div>
                  <div>
                    I) Number of PV Modules : <strong>{draft.moduleCount}</strong>
                  </div>
                  <div>II) S. No of PV Module : List Enclosed</div>
                  <div>
                    III) PV Module Make : <strong>{draft.moduleMake}</strong>
                  </div>
                  <div>
                    IV) Purchase Order Number : <strong>{draft.poNumber || '—'}</strong>
                  </div>
                  <div>
                    V) Purchase Order Date :{' '}
                    <strong>{formatAnnexureDateDDMMYYYY(draft.poDate)}</strong>
                  </div>
                  <div>
                    VI) Cell manufacturer&rsquo;s Name :{' '}
                    <strong>{draft.cellManufacturer || '—'}</strong>
                  </div>
                </div>

                <div className="mt-3 text-[11.5px]">
                  <span className="font-bold">VII) Panel No&rsquo;s :</span>
                  {serials.length === 0 ? (
                    <span className="text-slate-400 ml-2">
                      Add panel serial numbers on the left
                    </span>
                  ) : (
                    <div className="grid grid-cols-2 gap-x-6 gap-y-1 ml-12 mt-1 font-bold font-mono text-[11px]">
                      {serials.map((sn, i) => (
                        <div key={i}>{sn}</div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="mt-5 space-y-3 text-[11px] leading-6">
                  <p className="ml-4">
                    1. The above undertaking is based on the certificate issued by PV
                    Module manufacturer / supplier while supplying the above-mentioned
                    order.
                  </p>
                  <p>
                    I, <strong>K ANANDA KUMAR</strong>, on behalf of{' '}
                    <strong>{draft.vendorName}</strong>, further declare that the
                    information given above is true and correct and nothing has been
                    concealed therein. If anything is found incorrect at any stage then
                    the due central financial assistance (CFA) that I have not charged
                    from the consumer can be withheld and appropriate action may be taken
                    against me and my company for wrong declaration; supporting documents
                    and proof of the above information will be provided as and when
                    requested by MNRE.
                  </p>
                </div>

                <div className="mt-4 flex justify-end">
                  {draft.includeStampSignature && (
                    <img
                      src="/grace-stamp.png"
                      alt="Grace Home Needs Stamp & Signature"
                      className="h-16 w-auto object-contain"
                    />
                  )}
                </div>

                <div className="mt-2 flex justify-between items-start text-[11px] font-bold">
                  <div className="space-y-1.5">
                    <div>Name &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;: K ANANDA KUMAR</div>
                    <div>Designation : PROPRIETOR</div>
                    <div>Phone &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;: 9948097549</div>
                    <div>Email &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;: gracehomeneeds@gmail.com</div>
                  </div>
                  <div>For {draft.vendorName}</div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Sticky Bottom Actions */}
        <div className="px-6 py-3.5 border-t border-gst-border bg-gst-surface flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0">
          <div className="text-xs text-gst-muted">
            {savedAt || 'Auto-saving annexure draft locally (shared across A1, A2 & A3)'}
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
                  ? 'Generating...'
                  : `Download ${activeType} DOCX`}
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
                  : `Download ${activeType} PDF`}
              </span>
            </button>
          </div>
        </div>
      </div>
    </Modal>
  );
}
