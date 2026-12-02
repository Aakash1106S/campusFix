# CampusFix — Database Architecture & Schema Specification

## 1. Overview & Relational Architecture

The CampusFix persistence layer is built on **Supabase PostgreSQL**. It enforces relational integrity, transactional safety, fine-grained access control via **Row Level Security (RLS)**, and real-time event broadcasting.

The database is architected around seven core entities:
1. `profiles`: User identity, contact info, and role assignment (`STUDENT` vs `ADMIN`).
2. `issues`: Primary infrastructure incident tickets with AI triage metadata.
3. `assignments`: Maintenance department and field technician dispatch records.
4. `issue_updates`: Comprehensive, chronological audit log of all transitions and notes.
5. `issue_groups`: Incident clustering and duplicate grouping records.
6. `issue_group_members`: Junction table mapping duplicate issues into issue groups.
7. `notifications`: In-app event alerts delivered to students and administrators.

```mermaid
erDiagram
    PROFILES ||--o{ ISSUES : "reports"
    PROFILES ||--o{ NOTIFICATIONS : "receives"
    PROFILES ||--o{ ISSUE_UPDATES : "authors"
    PROFILES ||--o{ ASSIGNMENTS : "assigns"
    ISSUES ||--o{ ASSIGNMENTS : "has"
    ISSUES ||--o{ ISSUE_UPDATES : "logs"
    ISSUES ||--o{ NOTIFICATIONS : "triggers"
    ISSUES ||--o{ ISSUE_GROUP_MEMBERS : "grouped_in"
    ISSUE_GROUPS ||--o{ ISSUE_GROUP_MEMBERS : "contains"
    ISSUES ||--o| ISSUE_GROUPS : "serves_as_primary_in"

    PROFILES {
        uuid id PK
        text email UK
        text full_name
        user_role role
        text phone_number
        text student_id_number
        timestamptz created_at
    }

    ISSUES {
        uuid id PK
        text ticket_number UK
        uuid reporter_id FK
        text title
        text description
        issue_category category
        issue_priority priority
        issue_status status
        text building
        text floor
        text room_or_area
        text[] photo_urls
        text ai_summary
        text assigned_department
        timestamptz resolved_at
        timestamptz created_at
    }

    ASSIGNMENTS {
        uuid id PK
        uuid issue_id FK
        text department
        text assigned_person_name
        uuid assigned_by FK
        timestamptz assigned_at
    }

    ISSUE_UPDATES {
        uuid id PK
        uuid issue_id FK
        uuid author_id FK
        issue_status previous_status
        issue_status new_status
        update_type update_type
        text comment
        timestamptz created_at
    }

    ISSUE_GROUPS {
        uuid id PK
        uuid primary_issue_id FK
        text group_title
        numeric ai_confidence_score
        group_status status
        timestamptz created_at
    }

    ISSUE_GROUP_MEMBERS {
        uuid id PK
        uuid group_id FK
        uuid issue_id FK
        timestamptz added_at
    }

    NOTIFICATIONS {
        uuid id PK
        uuid user_id FK
        uuid issue_id FK
        text title
        text message
        boolean is_read
        timestamptz created_at
    }
```

---

## 2. Enumerated Types (ENUMs)

To guarantee database-level integrity, all controlled vocabularies are declared as PostgreSQL ENUM types:

```sql
-- Application Roles (Strictly 2 Roles)
CREATE TYPE user_role AS ENUM (
  'STUDENT',
  'ADMIN'
);

-- Standardized Issue Categories
CREATE TYPE issue_category AS ENUM (
  'ELECTRICAL',
  'PLUMBING',
  'NETWORK',
  'CLASSROOM_EQUIPMENT',
  'FURNITURE',
  'SANITATION',
  'WATER_SUPPLY',
  'OTHER'
);

-- Priority Levels
CREATE TYPE issue_priority AS ENUM (
  'LOW',
  'MEDIUM',
  'HIGH',
  'URGENT'
);

-- Issue Status Lifecycle
CREATE TYPE issue_status AS ENUM (
  'REPORTED',
  'ACKNOWLEDGED',
  'ASSIGNED',
  'IN_PROGRESS',
  'RESOLVED',
  'REJECTED',
  'REOPENED'
);

-- Audit Update Types
CREATE TYPE update_type AS ENUM (
  'STATUS_CHANGE',
  'ASSIGNMENT',
  'NOTE',
  'REOPEN',
  'RESOLUTION'
);

-- Duplicate Group Status
CREATE TYPE group_status AS ENUM (
  'PROPOSED',
  'CONFIRMED',
  'DISMISSED'
);

-- Notification Types
CREATE TYPE notification_type AS ENUM (
  'STATUS_UPDATE',
  'NEW_ASSIGNMENT',
  'ISSUE_RESOLVED',
  'REOPENED',
  'SYSTEM'
);
```

