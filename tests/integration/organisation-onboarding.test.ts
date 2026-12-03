import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import { describe, expect, it } from 'vitest';

const url = process.env.API_URL ?? '';
if (!['http://127.0.0.1:60321', 'http://127.0.0.1:62321'].includes(url) || !process.env.ANON_KEY || !process.env.SERVICE_ROLE_KEY) throw new Error('Requires a disposable local replay project.');
const options = { auth: { persistSession: false, autoRefreshToken: false } };
const service = createClient(url, process.env.SERVICE_ROLE_KEY, options);

describe('organisation application and first administrator', () => {
  it('requires a platform owner and consumes an email-bound invitation once', async () => {
    const suffix = randomUUID(), password = `Local-${randomUUID()}!`;
    async function makeUser(label: string) {
      const email = `${label}-${suffix}@example.test`;
      const created = await service.auth.admin.createUser({ email, password, email_confirm: true });
      expect(created.error).toBeNull();
      const session = createClient(url, process.env.ANON_KEY!, options);
      expect((await session.auth.signInWithPassword({ email, password })).error).toBeNull();
      return { id: created.data.user!.id, email, session };
    }
    const owner = await makeUser('local-owner'), invited = await makeUser('local-invited'), outsider = await makeUser('local-outsider');
    expect((await service.from('platform_owners').insert({ user_id: owner.id })).error).toBeNull();
    const anon = createClient(url, process.env.ANON_KEY!, options);
    const slug = `onboard-${suffix}`;
    const submitted = await anon.rpc('submit_organisation_application', { p_name: 'Onboarding Campus', p_slug: slug, p_type: 'College', p_applicant_email: `contact-${suffix}@example.test`, p_admin_email: invited.email, p_details: { city: 'Test City' } });
    expect(submitted.error).toBeNull();
    expect(submitted.data).toBe('RECEIVED');
    expect((await outsider.session.rpc('owner_list_organisation_applications')).error).not.toBeNull();
    const list = await owner.session.rpc('owner_list_organisation_applications');
    expect(list.error).toBeNull();
    const app = list.data.find((item: { organisation_details: { slug: string } }) => item.organisation_details.slug === slug);
    expect(app).toBeDefined();
    const token = randomBytes(32).toString('hex');
    const tokenHash = createHash('sha256').update(token).digest('hex');
    expect((await outsider.session.rpc('owner_decide_organisation_application', { p_application_id: app.id, p_approve: true, p_token_hash: tokenHash, p_verified: true })).error).not.toBeNull();
    expect((await owner.session.rpc('owner_decide_organisation_application', { p_application_id: app.id, p_approve: true, p_token_hash: tokenHash, p_verified: false })).error).not.toBeNull();
    const approved = await owner.session.rpc('owner_decide_organisation_application', { p_application_id: app.id, p_approve: true, p_token_hash: tokenHash, p_verified: true });
    expect(approved.error).toBeNull();
    const orgId = approved.data[0].organisation_id;
    expect((await service.from('organisation_memberships').select('id').eq('organisation_id', orgId)).data).toEqual([]);
    expect((await outsider.session.rpc('accept_organisation_admin_invitation', { p_token: token })).data).toBe('UNAVAILABLE');
    expect((await invited.session.rpc('accept_organisation_admin_invitation', { p_token: tokenHash })).data).toBe('UNAVAILABLE');
    const outcomes = await Promise.all([
      invited.session.rpc('accept_organisation_admin_invitation', { p_token: token }),
      invited.session.rpc('accept_organisation_admin_invitation', { p_token: token }),
    ]);
    expect(outcomes.filter(item => item.data === 'ACCEPTED')).toHaveLength(1);
    expect(outcomes.filter(item => item.data === 'UNAVAILABLE')).toHaveLength(1);
    expect((await service.from('organisation_memberships').select('role,status').eq('organisation_id', orgId).eq('user_id', invited.id).single()).data).toEqual({ role: 'ORG_ADMIN', status: 'ACTIVE' });
    expect((await service.from('profiles').select('role').eq('id', invited.id).single()).data?.role).toBe('STUDENT');
    expect((await owner.session.rpc('has_active_organisation_membership', { p_organisation_id: orgId })).data).toBe(false);
    expect((await owner.session.rpc('owner_decide_organisation_application', { p_application_id: app.id, p_approve: true, p_token_hash: tokenHash, p_verified: true })).error).not.toBeNull();
    const nextToken = randomBytes(32).toString('hex');
    const nextHash = createHash('sha256').update(nextToken).digest('hex');
    expect((await outsider.session.rpc('create_tenant_admin_invitation', { p_organisation_id: orgId, p_email: outsider.email, p_token_hash: nextHash })).error).not.toBeNull();
    const created = await invited.session.rpc('create_tenant_admin_invitation', { p_organisation_id: orgId, p_email: outsider.email, p_token_hash: nextHash });
    expect(created.error).toBeNull();
    expect((await invited.session.rpc('list_tenant_admin_invitations', { p_organisation_id: orgId })).data).toEqual(expect.arrayContaining([expect.objectContaining({ id: created.data, email: outsider.email })]));
    const rotatedToken = randomBytes(32).toString('hex');
    const rotatedHash = createHash('sha256').update(rotatedToken).digest('hex');
    expect((await invited.session.rpc('rotate_tenant_admin_invitation', { p_organisation_id: orgId, p_invitation_id: created.data, p_token_hash: rotatedHash })).data).toBe(outsider.email);
    expect((await outsider.session.rpc('accept_organisation_admin_invitation', { p_token: nextToken })).data).toBe('UNAVAILABLE');
    expect((await outsider.session.rpc('accept_organisation_admin_invitation', { p_token: rotatedToken })).data).toBe('ACCEPTED');
    const revokeToken = randomBytes(32).toString('hex');
    const revokeHash = createHash('sha256').update(revokeToken).digest('hex');
    const revokeInvite = await invited.session.rpc('create_tenant_admin_invitation', { p_organisation_id: orgId, p_email: `revoke-${suffix}@example.test`, p_token_hash: revokeHash });
    expect(revokeInvite.error).toBeNull();
    expect((await invited.session.rpc('revoke_tenant_admin_invitation', { p_organisation_id: orgId, p_invitation_id: revokeInvite.data })).data).toBe(true);
    expect((await outsider.session.rpc('accept_organisation_admin_invitation', { p_token: revokeToken })).data).toBe('UNAVAILABLE');
    expect((await outsider.session.rpc('owner_dashboard_stats')).error).not.toBeNull();
    expect((await owner.session.rpc('owner_dashboard_stats')).error).toBeNull();
    const pendingOrg = randomUUID();
    expect((await service.from('organisations').insert({ id: pendingOrg, name: 'Pending Campus', slug: `pending-${suffix}`, organisation_type: 'educational' })).error).toBeNull();
    expect((await owner.session.rpc('owner_set_organisation_status', { p_organisation_id: pendingOrg, p_status: 'ACTIVE', p_reason: 'Ownership verified' })).error).not.toBeNull();
    expect((await service.from('organisation_settings').insert({ organisation_id: pendingOrg })).error).toBeNull();
    expect((await service.from('organisation_memberships').insert({ organisation_id: pendingOrg, user_id: invited.id, role: 'ORG_ADMIN', status: 'ACTIVE', joined_at: new Date().toISOString() })).error).toBeNull();
    expect((await owner.session.rpc('owner_set_organisation_status', { p_organisation_id: pendingOrg, p_status: 'ACTIVE', p_reason: 'Ownership verified' })).error).toBeNull();
    expect((await service.from('organisations').select('status,approved_by').eq('id', pendingOrg).single()).data).toEqual({ status: 'ACTIVE', approved_by: owner.id });
    expect((await service.from('organisation_memberships').select('id').eq('organisation_id', pendingOrg)).data).toHaveLength(1);
    expect((await outsider.session.rpc('owner_set_organisation_status', { p_organisation_id: orgId, p_status: 'SUSPENDED', p_reason: 'Security review' })).error).not.toBeNull();
    expect((await owner.session.rpc('owner_set_organisation_status', { p_organisation_id: orgId, p_status: 'SUSPENDED', p_reason: 'Security review' })).error).toBeNull();
    expect((await invited.session.rpc('has_active_organisation_membership', { p_organisation_id: orgId })).data).toBe(false);
    expect((await owner.session.rpc('owner_set_organisation_status', { p_organisation_id: orgId, p_status: 'ACTIVE', p_reason: 'Review complete' })).error).toBeNull();
    expect((await invited.session.rpc('has_active_organisation_membership', { p_organisation_id: orgId })).data).toBe(true);
  }, 30000);

  it('rejects expired invitations and invitations from suspended administrators', async () => {
    const suffix = randomUUID(), organisationId = randomUUID(), password = `Local-${randomUUID()}!`;
    async function user(label: string) {
      const email = `${label}-${suffix}@example.test`;
      const created = await service.auth.admin.createUser({ email, password, email_confirm: true });
      expect(created.error).toBeNull();
      const session = createClient(url, process.env.ANON_KEY!, options);
      expect((await session.auth.signInWithPassword({ email, password })).error).toBeNull();
      return { id: created.data.user!.id, email, session };
    }
    const inviter = await user('invite-admin'), expiredUser = await user('expired-admin'), suspendedUser = await user('suspended-inviter');
    expect((await service.from('organisations').insert({ id: organisationId, name: 'Invitation Campus', slug: `invite-${suffix}`, organisation_type: 'educational', status: 'ACTIVE', approved_at: new Date().toISOString() })).error).toBeNull();
    expect((await service.from('organisation_memberships').insert({ organisation_id: organisationId, user_id: inviter.id, role: 'ORG_ADMIN', status: 'ACTIVE', joined_at: new Date().toISOString() })).error).toBeNull();
    const expiredToken = randomBytes(32).toString('hex'), suspendedToken = randomBytes(32).toString('hex');
    const expired = await inviter.session.rpc('create_tenant_admin_invitation', { p_organisation_id: organisationId, p_email: expiredUser.email, p_token_hash: createHash('sha256').update(expiredToken).digest('hex') });
    expect(expired.error).toBeNull();
    const createdAt = new Date(Date.now() - 2 * 86400000).toISOString(), expiresAt = new Date(Date.now() - 86400000).toISOString();
    expect((await service.from('organisation_admin_invitations').update({ created_at: createdAt, expires_at: expiresAt }).eq('id', expired.data)).error).toBeNull();
    expect((await expiredUser.session.rpc('accept_organisation_admin_invitation', { p_token: expiredToken })).data).toBe('UNAVAILABLE');
    const pending = await inviter.session.rpc('create_tenant_admin_invitation', { p_organisation_id: organisationId, p_email: suspendedUser.email, p_token_hash: createHash('sha256').update(suspendedToken).digest('hex') });
    expect(pending.error).toBeNull();
    expect((await service.from('organisation_memberships').update({ status: 'SUSPENDED' }).eq('organisation_id', organisationId).eq('user_id', inviter.id)).error).toBeNull();
    expect((await suspendedUser.session.rpc('accept_organisation_admin_invitation', { p_token: suspendedToken })).data).toBe('UNAVAILABLE');
    expect((await service.from('organisation_memberships').select('id').eq('organisation_id', organisationId).eq('user_id', suspendedUser.id)).data).toEqual([]);
  }, 30000);
});
