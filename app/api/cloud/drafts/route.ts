import { NextResponse } from 'next/server';
import { getServerAuthSession } from '@/lib/auth/session';
import {
  deleteCloudDraft,
  isCloudStorageConfigured,
  readCloudDrafts,
  saveCloudDraft,
  verifyDraftBranchAccess,
  type DraftDocType,
} from '@/lib/cloud/supabase-cloud';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function isValidDraftType(value: unknown): value is DraftDocType {
  return value === 'quotation' || value === 'invoice' || value === 'annexure';
}

export async function GET() {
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

  try {
    const isAdmin =
      session.role === 'Super Admin' && session.assignedBranch === 'All Branches';
    const drafts = await readCloudDrafts(
      isAdmin ? undefined : session.assignedBranch
    );
    return NextResponse.json(
      { ok: true, drafts },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : 'Failed to load cloud document drafts.',
      },
      { status: 500 }
    );
  }
}

export async function PUT(request: Request) {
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

  const body = (await request.json().catch(() => null)) as {
    type?: unknown;
    id?: unknown;
    draft?: unknown;
  } | null;

  if (!body || !isValidDraftType(body.type) || typeof body.id !== 'string' || !body.id) {
    return NextResponse.json(
      { error: 'Invalid draft payload.' },
      { status: 400 }
    );
  }

  const isAdmin =
    session.role === 'Super Admin' && session.assignedBranch === 'All Branches';
  if (body.type === 'invoice' && !isAdmin) {
    return NextResponse.json(
      { error: 'Only Admin can edit Tax Invoices.' },
      { status: 403 }
    );
  }

  const access = await verifyDraftBranchAccess(
    body.id,
    session.assignedBranch,
    isAdmin
  );
  if (!access.allowed) {
    return NextResponse.json(
      {
        error: `Access restricted: cannot modify ${access.branch} document drafts.`,
      },
      { status: 403 }
    );
  }

  try {
    const map = await saveCloudDraft(
      body.type,
      body.id,
      body.draft,
      session.name
    );
    return NextResponse.json({ ok: true, count: Object.keys(map).length });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : 'Failed to save draft to Supabase cloud.',
      },
      { status: 500 }
    );
  }
}

export async function DELETE(request: Request) {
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

  const { searchParams } = new URL(request.url);
  const type = searchParams.get('type');
  const id = searchParams.get('id');

  if (!isValidDraftType(type) || !id) {
    return NextResponse.json({ error: 'Missing type or id.' }, { status: 400 });
  }

  const isAdmin =
    session.role === 'Super Admin' && session.assignedBranch === 'All Branches';
  if (type === 'invoice' && !isAdmin) {
    return NextResponse.json(
      { error: 'Only Admin can reset or edit Tax Invoices.' },
      { status: 403 }
    );
  }

  const access = await verifyDraftBranchAccess(id, session.assignedBranch, isAdmin);
  if (!access.allowed) {
    return NextResponse.json(
      {
        error: `Access restricted: cannot delete ${access.branch} document drafts.`,
      },
      { status: 403 }
    );
  }

  try {
    await deleteCloudDraft(type, id, session.name);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : 'Failed to remove draft from Supabase cloud.',
      },
      { status: 500 }
    );
  }
}
