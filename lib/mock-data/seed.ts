import type {
  ActivityLog,
  AppNotification,
  BackupRecord,
  BomLineItem,
  Branch,
  BranchName,
  BranchStockBalance,
  Employee,
  InventoryItem,
  Lead,
  LeadSource,
  LoanStatus,
  MarketingSpend,
  Payment,
  PaymentReceipt,
  Project,
  ProjectBomCosting,
  SalesStage,
  StageStatus,
  StockCountEntry,
  StockMovement,
} from '@/types';
import {
  calculateBlendedGst,
  reverseCalculateBaseFromTotal,
} from '../business-rules/solar-calculator.ts';

export const SEED_BRANCHES: Branch[] = [
  {
    id: 'br-elr',
    name: 'Eluru',
    code: 'ELR',
    city: 'Eluru',
    district: 'Eluru District',
    managerName: 'KUMAR Sales',
    phone: '',
    address: 'Eluru Branch',
    monthlyTargetInr: 2500000,
  },
  {
    id: 'br-chp',
    name: 'Chintalapudi',
    code: 'CHP',
    city: 'Chintalapudi',
    district: 'Eluru District',
    managerName: 'Madhuri',
    phone: '',
    address: 'Chintalapudi Branch',
    monthlyTargetInr: 1200000,
  },
  {
    id: 'br-jrg',
    name: 'Jangareddygudem',
    code: 'JRG',
    city: 'Jangareddygudem',
    district: 'Eluru District',
    managerName: 'JRG SALES',
    phone: '',
    address: 'Jangareddygudem Branch',
    monthlyTargetInr: 1200000,
  },
  {
    id: 'br-b2b',
    name: 'B2B',
    code: 'B2B',
    city: 'West Godavari',
    district: 'Commercial & Industrial Division',
    managerName: 'B2B Operator',
    phone: '',
    address: 'B2B Operations',
    monthlyTargetInr: 3000000,
  },
];

export const SEED_EMPLOYEES: Employee[] = [
  {
    id: 'emp-op-eluru',
    employeeCode: 'GST-OP-ELR',
    name: 'Operator - Eluru',
    phone: '',
    email: 'gracesolartechtl@gmail.com',
    designation: 'Branch Operator — Eluru',
    role: 'Branch Operator',
    assignedBranch: 'Eluru',
    joiningDate: '2026-10-01',
    status: 'Active',
    responsibilities: ['Eluru Leads & Follow-ups', 'Installations & Net Metering', 'Bank Loan Tracking'],
    avatarInitials: 'EL',
  },
  {
    id: 'emp-op-chintalapudi',
    employeeCode: 'GST-OP-CHP',
    name: 'Operator - Chintalapudi',
    phone: '',
    email: 'gracesolartechctp@gmail.com',
    designation: 'Branch Operator — Chintalapudi',
    role: 'Branch Operator',
    assignedBranch: 'Chintalapudi',
    joiningDate: '2026-10-01',
    status: 'Active',
    responsibilities: ['Chintalapudi Leads & Operations', 'Installations & Subsidy Tracking'],
    avatarInitials: 'CH',
  },
  {
    id: 'emp-op-jrg',
    employeeCode: 'GST-OP-JRG',
    name: 'Operator - Jangareddygudem',
    phone: '',
    email: 'gracesolartechjrg@gmail.com',
    designation: 'Branch Operator — Jangareddygudem',
    role: 'Branch Operator',
    assignedBranch: 'Jangareddygudem',
    joiningDate: '2026-10-01',
    status: 'Active',
    responsibilities: ['Jangareddygudem Leads & Bank Files', 'Net Metering'],
    avatarInitials: 'JR',
  },
  {
    id: 'emp-op-b2b',
    employeeCode: 'GST-OP-B2B',
    name: 'Operator - B2B',
    phone: '',
    email: 'rishwinmarketing@gmail.com',
    designation: 'Branch Operator — B2B',
    role: 'Branch Operator',
    assignedBranch: 'B2B',
    joiningDate: '2026-10-01',
    status: 'Active',
    responsibilities: ['B2B Commercial Leads & Projects', 'Invoicing & Proposals'],
    avatarInitials: 'B2',
  },
];

interface RawLeadTuple {
  id: string;
  leadDate: string;
  customerName: string;
  phoneNumber: string;
  address?: string;
  serviceNumber?: string;
  customerGstin?: string;
  invoiceNumber?: string;
  panelBrand?: string;
  branch: BranchName;
  salesOwnerName: string;
  leadSource: LeadSource;
  systemCapacityKw: number;
  quoteOrderValue: number;
  salesStage: SalesStage;
  nextFollowUpDate: string;
  loanStatus: LoanStatus;
  installationStatus: StageStatus;
  notes: string;
  meterNameChangeStatus: StageStatus;
  civilWorkStatus: StageStatus;
  netMeterStatus: StageStatus;
  subsidyStatus: StageStatus;
  referredBy: string;
  referrerPhone: string;
  currentNameOnElectricityMeter: string;
}

