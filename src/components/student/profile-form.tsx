'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { CheckCircle2, AlertCircle, Loader2, Shield } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import type { UserProfile } from '@/types/app.types';

interface ProfileFormProps {
  profile: UserProfile;
  organisationSlug: string;
}

export function ProfileForm({ profile, organisationSlug }: ProfileFormProps) {
  const router = useRouter();
  const [fullName, setFullName] = useState(profile.full_name);
  const [studentId, setStudentId] = useState(profile.student_id_number || '');
  const [phone, setPhone] = useState(profile.phone_number || '');
  const [department, setDepartment] = useState(profile.department || '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setSaved(false);

    try {
      const res = await fetch('/api/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          organisationSlug,
          full_name: fullName.trim(),
          student_id_number: studentId.trim() || null,
          phone_number: phone.trim() || null,
          department: department.trim() || null,
        }),
      });

      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(json.error || 'Failed to update profile.');
      } else {
        setSaved(true);
        router.refresh();
      }
    } catch {
      setError('Network error while saving profile.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card className="max-w-2xl">
      <CardHeader className="border-b border-civic-border">
        <div className="flex items-center justify-between">
          <div>
            <CardTitle className="text-xl font-medium tracking-[-0.04em]">Account &amp; Profile Settings</CardTitle>
            <CardDescription>
              Manage your contact metadata. Role and verified email are protected by database policy.
            </CardDescription>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-blue-200 bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-700">
            <Shield className="h-3.5 w-3.5" />
            {profile.role}
          </span>
        </div>
      </CardHeader>

      <CardContent className="p-6">
        <form onSubmit={handleSubmit} className="space-y-4">
          {error && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800 flex items-center gap-2">
              <AlertCircle className="h-4 w-4 text-rose-600 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {saved && (
            <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-800 flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
              <span>Profile updated successfully.</span>
            </div>
          )}

          <div className="space-y-1.5">
            <label className="block text-xs font-semibold uppercase tracking-wider text-civic-subtle">
              Verified Email (Read-Only)
            </label>
            <Input value={profile.email} disabled className="bg-slate-50" />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="profile-name" className="block text-sm font-medium text-civic-heavy">
              Full Name
            </label>
            <Input
              id="profile-name"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              required
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label htmlFor="profile-sid" className="block text-sm font-medium text-civic-heavy">
                Student ID
              </label>
              <Input
                id="profile-sid"
                value={studentId}
                onChange={(e) => setStudentId(e.target.value)}
                placeholder="e.g., STUDENT-042"
                className="font-mono"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="profile-phone" className="block text-sm font-medium text-civic-heavy">
                Phone Number
              </label>
              <Input
                id="profile-phone"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+91 98765 43210"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="profile-dept" className="block text-sm font-medium text-civic-heavy">
              Department / programme
            </label>
            <Input
              id="profile-dept"
              value={department}
              onChange={(e) => setDepartment(e.target.value)}
              placeholder="e.g., Computer Science"
            />
          </div>

          <div className="pt-2">
            <Button type="submit" disabled={saving} className="gap-2">
              {saving && <Loader2 className="h-4 w-4 animate-spin" />}
              Save Changes
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
