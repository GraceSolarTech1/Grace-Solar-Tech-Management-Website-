'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Calculator } from 'lucide-react';
import { Modal } from '@/components/common/ui';
import { useGraceStore } from '@/lib/repositories/grace-store';
import { formatINR } from '@/lib/utils';
import type {
  BranchName,
  Lead,
  LeadSource,
  LoanStatus,
  SalesStage,
  StageStatus,
} from '@/types';

const BRANCH_OPTIONS: BranchName[] = ['Eluru', 'Chintalapudi', 'Jangareddygudem', 'B2B'];
const SOURCE_OPTIONS: LeadSource[] = [
  'Referral',
  'Field marketing',
  'Instagram',
  'Facebook',
  'Google',
  'Walk-in',
  'Other',
];
const STAGE_OPTIONS: SalesStage[] = [
  'Loan pending',
  'Name changing',
  'Won',
  'New',
  'Contacted',
  'Qualified',
  'Proposal',
  'Lost',
];
const METER_NAME_OPTIONS: StageStatus[] = [
  'Not reviewed',
  'Not required',
  'Pending',
  'In progress',
  'Completed',
  'Needs review',
];
const LOAN_OPTIONS: LoanStatus[] = [
  'Not needed',
  'Applied',
  'Documents pending',
  'Disbursed',
  'Submitted',
  'Sanctioned',
  'Not Applied',
  'Self-Funded',
];
const INSTALL_OPTIONS: StageStatus[] = [
  'Not scheduled',
  'Scheduled',
  'In progress',
  'Completed',
  'Not reviewed',
];
const CIVIL_OPTIONS: StageStatus[] = [
  'Not reviewed',
  'Not applicable',
  'Pending',
  'In progress',
  'Completed',
  'Needs review',
];
const NET_METER_OPTIONS: StageStatus[] = [
  'Not reviewed',
  'Replacement pending',
  'Replaced',
  'Pending',
  'In progress',
  'Completed',
];
const SUBSIDY_OPTIONS: StageStatus[] = [
  'Not reviewed',
  'Redemption pending',
  'Redeemed',
  'Pending',
  'In progress',
  'Completed',
];

function generateLeadId(): string {
  const chars = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  let suffix = '';
  for (let i = 0; i < 6; i += 1) {
    suffix += chars[Math.floor(Math.random() * chars.length)];
  }
  return `GST-MW${suffix}`;
}

