'use client';

import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownCircle,
  ArrowLeftRight,
  ArrowUpCircle,
  ClipboardCheck,
  Download,
  History,
  Home as HomeIcon,
  Building2,
  Package,
  Plus,
  Search,
} from 'lucide-react';
import { ModuleGuard } from '@/components/layout/AppShell';
import { Badge, Card, EmptyState, Modal } from '@/components/common/ui';
import { useGraceStore } from '@/lib/repositories/grace-store';
import { downloadCsv, formatDate, formatDateTime } from '@/lib/utils';
import type {
  InventoryCategory,
  InventoryLocation,
  StockMovementSource,
  StockMovementType,
} from '@/types';

const LOCATIONS: InventoryLocation[] = ['POTHUNURU (HOME)', 'ELURU (OFFICE)'];
const CATEGORIES: InventoryCategory[] = [
  'Panel',
  'Inverter',
  'Earthing',
  'Lightning Arrester',
  'Structure',
  'Cable & BOS',
];

function getMovementBadgeTone(type: StockMovementType) {
  switch (type) {
    case 'Stock In':
    case 'Transfer In':
      return 'green';
    case 'Stock Out':
    case 'Transfer Out':
      return 'warning';
    case 'Adjustment':
    default:
      return 'neutral';
  }
}

export default function InventoryPage() {
  return (
    <ModuleGuard module="inventory">
      <InventoryContent />
    </ModuleGuard>
  );
}

