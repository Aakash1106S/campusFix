'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Plus, Power, Trash2, AlertCircle, CheckCircle2, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import type { CategoryRecord } from '@/types/app.types';

interface CategoriesManagerProps {
  initialCategories: CategoryRecord[];
  organisationSlug: string;
}

export function CategoriesManager({ initialCategories, organisationSlug }: CategoriesManagerProps) {
  const router = useRouter();
  const [categories, setCategories] = useState<CategoryRecord[]>(initialCategories);
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [defaultDepartment, setDefaultDepartment] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMessage(null);

    try {
      const normalizedCode = code
        .trim()
        .toUpperCase()
        .replace(/[^A-Z0-9]+/g, '_')
        .replace(/^_+|_+$/g, '');

      const res = await fetch('/api/categories', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          organisationSlug,
          code: normalizedCode,
          name: name.trim(),
          description: description.trim() || null,
          default_department: defaultDepartment.trim() || null,
          is_active: true,
        }),
      });
      const json = (await res.json()) as { category?: CategoryRecord; error?: string };
      if (!res.ok || !json.category) {
        setMessage({ type: 'err', text: json.error || 'Failed to add category.' });
      } else {
        setCategories((prev) => [...prev, json.category!]);
        setCode('');
        setName('');
        setDescription('');
        setDefaultDepartment('');
        setMessage({ type: 'ok', text: `Category "${json.category.name}" created.` });
        router.refresh();
      }
    } catch {
      setMessage({ type: 'err', text: 'Network error creating category.' });
    } finally {
      setBusy(false);
    }
  }

  async function toggleActive(cat: CategoryRecord) {
    setBusy(true);
    setMessage(null);
    try {
      const res = await fetch(`/api/categories/${cat.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ is_active: !cat.is_active }),
      });
      const json = (await res.json()) as { category?: CategoryRecord; error?: string };
      if (!res.ok || !json.category) {
        setMessage({ type: 'err', text: json.error || 'Failed to update category.' });
      } else {
        setCategories((prev) =>
          prev.map((c) => (c.id === cat.id ? json.category! : c))
        );
        router.refresh();
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete(cat: CategoryRecord) {
    setBusy(true);
    setMessage(null);
    try {
      const res = await fetch(`/api/categories/${cat.id}`, { method: 'DELETE' });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        setMessage({ type: 'err', text: json.error || 'Could not delete category.' });
      } else {
        setCategories((prev) => prev.filter((c) => c.id !== cat.id));
        setMessage({ type: 'ok', text: `Category "${cat.name}" removed.` });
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
          <CardTitle className="text-base">Add Complaint Category</CardTitle>
          <CardDescription>
            Active categories appear immediately in the Student Report intake wizard.
          </CardDescription>
        </CardHeader>
        <CardContent className="p-5">
          <form onSubmit={handleCreate} className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-5">
            <Input
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (!code) {
                  setCode(
                    e.target.value
                      .toUpperCase()
                      .replace(/[^A-Z0-9]+/g, '_')
                      .replace(/^_+|_+$/g, '')
                  );
                }
              }}
              placeholder="Display Name (e.g., HVAC)"
              required
            />
            <Input
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              placeholder="Code (e.g., HVAC_COOLING)"
              className="font-mono"
              required
            />
            <Input
              value={defaultDepartment}
              onChange={(e) => setDefaultDepartment(e.target.value)}
              placeholder="Default Dept (optional)"
            />
            <Input
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Short scope description"
            />
            <Button type="submit" disabled={busy} className="gap-1.5">
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
              Add Category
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
                <th className="px-4 py-3">Code</th>
                <th className="px-4 py-3">Name &amp; Description</th>
                <th className="px-4 py-3">Default Department</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-civic-border">
              {categories.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-10 text-center text-sm text-civic-subtle">
                    No complaint categories have been configured yet.
                  </td>
                </tr>
              ) : categories.map((cat) => (
                <tr key={cat.id}>
                  <td className="px-4 py-3 font-mono text-xs font-semibold text-civic-heavy">
                    {cat.code}
                  </td>
                  <td className="px-4 py-3">
                    <p className="font-semibold text-civic-heavy">{cat.name}</p>
                    {cat.description && (
                      <p className="text-xs text-civic-subtle">{cat.description}</p>
                    )}
                  </td>
                  <td className="px-4 py-3 text-xs text-civic-subtle">
                    {cat.default_department || '—'}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold border ${
                        cat.is_active
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                          : 'bg-slate-100 border-slate-200 text-slate-600'
                      }`}
                    >
                      {cat.is_active ? 'Active' : 'Inactive'}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right space-x-2 whitespace-nowrap">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={busy}
                      onClick={() => void toggleActive(cat)}
                      className="gap-1"
                    >
                      <Power className="h-3.5 w-3.5" />
                      {cat.is_active ? 'Disable' : 'Enable'}
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={busy}
                      onClick={() => void handleDelete(cat)}
                      className="text-rose-600 hover:bg-rose-50 hover:text-rose-700"
                      aria-label={`Delete ${cat.name} category`}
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
            {categories.length === 0 ? (
              <p className="p-8 text-center text-sm text-civic-subtle">
                No complaint categories have been configured yet.
              </p>
            ) : categories.map((cat) => (
              <div key={cat.id} className="space-y-3 p-4">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-semibold text-civic-heavy">{cat.name}</p>
                    <span className="font-mono text-[11px] text-civic-subtle">{cat.code}</span>
                  </div>
                  {cat.description && (
                    <p className="mt-1 text-xs leading-5 text-civic-subtle">{cat.description}</p>
                  )}
                  <p className="mt-2 text-xs text-civic-subtle">
                    Default department: {cat.default_department || 'Not set'}
                  </p>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span
                    className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
                      cat.is_active
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                        : 'border-slate-200 bg-slate-100 text-slate-600'
                    }`}
                  >
                    {cat.is_active ? 'Active' : 'Inactive'}
                  </span>
                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={busy}
                      onClick={() => void toggleActive(cat)}
                      className="gap-1"
                    >
                      <Power className="h-3.5 w-3.5" />
                      {cat.is_active ? 'Disable' : 'Enable'}
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={busy}
                      onClick={() => void handleDelete(cat)}
                      className="text-rose-600 hover:bg-rose-50 hover:text-rose-700"
                      aria-label={`Delete ${cat.name} category`}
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
