import React from 'react';
import { redirect } from 'next/navigation';
import { getAuthenticatedContext } from '@/lib/supabase/server';
import { CategoriesManager } from '@/components/admin/categories-manager';
import type { CategoryRecord } from '@/types/app.types';
import { PageHeader } from '@/components/shared/page-header';

export default async function AdminCategoriesPage() {
  const ctx = await getAuthenticatedContext();
  if (!ctx || ctx.profile.role !== 'ADMIN') {
    redirect('/dashboard');
  }

  const { data: categories } = await ctx.supabase
    .from('categories')
    .select('*')
    .order('sort_order', { ascending: true })
    .order('name', { ascending: true });

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Catalog"
        title="Complaint Category Management"
        description="Control the infrastructure complaint taxonomy available across Kalvium CampusFix."
      />
      <CategoriesManager initialCategories={(categories ?? []) as CategoryRecord[]} />
    </div>
  );
}
