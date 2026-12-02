'use client';

import {
  AlignmentType,
  BorderStyle,
  Document,
  HeadingLevel,
  ImageRun,
  Packer,
  PageBreak,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableRow,
  TextRun,
  UnderlineType,
  VerticalAlign,
  WidthType,
  type ISectionOptions,
} from 'docx';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { archiveBlobToCloud } from '../cloud/client-files';
import {
  formatAnnexureDateDDMMYYYY,
  parsePanelSerials,
  type AnnexureDraft,
  type AnnexureType,
} from './annexure-model';
import { COMPANY_INFO } from './quotation-model';

function sanitizeFileSegment(value: string): string {
  return value
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
}

export function getAnnexureFilename(
  type: AnnexureType,
  draft: AnnexureDraft,
  ext: 'pdf' | 'docx'
): string {
  const cust = sanitizeFileSegment(draft.customerName || 'Customer');
  const map: Record<AnnexureType, string> = {
    A1: 'A1-Synchronisation-Certificate',
    A2: 'A2-Project-Completion-Report',
    A3: 'A3-DCR-Undertaking',
  };
  return `${map[type]}-${cust}.${ext}`;
}

function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  if (typeof window !== 'undefined') {
    void archiveBlobToCloud({ blob, filename, folder: 'annexures' });
  }
}

interface ImageAsset {
  bytes: Uint8Array;
  dataUrl: string;
}

async function fetchImageAsset(path: string): Promise<ImageAsset | null> {
  try {
    const res = await fetch(path);
    if (!res.ok) return null;
    const buffer = await res.arrayBuffer();
    const bytes = new Uint8Array(buffer);
    let binary = '';
    for (let i = 0; i < bytes.length; i++) {
      binary += String.fromCharCode(bytes[i]);
    }
    const dataUrl = `data:image/png;base64,${btoa(binary)}`;
    return { bytes, dataUrl };
  } catch {
    return null;
  }
}

const DARK: [number, number, number] = [17, 24, 39];
const NAVY: [number, number, number] = [3, 66, 134];
const BORDER: [number, number, number] = [30, 41, 59];
const LIGHT_BG: [number, number, number] = [241, 245, 249];

function getLastFinalY(doc: jsPDF, fallback: number): number {
  return (
    (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable
      ?.finalY ?? fallback
  );
}

function getTotalEarthPits(draft: AnnexureDraft): number {
  return (
    (Number(draft.earthingAcNos) || 0) +
    (Number(draft.earthingDcNos) || 0) +
    (Number(draft.earthingLaNos) || 0)
  );
}

function drawQuotationLetterheadPdf(
  doc: jsPDF,
  logoAsset: ImageAsset | null,
  pageWidth: number,
  marginX: number,
  startY = 8
): number {
  let y = startY;
  if (logoAsset?.dataUrl) {
    doc.addImage(logoAsset.dataUrl, 'PNG', pageWidth / 2 - 9.5, y, 19, 16);
    y += 17.5;
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.setTextColor(...NAVY);
  doc.text(COMPANY_INFO.name, pageWidth / 2, y, { align: 'center' });
  y += 4.3;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(55, 65, 81);
  doc.text(COMPANY_INFO.tagline, pageWidth / 2, y, { align: 'center' });
  y += 3.8;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.4);
  doc.setTextColor(100, 116, 139);
  doc.text(COMPANY_INFO.address, pageWidth / 2, y, { align: 'center' });
  y += 3.5;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.4);
  doc.setTextColor(55, 65, 81);
  doc.text(
    `${COMPANY_INFO.legalEntity}  •  GSTIN: ${COMPANY_INFO.gstin}  •  PAN: ${COMPANY_INFO.pan}  •  State: ${COMPANY_INFO.stateName} (Code ${COMPANY_INFO.stateCode})`,
    pageWidth / 2,
    y,
    { align: 'center' }
  );
  y += 3.5;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.4);
  doc.setTextColor(...NAVY);
  doc.text(`Branches: ${COMPANY_INFO.branchesLine}`, pageWidth / 2, y, {
    align: 'center',
  });
  y += 2.8;

  doc.setDrawColor(30, 41, 59);
  doc.setLineWidth(0.55);
  doc.line(marginX, y, pageWidth - marginX, y);
  doc.setLineWidth(0.2);
  doc.line(marginX, y + 0.9, pageWidth - marginX, y + 0.9);
  doc.setTextColor(...DARK);
  return y + 5.2;
}

