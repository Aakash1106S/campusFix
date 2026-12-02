import React from 'react';
import { redirect } from 'next/navigation';
import { getAuthenticatedContext } from '@/lib/supabase/server';
import { ProfileForm } from '@/components/student/profile-form';
import { PageHeader } from '@/components/shared/page-header';

export default async function StudentProfilePage() {
  const ctx = await getAuthenticatedContext();
  if (!ctx) {
    redirect('/login');
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Account"
        title="My Profile"
        description="Keep your student contact information up to date for maintenance coordination."
      />
      <ProfileForm profile={ctx.profile} />
    </div>
  );
}
