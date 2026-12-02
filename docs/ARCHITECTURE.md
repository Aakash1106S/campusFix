# CampusFix — Technical Architecture Specification

## 1. System Overview & Architectural Paradigm

CampusFix is engineered as a modern, unified, full-stack web application powered by **Next.js App Router** with **TypeScript**, backed by **Supabase** (PostgreSQL, Auth, Storage) and augmented by the **Google Gemini API** (`@google/genai`).

Rather than adopting a fragmented multi-repo or separate Node.js/Express backend, CampusFix employs a **Unified Full-Stack Architecture** within Next.js. This architecture delivers:
1. **Zero CORS Friction:** Frontend and backend run on the same origin.
2. **Unified TypeScript Type Safety:** Database schemas, API contracts, and form validation share identical TypeScript types.
3. **High Performance:** Initial dashboard loads are rendered on the server (Server Components) with zero client bundle overhead for static views.
4. **Bank-Grade Security:** Sensitive API keys (`GEMINI_API_KEY`, `SUPABASE_SERVICE_ROLE_KEY`) are kept strictly on the server and are physically inaccessible to the client browser.

```mermaid
flowchart TD
    subgraph Client["Client Browser / Mobile PWA"]
        A["Student / Admin Browser"]
    end

    subgraph Vercel["Next.js App Router (Vercel)"]
        B["Next.js Edge Middleware<br/>(Session & Role Guard)"]
        C["Server Components<br/>(Dashboard, Issues, Analytics)"]
        D["Route Handlers / Actions<br/>(API Endpoints, Mutations)"]
        E["Gemini AI Service<br/>(@google/genai SDK)"]
    end

    subgraph Supabase["Supabase Cloud Infrastructure"]
        F["Supabase Auth<br/>(JWT, Cookies, Roles)"]
        G["PostgreSQL Database<br/>(Tables, Views, Triggers, RLS)"]
        H["Private Storage Bucket<br/>(Encrypted Issue Photos)"]
    end

    subgraph GoogleAI["Google Cloud"]
        I["Google Gemini 1.5 / 2.0 Flash<br/>(Structured JSON Triage)"]
    end

    A -->|"HTTPS / Cookie"| B
    B --> C
    B --> D
    C -->|"Authenticated SQL via RLS"| G
    D -->|"Admin Actions / Updates"| G
    D -->|"Private Upload / Signed URLs"| H
    D -->|"Prompt & Schema"| E
    E -->|"Secure API Call"| I
    A -->|"Supabase Realtime Websocket"| G
```

---

## 2. Technology Stack & Key Libraries

```
+-----------------------------------------------------------------------------------------+
|                                    TECHNOLOGY STACK                                     |
+----------------------+---------------------------+--------------------------------------+
| Layer                | Technology                | Purpose / Justification              |
+----------------------+---------------------------+--------------------------------------+
| Framework            | Next.js App Router (TS)   | Unified full-stack, SSR, Server Comp.|
| Language             | TypeScript (Strict)       | End-to-end type safety & contracts   |
| Styling & UI         | Tailwind CSS + shadcn/ui  | Civic Vanguard design system tokens  |
| Database             | Supabase PostgreSQL       | Relational integrity, triggers, RLS  |
| Authentication       | Supabase Auth (@supabase/ssr)| Secure HTTP-only cookies & sessions|
| Client Key           | Publishable / Anon Key    | NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY |
| Server Key           | Service Role Key          | SUPABASE_SERVICE_ROLE_KEY (Server-only)|
| Private File Storage | Supabase Storage          | Encrypted image storage & signed URLs|
| AI Engine            | Google Gemini API         | Official @google/genai SDK           |
| Validation           | Zod                       | Runtime schema validation            |
| Form Management      | React Hook Form           | Multi-step high-performance forms    |
| Data Visualization   | Recharts                  | Campus infrastructure analytics      |
| Testing              | Vitest & Playwright       | Unit, integration & E2E test suites  |
| Hosting & CI/CD      | Vercel & GitHub Actions   | Global edge deployment & auto-tests  |
+----------------------+---------------------------+--------------------------------------+
```

