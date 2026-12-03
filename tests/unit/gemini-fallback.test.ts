import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ generate: vi.fn(), key: vi.fn() }));
vi.mock('@/lib/env', () => ({ getGeminiApiKey: mocks.key }));
vi.mock('@google/genai', () => ({
  GoogleGenAI: class { models = { generateContent: mocks.generate }; },
  Type: { OBJECT: 'OBJECT', STRING: 'STRING', NUMBER: 'NUMBER', BOOLEAN: 'BOOLEAN' },
}));
import { detectDuplicateCandidate, runAdvisoryTriage } from '@/lib/gemini/triage';

const input = { title: 'Broken light', description: 'Light is broken', building: 'A', floor: '1', roomOrArea: '101', availableCategories: [{ code: 'LIGHTS', name: 'Lighting' }] };
const issue = { id: '00000000-0000-4000-8000-000000000001', ticket_number: 'A-1', title: 'Broken light', description: 'Light is broken', building: 'A', floor: '1', room_or_area: '101', category: 'LIGHTS' };

describe('Gemini advisory failure handling', () => {
  beforeEach(() => { vi.resetAllMocks(); mocks.key.mockReturnValue('test-key'); });

  it('does not call Gemini when configuration or the tenant category catalog is missing', async () => {
    mocks.key.mockReturnValueOnce(null);
    expect((await runAdvisoryTriage(input)).aiStatus).toBe('UNAVAILABLE');
    expect((await runAdvisoryTriage({ ...input, availableCategories: [] })).aiStatus).toBe('UNAVAILABLE');
    expect(mocks.generate).not.toHaveBeenCalled();
  });

  it('falls back for malformed, quota and aborted responses', async () => {
    mocks.generate.mockResolvedValueOnce({ text: '{bad json' }).mockRejectedValueOnce(new Error('quota')).mockRejectedValueOnce(new DOMException('Aborted', 'AbortError'));
    for (let i = 0; i < 3; i++) expect((await runAdvisoryTriage(input)).aiStatus).toBe('UNAVAILABLE');
    expect(mocks.generate.mock.calls[0][0].config.abortSignal).toBeInstanceOf(AbortSignal);
  });

  it('aborts a stalled model request and returns the advisory fallback', async () => {
    const realTimeout = AbortSignal.timeout;
    const timeout = vi.spyOn(AbortSignal, 'timeout').mockImplementation(() => realTimeout(10));
    mocks.generate.mockImplementation(({ config }: { config: { abortSignal: AbortSignal } }) =>
      new Promise((_resolve, reject) => config.abortSignal.addEventListener('abort', () => reject(new Error('timeout')), { once: true }))
    );
    try {
      expect(await runAdvisoryTriage(input)).toEqual({ aiStatus: 'UNAVAILABLE', suggestion: null });
      expect(timeout).toHaveBeenCalledWith(20_000);
    } finally {
      timeout.mockRestore();
    }
  });

  it('uses only the supplied tenant categories and rejects an invented duplicate ID', async () => {
    mocks.generate.mockResolvedValueOnce({ text: JSON.stringify({ suggested_category: 'OTHER_TENANT', suggested_priority: 'LOW', executive_summary: 'Inspect the light.', suggested_department: 'Facilities', reasoning: 'Low impact' }) });
    expect((await runAdvisoryTriage(input)).aiStatus).toBe('UNAVAILABLE');
    expect(mocks.generate.mock.calls[0][0].contents).toContain('LIGHTS: Lighting');
    mocks.generate.mockResolvedValueOnce({ text: JSON.stringify({ is_duplicate: true, confidence_score: 99, primary_issue_id: '00000000-0000-4000-8000-000000000099', group_title: null, reason: 'Looks similar' }) });
    expect(await detectDuplicateCandidate(issue, [issue])).toBeNull();
  });
});
