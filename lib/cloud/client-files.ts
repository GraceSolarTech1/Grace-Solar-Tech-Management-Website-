'use client';

export async function archiveBlobToCloud(params: {
  blob: Blob;
  filename: string;
  folder: string;
  branch?: string;
  leadId?: string;
  paymentId?: string;
}): Promise<boolean> {
  try {
    const form = new FormData();
    form.append('file', params.blob, params.filename);
    form.append('filename', params.filename);
    form.append('folder', params.folder);
    if (params.branch) form.append('branch', params.branch);
    if (params.leadId) form.append('leadId', params.leadId);
    if (params.paymentId) form.append('paymentId', params.paymentId);
    const res = await fetch('/api/cloud/files', {
      method: 'POST',
      body: form,
    });
    if (res.ok && typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('grace-cloud-updated'));
    }
    return res.ok;
  } catch {
    return false;
  }
}
