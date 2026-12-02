'use client';

import React from 'react';
import {
  ABOUT_BULLETS,
  COMPANY_INFO,
  formatQuotationDateDDMMYYYY,
  type QuotationComputed,
  type QuotationDraft,
} from '@/lib/quotations/quotation-model';
import {
  formatInvoiceDateShort,
  type InvoiceComputed,
  type InvoiceDraft,
} from '@/lib/quotations/invoice-model';
import {
  formatAnnexureDateDDMMYYYY,
  parsePanelSerials,
  type AnnexureDraft,
  type AnnexureType,
} from '@/lib/quotations/annexure-model';
import { formatINR } from '@/lib/utils';

function fmt(amount: number, decimals = 2): string {
  if (!Number.isFinite(amount)) return '0';
  return new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(amount);
}

// ============================================================================
// 1. QUOTATION FULL 3-PAGE PREVIEW
// ============================================================================

export function QuotationCenteredLetterhead() {
  return (
    <div className="text-center pb-3.5 border-b-2 border-slate-800 mb-4">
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
  );
}

export function QuotationDocumentPreview({
  draft,
  computed,
}: {
  draft: QuotationDraft;
  computed: QuotationComputed;
}) {
  return (
    <div className="space-y-6">
      {/* ==================== PAGE 1 ==================== */}
      <div className="mx-auto max-w-[740px] bg-white text-slate-900 shadow-lg border border-slate-300 rounded-sm px-8 py-7 text-[11.5px] leading-relaxed font-sans">
        <QuotationCenteredLetterhead />

        <div className="mt-4 text-center">
          <div className="text-sm font-bold tracking-wide text-slate-900 uppercase">
            {draft.proposalTitle}
          </div>
        </div>

        <div className="flex items-center justify-between text-[11px] font-semibold text-slate-800 mt-3 pb-2 border-b border-slate-300">
          <span>Quotation No: {draft.quotationNo}</span>
          <span>Date: {formatQuotationDateDDMMYYYY(draft.quotationDate)}</span>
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
            full-spectrum solar EPC partner backed by nearly three decades of
            power sector expertise across Coastal Andhra Pradesh.
          </p>
          <ul className="list-disc list-inside space-y-0.5 text-[10.5px] text-slate-700">
            {ABOUT_BULLETS.map((bullet, idx) => (
              <li key={idx}>{bullet}</li>
            ))}
          </ul>
        </div>

        <div className="mt-5 pt-2 border-t border-slate-300 flex items-center justify-between text-[10px] text-slate-500">
          <div className="flex items-center gap-1.5">
            <img src="/letterhead-logo.png" alt="" className="w-4 h-4 object-contain" />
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
                  {draft.panelBrand} {draft.panelModel} — {draft.panelWatts}Wp ×{' '}
                  {draft.panelCount} Nos. (Total {computed.capacityKw} kWp)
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

        <div className="mt-5 pt-2 border-t border-slate-300 flex items-center justify-between text-[10px] text-slate-500">
          <div className="flex items-center gap-1.5">
            <img src="/letterhead-logo.png" alt="" className="w-4 h-4 object-contain" />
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

        {/* 8. Bank Details & Authorization */}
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

        <div className="mt-5 pt-2 border-t border-slate-300 flex items-center justify-between text-[10px] text-slate-500">
          <div className="flex items-center gap-1.5">
            <img src="/letterhead-logo.png" alt="" className="w-4 h-4 object-contain" />
            <span>
              Mobile: {COMPANY_INFO.mobile} • {COMPANY_INFO.email} •{' '}
              {COMPANY_INFO.website} • GSTIN: {COMPANY_INFO.gstin}
            </span>
          </div>
          <span className="font-semibold">Page 3 of 3</span>
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// 2. TAX INVOICE FULL PREVIEW
// ============================================================================

export function InvoiceDocumentPreview({
  draft,
  computed,
}: {
  draft: InvoiceDraft;
  computed: InvoiceComputed;
}) {
  const isIgst = draft.taxType === 'IGST';

  return (
    <div className="mx-auto min-w-[780px] max-w-[960px] bg-white text-slate-900 shadow-lg border border-slate-800 p-5 text-[11px] leading-snug font-sans">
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

      <div className="border border-slate-800 text-center font-bold text-sm py-1 tracking-wide">
        TAX INVOICE
      </div>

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
            <td colSpan={4} className="px-2 py-1 font-bold border border-slate-500">
              Details of Service Receiver / Billed To:
            </td>
          </tr>
          <tr>
            <td className="px-2 py-0.5 font-semibold border border-slate-400">Name</td>
            <td className="px-2 py-0.5 border border-slate-400 font-bold">
              : {draft.customerName}
            </td>
            <td className="px-2 py-0.5 font-semibold border border-slate-400">GSTIN</td>
            <td className="px-2 py-0.5 border border-slate-400 font-semibold">
              : {draft.customerGstin || 'URP'}
            </td>
          </tr>
          <tr>
            <td className="px-2 py-0.5 font-semibold border border-slate-400">Address</td>
            <td className="px-2 py-0.5 border border-slate-400">: {draft.address}</td>
            <td className="px-2 py-0.5 font-semibold border border-slate-400">State</td>
            <td className="px-2 py-0.5 border border-slate-400">
              : {draft.customerState} (Code: {draft.customerStateCode})
            </td>
          </tr>
          <tr>
            <td className="px-2 py-0.5 font-semibold border border-slate-400">Mobile</td>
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

      <table className="w-full border-collapse border-x border-b border-slate-800 text-[10px] mt-1">
        <thead>
          <tr className="bg-slate-100 text-slate-900 font-bold text-center">
            <th rowSpan={2} className="border border-slate-600 px-1 py-1">S. No</th>
            <th rowSpan={2} className="border border-slate-600 px-2 py-1">
              Name of Product / Service
            </th>
            <th rowSpan={2} className="border border-slate-600 px-1 py-1">HSN SAC</th>
            <th rowSpan={2} className="border border-slate-600 px-1 py-1">Qty</th>
            <th rowSpan={2} className="border border-slate-600 px-1 py-1">% Contract</th>
            <th rowSpan={2} className="border border-slate-600 px-1.5 py-1">Rate</th>
            <th rowSpan={2} className="border border-slate-600 px-1.5 py-1">Amount</th>
            <th rowSpan={2} className="border border-slate-600 px-1.5 py-1">
              Taxable Value
            </th>
            {isIgst ? (
              <th colSpan={2} className="border border-slate-600 px-1 py-0.5">IGST</th>
            ) : (
              <>
                <th colSpan={2} className="border border-slate-600 px-1 py-0.5">CGST</th>
                <th colSpan={2} className="border border-slate-600 px-1 py-0.5">SGST</th>
              </>
            )}
            <th rowSpan={2} className="border border-slate-600 px-1.5 py-1">Total</th>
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
              <td className="border border-slate-500 px-1 py-1 text-center">{line.sNo}</td>
              <td className="border border-slate-500 px-2 py-1">{line.description}</td>
              <td className="border border-slate-500 px-1 py-1 text-center">{line.hsnSac}</td>
              <td className="border border-slate-500 px-1 py-1 text-center">{line.qty}</td>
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
              <td className="border border-slate-600 px-2 py-1 font-bold">Add : CGST</td>
              <td className="border border-slate-600 px-2 py-1 text-right font-bold">
                {fmt(computed.addCgst, 2)}
              </td>
            </tr>
          )}
          <tr>
            <td rowSpan={4} className="border border-slate-600 px-3 py-1.5 align-top space-y-0.5">
              <div>
                <span className="font-bold">• Bank Details:</span> {draft.bankBranchLine}
              </div>
              <div>
                <span className="font-bold">• Name of The Account:</span> {draft.bankAccountName}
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
              Certified that the particulars given above are true and correct.
            </td>
            <td colSpan={2} className="border border-slate-600 px-3 py-2 text-center font-bold">
              <div>For Grace Home Needs</div>
              <div className="h-7" />
              <div>({COMPANY_INFO.proprietor})</div>
              <div>Proprietor</div>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  );
}

