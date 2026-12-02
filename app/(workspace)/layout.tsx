import React from 'react';
import { GraceStoreProvider } from '@/lib/repositories/grace-store';
import { AppShell } from '@/components/layout/AppShell';

export default function WorkspaceLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <GraceStoreProvider>
      <AppShell>{children}</AppShell>
    </GraceStoreProvider>
  );
}