export async function appendAnnexureToPdf(
  doc: jsPDF,
  type: AnnexureType,
  draft: AnnexureDraft,
  options?: { addNewPage?: boolean; bookmarkTitle?: string }
): Promise<void> {
  if (options?.addNewPage) {
    doc.addPage('a4', 'portrait');
  }
  const startPage = doc.getNumberOfPages();
  if (options?.bookmarkTitle) {
    (
      doc as unknown as {
        outline?: { add: (p: unknown, title: string, opts: { pageNumber: number }) => void };
      }
    ).outline?.add(null, options.bookmarkTitle, { pageNumber: startPage });
  }
  const pageWidth = doc.internal.pageSize.getWidth();
  const marginX = 16;
  const contentWidth = pageWidth - marginX * 2;

  const [apHeader, letterheadLogo, stampAsset] = await Promise.all([
    type === 'A1' ? fetchImageAsset('/apepdcl-header.png') : Promise.resolve(null),
    type !== 'A1' ? fetchImageAsset('/letterhead-logo.png') : Promise.resolve(null),
    draft.includeStampSignature && type !== 'A1'
      ? fetchImageAsset('/grace-stamp.png')
      : Promise.resolve(null),
  ]);

  if (type === 'A1') {
    let y = 12;
    if (apHeader) {
      const imgW = contentWidth;
      const imgH = imgW * (200 / 1408);
      doc.addImage(apHeader.dataUrl, 'PNG', marginX, y, imgW, imgH);
      y += imgH + 10;
    } else {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(12);
      doc.setTextColor(...NAVY);
      doc.text(
        'Eastern Power Distribution Company of Andhra Pradesh Limited',
        pageWidth / 2,
        y + 4,
        { align: 'center' }
      );
      y += 9;
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(71, 85, 105);
      doc.text(
        '(A Govt. of A.P. Enterprise & An ISO 9001:2015 & ISO 27001:2013 Certified Company)   CIN: U40109AP2000SGC034117',
        pageWidth / 2,
        y,
        { align: 'center' }
      );
      y += 3;
      doc.setDrawColor(...NAVY);
      doc.setLineWidth(0.7);
      doc.line(marginX, y, pageWidth - marginX, y);
      y += 12;
    }

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(15);
    doc.setTextColor(...DARK);
    doc.text('SYNCHRONISATION CERTIFICATE', pageWidth / 2, y, {
      align: 'center',
    });
    const titleW = doc.getTextWidth('SYNCHRONISATION CERTIFICATE');
    doc.setLineWidth(0.5);
    doc.setDrawColor(...DARK);
    doc.line(
      pageWidth / 2 - titleW / 2,
      y + 1.2,
      pageWidth / 2 + titleW / 2,
      y + 1.2
    );
    y += 8;

    doc.setFontSize(10.5);
    doc.text(
      'Synchronization with the DISCOM Grid, Installation of Meter(S) and COD',
      pageWidth / 2,
      y,
      { align: 'center' }
    );
    y += 5;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.text('(To be filled by the DISCOM)', pageWidth / 2, y, {
      align: 'center',
    });
    y += 12;

    doc.setFontSize(10.5);
    doc.setFont('helvetica', 'normal');
    doc.text('To,', marginX, y);
    y += 7;

    doc.text("Applicant's Name: ", marginX, y);
    doc.setFont('helvetica', 'bold');
    doc.text(draft.customerName || '_______________________', marginX + 33, y);
    y += 7;

    doc.setFont('helvetica', 'normal');
    doc.text('Consumer No: ', marginX, y);
    doc.setFont('helvetica', 'bold');
    doc.text(draft.serviceNo || '_______________________', marginX + 27, y);
    y += 7;

    doc.setFont('helvetica', 'normal');
    doc.text('Ref: Your application No: ', marginX, y);
    doc.setFont('helvetica', 'bold');
    doc.text(draft.discomRegNo || '__________________', marginX + 43, y);
    doc.setFont('helvetica', 'bold');
    doc.text(
      `Dated: ${formatAnnexureDateDDMMYYYY(draft.applicationDate) || '____________'}`,
      pageWidth - marginX,
      y,
      { align: 'right' }
    );
    y += 14;

    doc.setFont('helvetica', 'bold');
    doc.text('Sir/Madam,', marginX + 6, y);
    y += 7;
    doc.text('Sub:', marginX + 16, y);
    y += 7;

    doc.setFont('helvetica', 'normal');
    doc.text('1.  Synchronization with the DISCOM Grid;', marginX + 20, y);
    y += 6;
    doc.text('2.  Installation of Meter (s);', marginX + 20, y);
    y += 6;
    doc.text('3.  Commercial Operation Date.', marginX + 20, y);
    y += 14;

    const appNoStr = draft.syncBearingAppNo.trim() || '__________________';
    const mMakeStr =
      draft.meterMake.trim() || '........................................................';
    const mNoStr = draft.meterNo.trim() || '______________________';
    const dtStr = formatAnnexureDateDDMMYYYY(draft.dtDate) || '__________________';

    const bodyPara =
      `Synchronization test of Solar Rooftop PV system of ${draft.installedKw}KW, installed on the Roof of your Installation by ` +
      `${draft.vendorName} Bearing Application No: ${appNoStr} has been conducted and your ` +
      `RTSPV System found satisfactory and successfully synchronized with the DISCOM's grid. Meter with ` +
      `${mMakeStr} No ${mNoStr} has been installed and sealed on DT ${dtStr}.`;

    const wrapped = doc.splitTextToSize(bodyPara, contentWidth);
    doc.setFontSize(10.5);
    doc.text(wrapped, marginX, y, { lineHeightFactor: 1.55 });
    y += wrapped.length * 6.5 + 16;

    doc.text('Yours faithfully,', marginX, y);
    y += 22;
    doc.text('(Signature of Officer)', marginX, y);
    y += 8;
    doc.text('Name and Designation:', marginX, y);
    y += 8;
    doc.text('Date:', marginX, y);
    y += 8;
    doc.text('Stamp:', marginX, y);
  } else if (type === 'A2') {
    // ==================== PAGE 1: PROJECT COMPLETION REPORT ====================
    let y = drawQuotationLetterheadPdf(doc, letterheadLogo, pageWidth, marginX, 8);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12.5);
    doc.setTextColor(...DARK);
    const reportTitle = 'Project Completion Report for Grid-Connected Rooftop';
    doc.text(reportTitle, pageWidth / 2, y, { align: 'center' });
    const tW = doc.getTextWidth(reportTitle);
    doc.setLineWidth(0.45);
    doc.line(pageWidth / 2 - tW / 2, y + 1.1, pageWidth / 2 + tW / 2, y + 1.1);
    y += 4.5;

    autoTable(doc, {
      startY: y,
      margin: { left: marginX, right: marginX },
      theme: 'grid',
      styles: {
        fontSize: 7.5,
        cellPadding: 1.35,
        textColor: DARK,
        lineColor: BORDER,
        lineWidth: 0.25,
      },
      columnStyles: {
        0: { cellWidth: contentWidth * 0.4 },
        1: { cellWidth: contentWidth * 0.18, fontStyle: 'bold', halign: 'center' },
        2: { cellWidth: contentWidth * 0.2 },
        3: { cellWidth: contentWidth * 0.22, fontStyle: 'bold', halign: 'center' },
      },
      body: [
        [
          'PM Surya Ghar Application Reference Number',
          {
            content: draft.pmSuryaAppRefNo || '—',
            colSpan: 3,
            styles: { fontStyle: 'bold', halign: 'left' },
          },
        ],
        [
          'DISCOM Solar Roof Top Registration No',
          {
            content: draft.discomRegNo || '—',
            colSpan: 3,
            styles: { fontStyle: 'bold', halign: 'left' },
          },
        ],
        [
          'SC No.',
          {
            content: draft.serviceNo || '—',
            colSpan: 3,
            styles: { fontStyle: 'bold', halign: 'left' },
          },
        ],
        [
          'Installed by Vendor:',
          {
            content: draft.vendorName || 'M/S GRACE HOME NEEDS',
            colSpan: 3,
            styles: { fontStyle: 'bold', halign: 'left' },
          },
        ],
        [
          'Contracted Load (KWp)',
          draft.contractedLoadKw || '—',
          'Installed SPV Capacity (KWp)',
          draft.installedKw || '—',
        ],
        [
          'DISCOM',
          {
            content: draft.discomName || 'APEPDCL',
            colSpan: 3,
            styles: { fontStyle: 'bold', halign: 'center' },
          },
        ],
        [
          'Category of the organization/beneficiary',
          draft.category,
          'Name of the Consumer',
          draft.customerName,
        ],
        [
          'Address of the organization/beneficiary',
          {
            content: draft.address,
            colSpan: 3,
            styles: { fontStyle: 'bold', halign: 'left' },
          },
        ],
        [
          'State:',
          {
            content: draft.stateName || 'Andhra Pradesh',
            colSpan: 3,
            styles: { fontStyle: 'bold', halign: 'center' },
          },
        ],
        ['Mobile:', draft.mobile || '—', 'Email:', draft.email || '—'],
        [
          'Aadhar Card Number',
          {
            content: draft.aadharNo || '—',
            colSpan: 3,
            styles: { fontStyle: 'bold', halign: 'center' },
          },
        ],
        ['Latitude:', draft.latitude || '—', 'Longitude:', draft.longitude || '—'],
      ],
    });
    y = getLastFinalY(doc, y) + 2.8;

    autoTable(doc, {
      startY: y,
      margin: { left: marginX, right: marginX },
      theme: 'grid',
      styles: {
        fontSize: 7.5,
        cellPadding: 1.35,
        textColor: DARK,
        lineColor: BORDER,
        lineWidth: 0.25,
      },
      columnStyles: {
        0: { cellWidth: contentWidth * 0.4 },
        1: { cellWidth: contentWidth * 0.18, fontStyle: 'bold', halign: 'center' },
        2: { cellWidth: contentWidth * 0.2 },
        3: { cellWidth: contentWidth * 0.22, fontStyle: 'bold', halign: 'center' },
      },
      body: [
        [
          {
            content: 'Technology Description & System Design / Specification',
            colSpan: 4,
            styles: { halign: 'center', fontStyle: 'bold', fillColor: LIGHT_BG },
          },
        ],
        [{ content: '1. Solar PV Module:', colSpan: 4, styles: { fontStyle: 'bold' } }],
        [
          'Power of each PV Module (Wp) / Nos / Make',
          {
            content: `${draft.moduleWattageWp} / ${draft.moduleCount} / ${draft.moduleMake}`,
            colSpan: 3,
            styles: { fontStyle: 'bold', halign: 'center' },
          },
        ],
        [
          'Cumulative Capacity of Modules (KWp):',
          {
            content: draft.installedKw,
            colSpan: 3,
            styles: { fontStyle: 'bold', halign: 'left' },
          },
        ],
        [
          'Solar cell technology:',
          draft.cellTechnology,
          'Tilt Angle of Modules:',
          draft.tiltAngle,
        ],
        [
          'Module efficiency (in %):',
          draft.moduleEfficiencyPct,
          'Azimuth',
          draft.azimuth,
        ],
        [
          'Indigenous or imported (Cell)',
          draft.cellOrigin,
          'RFID passed Inside or outside:',
          draft.rfidPosition,
        ],
        [
          'Indigenous or imported (Module)',
          draft.moduleOrigin,
          {
            content: '*Supported by Appropriate Documentation',
            colSpan: 2,
            styles: { fontSize: 7.4 },
          },
        ],
        [{ content: '2. Inverters:', colSpan: 4, styles: { fontStyle: 'bold' } }],
        [
          'Type of inverter:',
          { content: draft.inverterType, colSpan: 3, styles: { halign: 'center' } },
        ],
        [
          "Power of each PCU / No's Of inverters (KVA) / Make",
          {
            content: `${draft.inverterPowerKva} / ${draft.inverterCount} / ${draft.inverterMake}`,
            colSpan: 3,
            styles: { fontStyle: 'bold', halign: 'center' },
          },
        ],
        [
          'Capacity / Power of PCU / inverters (KVA)',
          draft.inverterCapacityRatedKva,
          'Type of Charge Controller / MPPT',
          draft.chargeControllerType,
        ],
        [
          'Inverter efficiency (in %)',
          { content: draft.inverterEfficiencyPct || '', colSpan: 3 },
        ],
        [
          'Grid connectivity level phase',
          draft.gridPhase,
          'Grid connectivity level Voltage',
          draft.gridVoltage,
        ],
      ],
    });

    // ==================== PAGE 2: MOUNTING, CABLES, BOARDS, EARTHING ====================
    doc.addPage();
    y = 14;
    autoTable(doc, {
      startY: y,
      margin: { left: marginX, right: marginX },
      theme: 'grid',
      styles: {
        fontSize: 8.4,
        cellPadding: 2,
        textColor: DARK,
        lineColor: BORDER,
        lineWidth: 0.25,
      },
      columnStyles: {
        0: { cellWidth: contentWidth * 0.36 },
        1: { cellWidth: contentWidth * 0.22, halign: 'center' },
        2: { cellWidth: contentWidth * 0.2 },
        3: { cellWidth: contentWidth * 0.22, halign: 'center' },
      },
      body: [
        [{ content: '3. Mounting Structures', colSpan: 4, styles: { fontStyle: 'bold' } }],
        ['Type', draft.structureType, 'Surface Finish', draft.structureFinish],
        ['Material', draft.structureMaterial, 'Wind Speed Tolerance', draft.windSpeedTolerance],
        [{ content: '4. Cables:', colSpan: 4, styles: { fontStyle: 'bold' } }],
        ['DC Cable Make', draft.dcCableMake, 'Size', draft.dcCableSize],
        [
          'AC Cable Make (Inverter to ACDB)',
          draft.acCableInvToAcdbMake,
          'Size',
          draft.acCableInvToAcdbSize,
        ],
        [
          'AC Cable Make (ACDB to Electrical Panel)',
          draft.acCableAcdbToPanelMake,
          'Size',
          draft.acCableAcdbToPanelSize,
        ],
        [
          'Conductor',
          draft.conductorType,
          'Insulation/sheath',
          draft.insulationType,
        ],
        [
          {
            content: '5. JUNCTION BOX & DISTRIBUTION BOARDS',
            colSpan: 4,
            styles: { fontStyle: 'bold' },
          },
        ],
        [
          'ACDB',
          draft.acdbDesc,
          'Nos.',
          { content: draft.acdbQty, styles: { fontStyle: 'bold' } },
        ],
        [
          'DCDB',
          draft.dcdbDesc,
          'Nos.',
          { content: draft.dcdbQty, styles: { fontStyle: 'bold' } },
        ],
        [
          {
            content: '6. EARTHING & LIGHTNING PROTECTION',
            colSpan: 4,
            styles: { fontStyle: 'bold' },
          },
        ],
        [{ content: 'EQUIPMENT EARTHING', colSpan: 4 }],
        [
          'AC (Nos.)',
          { content: draft.earthingAcNos, styles: { fontStyle: 'bold' } },
          'Earth Resistance',
          { content: draft.earthingAcOhm, styles: { fontStyle: 'bold' } },
        ],
        [
          'DC (Nos.)',
          { content: draft.earthingDcNos, styles: { fontStyle: 'bold' } },
          'Earth Resistance',
          { content: draft.earthingDcOhm, styles: { fontStyle: 'bold' } },
        ],
        [{ content: 'LIGHTNING ARRESTORS (LA)', colSpan: 4 }],
        ['Type', { content: draft.laType, colSpan: 3 }],
        [
          'LA (Nos.)',
          { content: draft.earthingLaNos, styles: { fontStyle: 'bold' } },
          'Earth Resistance',
          { content: draft.earthingLaOhm, styles: { fontStyle: 'bold' } },
        ],
        [{ content: '7. Online Monitoring Mechanism:', colSpan: 4, styles: { fontStyle: 'bold' } }],
        ['Web Portal:', { content: draft.monitoringWebPortal, colSpan: 3 }],
        [
          'USER ID:',
          draft.monitoringUserId,
          'Password :',
          draft.monitoringPassword,
        ],
        [{ content: '8. Weather Monitoring', colSpan: 4, styles: { fontStyle: 'bold' } }],
        [
          'Solar Irradiance (Pyranometer- Class IInd or Better)',
          draft.pyranometerSpec,
          'Temperature',
          draft.temperatureSpec,
        ],
        ['Wind Speed Sensor', draft.windSensorSpec, '', ''],
        ['9. Fire Fighting Device / System', draft.fireFightingSpec, '', ''],
        ['10. Danger Board', draft.dangerBoardSpec, ':', ''],
      ],
    });
    y = getLastFinalY(doc, y) + 12;

    if (stampAsset) {
      doc.addImage(stampAsset.dataUrl, 'PNG', pageWidth - marginX - 38, y, 28, 19);
    }
    const sigY2 = y + 22;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.text(
      `Date: ${formatAnnexureDateDDMMYYYY(draft.reportDate)}`,
      marginX,
      sigY2
    );
    doc.text('(Signature of Vendor)', pageWidth - marginX - 42, sigY2);
    doc.text('With Stamp', pageWidth - marginX - 36, sigY2 + 5);

    // ==================== PAGE 3: COMMISSIONING TEST REPORT ====================
    doc.addPage();
    y = 16;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(14);
    doc.setTextColor(...DARK);
    const commTitle = `Commissioning Test Report: Solar Project ${draft.installedKw} KW`;
    doc.text(commTitle, pageWidth / 2, y, { align: 'center' });
    const ctW = doc.getTextWidth(commTitle);
    doc.line(pageWidth / 2 - ctW / 2, y + 1.2, pageWidth / 2 + ctW / 2, y + 1.2);
    y += 10;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.text(
      `Inverter Testing (DC) Side: No. Of Inverters ${Number(draft.inverterCount) || 1} Nos`,
      marginX,
      y
    );
    y += 3;
    autoTable(doc, {
      startY: y,
      margin: { left: marginX, right: marginX },
      theme: 'grid',
      styles: {
        fontSize: 8.5,
        cellPadding: 2.2,
        textColor: DARK,
        lineColor: BORDER,
        halign: 'center',
      },
      head: [['Inverter S.No.', 'Capacity', 'String1: Voc', 'String2: Voc', 'Remark']],
      headStyles: { fillColor: LIGHT_BG, textColor: DARK, fontStyle: 'bold' },
      body: [
        [
          { content: draft.inverterSerialNo || '—', styles: { fontStyle: 'bold' } },
          `${draft.inverterPowerKva}KW`,
          draft.string1Voc,
          draft.string2Voc,
          '-',
        ],
      ],
    });
    y = getLastFinalY(doc, y) + 8;

    doc.text(`Inverter Testing (AC) Phase - ${draft.gridPhase.toUpperCase()}`, marginX, y);
    y += 3;
    autoTable(doc, {
      startY: y,
      margin: { left: marginX, right: marginX },
      theme: 'grid',
      styles: {
        fontSize: 8.2,
        cellPadding: 2,
        textColor: DARK,
        lineColor: BORDER,
        halign: 'center',
      },
      headStyles: { fillColor: LIGHT_BG, textColor: DARK, fontStyle: 'bold' },
      head: [
        ['Inverter S.No.', 'Capacity', 'R-Y / P-N', 'Y-B', 'B-R', 'R-N', 'Y-N', 'B-N', 'Remark'],
      ],
      body: [
        [
          { content: draft.inverterSerialNo || '—', styles: { fontStyle: 'bold' } },
          `${draft.inverterPowerKva} KW`,
          draft.inverterAcVoltage,
          '',
          '',
          '',
          '',
          '',
          '-',
        ],
      ],
    });
    y = getLastFinalY(doc, y) + 8;

    doc.text(`ACDB & Meter Panel Testing – ${draft.gridPhase}`, marginX, y);
    y += 3;
    autoTable(doc, {
      startY: y,
      margin: { left: marginX, right: marginX },
      theme: 'grid',
      styles: {
        fontSize: 8.2,
        cellPadding: 2,
        textColor: DARK,
        lineColor: BORDER,
        halign: 'center',
        valign: 'middle',
      },
      body: [
        [
          { content: 'ACDB (V)', rowSpan: 2, styles: { fontStyle: 'bold', fillColor: LIGHT_BG } },
          { content: 'R-Y / P-N', styles: { fillColor: LIGHT_BG, fontStyle: 'bold' } },
          { content: 'Y-B', styles: { fillColor: LIGHT_BG, fontStyle: 'bold' } },
          { content: 'B-R', styles: { fillColor: LIGHT_BG, fontStyle: 'bold' } },
          { content: 'R-N', styles: { fillColor: LIGHT_BG, fontStyle: 'bold' } },
          { content: 'Y-N', styles: { fillColor: LIGHT_BG, fontStyle: 'bold' } },
          { content: 'B-N', styles: { fillColor: LIGHT_BG, fontStyle: 'bold' } },
          { content: 'Remark', styles: { fillColor: LIGHT_BG, fontStyle: 'bold' } },
        ],
        [draft.acdbVoltage, '', '', '', '', '', '-'],
      ],
    });
    y = getLastFinalY(doc, y) + 8;

    doc.text(
      `Earthing Pit Details: No Of Earth Pits ${getTotalEarthPits(draft)} No's`,
      marginX,
      y
    );
    y += 3;
    autoTable(doc, {
      startY: y,
      margin: { left: marginX, right: marginX },
      theme: 'grid',
      styles: {
        fontSize: 8.5,
        cellPadding: 2.2,
        textColor: DARK,
        lineColor: BORDER,
        halign: 'center',
      },
      headStyles: { fillColor: LIGHT_BG, textColor: DARK, fontStyle: 'bold' },
      head: [['', 'Earthing AC', 'Earthing DC', 'Earthing LA', 'Remark']],
      body: [
        [
          'Earth Test Value (Ohm)',
          draft.earthingAcOhm,
          draft.earthingDcOhm,
          draft.earthingLaOhm,
          '-',
        ],
      ],
    });
    y = getLastFinalY(doc, y) + 12;

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.text(`Date: ${formatAnnexureDateDDMMYYYY(draft.reportDate)}`, marginX, y);
    y += 8;

    if (stampAsset) {
      doc.addImage(stampAsset.dataUrl, 'PNG', marginX + 2, y, 28, 19);
      doc.addImage(stampAsset.dataUrl, 'PNG', pageWidth - marginX - 38, y, 28, 19);
    }
    const sigY3 = y + 23;
    doc.text('Site Engineer.', marginX, sigY3);
    doc.text('(Signature of Vendor)', pageWidth - marginX - 42, sigY3);
    doc.text('With Stamp', pageWidth - marginX - 36, sigY3 + 5);
  } else {
    // ==================== ANNEXURE A3: DCR UNDERTAKING ====================
    let y = drawQuotationLetterheadPdf(doc, letterheadLogo, pageWidth, marginX, 9);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.setTextColor(...DARK);
    doc.text('Annexure–A', pageWidth / 2, y, { align: 'center' });
    y += 5.5;
    doc.setFontSize(11.5);
    doc.text(
      'Undertaking/Self – Declaration for domestic content requirement fulfillment',
      pageWidth / 2,
      y,
      { align: 'center' }
    );
    y += 7;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.4);
    const para1 =
      `This is to certify that ${draft.vendorName} has installed ${draft.installedKw} KW [Capacity] Grid Connected Rooftop Solar PV Power Plant for ${draft.customerName}, Address: ${draft.address}. It is hereby undertaken that the PV modules installed for the above-mentioned project are domestically manufactured using domestic manufactured solar cells. The details of installed PV Modules are as follows:`;
    const wrapped1 = doc.splitTextToSize(para1, contentWidth);
    doc.text(wrapped1, marginX, y, { lineHeightFactor: 1.4 });
    y += wrapped1.length * 5 + 4;

    const moduleDetails = [
      ['2. PV Module Capacity', `: ${draft.moduleWattageWp} Wp`],
      ['I) Number of PV Modules', `: ${draft.moduleCount}`],
      ['II) S. No of PV Module', ': List Enclosed'],
      ['III) PV Module Make', `: ${draft.moduleMake}`],
      ['IV) Purchase Order Number', `: ${draft.poNumber || '—'}`],
      ['V) Purchase Order Date', `: ${formatAnnexureDateDDMMYYYY(draft.poDate)}`],
      ["VI) Cell manufacturer's Name", `: ${draft.cellManufacturer || '—'}`],
    ];
    moduleDetails.forEach(([label, val]) => {
      doc.setFont('helvetica', 'normal');
      doc.text(label, marginX, y);
      doc.setFont('helvetica', 'bold');
      doc.text(val, marginX + 54, y);
      y += 6.2;
    });

    y += 2;
    const serials = parsePanelSerials(draft.panelSerialNumbersText);
    doc.setFont('helvetica', 'bold');
    doc.text("VII) Panel No's :", marginX, y);
    if (serials.length === 0) {
      doc.setFont('helvetica', 'normal');
      doc.text('— (Add panel serial numbers)', marginX + 34, y);
      y += 8;
    } else {
      let sx = marginX + 34;
      serials.forEach((sn, idx) => {
        if (idx > 0 && idx % 2 === 0) {
          y += 5.5;
          sx = marginX + 34;
        }
        doc.setFont('helvetica', 'bold');
        doc.text(sn, sx, y);
        sx += 58;
      });
      y += 10;
    }

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.8);
    const para2 = doc.splitTextToSize(
      '1. The above undertaking is based on the certificate issued by PV Module manufacturer / supplier while supplying the above-mentioned order.',
      contentWidth - 6
    );
    doc.text(para2, marginX + 6, y, { lineHeightFactor: 1.45 });
    y += para2.length * 5.2 + 5;

    const para3 = doc.splitTextToSize(
      `I, K ANANDA KUMAR, on behalf of ${draft.vendorName}, further declare that the information given above is true and correct and nothing has been concealed therein. If anything is found incorrect at any stage then the due central financial assistance (CFA) that I have not charged from the consumer can be withheld and appropriate action may be taken against me and my company for wrong declaration; supporting documents and proof of the above information will be provided as and when requested by MNRE.`,
      contentWidth
    );
    doc.text(para3, marginX, y, { lineHeightFactor: 1.45 });
    y += para3.length * 5.2 + 4;

    if (stampAsset) {
      doc.addImage(stampAsset.dataUrl, 'PNG', pageWidth - marginX - 36, y, 28, 19);
    }
    const sigY = y + 22;

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.8);
    doc.text('Name            : K ANANDA KUMAR', marginX, sigY);
    doc.text(`For ${draft.vendorName}`, pageWidth - marginX, sigY, {
      align: 'right',
    });
    doc.text('Designation  : PROPRIETOR', marginX, sigY + 7);
    doc.text('Phone           : 9948097549', marginX, sigY + 14);
    doc.text('Email            : gracehomeneeds@gmail.com', marginX, sigY + 21);
  }
}

