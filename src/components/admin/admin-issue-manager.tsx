'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Sparkles,
  Loader2,
  CheckCircle2,
  AlertCircle,
  ImagePlus,
  Lock,
  Send,
  RefreshCw,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import {
  ALLOWED_STATUS_TRANSITIONS,
  MAINTENANCE_DEPARTMENTS,
  STATUS_DISPLAY_LABELS,
} from '@/lib/workflow';
import { formatDateTime } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Select } from '@/components/ui/select';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { SignedPhotoGallery } from '@/components/shared/signed-photo-gallery';
import type {
  CategoryRecord,
  IssueAssignment,
  IssueItem,
  IssuePriority,
  IssueStatus,
  IssueUpdate,
} from '@/types/app.types';

interface AdminIssueManagerProps {
  issue: IssueItem;
  categories: CategoryRecord[];
  updates: IssueUpdate[];
  assignments: IssueAssignment[];
  signedPhotos: { path: string; url: string }[];
  signedResolutionPhotos: { path: string; url: string }[];
}

export function AdminIssueManager({
  issue,
  categories,
  updates,
  assignments,
  signedPhotos,
  signedResolutionPhotos,
}: AdminIssueManagerProps) {
  const router = useRouter();
  const currentStatus = issue.status as IssueStatus;
  const nextStatusOptions = Array.from(
    new Set([currentStatus, ...(ALLOWED_STATUS_TRANSITIONS[currentStatus] ?? [])])
  );

  const [status, setStatus] = useState<IssueStatus>(currentStatus);
  const [priority, setPriority] = useState<IssuePriority>(issue.priority as IssuePriority);
  const [category, setCategory] = useState(issue.category);
  const [assignedDepartment, setAssignedDepartment] = useState(
    issue.assigned_department || ''
  );
  const [assignedToName, setAssignedToName] = useState(issue.assigned_to_name || '');
  const [assignedPersonContact, setAssignedPersonContact] = useState('');
  const [resolutionNotes, setResolutionNotes] = useState(issue.resolution_notes || '');
  const [resolutionPaths, setResolutionPaths] = useState<string[]>(
    issue.resolution_photo_urls ?? []
  );

  const [noteComment, setNoteComment] = useState('');
  const [isInternalNote, setIsInternalNote] = useState(true);

  const [saving, setSaving] = useState(false);
  const [uploadingEvidence, setUploadingEvidence] = useState(false);
  const [runningAi, setRunningAi] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  function applyAiSuggestions() {
    if (issue.ai_suggested_category) setCategory(issue.ai_suggested_category);
    if (issue.ai_suggested_priority) setPriority(issue.ai_suggested_priority);
    if (issue.ai_suggested_department) setAssignedDepartment(issue.ai_suggested_department);
    setFeedback({
      type: 'ok',
      text: 'AI suggestions populated into form fields. Review and click Save Changes to apply.',
    });
  }

  async function handleRunAiTriage() {
    setRunningAi(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/ai/triage', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ issueId: issue.id }),
      });
      const json = (await res.json()) as { aiStatus?: string; error?: string };
      if (!res.ok) {
        setFeedback({ type: 'err', text: json.error || 'AI triage failed.' });
      } else {
        setFeedback({
          type: 'ok',
          text:
            json.aiStatus === 'COMPLETED'
              ? 'Gemini advisory triage updated.'
              : 'Gemini API is unavailable or key is unset. Manual triage remains active.',
        });
        router.refresh();
      }
    } catch {
      setFeedback({ type: 'err', text: 'Network error while running AI triage.' });
    } finally {
      setRunningAi(false);
    }
  }

  async function handleEvidenceUpload(files: FileList | null) {
    if (!files || files.length === 0) return;
    const supabase = createClient();
    if (!supabase) {
      setFeedback({ type: 'err', text: 'Supabase storage client unavailable.' });
      return;
    }

    setUploadingEvidence(true);
    setFeedback(null);

    try {
      const nextPaths = [...resolutionPaths];
      for (const file of Array.from(files).slice(0, 3)) {
        if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
          setFeedback({ type: 'err', text: 'Only JPEG, PNG, or WebP images are supported.' });
          continue;
        }
        if (file.size > 5 * 1024 * 1024) {
          setFeedback({ type: 'err', text: `"${file.name}" exceeds 5MB limit.` });
          continue;
        }

        const signRes = await fetch('/api/upload/signed-url', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'upload',
            issueId: issue.id,
            fileName: file.name,
            contentType: file.type,
          }),
        });
        if (!signRes.ok) continue;
        const signData = (await signRes.json()) as { path: string; token: string };

        const { error } = await supabase.storage
          .from('issue-attachments')
          .uploadToSignedUrl(signData.path, signData.token, file);

        if (!error) {
          nextPaths.push(signData.path);
        }
      }
      setResolutionPaths(nextPaths);
      setFeedback({
        type: 'ok',
        text: 'Evidence uploaded to private storage. Click Save Changes to persist on ticket.',
      });
    } catch {
      setFeedback({ type: 'err', text: 'Failed to upload resolution evidence.' });
    } finally {
      setUploadingEvidence(false);
    }
  }

  async function handleSaveTicket(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);

    try {
      const aiOverridden =
        Boolean(issue.ai_suggested_category || issue.ai_suggested_priority) &&
        (category !== issue.ai_suggested_category || priority !== issue.ai_suggested_priority);

      const res = await fetch(`/api/issues/${issue.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          status,
          priority,
          category,
          assigned_department: assignedDepartment.trim() || null,
          assigned_to_name: assignedToName.trim() || null,
          assigned_person_contact: assignedPersonContact.trim() || null,
          resolution_notes: resolutionNotes.trim() || null,
          resolution_photo_urls: resolutionPaths,
          ai_override: aiOverridden,
        }),
      });

      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        setFeedback({ type: 'err', text: json.error || 'Update failed.' });
      } else {
        setFeedback({ type: 'ok', text: 'Ticket updated and audit ledger recorded.' });
        router.refresh();
      }
    } catch {
      setFeedback({ type: 'err', text: 'Network error while saving ticket changes.' });
    } finally {
      setSaving(false);
    }
  }

  async function handleAddNote(e: React.FormEvent) {
    e.preventDefault();
    if (noteComment.trim().length < 2) return;
    setSaving(true);
    setFeedback(null);

    try {
      const res = await fetch(`/api/issues/${issue.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          comment: noteComment.trim(),
          is_internal: isInternalNote,
        }),
      });

      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        setFeedback({ type: 'err', text: json.error || 'Could not post note.' });
      } else {
        setNoteComment('');
        setFeedback({
          type: 'ok',
          text: isInternalNote ? 'Internal admin note recorded.' : 'Public update posted.',
        });
        router.refresh();
      }
    } catch {
      setFeedback({ type: 'err', text: 'Network error while posting note.' });
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      {feedback && (
        <div
          aria-live="polite"
          className={`rounded-xl border p-4 text-xs flex items-center gap-2.5 ${
            feedback.type === 'ok'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
              : 'border-rose-200 bg-rose-50 text-rose-800'
          }`}
        >
          {feedback.type === 'ok' ? (
            <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
          ) : (
            <AlertCircle className="h-4 w-4 text-rose-600 shrink-0" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        {/* Left 2 cols: Description, AI Advisory, Photos, Audit Timeline */}
        <div className="xl:col-span-2 space-y-6">
          <Card>
            <CardHeader className="border-b border-civic-border">
              <CardTitle className="text-base">Complaint Details &amp; Evidence</CardTitle>
              <CardDescription>
                Reported by {issue.reporter?.full_name || 'Student'} ({issue.reporter?.email})
                {issue.reporter?.student_id_number
                  ? ` • ID: ${issue.reporter.student_id_number}`
                  : ''}
              </CardDescription>
            </CardHeader>
            <CardContent className="p-6 space-y-5">
              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-civic-subtle mb-1.5">
                  Student Description
                </h4>
                <p className="rounded-xl border border-civic-border bg-slate-50 p-4 text-sm text-civic-heavy whitespace-pre-line">
                  {issue.description}
                </p>
              </div>

              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-civic-subtle mb-2">
                  Submitted Defect Photos ({signedPhotos.length})
                </h4>
                <SignedPhotoGallery photos={signedPhotos} />
              </div>

              {signedResolutionPhotos.length > 0 && (
                <div>
                  <h4 className="text-xs font-bold uppercase tracking-wider text-emerald-700 mb-2">
                    Resolution Completion Evidence ({signedResolutionPhotos.length})
                  </h4>
                  <SignedPhotoGallery photos={signedResolutionPhotos} />
                </div>
              )}
            </CardContent>
          </Card>

          {/* Advisory Gemini AI Card */}
          <Card className="border-blue-100 bg-[#f7f9fd]">
            <CardHeader className="flex flex-col gap-4 pb-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <CardTitle className="flex items-center gap-2 text-base text-[#0f2f63]">
                  <Sparkles className="h-4 w-4 text-civic-cyan" />
                  Gemini Advisory Triage ({issue.ai_status})
                </CardTitle>
                <CardDescription>
                  Strictly advisory suggestions. Administrator confirmation is required before modifying ticket fields.
                </CardDescription>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={handleRunAiTriage}
                  disabled={runningAi}
                  className="gap-1.5"
                >
                  {runningAi ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <RefreshCw className="h-3.5 w-3.5" />
                  )}
                  Run AI Triage
                </Button>
                {issue.ai_status === 'COMPLETED' && (
                  <Button type="button" size="sm" onClick={applyAiSuggestions}>
                    Apply Suggestions
                  </Button>
                )}
              </div>
            </CardHeader>
            <CardContent className="space-y-2 text-xs">
              {issue.ai_summary ? (
                <>
                  <p className="font-medium text-[#0f2f63]">{issue.ai_summary}</p>
                  <div className="flex flex-wrap gap-4 text-[#315d90]">
                    <span>
                      Suggested Category: <strong>{issue.ai_suggested_category}</strong>
                    </span>
                    <span>
                      Suggested Priority: <strong>{issue.ai_suggested_priority}</strong>
                    </span>
                    <span>
                      Suggested Dept: <strong>{issue.ai_suggested_department}</strong>
                    </span>
                  </div>
                </>
              ) : (
                <p className="text-civic-subtle">
                  No AI triage output recorded yet ({issue.ai_status}). You may triage manually or click Run AI Triage when GEMINI_API_KEY is configured.
                </p>
              )}
            </CardContent>
          </Card>

          {/* Notes & Audit History */}
          <Card>
            <CardHeader className="border-b border-civic-border">
              <CardTitle className="text-base">Notes &amp; Immutable Audit Trail</CardTitle>
              <CardDescription>
                Post public progress remarks or admin-only internal notes
              </CardDescription>
            </CardHeader>
            <CardContent className="p-6 space-y-6">
              <form onSubmit={handleAddNote} className="space-y-3">
                <Textarea
                  value={noteComment}
                  onChange={(e) => setNoteComment(e.target.value)}
                  placeholder="Write an administrative inspection note or update..."
                  rows={2}
                />
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <label className="inline-flex items-center gap-2 text-xs font-medium text-civic-heavy cursor-pointer">
                    <input
                      type="checkbox"
                      checked={isInternalNote}
                      onChange={(e) => setIsInternalNote(e.target.checked)}
                      className="rounded border-civic-border-strong"
                    />
                    <Lock className="h-3.5 w-3.5 text-amber-600" />
                    Internal Note (visible only to Administrators)
                  </label>
                  <Button type="submit" size="sm" disabled={saving} className="gap-1.5">
                    <Send className="h-3.5 w-3.5" />
                    Post {isInternalNote ? 'Internal Note' : 'Public Update'}
                  </Button>
                </div>
              </form>

              <div className="space-y-3 border-t border-civic-border pt-4">
                {updates.map((u) => (
                  <div
                    key={u.id}
                    className={`rounded-lg border p-3 text-xs space-y-1 ${
                      u.is_internal
                        ? 'border-amber-200 bg-amber-50/60'
                        : 'border-civic-border bg-white'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-civic-heavy">
                          {u.author?.full_name || 'System'}
                        </span>
                        <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-civic-subtle">
                          {u.update_type}
                        </span>
                        {u.is_internal && (
                          <span className="inline-flex items-center gap-1 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800">
                            <Lock className="h-2.5 w-2.5" />
                            INTERNAL
                          </span>
                        )}
                      </div>
                      <span className="text-[11px] text-civic-subtle tabular-nums">
                        {formatDateTime(u.created_at)}
                      </span>
                    </div>
                    {u.comment && <p className="text-civic-heavy leading-relaxed">{u.comment}</p>}
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Right Column: Workflow, Dispatch & Resolution Controls */}
        <div className="space-y-6">
          <Card>
            <CardHeader className="border-b border-civic-border">
              <CardTitle className="text-base">Manage Status &amp; Dispatch</CardTitle>
              <CardDescription>
                Validated lifecycle &amp; maintenance department assignment
              </CardDescription>
            </CardHeader>
            <CardContent className="p-5">
              <form onSubmit={handleSaveTicket} className="space-y-4">
                <div className="space-y-1.5">
                  <label htmlFor="admin-status" className="block text-xs font-semibold uppercase tracking-wider text-civic-subtle">
                    Lifecycle Status
                  </label>
                  <Select
                    id="admin-status"
                    value={status}
                    onChange={(e) => setStatus(e.target.value as IssueStatus)}
                  >
                    {nextStatusOptions.map((st) => (
                      <option key={st} value={st}>
                        {STATUS_DISPLAY_LABELS[st] || st} ({st})
                      </option>
                    ))}
                  </Select>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <label htmlFor="admin-priority" className="block text-xs font-semibold uppercase tracking-wider text-civic-subtle">
                      Priority
                    </label>
                    <Select
                      id="admin-priority"
                      value={priority}
                      onChange={(e) => setPriority(e.target.value as IssuePriority)}
                    >
                      <option value="LOW">Low</option>
                      <option value="MEDIUM">Medium</option>
                      <option value="HIGH">High</option>
                      <option value="URGENT">Urgent</option>
                    </Select>
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor="admin-category" className="block text-xs font-semibold uppercase tracking-wider text-civic-subtle">
                      Category
                    </label>
                    <Select
                      id="admin-category"
                      value={category}
                      onChange={(e) => setCategory(e.target.value)}
                    >
                      {categories.map((c) => (
                        <option key={c.code} value={c.code}>
                          {c.name}
                        </option>
                      ))}
                    </Select>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="admin-dept" className="block text-xs font-semibold uppercase tracking-wider text-civic-subtle">
                    Assigned Department
                  </label>
                  <Select
                    id="admin-dept"
                    value={assignedDepartment}
                    onChange={(e) => setAssignedDepartment(e.target.value)}
                  >
                    <option value="">-- Select Department --</option>
                    {MAINTENANCE_DEPARTMENTS.map((dept) => (
                      <option key={dept} value={dept}>
                        {dept}
                      </option>
                    ))}
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="admin-person" className="block text-xs font-semibold uppercase tracking-wider text-civic-subtle">
                    Responsible Contact (Name)
                  </label>
                  <Input
                    id="admin-person"
                    value={assignedToName}
                    onChange={(e) => setAssignedToName(e.target.value)}
                    placeholder="e.g., Rajesh Kumar"
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="admin-contact" className="block text-xs font-semibold uppercase tracking-wider text-civic-subtle">
                    Dispatch Contact Phone/Ext
                  </label>
                  <Input
                    id="admin-contact"
                    value={assignedPersonContact}
                    onChange={(e) => setAssignedPersonContact(e.target.value)}
                    placeholder="Optional dispatch contact"
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="admin-resolution" className="block text-xs font-semibold uppercase tracking-wider text-civic-subtle">
                    Resolution / Rejection Notes
                  </label>
                  <Textarea
                    id="admin-resolution"
                    value={resolutionNotes}
                    onChange={(e) => setResolutionNotes(e.target.value)}
                    placeholder="Required when marking issue RESOLVED or REJECTED..."
                    rows={3}
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold uppercase tracking-wider text-civic-subtle">
                    Upload Resolution Evidence ({resolutionPaths.length})
                  </label>
                  <label className="flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed border-civic-border-strong bg-slate-50 px-3 py-2.5 text-xs font-medium text-civic-heavy hover:border-civic-cyan">
                    {uploadingEvidence ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <ImagePlus className="h-4 w-4 text-civic-blue" />
                    )}
                    <span>{uploadingEvidence ? 'Uploading...' : 'Attach Completion Photo'}</span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      multiple
                      className="hidden"
                      onChange={(e) => void handleEvidenceUpload(e.target.files)}
                    />
                  </label>
                </div>

                <Button type="submit" className="w-full" disabled={saving || uploadingEvidence}>
                  {saving ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin mr-2" />
                      Saving Changes...
                    </>
                  ) : (
                    'Save Ticket Changes'
                  )}
                </Button>
              </form>
            </CardContent>
          </Card>

          {assignments.length > 0 && (
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-sm">Dispatch History</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2.5 text-xs">
                {assignments.map((a) => (
                  <div key={a.id} className="rounded-lg border border-civic-border p-2.5 space-y-0.5">
                    <p className="font-semibold text-civic-heavy">{a.department}</p>
                    {a.assigned_person_name && (
                      <p className="text-civic-subtle">Lead: {a.assigned_person_name}</p>
                    )}
                    <p className="text-[11px] text-slate-400 tabular-nums">
                      {formatDateTime(a.assigned_at)}
                    </p>
                  </div>
                ))}
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