function InventoryContent() {
  const {
    inventoryItems,
    stockBalances,
    stockMovements,
    stockCounts,
    projects,
    session,
    can,
    addInventoryItem,
    recordStockMovement,
    transferBranchStock,
    recordStockCount,
  } = useGraceStore();

  const [activeTab, setActiveTab] = useState<
    'overview' | 'ledger' | 'low-stock' | 'counts'
  >('overview');
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'All' | InventoryCategory>(
    'All'
  );
  const [locationFilter, setLocationFilter] = useState<
    'All Locations' | InventoryLocation
  >('All Locations');
  const [movementTypeFilter, setMovementTypeFilter] = useState<
    'All' | StockMovementType
  >('All');

  // Record Movement Modal
  const [movementModalOpen, setMovementModalOpen] = useState(false);
  const [movForm, setMovForm] = useState<{
    location: InventoryLocation;
    itemId: string;
    movementType: 'Stock In' | 'Stock Out' | 'Adjustment';
    quantity: string;
    source: StockMovementSource;
    referenceLabel: string;
    notes: string;
  }>({
    location: 'ELURU (OFFICE)',
    itemId: inventoryItems[0]?.id || '',
    movementType: 'Stock In',
    quantity: '',
    source: 'Supplier Purchase',
    referenceLabel: '',
    notes: '',
  });

  // Transfer Modal (Home <-> Office)
  const [transferModalOpen, setTransferModalOpen] = useState(false);
  const [transferForm, setTransferForm] = useState<{
    fromLocation: InventoryLocation;
    toLocation: InventoryLocation;
    itemId: string;
    quantity: string;
    notes: string;
  }>({
    fromLocation: 'POTHUNURU (HOME)',
    toLocation: 'ELURU (OFFICE)',
    itemId: inventoryItems[0]?.id || '',
    quantity: '',
    notes: '',
  });

  // Add Item Modal
  const [addItemModalOpen, setAddItemModalOpen] = useState(false);
  const [newItemForm, setNewItemForm] = useState<{
    sku: string;
    category: InventoryCategory;
    brand: string;
    modelSpec: string;
    unit: string;
    reorderLevel: string;
  }>({
    sku: '',
    category: 'Panel',
    brand: '',
    modelSpec: '',
    unit: 'Nos',
    reorderLevel: '5',
  });

  // Physical Count Modal
  const [countModalOpen, setCountModalOpen] = useState(false);
  const [countForm, setCountForm] = useState<{
    location: InventoryLocation;
    itemId: string;
    countedQty: string;
    notes: string;
  }>({
    location: 'ELURU (OFFICE)',
    itemId: inventoryItems[0]?.id || '',
    countedQty: '',
    notes: '',
  });

  const canCreate = can('inventory', 'create');
  const canEdit = can('inventory', 'edit');
  const canExport = can('inventory', 'export');

  // Unified SKU matrix across POTHUNURU (HOME) & ELURU (OFFICE)
  const itemRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return inventoryItems
      .map((item) => {
        const homeBal = stockBalances.find(
          (b) => b.itemId === item.id && b.branch === 'POTHUNURU (HOME)'
        );
        const officeBal = stockBalances.find(
          (b) => b.itemId === item.id && b.branch === 'ELURU (OFFICE)'
        );
        const homeQty = homeBal?.onHand ?? 0;
        const officeQty = officeBal?.onHand ?? 0;
        const totalQty = homeQty + officeQty;

        const latestAt = [homeBal?.lastMovementAt, officeBal?.lastMovementAt]
          .filter(Boolean)
          .sort()
          .pop();

        return {
          item,
          homeQty,
          officeQty,
          totalQty,
          latestAt,
          isLow: item.reorderLevel > 0 && totalQty <= item.reorderLevel,
        };
      })
      .filter((row) => {
        if (categoryFilter !== 'All' && row.item.category !== categoryFilter) {
          return false;
        }
        if (locationFilter === 'POTHUNURU (HOME)' && row.homeQty === 0) {
          return false;
        }
        if (locationFilter === 'ELURU (OFFICE)' && row.officeQty === 0) {
          return false;
        }
        if (!q) return true;
        return (
          row.item.sku.toLowerCase().includes(q) ||
          row.item.brand.toLowerCase().includes(q) ||
          row.item.modelSpec.toLowerCase().includes(q) ||
          row.item.category.toLowerCase().includes(q)
        );
      });
  }, [
    inventoryItems,
    stockBalances,
    search,
    categoryFilter,
    locationFilter,
  ]);

  const kpis = useMemo(() => {
    let homeTotal = 0;
    let officeTotal = 0;
    for (const b of stockBalances) {
      if (b.branch === 'POTHUNURU (HOME)') homeTotal += b.onHand;
      if (b.branch === 'ELURU (OFFICE)') officeTotal += b.onHand;
    }
    const lowCount = inventoryItems.filter((item) => {
      if (item.reorderLevel <= 0) return false;
      const sum = stockBalances
        .filter((b) => b.itemId === item.id)
        .reduce((acc, b) => acc + b.onHand, 0);
      return sum <= item.reorderLevel;
    }).length;
    return {
      totalSkus: inventoryItems.length,
      homeTotal,
      officeTotal,
      movementsCount: stockMovements.length,
      lowCount,
    };
  }, [inventoryItems, stockBalances, stockMovements.length]);

  const filteredMovements = useMemo(() => {
    const q = search.trim().toLowerCase();
    return stockMovements.filter((m) => {
      if (locationFilter !== 'All Locations' && m.branch !== locationFilter) {
        return false;
      }
      if (movementTypeFilter !== 'All' && m.movementType !== movementTypeFilter) {
        return false;
      }
      if (!q) return true;
      return (
        m.itemLabel.toLowerCase().includes(q) ||
        m.branch.toLowerCase().includes(q) ||
        m.operatorName.toLowerCase().includes(q) ||
        (m.referenceLabel || '').toLowerCase().includes(q)
      );
    });
  }, [stockMovements, locationFilter, movementTypeFilter, search]);

  function openQuickMovement(
    itemId: string,
    location: InventoryLocation,
    movementType: 'Stock In' | 'Stock Out'
  ) {
    setMovForm({
      location,
      itemId,
      movementType,
      quantity: '1',
      source:
        movementType === 'Stock In'
          ? 'Supplier Purchase'
          : 'Site Installation Dispatch',
      referenceLabel: '',
      notes: '',
    });
    setMovementModalOpen(true);
  }

  function handleSaveMovement(e: React.FormEvent) {
    e.preventDefault();
    const ok = recordStockMovement({
      branch: movForm.location,
      itemId: movForm.itemId,
      movementType: movForm.movementType,
      quantity: Number(movForm.quantity) || 0,
      source: movForm.source,
      referenceLabel: movForm.referenceLabel,
      notes: movForm.notes,
      operatorName: session.name,
    });
    if (ok) {
      setMovementModalOpen(false);
    }
  }

  function handleSaveTransfer(e: React.FormEvent) {
    e.preventDefault();
    const ok = transferBranchStock({
      fromBranch: transferForm.fromLocation,
      toBranch: transferForm.toLocation,
      itemId: transferForm.itemId,
      quantity: Number(transferForm.quantity) || 0,
      notes: transferForm.notes,
      operatorName: session.name,
    });
    if (ok) {
      setTransferModalOpen(false);
    }
  }

  function handleAddItem(e: React.FormEvent) {
    e.preventDefault();
    if (!newItemForm.sku.trim() || !newItemForm.brand.trim()) return;
    addInventoryItem({
      id: `cat-${Date.now().toString().slice(-6)}`,
      sku: newItemForm.sku.trim().toUpperCase(),
      category: newItemForm.category,
      brand: newItemForm.brand.trim(),
      modelSpec: newItemForm.modelSpec.trim() || newItemForm.sku.trim(),
      unit: newItemForm.unit.trim() || 'Nos',
      reorderLevel: Math.max(0, Number(newItemForm.reorderLevel) || 0),
    });
    setAddItemModalOpen(false);
    setNewItemForm({
      sku: '',
      category: 'Panel',
      brand: '',
      modelSpec: '',
      unit: 'Nos',
      reorderLevel: '5',
    });
  }

  function handleSaveCount(e: React.FormEvent) {
    e.preventDefault();
    recordStockCount({
      branch: countForm.location,
      itemId: countForm.itemId,
      countedQty: Number(countForm.countedQty) || 0,
      notes: countForm.notes,
    });
    setCountModalOpen(false);
  }

  function handleExportCsv() {
    downloadCsv(
      `grace-solar-inventory-${new Date().toISOString().slice(0, 10)}.csv`,
      [
        'SKU',
        'Category',
        'Brand',
        'Model / Spec',
        'Unit',
        'POTHUNURU (HOME)',
        'ELURU (OFFICE)',
        'Total On Hand',
      ],
      itemRows.map((r) => [
        r.item.sku,
        r.item.category,
        r.item.brand,
        r.item.modelSpec,
        r.item.unit,
        r.homeQty,
        r.officeQty,
        r.totalQty,
      ])
    );
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <h1 className="text-2xl font-semibold tracking-tight text-gst-forest">
          Inventory Management
        </h1>

        <div className="flex flex-wrap items-center gap-2">
          {canCreate && (
            <button
              type="button"
              onClick={() => setAddItemModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-gst-primary hover:bg-gst-deep text-xs font-medium text-gst-on-primary cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add SKU</span>
            </button>
          )}
          {canEdit && (
            <>
              <button
                type="button"
                onClick={() => setTransferModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-gst-primary hover:bg-gst-deep text-xs font-medium text-gst-on-primary cursor-pointer"
              >
                <ArrowLeftRight className="w-3.5 h-3.5" />
                <span>Transfer (Home ↔ Office)</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMovForm({
                    location: 'ELURU (OFFICE)',
                    itemId: inventoryItems[0]?.id || '',
                    movementType: 'Stock In',
                    quantity: '',
                    source: 'Supplier Purchase',
                    referenceLabel: '',
                    notes: '',
                  });
                  setMovementModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-gst-primary hover:bg-gst-deep text-gst-on-primary text-xs font-semibold cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Record Movement</span>
              </button>
            </>
          )}
          {canExport && (
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-gst-primary hover:bg-gst-deep text-xs font-medium text-gst-on-primary cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export CSV</span>
            </button>
          )}
        </div>
      </div>

      {/* 4 Warehouse KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="p-4 flex items-center justify-between">
          <div>
            <div className="text-xs text-gst-muted">Master Catalog SKUs</div>
            <div className="text-2xl font-semibold text-gst-figure mt-1">
              {kpis.totalSkus}
            </div>
          </div>
          <div className="p-2.5 rounded-xl bg-gst-light text-gst-forest">
            <Package className="w-5 h-5" />
          </div>
        </Card>

        <Card className="p-4 flex items-center justify-between">
          <div>
            <div className="text-xs text-gst-muted">POTHUNURU (HOME)</div>
            <div className="text-2xl font-semibold text-gst-figure mt-1">
              {kpis.homeTotal}
            </div>
          </div>
          <div className="p-2.5 rounded-xl bg-gst-light text-gst-forest">
            <HomeIcon className="w-5 h-5" />
          </div>
        </Card>

        <Card className="p-4 flex items-center justify-between">
          <div>
            <div className="text-xs text-gst-muted">ELURU (OFFICE)</div>
            <div className="text-2xl font-semibold text-gst-figure mt-1">
              {kpis.officeTotal}
            </div>
          </div>
          <div className="p-2.5 rounded-xl bg-gst-light text-gst-forest">
            <Building2 className="w-5 h-5" />
          </div>
        </Card>

        <Card className="p-4 flex items-center justify-between">
          <div>
            <div className="text-xs text-gst-muted">Stock Movements Logged</div>
            <div className="text-2xl font-semibold text-gst-figure mt-1">
              {kpis.movementsCount}
            </div>
          </div>
          <div className="p-2.5 rounded-xl bg-gst-light text-gst-forest">
            <History className="w-5 h-5" />
          </div>
        </Card>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2">
        {(
          [
            { id: 'overview', label: 'SKU Balances (Home & Office)' },
            { id: 'ledger', label: `Stock Movement (${kpis.movementsCount})` },
            { id: 'low-stock', label: `Low Stock Alerts (${kpis.lowCount})` },
            { id: 'counts', label: 'Physical Counts' },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
              activeTab === tab.id
                ? 'bg-gst-primary text-gst-on-primary border-gst-primary shadow-sm'
                : 'bg-gst-accent-soft text-gst-forest border-gst-accent-border hover:bg-gst-primary hover:text-gst-on-primary'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Search & Filters */}
      <Card className="p-3.5">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="w-4 h-4 text-gst-muted absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search SKU, brand, model..."
              className="w-full pl-9 pr-3 py-2 text-xs rounded-lg border border-gst-border bg-gst-canvas"
            />
          </div>

          <select
            value={categoryFilter}
            onChange={(e) =>
              setCategoryFilter(e.target.value as 'All' | InventoryCategory)
            }
            className="rounded-lg border border-gst-border bg-gst-canvas px-3 py-2 text-xs"
          >
            <option value="All">All Categories</option>
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <select
            value={locationFilter}
            onChange={(e) =>
              setLocationFilter(
                e.target.value as 'All Locations' | InventoryLocation
              )
            }
            className="rounded-lg border border-gst-border bg-gst-canvas px-3 py-2 text-xs"
          >
            <option value="All Locations">All Locations (Home + Office)</option>
            <option value="POTHUNURU (HOME)">POTHUNURU (HOME)</option>
            <option value="ELURU (OFFICE)">ELURU (OFFICE)</option>
          </select>

          {activeTab === 'ledger' && (
            <select
              value={movementTypeFilter}
              onChange={(e) =>
                setMovementTypeFilter(
                  e.target.value as 'All' | StockMovementType
                )
              }
              className="rounded-lg border border-gst-border bg-gst-canvas px-3 py-2 text-xs"
            >
              <option value="All">All Movement Types</option>
              <option value="Stock In">Add</option>
              <option value="Stock Out">Remove</option>
              <option value="Transfer Out">Transfer Out</option>
              <option value="Transfer In">Transfer In</option>
              <option value="Adjustment">Adjustment</option>
            </select>
          )}
        </div>
      </Card>

      {/* Tab 1: SKU Balances Across POTHUNURU (HOME) & ELURU (OFFICE) */}
      {activeTab === 'overview' && (
        <Card className="overflow-hidden">
          {itemRows.length === 0 ? (
            <EmptyState
              icon={<Package className="w-6 h-6" />}
              title="No matching SKUs"
              description="Try clearing filters or add a new SKU to the master catalog."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-gst-border bg-gst-canvas text-[11px] font-semibold text-gst-muted">
                    <th className="py-3 px-4">Item &amp; SKU</th>
                    <th className="py-3 px-4 text-center">POTHUNURU (HOME)</th>
                    <th className="py-3 px-4 text-center">ELURU (OFFICE)</th>
                    <th className="py-3 px-4 text-center">Total Stock</th>
                    <th className="py-3 px-4">Last Movement</th>
                    <th className="py-3 px-4 text-right">Stock Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gst-border">
                  {itemRows.map(({ item, homeQty, officeQty, totalQty, latestAt }) => (
                    <tr key={item.id} className="hover:bg-gst-canvas/60">
                      <td className="py-3 px-4">
                        <div className="font-semibold text-gst-ink">
                          {item.category} · {item.brand} · {item.modelSpec}
                        </div>
                        <div className="text-[11px] text-gst-muted">
                          SKU: {item.sku} · Unit: {item.unit}
                        </div>
                      </td>

                      <td className="py-3 px-4 text-center">
                        <div className="inline-flex items-center gap-1.5">
                          <Badge tone={homeQty > 0 ? 'forest' : 'neutral'}>
                            {homeQty} {item.unit}
                          </Badge>
                          {canEdit && (
                            <>
                              <button
                                type="button"
                                onClick={() =>
                                  openQuickMovement(
                                    item.id,
                                    'POTHUNURU (HOME)',
                                    'Stock In'
                                  )
                                }
                                title="Add stock to Pothunuru (Home)"
                                className="px-2 py-0.5 rounded bg-gst-primary hover:bg-gst-deep text-gst-on-primary text-[10px] font-semibold cursor-pointer"
                              >
                                Add
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  openQuickMovement(
                                    item.id,
                                    'POTHUNURU (HOME)',
                                    'Stock Out'
                                  )
                                }
                                title="Remove stock from Pothunuru (Home)"
                                className="px-2 py-0.5 rounded bg-gst-primary hover:bg-gst-deep text-gst-on-primary text-[10px] font-semibold cursor-pointer"
                              >
                                Remove
                              </button>
                            </>
                          )}
                        </div>
                      </td>

                      <td className="py-3 px-4 text-center">
                        <div className="inline-flex items-center gap-1.5">
                          <Badge tone={officeQty > 0 ? 'green' : 'neutral'}>
                            {officeQty} {item.unit}
                          </Badge>
                          {canEdit && (
                            <>
                              <button
                                type="button"
                                onClick={() =>
                                  openQuickMovement(
                                    item.id,
                                    'ELURU (OFFICE)',
                                    'Stock In'
                                  )
                                }
                                title="Add stock to Eluru (Office)"
                                className="px-2 py-0.5 rounded bg-gst-primary hover:bg-gst-deep text-gst-on-primary text-[10px] font-semibold cursor-pointer"
                              >
                                Add
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  openQuickMovement(
                                    item.id,
                                    'ELURU (OFFICE)',
                                    'Stock Out'
                                  )
                                }
                                title="Remove stock from Eluru (Office)"
                                className="px-2 py-0.5 rounded bg-gst-primary hover:bg-gst-deep text-gst-on-primary text-[10px] font-semibold cursor-pointer"
                              >
                                Remove
                              </button>
                            </>
                          )}
                        </div>
                      </td>

                      <td className="py-3 px-4 text-center font-semibold text-gst-figure">
                        {totalQty}
                      </td>

                      <td className="py-3 px-4 text-gst-muted">
                        {latestAt ? formatDateTime(latestAt) : '—'}
                      </td>

                      <td className="py-3 px-4 text-right">
                        {canEdit && (
                          <button
                            type="button"
                            onClick={() => {
                              setTransferForm({
                                fromLocation: 'POTHUNURU (HOME)',
                                toLocation: 'ELURU (OFFICE)',
                                itemId: item.id,
                                quantity: '1',
                                notes: '',
                              });
                              setTransferModalOpen(true);
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-gst-primary hover:bg-gst-deep text-[11px] font-medium text-gst-on-primary cursor-pointer"
                          >
                            <ArrowLeftRight className="w-3 h-3" />
                            <span>Transfer</span>
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      {/* Tab 2: Stock Movement Ledger */}
      {activeTab === 'ledger' && (
        <Card className="overflow-hidden">
          {filteredMovements.length === 0 ? (
            <EmptyState
              icon={<History className="w-6 h-6" />}
              title="No stock movements recorded yet"
              description="Use Add, Remove, Record Movement, or Transfer to track live Pothunuru (Home) & Eluru (Office) inventory."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-gst-border bg-gst-canvas text-[11px] font-semibold text-gst-muted">
                    <th className="py-3 px-4">Date &amp; Time</th>
                    <th className="py-3 px-4">Location</th>
                    <th className="py-3 px-4">SKU &amp; Item</th>
                    <th className="py-3 px-4">Type</th>
                    <th className="py-3 px-4 text-right">Qty</th>
                    <th className="py-3 px-4 text-right">Balance After</th>
                    <th className="py-3 px-4">Source / Reference</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gst-border">
                  {filteredMovements.map((m) => (
                    <tr key={m.id} className="hover:bg-gst-canvas/60">
                      <td className="py-3 px-4 text-gst-muted">
                        {formatDateTime(m.timestamp)}
                      </td>
                      <td className="py-3 px-4 font-semibold text-gst-ink">
                        {m.branch}
                      </td>
                      <td className="py-3 px-4 text-gst-ink">{m.itemLabel}</td>
                      <td className="py-3 px-4">
                        <Badge tone={getMovementBadgeTone(m.movementType)}>
                          {m.movementType === 'Stock In'
                            ? 'Add'
                            : m.movementType === 'Stock Out'
                            ? 'Remove'
                            : m.movementType}
                        </Badge>
                      </td>
                      <td className="py-3 px-4 text-right font-semibold text-gst-figure">
                        {m.quantity > 0 ? `+${m.quantity}` : m.quantity}
                      </td>
                      <td className="py-3 px-4 text-right font-semibold">
                        {m.balanceAfter}
                      </td>
                      <td className="py-3 px-4 text-gst-muted">
                        {m.source}
                        {m.referenceLabel ? ` · ${m.referenceLabel}` : ''}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      {/* Tab 3: Low Stock Alerts */}
      {activeTab === 'low-stock' && (
        <Card className="overflow-hidden">
          {itemRows.filter((r) => r.isLow).length === 0 ? (
            <EmptyState
              icon={<AlertTriangle className="w-6 h-6" />}
              title="No low stock alerts"
              description="Items with configured reorder thresholds falling below minimum will appear here."
            />
          ) : (
            <div className="divide-y divide-gst-border">
              {itemRows
                .filter((r) => r.isLow)
                .map(({ item, homeQty, officeQty, totalQty }) => (
                  <div
                    key={item.id}
                    className="p-4 flex flex-wrap items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3">
                      <AlertTriangle className="w-4 h-4 text-gst-error-text shrink-0" />
                      <div>
                        <div className="font-semibold text-xs text-gst-ink">
                          {item.brand} {item.modelSpec} ({item.sku})
                        </div>
                        <div className="text-[11px] text-gst-muted">
                          Home: {homeQty} · Office: {officeQty} · Total:{' '}
                          {totalQty} (Reorder at {item.reorderLevel})
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
            </div>
          )}
        </Card>
      )}

      {/* Tab 4: Physical Counts */}
      {activeTab === 'counts' && (
        <div className="space-y-4">
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => setCountModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-gst-primary hover:bg-gst-deep text-gst-on-primary text-xs font-semibold cursor-pointer"
            >
              <ClipboardCheck className="w-3.5 h-3.5" />
              <span>Log Physical Count</span>
            </button>
          </div>
          <Card className="overflow-hidden">
            {stockCounts.length === 0 ? (
              <EmptyState
                icon={<ClipboardCheck className="w-6 h-6" />}
                title="No physical counts logged"
                description="Audit Pothunuru (Home) or Eluru (Office) physical counts here."
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-gst-border bg-gst-canvas text-[11px] font-semibold text-gst-muted">
                      <th className="py-3 px-4">Date</th>
                      <th className="py-3 px-4">Location</th>
                      <th className="py-3 px-4">Item</th>
                      <th className="py-3 px-4 text-right">System</th>
                      <th className="py-3 px-4 text-right">Counted</th>
                      <th className="py-3 px-4 text-right">Variance</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gst-border">
                    {stockCounts.map((c) => (
                      <tr key={c.id}>
                        <td className="py-3 px-4 text-gst-muted">
                          {formatDate(c.date)}
                        </td>
                        <td className="py-3 px-4 font-semibold">{c.branch}</td>
                        <td className="py-3 px-4">{c.itemLabel}</td>
                        <td className="py-3 px-4 text-right">{c.systemQty}</td>
                        <td className="py-3 px-4 text-right font-semibold">
                          {c.countedQty}
                        </td>
                        <td className="py-3 px-4 text-right">
                          {c.variance}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </div>
      )}

      {/* Modal: Record Stock Movement */}
      <Modal
        open={movementModalOpen}
        onClose={() => setMovementModalOpen(false)}
        title="Record Stock Movement"
        maxWidth="max-w-lg"
      >
        <form onSubmit={handleSaveMovement} className="space-y-4 text-xs">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-medium text-gst-ink mb-1">
                Location
              </label>
              <select
                value={movForm.location}
                onChange={(e) =>
                  setMovForm({
                    ...movForm,
                    location: e.target.value as InventoryLocation,
                  })
                }
                className="w-full rounded-lg border border-gst-border px-2.5 py-2"
              >
                {LOCATIONS.map((loc) => (
                  <option key={loc} value={loc}>
                    {loc}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-medium text-gst-ink mb-1">
                Movement Type
              </label>
              <select
                value={movForm.movementType}
                onChange={(e) =>
                  setMovForm({
                    ...movForm,
                    movementType: e.target.value as
                      | 'Stock In'
                      | 'Stock Out'
                      | 'Adjustment',
                  })
                }
                className="w-full rounded-lg border border-gst-border px-2.5 py-2"
              >
                <option value="Stock In">Add (+)</option>
                <option value="Stock Out">Remove (-)</option>
                <option value="Adjustment">Adjustment</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block font-medium text-gst-ink mb-1">
              Master Catalog SKU
            </label>
            <select
              value={movForm.itemId}
              onChange={(e) =>
                setMovForm({ ...movForm, itemId: e.target.value })
              }
              className="w-full rounded-lg border border-gst-border px-2.5 py-2"
            >
              {inventoryItems.map((it) => (
                <option key={it.id} value={it.id}>
                  {it.sku} · {it.category} · {it.brand} · {it.modelSpec}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-medium text-gst-ink mb-1">
                Quantity
              </label>
              <input
                type="number"
                required
                min={1}
                value={movForm.quantity}
                onChange={(e) =>
                  setMovForm({ ...movForm, quantity: e.target.value })
                }
                className="w-full rounded-lg border border-gst-border px-2.5 py-2"
              />
            </div>
            <div>
              <label className="block font-medium text-gst-ink mb-1">
                Source
              </label>
              <select
                value={movForm.source}
                onChange={(e) =>
                  setMovForm({
                    ...movForm,
                    source: e.target.value as StockMovementSource,
                  })
                }
                className="w-full rounded-lg border border-gst-border px-2.5 py-2"
              >
                <option value="Supplier Purchase">Supplier Purchase</option>
                <option value="Site Installation Dispatch">
                  Site Installation Dispatch
                </option>
                <option value="Manual entry">Manual entry</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block font-medium text-gst-ink mb-1">
              Project / Customer Reference (Optional)
            </label>
            <input
              type="text"
              list="inv-projects"
              value={movForm.referenceLabel}
              onChange={(e) =>
                setMovForm({ ...movForm, referenceLabel: e.target.value })
              }
              placeholder="Lead ID / Customer / Bill No."
              className="w-full rounded-lg border border-gst-border px-2.5 py-2"
            />
            <datalist id="inv-projects">
              {projects.map((p) => (
                <option key={p.id} value={`${p.leadId} - ${p.customerName}`} />
              ))}
            </datalist>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setMovementModalOpen(false)}
              className="px-4 py-2 rounded-lg bg-gst-primary hover:bg-gst-deep text-gst-on-primary font-medium cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-gst-primary text-gst-on-primary font-semibold cursor-pointer"
            >
              {movForm.movementType === 'Stock In' ? (
                <ArrowUpCircle className="w-3.5 h-3.5" />
              ) : (
                <ArrowDownCircle className="w-3.5 h-3.5" />
              )}
              <span>Save Movement</span>
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal: Transfer Pothunuru <-> Eluru */}
      <Modal
        open={transferModalOpen}
        onClose={() => setTransferModalOpen(false)}
        title="Transfer Stock (POTHUNURU HOME ↔ ELURU OFFICE)"
        maxWidth="max-w-md"
      >
        <form onSubmit={handleSaveTransfer} className="space-y-4 text-xs">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-medium text-gst-ink mb-1">From</label>
              <select
                value={transferForm.fromLocation}
                onChange={(e) => {
                  const fromLoc = e.target.value as InventoryLocation;
                  setTransferForm({
                    ...transferForm,
                    fromLocation: fromLoc,
                    toLocation:
                      fromLoc === 'POTHUNURU (HOME)'
                        ? 'ELURU (OFFICE)'
                        : 'POTHUNURU (HOME)',
                  });
                }}
                className="w-full rounded-lg border border-gst-border px-2.5 py-2"
              >
                {LOCATIONS.map((l) => (
                  <option key={l} value={l}>
                    {l}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-medium text-gst-ink mb-1">To</label>
              <select
                value={transferForm.toLocation}
                onChange={(e) =>
                  setTransferForm({
                    ...transferForm,
                    toLocation: e.target.value as InventoryLocation,
                  })
                }
                className="w-full rounded-lg border border-gst-border px-2.5 py-2"
              >
                {LOCATIONS.map((l) => (
                  <option key={l} value={l}>
                    {l}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block font-medium text-gst-ink mb-1">SKU</label>
            <select
              value={transferForm.itemId}
              onChange={(e) =>
                setTransferForm({ ...transferForm, itemId: e.target.value })
              }
              className="w-full rounded-lg border border-gst-border px-2.5 py-2"
            >
              {inventoryItems.map((it) => (
                <option key={it.id} value={it.id}>
                  {it.sku} · {it.brand} · {it.modelSpec}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block font-medium text-gst-ink mb-1">
              Quantity
            </label>
            <input
              type="number"
              required
              min={1}
              value={transferForm.quantity}
              onChange={(e) =>
                setTransferForm({ ...transferForm, quantity: e.target.value })
              }
              className="w-full rounded-lg border border-gst-border px-2.5 py-2"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setTransferModalOpen(false)}
              className="px-4 py-2 rounded-lg bg-gst-primary hover:bg-gst-deep text-gst-on-primary font-medium cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-gst-primary text-gst-on-primary font-semibold cursor-pointer"
            >
              Confirm Transfer
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal: Add SKU */}
      <Modal
        open={addItemModalOpen}
        onClose={() => setAddItemModalOpen(false)}
        title="Add New Catalog SKU"
        maxWidth="max-w-md"
      >
        <form onSubmit={handleAddItem} className="space-y-3 text-xs">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-medium text-gst-ink mb-1">
                SKU Code
              </label>
              <input
                type="text"
                required
                value={newItemForm.sku}
                onChange={(e) =>
                  setNewItemForm({ ...newItemForm, sku: e.target.value })
                }
                placeholder="e.g. BiN-03-720"
                className="w-full rounded-lg border border-gst-border px-2.5 py-2"
              />
            </div>
            <div>
              <label className="block font-medium text-gst-ink mb-1">
                Category
              </label>
              <select
                value={newItemForm.category}
                onChange={(e) =>
                  setNewItemForm({
                    ...newItemForm,
                    category: e.target.value as InventoryCategory,
                  })
                }
                className="w-full rounded-lg border border-gst-border px-2.5 py-2"
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-medium text-gst-ink mb-1">
                Brand
              </label>
              <input
                type="text"
                required
                value={newItemForm.brand}
                onChange={(e) =>
                  setNewItemForm({ ...newItemForm, brand: e.target.value })
                }
                className="w-full rounded-lg border border-gst-border px-2.5 py-2"
              />
            </div>
            <div>
              <label className="block font-medium text-gst-ink mb-1">Unit</label>
              <input
                type="text"
                value={newItemForm.unit}
                onChange={(e) =>
                  setNewItemForm({ ...newItemForm, unit: e.target.value })
                }
                className="w-full rounded-lg border border-gst-border px-2.5 py-2"
              />
            </div>
          </div>

          <div>
            <label className="block font-medium text-gst-ink mb-1">
              Model / Spec
            </label>
            <input
              type="text"
              required
              value={newItemForm.modelSpec}
              onChange={(e) =>
                setNewItemForm({ ...newItemForm, modelSpec: e.target.value })
              }
              className="w-full rounded-lg border border-gst-border px-2.5 py-2"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setAddItemModalOpen(false)}
              className="px-4 py-2 rounded-lg bg-gst-primary hover:bg-gst-deep text-gst-on-primary font-medium cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-gst-primary text-gst-on-primary font-semibold cursor-pointer"
            >
              Add SKU
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal: Physical Count */}
      <Modal
        open={countModalOpen}
        onClose={() => setCountModalOpen(false)}
        title="Log Physical Stock Count"
        maxWidth="max-w-md"
      >
        <form onSubmit={handleSaveCount} className="space-y-3 text-xs">
          <div>
            <label className="block font-medium text-gst-ink mb-1">
              Location
            </label>
            <select
              value={countForm.location}
              onChange={(e) =>
                setCountForm({
                  ...countForm,
                  location: e.target.value as InventoryLocation,
                })
              }
              className="w-full rounded-lg border border-gst-border px-2.5 py-2"
            >
              {LOCATIONS.map((l) => (
                <option key={l} value={l}>
                  {l}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block font-medium text-gst-ink mb-1">SKU</label>
            <select
              value={countForm.itemId}
              onChange={(e) =>
                setCountForm({ ...countForm, itemId: e.target.value })
              }
              className="w-full rounded-lg border border-gst-border px-2.5 py-2"
            >
              {inventoryItems.map((it) => (
                <option key={it.id} value={it.id}>
                  {it.sku} · {it.brand} · {it.modelSpec}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block font-medium text-gst-ink mb-1">
              Counted Qty
            </label>
            <input
              type="number"
              required
              min={0}
              value={countForm.countedQty}
              onChange={(e) =>
                setCountForm({ ...countForm, countedQty: e.target.value })
              }
              className="w-full rounded-lg border border-gst-border px-2.5 py-2"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setCountModalOpen(false)}
              className="px-4 py-2 rounded-lg bg-gst-primary hover:bg-gst-deep text-gst-on-primary font-medium cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-gst-primary text-gst-on-primary font-semibold cursor-pointer"
            >
              Log Count
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
