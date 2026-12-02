'use client';

export type DraftDocType = 'quotation' | 'invoice' | 'annexure';

export interface CloudDraftsMap {
  quotations: Record<string, Record<string, unknown>>;
  invoices: Record<string, Record<string, unknown>>;
  annexures: Record<string, Record<string, unknown>>;
}

export async function fetchAllCloudDrafts(): Promise<CloudDraftsMap | null> {
  try {
    const res = await fetch('/api/cloud/drafts', { cache: 'no-store' });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      ok?: boolean;
      drafts?: CloudDraftsMap;
    };
    return data.ok && data.drafts ? data.drafts : null;
  } catch {
    return null;
  }
}

export async function fetchCloudDraftById<T>(
  type: DraftDocType,
  id: string
): Promise<T | null> {
  const drafts = await fetchAllCloudDrafts();
  if (!drafts) return null;
  const map =
    type === 'quotation'
      ? drafts.quotations
      : type === 'invoice'
      ? drafts.invoices
      : drafts.annexures;
  return (map?.[id] as T) || null;
}

export async function saveCloudDraftById(
  type: DraftDocType,
  id: string,
  draft: unknown
): Promise<boolean> {
  try {
    const res = await fetch('/api/cloud/drafts', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type, id, draft }),
    });
    if (res.ok && typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('grace-cloud-updated'));
    }
    return res.ok;
  } catch {
    return false;
  }
}

export async function deleteCloudDraftById(
  type: DraftDocType,
  id: string
): Promise<boolean> {
  try {
    const res = await fetch(
      `/api/cloud/drafts?type=${encodeURIComponent(type)}&id=${encodeURIComponent(id)}`,
      { method: 'DELETE' }
    );
    return res.ok;
  } catch {
    return false;
  }
}
