# CampusFix — Comprehensive Design System & Stitch Analysis

## 1. Design Origin & Inspection Overview

CampusFix's visual identity and user interface architecture are derived directly from the supplied **Stitch Design Suite** (`stitch_campusfix_infrastructure_management_platform.zip`), governed by the **"Civic Vanguard"** institutional design system specification (`civic_vanguard/DESIGN.md`).

The workspace has been thoroughly inspected, and all 13 core application mockups and their corresponding HTML/CSS implementations have been analyzed in depth.

---

## 2. Brand Identity & Visual Language ("Civic Vanguard")

The **Civic Vanguard** aesthetic balances mission-critical operational clarity with modern enterprise refinement. It rejects decorative clutter in favor of high-legibility typographic hierarchies, compartmentalized data cards, tactile interactive states, and an explicit, unambiguous status vocabulary.

### 2.1 Foundational Color Palette
The color scheme uses a high-contrast architectural palette:

```
+-------------------------------------------------------------------------------+
|                        CIVIC VANGUARD COLOR TOKENS                            |
+---------------------+-------------------+-------------------------------------+
| Token Name          | Hex Code          | Semantic Role                       |
+---------------------+-------------------+-------------------------------------+
| background / canvas | #F8FAFC / #F8F9FF | Utilitarian light base canvas       |
| surface             | #FFFFFF           | Elevated containers & card surfaces |
| surface-dim         | #F1F5F9 / #E5EEFF | Structural wells, sidebars, headers |
| on-surface (heavy)  | #090D1A / #0B1C30 | Heavy headline text & contrast      |
| on-surface-variant  | #45464D / #64748B | Secondary metadata, labels, icons   |
| primary             | #2563EB / #000000 | Primary interactive driver / action |
| primary-hover       | #1D4ED8           | Pressed / active button states      |
| secondary (cyan)    | #00687A / #06B6D4 | Telemetry accents, precision rings  |
| secondary-glow      | #57DFFE / #00F0FF | Active focus halos & live markers   |
| border-subtle       | #E2E8F0           | 1px container delineation borders   |
| border-strong       | #CBD5E1           | Interactive input & control borders |
+---------------------+-------------------+-------------------------------------+
```

### 2.2 Semantic Status Matrix
To ensure instantaneous visual triage, each issue state possesses a standardized color pairing:

```
+---------------+-----------------+------------------+------------------------------+
| Status        | Background Fill | Text / Icon Color| Dot Indicator Token          |
+---------------+-----------------+------------------+------------------------------+
| REPORTED      | #EFF6FF (Blue 50)| #1D4ED8 (Blue 700)| w-2 h-2 rounded-full bg-blue |
| ACKNOWLEDGED  | #F0FDF4 (Grn 50)| #15803D (Grn 700)| w-2 h-2 rounded-full bg-green|
| ASSIGNED      | #FAF5FF (Pur 50)| #7E22CE (Pur 700)| w-2 h-2 rounded-full bg-purp |
| IN_PROGRESS   | #FEFCE8 (Yel 50)| #A16207 (Yel 700)| w-2 h-2 rounded-full bg-amb  |
| RESOLVED      | #ECFDF5 (Emd 50)| #047857 (Emd 700)| w-2 h-2 rounded-full bg-emd  |
| REJECTED      | #FEF2F2 (Red 50)| #B91C1C (Red 700)| w-2 h-2 rounded-full bg-red  |
| REOPENED      | #FFF7ED (Org 50)| #C2410C (Org 700)| w-2 h-2 rounded-full bg-org  |
+---------------+-----------------+------------------+------------------------------+
```

### 2.3 Priority Spectrum
Priorities utilize prominent solid fills or high-contrast badges for instant cognitive parsing:
- **LOW:** `#F1F5F9` background, `#475569` text (Slate).
- **MEDIUM:** `#E0F2FE` background, `#0369A1` text (Sky Blue).
- **HIGH:** `#FEF3C7` background, `#D97706` text (Amber Warning).
- **URGENT:** `#FEE2E2` background, `#DC2626` text with subtle pulse (Emergency Crimson).

### 2.4 Typography & Numeric Alignment
- **Primary Font Family:** `Inter, sans-serif` across all viewports.
- **Display & Headlines:** Tight negative tracking (`-0.025em` to `-0.015em`) with bold (`700`) and semi-bold (`600`) weights.
- **Body Content:** Generous line height (`1.55` to `1.6`) for effortless readability during field incident triage.
- **Tabular Numerals:** Monospaced alignment (`font-variant-numeric: tabular-nums` or `font-mono`) enforced globally for ticket identifiers (`#CF-2026-1042`), room codes (`LAB-308`), SLA countdown timers, and coordinates.

