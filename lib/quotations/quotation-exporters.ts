'use client';

import {
  AlignmentType,
  BorderStyle,
  Document,
  Footer,
  Header,
  HeadingLevel,
  ImageRun,
  Packer,
  PageBreak,
  PageNumber,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
  type ISectionOptions,
} from 'docx';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { archiveBlobToCloud } from '../cloud/client-files';
import {
  ABOUT_BULLETS,
  COMPANY_INFO,
  formatQuotationDateDDMMYYYY,
  type QuotationComputed,
  type QuotationDraft,
} from './quotation-model';

function sanitizeFileSegment(value: string): string {
  return value
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
}

export function getQuotationFilename(
  draft: QuotationDraft,
  ext: 'pdf' | 'docx'
): string {
  const no = sanitizeFileSegment(draft.quotationNo || 'GST-QUOTE');
  const cust = sanitizeFileSegment(draft.customerName || 'Customer');
  return `Quotation-${no}-${cust}.${ext}`;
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
    void archiveBlobToCloud({ blob, filename, folder: 'quotations' });
  }
}

function formatInrPlain(amount: number, decimals = 0): string {
  if (!Number.isFinite(amount)) return 'Rs. 0';
  return `Rs. ${new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(decimals > 0 ? amount : Math.round(amount))}`;
}

function formatInrSymbol(amount: number, decimals = 0): string {
  if (!Number.isFinite(amount)) return '₹0';
  return `₹${new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(decimals > 0 ? amount : Math.round(amount))}`;
}

