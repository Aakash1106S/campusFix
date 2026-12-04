'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Shield, UserCheck, UserX, AlertCircle, CheckCircle2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { formatDateTime } from '@/lib/utils';
import type { UserProfile } from '@/types/app.types';

interface UsersManagerProps {
  initialUsers: UserProfile[];
  currentAdminId: string;
  organisationSlug: string;
}

function membershipIsActive(user: UserProfile) {
  return user.membership_status === 'ACTIVE' && user.is_active;
}

function membershipStatusLabel(user: UserProfile) {
  if (user.membership_status === 'PENDING') return 'Pending review';
  return membershipIsActive(user) ? 'Active' : 'Unavailable';
}

export function UsersManager({ initialUsers, currentAdminId, organisationSlug }: UsersManagerProps) {
  const router = useRouter();
  const [users, setUsers] = useState<UserProfile[]>(initialUsers);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [message, setMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  async function updateUser(
    userId: string,
    payload: { role?: 'STUDENT'; is_active?: boolean }
  ) {
    setBusyId(userId);
    setMessage(null);
    try {
      const res = await fetch(`/api/admin/users/${userId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...payload, organisationSlug }),
      });
      const json = (await res.json()) as { user?: UserProfile; error?: string };
      if (!res.ok || !json.user) {
        setMessage({ type: 'err', text: json.error || 'Failed to update user.' });
      } else {
        setUsers((prev) => prev.map((u) => (u.id === userId ? json.user! : u)));
        setMessage({
          type: 'ok',
          text: `Updated ${json.user.full_name}. Organisation access: ${membershipStatusLabel(json.user)}.`,
        });
        router.refresh();
      }
    } catch {
      setMessage({ type: 'err', text: 'Network error updating user account.' });
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-4">
      {message && (
        <div
          className={`rounded-xl border p-3.5 text-xs flex items-center gap-2 ${
            message.type === 'ok'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
              : 'border-rose-200 bg-rose-50 text-rose-800'
          }`}
        >
          {message.type === 'ok' ? (
            <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
          ) : (
            <AlertCircle className="h-4 w-4 text-rose-600 shrink-0" />
          )}
          <span>{message.text}</span>
        </div>
      )}

      <Card>
        <CardContent className="p-0">
          <div className="hidden overflow-x-auto md:block">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-civic-border bg-slate-50 text-xs font-semibold uppercase tracking-wider text-civic-subtle">
              <tr>
                <th className="px-4 py-3">User</th>
                <th className="px-4 py-3">Organisation role</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Joined</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-civic-border">
              {users.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-10 text-center text-sm text-civic-subtle">
                    No user accounts found.
                  </td>
                </tr>
              ) : users.map((u) => {
                const isSelf = u.id === currentAdminId;
                const isActiveMembership = membershipIsActive(u);
                return (
                  <tr key={u.id}>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-civic-heavy">
                        {u.full_name} {isSelf && <span className="text-xs text-civic-blue">(You)</span>}
                      </p>
                      <p className="text-xs text-civic-subtle">{u.email}</p>
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold border ${
                          u.role === 'ADMIN'
                            ? 'bg-blue-50 border-blue-200 text-blue-700'
                            : 'bg-slate-100 border-slate-200 text-slate-700'
                        }`}
                      >
                        <Shield className="h-3 w-3" />
                        {u.role}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold border ${
                          isActiveMembership
                            ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                            : 'bg-rose-50 border-rose-200 text-rose-700'
                        }`}
                      >
                        {membershipStatusLabel(u)}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-xs text-civic-subtle tabular-nums">
                      {formatDateTime(u.created_at)}
                    </td>
                    <td className="px-4 py-3 text-right space-x-2 whitespace-nowrap">
                      {!isSelf && (
                        <>
                          {u.role === 'ADMIN' && (
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              disabled={busyId === u.id}
                              onClick={() => void updateUser(u.id, { role: 'STUDENT' })}
                            >
                              Demote to Student
                            </Button>
                          )}
                          {u.membership_status === 'PENDING' && u.role === 'STUDENT' && <Button type="button" size="sm" variant="outline" disabled={busyId === u.id} onClick={() => void updateUser(u.id, { is_active: false })}>Reject request</Button>}
                          {(u.membership_status !== 'PENDING' || u.role === 'STUDENT') && <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={busyId === u.id}
                            onClick={() => void updateUser(u.id, { is_active: !isActiveMembership })}
                            data-testid={`membership-toggle-${u.id}`}
                            className="gap-1"
                          >
                            {isActiveMembership ? (
                              <>
                                <UserX className="h-3.5 w-3.5 text-rose-600" />
                                Suspend membership
                              </>
                            ) : (
                              <>
                                <UserCheck className="h-3.5 w-3.5 text-emerald-600" />
                                {u.membership_status === 'PENDING' ? 'Approve request' : 'Restore membership'}
                              </>
                            )}
                          </Button>}
                        </>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          </div>
          <div className="divide-y divide-civic-border md:hidden">
            {users.length === 0 ? (
              <p className="p-8 text-center text-sm text-civic-subtle">No user accounts found.</p>
            ) : users.map((u) => {
              const isSelf = u.id === currentAdminId;
              const isActiveMembership = membershipIsActive(u);
              return (
                <div key={u.id} className="space-y-3 p-4">
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-civic-heavy">
                      {u.full_name} {isSelf && <span className="text-xs text-civic-blue">(You)</span>}
                    </p>
                    <p className="truncate text-xs text-civic-subtle">{u.email}</p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
                        u.role === 'ADMIN'
                          ? 'border-blue-200 bg-blue-50 text-blue-700'
                          : 'border-slate-200 bg-slate-100 text-slate-700'
                      }`}
                    >
                      <Shield className="h-3 w-3" />
                      {u.role}
                    </span>
                    <span
                      className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
                        isActiveMembership
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                          : 'border-rose-200 bg-rose-50 text-rose-700'
                      }`}
                    >
                      {membershipStatusLabel(u)}
                    </span>
                    <span className="text-xs text-civic-subtle">
                      Joined {formatDateTime(u.created_at)}
                    </span>
                  </div>
                  {!isSelf && (
                    <div className="flex flex-wrap gap-2 border-t border-civic-border pt-3">
                      {u.role === 'ADMIN' && (
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={busyId === u.id}
                          onClick={() => void updateUser(u.id, { role: 'STUDENT' })}
                        >
                          Demote to Student
                        </Button>
                      )}
                      {u.membership_status === 'PENDING' && u.role === 'STUDENT' && <Button type="button" size="sm" variant="outline" disabled={busyId === u.id} onClick={() => void updateUser(u.id, { is_active: false })}>Reject request</Button>}
                      {(u.membership_status !== 'PENDING' || u.role === 'STUDENT') && <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={busyId === u.id}
                        onClick={() => void updateUser(u.id, { is_active: !isActiveMembership })}
                        data-testid={`mobile-membership-toggle-${u.id}`}
                        className="gap-1"
                      >
                        {isActiveMembership ? (
                          <>
                            <UserX className="h-3.5 w-3.5 text-rose-600" />
                            Suspend membership
                          </>
                        ) : (
                          <>
                            <UserCheck className="h-3.5 w-3.5 text-emerald-600" />
                            {u.membership_status === 'PENDING' ? 'Approve request' : 'Restore membership'}
                          </>
                        )}
                      </Button>}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
