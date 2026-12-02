import {
  calculateBlendedGst,
  calculateSolarPerformance,
  reverseCalculateBaseFromTotal,
  type CustomerType,
  type InsuranceBearer,
  type SolarPerformanceMetrics,
} from '../business-rules/solar-calculator.ts';
import type {
  BomCategory,
  BomLineItem,
  BranchName,
  Lead,
  Payment,
  PaymentRulesConfig,
  Project,
} from '../../types/index.ts';

export type QuotationPricingMode = 'from_contract' | 'from_base';
export type QuotationTermsPreset =
  | 'loan_residential'
  | 'self_residential'
  | 'commercial_50_40_10';

export interface QuotationDraft {
  // Document Metadata
  quotationNo: string;
  quotationDate: string; // YYYY-MM-DD
  proposalTitle: string;

  // Customer Details
  leadId: string;
  customerName: string;
  address: string;
  contactNo: string;
  serviceNo: string;
  customerGstin: string;
  branch: BranchName;
  customerType: CustomerType;

  // System & Technical Details
  panelBrand: string;
  panelModel: string;
  panelWatts: number;
  panelCount: number;
  inverterSpec: string;
  acdbSpec: string;
  dcdbSpec: string;
  structureDetails: string[];
  cablesEarthingDetails: string[];
  civilWorkDetails: string[];

  // Warranty & Service
  serviceCommitment: string;
  panelWarranty: string;
  inverterWarranty: string;

  // Pricing & GST
  pricingMode: QuotationPricingMode;
  contractTotalInput: number;
  ratePerWattInput: number;
  bankCoveragePct: number;
  insuranceBorneBy: InsuranceBearer;
  tariffPerUnitInr: number;

  // Terms & Bank Details
  termsPreset: QuotationTermsPreset;
  termsLines: string[];
  bankAccountName: string;
  bankName: string;
  bankBranch: string;
  bankAccountNo: string;
  bankIfsc: string;
  notes: string;
}

export interface StatutoryInvoiceSplit {
  hsn8541Label: string;
  hsn8541Pct: number;
  hsn8541Total: number;
  hsn8541Taxable: number;
  hsn8541Cgst: number;
  hsn8541Sgst: number;
  hsn9954Label: string;
  hsn9954Pct: number;
  hsn9954Total: number;
  hsn9954Taxable: number;
  hsn9954Cgst: number;
  hsn9954Sgst: number;
  totalTaxable: number;
  totalCgst: number;
  totalSgst: number;
  totalTax: number;
}

export interface QuotationComputed {
  totalWatts: number;
  capacityKw: number;
  ratePerWatt: number;
  baseCost: number;
  bankCoveragePct: number;
  individualPct: number;
  gstAt5Pct: number;
  gstAt18Pct: number;
  totalGst: number;
  effectiveGstPct: number;
  insuranceRefAnnual: number;
  insuranceAddedToCustomer: number;
  grandTotal: number;
  grandTotalWords: string;
  subsidyInr: number;
  netCostAfterSubsidy: number;
  performance: SolarPerformanceMetrics;
  tenYearSavingsInr: number;
  twentyFiveYearSavingsInr: number;
  paybackMinYears: number;
  paybackMaxYears: number;
  paybackAvgYears: number;
  co2TwentyFiveYearsTons: number;
  statutorySplit: StatutoryInvoiceSplit;
  missingFields: string[];
}

export const BRANCH_CODES: Record<BranchName, string> = {
  Eluru: 'ELR',
  Chintalapudi: 'CHP',
  Jangareddygudem: 'JRG',
  B2B: 'B2B',
};