async function fetchLogoBytes(): Promise<{
  bytes: Uint8Array;
  dataUrl: string;
} | null> {
  try {
    const res = await fetch('/letterhead-logo.png');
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

export async function appendQuotationToPdf(
  doc: jsPDF,
  draft: QuotationDraft,
  computed: QuotationComputed,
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
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 14;
  const contentWidth = pageWidth - marginX * 2;
  const logo = await fetchLogoBytes();

  // Neutral Executive Document Palette (no green background fills)
  const BRAND_NAVY: [number, number, number] = [3, 66, 134];
  const TEXT_PRIMARY: [number, number, number] = [17, 24, 39];
  const TEXT_BODY: [number, number, number] = [55, 65, 81];
  const TEXT_MUTED: [number, number, number] = [100, 116, 139];
  const HEAD_FILL: [number, number, number] = [241, 245, 249];
  const SUBHEAD_FILL: [number, number, number] = [248, 250, 252];
  const BORDER_GRAY: [number, number, number] = [203, 213, 225];
  const ACCENT_LINE: [number, number, number] = [30, 41, 59];

  const getLastFinalY = () =>
    (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable
      ?.finalY ?? 40;

  let y = 12;

  const drawSectionHeading = (title: string, subtitle?: string) => {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.setTextColor(...TEXT_PRIMARY);
    doc.text(title, marginX, y);
    y += 1.8;
    doc.setDrawColor(...ACCENT_LINE);
    doc.setLineWidth(0.45);
    doc.line(marginX, y, pageWidth - marginX, y);
    y += 3.8;
    if (subtitle) {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.5);
      doc.setTextColor(...TEXT_MUTED);
      doc.text(subtitle, marginX, y);
      y += 3.5;
    }
  };

  // ==================== PAGE 1: CENTERED LETTERHEAD & OVERVIEW ====================
  if (logo?.dataUrl) {
    doc.addImage(logo.dataUrl, 'PNG', pageWidth / 2 - 12, y, 24, 20);
    y += 22;
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.setTextColor(...BRAND_NAVY);
  doc.text(COMPANY_INFO.name, pageWidth / 2, y, { align: 'center' });
  y += 5;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(...TEXT_BODY);
  doc.text(COMPANY_INFO.tagline, pageWidth / 2, y, { align: 'center' });
  y += 4.5;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(...TEXT_MUTED);
  doc.text(COMPANY_INFO.address, pageWidth / 2, y, { align: 'center' });
  y += 4;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(...TEXT_BODY);
  doc.text(
    `${COMPANY_INFO.legalEntity}  •  GSTIN: ${COMPANY_INFO.gstin}  •  PAN: ${COMPANY_INFO.pan}  •  State: ${COMPANY_INFO.stateName} (Code ${COMPANY_INFO.stateCode})`,
    pageWidth / 2,
    y,
    { align: 'center' }
  );
  y += 4;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(...BRAND_NAVY);
  doc.text(`Branches: ${COMPANY_INFO.branchesLine}`, pageWidth / 2, y, {
    align: 'center',
  });
  y += 3.5;

  doc.setDrawColor(...ACCENT_LINE);
  doc.setLineWidth(0.65);
  doc.line(marginX, y, pageWidth - marginX, y);
  doc.setLineWidth(0.2);
  doc.line(marginX, y + 1.1, pageWidth - marginX, y + 1.1);
  y += 7;

  // Document Main Title (Clean typography, no green fill banner)
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(...TEXT_PRIMARY);
  doc.text(draft.proposalTitle, pageWidth / 2, y, { align: 'center' });
  y += 6;

  // Metadata bar
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(...TEXT_BODY);
  doc.text(`Quotation No: ${draft.quotationNo}`, marginX, y);
  doc.text(
    `Date: ${formatQuotationDateDDMMYYYY(draft.quotationDate)}`,
    pageWidth - marginX,
    y,
    { align: 'right' }
  );
  y += 6;

  // 1. CUSTOMER DETAILS
  drawSectionHeading('1. CUSTOMER & CONSUMER DETAILS');
  autoTable(doc, {
    startY: y,
    margin: { left: marginX, right: marginX },
    theme: 'grid',
    styles: {
      fontSize: 8.5,
      cellPadding: 2.3,
      textColor: TEXT_PRIMARY,
      lineColor: BORDER_GRAY,
      lineWidth: 0.25,
    },
    columnStyles: {
      0: { fontStyle: 'bold', cellWidth: 48, fillColor: SUBHEAD_FILL },
      1: { cellWidth: contentWidth - 48 },
    },
    body: [
      ['Customer / Entity Name', draft.customerName || '-'],
      ['Site Address', draft.address || '-'],
      ['Contact Number', draft.contactNo || '-'],
      ['Electricity Service Number', draft.serviceNo || 'To be updated'],
      [
        'Consumer Category & GSTIN',
        `${draft.customerType}  |  GSTIN: ${draft.customerGstin || 'URP'}`,
      ],
      ['Executing Branch', draft.branch],
    ],
  });
  y = getLastFinalY() + 7;

  // 2. SYSTEM OVERVIEW
  drawSectionHeading('2. SYSTEM OVERVIEW');
  autoTable(doc, {
    startY: y,
    margin: { left: marginX, right: marginX },
    theme: 'grid',
    headStyles: {
      fillColor: HEAD_FILL,
      textColor: TEXT_PRIMARY,
      fontStyle: 'bold',
      fontSize: 8.5,
      lineColor: BORDER_GRAY,
      lineWidth: 0.3,
    },
    styles: {
      fontSize: 9,
      cellPadding: 3,
      textColor: TEXT_PRIMARY,
      lineColor: BORDER_GRAY,
      lineWidth: 0.25,
    },
    head: [['PROPOSED SYSTEM CAPACITY', 'ALL-INCLUSIVE CONTRACT VALUE']],
    body: [
      [
        `${computed.capacityKw} kWp  (${draft.panelCount} x ${draft.panelWatts}Wp ${draft.panelBrand})`,
        `${formatInrPlain(computed.grandTotal)} (@ ${formatInrPlain(computed.ratePerWatt, 2)}/Watt base + GST)`,
      ],
    ],
  });
  y = getLastFinalY() + 7;

  // 3. ABOUT GRACE SOLAR TECH
  drawSectionHeading(
    '3. ABOUT GRACE SOLAR TECH',
    'Company Profile, Credentials & Regional Presence'
  );
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(...TEXT_BODY);
  const intro = doc.splitTextToSize(
    'Grace Solar Tech (legal entity: M/s Grace Home Needs) is a full-spectrum solar EPC partner backed by nearly three decades of power sector expertise across Coastal Andhra Pradesh.',
    contentWidth
  );
  doc.text(intro, marginX, y);
  y += intro.length * 4 + 2;

  ABOUT_BULLETS.forEach((b) => {
    const lines = doc.splitTextToSize(`•  ${b}`, contentWidth - 4);
    doc.text(lines, marginX + 2, y);
    y += lines.length * 4 + 1;
  });

  // ==================== PAGE 2: TECHNICAL SPECS & COMMERCIAL OFFER ====================
  doc.addPage();
  y = 26;

  drawSectionHeading(
    '4. TECHNICAL SPECIFICATION',
    'Major Equipment, Structural Engineering & Balance of System'
  );
  autoTable(doc, {
    startY: y,
    margin: { left: marginX, right: marginX },
    theme: 'grid',
    headStyles: {
      fillColor: HEAD_FILL,
      textColor: TEXT_PRIMARY,
      fontStyle: 'bold',
      fontSize: 8.5,
      lineColor: BORDER_GRAY,
    },
    styles: {
      fontSize: 8.2,
      cellPadding: 2.3,
      textColor: TEXT_PRIMARY,
      lineColor: BORDER_GRAY,
      lineWidth: 0.25,
    },
    columnStyles: {
      0: { cellWidth: 46, fontStyle: 'bold', fillColor: SUBHEAD_FILL },
      1: { cellWidth: contentWidth - 46 },
    },
    head: [['Component Category', 'Detailed Technical Specification']],
    body: [
      [
        '4.1 Solar PV Modules',
        `${draft.panelBrand} ${draft.panelModel} — ${draft.panelWatts}Wp x ${draft.panelCount} Nos. (Total ${computed.capacityKw} kWp)`,
      ],
      ['4.2 On-Grid Inverter', draft.inverterSpec],
      [
        '4.3 AC / DC Protection Boxes',
        `${draft.acdbSpec}\n${draft.dcdbSpec}`,
      ],
      ['4.4 Mounting Structure', draft.structureDetails.join('\n')],
      ['4.5 Cables & Earthing', draft.cablesEarthingDetails.join('\n')],
      ['4.6 Civil Foundations', draft.civilWorkDetails.join('\n')],
    ],
  });
  y = getLastFinalY() + 6;

  drawSectionHeading('5. SERVICE, INSURANCE & WARRANTY');
  autoTable(doc, {
    startY: y,
    margin: { left: marginX, right: marginX },
    theme: 'grid',
    styles: {
      fontSize: 8.2,
      cellPadding: 2.3,
      textColor: TEXT_PRIMARY,
      lineColor: BORDER_GRAY,
      lineWidth: 0.25,
    },
    columnStyles: {
      0: { cellWidth: 46, fontStyle: 'bold', fillColor: SUBHEAD_FILL },
      1: { cellWidth: contentWidth - 46 },
    },
    body: [
      ['Preventive Service', draft.serviceCommitment],
      [
        'Natural Calamity Insurance',
        `${draft.insuranceBorneBy === 'Customer' ? 'Borne by customer' : 'Covered by company'} (annual ref. ${formatInrPlain(computed.insuranceRefAnnual)}) covering Fire, Storms, Hail, Earthquakes & Lightning.`,
      ],
      ['Solar Module Warranty', draft.panelWarranty],
      ['Inverter Warranty', draft.inverterWarranty],
    ],
  });
  y = getLastFinalY() + 6;

  drawSectionHeading(
    '6. COMMERCIAL OFFER & TAX BREAKDOWN',
    'Pricing Schedule, Blended GST & HSN Summary'
  );
  const commercialRows: Array<[string, string]> = [
    ['Base Rate per Watt', `${formatInrPlain(computed.ratePerWatt, 2)} / Watt`],
    ['Project Cost (Taxable Base Value)', formatInrPlain(computed.baseCost)],
    [
      `GST @ 5% on ${computed.bankCoveragePct}% Equipment / Bank Portion`,
      formatInrPlain(computed.gstAt5Pct),
    ],
    [
      `GST @ 18% on ${computed.individualPct}% Installation / Individual Portion`,
      formatInrPlain(computed.gstAt18Pct),
    ],
    [
      `Annual Insurance (${draft.insuranceBorneBy === 'Customer' ? 'Included in Total' : 'Company Covered Ref.'})`,
      draft.insuranceBorneBy === 'Customer'
        ? formatInrPlain(computed.insuranceAddedToCustomer)
        : `${formatInrPlain(computed.insuranceRefAnnual)} (Included)`,
    ],
    ['Grand Total (All-Inclusive Contract Value)', formatInrPlain(computed.grandTotal)],
    ['Amount in Words', computed.grandTotalWords],
  ];

  autoTable(doc, {
    startY: y,
    margin: { left: marginX, right: marginX },
    theme: 'grid',
    headStyles: {
      fillColor: HEAD_FILL,
      textColor: TEXT_PRIMARY,
      fontStyle: 'bold',
      fontSize: 8.5,
      lineColor: BORDER_GRAY,
    },
    styles: {
      fontSize: 8.3,
      cellPadding: 2.2,
      textColor: TEXT_PRIMARY,
      lineColor: BORDER_GRAY,
      lineWidth: 0.25,
    },
    columnStyles: {
      0: { cellWidth: contentWidth * 0.62, fontStyle: 'bold' },
      1: { cellWidth: contentWidth * 0.38, halign: 'right' },
    },
    head: [['Particulars', 'Amount (INR)']],
    body: commercialRows,
    didParseCell: (data) => {
      if (data.section === 'body' && data.row.index === 5) {
        data.cell.styles.fillColor = HEAD_FILL;
        data.cell.styles.fontStyle = 'bold';
      }
    },
  });
  y = getLastFinalY() + 5;

  const splitRows: Array<[string, string, string, string, string, string, string]> = [];
  if (computed.statutorySplit.hsn8541Pct > 0) {
    splitRows.push([
      `${computed.statutorySplit.hsn8541Label} (${computed.statutorySplit.hsn8541Pct}%)`,
      '8541',
      formatInrPlain(computed.statutorySplit.hsn8541Taxable, 2),
      formatInrPlain(computed.statutorySplit.hsn8541Cgst, 2),
      formatInrPlain(computed.statutorySplit.hsn8541Sgst, 2),
      '5%',
      formatInrPlain(computed.statutorySplit.hsn8541Total),
    ]);
  }
  if (computed.statutorySplit.hsn9954Pct > 0) {
    splitRows.push([
      `${computed.statutorySplit.hsn9954Label} (${computed.statutorySplit.hsn9954Pct}%)`,
      '9954',
      formatInrPlain(computed.statutorySplit.hsn9954Taxable, 2),
      formatInrPlain(computed.statutorySplit.hsn9954Cgst, 2),
      formatInrPlain(computed.statutorySplit.hsn9954Sgst, 2),
      '18%',
      formatInrPlain(computed.statutorySplit.hsn9954Total),
    ]);
  }
  splitRows.push([
    'Total Contract Value (After Tax)',
    '-',
    formatInrPlain(computed.statutorySplit.totalTaxable, 2),
    formatInrPlain(computed.statutorySplit.totalCgst, 2),
    formatInrPlain(computed.statutorySplit.totalSgst, 2),
    `${computed.effectiveGstPct.toFixed(1)}% eff.`,
    formatInrPlain(computed.grandTotal),
  ]);

  autoTable(doc, {
    startY: y,
    margin: { left: marginX, right: marginX },
    theme: 'grid',
    headStyles: {
      fillColor: HEAD_FILL,
      textColor: TEXT_PRIMARY,
      fontStyle: 'bold',
      fontSize: 7.5,
      lineColor: BORDER_GRAY,
    },
    styles: {
      fontSize: 7.5,
      cellPadding: 2,
      textColor: TEXT_PRIMARY,
      lineColor: BORDER_GRAY,
      lineWidth: 0.25,
    },
    head: [['Supply / Service Component', 'HSN/SAC', 'Taxable Value', 'CGST', 'SGST', 'Rate', 'Total']],
    body: splitRows,
  });

  // ==================== PAGE 3: T&Cs, ROI, CARBON, BANK & SIGNATORY ====================
  doc.addPage();
  y = 26;

  drawSectionHeading('7. TERMS & CONDITIONS');
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(...TEXT_BODY);
  draft.termsLines.forEach((line, idx) => {
    const wrapped = doc.splitTextToSize(`${idx + 1}.  ${line}`, contentWidth - 2);
    doc.text(wrapped, marginX + 1, y);
    y += wrapped.length * 4.2 + 1.2;
  });
  y += 6;

  drawSectionHeading(
    '8. BANK ACCOUNT DETAILS, TAX IDS & AUTHORIZATION',
    'For NEFT / RTGS / Cheque Remittance & Official Validation'
  );
  autoTable(doc, {
    startY: y,
    margin: { left: marginX, right: marginX },
    theme: 'grid',
    headStyles: {
      fillColor: HEAD_FILL,
      textColor: TEXT_PRIMARY,
      fontStyle: 'bold',
      fontSize: 8.3,
      lineColor: BORDER_GRAY,
    },
    styles: {
      fontSize: 8.2,
      cellPadding: 2.6,
      textColor: TEXT_PRIMARY,
      lineColor: BORDER_GRAY,
      lineWidth: 0.25,
    },
    columnStyles: {
      0: { cellWidth: contentWidth * 0.58 },
      1: { cellWidth: contentWidth * 0.42, halign: 'center', valign: 'bottom' },
    },
    head: [['Beneficiary Bank & Statutory Tax Details', 'Authorized Signatory']],
    body: [
      [
        `Beneficiary Account Name : ${draft.bankAccountName}\nBank Name : ${draft.bankName}\nBranch : ${draft.bankBranch}\nAccount Number : ${draft.bankAccountNo}\nIFSC Code : ${draft.bankIfsc}\nCompany GSTIN : ${COMPANY_INFO.gstin}   |   PAN : ${COMPANY_INFO.pan}\nRegistered State : ${COMPANY_INFO.stateName} (State Code: ${COMPANY_INFO.stateCode})`,
        `For ${COMPANY_INFO.legalEntity} (${COMPANY_INFO.name})\n\n\n_____________________________\n(${COMPANY_INFO.proprietor})\nProprietor`,
      ],
    ],
  });

  // Running Header & Footer with Logo on EVERY page of this quotation
  const endPage = doc.getNumberOfPages();
  const sectionPages = endPage - startPage + 1;
  for (let p = startPage; p <= endPage; p++) {
    doc.setPage(p);
    if (p > startPage) {
      if (logo?.dataUrl) {
        doc.addImage(logo.dataUrl, 'PNG', marginX, 7, 13, 11);
      }
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10);
      doc.setTextColor(...BRAND_NAVY);
      doc.text(COMPANY_INFO.name, marginX + 16, 11.5);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(...TEXT_MUTED);
      doc.text(
        `${COMPANY_INFO.legalEntity}  •  GSTIN: ${COMPANY_INFO.gstin}  •  PAN: ${COMPANY_INFO.pan}`,
        marginX + 16,
        15.8
      );
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      doc.setTextColor(...TEXT_BODY);
      doc.text(`Quotation: ${draft.quotationNo}`, pageWidth - marginX, 11.5, {
        align: 'right',
      });
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(...TEXT_MUTED);
      doc.text(
        `Date: ${formatQuotationDateDDMMYYYY(draft.quotationDate)}`,
        pageWidth - marginX,
        15.8,
        { align: 'right' }
      );
      doc.setDrawColor(...BORDER_GRAY);
      doc.setLineWidth(0.3);
      doc.line(marginX, 19.5, pageWidth - marginX, 19.5);
    }

    // Bottom footer on all pages (with small logo emblem)
    doc.setDrawColor(...BORDER_GRAY);
    doc.setLineWidth(0.3);
    doc.line(marginX, pageHeight - 13, pageWidth - marginX, pageHeight - 13);
    if (logo?.dataUrl) {
      doc.addImage(logo.dataUrl, 'PNG', marginX, pageHeight - 11.2, 6.5, 5.5);
    }
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(...TEXT_MUTED);
    doc.text(
      `Mobile: ${COMPANY_INFO.mobile}  •  ${COMPANY_INFO.email}  •  ${COMPANY_INFO.website}  •  GSTIN: ${COMPANY_INFO.gstin}`,
      marginX + 8.5,
      pageHeight - 7.5
    );
    doc.text(
      `Page ${p - startPage + 1} of ${sectionPages}`,
      pageWidth - marginX,
      pageHeight - 7.5,
      {
        align: 'right',
      }
    );
  }
}

export async function buildQuotationPdfPayload(
  draft: QuotationDraft,
  computed: QuotationComputed
): Promise<{ blob: Blob; filename: string }> {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });
  await appendQuotationToPdf(doc, draft, computed);
  return {
    blob: doc.output('blob'),
    filename: getQuotationFilename(draft, 'pdf'),
  };
}

