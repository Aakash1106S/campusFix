'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Plus, Power, Trash2, AlertCircle, CheckCircle2, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import type { CampusLocation } from '@/types/app.types';

interface LocationsManagerProps {
  initialLocations: CampusLocation[];
  organisationSlug: string;
}

export function LocationsManager({ initialLocations, organisationSlug }: LocationsManagerProps) {
  const router = useRouter();
  const [locations, setLocations] = useState<CampusLocation[]>(initialLocations);
  const [zone, setZone] = useState('');
  const [building, setBuilding] = useState('');
  const [floor, setFloor] = useState('');
  const [roomOrArea, setRoomOrArea] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMessage(null);

    try {
      const res = await fetch('/api/locations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          organisationSlug,
          zone: zone.trim(),
          building: building.trim(),
          floor: floor.trim(),
          room_or_area: roomOrArea.trim(),
          is_active: true,
        }),
      });
      const json = (await res.json()) as { location?: CampusLocation; error?: string };
      if (!res.ok || !json.location) {
        setMessage({ type: 'err', text: json.error || 'Failed to add campus location.' });
      } else {
        setLocations((prev) => [...prev, json.location!]);
        setZone('');
        setBuilding('');
        setFloor('');
        setRoomOrArea('');
        setMessage({
          type: 'ok',
          text: `Added ${json.location.building} • ${json.location.floor} • ${json.location.room_or_area}.`,
        });
        router.refresh();
      }
    } catch {
      setMessage({ type: 'err', text: 'Network error adding location.' });
    } finally {
      setBusy(false);
    }
  }

  async function toggleActive(loc: CampusLocation) {
    setBusy(true);
    try {
      const res = await fetch(`/api/locations/${loc.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ is_active: !loc.is_active }),
      });
      const json = (await res.json()) as { location?: CampusLocation; error?: string };
      if (res.ok && json.location) {
        setLocations((prev) =>
          prev.map((l) => (l.id === loc.id ? json.location! : l))
        );
        router.refresh();
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete(loc: CampusLocation) {
    setBusy(true);
    try {
      const res = await fetch(`/api/locations/${loc.id}`, { method: 'DELETE' });
      if (res.ok) {
        setLocations((prev) => prev.filter((l) => l.id !== loc.id));
        router.refresh();
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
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
        <CardHeader className="border-b border-civic-border">
          <CardTitle className="text-base">Add Campus Location</CardTitle>
          <CardDescription>
            Register zones, buildings, floors, and rooms for your organisation&apos;s issue picker.
          </CardDescription>
        </CardHeader>
        <CardContent className="p-5">
          <form onSubmit={handleCreate} className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-5">
            <Input
              value={zone}
              onChange={(e) => setZone(e.target.value)}
              placeholder="Campus Zone (e.g., Academic)"
              required
            />
            <Input
              value={building}
              onChange={(e) => setBuilding(e.target.value)}
              placeholder="Building (e.g., Innovation Hub)"
              required
            />
            <Input
              value={floor}
              onChange={(e) => setFloor(e.target.value)}
              placeholder="Floor (e.g., 2nd Floor)"
              required
            />
            <Input
              value={roomOrArea}
              onChange={(e) => setRoomOrArea(e.target.value)}
              placeholder="Room / Area (e.g., Pod 204)"
              required
            />
            <Button type="submit" disabled={busy} className="gap-1.5">
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
              Add Location
            </Button>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-0">
          <div className="hidden overflow-x-auto md:block">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-civic-border bg-slate-50 text-xs font-semibold uppercase tracking-wider text-civic-subtle">
              <tr>
                <th className="px-4 py-3">Zone</th>
                <th className="px-4 py-3">Building</th>
                <th className="px-4 py-3">Floor</th>
                <th className="px-4 py-3">Room / Area</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-civic-border">
              {locations.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-sm text-civic-subtle">
                    No campus locations have been configured yet.
                  </td>
                </tr>
              ) : locations.map((loc) => (
                <tr key={loc.id}>
                  <td className="px-4 py-3 text-xs text-civic-subtle">{loc.zone}</td>
                  <td className="px-4 py-3 font-semibold text-civic-heavy">{loc.building}</td>
                  <td className="px-4 py-3 text-xs text-civic-heavy">{loc.floor}</td>
                  <td className="px-4 py-3 text-xs text-civic-heavy">{loc.room_or_area}</td>
                  <td className="px-4 py-3">
                    <span
                      className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold border ${
                        loc.is_active
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                          : 'bg-slate-100 border-slate-200 text-slate-600'
                      }`}
                    >
                      {loc.is_active ? 'Active' : 'Inactive'}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right space-x-2 whitespace-nowrap">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={busy}
                      onClick={() => void toggleActive(loc)}
                      className="gap-1"
                    >
                      <Power className="h-3.5 w-3.5" />
                      {loc.is_active ? 'Disable' : 'Enable'}
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={busy}
                      onClick={() => void handleDelete(loc)}
                      className="text-rose-600 hover:bg-rose-50 hover:text-rose-700"
                      aria-label={`Delete ${loc.building} ${loc.floor} ${loc.room_or_area}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>
          <div className="divide-y divide-civic-border md:hidden">
            {locations.length === 0 ? (
              <p className="p-8 text-center text-sm text-civic-subtle">
                No campus locations have been configured yet.
              </p>
            ) : locations.map((loc) => (
              <div key={loc.id} className="space-y-3 p-4">
                <div>
                  <p className="font-semibold text-civic-heavy">{loc.building}</p>
                  <p className="mt-1 text-xs text-civic-subtle">
                    {loc.zone} · {loc.floor} · {loc.room_or_area}
                  </p>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span
                    className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
                      loc.is_active
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                        : 'border-slate-200 bg-slate-100 text-slate-600'
                    }`}
                  >
                    {loc.is_active ? 'Active' : 'Inactive'}
                  </span>
                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={busy}
                      onClick={() => void toggleActive(loc)}
                      className="gap-1"
                    >
                      <Power className="h-3.5 w-3.5" />
                      {loc.is_active ? 'Disable' : 'Enable'}
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={busy}
                      onClick={() => void handleDelete(loc)}
                      className="text-rose-600 hover:bg-rose-50 hover:text-rose-700"
                      aria-label={`Delete ${loc.building} ${loc.floor} ${loc.room_or_area}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
