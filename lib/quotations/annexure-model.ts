import { COMPANY_INFO } from './quotation-model.ts';
import type { Lead, Payment, Project } from '../../types/index.ts';

export type AnnexureType = 'A1' | 'A2' | 'A3';

export interface AnnexureDraft {
  // Common Consumer & Registration Details (shared across A1, A2, A3)
  customerName: string;
  address: string;
  stateName: string;
  mobile: string;
  email: string;
  serviceNo: string; // Consumer No / SC No.
  pmSuryaAppRefNo: string; // NP-APEPD26-...
  discomRegNo: string; // DISCOM Solar Roof Top Registration No (S326...)
  discomName: string; // APEPDCL
  vendorName: string; // M/S GRACE HOME NEEDS
  applicationDate: string; // YYYY-MM-DD
  reportDate: string; // YYYY-MM-DD (used in A2 & PO date default)
  aadharNo: string;
  latitude: string;
  longitude: string;
  category: 'Residential' | 'Commercial';
  contractedLoadKw: string;
  installedKw: string;

  // A1 Specific (DISCOM Meter & DT Synchronization fields - optional/blank for DISCOM if needed)
  syncBearingAppNo: string;
  meterMake: string;
  meterNo: string;
  dtDate: string;

  // A2 Technical Specs (PV Module, Inverter, BOS, Commissioning Test Values)
  moduleWattageWp: string;
  moduleCount: string;
  moduleMake: string;
  cellTechnology: string;
  tiltAngle: string;
  azimuth: string;
  moduleEfficiencyPct: string;
  cellOrigin: string;
  moduleOrigin: string;
  rfidPosition: string;

  inverterType: string;
  inverterPowerKva: string;
  inverterCount: string;
  inverterMake: string;
  inverterCapacityRatedKva: string;
  inverterEfficiencyPct: string;
  chargeControllerType: string;
  gridPhase: '1 Phase' | '3 Phase';
  gridVoltage: string;
  inverterSerialNo: string;
  string1Voc: string;
  string2Voc: string;
  inverterAcVoltage: string;
  acdbVoltage: string;

  structureType: string;
  structureFinish: string;
  structureMaterial: string;
  windSpeedTolerance: string;
  dcCableMake: string;
  dcCableSize: string;
  acCableInvToAcdbMake: string;
  acCableInvToAcdbSize: string;
  acCableAcdbToPanelMake: string;
  acCableAcdbToPanelSize: string;
  conductorType: string;
  insulationType: string;

  acdbDesc: string;
  acdbQty: string;
  dcdbDesc: string;
  dcdbQty: string;
  earthingAcNos: string;
  earthingAcOhm: string;
  earthingDcNos: string;
  earthingDcOhm: string;
  laType: string;
  earthingLaNos: string;
  earthingLaOhm: string;

  monitoringWebPortal: string;
  monitoringUserId: string;
  monitoringPassword: string;
  pyranometerSpec: string;
  temperatureSpec: string;
  windSensorSpec: string;
  fireFightingSpec: string;
  dangerBoardSpec: string;

  // A3 DCR Undertaking Specific
  poNumber: string;
  poDate: string;
  cellManufacturer: string;
  panelSerialNumbersText: string; // Newline-separated list of panel serials

  // Stamp & Signature
  includeStampSignature: boolean;
}

export function formatAnnexureDateDDMMYYYY(isoOrText: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec((isoOrText || '').trim());
  if (m) return `${m[3]}-${m[2]}-${m[1]}`;
  return isoOrText || '';
}