---

## 3. Client vs. Server Boundary Strategy

Next.js App Router establishes a clear separation between server execution and client interactivity:

```
+-----------------------------------------------------------------------------------------+
|                              CLIENT VS. SERVER BOUNDARIES                               |
+------------------------------------+----------------------------------------------------+
| Server Components (Default)        | Client Components ('use client')                   |
+------------------------------------+----------------------------------------------------+
| • Layout shells and persistent nav | • Interactive multi-step issue reporting form      |
| • Dashboard data pre-fetching      | • Real-time notification bell dropdown             |
| • Issue detail pages and history   | • Dynamic filter pills, search bars, pagination    |
| • Secure API key operations        | • Image cropping and local file dropzones          |
| • Initial analytics metric queries | • Modal dialogs, triage drawers, confirmation alerts|
| • Database queries via RLS client  | • Recharts interactive charts with tooltip hover   |
+------------------------------------+----------------------------------------------------+
```

### 3.1 Authentication Session Flow
1. User logs in with email and password via `/app/(auth)/login`.
2. Supabase Auth validates credentials and returns a secure JWT stored in HTTP-only cookies using `@supabase/ssr`.
3. Every incoming HTTP request passes through `middleware.ts`:
   - Refreshes expiring session tokens.
   - Extracts user profile and role (`STUDENT` vs `ADMIN`).
   - Restricts `/app/(admin)/*` exclusively to users with `role = 'ADMIN'`.
   - Restricts `/app/(student)/*` exclusively to authenticated users.
   - Redirects unauthenticated requests to `/login`.

---

## 4. Artificial Intelligence Architecture (Google Gemini)

All interactions with Google Gemini take place strictly on the server inside isolated Route Handlers (`app/api/ai/*`) or dedicated service functions (`src/lib/gemini/*`).

```mermaid
sequenceDiagram
    autonumber
    actor Student
    participant Client as Next.js Client Form
    participant Server as Route Handler (/api/issues)
    participant Gemini as Gemini API (@google/genai)
    participant DB as Supabase PostgreSQL

    Student->>Client: Submit Issue (Title, Description, Location, Photo)
    Client->>Server: POST /api/issues with validated Zod payload
    Server->>DB: INSERT into issues (Status: REPORTED, Ticket: CF-2026-XXXX)
    
    rect rgb(240, 248, 255)
        Note over Server,Gemini: Asynchronous AI Triage Pipeline
        Server->>Gemini: Prompt with Title, Description, Location & Structured JSON Schema
        alt Gemini Response Success
            Gemini-->>Server: JSON { category, priority, summary, suggested_dept, duplicate_hint }
            Server->>DB: UPDATE issues with AI suggestions & ai_status = 'COMPLETED'
        else Gemini Network/Quota Failure
            Server->>DB: UPDATE issues with ai_status = 'UNAVAILABLE' (Graceful Fallback)
        end
    end

    Server-->>Client: 201 Created with Issue Details & Ticket Number
    Client-->>Student: Display Success Modal with Ticket Tracking Link
```

### 4.1 Structured Output Enforcement
The server passes a strict JSON schema to the Gemini API using `responseSchema`:

```typescript
export const GeminiTriageResponseSchema = z.object({
  suggested_category: z.enum([
    'ELECTRICAL',
    'PLUMBING',
    'NETWORK',
    'CLASSROOM_EQUIPMENT',
    'FURNITURE',
    'SANITATION',
    'WATER_SUPPLY',
    'OTHER',
  ]),
  suggested_priority: z.enum(['LOW', 'MEDIUM', 'HIGH', 'URGENT']),
  executive_summary: z.string().max(200),
  suggested_department: z.string(),
  reasoning: z.string().max(300),
});
```

