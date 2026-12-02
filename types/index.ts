export type BranchName = 'Eluru' | 'Chintalapudi' | 'Jangareddygudem' | 'B2B';
export type BranchFilter = 'All Branches' | BranchName;

export type LoginRoleOption =
  | 'Admin'
  | 'Operator - Chintalapudi'
  | 'Operator - Jangareddygudem'
  | 'Operator - Eluru'
  | 'Operator - B2B';

export interface Branch {
  id: string;
  name: BranchName;
  code: string;
  city: string;
  district: string;
  managerName: string;
  phone: string;
  address: string;
  monthlyTargetInr: number;
}

export type SalesStage =
  | 'New'
  | 'Contacted'
  | 'Qualified'
  | 'Proposal'
  | 'Loan pending'
  | 'Name changing'
  | 'Won'
  | 'Lost';

export type LeadSource =
  | 'Instagram'
  | 'Facebook'
  | 'Google'
  | 'Referral'
  | 'Field marketing'
  | 'Walk-in'
  | 'Other';

export type StageStatus =
  | 'Not reviewed'
  | 'Not required'
  | 'Not scheduled'
  | 'Not applicable'
  | 'Pending'
  | 'In progress'
  | 'Scheduled'
  | 'Completed'
  | 'Needs review'
  | 'Replaced'
  | 'Replacement pending'
  | 'Redeemed'
  | 'Redemption pending';

export type LoanStatus =
  | 'Not needed'
  | 'Applied'
  | 'Documents pending'
  | 'Submitted'
  | 'Sanctioned'
  | 'Disbursed'
  | 'Not Applied'
  | 'Self-Funded';

export interface FollowUpEntry {
  id: string;
  date: string;
  byEmployeeId: string;
  byEmployeeName: string;
  channel: 'Phone' | 'Site Visit' | 'WhatsApp' | 'Office Meeting';
  summary: string;
  nextFollowUpDate?: string;
}

export interface Customer {
  id: string;
  name: string;
  phone: string;
  email?: string;
  address?: string;
  branch: BranchName;
  currentMeterName: string;
  serviceNumber?: string;
}

export interface Lead {
  id: string; // e.g., GST-ELR-1042
  leadDate: string; // ISO YYYY-MM-DD
  customerId: string;
  customerName: string;
  phoneNumber: string;
  email?: string;
  address?: string;
  serviceNumber?: string;
  customerGstin?: string;
  invoiceNumber?: string;
  panelBrand?: string;
  branch: BranchName;
  salesOwnerId: string;
  salesOwnerName: string;
  leadSource: LeadSource;
  referredBy?: string;
  referrerPhone?: string;
  systemCapacityKw: number;
  quoteOrderValue: number;
  salesStage: SalesStage;
  nextFollowUpDate: string;
  notes: string;
  meterNameChangeStatus: StageStatus;
  currentNameOnElectricityMeter: string;
  loanStatus: LoanStatus;
  installationStatus: StageStatus;
  civilWorkStatus: StageStatus;
  netMeterStatus: StageStatus;
  subsidyStatus: StageStatus;
  followUpHistory: FollowUpEntry[];
  createdAt: string;
  updatedAt: string;
}

export interface ProjectStageDetail {
  status: StageStatus;
  updatedAt: string;
  assignedTo?: string;
  remarks?: string;
  targetDate?: string;
}

export type BomCategory =
  | 'Panels'
  | 'Inverter'
  | 'DC DB'
  | 'AC DB'
  | 'Mounting Structure'
  | 'Earthing'
  | 'Lightning Arrester'
  | 'Cables'
  | 'Civil Work'
  | 'Additional / Miscellaneous';

export interface BomLineItem {
  id: string;
  category: BomCategory;
  itemName: string;
  brand: string;
  spec: string;
  dimension?: string;
  qty: number;
  wattagePerUnit?: number;
  unitPrice: number;
}

export interface ProjectBomCosting {
  customerType: 'Residential' | 'Commercial';
  lockTotalBudget: boolean;
  lockedTotalBudgetInr: number;
  bankCoveragePct: number; // e.g., 90 (bank @ 5% GST, 10% individual @ 18% GST) or 0 (100% individual @ 18% GST)
  insuranceBorneBy: 'Company' | 'Customer';
  tariffInrPerUnit: number;
  items: BomLineItem[];
}

export interface Project {
  id: string;
  leadId: string;
  customerName: string;
  phoneNumber: string;
  branch: BranchName;
  systemCapacityKw: number;
  projectValue: number;
  assignedEmployeeId: string;
  assignedEmployeeName: string;
  meterNameChange: ProjectStageDetail;
  civilWork: ProjectStageDetail;
  installation: ProjectStageDetail;
  netMeter: ProjectStageDetail;
  subsidy: ProjectStageDetail;
  overallProgress: number; // 0 - 100
  startDate: string;
  expectedCompletionDate: string;
  lastUpdated: string;
  internalNotes: string;
  pendingTasks: string[];
  bom?: ProjectBomCosting;
}

export type BankReleaseStatus =
  | 'Not Started'
  | 'Tracking Not Set'
  | 'Documents Pending'
  | 'First Release Pending'
  | 'First Release Received'
  | 'Final Release Pending'
  | 'Fully Disbursed';

export interface PaymentReceipt {
  id: string;
  category: 'Customer Contribution' | 'First Bank Release' | 'Final Bank Release' | 'Other';
  amountReceived: number;
  dateReceived: string;
  paymentReference: string;
  paymentNotes: string;
  recordedBy: string;
}

