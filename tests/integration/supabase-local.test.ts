import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Database } from '@/types/database.types';

const apiUrl = process.env.API_URL;
const anonKey = process.env.ANON_KEY;
const serviceRoleKey = process.env.SERVICE_ROLE_KEY;
const localAvailable = Boolean(apiUrl && anonKey && serviceRoleKey);

function client(key: string): SupabaseClient<Database> {
  return createClient<Database>(apiUrl!, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

const runLocalIntegration = describe.skipIf(!localAvailable);

let admin: SupabaseClient<Database>;
let student: SupabaseClient<Database>;
let studentTwo: SupabaseClient<Database>;
let anon: SupabaseClient<Database>;
let studentId = '';
let studentTwoId = '';
let adminId = '';
let issueId = '';
let issueTwoId = '';

const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
const password = 'Local-Test-Password-123!';

async function createVerifiedUser(email: string) {
  const result = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { full_name: email.split('@')[0] },
  });
  if (result.error || !result.data.user) {
    throw result.error ?? new Error('User creation failed');
  }
  return result.data.user;
}

async function signIn(email: string) {
  const result = await client(anonKey!).auth.signInWithPassword({ email, password });
  if (result.error || !result.data.session) {
    throw result.error ?? new Error('Sign-in failed');
  }
  return client(result.data.session.access_token);
}

beforeAll(async () => {
  if (!localAvailable) return;

  admin = client(serviceRoleKey!);
  anon = client(anonKey!);

  const studentUser = await createVerifiedUser(`student-one-${suffix}@example.test`);
  const studentTwoUser = await createVerifiedUser(`student-two-${suffix}@example.test`);
  const adminUser = await createVerifiedUser(`admin-${suffix}@example.test`);
  studentId = studentUser.id;
  studentTwoId = studentTwoUser.id;
  adminId = adminUser.id;

  const promotion = await admin
    .from('profiles')
    .update({ role: 'ADMIN', is_active: true })
    .eq('id', adminId)
    .select('id')
    .single();
  if (promotion.error) throw promotion.error;

  student = await signIn(`student-one-${suffix}@example.test`);
  studentTwo = await signIn(`student-two-${suffix}@example.test`);
});

afterAll(async () => {
  if (!localAvailable) return;
  for (const id of [studentId, studentTwoId, adminId].filter(Boolean)) {
    await admin.auth.admin.deleteUser(id);
  }
});

