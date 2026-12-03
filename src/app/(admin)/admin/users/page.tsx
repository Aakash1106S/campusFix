import React from 'react';
import { redirect } from 'next/navigation';
import { getTenantAuthenticatedContext } from '@/lib/supabase/server';
import { UsersManager } from '@/components/admin/users-manager';
import type { UserProfile } from '@/types/app.types';
import { PageHeader } from '@/components/shared/page-header';
import { TenantInvitations } from '@/components/admin/tenant-invitations';

export default async function AdminUsersPage() {
  const ctx = await getTenantAuthenticatedContext();
  if (!ctx || ctx.organisation.role !== 'ORG_ADMIN') {
    redirect('/admin/select-organisation');
  }

  const { data: users } = await ctx.supabase.rpc('list_organisation_members_v2', { p_organisation_id: ctx.organisation.organisationId });
  const { data: invitations } = await ctx.supabase.rpc('list_tenant_admin_invitations', { p_organisation_id: ctx.organisation.organisationId });

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="People"
        title="Organisation members"
        description="Manage membership access for this organisation. Global account status is managed separately."
      />
      <TenantInvitations organisationId={ctx.organisation.organisationId} organisationSlug={ctx.organisation.slug} initialInvitations={invitations ?? []} />
      <UsersManager
        initialUsers={(users ?? []) as UserProfile[]}
        currentAdminId={ctx.userId}
        organisationSlug={ctx.organisation.slug}
      />
    </div>
  );
}