export const COMPANY_INFO = {
  name: 'GRACE SOLAR TECH',
  legalEntity: 'M/s GRACE HOME NEEDS',
  tagline: 'Energy Solutions Company • Clean Energy - Clear Savings',
  address:
    '20C-12-5/1, Konavari Veedhi, Opp. PowerPeta Railway Station Road, Eluru District, Andhra Pradesh – 534002',
  branchesLine: 'Eluru  |  Chintalapudi  |  Jangareddygudem',
  mobile: '9948097549',
  email: 'gracesolartech@gmail.com',
  website: 'www.gracesolartech.com',
  gstin: '37AXCPK9089N1ZL',
  pan: 'AXCPK9089N',
  stateName: 'Andhra Pradesh',
  stateCode: '37',
  proprietor: 'Kommareddy Ananda Kumar',
};

export const ABOUT_BULLETS: string[] = [
  '29+ years in the power and energy sector (since 1997)',
  '11+ years dedicated solar experience across Coastal Andhra Pradesh',
  '470+ rooftop solar installations (on-grid & hybrid)',
  '2,000+ solar pump set installations for agriculture',
  '30+ off-grid solar system installations',
  '200 KW institutional solar project — YSR Horticulture University',
  'PM Surya Ghar registered installer, APEPDCL empanelled vendor & NREDCAP partner',
  'Dedicated local teams across Eluru, Chintalapudi, and Jangareddygudem',
  'End-to-end in-house execution with 5-year free service commitment',
];

const TERMS_MAP: Record<QuotationTermsPreset, string[]> = {
  loan_residential: [
    '10% Individual Share (18% GST) + 90% Bank Loan Sanction (5% GST) along with Purchase Order confirmation',
    'Material dispatch within one week of receiving advance payment & bank sanction confirmation',
    '70% of Bank Loan Tranche released against materials dispatch & installation completion proof',
    'Balance 30% of Bank Loan Tranche released immediately after net-meter commissioning & final inspection',
    'Work completion period: 20 days after dispatch of materials (subject to DISCOM net-meter feasibility)',
    'PM Surya Ghar DBT subsidy (as eligible) is credited directly to customer bank account by MNRE post commissioning',
    'Not in Our Scope: Panel Cleaning',
    'Warranty Void: Physical damage of panels',
  ],
  self_residential: [
    '50% of the Project cost + GST — Advance along with Purchase Order',
    'Material dispatch within one week of receiving advance payment',
    '40% of the Project cost + GST — Against materials dispatch',
    '10% of the Project cost + GST — After completion of total work',
    'Work completion period: 20 days after dispatch of materials',
    'PM Surya Ghar DBT subsidy (as eligible) credited directly to customer bank account post commissioning',
    'Not in Our Scope: Panel Cleaning',
    'Warranty Void: Physical damage of panels',
  ],
  commercial_50_40_10: [
    '50% of the Project cost + GST — Advance along with Purchase Order',
    'Material dispatch within one week of receiving advance payment',
    '40% of the Project cost + GST — Against materials dispatch',
    '10% of the Project cost + GST — After completion of total work',
    'Work completion period: 20 days after dispatch of materials',
    'Not in Our Scope: Panel Cleaning',
    'Warranty Void: Physical damage of panels',
  ],
};

export function getTermsPreset(preset: QuotationTermsPreset): string[] {
  return [...TERMS_MAP[preset]];
}

const ONES = [
  '',
  'One',
  'Two',
  'Three',
  'Four',
  'Five',
  'Six',
  'Seven',
  'Eight',
  'Nine',
  'Ten',
  'Eleven',
  'Twelve',
  'Thirteen',
  'Fourteen',
  'Fifteen',
  'Sixteen',
  'Seventeen',
  'Eighteen',
  'Nineteen',
];

const TENS = [
  '',
  '',
  'Twenty',
  'Thirty',
  'Forty',
  'Fifty',
  'Sixty',
  'Seventy',
  'Eighty',
  'Ninety',
];

function twoDigitsToWords(n: number): string {
  if (n === 0) return '';
  if (n < 20) return ONES[n];
  const tens = Math.floor(n / 10);
  const ones = n % 10;
  return ones ? `${TENS[tens]} ${ONES[ones]}` : TENS[tens];
}

