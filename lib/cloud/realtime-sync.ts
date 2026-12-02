'use client';

import { createClient, type RealtimeChannel } from '@supabase/supabase-js';

export interface CloudSyncPulseEvent {
  revision?: number;
  entity_type?: 'workspace' | 'draft' | 'file';
  entity_id?: string;
  branch?: string;
  updated_by?: string;
  updated_at?: string;
}

export function subscribeToCloudSyncPulse(params: {
  assignedBranch: string;
  onWorkspacePulse: (event: CloudSyncPulseEvent) => void;
  onDraftOrFilePulse: (event: CloudSyncPulseEvent) => void;
}): () => void {
  if (typeof window === 'undefined') return () => undefined;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (
    !url ||
    !anonKey ||
    url.includes('your-project-ref') ||
    anonKey.includes('your-supabase')
  ) {
    return () => undefined;
  }

  let channel: RealtimeChannel | null = null;
  let client: ReturnType<typeof createClient> | null = null;

  try {
    client = createClient(url, anonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
      realtime: { params: { eventsPerSecond: 5 } },
    });

    channel = client
      .channel('grace-solar-sync-pulse')
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'grace_sync_events',
        },
        (payload) => {
          const record = (payload.new || {}) as CloudSyncPulseEvent;
          const evBranch = record.branch || 'All Branches';
          // Ignore events specifically belonging to another branch when branch-scoped
          if (
            params.assignedBranch !== 'All Branches' &&
            evBranch !== 'All Branches' &&
            evBranch !== '' &&
            evBranch !== params.assignedBranch
          ) {
            return;
          }

          if (record.entity_type === 'draft' || record.entity_type === 'file') {
            params.onDraftOrFilePulse(record);
            window.dispatchEvent(new CustomEvent('grace-cloud-updated'));
          } else {
            params.onWorkspacePulse(record);
          }
        }
      )
      .subscribe();
  } catch {
    // Non-fatal: polling fallback keeps sync alive if Realtime fails
  }

  return () => {
    try {
      if (client && channel) {
        void client.removeChannel(channel);
      }
    } catch {
      // Ignore cleanup errors
    }
  };
}
