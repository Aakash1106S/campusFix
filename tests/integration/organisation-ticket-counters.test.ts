import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { createClient } from '@supabase/supabase-js';

const url = process.env.API_URL ?? '';
const serviceKey = process.env.SERVICE_ROLE_KEY ?? '';
const anonKey = process.env.ANON_KEY ?? '';
const parsed = new URL(url);
if (parsed.hostname !== '127.0.0.1' || parsed.port !== '57321' || !serviceKey || !anonKey) {
  throw new Error('Ticket tests require the isolated local Supabase project at 127.0.0.1:57321.');
}
const options = { auth: { persistSession: false, autoRefreshToken: false } };
const service = createClient(url, serviceKey, options);
const anon = createClient(url, anonKey, options);
const orgA = randomUUID();
const orgB = randomUUID();

describe('isolated organisation ticket counters', () => {
  it('allocates independent sequences atomically and denies anonymous reservation', async () => {
    const suffix = randomUUID();
    const organisations = await service.from('organisations').insert([
      { id: orgA, name: 'Ticket A', slug: `ticket-a-${suffix}`, organisation_type: 'educational', status: 'ACTIVE', approved_at: new Date().toISOString() },
      { id: orgB, name: 'Ticket B', slug: `ticket-b-${suffix}`, organisation_type: 'educational', status: 'ACTIVE', approved_at: new Date().toISOString() },
    ]);
    expect(organisations.error).toBeNull();
    const settings = await service.from('organisation_settings').insert([
      { organisation_id: orgA, ticket_numbering: { prefix: 'AAA' } },
      { organisation_id: orgB, ticket_numbering: { prefix: 'BBB' } },
    ]);
    expect(settings.error).toBeNull();
    const reserve = (id: string) => service.rpc('reserve_organisation_ticket', { p_organisation_id: id, p_year: 2040 });
    const [a, b] = await Promise.all([
      Promise.all(Array.from({ length: 12 }, () => reserve(orgA))),
      Promise.all(Array.from({ length: 12 }, () => reserve(orgB))),
    ]);
    for (const item of [...a, ...b]) expect(item.error).toBeNull();
    expect(new Set(a.map((item) => item.data)).size).toBe(12);
    expect(new Set(b.map((item) => item.data)).size).toBe(12);
    expect(a.map((item) => item.data).sort()).toEqual(Array.from({ length: 12 }, (_, i) => `AAA-2040-${String(i + 1).padStart(4, '0')}`));
    expect(b.map((item) => item.data).sort()).toEqual(Array.from({ length: 12 }, (_, i) => `BBB-2040-${String(i + 1).padStart(4, '0')}`));
    expect((await anon.rpc('reserve_organisation_ticket', { p_organisation_id: orgA, p_year: 2040 })).error?.code).toBe('42501');

    const email = `ticket-student-${suffix}@example.test`;
    const password = `Local-${randomUUID()}!`;
    const user = await service.auth.admin.createUser({ email, password, email_confirm: true });
    expect(user.error).toBeNull();
    const student = createClient(url, anonKey, options);
    expect((await student.auth.signInWithPassword({ email, password })).error).toBeNull();
    expect((await student.rpc('reserve_organisation_ticket', { p_organisation_id: orgA, p_year: 2040 })).error?.code).toBe('42501');
    expect((await student.from('organisation_ticket_counters').select('*').eq('organisation_id', orgA)).error?.code).toBe('42501');
    const invalidYear = await service.rpc('reserve_organisation_ticket', { p_organisation_id: orgA, p_year: 1999 });
    expect(invalidYear.error?.code).toBe('23514');
    const counters = await service.from('organisation_ticket_counters').select('organisation_id,current_val').in('organisation_id', [orgA, orgB]).eq('year', 2040);
    expect(counters.error).toBeNull();
    expect(counters.data).toEqual(expect.arrayContaining([
      { organisation_id: orgA, current_val: 12 },
      { organisation_id: orgB, current_val: 12 },
    ]));
    const nextYear = await service.rpc('reserve_organisation_ticket', { p_organisation_id: orgA, p_year: 2041 });
    expect(nextYear.data).toBe('AAA-2041-0001');
    expect((await service.from('organisation_ticket_counters').update({ current_val: 9999 }).eq('organisation_id', orgA).eq('year', 2040)).error).toBeNull();
    const fiveDigits = await reserve(orgA);
    expect(fiveDigits.error).toBeNull();
    expect(fiveDigits.data).toBe('AAA-2040-10000');
    expect((await service.from('organisations').update({ status: 'SUSPENDED' }).eq('id', orgB)).error).toBeNull();
    const suspended = await reserve(orgB);
    expect(suspended.error?.code).toBe('23514');
  });
});
