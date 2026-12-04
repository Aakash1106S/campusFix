import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import {
  isValidStatusTransition,
  isReopenEligible,
  getWorkflowStageIndex,
} from '@/lib/workflow';
import { registerSchema, loginSchema, profileUpdateSchema } from '@/lib/validations/auth';
import {
  issueSubmissionSchema,
  reopenIssueSchema,
  signedUrlRequestSchema,
} from '@/lib/validations/issue';
import { categoryCreateSchema, locationCreateSchema } from '@/lib/validations/catalog';
import { runAdvisoryTriage } from '@/lib/gemini/triage';
import { getSafeAuthRedirect } from '@/lib/auth/redirects';

describe('Workflow State Machine', () => {
  it('allows full forward lifecycle SUBMITTED -> UNDER_REVIEW -> APPROVED -> ASSIGNED -> IN_PROGRESS -> RESOLVED', () => {
    expect(isValidStatusTransition('REPORTED', 'UNDER_REVIEW')).toBe(true);
    expect(isValidStatusTransition('UNDER_REVIEW', 'APPROVED')).toBe(true);
    expect(isValidStatusTransition('APPROVED', 'ASSIGNED')).toBe(true);
    expect(isValidStatusTransition('ASSIGNED', 'IN_PROGRESS')).toBe(true);
    expect(isValidStatusTransition('IN_PROGRESS', 'RESOLVED')).toBe(true);
    expect(isValidStatusTransition('RESOLVED', 'REOPENED')).toBe(true);
  });

  it('blocks invalid lifecycle jumps', () => {
    expect(isValidStatusTransition('REPORTED', 'RESOLVED')).toBe(false);
    expect(isValidStatusTransition('REPORTED', 'REOPENED')).toBe(false);
    expect(isValidStatusTransition('REJECTED', 'RESOLVED')).toBe(false);
  });

  it('computes stepper stage indices accurately', () => {
    expect(getWorkflowStageIndex('REPORTED')).toBe(0);
    expect(getWorkflowStageIndex('UNDER_REVIEW')).toBe(1);
    expect(getWorkflowStageIndex('APPROVED')).toBe(2);
    expect(getWorkflowStageIndex('ACKNOWLEDGED')).toBe(2);
    expect(getWorkflowStageIndex('ASSIGNED')).toBe(3);
    expect(getWorkflowStageIndex('IN_PROGRESS')).toBe(4);
    expect(getWorkflowStageIndex('RESOLVED')).toBe(5);
  });

  it('enforces 7-day reopen eligibility window', () => {
    const recent = new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString();
    const expired = new Date(Date.now() - 9 * 24 * 60 * 60 * 1000).toISOString();

    expect(isReopenEligible('RESOLVED', recent)).toBe(true);
    expect(isReopenEligible('RESOLVED', expired)).toBe(false);
    expect(isReopenEligible('IN_PROGRESS', recent)).toBe(false);
    expect(isReopenEligible('RESOLVED', null)).toBe(false);
    expect(isReopenEligible('RESOLVED', 'not-a-timestamp')).toBe(false);
  });
});

describe('Zod Validation Schemas', () => {
  it('supports open registration with any valid email', () => {
    const res = registerSchema.safeParse({
      fullName: 'Aarav Sharma',
      email: 'aarav.sharma@gmail.com',
      password: 'StrongPassword123',
      confirmPassword: 'StrongPassword123',
    });
    expect(res.success).toBe(true);
  });

  it('rejects mismatched registration passwords', () => {
    const res = registerSchema.safeParse({
      fullName: 'Aarav Sharma',
      email: 'aarav@kalvium.community',
      password: 'Password123',
      confirmPassword: 'Password456',
    });
    expect(res.success).toBe(false);
  });

  it('validates login and profile updates', () => {
    expect(loginSchema.safeParse({ email: 'bad', password: '123' }).success).toBe(false);
    expect(
      profileUpdateSchema.safeParse({
        full_name: 'Maya Lin',
        student_id_number: 'KLV-001',
      }).success
    ).toBe(true);
  });

  it('validates issue submissions and reopen reasons', () => {
    const issueOk = issueSubmissionSchema.safeParse({
      title: 'Projector malfunction in Pod 101',
      description: 'HDMI signal drops every 30 seconds during live coding session.',
      category: 'CLASSROOM_EQUIPMENT',
      priority: 'HIGH',
      building: 'Kalvium Innovation Hub',
      floor: '1st Floor',
      room_or_area: 'Pod 101',
    });
    expect(issueOk.success).toBe(true);

    expect(reopenIssueSchema.safeParse({ reason: 'ok' }).success).toBe(false);
    expect(
      reopenIssueSchema.safeParse({ reason: 'Water still dripping after gasket swap.' }).success
    ).toBe(true);
  });

  it('validates category, location, and signed URL schemas', () => {
    expect(
      categoryCreateSchema.safeParse({
        code: 'hvac cooling',
        name: 'HVAC Cooling',
      }).success
    ).toBe(false);
    expect(
      categoryCreateSchema.safeParse({
        code: 'HVAC_COOLING',
        name: 'HVAC Cooling',
      }).success
    ).toBe(true);
    expect(
      locationCreateSchema.safeParse({
        zone: 'Academic Zone',
        building: 'Block A',
        floor: '2nd Floor',
        room_or_area: 'Room 204',
      }).success
    ).toBe(true);
    expect(
      signedUrlRequestSchema.safeParse({
        action: 'upload',
        issueId: '11111111-1111-4111-8111-111111111111',
        contentType: 'image/png',
      }).success
    ).toBe(true);
  });
});

describe('Authentication redirects', () => {
  it('keeps redirects within the expected portal and rejects external destinations', () => {
    expect(getSafeAuthRedirect('STUDENT', '/my-reports')).toBe('/my-reports');
    expect(getSafeAuthRedirect('STUDENT', '/admin/dashboard')).toBe('/dashboard');
    expect(getSafeAuthRedirect('ADMIN', '//example.com')).toBe('/admin/dashboard');
    expect(getSafeAuthRedirect('ADMIN', '/admin/issues')).toBe('/admin/issues');
  });
});

describe('Gemini AI Graceful Fallback', () => {
  const originalKey = process.env.GEMINI_API_KEY;

  beforeEach(() => {
    delete process.env.GEMINI_API_KEY;
  });

  afterEach(() => {
    if (originalKey !== undefined) {
      process.env.GEMINI_API_KEY = originalKey;
    }
  });

  it('returns UNAVAILABLE gracefully without throwing when GEMINI_API_KEY is absent', async () => {
    const res = await runAdvisoryTriage({
      title: 'Broken AC unit',
      description: 'The air conditioning unit is blowing warm air in Lab 202.',
      building: 'Kalvium Innovation Hub',
      floor: '2nd Floor',
      roomOrArea: 'Lab 202',
      availableCategories: [{ code: 'ELECTRICAL', name: 'Electrical' }],
    });

    expect(res.aiStatus).toBe('UNAVAILABLE');
    expect(res.suggestion).toBeNull();
  });
});
