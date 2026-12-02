'use client';

import {
  AlignmentType,
  BorderStyle,
  Document,
  HeadingLevel,
  ImageRun,
  Packer,
  PageOrientation,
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
import { COMPANY_INFO } from './quotation-model';
import {
  formatInvoiceDateShort,
  type InvoiceComputed,
  type InvoiceDraft,
} from './invoice-model';

function sanitizeFileSegment(value: string): string {
  return value
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
}

export function getInvoiceFilename(
  draft: InvoiceDraft,
  ext: 'pdf' | 'docx'
): string {
  const no = sanitizeFileSegment(draft.invoiceNo || 'INV');
  const cust = sanitizeFileSegment(draft.customerName || 'Customer');
  return `TaxInvoice-${no}-${cust}.${ext}`;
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
    void archiveBlobToCloud({ blob, filename, folder: 'invoices' });
  }
}

function fmtNum(amount: number, decimals = 2): string {
  if (!Number.isFinite(amount)) return '0';
  return new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(amount);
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
    return { bytes, dataUrl: `data:image/png;base64,${btoa(binary)}` };
  } catch {
    return null;
  }
}

export async function appendInvoiceToPdf(
  doc: jsPDF,
  draft: InvoiceDraft,
  computed: InvoiceComputed,
  options?: { addNewPage?: boolean; bookmarkTitle?: string }
): Promise<void> {
  if (options?.addNewPage) {
    doc.addPage('a4', 'landscape');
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
  const marginX = 12;
  const contentWidth = pageWidth - marginX * 2;
  const logo = await fetchLogoBytes();

  const NAVY: [number, number, number] = [3, 66, 134];
  const RED_ADDR: [number, number, number] = [185, 28, 28];
  const DARK: [number, number, number] = [17, 24, 39];
  const BORDER: [number, number, number] = [30, 41, 59];
  const LIGHT_HEAD: [number, number, number] = [241, 245, 249];

  let y = 10;

  if (logo?.dataUrl) {
    doc.addImage(logo.dataUrl, 'PNG', marginX + 6, y, 18, 15);
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.setTextColor(...NAVY);
  doc.text(COMPANY_INFO.legalEntity, pageWidth / 2, y + 4.5, {
    align: 'center',
  });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(...RED_ADDR);
  doc.text(
    '20C-12-5/1, Konavari Veedhi, Opp PowerPeta',
    pageWidth / 2,
    y + 9,
    { align: 'center' }
  );
  doc.text(
    'Railway Station Road, Eluru District, A.P – 534002',
    pageWidth / 2,
    y + 13,
    { align: 'center' }
  );

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(...DARK);
  doc.text(`GSTIN: ${COMPANY_INFO.gstin}`, pageWidth - marginX, y + 9, {
    align: 'right',
  });
  doc.text(`PAN: ${COMPANY_INFO.pan}`, pageWidth - marginX, y + 13.5, {
    align: 'right',
  });

  y += 16.5;

  // TAX INVOICE Header Box
  doc.setDrawColor(...BORDER);
  doc.setLineWidth(0.4);
  doc.rect(marginX, y, contentWidth, 7.5);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(...DARK);
  doc.text('TAX INVOICE', pageWidth / 2, y + 5.2, { align: 'center' });
  y += 7.5;

  const getLastFinalY = () =>
    (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable
      ?.finalY ?? y;

  // Meta & Billed To Block
  autoTable(doc, {
    startY: y,
    margin: { left: marginX, right: marginX },
    theme: 'grid',
    styles: {
      fontSize: 7.8,
      cellPadding: 1.6,
      textColor: DARK,
      lineColor: BORDER,
      lineWidth: 0.25,
    },
    columnStyles: {
      0: { cellWidth: 34, fontStyle: 'bold' },
      1: { cellWidth: contentWidth * 0.45 - 34 },
      2: { cellWidth: 32, fontStyle: 'bold' },
      3: { cellWidth: contentWidth * 0.55 - 32 },
    },
    body: [
      [
        'Reverse Charge',
        `: ${draft.reverseCharge}`,
        'Copy Type',
        `: ${draft.copyLabel}`,
      ],
      [
        'Invoice No.',
        `: ${draft.invoiceNo}`,
        'Vehicle No.',
        `: ${draft.vehicleNo || '—'}`,
      ],
      [
        'Invoice Date',
        `: ${formatInvoiceDateShort(draft.invoiceDate)}`,
        'Service No.',
        `: ${draft.serviceNo || '—'}`,
      ],
      [
        'State',
        `: ${draft.stateName} (Code: ${draft.stateCode})`,
        'Structure',
        `: ${draft.structureSpec || '—'}`,
      ],
      [
        {
          content: 'Details of Service Receiver / Billed To:',
          colSpan: 4,
          styles: { fontStyle: 'bold', fillColor: LIGHT_HEAD },
        },
      ],
      ['Name', `: ${draft.customerName}`, 'GSTIN', `: ${draft.customerGstin || 'URP'}`],
      [
        'Address',
        `: ${draft.address}`,
        'Customer State',
        `: ${draft.customerState} (Code: ${draft.customerStateCode})`,
      ],
      ['Mobile', `: ${draft.mobile || '—'}`, 'Tax Regime', `: ${draft.taxType === 'IGST' ? 'IGST (Inter-State)' : 'CGST + SGST (Intra-State)'}`],
    ],
  });
  y = getLastFinalY() + 2.5;

  // Line Items Table
  const isIgst = draft.taxType === 'IGST';
  const headRow = isIgst
    ? [
        'S. No',
        'Name of Product / Service',
        'HSN SAC',
        'Qty',
        '% Contract',
        'Rate',
        'Amount',
        'Taxable Value',
        'IGST Rate',
        'IGST Amount',
        'Total',
      ]
    : [
        'S. No',
        'Name of Product / Service',
        'HSN SAC',
        'Qty',
        '% Contract',
        'Rate',
        'Amount',
        'Taxable Value',
        'CGST Rate',
        'CGST Amt',
        'SGST Rate',
        'SGST Amt',
        'Total',
      ];

  const bodyRows = computed.lines.map((line) =>
    isIgst
      ? [
          line.sNo,
          line.description,
          line.hsnSac,
          String(line.qty),
          `${line.contractPct}%`,
          fmtNum(line.rate, 0),
          fmtNum(line.amount, 0),
          fmtNum(line.taxableValue, 2),
          `${line.igstRate}%`,
          fmtNum(line.igstAmount, 2),
          fmtNum(line.lineTotal, 2),
        ]
      : [
          line.sNo,
          line.description,
          line.hsnSac,
          String(line.qty),
          `${line.contractPct}%`,
          fmtNum(line.rate, 0),
          fmtNum(line.amount, 0),
          fmtNum(line.taxableValue, 2),
          `${line.cgstRate}%`,
          fmtNum(line.cgstAmount, 2),
          `${line.sgstRate}%`,
          fmtNum(line.sgstAmount, 2),
          fmtNum(line.lineTotal, 2),
        ]
  );

  bodyRows.push(
    isIgst
      ? [
          '',
          'Total',
          '',
          String(computed.totalQty),
          `${computed.totalContractPct}%`,
          '',
          fmtNum(computed.totalAmountColumn, 0),
          fmtNum(computed.totalAmountBeforeTax, 2),
          '',
          fmtNum(computed.addIgst, 2),
          `Rs. ${fmtNum(computed.totalAmountAfterTax, 2)}`,
        ]
      : [
          '',
          'Total',
          '',
          String(computed.totalQty),
          `${computed.totalContractPct}%`,
          '',
          fmtNum(computed.totalAmountColumn, 0),
          fmtNum(computed.totalAmountBeforeTax, 2),
          '',
          fmtNum(computed.addCgst, 2),
          '',
          fmtNum(computed.addSgst, 2),
          `Rs. ${fmtNum(computed.totalAmountAfterTax, 2)}`,
        ]
  );

  autoTable(doc, {
    startY: y,
    margin: { left: marginX, right: marginX },
    theme: 'grid',
    headStyles: {
      fillColor: LIGHT_HEAD,
      textColor: DARK,
      fontStyle: 'bold',
      fontSize: 7.5,
      lineColor: BORDER,
      lineWidth: 0.25,
      halign: 'center',
    },
    styles: {
      fontSize: 7.8,
      cellPadding: 2,
      textColor: DARK,
      lineColor: BORDER,
      lineWidth: 0.25,
    },
    columnStyles: isIgst
      ? {
          0: { halign: 'center', cellWidth: 10 },
          1: { cellWidth: 66 },
          2: { halign: 'center', cellWidth: 18 },
          3: { halign: 'center', cellWidth: 11 },
          4: { halign: 'center', cellWidth: 18 },
          5: { halign: 'right' },
          6: { halign: 'right' },
          7: { halign: 'right' },
          8: { halign: 'center' },
          9: { halign: 'right' },
          10: { halign: 'right', fontStyle: 'bold' },
        }
      : {
          0: { halign: 'center', cellWidth: 9 },
          1: { cellWidth: 52 },
          2: { halign: 'center', cellWidth: 16 },
          3: { halign: 'center', cellWidth: 10 },
          4: { halign: 'center', cellWidth: 16 },
          5: { halign: 'right' },
          6: { halign: 'right' },
          7: { halign: 'right' },
          8: { halign: 'center' },
          9: { halign: 'right' },
          10: { halign: 'center' },
          11: { halign: 'right' },
          12: { halign: 'right', fontStyle: 'bold' },
        },
    head: [headRow],
    body: bodyRows,
    didParseCell: (data) => {
      if (data.section === 'body' && data.row.index === bodyRows.length - 1) {
        data.cell.styles.fontStyle = 'bold';
        data.cell.styles.fillColor = LIGHT_HEAD;
      }
    },
  });
  y = getLastFinalY() + 2.5;

  // Summary, Bank Details, Tax Stack & Signatory Grid
  autoTable(doc, {
    startY: y,
    margin: { left: marginX, right: marginX },
    theme: 'grid',
    styles: {
      fontSize: 7.8,
      cellPadding: 1.8,
      textColor: DARK,
      lineColor: BORDER,
      lineWidth: 0.25,
    },
    columnStyles: {
      0: { cellWidth: contentWidth * 0.62 },
      1: { cellWidth: contentWidth * 0.24, fontStyle: 'bold' },
      2: { cellWidth: contentWidth * 0.14, halign: 'right', fontStyle: 'bold' },
    },
    body: [
      [
        {
          content: computed.amountInWords,
          rowSpan: 2,
          styles: { fontStyle: 'bold', halign: 'center', valign: 'middle' },
        },
        'Total Amount Before Tax',
        fmtNum(computed.totalAmountBeforeTax, 2),
      ],
      [
        isIgst ? 'Add : IGST' : 'Add : CGST',
        fmtNum(isIgst ? computed.addIgst : computed.addCgst, 2),
      ],
      [
        `• Bank Details : ${draft.bankBranchLine}\n• Name of The Account : ${draft.bankAccountName}\n• Bank A/C No : ${draft.bankAccountNo}\n• Bank IFSC : ${draft.bankIfsc}`,
        {
          content: `${isIgst ? 'Tax Regime : IGST' : 'Add : SGST'}\nTax Amount : GST\nTotal Amount After Tax\nGST Payable on Reverse Charge`,
          styles: { fontStyle: 'bold' },
        },
        {
          content: `${isIgst ? '' : `${fmtNum(computed.addSgst, 2)}`}\n${fmtNum(computed.taxAmountGst, 2)}\n${fmtNum(computed.totalAmountAfterTax, 0)}\n${draft.reverseCharge}`,
          styles: { halign: 'right', fontStyle: 'bold' },
        },
      ],
      [
        'Certified that the particulars given above are true and correct.',
        {
          content: `For Grace Home Needs\n\n\n(${COMPANY_INFO.proprietor})\nProprietor`,
          colSpan: 2,
          styles: { halign: 'center', fontStyle: 'bold' },
        },
      ],
    ],
  });
}

export async function buildInvoicePdfPayload(
  draft: InvoiceDraft,
  computed: InvoiceComputed
): Promise<{ blob: Blob; filename: string }> {
  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a4',
  });
  await appendInvoiceToPdf(doc, draft, computed);
  return {
    blob: doc.output('blob'),
    filename: getInvoiceFilename(draft, 'pdf'),
  };
}

export async function archiveInvoicePdfToCloud(
  draft: InvoiceDraft,
  computed: InvoiceComputed
): Promise<boolean> {
  const { blob, filename } = await buildInvoicePdfPayload(draft, computed);
  return archiveBlobToCloud({ blob, filename, folder: 'invoices' });
}

export async function downloadInvoicePdf(
  draft: InvoiceDraft,
  computed: InvoiceComputed
): Promise<string> {
  const { blob, filename } = await buildInvoicePdfPayload(draft, computed);
  triggerBlobDownload(blob, filename);
  return filename;
}

const THIN_BORDER = {
  top: { style: BorderStyle.SINGLE, size: 6, color: '1E293B' },
  bottom: { style: BorderStyle.SINGLE, size: 6, color: '1E293B' },
  left: { style: BorderStyle.SINGLE, size: 6, color: '1E293B' },
  right: { style: BorderStyle.SINGLE, size: 6, color: '1E293B' },
};

function invCell(
  text: string,
  options?: {
    bold?: boolean;
    fill?: string;
    color?: string;
    align?: (typeof AlignmentType)[keyof typeof AlignmentType];
    colSpan?: number;
    widthPct?: number;
    size?: number;
  }
): TableCell {
  return new TableCell({
    columnSpan: options?.colSpan,
    width: options?.widthPct
      ? { size: options.widthPct, type: WidthType.PERCENTAGE }
      : undefined,
    shading: options?.fill
      ? { type: ShadingType.SOLID, color: options.fill }
      : undefined,
    borders: THIN_BORDER,
    margins: { top: 55, bottom: 55, left: 85, right: 85 },
    children: text.split('\n').map(
      (line) =>
        new Paragraph({
          alignment: options?.align || AlignmentType.LEFT,
          spacing: { before: 15, after: 15 },
          children: [
            new TextRun({
              text: line,
              font: 'Calibri',
              size: options?.size ?? 18,
              bold: options?.bold || false,
              color: options?.color || '111827',
            }),
          ],
        })
    ),
  });
}

export async function buildInvoiceDocxSection(
  draft: InvoiceDraft,
  computed: InvoiceComputed,
  headingLabel?: string
): Promise<ISectionOptions> {
  const logo = await fetchLogoBytes();
  const isIgst = draft.taxType === 'IGST';

  const tableHeaders = isIgst
    ? [
        'S.No',
        'Name of Product / Service',
        'HSN SAC',
        'Qty',
        '% Contract',
        'Rate',
        'Amount',
        'Taxable Value',
        'IGST %',
        'IGST Amt',
        'Total',
      ]
    : [
        'S.No',
        'Name of Product / Service',
        'HSN SAC',
        'Qty',
        '% Contract',
        'Rate',
        'Amount',
        'Taxable Value',
        'CGST %',
        'CGST Amt',
        'SGST %',
        'SGST Amt',
        'Total',
      ];

  return {
    properties: {
      page: {
        size: { orientation: PageOrientation.LANDSCAPE },
        margin: { top: 540, bottom: 540, left: 620, right: 620 },
      },
    },
    children: [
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
      new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { before: 0, after: 40 },
            children: logo?.bytes
              ? [
                  new ImageRun({
                    data: logo.bytes,
                    type: 'png',
                    transformation: { width: 54, height: 45 },
                  }),
                ]
              : [],
          }),
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { before: 0, after: 20 },
            children: [
              new TextRun({
                text: COMPANY_INFO.legalEntity,
                font: 'Calibri',
                size: 32,
                bold: true,
                color: '034286',
              }),
            ],
          }),
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { before: 0, after: 20 },
            children: [
              new TextRun({
                text: '20C-12-5/1, Konavari Veedhi, Opp PowerPeta Railway Station Road, Eluru District, A.P – 534002',
                font: 'Calibri',
                size: 18,
                bold: true,
                color: 'B91C1C',
              }),
            ],
          }),
          new Paragraph({
            alignment: AlignmentType.RIGHT,
            spacing: { before: 0, after: 60 },
            children: [
              new TextRun({
                text: `GSTIN: ${COMPANY_INFO.gstin}   |   PAN: ${COMPANY_INFO.pan}`,
                font: 'Calibri',
                size: 18,
                bold: true,
                color: '111827',
              }),
            ],
          }),

          new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            rows: [
              new TableRow({
                children: [
                  invCell('TAX INVOICE', {
                    bold: true,
                    align: AlignmentType.CENTER,
                    colSpan: 4,
                    size: 24,
                  }),
                ],
              }),
              new TableRow({
                children: [
                  invCell('Reverse Charge', { bold: true, widthPct: 18 }),
                  invCell(`: ${draft.reverseCharge}`, { widthPct: 32 }),
                  invCell('Copy', { bold: true, widthPct: 18 }),
                  invCell(`: ${draft.copyLabel}`, { widthPct: 32 }),
                ],
              }),
              new TableRow({
                children: [
                  invCell('Invoice No.', { bold: true, widthPct: 18 }),
                  invCell(`: ${draft.invoiceNo}`, { bold: true, widthPct: 32 }),
                  invCell('Vehicle No.', { bold: true, widthPct: 18 }),
                  invCell(`: ${draft.vehicleNo || '—'}`, { widthPct: 32 }),
                ],
              }),
              new TableRow({
                children: [
                  invCell('Invoice Date', { bold: true, widthPct: 18 }),
                  invCell(`: ${formatInvoiceDateShort(draft.invoiceDate)}`, {
                    widthPct: 32,
                  }),
                  invCell('Service No.', { bold: true, widthPct: 18 }),
                  invCell(`: ${draft.serviceNo || '—'}`, { widthPct: 32 }),
                ],
              }),
              new TableRow({
                children: [
                  invCell('State & Code', { bold: true, widthPct: 18 }),
                  invCell(`: ${draft.stateName} (Code: ${draft.stateCode})`, {
                    widthPct: 32,
                  }),
                  invCell('Structure', { bold: true, widthPct: 18 }),
                  invCell(`: ${draft.structureSpec || '—'}`, { widthPct: 32 }),
                ],
              }),
              new TableRow({
                children: [
                  invCell('Details of Service Receiver / Billed To:', {
                    bold: true,
                    fill: 'F1F5F9',
                    colSpan: 4,
                  }),
                ],
              }),
              new TableRow({
                children: [
                  invCell('Name', { bold: true, widthPct: 18 }),
                  invCell(`: ${draft.customerName}`, { bold: true, widthPct: 32 }),
                  invCell('GSTIN', { bold: true, widthPct: 18 }),
                  invCell(`: ${draft.customerGstin || 'URP'}`, { widthPct: 32 }),
                ],
              }),
              new TableRow({
                children: [
                  invCell('Address', { bold: true, widthPct: 18 }),
                  invCell(`: ${draft.address}`, { widthPct: 32 }),
                  invCell('Receiver State', { bold: true, widthPct: 18 }),
                  invCell(
                    `: ${draft.customerState} (Code: ${draft.customerStateCode})`,
                    { widthPct: 32 }
                  ),
                ],
              }),
              new TableRow({
                children: [
                  invCell('Mobile', { bold: true, widthPct: 18 }),
                  invCell(`: ${draft.mobile || '—'}`, { widthPct: 32 }),
                  invCell('Tax Type', { bold: true, widthPct: 18 }),
                  invCell(
                    `: ${isIgst ? 'IGST' : 'CGST + SGST'}`,
                    { widthPct: 32 }
                  ),
                ],
              }),
            ],
          }),

          new Paragraph({ spacing: { before: 80, after: 40 }, children: [] }),

          new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            rows: [
              new TableRow({
                children: tableHeaders.map((h) =>
                  invCell(h, {
                    bold: true,
                    fill: 'F1F5F9',
                    align: AlignmentType.CENTER,
                    size: 16,
                  })
                ),
              }),
              ...computed.lines.map(
                (line) =>
                  new TableRow({
                    children: (
                      isIgst
                        ? [
                            line.sNo,
                            line.description,
                            line.hsnSac,
                            String(line.qty),
                            `${line.contractPct}%`,
                            fmtNum(line.rate, 0),
                            fmtNum(line.amount, 0),
                            fmtNum(line.taxableValue, 2),
                            `${line.igstRate}%`,
                            fmtNum(line.igstAmount, 2),
                            fmtNum(line.lineTotal, 2),
                          ]
                        : [
                            line.sNo,
                            line.description,
                            line.hsnSac,
                            String(line.qty),
                            `${line.contractPct}%`,
                            fmtNum(line.rate, 0),
                            fmtNum(line.amount, 0),
                            fmtNum(line.taxableValue, 2),
                            `${line.cgstRate}%`,
                            fmtNum(line.cgstAmount, 2),
                            `${line.sgstRate}%`,
                            fmtNum(line.sgstAmount, 2),
                            fmtNum(line.lineTotal, 2),
                          ]
                    ).map((val, cIdx) =>
                      invCell(val, {
                        size: 17,
                        align:
                          cIdx === 1
                            ? AlignmentType.LEFT
                            : cIdx >= 5 && cIdx !== 8 && cIdx !== 10
                            ? AlignmentType.RIGHT
                            : AlignmentType.CENTER,
                      })
                    ),
                  })
              ),
              new TableRow({
                children: (
                  isIgst
                    ? [
                        '',
                        'Total',
                        '',
                        String(computed.totalQty),
                        `${computed.totalContractPct}%`,
                        '',
                        fmtNum(computed.totalAmountColumn, 0),
                        fmtNum(computed.totalAmountBeforeTax, 2),
                        '',
                        fmtNum(computed.addIgst, 2),
                        `₹ ${fmtNum(computed.totalAmountAfterTax, 2)}`,
                      ]
                    : [
                        '',
                        'Total',
                        '',
                        String(computed.totalQty),
                        `${computed.totalContractPct}%`,
                        '',
                        fmtNum(computed.totalAmountColumn, 0),
                        fmtNum(computed.totalAmountBeforeTax, 2),
                        '',
                        fmtNum(computed.addCgst, 2),
                        '',
                        fmtNum(computed.addSgst, 2),
                        `₹ ${fmtNum(computed.totalAmountAfterTax, 2)}`,
                      ]
                ).map((val, cIdx) =>
                  invCell(val, {
                    bold: true,
                    fill: 'F1F5F9',
                    size: 17,
                    align:
                      cIdx === 1
                        ? AlignmentType.LEFT
                        : cIdx >= 5 && cIdx !== 8 && cIdx !== 10
                        ? AlignmentType.RIGHT
                        : AlignmentType.CENTER,
                  })
                ),
              }),
            ],
          }),

          new Paragraph({ spacing: { before: 80, after: 40 }, children: [] }),

          new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            rows: [
              new TableRow({
                children: [
                  invCell(computed.amountInWords, {
                    bold: true,
                    align: AlignmentType.CENTER,
                    widthPct: 58,
                  }),
                  invCell('Total Amount Before Tax', { bold: true, widthPct: 24 }),
                  invCell(fmtNum(computed.totalAmountBeforeTax, 2), {
                    bold: true,
                    align: AlignmentType.RIGHT,
                    widthPct: 18,
                  }),
                ],
              }),
              new TableRow({
                children: [
                  invCell(
                    `• Bank Details : ${draft.bankBranchLine}\n• Name of The Account : ${draft.bankAccountName}\n• Bank A/C No : ${draft.bankAccountNo}\n• Bank IFSC : ${draft.bankIfsc}`,
                    { bold: true, widthPct: 58, size: 17 }
                  ),
                  invCell(
                    isIgst
                      ? 'Add : IGST\nTax Amount : GST\nTotal Amount After Tax\nGST Payable on Reverse Charge'
                      : 'Add : CGST\nAdd : SGST\nTax Amount : GST\nTotal Amount After Tax\nGST Payable on Reverse Charge',
                    { bold: true, widthPct: 24, size: 17 }
                  ),
                  invCell(
                    isIgst
                      ? `${fmtNum(computed.addIgst, 2)}\n${fmtNum(computed.taxAmountGst, 2)}\n${fmtNum(computed.totalAmountAfterTax, 0)}\n${draft.reverseCharge}`
                      : `${fmtNum(computed.addCgst, 2)}\n${fmtNum(computed.addSgst, 2)}\n${fmtNum(computed.taxAmountGst, 2)}\n${fmtNum(computed.totalAmountAfterTax, 0)}\n${draft.reverseCharge}`,
                    {
                      bold: true,
                      align: AlignmentType.RIGHT,
                      widthPct: 18,
                      size: 17,
                    }
                  ),
                ],
              }),
              new TableRow({
                children: [
                  invCell(
                    'Certified that the particulars given above are true and correct.',
                    { widthPct: 58 }
                  ),
                  invCell(
                    `For Grace Home Needs\n\n(${COMPANY_INFO.proprietor})\nProprietor`,
                    { bold: true, align: AlignmentType.CENTER, colSpan: 2 }
                  ),
                ],
              }),
            ],
          }),
        ],
      };
}

export async function downloadInvoiceDocx(
  draft: InvoiceDraft,
  computed: InvoiceComputed
): Promise<string> {
  const section = await buildInvoiceDocxSection(draft, computed);
  const docx = new Document({ sections: [section] });
  const filename = getInvoiceFilename(draft, 'docx');
  const blob = await Packer.toBlob(docx);
  triggerBlobDownload(blob, filename);
  return filename;
}
