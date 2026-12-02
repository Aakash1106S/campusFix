# CampusFix — Product Requirements Document (PRD)

**Product Name:** CampusFix  
**Tagline:** *Report it. Track it. Fix it.*  
**System Classification:** Production-Ready Smart Campus Infrastructure Issue Reporting & Management SaaS Platform  
**Target Environment:** Educational Institutions, University Campuses, Facility Management Operations  

---

## 1. Executive Summary & Product Vision

Campus maintenance in educational institutions has historically suffered from broken communication channels, untracked verbal or informal chat complaints, duplicate reporting, lack of accountability, and delayed resolutions. 

**CampusFix** transforms campus facilities management into a centralized, transparent, and AI-accelerated operational platform. It connects students directly with facility administrators through an intuitive reporting workflow, automated intelligence triage powered by Google Gemini, clear administrative oversight, and verifiable resolution tracking.

---

## 2. Strict User Roles & Permissions

The application enforces **exactly two** authenticated application roles. To maintain strict architectural simplicity, prevent access confusion, and adhere to administrative guidelines, **no additional roles** (such as maintenance staff, technicians, faculty, or department heads) are defined as independent application roles.

```
+--------------------------------------------------------------------------+
|                            APPLICATION ROLES                             |
+------------------------------------+-------------------------------------+
|              STUDENT               |                ADMIN                |
+------------------------------------+-------------------------------------+
| • Register with institutional email | • Full campus-wide management       |
| • Authenticate securely             | • Comprehensive triage queue        |
| • Submit infrastructure complaints  | • Review & override AI insights     |
| • Upload photographic evidence      | • Manage priorities and statuses    |
| • Track submitted report statuses   | • Assign departments & personnel    |
| • View complete audit resolution    | • Group & review duplicate reports  |
| • Reopen eligible resolved reports  | • Add resolution notes & photos     |
| • Manage personal profile info      | • Campus-wide analytics & audit     |
| • Receive instant notifications     | • User administration & permissions |
+------------------------------------+-------------------------------------+
```

### 2.1 The Student Role
- **Access Scope:** Strictly limited to self-reported complaints, personal notifications, and public institutional announcements.
- **Capabilities:**
  1. Create new issue tickets with detailed locations (building, floor, room) and photo uploads.
  2. View live status transitions, assigned departments, and estimated resolution timelines for their own tickets.
  3. Receive in-app notifications upon status transitions, administrative notes, or resolution confirmation.
  4. Exercise a 7-day "Reopen" window on resolved issues if an infrastructure defect persists or resolution is defective.
  5. Update personal profile information (name, phone number, campus affiliation).

### 2.2 The Administrator Role
- **Access Scope:** Complete administrative oversight of all campus zones, buildings, complaints, departments, and user records.
- **Capabilities:**
  1. Access the Facilities Operations Command Center and Triage Queue.
  2. Review, accept, or override Gemini-generated AI suggestions (category, priority, summary, assigned department).
  3. Transition issues across standard lifecycle stages (`REPORTED` $\to$ `ACKNOWLEDGED` $\to$ `ASSIGNED` $\to$ `IN_PROGRESS` $\to$ `RESOLVED` / `REJECTED` / `REOPENED`).
  4. Dispatch and assign tickets to campus maintenance departments (e.g., Electrical, Plumbing, HVAC) or named responsible persons without requiring those assignees to log into the application.
  5. Inspect AI-flagged duplicate or clustered incidents and confirm grouping into master issue clusters.
  6. Document work order progress with internal administrative notes and upload final photographic resolution evidence.
  7. Access high-level analytics, SLA compliance metrics, and immutable chronological audit logs.
  8. Administer user accounts and manage user status.

---

## 3. Standardized Taxonomies & Controlled Vocabularies

To eliminate ambiguity across students, administrative staff, and AI classifiers, CampusFix defines rigid enumerations for all issue categories, priorities, and statuses.

### 3.1 Issue Categories
Every report is classified into one of the following eight categories:

