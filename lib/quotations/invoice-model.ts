import { numberToIndianRupeeWords, COMPANY_INFO } from './quotation-model.ts';
import type { Lead, Payment, Project } from '../../types/index.ts';

export type InvoiceTaxType = 'CGST_SGST' | 'IGST';

export interface InvoiceLineInput {
  id: string;
  description: string;
  hsnSac: string;
  qty: number;
  contractPct: number; // % of contract value when using inclusive split
  gstRatePct: number; // 5 or 18
  manualInclusiveAmount?: number; // optional manual override instead of % split
}

export interface InvoiceDraft {
  invoiceNo: string;
  invoiceDate: string; // YYYY-MM-DD
  reverseCharge: 'No' | 'Yes';
  copyLabel: 'Original for Service Recipient' | 'Duplicate for Service Provider';
  stateName: string;
  stateCode: string;

  // Customer / Service Receiver
  customerName: string;
  address: string;
  mobile: string;
  customerGstin: string;
  customerState: string;
  customerStateCode: string;

  // Logistics / DISCOM
  vehicleNo: string;
  serviceNo: string;
  structureSpec: string;

  // Pricing & GST
  taxType: InvoiceTaxType;
  pricingMode: 'percentage_split' | 'manual_lines';
  contractTotalInput: number;
  bankSplitPct: number; // default 90 (at 5% GST) and individual 10 (at 18% GST)
  lines: InvoiceLineInput[];

  // Bank Details
  bankBranchLine: string;
  bankAccountName: string;
  bankAccountNo: string;
  bankIfsc: string;
}

export interface ComputedInvoiceLine {
  id: string;
  sNo: string;
  description: string;
  hsnSac: string;
  qty: number;
  contractPct: number;
  rate: number;
  amount: number;
  taxableValue: number;
  cgstRate: number;
  cgstAmount: number;
  sgstRate: number;
  sgstAmount: number;
  igstRate: number;
  igstAmount: number;
  gstRatePct: number;
  lineTotal: number;
}

export interface InvoiceComputed {
  lines: ComputedInvoiceLine[];
  totalQty: number;
  totalContractPct: number;
  totalAmountColumn: number;
  totalAmountBeforeTax: number;
  addCgst: number;
  addSgst: number;
  addIgst: number;
  taxAmountGst: number;
  totalAmountAfterTax: number;
  amountInWords: string;
}

export function formatInvoiceDateShort(isoDate: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec((isoDate || '').trim());
  if (!match) return isoDate || '';
  return `${match[3]}-${match[2]}-${match[1]}`;
}

export function buildDefaultInvoiceLines(params: {
  capacityKw: number;
  brand: string;
  bankPct: number;
}): InvoiceLineInput[] {
  const { capacityKw, brand, bankPct } = params;
  const clampedBank = Math.min(100, Math.max(0, Math.round(bankPct)));
  const indPct = 100 - clampedBank;
  const kwLabel = Number.isInteger(capacityKw)
    ? String(capacityKw)
    : capacityKw.toFixed(2);

  const lines: InvoiceLineInput[] = [];
  if (clampedBank > 0) {
    lines.push({
      id: 'inv-line-1',
      description: `${kwLabel} Kwp SRTPV system (${brand.toUpperCase()})`,
      hsnSac: '8541',
      qty: 1,
      contractPct: clampedBank,
      gstRatePct: 5,
    });
  }
  if (indPct > 0) {
    lines.push({
      id: 'inv-line-2',
      description: `${kwLabel}KW Installation`,
      hsnSac: '9954',
      qty: 1,
      contractPct: indPct,
      gstRatePct: 18,
    });
  }
  if (lines.length === 0) {
    lines.push({
      id: 'inv-line-1',
      description: `${kwLabel} Kwp SRTPV system (${brand.toUpperCase()})`,
      hsnSac: '8541',
      qty: 1,
      contractPct: 100,
      gstRatePct: 5,
    });
  }
  return lines;
}

