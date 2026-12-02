'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  Calculator,
  CheckCircle2,
  Clock,
  Download,
  Edit2,
  Eye,
  FolderKanban,
  Layers,
  Plus,
  Search,
  Shield,
  Trash2,
} from 'lucide-react';
import { ModuleGuard } from '@/components/layout/AppShell';
import {
  Badge,
  Card,
  EmptyState,
  Modal,
  getStageTone,
} from '@/components/common/ui';
import { useGraceStore } from '@/lib/repositories/grace-store';
import {
  calculateBlendedGst,
  calculateSolarPerformance,
} from '@/lib/business-rules/solar-calculator';
import { downloadCsv, formatDate, formatINR } from '@/lib/utils';
import type {
  BomCategory,
  BomLineItem,
  BranchFilter,
  Project,
  ProjectBomCosting,
  StageStatus,
} from '@/types';

const STAGE_STATUS_OPTIONS: StageStatus[] = [
  'Not reviewed',
  'Not required',
  'Not scheduled',
  'Not applicable',
  'Pending',
  'Scheduled',
  'In progress',
  'Completed',
  'Needs review',
  'Replacement pending',
  'Replaced',
  'Redemption pending',
  'Redeemed',
];

const BOM_CATEGORIES: BomCategory[] = [
  'Panels',
  'Inverter',
  'DC DB',
  'AC DB',
  'Mounting Structure',
  'Earthing',
  'Lightning Arrester',
  'Cables',
  'Civil Work',
  'Additional / Miscellaneous',
];

const STAGE_META: {
  key: 'meterNameChange' | 'civilWork' | 'installation' | 'netMeter' | 'subsidy';
  label: string;
  operationalRequirement: string;
}[] = [
  {
    key: 'meterNameChange',
    label: '1. Meter Name Change',
    operationalRequirement:
      'Verify electricity service number matches applicant Aadhaar/PAN for PM Surya Ghar eligibility.',
  },
  {
    key: 'civilWork',
    label: '2. Civil Work',
    operationalRequirement:
      'Confirm roof waterproofing, mounting pillar casting, and concrete curing before structure erection.',
  },
  {
    key: 'installation',
    label: '3. Installation',
    operationalRequirement:
      'Complete module mounting, inverter AC/DC wiring, lightning arrester, and earthing pits.',
  },
  {
    key: 'netMeter',
    label: '4. Net Meter',
    operationalRequirement:
      'Pay DISCOM meter testing fee, complete AE site inspection, and record bi-directional meter serial.',
  },
  {
    key: 'subsidy',
    label: '5. Subsidy',
    operationalRequirement:
      'Upload commissioning certificate & geotagged photo on National Portal and confirm DBT bank credit.',
  },
];

const TODAY_REF = '2026-11-29';

function isProjectDelayed(p: Project): boolean {
  return p.overallProgress < 100 && p.expectedCompletionDate < TODAY_REF;
}

function needsAttention(p: Project): boolean {
  const attentionStatuses: StageStatus[] = [
    'Needs review',
    'Pending',
    'Replacement pending',
    'Redemption pending',
  ];
  const hasReview =
    attentionStatuses.includes(p.meterNameChange.status) ||
    attentionStatuses.includes(p.civilWork.status) ||
    attentionStatuses.includes(p.installation.status) ||
    attentionStatuses.includes(p.netMeter.status) ||
    attentionStatuses.includes(p.subsidy.status);
  return hasReview || isProjectDelayed(p);
}

function createFallbackBom(project: Project): ProjectBomCosting {
  const panelWattage = 585;
  const qty = Math.max(1, Math.round((project.systemCapacityKw * 1000) / panelWattage));
  return {
    customerType: project.branch === 'B2B' ? 'Commercial' : 'Residential',
    lockTotalBudget: false,
    lockedTotalBudgetInr: 0,
    bankCoveragePct: 90,
    insuranceBorneBy: 'Company',
    tariffInrPerUnit: 10,
    items: [
      {
        id: `bom-panel-${Date.now()}`,
        category: 'Panels',
        itemName: 'Waaree — BiN-08-585 (585Wp)',
        brand: 'Waaree',
        spec: 'BiN-08-585',
        qty,
        wattagePerUnit: panelWattage,
        unitPrice: 0,
      },
      {
        id: `bom-inv-${Date.now()}`,
        category: 'Inverter',
        itemName: 'Polycab — PSIS3K6',
        brand: 'Polycab',
        spec: 'PSIS3K6',
        qty: 1,
        unitPrice: 0,
      },
      {
        id: `bom-bos-${Date.now()}`,
        category: 'Mounting Structure',
        itemName: 'HDGI Mounting Kit',
        brand: 'HDGI',
        spec: '40 x 70 x 40 mm C Channel',
        dimension: '4 Ft / 6 Ft',
        qty: 1,
        unitPrice: 0,
      },
    ],
  };
}

export default function ProjectsPage() {
  return (
    <ModuleGuard module="projects">
      <ProjectsContent />
    </ModuleGuard>
  );
}