export async function archiveQuotationPdfToCloud(
  draft: QuotationDraft,
  computed: QuotationComputed
): Promise<boolean> {
  const { blob, filename } = await buildQuotationPdfPayload(draft, computed);
  return archiveBlobToCloud({
    blob,
    filename,
    folder: 'quotations',
    branch: draft.branch,
    leadId: draft.leadId,
  });
}

export async function downloadQuotationPdf(
  draft: QuotationDraft,
  computed: QuotationComputed
): Promise<string> {
  const { blob, filename } = await buildQuotationPdfPayload(draft, computed);
  triggerBlobDownload(blob, filename);
  return filename;
}

const THIN_BORDER = {
  top: { style: BorderStyle.SINGLE, size: 4, color: 'CBD5E1' },
  bottom: { style: BorderStyle.SINGLE, size: 4, color: 'CBD5E1' },
  left: { style: BorderStyle.SINGLE, size: 4, color: 'CBD5E1' },
  right: { style: BorderStyle.SINGLE, size: 4, color: 'CBD5E1' },
};

const NO_BORDER = {
  top: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
  bottom: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
  left: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
  right: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
};

function makeCell(
  text: string,
  options?: {
    bold?: boolean;
    fill?: string;
    color?: string;
    align?: (typeof AlignmentType)[keyof typeof AlignmentType];
    widthPct?: number;
  }
): TableCell {
  return new TableCell({
    width: options?.widthPct
      ? { size: options.widthPct, type: WidthType.PERCENTAGE }
      : undefined,
    shading: options?.fill
      ? { type: ShadingType.SOLID, color: options.fill }
      : undefined,
    borders: THIN_BORDER,
    margins: { top: 80, bottom: 80, left: 120, right: 120 },
    children: text.split('\n').map(
      (line) =>
        new Paragraph({
          alignment: options?.align || AlignmentType.LEFT,
          spacing: { before: 20, after: 20 },
          children: [
            new TextRun({
              text: line,
              font: 'Calibri',
              size: 20,
              bold: options?.bold || false,
              color: options?.color || '1E293B',
            }),
          ],
        })
    ),
  });
}

