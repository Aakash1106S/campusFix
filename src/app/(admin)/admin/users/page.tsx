import React from 'react';
import { redirect } from 'next/navigation';
import { getAuthenticatedContext } from '@/lib/supabase/server';
import { UsersManager } from '@/components/admin/users-manager';
import type { UserProfile } from '@/types/app.types';

export default async function AdminUsersPage() {
  const ctx = await getAuthenticatedContext();
  if (!ctx || ctx.profile.role !== 'ADMIN') {
    redirect('/dashboard');
  }

  const { data: users } = await ctx.supabase
    .from('profiles')
    .select('*')
    .order('created_at', { ascending: false });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-civic-heavy">
          User Account Administration
        </h1>
        <p className="text-sm text-civic-subtle">
          Provision multiple campus administrators or manage student account access. Strictly two roles: STUDENT and ADMIN.
        </p>
      </div>
      <UsersManager
        initialUsers={(users ?? []) as UserProfile[]}
        currentAdminId={ctx.userId}
      />
    </div>
  );
}
