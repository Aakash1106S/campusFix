'use client';

import React, { useCallback, useEffect, useState, useRef } from 'react';
import Link from 'next/link';
import { Bell, CheckCheck, Circle } from 'lucide-react';
import { formatDateTime } from '@/lib/utils';
import type { AppNotification, UserRole } from '@/types/app.types';

interface NotificationBellProps {
  role: UserRole;
  dark?: boolean;
  organisationSlug?: string;
}

export function NotificationBell({ role, dark = false, organisationSlug }: NotificationBellProps) {
  const [open, setOpen] = useState(false);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const loadNotifications = useCallback(async () => {
    try {
      if (!organisationSlug) return;
      const res = await fetch(`/api/notifications?organisation=${encodeURIComponent(organisationSlug)}`);
      if (!res.ok) { setNotifications([]); setUnreadCount(0); return; }
      const json = (await res.json()) as {
        notifications: AppNotification[];
        unreadCount: number;
      };
      setNotifications(json.notifications);
      setUnreadCount(json.unreadCount);
    } catch {
      // Ignore transient network errors
    }
  }, [organisationSlug]);

  useEffect(() => {
    void loadNotifications();
    const timer = setInterval(() => {
      void loadNotifications();
    }, 30000);
    return () => clearInterval(timer);
  }, [loadNotifications]);

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  async function markAllRead() {
    const response = await fetch('/api/notifications', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ markAll: true, organisationSlug }),
    });
    if (!response.ok) return;
    setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
    setUnreadCount(0);
  }

  async function markOneRead(id: string) {
    const response = await fetch('/api/notifications', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, organisationSlug }),
    });
    if (!response.ok) return;
    setNotifications((prev) =>
      prev.map((n) => (n.id === id ? { ...n, is_read: true } : n))
    );
    setUnreadCount((c) => Math.max(0, c - 1));
  }

  const issueHrefPrefix = role === 'ADMIN' ? '/admin/issues' : '/issues';

  return (
    <div className="relative" ref={containerRef}>
      <button
        type="button"
        onClick={() => {
          const next = !open;
          setOpen(next);
          if (next) void loadNotifications();
        }}
        aria-label="Notifications"
        className={`relative flex h-9 w-9 items-center justify-center rounded-lg border transition-colors ${
          dark
            ? 'border-slate-700 bg-slate-800/80 text-slate-200 hover:bg-slate-700'
            : 'border-civic-border bg-white text-civic-heavy hover:bg-slate-50'
        }`}
      >
        <Bell className="h-4 w-4" />
        {unreadCount > 0 && (
          <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-civic-blue px-1 text-[10px] font-bold text-white tabular-nums">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 mt-2 w-80 sm:w-96 rounded-xl border border-civic-border bg-white shadow-xl z-50 overflow-hidden text-left">
          <div className="flex items-center justify-between border-b border-civic-border bg-slate-50 px-4 py-3">
            <span className="text-xs font-bold uppercase tracking-wider text-civic-heavy">
              Notifications ({unreadCount} unread)
            </span>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={markAllRead}
                className="inline-flex items-center gap-1 text-xs font-medium text-civic-blue hover:underline"
              >
                <CheckCheck className="h-3.5 w-3.5" />
                Mark all read
              </button>
            )}
          </div>

          <div className="max-h-80 overflow-y-auto divide-y divide-civic-border">
            {notifications.length === 0 ? (
              <div className="p-6 text-center text-xs text-civic-subtle">
                No notifications yet. You will be alerted when ticket statuses change.
              </div>
            ) : (
              notifications.map((n) => (
                <div
                  key={n.id}
                  className={`p-3.5 transition-colors ${
                    n.is_read ? 'bg-white' : 'bg-blue-50/40'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="space-y-1 min-w-0">
                      <div className="flex items-center gap-1.5">
                        {!n.is_read && (
                          <Circle className="h-2 w-2 fill-civic-blue text-civic-blue shrink-0" />
                        )}
                        <p className="text-xs font-semibold text-civic-heavy truncate">
                          {n.title}
                        </p>
                      </div>
                      <p className="text-xs text-civic-subtle leading-relaxed">{n.message}</p>
                      <p className="text-[11px] text-slate-400 tabular-nums">
                        {formatDateTime(n.created_at)}
                      </p>
                    </div>
                  </div>
                  <div className="mt-2 flex items-center gap-3">
                    {n.issue_id && (
                      <Link
                        href={`${issueHrefPrefix}/${n.issue_id}`}
                        onClick={() => {
                          if (!n.is_read) void markOneRead(n.id);
                          setOpen(false);
                        }}
                        className="text-xs font-semibold text-civic-blue hover:underline"
                      >
                        View ticket →
                      </Link>
                    )}
                    {!n.is_read && (
                      <button
                        type="button"
                        onClick={() => void markOneRead(n.id)}
                        className="text-[11px] text-civic-subtle hover:text-civic-heavy"
                      >
                        Mark read
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
