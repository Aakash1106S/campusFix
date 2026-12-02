-- CampusFix Migration: Initial Schema
-- 20261130000001_initial_schema.sql
-- Enforces data integrity, relationships, and constraints for all 7 core entities.

-- 1. EXTENSIONS
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 2. ENUMS
CREATE TYPE public.user_role AS ENUM (
  'STUDENT',
  'ADMIN'
);

CREATE TYPE public.issue_category AS ENUM (
  'ELECTRICAL',
  'PLUMBING',
  'NETWORK',
  'CLASSROOM_EQUIPMENT',
  'FURNITURE',
  'SANITATION',
  'WATER_SUPPLY',
  'OTHER'
);

CREATE TYPE public.issue_priority AS ENUM (
  'LOW',
  'MEDIUM',
  'HIGH',
  'URGENT'
);

CREATE TYPE public.issue_status AS ENUM (
  'REPORTED',
  'ACKNOWLEDGED',
  'ASSIGNED',
  'IN_PROGRESS',
  'RESOLVED',
  'REJECTED',
  'REOPENED'
);

CREATE TYPE public.update_type AS ENUM (
  'STATUS_CHANGE',
  'ASSIGNMENT',
  'NOTE',
  'REOPEN',
  'RESOLUTION'
);

CREATE TYPE public.group_status AS ENUM (
  'PROPOSED',
  'CONFIRMED',
  'DISMISSED'
);

CREATE TYPE public.notification_type AS ENUM (
  'STATUS_UPDATE',
  'NEW_ASSIGNMENT',
  'ISSUE_RESOLVED',
  'REOPENED',
  'SYSTEM'
);

-- 3. TICKET COUNTER TABLE (For atomic, concurrency-safe yearly ticket numbering)
CREATE TABLE IF NOT EXISTS public.ticket_counters (
  year INTEGER PRIMARY KEY,
  current_val BIGINT NOT NULL DEFAULT 0
);
COMMENT ON TABLE public.ticket_counters IS 'Maintains atomic yearly sequence counters for human-readable ticket numbers.';

-- 4. PROFILES TABLE
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT NOT NULL UNIQUE,
  full_name TEXT NOT NULL,
  role public.user_role NOT NULL DEFAULT 'STUDENT',
  phone_number TEXT,
  student_id_number TEXT,
  department TEXT,
  avatar_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
COMMENT ON TABLE public.profiles IS 'Extended profile information for authenticated campus users. Strict two-role system.';
COMMENT ON COLUMN public.profiles.role IS 'Security role: STUDENT or ADMIN. Regular users cannot elevate their own role.';