const RAW_LEADS_DATA: RawLeadTuple[] = [
  {
    id: 'GST-MWG107GZ',
    leadDate: '2026-11-02',
    customerName: 'CHINTALA SANKAR',
    phoneNumber: '9121199389',
    branch: 'Eluru',
    salesOwnerName: 'KUMAR Sales',
    leadSource: 'Referral',
    systemCapacityKw: 3,
    quoteOrderValue: 220000,
    salesStage: 'Loan pending',
    nextFollowUpDate: '2026-11-25',
    loanStatus: 'Applied',
    installationStatus: 'Not scheduled',
    notes: '2 WEEK TIME PADATADE',
    meterNameChangeStatus: 'Not reviewed',
    civilWorkStatus: 'Not reviewed',
    netMeterStatus: 'Not reviewed',
    subsidyStatus: 'Not reviewed',
    referredBy: '',
    referrerPhone: '',
    currentNameOnElectricityMeter: '',
  },
  {
    id: 'GST-MWG14VSJ',
    leadDate: '2026-11-06',
    customerName: 'MADALA SUBBARAO',
    phoneNumber: '9391234352',
    branch: 'Eluru',
    salesOwnerName: 'KUMAR SALES',
    leadSource: 'Referral',
    systemCapacityKw: 3,
    quoteOrderValue: 223000,
    salesStage: 'Loan pending',
    nextFollowUpDate: '2026-11-16',
    loanStatus: 'Not needed',
    installationStatus: 'Not scheduled',
    notes: 'BANK LO FILE EARCHARU',
    meterNameChangeStatus: 'Not reviewed',
    civilWorkStatus: 'Not reviewed',
    netMeterStatus: 'Not reviewed',
    subsidyStatus: 'Not reviewed',
    referredBy: 'KISHORE',
    referrerPhone: '',
    currentNameOnElectricityMeter: '',
  },
  {
    id: 'GST-MWGDZUXU',
    leadDate: '2026-11-14',
    customerName: 'GuDAPATI PADMA',
    phoneNumber: '8688699873',
    address: '4-135, Elementary School Road, Pothunuru, Denduluru Mandal, Eluru, AP-534442',
    invoiceNumber: 'INV-248',
    panelBrand: 'Waaree 575',
    customerGstin: 'URP',
    branch: 'Eluru',
    salesOwnerName: 'Grace',
    leadSource: 'Field marketing',
    systemCapacityKw: 3,
    quoteOrderValue: 170000,
    salesStage: 'Won',
    nextFollowUpDate: '',
    loanStatus: 'Not needed',
    installationStatus: 'Completed',
    notes: '',
    meterNameChangeStatus: 'Not required',
    civilWorkStatus: 'Completed',
    netMeterStatus: 'Replaced',
    subsidyStatus: 'Redeemed',
    referredBy: '',
    referrerPhone: '',
    currentNameOnElectricityMeter: '',
  },
  {
    id: 'GST-MWGEGXKU',
    leadDate: '2026-11-14',
    customerName: 'MANDAVA SAMBA SIVA RAO',
    phoneNumber: '9440879498',
    address: '1-27, Lakshmi Puram, Vanguru, Pedavegi Mandal, Eluru, AP-534002',
    invoiceNumber: 'INV-222',
    panelBrand: 'Waaree',
    customerGstin: 'URP',
    branch: 'Eluru',
    salesOwnerName: 'Grace',
    leadSource: 'Field marketing',
    systemCapacityKw: 3,
    quoteOrderValue: 170000,
    salesStage: 'Won',
    nextFollowUpDate: '',
    loanStatus: 'Not needed',
    installationStatus: 'Completed',
    notes: '',
    meterNameChangeStatus: 'Not required',
    civilWorkStatus: 'Completed',
    netMeterStatus: 'Replaced',
    subsidyStatus: 'Redeemed',
    referredBy: '',
    referrerPhone: '',
    currentNameOnElectricityMeter: '',
  },
  {
    id: 'GST-MWGEJWRI',
    leadDate: '2026-11-14',
    customerName: 'GOPAVARAPU SATYANARAYANA',
    phoneNumber: '8985451496',
    address: '2-125, Pushpaleela, Tangellamudi, Eluru, AP-534005',
    serviceNumber: '1512044109096922',
    invoiceNumber: 'INV-230',
    panelBrand: 'Waaree',
    customerGstin: 'URP',
    branch: 'Eluru',
    salesOwnerName: 'Grace',
    leadSource: 'Field marketing',
    systemCapacityKw: 3,
    quoteOrderValue: 223000,
    salesStage: 'Won',
    nextFollowUpDate: '',
    loanStatus: 'Disbursed',
    installationStatus: 'Completed',
    notes: '',
    meterNameChangeStatus: 'Completed',
    civilWorkStatus: 'Completed',
    netMeterStatus: 'Replaced',
    subsidyStatus: 'Redeemed',
    referredBy: '',
    referrerPhone: '',
    currentNameOnElectricityMeter: '',
  },
  {
    id: 'GST-MWGEN0TL',
    leadDate: '2026-11-14',
    customerName: 'MADDIPATI VENKATESWARA RAO',
    phoneNumber: '6304508069',
    address: '80/1, M Nagulapally, Society Veedhi, Dwaraka Thirumala, Eluru, AP-534425',
    serviceNumber: '1514227013001739',
    invoiceNumber: 'INV-242',
    panelBrand: 'ReNew',
    customerGstin: 'URP',
    branch: 'Eluru',
    salesOwnerName: 'Grace',
    leadSource: 'Field marketing',
    systemCapacityKw: 3,
    quoteOrderValue: 210000,
    salesStage: 'Won',
    nextFollowUpDate: '',
    loanStatus: 'Not needed',
    installationStatus: 'Completed',
    notes: '',
    meterNameChangeStatus: 'Completed',
    civilWorkStatus: 'Completed',
    netMeterStatus: 'Replaced',
    subsidyStatus: 'Redemption pending',
    referredBy: '',
    referrerPhone: '',
    currentNameOnElectricityMeter: '',
  },
  {
    id: 'GST-MWGEPEXH',
    leadDate: '2026-11-14',
    customerName: 'TATA SATYANARAYANA',
    phoneNumber: '9963545829',
    branch: 'Eluru',
    salesOwnerName: 'Grace',
    leadSource: 'Field marketing',
    systemCapacityKw: 3,
    quoteOrderValue: 210000,
    salesStage: 'Won',
    nextFollowUpDate: '',
    loanStatus: 'Disbursed',
    installationStatus: 'Completed',
    notes: '',
    meterNameChangeStatus: 'Not required',
    civilWorkStatus: 'Completed',
    netMeterStatus: 'Replaced',
    subsidyStatus: 'Redemption pending',
    referredBy: '',
    referrerPhone: '',
    currentNameOnElectricityMeter: '',
  },
  {
    id: 'GST-MWGFBMIK',
    leadDate: '2026-11-07',
    customerName: 'YARROJU SATYANARAYANACHARYULU',
    phoneNumber: '9989322912',
    branch: 'Eluru',
    salesOwnerName: 'KUMAR SALES',
    leadSource: 'Referral',
    systemCapacityKw: 3,
    quoteOrderValue: 220000,
    salesStage: 'Name changing',
    nextFollowUpDate: '2026-11-16',
    loanStatus: 'Not needed',
    installationStatus: 'Not scheduled',
    notes: 'NAME CHANGE PENDING',
    meterNameChangeStatus: 'Pending',
    civilWorkStatus: 'Not reviewed',
    netMeterStatus: 'Not reviewed',
    subsidyStatus: 'Not reviewed',
    referredBy: 'GRACE',
    referrerPhone: '',
    currentNameOnElectricityMeter: '',
  },
  {
    id: 'GST-MWGFB0WI',
    leadDate: '2026-11-14',
    customerName: 'KAMBAPU RAMBABU',
    phoneNumber: '9491711525',
    branch: 'Chintalapudi',
    salesOwnerName: 'Madhuri',
    leadSource: 'Referral',
    systemCapacityKw: 3,
    quoteOrderValue: 200000,
    salesStage: 'Won',
    nextFollowUpDate: '',
    loanStatus: 'Disbursed',
    installationStatus: 'Completed',
    notes: '',
    meterNameChangeStatus: 'Completed',
    civilWorkStatus: 'Not applicable',
    netMeterStatus: 'Replacement pending',
    subsidyStatus: 'Redemption pending',
    referredBy: 'Pulla Rao',
    referrerPhone: '',
    currentNameOnElectricityMeter: '',
  },
  {
    id: 'GST-MWGFINUJ',
    leadDate: '2026-11-14',
    customerName: 'BOMMA RANGARAO',
    phoneNumber: '8184869930',
    branch: 'Jangareddygudem',
    salesOwnerName: 'JRG SALES',
    leadSource: 'Referral',
    systemCapacityKw: 3,
    quoteOrderValue: 223000,
    salesStage: 'Loan pending',
    nextFollowUpDate: '2026-11-16',
    loanStatus: 'Applied',
    installationStatus: 'Not scheduled',
    notes: 'BANK LO FILE EARCHARU',
    meterNameChangeStatus: 'Not reviewed',
    civilWorkStatus: 'Not reviewed',
    netMeterStatus: 'Not reviewed',
    subsidyStatus: 'Not reviewed',
    referredBy: 'VADANAPU NARSAYYA',
    referrerPhone: '',
    currentNameOnElectricityMeter: '',
  },
  {
    id: 'GST-MWGFICE0',
    leadDate: '2026-11-14',
    customerName: 'RAVURI YASODA',
    phoneNumber: '9491371495',
    branch: 'Eluru',
    salesOwnerName: 'KUMAR SALES',
    leadSource: 'Referral',
    systemCapacityKw: 3,
    quoteOrderValue: 220000,
    salesStage: 'Won',
    nextFollowUpDate: '',
    loanStatus: 'Disbursed',
    installationStatus: 'Completed',
    notes: '',
    meterNameChangeStatus: 'Completed',
    civilWorkStatus: 'Completed',
    netMeterStatus: 'Replaced',
    subsidyStatus: 'Redeemed',
    referredBy: 'PANDARA SATYANARAYANA',
    referrerPhone: '6300313789',
    currentNameOnElectricityMeter: '',
  },
  {
    id: 'GST-MWGFN206',
    leadDate: '2026-11-14',
    customerName: 'ILLA NAGA SRINIVASA RAO',
    phoneNumber: '8099520928',
    address: '6-29, Pothunuru, Denduluru Mandal, Eluru, AP-534442',
    invoiceNumber: 'INV-234',
    panelBrand: 'Waaree',
    customerGstin: 'URP',
    branch: 'Eluru',
    salesOwnerName: 'KUMAR SALES',
    leadSource: 'Field marketing',
    systemCapacityKw: 3,
    quoteOrderValue: 220000,
    salesStage: 'Won',
    nextFollowUpDate: '',
    loanStatus: 'Disbursed',
    installationStatus: 'Completed',
    notes: '',
    meterNameChangeStatus: 'Completed',
    civilWorkStatus: 'Completed',
    netMeterStatus: 'Replaced',
    subsidyStatus: 'Redemption pending',
    referredBy: '',
    referrerPhone: '6300313789',
    currentNameOnElectricityMeter: '',
  },
  {
    id: 'GST-MWGFQ6UX',
    leadDate: '2026-11-14',
    customerName: 'Chilakalapudi Kesavarao',
    phoneNumber: '9490647866',
    branch: 'Eluru',
    salesOwnerName: 'Grace',
    leadSource: 'Field marketing',
    systemCapacityKw: 3,
    quoteOrderValue: 170000,
    salesStage: 'Won',
    nextFollowUpDate: '',
    loanStatus: 'Not needed',
    installationStatus: 'Completed',
    notes: '',
    meterNameChangeStatus: 'Completed',
    civilWorkStatus: 'Completed',
    netMeterStatus: 'Replaced',
    subsidyStatus: 'Redemption pending',
    referredBy: '',
    referrerPhone: '',
    currentNameOnElectricityMeter: '',
  },
  {
    id: 'GST-MWGFRWQF',
    leadDate: '2026-11-14',
    customerName: 'BOLLU SOMA SEKHARA RAO',
    phoneNumber: '9246669989',
    address: '1-175/A, Tangellamudi, Eluru, AP-534001',
    serviceNumber: '1512044112067816',
    invoiceNumber: 'INV-227',
    panelBrand: 'Waaree',
    customerGstin: 'URP',
    branch: 'Eluru',
    salesOwnerName: 'Grace',
    leadSource: 'Referral',
    systemCapacityKw: 3,
    quoteOrderValue: 223000,
    salesStage: 'Won',
    nextFollowUpDate: '',
    loanStatus: 'Disbursed',
    installationStatus: 'Completed',
    notes: '',
    meterNameChangeStatus: 'Completed',
    civilWorkStatus: 'Completed',
    netMeterStatus: 'Replaced',
    subsidyStatus: 'Redeemed',
    referredBy: 'LAVA KUMAR',
    referrerPhone: '8328173591',
    currentNameOnElectricityMeter: '',
  },
  {
    id: 'GST-MWGFW2EH',
    leadDate: '2026-11-14',
    customerName: 'ALLURI KASI VISWESWARARAO',
    phoneNumber: '9391638644',
    branch: 'Eluru',
    salesOwnerName: 'Grace',
    leadSource: 'Field marketing',
    systemCapacityKw: 3,
    quoteOrderValue: 210000,
    salesStage: 'Won',
    nextFollowUpDate: '',
    loanStatus: 'Disbursed',
    installationStatus: 'Completed',
    notes: 'RETURN',
    meterNameChangeStatus: 'Completed',
    civilWorkStatus: 'Completed',
    netMeterStatus: 'Replaced',
    subsidyStatus: 'Redemption pending',
    referredBy: '',
    referrerPhone: '8328173591',
    currentNameOnElectricityMeter: '',
  },
  {
    id: 'GST-MWGFYMSF',
    leadDate: '2026-11-14',
    customerName: 'MORRAMPUDI SATYANARAYANA',
    phoneNumber: '9440976659',
    branch: 'Eluru',
    salesOwnerName: 'Grace',
    leadSource: 'Field marketing',
    systemCapacityKw: 3,
    quoteOrderValue: 205000,
    salesStage: 'Won',
    nextFollowUpDate: '',
    loanStatus: 'Disbursed',
    installationStatus: 'Completed',
    notes: '',
    meterNameChangeStatus: 'Completed',
    civilWorkStatus: 'Completed',
    netMeterStatus: 'Replaced',
    subsidyStatus: 'Redeemed',
    referredBy: '',
    referrerPhone: '',
    currentNameOnElectricityMeter: '',
  },
  {
    id: 'GST-MWGGH4NX',
    leadDate: '2026-11-14',
    customerName: 'TRIPURANENI DURGA PRASAD',
    phoneNumber: '9542412469',
    branch: 'Eluru',
    salesOwnerName: 'KUMAR',
    leadSource: 'Referral',
    systemCapacityKw: 3,
    quoteOrderValue: 220000,
    salesStage: 'Loan pending',
    nextFollowUpDate: '2026-11-16',
    loanStatus: 'Documents pending',
    installationStatus: 'Not scheduled',
    notes: '',
    meterNameChangeStatus: 'Not reviewed',
    civilWorkStatus: 'Not reviewed',
    netMeterStatus: 'Not reviewed',
    subsidyStatus: 'Not reviewed',
    referredBy: 'RAMANJANEYULU',
    referrerPhone: '',
    currentNameOnElectricityMeter: '',
  },
  {
    id: 'GST-MWJ9S7Y0',
    leadDate: '2026-11-09',
    customerName: 'Nethala Vijaya Kumar',
    phoneNumber: '9912242303',
    branch: 'Eluru',
    salesOwnerName: 'KUMAR SALES',
    leadSource: 'Referral',
    systemCapacityKw: 3,
    quoteOrderValue: 220000,
    salesStage: 'Loan pending',
    nextFollowUpDate: '2026-11-17',
    loanStatus: 'Applied',
    installationStatus: 'Not scheduled',
    notes: 'BANK LO FILE EARCHARU',
    meterNameChangeStatus: 'Not reviewed',
    civilWorkStatus: 'Not reviewed',
    netMeterStatus: 'Not reviewed',
    subsidyStatus: 'Not reviewed',
    referredBy: 'GRACE',
    referrerPhone: '',
    currentNameOnElectricityMeter: '',
  },
  {
    id: 'GST-MWM58CZI',
    leadDate: '2026-11-18',
    customerName: 'KOMMINA VENKATESWARA RAO',
    phoneNumber: '7095776470',
    branch: 'Eluru',
    salesOwnerName: 'KUMAR SALES',
    leadSource: 'Instagram',
    systemCapacityKw: 3,
    quoteOrderValue: 210000,
    salesStage: 'Loan pending',
    nextFollowUpDate: '2026-11-19',
    loanStatus: 'Documents pending',
    installationStatus: 'Not scheduled',
    notes: 'BANK LO FILE EVALI',
    meterNameChangeStatus: 'Not reviewed',
    civilWorkStatus: 'Not reviewed',
    netMeterStatus: 'Not reviewed',
    subsidyStatus: 'Not reviewed',
    referredBy: 'GRACE',
    referrerPhone: '',
    currentNameOnElectricityMeter: '',
  },
];

