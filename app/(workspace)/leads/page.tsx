'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowUpDown,
  Calculator,
  CreditCard,
  Download,
  Edit2,
  Eye,
  Plus,
  Search,
  Trash2,
  Users,
} from 'lucide-react';
import { ModuleGuard } from '@/components/layout/AppShell';
import {
  Badge,
  Card,
  ConfirmDialog,
  EmptyState,
  getStageTone,
} from '@/components/common/ui';
import { LeadFormModal } from '@/components/forms/LeadFormModal';
import { useGraceStore } from '@/lib/repositories/grace-store';
import { downloadCsv, formatDate, formatINR } from '@/lib/utils';
import type { BranchFilter, Lead, LeadSource, SalesStage } from '@/types';

type SortKey =
  | 'customerName'
  | 'leadDate'
  | 'systemCapacityKw'
  | 'quoteOrderValue'
  | 'salesStage'
  | 'nextFollowUpDate';

const PAGE_SIZE = 12;

function getSalesStageTone(stage: SalesStage) {
  switch (stage) {
    case 'Won':
      return 'green';
    case 'Loan pending':
    case 'Name changing':
      return 'warning';
    case 'Proposal':
    case 'Qualified':
      return 'forest';
    case 'Contacted':
      return 'warning';
    case 'Lost':
      return 'error';
    case 'New':
    default:
      return 'neutral';
  }
}

export default function LeadsPage() {
  return (
    <ModuleGuard module="leads">
      <LeadsContent />
    </ModuleGuard>
  );
}

