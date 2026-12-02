import type { BankReleaseStatus, Payment, PaymentRulesConfig } from '@/types';
import {
  calculateBlendedGst,
  reverseCalculateBaseFromTotal,
} from './solar-calculator.ts';

export const DEFAULT_PAYMENT_RULES: PaymentRulesConfig = {
  customerContributionRatio: 0.1, // 10% individual-borne (18% GST)
  bankLoanRatio: 0.9, // 90% bank-covered (5% GST)
  firstBankReleaseRatioOfLoan: 0.7, // 70% of the LOAN amount (never total project value)
  finalBankReleaseRatioOfLoan: 0.3, // 30% of the LOAN amount (never total project value)
};

export interface PaymentBreakdown {
  projectValue: number;
  baseCost: number;
  bankCoveragePct: number;
  individualPct: number;
  gstBankAmount: number;
  gstIndividualAmount: number;
  gstTotalAmount: number;
  effectiveGstPct: number;
  insuranceAmount: number;
  customerContributionRequired: number;
  loanAmount: number;
  firstReleaseExpected: number;
  finalReleaseExpected: number;
  customerPaid: number;
  customerPending: number;
  firstReleaseReceived: number;
  firstReleasePending: number;
  finalReleaseReceived: number;
  finalReleasePending: number;
  otherReceived: number;
  totalBankReleased: number;
  totalBankPending: number;
  totalReceived: number;
  totalOutstanding: number;
  bankReleaseStatus: BankReleaseStatus;
  nextAction: string;
}

/**
 * Computes consistent payment metrics using configurable rules + blended GST:
 * - Bank-covered portion uses 5% GST; individual-borne portion uses 18% GST.
 * - For bank-financed projects, the 70% / 30% tranche split is ALWAYS
 *   applied to the bank loan amount, NEVER to the total project cost.
 */
