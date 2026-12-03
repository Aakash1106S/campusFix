import React from 'react';
import { redirect } from 'next/navigation';
import { getTenantAuthenticatedContext } from '@/lib/supabase/server';
import { CategoriesManager } from '@/components/admin/categories-manager';
import type { CategoryRecord } from '@/types/app.types';
import { PageHeader } from '@/components/shared/page-header';

export default async function AdminCategoriesPage() {
  const ctx = await getTenantAuthenticatedContext();
  if (!ctx || ctx.organisation.role !== 'ORG_ADMIN') {
    redirect('/admin/select-organisation');
  }

  const { data: categories } = await ctx.supabase
    .from('categories')
    .select('*')
    .eq('organisation_id', ctx.organisation.organisationId)
    .order('sort_order', { ascending: true })
    .order('name', { ascending: true });

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Catalog"
        title="Complaint Category Management"
        description="Control the complaint categories available in your organisation."
      />
      <CategoriesManager initialCategories={(categories ?? []) as CategoryRecord[]} organisationSlug={ctx.organisation.slug} />
    </div>
  );
}