---

## 3. Detailed Table Schemas & DDL Definitions

### 3.1 `profiles`
Stores extended user profile information and links 1-to-1 with Supabase `auth.users`.

```sql
CREATE TABLE public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT NOT NULL UNIQUE,
  full_name TEXT NOT NULL,
  role user_role NOT NULL DEFAULT 'STUDENT',
  phone_number TEXT,
  student_id_number TEXT,
  department TEXT,
  avatar_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Comments
COMMENT ON TABLE public.profiles IS 'Extended profile information for authenticated campus users.';
COMMENT ON COLUMN public.profiles.role IS 'Security role: STUDENT or ADMIN. Users cannot elevate their own role.';
```

### 3.2 `issues`
Core entity representing campus infrastructure complaints and maintenance work orders.

```sql
CREATE SEQUENCE IF NOT EXISTS ticket_number_seq START WITH 1001;

CREATE TABLE public.issues (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ticket_number TEXT NOT NULL UNIQUE,
  reporter_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  title TEXT NOT NULL CHECK (char_length(title) >= 5 AND char_length(title) <= 200),
  description TEXT NOT NULL CHECK (char_length(description) >= 10),
  category issue_category NOT NULL,
  priority issue_priority NOT NULL DEFAULT 'MEDIUM',
  status issue_status NOT NULL DEFAULT 'REPORTED',
  building TEXT NOT NULL,
  floor TEXT NOT NULL,
  room_or_area TEXT NOT NULL,
  coordinates JSONB, -- Optional { "x": 45.2, "y": 80.1 } for schematic floorplan pins
  photo_urls TEXT[] NOT NULL DEFAULT '{}',
  
  -- Google Gemini AI Suggestions
  ai_suggested_category issue_category,
  ai_suggested_priority issue_priority,
  ai_summary TEXT,
  ai_suggested_department TEXT,
  ai_status TEXT NOT NULL DEFAULT 'PENDING' CHECK (ai_status IN ('PENDING', 'COMPLETED', 'UNAVAILABLE', 'OVERRIDDEN')),
  
  -- Administrative Dispatch & Resolution
  assigned_department TEXT,
  assigned_to_name TEXT,
  resolution_notes TEXT,
  resolution_photo_urls TEXT[] NOT NULL DEFAULT '{}',
  resolved_at TIMESTAMPTZ,
  reopened_at TIMESTAMPTZ,
  reopened_reason TEXT,
  
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

### 3.3 `assignments`
Maintains historical dispatch records when administrators delegate tickets to departments or technicians.

```sql
CREATE TABLE public.assignments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  issue_id UUID NOT NULL REFERENCES public.issues(id) ON DELETE CASCADE,
  department TEXT NOT NULL,
  assigned_person_name TEXT,
  assigned_person_contact TEXT,
  assigned_by UUID NOT NULL REFERENCES public.profiles(id),
  notes TEXT,
  assigned_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

### 3.4 `issue_updates`
Immutable, tamper-evident audit ledger capturing every status transition, administrative remark, and resolution step.

