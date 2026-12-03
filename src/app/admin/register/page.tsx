import React, { Suspense } from 'react';
import { AdministratorInvitationAcceptance } from '@/components/auth/administrator-invitation-acceptance';

export default function AdministratorRegistrationPage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-[#07152e] px-5 py-12 sm:px-8">
      <Suspense fallback={<p className="text-sm text-slate-300">Verifying invitation…</p>}>
        <AdministratorInvitationAcceptance />
      </Suspense>
    </main>
  );
}
