'use client';

import {
  AlignmentType,
  BorderStyle,
  Document,
  HeadingLevel,
  Packer,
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
import {
  appendQuotationToPdf,
  buildQuotationDocxSection,
} from './quotation-exporters';
import { COMPANY_INFO } from './quotation-model';
import {
  appendInvoiceToPdf,
  buildInvoiceDocxSection,
} from './invoice-exporters';
import {
  appendAnnexureToPdf,
  buildAnnexureDocxSection,
} from './annexure-exporters';
import type { CompiledCustomerPackage } from '../utils/excel-exporter';
import { archiveBlobToCloud } from '../cloud/client-files';

export type BookDocFilter =
  | 'all_5'
  | 'invoices'
  | 'quotations'
  | 'annexures'
  | 'a1'
  | 'a2'
  | 'a3';

export type BookArrangeMode = 'by_customer' | 'by_doc_type';

export type SubDocKind = 'quotation' | 'invoice' | 'A1' | 'A2' | 'A3';

export interface CompiledSubDocEntry {
  id: string;
  pkg: CompiledCustomerPackage;
  kind: SubDocKind;
  subTabTitle: string;
  docTitle: string;
  refNo: string;
}

const DOC_KIND_ORDER: Record<BookDocFilter, SubDocKind[]> = {
  all_5: ['A1', 'A2', 'A3', 'invoice', 'quotation'],
  invoices: ['invoice'],
  quotations: ['quotation'],
  annexures: ['A1', 'A2', 'A3'],
  a1: ['A1'],
  a2: ['A2'],
  a3: ['A3'],
};

const KIND_LABELS: Record<SubDocKind, string> = {
  quotation: 'Quotation',
  invoice: 'Tax Invoice',
  A1: 'Annexure 1 (Synchronisation)',
  A2: 'Annexure 2 (Completion & Test)',
  A3: 'Annexure 3 (DCR Undertaking)',
};

const KIND_SHORT: Record<SubDocKind, string> = {
  quotation: 'Quotation',
  invoice: 'Invoice',
  A1: 'Annexure 1',
  A2: 'Annexure 2',
  A3: 'Annexure 3',
};

export function buildCompiledBookEntries(
  packages: CompiledCustomerPackage[],
  filter: BookDocFilter,
  arrange: BookArrangeMode
): CompiledSubDocEntry[] {
  const kinds = DOC_KIND_ORDER[filter];
  const entries: CompiledSubDocEntry[] = [];

  const pushEntry = (pkg: CompiledCustomerPackage, kind: SubDocKind) => {
    const refNo =
      kind === 'quotation'
        ? pkg.quotationDraft.quotationNo
        : kind === 'invoice'
        ? `INV-${pkg.invoiceDraft.invoiceNo}`
        : pkg.annexureDraft.discomRegNo || pkg.lead?.id || pkg.payment.leadId;
    entries.push({
      id: `${pkg.payment.id}__${kind}`,
      pkg,
      kind,
      subTabTitle: `${pkg.payment.customerName} — ${KIND_SHORT[kind]}`,
      docTitle: `${KIND_LABELS[kind]} · ${pkg.payment.customerName}`,
      refNo,
    });
  };

  if (arrange === 'by_doc_type') {
    for (const kind of kinds) {
      for (const pkg of packages) {
        pushEntry(pkg, kind);
      }
    }
  } else {
    // Customer-first order: Quotation -> Tax Invoice -> A1 -> A2 -> A3
    const custOrder: SubDocKind[] = ['quotation', 'invoice', 'A1', 'A2', 'A3'].filter(
      (k): k is SubDocKind => kinds.includes(k as SubDocKind)
    );
    for (const pkg of packages) {
      for (const kind of custOrder) {
        pushEntry(pkg, kind);
      }
    }
  }

  return entries;
}

function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1200);
  if (typeof window !== 'undefined') {
    void archiveBlobToCloud({ blob, filename, folder: 'compiled-books' });
  }
}

