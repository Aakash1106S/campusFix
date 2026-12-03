# CampusFix — Phased Implementation Plan & Delivery Roadmap

## 1. Overview & Strategy

> **Resumption Status (2026-12-01 — Kalvium Production Build):**
> - **Phase 0:** `COMPLETE` (Next.js 15, Tailwind Civic Vanguard tokens, landing page, base UI/shared components).
> - **Phase 1:** `COMPLETE` (4 core SQL migrations + additive migration for admin-controlled `categories`, `campus_locations`, and `UNDER_REVIEW` / `APPROVED` lifecycle; all 8 SQL RLS/security tests verified locally).
> - **Phase 2–7:** `IN PROGRESS` (Auth + email verification, Student Portal, Admin Portal, Categories & Locations management, Notifications, Gemini AI triage, Recharts Analytics).
> - **Phase 8:** `PENDING` (E2E regression, final polish, Vercel + Supabase live credential binding).

This document outlines the canonical engineering roadmap for **CampusFix**. The sequence prioritizes core application integrity, robust database architecture, and complete end-to-end user workflows before layering in advanced AI features and optional visualizations.

### Core Tenets of this Roadmap
1. **The core workflow must work first:** Reporting, assignment, progress management, resolution, and verification must be rock-solid and verified with tests before introducing AI or optional visual elements.
2. **Strict Two-Role Architecture:** Only `STUDENT` and `ADMIN` application roles exist. Dispatch and assignments are data records, not third-party logins.
3. **No Simulated Telemetry:** Do not create fake live infrastructure readings or simulated sensor telemetry to present as real information.
4. **Service-Role Boundary:** The `SUPABASE_SERVICE_ROLE_KEY` and `GEMINI_API_KEY` are strictly server-side. The client uses `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` with Row Level Security (RLS) enforcing all authorization.

---

## 2. Revised Phased Development Roadmap

```mermaid
flowchart TD
    P0["Phase 0: Next.js Init, Config & Civic Vanguard Design System"]
    P1["Phase 1: Supabase Database, Migrations, Types & RLS"]
    P2["Phase 2: Authentication, Registration, Admin Provisioning & Session Guard"]
    P3["Phase 3: Student Portal, Issue Reporting, Private Uploads & Tracking"]
    P4["Phase 4: Admin Portal, Issue Queue, Assignments, Updates & Evidence"]
    P5["Phase 5: End-to-End Issue Lifecycle Testing & Verification"]
    P6["Phase 6: Gemini Server-Side AI Triage, Summaries & Duplicate Clustering"]
    P7["Phase 7: Notifications & Database-Backed Analytics"]
    P8["Phase 8: Optional Floorplan Schematic, Audit History Polish & Deployment"]

    P0 --> P1 --> P2 --> P3 --> P4 --> P5 --> P6 --> P7 --> P8
```

---

### Phase 0: Next.js Initialization, Dependencies, Project Config & Design System
- **Objective:** Establish the workspace foundation, configure TypeScript, Tailwind CSS with Civic Vanguard color tokens, shadcn/ui primitives, and foundational layout components.
- **Deliverables:**
  - Initialize Next.js App Router in root repository with TypeScript and ESLint.
  - Configure `tailwind.config.ts` and `src/app/globals.css` with Civic Vanguard tokens (`#090D1A`, `#2563EB`, `#06B6D4`, `#F8FAFC`, etc.).
  - Configure `components.json` and base UI primitives (`Button`, `Card`, `Badge`, `Input`, `Table`, `Dialog`).
  - Build public marketing landing page (`src/app/page.tsx`) reflecting `campusfix_public_landing_page`.
  - Configure Vitest and Playwright test harnesses.
- **Verification Gate:**
  - `npx tsc --noEmit` passes with 0 errors.
  - `npm run lint` passes with 0 warnings/errors.
  - `npm run build` generates clean production output.
  - Browser inspection confirms visual fidelity to Civic Vanguard design tokens.

---

