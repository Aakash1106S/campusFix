# AGENTS.md — Agent & Engineering Operating Guide for CampusFix

Welcome to the **CampusFix** codebase. This document serves as the canonical operating manual and technical guideline for all AI agents and software engineers contributing to this repository.

---

## 1. Project Mission & Core Tenets

**CampusFix** is a smart campus infrastructure reporting and management SaaS platform.
- **Tagline:** *Report it. Track it. Fix it.*
- **Core Workflow:** Student Reports $\to$ Ticket Number Generated $\to$ Gemini Server-Side AI Triage $\to$ Admin Reviews & Assigns Department $\to$ Progress & Resolution Documented $\to$ Student Notified & Can Reopen if Eligible.

### ⚠️ Non-Negotiable Architectural Rules
1. **Strict Two-Role System:** There are **ONLY TWO** application roles: `STUDENT` and `ADMIN`.
   - **NEVER** introduce a maintenance staff role, technician login, faculty role, or any third application role.
   - Dispatch and maintenance assignments are data associations assigned by administrators to departments or named external persons, not authenticated user roles.
2. **AI Is Strictly Advisory:**
   - Google Gemini API (`@google/genai`) calls must **always** occur server-side.
   - **NEVER** automatically reject, delete, or merge tickets using AI. All AI suggestions require human administrator review and confirmation.
   - Always provide graceful fallback when Gemini is unavailable.
3. **Private Infrastructure Storage:**
   - Photographs of campus damage must never be publicly exposed.
   - Store in private Supabase Storage bucket `issue-attachments` and serve exclusively via short-lived signed URLs.
4. **Row Level Security (RLS) Everywhere:**
   - Every table must have RLS enabled.
   - Students must only access their own reports and personal notifications.
   - Admins have authorized campus-wide management access.
   - Database triggers must strictly prevent users from elevating their own `role`.
5. **No Simulated Telemetry:**
   - Never fabricate or simulate fake live infrastructure readings or fake sensor feeds and present them as real telemetry. All metrics must be backed by real database data.
6. **Prioritize Core Workflows:**
   - The core issue reporting, tracking, assignment, and resolution pipeline must work and pass end-to-end testing before introducing AI or optional visual features (like schematic floorplans).

---

## 2. Technology Stack & Key Libraries

- **Framework:** Next.js App Router (TypeScript, strict mode).
- **Styling:** Tailwind CSS with custom Civic Vanguard color tokens + shadcn/ui.
- **Database & Auth:** Supabase PostgreSQL + Supabase Auth (`@supabase/ssr`) + Supabase Storage.
- **AI SDK:** Official Google Gen AI SDK (`@google/genai`).
- **Validation:** Zod schemas for all forms and API endpoints.
- **Forms:** React Hook Form with `@hookform/resolvers/zod`.
- **Charts:** Recharts for analytics and infrastructure reporting.
- **Testing:** Vitest for unit/integration tests; Playwright for end-to-end browser journeys.

---

## 3. Directory Layout & Code Organization

```text
src/
├── app/
│   ├── (auth)/         # Login & registration flows
│   ├── (student)/      # Student dashboard, reporting intake, tracking
│   ├── (admin)/        # Operations command center, triage queue, analytics
│   ├── api/            # Server-side Route Handlers (Gemini, issues, upload)
│   ├── layout.tsx      # Root HTML layout and fonts
│   ├── page.tsx        # Public marketing landing page
│   └── globals.css     # Civic Vanguard theme variables
├── components/
│   ├── ui/             # shadcn/ui base primitives (Button, Table, Dialog, etc.)
│   ├── shared/         # Reusable badges, ticket number formatters, photo viewer
│   ├── student/        # Student-specific components (Multi-step form, timeline)
│   └── admin/          # Admin components (DataTable, compare pane, floorplan)
├── lib/
│   ├── supabase/       # client.ts, server.ts, middleware.ts, admin.ts
│   ├── gemini/         # client.ts, prompts.ts, schemas.ts
│   ├── validations/    # Zod schemas (issueSchema, updateSchema, authSchema)
│   └── utils.ts        # cn helper, ticket formatter, date formatting
├── types/
│   ├── database.types.ts # Supabase generated database types
│   └── app.types.ts    # Application domain types and ENUMs
└── tests/              # Vitest & Playwright test suites
```

---

## 4. Coding Standards & Conventions

### 4.1 TypeScript & Type Safety
- Enforce strict typing. **Do not use `any`**.
- Reuse generated database types from `src/types/database.types.ts`.
- All API route request bodies must be parsed and validated with Zod:
  ```typescript
  // Example pattern
  export async function POST(request: NextRequest) {
    const json = await request.json();
    const result = issueSubmissionSchema.safeParse(json);
    if (!result.success) {
      return NextResponse.json({ error: result.error.flatten() }, { status: 400 });
    }
    // Proceed with validated result.data
  }
  ```

### 4.2 Server vs. Client Components
- Keep components as **Server Components** by default.
- Add `'use client'` only when:
  - Managing interactive React state (`useState`, `useReducer`, `useEffect`).
  - Handling user browser events (`onClick`, `onChange`, `onSubmit`).
  - Using browser APIs or client-side libraries (Recharts, React Hook Form).
- Keep data fetching inside Server Components or Route Handlers; pass data down as typed props.

### 4.3 Design System & Styling Rules
- Adhere strictly to the **Civic Vanguard** visual language documented in `docs/DESIGN_ANALYSIS.md`.
- Primary colors:
  - Base canvas: `bg-[#F8FAFC]` or `bg-[#F8F9FF]`
  - Surfaces/Cards: `bg-white` with `border border-[#E2E8F0]` and `rounded-xl`
  - Heavy contrast headers: `text-[#090D1A]`
  - Primary button: `bg-[#2563EB] hover:bg-[#1D4ED8] text-white rounded-lg`
  - Telemetry & focus accents: `text-[#06B6D4]`, `ring-[#06B6D4]`
- Numbers and ticket codes (`CF-2026-1042`) must always use monospaced tabular numerals (`font-mono` or `tabular-nums`).
- Status chips must be pill-shaped (`rounded-full`) with an internal 6px status dot.

### 4.4 Security & Secrets
- **NEVER** expose `SUPABASE_SERVICE_ROLE_KEY` or `GEMINI_API_KEY` to the browser or in `NEXT_PUBLIC_*` variables.
- Client configuration uses `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`.
- Always use `@supabase/ssr` server client for authenticating users inside Route Handlers and Server Components.
- Prefer authenticated user sessions and RLS for normal access; use the service-role key only when privileged server operations genuinely require it.
- Always verify user authorization before performing mutations.

---

## 5. Testing & Verification Requirements

Before committing or completing a task, run the following verification pipeline:

```bash
# 1. Type check
npx tsc --noEmit

# 2. Lint check
npm run lint

# 3. Unit & Integration tests
npm run test

# 4. End-to-End tests
npx playwright test
```

---

## 6. Git & Commit Guidelines

- Write clear, imperative commit messages:
  - `feat: implement 3-step student issue submission form`
  - `fix: prevent client-side role modification in profile handler`
  - `docs: update database schema documentation with RLS policies`
- Never commit `.env.local` or any file containing live credentials or API tokens.