function resolveOwnerId(_ownerName: string, branch: BranchName): string {
  if (branch === 'Chintalapudi') return 'emp-op-chintalapudi';
  if (branch === 'Jangareddygudem') return 'emp-op-jrg';
  if (branch === 'B2B') return 'emp-op-b2b';
  return 'emp-op-eluru';
}

export const SEED_LEADS: Lead[] = RAW_LEADS_DATA.map((r) => ({
  id: r.id,
  leadDate: r.leadDate,
  customerId: `CUST-${r.id.replace('GST-', '')}`,
  customerName: r.customerName,
  phoneNumber: r.phoneNumber,
  address: r.address || undefined,
  serviceNumber: r.serviceNumber || undefined,
  customerGstin: r.customerGstin || undefined,
  invoiceNumber: r.invoiceNumber || undefined,
  panelBrand: r.panelBrand || undefined,
  branch: r.branch,
  salesOwnerId: resolveOwnerId(r.salesOwnerName, r.branch),
  salesOwnerName: r.salesOwnerName,
  leadSource: r.leadSource,
  referredBy: r.referredBy || undefined,
  referrerPhone: r.referrerPhone || undefined,
  systemCapacityKw: r.systemCapacityKw,
  quoteOrderValue: r.quoteOrderValue,
  salesStage: r.salesStage,
  nextFollowUpDate: r.nextFollowUpDate,
  notes: r.notes,
  meterNameChangeStatus: r.meterNameChangeStatus,
  currentNameOnElectricityMeter: r.currentNameOnElectricityMeter,
  loanStatus: r.loanStatus,
  installationStatus: r.installationStatus,
  civilWorkStatus: r.civilWorkStatus,
  netMeterStatus: r.netMeterStatus,
  subsidyStatus: r.subsidyStatus,
  followUpHistory: [],
  createdAt: `${r.leadDate}T09:00:00Z`,
  updatedAt: `${r.leadDate}T12:00:00Z`,
}));