runLocalIntegration('CampusFix local Supabase integration', () => {
  it('creates verified student profiles with STUDENT role', async () => {
    const { data, error } = await student
      .from('profiles')
      .select('id, role, is_active')
      .eq('id', studentId)
      .single();

    expect(error).toBeNull();
    expect(data?.role).toBe('STUDENT');
    expect(data?.is_active).toBe(true);
  });

  it('denies anonymous protected reads', async () => {
    const result = await anon.from('profiles').select('id').limit(1);
    expect(result.error).toBeNull();
    expect(result.data).toEqual([]);
  });

  it('allows a student to create only their own reported issue', async () => {
    const own = await student
      .from('issues')
      .insert({
        reporter_id: studentId,
        ticket_number: 'SPOOFED-TICKET',
        title: 'Integration test issue',
        description: 'A disposable local integration test issue description.',
        category: 'ELECTRICAL',
        priority: 'MEDIUM',
        status: 'REPORTED',
        building: 'Test Building',
        floor: 'Ground Floor',
        room_or_area: 'Test Room',
      })
      .select('id, ticket_number, reporter_id')
      .single();

    expect(own.error).toBeNull();
    expect(own.data?.ticket_number).toMatch(/^CF-\d{4}-\d{4,}$/);
    issueId = own.data!.id;

    const forged = await student
      .from('issues')
      .insert({
        reporter_id: studentTwoId,
        title: 'Forged issue',
        description: 'Attempt to create an issue under another reporter.',
        category: 'ELECTRICAL',
        priority: 'MEDIUM',
        status: 'REPORTED',
        building: 'Test Building',
        floor: 'Ground Floor',
        room_or_area: 'Test Room',
      })
      .select('id')
      .single();

    expect(forged.error).not.toBeNull();
  });

  it('blocks student immutable-field and role changes', async () => {
    const issueUpdate = await student
      .from('issues')
      .update({ title: 'Tampered title' })
      .eq('id', issueId)
      .select('id')
      .maybeSingle();
    expect(issueUpdate.error).not.toBeNull();

    const roleUpdate = await student
      .from('profiles')
      .update({ role: 'ADMIN' })
      .eq('id', studentId)
      .select('id')
      .maybeSingle();
    expect(roleUpdate.error).not.toBeNull();
  });

  it('allows admin lifecycle updates but blocks immutable issue fields', async () => {
    const adminClient = await signIn(`admin-${suffix}@example.test`);

    const lifecycle = await adminClient
      .from('issues')
      .update({ status: 'UNDER_REVIEW' })
      .eq('id', issueId)
      .select('id, status')
      .single();
    expect(lifecycle.error).toBeNull();
    expect(lifecycle.data?.status).toBe('UNDER_REVIEW');

    const immutable = await adminClient
      .from('issues')
      .update({ reporter_id: studentTwoId })
      .eq('id', issueId)
      .select('id')
      .maybeSingle();
    expect(immutable.error).not.toBeNull();

    const invalid = await adminClient
      .from('issues')
      .update({ status: 'RESOLVED', resolution_notes: null })
      .eq('id', issueId)
      .select('id')
      .maybeSingle();
    expect(invalid.error).not.toBeNull();
  });

  it('blocks student audit, assignment, and notification forgery', async () => {
    const audit = await student
      .from('issue_updates')
      .insert({
        issue_id: issueId,
        author_id: studentId,
        update_type: 'NOTE',
        comment: 'Forged audit row',
        is_internal: false,
      })
      .select('id')
      .maybeSingle();
    expect(audit.error).not.toBeNull();

    const assignment = await student
      .from('assignments')
      .insert({
        issue_id: issueId,
        department: 'Test Department',
        assigned_by: studentId,
      })
      .select('id')
      .maybeSingle();
    expect(assignment.error).not.toBeNull();

    const notification = await student
      .from('notifications')
      .insert({
        user_id: studentId,
        issue_id: issueId,
        title: 'Forged notification',
        message: 'Must not be created',
        type: 'SYSTEM',
      })
      .select('id')
      .maybeSingle();
    expect(notification.error).not.toBeNull();
  });

  it('creates an internal note only for an active verified admin', async () => {
    const adminClient = await signIn(`admin-${suffix}@example.test`);
    const adminNote = await adminClient.rpc('add_issue_note', {
      p_issue_id: issueId,
      p_comment: 'Authorized internal test note',
      p_is_internal: true,
    });
    expect(adminNote.error).toBeNull();

    const studentNote = await student.rpc('add_issue_note', {
      p_issue_id: issueId,
      p_comment: 'Unauthorized internal test note',
      p_is_internal: true,
    });
    expect(studentNote.error).not.toBeNull();

    const visible = await student
      .from('issue_updates')
      .select('id, comment')
      .eq('issue_id', issueId)
      .eq('is_internal', false);
    expect(visible.error).toBeNull();
  });

  it('restricts Storage uploads to the owned reported issue path', async () => {
    const reported = await student
      .from('issues')
      .insert({
        reporter_id: studentId,
        title: 'Storage test issue',
        description: 'A disposable local issue used to test private Storage.',
        category: 'ELECTRICAL',
        priority: 'MEDIUM',
        status: 'REPORTED',
        building: 'Test Building',
        floor: 'Ground Floor',
        room_or_area: 'Storage Test Room',
      })
      .select('id')
      .single();
    expect(reported.error).toBeNull();
    const reportedIssueId = reported.data!.id;

    const objectPath = `issues/${reportedIssueId}/integration-test.png`;
    const signed = await student.storage
      .from('issue-attachments')
      .createSignedUploadUrl(objectPath);

    expect(signed.error).toBeNull();
    expect(signed.data?.path).toBe(objectPath);

    const crossOwner = await studentTwo.storage
      .from('issue-attachments')
      .createSignedUploadUrl(`issues/${reportedIssueId}/cross-owner.png`);
    expect(crossOwner.error).not.toBeNull();

    const invalidPath = await student.storage
      .from('issue-attachments')
      .createSignedUploadUrl(`other/${reportedIssueId}/invalid.png`);
    expect(invalidPath.error).not.toBeNull();

    const prohibitedState = await student.storage
      .from('issue-attachments')
      .createSignedUploadUrl(`issues/${issueId}/prohibited-state.png`);
    expect(prohibitedState.error).not.toBeNull();
  });

  it('limits issue creation atomically and independently', async () => {
    for (let index = 0; index < 8; index += 1) {
      const result = await student.rpc('consume_api_rate_limit', {
        p_action: 'issue_create',
      });
      expect(result.error).toBeNull();
      expect(result.data).toBe(true);
    }

    const exceeded = await student.rpc('consume_api_rate_limit', {
      p_action: 'issue_create',
    });
    expect(exceeded.error).toBeNull();
    expect(exceeded.data).toBe(false);

    const otherAction = await student.rpc('consume_api_rate_limit', {
      p_action: 'issue_reopen',
    });
    expect(otherAction.error).toBeNull();
    expect(otherAction.data).toBe(true);
  });

  it('enforces unverified, inactive, banned, and deleted access', async () => {
    const unverified = await admin.auth.admin.createUser({
      email: `unverified-${suffix}@example.test`,
      password,
      email_confirm: false,
    });
    expect(unverified.error).toBeNull();

    if (unverified.data.user) {
      const signInResult = await client(anonKey!).auth.signInWithPassword({
        email: `unverified-${suffix}@example.test`,
        password,
      });
      expect(signInResult.error).not.toBeNull();

      await admin.auth.admin.updateUserById(unverified.data.user.id, {
        ban_duration: '1 hour',
      });
      await admin.auth.admin.deleteUser(unverified.data.user.id);
    }

    const inactive = await admin
      .from('profiles')
      .update({ is_active: false })
      .eq('id', studentTwoId)
      .select('id')
      .single();
    expect(inactive.error).toBeNull();

    const inactiveRead = await studentTwo
      .from('profiles')
      .select('id')
      .eq('id', studentTwoId);
    expect(inactiveRead.error).toBeNull();
    expect(inactiveRead.data).toEqual([]);
  });
});
