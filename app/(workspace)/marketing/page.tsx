'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Download,
  Eye,
  Share2,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ModuleGuard } from '@/components/layout/AppShell';
import { Badge, Card, Modal } from '@/components/common/ui';
import { useGraceStore } from '@/lib/repositories/grace-store';
import { calculatePaymentBreakdown } from '@/lib/business-rules/payment-calculator';
import { downloadCsv, formatINR } from '@/lib/utils';
import type { BranchFilter, BranchName, Lead, LeadSource } from '@/types';

const ALL_SOURCES: LeadSource[] = [
  'Instagram',
  'Facebook',
  'Google',
  'Referral',
  'Field marketing',
  'Walk-in',
  'Other',
];

const BRANCH_LIST: BranchName[] = ['Eluru', 'Chintalapudi', 'Jangareddygudem', 'B2B'];

export default function MarketingPage() {
  return (
    <ModuleGuard module="marketing">
      <MarketingContent />
    </ModuleGuard>
  );
}

function MarketingContent() {
  const {
    leads,
    projects,
    payments,
    paymentRules,
    marketingSpends,
    selectedBranch,
    isAdmin,
    can,
  } = useGraceStore();

  const [referralDetail, setReferralDetail] = useState<{
    referrerName: string;
    referrerPhone: string;
    leads: Lead[];
  } | null>(null);

  const scopedLeads = useMemo(
    () =>
      leads.filter(
        (l) => selectedBranch === 'All Branches' || l.branch === selectedBranch
      ),
    [leads, selectedBranch]
  );

  const scopedSpends = useMemo(
    () =>
      marketingSpends.filter(
        (m) =>
          selectedBranch === 'All Branches' ||
          m.branch === 'All Branches' ||
          m.branch === selectedBranch
      ),
    [marketingSpends, selectedBranch]
  );

  // Lead source analysis across all 7 sources
  const sourceAnalysis = useMemo(() => {
    return ALL_SOURCES.map((source) => {
      const srcLeads = scopedLeads.filter((l) => l.leadSource === source);
      const wonLeads = srcLeads.filter((l) => l.salesStage === 'Won');
      const orderValue = wonLeads.reduce((s, l) => s + l.quoteOrderValue, 0);
      const spend = scopedSpends
        .filter((m) => m.source === source)
        .reduce((s, m) => s + m.amount, 0);
      const cpl = srcLeads.length > 0 ? Math.round(spend / srcLeads.length) : 0;
      const conversionRate =
        srcLeads.length > 0
          ? Math.round((wonLeads.length / srcLeads.length) * 100)
          : 0;

      return {
        source,
        leadsCount: srcLeads.length,
        wonCount: wonLeads.length,
        orderValue,
        spend,
        cpl,
        conversionRate,
      };
    });
  }, [scopedLeads, scopedSpends]);

  // Referrals grouped strictly by BOTH referrer name AND referrer phone number
  const referralGroups = useMemo(() => {
    const map = new Map<
      string,
      {
        referrerName: string;
        referrerPhone: string;
        leads: Lead[];
        wonOrders: number;
        wonOrderValue: number;
      }
    >();

    for (const lead of scopedLeads) {
      if (lead.leadSource !== 'Referral' && !lead.referredBy) continue;
      const name = (lead.referredBy || 'Unknown Referrer').trim();
      const phone = (lead.referrerPhone || 'No Phone').trim();
      const compositeKey = `${name.toLowerCase()}::${phone.replace(/\D/g, '')}`;

      const existing = map.get(compositeKey) || {
        referrerName: name,
        referrerPhone: phone,
        leads: [],
        wonOrders: 0,
        wonOrderValue: 0,
      };

      existing.leads.push(lead);
      if (lead.salesStage === 'Won') {
        existing.wonOrders += 1;
        existing.wonOrderValue += lead.quoteOrderValue;
      }
      map.set(compositeKey, existing);
    }

    return Array.from(map.values()).sort((a, b) => b.leads.length - a.leads.length);
  }, [scopedLeads]);

  // Monthly acquisition & expenditure trends
  const monthlyTrends = useMemo(() => {
    const months = ['2026-10', '2026-11'];
    return months.map((ym) => {
      const mLeads = scopedLeads.filter((l) => l.leadDate.startsWith(ym));
      const mWon = mLeads.filter((l) => l.salesStage === 'Won').length;
      const mSpend = scopedSpends
        .filter((s) => s.date.startsWith(ym))
        .reduce((acc, s) => acc + s.amount, 0);
      return {
        month: ym === '2026-10' ? 'Oct 2026' : 'Nov 2026',
        leads: mLeads.length,
        won: mWon,
        spend: mSpend,
      };
    });
  }, [scopedLeads, scopedSpends]);

  // Branch-wise marketing performance linked with live Leads, Projects & Payments
  const branchMarketing = useMemo(() => {
    const visibleBranches =
      selectedBranch !== 'All Branches'
        ? BRANCH_LIST.filter((b) => b === selectedBranch)
        : BRANCH_LIST;
    return visibleBranches.map((b) => {
      const bLeads = leads.filter((l) => l.branch === b);
      const bWon = bLeads.filter((l) => l.salesStage === 'Won');
      const bProjects = projects.filter((p) => p.branch === b);
      const bCollected = payments
        .filter((p) => p.branch === b)
        .reduce(
          (sum, p) =>
            sum + calculatePaymentBreakdown(p, paymentRules).totalReceived,
          0
        );
      const bSpend = marketingSpends
        .filter((m) => m.branch === b)
        .reduce((s, m) => s + m.amount, 0);
      return {
        branch: b,
        leads: bLeads.length,
        won: bWon.length,
        wonValue: bWon.reduce((s, l) => s + l.quoteOrderValue, 0),
        projectsCount: bProjects.length,
        collected: bCollected,
        directSpend: bSpend,
      };
    });
  }, [leads, projects, payments, paymentRules, marketingSpends, selectedBranch]);

  function handleExportSpendCsv() {
    downloadCsv(
      `grace-solar-marketing-spend-${new Date().toISOString().slice(0, 10)}.csv`,
      ['ID', 'Date', 'Source', 'Campaign Name', 'Branch', 'Amount (INR)', 'Notes', 'Recorded By'],
      scopedSpends.map((s) => [
        s.id,
        s.date,
        s.source,
        s.campaignName,
        s.branch,
        s.amount,
        s.notes,
        s.createdBy,
      ])
    );
  }

  const totalSpend = scopedSpends.reduce((s, m) => s + m.amount, 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-gst-forest">
            Marketing &amp; Lead Attribution
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {can('marketing', 'export') && (
            <button
              type="button"
              onClick={handleExportSpendCsv}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-gst-primary hover:bg-gst-deep text-xs font-medium text-gst-on-primary cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export Spend CSV</span>
            </button>
          )}
        </div>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="p-4">
          <div className="text-xs text-gst-muted">Total Marketing Spend</div>
          <div className="text-2xl font-semibold text-gst-figure mt-1">
            {formatINR(totalSpend)}
          </div>
        </Card>
        <Card className="p-4">
          <div className="text-xs text-gst-muted">Attributed Leads</div>
          <div className="text-2xl font-semibold text-gst-figure mt-1">
            {scopedLeads.length}
          </div>
        </Card>
        <Card className="p-4">
          <div className="text-xs text-gst-muted">Blended Cost Per Lead</div>
          <div className="text-2xl font-semibold text-gst-figure mt-1">
            {scopedLeads.length > 0
              ? formatINR(Math.round(totalSpend / scopedLeads.length))
              : '₹0'}
          </div>
        </Card>
        <Card className="p-4">
          <div className="text-xs text-gst-muted">Unique Customer Referrers</div>
          <div className="text-2xl font-semibold text-gst-figure mt-1">
            {referralGroups.length}
          </div>
        </Card>
      </div>

      {/* Lead Source Analysis Table */}
      <Card className="p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-gst-forest">
            Lead Source Analysis
          </h2>
          <span className="text-xs text-gst-muted">7 tracked channels</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs whitespace-nowrap">
            <thead className="bg-gst-canvas border-b border-gst-border text-gst-muted">
              <tr>
                <th className="py-2.5 px-3 font-medium">Marketing Source</th>
                <th className="py-2.5 px-3 font-medium">Leads</th>
                <th className="py-2.5 px-3 font-medium">Won Orders</th>
                <th className="py-2.5 px-3 font-medium">Won Order Value</th>
                <th className="py-2.5 px-3 font-medium">Marketing Spend</th>
                <th className="py-2.5 px-3 font-medium">Cost per Lead</th>
                <th className="py-2.5 px-3 font-medium">Conversion Rate</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gst-border">
              {sourceAnalysis.map((row) => (
                <tr key={row.source} className="hover:bg-gst-light/35">
                  <td className="py-3 px-3 font-semibold text-gst-forest">
                    {row.source}
                  </td>
                  <td className="py-3 px-3">{row.leadsCount}</td>
                  <td className="py-3 px-3 font-semibold text-gst-figure">
                    {row.wonCount}
                  </td>
                  <td className="py-3 px-3 font-medium">
                    {formatINR(row.orderValue)}
                  </td>
                  <td className="py-3 px-3">{formatINR(row.spend)}</td>
                  <td className="py-3 px-3 text-gst-muted">
                    {row.leadsCount > 0 ? formatINR(row.cpl) : '—'}
                  </td>
                  <td className="py-3 px-3">
                    <Badge tone={row.conversionRate >= 50 ? 'green' : 'neutral'}>
                      {row.conversionRate}%
                    </Badge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Analytics Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <Card className="p-5 space-y-3">
          <h2 className="text-base font-semibold text-gst-forest">
            Source Comparison (Leads vs Won Orders)
          </h2>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={sourceAnalysis} margin={{ top: 10, right: 12, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={isAdmin ? '#1E293B' : '#E5E7EB'} vertical={false} />
                <XAxis dataKey="source" tick={{ fill: isAdmin ? '#94A3B8' : '#6B7280', fontSize: 10 }} axisLine={{ stroke: isAdmin ? '#1E293B' : '#E5E7EB' }} />
                <YAxis allowDecimals={false} tick={{ fill: isAdmin ? '#94A3B8' : '#6B7280', fontSize: 11 }} axisLine={false} />
                <Tooltip
                  cursor={{ fill: isAdmin ? 'rgba(37, 99, 235, 0.12)' : 'rgba(21, 128, 61, 0.08)' }}
                  contentStyle={{
                    backgroundColor: isAdmin ? '#0F172A' : '#FFFFFF',
                    borderRadius: 10,
                    border: `1px solid ${isAdmin ? '#334155' : '#E5E7EB'}`,
                    color: isAdmin ? '#F8FAFC' : '#111827',
                    fontSize: 12,
                  }}
                />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Bar dataKey="leadsCount" name="Total Leads" fill={isAdmin ? '#60A5FA' : '#86EFAC'} radius={[4, 4, 0, 0]} />
                <Bar dataKey="wonCount" name="Won Orders" fill={isAdmin ? '#2563EB' : '#15803D'} radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="p-5 space-y-3">
          <h2 className="text-base font-semibold text-gst-forest">
            Monthly Acquisition &amp; Expenditure Trends
          </h2>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={monthlyTrends} margin={{ top: 10, right: 16, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={isAdmin ? '#1E293B' : '#E5E7EB'} vertical={false} />
                <XAxis dataKey="month" tick={{ fill: isAdmin ? '#94A3B8' : '#6B7280', fontSize: 11 }} axisLine={{ stroke: isAdmin ? '#1E293B' : '#E5E7EB' }} />
                <YAxis yAxisId="left" allowDecimals={false} tick={{ fill: isAdmin ? '#94A3B8' : '#6B7280', fontSize: 11 }} axisLine={false} />
                <YAxis yAxisId="right" orientation="right" tick={{ fill: isAdmin ? '#94A3B8' : '#6B7280', fontSize: 11 }} axisLine={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: isAdmin ? '#0F172A' : '#FFFFFF',
                    borderRadius: 10,
                    border: `1px solid ${isAdmin ? '#334155' : '#E5E7EB'}`,
                    color: isAdmin ? '#F8FAFC' : '#111827',
                    fontSize: 12,
                  }}
                />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Line yAxisId="left" type="monotone" dataKey="leads" name="Leads" stroke={isAdmin ? '#60A5FA' : '#15803D'} strokeWidth={2.5} />
                <Line yAxisId="left" type="monotone" dataKey="won" name="Won Orders" stroke={isAdmin ? '#3B82F6' : '#166534'} strokeWidth={2} />
                <Line yAxisId="right" type="monotone" dataKey="spend" name="Spend (₹)" stroke="#E5A83B" strokeWidth={2} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>

      {/* Referrals by Customer & Branch Marketing */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <Card className="xl:col-span-8 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-gst-forest">
              Referrals by Customer
            </h2>
            <span className="inline-flex items-center gap-1 text-[11px] text-gst-muted">
              <Share2 className="w-3.5 h-3.5 text-gst-forest" />
              Grouped by Referrer Name + Phone Number
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs whitespace-nowrap">
              <thead className="bg-gst-canvas border-b border-gst-border text-gst-muted">
                <tr>
                  <th className="py-2.5 px-3 font-medium">Referrer Name</th>
                  <th className="py-2.5 px-3 font-medium">Referrer Phone</th>
                  <th className="py-2.5 px-3 font-medium">Number of Leads</th>
                  <th className="py-2.5 px-3 font-medium">Won Orders</th>
                  <th className="py-2.5 px-3 font-medium">Won Order Value</th>
                  <th className="py-2.5 px-3 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gst-border">
                {referralGroups.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-6 text-center text-gst-muted">
                      No referral records in {selectedBranch}.
                    </td>
                  </tr>
                ) : (
                  referralGroups.map((ref) => (
                    <tr
                      key={`${ref.referrerName}-${ref.referrerPhone}`}
                      className="hover:bg-gst-light/35"
                    >
                      <td className="py-3 px-3 font-semibold text-gst-forest">
                        {ref.referrerName}
                      </td>
                      <td className="py-3 px-3 font-mono text-[11px] text-gst-ink">
                        {ref.referrerPhone}
                      </td>
                      <td className="py-3 px-3 font-medium">{ref.leads.length}</td>
                      <td className="py-3 px-3 font-semibold text-gst-figure">
                        {ref.wonOrders}
                      </td>
                      <td className="py-3 px-3 font-semibold text-gst-forest">
                        {formatINR(ref.wonOrderValue)}
                      </td>
                      <td className="py-3 px-3 text-right">
                        <button
                          type="button"
                          onClick={() =>
                            setReferralDetail({
                              referrerName: ref.referrerName,
                              referrerPhone: ref.referrerPhone,
                              leads: ref.leads,
                            })
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-gst-primary hover:bg-gst-deep text-[11px] font-medium text-gst-on-primary cursor-pointer"
                        >
                          <Eye className="w-3 h-3" />
                          <span>View Leads</span>
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </Card>

        <Card className="xl:col-span-4 p-5 space-y-4">
          <h2 className="text-base font-semibold text-gst-forest">
            Branch-wise Marketing Performance
          </h2>
          <div className="space-y-3">
            {branchMarketing.map((bm) => (
              <div
                key={bm.branch}
                className="rounded-xl border border-gst-border bg-gst-canvas p-3.5 text-xs space-y-1.5"
              >
                <div className="flex items-center justify-between font-semibold text-gst-forest">
                  <span>{bm.branch}</span>
                  <span>{bm.leads} Leads</span>
                </div>
                <div className="flex items-center justify-between text-gst-muted">
                  <span>Won Orders: {bm.won} ({formatINR(bm.wonValue)})</span>
                  <span>Collected: {formatINR(bm.collected)}</span>
                </div>
                <div className="flex items-center justify-between text-gst-muted">
                  <span>Projects: {bm.projectsCount}</span>
                  <span>Direct Spend: {formatINR(bm.directSpend)}</span>
                </div>
              </div>
            ))}
          </div>
        </Card>
      </div>

      {/* Referral Leads Drilldown Modal */}
      <Modal
        open={Boolean(referralDetail)}
        onClose={() => setReferralDetail(null)}
        title={
          referralDetail
            ? `Leads Referred by ${referralDetail.referrerName} (${referralDetail.referrerPhone})`
            : 'Referral Leads'
        }
        maxWidth="max-w-2xl"
      >
        {referralDetail && (
          <div className="space-y-3 text-xs">
            {referralDetail.leads.map((lead) => (
              <div
                key={lead.id}
                className="flex items-center justify-between rounded-xl border border-gst-border p-3 bg-gst-canvas"
              >
                <div>
                  <div className="font-semibold text-gst-forest">
                    {lead.customerName}{' '}
                    <span className="font-mono font-normal text-gst-muted">
                      ({lead.id})
                    </span>
                  </div>
                  <div className="text-gst-muted mt-0.5">
                    {lead.branch} &middot; {lead.systemCapacityKw} kW &middot;{' '}
                    {formatINR(lead.quoteOrderValue)}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Badge tone={lead.salesStage === 'Won' ? 'green' : 'neutral'}>
                    {lead.salesStage}
                  </Badge>
                  <Link
                    href={`/leads/${lead.id}`}
                    className="px-2.5 py-1 rounded-md bg-gst-primary hover:bg-gst-deep text-gst-on-primary font-medium"
                  >
                    Open
                  </Link>
                </div>
              </div>
            ))}
          </div>
        )}
      </Modal>
    </div>
  );
}