export function computeLeadProjectProgress(lead: Pick<
  Lead,
  | 'meterNameChangeStatus'
  | 'civilWorkStatus'
  | 'installationStatus'
  | 'netMeterStatus'
  | 'subsidyStatus'
>): number {
  const weights: Record<StageStatus, number> = {
    Completed: 1,
    'Not required': 1,
    'Not applicable': 1,
    Replaced: 1,
    Redeemed: 1,
    'In progress': 0.5,
    Scheduled: 0.5,
    'Needs review': 0.25,
    Pending: 0.15,
    'Replacement pending': 0.2,
    'Redemption pending': 0.2,
    'Not reviewed': 0,
    'Not scheduled': 0,
  };
  const statuses = [
    lead.meterNameChangeStatus,
    lead.civilWorkStatus,
    lead.installationStatus,
    lead.netMeterStatus,
    lead.subsidyStatus,
  ];
  const total = statuses.reduce((sum, st) => sum + (weights[st] ?? 0), 0);
  return Math.round((total / statuses.length) * 100);
}

export function buildDefaultBomFromLead(lead: Lead): ProjectBomCosting {
  const panelWattage = lead.panelBrand?.includes('580')
    ? 580
    : lead.panelBrand?.includes('575')
    ? 575
    : 585;
  const panelCount = Math.max(1, Math.ceil((lead.systemCapacityKw * 1000) / panelWattage));
  const brandLabel = lead.panelBrand || 'Waaree';
  const isSelfFunded =
    lead.loanStatus === 'Not needed' || lead.loanStatus === 'Self-Funded';
  const bankCoveragePct = isSelfFunded ? 0 : 90;
  const customerType = lead.branch === 'B2B' ? 'Commercial' : 'Residential';
  const hasPresetQuote = lead.quoteOrderValue > 0;
  const baseCost = hasPresetQuote
    ? reverseCalculateBaseFromTotal({
        totalOnRoadCost: lead.quoteOrderValue,
        bankCoveragePct,
        insuranceBorneBy: 'Company',
      })
    : 0;

  // Allocate realistic component costs summing to baseCost (0 for newly added leads pending BOM)
  const panelUnitPrice = hasPresetQuote ? Math.round((baseCost * 0.44) / panelCount) : 0;
  const inverterPrice = hasPresetQuote ? Math.round(baseCost * 0.2) : 0;
  const dcDbPrice = hasPresetQuote ? Math.round(baseCost * 0.03) : 0;
  const acDbPrice = hasPresetQuote ? Math.round(baseCost * 0.03) : 0;
  const structureUnit = hasPresetQuote ? Math.round((baseCost * 0.14) / 4) : 0;
  const earthUnit = hasPresetQuote ? Math.round((baseCost * 0.05) / 3) : 0;
  const laPrice = hasPresetQuote ? Math.round(baseCost * 0.02) : 0;
  const cableUnit = hasPresetQuote ? Math.round((baseCost * 0.05) / 3) : 0;
  const allocatedSoFar =
    panelUnitPrice * panelCount +
    inverterPrice +
    dcDbPrice +
    acDbPrice +
    structureUnit * 4 +
    earthUnit * 3 +
    laPrice +
    cableUnit * 3;
  const civilPrice = hasPresetQuote ? Math.max(0, baseCost - allocatedSoFar) : 0;

  const items: BomLineItem[] = [
    {
      id: `bom-${lead.id}-1`,
      category: 'Panels',
      itemName: `${brandLabel} — ${panelWattage}Wp`,
      brand: brandLabel,
      spec: `${panelWattage}Wp Monocrystalline / Bifacial`,
      qty: panelCount,
      wattagePerUnit: panelWattage,
      unitPrice: panelUnitPrice,
    },
    {
      id: `bom-${lead.id}-2`,
      category: 'Inverter',
      itemName: lead.systemCapacityKw > 4 ? 'Polycab — PSIT6KSM1R2' : 'Polycab — PSIS3K6',
      brand: 'Polycab',
      spec: lead.systemCapacityKw > 4 ? 'PSIT6KSM1R2' : 'PSIS3K6',
      qty: 1,
      unitPrice: inverterPrice,
    },
    {
      id: `bom-${lead.id}-3`,
      category: 'DC DB',
      itemName: 'Waaree — DB',
      brand: 'Waaree',
      spec: 'DB',
      qty: 1,
      unitPrice: dcDbPrice,
    },
    {
      id: `bom-${lead.id}-4`,
      category: 'AC DB',
      itemName: 'Waaree — DB',
      brand: 'Waaree',
      spec: 'DB',
      qty: 1,
      unitPrice: acDbPrice,
    },
    {
      id: `bom-${lead.id}-5`,
      category: 'Mounting Structure',
      itemName: 'Legs (4 Ft)',
      brand: 'HDGI',
      spec: '40 x 70 x 40 mm C Channel (HDGI)',
      dimension: '4 Ft',
      qty: 2,
      unitPrice: structureUnit,
    },
    {
      id: `bom-${lead.id}-6`,
      category: 'Mounting Structure',
      itemName: 'Purlins (3 Panel)',
      brand: 'HDGI',
      spec: '40 x 80 x 40 mm C Channel, 2 mm Sheet',
      dimension: '3 Panel',
      qty: 2,
      unitPrice: structureUnit,
    },
    {
      id: `bom-${lead.id}-7`,
      category: 'Earthing',
      itemName: 'AC Earth',
      brand: 'Copper Bond',
      spec: '1 Meter, 17 mm Copper bond',
      qty: 1,
      unitPrice: earthUnit,
    },
    {
      id: `bom-${lead.id}-8`,
      category: 'Earthing',
      itemName: 'DC Earth',
      brand: 'Copper Bond',
      spec: '1 Meter, 17 mm Copper bond',
      qty: 1,
      unitPrice: earthUnit,
    },
    {
      id: `bom-${lead.id}-9`,
      category: 'Earthing',
      itemName: 'Lightning Arrester Earth',
      brand: 'Copper Bond',
      spec: '1 Meter, 17 mm Copper bond',
      qty: 1,
      unitPrice: earthUnit,
    },
    {
      id: `bom-${lead.id}-10`,
      category: 'Lightning Arrester',
      itemName: '1 inch Copper Pipe',
      brand: 'Standard',
      spec: '1 meter length',
      qty: 1,
      unitPrice: laPrice,
    },
    {
      id: `bom-${lead.id}-11`,
      category: 'Cables',
      itemName: 'AC Cable',
      brand: 'Havells',
      spec: '4 Square mm',
      qty: 1,
      unitPrice: cableUnit,
    },
    {
      id: `bom-${lead.id}-12`,
      category: 'Cables',
      itemName: 'DC Cable',
      brand: 'Havells',
      spec: '4 Square mm',
      qty: 1,
      unitPrice: cableUnit,
    },
    {
      id: `bom-${lead.id}-13`,
      category: 'Cables',
      itemName: 'LA Earth Cable',
      brand: 'Havells',
      spec: '4 Square mm',
      qty: 1,
      unitPrice: cableUnit,
    },
    {
      id: `bom-${lead.id}-14`,
      category: 'Civil Work',
      itemName: 'RCC Footing Pillars',
      brand: 'Civil',
      spec: '9 x 12 x 24 inches',
      qty: 1,
      unitPrice: civilPrice,
    },
  ];

  return {
    customerType,
    lockTotalBudget: false,
    lockedTotalBudgetInr: hasPresetQuote ? lead.quoteOrderValue : 0,
    bankCoveragePct,
    insuranceBorneBy: 'Company',
    tariffInrPerUnit: 10,
    items,
  };
}

