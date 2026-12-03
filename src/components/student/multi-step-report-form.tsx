'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ImagePlus,
  Loader2,
  MapPin,
  Sparkles,
  Trash2,
  AlertCircle,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import { QUICK_SYMPTOMS } from '@/lib/workflow';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Select } from '@/components/ui/select';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { TicketNumber } from '@/components/shared/ticket-number';
import type { CampusLocation, CategoryRecord, IssuePriority } from '@/types/app.types';

interface MultiStepReportFormProps {
  organisationSlug: string;
  categories: CategoryRecord[];
  locations: CampusLocation[];
}

interface PendingFile {
  id: string;
  file: File;
  previewUrl: string;
}

const MAX_FILES = 3;
const MAX_BYTES = 5 * 1024 * 1024;
const ALLOWED_MIME = ['image/jpeg', 'image/png', 'image/webp'];

export function MultiStepReportForm({
  organisationSlug,
  categories,
  locations,
}: MultiStepReportFormProps) {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState(categories[0]?.code || '');
  const [priority, setPriority] = useState<IssuePriority>('MEDIUM');

  const zones = useMemo(
    () => Array.from(new Set(locations.map((l) => l.zone))),
    [locations]
  );

  const [selectedZone, setSelectedZone] = useState(zones[0] || '');
  const buildings = useMemo(
    () =>
      Array.from(
        new Set(
          locations
            .filter((l) => !selectedZone || l.zone === selectedZone)
            .map((l) => l.building)
        )
      ),
    [locations, selectedZone]
  );

  const [building, setBuilding] = useState(buildings[0] || '');
  const floors = useMemo(
    () =>
      Array.from(
        new Set(
          locations
            .filter((l) => l.building === building)
            .map((l) => l.floor)
        )
      ),
    [locations, building]
  );

  const [floor, setFloor] = useState(floors[0] || '');
  const rooms = useMemo(
    () =>
      locations
        .filter((l) => l.building === building && l.floor === floor)
        .map((l) => l.room_or_area),
    [locations, building, floor]
  );

  const [roomOrArea, setRoomOrArea] = useState(rooms[0] || '');
  const [customLocationMode, setCustomLocationMode] = useState(locations.length === 0);

  const [pendingFiles, setPendingFiles] = useState<PendingFile[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [attachmentWarning, setAttachmentWarning] = useState<string | null>(null);
  const [submittedIssue, setSubmittedIssue] = useState<{
    id: string;
    ticket_number: string;
    ai_status: string;
  } | null>(null);

  function handleZoneChange(nextZone: string) {
    setSelectedZone(nextZone);
    const nextBuildings = Array.from(
      new Set(locations.filter((l) => l.zone === nextZone).map((l) => l.building))
    );
    const nextB = nextBuildings[0] || '';
    setBuilding(nextB);
    const nextFloors = Array.from(
      new Set(locations.filter((l) => l.building === nextB).map((l) => l.floor))
    );
    const nextF = nextFloors[0] || '';
    setFloor(nextF);
    const nextRooms = locations
      .filter((l) => l.building === nextB && l.floor === nextF)
      .map((l) => l.room_or_area);
    setRoomOrArea(nextRooms[0] || '');
  }

  function handleBuildingChange(nextBuilding: string) {
    setBuilding(nextBuilding);
    const nextFloors = Array.from(
      new Set(locations.filter((l) => l.building === nextBuilding).map((l) => l.floor))
    );
    const nextF = nextFloors[0] || '';
    setFloor(nextF);
    const nextRooms = locations
      .filter((l) => l.building === nextBuilding && l.floor === nextF)
      .map((l) => l.room_or_area);
    setRoomOrArea(nextRooms[0] || '');
  }

  function handleFloorChange(nextFloor: string) {
    setFloor(nextFloor);
    const nextRooms = locations
      .filter((l) => l.building === building && l.floor === nextFloor)
      .map((l) => l.room_or_area);
    setRoomOrArea(nextRooms[0] || '');
  }

  function handleFilesSelected(fileList: FileList | null) {
    if (!fileList) return;
    setError(null);
    const incoming = Array.from(fileList);
    if (pendingFiles.length + incoming.length > MAX_FILES) {
      setError(`Maximum ${MAX_FILES} photographs are allowed per complaint.`);
      return;
    }

    const validated: PendingFile[] = [];
    for (const file of incoming) {
      if (!ALLOWED_MIME.includes(file.type)) {
        setError('Only JPEG, PNG, and WebP images are supported.');
        return;
      }
      if (file.size > MAX_BYTES) {
        setError(`"${file.name}" exceeds the 5MB per-image limit.`);
        return;
      }
      validated.push({
        id: crypto.randomUUID(),
        file,
        previewUrl: URL.createObjectURL(file),
      });
    }
    setPendingFiles((prev) => [...prev, ...validated]);
  }

  function removePendingFile(id: string) {
    setPendingFiles((prev) => {
      const target = prev.find((f) => f.id === id);
      if (target) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((f) => f.id !== id);
    });
  }

  function validateStep1(): boolean {
    if (title.trim().length < 5) {
      setError('Please enter a concise title (minimum 5 characters).');
      return false;
    }
    if (description.trim().length < 10) {
      setError('Please describe the defect in at least 10 characters.');
      return false;
    }
    if (!category) {
      setError('Please select a complaint category.');
      return false;
    }
    setError(null);
    return true;
  }

  function validateStep2(): boolean {
    if (building.trim().length < 2 || floor.trim().length < 1 || roomOrArea.trim().length < 1) {
      setError('Please specify the building, floor, and room or area.');
      return false;
    }
    setError(null);
    return true;
  }

  async function handleSubmit() {
    if (!validateStep1() || !validateStep2()) return;

    setSubmitting(true);
    setError(null);

    try {
      const res = await fetch('/api/issues', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          organisation_slug: organisationSlug,
          title: title.trim(),
          description: description.trim(),
          category,
          priority,
          building: building.trim(),
          floor: floor.trim(),
          room_or_area: roomOrArea.trim(),
          photo_urls: [],
        }),
      });

      const json = (await res.json()) as {
        issue?: { id: string; ticket_number: string; ai_status: string };
        error?: string;
      };

      if (!res.ok || !json.issue) {
        setError(json.error || 'Failed to submit complaint.');
        setSubmitting(false);
        return;
      }

      const createdIssue = json.issue;

      // Upload attached private photos directly to private Supabase Storage bucket
      if (pendingFiles.length > 0) {
        try {
        const supabase = createClient();
        const uploadedPaths: string[] = [];

        if (supabase) {
          for (const item of pendingFiles) {
            const signRes = await fetch('/api/upload/signed-url', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                action: 'upload',
                issueId: createdIssue.id,
                fileName: item.file.name,
                contentType: item.file.type,
              }),
            });

            if (!signRes.ok) continue;
            const signData = (await signRes.json()) as {
              path: string;
              token: string;
            };

            const { error: uploadErr } = await supabase.storage
              .from('issue-attachments')
              .uploadToSignedUrl(signData.path, signData.token, item.file);

            if (!uploadErr) {
              uploadedPaths.push(signData.path);
            }
          }

          if (uploadedPaths.length > 0) {
            const attachResponse = await fetch(`/api/issues/${createdIssue.id}/attachments`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ photo_urls: uploadedPaths }),
            });
            if (!attachResponse.ok) throw new Error('Attachment references were not saved');
          }
        }
        if (uploadedPaths.length !== pendingFiles.length) throw new Error('One or more photos could not be uploaded');
        } catch {
          setAttachmentWarning('Your report was submitted, but some photos could not be attached. Contact your administrator with the ticket number.');
        }
      }

      setSubmittedIssue(createdIssue);
    } catch {
      setError('Unexpected network error while filing your complaint.');
    } finally {
      setSubmitting(false);
    }
  }

  if (submittedIssue) {
    return (
      <Card className="mx-auto max-w-xl">
        <CardContent className="space-y-5 p-7 text-center sm:p-9">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
            <CheckCircle2 className="h-8 w-8" />
          </div>
          <div className="space-y-2">
            <h2 className="text-3xl font-medium tracking-[-0.05em] text-civic-heavy">Report submitted</h2>
            <p className="text-sm text-civic-subtle">
              Your report has been recorded and is ready for administrator review.
            </p>
          </div>

          <div className="flex justify-center">
            <TicketNumber value={submittedIssue.ticket_number} size="lg" />
          </div>

          {attachmentWarning && <p role="alert" className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">{attachmentWarning}</p>}

          <div className="rounded-lg border border-civic-border bg-slate-50 p-3 text-xs text-civic-subtle">
            Triage status:{' '}
            <span className="font-semibold text-civic-heavy">{submittedIssue.ai_status}</span>
          </div>

          <div className="flex flex-col gap-3 sm:flex-row sm:justify-center pt-2">
            <Link href={`/issues/${submittedIssue.id}`}>
              <Button className="w-full sm:w-auto">Track This Ticket</Button>
            </Link>
            <Link href="/dashboard">
              <Button variant="outline" className="w-full sm:w-auto">
                Return to Dashboard
              </Button>
            </Link>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      {/* Step Progress Header */}
      <div aria-label="Report steps" className="grid grid-cols-3 gap-2 sm:gap-3">
        {[
          { num: 1, label: '1. Issue Details' },
          { num: 2, label: '2. Campus Location' },
          { num: 3, label: '3. Photos & Submit' },
        ].map((item) => (
          <button
            key={item.num}
            type="button"
            aria-current={step === item.num ? 'step' : undefined}
            onClick={() => {
              if (item.num < step) setStep(item.num as 1 | 2 | 3);
            }}
            className={`min-h-[54px] rounded-2xl border px-3 py-3 text-left text-[11px] font-medium transition-colors sm:px-4 sm:text-xs ${
              step === item.num
                ? 'border-civic-blue bg-blue-50/70 text-civic-blue'
                : step > item.num
                  ? 'border-emerald-200 bg-emerald-50/70 text-emerald-700'
                  : 'border-civic-border bg-white text-civic-subtle'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-800 flex items-center gap-2.5"
        >
          <AlertCircle className="h-4 w-4 text-rose-600 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <Card>
        <CardHeader className="border-b border-civic-border">
          <CardTitle className="text-xl font-medium tracking-[-0.04em] sm:text-2xl">
            {step === 1 && 'Describe the Infrastructure Problem'}
            {step === 2 && 'Select Exact Campus Location'}
            {step === 3 && 'Upload Supporting Evidence & Review'}
          </CardTitle>
          <CardDescription>
            {step === 1 && 'Choose the category that best matches what you noticed.'}
            {step === 2 && 'Pinpoint the campus zone, building, floor, and room or area.'}
            {step === 3 && 'Attach up to 3 private photographs (JPEG, PNG, WebP under 5MB).'}
          </CardDescription>
        </CardHeader>

        <CardContent className="p-6 space-y-5">
          {step === 1 && (
            <>
              <div className="space-y-2">
                <p className="text-xs font-semibold uppercase tracking-wider text-civic-subtle">
                  Quick Symptom Shortcuts
                </p>
                <div className="flex flex-wrap gap-2">
                  {QUICK_SYMPTOMS.map((sym) => {
                    const catExists = categories.some((c) => c.code === sym.category);
                    if (!catExists) return null;
                    return (
                      <button
                        key={sym.label}
                        type="button"
                        onClick={() => {
                          setCategory(sym.category);
                          if (!title) setTitle(sym.title);
                        }}
                        className="rounded-full border border-civic-border bg-slate-50 px-3 py-1 text-xs font-medium text-civic-heavy transition-colors hover:border-civic-blue hover:bg-blue-50"
                      >
                        + {sym.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2">
                <label className="block text-sm font-medium text-civic-heavy">
                  Category
                </label>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {categories.map((cat) => (
                    <button
                      key={cat.code}
                      type="button"
                      onClick={() => setCategory(cat.code)}
                      className={`rounded-xl border p-3 text-left transition-all ${
                        category === cat.code
                          ? 'border-civic-blue bg-blue-50/70 ring-1 ring-civic-blue'
                          : 'border-civic-border bg-white hover:border-civic-border-strong'
                      }`}
                    >
                      <p className="text-sm font-semibold text-civic-heavy">{cat.name}</p>
                      {cat.description && (
                        <p className="mt-0.5 text-xs text-civic-subtle line-clamp-1">
                          {cat.description}
                        </p>
                      )}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="issue-title" className="block text-sm font-medium text-civic-heavy">
                  Issue Summary Title
                </label>
                <Input
                  id="issue-title"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g., Projector HDMI port flickering in Pod 101"
                  maxLength={200}
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="issue-description"
                  className="block text-sm font-medium text-civic-heavy"
                >
                  Detailed Description
                </label>
                <Textarea
                  id="issue-description"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Describe what happened, any safety hazards, and how long it has been occurring..."
                  rows={4}
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="issue-priority"
                  className="block text-sm font-medium text-civic-heavy"
                >
                  Perceived Urgency
                </label>
                <Select
                  id="issue-priority"
                  value={priority}
                  onChange={(e) => setPriority(e.target.value as IssuePriority)}
                >
                  <option value="LOW">Low — Cosmetic / Minor issue</option>
                  <option value="MEDIUM">Medium — Standard operational defect</option>
                  <option value="HIGH">High — Disrupts classes or workspace</option>
                  <option value="URGENT">Urgent — Safety hazard / major outage</option>
                </Select>
              </div>

              <div className="flex justify-end pt-2">
                <Button
                  type="button"
                  onClick={() => {
                    if (validateStep1()) setStep(2);
                  }}
                  className="gap-1.5"
                >
                  Continue to Location
                  <ChevronRight className="h-4 w-4" />
                </Button>
              </div>
            </>
          )}

          {step === 2 && (
            <>
              {locations.length > 0 && (
                <div className="flex items-center justify-between rounded-lg bg-slate-50 border border-civic-border px-3.5 py-2.5">
                  <span className="text-xs text-civic-subtle flex items-center gap-2">
                    <MapPin className="h-4 w-4 text-civic-blue" />
                    {customLocationMode
                      ? 'Entering a custom campus location'
                      : 'Selecting from the campus location directory'}
                  </span>
                  <button
                    type="button"
                    onClick={() => setCustomLocationMode((v) => !v)}
                    className="text-xs font-semibold text-civic-blue hover:underline"
                  >
                    {customLocationMode ? 'Use Campus Directory' : 'Location not listed?'}
                  </button>
                </div>
              )}

              {!customLocationMode && locations.length > 0 ? (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <label htmlFor="zone-select" className="block text-sm font-medium text-civic-heavy">
                      Campus Zone
                    </label>
                    <Select
                      id="zone-select"
                      value={selectedZone}
                      onChange={(e) => handleZoneChange(e.target.value)}
                    >
                      {zones.map((z) => (
                        <option key={z} value={z}>
                          {z}
                        </option>
                      ))}
                    </Select>
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor="building-select" className="block text-sm font-medium text-civic-heavy">
                      Building
                    </label>
                    <Select
                      id="building-select"
                      value={building}
                      onChange={(e) => handleBuildingChange(e.target.value)}
                    >
                      {buildings.map((b) => (
                        <option key={b} value={b}>
                          {b}
                        </option>
                      ))}
                    </Select>
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor="floor-select" className="block text-sm font-medium text-civic-heavy">
                      Floor
                    </label>
                    <Select
                      id="floor-select"
                      value={floor}
                      onChange={(e) => handleFloorChange(e.target.value)}
                    >
                      {floors.map((f) => (
                        <option key={f} value={f}>
                          {f}
                        </option>
                      ))}
                    </Select>
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor="room-select" className="block text-sm font-medium text-civic-heavy">
                      Room / Area
                    </label>
                    <Select
                      id="room-select"
                      value={roomOrArea}
                      onChange={(e) => setRoomOrArea(e.target.value)}
                    >
                      {rooms.map((r) => (
                        <option key={r} value={r}>
                          {r}
                        </option>
                      ))}
                    </Select>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <div className="space-y-1.5">
                    <label htmlFor="custom-building" className="block text-sm font-medium text-civic-heavy">
                      Building
                    </label>
                    <Input
                      id="custom-building"
                      value={building}
                      onChange={(e) => setBuilding(e.target.value)}
                      placeholder="e.g., Academic Block A"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label htmlFor="custom-floor" className="block text-sm font-medium text-civic-heavy">
                      Floor
                    </label>
                    <Input
                      id="custom-floor"
                      value={floor}
                      onChange={(e) => setFloor(e.target.value)}
                      placeholder="e.g., 2nd Floor"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label htmlFor="custom-room" className="block text-sm font-medium text-civic-heavy">
                      Room / Area
                    </label>
                    <Input
                      id="custom-room"
                      value={roomOrArea}
                      onChange={(e) => setRoomOrArea(e.target.value)}
                      placeholder="e.g., Lab 204"
                    />
                  </div>
                </div>
              )}

              <div className="flex justify-between pt-2">
                <Button type="button" variant="outline" onClick={() => setStep(1)}>
                  <ChevronLeft className="h-4 w-4 mr-1" />
                  Back
                </Button>
                <Button
                  type="button"
                  onClick={() => {
                    if (validateStep2()) setStep(3);
                  }}
                >
                  Continue to Photos
                  <ChevronRight className="h-4 w-4 ml-1" />
                </Button>
              </div>
            </>
          )}

          {step === 3 && (
            <>
              <div className="space-y-3">
                <label className="block text-sm font-medium text-civic-heavy">
                  Defect Photographs (Optional, up to 3 images)
                </label>

                <label className="flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-civic-border-strong bg-slate-50/70 p-7 text-center transition-colors hover:border-civic-blue hover:bg-blue-50/50 sm:p-9">
                  <ImagePlus className="h-7 w-7 text-civic-blue mb-2" />
                  <span className="text-sm font-semibold text-civic-heavy">
                    Click to select JPEG, PNG, or WebP photos
                  </span>
                  <span className="text-xs text-civic-subtle mt-1">
                    Stored privately • Max 5MB per photo
                  </span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    multiple
                    className="hidden"
                    onChange={(e) => handleFilesSelected(e.target.files)}
                  />
                </label>

                {pendingFiles.length > 0 && (
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 pt-2">
                    {pendingFiles.map((item) => (
                      <div
                        key={item.id}
                        className="relative overflow-hidden rounded-lg border border-civic-border bg-white"
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={item.previewUrl}
                          alt={item.file.name}
                          className="h-28 w-full object-cover"
                        />
                        <button
                          type="button"
                          onClick={() => removePendingFile(item.id)}
                          aria-label="Remove image"
                          className="absolute right-1.5 top-1.5 rounded-full bg-black/70 p-1 text-white hover:bg-rose-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                        <p className="truncate px-2 py-1 text-[11px] text-civic-subtle">
                          {item.file.name}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Pre-submission Review Summary */}
              <div className="rounded-xl border border-civic-border bg-slate-50 p-4 space-y-2 text-xs">
                <p className="font-bold uppercase tracking-wider text-civic-heavy flex items-center gap-1.5">
                  <Sparkles className="h-3.5 w-3.5 text-civic-cyan" />
                  Submission Review
                </p>
                <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2 text-civic-subtle">
                  <p>
                    <strong className="text-civic-heavy">Title:</strong> {title}
                  </p>
                  <p>
                    <strong className="text-civic-heavy">Category:</strong> {category}
                  </p>
                  <p>
                    <strong className="text-civic-heavy">Priority:</strong> {priority}
                  </p>
                  <p>
                    <strong className="text-civic-heavy">Location:</strong> {building}, {floor},{' '}
                    {roomOrArea}
                  </p>
                </div>
              </div>

              <div className="flex justify-between pt-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setStep(2)}
                  disabled={submitting}
                >
                  <ChevronLeft className="h-4 w-4 mr-1" />
                  Back
                </Button>
                <Button type="button" onClick={handleSubmit} disabled={submitting} className="gap-2">
                  {submitting ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Submitting Ticket...
                    </>
                  ) : (
                    'Submit Infrastructure Report'
                  )}
                </Button>
              </div>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
