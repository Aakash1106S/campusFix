import React, { Suspense } from 'react';
import { PasswordRecoveryForm } from '@/components/auth/password-recovery-form';

export default function ResetPasswordPage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-[#F8FAFC] px-5 py-12">
      <Suspense fallback={<p className="text-sm text-civic-subtle">Loading password reset…</p>}>
        <PasswordRecoveryForm mode="update" />
      </Suspense>
    </main>
  );
}