export function buildProjectFromLead(lead: Lead): Project {
  const pendingTasks: string[] = [];
  if (lead.meterNameChangeStatus === 'Pending' || lead.meterNameChangeStatus === 'Needs review') {
    pendingTasks.push('Complete electricity meter name change');
  }
  if (lead.netMeterStatus === 'Replacement pending' || lead.netMeterStatus === 'Pending') {
    pendingTasks.push('Complete net meter replacement');
  }
  if (lead.subsidyStatus === 'Redemption pending' || lead.subsidyStatus === 'Pending') {
    pendingTasks.push('Complete subsidy redemption');
  }
  if (lead.loanStatus === 'Documents pending' || lead.loanStatus === 'Applied') {
    pendingTasks.push(`Bank loan (${lead.loanStatus})`);
  }

  return {
    id: `PRJ-${lead.id.replace('GST-', '')}`,
    leadId: lead.id,
    customerName: lead.customerName,
    phoneNumber: lead.phoneNumber,
    branch: lead.branch,
    systemCapacityKw: lead.systemCapacityKw,
    projectValue: lead.quoteOrderValue,
    assignedEmployeeId: lead.salesOwnerId,
    assignedEmployeeName: lead.salesOwnerName,
    meterNameChange: { status: lead.meterNameChangeStatus, updatedAt: lead.leadDate },
    civilWork: { status: lead.civilWorkStatus, updatedAt: lead.leadDate },
    installation: { status: lead.installationStatus, updatedAt: lead.leadDate },
    netMeter: { status: lead.netMeterStatus, updatedAt: lead.leadDate },
    subsidy: { status: lead.subsidyStatus, updatedAt: lead.leadDate },
    overallProgress: computeLeadProjectProgress(lead),
    startDate: lead.leadDate,
    expectedCompletionDate: lead.nextFollowUpDate || lead.leadDate,
    lastUpdated: lead.leadDate,
    internalNotes: lead.notes,
    pendingTasks,
    bom: buildDefaultBomFromLead(lead),
  };
}

