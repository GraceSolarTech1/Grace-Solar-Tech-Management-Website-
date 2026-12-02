import { NextResponse } from 'next/server';
import { getServerAuthSession } from '@/lib/auth/session';
import {
  downloadCloudDocumentFile,
  isCloudStorageConfigured,
  listCloudDocumentFiles,
  uploadCloudDocumentFile,
} from '@/lib/cloud/supabase-cloud';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const session = await getServerAuthSession();
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  if (!isCloudStorageConfigured()) {
    return NextResponse.json(
      { error: 'Supabase cloud storage is not configured.' },
      { status: 503 }
    );
  }

  const isAdmin =
    session.role === 'Super Admin' && session.assignedBranch === 'All Branches';
  const scopedBranch = isAdmin ? undefined : session.assignedBranch;

  const { searchParams } = new URL(request.url);
  const downloadPath = searchParams.get('download');
  const viewPath = searchParams.get('view');

  try {
    const targetPath = downloadPath || viewPath;
    if (targetPath) {
      const file = await downloadCloudDocumentFile(targetPath, scopedBranch);
      if (!file) {
        return NextResponse.json({ error: 'File not found.' }, { status: 404 });
      }
      if ('forbidden' in file) {
        return NextResponse.json(
          { error: 'Access restricted to your assigned branch.' },
          { status: 403 }
        );
      }
      const disposition = downloadPath
        ? `attachment; filename="${file.filename}"`
        : `inline; filename="${file.filename}"`;
      const isPdf = file.filename.toLowerCase().endsWith('.pdf');
      return new NextResponse(file.bytes, {
        status: 200,
        headers: {
          'Content-Type': isPdf ? 'application/pdf' : file.contentType,
          'Content-Disposition': disposition,
          'Cache-Control': 'no-store',
        },
      });
    }

    const files = await listCloudDocumentFiles(scopedBranch);
    return NextResponse.json(
      { ok: true, files },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : 'Failed to access Supabase cloud documents.',
      },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  const session = await getServerAuthSession();
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  if (!isCloudStorageConfigured()) {
    return NextResponse.json(
      { error: 'Supabase cloud storage is not configured.' },
      { status: 503 }
    );
  }

  const isAdmin =
    session.role === 'Super Admin' && session.assignedBranch === 'All Branches';

  try {
    const contentTypeHeader = request.headers.get('content-type') || '';
    let folder = 'general';
    let filename = `document-${Date.now()}`;
    let contentType = 'application/octet-stream';
    let branch = isAdmin ? '' : session.assignedBranch;
    let leadId = '';
    let paymentId = '';
    let bytes: Uint8Array;

    if (contentTypeHeader.includes('multipart/form-data')) {
      const form = await request.formData();
      const fileEntry = form.get('file');
      if (!(fileEntry instanceof File)) {
        return NextResponse.json({ error: 'Missing uploaded file.' }, { status: 400 });
      }
      folder = String(form.get('folder') || 'general');
      filename = String(form.get('filename') || fileEntry.name || filename);
      contentType = fileEntry.type || contentType;
      const reqBranch = String(form.get('branch') || '');
      if (isAdmin && reqBranch) branch = reqBranch;
      leadId = String(form.get('leadId') || '');
      paymentId = String(form.get('paymentId') || '');
      bytes = new Uint8Array(await fileEntry.arrayBuffer());
    } else {
      const body = (await request.json().catch(() => null)) as {
        folder?: string;
        filename?: string;
        contentType?: string;
        branch?: string;
        leadId?: string;
        paymentId?: string;
        base64?: string;
      } | null;
      if (!body?.base64 || !body?.filename) {
        return NextResponse.json(
          { error: 'Missing file payload.' },
          { status: 400 }
        );
      }
      folder = body.folder || 'general';
      filename = body.filename;
      contentType = body.contentType || contentType;
      if (isAdmin && body.branch) branch = body.branch;
      leadId = body.leadId || '';
      paymentId = body.paymentId || '';
      bytes = new Uint8Array(Buffer.from(body.base64, 'base64'));
    }

    if (bytes.byteLength > 25 * 1024 * 1024) {
      return NextResponse.json(
        { error: 'File exceeds 25 MB limit.' },
        { status: 413 }
      );
    }

    const path = await uploadCloudDocumentFile({
      folder,
      filename,
      contentType,
      bytes,
      branch: branch || undefined,
      leadId: leadId || undefined,
      paymentId: paymentId || undefined,
      uploadedBy: session.name,
    });
    return NextResponse.json({ ok: true, path });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : 'Failed to archive file to cloud.',
      },
      { status: 500 }
    );
  }
}