### Phase 1: Supabase Database, Migrations, Types & Row Level Security
- **Objective:** Deploy database schema, automated triggers, RLS policies, and generate TypeScript types.
- **Deliverables:**
  - SQL migrations for all 7 entities (`profiles`, `issues`, `assignments`, `issue_updates`, `issue_groups`, `issue_group_members`, `notifications`).
  - Sequence and trigger for unique ticket number generation (`CF-YYYY-XXXX`).
  - Security triggers: automatic profile creation on signup, and `prevent_role_escalation` trigger blocking users from modifying their own `role`.
  - Comprehensive Row Level Security (RLS) policies on every table.
  - Private Supabase Storage bucket `issue-attachments` with restricted access policies.
  - Generate TypeScript database types into `src/types/database.types.ts`.
  - Database seed script with sample buildings, categories, and test users.
- **Verification Gate:**
  - SQL migrations execute cleanly.
  - Database-level role escalation test: Attempt updating `profiles.role` as a normal user and confirm rejection by trigger.
  - RLS verification: Verify students cannot read other students' reports or notifications.

---

### Phase 2: Authentication, Student Registration, Admin Provisioning & Role Guard
- **Objective:** Secure authentication flows, role-based middleware guards, and administrative provisioning.
- **Deliverables:**
  - Configure `@supabase/ssr` server and browser client utilities (`src/lib/supabase/*`).
  - Student registration and onboarding page (`src/app/(auth)/register/page.tsx`).
  - Login page supporting institutional credentials (`src/app/(auth)/login/page.tsx`).
  - Secure Admin Provisioning: Bootstrap the first administrator through the controlled operator process; provision subsequent administrators through server-verified, invitation-only workflows.
  - Edge Middleware (`src/middleware.ts`) enforcing session refresh and route guards (`/admin/*` strictly for `ADMIN`, `/student/*` for authenticated users).
- **Verification Gate:**
  - New user signups automatically default to role `STUDENT`.
  - Unauthenticated access to `/student/*` or `/admin/*` redirects to `/login`.
  - Student attempting to access `/admin/dashboard` is denied and redirected.

---

### Phase 3: Student Portal, Issue Reporting, Private Photo Uploads & Issue Tracking
- **Objective:** Enable students to submit complaints with location details and private photos, and track resolution progress.
- **Deliverables:**
  - 3-step structured intake form (`src/app/(student)/report/page.tsx`):
    - Step 1: Title, description, category selector, quick symptom buttons.
    - Step 2: Campus location picker (Zone $\to$ Building $\to$ Floor $\to$ Room).
    - Step 3: Private photo uploader with preview and size validation (<5MB, JPEG/PNG/WebP).
  - Private photo upload pipeline storing images in private Supabase bucket and rendering via signed URLs.
  - Student Dashboard (`src/app/(student)/dashboard/page.tsx`) with ticket summaries and quick reporting actions.
  - Issue Tracking Page (`src/app/(student)/issues/[id]/page.tsx`) with status progression stepper, defect photos, admin resolution notes, and "Reopen Issue" action modal for eligible resolved tickets.
- **Verification Gate:**
  - Student submits complaint with photos; unique ticket number (`CF-2026-XXXX`) generated.
  - Photos confirmed private; verified inaccessible without valid signed URL.
  - Reopen action verified: Transitions ticket to `REOPENED` and appends to audit log.

---

### Phase 4: Administrator Portal, Issue Management, Assignments, Updates & Evidence
- **Objective:** Deliver the operational command center for administrators to review, assign, manage, and resolve tickets.
- **Deliverables:**
  - Admin layout (`src/app/(admin)/layout.tsx`) with 280px dark operational sidebar.
  - Operations Command Center (`src/app/(admin)/dashboard/page.tsx`) with live metric counters and urgent triage queue.
  - Master Issue Triage Queue (`src/app/(admin)/issues/page.tsx`) with multi-column filtering (Status, Priority, Category, Building), keyword search, and bulk export.
  - Dispatch & Assignment dialog: Assign issues to maintenance departments or external field contacts.
  - Status Management & Resolution Modal: Record administrative progress notes, update lifecycle status, and upload photographic resolution evidence.
- **Verification Gate:**
  - Admin changes issue status through full lifecycle (`REPORTED` $\to$ `ACKNOWLEDGED` $\to$ `ASSIGNED` $\to$ `IN_PROGRESS` $\to$ `RESOLVED`).
  - Verify every state change and assignment automatically logs to `issue_updates` audit ledger.
  - Verify resolution photo is securely uploaded and viewable by the student reporter.

---