export function buildPaymentFromLead(lead: Lead): Payment {
  const isSelfFunded =
    lead.loanStatus === 'Not needed' || lead.loanStatus === 'Self-Funded';
  const isDisbursed = lead.loanStatus === 'Disbursed';
  const bankCoveragePct = isSelfFunded ? 0 : 90;
  const baseCost = reverseCalculateBaseFromTotal({
    totalOnRoadCost: lead.quoteOrderValue,
    bankCoveragePct,
    insuranceBorneBy: 'Company',
  });
  const gst = calculateBlendedGst({
    baseCost,
    bankCoveragePct,
    insuranceBorneBy: 'Company',
  });
  const loanAmount = isSelfFunded ? 0 : Math.round(lead.quoteOrderValue * (bankCoveragePct / 100));
  const customerShare = Math.max(0, lead.quoteOrderValue - loanAmount);
  const first70 = Math.round(loanAmount * 0.7);
  const final30 = Math.max(0, loanAmount - first70);

  const receipts: PaymentReceipt[] = [];
  if (lead.salesStage === 'Won' && isSelfFunded) {
    receipts.push({
      id: `rcpt-${lead.id}-self`,
      category: 'Customer Contribution',
      amountReceived: lead.quoteOrderValue,
      dateReceived: lead.leadDate,
      paymentReference: `${lead.id}-SETTLED`,
      paymentNotes: 'Self-funded order settled (18% GST)',
      recordedBy: lead.salesOwnerName,
    });
  } else if (isDisbursed) {
    receipts.push(
      {
        id: `rcpt-${lead.id}-c`,
        category: 'Customer Contribution',
        amountReceived: customerShare,
        dateReceived: lead.leadDate,
        paymentReference: `${lead.id}-CUST`,
        paymentNotes: `${100 - bankCoveragePct}% individual share (18% GST)`,
        recordedBy: lead.salesOwnerName,
      },
      {
        id: `rcpt-${lead.id}-b70`,
        category: 'First Bank Release',
        amountReceived: first70,
        dateReceived: lead.leadDate,
        paymentReference: `${lead.id}-TR1`,
        paymentNotes: '70% first tranche of bank loan (5% GST)',
        recordedBy: lead.salesOwnerName,
      },
      {
        id: `rcpt-${lead.id}-b30`,
        category: 'Final Bank Release',
        amountReceived: final30,
        dateReceived: lead.leadDate,
        paymentReference: `${lead.id}-TR2`,
        paymentNotes: '30% final tranche of bank loan (5% GST)',
        recordedBy: lead.salesOwnerName,
      }
    );
  }

  return {
    id: `PAY-${lead.id.replace('GST-', '')}`,
    leadId: lead.id,
    customerName: lead.customerName,
    branch: lead.branch,
    projectValue: lead.quoteOrderValue,
    baseCost,
    bankCoveragePct,
    gstBankAmount: gst.bankGstAt5Pct,
    gstIndividualAmount: gst.individualGstAt18Pct,
    gstTotalAmount: gst.totalGst,
    insuranceAmount: gst.insuranceRefAnnual,
    insuranceBorneBy: 'Company',
    fundingType: isSelfFunded ? 'Self-Funded' : 'Bank Loan',
    bankProcessingStatus: isSelfFunded
      ? 'Not Applicable'
      : isDisbursed
      ? 'Received'
      : lead.loanStatus === 'Applied' || lead.loanStatus === 'Submitted'
      ? 'Application Sent'
      : lead.loanStatus === 'Sanctioned'
      ? 'Under Processing'
      : 'Not Submitted',
    bankName: isSelfFunded ? 'Self-Funded' : '',
    bankBranch: isSelfFunded ? 'Direct' : '',
    bankReleasePlan: isSelfFunded
      ? 'Self-Funded Upfront (18% GST)'
      : `70% First / 30% Final on ${bankCoveragePct}% Bank Loan (5% Bank GST + 18% Individual GST)`,
    trackingConfigured: isDisbursed || (lead.salesStage === 'Won' && isSelfFunded),
    invoiceSubmittedOn: isDisbursed ? lead.leadDate : '',
    sitePhotosSubmittedOn: isDisbursed ? lead.leadDate : '',
    documentNotes: lead.notes || `Loan status: ${lead.loanStatus}`,
    lastUpdated: lead.leadDate,
    receipts,
  };
}

