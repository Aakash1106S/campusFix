import { beforeEach, describe, expect, it, vi } from 'vitest';
import { bootstrapFirstAdmin } from '../../scripts/bootstrap-first-admin.mjs';

const targetEmail = 'first-admin@example.test';
const authUser = {
  id: 'auth-user-id',
  email: targetEmail,
  email_confirmed_at: '2026-01-01T00:00:00.000Z',
};

function createAdminClient({
  users = [authUser],
  profile = {
    id: authUser.id,
    email: targetEmail,
    role: 'STUDENT',
    is_active: true,
  },
  activeAdmins = 0,
} = {}) {
  const mutableProfile = profile ? { ...profile } : null;
  const listUsers = vi.fn().mockResolvedValue({ data: { users }, error: null });
  const filtersMatch = (filters) =>
    mutableProfile &&
    Object.entries(filters).every(([key, value]) => mutableProfile[key] === value);

  const adminClient = {
    auth: { admin: { listUsers } },
    from: vi.fn(() => ({
      select: vi.fn((_columns, options) => {
        if (options?.head) {
          const query = {
            eq: vi.fn(() => query),
            then(resolve, reject) {
              const profileAdminCount =
                mutableProfile?.role === 'ADMIN' && mutableProfile.is_active ? 1 : 0;
              return Promise.resolve({
                count: activeAdmins + profileAdminCount,
                error: null,
              }).then(resolve, reject);
            },
          };
          return query;
        }

        const filters = {};
        const query = {
          eq: vi.fn((key, value) => {
            filters[key] = value;
            return query;
          }),
          maybeSingle: vi.fn().mockImplementation(async () => ({
            data: filtersMatch(filters) ? { ...mutableProfile } : null,
            error: null,
          })),
        };
        return query;
      }),
      update: vi.fn((values) => {
        const filters = {};
        const query = {
          eq: vi.fn((key, value) => {
            filters[key] = value;
            return query;
          }),
          select: vi.fn(() => query),
          maybeSingle: vi.fn().mockImplementation(async () => {
            if (!filtersMatch(filters)) return { data: null, error: null };
            Object.assign(mutableProfile, values);
            return { data: { ...mutableProfile }, error: null };
          }),
          then(resolve, reject) {
            if (filtersMatch(filters)) Object.assign(mutableProfile, values);
            return Promise.resolve({ error: null }).then(resolve, reject);
          },
        };
        return query;
      }),
    })),
  };

  return { adminClient, listUsers, profile: mutableProfile };
}

describe('one-time first administrator bootstrap', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('promotes only the verified active student when no active administrators exist', async () => {
    const { adminClient, profile } = createAdminClient();

    await bootstrapFirstAdmin(targetEmail, adminClient);

    expect(profile).toMatchObject({
      id: authUser.id,
      email: targetEmail,
      role: 'ADMIN',
      is_active: true,
    });
  });

  it('rejects an unverified Auth account without changing the profile', async () => {
    const { adminClient, profile } = createAdminClient({
      users: [{ ...authUser, email_confirmed_at: null }],
    });

    await expect(bootstrapFirstAdmin(targetEmail, adminClient)).rejects.toThrow(/not verified/i);
    expect(profile.role).toBe('STUDENT');
  });

  it.each([
    ['missing profile', null, /no matching profile/i],
    [
      'mismatched profile email',
      { id: authUser.id, email: 'different@example.test', role: 'STUDENT', is_active: true },
      /emails do not match/i,
    ],
  ])('rejects a %s', async (_label, profile, expectedError) => {
    const { adminClient } = createAdminClient({ profile });

    await expect(bootstrapFirstAdmin(targetEmail, adminClient)).rejects.toThrow(expectedError);
  });

  it('rejects a second account when an active administrator already exists', async () => {
    const { adminClient, profile } = createAdminClient({ activeAdmins: 1 });

    await expect(bootstrapFirstAdmin(targetEmail, adminClient)).rejects.toThrow(
      /active administrator already exists/i
    );
    expect(profile.role).toBe('STUDENT');
  });
});