function getBookFilePrefix(filter: BookDocFilter): string {
  const map: Record<BookDocFilter, string> = {
    all_5: 'Grace-Solar-All-5-Docs-Book',
    invoices: 'Grace-Solar-Tax-Invoices-Book',
    quotations: 'Grace-Solar-Quotations-Book',
    annexures: 'Grace-Solar-Annexures-A1-A2-A3-Book',
    a1: 'Grace-Solar-Annexure-1-Book',
    a2: 'Grace-Solar-Annexure-2-Book',
    a3: 'Grace-Solar-Annexure-3-Book',
  };
  return map[filter];
}

const THIN_BORDER = {
  top: { style: BorderStyle.SINGLE, size: 6, color: 'CBD5E1' },
  bottom: { style: BorderStyle.SINGLE, size: 6, color: 'CBD5E1' },
  left: { style: BorderStyle.SINGLE, size: 6, color: 'CBD5E1' },
  right: { style: BorderStyle.SINGLE, size: 6, color: 'CBD5E1' },
};

function idxCell(text: string, bold = false, fill?: string): TableCell {
  return new TableCell({
    borders: THIN_BORDER,
    shading: fill ? { type: ShadingType.SOLID, color: fill } : undefined,
    margins: { top: 60, bottom: 60, left: 100, right: 100 },
    children: [
      new Paragraph({
        spacing: { before: 15, after: 15 },
        children: [
          new TextRun({
            text,
            font: 'Calibri',
            size: 18,
            bold,
            color: '0F172A',
          }),
        ],
      }),
    ],
  });
}

export async function downloadCompiledBookDocx(params: {
  entries: CompiledSubDocEntry[];
  filter: BookDocFilter;
  periodLabel: string;
  branchLabel: string;
}): Promise<string> {
  const { entries, filter, periodLabel, branchLabel } = params;

  const coverSection: ISectionOptions = {
    properties: {
      page: { margin: { top: 720, bottom: 720, left: 820, right: 820 } },
    },
    children: [
      new Paragraph({
        heading: HeadingLevel.HEADING_1,
        alignment: AlignmentType.CENTER,
        spacing: { after: 80 },
        children: [
          new TextRun({
            text: `${COMPANY_INFO.name} (${COMPANY_INFO.legalEntity})`,
            font: 'Calibri',
            size: 32,
            bold: true,
            color: '034286',
          }),
        ],
      }),
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { after: 180 },
        children: [
          new TextRun({
            text: `Compiled Document Book — ${periodLabel} · ${branchLabel} (${entries.length} Sub-Documents)`,
            font: 'Calibri',
            size: 22,
            bold: true,
            color: '334155',
          }),
        ],
      }),
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        rows: [
          new TableRow({
            children: [
              idxCell('Sub-Doc #', true, 'F1F5F9'),
              idxCell('Customer Name', true, 'F1F5F9'),
              idxCell('Document Type', true, 'F1F5F9'),
              idxCell('Branch', true, 'F1F5F9'),
              idxCell('Ref / Doc No.', true, 'F1F5F9'),
              idxCell('Capacity (kW)', true, 'F1F5F9'),
            ],
          }),
          ...entries.map(
            (e, idx) =>
              new TableRow({
                children: [
                  idxCell(`Sub-Tab ${idx + 1}`, true),
                  idxCell(e.pkg.payment.customerName, true),
                  idxCell(KIND_LABELS[e.kind]),
                  idxCell(e.pkg.payment.branch),
                  idxCell(e.refNo || '—'),
                  idxCell(`${e.pkg.quotationComputed.capacityKw} kW`),
                ],
              })
          ),
        ],
      }),
    ],
  };

  const docSections: ISectionOptions[] = [];
  for (let i = 0; i < entries.length; i++) {
    const entry = entries[i];
    const headingText = `Sub-Tab ${i + 1}: ${entry.subTabTitle}`;
    if (entry.kind === 'quotation') {
      docSections.push(
        await buildQuotationDocxSection(
          entry.pkg.quotationDraft,
          entry.pkg.quotationComputed,
          headingText
        )
      );
    } else if (entry.kind === 'invoice') {
      docSections.push(
        await buildInvoiceDocxSection(
          entry.pkg.invoiceDraft,
          entry.pkg.invoiceComputed,
          headingText
        )
      );
    } else {
      docSections.push(
        await buildAnnexureDocxSection(
          entry.kind,
          entry.pkg.annexureDraft,
          headingText
        )
      );
    }
  }

  const docx = new Document({
    sections: [coverSection, ...docSections],
  });
  const blob = await Packer.toBlob(docx);
  const cleanPeriod = periodLabel.replace(/[^a-zA-Z0-9_-]+/g, '-');
  const cleanBranch = branchLabel.replace(/[^a-zA-Z0-9_-]+/g, '-');
  const filename = `${getBookFilePrefix(filter)}-${cleanPeriod}-${cleanBranch}.docx`;
  triggerBlobDownload(blob, filename);
  return filename;
}