function threeDigitsToWords(n: number): string {
  if (n === 0) return '';
  const hundreds = Math.floor(n / 100);
  const rest = n % 100;
  const parts: string[] = [];
  if (hundreds > 0) parts.push(`${ONES[hundreds]} Hundred`);
  if (rest > 0) parts.push(twoDigitsToWords(rest));
  return parts.join(' ');
}

export function numberToIndianRupeeWords(amount: number): string {
  const num = Math.round(Math.max(0, amount));
  if (num === 0) return 'Rupees Zero only';

  const crore = Math.floor(num / 10_000_000);
  const lakh = Math.floor((num % 10_000_000) / 100_000);
  const thousand = Math.floor((num % 100_000) / 1000);
  const rest = num % 1000;

  const parts: string[] = [];
  if (crore > 0) parts.push(`${twoDigitsToWords(crore)} Crore`);
  if (lakh > 0) parts.push(`${twoDigitsToWords(lakh)} Lakh`);
  if (thousand > 0) parts.push(`${twoDigitsToWords(thousand)} Thousand`);
  if (rest > 0) parts.push(threeDigitsToWords(rest));

  return `Rupees ${parts.join(' ')} only`;
}

function formatBomLine(item: BomLineItem): string {
  const labelParts = [item.brand, item.itemName, item.spec]
    .map((s) => (s || '').trim())
    .filter((s, idx, arr) => Boolean(s) && s !== '-' && arr.indexOf(s) === idx);
  const title = labelParts.join(' — ') || item.category;
  return `${title} (${item.qty} No${item.qty === 1 ? '' : 's'})`;
}

function getCategoryItems(
  items: BomLineItem[] | undefined,
  category: BomCategory
): BomLineItem[] {
  return (items || []).filter((item) => item.category === category);
}

export function buildQuotationNo(
  branch: BranchName,
  sequenceSeed: string | number
): string {
  const code = BRANCH_CODES[branch] || 'ELR';
  const digits = String(sequenceSeed).replace(/\D/g, '').slice(-4);
  const seq = (digits || '0001').padStart(4, '0');
  return `GST-2026-27/${code}/${seq}`;
}

export function formatQuotationDateDDMMYYYY(isoDate: string): string {
  if (!isoDate) return '';
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate.trim());
  if (match) {
    return `${match[3]}/${match[2]}/${match[1]}`;
  }
  return isoDate;
}

