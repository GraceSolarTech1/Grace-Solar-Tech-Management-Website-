export type CustomerType = 'Residential' | 'Commercial';
export type InsuranceBearer = 'Company' | 'Customer';

export interface SolarPerformanceMetrics {
  capacityKw: number;
  totalWatts: number;
  annualUnitsMin: number;
  annualUnitsMax: number;
  annualUnitsMid: number;
  annualSavingsMinInr: number;
  annualSavingsMaxInr: number;
  co2ReductionTonsPerYr: number;
  equivalentTrees: number;
  subsidyInr: number;
}

export interface BlendedGstBreakdown {
  baseCost: number;
  bankCoveragePct: number; // 0 to 100
  individualPct: number; // 100 - bankCoveragePct
  bankBaseAmount: number;
  individualBaseAmount: number;
  bankGstAt5Pct: number;
  individualGstAt18Pct: number;
  totalGst: number;
  effectiveGstPct: number;
  insuranceRefAnnual: number;
  insuranceAddedToCustomer: number;
  totalOnRoadCost: number;
}

// Standard engineering constants for Coastal Andhra Pradesh (Eluru / West Godavari):
// Specific yield: 3.8 - 4.2 kWh/kWp/day over 365 days
const MIN_KWH_PER_KW_DAY = 3.8;
const MAX_KWH_PER_KW_DAY = 4.2;
const DAYS_PER_YEAR = 365;
const DEFAULT_TARIFF_INR_PER_UNIT = 10;
// CEA India grid emission factor (~0.876 kg CO2/kWh) & ~24 kg CO2/year absorbed per mature tree
const GRID_EMISSION_KG_PER_KWH = 0.876;
const KG_CO2_PER_TREE_YEAR = 24;
const INSURANCE_RATE_OF_BASE = 0.004; // 0.4% annual reference insurance

export function calculateSubsidyInr(
  capacityKw: number,
  customerType: CustomerType = 'Residential'
): number {
  if (customerType !== 'Residential' || capacityKw <= 0) return 0;
  // PM Surya Ghar Muft Bijli Yojana slabs: ₹30,000/kW up to 2 kW + ₹18,000 for 2-3 kW (max ₹78,000)
  if (capacityKw <= 2) {
    return Math.round(capacityKw * 30000);
  }
  if (capacityKw < 3) {
    return Math.round(60000 + (capacityKw - 2) * 18000);
  }
  return 78000;
}

export function calculateSolarPerformance(
  totalWatts: number,
  customerType: CustomerType = 'Residential',
  tariffInrPerUnit: number = DEFAULT_TARIFF_INR_PER_UNIT
): SolarPerformanceMetrics {
  const safeWatts = Math.max(0, totalWatts);
  const capacityKw = Number((safeWatts / 1000).toFixed(2));

  const rawMinUnits = capacityKw * MIN_KWH_PER_KW_DAY * DAYS_PER_YEAR;
  const rawMaxUnits = capacityKw * MAX_KWH_PER_KW_DAY * DAYS_PER_YEAR;
  const annualUnitsMin = Math.round(rawMinUnits);
  const annualUnitsMax = Math.round(rawMaxUnits);
  const annualUnitsMid = (rawMinUnits + rawMaxUnits) / 2;

  const annualSavingsMinInr = Math.round(rawMinUnits * tariffInrPerUnit);
  const annualSavingsMaxInr = Math.round(rawMaxUnits * tariffInrPerUnit);

  const co2Kg = annualUnitsMid * GRID_EMISSION_KG_PER_KWH;
  const co2ReductionTonsPerYr = Number((co2Kg / 1000).toFixed(2));
  const equivalentTrees = Math.round(co2Kg / KG_CO2_PER_TREE_YEAR);

  const subsidyInr = calculateSubsidyInr(capacityKw, customerType);

  return {
    capacityKw,
    totalWatts: safeWatts,
    annualUnitsMin,
    annualUnitsMax,
    annualUnitsMid: Math.round(annualUnitsMid),
    annualSavingsMinInr,
    annualSavingsMaxInr,
    co2ReductionTonsPerYr,
    equivalentTrees,
    subsidyInr,
  };
}

/**
 * Computes blended GST:
 * - Bank-covered portion is taxed at 5% GST
 * - Individual-borne portion is taxed at 18% GST
 * - If 100% paid upfront by individual (bankCoveragePct = 0), total GST is 18%.
 */
export function calculateBlendedGst(params: {
  baseCost: number;
  bankCoveragePct: number;
  insuranceBorneBy: InsuranceBearer;
}): BlendedGstBreakdown {
  const baseCost = Math.max(0, Math.round(params.baseCost));
  const bankCoveragePct = Math.min(100, Math.max(0, params.bankCoveragePct));
  const individualPct = 100 - bankCoveragePct;

  const bankBaseAmount = baseCost * (bankCoveragePct / 100);
  const individualBaseAmount = baseCost * (individualPct / 100);

  const bankGstAt5Pct = Math.round(bankBaseAmount * 0.05);
  const individualGstAt18Pct = Math.round(individualBaseAmount * 0.18);
  const totalGst = bankGstAt5Pct + individualGstAt18Pct;

  const effectiveGstPct = Number(
    (bankCoveragePct * 0.05 + individualPct * 0.18).toFixed(2)
  );

  const insuranceRefAnnual = Math.round(baseCost * INSURANCE_RATE_OF_BASE);
  const insuranceAddedToCustomer =
    params.insuranceBorneBy === 'Customer' ? insuranceRefAnnual : 0;

  const totalOnRoadCost = baseCost + totalGst + insuranceAddedToCustomer;

  return {
    baseCost,
    bankCoveragePct,
    individualPct,
    bankBaseAmount: Math.round(bankBaseAmount),
    individualBaseAmount: Math.round(individualBaseAmount),
    bankGstAt5Pct,
    individualGstAt18Pct,
    totalGst,
    effectiveGstPct,
    insuranceRefAnnual,
    insuranceAddedToCustomer,
    totalOnRoadCost,
  };
}

export function reverseCalculateBaseFromTotal(params: {
  totalOnRoadCost: number;
  bankCoveragePct: number;
  insuranceBorneBy: InsuranceBearer;
}): number {
  const total = Math.max(0, params.totalOnRoadCost);
  const bankPct = Math.min(100, Math.max(0, params.bankCoveragePct));
  const indPct = 100 - bankPct;
  const effectiveGstRate = (bankPct / 100) * 0.05 + (indPct / 100) * 0.18;
  const insuranceRate =
    params.insuranceBorneBy === 'Customer' ? INSURANCE_RATE_OF_BASE : 0;
  return Math.round(total / (1 + effectiveGstRate + insuranceRate));
}
