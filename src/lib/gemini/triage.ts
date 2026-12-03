import { GoogleGenAI, Type } from '@google/genai';
import { getGeminiApiKey } from '@/lib/env';
import { MAINTENANCE_DEPARTMENTS } from '@/lib/workflow';
import {
  GeminiDuplicateCandidateSchema,
  GeminiTriageResponseSchema,
  type GeminiDuplicateCandidate,
  type GeminiTriageResponse,
} from '@/lib/gemini/schemas';

export interface TriageInput {
  title: string;
  description: string;
  building: string;
  floor: string;
  roomOrArea: string;
  availableCategories: { code: string; name: string }[];
}

export interface TriageResult {
  aiStatus: 'COMPLETED' | 'UNAVAILABLE';
  suggestion: GeminiTriageResponse | null;
}

const DEFAULT_MODEL = 'gemini-2.5-flash';
const GEMINI_TIMEOUT_MS = 20_000;

export async function runAdvisoryTriage(input: TriageInput): Promise<TriageResult> {
  const apiKey = getGeminiApiKey();
  if (!apiKey || input.availableCategories.length === 0) {
    return { aiStatus: 'UNAVAILABLE', suggestion: null };
  }

  try {
    const ai = new GoogleGenAI({ apiKey });
    const categoryCodes = input.availableCategories.map((c) => c.code);
    const categoryGuide = input.availableCategories
      .map((c) => `- ${c.code}: ${c.name}`)
      .join('\n');

    const prompt = [
      'You are an advisory campus infrastructure triage assistant for CampusFix.',
      'Analyze the student complaint below and provide structured recommendations for a human administrator.',
      'Never invent facts. Base priority strictly on safety hazard, learning disruption, and urgency.',
      '',
      `Title: ${input.title}`,
      `Description: ${input.description}`,
      `Location: ${input.building}, Floor ${input.floor}, ${input.roomOrArea}`,
      '',
      'Valid Category Codes (must choose exactly one):',
      categoryGuide,
      '',
      'Standard Maintenance Departments:',
      MAINTENANCE_DEPARTMENTS.join(', '),
    ].join('\n');

    const response = await ai.models.generateContent({
      model: DEFAULT_MODEL,
      contents: prompt,
      config: {
        abortSignal: AbortSignal.timeout(GEMINI_TIMEOUT_MS),
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            suggested_category: {
              type: Type.STRING,
              description: `One of: ${categoryCodes.join(', ')}`,
            },
            suggested_priority: {
              type: Type.STRING,
              enum: ['LOW', 'MEDIUM', 'HIGH', 'URGENT'],
            },
            executive_summary: {
              type: Type.STRING,
              description: 'Concise 1-sentence admin triage summary (max 200 chars).',
            },
            suggested_department: {
              type: Type.STRING,
              description: 'Target campus maintenance department.',
            },
            reasoning: {
              type: Type.STRING,
              description: 'Brief justification for priority and department.',
            },
          },
          required: [
            'suggested_category',
            'suggested_priority',
            'executive_summary',
            'suggested_department',
            'reasoning',
          ],
        },
      },
    });

    const rawText = response.text;
    if (!rawText) {
      return { aiStatus: 'UNAVAILABLE', suggestion: null };
    }

    const parsed = GeminiTriageResponseSchema.safeParse(JSON.parse(rawText));
    if (!parsed.success) {
      return { aiStatus: 'UNAVAILABLE', suggestion: null };
    }

    // Ensure suggested_category belongs to active DB categories
    const normalizedCat = parsed.data.suggested_category.toUpperCase();
    if (!categoryCodes.includes(normalizedCat)) {
      return { aiStatus: 'UNAVAILABLE', suggestion: null };
    }

    return {
      aiStatus: 'COMPLETED',
      suggestion: {
        ...parsed.data,
        suggested_category: normalizedCat,
      },
    };
  } catch {
    return { aiStatus: 'UNAVAILABLE', suggestion: null };
  }
}

export interface DuplicateCandidateInput {
  id: string;
  ticket_number: string;
  title: string;
  description: string;
  building: string;
  floor: string;
  room_or_area: string;
  category: string;
}

export async function detectDuplicateCandidate(
  newIssue: DuplicateCandidateInput,
  openCandidates: DuplicateCandidateInput[]
): Promise<GeminiDuplicateCandidate | null> {
  const apiKey = getGeminiApiKey();
  if (!apiKey || openCandidates.length === 0) {
    return null;
  }

  try {
    const ai = new GoogleGenAI({ apiKey });
    const submittedCandidates = openCandidates.slice(0, 12);
    const candidateLines = submittedCandidates
      .map(
        (c) =>
          `- ID=${c.id} | Ticket=${c.ticket_number} | Loc=${c.building}/${c.floor}/${c.room_or_area} | Cat=${c.category} | Title=${c.title} | Desc=${c.description.slice(0, 140)}`
      )
      .join('\n');

    const prompt = [
      'Determine whether the NEW campus infrastructure issue describes the SAME physical incident as any EXISTING OPEN issue below.',
      'Be conservative: only flag is_duplicate=true if confidence >= 75 and the location and problem strongly match.',
      '',
      `NEW ISSUE: Loc=${newIssue.building}/${newIssue.floor}/${newIssue.room_or_area} | Cat=${newIssue.category} | Title=${newIssue.title} | Desc=${newIssue.description.slice(0, 300)}`,
      '',
      'EXISTING OPEN ISSUES:',
      candidateLines,
    ].join('\n');

    const response = await ai.models.generateContent({
      model: DEFAULT_MODEL,
      contents: prompt,
      config: {
        abortSignal: AbortSignal.timeout(GEMINI_TIMEOUT_MS),
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            is_duplicate: { type: Type.BOOLEAN },
            confidence_score: { type: Type.NUMBER },
            primary_issue_id: { type: Type.STRING, nullable: true },
            group_title: { type: Type.STRING, nullable: true },
            reason: { type: Type.STRING },
          },
          required: ['is_duplicate', 'confidence_score', 'reason'],
        },
      },
    });

    const rawText = response.text;
    if (!rawText) return null;

    const parsed = GeminiDuplicateCandidateSchema.safeParse(JSON.parse(rawText));
    if (!parsed.success) return null;

    if (
      !parsed.data.is_duplicate ||
      parsed.data.confidence_score < 75 ||
      !parsed.data.primary_issue_id
    ) {
      return null;
    }

    const exists = submittedCandidates.some((c) => c.id === parsed.data.primary_issue_id);
    if (!exists) return null;

    return parsed.data;
  } catch {
    return null;
  }
}