export async function buildAnnexurePdfPayload(
  type: AnnexureType,
  draft: AnnexureDraft
): Promise<{ blob: Blob; filename: string }> {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });
  await appendAnnexureToPdf(doc, type, draft);
  return {
    blob: doc.output('blob'),
    filename: getAnnexureFilename(type, draft, 'pdf'),
  };
}

export async function archiveAnnexurePdfToCloud(
  type: AnnexureType,
  draft: AnnexureDraft
): Promise<boolean> {
  const { blob, filename } = await buildAnnexurePdfPayload(type, draft);
  return archiveBlobToCloud({ blob, filename, folder: 'annexures' });
}

export async function downloadAnnexurePdf(
  type: AnnexureType,
  draft: AnnexureDraft
): Promise<string> {
  const { blob, filename } = await buildAnnexurePdfPayload(type, draft);
  triggerBlobDownload(blob, filename);
  return filename;
}

const THIN_BORDER = {
  top: { style: BorderStyle.SINGLE, size: 6, color: '1E293B' },
  bottom: { style: BorderStyle.SINGLE, size: 6, color: '1E293B' },
  left: { style: BorderStyle.SINGLE, size: 6, color: '1E293B' },
  right: { style: BorderStyle.SINGLE, size: 6, color: '1E293B' },
};