-- 5. ISSUES TABLE
CREATE TABLE IF NOT EXISTS public.issues (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ticket_number TEXT NOT NULL UNIQUE,
  reporter_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  title TEXT NOT NULL CHECK (char_length(title) >= 5 AND char_length(title) <= 200),
  description TEXT NOT NULL CHECK (char_length(description) >= 10),
  category public.issue_category NOT NULL,
  priority public.issue_priority NOT NULL DEFAULT 'MEDIUM',
  status public.issue_status NOT NULL DEFAULT 'REPORTED',
  building TEXT NOT NULL,
  floor TEXT NOT NULL,
  room_or_area TEXT NOT NULL,
  coordinates JSONB,
  photo_urls TEXT[] NOT NULL DEFAULT '{}',

  -- Google Gemini AI Advisory Metadata
  ai_suggested_category public.issue_category,
  ai_suggested_priority public.issue_priority,
  ai_summary TEXT,
  ai_suggested_department TEXT,
  ai_status TEXT NOT NULL DEFAULT 'PENDING' CHECK (ai_status IN ('PENDING', 'COMPLETED', 'UNAVAILABLE', 'OVERRIDDEN')),

  -- Administrative Dispatch & Resolution Fields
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
COMMENT ON TABLE public.issues IS 'Core infrastructure issue reports and work orders.';

-- 6. ASSIGNMENTS TABLE
CREATE TABLE IF NOT EXISTS public.assignments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  issue_id UUID NOT NULL REFERENCES public.issues(id) ON DELETE CASCADE,
  department TEXT NOT NULL,
  assigned_person_name TEXT,
  assigned_person_contact TEXT,
  assigned_by UUID NOT NULL REFERENCES public.profiles(id),
  notes TEXT,
  assigned_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
COMMENT ON TABLE public.assignments IS 'Historical dispatch assignments to maintenance departments or external technicians.';

-- 7. ISSUE UPDATES TABLE (Audit History)
CREATE TABLE IF NOT EXISTS public.issue_updates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  issue_id UUID NOT NULL REFERENCES public.issues(id) ON DELETE CASCADE,
  author_id UUID NOT NULL REFERENCES public.profiles(id),
  previous_status public.issue_status,
  new_status public.issue_status,
  update_type public.update_type NOT NULL,
  comment TEXT,
  attachment_urls TEXT[] NOT NULL DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
COMMENT ON TABLE public.issue_updates IS 'Immutable chronological audit trail capturing all issue transitions and notes.';

-- 8. ISSUE GROUPS TABLE
CREATE TABLE IF NOT EXISTS public.issue_groups (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  primary_issue_id UUID NOT NULL REFERENCES public.issues(id) ON DELETE CASCADE,
  group_title TEXT NOT NULL,
  ai_confidence_score NUMERIC(5,2) CHECK (ai_confidence_score >= 0 AND ai_confidence_score <= 100),
  status public.group_status NOT NULL DEFAULT 'PROPOSED',
  created_by UUID REFERENCES public.profiles(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
COMMENT ON TABLE public.issue_groups IS 'Incident clustering and duplicate incident grouping clusters.';

-- 9. ISSUE GROUP MEMBERS TABLE
CREATE TABLE IF NOT EXISTS public.issue_group_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id UUID NOT NULL REFERENCES public.issue_groups(id) ON DELETE CASCADE,
  issue_id UUID NOT NULL REFERENCES public.issues(id) ON DELETE CASCADE,
  added_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_group_issue UNIQUE (group_id, issue_id)
);
COMMENT ON TABLE public.issue_group_members IS 'Junction table mapping individual duplicate issues to parent issue groups.';

-- 10. NOTIFICATIONS TABLE
CREATE TABLE IF NOT EXISTS public.notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  issue_id UUID REFERENCES public.issues(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  type public.notification_type NOT NULL DEFAULT 'STATUS_UPDATE',
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  read_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
COMMENT ON TABLE public.notifications IS 'User-specific notifications for ticket updates, assignments, and resolutions.';

-- 11. INDEXES FOR HIGH-TRAFFIC QUERIES
CREATE INDEX IF NOT EXISTS idx_profiles_role ON public.profiles(role);
CREATE INDEX IF NOT EXISTS idx_profiles_email ON public.profiles(email);

CREATE INDEX IF NOT EXISTS idx_issues_reporter_id ON public.issues(reporter_id);
CREATE INDEX IF NOT EXISTS idx_issues_status ON public.issues(status);
CREATE INDEX IF NOT EXISTS idx_issues_priority ON public.issues(priority);
CREATE INDEX IF NOT EXISTS idx_issues_category ON public.issues(category);
CREATE INDEX IF NOT EXISTS idx_issues_building ON public.issues(building);
CREATE INDEX IF NOT EXISTS idx_issues_created_at ON public.issues(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_issues_ticket_number ON public.issues(ticket_number);

CREATE INDEX IF NOT EXISTS idx_assignments_issue_id ON public.assignments(issue_id);
CREATE INDEX IF NOT EXISTS idx_updates_issue_id ON public.issue_updates(issue_id, created_at ASC);
CREATE INDEX IF NOT EXISTS idx_group_members_group_id ON public.issue_group_members(group_id);
CREATE INDEX IF NOT EXISTS idx_notifications_user_unread ON public.notifications(user_id, is_read, created_at DESC);