export function buildInitialAnnexureDraft(params: {
  payment: Payment;
  lead?: Lead;
  project?: Project;
}): AnnexureDraft {
  const { payment, lead, project } = params;
  const bom = project?.bom;
  const items = bom?.items || [];
  const panelItem = items.find((i) => i.category === 'Panels');
  const invItem = items.find((i) => i.category === 'Inverter');

  const panelWatts =
    panelItem?.wattagePerUnit ||
    (lead?.panelBrand?.includes('580')
      ? 580
      : lead?.panelBrand?.includes('575')
      ? 575
      : 585);
  const rawKw = project?.systemCapacityKw || lead?.systemCapacityKw || 3;
  const panelCount =
    panelItem?.qty || Math.max(1, Math.ceil((rawKw * 1000) / panelWatts));
  const installedKw = Number(((panelCount * panelWatts) / 1000).toFixed(2));

  const rawBrand = (
    panelItem?.brand ||
    lead?.panelBrand ||
    'WAAREE'
  ).toUpperCase();
  const fullMake = rawBrand.includes('WAAREE')
    ? 'WAAREE ENERGIES LIMITED'
    : rawBrand;

  const isThreePhase = installedKw > 4;
  const invMake = (invItem?.brand || 'POLYCAB').toUpperCase();
  const invPower = isThreePhase ? '6.0' : '3.6';
  const todayIso = new Date().toISOString().slice(0, 10);

  return {
    customerName: lead?.customerName || payment.customerName,
    address:
      lead?.address ||
      `${payment.branch}, State : ${COMPANY_INFO.stateName}`,
    stateName: COMPANY_INFO.stateName,
    mobile: lead?.phoneNumber || project?.phoneNumber || '',
    email: lead?.email || '',
    serviceNo: lead?.serviceNumber || '',
    pmSuryaAppRefNo: '',
    discomRegNo: '',
    discomName: 'APEPDCL',
    vendorName: 'M/S GRACE HOME NEEDS',
    applicationDate: lead?.leadDate || todayIso,
    reportDate: todayIso,
    aadharNo: '',
    latitude: '',
    longitude: '',
    category: payment.branch === 'B2B' ? 'Commercial' : 'Residential',
    contractedLoadKw: isThreePhase ? '5.0' : '2.0',
    installedKw: String(installedKw),

    syncBearingAppNo: '',
    meterMake: '',
    meterNo: '',
    dtDate: '',

    moduleWattageWp: String(panelWatts),
    moduleCount: String(panelCount),
    moduleMake: fullMake,
    cellTechnology: 'BIFACIAL N-TYPE TOPCON',
    tiltAngle: '15°',
    azimuth: '180°',
    moduleEfficiencyPct: '22.45',
    cellOrigin: 'Indigenous',
    moduleOrigin: 'Indigenous',
    rfidPosition: 'Inside',

    inverterType: 'On-Grid String Inverter',
    inverterPowerKva: invPower,
    inverterCount: String(invItem?.qty || 1).padStart(2, '0'),
    inverterMake: invMake,
    inverterCapacityRatedKva: isThreePhase ? '6.0' : '3.3',
    inverterEfficiencyPct: '',
    chargeControllerType: 'MPPT',
    gridPhase: isThreePhase ? '3 Phase' : '1 Phase',
    gridVoltage: isThreePhase ? '415 V' : '230 V',
    inverterSerialNo: '',
    string1Voc: isThreePhase ? '410' : '230',
    string2Voc: isThreePhase ? '410' : '230',
    inverterAcVoltage: isThreePhase ? '415' : '230',
    acdbVoltage: isThreePhase ? '415' : '240',

    structureType: 'High Rise Roof top',
    structureFinish: 'Hot DIP Galvanized',
    structureMaterial: 'Hot DIP Galvanized Mild Steel',
    windSpeedTolerance: '180kmph',
    dcCableMake: 'Havells',
    dcCableSize: '4 Sq mm',
    acCableInvToAcdbMake: 'Havells',
    acCableInvToAcdbSize: '4 Sq mm',
    acCableAcdbToPanelMake: 'Havells',
    acCableAcdbToPanelSize: '4 Sq mm',
    conductorType: '',
    insulationType: 'PVC/XLPE',

    acdbDesc: 'SPD, MCB, Contactor',
    acdbQty: '1',
    dcdbDesc: 'SPD, MCB, Fuse',
    dcdbQty: '1',
    earthingAcNos: '1',
    earthingAcOhm: '4.8',
    earthingDcNos: '1',
    earthingDcOhm: '5.0',
    laType: '',
    earthingLaNos: '1',
    earthingLaOhm: '4.8',

    monitoringWebPortal: '',
    monitoringUserId: '',
    monitoringPassword: '',
    pyranometerSpec: '-',
    temperatureSpec: 'Ambient & Module',
    windSensorSpec: '-',
    fireFightingSpec: '-',
    dangerBoardSpec: '-',

    poNumber: '',
    poDate: todayIso,
    cellManufacturer: fullMake,
    panelSerialNumbersText: '',

    includeStampSignature: true,
  };
}

export function parsePanelSerials(text: string): string[] {
  return text
    .split(/[\n,\s]+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

export function getMissingAnnexureFields(
  draft: AnnexureDraft,
  type: AnnexureType
): string[] {
  const missing: string[] = [];
  if (!draft.serviceNo.trim()) missing.push('Consumer / SC No.');
  if (type === 'A1' && !draft.discomRegNo.trim()) {
    missing.push('DISCOM Registration / Application No.');
  }
  if (type === 'A2') {
    if (!draft.pmSuryaAppRefNo.trim()) missing.push('PM Surya Ghar Ref No.');
    if (!draft.discomRegNo.trim()) missing.push('DISCOM Registration No.');
    if (!draft.aadharNo.trim()) missing.push('Aadhar Card Number');
    if (!draft.inverterSerialNo.trim()) missing.push('Inverter Serial No.');
  }
  if (type === 'A3') {
    if (!draft.poNumber.trim()) missing.push('Purchase Order Number');
    if (parsePanelSerials(draft.panelSerialNumbersText).length === 0) {
      missing.push('Panel Serial Numbers');
    }
  }
  return missing;
}