const NO_BORDER = {
  top: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
  bottom: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
  left: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
  right: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
};

function dCell(
  text: string,
  opts?: {
    bold?: boolean;
    fill?: string;
    colSpan?: number;
    rowSpan?: number;
    align?: (typeof AlignmentType)[keyof typeof AlignmentType];
    widthPct?: number;
    size?: number;
  }
): TableCell {
  return new TableCell({
    columnSpan: opts?.colSpan,
    rowSpan: opts?.rowSpan,
    verticalAlign: VerticalAlign.CENTER,
    width: opts?.widthPct
      ? { size: opts.widthPct, type: WidthType.PERCENTAGE }
      : undefined,
    shading: opts?.fill
      ? { type: ShadingType.SOLID, color: opts.fill }
      : undefined,
    borders: THIN_BORDER,
    margins: { top: 55, bottom: 55, left: 90, right: 90 },
    children: [
      new Paragraph({
        alignment: opts?.align || AlignmentType.LEFT,
        spacing: { before: 15, after: 15 },
        children: [
          new TextRun({
            text,
            font: 'Calibri',
            size: opts?.size ?? 19,
            bold: opts?.bold || false,
            color: '111827',
          }),
        ],
      }),
    ],
  });
}

function makeStampParagraph(
  stampAsset: ImageAsset | null,
  align: (typeof AlignmentType)[keyof typeof AlignmentType]
): Paragraph {
  return new Paragraph({
    alignment: align,
    spacing: { before: 80, after: 40 },
    children: stampAsset
      ? [
          new ImageRun({
            data: stampAsset.bytes,
            transformation: { width: 96, height: 65 },
            type: 'png',
          }),
        ]
      : [],
  });
}