export function LeadFormModal({
  open,
  onClose,
  initialLead,
}: {
  open: boolean;
  onClose: () => void;
  initialLead?: Lead | null;
}) {
  const router = useRouter();
  const { employees, addLead, updateLead, selectedBranch, session } = useGraceStore();
  const isEditing = Boolean(initialLead);

  const defaultBranch: BranchName =
    selectedBranch !== 'All Branches' ? selectedBranch : 'Eluru';

  const [form, setForm] = useState({
    id: '',
    leadDate: '2026-11-29',
    customerName: '',
    phoneNumber: '',
    branch: defaultBranch,
    salesOwnerName: 'KUMAR Sales',
    leadSource: 'Referral' as LeadSource,
    referredBy: '',
    referrerPhone: '',
    systemCapacityKw: '3',
    quoteOrderValue: '0',
    salesStage: 'Loan pending' as SalesStage,
    nextFollowUpDate: '',
    notes: '',
    meterNameChangeStatus: 'Not reviewed' as StageStatus,
    currentNameOnElectricityMeter: '',
    loanStatus: 'Applied' as LoanStatus,
    installationStatus: 'Not scheduled' as StageStatus,
    civilWorkStatus: 'Not reviewed' as StageStatus,
    netMeterStatus: 'Not reviewed' as StageStatus,
    subsidyStatus: 'Not reviewed' as StageStatus,
  });

  const [errors, setErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!open) return;
    setErrors({});
    if (initialLead) {
      setForm({
        id: initialLead.id,
        leadDate: initialLead.leadDate,
        customerName: initialLead.customerName,
        phoneNumber: initialLead.phoneNumber,
        branch: initialLead.branch,
        salesOwnerName: initialLead.salesOwnerName,
        leadSource: initialLead.leadSource,
        referredBy: initialLead.referredBy || '',
        referrerPhone: initialLead.referrerPhone || '',
        systemCapacityKw: String(initialLead.systemCapacityKw),
        quoteOrderValue: String(initialLead.quoteOrderValue),
        salesStage: initialLead.salesStage,
        nextFollowUpDate: initialLead.nextFollowUpDate,
        notes: initialLead.notes,
        meterNameChangeStatus: initialLead.meterNameChangeStatus,
        currentNameOnElectricityMeter: initialLead.currentNameOnElectricityMeter,
        loanStatus: initialLead.loanStatus,
        installationStatus: initialLead.installationStatus,
        civilWorkStatus: initialLead.civilWorkStatus,
        netMeterStatus: initialLead.netMeterStatus,
        subsidyStatus: initialLead.subsidyStatus,
      });
    } else {
      const b = selectedBranch !== 'All Branches' ? selectedBranch : 'Eluru';
      const defaultOwner =
        b === 'Chintalapudi'
          ? 'Madhuri'
          : b === 'Jangareddygudem'
          ? 'JRG SALES'
          : b === 'B2B'
          ? 'B2B Operator'
          : 'KUMAR Sales';
      setForm({
        id: generateLeadId(),
        leadDate: new Date().toISOString().slice(0, 10),
        customerName: '',
        phoneNumber: '',
        branch: b,
        salesOwnerName: defaultOwner,
        leadSource: 'Referral',
        referredBy: '',
        referrerPhone: '',
        systemCapacityKw: '3',
        quoteOrderValue: '0',
        salesStage: 'Loan pending',
        nextFollowUpDate: '',
        notes: '',
        meterNameChangeStatus: 'Not reviewed',
        currentNameOnElectricityMeter: '',
        loanStatus: 'Applied',
        installationStatus: 'Not scheduled',
        civilWorkStatus: 'Not reviewed',
        netMeterStatus: 'Not reviewed',
        subsidyStatus: 'Not reviewed',
      });
    }
  }, [open, initialLead, selectedBranch]);

  function validate(): boolean {
    const nextErrors: Record<string, string> = {};
    if (!form.id.trim()) nextErrors.id = 'Lead ID is required.';
    if (!form.customerName.trim()) nextErrors.customerName = 'Customer name is required.';
    const digits = form.phoneNumber.replace(/\D/g, '');
    if (digits.length < 10) {
      nextErrors.phoneNumber = 'Enter a valid 10-digit phone number.';
    }
    if (!form.leadDate) nextErrors.leadDate = 'Lead date is required.';
    if (!form.salesOwnerName.trim()) {
      nextErrors.salesOwnerName = 'Sales owner is required.';
    }
    const cap = Number(form.systemCapacityKw);
    if (!Number.isFinite(cap) || cap <= 0 || cap > 500) {
      nextErrors.systemCapacityKw = 'Capacity must be between 0.5 and 500 kW.';
    }
    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  }

  function submitLead(openBomAfterSave: boolean) {
    if (!validate()) return;

    const matchedEmp = employees.find(
      (emp) => emp.name.toLowerCase() === form.salesOwnerName.trim().toLowerCase()
    );
    const nowIso = new Date().toISOString();

    const payload: Lead = {
      id: form.id.trim(),
      leadDate: form.leadDate,
      customerId: initialLead?.customerId || `CUST-${Date.now().toString().slice(-4)}`,
      customerName: form.customerName.trim(),
      phoneNumber: form.phoneNumber.trim(),
      branch: form.branch,
      salesOwnerId: matchedEmp?.id || initialLead?.salesOwnerId || 'emp-kumar',
      salesOwnerName: form.salesOwnerName.trim(),
      leadSource: form.leadSource,
      referredBy: form.referredBy.trim() || undefined,
      referrerPhone: form.referrerPhone.trim() || undefined,
      systemCapacityKw: Number(form.systemCapacityKw),
      quoteOrderValue: isEditing ? Number(form.quoteOrderValue) || 0 : 0,
      salesStage: form.salesStage,
      nextFollowUpDate: form.nextFollowUpDate,
      notes: form.notes.trim(),
      meterNameChangeStatus: form.meterNameChangeStatus,
      currentNameOnElectricityMeter: form.currentNameOnElectricityMeter.trim(),
      loanStatus: form.loanStatus,
      installationStatus: form.installationStatus,
      civilWorkStatus: form.civilWorkStatus,
      netMeterStatus: form.netMeterStatus,
      subsidyStatus: form.subsidyStatus,
      followUpHistory: initialLead?.followUpHistory || [],
      createdAt: initialLead?.createdAt || nowIso,
      updatedAt: nowIso,
    };

    if (isEditing) {
      updateLead(payload);
    } else {
      addLead(payload);
    }
    onClose();
    if (openBomAfterSave) {
      router.push(`/projects?leadId=${encodeURIComponent(payload.id)}&tab=bom`);
    }
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    submitLead(false);
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={isEditing ? 'Edit lead' : 'Add lead'}
      maxWidth="max-w-3xl"
    >
      <form onSubmit={handleSubmit} className="space-y-4 text-xs">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <Field label="Lead ID *" error={errors.id}>
            <input
              type="text"
              value={form.id}
              disabled={isEditing}
              onChange={(e) => setForm({ ...form, id: e.target.value })}
              className={inputCls(errors.id)}
            />
          </Field>
          <Field label="Lead date *" error={errors.leadDate}>
            <input
              type="date"
              value={form.leadDate}
              onChange={(e) => setForm({ ...form, leadDate: e.target.value })}
              className={inputCls(errors.leadDate)}
            />
          </Field>

          <Field label="Customer name *" error={errors.customerName}>
            <input
              type="text"
              placeholder="Customer full name"
              value={form.customerName}
              onChange={(e) => setForm({ ...form, customerName: e.target.value })}
              className={inputCls(errors.customerName)}
            />
          </Field>
          <Field label="Phone" error={errors.phoneNumber}>
            <input
              type="text"
              placeholder="10-digit mobile number"
              value={form.phoneNumber}
              onChange={(e) => setForm({ ...form, phoneNumber: e.target.value })}
              className={inputCls(errors.phoneNumber)}
            />
          </Field>

          <Field label="Branch *">
            <select
              disabled={session.assignedBranch !== 'All Branches'}
              value={form.branch}
              onChange={(e) =>
                setForm({ ...form, branch: e.target.value as BranchName })
              }
              className={inputCls()}
            >
              {BRANCH_OPTIONS.map((b) => (
                <option key={b} value={b}>
                  {b}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Sales owner *" error={errors.salesOwnerName}>
            <input
              type="text"
              list="sales-owner-suggestions"
              value={form.salesOwnerName}
              onChange={(e) =>
                setForm({ ...form, salesOwnerName: e.target.value })
              }
              placeholder="e.g., KUMAR Sales, Grace, Madhuri"
              className={inputCls(errors.salesOwnerName)}
            />
            <datalist id="sales-owner-suggestions">
              <option value="KUMAR Sales" />
              <option value="Grace" />
              <option value="Madhuri" />
              <option value="JRG SALES" />
              <option value="B2B Operator" />
              {employees.map((e) => (
                <option key={e.id} value={e.name} />
              ))}
            </datalist>
          </Field>

          <Field label="Lead source *">
            <select
              value={form.leadSource}
              onChange={(e) =>
                setForm({ ...form, leadSource: e.target.value as LeadSource })
              }
              className={inputCls()}
            >
              {SOURCE_OPTIONS.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Referred by / పరిచయం చేసిన వ్యక్తి పేరు">
            <input
              type="text"
              placeholder="Referrer name"
              value={form.referredBy}
              onChange={(e) => setForm({ ...form, referredBy: e.target.value })}
              className={inputCls()}
            />
          </Field>

          <Field label="Referrer phone (optional)">
            <input
              type="text"
              placeholder="Referrer mobile number"
              value={form.referrerPhone}
              onChange={(e) => setForm({ ...form, referrerPhone: e.target.value })}
              className={inputCls()}
            />
          </Field>
          <Field label="System capacity (kW) *" error={errors.systemCapacityKw}>
            <input
              type="number"
              step="0.5"
              value={form.systemCapacityKw}
              onChange={(e) =>
                setForm({ ...form, systemCapacityKw: e.target.value })
              }
              className={inputCls(errors.systemCapacityKw)}
            />
          </Field>
        </div>

        {/* Highlighted Meter Name Change Section matching reference workflow */}
        <div className="rounded-xl border border-[#E5A83B]/45 bg-[#E5A83B]/10 p-4 grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <label className="block text-[11px] font-semibold text-gst-forest mb-1">
              Meter name change *
            </label>
            <select
              value={form.meterNameChangeStatus}
              onChange={(e) =>
                setForm({
                  ...form,
                  meterNameChangeStatus: e.target.value as StageStatus,
                })
              }
              className={inputCls()}
            >
              {METER_NAME_OPTIONS.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
            <p className="text-[10px] text-gst-muted mt-1.5 leading-relaxed">
              Not reviewed: ఇంకా చూడలేదు · Not required: మార్పు అవసరం లేదు · Pending / In progress: మార్పు చేయాలి · Completed: పేరు మార్పు పూర్తయింది
            </p>
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-gst-forest mb-1">
              Current name on electricity meter (optional)
            </label>
            <input
              type="text"
              placeholder="Name printed on current electricity bill"
              value={form.currentNameOnElectricityMeter}
              onChange={(e) =>
                setForm({ ...form, currentNameOnElectricityMeter: e.target.value })
              }
              className={inputCls()}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          {isEditing ? (
            <Field label="Quote / order value (from BOM & Costing)">
              <input
                type="text"
                readOnly
                value={
                  Number(form.quoteOrderValue) > 0
                    ? formatINR(Number(form.quoteOrderValue))
                    : 'Pending BOM Costing'
                }
                className={inputCls()}
              />
            </Field>
          ) : (
            <div className="rounded-lg border border-gst-border bg-gst-canvas px-3 py-2 flex items-center text-[11px] text-gst-ink">
              Quote INR is calculated after adding items in <strong className="ml-1 text-gst-forest">BOM &amp; Costing</strong>.
            </div>
          )}
          <Field label="Sales stage *">
            <select
              value={form.salesStage}
              onChange={(e) =>
                setForm({ ...form, salesStage: e.target.value as SalesStage })
              }
              className={inputCls()}
            >
              {STAGE_OPTIONS.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </Field>

          <Field label="Next follow-up">
            <input
              type="date"
              value={form.nextFollowUpDate}
              onChange={(e) =>
                setForm({ ...form, nextFollowUpDate: e.target.value })
              }
              className={inputCls()}
            />
          </Field>
          <Field label="Loan status *">
            <select
              value={form.loanStatus}
              onChange={(e) =>
                setForm({ ...form, loanStatus: e.target.value as LoanStatus })
              }
              className={inputCls()}
            >
              {LOAN_OPTIONS.map((l) => (
                <option key={l} value={l}>
                  {l}
                </option>
              ))}
            </select>
          </Field>

          <Field label="Installation status *">
            <select
              value={form.installationStatus}
              onChange={(e) =>
                setForm({
                  ...form,
                  installationStatus: e.target.value as StageStatus,
                })
              }
              className={inputCls()}
            >
              {INSTALL_OPTIONS.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Civil work *">
            <select
              value={form.civilWorkStatus}
              onChange={(e) =>
                setForm({
                  ...form,
                  civilWorkStatus: e.target.value as StageStatus,
                })
              }
              className={inputCls()}
            >
              {CIVIL_OPTIONS.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </Field>

          <Field label="Net meter *">
            <select
              value={form.netMeterStatus}
              onChange={(e) =>
                setForm({
                  ...form,
                  netMeterStatus: e.target.value as StageStatus,
                })
              }
              className={inputCls()}
            >
              {NET_METER_OPTIONS.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Subsidy *">
            <select
              value={form.subsidyStatus}
              onChange={(e) =>
                setForm({
                  ...form,
                  subsidyStatus: e.target.value as StageStatus,
                })
              }
              className={inputCls()}
            >
              {SUBSIDY_OPTIONS.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </Field>
        </div>

        <Field label="Notes">
          <textarea
            rows={2}
            value={form.notes}
            onChange={(e) => setForm({ ...form, notes: e.target.value })}
            placeholder="Follow-up remarks, bank file notes..."
            className={inputCls()}
          />
        </Field>

        <div className="flex flex-wrap items-center justify-end gap-2.5 pt-3 border-t border-gst-border">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg bg-gst-primary hover:bg-gst-deep text-xs font-medium text-gst-on-primary cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => submitLead(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-gst-primary hover:bg-gst-deep text-xs font-medium text-gst-on-primary cursor-pointer"
          >
            <Calculator className="w-3.5 h-3.5" />
            <span>Save &amp; Calculate BOM</span>
          </button>
          <button
            type="submit"
            className="px-5 py-2 rounded-lg bg-gst-primary hover:bg-gst-deep text-xs font-medium text-gst-on-primary cursor-pointer"
          >
            Save record
          </button>
        </div>
      </form>
    </Modal>
  );
}

function Field({
  label,
  error,
  children,
}: {
  label: string;
  error?: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <label className="block text-[11px] font-medium text-gst-ink mb-1">
        {label}
      </label>
      {children}
      {error && <p className="text-[10px] text-gst-error-text mt-0.5">{error}</p>}
    </div>
  );
}

function inputCls(error?: string) {
  return `w-full rounded-lg border px-2.5 py-2 text-xs text-gst-ink bg-gst-surface focus:outline-none focus:border-gst-primary ${
    error ? 'border-[#C84D4D]' : 'border-gst-border'
  }`;
}
