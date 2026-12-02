import React from 'react';
import { redirect } from 'next/navigation';
import { getServerAuthSession } from '@/lib/auth/session';
import { GraceStoreProvider } from '@/lib/repositories/grace-store';
import { AppShell } from '@/components/layout/AppShell';

export default async function WorkspaceLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await getServerAuthSession();

  if (!session) {
    redirect('/login');
  }

  return (
    <GraceStoreProvider session={session}>
      <AppShell>{children}</AppShell>
    </GraceStoreProvider>
  );
}