export function calculatePaymentBreakdown(
  payment: Payment,
  rules: PaymentRulesConfig = DEFAULT_PAYMENT_RULES
): PaymentBreakdown {
  const projectValue = Math.max(0, payment.projectValue);
  const isLoan = payment.fundingType === 'Bank Loan';

  const bankCoveragePct =
    typeof payment.bankCoveragePct === 'number'
      ? Math.min(100, Math.max(0, payment.bankCoveragePct))
      : isLoan
      ? Math.round(rules.bankLoanRatio * 100)
      : 0;
  const effectiveIsLoan = isLoan && bankCoveragePct > 0;
  const individualPct = 100 - bankCoveragePct;

  const insuranceBorneBy = payment.insuranceBorneBy || 'Company';
  const baseCost =
    typeof payment.baseCost === 'number' && payment.baseCost > 0
      ? payment.baseCost
      : reverseCalculateBaseFromTotal({
          totalOnRoadCost: projectValue,
          bankCoveragePct,
          insuranceBorneBy,
        });

  const gstCalc = calculateBlendedGst({
    baseCost,
    bankCoveragePct,
    insuranceBorneBy,
  });

  const gstBankAmount = payment.gstBankAmount ?? gstCalc.bankGstAt5Pct;
  const gstIndividualAmount = payment.gstIndividualAmount ?? gstCalc.individualGstAt18Pct;
  const gstTotalAmount = payment.gstTotalAmount ?? gstCalc.totalGst;
  const insuranceAmount = payment.insuranceAmount ?? gstCalc.insuranceRefAnnual;

  const loanAmount = effectiveIsLoan
    ? Math.round(projectValue * (bankCoveragePct / 100))
    : 0;

  const customerContributionRequired = Math.max(0, projectValue - loanAmount);

  const firstReleaseExpected = effectiveIsLoan
    ? Math.round(loanAmount * rules.firstBankReleaseRatioOfLoan)
    : 0;

  // Ensure exact reconciliation to loanAmount without rounding drift
  const finalReleaseExpected = effectiveIsLoan
    ? Math.max(0, loanAmount - firstReleaseExpected)
    : 0;

  let customerPaid = 0;
  let firstReleaseReceived = 0;
  let finalReleaseReceived = 0;
  let otherReceived = 0;

  for (const r of payment.receipts) {
    if (r.category === 'Customer Contribution') {
      customerPaid += r.amountReceived;
    } else if (r.category === 'First Bank Release') {
      firstReleaseReceived += r.amountReceived;
    } else if (r.category === 'Final Bank Release') {
      finalReleaseReceived += r.amountReceived;
    } else {
      otherReceived += r.amountReceived;
    }
  }

  const customerPending = Math.max(0, customerContributionRequired - customerPaid);
  const firstReleasePending = effectiveIsLoan
    ? Math.max(0, firstReleaseExpected - firstReleaseReceived)
    : 0;
  const finalReleasePending = effectiveIsLoan
    ? Math.max(0, finalReleaseExpected - finalReleaseReceived)
    : 0;

  const totalBankReleased = firstReleaseReceived + finalReleaseReceived;
  const totalBankPending = effectiveIsLoan
    ? Math.max(0, loanAmount - totalBankReleased)
    : 0;

  const totalReceived = customerPaid + totalBankReleased + otherReceived;
  const totalOutstanding = Math.max(0, projectValue - totalReceived);

  let bankReleaseStatus: BankReleaseStatus = 'Not Started';
  let nextAction = 'Monitor payment milestones';

  if (!payment.trackingConfigured) {
    bankReleaseStatus = 'Tracking Not Set';
    nextAction = 'Configure bank & payment tracking plan';
  } else if (!effectiveIsLoan) {
    if (customerPending > 0) {
      bankReleaseStatus = 'First Release Pending';
      nextAction = 'Collect remaining customer self-funded balance (18% GST)';
    } else {
      bankReleaseStatus = 'Fully Disbursed';
      nextAction = 'All payments settled';
    }
  } else if (!payment.invoiceSubmittedOn || !payment.sitePhotosSubmittedOn) {
    bankReleaseStatus = 'Documents Pending';
    const missing: string[] = [];
    if (!payment.invoiceSubmittedOn) missing.push('Invoice');
    if (!payment.sitePhotosSubmittedOn) missing.push('Site Photos');
    nextAction = `Submit ${missing.join(' & ')} to bank`;
  } else if (firstReleasePending > 0) {
    bankReleaseStatus = 'First Release Pending';
    nextAction =
      customerPending > 0
        ? `Collect customer ${individualPct}% contribution & follow up 70% first tranche`
        : 'Follow up with bank for 70% first loan release';
  } else if (finalReleasePending > 0) {
    bankReleaseStatus =
      finalReleaseReceived > 0 ? 'Final Release Pending' : 'First Release Received';
    nextAction = 'Complete installation verification for 30% final loan release';
  } else if (customerPending > 0) {
    bankReleaseStatus = 'Final Release Pending';
    nextAction = `Collect remaining customer ${individualPct}% contribution`;
  } else {
    bankReleaseStatus = 'Fully Disbursed';
    nextAction = 'All customer & bank disbursements complete';
  }

  return {
    projectValue,
    baseCost,
    bankCoveragePct,
    individualPct,
    gstBankAmount,
    gstIndividualAmount,
    gstTotalAmount,
    effectiveGstPct: gstCalc.effectiveGstPct,
    insuranceAmount,
    customerContributionRequired,
    loanAmount,
    firstReleaseExpected,
    finalReleaseExpected,
    customerPaid,
    customerPending,
    firstReleaseReceived,
    firstReleasePending,
    finalReleaseReceived,
    finalReleasePending,
    otherReceived,
    totalBankReleased,
    totalBankPending,
    totalReceived,
    totalOutstanding,
    bankReleaseStatus,
    nextAction,
  };
}