### 4.2 Graceful Degradation & Fallback Strategy
If the Gemini API key is missing, rate-limited (HTTP 429), or times out:
1. The student's complaint is still saved immediately to the database.
2. The issue's `ai_status` column is set to `'UNAVAILABLE'`.
3. The Admin dashboard displays a manual triage badge instead of AI recommendations.
4. An automated retry button in the Admin console allows administrators to re-run AI triage on demand once service resumes.

### 4.3 Duplicate Incident Detection Engine
When a new report is filed:
1. The system queries recent open issues (past 7 days) within the same building or campus zone.
2. If potential candidates exist, a compact prompt with the candidate summaries is evaluated by Gemini to identify semantic overlap.
3. If similarity exceeds an 80% threshold, an entry is inserted into `issue_groups` with status `'PROPOSED'`.
4. The administrator is presented with a side-by-side comparison in the **AI Duplicate Review Console** to confirm or dismiss the grouping.
5. **Zero automated merges occur:** Human administrative approval is strictly required.

---

## 5. Storage Architecture & Secure Asset Pipeline

Photographs of campus defects often contain identifiable student details, faculty classrooms, or institutional security vulnerabilities. Therefore, public storage buckets are prohibited.

```mermaid
flowchart LR
    A["User submits image file (PNG/JPG < 5MB)"] --> B["Client validates size & MIME type"]
    B --> C["Upload via Supabase Storage Client<br/>(Authenticated session)"]
    C --> D["Stored in private bucket 'issue-attachments'<br/>Path: issues/{issue_id}/{uuid}.webp"]
    D --> E["Database records relative file path"]
    E --> F["Client requests viewing image"]
    F --> G["Server generates 60-min Signed URL via RLS check"]
    G --> H["Render image via Next.js <Image />"]
```

---

## 6. Proposed Project Directory Structure

