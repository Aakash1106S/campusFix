import { randomBytes } from 'node:crypto';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Database } from '@/types/database.types';

const apiUrl = process.env.API_URL;
const anonKey = process.env.ANON_KEY;
const serviceRoleKey = process.env.SERVICE_ROLE_KEY;
const localAvailable = Boolean(apiUrl && anonKey && serviceRoleKey);

function client(key: string): SupabaseClient<Database> {
  if (!apiUrl) throw new Error('API_URL is required');
  return createClient<Database>(apiUrl, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

let admin: SupabaseClient<Database>;
let anon: SupabaseClient<Database>;
let studentOne: SupabaseClient<Database>;
let studentTwo: SupabaseClient<Database>;
let adminSession: SupabaseClient<Database>;

let studentOneId = '';
let studentTwoId = '';
let adminId = '';

const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
const password = 'Local-Test-Password-123!';
const createdUserIds: string[] = [];
const createdIssueIds: string[] = [];
const createdStoragePaths: string[] = [];
const createdInvitationIds: string[] = [];
let invitationSchemaAvailable = false;

async function createVerifiedUser(email: string) {
  if (!admin) throw new Error('Service-role client not initialized');
  const result = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { full_name: email.split('@')[0] },
  });
  if (result.error || !result.data.user) {
    throw result.error ?? new Error(`Could not create ${email}`);
  }
  createdUserIds.push(result.data.user.id);
  return result.data.user;
}

async function signIn(email: string) {
  if (!anonKey) throw new Error('ANON_KEY is required');
  const result = await client(anonKey).auth.signInWithPassword({ email, password });
  if (result.error || !result.data.session) {
    throw result.error ?? new Error(`Could not sign in ${email}`);
  }
  return client(result.data.session.access_token);
}

async function createIssue(
  session: SupabaseClient<Database>,
  reporterId: string,
  title: string,
  roomOrArea: string
) {
  const result = await session
    .from('issues')
    // This suite targets the legacy schema before tenant ownership exists.
    // @ts-expect-error Legacy-schema fixture intentionally has no organisation_id.
    .insert({
      reporter_id: reporterId,
      ticket_number: 'SPOOFED-TICKET',
      title,
      description: `Disposable integration issue description for ${title}.`,
      category: 'ELECTRICAL',
      priority: 'MEDIUM',
      status: 'REPORTED',
      building: 'Test Building',
      floor: 'Ground Floor',
      room_or_area: roomOrArea,
    })
    .select('id, ticket_number, reporter_id, status')
    .single();

  if (result.error || !result.data) {
    throw result.error ?? new Error(`Could not create issue ${title}`);
  }
  createdIssueIds.push(result.data.id);
  return result.data;
}

async function createAdminInvitation(email: string) {
  if (!admin) throw new Error('Service-role client is required');

  const tokenHash = randomBytes(32).toString('hex');
  const created = await admin.rpc('create_admin_invitation', {
    p_email: email.toLowerCase(),
    p_full_name: email.split('@')[0],
    p_invited_by: adminId,
    p_token_hash: tokenHash,
  });
  if (created.error || !created.data) {
    throw created.error ?? new Error('Could not create the disposable administrator invitation');
  }
  createdInvitationIds.push(created.data);

  // Production creates the invitation before provisioning the Auth account.
  const invitee = await createVerifiedUser(email);

  const attached = await admin.rpc('attach_admin_invitation_user', {
    p_invitation_id: created.data,
    p_invited_by: adminId,
    p_auth_user_id: invitee.id,
  });
  if (attached.error || !attached.data) {
    throw attached.error ?? new Error('Could not attach the disposable invitee');
  }
  return { id: created.data, tokenHash, invitee };
}

beforeAll(async () => {
  if (!localAvailable) return;
  if (!serviceRoleKey || !anonKey) throw new Error('Local Supabase keys are missing');

  admin = client(serviceRoleKey);
  anon = client(anonKey);
  const invitationSchema = await admin.from('admin_invitations').select('id').limit(0);
  invitationSchemaAvailable = invitationSchema.error === null;

  const studentOneUser = await createVerifiedUser(`student-one-${suffix}@example.test`);
  const studentTwoUser = await createVerifiedUser(`student-two-${suffix}@example.test`);
  const adminUser = await createVerifiedUser(`admin-${suffix}@example.test`);
  studentOneId = studentOneUser.id;
  studentTwoId = studentTwoUser.id;
  adminId = adminUser.id;

  const promotion = await admin
    .from('profiles')
    .update({ role: 'ADMIN', is_active: true })
    .eq('id', adminId)
    .select('id')
    .single();
  if (promotion.error) throw promotion.error;

  studentOne = await signIn(`student-one-${suffix}@example.test`);
  studentTwo = await signIn(`student-two-${suffix}@example.test`);
  adminSession = await signIn(`admin-${suffix}@example.test`);
});