function ProjectsContent() {
  const { projects, employees, inventoryItems, selectedBranch, can, updateProject } =
    useGraceStore();

  const [search, setSearch] = useState('');
  const [branchFilter, setBranchFilter] = useState<BranchFilter>('All Branches');
  const [statusFilter, setStatusFilter] = useState<
    'All' | 'Not Started' | 'In Progress' | 'Completed' | 'Needs Attention'
  >('All');

  const [selectedProject, setSelectedProject] = useState<Project | null>(null);
  const [draftProject, setDraftProject] = useState<Project | null>(null);
  const [modalTab, setModalTab] = useState<'bom' | 'stages'>('bom');
  const [newTaskText, setNewTaskText] = useState('');

  const effectiveBranch =
    selectedBranch !== 'All Branches' ? selectedBranch : branchFilter;

  const branchScoped = useMemo(
    () =>
      projects.filter(
        (p) => effectiveBranch === 'All Branches' || p.branch === effectiveBranch
      ),
    [projects, effectiveBranch]
  );

  const overview = useMemo(() => {
    const total = branchScoped.length;
    const notStarted = branchScoped.filter((p) => p.overallProgress === 0).length;
    const completed = branchScoped.filter((p) => p.overallProgress === 100).length;
    const inProgress = branchScoped.filter(
      (p) => p.overallProgress > 0 && p.overallProgress < 100
    ).length;
    const attention = branchScoped.filter(needsAttention).length;
    return { total, notStarted, inProgress, completed, attention };
  }, [branchScoped]);

  const filteredProjects = useMemo(() => {
    const q = search.trim().toLowerCase();
    return branchScoped.filter((p) => {
      if (statusFilter === 'Not Started' && p.overallProgress > 0) return false;
      if (
        statusFilter === 'In Progress' &&
        (p.overallProgress === 0 || p.overallProgress === 100)
      ) {
        return false;
      }
      if (statusFilter === 'Completed' && p.overallProgress < 100) return false;
      if (statusFilter === 'Needs Attention' && !needsAttention(p)) return false;

      if (q) {
        const hay = `${p.customerName} ${p.leadId} ${p.id} ${p.assignedEmployeeName}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [branchScoped, search, statusFilter]);

  function openProjectModal(project: Project, tab: 'bom' | 'stages' = 'bom') {
    const cloned = structuredClone(project);
    if (!cloned.bom) {
      cloned.bom = createFallbackBom(cloned);
    } else if (cloned.bom.lockTotalBudget) {
      cloned.bom.lockTotalBudget = false;
    }
    setSelectedProject(project);
    setDraftProject(cloned);
    setModalTab(tab);
    setNewTaskText('');
  }

  useEffect(() => {
    if (typeof window === 'undefined' || projects.length === 0) return;
    const params = new URLSearchParams(window.location.search);
    const targetLeadId = params.get('leadId');
    const requestedTab = params.get('tab') === 'stages' ? 'stages' : 'bom';
    if (!targetLeadId) return;
    const found = projects.find((p) => p.leadId === targetLeadId);
    if (found && (!selectedProject || selectedProject.id !== found.id)) {
      openProjectModal(found, requestedTab);
      window.history.replaceState({}, '', '/projects');
    }
  }, [projects, selectedProject]);

  // Live BOM & Engineering Calculations (strictly forward-summed from BOM items)
  const liveBomMetrics = useMemo(() => {
    if (!draftProject?.bom) return null;
    const bom = draftProject.bom;
    const panelItems = bom.items.filter((i) => i.category === 'Panels');
    const panelCount = panelItems.reduce((s, i) => s + i.qty, 0);
    const totalWatts = panelItems.reduce(
      (s, i) => s + i.qty * (i.wattagePerUnit || 0),
      0
    );
    const effectiveBaseCost = bom.items.reduce(
      (s, i) => s + i.qty * i.unitPrice,
      0
    );

    const gst = calculateBlendedGst({
      baseCost: effectiveBaseCost,
      bankCoveragePct: bom.bankCoveragePct,
      insuranceBorneBy: bom.insuranceBorneBy,
    });

    const solar = calculateSolarPerformance(
      totalWatts,
      bom.customerType,
      bom.tariffInrPerUnit || 10
    );

    const ratePerWatt =
      totalWatts > 0 ? Number((effectiveBaseCost / totalWatts).toFixed(2)) : 0;

    return {
      panelCount,
      totalWatts,
      ratePerWatt,
      itemSumBase: effectiveBaseCost,
      effectiveBaseCost,
      gst,
      solar,
    };
  }, [draftProject]);

  function updateBomField<K extends keyof ProjectBomCosting>(
    field: K,
    value: ProjectBomCosting[K]
  ) {
    if (!draftProject?.bom) return;
    setDraftProject({
      ...draftProject,
      bom: {
        ...draftProject.bom,
        [field]: value,
      },
    });
  }

  function updateBomLineItem(itemId: string, patch: Partial<BomLineItem>) {
    if (!draftProject?.bom) return;
    setDraftProject({
      ...draftProject,
      bom: {
        ...draftProject.bom,
        items: draftProject.bom.items.map((it) =>
          it.id === itemId ? { ...it, ...patch } : it
        ),
      },
    });
  }

  function addBomLineItem(category: BomCategory) {
    if (!draftProject?.bom) return;
    const newItem: BomLineItem = {
      id: `bom-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      category,
      itemName:
        category === 'Panels'
          ? 'Waaree — BiN-08-585 (585Wp)'
          : category === 'Inverter'
          ? 'Polycab — PSIS3K6'
          : category === 'Additional / Miscellaneous'
          ? ''
          : `${category} Component`,
      brand: category === 'Cables' ? 'Havells' : category === 'Panels' ? 'Waaree' : 'Standard',
      spec: category === 'Panels' ? 'BiN-08-585' : '',
      dimension: category === 'Mounting Structure' ? '4 Ft' : undefined,
      qty: 1,
      wattagePerUnit: category === 'Panels' ? 585 : undefined,
      unitPrice: 0,
    };
    setDraftProject({
      ...draftProject,
      bom: {
        ...draftProject.bom,
        items: [...draftProject.bom.items, newItem],
      },
    });
  }

  function handleBomItemNameChange(itemId: string, nextValue: string) {
    const matched = inventoryItems.find(
      (it) =>
        `${it.brand} — ${it.modelSpec} (${it.sku})`.toLowerCase() ===
        nextValue.trim().toLowerCase()
    );
    if (!matched) {
      updateBomLineItem(itemId, { itemName: nextValue });
      return;
    }
    const wattMatch = matched.modelSpec.match(/(\d{3,4})\s*Wp?/i);
    updateBomLineItem(itemId, {
      itemName: `${matched.brand} — ${matched.modelSpec}`,
      brand: matched.brand,
      spec: matched.sku,
      wattagePerUnit:
        matched.category === 'Panel' && wattMatch
          ? Number(wattMatch[1])
          : undefined,
    });
  }

  function deleteBomLineItem(itemId: string) {
    if (!draftProject?.bom) return;
    setDraftProject({
      ...draftProject,
      bom: {
        ...draftProject.bom,
        items: draftProject.bom.items.filter((it) => it.id !== itemId),
      },
    });
  }

  function handleSaveProject(e: React.FormEvent) {
    e.preventDefault();
    if (!draftProject) return;
    const emp = employees.find((em) => em.id === draftProject.assignedEmployeeId);
    updateProject({
      ...draftProject,
      assignedEmployeeName: emp?.name || draftProject.assignedEmployeeName,
    });
    setSelectedProject(null);
    setDraftProject(null);
  }

  function handleExportCsv() {
    downloadCsv(
      `grace-solar-projects-${new Date().toISOString().slice(0, 10)}.csv`,
      [
        'Project ID',
        'Lead ID',
        'Customer Name',
        'Branch',
        'Capacity (kW)',
        'Project Value',
        'Assigned Employee',
        'Meter Name Change',
        'Civil Work',
        'Installation',
        'Net Meter',
        'Subsidy',
        'Overall Progress %',
        'Last Updated',
      ],
      filteredProjects.map((p) => [
        p.id,
        p.leadId,
        p.customerName,
        p.branch,
        p.systemCapacityKw,
        p.projectValue,
        p.assignedEmployeeName,
        p.meterNameChange.status,
        p.civilWork.status,
        p.installation.status,
        p.netMeter.status,
        p.subsidy.status,
        p.overallProgress,
        p.lastUpdated,
      ])
    );
  }

  const canEdit = can('projects', 'edit');

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <h1 className="text-2xl font-semibold tracking-tight text-gst-forest">
          Project Management
        </h1>

        {can('projects', 'export') && (
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-gst-primary hover:bg-gst-deep text-xs font-medium text-gst-on-primary self-start cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export Projects CSV</span>
          </button>
        )}
      </div>

      {/* Overview KPI Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3.5">
        <OverviewStat label="Total Projects" value={overview.total} tone="forest" />
        <OverviewStat label="Not Started" value={overview.notStarted} tone="neutral" />
        <OverviewStat label="In Progress" value={overview.inProgress} tone="green" />
        <OverviewStat label="Completed" value={overview.completed} tone="green" />
        <OverviewStat label="Needing Attention" value={overview.attention} tone="error" />
      </div>

      {/* Filters */}
      <Card className="p-4 flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
        <div className="flex flex-1 flex-wrap gap-2.5">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="w-3.5 h-3.5 text-gst-muted absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search customer, Lead ID, Project ID, or assignee..."
              className="w-full pl-8 pr-3 py-2 rounded-lg border border-gst-border bg-gst-canvas focus:bg-gst-surface text-xs text-gst-ink focus:outline-none focus:border-gst-primary"
            />
          </div>

          <select
            aria-label="Filter projects by branch"
            value={effectiveBranch}
            disabled={selectedBranch !== 'All Branches'}
            onChange={(e) => setBranchFilter(e.target.value as BranchFilter)}
            className="rounded-lg border border-gst-border bg-gst-surface px-3 py-2 text-xs text-gst-ink disabled:bg-gst-canvas"
          >
            <option value="All Branches">All Branches</option>
            <option value="Eluru">Eluru</option>
            <option value="Chintalapudi">Chintalapudi</option>
            <option value="Jangareddygudem">Jangareddygudem</option>
            <option value="B2B">B2B</option>
          </select>

          <select
            aria-label="Filter projects by status"
            value={statusFilter}
            onChange={(e) =>
              setStatusFilter(
                e.target.value as
                  | 'All'
                  | 'Not Started'
                  | 'In Progress'
                  | 'Completed'
                  | 'Needs Attention'
              )
            }
            className="rounded-lg border border-gst-border bg-gst-surface px-3 py-2 text-xs text-gst-ink"
          >
            <option value="All">All Project Statuses</option>
            <option value="Not Started">Not Started</option>
            <option value="In Progress">In Progress</option>
            <option value="Completed">Completed</option>
            <option value="Needs Attention">Needs Attention / Delayed</option>
          </select>
        </div>

        <div className="text-xs text-gst-muted">
          Showing <strong className="text-gst-forest">{filteredProjects.length}</strong> projects
        </div>
      </Card>

      {/* Projects Listing Table */}
      <Card className="overflow-hidden">
        {filteredProjects.length === 0 ? (
          <EmptyState
            icon={<FolderKanban className="w-6 h-6" />}
            title="No projects match your filters"
            description="Adjust your branch or status filters, or add a new lead."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs whitespace-nowrap">
              <thead className="bg-gst-canvas border-b border-gst-border text-gst-muted">
                <tr>
                  <th className="py-3 px-3 font-medium">Customer Name</th>
                  <th className="py-3 px-3 font-medium">Lead ID</th>
                  <th className="py-3 px-3 font-medium">Branch</th>
                  <th className="py-3 px-3 font-medium">Capacity</th>
                  <th className="py-3 px-3 font-medium">Project Value</th>
                  <th className="py-3 px-3 font-medium">Project Manager</th>
                  <th className="py-3 px-3 font-medium">Meter Name Change</th>
                  <th className="py-3 px-3 font-medium">Civil Work</th>
                  <th className="py-3 px-3 font-medium">Installation</th>
                  <th className="py-3 px-3 font-medium">Net Meter</th>
                  <th className="py-3 px-3 font-medium">Subsidy</th>
                  <th className="py-3 px-3 font-medium">Overall Progress</th>
                  <th className="py-3 px-3 font-medium">Last Updated</th>
                  <th className="py-3 px-4 font-medium text-right sticky right-0 bg-gst-canvas border-l border-gst-border">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gst-border">
                {filteredProjects.map((project) => {
                  const delayed = isProjectDelayed(project);
                  return (
                    <tr
                      key={project.id}
                      className={
                        delayed
                          ? 'bg-[#C84D4D]/[0.03] hover:bg-[#C84D4D]/[0.07]'
                          : 'hover:bg-gst-light/35'
                      }
                    >
                      <td className="py-3 px-3">
                        <div className="font-semibold text-gst-forest flex items-center gap-1.5">
                          <span>{project.customerName}</span>
                          {delayed && (
                            <span
                              title={`Delayed beyond ${formatDate(project.expectedCompletionDate)}`}
                              className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-gst-error-text bg-[#C84D4D]/10 px-1.5 py-0.5 rounded"
                            >
                              <Clock className="w-2.5 h-2.5" />
                              Delayed
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-3 font-mono text-[11px] text-gst-muted">
                        <Link href={`/leads/${project.leadId}`} className="hover:underline">
                          {project.leadId}
                        </Link>
                      </td>
                      <td className="py-3 px-3 text-gst-ink">{project.branch}</td>
                      <td className="py-3 px-3 font-medium text-gst-forest">
                        {project.systemCapacityKw} kW
                      </td>
                      <td className="py-3 px-3 font-semibold text-gst-figure">
                        {project.projectValue > 0 ? (
                          formatINR(project.projectValue)
                        ) : (
                          <Badge tone="warning">Pending BOM</Badge>
                        )}
                      </td>
                      <td className="py-3 px-3 text-gst-ink">
                        {project.assignedEmployeeName}
                      </td>
                      <td className="py-3 px-3">
                        <Badge tone={getStageTone(project.meterNameChange.status)}>
                          {project.meterNameChange.status}
                        </Badge>
                      </td>
                      <td className="py-3 px-3">
                        <Badge tone={getStageTone(project.civilWork.status)}>
                          {project.civilWork.status}
                        </Badge>
                      </td>
                      <td className="py-3 px-3">
                        <Badge tone={getStageTone(project.installation.status)}>
                          {project.installation.status}
                        </Badge>
                      </td>
                      <td className="py-3 px-3">
                        <Badge tone={getStageTone(project.netMeter.status)}>
                          {project.netMeter.status}
                        </Badge>
                      </td>
                      <td className="py-3 px-3">
                        <Badge tone={getStageTone(project.subsidy.status)}>
                          {project.subsidy.status}
                        </Badge>
                      </td>
                      <td className="py-3 px-3 min-w-[130px]">
                        <div className="flex items-center gap-2">
                          <div className="flex-1 h-2 bg-gst-light rounded-full overflow-hidden">
                            <div
                              className="h-full bg-gst-primary rounded-full transition-all"
                              style={{ width: `${project.overallProgress}%` }}
                            />
                          </div>
                          <span className="font-semibold text-gst-forest w-9 text-right">
                            {project.overallProgress}%
                          </span>
                        </div>
                      </td>
                      <td className="py-3 px-3 text-gst-muted">
                        {formatDate(project.lastUpdated)}
                      </td>
                      <td className="py-3 px-4 text-right sticky right-0 bg-gst-surface border-l border-gst-border">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openProjectModal(project, 'bom')}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-gst-primary hover:bg-gst-deep text-[11px] font-medium text-gst-on-primary cursor-pointer"
                          >
                            <Calculator className="w-3 h-3" />
                            <span>BOM &amp; Costing</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => openProjectModal(project, 'stages')}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-gst-primary hover:bg-gst-deep text-[11px] font-medium text-gst-on-primary cursor-pointer"
                          >
                            {canEdit ? <Edit2 className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                            <span>Stages</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Project BOM, Costing & Execution Modal */}
      <Modal
        open={Boolean(selectedProject && draftProject)}
        onClose={() => {
          setSelectedProject(null);
          setDraftProject(null);
        }}
        title={
          draftProject
            ? `${draftProject.id} — ${draftProject.customerName} (${draftProject.branch})`
            : 'Project Details'
        }
        maxWidth="max-w-6xl"
      >
        {draftProject && draftProject.bom && liveBomMetrics && (
          <form onSubmit={handleSaveProject} className="space-y-5 text-xs">
            {/* Modal Sub-Tabs */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gst-border pb-3">
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setModalTab('bom')}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border font-medium cursor-pointer ${
                    modalTab === 'bom'
                      ? 'bg-gst-primary text-gst-on-primary border-gst-primary shadow-sm'
                      : 'bg-gst-accent-soft text-gst-forest border-gst-accent-border hover:bg-gst-primary hover:text-gst-on-primary'
                  }`}
                >
                  <Layers className="w-3.5 h-3.5" />
                  <span>Bill of Materials &amp; Costing</span>
                </button>
                <button
                  type="button"
                  onClick={() => setModalTab('stages')}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border font-medium cursor-pointer ${
                    modalTab === 'stages'
                      ? 'bg-gst-primary text-gst-on-primary border-gst-primary shadow-sm'
                      : 'bg-gst-accent-soft text-gst-forest border-gst-accent-border hover:bg-gst-primary hover:text-gst-on-primary'
                  }`}
                >
                  <FolderKanban className="w-3.5 h-3.5" />
                  <span>Execution Stages ({draftProject.overallProgress}%)</span>
                </button>
              </div>

              <div className="flex items-center gap-2 text-[11px] text-gst-muted">
                <span>Panels: <strong className="text-gst-forest">{liveBomMetrics.panelCount}</strong></span>
                <span>&middot;</span>
                <span>Capacity: <strong className="text-gst-figure">{liveBomMetrics.solar.capacityKw} kW</strong></span>
                <span>&middot;</span>
                <span>Syncs directly with Payments</span>
              </div>
            </div>

            {modalTab === 'bom' && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                {/* Left Column: Customer Specs + 9 BOM Categories */}
                <div className="lg:col-span-8 space-y-4">
                  {/* Top Summary Pills */}
                  <div className="flex flex-wrap gap-1.5">
                    {BOM_CATEGORIES.map((cat) => {
                      const catItems = draftProject.bom!.items.filter(
                        (i) => i.category === cat
                      );
                      const count =
                        cat === 'Panels'
                          ? `${liveBomMetrics.panelCount} × ${catItems[0]?.wattagePerUnit || 585}W`
                          : `${catItems.reduce((s, i) => s + i.qty, 0)}`;
                      return (
                        <span
                          key={cat}
                          className="px-2.5 py-1 rounded-full bg-gst-canvas border border-gst-border text-[11px] text-gst-ink"
                        >
                          <strong className="text-gst-forest">{cat}</strong> {count}
                        </span>
                      );
                    })}
                  </div>

                  {/* Costing & Tax Controls */}
                  <div className="rounded-xl border border-gst-border bg-gst-canvas p-4 space-y-3">
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                      <div>
                        <label className="block text-[11px] font-medium text-gst-muted mb-1">
                          Customer Type
                        </label>
                        <select
                          disabled={!canEdit}
                          value={draftProject.bom.customerType}
                          onChange={(e) =>
                            updateBomField(
                              'customerType',
                              e.target.value as 'Residential' | 'Commercial'
                            )
                          }
                          className="w-full rounded-lg border border-gst-border bg-gst-surface px-2.5 py-1.5 text-xs"
                        >
                          <option value="Residential">Residential</option>
                          <option value="Commercial">Commercial</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-gst-muted mb-1">
                          Plant Capacity (kW)
                        </label>
                        <input
                          type="text"
                          readOnly
                          value={`${liveBomMetrics.solar.capacityKw} kW (${liveBomMetrics.totalWatts} W)`}
                          className="w-full rounded-lg border border-gst-border bg-gst-surface px-2.5 py-1.5 text-xs font-semibold text-gst-figure"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-gst-muted mb-1">
                          Bank Coverage % (5% GST)
                        </label>
                        <input
                          type="number"
                          min="0"
                          max="100"
                          disabled={!canEdit}
                          value={draftProject.bom.bankCoveragePct}
                          onChange={(e) =>
                            updateBomField(
                              'bankCoveragePct',
                              Math.min(100, Math.max(0, Number(e.target.value) || 0))
                            )
                          }
                          className="w-full rounded-lg border border-gst-border bg-gst-surface px-2.5 py-1.5 text-xs font-medium"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-gst-muted mb-1">
                          Insurance Borne By
                        </label>
                        <select
                          disabled={!canEdit}
                          value={draftProject.bom.insuranceBorneBy}
                          onChange={(e) =>
                            updateBomField(
                              'insuranceBorneBy',
                              e.target.value as 'Company' | 'Customer'
                            )
                          }
                          className="w-full rounded-lg border border-gst-border bg-gst-surface px-2.5 py-1.5 text-xs"
                        >
                          <option value="Company">Company</option>
                          <option value="Customer">Customer</option>
                        </select>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end pt-1">
                      <div>
                        <label className="block text-[11px] font-medium text-gst-muted mb-1">
                          Base Project Cost (₹, sum of BOM items)
                        </label>
                        <input
                          type="text"
                          readOnly
                          value={formatINR(liveBomMetrics.effectiveBaseCost)}
                          className="w-full rounded-lg border border-gst-border bg-gst-surface px-2.5 py-1.5 text-xs font-semibold text-gst-forest"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-gst-muted mb-1">
                          Total Quote / On-Road Cost (₹, incl. GST)
                        </label>
                        <input
                          type="text"
                          readOnly
                          value={formatINR(liveBomMetrics.gst.totalOnRoadCost)}
                          className="w-full rounded-lg border border-gst-border bg-gst-surface px-2.5 py-1.5 text-xs font-semibold text-gst-forest"
                        />
                      </div>
                    </div>

                    {/* Quick GST / Funding Split Selector */}
                    <div className="flex flex-wrap items-center gap-1.5 pt-1">
                      <span className="text-[11px] font-medium text-gst-muted mr-1">
                        GST Split Preset:
                      </span>
                      {[
                        { label: '90% Bank (5%) / 10% Self (18%)', pct: 90 },
                        { label: '100% Bank (5% GST)', pct: 100 },
                        { label: 'Self-Funded (18% GST)', pct: 0 },
                      ].map((preset) => (
                        <button
                          key={preset.pct}
                          type="button"
                          disabled={!canEdit}
                          onClick={() => updateBomField('bankCoveragePct', preset.pct)}
                          className={`px-2.5 py-1 rounded-md border text-[10.5px] font-medium cursor-pointer transition-colors ${
                            draftProject.bom!.bankCoveragePct === preset.pct
                              ? 'bg-gst-primary text-gst-on-primary border-gst-primary shadow-sm'
                              : 'bg-gst-accent-soft text-gst-forest border-gst-accent-border hover:bg-gst-primary hover:text-gst-on-primary'
                          }`}
                        >
                          {preset.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Inventory Catalog Datalist for Quick Selection or Manual Entry */}
                  <datalist id="bom-inventory-catalog">
                    {inventoryItems.map((inv) => (
                      <option
                        key={inv.id}
                        value={`${inv.brand} — ${inv.modelSpec} (${inv.sku})`}
                      />
                    ))}
                  </datalist>

                  {/* 10 BOM Categories (9 Core + Additional / Miscellaneous Manual Entry) */}
                  <div className="space-y-3 max-h-[420px] overflow-y-auto pr-1">
                    {BOM_CATEGORIES.map((category) => {
                      const catItems = draftProject.bom!.items.filter(
                        (i) => i.category === category
                      );
                      const catSubtotal = catItems.reduce(
                        (sum, it) => sum + it.qty * it.unitPrice,
                        0
                      );
                      return (
                        <div
                          key={category}
                          className="rounded-xl border border-gst-border bg-gst-surface p-3.5 space-y-2.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="font-semibold text-gst-forest flex items-center gap-2 flex-wrap">
                              <span>{category}</span>
                              <Badge tone="neutral">{catItems.length} line(s)</Badge>
                              <span className="text-[11px] font-semibold text-gst-forest">
                                {formatINR(catSubtotal)}
                              </span>
                            </div>
                            {canEdit && (
                              <button
                                type="button"
                                onClick={() => addBomLineItem(category)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-gst-primary hover:bg-gst-deep text-[11px] font-medium text-gst-on-primary cursor-pointer"
                              >
                                <Plus className="w-3 h-3" />
                                <span>
                                  {category === 'Additional / Miscellaneous'
                                    ? 'Add Manual Item'
                                    : 'Add'}
                                </span>
                              </button>
                            )}
                          </div>

                          {catItems.length === 0 ? (
                            <p className="text-[11px] text-gst-muted">
                              {category === 'Additional / Miscellaneous'
                                ? 'Add any extra charges (e.g., installation labour, net meter fee, transport, crane/scaffolding) here.'
                                : `No items added in ${category}.`}
                            </p>
                          ) : (
                            <div className="space-y-2">
                              <div className="grid grid-cols-12 gap-2 text-[10px] font-semibold text-gst-muted uppercase px-0.5">
                                <div className="col-span-4">Item / Catalog or Manual</div>
                                <div className="col-span-2">Spec / Note</div>
                                <div className="col-span-1 text-center">Qty</div>
                                <div className="col-span-1 text-center">
                                  {category === 'Panels' ? 'Watt (W)' : 'Unit'}
                                </div>
                                <div className="col-span-2 text-right">Unit Price (₹)</div>
                                <div className="col-span-2 text-right">Line Total</div>
                              </div>
                              {catItems.map((item) => (
                                <div
                                  key={item.id}
                                  className="grid grid-cols-12 gap-2 items-center"
                                >
                                  <input
                                    type="text"
                                    list="bom-inventory-catalog"
                                    disabled={!canEdit}
                                    value={item.itemName}
                                    onChange={(e) =>
                                      handleBomItemNameChange(item.id, e.target.value)
                                    }
                                    placeholder={
                                      category === 'Additional / Miscellaneous'
                                        ? 'e.g., Transport / Liaisoning / Extra Work'
                                        : 'Select catalog item or type custom'
                                    }
                                    className="col-span-4 rounded-lg border border-gst-border bg-gst-canvas px-2 py-1.5 text-[11px]"
                                  />
                                  <input
                                    type="text"
                                    disabled={!canEdit}
                                    value={item.spec}
                                    onChange={(e) =>
                                      updateBomLineItem(item.id, {
                                        spec: e.target.value,
                                      })
                                    }
                                    placeholder={
                                      category === 'Mounting Structure'
                                        ? 'Dimension / Spec'
                                        : 'Spec / Brand'
                                    }
                                    className="col-span-2 rounded-lg border border-gst-border bg-gst-canvas px-2 py-1.5 text-[11px]"
                                  />
                                  <input
                                    type="number"
                                    min="1"
                                    disabled={!canEdit}
                                    value={item.qty}
                                    onChange={(e) =>
                                      updateBomLineItem(item.id, {
                                        qty: Math.max(1, Number(e.target.value) || 1),
                                      })
                                    }
                                    title="Quantity"
                                    className="col-span-1 rounded-lg border border-gst-border bg-gst-canvas px-2 py-1.5 text-[11px] text-center"
                                  />
                                  {category === 'Panels' ? (
                                    <input
                                      type="number"
                                      min="100"
                                      disabled={!canEdit}
                                      value={item.wattagePerUnit || 585}
                                      onChange={(e) =>
                                        updateBomLineItem(item.id, {
                                          wattagePerUnit: Math.max(
                                            1,
                                            Number(e.target.value) || 585
                                          ),
                                        })
                                      }
                                      title="Wattage per panel (W)"
                                      className="col-span-1 rounded-lg border border-gst-border bg-gst-canvas px-1.5 py-1.5 text-[11px] text-center"
                                    />
                                  ) : (
                                    <div className="col-span-1 text-[10px] text-gst-muted text-center">
                                      Nos
                                    </div>
                                  )}
                                  <input
                                    type="number"
                                    min="0"
                                    disabled={!canEdit}
                                    value={item.unitPrice}
                                    onChange={(e) =>
                                      updateBomLineItem(item.id, {
                                        unitPrice: Math.max(0, Number(e.target.value) || 0),
                                      })
                                    }
                                    title="Unit Price (₹)"
                                    className="col-span-2 rounded-lg border border-gst-border bg-gst-canvas px-2 py-1.5 text-[11px] text-right"
                                  />
                                  <div className="col-span-2 flex items-center justify-end gap-1.5">
                                    <span className="text-[11px] font-semibold text-gst-forest truncate">
                                      {formatINR(item.qty * item.unitPrice)}
                                    </span>
                                    {canEdit && (
                                      <button
                                        type="button"
                                        onClick={() => deleteBomLineItem(item.id)}
                                        title="Remove BOM line"
                                        className="p-1 text-gst-error-text hover:bg-[#C84D4D]/10 rounded cursor-pointer shrink-0"
                                      >
                                        <Trash2 className="w-3 h-3" />
                                      </button>
                                    )}
                                  </div>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Right Column: Live Summary Panel */}
                <div className="lg:col-span-4 space-y-4">
                  <div className="rounded-xl border border-gst-border bg-gst-canvas p-4 space-y-3.5">
                    <div className="flex items-center justify-between border-b border-gst-border pb-2">
                      <span className="text-sm font-semibold text-gst-forest">
                        Live Costing Summary
                      </span>
                      <Badge tone="green">
                        {liveBomMetrics.ratePerWatt > 0
                          ? `₹${liveBomMetrics.ratePerWatt}/W`
                          : '—'}
                      </Badge>
                    </div>

                    <div className="space-y-2 text-xs">
                      <SummaryLine
                        label="Project cost (base)"
                        value={formatINR(liveBomMetrics.effectiveBaseCost)}
                      />
                      <div className="rounded-lg border border-gst-border bg-gst-surface p-2.5 space-y-1.5">
                        <div className="flex items-center justify-between font-medium text-gst-forest">
                          <span>
                            {liveBomMetrics.gst.bankCoveragePct === 0
                              ? 'Total GST (18% Self-Funded)'
                              : liveBomMetrics.gst.bankCoveragePct === 100
                              ? 'Total GST (5% Bank Loan)'
                              : 'Total GST (5% Bank + 18% Self)'}
                          </span>
                          <span className="text-gst-figure">
                            {formatINR(liveBomMetrics.gst.totalGst)}
                          </span>
                        </div>
                        <div className="flex items-center justify-between text-[11px] text-gst-muted">
                          <span>
                            Bank ({liveBomMetrics.gst.bankCoveragePct}% @ 5% GST)
                          </span>
                          <span>{formatINR(liveBomMetrics.gst.bankGstAt5Pct)}</span>
                        </div>
                        <div className="flex items-center justify-between text-[11px] text-gst-muted">
                          <span>
                            Individual ({liveBomMetrics.gst.individualPct}% @ 18% GST)
                          </span>
                          <span>
                            {formatINR(liveBomMetrics.gst.individualGstAt18Pct)}
                          </span>
                        </div>
                      </div>

                      <SummaryLine
                        icon={<Shield className="w-3.5 h-3.5 text-gst-figure" />}
                        label={`Insurance (ref., annual · ${draftProject.bom.insuranceBorneBy})`}
                        value={formatINR(liveBomMetrics.gst.insuranceRefAnnual)}
                      />

                      <div className="pt-2 border-t border-gst-border flex items-center justify-between font-semibold text-sm text-gst-forest">
                        <span>Total On-Road Cost</span>
                        <span className="text-gst-figure">
                          {formatINR(liveBomMetrics.gst.totalOnRoadCost)}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {modalTab === 'stages' && (
              <div className="space-y-5">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-gst-canvas border border-gst-border rounded-xl p-3.5">
                  <div>
                    <div className="text-gst-muted">Lead ID</div>
                    <div className="font-semibold text-gst-forest mt-0.5">
                      {draftProject.leadId}
                    </div>
                  </div>
                  <div>
                    <div className="text-gst-muted">Branch &amp; Capacity</div>
                    <div className="font-semibold text-gst-forest mt-0.5">
                      {draftProject.branch} &middot; {liveBomMetrics.solar.capacityKw} kW
                    </div>
                  </div>
                  <div>
                    <div className="text-gst-muted">Project Value</div>
                    <div className="font-semibold text-gst-figure mt-0.5">
                      {formatINR(liveBomMetrics.gst.totalOnRoadCost)}
                    </div>
                  </div>
                  <div>
                    <div className="text-gst-muted">Target Completion</div>
                    <div
                      className={`font-semibold mt-0.5 ${
                        isProjectDelayed(draftProject) ? 'text-gst-error-text' : 'text-gst-forest'
                      }`}
                    >
                      {formatDate(draftProject.expectedCompletionDate)}
                    </div>
                  </div>
                </div>

                {isProjectDelayed(draftProject) && (
                  <div className="flex items-center gap-2 rounded-xl border border-[#C84D4D]/30 bg-[#C84D4D]/5 px-3.5 py-2.5 text-xs text-gst-error-text">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    <span>
                      This project is past its target completion date ({formatDate(draftProject.expectedCompletionDate)}).
                    </span>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-medium text-gst-ink mb-1">
                      Assigned Project Manager / Engineer
                    </label>
                    <select
                      disabled={!canEdit}
                      value={draftProject.assignedEmployeeId}
                      onChange={(e) =>
                        setDraftProject({
                          ...draftProject,
                          assignedEmployeeId: e.target.value,
                        })
                      }
                      className="w-full rounded-lg border border-gst-border bg-gst-surface px-3 py-2 text-xs disabled:bg-gst-canvas"
                    >
                      {employees
                        .filter((em) => em.status === 'Active')
                        .map((em) => (
                          <option key={em.id} value={em.id}>
                            {em.name} ({em.role})
                          </option>
                        ))}
                    </select>
                  </div>
                  <div>
                    <label className="block font-medium text-gst-ink mb-1">
                      Expected Completion Date
                    </label>
                    <input
                      type="date"
                      disabled={!canEdit}
                      value={draftProject.expectedCompletionDate}
                      onChange={(e) =>
                        setDraftProject({
                          ...draftProject,
                          expectedCompletionDate: e.target.value,
                        })
                      }
                      className="w-full rounded-lg border border-gst-border bg-gst-surface px-3 py-2 text-xs disabled:bg-gst-canvas"
                    />
                  </div>
                </div>

                <div className="space-y-3">
                  <div className="text-xs font-semibold uppercase tracking-wider text-gst-figure">
                    Execution Stages &amp; Operational Requirements
                  </div>
                  {STAGE_META.map(({ key, label, operationalRequirement }) => {
                    const st = draftProject[key];
                    return (
                      <div
                        key={key}
                        className="rounded-xl border border-gst-border p-3.5 space-y-2 bg-gst-surface"
                      >
                        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                          <div>
                            <div className="font-semibold text-gst-forest">{label}</div>
                            <div className="text-[11px] text-gst-muted">
                              {operationalRequirement}
                            </div>
                          </div>
                          <select
                            disabled={!canEdit}
                            value={st.status}
                            onChange={(e) =>
                              setDraftProject({
                                ...draftProject,
                                [key]: {
                                  ...st,
                                  status: e.target.value as StageStatus,
                                  updatedAt: TODAY_REF,
                                },
                              })
                            }
                            className="rounded-lg border border-gst-border bg-gst-canvas px-2.5 py-1.5 text-xs font-medium text-gst-forest shrink-0"
                          >
                            {STAGE_STATUS_OPTIONS.map((opt) => (
                              <option key={opt} value={opt}>
                                {opt}
                              </option>
                            ))}
                          </select>
                        </div>
                        <input
                          type="text"
                          disabled={!canEdit}
                          value={st.remarks || ''}
                          onChange={(e) =>
                            setDraftProject({
                              ...draftProject,
                              [key]: {
                                ...st,
                                remarks: e.target.value,
                              },
                            })
                          }
                          placeholder="Stage remarks (meter serial, civil curing date, AE inspection notes)..."
                          className="w-full rounded-lg border border-gst-border bg-gst-canvas focus:bg-gst-surface px-2.5 py-1.5 text-xs"
                        />
                      </div>
                    );
                  })}
                </div>

                {/* Pending Tasks */}
                <div className="space-y-2">
                  <div className="text-xs font-semibold text-gst-forest">Pending Tasks</div>
                  <div className="space-y-1.5">
                    {draftProject.pendingTasks.length === 0 ? (
                      <p className="text-[11px] text-gst-muted flex items-center gap-1.5">
                        <CheckCircle2 className="w-3.5 h-3.5 text-gst-figure" />
                        No pending tasks.
                      </p>
                    ) : (
                      draftProject.pendingTasks.map((task, idx) => (
                        <div
                          key={idx}
                          className="flex items-center justify-between gap-2 rounded-lg border border-gst-border bg-gst-canvas px-3 py-2"
                        >
                          <span className="text-gst-ink">{task}</span>
                          {canEdit && (
                            <button
                              type="button"
                              onClick={() =>
                                setDraftProject({
                                  ...draftProject,
                                  pendingTasks: draftProject.pendingTasks.filter(
                                    (_, i) => i !== idx
                                  ),
                                })
                              }
                              className="text-[11px] font-medium text-gst-figure hover:underline cursor-pointer"
                            >
                              Mark Done
                            </button>
                          )}
                        </div>
                      ))
                    )}
                  </div>
                  {canEdit && (
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={newTaskText}
                        onChange={(e) => setNewTaskText(e.target.value)}
                        placeholder="Add a pending task..."
                        className="flex-1 rounded-lg border border-gst-border px-3 py-1.5 text-xs"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          if (!newTaskText.trim()) return;
                          setDraftProject({
                            ...draftProject,
                            pendingTasks: [...draftProject.pendingTasks, newTaskText.trim()],
                          });
                          setNewTaskText('');
                        }}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-gst-primary hover:bg-gst-deep text-xs font-medium text-gst-on-primary cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Add Task</span>
                      </button>
                    </div>
                  )}
                </div>

                <div>
                  <label className="block font-medium text-gst-ink mb-1">
                    Internal Project Notes
                  </label>
                  <textarea
                    rows={2}
                    disabled={!canEdit}
                    value={draftProject.internalNotes}
                    onChange={(e) =>
                      setDraftProject({ ...draftProject, internalNotes: e.target.value })
                    }
                    className="w-full rounded-lg border border-gst-border bg-gst-surface px-3 py-2 text-xs disabled:bg-gst-canvas"
                  />
                </div>
              </div>
            )}

            <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-gst-border">
              <button
                type="button"
                onClick={() => {
                  setSelectedProject(null);
                  setDraftProject(null);
                }}
                className="px-4 py-2 rounded-lg bg-gst-primary hover:bg-gst-deep text-xs font-medium text-gst-on-primary cursor-pointer"
              >
                Close
              </button>
              {canEdit && (
                <button
                  type="submit"
                  className="px-5 py-2 rounded-lg bg-gst-primary hover:bg-gst-deep text-xs font-medium text-gst-on-primary cursor-pointer"
                >
                  Save &amp; Sync Quote
                </button>
              )}
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}

function OverviewStat({
  label,
  value,
  tone,
}: {
  label: string;
  value: number;
  tone: 'forest' | 'green' | 'neutral' | 'error';
}) {
  const colorCls =
    tone === 'error'
      ? 'text-gst-error-text'
      : tone === 'green' || tone === 'forest'
      ? 'text-gst-figure'
      : 'text-gst-muted';

  return (
    <Card className="p-4">
      <div className="text-xs text-gst-muted">{label}</div>
      <div className={`text-2xl font-semibold mt-1 ${colorCls}`}>{value}</div>
    </Card>
  );
}

function SummaryLine({
  icon,
  label,
  value,
  highlight = false,
}: {
  icon?: React.ReactNode;
  label: string;
  value: string;
  highlight?: boolean;
}) {
  return (
    <div className="flex items-center justify-between gap-2">
      <span className="inline-flex items-center gap-1.5 text-gst-muted">
        {icon}
        <span>{label}</span>
      </span>
      <span
        className={`font-semibold text-right ${
          highlight ? 'text-gst-figure' : 'text-gst-forest'
        }`}
      >
        {value}
      </span>
    </div>
  );
}
