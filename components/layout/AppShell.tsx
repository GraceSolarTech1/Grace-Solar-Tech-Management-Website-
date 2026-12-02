'use client';

import React, { useEffect } from 'react';
import { Lock } from 'lucide-react';
import { TopHeader } from './TopHeader';
import { useGraceStore } from '@/lib/repositories/grace-store';
import { Card } from '@/components/common/ui';
import type { ModuleKey } from '@/types';

export function AppShell({ children }: { children: React.ReactNode }) {
  const { isAdmin } = useGraceStore();
  const themeName = isAdmin ? 'admin' : 'operator';

  useEffect(() => {
    document.documentElement.setAttribute('data-role-theme', themeName);
    return () => {
      document.documentElement.removeAttribute('data-role-theme');
    };
  }, [themeName]);

  return (
    <div
      data-role-theme={themeName}
      className="min-h-screen flex flex-col bg-gst-canvas text-gst-ink"
    >
      <TopHeader />
      <main className="flex-1 max-w-[1680px] w-full mx-auto px-4 sm:px-6 py-6">
        {children}
      </main>
    </div>
  );
}

export function ModuleGuard({
  module,
  children,
}: {
  module: ModuleKey;
  children: React.ReactNode;
}) {
  const { can, session } = useGraceStore();

  if (!can(module, 'view')) {
    return (
      <Card className="p-10 text-center max-w-lg mx-auto mt-8">
        <div className="w-12 h-12 rounded-2xl bg-gst-light text-gst-forest flex items-center justify-center mx-auto mb-3">
          <Lock className="w-6 h-6" />
        </div>
        <h1 className="text-lg font-semibold text-gst-forest">
          Module Access Restricted
        </h1>
        <p className="text-xs text-gst-muted mt-1.5 leading-relaxed">
          Your current role (<strong>{session.loginRoleLabel || session.role}</strong>) does not have access to this module.
        </p>
      </Card>
    );
  }

  return <>{children}</>;
}