function makeQuotationLetterheadDocx(logoAsset: ImageAsset | null): Paragraph[] {
  return [
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 0, after: 60 },
      children: logoAsset?.bytes
        ? [
            new ImageRun({
              data: logoAsset.bytes,
              type: 'png',
              transformation: { width: 70, height: 58 },
            }),
          ]
        : [],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 0, after: 30 },
      children: [
        new TextRun({
          text: COMPANY_INFO.name,
          font: 'Calibri',
          size: 36,
          bold: true,
          color: '034286',
        }),
      ],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 0, after: 30 },
      children: [
        new TextRun({
          text: COMPANY_INFO.tagline,
          font: 'Calibri',
          size: 19,
          bold: true,
          color: '334155',
        }),
      ],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 0, after: 30 },
      children: [
        new TextRun({
          text: COMPANY_INFO.address,
          font: 'Calibri',
          size: 17,
          color: '64748B',
        }),
      ],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 0, after: 30 },
      children: [
        new TextRun({
          text: `${COMPANY_INFO.legalEntity}  •  GSTIN: ${COMPANY_INFO.gstin}  •  PAN: ${COMPANY_INFO.pan}  •  State: ${COMPANY_INFO.stateName} (Code ${COMPANY_INFO.stateCode})`,
          font: 'Calibri',
          size: 17,
          bold: true,
          color: '334155',
        }),
      ],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 0, after: 140 },
      border: {
        bottom: { style: BorderStyle.DOUBLE, size: 8, color: '1E293B' },
      },
      children: [
        new TextRun({
          text: `Branches: ${COMPANY_INFO.branchesLine}`,
          font: 'Calibri',
          size: 17,
          bold: true,
          color: '034286',
        }),
      ],
    }),
  ];
}