| Category Code | Display Name | Typical Scope |
| :--- | :--- | :--- |
| `ELECTRICAL` | Electrical | Power outages, flickering lights, exposed wiring, faulty breakers, broken switchboards, generator faults. |
| `PLUMBING` | Plumbing | Leaking pipes, clogged drains, toilet malfunctions, dripping faucets, sewage backup. |
| `NETWORK` | Network & Connectivity | Wi-Fi dead zones, dropped Ethernet ports, router faults, campus network latency in labs. |
| `CLASSROOM_EQUIPMENT` | Classroom Equipment | Broken projectors, smart podium failures, microphone/AV defects, motorized screens, document cameras. |
| `FURNITURE` | Furniture & Fixtures | Broken desks, ergonomic chair damage, detached whiteboards, broken door hinges, damaged window blinds. |
| `SANITATION` | Sanitation & Waste | Overflowing trash receptacles, uncleaned restrooms, pest sightings, biological hazards, littering. |
| `WATER_SUPPLY` | Water Supply | Complete water outage, low water pressure, broken water coolers/RO dispensers, contaminated water. |
| `OTHER` | Other Infrastructure | Structural wall damage, ceiling cracks, pathway potholes, lock/key issues, general campus hazards. |

### 3.2 Issue Priorities
Priority is determined based on hazard level, operational disruption, and campus safety:

| Priority | Criteria | SLA Target |
| :--- | :--- | :--- |
| `LOW` | Cosmetic flaws, minor wear and tear, non-disruptive defects in non-critical areas. | 72–120 Hours |
| `MEDIUM` | Standard operational defects affecting comfort or individual study areas without safety risk. | 24–48 Hours |
| `HIGH` | Disrupted classroom learning, malfunctioning laboratory equipment, localized water or power outages. | 8–12 Hours |
| `URGENT` | Immediate safety hazard (exposed high-voltage line, major water flood, server room outage, structural hazard). | < 2 Hours |

### 3.3 Issue Status Lifecycle
The lifecycle enforces strict state machine rules with full audit history tracking:

```
[ REPORTED ] ──> [ ACKNOWLEDGED ] ──> [ ASSIGNED ] ──> [ IN_PROGRESS ] ──> [ RESOLVED ]
     │                  │                                                    │
     └───> [ REJECTED ] <┘                                                    └───> [ REOPENED ]
                                                                                   │
                                                                                   └──> (Back to In Progress)
```

1. **`REPORTED`**: The ticket has been submitted by the student and queued for administrative review. AI triage metadata has been attached.
2. **`ACKNOWLEDGED`**: An administrator has reviewed the ticket and confirmed it as a valid campus maintenance item.
3. **`ASSIGNED`**: The issue has been assigned to a maintenance department or a designated responsible field technician.
4. **`IN_PROGRESS`**: Maintenance personnel have commenced repair work on site.
5. **`RESOLVED`**: Work is completed, verified by the administrator, documented with resolution notes, and optionally backed by completion photographs.
6. **`REJECTED`**: The report was deemed invalid, duplicate (without grouping), out of campus jurisdiction, or non-actionable, with a mandatory rejection reason recorded.
7. **`REOPENED`**: The student reporter contested the resolution within the eligible window (e.g. 7 days), citing continued failure or inadequate repair.

---

## 4. End-to-End Operational Workflow

The operational flow ensures speed, clarity, and accountability at every touchpoint:

```
+---------------------------------------------------------------------------------------------------+
|                                  CAMPUSFIX OPERATIONAL PIPELINE                                   |
+---------------------------------------------------------------------------------------------------+
| 1. Student Submission                                                                             |
|    - Student enters issue title, description, building, floor, room number, and photos.           |
|    - System creates record, assigns unique ticket number (e.g., CF-2026-1042).                   |
+---------------------------------------------------------------------------------------------------+
| 2. Server-Side AI Triage (Google Gemini)                                                          |
|    - Evaluates description and images.                                                            |
|    - Suggests category, priority rating, 1-sentence executive summary, and target department.   |
|    - Scans active open reports in same zone for potential duplicates.                             |
+---------------------------------------------------------------------------------------------------+
| 3. Administrator Review & Triage                                                                  |
|    - Administrator sees incoming ticket on Command Center queue with AI badge suggestions.        |
|    - Admin verifies or modifies category/priority, approves intake, and transitions to           |
|      ACKNOWLEDGED.                                                                                |
+---------------------------------------------------------------------------------------------------+
| 4. Dispatch & Assignment                                                                          |
|    - Admin assigns the work order to an internal department (e.g., "HVAC Services") or            |
|      responsible individual (e.g., "Rajesh Kumar - Senior Electrician").                          |
|    - Status automatically transitions to ASSIGNED.                                                |
+---------------------------------------------------------------------------------------------------+
| 5. Execution & Status Updates                                                                     |
|    - Field status transitions to IN_PROGRESS. Status changes and progress notes log to history.   |
|    - Student receives notification of active work.                                                |
+---------------------------------------------------------------------------------------------------+
| 6. Resolution & Evidence Submission                                                              |
|    - Admin documents work completion, inputs resolution notes, and uploads "After" repair photo. |
|    - Status transitions to RESOLVED; resolution timestamp recorded.                               |
+---------------------------------------------------------------------------------------------------+
| 7. Student Notification & Verification                                                            |
|    - Student receives instant notification. Can view resolution evidence on ticket details.       |
|    - If problem persists, student may trigger "Reopen Ticket" with justification within 7 days.   |
+---------------------------------------------------------------------------------------------------+
```

---

## 5. Artificial Intelligence Requirements (Google Gemini)

AI integration is implemented via the official **Google Gen AI SDK** (`@google/genai`) and strictly confined to server-side Route Handlers.

### 5.1 Required AI Capabilities
1. **Automated Categorization:** Classify raw complaint text into one of the 8 canonical categories.
2. **Priority Assessment:** Recommend priority (`LOW`, `MEDIUM`, `HIGH`, `URGENT`) based on hazard severity and operational disruption keywords.
3. **Executive Summary:** Generate a crisp 1–2 sentence summary for rapid triage in high-density administrative tables.
4. **Target Department Recommendation:** Map the issue to an appropriate university department (e.g., Electrical Maintenance, Plumbing Works, Campus IT, Grounds & Housekeeping).
5. **Duplicate Incident Detection:** Compare incoming tickets against open tickets in the same building or vicinity. Compute similarity score and surface potential duplicates to administrators.

### 5.2 AI Guardrails & Administrative Autonomy
- **Strictly Advisory:** AI outputs populate recommendation fields (`ai_suggested_category`, `ai_suggested_priority`, etc.). They never overwrite administrator decisions.
- **Zero Destructive Automation:** Gemini is never permitted to automatically reject, delete, resolve, or merge tickets. Every action requires human administrator confirmation.
- **Graceful Fallbacks:** If the Gemini API experiences network disruption, rate limits, or invalid API key configuration:
  - The submission pipeline succeeds without blocking the student.
  - The system records a fallback notice: `ai_status = 'UNAVAILABLE'`.
  - The administrator is prompted to categorize and triage manually.

---

## 6. Security, Storage & Compliance Requirements

### 6.1 Authentication & Authorization
- Supabase Auth manages user credentials, JWT tokens, and secure HTTP-only cookies via `@supabase/ssr`.
- Authorization checks are strictly performed server-side in Next.js Server Components, Server Actions, and Route Handlers.
- Row Level Security (RLS) policies enforced at the PostgreSQL database engine level.

### 6.2 Protection Against Privilege Escalation
- The `profiles` table stores the user's role (`STUDENT` or `ADMIN`).
- PostgreSQL triggers reject any non-service-role attempt by users to alter their own `role` column.
- Direct registration always defaults new accounts to `STUDENT`. Initial administrator accounts are provisioned via administrative seeds or secure administrative dashboard invitations.

### 6.3 Secure Asset Storage
- Photographs of campus infrastructure defects are stored in a private Supabase Storage bucket (`issue-attachments`).
- Public bucket access is disabled. Files are served exclusively through short-lived, cryptographically signed URLs generated on demand for authorized users.
- Supported file types: JPEG, PNG, WebP (maximum 5MB per image, up to 3 images per report).

### 6.4 API & Secret Key Management
- No client-side exposure of `SUPABASE_SERVICE_ROLE_KEY` or `GEMINI_API_KEY`.
- All environment variables are validated at startup using Zod.