export function buildInitialQuotationDraft(params: {
  payment: Payment;
  lead?: Lead;
  project?: Project;
  rules?: PaymentRulesConfig;
  sequenceIndex?: number;
}): QuotationDraft {
  const { payment, lead, project, sequenceIndex = 1 } = params;
  const bom = project?.bom;

  const customerType: CustomerType =
    bom?.customerType ||
    (payment.branch === 'B2B' ? 'Commercial' : 'Residential');

  const items = bom?.items || [];
  const panelItems = getCategoryItems(items, 'Panels');
  const firstPanel = panelItems[0];

  const defaultPanelWatts =
    firstPanel?.wattagePerUnit && firstPanel.wattagePerUnit > 0
      ? firstPanel.wattagePerUnit
      : 585;

  const bomPanelWattsTotal = panelItems.reduce(
    (sum, item) => sum + Math.max(1, item.qty) * (item.wattagePerUnit || defaultPanelWatts),
    0
  );
  const systemKw =
    bomPanelWattsTotal > 0
      ? Number((bomPanelWattsTotal / 1000).toFixed(2))
      : Math.max(1, project?.systemCapacityKw || lead?.systemCapacityKw || 3);

  const panelCount =
    panelItems.length > 0
      ? panelItems.reduce((sum, item) => sum + Math.max(1, item.qty), 0)
      : Math.max(1, Math.ceil((systemKw * 1000) / defaultPanelWatts));

  const inverterItems = getCategoryItems(items, 'Inverter');
  const acdbItems = getCategoryItems(items, 'AC DB');
  const dcdbItems = getCategoryItems(items, 'DC DB');
  const structureItems = getCategoryItems(items, 'Mounting Structure');
  const cableItems = getCategoryItems(items, 'Cables');
  const earthingItems = getCategoryItems(items, 'Earthing');
  const laItems = getCategoryItems(items, 'Lightning Arrester');
  const civilItems = getCategoryItems(items, 'Civil Work');

  const isLoan = payment.fundingType === 'Bank Loan';
  const bankCoveragePct =
    typeof payment.bankCoveragePct === 'number'
      ? payment.bankCoveragePct
      : typeof bom?.bankCoveragePct === 'number'
      ? bom.bankCoveragePct
      : isLoan
      ? 90
      : 0;

  const insuranceBorneBy: InsuranceBearer =
    payment.insuranceBorneBy || bom?.insuranceBorneBy || 'Company';

  const totalWatts = panelCount * defaultPanelWatts;
  const derivedBase = reverseCalculateBaseFromTotal({
    totalOnRoadCost: payment.projectValue,
    bankCoveragePct,
    insuranceBorneBy,
  });

  const todayIso = new Date().toISOString().slice(0, 10);

  const termsPreset: QuotationTermsPreset =
    customerType === 'Commercial'
      ? 'commercial_50_40_10'
      : isLoan
      ? 'loan_residential'
      : 'self_residential';

  return {
    quotationNo: buildQuotationNo(
      payment.branch,
      payment.leadId || sequenceIndex
    ),
    quotationDate: todayIso,
    proposalTitle: 'SOLAR ON-GRID SYSTEM — TECHNICAL & COMMERCIAL PROPOSAL',

    leadId: payment.leadId,
    customerName: lead?.customerName || payment.customerName,
    address:
      lead?.address && lead.address !== `${payment.branch} Division`
        ? lead.address
        : lead?.address || `${payment.branch} Division`,
    contactNo: lead?.phoneNumber || project?.phoneNumber || '',
    serviceNo: lead?.serviceNumber || '',
    customerGstin:
      lead?.customerGstin || (customerType === 'Commercial' ? '' : 'URP'),
    branch: payment.branch,
    customerType,

    panelBrand: firstPanel?.brand || lead?.panelBrand || 'Waaree',
    panelModel:
      firstPanel?.spec ||
      (lead?.panelBrand?.includes('580')
        ? '580Wp'
        : lead?.panelBrand?.includes('575')
        ? '575Wp'
        : 'BiN-08-585'),
    panelWatts:
      firstPanel?.wattagePerUnit && firstPanel.wattagePerUnit > 0
        ? firstPanel.wattagePerUnit
        : lead?.panelBrand?.includes('580')
        ? 580
        : lead?.panelBrand?.includes('575')
        ? 575
        : defaultPanelWatts,
    panelCount,
    inverterSpec:
      inverterItems.length > 0
        ? inverterItems.map(formatBomLine).join('; ')
        : `Polycab On-Grid String Inverter (${systemKw.toFixed(1)} kW) - 1 No`,
    acdbSpec:
      acdbItems.length > 0
        ? acdbItems.map(formatBomLine).join('; ')
        : 'AC Distribution Box - Grace DB - 1 No',
    dcdbSpec:
      dcdbItems.length > 0
        ? dcdbItems.map(formatBomLine).join('; ')
        : 'DC Distribution Box - Grace DB - 1 No',
    structureDetails:
      structureItems.length > 0
        ? structureItems.map(formatBomLine)
        : [
            'Legs: 40 x 70 x 40 mm C Channel (HDGI), Hot-Dip Galvanized',
            'Rafters & Purlins: 40 x 80 x 40 mm C Channel, 2 mm Sheet Metal',
          ],
    cablesEarthingDetails:
      cableItems.length + earthingItems.length + laItems.length > 0
        ? [...cableItems, ...earthingItems, ...laItems].map(formatBomLine)
        : [
            'AC Cable: Polycab Copper / Armored Aluminium 3-Core',
            'DC Cable: 4 / 6 Sq.mm Solar UV-Protected Copper, Polycab',
            'Earthing: 3 Nos (AC, DC, LA) — 17 mm Copper Bonded Rods with Chemical Backfill',
            'Lightning Arrester: ESE / Conventional Copper Spike Arrestor - 1 No',
          ],
    civilWorkDetails:
      civilItems.length > 0
        ? civilItems.map(formatBomLine)
        : ['Foundations: 12 x 12 x 24 inches PCC Civil Footings with Anchor Bolts'],

    serviceCommitment: '5 Years Free Service',
    panelWarranty: '12 Years Product + 25–30 Years Linear Performance Warranty',
    inverterWarranty: 'Up to 8 Years (OEM Warranty)',

    pricingMode: payment.projectValue > 0 ? 'from_contract' : 'from_base',
    contractTotalInput: Math.max(0, payment.projectValue),
    ratePerWattInput:
      totalWatts > 0 ? Number((derivedBase / totalWatts).toFixed(2)) : 54,
    bankCoveragePct,
    insuranceBorneBy,
    tariffPerUnitInr: bom?.tariffInrPerUnit || 10,

    termsPreset,
    termsLines: getTermsPreset(termsPreset),
    bankAccountName: 'M/s GRACE HOME NEEDS',
    bankName: 'Bank Of Baroda',
    bankBranch: 'Bhimadole Branch',
    bankAccountNo: '59470400000024',
    bankIfsc: 'BARB0BHIMAD',
    notes: lead?.notes || payment.documentNotes || '',
  };
}