```text
CampusFix/
├── .github/
│   └── workflows/
│       ├── test.yml            # CI test runner (Vitest & Playwright)
│       └── deploy.yml          # Vercel deployment verification
├── docs/
│   ├── REQUIREMENTS.md         # Product requirements document
│   ├── DESIGN_ANALYSIS.md      # Stitch design inspection & system specs
│   ├── ARCHITECTURE.md         # Technical architecture & boundaries
│   ├── DATABASE_DESIGN.md      # PostgreSQL schema, RLS & migration plan
│   └── IMPLEMENTATION_PLAN.md  # Phased, testable development roadmap
├── AGENTS.md                   # Agent & engineering operating guidelines
├── stitch_reference/           # Extracted reference designs from Stitch
├── public/
│   ├── favicon.ico
│   └── images/
├── src/
│   ├── app/
│   │   ├── (auth)/
│   │   │   ├── login/
│   │   │   │   └── page.tsx    # Institutional SSO & credentials login
│   │   │   └── register/
│   │   │       └── page.tsx    # Student onboarding registration
│   │   ├── (student)/
│   │   │   ├── layout.tsx      # Student portal layout & topbar
│   │   │   ├── dashboard/
│   │   │   │   └── page.tsx    # Student home overview
│   │   │   ├── report/
│   │   │   │   └── page.tsx    # 3-Step issue intake form
│   │   │   ├── my-reports/
│   │   │   │   └── page.tsx    # Filterable list of student's reports
│   │   │   ├── issues/
│   │   │   │   └── [id]/
│   │   │   │       └── page.tsx# Issue tracking details & timeline
│   │   │   └── profile/
│   │   │       └── page.tsx    # Student profile management
│   │   ├── (admin)/
│   │   │   ├── layout.tsx      # Fixed 280px operational dark sidebar
│   │   │   ├── dashboard/
│   │   │   │   └── page.tsx    # Operations command center & KPIs
│   │   │   ├── issues/
│   │   │   │   ├── page.tsx    # Master triage queue & data table
│   │   │   │   └── [id]/
│   │   │   │       └── page.tsx# Detailed admin issue manager
│   │   │   ├── duplicates/
│   │   │   │   └── page.tsx    # AI duplicate review & grouping
│   │   │   ├── dispatch/
│   │   │   │   └── page.tsx    # Department & assignee management
│   │   │   ├── schematics/
│   │   │   │   └── page.tsx    # Interactive campus & floorplan viewer
│   │   │   ├── analytics/
│   │   │   │   └── page.tsx    # Executive reports & Recharts metrics
│   │   │   ├── audit/
│   │   │   │   └── page.tsx    # Immutable compliance ledger
│   │   │   └── settings/
│   │   │       └── page.tsx    # User administration & system config
│   │   ├── api/
│   │   │   ├── ai/
│   │   │   │   ├── triage/
│   │   │   │   │   └── route.ts# Gemini issue classification endpoint
│   │   │   │   └── duplicates/
│   │   │   │       └── route.ts# Gemini duplicate clustering engine
│   │   │   ├── issues/
│   │   │   │   ├── route.ts    # List & create issues
│   │   │   │   └── [id]/
│   │   │   │       ├── route.ts# Read, update, assign issue
│   │   │   │       ├── reopen/
│   │   │   │       │   └── route.ts # Student reopen handler
│   │   │   │       └── updates/# Add note / resolution evidence
│   │   │   │           └── route.ts
│   │   │   └── upload/
│   │   │       └── signed-url/
│   │   │           └── route.ts# Generate signed upload/view URLs
│   │   ├── layout.tsx          # Root HTML shell, fonts & providers
│   │   ├── page.tsx            # Public landing page
│   │   └── globals.css         # Tailwind & Civic Vanguard CSS variables
│   ├── components/
│   │   ├── ui/                 # shadcn/ui base primitives (Button, Table, etc.)
│   │   ├── shared/             # StatusBadge, PriorityBadge, TicketNumber, PhotoViewer
│   │   ├── student/            # MultiStepReportForm, IssueTrackerTimeline
│   │   └── admin/              # TriageDataTable, DuplicateComparePane, SchematicFloorplan
│   ├── hooks/                  # Custom React hooks (useNotifications, useDebounce)
│   ├── lib/
│   │   ├── supabase/
│   │   │   ├── client.ts       # Browser Supabase client
│   │   │   ├── server.ts       # Server-side Supabase client (@supabase/ssr)
│   │   │   ├── middleware.ts   # Edge session management
│   │   │   └── admin.ts        # Privileged admin client for system routines
│   │   ├── gemini/
│   │   │   ├── client.ts       # Google Gen AI SDK client
│   │   │   ├── prompts.ts      # Structured prompt templates
│   │   │   └── schemas.ts      # JSON response schemas
│   │   ├── validations/        # Zod schemas for auth, issues, updates
│   │   └── utils.ts            # Formatting, class merging (cn), ticket formatting
│   └── types/
│       ├── database.types.ts   # Auto-generated Supabase TypeScript definitions
│       └── app.types.ts        # Application domain models & enums
├── supabase/
│   ├── migrations/             # Versioned SQL migrations
│   │   ├── 20261130000001_initial_schema.sql
│   │   ├── 20261130000002_triggers_and_functions.sql
│   │   └── 20261130000003_rls_policies.sql
│   └── seed.sql                # Demo users, test issues, and mock audit history
├── tests/
│   ├── unit/                   # Vitest unit tests (Zod validation, ticket generator)
│   ├── integration/            # Vitest API integration tests
│   └── e2e/                    # Playwright browser end-to-end user journeys
├── components.json             # shadcn/ui configuration
├── next.config.mjs             # Next.js configuration
├── package.json                # Dependencies and scripts
├── playwright.config.ts        # Playwright test configuration
├── postcss.config.mjs          # PostCSS configuration
├── tailwind.config.ts          # Tailwind CSS with Civic Vanguard color tokens
├── tsconfig.json               # TypeScript configuration
└── vitest.config.ts            # Vitest unit test configuration
```