// Active operational projects & payments derived from the real 19 leads
export const SEED_PROJECTS: Project[] = SEED_LEADS.filter(
  (l) =>
    l.salesStage === 'Won' ||
    l.salesStage === 'Name changing' ||
    l.salesStage === 'Loan pending'
).map(buildProjectFromLead);

export const SEED_PAYMENTS: Payment[] = SEED_LEADS.filter(
  (l) =>
    l.salesStage === 'Won' ||
    l.salesStage === 'Loan pending' ||
    l.salesStage === 'Name changing'
).map(buildPaymentFromLead);

export const SEED_MARKETING_SPEND: MarketingSpend[] = [];

export const SEED_ACTIVITY_LOGS: ActivityLog[] = SEED_LEADS.slice(0, 6).map((l, idx) => ({
  id: `ACT-${1001 + idx}`,
  employeeId: l.salesOwnerId,
  employeeName: l.salesOwnerName,
  action: `Lead ${l.salesStage}`,
  module: 'leads',
  recordId: l.id,
  recordLabel: `${l.customerName} (${l.systemCapacityKw} kW)`,
  branch: l.branch,
  timestamp: l.updatedAt,
}));

export const SEED_BACKUPS: BackupRecord[] = [];

export const SEED_NOTIFICATIONS: AppNotification[] = [];

