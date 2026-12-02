'use client';

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { CheckCircle2, AlertCircle, Info, X } from 'lucide-react';
import type {
  ActivityLog,
  AppNotification,
  AuthSession,
  BackupRecord,
  Branch,
  BranchFilter,
  BranchStockBalance,
  Employee,
  EmployeeRole,
  InventoryItem,
  InventoryLocation,
  Lead,
  MarketingSpend,
  ModuleKey,
  Payment,
  PaymentReceipt,
  PaymentRulesConfig,
  PermissionAction,
  Project,
  RolePermissionMatrix,
  StockCountEntry,
  StockMovement,
  StockMovementSource,
} from '@/types';
import { SEED_BRANCHES, SEED_LEADS } from '@/lib/mock-data/seed';
import { hasPermission } from '@/lib/permissions/roles';
import {
  applyWorkspaceAction,
  getInitialWorkspace,
  type PersistedWorkspace,
  type WorkspaceAction,
  type WorkspaceActor,
} from './workspace-reducer';
import { subscribeToCloudSyncPulse } from '../cloud/realtime-sync';

const STORAGE_KEY = 'grace_solar_live_workspace_v8';
const CLOUD_MERGE_FLAG_KEY = 'grace_cloud_seeded_merge_v1';
const SESSION_USER_KEY = 'grace_solar_session_user_v1';
const SESSION_CACHE_KEY = 'grace_auth_session_v1';
const DRAFT_CACHE_KEYS = {
  quotations: 'grace_solar_quotation_drafts_v1',
  invoices: 'grace_solar_invoice_drafts_v1',
  annexures: 'grace_solar_annexure_drafts_v1',
} as const;

function scheduleLocalCacheWrite(key: string, value: unknown): void {
  if (typeof window === 'undefined') return;
  window.setTimeout(() => {
    try {
      window.localStorage.setItem(key, JSON.stringify(value));
    } catch {
      // Ignore storage quota errors
    }
  }, 0);
}

export type CloudSyncStatus = 'connecting' | 'synced' | 'syncing' | 'error';

interface ToastItem {
  id: string;
  message: string;
  tone: 'success' | 'error' | 'info';
}

interface GraceStoreContextValue {
  session: AuthSession;
  isAdmin: boolean;
  cloudSyncStatus: CloudSyncStatus;
  lastSyncedAt: string | null;
  refreshCloudWorkspace: () => Promise<void>;
  branches: Branch[];
  selectedBranch: BranchFilter;
  setSelectedBranch: (branch: BranchFilter) => void;
  leads: Lead[];
  projects: Project[];
  payments: Payment[];
  marketingSpends: MarketingSpend[];
  employees: Employee[];
  inventoryItems: InventoryItem[];
  stockBalances: BranchStockBalance[];
  stockMovements: StockMovement[];
  stockCounts: StockCountEntry[];
  rolePermissions: RolePermissionMatrix;
  paymentRules: PaymentRulesConfig;
  activityLogs: ActivityLog[];
  backups: BackupRecord[];
  notifications: AppNotification[];
  can: (module: ModuleKey, action?: PermissionAction) => boolean;
  showToast: (message: string, tone?: 'success' | 'error' | 'info') => void;
  addLead: (lead: Lead) => void;
  updateLead: (lead: Lead) => void;
  deleteLead: (leadId: string) => void;
  addFollowUp: (
    leadId: string,
    summary: string,
    channel: 'Phone' | 'Site Visit' | 'WhatsApp' | 'Office Meeting',
    nextFollowUpDate?: string
  ) => void;
  updateFollowUp: (
    leadId: string,
    followUpId: string,
    updates: {
      summary: string;
      channel: 'Phone' | 'Site Visit' | 'WhatsApp' | 'Office Meeting';
      date: string;
      nextFollowUpDate?: string;
    }
  ) => void;
  deleteFollowUp: (leadId: string, followUpId: string) => void;
  updateLeadNotes: (leadId: string, notes: string) => void;
  updateProject: (project: Project) => void;
  createProjectFromLead: (lead: Lead) => void;
  updatePayment: (payment: Payment) => void;
  addPaymentReceipt: (
    paymentId: string,
    receipt: Omit<PaymentReceipt, 'id' | 'recordedBy'>
  ) => void;
  deletePaymentReceipt: (paymentId: string, receiptId: string) => void;
  updatePaymentRules: (rules: PaymentRulesConfig) => void;
  addMarketingSpend: (spend: MarketingSpend) => void;
  addEmployee: (employee: Employee) => void;
  updateEmployee: (employee: Employee) => void;
  updateRolePermissions: (
    role: EmployeeRole,
    module: ModuleKey,
    actions: PermissionAction[]
  ) => void;
  addInventoryItem: (item: InventoryItem) => void;
  recordStockMovement: (params: {
    branch: InventoryLocation;
    itemId: string;
    movementType: 'Stock In' | 'Stock Out' | 'Adjustment';
    quantity: number;
    source: StockMovementSource;
    referenceLabel?: string;
    notes?: string;
    operatorName?: string;
  }) => boolean;
  transferBranchStock: (params: {
    fromBranch: InventoryLocation;
    toBranch: InventoryLocation;
    itemId: string;
    quantity: number;
    notes?: string;
    operatorName?: string;
  }) => boolean;
  recordStockCount: (params: {
    branch: InventoryLocation;
    itemId: string;
    countedQty: number;
    notes?: string;
  }) => void;
  createBackupSnapshot: (notes?: string) => BackupRecord;
  restoreBackupData: (payload: Partial<PersistedWorkspace>) => void;
  importLeadsBatch: (newLeads: Lead[]) => number;
  markNotificationRead: (id: string) => void;
  markAllNotificationsRead: () => void;
  resetDemoWorkspace: () => void;
}