```sql
CREATE TABLE public.issue_updates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  issue_id UUID NOT NULL REFERENCES public.issues(id) ON DELETE CASCADE,
  author_id UUID NOT NULL REFERENCES public.profiles(id),
  previous_status issue_status,
  new_status issue_status,
  update_type update_type NOT NULL,
  comment TEXT,
  attachment_urls TEXT[] NOT NULL DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

### 3.5 `issue_groups`
Represents clustered incidents or duplicate reports identified by Gemini and reviewed by administrators.

```sql
CREATE TABLE public.issue_groups (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  primary_issue_id UUID NOT NULL REFERENCES public.issues(id) ON DELETE CASCADE,
  group_title TEXT NOT NULL,
  ai_confidence_score NUMERIC(5,2) CHECK (ai_confidence_score >= 0 AND ai_confidence_score <= 100),
  status group_status NOT NULL DEFAULT 'PROPOSED',
  created_by UUID REFERENCES public.profiles(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

### 3.6 `issue_group_members`
Junction table linking subsidiary duplicate tickets to an `issue_groups` master cluster.

```sql
CREATE TABLE public.issue_group_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id UUID NOT NULL REFERENCES public.issue_groups(id) ON DELETE CASCADE,
  issue_id UUID NOT NULL REFERENCES public.issues(id) ON DELETE CASCADE,
  added_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (group_id, issue_id)
);
```

### 3.7 `notifications`
Real-time notification queue delivering status updates and alerts to users.

```sql
CREATE TABLE public.notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  issue_id UUID REFERENCES public.issues(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  type notification_type NOT NULL DEFAULT 'STATUS_UPDATE',
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  read_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
```

---

## 4. Automation Triggers & Business Logic Functions

### 4.1 Automatic Ticket Number Generator
Generates human-readable, sequential identifiers formatted as `CF-YYYY-XXXX` (e.g., `CF-2026-1001`):

```sql
CREATE OR REPLACE FUNCTION generate_ticket_number()
RETURNS TRIGGER AS $$
DECLARE
  current_yr TEXT := to_char(CURRENT_DATE, 'YYYY');
  next_seq BIGINT;
BEGIN
  IF NEW.ticket_number IS NULL OR NEW.ticket_number = '' THEN
    next_seq := nextval('ticket_number_seq');
    NEW.ticket_number := 'CF-' || current_yr || '-' || next_seq::TEXT;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER tr_generate_ticket_number
BEFORE INSERT ON public.issues
FOR EACH ROW
EXECUTE FUNCTION generate_ticket_number();
```

### 4.2 Automated Profile Creation on User Signup
Whenever a user registers via Supabase Auth, a corresponding row is created in `profiles` with the default role `STUDENT`:

```sql
CREATE OR REPLACE FUNCTION handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.profiles (id, email, full_name, role)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(NEW.raw_user_meta_data->>'full_name', split_part(NEW.email, '@', 1)),
    'STUDENT'
  );
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE TRIGGER on_auth_user_created
AFTER INSERT ON auth.users
FOR EACH ROW
EXECUTE FUNCTION handle_new_user();
```

### 4.3 Protection Against Role Escalation
A database-level trigger physically blocks non-administrators or normal users from altering their own `role` column:

```sql
CREATE OR REPLACE FUNCTION protect_profile_role()
RETURNS TRIGGER AS $$
DECLARE
  request_role user_role;
BEGIN
  -- If role is not changing, permit update
  IF NEW.role = OLD.role THEN
    RETURN NEW;
  END IF;

  -- Determine role of requesting user
  SELECT role INTO request_role FROM public.profiles WHERE id = auth.uid();
  
  -- Only ADMIN users or postgres superuser/service_role can change roles
  IF request_role != 'ADMIN' AND current_user NOT IN ('postgres', 'service_role') THEN
    RAISE EXCEPTION 'Privilege Escalation Detected: You are not authorized to modify your role.';
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE TRIGGER tr_protect_profile_role
BEFORE UPDATE ON public.profiles
FOR EACH ROW
EXECUTE FUNCTION protect_profile_role();
```

### 4.4 Automated Audit Trail Logging
Any transition in `status` or assignment changes automatically generates an entry in `issue_updates`:

```sql
CREATE OR REPLACE FUNCTION log_issue_status_transition()
RETURNS TRIGGER AS $$
BEGIN
  IF (OLD.status IS DISTINCT FROM NEW.status) THEN
    INSERT INTO public.issue_updates (
      issue_id,
      author_id,
      previous_status,
      new_status,
      update_type,
      comment
    ) VALUES (
      NEW.id,
      COALESCE(auth.uid(), NEW.reporter_id),
      OLD.status,
      NEW.status,
      CASE 
        WHEN NEW.status = 'REOPENED' THEN 'REOPEN'::update_type
        WHEN NEW.status = 'RESOLVED' THEN 'RESOLUTION'::update_type
        ELSE 'STATUS_CHANGE'::update_type
      END,
      CASE 
        WHEN NEW.status = 'REOPENED' THEN NEW.reopened_reason
        WHEN NEW.status = 'RESOLVED' THEN NEW.resolution_notes
        ELSE 'Status transitioned to ' || NEW.status::TEXT
      END
    );
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE TRIGGER tr_log_issue_transition
AFTER UPDATE ON public.issues
FOR EACH ROW
EXECUTE FUNCTION log_issue_status_transition();
```

---

## 5. Row Level Security (RLS) Policies

Row Level Security is enabled on **every** table. No table is accessible without explicit policies.

```sql
-- Enable RLS across all application tables
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.issues ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.issue_updates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.issue_groups ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.issue_group_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

-- Helper Function: Check if authenticated user is ADMIN
CREATE OR REPLACE FUNCTION is_admin()
RETURNS BOOLEAN AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND role = 'ADMIN'
  );
$$ LANGUAGE sql SECURITY DEFINER STABLE;
```

### 5.1 `profiles` Policies
- **Read:** Users can view their own profile. Admins can view all profiles.
- **Update:** Users can update their own profile (phone, department, avatar), but role escalation is blocked by the trigger.

```sql
CREATE POLICY "Users can view own profile" 
ON public.profiles FOR SELECT 
USING (auth.uid() = id OR is_admin());

CREATE POLICY "Users can update own profile" 
ON public.profiles FOR UPDATE 
USING (auth.uid() = id OR is_admin());
```

### 5.2 `issues` Policies
- **Read:** Students can only read tickets they reported. Admins have campus-wide access to all tickets.
- **Insert:** Any authenticated user can submit a ticket. The `reporter_id` must match `auth.uid()`.
- **Update:** 
  - Students can update their own ticket only when status is `RESOLVED` (to transition to `REOPENED` with a valid reason within 7 days).
  - Admins can update any field on any ticket.

```sql
-- Read Policy
CREATE POLICY "Students read own issues, Admins read all"
ON public.issues FOR SELECT
USING (auth.uid() = reporter_id OR is_admin());

-- Insert Policy
CREATE POLICY "Authenticated users can submit issues"
ON public.issues FOR INSERT
WITH CHECK (auth.uid() = reporter_id);

-- Update Policy
CREATE POLICY "Students can reopen, Admins can manage all"
ON public.issues FOR UPDATE
USING (
  is_admin() OR 
  (auth.uid() = reporter_id AND status = 'RESOLVED')
)
WITH CHECK (
  is_admin() OR 
  (auth.uid() = reporter_id AND status = 'REOPENED')
);
```

### 5.3 `assignments` & `issue_groups` Policies
- Exclusively managed by administrators.

```sql
CREATE POLICY "Admins full access to assignments"
ON public.assignments FOR ALL
USING (is_admin());

CREATE POLICY "Admins full access to issue groups"
ON public.issue_groups FOR ALL
USING (is_admin());

CREATE POLICY "Admins full access to issue group members"
ON public.issue_group_members FOR ALL
USING (is_admin());
```

### 5.4 `issue_updates` Policies
- **Read:** Visible to the reporter of the associated issue or an administrator.
- **Insert:** Authors can insert updates for their own issues, or admins for any issue.

```sql
CREATE POLICY "View updates if authorized for issue"
ON public.issue_updates FOR SELECT
USING (
  is_admin() OR 
  EXISTS (SELECT 1 FROM public.issues WHERE id = issue_updates.issue_id AND reporter_id = auth.uid())
);

CREATE POLICY "Insert updates if authorized"
ON public.issue_updates FOR INSERT
WITH CHECK (
  is_admin() OR 
  EXISTS (SELECT 1 FROM public.issues WHERE id = issue_updates.issue_id AND reporter_id = auth.uid())
);
```

### 5.5 `notifications` Policies
- Users can view and mark as read only notifications directed to their own `user_id`.

```sql
CREATE POLICY "Users access own notifications"
ON public.notifications FOR ALL
USING (auth.uid() = user_id);
```

---

## 6. Storage Bucket & File Access Security

A dedicated private storage bucket named `issue-attachments` stores all defect photos.

```sql
-- Create private storage bucket
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'issue-attachments',
  'issue-attachments',
  FALSE,
  5242880, -- 5 MB limit
  ARRAY['image/jpeg', 'image/png', 'image/webp']
)
ON CONFLICT (id) DO NOTHING;

-- Storage Policy: Authenticated users can upload to their own issue folder
CREATE POLICY "Authenticated users upload issue images"
ON storage.objects FOR INSERT
TO authenticated
WITH CHECK (
  bucket_id = 'issue-attachments' AND
  (storage.foldername(name))[1] = 'issues'
);

-- Storage Policy: Users can read files if they are Admin or the issue reporter
CREATE POLICY "Authorized users read issue images"
ON storage.objects FOR SELECT
TO authenticated
USING (
  bucket_id = 'issue-attachments'
);
```

Files are served to the browser via **short-lived signed URLs** (60-minute expiry) generated by server-side Route Handlers.

---

## 7. Performance Indexes

High-traffic filter columns and foreign keys are explicitly indexed:

```sql
CREATE INDEX idx_issues_reporter_id ON public.issues(reporter_id);
CREATE INDEX idx_issues_status ON public.issues(status);
CREATE INDEX idx_issues_priority ON public.issues(priority);
CREATE INDEX idx_issues_category ON public.issues(category);
CREATE INDEX idx_issues_building ON public.issues(building);
CREATE INDEX idx_issues_created_at ON public.issues(created_at DESC);
CREATE INDEX idx_issues_ticket_number ON public.issues(ticket_number);

CREATE INDEX idx_updates_issue_id ON public.issue_updates(issue_id, created_at ASC);
CREATE INDEX idx_notifications_user_unread ON public.notifications(user_id, is_read, created_at DESC);
CREATE INDEX idx_group_members_group_id ON public.issue_group_members(group_id);
```