// Master catalog SKUs strictly from master-data-template NOV 10-2026 (1).xlsx (zero fake test stock)
export const SEED_INVENTORY_ITEMS: InventoryItem[] = [
  // Solar Panels (13 Master SKUs)
  { id: 'cat-01', sku: 'SS600144HCGT', category: 'Panel', brand: 'GTG', modelSpec: 'SS600144HCGT (600 Wp)', unit: 'Nos', reorderLevel: 0 },
  { id: 'cat-02', sku: 'SS580144HCGT', category: 'Panel', brand: 'GTG', modelSpec: 'SS580144HCGT (580 Wp)', unit: 'Nos', reorderLevel: 0 },
  { id: 'cat-03', sku: 'BiN-03-680', category: 'Panel', brand: 'Waaree', modelSpec: 'BiN-03-680 (680 Wp)', unit: 'Nos', reorderLevel: 0 },
  { id: 'cat-04', sku: 'BiN-03-685', category: 'Panel', brand: 'Waaree', modelSpec: 'BiN-03-685 (685 Wp)', unit: 'Nos', reorderLevel: 0 },
  { id: 'cat-05', sku: 'BiN-03-690', category: 'Panel', brand: 'Waaree', modelSpec: 'BiN-03-690 (690 Wp)', unit: 'Nos', reorderLevel: 0 },
  { id: 'cat-06', sku: 'BiN-03-695', category: 'Panel', brand: 'Waaree', modelSpec: 'BiN-03-695 (695 Wp)', unit: 'Nos', reorderLevel: 0 },
  { id: 'cat-07', sku: 'BiN-03-700', category: 'Panel', brand: 'Waaree', modelSpec: 'BiN-03-700 (700 Wp)', unit: 'Nos', reorderLevel: 0 },
  { id: 'cat-08', sku: 'BiN-03-705', category: 'Panel', brand: 'Waaree', modelSpec: 'BiN-03-705 (705 Wp)', unit: 'Nos', reorderLevel: 0 },
  { id: 'cat-09', sku: 'BiN-03-710', category: 'Panel', brand: 'Waaree', modelSpec: 'BiN-03-710 (710 Wp)', unit: 'Nos', reorderLevel: 0 },
  { id: 'cat-10', sku: 'BiN-03-715', category: 'Panel', brand: 'Waaree', modelSpec: 'BiN-03-715 (715 Wp)', unit: 'Nos', reorderLevel: 0 },
  { id: 'cat-11', sku: 'M10L-G2G-585', category: 'Panel', brand: 'Avaada', modelSpec: 'M10L-G2G (585 Wp)', unit: 'Nos', reorderLevel: 0 },
  { id: 'cat-12', sku: 'G12R-G2G-630', category: 'Panel', brand: 'Avaada', modelSpec: 'G12R-G2G (630 Wp)', unit: 'Nos', reorderLevel: 0 },
  { id: 'cat-13', sku: 'G12R-G2G-720', category: 'Panel', brand: 'Avaada', modelSpec: 'G12R-G2G (720 Wp)', unit: 'Nos', reorderLevel: 0 },

  // Polycab Inverters (34 Master SKUs)
  { id: 'cat-14', sku: 'PSIS1K0', category: 'Inverter', brand: 'Polycab', modelSpec: 'PSIS1K0 (1 kW Single Phase)', unit: 'Nos', reorderLevel: 0 },
  { id: 'cat-15', sku: 'PSIS2K0', category: 'Inverter', brand: 'Polycab', modelSpec: 'PSIS2K0 (2 kW Single Phase)', unit: 'Nos', reorderLevel: 0 },
  { id: 'cat-16', sku: 'PSIS3K0', category: 'Inverter', brand: 'Polycab', modelSpec: 'PSIS3K0 (3 kW Single Phase)', unit: 'Nos', reorderLevel: 0 },
  { id: 'cat-17', sku: 'PSIS3K6', category: 'Inverter', brand: 'Polycab', modelSpec: 'PSIS3K6 (3.6 kW Single Phase)', unit: 'Nos', reorderLevel: 0 },
  { id: 'cat-18', sku: 'PSIS4K0', category: 'Inverter', brand: 'Polycab', modelSpec: 'PSIS4K0 (4 kW Single Phase)', unit: 'Nos', reorderLevel: 0 },
  { id: 'cat-19', sku: 'PSIS4K6', category: 'Inverter', brand: 'Polycab', modelSpec: 'PSIS4K6 (4.6 kW Single Phase)', unit: 'Nos', reorderLevel: 0 },
  { id: 'cat-20', sku: 'PSIS5K0', category: 'Inverter', brand: 'Polycab', modelSpec: 'PSIS5K0 (5 kW Single Phase)', unit: 'Nos', reorderLevel: 0 },
  { id: 'cat-21', sku: 'PSIS5K5', category: 'Inverter', brand: 'Polycab', modelSpec: 'PSIS5K5 (5.5 kW Single Phase)', unit: 'Nos', reorderLevel: 0 },
  { id: 'cat-22', sku: 'PSIS6K0', category: 'Inverter', brand: 'Polycab', modelSpec: 'PSIS6K0 (6 kW Single Phase)', unit: 'Nos', reorderLevel: 0 },
  { id: 'cat-23', sku: 'PSIS4K6-2', category: 'Inverter', brand: 'Polycab', modelSpec: 'PSIS4K6-2 (4.6 kW Dual MPPT)', unit: 'Nos', reorderLevel: 0 },
  { id: 'cat-24', sku: 'PSIS5K0-2', category: 'Inverter', brand: 'Polycab', modelSpec: 'PSIS5K0-2 (5 kW Dual MPPT)', unit: 'Nos', reorderLevel: 0 },
  { id: 'cat-25', sku: 'PSIS5K5-2', category: 'Inverter', brand: 'Polycab', modelSpec: 'PSIS5K5-2 (5.5 kW Dual MPPT)', unit: 'Nos', reorderLevel: 0 },
  { id: 'cat-26', sku: 'PSIS6K0-2', category: 'Inverter', brand: 'Polycab', modelSpec: 'PSIS6K0-2 (6 kW Dual MPPT)', unit: 'Nos', reorderLevel: 0 },
  { id: 'cat-27', sku: 'PSIS6K6-2', category: 'Inverter', brand: 'Polycab', modelSpec: 'PSIS6K6-2 (6.6 kW Dual MPPT)', unit: 'Nos', reorderLevel: 0 },
  { id: 'cat-28', sku: 'PSIT5KSM1R2', category: 'Inverter', brand: 'Polycab', modelSpec: 'PSIT5KSM1R2 (5 kW Three Phase)', unit: 'Nos', reorderLevel: 0 },
  { id: 'cat-29', sku: 'PSIT6KSM1R2', category: 'Inverter', brand: 'Polycab', modelSpec: 'PSIT6KSM1R2 (6 kW Three Phase)', unit: 'Nos', reorderLevel: 0 },
  { id: 'cat-30', sku: 'PSIT8KSM1R2', category: 'Inverter', brand: 'Polycab', modelSpec: 'PSIT8KSM1R2 (8 kW Three Phase)', unit: 'Nos', reorderLevel: 0 },
  { id: 'cat-31', sku: 'PSIT10KSM1R2', category: 'Inverter', brand: 'Polycab', modelSpec: 'PSIT10KSM1R2 (10 kW Three Phase)', unit: 'Nos', reorderLevel: 0 },
  { id: 'cat-32', sku: 'PSIT5K-SM2', category: 'Inverter', brand: 'Polycab', modelSpec: 'PSIT5K-SM2 (5 kW Three Phase)', unit: 'Nos', reorderLevel: 0 },
  { id: 'cat-33', sku: 'PSIT6K-SM2', category: 'Inverter', brand: 'Polycab', modelSpec: 'PSIT6K-SM2 (6 kW Three Phase)', unit: 'Nos', reorderLevel: 0 },
  { id: 'cat-34', sku: 'PSIT8K-SM2', category: 'Inverter', brand: 'Polycab', modelSpec: 'PSIT8K-SM2 (8 kW Three Phase)', unit: 'Nos', reorderLevel: 0 },
  { id: 'cat-35', sku: 'PSIT10K-SM2', category: 'Inverter', brand: 'Polycab', modelSpec: 'PSIT10K-SM2 (10 kW Three Phase)', unit: 'Nos', reorderLevel: 0 },
  { id: 'cat-36', sku: 'PSIT12K-SM3', category: 'Inverter', brand: 'Polycab', modelSpec: 'PSIT12K-SM3 (12 kW Three Phase)', unit: 'Nos', reorderLevel: 0 },
  { id: 'cat-37', sku: 'PSIT15K-SM3', category: 'Inverter', brand: 'Polycab', modelSpec: 'PSIT15K-SM3 (15 kW Three Phase)', unit: 'Nos', reorderLevel: 0 },
  { id: 'cat-38', sku: 'PSIT20K-SM4', category: 'Inverter', brand: 'Polycab', modelSpec: 'PSIT20K-SM4 (20 kW Three Phase)', unit: 'Nos', reorderLevel: 0 },
  { id: 'cat-39', sku: 'PSIT25K-SM4', category: 'Inverter', brand: 'Polycab', modelSpec: 'PSIT25K-SM4 (25 kW Three Phase)', unit: 'Nos', reorderLevel: 0 },
  { id: 'cat-40', sku: 'PSIT30K-SM4', category: 'Inverter', brand: 'Polycab', modelSpec: 'PSIT30K-SM4 (30 kW Three Phase)', unit: 'Nos', reorderLevel: 0 },
  { id: 'cat-41', sku: 'PSIT40K-SM6', category: 'Inverter', brand: 'Polycab', modelSpec: 'PSIT40K-SM6 (40 kW Three Phase)', unit: 'Nos', reorderLevel: 0 },
  { id: 'cat-42', sku: 'PSIT50K-SM8', category: 'Inverter', brand: 'Polycab', modelSpec: 'PSIT50K-SM8 (50 kW Three Phase)', unit: 'Nos', reorderLevel: 0 },
  { id: 'cat-43', sku: 'PSIT60K-SM8', category: 'Inverter', brand: 'Polycab', modelSpec: 'PSIT60K-SM8 (60 kW Three Phase)', unit: 'Nos', reorderLevel: 0 },
  { id: 'cat-44', sku: 'PSIT75K-SM14', category: 'Inverter', brand: 'Polycab', modelSpec: 'PSIT75K-SM14 (75 kW Three Phase)', unit: 'Nos', reorderLevel: 0 },
  { id: 'cat-45', sku: 'PSIT100K-SM16', category: 'Inverter', brand: 'Polycab', modelSpec: 'PSIT100K-SM16 (100 kW Three Phase)', unit: 'Nos', reorderLevel: 0 },
  { id: 'cat-46', sku: 'PSIT110K-SM18', category: 'Inverter', brand: 'Polycab', modelSpec: 'PSIT110K-SM18 (110 kW Three Phase)', unit: 'Nos', reorderLevel: 0 },
  { id: 'cat-47', sku: 'PSIT125K-SM18', category: 'Inverter', brand: 'Polycab', modelSpec: 'PSIT125K-SM18 (125 kW Three Phase)', unit: 'Nos', reorderLevel: 0 },
];

export const SEED_STOCK_BALANCES: BranchStockBalance[] = [];

export const SEED_STOCK_MOVEMENTS: StockMovement[] = [];

export const SEED_STOCK_COUNTS: StockCountEntry[] = [];