export interface PaymentRulesConfig {
  customerContributionRatio: number; // Default 0.10 (10%)
  bankLoanRatio: number; // Default 0.90 (90%)
  firstBankReleaseRatioOfLoan: number; // Default 0.70 (70% of loan amount, NEVER total project value)
  finalBankReleaseRatioOfLoan: number; // Default 0.30 (30% of loan amount, NEVER total project value)
}

export type BankProcessingStatus =
  | 'Not Applicable'
  | 'Not Submitted'
  | 'Application Sent'
  | 'Under Processing'
  | 'Partially Disbursed'
  | 'Received';

export interface Payment {
  id: string;
  leadId: string;
  customerName: string;
  branch: BranchName;
  projectValue: number;
  baseCost?: number;
  bankCoveragePct?: number; // e.g. 90, or 0 for 100% individual upfront
  gstBankAmount?: number; // 5% on bank-covered portion
  gstIndividualAmount?: number; // 18% on individual-borne portion
  gstTotalAmount?: number;
  insuranceAmount?: number;
  insuranceBorneBy?: 'Company' | 'Customer';
  fundingType: 'Bank Loan' | 'Self-Funded';
  bankProcessingStatus?: BankProcessingStatus;
  bankName: string;
  bankBranch: string;
  bankReleasePlan: string; // e.g., "70% First Tranche / 30% Final Tranche on Loan"
  trackingConfigured: boolean;
  receipts: PaymentReceipt[];
  invoiceSubmittedOn?: string;
  sitePhotosSubmittedOn?: string;
  documentNotes: string;
  lastUpdated: string;
}

export interface MarketingSpend {
  id: string;
  date: string;
  source: LeadSource;
  amount: number;
  campaignName: string;
  branch: BranchFilter; // Can be branch-specific or 'All Branches'
  notes: string;
  createdBy: string;
}

export type EmployeeRole =
  | 'Super Admin'
  | 'Branch Operator'
  | 'Branch Manager'
  | 'Sales Executive'
  | 'Project Manager'
  | 'Finance Executive'
  | 'Marketing Executive';

export type EmploymentStatus = 'Active' | 'Inactive';

export interface Employee {
  id: string;
  employeeCode: string;
  name: string;
  phone: string;
  email: string;
  designation: string;
  role: EmployeeRole;
  assignedBranch: BranchFilter;
  joiningDate: string;
  status: EmploymentStatus;
  responsibilities: string[];
  avatarInitials: string;
}

export type ModuleKey =
  | 'home'
  | 'leads'
  | 'projects'
  | 'payments'
  | 'inventory'
  | 'marketing'
  | 'employees'
  | 'data-backup';

export type PermissionAction = 'view' | 'create' | 'edit' | 'delete' | 'export' | 'configure';

export type RolePermissionMatrix = Record<EmployeeRole, Record<ModuleKey, PermissionAction[]>>;

export interface ActivityLog {
  id: string;
  employeeId: string;
  employeeName: string;
  action: string;
  module: ModuleKey | 'Auth';
  recordId: string;
  recordLabel: string;
  branch: BranchFilter | InventoryLocation;
  timestamp: string;
}

export interface BackupRecord {
  id: string;
  createdAt: string;
  createdBy: string;
  scope: string;
  recordCount: number;
  sizeLabel: string;
  mode: 'Local Demo Snapshot' | 'Cloud Backup';
  notes: string;
}

export interface AppNotification {
  id: string;
  title: string;
  message: string;
  severity: 'info' | 'warning' | 'error';
  branch: BranchFilter;
  module: ModuleKey;
  timestamp: string;
  read: boolean;
}

export interface AuthSession {
  userId: string;
  email: string;
  name: string;
  avatarUrl?: string;
  role: EmployeeRole;
  loginRoleLabel?: LoginRoleOption;
  assignedBranch: BranchFilter;
  googleAuthenticated: boolean;
  otpVerified: boolean;
  otpVerifiedAt?: string;
  authMode: 'password' | 'supabase-google-otp' | 'demo-preview';
}

export type InventoryLocation = 'POTHUNURU (HOME)' | 'ELURU (OFFICE)';

export type InventoryCategory =
  | 'Panel'
  | 'Inverter'
  | 'Earthing'
  | 'Lightning Arrester'
  | 'Structure'
  | 'Cable & BOS';

export interface InventoryItem {
  id: string;
  sku: string;
  category: InventoryCategory;
  brand: string;
  modelSpec: string;
  unit: string;
  reorderLevel: number;
}

export interface BranchStockBalance {
  id: string;
  itemId: string;
  branch: InventoryLocation;
  onHand: number;
  reserved: number;
  lastMovementAt: string;
  lastUpdatedBy: string;
}

export type StockMovementType =
  | 'Stock In'
  | 'Stock Out'
  | 'Transfer Out'
  | 'Transfer In'
  | 'Adjustment';

export type StockMovementSource =
  | 'Manual entry'
  | 'Supplier Purchase'
  | 'Site Installation Dispatch'
  | 'Inter-branch Transfer'
  | 'Physical Stock Count';

export interface StockMovement {
  id: string;
  itemId: string;
  itemLabel: string;
  branch: InventoryLocation;
  movementType: StockMovementType;
  quantity: number; // positive for in, negative for out
  balanceAfter: number;
  source: StockMovementSource;
  referenceLabel?: string; // e.g., Lead ID / Project / PO / Transfer target location
  notes: string;
  operatorId: string;
  operatorName: string;
  timestamp: string;
}

export interface StockCountEntry {
  id: string;
  date: string;
  branch: InventoryLocation;
  itemId: string;
  itemLabel: string;
  systemQty: number;
  countedQty: number;
  variance: number;
  countedBy: string;
  notes: string;
}