afterAll(async () => {
  if (!localAvailable || !admin) return;
  const cleanupFailures: string[] = [];

  if (createdInvitationIds.length > 0 && invitationSchemaAvailable) {
    const invitationCleanup = await admin
      .from('admin_invitations')
      .delete()
      .in('id', [...new Set(createdInvitationIds)]);
    if (invitationCleanup.error) {
      cleanupFailures.push(`Invitation cleanup failed: ${invitationCleanup.error.message}`);
    }
  }

  if (createdStoragePaths.length > 0) {
    const storagePaths = [...new Set(createdStoragePaths)];
    const storageCleanup = await admin.storage
      .from('issue-attachments')
      .remove(storagePaths);
    if (storageCleanup.error) {
      cleanupFailures.push(`Storage cleanup failed: ${storageCleanup.error.message}`);
    }
    for (const path of storagePaths) {
      const separator = path.lastIndexOf('/');
      const folder = path.slice(0, separator);
      const filename = path.slice(separator + 1);
      const storageCheck = await admin.storage
        .from('issue-attachments')
        .list(folder);
      if (storageCheck.error) {
        cleanupFailures.push(
          `Storage cleanup verification failed for ${path}: ${storageCheck.error.message}`
        );
      } else if (storageCheck.data.some((object) => object.name === filename)) {
        cleanupFailures.push(`Storage cleanup left object ${path} in place`);
      }
    }
  }

  for (const issueId of [...new Set(createdIssueIds)]) {
    const issueCleanup = await admin.from('issues').delete().eq('id', issueId);
    if (issueCleanup.error) {
      cleanupFailures.push(`Issue cleanup failed for ${issueId}: ${issueCleanup.error.message}`);
      continue;
    }
    const remaining = await admin
      .from('issues')
      .select('id')
      .eq('id', issueId)
      .maybeSingle();
    if (remaining.error) {
      cleanupFailures.push(`Issue cleanup verification failed for ${issueId}: ${remaining.error.message}`);
    } else if (remaining.data) {
      cleanupFailures.push(`Issue cleanup left record ${issueId} in place`);
    }
  }

  for (const userId of [...new Set(createdUserIds)]) {
    const userCleanup = await admin.auth.admin.deleteUser(userId);
    if (userCleanup.error) {
      cleanupFailures.push(`Auth user cleanup failed for ${userId}: ${userCleanup.error.message}`);
      continue;
    }
    const lookup = await admin.auth.admin.getUserById(userId);
    if (lookup.data.user) {
      cleanupFailures.push(`Auth user cleanup left user ${userId} in place`);
    } else if (
      lookup.error &&
      lookup.error.code !== 'user_not_found' &&
      lookup.error.status !== 404
    ) {
      cleanupFailures.push(
        `Auth user cleanup verification failed for ${userId}: ${lookup.error.message}`
      );
    }
  }

  if (cleanupFailures.length > 0) {
    throw new Error(`Cleanup verification failed:\n${cleanupFailures.join('\n')}`);
  }
});

