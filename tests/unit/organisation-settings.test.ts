import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

const mocks = vi.hoisted(() => ({ context: vi.fn(), rpc: vi.fn() }));
vi.mock('@/lib/supabase/server', () => ({ getTenantAuthenticatedContext: mocks.context }));
import { PATCH } from '@/app/api/organisation-settings/route';

function request(organisationSlug: string, extra: Record<string, unknown> = {}, origin = 'http://localhost') {
  return new NextRequest('http://localhost/api/organisation-settings', { method: 'PATCH', headers: { 'content-type': 'application/json', origin }, body: JSON.stringify({ organisationSlug, name: 'Campus', ticketPrefix: 'CAMP', aiEnabled: false, studentRegistrationPolicy: 'INVITATION_ONLY', ...extra }) });
}
describe('organisation settings API', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.context.mockResolvedValue({ organisation: { organisationId: 'org-a', slug: 'campus-a', role: 'ORG_ADMIN' }, supabase: { rpc: mocks.rpc } });
    mocks.rpc.mockResolvedValue({ data: null, error: null });
  });
  it('rejects a stale selector before invoking an update', async () => {
    expect((await PATCH(request('campus-b'))).status).toBe(409);
    expect(mocks.rpc).not.toHaveBeenCalled();
  });
  it('updates only the organisation verified by the session', async () => {
    expect((await PATCH(request('campus-a'))).status).toBe(200);
    expect(mocks.rpc).toHaveBeenCalledWith('update_organisation_admin_settings_v3', expect.objectContaining({ p_organisation_id: 'org-a', p_extra: {} }));
  });
  it('validates and forwards only the selected tenant contact and notification preferences', async () => {
    expect((await PATCH(request('campus-a', { contactEmail: 'contact@example.test', contactPhone: '+91 555 0123', notifyStatusUpdates: false, notifyAssignmentUpdates: true }))).status).toBe(200);
    expect(mocks.rpc).toHaveBeenCalledWith('update_organisation_admin_settings_v3', expect.objectContaining({ p_organisation_id: 'org-a', p_extra: { contact_email: 'contact@example.test', contact_phone: '+91 555 0123', notify_status_updates: false, notify_assignment_updates: true } }));
  });
  it('rejects invalid contact fields and cross-origin writes before mutation', async () => {
    expect((await PATCH(request('campus-a', { contactEmail: 'bad-email' }))).status).toBe(400);
    expect((await PATCH(request('campus-a', { contactPhone: '123\n456' }))).status).toBe(400);
    expect((await PATCH(request('campus-a', {}, 'http://foreign.example'))).status).toBe(403);
    expect(mocks.rpc).not.toHaveBeenCalled();
  });
  it('denies a student', async () => {
    mocks.context.mockResolvedValue({ organisation: { organisationId: 'org-a', slug: 'campus-a', role: 'STUDENT' }, supabase: { rpc: mocks.rpc } });
    expect((await PATCH(request('campus-a'))).status).toBe(403);
    expect(mocks.rpc).not.toHaveBeenCalled();
  });
});
