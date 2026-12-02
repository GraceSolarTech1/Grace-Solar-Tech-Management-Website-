'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  Building2,
  Cloud,
  CreditCard,
  DatabaseBackup,
  FolderKanban,
  Home,
  LogOut,
  Megaphone,
  Menu,
  Package,
  RefreshCw,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { useGraceStore } from '@/lib/repositories/grace-store';
import type { BranchFilter, ModuleKey } from '@/types';

const NAV_ITEMS: {
  key: ModuleKey;
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { key: 'home', label: 'Home', href: '/home', icon: Home },
  { key: 'leads', label: 'Leads Management', href: '/leads', icon: Users },
  { key: 'projects', label: 'Project Management', href: '/projects', icon: FolderKanban },
  { key: 'payments', label: 'Payments Management', href: '/payments', icon: CreditCard },
  { key: 'inventory', label: 'Inventory Management', href: '/inventory', icon: Package },
  { key: 'marketing', label: 'Marketing', href: '/marketing', icon: Megaphone },
  { key: 'employees', label: 'Employee Management', href: '/employees', icon: UserCheck },
  { key: 'data-backup', label: 'Data & Backup', href: '/data-backup', icon: DatabaseBackup },
];

const BRANCH_OPTIONS: BranchFilter[] = [
  'All Branches',
  'Eluru',
  'Chintalapudi',
  'Jangareddygudem',
  'B2B',
];