### 2.5 Elevation, Shapes & Depth
- **Borders & Dividers:** Crisp 1px solid borders (`#E2E8F0`) defining data partitions instead of heavy drop shadows.
- **Card Containers:** `rounded-xl` (16px) or `rounded-2xl` (24px) for elevated cards and dashboards.
- **Action Buttons & Form Inputs:** `rounded-lg` (8px) with a standardized height of 40px to 44px for reliable touch targets.
- **Status & Priority Chips:** `rounded-full` pill geometry with internal 6px status dot.
- **Focus States:** High-visibility electric cyan focus ring (`ring-2 ring-[#06B6D4] ring-offset-2`).

---

## 3. Screen-by-Screen Deconstruction & Analysis

The Stitch design suite provides 13 screen templates. Below is the architectural analysis for each screen:

```
+------------------------------------------------------------------------------------+
| STITCH SCREEN SUITE REFERENCE                                                      |
+----+--------------------------------------------------+----------------------------+
| #  | Screen Template Directory                        | Primary Target Viewport    |
+----+--------------------------------------------------+----------------------------+
| 01 | campusfix_public_landing_page                    | Desktop / Tablet / Mobile  |
| 02 | campusfix_institutional_sso_login                | Desktop / Mobile Modal     |
| 03 | campusfix_institutional_registration_onboarding  | Desktop / Mobile Modal     |
| 04 | student_portal_dashboard                         | Desktop / Mobile           |
| 05 | student_portal_report_an_issue                   | Desktop / Mobile (Multi-st)|
| 06 | student_portal_issue_tracking_details            | Desktop / Mobile           |
| 07 | admin_command_center_operations_dashboard        | Desktop (1280px+)          |
| 08 | admin_issue_management_triage_queue              | Desktop (1280px+)          |
| 09 | admin_staff_dispatch_management                  | Desktop (1280px+)          |
| 10 | admin_ai_duplicate_review_triage_engine          | Desktop (1280px+)          |
| 11 | admin_gis_interactive_building_schematic_viewer  | Desktop (1280px+)          |
| 12 | admin_campus_analytics_executive_reports         | Desktop (1280px+)          |
| 13 | admin_audit_compliance_history                   | Desktop (1280px+)          |
+----+--------------------------------------------------+----------------------------+
```

### 3.1 Public Landing Page (`campusfix_public_landing_page`)
- **Key Elements:**
  - Header with CampusFix wordmark, institutional trust tag, navigation links, and primary CTA ("Report an Issue" & "Log In").
  - Hero section featuring the core value proposition, telemetry pill ("Autonomous Facilities Triage v4.2"), and interactive live demo window chrome.
  - 4-stage operational process cards: Report $\to$ AI Triage $\to$ Dispatch $\to$ Resolved.
  - High-performance institutional capabilities grid.
- **Implementation Strategy:** Server-rendered Next.js page (`app/page.tsx`) utilizing Tailwind CSS and lightweight SVG icons.

### 3.2 Authentication & Onboarding (`campusfix_institutional_sso_login` & `registration_onboarding`)
- **Key Elements:**
  - Split-screen layout: left branding hero showcasing campus infrastructure background, right credential form.
  - Institutional email input with university domain hint (`@university.edu`).
  - Role-selection toggle (Student vs Administrator).
- **Implementation Strategy:** Route group `app/(auth)/login` and `app/(auth)/register` with React Hook Form + Zod validation, backed by Supabase Auth SSR.

### 3.3 Student Portal Dashboard (`student_portal_dashboard`)
- **Key Elements:**
  - Resident greeting card ("Welcome back, Maya • North Campus").
  - Primary reporting quick-action banner ("Fast-track maintenance, hazard alerts, or repairs").
  - Active complaints summary counters (Active, In Review, Resolved).
  - Chronological list of user's submitted reports with status chips, ticket IDs, location tags, and "View Details" CTA.
- **Implementation Strategy:** Server Component (`app/(student)/dashboard/page.tsx`) with optimistic client filtering for quick category browsing.

### 3.4 Student Report Intake (`student_portal_report_an_issue`)
- **Key Elements:**
  - 3-Step Guided Form:
    - **Step 1:** Issue description, category selector pills, quick symptom shortcut buttons (e.g., "Elevator stuck", "Projector flicker", "Leaking faucet").
    - **Step 2:** Campus location cascading pickers (Campus Zone $\to$ Building $\to$ Floor $\to$ Room/Area).
    - **Step 3:** Multi-photo drag-and-drop upload zone, urgency selector, and final submit button.
- **Implementation Strategy:** Interactive multi-step form with React Hook Form, Zod schema validation, and immediate client-side preview for uploaded photos.