### Phase 5: Complete End-to-End Issue Lifecycle Testing
- **Objective:** Validate the complete core application workflow with automated test suites before introducing AI or optional visual features.
- **Deliverables:**
  - Vitest unit & integration test suite covering Zod schemas, ticket number generator, status state machine rules, and authorization helpers.
  - Playwright End-to-End browser test suite:
    - Journey 1: Student registers $\to$ reports plumbing leak with photo $\to$ receives ticket ID $\to$ views on dashboard.
    - Journey 2: Admin logs in $\to$ sees ticket in triage queue $\to$ acknowledges $\to$ assigns to department $\to$ marks in progress $\to$ resolves with evidence photo and note.
    - Journey 3: Student sees resolved status and resolution note $\to$ tests reopening ticket within eligible window.
    - Journey 4: Security test verifying that non-admins cannot mutate tickets or elevate roles.
- **Verification Gate:**
  - All Vitest unit and integration tests pass with 100% success rate.
  - Playwright E2E tests pass cleanly in headless Chromium.
  - Zero console errors or unhandled promise rejections.

---

### Phase 6: Server-Side Gemini AI Intelligence Pipeline
- **Objective:** Integrate Google Gemini (`@google/genai`) to provide advisory category suggestions, priority recommendations, concise summaries, and duplicate detection.
- **Deliverables:**
  - Gemini client in `src/lib/gemini/client.ts` with API key validation.
  - Server-side Route Handler `POST /api/ai/triage` with structured Zod response schema.
  - Advisory AI recommendation badges in Admin triage queue with 1-click accept/override.
  - Duplicate detection engine: Queries open tickets in the same building/zone, passes candidate summaries to Gemini, and proposes matches in `issue_groups`.
  - Admin AI Duplicate Review Console (`src/app/(admin)/duplicates/page.tsx`) with side-by-side comparison and confirm/dismiss actions.
  - Graceful fallback: System functions seamlessly with `ai_status = 'UNAVAILABLE'` if Gemini API is unreachable or key is unset.
- **Verification Gate:**
  - Structured output strictly conforms to Zod schema.
  - Graceful fallback verified: Submission succeeds when API key is invalidated.
  - Zero automated merges/deletions: Human admin confirmation strictly required.

---

### Phase 7: Notifications & Database-Backed Analytics
- **Objective:** Implement real-time notifications for status transitions and database-driven executive analytics.
- **Deliverables:**
  - In-app notification center (bell icon with unread badge counter and slide-out popover).
  - Event triggers creating notifications when ticket status changes or resolution is posted.
  - Campus Analytics Dashboard (`src/app/(admin)/analytics/page.tsx`) using **Recharts**:
    - Incident volume trend over time (7D, 30D, 90D).
    - Resolution velocity by department.
    - Category distribution pie chart.
    - Building outage count breakdown.
    - **Note:** All charts driven strictly by real database counts (no simulated telemetry).
- **Verification Gate:**
  - Student receives in-app notification when ticket is updated or resolved.
  - Analytics charts correctly reflect aggregated data from database records.

---

### Phase 8: Optional Campus Schematic, Audit Presentation, Polish & Deployment
- **Objective:** Provide optional schematic visualization, polish responsive layouts, conduct final security audit, and deploy to Vercel.
- **Deliverables:**
  - Optional Interactive SVG Campus & Building Floorplan Viewer (`src/app/(admin)/schematics/page.tsx`) with pinned issue rooms.
  - Compliance Audit Ledger view (`src/app/(admin)/audit/page.tsx`) with filterable history and CSV export.
  - Final responsive polish across mobile (<768px), tablet (768px-1279px), and desktop (1280px+).
  - Final security audit: Verify no exposed secrets, run Playwright regression, verify Vercel production build.
- **Verification Gate:**
  - Complete test suite passes.
  - Production build succeeds on Vercel.
  - Security checklist verified (no client-side service-role key or Gemini key).

---

## 3. Environment Variables Configuration

The application uses the standard Supabase client publishable key and keeps privileged keys strictly server-side:

```env
# Supabase Configuration
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=your-supabase-publishable-or-anon-key
SUPABASE_SERVICE_ROLE_KEY=your-supabase-service-role-key # Strictly server-side

# Google Gemini API
GEMINI_API_KEY=your-gemini-api-key # Strictly server-side

# Application Base URL
NEXT_PUBLIC_APP_URL=http://localhost:3000
```
