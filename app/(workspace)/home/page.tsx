'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ModuleGuard } from '@/components/layout/AppShell';
import { Badge, Card } from '@/components/common/ui';
import { useGraceStore } from '@/lib/repositories/grace-store';
import { calculatePaymentBreakdown } from '@/lib/business-rules/payment-calculator';
import { formatCompactINR, formatDateTime, formatINR } from '@/lib/utils';
import type { BranchFilter, BranchName, StageStatus } from '@/types';

type DateRangePreset = 'all' | '30d' | '60d' | 'this-month';

const BRANCHES: BranchName[] = ['Eluru', 'Chintalapudi', 'Jangareddygudem', 'B2B'];

export default function HomePage() {
  return (
    <ModuleGuard module="home">
      <HomeDashboard />
    </ModuleGuard>
  );
}

function HomeDashboard() {
  const {
    session,
    isAdmin,
    selectedBranch,
    setSelectedBranch,
    branches,
    leads,
    projects,
    payments,
    inventoryItems,
    stockBalances,
    stockMovements,
    paymentRules,
    can,
  } = useGraceStore();

  const [dateRange, setDateRange] = useState<DateRangePreset>('all');
  const referenceDate = new Date('2026-11-29T23:59:59');

  const isWithinDateRange = (isoDate: string) => {
    if (dateRange === 'all') return true;
    const d = new Date(isoDate);
    if (Number.isNaN(d.getTime())) return true;
    if (dateRange === 'this-month') {
      return d.getFullYear() === 2026 && d.getMonth() === 10; // Nov 2026
    }
    const days = dateRange === '30d' ? 30 : 60;
    const cutoff = new Date(referenceDate.getTime() - days * 86400000);
    return d >= cutoff;
  };

  const scopedLeads = useMemo(
    () =>
      leads.filter(
        (l) =>
          (selectedBranch === 'All Branches' || l.branch === selectedBranch) &&
          isWithinDateRange(l.leadDate)
      ),
    [leads, selectedBranch, dateRange]
  );

  const scopedProjects = useMemo(
    () =>
      projects.filter(
        (p) =>
          (selectedBranch === 'All Branches' || p.branch === selectedBranch) &&
          isWithinDateRange(p.startDate)
      ),
    [projects, selectedBranch, dateRange]
  );

  const scopedPayments = useMemo(() => {
    const scopedLeadIds = new Set(scopedLeads.map((l) => l.id));
    return payments.filter(
      (p) =>
        (selectedBranch === 'All Branches' || p.branch === selectedBranch) &&
        (dateRange === 'all' || scopedLeadIds.has(p.leadId))
    );
  }, [payments, selectedBranch, dateRange, scopedLeads]);

  const inventoryHighlights = useMemo(() => {
    let homeTotal = 0;
    let officeTotal = 0;
    let homeSkus = 0;
    let officeSkus = 0;
    for (const bal of stockBalances) {
      if (bal.branch === 'POTHUNURU (HOME)') {
        homeTotal += bal.onHand;
        if (bal.onHand > 0) homeSkus += 1;
      }
      if (bal.branch === 'ELURU (OFFICE)') {
        officeTotal += bal.onHand;
        if (bal.onHand > 0) officeSkus += 1;
      }
    }
    return {
      totalSkus: inventoryItems.length,
      homeTotal,
      officeTotal,
      homeSkus,
      officeSkus,
      totalUnits: homeTotal + officeTotal,
      recentMovements: stockMovements.slice(0, 6),
    };
  }, [inventoryItems.length, stockBalances, stockMovements]);

  const metrics = useMemo(() => {
    const totalLeads = scopedLeads.length;
    const qualifiedLeads = scopedLeads.filter((l) =>
      ['Qualified', 'Proposal', 'Loan pending', 'Name changing', 'Won'].includes(l.salesStage)
    ).length;
    const wonLeads = scopedLeads.filter((l) => l.salesStage === 'Won');
    const lostLeads = scopedLeads.filter((l) => l.salesStage === 'Lost').length;
    const wonOrders = wonLeads.length;
    const wonValue = wonLeads.reduce((sum, l) => sum + l.quoteOrderValue, 0);
    const pipelineValue = scopedLeads
      .filter((l) => l.salesStage !== 'Lost')
      .reduce((sum, l) => sum + l.quoteOrderValue, 0);
    const activeQuoteValue = Math.max(0, pipelineValue - wonValue);

    const installedProjects = scopedProjects.filter(
      (p) => p.installation.status === 'Completed'
    ).length;
    const pendingProjects = scopedProjects.filter(
      (p) => p.overallProgress < 100
    ).length;

    let customerContributionPending = 0;
    let bankReleasePending = 0;
    let totalCollected = 0;
    let bankInProcessingCount = 0;
    let bankDisbursedCount = 0;

    for (const pay of scopedPayments) {
      const b = calculatePaymentBreakdown(pay, paymentRules);
      customerContributionPending += b.customerPending;
      bankReleasePending += b.totalBankPending;
      totalCollected += b.totalReceived;
      const st =
        pay.fundingType === 'Self-Funded'
          ? 'Not Applicable'
          : pay.bankProcessingStatus ||
            (b.totalBankPending === 0 && b.loanAmount > 0
              ? 'Received'
              : b.totalBankReleased > 0
              ? 'Partially Disbursed'
              : 'Not Submitted');
      if (
        st === 'Application Sent' ||
        st === 'Under Processing' ||
        st === 'Partially Disbursed'
      ) {
        bankInProcessingCount += 1;
      }
      if (st === 'Received' || (pay.fundingType === 'Self-Funded' && b.totalOutstanding === 0)) {
        bankDisbursedCount += 1;
      }
    }

    return {
      totalLeads,
      qualifiedLeads,
      wonOrders,
      lostLeads,
      wonValue,
      pipelineValue,
      activeQuoteValue,
      installedProjects,
      pendingProjects,
      customerContributionPending,
      bankReleasePending,
      totalCollected,
      bankInProcessingCount,
      bankDisbursedCount,
    };
  }, [scopedLeads, scopedProjects, scopedPayments, paymentRules]);

  const funnelData = useMemo(() => {
    const stages = [
      'New',
      'Loan pending',
      'Name changing',
      'Qualified',
      'Proposal',
      'Won',
      'Lost',
    ] as const;
    return stages.map((stage) => ({
      stage,
      count: scopedLeads.filter((l) => l.salesStage === stage).length,
    }));
  }, [scopedLeads]);

  const projectStageCards = useMemo(() => {
    const stageKeys = [
      { key: 'meterNameChange' as const, label: 'Meter Name Change' },
      { key: 'civilWork' as const, label: 'Civil Work' },
      { key: 'netMeter' as const, label: 'Net Meter' },
      { key: 'subsidy' as const, label: 'Subsidy' },
    ];
    return stageKeys.map(({ key, label }) => {
      const counts: Record<'Pending' | 'In Progress' | 'Completed' | 'Needs Review', number> = {
        Pending: 0,
        'In Progress': 0,
        Completed: 0,
        'Needs Review': 0,
      };
      for (const p of scopedProjects) {
        const st: StageStatus = p[key].status;
        if (
          st === 'Pending' ||
          st === 'Not reviewed' ||
          st === 'Not scheduled' ||
          st === 'Replacement pending' ||
          st === 'Redemption pending'
        ) {
          counts.Pending += 1;
        } else if (st === 'In progress' || st === 'Scheduled') {
          counts['In Progress'] += 1;
        } else if (
          st === 'Completed' ||
          st === 'Not required' ||
          st === 'Not applicable' ||
          st === 'Replaced' ||
          st === 'Redeemed'
        ) {
          counts.Completed += 1;
        } else if (st === 'Needs review') {
          counts['Needs Review'] += 1;
        }
      }
      return { key, label, counts };
    });
  }, [scopedProjects]);

  const canViewInventory = can('inventory', 'view');

  const branchComparison = useMemo(() => {
    const visibleBranches =
      session.assignedBranch !== 'All Branches'
        ? BRANCHES.filter((b) => b === session.assignedBranch)
        : BRANCHES;

    return visibleBranches.map((branchName) => {
      const meta = branches.find((b) => b.name === branchName);
      const bLeads = leads.filter(
        (l) => l.branch === branchName && isWithinDateRange(l.leadDate)
      );
      const leadIds = new Set(bLeads.map((l) => l.id));
      const bWon = bLeads.filter((l) => l.salesStage === 'Won');
      const wonVal = bWon.reduce((s, l) => s + l.quoteOrderValue, 0);
      const pipelineVal = bLeads
        .filter((l) => l.salesStage !== 'Lost')
        .reduce((s, l) => s + l.quoteOrderValue, 0);
      const bProjects = projects.filter(
        (p) => p.branch === branchName && (dateRange === 'all' || leadIds.has(p.leadId))
      );
      const bPayments = payments.filter(
        (p) => p.branch === branchName && (dateRange === 'all' || leadIds.has(p.leadId))
      );
      const collected = bPayments.reduce(
        (s, p) => s + calculatePaymentBreakdown(p, paymentRules).totalReceived,
        0
      );
      const target = meta?.monthlyTargetInr || 1500000;
      const targetPct = Math.min(100, Math.round((pipelineVal / target) * 100));

      return {
        branch: branchName,
        leadsCount: bLeads.length,
        wonCount: bWon.length,
        wonValue: wonVal,
        pipelineValue: pipelineVal,
        projectsCount: bProjects.length,
        collected,
        targetPct,
      };
    });
  }, [branches, leads, projects, payments, paymentRules, dateRange, session.assignedBranch]);

  return (
    <div className="space-y-6">
      {/* Page Title Only — No Subheadings */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <h1 className={`text-2xl font-semibold tracking-tight ${isAdmin ? 'text-white' : 'text-gst-forest'}`}>
          Business Overview
        </h1>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center bg-gst-surface border border-gst-border rounded-lg px-3 py-2 text-xs">
            <select
              aria-label="Dashboard date range"
              value={dateRange}
              onChange={(e) => setDateRange(e.target.value as DateRangePreset)}
              className={`bg-transparent font-medium focus:outline-none cursor-pointer ${
                isAdmin ? 'text-white' : 'text-gst-ink'
              }`}
            >
              <option value="all">All Dates</option>
              <option value="30d">Last 30 Days</option>
              <option value="60d">Last 60 Days</option>
              <option value="this-month">November 2026</option>
            </select>
          </div>

          <div className="flex items-center bg-gst-surface border border-gst-border rounded-lg px-3 py-2 text-xs">
            <select
              aria-label="Dashboard branch filter"
              value={selectedBranch}
              disabled={session.assignedBranch !== 'All Branches'}
              onChange={(e) => setSelectedBranch(e.target.value as BranchFilter)}
              className={`bg-transparent font-medium focus:outline-none cursor-pointer disabled:cursor-not-allowed ${
                isAdmin ? 'text-white' : 'text-gst-ink'
              }`}
            >
              <option value="All Branches">All Branches</option>
              <option value="Eluru">Eluru</option>
              <option value="Chintalapudi">Chintalapudi</option>
              <option value="Jangareddygudem">Jangareddygudem</option>
              <option value="B2B">B2B</option>
            </select>
          </div>
        </div>
      </div>

      {/* 8 KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard
          title="Total Leads"
          value={String(metrics.totalLeads)}
          description="Active & closed enquiries in scope"
          trend={`${metrics.qualifiedLeads} qualified+`}
          isAdmin={isAdmin}
        />
        <KpiCard
          title="Won Orders"
          value={String(metrics.wonOrders)}
          description="Confirmed solar installations"
          trend={`${metrics.lostLeads} lost`}
          isAdmin={isAdmin}
        />
        <KpiCard
          title="Total Pipeline & Order Value"
          value={formatCompactINR(metrics.pipelineValue)}
          description={formatINR(metrics.pipelineValue)}
          trend={`Won: ${formatCompactINR(metrics.wonValue)} • Active: ${formatCompactINR(metrics.activeQuoteValue)}`}
          isAdmin={isAdmin}
        />
        <KpiCard
          title="Total Collected Payments"
          value={formatCompactINR(metrics.totalCollected)}
          description={formatINR(metrics.totalCollected)}
          trend={`${metrics.bankDisbursedCount} settled accounts`}
          isAdmin={isAdmin}
        />
        <KpiCard
          title="Total Installed Projects"
          value={String(metrics.installedProjects)}
          description="Panels & inverter commissioned"
          trend={`Out of ${scopedProjects.length} projects`}
          isAdmin={isAdmin}
        />
        <KpiCard
          title="Pending Projects"
          value={String(metrics.pendingProjects)}
          description="Projects awaiting final completion"
          trend="Across 5 milestones"
          isAdmin={isAdmin}
        />
        <KpiCard
          title="Outstanding Customer Payments"
          value={formatCompactINR(metrics.customerContributionPending)}
          description="Customer share due"
          trend={`+${formatCompactINR(metrics.bankReleasePending)} bank pending`}
          isAdmin={isAdmin}
        />
        {canViewInventory ? (
          <KpiCard
            title="Warehouse Stock"
            value={`${inventoryHighlights.totalUnits} Units`}
            description={`Home: ${inventoryHighlights.homeTotal} • Office: ${inventoryHighlights.officeTotal}`}
            trend={`${inventoryHighlights.totalSkus} master SKUs`}
            isAdmin={isAdmin}
          />
        ) : (
          <KpiCard
            title="Bank Disbursements"
            value={`${metrics.bankDisbursedCount} Settled`}
            description={`${metrics.bankInProcessingCount} in bank processing`}
            trend={`${formatCompactINR(metrics.bankReleasePending)} bank pending`}
            isAdmin={isAdmin}
          />
        )}
      </div>

      {/* A. Sales Performance & Admin Inventory Highlights */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <Card className={canViewInventory ? 'xl:col-span-7 p-5' : 'xl:col-span-12 p-5'}>
          <div className="flex items-center justify-between mb-4">
            <h2 className={`text-base font-semibold ${isAdmin ? 'text-white' : 'text-gst-forest'}`}>
              Sales Performance &amp; Conversion Funnel
            </h2>
            <Link
              href="/leads"
              className={`text-xs font-medium hover:underline ${
                isAdmin ? 'text-white' : 'text-gst-primary'
              }`}
            >
              Open Leads
            </Link>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-5">
            <div className="rounded-xl bg-gst-canvas border border-gst-border p-3">
              <div className={`text-[11px] ${isAdmin ? 'text-white' : 'text-gst-muted'}`}>
                Leads Received
              </div>
              <div className={`text-xl font-semibold mt-1 ${isAdmin ? 'text-white' : 'text-gst-forest'}`}>
                {metrics.totalLeads}
              </div>
            </div>
            <div className="rounded-xl bg-gst-canvas border border-gst-border p-3">
              <div className={`text-[11px] ${isAdmin ? 'text-white' : 'text-gst-muted'}`}>
                Qualified Leads
              </div>
              <div className={`text-xl font-semibold mt-1 ${isAdmin ? 'text-white' : 'text-gst-forest'}`}>
                {metrics.qualifiedLeads}
              </div>
            </div>
            <div
              className={
                isAdmin
                  ? 'rounded-xl bg-gst-canvas border border-gst-border p-3'
                  : 'rounded-xl bg-gst-accent-soft border border-gst-accent-border p-3'
              }
            >
              <div className={`text-[11px] font-medium ${isAdmin ? 'text-white' : 'text-gst-figure'}`}>
                Won Orders
              </div>
              <div className={`text-xl font-semibold mt-1 ${isAdmin ? 'text-white' : 'text-gst-figure'}`}>
                {metrics.wonOrders}
              </div>
            </div>
            <div className="rounded-xl bg-gst-canvas border border-gst-border p-3">
              <div className={`text-[11px] ${isAdmin ? 'text-white' : 'text-gst-muted'}`}>
                Lost Orders
              </div>
              <div className={`text-xl font-semibold mt-1 ${isAdmin ? 'text-white' : 'text-gst-error-text'}`}>
                {metrics.lostLeads}
              </div>
            </div>
          </div>

          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={funnelData} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={isAdmin ? '#1E293B' : '#E5E7EB'} vertical={false} />
                <XAxis
                  dataKey="stage"
                  tick={{ fill: isAdmin ? '#FFFFFF' : '#6B7280', fontSize: 11 }}
                  axisLine={{ stroke: isAdmin ? '#1E293B' : '#E5E7EB' }}
                  tickLine={false}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fill: isAdmin ? '#FFFFFF' : '#6B7280', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  cursor={{ fill: isAdmin ? 'rgba(255, 255, 255, 0.08)' : 'rgba(21, 128, 61, 0.08)' }}
                  contentStyle={{
                    backgroundColor: isAdmin ? '#0F172A' : '#FFFFFF',
                    borderRadius: 10,
                    border: `1px solid ${isAdmin ? '#334155' : '#E5E7EB'}`,
                    color: isAdmin ? '#FFFFFF' : '#111827',
                    fontSize: 12,
                  }}
                />
                <Bar dataKey="count" name="Leads" fill={isAdmin ? '#3B82F6' : '#15803D'} radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        {/* Admin-Only Inventory Highlights */}
        {canViewInventory && (
          <Card className="xl:col-span-5 p-5 flex flex-col">
            <div className="flex items-center justify-between mb-4">
              <h2 className={`text-base font-semibold ${isAdmin ? 'text-white' : 'text-gst-forest'}`}>
                Inventory Highlights
              </h2>
              <Link
                href="/inventory"
                className={`text-xs font-medium hover:underline ${
                  isAdmin ? 'text-white' : 'text-gst-primary'
                }`}
              >
                Open Inventory
              </Link>
            </div>

            <div className="grid grid-cols-2 gap-3 mb-4">
              <div className="rounded-xl border border-gst-border bg-gst-canvas p-3">
                <div className={`text-[11px] ${isAdmin ? 'text-white' : 'text-gst-muted'}`}>
                  POTHUNURU (HOME)
                </div>
                <div className={`text-xl font-semibold mt-1 ${isAdmin ? 'text-white' : 'text-gst-forest'}`}>
                  {inventoryHighlights.homeTotal}
                </div>
                <div className={`text-[10px] mt-0.5 ${isAdmin ? 'text-white' : 'text-gst-muted'}`}>
                  {inventoryHighlights.homeSkus} SKUs in stock
                </div>
              </div>
              <div className="rounded-xl border border-gst-border bg-gst-canvas p-3">
                <div className={`text-[11px] ${isAdmin ? 'text-white' : 'text-gst-muted'}`}>
                  ELURU (OFFICE)
                </div>
                <div className={`text-xl font-semibold mt-1 ${isAdmin ? 'text-white' : 'text-gst-forest'}`}>
                  {inventoryHighlights.officeTotal}
                </div>
                <div className={`text-[10px] mt-0.5 ${isAdmin ? 'text-white' : 'text-gst-muted'}`}>
                  {inventoryHighlights.officeSkus} SKUs in stock
                </div>
              </div>
            </div>

            <div className={`text-[11px] font-semibold mb-2 ${isAdmin ? 'text-white' : 'text-gst-muted'}`}>
              Recent Stock Movements ({stockMovements.length})
            </div>

            <div className="space-y-2 flex-1 overflow-y-auto max-h-[210px] pr-1">
              {inventoryHighlights.recentMovements.length === 0 ? (
                <div className={`rounded-xl border border-dashed border-gst-border p-5 text-center text-xs ${isAdmin ? 'text-white' : 'text-gst-muted'}`}>
                  Master catalog loaded ({inventoryHighlights.totalSkus} SKUs). Log stock in/out in Inventory Management.
                </div>
              ) : (
                inventoryHighlights.recentMovements.map((mov) => (
                  <Link
                    key={mov.id}
                    href="/inventory"
                    className="flex items-center justify-between gap-2 rounded-xl border border-gst-border hover:border-gst-primary bg-gst-canvas/70 p-2.5 text-xs transition-colors"
                  >
                    <div className="min-w-0">
                      <div className={`font-medium truncate ${isAdmin ? 'text-white' : 'text-gst-ink'}`}>
                        {mov.itemLabel}
                      </div>
                      <div className={`text-[10px] mt-0.5 ${isAdmin ? 'text-white' : 'text-gst-muted'}`}>
                        {mov.branch} • {formatDateTime(mov.timestamp)}
                      </div>
                    </div>
                    {isAdmin ? (
                      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border border-slate-700 bg-slate-800 text-white whitespace-nowrap">
                        {mov.quantity > 0 ? `+${mov.quantity}` : mov.quantity}
                      </span>
                    ) : (
                      <Badge tone={mov.quantity > 0 ? 'green' : 'warning'}>
                        {mov.quantity > 0 ? `+${mov.quantity}` : mov.quantity}
                      </Badge>
                    )}
                  </Link>
                ))
              )}
            </div>
          </Card>
        )}
      </div>

      {/* B. Project Progress */}
      <Card className="p-5">
        <div className="flex items-center justify-between mb-4">
          <h2 className={`text-base font-semibold ${isAdmin ? 'text-white' : 'text-gst-forest'}`}>
            Project Progress Breakdown
          </h2>
          <Link
            href="/projects"
            className={`text-xs font-medium hover:underline ${
              isAdmin ? 'text-white' : 'text-gst-primary'
            }`}
          >
            Manage Projects
          </Link>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {projectStageCards.map((stage) => (
            <div
              key={stage.key}
              className="rounded-xl border border-gst-border bg-gst-canvas p-4 space-y-3"
            >
              <div className={`text-sm font-semibold ${isAdmin ? 'text-white' : 'text-gst-forest'}`}>
                {stage.label}
              </div>
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="bg-gst-surface rounded-lg border border-gst-border px-2.5 py-2">
                  <div className={`text-[10px] ${isAdmin ? 'text-white' : 'text-gst-muted'}`}>
                    Pending
                  </div>
                  <div className={`text-base font-semibold ${isAdmin ? 'text-white' : 'text-gst-warning-text'}`}>
                    {stage.counts.Pending}
                  </div>
                </div>
                <div className="bg-gst-surface rounded-lg border border-gst-border px-2.5 py-2">
                  <div className={`text-[10px] ${isAdmin ? 'text-white' : 'text-gst-muted'}`}>
                    In Progress
                  </div>
                  <div className={`text-base font-semibold ${isAdmin ? 'text-white' : 'text-gst-forest'}`}>
                    {stage.counts['In Progress']}
                  </div>
                </div>
                <div className="bg-gst-surface rounded-lg border border-gst-border px-2.5 py-2">
                  <div className={`text-[10px] ${isAdmin ? 'text-white' : 'text-gst-muted'}`}>
                    Completed
                  </div>
                  <div className={`text-base font-semibold ${isAdmin ? 'text-white' : 'text-gst-primary'}`}>
                    {stage.counts.Completed}
                  </div>
                </div>
                <div className="bg-gst-surface rounded-lg border border-gst-border px-2.5 py-2">
                  <div className={`text-[10px] ${isAdmin ? 'text-white' : 'text-gst-muted'}`}>
                    Needs Review
                  </div>
                  <div className={`text-base font-semibold ${isAdmin ? 'text-white' : 'text-gst-error-text'}`}>
                    {stage.counts['Needs Review']}
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      </Card>

      {/* C. Payment Overview & E. Branch Performance */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <Card className="xl:col-span-5 p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className={`text-base font-semibold ${isAdmin ? 'text-white' : 'text-gst-forest'}`}>
              Payment Overview
            </h2>
            <Link
              href="/payments"
              className={`text-xs font-medium hover:underline ${
                isAdmin ? 'text-white' : 'text-gst-primary'
              }`}
            >
              Open Payments
            </Link>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="rounded-xl border border-gst-border bg-gst-canvas p-4">
              <div className={`text-xs ${isAdmin ? 'text-white' : 'text-gst-muted'}`}>
                Customer Contribution Pending
              </div>
              <div className={`text-xl font-semibold mt-1 ${isAdmin ? 'text-white' : 'text-gst-forest'}`}>
                {formatINR(metrics.customerContributionPending)}
              </div>
              <div className={`text-[11px] mt-1 ${isAdmin ? 'text-white' : 'text-gst-muted'}`}>
                Remaining customer share balance
              </div>
            </div>

            <div className="rounded-xl border border-gst-border bg-gst-canvas p-4">
              <div className={`text-xs ${isAdmin ? 'text-white' : 'text-gst-muted'}`}>
                Bank Release Pending
              </div>
              <div className={`text-xl font-semibold mt-1 ${isAdmin ? 'text-white' : 'text-gst-forest'}`}>
                {formatINR(metrics.bankReleasePending)}
              </div>
              <div className={`text-[11px] mt-1 ${isAdmin ? 'text-white' : 'text-gst-muted'}`}>
                Remaining bank loan disbursements
              </div>
            </div>

            <div className="rounded-xl border border-gst-border bg-gst-surface p-4">
              <div className={`text-xs ${isAdmin ? 'text-white' : 'text-gst-muted'}`}>
                In Bank Processing
              </div>
              <div className={`text-xl font-semibold mt-1 ${isAdmin ? 'text-white' : 'text-gst-warning-text'}`}>
                {metrics.bankInProcessingCount}
              </div>
            </div>

            <div className="rounded-xl border border-gst-border bg-gst-surface p-4">
              <div className={`text-xs ${isAdmin ? 'text-white' : 'text-gst-muted'}`}>
                Disbursed / Settled
              </div>
              <div className={`text-xl font-semibold mt-1 ${isAdmin ? 'text-white' : 'text-gst-primary'}`}>
                {metrics.bankDisbursedCount}
              </div>
            </div>
          </div>
        </Card>

        <Card className="xl:col-span-7 p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className={`text-base font-semibold ${isAdmin ? 'text-white' : 'text-gst-forest'}`}>
              Branch Performance Comparison
            </h2>
            {isAdmin ? (
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border border-slate-700 bg-slate-800 text-white whitespace-nowrap">
                {session.assignedBranch !== 'All Branches'
                  ? `${session.assignedBranch} Only`
                  : '4 Active Branches'}
              </span>
            ) : (
              <Badge tone="green">
                {session.assignedBranch !== 'All Branches'
                  ? `${session.assignedBranch} Only`
                  : '4 Active Branches'}
              </Badge>
            )}
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className={`border-b border-gst-border ${isAdmin ? 'text-white' : 'text-gst-muted'}`}>
                  <th className="py-2.5 pr-3 font-medium">Branch</th>
                  <th className="py-2.5 px-3 font-medium">Leads</th>
                  <th className="py-2.5 px-3 font-medium">Won</th>
                  <th className="py-2.5 px-3 font-medium">Pipeline &amp; Order Value</th>
                  <th className="py-2.5 px-3 font-medium">Projects</th>
                  <th className="py-2.5 px-3 font-medium">Collected</th>
                  <th className="py-2.5 pl-3 font-medium">Target</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gst-border">
                {branchComparison.map((row) => (
                  <tr
                    key={row.branch}
                    className={
                      selectedBranch === row.branch
                        ? 'bg-gst-light/50 font-medium'
                        : 'hover:bg-gst-canvas'
                    }
                  >
                    <td className={`py-3 pr-3 font-semibold ${isAdmin ? 'text-white' : 'text-gst-forest'}`}>
                      {row.branch}
                    </td>
                    <td className={`py-3 px-3 ${isAdmin ? 'text-white' : 'text-gst-ink'}`}>
                      {row.leadsCount}
                    </td>
                    <td className={`py-3 px-3 font-semibold ${isAdmin ? 'text-white' : 'text-gst-primary'}`}>
                      {row.wonCount}
                    </td>
                    <td className={`py-3 px-3 ${isAdmin ? 'text-white' : 'text-gst-ink'}`}>
                      {formatINR(row.pipelineValue)}
                    </td>
                    <td className={`py-3 px-3 ${isAdmin ? 'text-white' : 'text-gst-ink'}`}>
                      {row.projectsCount}
                    </td>
                    <td className={`py-3 px-3 ${isAdmin ? 'text-white' : 'text-gst-primary'}`}>
                      {formatINR(row.collected)}
                    </td>
                    <td className="py-3 pl-3 min-w-[110px]">
                      <div className="flex items-center gap-2">
                        <div className="flex-1 h-2 bg-gst-light rounded-full overflow-hidden">
                          <div
                            className={`h-full rounded-full ${isAdmin ? 'bg-white' : 'bg-gst-primary'}`}
                            style={{ width: `${row.targetPct}%` }}
                          />
                        </div>
                        <span className={`text-[11px] w-8 text-right ${isAdmin ? 'text-white' : 'text-gst-muted'}`}>
                          {row.targetPct}%
                        </span>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      </div>
    </div>
  );
}

function KpiCard({
  title,
  value,
  description,
  trend,
  isAdmin,
}: {
  title: string;
  value: string;
  description: string;
  trend: string;
  isAdmin: boolean;
}) {
  return (
    <Card className="p-4 flex flex-col justify-between">
      <div>
        <span className={`text-xs font-medium ${isAdmin ? 'text-white' : 'text-gst-muted'}`}>
          {title}
        </span>
      </div>
      <div className="mt-2">
        <div
          className={`text-2xl font-semibold tracking-tight ${
            isAdmin ? 'text-white' : 'text-gst-figure'
          }`}
        >
          {value}
        </div>
        <div className={`text-[11px] mt-1 truncate ${isAdmin ? 'text-white' : 'text-gst-muted'}`}>
          {description}
        </div>
      </div>
      <div
        className={`mt-3 pt-2.5 border-t border-gst-border text-[11px] font-medium ${
          isAdmin ? 'text-white' : 'text-gst-figure'
        }`}
      >
        <span>{trend}</span>
      </div>
    </Card>
  );
}