function makeSectionHeader(title: string, subtitle?: string): Paragraph[] {
  const result: Paragraph[] = [
    new Paragraph({
      heading: HeadingLevel.HEADING_2,
      spacing: { before: 200, after: subtitle ? 30 : 90 },
      border: {
        bottom: { style: BorderStyle.SINGLE, size: 8, color: '334155' },
      },
      children: [
        new TextRun({
          text: title,
          font: 'Calibri',
          size: 23,
          bold: true,
          color: '0F172A',
        }),
      ],
    }),
  ];
  if (subtitle) {
    result.push(
      new Paragraph({
        spacing: { before: 0, after: 80 },
        children: [
          new TextRun({
            text: subtitle,
            font: 'Calibri',
            size: 18,
            bold: true,
            color: '64748B',
          }),
        ],
      })
    );
  }
  return result;
}

export async function buildQuotationDocxSection(
  draft: QuotationDraft,
  computed: QuotationComputed,
  headingLabel?: string
): Promise<ISectionOptions> {
  const logo = await fetchLogoBytes();

  const commercialRows: Array<[string, string]> = [
    ['Base Rate per Watt', `${formatInrSymbol(computed.ratePerWatt, 2)} / Watt`],
    ['Project Cost (Taxable Base Value)', formatInrSymbol(computed.baseCost)],
    [
      `GST @ 5% on ${computed.bankCoveragePct}% Equipment / Bank Portion`,
      formatInrSymbol(computed.gstAt5Pct),
    ],
    [
      `GST @ 18% on ${computed.individualPct}% Installation / Individual Portion`,
      formatInrSymbol(computed.gstAt18Pct),
    ],
    [
      `Annual Insurance (${draft.insuranceBorneBy === 'Customer' ? 'Customer Borne' : 'Company Covered Ref.'})`,
      draft.insuranceBorneBy === 'Customer'
        ? formatInrSymbol(computed.insuranceAddedToCustomer)
        : `${formatInrSymbol(computed.insuranceRefAnnual)} (Included)`,
    ],
    ['Grand Total (All-Inclusive Contract Value)', formatInrSymbol(computed.grandTotal)],
    ['Amount in Words', computed.grandTotalWords],
  ];

  const runningHeaderTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [
      new TableRow({
        children: [
          new TableCell({
            width: { size: 10, type: WidthType.PERCENTAGE },
            borders: NO_BORDER,
            children: [
              new Paragraph({
                children: logo?.bytes
                  ? [
                      new ImageRun({
                        data: logo.bytes,
                        type: 'png',
                        transformation: { width: 34, height: 29 },
                      }),
                    ]
                  : [],
              }),
            ],
          }),
          new TableCell({
            width: { size: 55, type: WidthType.PERCENTAGE },
            borders: NO_BORDER,
            children: [
              new Paragraph({
                children: [
                  new TextRun({
                    text: `${COMPANY_INFO.name}  •  ${COMPANY_INFO.legalEntity}`,
                    font: 'Calibri',
                    size: 18,
                    bold: true,
                    color: '034286',
                  }),
                ],
              }),
              new Paragraph({
                children: [
                  new TextRun({
                    text: `GSTIN: ${COMPANY_INFO.gstin}  |  PAN: ${COMPANY_INFO.pan}`,
                    font: 'Calibri',
                    size: 16,
                    color: '64748B',
                  }),
                ],
              }),
            ],
          }),
          new TableCell({
            width: { size: 35, type: WidthType.PERCENTAGE },
            borders: NO_BORDER,
            children: [
              new Paragraph({
                alignment: AlignmentType.RIGHT,
                children: [
                  new TextRun({
                    text: `Quotation: ${draft.quotationNo}`,
                    font: 'Calibri',
                    size: 17,
                    bold: true,
                    color: '334155',
                  }),
                ],
              }),
              new Paragraph({
                alignment: AlignmentType.RIGHT,
                children: [
                  new TextRun({
                    text: `Date: ${formatQuotationDateDDMMYYYY(draft.quotationDate)}`,
                    font: 'Calibri',
                    size: 16,
                    color: '64748B',
                  }),
                ],
              }),
            ],
          }),
        ],
      }),
    ],
  });

  const sectionChildren: (Paragraph | Table)[] = [
          ...(headingLabel
            ? [
                new Paragraph({
                  heading: HeadingLevel.HEADING_1,
                  spacing: { before: 0, after: 40 },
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
          // Centered Letterhead Block (Page 1)
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { before: 0, after: 80 },
            children: logo?.bytes
              ? [
                  new ImageRun({
                    data: logo.bytes,
                    type: 'png',
                    transformation: { width: 78, height: 64 },
                  }),
                ]
              : [],
          }),
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { before: 0, after: 40 },
            children: [
              new TextRun({
                text: COMPANY_INFO.name,
                font: 'Calibri',
                size: 38,
                bold: true,
                color: '034286',
              }),
            ],
          }),
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { before: 0, after: 40 },
            children: [
              new TextRun({
                text: COMPANY_INFO.tagline,
                font: 'Calibri',
                size: 20,
                bold: true,
                color: '334155',
              }),
            ],
          }),
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { before: 0, after: 40 },
            children: [
              new TextRun({
                text: COMPANY_INFO.address,
                font: 'Calibri',
                size: 18,
                color: '64748B',
              }),
            ],
          }),
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { before: 0, after: 40 },
            children: [
              new TextRun({
                text: `${COMPANY_INFO.legalEntity}  •  GSTIN: ${COMPANY_INFO.gstin}  •  PAN: ${COMPANY_INFO.pan}  •  State: ${COMPANY_INFO.stateName} (Code ${COMPANY_INFO.stateCode})`,
                font: 'Calibri',
                size: 18,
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
                size: 18,
                bold: true,
                color: '034286',
              }),
            ],
          }),

          // Clean Document Main Title (no solid green fill)
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { before: 120, after: 100 },
            children: [
              new TextRun({
                text: draft.proposalTitle,
                font: 'Calibri',
                size: 26,
                bold: true,
                color: '0F172A',
              }),
            ],
          }),
          new Paragraph({
            spacing: { before: 20, after: 140 },
            children: [
              new TextRun({
                text: `Quotation No: ${draft.quotationNo}     |     Date: ${formatQuotationDateDDMMYYYY(draft.quotationDate)}`,
                font: 'Calibri',
                size: 21,
                bold: true,
                color: '1E293B',
              }),
            ],
          }),

          ...makeSectionHeader('1. CUSTOMER & CONSUMER DETAILS'),
          new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            rows: [
              new TableRow({
                children: [
                  makeCell('Customer / Entity Name', {
                    bold: true,
                    fill: 'F8FAFC',
                    widthPct: 34,
                  }),
                  makeCell(draft.customerName || '-', {
                    bold: true,
                    widthPct: 66,
                  }),
                ],
              }),
              new TableRow({
                children: [
                  makeCell('Site Address', {
                    bold: true,
                    fill: 'F8FAFC',
                    widthPct: 34,
                  }),
                  makeCell(draft.address || '-', { widthPct: 66 }),
                ],
              }),
              new TableRow({
                children: [
                  makeCell('Contact Number', {
                    bold: true,
                    fill: 'F8FAFC',
                    widthPct: 34,
                  }),
                  makeCell(draft.contactNo || '-', { widthPct: 66 }),
                ],
              }),
              new TableRow({
                children: [
                  makeCell('Electricity Service Number', {
                    bold: true,
                    fill: 'F8FAFC',
                    widthPct: 34,
                  }),
                  makeCell(draft.serviceNo || 'To be updated', { widthPct: 66 }),
                ],
              }),
              new TableRow({
                children: [
                  makeCell('Category & Customer GSTIN', {
                    bold: true,
                    fill: 'F8FAFC',
                    widthPct: 34,
                  }),
                  makeCell(
                    `${draft.customerType}  |  GSTIN: ${draft.customerGstin || 'URP'}`,
                    { widthPct: 66 }
                  ),
                ],
              }),
            ],
          }),

          ...makeSectionHeader('2. SYSTEM OVERVIEW'),
          new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            rows: [
              new TableRow({
                children: [
                  makeCell('PROPOSED SYSTEM CAPACITY', {
                    bold: true,
                    fill: 'F1F5F9',
                    widthPct: 48,
                  }),
                  makeCell('ALL-INCLUSIVE CONTRACT VALUE', {
                    bold: true,
                    fill: 'F1F5F9',
                    widthPct: 52,
                  }),
                ],
              }),
              new TableRow({
                children: [
                  makeCell(
                    `${computed.capacityKw} kWp (${draft.panelCount} x ${draft.panelWatts}Wp ${draft.panelBrand})`,
                    { bold: true, widthPct: 48 }
                  ),
                  makeCell(
                    `${formatInrSymbol(computed.grandTotal)} (@ ${formatInrSymbol(computed.ratePerWatt, 2)}/Watt base + GST)`,
                    { bold: true, widthPct: 52 }
                  ),
                ],
              }),
            ],
          }),

          ...makeSectionHeader(
            '3. ABOUT GRACE SOLAR TECH',
            'Company Profile, Credentials & Regional Presence'
          ),
          ...ABOUT_BULLETS.map(
            (bullet) =>
              new Paragraph({
                spacing: { before: 35, after: 35 },
                children: [
                  new TextRun({
                    text: `•  ${bullet}`,
                    font: 'Calibri',
                    size: 19,
                    color: '334155',
                  }),
                ],
              })
          ),

          // PAGE BREAK FOR PAGE 2
          new Paragraph({ children: [new PageBreak()] }),

          ...makeSectionHeader(
            '4. TECHNICAL SPECIFICATION',
            'Major Equipment, Structural Engineering & Balance of System'
          ),
          new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            rows: [
              new TableRow({
                children: [
                  makeCell('Component Category', {
                    bold: true,
                    fill: 'F1F5F9',
                    widthPct: 32,
                  }),
                  makeCell('Detailed Technical Specification', {
                    bold: true,
                    fill: 'F1F5F9',
                    widthPct: 68,
                  }),
                ],
              }),
              new TableRow({
                children: [
                  makeCell('4.1 Solar PV Modules', {
                    bold: true,
                    fill: 'F8FAFC',
                    widthPct: 32,
                  }),
                  makeCell(
                    `${draft.panelBrand} ${draft.panelModel} — ${draft.panelWatts}Wp x ${draft.panelCount} Nos. (${computed.capacityKw} kWp)`,
                    { widthPct: 68 }
                  ),
                ],
              }),
              new TableRow({
                children: [
                  makeCell('4.2 Inverter', {
                    bold: true,
                    fill: 'F8FAFC',
                    widthPct: 32,
                  }),
                  makeCell(draft.inverterSpec, { widthPct: 68 }),
                ],
              }),
              new TableRow({
                children: [
                  makeCell('4.3 AC / DC Protection', {
                    bold: true,
                    fill: 'F8FAFC',
                    widthPct: 32,
                  }),
                  makeCell(`${draft.acdbSpec}\n${draft.dcdbSpec}`, {
                    widthPct: 68,
                  }),
                ],
              }),
              new TableRow({
                children: [
                  makeCell('4.4 Mounting Structure', {
                    bold: true,
                    fill: 'F8FAFC',
                    widthPct: 32,
                  }),
                  makeCell(draft.structureDetails.join('\n'), { widthPct: 68 }),
                ],
              }),
              new TableRow({
                children: [
                  makeCell('4.5 Cables & Earthing', {
                    bold: true,
                    fill: 'F8FAFC',
                    widthPct: 32,
                  }),
                  makeCell(draft.cablesEarthingDetails.join('\n'), {
                    widthPct: 68,
                  }),
                ],
              }),
              new TableRow({
                children: [
                  makeCell('4.6 Civil Foundations', {
                    bold: true,
                    fill: 'F8FAFC',
                    widthPct: 32,
                  }),
                  makeCell(draft.civilWorkDetails.join('\n'), { widthPct: 68 }),
                ],
              }),
            ],
          }),

          ...makeSectionHeader('5. SERVICE, INSURANCE & WARRANTY'),
          new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            rows: [
              new TableRow({
                children: [
                  makeCell('Preventive Service', {
                    bold: true,
                    fill: 'F8FAFC',
                    widthPct: 32,
                  }),
                  makeCell(draft.serviceCommitment, { widthPct: 68 }),
                ],
              }),
              new TableRow({
                children: [
                  makeCell('Natural Calamity Insurance', {
                    bold: true,
                    fill: 'F8FAFC',
                    widthPct: 32,
                  }),
                  makeCell(
                    `${draft.insuranceBorneBy === 'Customer' ? 'Borne by customer' : 'Company covered'} (annual ref. ${formatInrSymbol(computed.insuranceRefAnnual)}) for Fire, Storms, Hail Storms, Earthquakes & Lightning.`,
                    { widthPct: 68 }
                  ),
                ],
              }),
              new TableRow({
                children: [
                  makeCell('Panel Warranty', {
                    bold: true,
                    fill: 'F8FAFC',
                    widthPct: 32,
                  }),
                  makeCell(draft.panelWarranty, { widthPct: 68 }),
                ],
              }),
              new TableRow({
                children: [
                  makeCell('Inverter Warranty', {
                    bold: true,
                    fill: 'F8FAFC',
                    widthPct: 32,
                  }),
                  makeCell(draft.inverterWarranty, { widthPct: 68 }),
                ],
              }),
            ],
          }),

          ...makeSectionHeader(
            '6. COMMERCIAL OFFER & TAX BREAKDOWN',
            'Pricing Schedule, Blended GST & HSN Summary'
          ),
          new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            rows: [
              new TableRow({
                children: [
                  makeCell('Particulars', {
                    bold: true,
                    fill: 'F1F5F9',
                    widthPct: 65,
                  }),
                  makeCell('Amount (INR)', {
                    bold: true,
                    fill: 'F1F5F9',
                    align: AlignmentType.RIGHT,
                    widthPct: 35,
                  }),
                ],
              }),
              ...commercialRows.map(([label, val], idx) => {
                const isGrand = idx === 5;
                return new TableRow({
                  children: [
                    makeCell(label, {
                      bold: isGrand || idx >= 5,
                      fill: isGrand ? 'F1F5F9' : undefined,
                      widthPct: 65,
                    }),
                    makeCell(val, {
                      bold: isGrand || idx >= 5,
                      fill: isGrand ? 'F1F5F9' : undefined,
                      align: AlignmentType.RIGHT,
                      widthPct: 35,
                    }),
                  ],
                });
              }),
            ],
          }),

          // PAGE BREAK FOR PAGE 3
          new Paragraph({ children: [new PageBreak()] }),

          ...makeSectionHeader('7. TERMS & CONDITIONS'),
          ...draft.termsLines.map(
            (term, idx) =>
              new Paragraph({
                spacing: { before: 45, after: 45 },
                children: [
                  new TextRun({
                    text: `${idx + 1}.  ${term}`,
                    font: 'Calibri',
                    size: 20,
                    color: '1E293B',
                  }),
                ],
              })
          ),

          ...makeSectionHeader(
            '8. BANK ACCOUNT DETAILS, TAX IDS & AUTHORIZATION',
            'For NEFT / RTGS / Cheque Remittance & Official Validation'
          ),
          new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            rows: [
              new TableRow({
                children: [
                  makeCell('Beneficiary Bank & Tax Registration', {
                    bold: true,
                    fill: 'F1F5F9',
                    widthPct: 60,
                  }),
                  makeCell('Authorized Signatory', {
                    bold: true,
                    fill: 'F1F5F9',
                    align: AlignmentType.CENTER,
                    widthPct: 40,
                  }),
                ],
              }),
              new TableRow({
                children: [
                  makeCell(
                    `Beneficiary Account Name: ${draft.bankAccountName}\nName of the Bank: ${draft.bankName}\nBank Branch: ${draft.bankBranch}\nAccount Number: ${draft.bankAccountNo}\nIFSC Code: ${draft.bankIfsc}\nCompany GSTIN: ${COMPANY_INFO.gstin}\nCompany PAN: ${COMPANY_INFO.pan}   |   State: ${COMPANY_INFO.stateName} (Code ${COMPANY_INFO.stateCode})`,
                    { widthPct: 60 }
                  ),
                  makeCell(
                    `For ${COMPANY_INFO.legalEntity}\n(${COMPANY_INFO.name})\n\n\n___________________________\n(${COMPANY_INFO.proprietor})\nProprietor`,
                    { align: AlignmentType.CENTER, widthPct: 40 }
                  ),
                ],
              }),
            ],
          }),
  ];

  return {
    properties: {
      titlePage: true,
      page: {
        margin: { top: 720, bottom: 720, left: 820, right: 820 },
      },
    },
    headers: {
      first: new Header({ children: [] }),
      default: new Header({
        children: [
          runningHeaderTable,
          new Paragraph({
            border: {
              bottom: { style: BorderStyle.SINGLE, size: 6, color: 'CBD5E1' },
            },
            spacing: { before: 20, after: 120 },
            children: [],
          }),
        ],
      }),
    },
    footers: {
      default: new Footer({
        children: [
          new Paragraph({
            alignment: AlignmentType.CENTER,
            border: {
              top: { style: BorderStyle.SINGLE, size: 6, color: 'CBD5E1' },
            },
            spacing: { before: 80, after: 0 },
            children: [
              ...(logo?.bytes
                ? [
                    new ImageRun({
                      data: logo.bytes,
                      type: 'png',
                      transformation: { width: 16, height: 14 },
                    }),
                    new TextRun({ text: '  ', font: 'Calibri', size: 17 }),
                  ]
                : []),
              new TextRun({
                text: `Mobile: ${COMPANY_INFO.mobile}  •  ${COMPANY_INFO.email}  •  ${COMPANY_INFO.website}  •  GSTIN: ${COMPANY_INFO.gstin}  •  Page `,
                font: 'Calibri',
                size: 17,
                color: '64748B',
              }),
              new TextRun({
                children: [PageNumber.CURRENT],
                font: 'Calibri',
                size: 17,
                color: '64748B',
              }),
              new TextRun({
                text: ' of ',
                font: 'Calibri',
                size: 17,
                color: '64748B',
              }),
              new TextRun({
                children: [PageNumber.TOTAL_PAGES],
                font: 'Calibri',
                size: 17,
                color: '64748B',
              }),
            ],
          }),
        ],
      }),
    },
    children: sectionChildren,
  };
}

export async function downloadQuotationDocx(
  draft: QuotationDraft,
  computed: QuotationComputed
): Promise<string> {
  const section = await buildQuotationDocxSection(draft, computed);
  const docx = new Document({ sections: [section] });
  const filename = getQuotationFilename(draft, 'docx');
  const blob = await Packer.toBlob(docx);
  triggerBlobDownload(blob, filename);
  return filename;
}
