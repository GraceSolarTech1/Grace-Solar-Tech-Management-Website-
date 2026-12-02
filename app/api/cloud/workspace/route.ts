import { NextResponse } from 'next/server';
import { getServerAuthSession } from '@/lib/auth/session';
import {
  isCloudStorageConfigured,
  mutateCloudWorkspace,
  readCloudWorkspace,
  readCloudWorkspaceRevision,
  scopeWorkspaceForActor,
} from '@/lib/cloud/supabase-cloud';
import type {
  WorkspaceAction,
  WorkspaceActor,
} from '@/lib/repositories/workspace-reducer';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function buildActor(session: NonNullable<Awaited<ReturnType<typeof getServerAuthSession>>>): WorkspaceActor {
  return {
    userId: session.userId,
    name: session.name,
    role: session.role,
    assignedBranch: session.assignedBranch,
    isAdmin:
      session.role === 'Super Admin' && session.assignedBranch === 'All Branches',
  };
}

export async function HEAD() {
  return new NextResponse(null, { status: 204 });
}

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

  try {
    const actor = buildActor(session);
    const { searchParams } = new URL(request.url);
    const sinceRevParam = Number(searchParams.get('sinceRevision') || '0');

    if (sinceRevParam > 0) {
      const latestRev = await readCloudWorkspaceRevision();
      if (latestRev !== null && latestRev <= sinceRevParam) {
        return NextResponse.json(
          { ok: true, unchanged: true, revision: latestRev, session },
          { headers: { 'Cache-Control': 'no-store' } }
        );
      }
    }

    const rawWorkspace = await readCloudWorkspace();
    const revision = rawWorkspace.revision || 1;

    if (sinceRevParam > 0 && revision <= sinceRevParam) {
      return NextResponse.json(
        { ok: true, unchanged: true, revision, session },
        { headers: { 'Cache-Control': 'no-store' } }
      );
    }

    const workspace = scopeWorkspaceForActor(rawWorkspace, actor);
    return NextResponse.json(
      { ok: true, unchanged: false, revision, session, workspace },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : 'Unable to load workspace from Supabase cloud.',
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

  const body = (await request.json().catch(() => null)) as {
    action?: WorkspaceAction;
  } | null;

  if (!body?.action || typeof body.action.type !== 'string') {
    return NextResponse.json(
      { error: 'Invalid workspace action payload.' },
      { status: 400 }
    );
  }

  try {
    const actor = buildActor(session);
    const result = await mutateCloudWorkspace(body.action, actor);
    if (!result.ok) {
      return NextResponse.json(
        { error: result.error || 'Action rejected by server.' },
        { status: 403 }
      );
    }

    return NextResponse.json(
      {
        ok: true,
        revision: result.state.revision || 1,
        workspace: scopeWorkspaceForActor(result.state, actor),
        extra: result.extra,
      },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : 'Failed to persist workspace change to Supabase cloud.',
      },
      { status: 500 }
    );
  }
}