export function buildInitialInvoiceDraft(params: {
  payment: Payment;
  lead?: Lead;
  project?: Project;
  sequenceIndex?: number;
}): InvoiceDraft {
  const { payment, lead, project, sequenceIndex = 1 } = params;
  const capacityKw = project?.systemCapacityKw || lead?.systemCapacityKw || 3;
  const brand =
    lead?.panelBrand ||
    project?.bom?.items.find((i) => i.category === 'Panels')?.brand ||
    'WAAREE';

  const bankSplitPct =
    typeof payment.bankCoveragePct === 'number'
      ? payment.bankCoveragePct
      : 90; // Standard 90% SRTPV / 10% Installation GST invoice split

  const rawInvNo = (lead?.invoiceNumber || '').replace(/^INV-/i, '').trim();
  const invoiceNo = rawInvNo || String(248 + sequenceIndex);
  const customerGstin =
    lead?.customerGstin || (payment.branch === 'B2B' ? '' : 'URP');
  const isInterState = customerGstin.startsWith('36');

  return {
    invoiceNo,
    invoiceDate:
      (lead?.invoiceNumber ? lead.leadDate : '') ||
      new Date().toISOString().slice(0, 10),
    reverseCharge: 'No',
    copyLabel: 'Original for Service Recipient',
    stateName: COMPANY_INFO.stateName,
    stateCode: COMPANY_INFO.stateCode,

    customerName: lead?.customerName || payment.customerName,
    address:
      lead?.address || `${payment.branch} Division, Andhra Pradesh`,
    mobile: lead?.phoneNumber || project?.phoneNumber || '',
    customerGstin,
    customerState: isInterState ? 'Telangana' : 'Andhra Pradesh',
    customerStateCode: isInterState ? '36' : '37',

    vehicleNo: 'AP39WP7567',
    serviceNo: lead?.serviceNumber || '',
    structureSpec: capacityKw >= 5 ? '2*5' : '3*5',

    taxType: isInterState ? 'IGST' : 'CGST_SGST',
    pricingMode: 'percentage_split',
    contractTotalInput: Math.max(0, payment.projectValue),
    bankSplitPct,
    lines: buildDefaultInvoiceLines({
      capacityKw,
      brand,
      bankPct: bankSplitPct,
    }),

    bankBranchLine: 'BANK OF BARODA, BHIMADOLE BRANCH.',
    bankAccountName: 'GRACE HOME NEEDS',
    bankAccountNo: '59470400000024',
    bankIfsc: 'BARB0BHIMAD',
  };
}

export function computeInvoice(draft: InvoiceDraft): InvoiceComputed {
  const totalContract = Math.max(0, draft.contractTotalInput || 0);
  let totalQty = 0;
  let totalContractPct = 0;
  let totalAmountColumn = 0;
  let totalAmountBeforeTax = 0;
  let addCgst = 0;
  let addSgst = 0;
  let addIgst = 0;
  let totalLineSum = 0;

  const computedLines: ComputedInvoiceLine[] = draft.lines.map((line, index) => {
    const qty = Math.max(1, Number(line.qty) || 1);
    const amount =
      draft.pricingMode === 'manual_lines' &&
      typeof line.manualInclusiveAmount === 'number'
        ? Math.max(0, line.manualInclusiveAmount)
        : Number(((totalContract * (line.contractPct || 0)) / 100).toFixed(2));
    const rate = Number((amount / qty).toFixed(2));
    const gstRatePct = Math.max(0, Number(line.gstRatePct) || 0);
    const taxableValue = Number((amount / (1 + gstRatePct / 100)).toFixed(2));

    let cgstRate = 0;
    let cgstAmount = 0;
    let sgstRate = 0;
    let sgstAmount = 0;
    let igstRate = 0;
    let igstAmount = 0;

    if (draft.taxType === 'IGST') {
      igstRate = gstRatePct;
      igstAmount = Number(((taxableValue * igstRate) / 100).toFixed(2));
    } else {
      cgstRate = Number((gstRatePct / 2).toFixed(2));
      sgstRate = Number((gstRatePct / 2).toFixed(2));
      cgstAmount = Number(((taxableValue * cgstRate) / 100).toFixed(2));
      sgstAmount = Number(((taxableValue * sgstRate) / 100).toFixed(2));
    }

    const lineTotal = Number(
      (taxableValue + cgstAmount + sgstAmount + igstAmount).toFixed(2)
    );

    if (index === 0) totalQty += qty;
    else if (draft.pricingMode === 'manual_lines') totalQty += qty;

    totalContractPct += Number(line.contractPct || 0);
    totalAmountColumn += amount;
    totalAmountBeforeTax += taxableValue;
    addCgst += cgstAmount;
    addSgst += sgstAmount;
    addIgst += igstAmount;
    totalLineSum += lineTotal;

    return {
      id: line.id,
      sNo: index === 0 ? '1' : draft.pricingMode === 'manual_lines' ? String(index + 1) : '',
      description: line.description,
      hsnSac: line.hsnSac,
      qty,
      contractPct: Number(line.contractPct || 0),
      rate,
      amount,
      taxableValue,
      cgstRate,
      cgstAmount,
      sgstRate,
      sgstAmount,
      igstRate,
      igstAmount,
      gstRatePct,
      lineTotal,
    };
  });

  const roundedBeforeTax = Number(totalAmountBeforeTax.toFixed(2));
  const roundedCgst = Number(addCgst.toFixed(2));
  const roundedSgst = Number(addSgst.toFixed(2));
  const roundedIgst = Number(addIgst.toFixed(2));
  const taxAmountGst = Number((roundedCgst + roundedSgst + roundedIgst).toFixed(2));
  const totalAmountAfterTax = Math.round(totalLineSum);

  return {
    lines: computedLines,
    totalQty,
    totalContractPct: Number(totalContractPct.toFixed(1)),
    totalAmountColumn: Number(totalAmountColumn.toFixed(2)),
    totalAmountBeforeTax: roundedBeforeTax,
    addCgst: roundedCgst,
    addSgst: roundedSgst,
    addIgst: roundedIgst,
    taxAmountGst,
    totalAmountAfterTax,
    amountInWords: numberToIndianRupeeWords(totalAmountAfterTax),
  };
}