function LeadsContent() {
  const router = useRouter();
  const { leads, projects, selectedBranch, can, deleteLead, createProjectFromLead } =
    useGraceStore();

  const [search, setSearch] = useState('');
  const [branchFilter, setBranchFilter] = useState<BranchFilter>('All Branches');
  const [ownerFilter, setOwnerFilter] = useState<string>('All');
  const [sourceFilter, setSourceFilter] = useState<'All' | LeadSource>('All');
  const [stageFilter, setStageFilter] = useState<'All' | SalesStage>('All');
  const [referrerFilter, setReferrerFilter] = useState<string>('All');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [sortKey, setSortKey] = useState<SortKey>('leadDate');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [page, setPage] = useState(1);

  const [formOpen, setFormOpen] = useState(false);
  const [editingLead, setEditingLead] = useState<Lead | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Lead | null>(null);

  const effectiveBranch =
    selectedBranch !== 'All Branches' ? selectedBranch : branchFilter;

  // Dynamic unique owners & referrers from real leads in branch scope
  const ownerOptions = useMemo(() => {
    const set = new Set<string>();
    leads.forEach((l) => {
      if (effectiveBranch === 'All Branches' || l.branch === effectiveBranch) {
        if (l.salesOwnerName) set.add(l.salesOwnerName);
      }
    });
    return Array.from(set).sort();
  }, [leads, effectiveBranch]);

  const referrerOptions = useMemo(() => {
    const set = new Set<string>();
    leads.forEach((l) => {
      if (effectiveBranch === 'All Branches' || l.branch === effectiveBranch) {
        if (l.referredBy) set.add(l.referredBy);
      }
    });
    return Array.from(set).sort();
  }, [leads, effectiveBranch]);

  const filteredLeads = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = leads.filter((l) => {
      if (effectiveBranch !== 'All Branches' && l.branch !== effectiveBranch) {
        return false;
      }
      if (ownerFilter !== 'All' && l.salesOwnerName !== ownerFilter) return false;
      if (sourceFilter !== 'All' && l.leadSource !== sourceFilter) return false;
      if (stageFilter !== 'All' && l.salesStage !== stageFilter) return false;
      if (referrerFilter !== 'All' && (l.referredBy || '') !== referrerFilter) {
        return false;
      }
      if (dateFrom && l.leadDate < dateFrom) return false;
      if (dateTo && l.leadDate > dateTo) return false;
      if (q) {
        const hay = `${l.customerName} ${l.phoneNumber} ${l.id} ${l.referredBy || ''} ${l.notes}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      let cmp = 0;
      if (sortKey === 'systemCapacityKw' || sortKey === 'quoteOrderValue') {
        cmp = a[sortKey] - b[sortKey];
      } else {
        cmp = String(a[sortKey] || '').localeCompare(String(b[sortKey] || ''));
      }
      return sortDir === 'asc' ? cmp : -cmp;
    });
  }, [
    leads,
    search,
    effectiveBranch,
    ownerFilter,
    sourceFilter,
    stageFilter,
    referrerFilter,
    dateFrom,
    dateTo,
    sortKey,
    sortDir,
  ]);

  const totalPages = Math.max(1, Math.ceil(filteredLeads.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const pagedLeads = filteredLeads.slice(
    (currentPage - 1) * PAGE_SIZE,
    currentPage * PAGE_SIZE
  );

  function toggleSort(key: SortKey) {
    if (sortKey === key) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir('asc');
    }
  }

  function handleExportCsv() {
    downloadCsv(
      `grace-solar-leads-${new Date().toISOString().slice(0, 10)}.csv`,
      [
        'ID',
        'Lead date',
        'Customer',
        'Phone',
        'Branch',
        'Owner',
        'Source',
        'System kW',
        'Quote INR',
        'Stage',
        'Next follow-up',
        'Loan status',
        'Installation status',
        'Notes',
        'Meter name change',
        'Civil work',
        'Net meter',
        'Subsidy',
        'Referred by',
        'Referrer phone',
        'Meter registered name',
      ],
      filteredLeads.map((l) => [
        l.id,
        l.leadDate,
        l.customerName,
        l.phoneNumber,
        l.branch,
        l.salesOwnerName,
        l.leadSource,
        l.systemCapacityKw,
        l.quoteOrderValue,
        l.salesStage,
        l.nextFollowUpDate,
        l.loanStatus,
        l.installationStatus,
        l.notes,
        l.meterNameChangeStatus,
        l.civilWorkStatus,
        l.netMeterStatus,
        l.subsidyStatus,
        l.referredBy || '',
        l.referrerPhone || '',
        l.currentNameOnElectricityMeter || '',
      ])
    );
  }

  const canCreate = can('leads', 'create');
  const canEdit = can('leads', 'edit');
  const canDelete = can('leads', 'delete');
  const canExport = can('leads', 'export');

  return (
    <div className="space-y-5">
      {/* Page Title & Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <h1 className="text-2xl font-semibold tracking-tight text-gst-forest">
          Leads &amp; Pipeline
        </h1>

        <div className="flex flex-wrap items-center gap-2">
          {canExport && (
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-gst-primary hover:bg-gst-deep text-xs font-medium text-gst-on-primary cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export leads CSV</span>
            </button>
          )}
          <button
            type="button"
            disabled={!canCreate}
            onClick={() => {
              setEditingLead(null);
              setFormOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-gst-primary hover:bg-gst-deep disabled:opacity-50 text-xs font-medium text-gst-on-primary cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add lead</span>
          </button>
        </div>
      </div>

      {/* Filters Bar */}
      <Card className="p-4 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-7 gap-2.5">
          <div className="lg:col-span-2 relative">
            <Search className="w-3.5 h-3.5 text-gst-muted absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search customer, phone, lead ID..."
              className="w-full pl-8 pr-3 py-2 rounded-lg border border-gst-border bg-gst-canvas focus:bg-gst-surface text-xs text-gst-ink focus:outline-none focus:border-gst-primary"
            />
          </div>

          <select
            aria-label="Filter by branch"
            value={effectiveBranch}
            disabled={selectedBranch !== 'All Branches'}
            onChange={(e) => {
              setBranchFilter(e.target.value as BranchFilter);
              setPage(1);
            }}
            className="rounded-lg border border-gst-border bg-gst-surface px-2.5 py-2 text-xs text-gst-ink disabled:bg-gst-canvas"
          >
            <option value="All Branches">All Branches</option>
            <option value="Eluru">Eluru</option>
            <option value="Chintalapudi">Chintalapudi</option>
            <option value="Jangareddygudem">Jangareddygudem</option>
            <option value="B2B">B2B</option>
          </select>

          <select
            aria-label="Filter by sales owner"
            value={ownerFilter}
            onChange={(e) => {
              setOwnerFilter(e.target.value);
              setPage(1);
            }}
            className="rounded-lg border border-gst-border bg-gst-surface px-2.5 py-2 text-xs text-gst-ink"
          >
            <option value="All">All owners</option>
            {ownerOptions.map((owner) => (
              <option key={owner} value={owner}>
                {owner}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by lead source"
            value={sourceFilter}
            onChange={(e) => {
              setSourceFilter(e.target.value as 'All' | LeadSource);
              setPage(1);
            }}
            className="rounded-lg border border-gst-border bg-gst-surface px-2.5 py-2 text-xs text-gst-ink"
          >
            <option value="All">All sources</option>
            <option value="Referral">Referral</option>
            <option value="Field marketing">Field marketing</option>
            <option value="Instagram">Instagram</option>
            <option value="Facebook">Facebook</option>
            <option value="Google">Google</option>
            <option value="Walk-in">Walk-in</option>
            <option value="Other">Other</option>
          </select>

          <select
            aria-label="Filter by sales stage"
            value={stageFilter}
            onChange={(e) => {
              setStageFilter(e.target.value as 'All' | SalesStage);
              setPage(1);
            }}
            className="rounded-lg border border-gst-border bg-gst-surface px-2.5 py-2 text-xs text-gst-ink"
          >
            <option value="All">All stages</option>
            <option value="Loan pending">Loan pending</option>
            <option value="Name changing">Name changing</option>
            <option value="Won">Won</option>
            <option value="New">New</option>
            <option value="Contacted">Contacted</option>
            <option value="Qualified">Qualified</option>
            <option value="Proposal">Proposal</option>
            <option value="Lost">Lost</option>
          </select>

          <select
            aria-label="Filter by referrer"
            value={referrerFilter}
            onChange={(e) => {
              setReferrerFilter(e.target.value);
              setPage(1);
            }}
            className="rounded-lg border border-gst-border bg-gst-surface px-2.5 py-2 text-xs text-gst-ink"
          >
            <option value="All">All referrers</option>
            {referrerOptions.map((ref) => (
              <option key={ref} value={ref}>
                {ref}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="text-gst-muted">From</span>
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="rounded-lg border border-gst-border bg-gst-surface px-2 py-1 text-xs"
            />
            <span className="text-gst-muted">To</span>
            <input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="rounded-lg border border-gst-border bg-gst-surface px-2 py-1 text-xs"
            />
            {(search ||
              ownerFilter !== 'All' ||
              sourceFilter !== 'All' ||
              stageFilter !== 'All' ||
              referrerFilter !== 'All' ||
              dateFrom ||
              dateTo) && (
              <button
                type="button"
                onClick={() => {
                  setSearch('');
                  setOwnerFilter('All');
                  setSourceFilter('All');
                  setStageFilter('All');
                  setReferrerFilter('All');
                  setDateFrom('');
                  setDateTo('');
                }}
                className="px-2.5 py-1 rounded-md bg-gst-primary hover:bg-gst-deep text-xs font-medium text-gst-on-primary ml-1 cursor-pointer"
              >
                Clear filters
              </button>
            )}
          </div>
          <div className="text-xs text-gst-muted">
            Showing <strong className="text-gst-forest">{filteredLeads.length}</strong> leads
          </div>
        </div>
      </Card>

      {/* Leads Data Table */}
      <Card className="overflow-hidden">
        {pagedLeads.length === 0 ? (
          <EmptyState
            icon={<Users className="w-6 h-6" />}
            title="No matching leads found"
            description="Adjust your filters or add a new lead record for this branch."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs whitespace-nowrap">
              <thead className="bg-gst-canvas border-b border-gst-border text-gst-muted uppercase text-[11px]">
                <tr>
                  <ThSortable
                    label="Customer"
                    onClick={() => toggleSort('customerName')}
                  />
                  <th className="py-3 px-3 font-medium">Lead ID</th>
                  <ThSortable
                    label="Lead Date"
                    onClick={() => toggleSort('leadDate')}
                  />
                  <th className="py-3 px-3 font-medium">Phone</th>
                  <th className="py-3 px-3 font-medium">Branch / Owner</th>
                  <th className="py-3 px-3 font-medium">Source</th>
                  <ThSortable
                    label="kW"
                    onClick={() => toggleSort('systemCapacityKw')}
                  />
                  <ThSortable
                    label="Quote INR"
                    onClick={() => toggleSort('quoteOrderValue')}
                  />
                  <ThSortable
                    label="Stage"
                    onClick={() => toggleSort('salesStage')}
                  />
                  <ThSortable
                    label="Next Follow-up"
                    onClick={() => toggleSort('nextFollowUpDate')}
                  />
                  <th className="py-3 px-3 font-medium">Loan Status</th>
                  <th className="py-3 px-3 font-medium">Installation</th>
                  <th className="py-3 px-3 font-medium">Meter Name Change</th>
                  <th className="py-3 px-3 font-medium">Civil Work</th>
                  <th className="py-3 px-3 font-medium">Net Meter</th>
                  <th className="py-3 px-3 font-medium">Subsidy</th>
                  <th className="py-3 px-3 font-medium">Notes</th>
                  <th className="py-3 px-4 font-medium text-right sticky right-0 bg-gst-canvas border-l border-gst-border">
                    Action
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gst-border">
                {pagedLeads.map((lead) => (
                  <tr key={lead.id} className="hover:bg-gst-light/50 transition-colors">
                    <td className="py-3 px-3 font-semibold text-gst-forest">
                      <Link href={`/leads/${lead.id}`} className="hover:underline">
                        {lead.customerName}
                      </Link>
                    </td>
                    <td className="py-3 px-3 font-mono text-[11px] text-gst-muted">
                      {lead.id}
                    </td>
                    <td className="py-3 px-3 text-gst-muted">
                      {formatDate(lead.leadDate)}
                    </td>
                    <td className="py-3 px-3 text-gst-ink">{lead.phoneNumber}</td>
                    <td className="py-3 px-3">
                      <div className="font-medium text-gst-ink">{lead.branch}</div>
                      <div className="text-[10px] text-gst-muted">{lead.salesOwnerName}</div>
                    </td>
                    <td className="py-3 px-3">
                      <div className="text-gst-ink">{lead.leadSource}</div>
                      {lead.leadSource === 'Referral' && (
                        <div className="text-[10px] text-gst-muted">
                          Referred by: {lead.referredBy || 'Not recorded'}
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-3 font-medium text-gst-forest">
                      {lead.systemCapacityKw}
                    </td>
                    <td className="py-3 px-3 font-semibold text-gst-figure">
                      {lead.quoteOrderValue > 0 ? (
                        formatINR(lead.quoteOrderValue)
                      ) : (
                        <Badge tone="warning">Pending BOM</Badge>
                      )}
                    </td>
                    <td className="py-3 px-3">
                      <Badge tone={getSalesStageTone(lead.salesStage)}>
                        {lead.salesStage}
                      </Badge>
                    </td>
                    <td className="py-3 px-3 text-gst-ink">
                      {lead.nextFollowUpDate ? formatDate(lead.nextFollowUpDate) : '—'}
                    </td>
                    <td className="py-3 px-3">
                      <Badge tone={lead.loanStatus === 'Disbursed' ? 'green' : 'neutral'}>
                        {lead.loanStatus}
                      </Badge>
                    </td>
                    <td className="py-3 px-3">
                      <Badge tone={getStageTone(lead.installationStatus)}>
                        {lead.installationStatus}
                      </Badge>
                    </td>
                    <td className="py-3 px-3">
                      <Badge tone={getStageTone(lead.meterNameChangeStatus)}>
                        {lead.meterNameChangeStatus}
                      </Badge>
                    </td>
                    <td className="py-3 px-3">
                      <Badge tone={getStageTone(lead.civilWorkStatus)}>
                        {lead.civilWorkStatus}
                      </Badge>
                    </td>
                    <td className="py-3 px-3">
                      <Badge tone={getStageTone(lead.netMeterStatus)}>
                        {lead.netMeterStatus}
                      </Badge>
                    </td>
                    <td className="py-3 px-3">
                      <Badge tone={getStageTone(lead.subsidyStatus)}>
                        {lead.subsidyStatus}
                      </Badge>
                    </td>
                    <td className="py-3 px-3 max-w-[180px] truncate text-gst-muted" title={lead.notes}>
                      {lead.notes || '—'}
                    </td>
                    <td className="py-3 px-4 text-right sticky right-0 bg-gst-surface border-l border-gst-border">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={!canEdit}
                          onClick={() => {
                            setEditingLead(lead);
                            setFormOpen(true);
                          }}
                          title="Edit Lead"
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-gst-primary hover:bg-gst-deep text-[11px] font-medium text-gst-on-primary disabled:opacity-40 cursor-pointer"
                        >
                          <Edit2 className="w-3 h-3" />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (!projects.some((p) => p.leadId === lead.id)) {
                              createProjectFromLead(lead);
                            }
                            router.push(
                              `/projects?leadId=${encodeURIComponent(lead.id)}&tab=bom`
                            );
                          }}
                          title="Calculate BOM & Quote"
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-gst-primary hover:bg-gst-deep text-[11px] font-medium text-gst-on-primary cursor-pointer"
                        >
                          <Calculator className="w-3 h-3" />
                          <span>BOM</span>
                        </button>
                        <Link
                          href="/payments"
                          title="Payments"
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-gst-primary hover:bg-gst-deep text-[11px] font-medium text-gst-on-primary"
                        >
                          <CreditCard className="w-3 h-3" />
                          <span>Payments</span>
                        </Link>
                        <Link
                          href={`/leads/${lead.id}`}
                          title="View Lead Details"
                          className="p-1.5 rounded-md bg-gst-primary hover:bg-gst-deep text-gst-on-primary"
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </Link>
                        {canDelete && (
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(lead)}
                            title="Delete Lead"
                            className="p-1.5 rounded-md bg-gst-primary hover:bg-gst-deep text-gst-on-primary cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {filteredLeads.length > PAGE_SIZE && (
          <div className="px-4 py-3 border-t border-gst-border bg-gst-canvas flex items-center justify-between text-xs">
            <span className="text-gst-muted">
              Page {currentPage} of {totalPages}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={currentPage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="px-3 py-1 rounded-md bg-gst-primary hover:bg-gst-deep text-gst-on-primary disabled:opacity-40 cursor-pointer"
              >
                Previous
              </button>
              <button
                type="button"
                disabled={currentPage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="px-3 py-1 rounded-md bg-gst-primary hover:bg-gst-deep text-gst-on-primary disabled:opacity-40 cursor-pointer"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </Card>

      <LeadFormModal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        initialLead={editingLead}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) deleteLead(deleteTarget.id);
        }}
        title="Delete Lead Record"
        message={`Are you sure you want to delete lead ${deleteTarget?.id} (${deleteTarget?.customerName})?`}
        confirmLabel="Delete Lead"
        danger
      />
    </div>
  );
}

function ThSortable({
  label,
  onClick,
}: {
  label: string;
  onClick: () => void;
}) {
  return (
    <th className="py-3 px-3 font-medium">
      <button
        type="button"
        onClick={onClick}
        className="inline-flex items-center gap-1 hover:text-gst-forest cursor-pointer"
      >
        <span>{label}</span>
        <ArrowUpDown className="w-3 h-3" />
      </button>
    </th>
  );
}
