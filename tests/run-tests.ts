import assert from 'node:assert/strict';
import {
  calculatePaymentBreakdown,
  DEFAULT_PAYMENT_RULES,
} from '../lib/business-rules/payment-calculator.ts';
import {
  generateSalt,
  generateSixDigitOtp,
  hashOtpCode,
  safeEqualHex,
  signToken,
  verifyToken,
} from '../lib/auth/otp-crypto.ts';
import {
  authenticateWithPasswordEdge,
  signSignedTokenEdge,
  verifySignedTokenEdge,
} from '../lib/auth/edge-token.ts';
import {
  authenticateWithPassword,
  resolveAuthorizedAccount,
} from '../lib/auth/accounts.ts';
import {
  applyWorkspaceAction,
  getInitialWorkspace,
  scopeWorkspaceForActor,
} from '../lib/repositories/workspace-reducer.ts';
import {
  DEFAULT_ROLE_PERMISSIONS,
  hasPermission,
} from '../lib/permissions/roles.ts';
import { parseCsvText } from '../lib/utils/csv-import.ts';
import {
  buildProjectFromLead,
  SEED_BACKUPS,
  SEED_EMPLOYEES,
  SEED_INVENTORY_ITEMS,
  SEED_LEADS,
  SEED_MARKETING_SPEND,
  SEED_NOTIFICATIONS,
  SEED_STOCK_BALANCES,
  SEED_STOCK_COUNTS,
  SEED_STOCK_MOVEMENTS,
} from '../lib/mock-data/seed.ts';
import {
  calculateBlendedGst,
  calculateSolarPerformance,
} from '../lib/business-rules/solar-calculator.ts';
import {
  buildInitialQuotationDraft,
  computeQuotation,
  numberToIndianRupeeWords,
} from '../lib/quotations/quotation-model.ts';
import {
  buildInitialInvoiceDraft,
  computeInvoice,
} from '../lib/quotations/invoice-model.ts';
import {
  buildInitialAnnexureDraft,
  getMissingAnnexureFields,
  parsePanelSerials,
} from '../lib/quotations/annexure-model.ts';
import {
  buildLeadsExcelSheets,
  buildPaymentsLedgerSheets,
  compileCustomerPackages,
  extractAvailablePeriods,
  matchesPeriodFilter,
  sanitizeSheetName,
} from '../lib/utils/excel-exporter.ts';
import type { Payment } from '../types/index.ts';