// ============================================================================
// 3. ANNEXURES A1, A2 (FULL 3 PAGES), A3 PREVIEWS
// ============================================================================

export function AnnexureDocumentPreview({
  type,
  draft,
}: {
  type: AnnexureType;
  draft: AnnexureDraft;
}) {
  const serials = parsePanelSerials(draft.panelSerialNumbersText);
  const totalEarthPits =
    (Number(draft.earthingAcNos) || 0) +
    (Number(draft.earthingDcNos) || 0) +
    (Number(draft.earthingLaNos) || 0);

  if (type === 'A1') {
    return (
      <div className="mx-auto max-w-[740px] bg-white text-slate-900 shadow-lg border border-slate-300 px-10 py-8 text-[12px] leading-relaxed font-sans">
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
          <div className="text-[11px] text-slate-700">(To be filled by the DISCOM)</div>
        </div>

        <div className="mt-6 space-y-2 text-[12px]">
          <div>To,</div>
          <div>
            Applicant&rsquo;s Name:{' '}
            <strong className="font-bold">{draft.customerName}</strong>
          </div>
          <div>
            Consumer No:{' '}
            <strong className="font-bold">{draft.serviceNo || '__________________'}</strong>
          </div>
          <div className="flex justify-between gap-4">
            <span>
              Ref: Your application No:{' '}
              <strong>{draft.discomRegNo || '__________________'}</strong>
            </span>
            <span>
              Dated: <strong>{formatAnnexureDateDDMMYYYY(draft.applicationDate)}</strong>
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
          <strong>{draft.installedKw}KW</strong>, installed on the Roof of your
          Installation by <strong>{draft.vendorName}</strong> Bearing Application
          No: <strong>{draft.syncBearingAppNo || '__________________'}</strong>{' '}
          has been conducted and your RTSPV System found satisfactory and
          successfully synchronized with the DISCOM&rsquo;s grid. Meter with{' '}
          <strong>
            {draft.meterMake ||
              '....................................................................'}
          </strong>{' '}
          No <strong>{draft.meterNo || '______________________'}</strong> has been
          installed and sealed on DT{' '}
          <strong>
            {formatAnnexureDateDDMMYYYY(draft.dtDate) || '__________________'}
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
    );
  }

  if (type === 'A2') {
    return (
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
                <td className="border border-slate-600 px-2 py-1">Installed by Vendor:</td>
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
                <td className="border border-slate-600 px-2 py-1 text-center">Email:</td>
                <td className="border border-slate-600 px-2 py-1 text-center">
                  {draft.email || '—'}
                </td>
              </tr>
              <tr>
                <td className="border border-slate-600 px-2 py-1">Aadhar Card Number</td>
                <td colSpan={3} className="border border-slate-600 px-2 py-1 font-bold text-center">
                  {draft.aadharNo || '—'}
                </td>
              </tr>
              <tr>
                <td className="border border-slate-600 px-2 py-1 text-right">Latitude:</td>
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
                <td className="border border-slate-600 px-2 py-1 text-center">Azimuth</td>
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
                <td className="border border-slate-600 px-2 py-1">Type of inverter:</td>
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
                <td className="border border-slate-600 px-2 py-1">Insulation/sheath</td>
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
                <td className="border border-slate-600 px-2 py-1">Wind Speed Sensor</td>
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
    );
  }

  return (
    <div className="mx-auto max-w-[740px] bg-white text-slate-900 shadow-lg border border-slate-300 px-10 py-8 text-[11.5px] leading-relaxed font-sans">
      <QuotationCenteredLetterhead />
      <div className="text-center">
        <div className="font-bold text-xs">Annexure–A</div>
        <div className="font-bold text-sm mt-1">
          Undertaking/Self – Declaration for domestic content requirement fulfillment
        </div>
      </div>

      <p className="mt-5 text-[11.5px] leading-6">
        This is to certify that <strong>{draft.vendorName}</strong> has installed{' '}
        <strong>{draft.installedKw} KW [Capacity]</strong> Grid Connected Rooftop Solar PV Power
        Plant for <strong>{draft.customerName}</strong>, Address: <strong>{draft.address}</strong>.
        It is hereby undertaken that the PV modules installed for the above-mentioned project are
        domestically manufactured using domestic manufactured solar cells. The details of installed
        PV Modules are as follows:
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
            Add panel serial numbers in Annexure modal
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
          1. The above undertaking is based on the certificate issued by PV Module manufacturer /
          supplier while supplying the above-mentioned order.
        </p>
        <p>
          I, <strong>K ANANDA KUMAR</strong>, on behalf of <strong>{draft.vendorName}</strong>,
          further declare that the information given above is true and correct and nothing has been
          concealed therein. If anything is found incorrect at any stage then the due central
          financial assistance (CFA) that I have not charged from the consumer can be withheld and
          appropriate action may be taken against me and my company for wrong declaration; supporting
          documents and proof of the above information will be provided as and when requested by
          MNRE.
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
  );
}