export function TopHeader() {
  const pathname = usePathname();
  const router = useRouter();
  const {
    session,
    selectedBranch,
    setSelectedBranch,
    can,
    cloudSyncStatus,
    refreshCloudWorkspace,
  } = useGraceStore();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  async function handleLogout() {
    setLoggingOut(true);
    try {
      window.sessionStorage.removeItem('grace_auth_session_v1');
      const keys = [
        'grace_solar_live_workspace_v8',
        'grace_cloud_seeded_merge_v1',
        'grace_solar_session_user_v1',
        'grace_solar_quotation_drafts_v1',
        'grace_solar_invoice_drafts_v1',
        'grace_solar_annexure_drafts_v1',
      ];
      for (const k of keys) window.localStorage.removeItem(k);
    } catch {
      // Ignore storage access errors
    }
    await fetch('/api/auth/logout', { method: 'POST' });
    router.push('/login');
    router.refresh();
  }

  return (
    <header className="sticky top-0 z-40 bg-gst-surface border-b border-gst-border">
        <div className="max-w-[1680px] mx-auto px-4 sm:px-6 min-h-[78px] py-2 flex items-center justify-between gap-4">
          {/* LEFT: Big Visible Logo & Company Name */}
          <Link href="/home" className="flex items-center gap-3 shrink-0">
            <img
              src="/logo.png"
              alt="Grace Solar Tech"
              className="h-12 w-12 object-contain rounded-xl border border-gst-border bg-gst-canvas p-1 shrink-0"
            />
            <div className="leading-tight whitespace-nowrap">
              <div className="text-sm sm:text-base font-bold tracking-tight text-gst-forest">
                GRACE SOLAR TECH
              </div>
              <div className="text-[11px] text-gst-ink/80">
                Clean Energy. Clear Savings.
              </div>
            </div>
          </Link>

          {/* CENTER: Stacked Icon (top) + Name (below) Navigation */}
          <nav
            aria-label="Primary module navigation"
            className="hidden xl:flex flex-1 items-center justify-center gap-1 min-w-0"
          >
            {NAV_ITEMS.filter(
              (item) =>
                (item.key !== 'inventory' || can('inventory', 'view')) &&
                (item.key !== 'employees' || can('employees', 'view'))
            ).map((item) => {
              const Icon = item.icon;
              const isActive =
                pathname === item.href || pathname.startsWith(`${item.href}/`);
              const permitted = can(item.key, 'view');

              return (
                <Link
                  key={item.key}
                  href={item.href}
                  title={!permitted ? `${item.label} (Restricted for ${session.role})` : item.label}
                  className={cn(
                    'flex flex-col items-center justify-center gap-1 px-2.5 py-2 rounded-xl text-center transition-colors min-w-[74px] max-w-[100px]',
                    isActive
                      ? 'bg-gst-primary text-gst-on-primary shadow-xs'
                      : permitted
                      ? 'text-gst-ink hover:bg-gst-light hover:text-gst-forest'
                      : 'text-gst-muted/60 hover:bg-gst-canvas'
                  )}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="text-[11px] font-medium leading-[1.15]">
                    {item.label}
                  </span>
                </Link>
              );
            })}
          </nav>

          {/* RIGHT: Cloud Sync, Branch Selector, Profile, Logout */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void refreshCloudWorkspace()}
              title="Click to sync latest data from Supabase Cloud"
              className="hidden lg:inline-flex items-center gap-1.5 rounded-lg border border-gst-border bg-gst-canvas px-2.5 py-2 text-[11px] font-medium text-gst-forest hover:bg-gst-light cursor-pointer"
            >
              {cloudSyncStatus === 'syncing' || cloudSyncStatus === 'connecting' ? (
                <RefreshCw className="w-3.5 h-3.5 animate-spin text-gst-figure" />
              ) : (
                <Cloud className="w-3.5 h-3.5 text-gst-figure" />
              )}
              <span>
                {cloudSyncStatus === 'synced'
                  ? 'Cloud'
                  : cloudSyncStatus === 'syncing'
                  ? 'Syncing...'
                  : cloudSyncStatus === 'connecting'
                  ? 'Connecting'
                  : 'Retry Sync'}
              </span>
            </button>
            <div className="hidden sm:flex items-center gap-1.5 bg-gst-canvas border border-gst-border rounded-lg px-2.5 py-2">
              <Building2 className="w-3.5 h-3.5 text-gst-forest shrink-0" />
              {session.assignedBranch !== 'All Branches' ? (
                <span className="text-xs font-medium text-gst-forest pr-1">
                  {session.assignedBranch}
                </span>
              ) : (
                <select
                  aria-label="Global branch selector"
                  value={selectedBranch}
                  onChange={(e) => setSelectedBranch(e.target.value as BranchFilter)}
                  className="bg-transparent text-xs font-medium text-gst-forest focus:outline-none cursor-pointer pr-1"
                >
                  {BRANCH_OPTIONS.map((branch) => (
                    <option key={branch} value={branch}>
                      {branch}
                    </option>
                  ))}
                </select>
              )}
            </div>

            <div
              className="hidden md:flex items-center gap-2 pl-1.5 pr-2.5 py-1.5 rounded-lg border border-gst-border bg-gst-canvas"
              title={`${session.name} (${session.loginRoleLabel || session.role})`}
            >
              <div className="w-7 h-7 rounded-md bg-gst-primary text-gst-on-primary text-xs font-semibold flex items-center justify-center shrink-0">
                {session.name
                  .split(' ')
                  .map((p) => p[0])
                  .join('')
                  .slice(0, 2)
                  .toUpperCase()}
              </div>
              <div className="leading-tight max-w-[140px]">
                <div className="text-[11px] font-semibold text-gst-forest truncate">
                  {session.name}
                </div>
                {(session.loginRoleLabel || session.role).trim().toLowerCase() !==
                  session.name.trim().toLowerCase() && (
                  <div className="text-[10px] text-gst-muted truncate">
                    {session.loginRoleLabel || session.role}
                  </div>
                )}
              </div>
            </div>

            <button
              type="button"
              onClick={handleLogout}
              disabled={loggingOut}
              aria-label="Logout"
              title="Logout"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-gst-primary hover:bg-gst-deep text-xs font-medium text-gst-on-primary transition-colors cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              <span className="hidden sm:inline">Logout</span>
            </button>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label="Toggle navigation menu"
              className="xl:hidden p-2.5 rounded-lg bg-gst-primary hover:bg-gst-deep text-gst-on-primary cursor-pointer"
            >
              {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {/* Responsive Tablet / Mobile Navigation Drawer */}
        {mobileMenuOpen && (
          <div className="xl:hidden border-t border-gst-border bg-gst-surface px-4 py-3 space-y-3">
            <div className="flex items-center gap-2 bg-gst-canvas border border-gst-border rounded-lg px-3 py-2 sm:hidden">
              <Building2 className="w-4 h-4 text-gst-forest" />
              {session.assignedBranch !== 'All Branches' ? (
                <span className="text-xs font-medium text-gst-forest">
                  {session.assignedBranch}
                </span>
              ) : (
                <select
                  value={selectedBranch}
                  onChange={(e) => setSelectedBranch(e.target.value as BranchFilter)}
                  className="w-full bg-transparent text-xs font-medium text-gst-forest focus:outline-none"
                >
                  {BRANCH_OPTIONS.map((branch) => (
                    <option key={branch} value={branch}>
                      {branch}
                    </option>
                  ))}
                </select>
              )}
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {NAV_ITEMS.filter(
                (item) =>
                  (item.key !== 'inventory' || can('inventory', 'view')) &&
                  (item.key !== 'employees' || can('employees', 'view'))
              ).map((item) => {
                const Icon = item.icon;
                const isActive =
                  pathname === item.href || pathname.startsWith(`${item.href}/`);
                return (
                  <Link
                    key={item.key}
                    href={item.href}
                    onClick={() => setMobileMenuOpen(false)}
                    className={cn(
                      'flex flex-col items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl text-xs font-medium text-center',
                      isActive
                        ? 'bg-gst-primary text-gst-on-primary'
                        : 'text-gst-ink bg-gst-canvas hover:bg-gst-light'
                    )}
                  >
                    <Icon className="w-4 h-4" />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </div>
          </div>
        )}
      </header>
  );
}