export function computeQuotation(draft: QuotationDraft): QuotationComputed {
  const safeCount = Math.max(1, Math.round(draft.panelCount || 1));
  const safeWatts = Math.max(100, Math.round(draft.panelWatts || 585));
  const totalWatts = safeCount * safeWatts;
  const capacityKw = Number((totalWatts / 1000).toFixed(2));
  const bankCoveragePct = Math.min(100, Math.max(0, draft.bankCoveragePct || 0));
  const individualPct = 100 - bankCoveragePct;

  const baseCost =
    draft.pricingMode === 'from_base'
      ? Math.round(totalWatts * Math.max(0, draft.ratePerWattInput || 0))
      : reverseCalculateBaseFromTotal({
          totalOnRoadCost: Math.max(0, draft.contractTotalInput || 0),
          bankCoveragePct,
          insuranceBorneBy: draft.insuranceBorneBy,
        });

  const gstBreakdown = calculateBlendedGst({
    baseCost,
    bankCoveragePct,
    insuranceBorneBy: draft.insuranceBorneBy,
  });

  const grandTotal =
    draft.pricingMode === 'from_contract' && draft.contractTotalInput > 0
      ? Math.round(draft.contractTotalInput)
      : gstBreakdown.totalOnRoadCost;

  // Adjust small rounding residue into baseCost or display cleanly
  const ratePerWatt =
    totalWatts > 0 ? Number((baseCost / totalWatts).toFixed(2)) : 0;

  const performance = calculateSolarPerformance(
    totalWatts,
    draft.customerType,
    Math.max(1, draft.tariffPerUnitInr || 10)
  );

  const subsidyInr = performance.subsidyInr;
  const netCostAfterSubsidy = Math.max(0, grandTotal - subsidyInr);

  const annualSavingsMid =
    (performance.annualSavingsMinInr + performance.annualSavingsMaxInr) / 2;
  const tenYearSavingsInr = Math.round(annualSavingsMid * 10);
  const twentyFiveYearSavingsInr = Math.round(annualSavingsMid * 25);

  const paybackMinYears =
    performance.annualSavingsMaxInr > 0
      ? Number((netCostAfterSubsidy / performance.annualSavingsMaxInr).toFixed(1))
      : 0;
  const paybackMaxYears =
    performance.annualSavingsMinInr > 0
      ? Number((netCostAfterSubsidy / performance.annualSavingsMinInr).toFixed(1))
      : 0;
  const paybackAvgYears =
    annualSavingsMid > 0
      ? Number((netCostAfterSubsidy / annualSavingsMid).toFixed(1))
      : 0;

  const co2TwentyFiveYearsTons = Number(
    (performance.co2ReductionTonsPerYr * 25).toFixed(1)
  );

  // Statutory HSN Invoice Split (from OCT INVOICES.xlsx):
  // If bankCoveragePct > 0, split contract into HSN 8541 (SRTPV System @ 5% GST)
  // and HSN 9954 (Installation @ 18% GST) matching the active % ratio.
  const hsn8541Pct = bankCoveragePct;
  const hsn9954Pct = individualPct;
  const hsn8541Total = Math.round(grandTotal * (hsn8541Pct / 100));
  const hsn9954Total = Math.max(0, grandTotal - hsn8541Total);

  const hsn8541Taxable = Number((hsn8541Total / 1.05).toFixed(2));
  const hsn8541Cgst = Number((hsn8541Taxable * 0.025).toFixed(2));
  const hsn8541Sgst = Number((hsn8541Taxable * 0.025).toFixed(2));

  const hsn9954Taxable = Number((hsn9954Total / 1.18).toFixed(2));
  const hsn9954Cgst = Number((hsn9954Taxable * 0.09).toFixed(2));
  const hsn9954Sgst = Number((hsn9954Taxable * 0.09).toFixed(2));

  const missingFields: string[] = [];
  if (!draft.address.trim() || draft.address.trim() === `${draft.branch} Division`) {
    missingFields.push('Detailed Site Address');
  }
  if (!draft.contactNo.trim()) {
    missingFields.push('Customer Contact No.');
  }
  if (!draft.serviceNo.trim()) {
    missingFields.push('Electricity Service No.');
  }
  if (draft.customerType === 'Commercial' && !draft.customerGstin.trim()) {
    missingFields.push('Customer GSTIN');
  }

  return {
    totalWatts,
    capacityKw,
    ratePerWatt,
    baseCost,
    bankCoveragePct,
    individualPct,
    gstAt5Pct: gstBreakdown.bankGstAt5Pct,
    gstAt18Pct: gstBreakdown.individualGstAt18Pct,
    totalGst: gstBreakdown.totalGst,
    effectiveGstPct: gstBreakdown.effectiveGstPct,
    insuranceRefAnnual: gstBreakdown.insuranceRefAnnual,
    insuranceAddedToCustomer: gstBreakdown.insuranceAddedToCustomer,
    grandTotal,
    grandTotalWords: numberToIndianRupeeWords(grandTotal),
    subsidyInr,
    netCostAfterSubsidy,
    performance,
    tenYearSavingsInr,
    twentyFiveYearSavingsInr,
    paybackMinYears,
    paybackMaxYears,
    paybackAvgYears,
    co2TwentyFiveYearsTons,
    statutorySplit: {
      hsn8541Label: `${capacityKw} kWp SRTPV System (${draft.panelBrand})`,
      hsn8541Pct,
      hsn8541Total,
      hsn8541Taxable,
      hsn8541Cgst,
      hsn8541Sgst,
      hsn9954Label: `${capacityKw} kWp Installation & BOS`,
      hsn9954Pct,
      hsn9954Total,
      hsn9954Taxable,
      hsn9954Cgst,
      hsn9954Sgst,
      totalTaxable: Number((hsn8541Taxable + hsn9954Taxable).toFixed(2)),
      totalCgst: Number((hsn8541Cgst + hsn9954Cgst).toFixed(2)),
      totalSgst: Number((hsn8541Sgst + hsn9954Sgst).toFixed(2)),
      totalTax: Number(
        (hsn8541Cgst + hsn8541Sgst + hsn9954Cgst + hsn9954Sgst).toFixed(2)
      ),
    },
    missingFields,
  };
}
