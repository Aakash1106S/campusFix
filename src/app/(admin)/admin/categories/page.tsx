import React from 'react';
import { redirect } from 'next/navigation';
import { getAuthenticatedContext } from '@/lib/supabase/server';
import { CategoriesManager } from '@/components/admin/categories-manager';
import type { CategoryRecord } from '@/types/app.types';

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
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-civic-heavy">
          Complaint Category Management
        </h1>
        <p className="text-sm text-civic-subtle">
          Control the infrastructure complaint taxonomy available across Kalvium CampusFix.
        </p>
      </div>
      <CategoriesManager initialCategories={(categories ?? []) as CategoryRecord[]} />
    </div>
  );
}