### 3.5 Student Issue Tracking & Detail (`student_portal_issue_tracking_details`)
- **Key Elements:**
  - Issue header with ticket number, live status badge, and SLA estimated resolution timer.
  - Horizontal progress stepper depicting the issue state machine.
  - Location breadcrumbs and original defect photographs.
  - Administrative resolution notes and "After" repair photo evidence.
  - Contextual action bar: "Reopen Issue" (with reason dialog) for resolved tickets.
- **Implementation Strategy:** Server-rendered dynamic route (`app/(student)/issues/[id]/page.tsx`) with real-time updates via Supabase subscription.

### 3.6 Admin Operations Command Center (`admin_command_center_operations_dashboard`)
- **Key Elements:**
  - Fixed 280px operational dark sidebar with telemetry indicators.
  - KPI Stat Bar: Open Tickets, Critical SLA Watchlist, In-Progress Work Orders, Today's Resolved Count.
  - Urgent Triage Queue displaying high-severity items requiring immediate action.
  - Quick-Dispatch Station for 1-click team dispatch.
- **Implementation Strategy:** Dedicated layout `app/(admin)/layout.tsx` and dashboard page `app/(admin)/dashboard/page.tsx`.

### 3.7 Admin Issue Management & Triage Queue (`admin_issue_management_triage_queue`)
- **Key Elements:**
  - High-density data table supporting multi-dimensional filtering (Status, Priority, Category, Building).
  - Search bar with instant ticket ID or keyword filtering.
  - Row actions: Change Status, Assign Department, View AI Summary, Link Duplicate.
  - Batch operations: Bulk acknowledge, bulk export (CSV).
- **Implementation Strategy:** TanStack Table / shadcn/ui DataTable component with server-side pagination and URL search param state synchronization.

### 3.8 Admin AI Duplicate Review & Triage Engine (`admin_ai_duplicate_review_triage_engine`)
- **Key Elements:**
  - Split-pane side-by-side comparison: Primary Incident vs Proposed Duplicate.
  - Similarity telemetry breakdown: Location match percentage, semantic description similarity score, and timestamp proximity.
  - Administrative decision controls: "Confirm Grouping into Master Incident" vs "Dismiss as Separate Issue".
- **Implementation Strategy:** Dedicated route `app/(admin)/duplicates/page.tsx` pulling candidate pairs from the `issue_groups` and `issue_group_members` tables.

### 3.9 Admin Staff & Department Dispatch (`admin_staff_dispatch_management`)
- **Key Elements:**
  - Department workload breakdown cards (Electrical, Plumbing, HVAC, IT, Custodial).
  - Dispatch modal: Select department or enter external responsible technician contact.
  - Real-time work order status distribution.
- **Reconciliation Note:** This screen is reconciled with our strict 2-role architecture (see Section 4.1).

### 3.10 Admin GIS & Building Schematic Viewer (`admin_gis_interactive_building_schematic_viewer`)
- **Key Elements:**
  - Building schematic floorplan viewer with interactive room pins and status indicators.
  - Building / Floor selector tabs.
  - Inspector side-drawer showing active tickets for the selected room or area.
- **Reconciliation Note:** Replaced with an interactive SVG schematic viewer (see Section 4.2).

### 3.11 Admin Campus Analytics (`admin_campus_analytics_executive_reports`)
- **Key Elements:**
  - Incident volume trend line chart over time (7D, 30D, 90D).
  - Resolution velocity bar chart comparing departments.
  - Category root-cause breakdown pie chart.
  - Chronic outage heatmap across campus buildings.
- **Implementation Strategy:** Built using **Recharts** wrapped in shadcn/ui Card components with dynamic date-range filters.

### 3.12 Admin Audit & Compliance History (`admin_audit_compliance_history`)
- **Key Elements:**
  - Chronological activity ledger logging all status changes, assignments, and notes.
  - Filter by actor (Student, Administrator, System AI), date range, and ticket ID.
  - Export audit log as CSV or PDF report.
- **Implementation Strategy:** Backed by the immutable `issue_updates` table.

---

## 4. Design Reconciliation & Recommended Simplifications

To ensure production stability, performance, and strict fidelity to requirements, the following visual and architectural simplifications are recommended:

```
+-------------------------------------------------------------------------------------------+
|                          DESIGN RECONCILIATION & SIMPLIFICATIONS                          |
+--------------------------+------------------------------+---------------------------------+
| Stitch Mockup Feature    | Identified Issue             | Recommended Architectural Fix   |
+--------------------------+------------------------------+---------------------------------+
| Independent Staff Portal | Violates the strict 2-role   | Maintain ONLY Student and Admin |
| & Technician Login       | requirement (Section 2 PRD). | roles. Admins assign tickets to |
|                          |                              | departments or external contacts|
|                          |                              | directly from the admin console.|
+--------------------------+------------------------------+---------------------------------+
| Proprietary CAD/GIS Map  | Unimplementable without heavy| Implement an interactive SVG    |
| Vector Engine            | third-party GIS runtimes     | Campus Floorplan & Room Grid    |
|                          | and complex CAD files.       | with clickable pinned zones.    |
+--------------------------+------------------------------+---------------------------------+
| "Cryptographic Vault /   | Cosmetic blockchain gimmick  | Use standard PostgreSQL audit   |
| SHA-256 Ledger" Badges   | that adds zero real security | table (`issue_updates`) with     |
| in Audit Log             | for campus maintenance.      | timestamped actor IDs and diffs.|
+--------------------------+------------------------------+---------------------------------+
| Enterprise SAML SSO      | Requires institutional IdP   | Supabase Auth with university   |
| Multi-Federation Gate    | integration credentials not  | domain validation, ready for    |
|                          | present in standard setups.  | production SSO configuration.   |
+--------------------------+------------------------------+---------------------------------+
```

### 4.1 Strict Two-Role Adherence
The Stitch designs include a screen for `admin_staff_dispatch_management` with cards suggesting field workers might log in. **Per the user's explicit instructions, no third role (staff or faculty) shall be created.**
- Instead, Administrators retain full control over assignments:
  - An Admin selects an issue and assigns it to an internal maintenance department (e.g., "Plumbing Maintenance Unit") or specifies a responsible technician's name and contact number.
  - Progress updates and resolution entries are managed directly by Administrators.

### 4.2 Practical Schematic Floorplan
The Stitch GIS screen envisions dynamic CAD vector layers. We will deliver a responsive, performant, SVG-based Campus Floorplan Viewer:
- Administrators can select a Building and Floor.
- An interactive SVG map renders room zones (e.g., "Lab 308", "Lecture Hall A", "Restrooms").
- Pins highlight rooms with open or urgent issues, with a slide-out drawer displaying ticket details.

---

## 5. UI Component Library Mapping (shadcn/ui + Tailwind)

To preserve visual fidelity to Stitch while maintaining clean, maintainable code, all components map to **shadcn/ui** primitives styled with Civic Vanguard tokens:

| Stitch Component | shadcn/ui Primitive | Customization / Token Styling |
| :--- | :--- | :--- |
| **Sidebar Navigation** | Custom `Sidebar` | 280px fixed width, dark `#090D1A` background, cyan telemetry indicators, collapsible on tablet. |
| **Data Tables** | `Table`, `DataTable` | Tabular numbers, 1px `#E2E8F0` borders, sticky header, pill status chips. |
| **Status & Priority Chips** | `Badge` | Pill radius (`rounded-full`), 50-level background, 700-level text, 6px status dot. |
| **Action Buttons** | `Button` | Primary: `#2563EB` solid with active translate; Secondary: Outline with `#06B6D4` hover accent. |
| **Modal & Triage Drawers**| `Dialog`, `Sheet` | High-elevation overlay, rounded-xl surface container, cyan focus borders. |
| **Form Inputs & Selects** | `Input`, `Select`, `Textarea` | Standardized 42px height, `#CBD5E1` border, electric cyan focus ring (`#06B6D4`). |
| **Analytics Charts** | `Card` + Recharts | Responsive containers, custom tooltips with Civic Vanguard dark surfaces and cyan metrics. |
| **Image Upload Zone** | Custom `Dropzone` | Dashed `#CBD5E1` border, hover cyan illumination, thumbnail previews with removal triggers. |

---

## 6. Responsive Viewport Strategy

CampusFix is engineered to provide equal utility across all device form factors:

```
+-----------------------------------------------------------------------------------+
|                            RESPONSIVE VIEWPORT MATRIX                             |
+-------------------+--------------------+------------------------------------------+
| Device Category   | Viewport Range     | Layout Behavior                          |
+-------------------+--------------------+------------------------------------------+
| Desktop Console   | 1280px and above   | 12-column grid, permanent 280px sidebar, |
|                   |                    | multi-pane triage queue and telemetry.   |
+-------------------+--------------------+------------------------------------------+
| Tablet Field View | 768px to 1279px    | 8-column layout, sidebar collapses into  |
|                   |                    | slide-out drawer, high-density tables    |
|                   |                    | gain horizontal scroll affordance.       |
+-------------------+--------------------+------------------------------------------+
| Mobile Smartphone | Below 768px        | Single-column stacked cards, bottom      |
|                   |                    | sticky action navigation bar, 48px+ tap  |
|                   |                    | targets for easy one-handed field reporting|
+-------------------+--------------------+------------------------------------------+
```