export async function buildAnnexureDocxSection(
  type: AnnexureType,
  draft: AnnexureDraft,
  headingLabel?: string
): Promise<ISectionOptions> {
  const [apHeader, letterheadLogo, stampAsset] = await Promise.all([
    type === 'A1' ? fetchImageAsset('/apepdcl-header.png') : Promise.resolve(null),
    type !== 'A1' ? fetchImageAsset('/letterhead-logo.png') : Promise.resolve(null),
    draft.includeStampSignature && type !== 'A1'
      ? fetchImageAsset('/grace-stamp.png')
      : Promise.resolve(null),
  ]);

  let children: (Paragraph | Table)[] = [];

  if (type === 'A1') {
    const appNoStr = draft.syncBearingAppNo.trim() || '__________________';
    const mMakeStr =
      draft.meterMake.trim() || '............................................';
    const mNoStr = draft.meterNo.trim() || '______________________';
    const dtStr = formatAnnexureDateDDMMYYYY(draft.dtDate) || '__________________';

    const headerBlocks: Paragraph[] = apHeader
      ? [
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { after: 180 },
            children: [
              new ImageRun({
                data: apHeader.bytes,
                transformation: { width: 640, height: 91 },
                type: 'png',
              }),
            ],
          }),
        ]
      : [
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { after: 40 },
            children: [
              new TextRun({
                text: 'Eastern Power Distribution Company of Andhra Pradesh Limited',
                font: 'Calibri',
                size: 26,
                bold: true,
                color: '034286',
              }),
            ],
          }),
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { after: 140 },
            border: { bottom: { style: BorderStyle.SINGLE, size: 12, color: '034286' } },
            children: [
              new TextRun({
                text: '(A Govt. of A.P. Enterprise & An ISO 9001:2015 & ISO 27001:2013 Certified Company)  CIN: U40109AP2000SGC034117',
                font: 'Calibri',
                size: 16,
                color: '475569',
              }),
            ],
          }),
        ];

    children = [
      ...headerBlocks,
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { before: 140, after: 100 },
        children: [
          new TextRun({
            text: 'SYNCHRONISATION CERTIFICATE',
            font: 'Calibri',
            size: 30,
            bold: true,
            underline: { type: UnderlineType.SINGLE },
          }),
        ],
      }),
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { after: 40 },
        children: [
          new TextRun({
            text: 'Synchronization with the DISCOM Grid, Installation of Meter(S) and COD',
            font: 'Calibri',
            size: 21,
            bold: true,
          }),
        ],
      }),
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { after: 200 },
        children: [
          new TextRun({
            text: '(To be filled by the DISCOM)',
            font: 'Calibri',
            size: 20,
          }),
        ],
      }),
      new Paragraph({
        spacing: { after: 80 },
        children: [new TextRun({ text: 'To,', font: 'Calibri', size: 22 })],
      }),
      new Paragraph({
        spacing: { after: 80 },
        children: [
          new TextRun({ text: "Applicant's Name: ", font: 'Calibri', size: 22 }),
          new TextRun({ text: draft.customerName, font: 'Calibri', size: 22, bold: true }),
        ],
      }),
      new Paragraph({
        spacing: { after: 80 },
        children: [
          new TextRun({ text: 'Consumer No: ', font: 'Calibri', size: 22 }),
          new TextRun({
            text: draft.serviceNo || '__________________',
            font: 'Calibri',
            size: 22,
            bold: true,
          }),
        ],
      }),
      new Paragraph({
        spacing: { after: 200 },
        children: [
          new TextRun({
            text: `Ref: Your application No: ${draft.discomRegNo || '__________________'}     Dated: ${formatAnnexureDateDDMMYYYY(draft.applicationDate)}`,
            font: 'Calibri',
            size: 22,
            bold: true,
          }),
        ],
      }),
      new Paragraph({
        spacing: { after: 80 },
        children: [new TextRun({ text: 'Sir/Madam,', font: 'Calibri', size: 22, bold: true })],
      }),
      new Paragraph({
        spacing: { after: 80 },
        children: [
          new TextRun({
            text: 'Sub: 1. Synchronization with the DISCOM Grid;  2. Installation of Meter(s);  3. Commercial Operation Date.',
            font: 'Calibri',
            size: 21,
          }),
        ],
      }),
      new Paragraph({
        spacing: { before: 160, after: 260, line: 340 },
        children: [
          new TextRun({
            text: `Synchronization test of Solar Rooftop PV system of ${draft.installedKw}KW, installed on the Roof of your Installation by ${draft.vendorName} Bearing Application No: ${appNoStr} has been conducted and your RTSPV System found satisfactory and successfully synchronized with the DISCOM's grid. Meter with ${mMakeStr} No ${mNoStr} has been installed and sealed on DT ${dtStr}.`,
            font: 'Calibri',
            size: 22,
          }),
        ],
      }),
      new Paragraph({
        spacing: { after: 320 },
        children: [new TextRun({ text: 'Yours faithfully,', font: 'Calibri', size: 22 })],
      }),
      new Paragraph({
        spacing: { after: 80 },
        children: [new TextRun({ text: '(Signature of Officer)', font: 'Calibri', size: 22 })],
      }),
      new Paragraph({
        spacing: { after: 80 },
        children: [new TextRun({ text: 'Name and Designation:', font: 'Calibri', size: 22 })],
      }),
      new Paragraph({
        spacing: { after: 80 },
        children: [new TextRun({ text: 'Date:', font: 'Calibri', size: 22 })],
      }),
      new Paragraph({ children: [new TextRun({ text: 'Stamp:', font: 'Calibri', size: 22 })] }),
    ];
  } else if (type === 'A2') {
    children = [
      // Page 1
      ...makeQuotationLetterheadDocx(letterheadLogo),
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { before: 60, after: 120 },
        children: [
          new TextRun({
            text: 'Project Completion Report for Grid-Connected Rooftop',
            font: 'Calibri',
            size: 26,
            bold: true,
            underline: { type: UnderlineType.SINGLE },
          }),
        ],
      }),
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        rows: [
          new TableRow({
            children: [
              dCell('PM Surya Ghar Application Reference Number', { widthPct: 40 }),
              dCell(draft.pmSuryaAppRefNo || '—', { bold: true, colSpan: 3 }),
            ],
          }),
          new TableRow({
            children: [
              dCell('DISCOM Solar Roof Top Registration No'),
              dCell(draft.discomRegNo || '—', { bold: true, colSpan: 3 }),
            ],
          }),
          new TableRow({
            children: [
              dCell('SC No.'),
              dCell(draft.serviceNo || '—', { bold: true, colSpan: 3 }),
            ],
          }),
          new TableRow({
            children: [
              dCell('Installed by Vendor:'),
              dCell(draft.vendorName, { bold: true, colSpan: 3 }),
            ],
          }),
          new TableRow({
            children: [
              dCell('Contracted Load (KWp)'),
              dCell(draft.contractedLoadKw || '—', {
                bold: true,
                align: AlignmentType.CENTER,
              }),
              dCell('Installed SPV Capacity (KWp)'),
              dCell(draft.installedKw || '—', {
                bold: true,
                align: AlignmentType.CENTER,
              }),
            ],
          }),
          new TableRow({
            children: [
              dCell('DISCOM'),
              dCell(draft.discomName || 'APEPDCL', {
                bold: true,
                colSpan: 3,
                align: AlignmentType.CENTER,
              }),
            ],
          }),
          new TableRow({
            children: [
              dCell('Category of the organization/beneficiary'),
              dCell(draft.category, { bold: true, align: AlignmentType.CENTER }),
              dCell('Name of the Consumer'),
              dCell(draft.customerName, { bold: true }),
            ],
          }),
          new TableRow({
            children: [
              dCell('Address of the organization/beneficiary'),
              dCell(draft.address, { bold: true, colSpan: 3 }),
            ],
          }),
          new TableRow({
            children: [
              dCell('State:'),
              dCell(draft.stateName || 'Andhra Pradesh', {
                bold: true,
                colSpan: 3,
                align: AlignmentType.CENTER,
              }),
            ],
          }),
          new TableRow({
            children: [
              dCell('Mobile:'),
              dCell(draft.mobile || '—', { bold: true }),
              dCell('Email:'),
              dCell(draft.email || '—'),
            ],
          }),
          new TableRow({
            children: [
              dCell('Aadhar Card Number'),
              dCell(draft.aadharNo || '—', {
                bold: true,
                colSpan: 3,
                align: AlignmentType.CENTER,
              }),
            ],
          }),
          new TableRow({
            children: [
              dCell('Latitude:'),
              dCell(draft.latitude || '—', { bold: true, align: AlignmentType.CENTER }),
              dCell('Longitude:'),
              dCell(draft.longitude || '—', { bold: true, align: AlignmentType.CENTER }),
            ],
          }),
        ],
      }),
      new Paragraph({ spacing: { before: 120, after: 40 }, children: [] }),
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        rows: [
          new TableRow({
            children: [
              dCell('Technology Description & System Design / Specification', {
                bold: true,
                fill: 'F1F5F9',
                colSpan: 4,
                align: AlignmentType.CENTER,
              }),
            ],
          }),
          new TableRow({
            children: [dCell('1. Solar PV Module:', { bold: true, colSpan: 4 })],
          }),
          new TableRow({
            children: [
              dCell('Power of each PV Module (Wp) / Nos / Make', { widthPct: 40 }),
              dCell(`${draft.moduleWattageWp} / ${draft.moduleCount} / ${draft.moduleMake}`, {
                bold: true,
                colSpan: 3,
                align: AlignmentType.CENTER,
              }),
            ],
          }),
          new TableRow({
            children: [
              dCell('Cumulative Capacity of Modules (KWp):'),
              dCell(draft.installedKw, { bold: true, colSpan: 3 }),
            ],
          }),
          new TableRow({
            children: [
              dCell('Solar cell technology:'),
              dCell(draft.cellTechnology, { bold: true, align: AlignmentType.CENTER }),
              dCell('Tilt Angle of Modules:'),
              dCell(draft.tiltAngle, { bold: true, align: AlignmentType.CENTER }),
            ],
          }),
          new TableRow({
            children: [
              dCell('Module efficiency (in %):'),
              dCell(draft.moduleEfficiencyPct, { align: AlignmentType.CENTER }),
              dCell('Azimuth'),
              dCell(draft.azimuth, { bold: true, align: AlignmentType.CENTER }),
            ],
          }),
          new TableRow({
            children: [
              dCell('Indigenous or imported (Cell)'),
              dCell(draft.cellOrigin, { align: AlignmentType.CENTER }),
              dCell('RFID passed Inside or outside:'),
              dCell(draft.rfidPosition, { align: AlignmentType.CENTER }),
            ],
          }),
          new TableRow({
            children: [
              dCell('Indigenous or imported (Module)'),
              dCell(draft.moduleOrigin, { align: AlignmentType.CENTER }),
              dCell('*Supported by Appropriate Documentation', { colSpan: 2, size: 16 }),
            ],
          }),
          new TableRow({
            children: [dCell('2. Inverters:', { bold: true, colSpan: 4 })],
          }),
          new TableRow({
            children: [
              dCell('Type of inverter:'),
              dCell(draft.inverterType, { colSpan: 3, align: AlignmentType.CENTER }),
            ],
          }),
          new TableRow({
            children: [
              dCell("Power of each PCU / No's Of inverters (KVA) / Make"),
              dCell(`${draft.inverterPowerKva} / ${draft.inverterCount} / ${draft.inverterMake}`, {
                bold: true,
                colSpan: 3,
                align: AlignmentType.CENTER,
              }),
            ],
          }),
          new TableRow({
            children: [
              dCell('Capacity / Power of PCU / inverters (KVA)'),
              dCell(draft.inverterCapacityRatedKva, { bold: true, align: AlignmentType.CENTER }),
              dCell('Type of Charge Controller / MPPT'),
              dCell(draft.chargeControllerType, { bold: true, align: AlignmentType.CENTER }),
            ],
          }),
          new TableRow({
            children: [
              dCell('Inverter efficiency (in %)'),
              dCell(draft.inverterEfficiencyPct || '', { colSpan: 3 }),
            ],
          }),
          new TableRow({
            children: [
              dCell('Grid connectivity level phase'),
              dCell(draft.gridPhase, { bold: true, align: AlignmentType.CENTER }),
              dCell('Grid connectivity level Voltage'),
              dCell(draft.gridVoltage, { bold: true, align: AlignmentType.CENTER }),
            ],
          }),
        ],
      }),

      // Page 2
      new Paragraph({ children: [new PageBreak()] }),
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        rows: [
          new TableRow({ children: [dCell('3. Mounting Structures', { bold: true, colSpan: 4 })] }),
          new TableRow({
            children: [
              dCell('Type', { widthPct: 36 }),
              dCell(draft.structureType, { align: AlignmentType.CENTER }),
              dCell('Surface Finish'),
              dCell(draft.structureFinish, { align: AlignmentType.CENTER }),
            ],
          }),
          new TableRow({
            children: [
              dCell('Material'),
              dCell(draft.structureMaterial, { align: AlignmentType.CENTER }),
              dCell('Wind Speed Tolerance'),
              dCell(draft.windSpeedTolerance, { align: AlignmentType.CENTER }),
            ],
          }),
          new TableRow({ children: [dCell('4. Cables:', { bold: true, colSpan: 4 })] }),
          new TableRow({
            children: [
              dCell('DC Cable Make'),
              dCell(draft.dcCableMake, { align: AlignmentType.CENTER }),
              dCell('Size'),
              dCell(draft.dcCableSize, { align: AlignmentType.CENTER }),
            ],
          }),
          new TableRow({
            children: [
              dCell('AC Cable Make (Inverter to ACDB)'),
              dCell(draft.acCableInvToAcdbMake, { align: AlignmentType.CENTER }),
              dCell('Size'),
              dCell(draft.acCableInvToAcdbSize, { align: AlignmentType.CENTER }),
            ],
          }),
          new TableRow({
            children: [
              dCell('AC Cable Make (ACDB to Electrical Panel)'),
              dCell(draft.acCableAcdbToPanelMake, { align: AlignmentType.CENTER }),
              dCell('Size'),
              dCell(draft.acCableAcdbToPanelSize, { align: AlignmentType.CENTER }),
            ],
          }),
          new TableRow({
            children: [
              dCell('Conductor'),
              dCell(draft.conductorType, { align: AlignmentType.CENTER }),
              dCell('Insulation/sheath'),
              dCell(draft.insulationType, { align: AlignmentType.CENTER }),
            ],
          }),
          new TableRow({
            children: [dCell('5. JUNCTION BOX & DISTRIBUTION BOARDS', { bold: true, colSpan: 4 })],
          }),
          new TableRow({
            children: [
              dCell('ACDB'),
              dCell(draft.acdbDesc, { align: AlignmentType.CENTER }),
              dCell('Nos.'),
              dCell(draft.acdbQty, { bold: true, align: AlignmentType.CENTER }),
            ],
          }),
          new TableRow({
            children: [
              dCell('DCDB'),
              dCell(draft.dcdbDesc, { align: AlignmentType.CENTER }),
              dCell('Nos.'),
              dCell(draft.dcdbQty, { bold: true, align: AlignmentType.CENTER }),
            ],
          }),
          new TableRow({
            children: [dCell('6. EARTHING & LIGHTNING PROTECTION', { bold: true, colSpan: 4 })],
          }),
          new TableRow({ children: [dCell('EQUIPMENT EARTHING', { colSpan: 4 })] }),
          new TableRow({
            children: [
              dCell('AC (Nos.)'),
              dCell(draft.earthingAcNos, { bold: true, align: AlignmentType.CENTER }),
              dCell('Earth Resistance'),
              dCell(draft.earthingAcOhm, { bold: true, align: AlignmentType.CENTER }),
            ],
          }),
          new TableRow({
            children: [
              dCell('DC (Nos.)'),
              dCell(draft.earthingDcNos, { bold: true, align: AlignmentType.CENTER }),
              dCell('Earth Resistance'),
              dCell(draft.earthingDcOhm, { bold: true, align: AlignmentType.CENTER }),
            ],
          }),
          new TableRow({ children: [dCell('LIGHTNING ARRESTORS (LA)', { colSpan: 4 })] }),
          new TableRow({
            children: [dCell('Type'), dCell(draft.laType, { colSpan: 3 })],
          }),
          new TableRow({
            children: [
              dCell('LA (Nos.)'),
              dCell(draft.earthingLaNos, { bold: true, align: AlignmentType.CENTER }),
              dCell('Earth Resistance'),
              dCell(draft.earthingLaOhm, { bold: true, align: AlignmentType.CENTER }),
            ],
          }),
          new TableRow({
            children: [dCell('7. Online Monitoring Mechanism:', { bold: true, colSpan: 4 })],
          }),
          new TableRow({
            children: [dCell('Web Portal:'), dCell(draft.monitoringWebPortal, { colSpan: 3 })],
          }),
          new TableRow({
            children: [
              dCell('USER ID:'),
              dCell(draft.monitoringUserId),
              dCell('Password :'),
              dCell(draft.monitoringPassword),
            ],
          }),
          new TableRow({ children: [dCell('8. Weather Monitoring', { bold: true, colSpan: 4 })] }),
          new TableRow({
            children: [
              dCell('Solar Irradiance (Pyranometer- Class IInd or Better)'),
              dCell(draft.pyranometerSpec, { align: AlignmentType.CENTER }),
              dCell('Temperature'),
              dCell(draft.temperatureSpec, { align: AlignmentType.CENTER }),
            ],
          }),
          new TableRow({
            children: [
              dCell('Wind Speed Sensor'),
              dCell(draft.windSensorSpec, { align: AlignmentType.CENTER }),
              dCell(''),
              dCell(''),
            ],
          }),
          new TableRow({
            children: [
              dCell('9. Fire Fighting Device / System'),
              dCell(draft.fireFightingSpec, { align: AlignmentType.CENTER }),
              dCell(''),
              dCell(''),
            ],
          }),
          new TableRow({
            children: [
              dCell('10. Danger Board'),
              dCell(draft.dangerBoardSpec, { align: AlignmentType.CENTER }),
              dCell(':', { align: AlignmentType.CENTER }),
              dCell(''),
            ],
          }),
        ],
      }),
      new Paragraph({ spacing: { before: 160 }, children: [] }),
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        rows: [
          new TableRow({
            children: [
              new TableCell({
                borders: NO_BORDER,
                verticalAlign: VerticalAlign.BOTTOM,
                children: [
                  new Paragraph({
                    children: [
                      new TextRun({
                        text: `Date: ${formatAnnexureDateDDMMYYYY(draft.reportDate)}`,
                        font: 'Calibri',
                        size: 20,
                        bold: true,
                      }),
                    ],
                  }),
                ],
              }),
              new TableCell({
                borders: NO_BORDER,
                children: [
                  makeStampParagraph(stampAsset, AlignmentType.RIGHT),
                  new Paragraph({
                    alignment: AlignmentType.RIGHT,
                    children: [
                      new TextRun({
                        text: '(Signature of Vendor) With Stamp',
                        font: 'Calibri',
                        size: 20,
                        bold: true,
                      }),
                    ],
                  }),
                ],
              }),
            ],
          }),
        ],
      }),

      // Page 3
      new Paragraph({ children: [new PageBreak()] }),
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { after: 140 },
        children: [
          new TextRun({
            text: `Commissioning Test Report: Solar Project ${draft.installedKw} KW`,
            font: 'Calibri',
            size: 28,
            bold: true,
            underline: { type: UnderlineType.SINGLE },
          }),
        ],
      }),
      new Paragraph({
        spacing: { after: 60 },
        children: [
          new TextRun({
            text: `Inverter Testing (DC) Side: No. Of Inverters ${Number(draft.inverterCount) || 1} Nos`,
            font: 'Calibri',
            size: 20,
          }),
        ],
      }),
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        rows: [
          new TableRow({
            children: [
              dCell('Inverter S.No.', { bold: true, fill: 'F1F5F9', align: AlignmentType.CENTER }),
              dCell('Capacity', { bold: true, fill: 'F1F5F9', align: AlignmentType.CENTER }),
              dCell('String1: Voc', { bold: true, fill: 'F1F5F9', align: AlignmentType.CENTER }),
              dCell('String2: Voc', { bold: true, fill: 'F1F5F9', align: AlignmentType.CENTER }),
              dCell('Remark', { bold: true, fill: 'F1F5F9', align: AlignmentType.CENTER }),
            ],
          }),
          new TableRow({
            children: [
              dCell(draft.inverterSerialNo || '—', { bold: true, align: AlignmentType.CENTER }),
              dCell(`${draft.inverterPowerKva}KW`, { bold: true, align: AlignmentType.CENTER }),
              dCell(draft.string1Voc, { bold: true, align: AlignmentType.CENTER }),
              dCell(draft.string2Voc, { bold: true, align: AlignmentType.CENTER }),
              dCell('-', { align: AlignmentType.CENTER }),
            ],
          }),
        ],
      }),
      new Paragraph({
        spacing: { before: 140, after: 60 },
        children: [
          new TextRun({
            text: `Inverter Testing (AC) Phase - ${draft.gridPhase.toUpperCase()}`,
            font: 'Calibri',
            size: 20,
          }),
        ],
      }),
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        rows: [
          new TableRow({
            children: ['Inverter S.No.', 'Capacity', 'R-Y / P-N', 'Y-B', 'B-R', 'R-N', 'Y-N', 'B-N', 'Remark'].map(
              (h) => dCell(h, { bold: true, fill: 'F1F5F9', align: AlignmentType.CENTER })
            ),
          }),
          new TableRow({
            children: [
              dCell(draft.inverterSerialNo || '—', { bold: true, align: AlignmentType.CENTER }),
              dCell(`${draft.inverterPowerKva} KW`, { bold: true, align: AlignmentType.CENTER }),
              dCell(draft.inverterAcVoltage, { bold: true, align: AlignmentType.CENTER }),
              dCell('', { align: AlignmentType.CENTER }),
              dCell('', { align: AlignmentType.CENTER }),
              dCell('', { align: AlignmentType.CENTER }),
              dCell('', { align: AlignmentType.CENTER }),
              dCell('', { align: AlignmentType.CENTER }),
              dCell('-', { align: AlignmentType.CENTER }),
            ],
          }),
        ],
      }),
      new Paragraph({
        spacing: { before: 140, after: 60 },
        children: [
          new TextRun({
            text: `ACDB & Meter Panel Testing – ${draft.gridPhase}`,
            font: 'Calibri',
            size: 20,
          }),
        ],
      }),
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        rows: [
          new TableRow({
            children: [
              dCell('ACDB (V)', { bold: true, fill: 'F1F5F9', rowSpan: 2, align: AlignmentType.CENTER }),
              ...['R-Y / P-N', 'Y-B', 'B-R', 'R-N', 'Y-N', 'B-N', 'Remark'].map((h) =>
                dCell(h, { bold: true, fill: 'F1F5F9', align: AlignmentType.CENTER })
              ),
            ],
          }),
          new TableRow({
            children: [
              dCell(draft.acdbVoltage, { bold: true, align: AlignmentType.CENTER }),
              dCell(''),
              dCell(''),
              dCell(''),
              dCell(''),
              dCell(''),
              dCell('-', { align: AlignmentType.CENTER }),
            ],
          }),
        ],
      }),
      new Paragraph({
        spacing: { before: 140, after: 60 },
        children: [
          new TextRun({
            text: `Earthing Pit Details: No Of Earth Pits ${getTotalEarthPits(draft)} No's`,
            font: 'Calibri',
            size: 20,
          }),
        ],
      }),
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        rows: [
          new TableRow({
            children: ['', 'Earthing AC', 'Earthing DC', 'Earthing LA', 'Remark'].map((h) =>
              dCell(h, { bold: true, fill: 'F1F5F9', align: AlignmentType.CENTER })
            ),
          }),
          new TableRow({
            children: [
              dCell('Earth Test Value (Ohm)', { align: AlignmentType.CENTER }),
              dCell(draft.earthingAcOhm, { bold: true, align: AlignmentType.CENTER }),
              dCell(draft.earthingDcOhm, { bold: true, align: AlignmentType.CENTER }),
              dCell(draft.earthingLaOhm, { bold: true, align: AlignmentType.CENTER }),
              dCell('-', { align: AlignmentType.CENTER }),
            ],
          }),
        ],
      }),
      new Paragraph({
        spacing: { before: 200, after: 100 },
        children: [
          new TextRun({
            text: `Date: ${formatAnnexureDateDDMMYYYY(draft.reportDate)}`,
            font: 'Calibri',
            size: 20,
            bold: true,
          }),
        ],
      }),
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        rows: [
          new TableRow({
            children: [
              new TableCell({
                borders: NO_BORDER,
                children: [
                  makeStampParagraph(stampAsset, AlignmentType.LEFT),
                  new Paragraph({
                    children: [
                      new TextRun({ text: 'Site Engineer.', font: 'Calibri', size: 20, bold: true }),
                    ],
                  }),
                ],
              }),
              new TableCell({
                borders: NO_BORDER,
                children: [
                  makeStampParagraph(stampAsset, AlignmentType.RIGHT),
                  new Paragraph({
                    alignment: AlignmentType.RIGHT,
                    children: [
                      new TextRun({
                        text: '(Signature of Vendor) With Stamp',
                        font: 'Calibri',
                        size: 20,
                        bold: true,
                      }),
                    ],
                  }),
                ],
              }),
            ],
          }),
        ],
      }),
    ];
  } else {
    const serials = parsePanelSerials(draft.panelSerialNumbersText);
    children = [
      ...makeQuotationLetterheadDocx(letterheadLogo),
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { before: 60, after: 60 },
        children: [new TextRun({ text: 'Annexure–A', font: 'Calibri', size: 22, bold: true })],
      }),
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { after: 200 },
        children: [
          new TextRun({
            text: 'Undertaking/Self – Declaration for domestic content requirement fulfillment',
            font: 'Calibri',
            size: 24,
            bold: true,
          }),
        ],
      }),
      new Paragraph({
        spacing: { after: 180, line: 320 },
        children: [
          new TextRun({
            text: `This is to certify that ${draft.vendorName} has installed ${draft.installedKw} KW [Capacity] Grid Connected Rooftop Solar PV Power Plant for ${draft.customerName}, Address: ${draft.address}. It is hereby undertaken that the PV modules installed for the above-mentioned project are domestically manufactured using domestic manufactured solar cells. The details of installed PV Modules are as follows:`,
            font: 'Calibri',
            size: 21,
          }),
        ],
      }),
      new Paragraph({
        spacing: { after: 60 },
        children: [
          new TextRun({
            text: `2. PV Module Capacity : ${draft.moduleWattageWp} Wp`,
            font: 'Calibri',
            size: 21,
            bold: true,
          }),
        ],
      }),
      new Paragraph({
        spacing: { after: 60 },
        children: [
          new TextRun({
            text: `I) Number of PV Modules : ${draft.moduleCount}`,
            font: 'Calibri',
            size: 21,
            bold: true,
          }),
        ],
      }),
      new Paragraph({
        spacing: { after: 60 },
        children: [
          new TextRun({ text: 'II) S. No of PV Module : List Enclosed', font: 'Calibri', size: 21 }),
        ],
      }),
      new Paragraph({
        spacing: { after: 60 },
        children: [
          new TextRun({
            text: `III) PV Module Make : ${draft.moduleMake}`,
            font: 'Calibri',
            size: 21,
            bold: true,
          }),
        ],
      }),
      new Paragraph({
        spacing: { after: 60 },
        children: [
          new TextRun({
            text: `IV) Purchase Order Number : ${draft.poNumber || '—'}`,
            font: 'Calibri',
            size: 21,
            bold: true,
          }),
        ],
      }),
      new Paragraph({
        spacing: { after: 60 },
        children: [
          new TextRun({
            text: `V) Purchase Order Date : ${formatAnnexureDateDDMMYYYY(draft.poDate)}`,
            font: 'Calibri',
            size: 21,
            bold: true,
          }),
        ],
      }),
      new Paragraph({
        spacing: { after: 100 },
        children: [
          new TextRun({
            text: `VI) Cell manufacturer’s Name : ${draft.cellManufacturer || '—'}`,
            font: 'Calibri',
            size: 21,
            bold: true,
          }),
        ],
      }),
      new Paragraph({
        spacing: { after: 180 },
        children: [
          new TextRun({
            text: `VII) Panel No’s : ${serials.length ? serials.join('   ') : '—'}`,
            font: 'Calibri',
            size: 21,
            bold: true,
          }),
        ],
      }),
      new Paragraph({
        spacing: { after: 120 },
        children: [
          new TextRun({
            text: '1. The above undertaking is based on the certificate issued by PV Module manufacturer / supplier while supplying the above-mentioned order.',
            font: 'Calibri',
            size: 20,
          }),
        ],
      }),
      new Paragraph({
        spacing: { after: 120, line: 320 },
        children: [
          new TextRun({
            text: `I, K ANANDA KUMAR On Behalf of ${draft.vendorName} further declare that the information given above is true and correct and nothing has been concealed therein. If anything is found incorrect at any stage then the due central financial assistance (CFA) that I have not charged from the consumer can be withheld and appropriate action may be taken against me and my company for wrong declaration; supporting documents and proof of the above information will be provided as and when requested by MNRE.`,
            font: 'Calibri',
            size: 20,
          }),
        ],
      }),
      makeStampParagraph(stampAsset, AlignmentType.RIGHT),
      new Paragraph({
        spacing: { after: 60 },
        children: [
          new TextRun({
            text: `Name : K ANANDA KUMAR          |          For ${draft.vendorName}`,
            font: 'Calibri',
            size: 21,
            bold: true,
          }),
        ],
      }),
      new Paragraph({
        spacing: { after: 60 },
        children: [
          new TextRun({ text: 'Designation : PROPRIETOR', font: 'Calibri', size: 21, bold: true }),
        ],
      }),
      new Paragraph({
        spacing: { after: 60 },
        children: [new TextRun({ text: 'Phone : 9948097549', font: 'Calibri', size: 21, bold: true })],
      }),
      new Paragraph({
        children: [
          new TextRun({
            text: 'Email : gracehomeneeds@gmail.com',
            font: 'Calibri',
            size: 21,
            bold: true,
          }),
        ],
      }),
    ];
  }

  const sectionChildren: (Paragraph | Table)[] = [
    ...(headingLabel
      ? [
          new Paragraph({
            heading: HeadingLevel.HEADING_1,
            spacing: { before: 0, after: 20 },
            children: [
              new TextRun({
                text: headingLabel,
                font: 'Calibri',
                size: 16,
                bold: true,
                color: '64748B',
              }),
            ],
          }),
        ]
      : []),
    ...children,
  ];

  return {
    properties: {
      page: { margin: { top: 720, bottom: 720, left: 820, right: 820 } },
    },
    children: sectionChildren,
  };
}

export async function downloadAnnexureDocx(
  type: AnnexureType,
  draft: AnnexureDraft
): Promise<string> {
  const section = await buildAnnexureDocxSection(type, draft);
  const docx = new Document({ sections: [section] });
  const filename = getAnnexureFilename(type, draft, 'docx');
  const blob = await Packer.toBlob(docx);
  triggerBlobDownload(blob, filename);
  return filename;
}