async function run() {
  // 1. Verify 90% Bank (@ 5% GST) / 10% Individual (@ 18% GST) default + 70/30 tranches on 90% loan amount
  const samplePayment: Payment = {
    id: 'PAY-TEST-1',
    leadId: 'GST-ELR-1041',
    customerName: 'Test Customer',
    branch: 'Eluru',
    projectValue: 300000,
    fundingType: 'Bank Loan',
    bankName: 'SBI',
    bankBranch: 'Eluru',
    bankReleasePlan: '90/10',
    trackingConfigured: true,
    invoiceSubmittedOn: '2026-11-01',
    sitePhotosSubmittedOn: '2026-11-02',
    documentNotes: '',
    lastUpdated: '2026-11-05',
    receipts: [
      {
        id: 'r1',
        category: 'Customer Contribution',
        amountReceived: 30000,
        dateReceived: '2026-11-01',
        paymentReference: 'UPI-1',
        paymentNotes: '',
        recordedBy: 'Admin',
      },
      {
        id: 'r2',
        category: 'First Bank Release',
        amountReceived: 189000,
        dateReceived: '2026-11-05',
        paymentReference: 'NEFT-1',
        paymentNotes: '',
        recordedBy: 'Admin',
      },
    ],
  };

  const breakdown = calculatePaymentBreakdown(samplePayment, DEFAULT_PAYMENT_RULES);
  assert.equal(breakdown.customerContributionRequired, 30000); // 10% of 3,00,000
  assert.equal(breakdown.loanAmount, 270000); // 90% of 3,00,000
  assert.equal(breakdown.firstReleaseExpected, 189000); // 70% of 2,70,000 loan
  assert.equal(breakdown.finalReleaseExpected, 81000); // 30% of 2,70,000 loan
  assert.equal(breakdown.firstReleasePending, 0);
  assert.equal(breakdown.finalReleasePending, 81000);
  assert.equal(breakdown.totalReceived, 219000);
  assert.equal(breakdown.totalOutstanding, 81000);
  assert.equal(breakdown.bankReleaseStatus, 'First Release Received');

  // 2. Verify OTP cryptographic hashing & signed token verification
  const otp = generateSixDigitOtp();
  assert.match(otp, /^\d{6}$/);
  const salt = generateSalt();
  const hash1 = hashOtpCode('User@GraceSolarTech.com', otp, salt);
  const hash2 = hashOtpCode('user@gracesolartech.com', otp, salt);
  assert.equal(safeEqualHex(hash1, hash2), true);
  assert.equal(safeEqualHex(hash1, hashOtpCode('user@gracesolartech.com', '000000', salt)), false);

  const token = signToken({ email: 'user@gracesolartech.com', exp: 9999999999999 });
  const verified = verifyToken<{ email: string; exp: number }>(token);
  assert.equal(verified?.email, 'user@gracesolartech.com');
  assert.equal(verifyToken(`${token}tamper`), null);
  const edgeVerified = await verifySignedTokenEdge<{ email: string; exp: number }>(token);
  assert.equal(edgeVerified?.email, 'user@gracesolartech.com');
  assert.equal(await verifySignedTokenEdge(`${token}tamper`), null);

  // 3. Verify RBAC permission matrix
  assert.equal(hasPermission(DEFAULT_ROLE_PERMISSIONS, 'Super Admin', 'employees', 'configure'), true);
  assert.equal(hasPermission(DEFAULT_ROLE_PERMISSIONS, 'Branch Operator', 'employees', 'view'), false);
  assert.equal(hasPermission(DEFAULT_ROLE_PERMISSIONS, 'Super Admin', 'inventory', 'view'), true);
  assert.equal(hasPermission(DEFAULT_ROLE_PERMISSIONS, 'Branch Operator', 'inventory', 'view'), false);
  assert.equal(hasPermission(DEFAULT_ROLE_PERMISSIONS, 'Branch Manager', 'inventory', 'view'), false);
  assert.equal(hasPermission(DEFAULT_ROLE_PERMISSIONS, 'Sales Executive', 'inventory', 'view'), false);
  assert.equal(hasPermission(DEFAULT_ROLE_PERMISSIONS, 'Project Manager', 'inventory', 'view'), false);
  assert.equal(hasPermission(DEFAULT_ROLE_PERMISSIONS, 'Finance Executive', 'inventory', 'view'), false);
  assert.equal(hasPermission(DEFAULT_ROLE_PERMISSIONS, 'Branch Operator', 'leads', 'create'), true);
  assert.equal(hasPermission(DEFAULT_ROLE_PERMISSIONS, 'Branch Operator', 'leads', 'delete'), true);
  assert.equal(hasPermission(DEFAULT_ROLE_PERMISSIONS, 'Branch Operator', 'projects', 'edit'), true);
  assert.equal(hasPermission(DEFAULT_ROLE_PERMISSIONS, 'Branch Operator', 'payments', 'edit'), true);
  assert.equal(hasPermission(DEFAULT_ROLE_PERMISSIONS, 'Sales Executive', 'payments', 'edit'), false);
  assert.equal(hasPermission(DEFAULT_ROLE_PERMISSIONS, 'Finance Executive', 'payments', 'edit'), true);
  assert.equal(hasPermission(DEFAULT_ROLE_PERMISSIONS, 'Marketing Executive', 'projects', 'view'), false);

  // 4. Verify CSV parser handles quoted values and rows cleanly
  const csv = parseCsvText('Lead ID,Customer Name,Notes\nGST-1,"Rao, Narasimha","5kW, Eluru"');
  assert.deepEqual(csv.headers, ['Lead ID', 'Customer Name', 'Notes']);
  assert.equal(csv.rows.length, 1);
  assert.equal(csv.rows[0][1], 'Rao, Narasimha');
  assert.equal(csv.rows[0][2], '5kW, Eluru');

  // 5. Verify embedded real leads dataset strictly matches the 19 production leads
  assert.equal(SEED_LEADS.length, 19);
  assert.equal(SEED_LEADS.filter((l) => l.branch === 'Eluru').length, 17);
  assert.equal(SEED_LEADS.filter((l) => l.branch === 'Chintalapudi').length, 1);
  assert.equal(SEED_LEADS.filter((l) => l.branch === 'Jangareddygudem').length, 1);
  assert.equal(SEED_LEADS.filter((l) => l.branch === 'B2B').length, 0);
  assert.equal(SEED_LEADS.filter((l) => l.salesStage === 'Won').length, 12);

  // 5b. Verify master data inventory catalog & clean production seed (4 operators only, zero fake test stock/marketing/backups)
  assert.equal(SEED_EMPLOYEES.length, 4);
  assert.equal(SEED_INVENTORY_ITEMS.length, 47);
  assert.equal(SEED_STOCK_BALANCES.length, 0);
  assert.equal(SEED_STOCK_MOVEMENTS.length, 0);
  assert.equal(SEED_STOCK_COUNTS.length, 0);
  assert.equal(SEED_MARKETING_SPEND.length, 0);
  assert.equal(SEED_BACKUPS.length, 0);
  assert.equal(SEED_NOTIFICATIONS.length, 0);

  // 6. Verify exact Solar Performance & Blended GST Calculations (matching reference 6x585W = 3.51 kW)
  const solar351 = calculateSolarPerformance(6 * 585, 'Residential', 10);
  assert.equal(solar351.capacityKw, 3.51);
  assert.equal(solar351.annualUnitsMin, 4868);
  assert.equal(solar351.annualUnitsMax, 5381);
  assert.equal(solar351.annualSavingsMinInr, 48684);
  assert.equal(solar351.annualSavingsMaxInr, 53808);
  assert.equal(solar351.co2ReductionTonsPerYr, 4.49);
  assert.equal(solar351.equivalentTrees, 187);
  assert.equal(solar351.subsidyInr, 78000);

  // 70% Bank (@5% GST) + 30% Individual (@18% GST) on ₹1,92,137 base + Customer insurance (₹769)
  const gst7030 = calculateBlendedGst({
    baseCost: 192137,
    bankCoveragePct: 70,
    insuranceBorneBy: 'Customer',
  });
  assert.equal(gst7030.effectiveGstPct, 8.9);
  assert.equal(gst7030.totalGst, 17100);
  assert.equal(gst7030.insuranceRefAnnual, 769);
  assert.equal(gst7030.totalOnRoadCost, 210006);

  // 100% Individual upfront (0% bank) => flat 18% GST
  const gstSelf = calculateBlendedGst({
    baseCost: 100000,
    bankCoveragePct: 0,
    insuranceBorneBy: 'Company',
  });
  assert.equal(gstSelf.effectiveGstPct, 18);
  assert.equal(gstSelf.totalGst, 18000);
  assert.equal(gstSelf.totalOnRoadCost, 118000);

  // 7. Quotation Engine: Indian rupee words, OCT INVOICES 70/30 HSN split, and ROI calculation
  assert.equal(
    numberToIndianRupeeWords(223000),
    'Rupees Two Lakh Twenty Three Thousand only'
  );
  const octDraft = buildInitialQuotationDraft({
    payment: {
      id: 'PAY-OCT-1',
      leadId: 'GST-OCT-1',
      customerName: 'KOLLI SRINIVASA RAO',
      branch: 'Eluru',
      projectValue: 223000,
      fundingType: 'Bank Loan',
      bankCoveragePct: 70,
      insuranceBorneBy: 'Company',
      bankName: 'SBI',
      bankBranch: 'Eluru',
      bankReleasePlan: '70% / 30% on Bank Loan Amount',
      trackingConfigured: true,
      documentNotes: '',
      receipts: [],
      lastUpdated: '2026-11-30',
    },
    sequenceIndex: 9,
  });
  const octComputed = computeQuotation(octDraft);
  assert.equal(octComputed.grandTotal, 223000);
  assert.equal(octComputed.statutorySplit.hsn8541Total, 156100);
  assert.equal(octComputed.statutorySplit.hsn9954Total, 66900);
  assert.equal(octComputed.subsidyInr, 78000);
  assert.equal(octComputed.netCostAfterSubsidy, 145000);
  assert.ok(octComputed.missingFields.includes('Detailed Site Address'));
  assert.ok(octComputed.missingFields.includes('Electricity Service No.'));

  // 8. Exact Tax Invoice Maker verification (matching OCT INVOICES Sheet1 #219 — Rs.2,23,000)
  const invDraft = buildInitialInvoiceDraft({
    payment: {
      id: 'PAY-OCT-219',
      leadId: 'GST-OCT-219',
      customerName: 'KOLLI SRINIVASA RAO',
      branch: 'Eluru',
      projectValue: 223000,
      fundingType: 'Bank Loan',
      bankCoveragePct: 70,
      insuranceBorneBy: 'Company',
      bankName: 'SBI',
      bankBranch: 'Eluru',
      bankReleasePlan: '70/30',
      trackingConfigured: true,
      documentNotes: '',
      receipts: [],
      lastUpdated: '2026-10-01',
    },
    sequenceIndex: 1,
  });
  const invComputed = computeInvoice(invDraft);
  assert.equal(invComputed.lines.length, 2);
  assert.equal(invComputed.lines[0].amount, 156100);
  assert.equal(invComputed.lines[0].taxableValue, 148666.67);
  assert.equal(invComputed.lines[0].cgstAmount, 3716.67);
  assert.equal(invComputed.lines[1].amount, 66900);
  assert.equal(invComputed.lines[1].taxableValue, 56694.92);
  assert.equal(invComputed.lines[1].cgstAmount, 5102.54);
  assert.equal(invComputed.totalAmountBeforeTax, 205361.59);
  assert.equal(invComputed.addCgst, 8819.21);
  assert.equal(invComputed.addSgst, 8819.21);
  assert.equal(invComputed.taxAmountGst, 17638.42);
  assert.equal(invComputed.totalAmountAfterTax, 223000);

  // 9. Annexures A1, A2, A3 shared model verification
  const annDraft = buildInitialAnnexureDraft({ payment: invDraft ? {
    id: 'PAY-ANN-1',
    leadId: 'GST-ANN-1',
    customerName: 'BODDULA RATNA',
    branch: 'Eluru',
    projectValue: 220000,
    fundingType: 'Bank Loan',
    bankName: 'SBI',
    bankBranch: 'Eluru',
    bankReleasePlan: '70/30',
    trackingConfigured: true,
    documentNotes: '',
    receipts: [],
    lastUpdated: '2026-10-26',
  } : samplePayment });
  assert.equal(annDraft.installedKw, '3.51');
  assert.equal(annDraft.contractedLoadKw, '2.0');
  assert.equal(annDraft.discomName, 'APEPDCL');
  assert.equal(annDraft.includeStampSignature, true);
  assert.equal(annDraft.moduleCount, '6');
  assert.equal(annDraft.moduleWattageWp, '585');
  const editedAnn = { ...annDraft, cellManufacturer: 'ADANI SOLAR', contractedLoadKw: '3.0' };
  assert.notEqual(editedAnn.cellManufacturer, editedAnn.moduleMake);
  assert.equal(editedAnn.contractedLoadKw, '3.0');
  assert.ok(getMissingAnnexureFields(annDraft, 'A1').includes('Consumer / SC No.'));
  assert.ok(getMissingAnnexureFields(annDraft, 'A3').includes('Panel Serial Numbers'));
  assert.equal(
    parsePanelSerials('WS08269075478893\nWS08269076417997 WS08269076417880').length,
    3
  );

  // 10. Multi-sheet Excel compilation (Week/Month/Year + Payments/Quotations/Invoices/A1/A2/A3 + Per-User subsheets)
  const periods = extractAvailablePeriods(['2026-10-26', '2026-11-14', '2026-11-29']);
  assert.equal(periods.months.length, 2);
  assert.equal(periods.years[0].key, '2026');
  assert.ok(matchesPeriodFilter('2026-11-14', 'monthly', '2026-11'));
  assert.ok(!matchesPeriodFilter('2026-10-26', 'monthly', '2026-11'));

  const pkgs = compileCustomerPackages({
    payments: [samplePayment],
    leads: [SEED_LEADS[0]],
    projects: [],
    paymentRules: DEFAULT_PAYMENT_RULES,
    draftOverrides: { quotations: {}, invoices: {}, annexures: {} },
  });
  assert.equal(pkgs.length, 1);
  assert.ok(pkgs[0].quotationComputed.grandTotal > 0);
  assert.ok(pkgs[0].invoiceComputed.totalAmountAfterTax > 0);
  assert.equal(pkgs[0].annexureDraft.discomName, 'APEPDCL');
  assert.equal(buildPaymentsLedgerSheets(pkgs).length, 1);
  assert.equal(buildLeadsExcelSheets([SEED_LEADS[0]]).length, 1);
  const usedNames = new Set<string>();
  const s1 = sanitizeSheetName('1. VERY LONG CUSTOMER NAME THAT EXCEEDS EXCEL LIMIT: [1]', usedNames);
  const s2 = sanitizeSheetName('1. VERY LONG CUSTOMER NAME THAT EXCEEDS EXCEL LIMIT: [1]', usedNames);
  assert.ok(s1.length <= 31 && s2.length <= 31 && s1 !== s2);

  // 11. Forward BOM Costing workflow (new lead starts at quoteOrderValue 0, calculates quote forward from BOM items)
  const freshProject = buildProjectFromLead({
    ...SEED_LEADS[0],
    id: 'GST-NEW-TEST',
    quoteOrderValue: 0,
  });
  assert.equal(freshProject.projectValue, 0);
  assert.equal(freshProject.bom?.lockTotalBudget, false);
  assert.equal(
    freshProject.bom?.items.reduce((s, it) => s + it.qty * it.unitPrice, 0),
    0
  );

  // 12. Bank Release ₹1,00,000 partial receipt on 90% Bank / 10% Self updates pending balances & Payments Ledger Excel
  const bankPartialPayment: Payment = {
    ...samplePayment,
    id: 'PAY-BANK-1L',
    projectValue: 2338987,
    bankCoveragePct: 90,
    receipts: [
      {
        id: 'rcpt-1l',
        category: 'First Bank Release',
        amountReceived: 100000,
        dateReceived: '2026-11-30',
        paymentReference: 'UTR-1L',
        paymentNotes: '1L tranche',
        recordedBy: 'Admin',
      },
    ],
  };
  const partialBreakdown = calculatePaymentBreakdown(bankPartialPayment, DEFAULT_PAYMENT_RULES);
  assert.equal(partialBreakdown.loanAmount, 2105088);
  assert.equal(partialBreakdown.customerContributionRequired, 233899);
  assert.equal(partialBreakdown.totalBankReleased, 100000);
  assert.equal(partialBreakdown.totalBankPending, 2005088);
  assert.equal(partialBreakdown.totalReceived, 100000);
  assert.equal(partialBreakdown.totalOutstanding, 2238987);
  const partialPkg = compileCustomerPackages({
    payments: [bankPartialPayment],
    leads: [SEED_LEADS[0]],
    projects: [],
    paymentRules: DEFAULT_PAYMENT_RULES,
    draftOverrides: { quotations: {}, invoices: {}, annexures: {} },
  });
  const ledgerSheet = buildPaymentsLedgerSheets(partialPkg)[0];
  assert.equal(ledgerSheet.rows[0][15], 100000); // Bank Released
  assert.equal(ledgerSheet.rows[0][16], 2005088); // Bank Pending
  assert.equal(ledgerSheet.rows[0][17], 100000); // Total Collected
  assert.equal(ledgerSheet.rows[0][18], 2238987); // Total Outstanding

  // 13. Email + Password-only Authentication for Admin (2 shared emails) & 4 Branch Operators
  const admin1 = authenticateWithPassword('gracehomeneeds@gmail.com', 'GraceAdmin@2026');
  const admin2 = authenticateWithPassword('GRACESOLARTECHMA@GMAIL.COM', 'GraceAdmin@2026');
  assert.equal(admin1?.role, 'Super Admin');
  assert.equal(admin1?.assignedBranch, 'All Branches');
  assert.equal(admin2?.role, 'Super Admin');
  assert.equal(admin2?.assignedBranch, 'All Branches');
  assert.equal(authenticateWithPassword('gracehomeneeds@gmail.com', 'wrong'), null);
  assert.equal(authenticateWithPassword('unknown@gmail.com', 'GraceAdmin@2026'), null);

  const opEluru = authenticateWithPassword('gracesolartechtl@gmail.com', 'GraceEluru@2026');
  const opCtp = authenticateWithPassword('gracesolartechctp@gmail.com', 'GraceCtp@2026');
  const opJrg = authenticateWithPassword('gracesolartechjrg@gmail.com', 'GraceJrg@2026');
  const opB2b = authenticateWithPassword('rishwinmarketing@gmail.com', 'GraceB2B@2026');
  assert.equal(opEluru?.assignedBranch, 'Eluru');
  assert.equal(opCtp?.assignedBranch, 'Chintalapudi');
  assert.equal(opJrg?.assignedBranch, 'Jangareddygudem');
  assert.equal(opB2b?.assignedBranch, 'B2B');
  assert.equal(opEluru?.role, 'Branch Operator');
  assert.equal(resolveAuthorizedAccount('unauthorized@gmail.com'), null);

  // 14. Cloud Workspace Reducer: Multi-branch isolation + Admin visibility + atomic revision increments
  const baseCloud = getInitialWorkspace();
  const eluruActor = {
    userId: 'op-eluru',
    name: 'Operator - Eluru',
    role: 'Branch Operator' as const,
    assignedBranch: 'Eluru' as const,
    isAdmin: false,
  };
  const adminActor = {
    userId: 'admin-gracehomeneeds',
    name: 'Admin (Grace Home Needs)',
    role: 'Super Admin' as const,
    assignedBranch: 'All Branches' as const,
    isAdmin: true,
  };
  const newLead = {
    ...SEED_LEADS[0],
    id: 'GST-CLOUD-TEST',
    customerName: 'Cloud Sync Customer',
    branch: 'Eluru' as const,
    quoteOrderValue: 0,
  };
  const r1 = applyWorkspaceAction(baseCloud, { type: 'addLead', lead: newLead }, eluruActor);
  assert.equal(r1.ok, true);
  assert.equal(r1.state.revision, 2);
  assert.ok(r1.state.leads.some((l) => l.id === 'GST-CLOUD-TEST'));

  // Operator cannot delete another branch's lead
  const ctpLead = baseCloud.leads.find((l) => l.branch === 'Chintalapudi')!;
  const blockedDelete = applyWorkspaceAction(
    r1.state,
    { type: 'deleteLead', leadId: ctpLead.id },
    eluruActor
  );
  assert.equal(blockedDelete.ok, false);

  // Admin can update / delete across all branches cleanly
  const r2 = applyWorkspaceAction(
    r1.state,
    { type: 'deleteLead', leadId: 'GST-CLOUD-TEST' },
    adminActor
  );
  assert.equal(r2.ok, true);
  assert.equal(r2.state.revision, 3);
  assert.equal(
    r2.state.leads.some((l) => l.id === 'GST-CLOUD-TEST'),
    false
  );

  // 15. Server-side read scoping & mergeLocalLeads isolation
  const eluruScoped = scopeWorkspaceForActor(baseCloud, eluruActor);
  assert.ok(eluruScoped.leads.length > 0);
  assert.ok(eluruScoped.leads.every((l) => l.branch === 'Eluru'));
  assert.ok(eluruScoped.projects.every((p) => p.branch === 'Eluru'));
  assert.ok(eluruScoped.payments.every((p) => p.branch === 'Eluru'));
  assert.equal(eluruScoped.stockBalances.length, 0);
  assert.equal(eluruScoped.backups.length, 0);

  const crossBranchMerge = applyWorkspaceAction(
    baseCloud,
    {
      type: 'mergeLocalLeads',
      leads: [{ ...SEED_LEADS[0], id: 'GST-CROSS-999', branch: 'Chintalapudi' }],
      projects: [],
      payments: [],
    },
    eluruActor
  );
  assert.equal(
    crossBranchMerge.state.leads.some((l) => l.id === 'GST-CROSS-999'),
    false
  );

  // 16. BOM update cascades computed capacity & quote value to Lead & Payment
  const eluruProj = baseCloud.projects.find((p) => p.branch === 'Eluru')!;
  const updatedProj = {
    ...eluruProj,
    bom: {
      ...eluruProj.bom!,
      bankCoveragePct: 90,
      items: [
        {
          id: 'test-panel-1',
          category: 'Panels' as const,
          itemName: 'Test Panel 585Wp',
          brand: 'Waaree',
          spec: '585Wp',
          qty: 10,
          wattagePerUnit: 585,
          unitPrice: 18000,
        },
      ],
    },
  };
  const rBom = applyWorkspaceAction(baseCloud, { type: 'updateProject', project: updatedProj }, eluruActor);
  assert.equal(rBom.ok, true);
  const syncedLead = rBom.state.leads.find((l) => l.id === eluruProj.leadId)!;
  const syncedPay = rBom.state.payments.find((p) => p.leadId === eluruProj.leadId)!;
  assert.equal(syncedLead.systemCapacityKw, 5.85);
  assert.equal(syncedLead.quoteOrderValue, syncedPay.projectValue);
  assert.ok(syncedPay.projectValue > 180000);

  // 17. Edge runtime Web Crypto auth + token parity with Node verifyToken
  const edgeUser = await authenticateWithPasswordEdge('gracehomeneeds@gmail.com', 'GraceAdmin@2026');
  assert.equal(edgeUser?.userId, 'admin-gracehomeneeds');
  assert.equal(await authenticateWithPasswordEdge('gracehomeneeds@gmail.com', 'bad-pass'), null);
  const edgeSigned = await signSignedTokenEdge({ userId: edgeUser!.userId, role: edgeUser!.role });
  const nodeRead = verifyToken<{ userId: string; role: string }>(edgeSigned);
  const edgeRead = await verifySignedTokenEdge<{ userId: string; role: string }>(edgeSigned);
  assert.equal(nodeRead?.userId, 'admin-gracehomeneeds');
  assert.equal(edgeRead?.userId, 'admin-gracehomeneeds');

  console.log('All Grace Solar Tech core business, auth-crypto, permission, CSV, dataset, solar, GST, quotation, invoice, annexure & Excel tests passed.');
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
