<div align="center">

<img src="https://capsule-render.vercel.app/api?type=waving&color=0:0F172A,50:2563EB,100:06B6D4&height=220&section=header&text=CampusFix&fontSize=65&fontColor=ffffff&fontAlignY=38&desc=Report%20it.%20Track%20it.%20Resolve%20it.&descAlignY=60&descSize=18" width="100%" alt="CampusFix" />

<img src="https://readme-typing-svg.demolab.com?font=Fira+Code&weight=600&size=21&duration=3000&pause=1000&color=38BDF8&center=true&vCenter=true&width=650&lines=Multi-Organisation+SaaS+Platform;AI-Assisted+Campus+Maintenance;Secure+Tenant-Isolated+Workflows;Building+Smarter+Campuses" alt="CampusFix features" />

[![Live Demo](https://img.shields.io/badge/Live-Visit%20CampusFix-06B6D4?style=for-the-badge)](https://campusfix-smart.netlify.app)
![Status](https://img.shields.io/badge/Status-Production%20Ready%20%7C%20Pilot-16A34A?style=for-the-badge)
![Release](https://img.shields.io/badge/Release-v1.0-2563EB?style=for-the-badge)
![Hackathon](https://img.shields.io/badge/SolveX-Hackathon%202026-blueviolet?style=for-the-badge)
![Team](https://img.shields.io/badge/Team-2%20Members-blue?style=for-the-badge)

[![Browser Regression](https://github.com/Aakash1106S/campusFix/actions/workflows/browser-regression.yml/badge.svg)](https://github.com/Aakash1106S/campusFix/actions/workflows/browser-regression.yml)
![Unit Tests](https://img.shields.io/badge/Unit%20Tests-74%20Passed-success)
![Browser Tests](https://img.shields.io/badge/Browser%20Tests-13%2F13-success)
![Dependency Audit](https://img.shields.io/badge/npm%20audit-0%20Reported%20Vulnerabilities-success)

**Real users. Real problems. Working solutions.**

[Live Application](https://campusfix-smart.netlify.app) · [Features](#-key-features) · [Architecture](#-system-architecture) · [Getting Started](#-getting-started) · [Release Status](#-release-status)

</div>

---

## 🌟 About CampusFix

**CampusFix** is a web-based, multi-organisation Software as a Service (SaaS) platform for campus infrastructure reporting and maintenance management. Originally developed for SolveX 2026 at Kalvium, it has evolved from a single-campus prototype into a publicly deployed platform designed to support multiple educational institutions with isolated data, organisation-specific administration and accountable maintenance workflows.

Students report infrastructure problems, administrators coordinate resolution, and platform owners manage institutional onboarding. Maintenance personnel are represented through assignment records rather than a separate authentication role.

> **Production release:** CampusFix is live and ready for controlled institutional pilots within its verified scope. Independent security review, complete final integration regression and hosted disaster recovery validation remain outstanding. Production readiness here does not imply enterprise certification or unrestricted institutional rollout.

## 💡 The Problem

Traditional campus maintenance depends on informal messages, verbal complaints and disconnected reporting channels. This creates duplicate reports, delayed assignments, limited visibility and unclear accountability.

## ⚡ Our Solution

CampusFix converts each complaint into a trackable ticket with an organisation, category, location, priority, status, assignment and resolution history. A shared platform allows institutions to manage their own operations without sharing complaint data with other organisations.

## ✨ Key Features

<table>
<tr><td width="50%" valign="top">

### 🎓 Student Portal
- Dedicated registration and login
- Organisation membership requests and enrolment
- Organisation switching for eligible memberships
- Report issues with private photo attachments
- Track complaint status and history
- Reopen eligible resolved complaints
- Manage personal and membership profile details
- Receive issue notifications

</td><td width="50%" valign="top">

### 🛠️ Organisation Administrator Portal
- Invitation-only administrator onboarding
- Review, prioritize and assign complaints
- Manage maintenance lifecycle and resolution notes
- Manage categories and campus locations
- Review student membership requests
- Manage enrolment tokens and administrator invitations
- View organisation analytics and duplicate groups
- Configure organisation preferences

</td></tr>
<tr><td width="50%" valign="top">

### 👑 Platform Owner Portal
- Review organisation applications
- Approve or reject institutional onboarding
- Invite the first organisation administrator
- Activate and manage organisation status
- View platform-level statistics and security events
- Govern institutional access independently of campus administration

</td><td width="50%" valign="top">

### 🤖 AI-Assisted Intelligence
- Advisory category and priority suggestions
- Similar complaint identification
- Duplicate detection and grouping assistance
- Organisation-scoped AI authorization
- Bounded requests and safe fallback behavior
- AI unavailable by default until configured and enabled
- Human administrators retain final control

</td></tr>
</table>

## 🏢 Multi-Organisation SaaS

CampusFix separates global user identity from organisation-specific membership and authorization. A user may participate in multiple organisations, subject to the relevant membership rules. Each institution manages its own complaints, categories, locations, settings and members.

```mermaid
flowchart TD
    P[CampusFix SaaS] --> O[Platform Owner]
    P --> A[Organisation A]
    P --> B[Organisation B]
    O --> G[Onboarding and governance]
    A --> AA[Organisation administrators]
    A --> AS[Students]
    A --> AD[Organisation A data]
    B --> BA[Organisation administrators]
    B --> BS[Students]
    B --> BD[Organisation B data]
```

Tenant boundaries are enforced through membership-aware authorization, database policies and scoped storage access, not merely through frontend filtering.

## 🧠 How It Works

```mermaid
flowchart TD
    A[Student submits complaint] --> B[Validate membership and issue details]
    B --> C[Create organisation-scoped ticket]
    C --> D{AI enabled and available?}
    D -->|Yes| E[Advisory classification and similarity analysis]
    D -->|No| F[Administrator review]
    E --> F
    F --> G{Review decision}
    G -->|Approve or acknowledge| H[Assign maintenance work]
    G -->|Reject| R[Record rejection]
    H --> I[Work in progress]
    I --> J[Resolve with notes or evidence]
    J --> K[Update history and notifications]
    K --> L{Eligible reopening?}
    L -->|Yes| F
    L -->|No| M[Resolution retained]
```

The diagram is a simplified workflow; permitted transitions are enforced by application and database rules.

## 🏗️ System Architecture

```mermaid
flowchart TB
    S[Student portal] --> N[Next.js application on Netlify]
    A[Administrator portal] --> N
    O[Platform owner portal] --> N
    N --> H[Server route handlers and authorization]
    N --> AU[Supabase Auth]
    H --> DB[PostgreSQL and tenant-aware RLS]
    H --> ST[Private Supabase Storage]
    H --> AI[Optional Gemini API]
    H --> EM[Email delivery]
    AU --> DB
    DB --> T[Organisation-scoped records and audit history]
```

### Technology Stack

| Layer | Technology |
|---|---|
| Frontend | Next.js App Router, React, TypeScript |
| Styling | Tailwind CSS, shadcn/ui |
| Backend | Next.js server components and route handlers |
| Database | Supabase PostgreSQL |
| Authentication | Supabase Auth |
| Authorization | Row-level security, membership checks, database RPCs |
| AI | Google Gemini API, optional advisory triage |
| Storage | Private Supabase Storage |
| Email | SMTP and application email delivery |
| Unit and integration tests | Vitest |
| Browser automation | Playwright |
| Local infrastructure | Docker, Supabase CLI |
| CI | GitHub Actions |
| Hosting | Netlify |

## 🗄️ Database Design

The application uses a relational schema covering identities, organisations, memberships, invitations, complaints, assignments, categories, locations, notifications, settings and security audit records.

```mermaid
erDiagram
    PROFILES ||--o{ ORGANISATION_MEMBERSHIPS : participates
    ORGANISATIONS ||--o{ ORGANISATION_MEMBERSHIPS : contains
    ORGANISATIONS ||--o{ ISSUES : owns
    ORGANISATIONS ||--o{ CATEGORIES : defines
    ORGANISATIONS ||--o{ CAMPUS_LOCATIONS : defines
    ORGANISATIONS ||--o{ ORGANISATION_ADMIN_INVITATIONS : issues
    PROFILES ||--o{ ISSUES : reports
    ISSUES ||--o{ ASSIGNMENTS : receives
    ISSUES ||--o{ ISSUE_UPDATES : records
```

This is a conceptual relationship diagram, not a complete physical schema. See the migration files for exact columns, constraints, triggers and policies.

## 🔐 Security Architecture

- Organisation-scoped row-level security and membership authorization.
- Separate platform owner and organisation administrator privileges.
- Email verification, password recovery and invitation-only administrator provisioning.
- Expiring, email-bound, single-use administrator invitation tokens.
- Restricted database grants and protected profile fields.
- Private attachment storage with tenant-aware access controls.
- Database-enforced issue identity and lifecycle rules.
- Rate limits, audit history and protected server-side credentials.
- Transactional authorization for AI operations.
- Explicit database permission reconciliation between the tested canonical schema and production for the inspected API roles.

These controls have been implemented and tested within documented scopes. They do not constitute an independent penetration test or security certification.

## 📂 Project Structure

```text
CampusFix/
├── .github/workflows/    # Automated verification
├── src/
│   ├── app/             # Pages and API route handlers
│   ├── components/      # Shared UI components
│   └── lib/             # Application services and utilities
├── supabase/
│   ├── migrations/      # Versioned database changes
│   ├── diagnostics/     # Database verification scripts
│   └── tests/           # Database fixtures
├── scripts/             # Operational and test utilities
├── tests/               # Unit, integration and browser tests
├── docs/                # Engineering documentation
├── .env.example         # Environment configuration template
└── README.md
```

## 🚀 Getting Started

### Prerequisites

- Node.js 22 (the verified CI environment uses 22.22.1)
- npm and Git
- Docker and Supabase CLI for isolated local database testing
- A dedicated development Supabase environment

### 1. Clone the repository

```bash
git clone https://github.com/Aakash1106S/campusFix.git
cd campusFix
npm ci
```

### 2. Configure the environment

```bash
cp .env.example .env.local
```

Populate the variables using your own development project. Common configuration includes:

| Variable | Purpose |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Public client key |
| `SUPABASE_SERVICE_ROLE_KEY` | Restricted server-only credential |
| `NEXT_PUBLIC_APP_URL` | Application base URL |
| `GEMINI_API_KEY` | Optional AI integration credential |

Consult `.env.example` and the deployment documentation for email configuration and other settings. Never commit `.env.local` or expose service-role, AI or SMTP secrets in browser code.

### 3. Configure the database

Read the [migration guide](supabase/migrations/README.md) and [production migration baseline](docs/PRODUCTION_MIGRATION_BASELINE.md) before applying any migrations.

Use an isolated local environment for development and migration rehearsals. The existing hosted database has a recovered historical baseline and a separately reconciled migration ledger. **Do not blindly run `supabase db push`, replay historical migrations against production or mark unverified historical versions as applied.** The legacy global administrator invitation migration is superseded for the production tenant baseline.

### 4. Start the application

```bash
npm run dev
```

Open the local URL displayed by Next.js, normally `http://localhost:3000`.

### 5. Validate changes

```bash
npx tsc --noEmit
npm run lint
npm test
npm run build
npm audit
```

For full integration and browser testing, use the documented disposable Supabase runner and resource guard. Never point test fixtures at production.

## 🧪 Quality & Testing

| Verification | Recorded result |
|---|---|
| TypeScript and lint | Passed |
| Unit tests | 74 passed across 13 files |
| Browser regression | 13/13 passed across 8 spec files |
| Dependency audit | 0 reported npm vulnerabilities |
| Production smoke checks | 15/15 user-confirmed |
| Public-schema effective permission comparison | No differences for inspected API roles |
| Historical recovery rehearsal | Passed after isolated corrections |
| Isolated database backup restoration | Passed within documented scope |
| Complete final integration regression | Pending |
| Independent security audit | Pending |
| Hosted disaster recovery exercise | Pending |

[Successful browser regression evidence](https://github.com/Aakash1106S/campusFix/actions/runs/47402533669) · [Production verification documentation](docs/PRODUCTION_MIGRATION_BASELINE.md)

Results reflect recorded verification runs, not a guarantee that every future commit or dependency remains secure. Production smoke checks were manually confirmed; database backup restoration did not establish full attachment-byte or external-service recovery.

## 🌐 Production Deployment

| Component | Environment |
|---|---|
| Web application | Netlify |
| Database and authentication | Hosted Supabase |
| Deployment branch | `main` |
| Private evidence | Supabase Storage |
| CI verification | GitHub Actions |

**Live application:** https://campusfix-smart.netlify.app

Production database changes require reviewed migrations, backups, isolated rehearsal and post-deployment verification. GitHub Actions browser tests use disposable local infrastructure rather than production credentials.

## 📈 Development Journey

| Milestone | Achievement |
|---|---|
| November 30, 2026 | SolveX hackathon: campus maintenance reporting concept |
| December 1–2 | Core application, lifecycle, authentication, UI redesign and initial deployment |
| December 2 | Recovery of partially initialized production database |
| December 3–4 | Multi-organisation architecture, tenant memberships, owner portal and onboarding |
| December 4–5 | Production tenant cutover, permission hardening, backup rehearsal and browser CI verification |
| Current release | Live v1.0 baseline for controlled institutional pilots |

## 📊 Expected Impact

| Objective | Intended benefit |
|---|---|
| Centralized reporting | Fewer fragmented complaints |
| Transparent ticket tracking | Better accountability |
| AI-assisted categorization | Easier administrative review |
| Duplicate identification | Less redundant maintenance work |
| Organisation isolation | Independent institutional operations |
| Analytics | Better maintenance planning |

These are intended benefits, not measured adoption or performance outcomes. Real-user feedback and pilot metrics will guide evaluation.

## 📚 Documentation

- [Production migration baseline](docs/PRODUCTION_MIGRATION_BASELINE.md)
- [Database migration guide](supabase/migrations/README.md)
- [Organisation onboarding](docs/ORGANISATION_ONBOARDING.md)
- [Tenant security model](docs/TENANT_SECURITY_MODEL.md)
- [Deployment guide](docs/DEPLOYMENT.md)
- [Testing guide](docs/TESTING.md)
- [Security audit status](docs/FINAL_SECURITY_AUDIT.md)

Historical checkpoint documents describe earlier development stages; consult the production baseline for the latest recorded migration and verification status.

## 🏆 SolveX Hackathon 2026

<div align="center">
<img src="https://capsule-render.vercel.app/api?type=rect&color=gradient&customColorList=0,2,4&height=100&section=header&text=Kalvium%20BuildReal&fontSize=30&fontColor=ffffff" width="100%" alt="Kalvium BuildReal" />

**Real users. Real problems. Working solutions.**

Built with ❤️ by a two-member team at Kalvium.

</div>

## 👥 Team

**CampusFix — Two-member development team**

Building technology that makes everyday campus life better.

## 🗺️ Future Roadmap

- [ ] Complete the final full integration regression and reconcile outdated test fixtures.
- [ ] Obtain an independent security assessment.
- [ ] Validate hosted disaster recovery, including attachment restoration and external configuration.
- [ ] Collect institutional pilot feedback and measure maintenance outcomes.
- [ ] Evaluate accessibility, performance and scalability under realistic workloads.

## 📌 Release Status

🟢 **Production Ready — Controlled Institutional Pilot**

CampusFix is publicly deployed, with its core multi-organisation workflows implemented, production smoke checks completed and automated browser regression passed. Further development will focus on real-user feedback, reliability and the outstanding assurance work before broad institutional adoption.

The v1.0 designation describes the current product milestone; it does not assert that a GitHub release tag has already been published.

---

<div align="center">

### 🌍 Building Smarter Campuses, One Issue at a Time.

[Visit CampusFix](https://campusfix-smart.netlify.app) · [GitHub Repository](https://github.com/Aakash1106S/campusFix)

<img src="https://capsule-render.vercel.app/api?type=waving&color=0:06B6D4,50:2563EB,100:0F172A&height=120&section=footer" width="100%" alt="CampusFix footer" />

**Last Updated: December 5, 2026**

</div>
