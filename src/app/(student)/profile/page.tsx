import React from 'react';
import { redirect } from 'next/navigation';
import { getAuthenticatedContext } from '@/lib/supabase/server';
import { ProfileForm } from '@/components/student/profile-form';

export default async function StudentProfilePage() {
  const ctx = await getAuthenticatedContext();
  if (!ctx) {
    redirect('/login');
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-civic-heavy">My Profile</h1>
        <p className="text-sm text-civic-subtle">
          Keep your student contact information up to date for maintenance coordination.
        </p>
      </div>
      <ProfileForm profile={ctx.profile} />
    </div>
  );
}