export async function downloadCompiledBookPdf(params: {
  entries: CompiledSubDocEntry[];
  filter: BookDocFilter;
  periodLabel: string;
  branchLabel: string;
}): Promise<string> {
  const { entries, filter, periodLabel, branchLabel } = params;
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });
  const pageWidth = doc.internal.pageSize.getWidth();

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.setTextColor(3, 66, 134);
  doc.text(`${COMPANY_INFO.name} (${COMPANY_INFO.legalEntity})`, pageWidth / 2, 16, {
    align: 'center',
  });
  doc.setFontSize(11);
  doc.setTextColor(30, 41, 59);
  doc.text(
    `Compiled Document Book — ${periodLabel} · ${branchLabel} (${entries.length} Sub-Documents)`,
    pageWidth / 2,
    23,
    { align: 'center' }
  );

  autoTable(doc, {
    startY: 29,
    margin: { left: 14, right: 14 },
    theme: 'grid',
    styles: { fontSize: 8.2, cellPadding: 2, textColor: [17, 24, 39] },
    headStyles: { fillColor: [241, 245, 249], textColor: [15, 23, 42], fontStyle: 'bold' },
    head: [['Sub-Doc #', 'Customer Name', 'Document Type', 'Branch', 'Ref / No.', 'kW']],
    body: entries.map((e, i) => [
      `Sub-Tab ${i + 1}`,
      e.pkg.payment.customerName,
      KIND_LABELS[e.kind],
      e.pkg.payment.branch,
      e.refNo || '—',
      `${e.pkg.quotationComputed.capacityKw} kW`,
    ]),
  });

  for (let i = 0; i < entries.length; i++) {
    const entry = entries[i];
    const bookmark = `Sub-Tab ${i + 1}: ${entry.subTabTitle}`;
    if (entry.kind === 'quotation') {
      await appendQuotationToPdf(
        doc,
        entry.pkg.quotationDraft,
        entry.pkg.quotationComputed,
        { addNewPage: true, bookmarkTitle: bookmark }
      );
    } else if (entry.kind === 'invoice') {
      await appendInvoiceToPdf(
        doc,
        entry.pkg.invoiceDraft,
        entry.pkg.invoiceComputed,
        { addNewPage: true, bookmarkTitle: bookmark }
      );
    } else {
      await appendAnnexureToPdf(doc, entry.kind, entry.pkg.annexureDraft, {
        addNewPage: true,
        bookmarkTitle: bookmark,
      });
    }
  }

  const cleanPeriod = periodLabel.replace(/[^a-zA-Z0-9_-]+/g, '-');
  const cleanBranch = branchLabel.replace(/[^a-zA-Z0-9_-]+/g, '-');
  const filename = `${getBookFilePrefix(filter)}-${cleanPeriod}-${cleanBranch}.pdf`;
  triggerBlobDownload(doc.output('blob'), filename);
  return filename;
}