describe.skipIf(!localAvailable)('CampusFix local Supabase integration', () => {
  it('creates verified student profiles with STUDENT role', async () => {
    const { data, error } = await studentOne
      .from('profiles')
      .select('id, role, is_active')
      .eq('id', studentOneId)
      .single();

    expect(error, 'student profile lookup').toBeNull();
    expect(data?.role).toBe('STUDENT');
    expect(data?.is_active).toBe(true);
  });

  it('denies anonymous protected reads', async () => {
    const result = await anon.from('profiles').select('id').limit(1);
    if (result.error) {
      expect(result.error.code).toBe('42501');
      expect(result.data).toBeNull();
      return;
    }

    expect(result.data).toEqual([]);
  });

  it('creates only own reported issues and overwrites spoofed ticket numbers', async () => {
    const own = await createIssue(studentOne, studentOneId, 'Owner issue', 'Owner Room');
    expect(own.ticket_number).toMatch(/^CF-\d{4}-\d{4,}$/);
    expect(own.ticket_number).not.toBe('SPOOFED-TICKET');

    const forged = await studentOne
      .from('issues')
      // @ts-expect-error Legacy-schema fixture intentionally has no organisation_id.
      .insert({
        reporter_id: studentTwoId,
        title: 'Forged reporter issue',
        description: 'Attempt to create an issue under another reporter.',
        category: 'ELECTRICAL',
        priority: 'MEDIUM',
        status: 'REPORTED',
        building: 'Test Building',
        floor: 'Ground Floor',
        room_or_area: 'Forged Room',
      })
      .select('id')
      .maybeSingle();

    expect(forged.error, 'forged reporter insert').not.toBeNull();
  });

  it('blocks role escalation and verifies the persisted role remains STUDENT', async () => {
    const update = await studentOne
      .from('profiles')
      .update({ role: 'ADMIN' })
      .eq('id', studentOneId)
      .select('id, role')
      .maybeSingle();

    expect(update.error === null || update.data === null).toBe(true);

    const persisted = await studentOne
      .from('profiles')
      .select('id, role')
      .eq('id', studentOneId)
      .single();

    expect(persisted.error, 'role verification lookup').toBeNull();
    expect(persisted.data?.role).toBe('STUDENT');
  });

  it('blocks an authenticated administrator from bypassing the invitation role guard', async ({ skip }) => {
    if (!invitationSchemaAvailable) {
      skip();
      return;
    }

    const update = await adminSession
      .from('profiles')
      .update({ role: 'ADMIN' })
      .eq('id', studentOneId)
      .select('id, role')
      .maybeSingle();

    expect(update.error === null || update.data === null).toBe(true);

    const persisted = await admin
      .from('profiles')
      .select('role')
      .eq('id', studentOneId)
      .single();
    expect(persisted.data?.role).toBe('STUDENT');
  });

  it('serializes concurrent invitation acceptance so only the attached account becomes ADMIN', async ({ skip }) => {
    if (!invitationSchemaAvailable) {
      skip();
      return;
    }

    const { id, tokenHash, invitee } = await createAdminInvitation(`invitee-${suffix}@example.test`);

    const results = await Promise.all([
      admin.rpc('accept_admin_invitation', {
        p_token_hash: tokenHash,
        p_auth_user_id: invitee.id,
      }),
      admin.rpc('accept_admin_invitation', {
        p_token_hash: tokenHash,
        p_auth_user_id: studentOneId,
      }),
    ]);

    expect(results.every((result) => result.error === null)).toBe(true);
    expect(results.filter((result) => result.data === 'ACCEPTED')).toHaveLength(1);
    expect(results.some((result) => result.data === 'USER_MISMATCH' || result.data === 'ALREADY_ACCEPTED')).toBe(true);

    const inviteeProfile = await admin
      .from('profiles')
      .select('role, is_active')
      .eq('id', invitee.id)
      .single();
    const otherProfile = await admin
      .from('profiles')
      .select('role, is_active')
      .eq('id', studentOneId)
      .single();
    const invitation = await admin
      .from('admin_invitations')
      .select('status, auth_user_id')
      .eq('id', id)
      .single();

    expect(inviteeProfile.data).toMatchObject({ role: 'ADMIN', is_active: true });
    expect(otherProfile.data?.role).toBe('STUDENT');
    expect(invitation.data).toMatchObject({ status: 'ACCEPTED', auth_user_id: invitee.id });
  });

  it('linearizes revocation against acceptance without activating a revoked invitee', async ({ skip }) => {
    if (!invitationSchemaAvailable) {
      skip();
      return;
    }

    const { id, tokenHash, invitee } = await createAdminInvitation(`revoked-invitee-${suffix}@example.test`);

    const [revocation, acceptance] = await Promise.all([
      admin.rpc('revoke_admin_invitation', {
        p_invitation_id: id,
        p_actor_id: adminId,
      }),
      admin.rpc('accept_admin_invitation', {
        p_token_hash: tokenHash,
        p_auth_user_id: invitee.id,
      }),
    ]);

    expect(revocation.error).toBeNull();
    expect(acceptance.error).toBeNull();
    const invitation = await admin
      .from('admin_invitations')
      .select('status, auth_user_id')
      .eq('id', id)
      .single();
    const inviteeProfile = await admin
      .from('profiles')
      .select('role, is_active')
      .eq('id', invitee.id)
      .single();

    if (invitation.data?.status === 'REVOKED') {
      expect(revocation.data).toBe('REVOKED');
      expect(acceptance.data).toBe('REVOKED');
      expect(inviteeProfile.data).toMatchObject({ role: 'STUDENT', is_active: false });
    } else {
      expect(invitation.data?.status).toBe('ACCEPTED');
      expect(revocation.data).toBe('ACCEPTED');
      expect(acceptance.data).toBe('ACCEPTED');
      expect(inviteeProfile.data).toMatchObject({ role: 'ADMIN', is_active: true });
    }
  });

  it('enforces cross-user issue reads, updates, and deletes', async () => {
    const issueOne = await createIssue(studentOne, studentOneId, 'Student one private issue', 'Room 1');
    const issueTwo = await createIssue(studentTwo, studentTwoId, 'Student two private issue', 'Room 2');

    const ownRead = await studentOne
      .from('issues')
      .select('id')
      .eq('id', issueOne.id)
      .maybeSingle();
    expect(ownRead.error).toBeNull();
    expect(ownRead.data?.id).toBe(issueOne.id);

    const crossRead = await studentTwo
      .from('issues')
      .select('id')
      .eq('id', issueOne.id)
      .maybeSingle();
    expect(crossRead.error).toBeNull();
    expect(crossRead.data).toBeNull();

    const reverseRead = await studentOne
      .from('issues')
      .select('id')
      .eq('id', issueTwo.id)
      .maybeSingle();
    expect(reverseRead.error).toBeNull();
    expect(reverseRead.data).toBeNull();

    const crossUpdate = await studentTwo
      .from('issues')
      .update({ title: 'Cross-user tampering' })
      .eq('id', issueOne.id)
      .select('id')
      .maybeSingle();
    expect(crossUpdate.error === null || crossUpdate.data === null).toBe(true);

    const afterCrossUpdate = await adminSession
      .from('issues')
      .select('id, title')
      .eq('id', issueOne.id)
      .maybeSingle();
    expect(afterCrossUpdate.error).toBeNull();
    expect(afterCrossUpdate.data?.id).toBe(issueOne.id);
    expect(afterCrossUpdate.data?.title).toBe('Student one private issue');

    const crossDelete = await studentTwo
      .from('issues')
      .delete()
      .eq('id', issueOne.id)
      .select('id')
      .maybeSingle();
    expect(crossDelete.error === null || crossDelete.data === null).toBe(true);

    const afterCrossDelete = await adminSession
      .from('issues')
      .select('id, title')
      .eq('id', issueOne.id)
      .maybeSingle();
    expect(afterCrossDelete.error).toBeNull();
    expect(afterCrossDelete.data?.id).toBe(issueOne.id);
    expect(afterCrossDelete.data?.title).toBe('Student one private issue');
  });

  it('allows admin lifecycle updates and blocks immutable issue fields', async () => {
    const issue = await createIssue(studentOne, studentOneId, 'Lifecycle issue', 'Lifecycle Room');

    const studentAttempt = await studentOne.from('issues')
      .update({ title: 'Unauthorized replacement' }).eq('id', issue.id).select('id').maybeSingle();
    expect(studentAttempt.error).not.toBeNull();

    const lifecycle = await adminSession
      .from('issues')
      .update({ status: 'UNDER_REVIEW' })
      .eq('id', issue.id)
      .select('id, status')
      .single();
    expect(lifecycle.error).toBeNull();
    expect(lifecycle.data?.status).toBe('UNDER_REVIEW');

    const immutable = await adminSession
      .from('issues')
      .update({ reporter_id: studentTwoId })
      .eq('id', issue.id)
      .select('id')
      .maybeSingle();
    expect(immutable.error).not.toBeNull();

    const studentImmutable = await studentOne
      .from('issues')
      .update({ title: 'Unauthorized replacement' })
      .eq('id', issue.id)
      .select('id, title')
      .maybeSingle();
    expect(studentImmutable.error !== null || studentImmutable.data === null).toBe(true);
    const unchanged = await adminSession.from('issues').select('title, reporter_id').eq('id', issue.id).single();
    expect(unchanged.data).toMatchObject({ title: 'Lifecycle issue', reporter_id: studentOneId });

    const invalid = await adminSession
      .from('issues')
      .update({ status: 'RESOLVED', resolution_notes: null })
      .eq('id', issue.id)
      .select('id')
      .maybeSingle();
    expect(invalid.error).not.toBeNull();
  });

  it('blocks student audit, assignment, notification, and delete forgery', async () => {
    const issue = await createIssue(studentOne, studentOneId, 'Forgery issue', 'Forgery Room');
    const beforeAdminRead = await adminSession
      .from('issue_updates')
      .select('id')
      .eq('issue_id', issue.id);
    expect(beforeAdminRead.error).toBeNull();
    expect((beforeAdminRead.data?.length ?? 0)).toBeGreaterThanOrEqual(1);

    const audit = await studentOne
      .from('issue_updates')
      // @ts-expect-error This forgery test targets the pre-tenant legacy schema.
      .insert({
        issue_id: issue.id,
        author_id: studentOneId,
        update_type: 'NOTE',
        comment: 'Forged audit row',
        is_internal: false,
      })
      .select('id')
      .maybeSingle();
    expect(audit.error).not.toBeNull();

    const assignment = await studentOne
      .from('assignments')
      // @ts-expect-error This forgery test targets the pre-tenant legacy schema.
      .insert({
        issue_id: issue.id,
        department: 'Unauthorized Department',
        assigned_by: studentOneId,
      })
      .select('id')
      .maybeSingle();
    expect(assignment.error).not.toBeNull();

    const notification = await studentOne
      .from('notifications')
      // @ts-expect-error This forgery test targets the pre-tenant legacy schema.
      .insert({
        user_id: studentOneId,
        issue_id: issue.id,
        title: 'Forged notification',
        message: 'Must not be created',
        type: 'SYSTEM',
      })
      .select('id')
      .maybeSingle();
    expect(notification.error).not.toBeNull();

    const auditDelete = await studentOne
      .from('issue_updates')
      .delete()
      .eq('issue_id', issue.id);
    expect(auditDelete.error).toBeNull();

    const afterAdminRead = await adminSession
      .from('issue_updates')
      .select('id')
      .eq('issue_id', issue.id);
    expect(afterAdminRead.error).toBeNull();
    expect(afterAdminRead.data?.length).toBe(beforeAdminRead.data?.length);
  });

  it('hides internal notes while preserving public notes for students and admins', async () => {
    const issue = await createIssue(studentOne, studentOneId, 'Internal note issue', 'Note Room');

    const publicNote = await adminSession.rpc('add_issue_note', {
      p_issue_id: issue.id,
      p_comment: 'Public administrative update',
      p_is_internal: false,
    });
    expect(publicNote.error).toBeNull();

    const internalNote = await adminSession.rpc('add_issue_note', {
      p_issue_id: issue.id,
      p_comment: 'Restricted internal administrator note',
      p_is_internal: true,
    });
    expect(internalNote.error).toBeNull();

    const studentRead = await studentOne
      .from('issue_updates')
      .select('id, comment, is_internal')
      .eq('issue_id', issue.id);
    expect(studentRead.error).toBeNull();
    expect(studentRead.data?.some((row) => row.is_internal)).toBe(false);
    expect(studentRead.data?.some((row) => row.comment?.includes('Public administrative update'))).toBe(true);
    expect(studentRead.data?.some((row) => row.comment?.includes('Restricted internal administrator note'))).toBe(false);

    const studentCreateInternal = await studentOne.rpc('add_issue_note', {
      p_issue_id: issue.id,
      p_comment: 'Unauthorized internal note',
      p_is_internal: true,
    });
    expect(studentCreateInternal.error).not.toBeNull();

    const adminRead = await adminSession
      .from('issue_updates')
      .select('id, comment, is_internal')
      .eq('issue_id', issue.id);
    expect(adminRead.error).toBeNull();
    expect(adminRead.data?.some((row) => row.is_internal)).toBe(true);
  });

  it('supports real Storage upload/download isolation and rejects invalid or unauthorized operations', async () => {
    const issue = await createIssue(studentOne, studentOneId, 'Storage issue', 'Storage Room');
    const objectPath = `issues/${issue.id}/integration-test.txt`;
    createdStoragePaths.push(objectPath);

    const signedUpload = await studentOne.storage
      .from('issue-attachments')
      .createSignedUploadUrl(objectPath);
    expect(signedUpload.error).toBeNull();
    expect(signedUpload.data?.path).toBe(objectPath);

    const upload = await studentOne.storage
      .from('issue-attachments')
      .uploadToSignedUrl(
        objectPath,
        signedUpload.data!.token,
        new Blob(['CampusFix local integration test'], { type: 'text/plain' }),
        { contentType: 'text/plain' }
      );
    expect(upload.error).not.toBeNull();

    const pngPath = `issues/${issue.id}/integration-test.png`;
    createdStoragePaths.push(pngPath);
    const pngUpload = await studentOne.storage
      .from('issue-attachments')
      .createSignedUploadUrl(pngPath);
    expect(pngUpload.error).toBeNull();

    const pngBlob = new Blob([new Uint8Array([137, 80, 78, 71])], { type: 'image/png' });
    const pngResult = await studentOne.storage
      .from('issue-attachments')
      .uploadToSignedUrl(pngPath, pngUpload.data!.token, pngBlob, { contentType: 'image/png' });
    expect(pngResult.error).toBeNull();

    const uploadedBytes = new Uint8Array([137, 80, 78, 71]);
    const ownerDownload = await studentOne.storage
      .from('issue-attachments')
      .download(pngPath);
    expect(ownerDownload.error).toBeNull();
    expect(ownerDownload.data).toBeInstanceOf(Blob);
    if (ownerDownload.data) {
      const downloadedBytes = new Uint8Array(await ownerDownload.data.arrayBuffer());
      expect(Array.from(downloadedBytes)).toEqual(Array.from(uploadedBytes));
    }

    const crossUpload = await studentTwo.storage
      .from('issue-attachments')
      .createSignedUploadUrl(`issues/${issue.id}/cross-owner.png`);
    expect(crossUpload.error).not.toBeNull();

    const crossDownload = await studentTwo.storage
      .from('issue-attachments')
      .download(pngPath);
    expect(crossDownload.error).not.toBeNull();
    expect(crossDownload.data).toBeNull();

    const invalidPath = await studentOne.storage
      .from('issue-attachments')
      .createSignedUploadUrl(`other/${issue.id}/invalid.png`);
    expect(invalidPath.error).not.toBeNull();

    const ownerDelete = await studentOne.storage
      .from('issue-attachments')
      .remove([pngPath]);
    expect(
      ownerDelete.error === null ||
        (ownerDelete.error.statusCode !== undefined &&
          ['400', '403'].includes(ownerDelete.error.statusCode)),
      'owner delete should be an RLS no-op or an authorization rejection'
    ).toBe(true);

    const ownerDownloadAfterDelete = await studentOne.storage
      .from('issue-attachments')
      .download(pngPath);
    expect(ownerDownloadAfterDelete.error).toBeNull();
    expect(ownerDownloadAfterDelete.data).toBeInstanceOf(Blob);
    if (ownerDownloadAfterDelete.data) {
      const bytesAfterDelete = new Uint8Array(
        await ownerDownloadAfterDelete.data.arrayBuffer()
      );
      expect(Array.from(bytesAfterDelete)).toEqual(Array.from(uploadedBytes));
    }

    const prohibitedIssue = await createIssue(studentOne, studentOneId, 'Prohibited upload issue', 'Prohibited Room');
    await adminSession
      .from('issues')
      .update({ status: 'UNDER_REVIEW' })
      .eq('id', prohibitedIssue.id);

    const prohibitedUpload = await studentOne.storage
      .from('issue-attachments')
      .createSignedUploadUrl(`issues/${prohibitedIssue.id}/prohibited.png`);
    expect(prohibitedUpload.error).not.toBeNull();
  });

  it('limits rate-limit actions atomically and independently', async () => {
    for (let index = 0; index < 8; index += 1) {
      const result = await studentOne.rpc('consume_api_rate_limit', {
        p_action: 'issue_create',
      });
      expect(result.error).toBeNull();
      expect(result.data).toBe(true);
    }

    const exceeded = await studentOne.rpc('consume_api_rate_limit', {
      p_action: 'issue_create',
    });
    expect(exceeded.error).toBeNull();
    expect(exceeded.data).toBe(false);

    const independentAction = await studentOne.rpc('consume_api_rate_limit', {
      p_action: 'issue_reopen',
    });
    expect(independentAction.error).toBeNull();
    expect(independentAction.data).toBe(true);
  });

  it('handles unverified, inactive, banned, and deleted account lifecycle restrictions', async () => {
    const unverifiedEmail = `unverified-${suffix}@example.test`;
    const unverified = await admin.auth.admin.createUser({
      email: unverifiedEmail,
      password,
      email_confirm: false,
    });
    expect(unverified.error).toBeNull();
    if (unverified.data.user) createdUserIds.push(unverified.data.user.id);
    expect(unverified.data.user, 'unverified test user creation').not.toBeNull();
    if (unverified.data.user) {
      const signInResult = await client(anonKey!).auth.signInWithPassword({
        email: unverifiedEmail,
        password,
      });
      expect(signInResult.error).not.toBeNull();
    }

    const inactiveUpdate = await admin
      .from('profiles')
      .update({ is_active: false })
      .eq('id', studentTwoId)
      .select('id')
      .single();
    expect(inactiveUpdate.error).toBeNull();

    const inactiveRead = await studentTwo.from('profiles').select('id').eq('id', studentTwoId);
    expect(inactiveRead.error).toBeNull();
    expect(inactiveRead.data).toEqual([]);

    const inactiveNewSignIn = await client(anonKey!).auth.signInWithPassword({
      email: `student-two-${suffix}@example.test`,
      password,
    });
    expect(inactiveNewSignIn.error).toBeNull();
    if (inactiveNewSignIn.data.session) {
      const inactiveNewSession = client(inactiveNewSignIn.data.session.access_token);
      const inactiveNewRead = await inactiveNewSession
        .from('profiles')
        .select('id')
        .eq('id', studentTwoId);
      expect(inactiveNewRead.error).toBeNull();
      expect(inactiveNewRead.data).toEqual([]);
    } else {
      throw new Error('Inactive account password sign-in succeeded without a session');
    }

    const inactiveRestore = await admin
      .from('profiles')
      .update({ is_active: true })
      .eq('id', studentTwoId)
      .select('id, is_active')
      .single();
    expect(inactiveRestore.error).toBeNull();
    expect(inactiveRestore.data?.is_active).toBe(true);

    const banned = await admin.auth.admin.updateUserById(studentTwoId, {
      ban_duration: '1h',
    });
    expect(banned.error).toBeNull();

    const bannedRead = await studentTwo.from('profiles').select('id').eq('id', studentTwoId);
    expect(bannedRead.error).toBeNull();
    expect(bannedRead.data).toEqual([]);

    const bannedNewSignIn = await client(anonKey!).auth.signInWithPassword({
      email: `student-two-${suffix}@example.test`,
      password,
    });
    expect(bannedNewSignIn.error).not.toBeNull();

    const unban = await admin.auth.admin.updateUserById(studentTwoId, {
      ban_duration: 'none',
    });
    expect(unban.error).toBeNull();

    const deletedEmail = `deleted-${suffix}@example.test`;
    const deleted = await createVerifiedUser(deletedEmail);
    const deletedSession = await signIn(deletedEmail);
    const beforeDeleteRead = await deletedSession
      .from('profiles')
      .select('id')
      .eq('id', deleted.id);
    expect(beforeDeleteRead.error).toBeNull();
    expect(beforeDeleteRead.data?.[0]?.id).toBe(deleted.id);

    const deleteResult = await admin.auth.admin.deleteUser(deleted.id);
    expect(deleteResult.error).toBeNull();
    const alreadyDeletedIndex = createdUserIds.indexOf(deleted.id);
    if (alreadyDeletedIndex >= 0) {
      createdUserIds.splice(alreadyDeletedIndex, 1);
    }

    const deletedNewSignIn = await client(anonKey!).auth.signInWithPassword({
      email: deletedEmail,
      password,
    });
    expect(deletedNewSignIn.error).not.toBeNull();

    const deletedRead = await deletedSession.from('profiles').select('id').eq('id', deleted.id);
    expect(deletedRead.error).toBeNull();
    expect(deletedRead.data).toEqual([]);
  });
});