const GraceStoreContext = createContext<GraceStoreContextValue | null>(null);

function syncCloudDraftsToLocalCache(drafts?: {
  quotations?: Record<string, unknown>;
  invoices?: Record<string, unknown>;
  annexures?: Record<string, unknown>;
}) {
  if (!drafts || typeof window === 'undefined') return;
  try {
    if (drafts.quotations) {
      window.localStorage.setItem(
        DRAFT_CACHE_KEYS.quotations,
        JSON.stringify(drafts.quotations)
      );
    }
    if (drafts.invoices) {
      window.localStorage.setItem(
        DRAFT_CACHE_KEYS.invoices,
        JSON.stringify(drafts.invoices)
      );
    }
    if (drafts.annexures) {
      window.localStorage.setItem(
        DRAFT_CACHE_KEYS.annexures,
        JSON.stringify(drafts.annexures)
      );
    }
  } catch {
    // Ignore storage quota errors
  }
}

export function GraceStoreProvider({
  session: initialSession = null,
  children,
}: {
  session?: AuthSession | null;
  children: React.ReactNode;
}) {
  const [sessionState, setSessionState] = useState<AuthSession | null>(
    initialSession
  );
  const session: AuthSession = useMemo(
    () =>
      sessionState || {
        userId: 'pending',
        email: '',
        name: 'Loading...',
        role: 'Branch Operator',
        assignedBranch: 'All Branches',
        googleAuthenticated: false,
        otpVerified: false,
        authMode: 'password',
      },
    [sessionState]
  );

  const [workspace, setWorkspace] = useState<PersistedWorkspace>(getInitialWorkspace);
  const workspaceRef = useRef<PersistedWorkspace>(workspace);
  workspaceRef.current = workspace;

  const [cloudSyncStatus, setCloudSyncStatus] = useState<CloudSyncStatus>('connecting');
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const inFlightPushCountRef = useRef(0);

  const [selectedBranch, setSelectedBranchState] = useState<BranchFilter>(
    session.assignedBranch !== 'All Branches' ? session.assignedBranch : 'All Branches'
  );
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const isAdmin =
    session.role === 'Super Admin' && session.assignedBranch === 'All Branches';

  const actor: WorkspaceActor = useMemo(
    () => ({
      userId: session.userId,
      name: session.name,
      role: session.role,
      assignedBranch: session.assignedBranch,
      isAdmin,
    }),
    [session.userId, session.name, session.role, session.assignedBranch, isAdmin]
  );

  const showToast = useCallback(
    (message: string, tone: 'success' | 'error' | 'info' = 'success') => {
      const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [...prev, { id, message, tone }]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 3600);
    },
    []
  );

  const fetchLatestDrafts = useCallback(async () => {
    try {
      const res = await fetch('/api/cloud/drafts', { cache: 'no-store' });
      if (!res.ok) return;
      const data = (await res.json()) as {
        ok?: boolean;
        drafts?: {
          quotations?: Record<string, unknown>;
          invoices?: Record<string, unknown>;
          annexures?: Record<string, unknown>;
        };
      };
      if (data.ok && data.drafts) {
        syncCloudDraftsToLocalCache(data.drafts);
      }
    } catch {
      // Ignore background draft refresh error
    }
  }, []);

  const refreshCloudWorkspace = useCallback(async () => {
    if (inFlightPushCountRef.current > 0) return;
    try {
      const currentRev = workspaceRef.current.revision || 0;
      const res = await fetch(
        `/api/cloud/workspace?sinceRevision=${currentRev}`,
        { cache: 'no-store' }
      );
      if (res.status === 401) {
        try {
          window.sessionStorage.removeItem(SESSION_CACHE_KEY);
        } catch {
          // Ignore
        }
        window.location.replace('/login');
        return;
      }
      if (!res.ok) {
        setCloudSyncStatus('error');
        return;
      }
      const data = (await res.json()) as {
        ok?: boolean;
        unchanged?: boolean;
        revision?: number;
        session?: AuthSession;
        workspace?: PersistedWorkspace;
      };
      if (data.session) {
        setSessionState(data.session);
        try {
          window.sessionStorage.setItem(
            SESSION_CACHE_KEY,
            JSON.stringify(data.session)
          );
        } catch {
          // Ignore
        }
      }
      if (data.ok && !data.unchanged && data.workspace) {
        setWorkspace(data.workspace);
        scheduleLocalCacheWrite(STORAGE_KEY, data.workspace);
        void fetchLatestDrafts();
      }
      setCloudSyncStatus('synced');
      setLastSyncedAt(new Date().toISOString());
    } catch {
      setCloudSyncStatus('error');
    }
  }, [fetchLatestDrafts]);

  // Initial load from session/local cache (fast paint) + authoritative Supabase Cloud fetch
  useEffect(() => {
    let cancelled = false;
    let localParsed: Partial<PersistedWorkspace> | null = null;
    let activeUserId = initialSession?.userId || '';

    try {
      if (!activeUserId) {
        const cachedSessRaw = window.sessionStorage.getItem(SESSION_CACHE_KEY);
        if (cachedSessRaw) {
          const parsedSess = JSON.parse(cachedSessRaw) as AuthSession;
          if (parsedSess?.userId) {
            setSessionState(parsedSess);
            activeUserId = parsedSess.userId;
            if (parsedSess.assignedBranch !== 'All Branches') {
              setSelectedBranchState(parsedSess.assignedBranch);
            }
          }
        }
      }

      const prevUser = window.localStorage.getItem(SESSION_USER_KEY);
      if (prevUser && activeUserId && prevUser !== activeUserId) {
        // Different user logged in on same browser: wipe previous user's local caches immediately
        window.localStorage.removeItem(STORAGE_KEY);
        window.localStorage.removeItem(CLOUD_MERGE_FLAG_KEY);
        window.localStorage.removeItem(DRAFT_CACHE_KEYS.quotations);
        window.localStorage.removeItem(DRAFT_CACHE_KEYS.invoices);
        window.localStorage.removeItem(DRAFT_CACHE_KEYS.annexures);
      }
      if (activeUserId) {
        window.localStorage.setItem(SESSION_USER_KEY, activeUserId);
      }

      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        localParsed = JSON.parse(raw) as Partial<PersistedWorkspace>;
        if (localParsed && Array.isArray(localParsed.leads)) {
          setWorkspace((prev) => ({
            ...prev,
            ...localParsed,
          }));
        }
      }
    } catch {
      // Ignore corrupt local cache
    }

    async function bootstrapCloud() {
      try {
        setCloudSyncStatus('connecting');
        const preloaded = (
          window as unknown as {
            __gracePreloadedBootstrap?: Promise<[Response, Response]>;
          }
        ).__gracePreloadedBootstrap;
        if (preloaded) {
          delete (
            window as unknown as {
              __gracePreloadedBootstrap?: Promise<[Response, Response]>;
            }
          ).__gracePreloadedBootstrap;
        }
        const [wsRes, draftsRes] = await (preloaded ||
          Promise.all([
            fetch('/api/cloud/workspace', { cache: 'no-store' }),
            fetch('/api/cloud/drafts', { cache: 'no-store' }),
          ]));

        if (wsRes.status === 401) {
          try {
            window.sessionStorage.removeItem(SESSION_CACHE_KEY);
          } catch {
            // Ignore
          }
          if (!cancelled) window.location.replace('/login');
          return;
        }

        if (draftsRes.ok) {
          const dJson = (await draftsRes.json()) as {
            ok?: boolean;
            drafts?: {
              quotations?: Record<string, unknown>;
              invoices?: Record<string, unknown>;
              annexures?: Record<string, unknown>;
            };
          };
          if (dJson.ok && dJson.drafts) {
            syncCloudDraftsToLocalCache(dJson.drafts);
          }
        }

        if (!wsRes.ok) {
          if (!cancelled) setCloudSyncStatus('error');
          return;
        }
        const wsJson = (await wsRes.json()) as {
          ok?: boolean;
          session?: AuthSession;
          workspace?: PersistedWorkspace;
        };
        if (!wsJson.ok || !wsJson.workspace) {
          if (!cancelled) setCloudSyncStatus('error');
          return;
        }

        if (!cancelled && wsJson.session) {
          setSessionState(wsJson.session);
          try {
            window.sessionStorage.setItem(
              SESSION_CACHE_KEY,
              JSON.stringify(wsJson.session)
            );
            const prevUser = window.localStorage.getItem(SESSION_USER_KEY);
            if (prevUser && prevUser !== wsJson.session.userId) {
              window.localStorage.removeItem(STORAGE_KEY);
              window.localStorage.removeItem(CLOUD_MERGE_FLAG_KEY);
              window.localStorage.removeItem(DRAFT_CACHE_KEYS.quotations);
              window.localStorage.removeItem(DRAFT_CACHE_KEYS.invoices);
              window.localStorage.removeItem(DRAFT_CACHE_KEYS.annexures);
            }
            window.localStorage.setItem(SESSION_USER_KEY, wsJson.session.userId);
          } catch {
            // Ignore
          }
        }

        let cloudState = wsJson.workspace;

        // One-time merge of any locally-created leads (non-seed) created prior to cloud storage activation
        const alreadyMerged = window.localStorage.getItem(CLOUD_MERGE_FLAG_KEY);
        if (!alreadyMerged && localParsed && Array.isArray(localParsed.leads)) {
          const seedIds = new Set(SEED_LEADS.map((s) => s.id));
          const cloudIds = new Set(cloudState.leads.map((c) => c.id));
          const unsyncedLocalLeads = localParsed.leads.filter(
            (l) => !seedIds.has(l.id) && !cloudIds.has(l.id)
          );
          if (unsyncedLocalLeads.length > 0) {
            const localLeadIds = new Set(unsyncedLocalLeads.map((l) => l.id));
            const unsyncedProjects = (localParsed.projects || []).filter((p) =>
              localLeadIds.has(p.leadId)
            );
            const unsyncedPayments = (localParsed.payments || []).filter((p) =>
              localLeadIds.has(p.leadId)
            );
            const mergeRes = await fetch('/api/cloud/workspace', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                action: {
                  type: 'mergeLocalLeads',
                  leads: unsyncedLocalLeads,
                  projects: unsyncedProjects,
                  payments: unsyncedPayments,
                },
              }),
            });
            if (mergeRes.ok) {
              const merged = (await mergeRes.json()) as {
                ok?: boolean;
                workspace?: PersistedWorkspace;
              };
              if (merged.ok && merged.workspace) {
                cloudState = merged.workspace;
              }
            }
          }
          window.localStorage.setItem(CLOUD_MERGE_FLAG_KEY, '1');
        }

        if (!cancelled) {
          setWorkspace(cloudState);
          scheduleLocalCacheWrite(STORAGE_KEY, cloudState);
          setCloudSyncStatus('synced');
          setLastSyncedAt(new Date().toISOString());
        }
      } catch {
        if (!cancelled) setCloudSyncStatus('error');
      }
    }

    void bootstrapCloud();
    return () => {
      cancelled = true;
    };
  }, [initialSession]);

  // Poll Supabase cloud workspace (25s fallback) + instant Realtime WebSocket + focus/visibility sync
  useEffect(() => {
    if (!sessionState) return;
    const unsubscribeRealtime = subscribeToCloudSyncPulse({
      assignedBranch: sessionState.assignedBranch,
      onWorkspacePulse: (ev) => {
        const currentRev = workspaceRef.current.revision || 0;
        if (!ev.revision || ev.revision > currentRev) {
          void refreshCloudWorkspace();
        }
      },
      onDraftOrFilePulse: () => {
        void fetchLatestDrafts();
      },
    });

    const interval = setInterval(() => {
      void refreshCloudWorkspace();
    }, 25000);

    const onFocus = () => {
      void refreshCloudWorkspace();
    };
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        void refreshCloudWorkspace();
      }
    };

    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      unsubscribeRealtime();
      clearInterval(interval);
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [fetchLatestDrafts, refreshCloudWorkspace, sessionState]);

  const setSelectedBranch = useCallback(
    (branch: BranchFilter) => {
      if (session.assignedBranch !== 'All Branches' && branch !== session.assignedBranch) {
        showToast(
          `Your account is scoped to ${session.assignedBranch} operations only.`,
          'info'
        );
        return;
      }
      setSelectedBranchState(branch);
    },
    [session.assignedBranch, showToast]
  );

  useEffect(() => {
    if (session.assignedBranch !== 'All Branches') {
      setSelectedBranchState(session.assignedBranch);
    }
  }, [session.assignedBranch]);

  const can = useCallback(
    (module: ModuleKey, action: PermissionAction = 'view') => {
      if (module === 'inventory' && !isAdmin) return false;
      if (module === 'employees' && !isAdmin) return false;
      if (module === 'leads' && action === 'delete' && session.role === 'Branch Operator') {
        return true;
      }
      return hasPermission(workspace.rolePermissions, session.role, module, action);
    },
    [isAdmin, session.role, workspace.rolePermissions]
  );

  const pushActionToCloud = useCallback(
    (action: WorkspaceAction) => {
      const localResult = applyWorkspaceAction(workspaceRef.current, action, actor);
      if (!localResult.ok) {
        showToast(localResult.error || 'Action not permitted.', 'error');
        return localResult;
      }

      // Optimistic local state update
      setWorkspace(localResult.state);
      scheduleLocalCacheWrite(STORAGE_KEY, localResult.state);

      inFlightPushCountRef.current += 1;
      setCloudSyncStatus('syncing');

      fetch('/api/cloud/workspace', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action }),
      })
        .then(async (res) => {
          const data = (await res.json().catch(() => ({}))) as {
            ok?: boolean;
            error?: string;
            workspace?: PersistedWorkspace;
          };
          if (!res.ok || !data.ok || !data.workspace) {
            setCloudSyncStatus('error');
            showToast(data.error || 'Cloud sync failed — refreshing state.', 'error');
            inFlightPushCountRef.current = Math.max(0, inFlightPushCountRef.current - 1);
            await refreshCloudWorkspace();
            return;
          }
          setWorkspace(data.workspace);
          scheduleLocalCacheWrite(STORAGE_KEY, data.workspace);
          setCloudSyncStatus('synced');
          setLastSyncedAt(new Date().toISOString());
        })
        .catch(() => {
          setCloudSyncStatus('error');
          showToast('Network error syncing update to Supabase cloud.', 'error');
        })
        .finally(() => {
          inFlightPushCountRef.current = Math.max(0, inFlightPushCountRef.current - 1);
        });

      return localResult;
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [isAdmin, refreshCloudWorkspace, session.assignedBranch, session.name, session.role, session.userId, showToast]
  );

  const addLead = useCallback(
    (lead: Lead) => {
      const res = pushActionToCloud({ type: 'addLead', lead });
      if (res.ok) {
        showToast(`Lead ${lead.id} saved to cloud. Open BOM & Costing to calculate quote.`);
      }
    },
    [pushActionToCloud, showToast]
  );

  const updateLead = useCallback(
    (updated: Lead) => {
      const res = pushActionToCloud({ type: 'updateLead', lead: updated });
      if (res.ok) {
        showToast(`Lead ${updated.id} updated & synced to cloud.`);
      }
    },
    [pushActionToCloud, showToast]
  );

  const deleteLead = useCallback(
    (leadId: string) => {
      const res = pushActionToCloud({ type: 'deleteLead', leadId });
      if (res.ok) {
        showToast(`Lead ${leadId} removed from cloud.`, 'info');
      }
    },
    [pushActionToCloud, showToast]
  );

  const addFollowUp = useCallback(
    (
      leadId: string,
      summary: string,
      channel: 'Phone' | 'Site Visit' | 'WhatsApp' | 'Office Meeting',
      nextFollowUpDate?: string
    ) => {
      const res = pushActionToCloud({
        type: 'addFollowUp',
        leadId,
        summary,
        channel,
        nextFollowUpDate,
      });
      if (res.ok) showToast('Follow-up recorded to cloud.');
    },
    [pushActionToCloud, showToast]
  );

  const updateFollowUp = useCallback(
    (
      leadId: string,
      followUpId: string,
      updates: {
        summary: string;
        channel: 'Phone' | 'Site Visit' | 'WhatsApp' | 'Office Meeting';
        date: string;
        nextFollowUpDate?: string;
      }
    ) => {
      const res = pushActionToCloud({
        type: 'updateFollowUp',
        leadId,
        followUpId,
        updates,
      });
      if (res.ok) showToast('Follow-up updated.');
    },
    [pushActionToCloud, showToast]
  );

  const deleteFollowUp = useCallback(
    (leadId: string, followUpId: string) => {
      const res = pushActionToCloud({
        type: 'deleteFollowUp',
        leadId,
        followUpId,
      });
      if (res.ok) showToast('Follow-up entry deleted.', 'info');
    },
    [pushActionToCloud, showToast]
  );

  const updateLeadNotes = useCallback(
    (leadId: string, notes: string) => {
      const res = pushActionToCloud({ type: 'updateLeadNotes', leadId, notes });
      if (res.ok) showToast('Lead notes updated.');
    },
    [pushActionToCloud, showToast]
  );

  const updateProject = useCallback(
    (project: Project) => {
      const res = pushActionToCloud({ type: 'updateProject', project });
      if (res.ok) {
        const val = Number(res.extra?.computedProjectValue ?? project.projectValue);
        showToast(
          `Project ${project.id} saved (₹${val.toLocaleString('en-IN')}) & synced across cloud.`
        );
      }
    },
    [pushActionToCloud, showToast]
  );

  const createProjectFromLead = useCallback(
    (lead: Lead) => {
      const res = pushActionToCloud({ type: 'createProjectFromLead', lead });
      if (res.ok) {
        showToast(`Project & payment tracking initialized for ${lead.customerName}.`);
      }
    },
    [pushActionToCloud, showToast]
  );

  const updatePayment = useCallback(
    (payment: Payment) => {
      const res = pushActionToCloud({ type: 'updatePayment', payment });
      if (res.ok) {
        showToast(`Payment tracking updated & synced to cloud for ${payment.customerName}.`);
      }
    },
    [pushActionToCloud, showToast]
  );

  const addPaymentReceipt = useCallback(
    (paymentId: string, receipt: Omit<PaymentReceipt, 'id' | 'recordedBy'>) => {
      const res = pushActionToCloud({ type: 'addPaymentReceipt', paymentId, receipt });
      if (res.ok) {
        showToast('Payment receipt recorded to cloud.');
      }
    },
    [pushActionToCloud, showToast]
  );

  const deletePaymentReceipt = useCallback(
    (paymentId: string, receiptId: string) => {
      const res = pushActionToCloud({
        type: 'deletePaymentReceipt',
        paymentId,
        receiptId,
      });
      if (res.ok) {
        showToast('Payment receipt removed from cloud.', 'info');
      }
    },
    [pushActionToCloud, showToast]
  );

  const updatePaymentRules = useCallback(
    (rules: PaymentRulesConfig) => {
      const res = pushActionToCloud({ type: 'updatePaymentRules', rules });
      if (res.ok) showToast('Payment calculation rules updated.');
    },
    [pushActionToCloud, showToast]
  );

  const addMarketingSpend = useCallback(
    (spend: MarketingSpend) => {
      const res = pushActionToCloud({ type: 'addMarketingSpend', spend });
      if (res.ok) {
        showToast(`Marketing spend recorded for ${spend.campaignName}.`);
      }
    },
    [pushActionToCloud, showToast]
  );

  const addEmployee = useCallback(
    (employee: Employee) => {
      const res = pushActionToCloud({ type: 'addEmployee', employee });
      if (res.ok) showToast(`Employee ${employee.name} added.`);
    },
    [pushActionToCloud, showToast]
  );

  const updateEmployee = useCallback(
    (employee: Employee) => {
      const res = pushActionToCloud({ type: 'updateEmployee', employee });
      if (res.ok) showToast(`Employee ${employee.name} updated.`);
    },
    [pushActionToCloud, showToast]
  );

  const updateRolePermissions = useCallback(
    (role: EmployeeRole, module: ModuleKey, actions: PermissionAction[]) => {
      const res = pushActionToCloud({
        type: 'updateRolePermissions',
        role,
        module,
        actions,
      });
      if (res.ok) showToast(`Permissions updated for ${role}.`);
    },
    [pushActionToCloud, showToast]
  );

  const addInventoryItem = useCallback(
    (item: InventoryItem) => {
      const res = pushActionToCloud({ type: 'addInventoryItem', item });
      if (res.ok) showToast(`Item ${item.brand} ${item.sku} added to catalog.`);
    },
    [pushActionToCloud, showToast]
  );

  const recordStockMovement = useCallback(
    (params: {
      branch: InventoryLocation;
      itemId: string;
      movementType: 'Stock In' | 'Stock Out' | 'Adjustment';
      quantity: number;
      source: StockMovementSource;
      referenceLabel?: string;
      notes?: string;
      operatorName?: string;
    }) => {
      const res = pushActionToCloud({ type: 'recordStockMovement', params });
      if (!res.ok) return false;
      showToast(`Inventory ${params.movementType} saved to cloud.`);
      return true;
    },
    [pushActionToCloud, showToast]
  );

  const transferBranchStock = useCallback(
    (params: {
      fromBranch: InventoryLocation;
      toBranch: InventoryLocation;
      itemId: string;
      quantity: number;
      notes?: string;
      operatorName?: string;
    }) => {
      const res = pushActionToCloud({ type: 'transferBranchStock', params });
      if (!res.ok) return false;
      showToast(
        `Transferred ${params.quantity} unit(s) from ${params.fromBranch} to ${params.toBranch}.`
      );
      return true;
    },
    [pushActionToCloud, showToast]
  );

  const recordStockCount = useCallback(
    (params: {
      branch: InventoryLocation;
      itemId: string;
      countedQty: number;
      notes?: string;
    }) => {
      const res = pushActionToCloud({ type: 'recordStockCount', params });
      if (res.ok) showToast(`Physical count saved to cloud.`);
    },
    [pushActionToCloud, showToast]
  );

  const createBackupSnapshot = useCallback(
    (notes = 'Cloud workspace snapshot') => {
      const res = pushActionToCloud({ type: 'createBackupSnapshot', notes });
      const bkp = (res.extra?.backup as BackupRecord | undefined) || {
        id: `BKP-${Date.now().toString().slice(-8)}`,
        createdAt: new Date().toISOString(),
        createdBy: session.name,
        scope: 'Cloud Workspace Snapshot',
        recordCount: workspaceRef.current.leads.length,
        sizeLabel: 'JSON',
        mode: 'Cloud Backup' as const,
        notes,
      };
      if (res.ok) showToast(`Cloud snapshot ${bkp.id} recorded.`);
      return bkp;
    },
    [pushActionToCloud, session.name, showToast]
  );

  const restoreBackupData = useCallback(
    (payload: Partial<PersistedWorkspace>) => {
      const res = pushActionToCloud({ type: 'restoreBackupData', payload });
      if (res.ok) showToast('Snapshot restored to Supabase cloud workspace.');
    },
    [pushActionToCloud, showToast]
  );

  const importLeadsBatch = useCallback(
    (newLeads: Lead[]) => {
      const res = pushActionToCloud({ type: 'importLeadsBatch', newLeads });
      return Number(res.extra?.addedCount || 0);
    },
    [pushActionToCloud]
  );

  const markNotificationRead = useCallback(
    (id: string) => {
      pushActionToCloud({ type: 'markNotificationRead', id });
    },
    [pushActionToCloud]
  );

  const markAllNotificationsRead = useCallback(() => {
    pushActionToCloud({ type: 'markAllNotificationsRead' });
  }, [pushActionToCloud]);

  const resetDemoWorkspace = useCallback(() => {
    void refreshCloudWorkspace();
  }, [refreshCloudWorkspace]);

  const contextValue = useMemo<GraceStoreContextValue>(
    () => ({
      session,
      isAdmin,
      cloudSyncStatus,
      lastSyncedAt,
      refreshCloudWorkspace,
      branches: SEED_BRANCHES,
      selectedBranch,
      setSelectedBranch,
      leads: workspace.leads,
      projects: workspace.projects,
      payments: workspace.payments,
      marketingSpends: workspace.marketingSpends,
      employees: workspace.employees,
      inventoryItems: workspace.inventoryItems,
      stockBalances: workspace.stockBalances,
      stockMovements: workspace.stockMovements,
      stockCounts: workspace.stockCounts,
      rolePermissions: workspace.rolePermissions,
      paymentRules: workspace.paymentRules,
      activityLogs: workspace.activityLogs,
      backups: workspace.backups,
      notifications: workspace.notifications,
      can,
      showToast,
      addLead,
      updateLead,
      deleteLead,
      addFollowUp,
      updateFollowUp,
      deleteFollowUp,
      updateLeadNotes,
      updateProject,
      createProjectFromLead,
      updatePayment,
      addPaymentReceipt,
      deletePaymentReceipt,
      updatePaymentRules,
      addMarketingSpend,
      addEmployee,
      updateEmployee,
      updateRolePermissions,
      addInventoryItem,
      recordStockMovement,
      transferBranchStock,
      recordStockCount,
      createBackupSnapshot,
      restoreBackupData,
      importLeadsBatch,
      markNotificationRead,
      markAllNotificationsRead,
      resetDemoWorkspace,
    }),
    [
      session,
      isAdmin,
      cloudSyncStatus,
      lastSyncedAt,
      refreshCloudWorkspace,
      selectedBranch,
      setSelectedBranch,
      workspace,
      can,
      showToast,
      addLead,
      updateLead,
      deleteLead,
      addFollowUp,
      updateFollowUp,
      deleteFollowUp,
      updateLeadNotes,
      updateProject,
      createProjectFromLead,
      updatePayment,
      addPaymentReceipt,
      deletePaymentReceipt,
      updatePaymentRules,
      addMarketingSpend,
      addEmployee,
      updateEmployee,
      updateRolePermissions,
      addInventoryItem,
      recordStockMovement,
      transferBranchStock,
      recordStockCount,
      createBackupSnapshot,
      restoreBackupData,
      importLeadsBatch,
      markNotificationRead,
      markAllNotificationsRead,
      resetDemoWorkspace,
    ]
  );

  return (
    <GraceStoreContext.Provider value={contextValue}>
      {!sessionState ? (
        <div className="min-h-screen bg-[#F7F9F6] flex flex-col items-center justify-center gap-3 text-xs text-neutral-700">
          <div className="h-7 w-7 rounded-full border-2 border-[#17634B]/25 border-t-[#17634B] animate-spin" />
          <span className="font-medium">Loading Grace Solar Tech workspace...</span>
        </div>
      ) : (
        children
      )}

      {/* Toast stack */}
      <div className="fixed bottom-4 right-4 z-[60] flex flex-col gap-2 max-w-sm w-full pointer-events-none px-4 sm:px-0">
        {toasts.map((toast) => (
          <div
            key={toast.id}
            className="pointer-events-auto flex items-center gap-2.5 rounded-xl bg-gst-surface border border-gst-border shadow-lg px-4 py-3 text-xs text-gst-ink"
          >
            {toast.tone === 'success' && (
              <CheckCircle2 className="w-4 h-4 text-gst-primary shrink-0" />
            )}
            {toast.tone === 'error' && (
              <AlertCircle className="w-4 h-4 text-gst-error-text shrink-0" />
            )}
            {toast.tone === 'info' && (
              <Info className="w-4 h-4 text-[#E5A83B] shrink-0" />
            )}
            <span className="flex-1 font-medium">{toast.message}</span>
            <button
              type="button"
              onClick={() =>
                setToasts((prev) => prev.filter((t) => t.id !== toast.id))
              }
              className="text-gst-muted hover:text-gst-ink cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        ))}
      </div>
    </GraceStoreContext.Provider>
  );
}

export function useGraceStore() {
  const ctx = useContext(GraceStoreContext);
  if (!ctx) {
    throw new Error('useGraceStore must be used inside GraceStoreProvider');
  }
  return ctx;
}
