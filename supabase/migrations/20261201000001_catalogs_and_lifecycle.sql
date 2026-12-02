-- CampusFix Migration: Admin Catalogs, Campus Locations, Internal Notes & Lifecycle Alignment
-- 20261201000001_catalogs_and_lifecycle.sql

-- 1. EXTEND ISSUE STATUS LIFECYCLE ENUM
-- Supports: REPORTED (Submitted) -> UNDER_REVIEW -> APPROVED (or ACKNOWLEDGED) -> ASSIGNED -> IN_PROGRESS -> RESOLVED (+ REJECTED, REOPENED)
ALTER TYPE public.issue_status ADD VALUE IF NOT EXISTS 'UNDER_REVIEW';
ALTER TYPE public.issue_status ADD VALUE IF NOT EXISTS 'APPROVED';

-- 2. ACCOUNT STATUS ON PROFILES (For Admin user account management)
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT TRUE;

-- 3. INTERNAL NOTES SUPPORT ON ISSUE UPDATES
ALTER TABLE public.issue_updates
  ADD COLUMN IF NOT EXISTS is_internal BOOLEAN NOT NULL DEFAULT FALSE;

-- 4. ADMIN-CONTROLLED CATEGORIES TABLE
CREATE TABLE IF NOT EXISTS public.categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT NOT NULL UNIQUE CHECK (code ~ '^[A-Z0-9_]{2,50}$'),
  name TEXT NOT NULL CHECK (char_length(trim(name)) >= 2 AND char_length(name) <= 80),
  description TEXT,
  default_department TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

COMMENT ON TABLE public.categories IS 'Administrator-managed infrastructure complaint categories.';

-- Seed standard predefined categories
INSERT INTO public.categories (code, name, description, default_department, sort_order)
VALUES
  ('ELECTRICAL', 'Electrical', 'Power outages, flickering lights, exposed wiring, faulty breakers, switchboards.', 'Electrical Maintenance', 1),
  ('PLUMBING', 'Plumbing', 'Leaking pipes, clogged drains, toilet malfunctions, dripping faucets, sewage issues.', 'Plumbing & Sanitary Works', 2),
  ('NETWORK', 'Network & Connectivity', 'Wi-Fi dead zones, dropped Ethernet ports, router faults, campus network latency.', 'Campus IT & Networking', 3),
  ('CLASSROOM_EQUIPMENT', 'Classroom Equipment', 'Broken projectors, smart podium failures, AV/microphone defects, screens.', 'Audio-Visual & Classroom Tech', 4),
  ('FURNITURE', 'Furniture & Fixtures', 'Broken desks, chairs, detached whiteboards, door hinges, window blinds.', 'Carpentry & Fixtures', 5),
  ('SANITATION', 'Sanitation & Waste', 'Overflowing bins, uncleaned restrooms, pest sightings, bio/waste hazards.', 'Campus Housekeeping & Sanitation', 6),
  ('WATER_SUPPLY', 'Water Supply', 'Water outages, low pressure, broken RO/water dispensers, water quality concerns.', 'Water & Utilities Unit', 7),
  ('OTHER', 'Other Infrastructure', 'Structural wall damage, ceiling cracks, pathway hazards, locks/keys, general repairs.', 'General Facilities Maintenance', 8)
ON CONFLICT (code) DO NOTHING;

-- Migrate issues.category & ai_suggested_category from static enum to FK-backed TEXT
-- so administrators can add/manage categories dynamically while preserving all standard codes.
ALTER TABLE public.issues
  ALTER COLUMN category TYPE TEXT USING category::TEXT,
  ALTER COLUMN ai_suggested_category TYPE TEXT USING ai_suggested_category::TEXT;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'issues_category_fkey'
  ) THEN
    ALTER TABLE public.issues
      ADD CONSTRAINT issues_category_fkey
      FOREIGN KEY (category) REFERENCES public.categories(code) ON UPDATE CASCADE;
  END IF;
END $$;

-- 5. ADMIN-CONTROLLED CAMPUS LOCATIONS TABLE (Kalvium Campus Structure)
CREATE TABLE IF NOT EXISTS public.campus_locations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  zone TEXT NOT NULL CHECK (char_length(trim(zone)) >= 2),
  building TEXT NOT NULL CHECK (char_length(trim(building)) >= 2),
  floor TEXT NOT NULL CHECK (char_length(trim(floor)) >= 1),
  room_or_area TEXT NOT NULL CHECK (char_length(trim(room_or_area)) >= 1),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_campus_location UNIQUE (building, floor, room_or_area)
);

COMMENT ON TABLE public.campus_locations IS 'Administrator-managed Kalvium campus zones, buildings, floors, and rooms.';

-- Seed Kalvium initial campus locations
INSERT INTO public.campus_locations (zone, building, floor, room_or_area)
VALUES
  ('Academic & Innovation Zone', 'Kalvium Innovation Hub', 'Ground Floor', 'Main Reception & Lobby'),
  ('Academic & Innovation Zone', 'Kalvium Innovation Hub', '1st Floor', 'Pod 101 — Full-Stack Studio'),
  ('Academic & Innovation Zone', 'Kalvium Innovation Hub', '1st Floor', 'Pod 102 — Systems Lab'),
  ('Academic & Innovation Zone', 'Kalvium Innovation Hub', '2nd Floor', 'Squad Collaboration Hall 201'),
  ('Academic & Innovation Zone', 'Kalvium Innovation Hub', '2nd Floor', 'Server & Network Closet 2B'),
  ('Academic & Innovation Zone', 'Academic Block A', 'Ground Floor', 'Lecture Hall A-01'),
  ('Academic & Innovation Zone', 'Academic Block A', '1st Floor', 'Mentor Cabin 104'),
  ('Academic & Innovation Zone', 'Academic Block A', '2nd Floor', 'Restroom Wing East 2F'),
  ('Academic & Innovation Zone', 'Academic Block B', '1st Floor', 'Electronics & Hardware Lab B-102'),
  ('Academic & Innovation Zone', 'Academic Block B', '3rd Floor', 'Seminar Room B-305'),
  ('Residential Zone', 'Student Hostel North', 'Ground Floor', 'Water Cooler & Common Lounge'),
  ('Residential Zone', 'Student Hostel North', '2nd Floor', 'Corridor & Washroom Block N2'),
  ('Residential Zone', 'Student Hostel South', '1st Floor', 'Study Hall S1'),
  ('Common Facilities', 'Central Campus Commons', 'Ground Floor', 'Cafeteria & Dining Hall'),
  ('Common Facilities', 'Central Campus Commons', '1st Floor', 'Central Library & Quiet Zone')
ON CONFLICT (building, floor, room_or_area) DO NOTHING;

-- 6. INDEXES
CREATE INDEX IF NOT EXISTS idx_categories_active ON public.categories(is_active, sort_order);
CREATE INDEX IF NOT EXISTS idx_locations_active ON public.campus_locations(is_active, zone, building, floor);

-- 7. UPDATE PROFILE PROTECTION TRIGGER (Also guard is_active against student self-modification)
CREATE OR REPLACE FUNCTION public.protect_profile_security()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  caller_is_admin BOOLEAN := FALSE;
BEGIN
  IF auth.uid() IS NULL AND COALESCE(current_setting('request.jwt.claim.role', true), '') NOT IN ('anon', 'authenticated') THEN
    caller_is_admin := TRUE;
  ELSIF auth.uid() IS NOT NULL THEN
    SELECT EXISTS (
      SELECT 1 FROM public.profiles
      WHERE id = auth.uid() AND role = 'ADMIN'
    ) INTO caller_is_admin;
  END IF;

  IF NEW.role != OLD.role AND NOT caller_is_admin THEN
    RAISE EXCEPTION 'Privilege Escalation Blocked: Unauthorized modification of user role.';
  END IF;

  IF NOT caller_is_admin THEN
    IF NEW.id != OLD.id THEN
      RAISE EXCEPTION 'Security Violation: Profile ID is immutable.';
    END IF;
    IF NEW.email != OLD.email THEN
      RAISE EXCEPTION 'Security Violation: Email address must be updated through auth verification.';
    END IF;
    IF NEW.is_active != OLD.is_active THEN
      RAISE EXCEPTION 'Security Violation: Account activation status can only be changed by administrators.';
    END IF;
    IF NEW.created_at != OLD.created_at THEN
      NEW.created_at := OLD.created_at;
    END IF;
  END IF;

  NEW.updated_at := NOW();
  RETURN NEW;
END;
$$;

-- 8. UPDATE LIFECYCLE AUDIT & NOTIFICATION TRIGGER FOR UNDER_REVIEW / APPROVED
CREATE OR REPLACE FUNCTION public.log_issue_lifecycle_update()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  current_actor UUID := auth.uid();
  notif_title TEXT;
  notif_msg TEXT;
  notif_type public.notification_type := 'STATUS_UPDATE';
BEGIN
  IF TG_OP = 'INSERT' THEN
    INSERT INTO public.issue_updates (
      issue_id,
      author_id,
      previous_status,
      new_status,
      update_type,
      comment,
      is_internal
    ) VALUES (
      NEW.id,
      NEW.reporter_id,
      NULL,
      NEW.status,
      'STATUS_CHANGE',
      'Issue submitted and registered under ' || NEW.ticket_number,
      FALSE
    );
    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE' AND (OLD.status IS DISTINCT FROM NEW.status) THEN
    INSERT INTO public.issue_updates (
      issue_id,
      author_id,
      previous_status,
      new_status,
      update_type,
      comment,
      is_internal
    ) VALUES (
      NEW.id,
      COALESCE(current_actor, NEW.reporter_id),
      OLD.status,
      NEW.status,
      CASE
        WHEN NEW.status = 'REOPENED' THEN 'REOPEN'::public.update_type
        WHEN NEW.status = 'RESOLVED' THEN 'RESOLUTION'::public.update_type
        ELSE 'STATUS_CHANGE'::public.update_type
      END,
      CASE
        WHEN NEW.status = 'REOPENED' THEN COALESCE(NEW.reopened_reason, 'Issue reopened by student reporter')
        WHEN NEW.status = 'RESOLVED' THEN COALESCE(NEW.resolution_notes, 'Issue marked as resolved')
        WHEN NEW.status = 'REJECTED' THEN COALESCE(NEW.resolution_notes, 'Issue reviewed and rejected')
        WHEN NEW.status = 'UNDER_REVIEW' THEN 'Report moved to administrative review'
        WHEN NEW.status IN ('APPROVED', 'ACKNOWLEDGED') THEN 'Report approved for maintenance dispatch'
        ELSE 'Status transitioned from ' || OLD.status::TEXT || ' to ' || NEW.status::TEXT
      END,
      FALSE
    );

    IF NEW.status = 'UNDER_REVIEW' THEN
      notif_title := 'Report Under Review';
      notif_msg := 'Ticket ' || NEW.ticket_number || ' is currently being reviewed by facilities administration.';
    ELSIF NEW.status IN ('APPROVED', 'ACKNOWLEDGED') THEN
      notif_title := 'Report Approved';
      notif_msg := 'Ticket ' || NEW.ticket_number || ' has been approved for maintenance action.';
    ELSIF NEW.status = 'IN_PROGRESS' THEN
      notif_title := 'Maintenance In Progress';
      notif_msg := 'Repair work has commenced on ticket ' || NEW.ticket_number || '.';
    ELSIF NEW.status = 'RESOLVED' THEN
      notif_title := 'Issue Resolved';
      notif_msg := 'Work on ticket ' || NEW.ticket_number || ' is complete. You have 7 days to verify the resolution.';
      notif_type := 'ISSUE_RESOLVED';
    ELSIF NEW.status = 'REJECTED' THEN
      notif_title := 'Report Closed';
      notif_msg := 'Ticket ' || NEW.ticket_number || ' was closed: ' || COALESCE(NEW.resolution_notes, 'Non-actionable');
    ELSIF NEW.status = 'REOPENED' THEN
      notif_title := 'Report Reopened';
      notif_msg := 'Ticket ' || NEW.ticket_number || ' has been reopened for additional inspection.';
      notif_type := 'REOPENED';
    END IF;

    IF notif_title IS NOT NULL THEN
      INSERT INTO public.notifications (user_id, issue_id, title, message, type)
      VALUES (NEW.reporter_id, NEW.id, notif_title, notif_msg, notif_type);
    END IF;
  END IF;

  IF TG_OP = 'UPDATE' AND (
    OLD.assigned_department IS DISTINCT FROM NEW.assigned_department OR
    OLD.assigned_to_name IS DISTINCT FROM NEW.assigned_to_name
  ) THEN
    IF NEW.assigned_department IS NOT NULL OR NEW.assigned_to_name IS NOT NULL THEN
      INSERT INTO public.issue_updates (
        issue_id,
        author_id,
        previous_status,
        new_status,
        update_type,
        comment,
        is_internal
      ) VALUES (
        NEW.id,
        COALESCE(current_actor, NEW.reporter_id),
        NEW.status,
        NEW.status,
        'ASSIGNMENT',
        'Assigned to department: ' || COALESCE(NEW.assigned_department, 'General Facilities') ||
        CASE WHEN NEW.assigned_to_name IS NOT NULL THEN ' (Lead: ' || NEW.assigned_to_name || ')' ELSE '' END,
        FALSE
      );

      INSERT INTO public.notifications (user_id, issue_id, title, message, type)
      VALUES (
        NEW.reporter_id,
        NEW.id,
        'Maintenance Assigned',
        'Ticket ' || NEW.ticket_number || ' has been assigned to ' || COALESCE(NEW.assigned_department, 'facilities team') || '.',
        'NEW_ASSIGNMENT'
      );
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

-- 9. ROW LEVEL SECURITY FOR CATEGORIES, CAMPUS LOCATIONS & INTERNAL NOTES
ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.campus_locations ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "categories_select_policy" ON public.categories;
CREATE POLICY "categories_select_policy"
ON public.categories FOR SELECT
TO authenticated
USING (
  is_active = TRUE OR public.is_admin()
);

DROP POLICY IF EXISTS "categories_admin_manage_policy" ON public.categories;
CREATE POLICY "categories_admin_manage_policy"
ON public.categories FOR ALL
TO authenticated
USING (public.is_admin())
WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "locations_select_policy" ON public.campus_locations;
CREATE POLICY "locations_select_policy"
ON public.campus_locations FOR SELECT
TO authenticated
USING (
  is_active = TRUE OR public.is_admin()
);

DROP POLICY IF EXISTS "locations_admin_manage_policy" ON public.campus_locations;
CREATE POLICY "locations_admin_manage_policy"
ON public.campus_locations FOR ALL
TO authenticated
USING (public.is_admin())
WITH CHECK (public.is_admin());

-- Restrict internal notes in issue_updates strictly to administrators
DROP POLICY IF EXISTS "updates_select_policy" ON public.issue_updates;
CREATE POLICY "updates_select_policy"
ON public.issue_updates FOR SELECT
TO authenticated
USING (
  public.is_admin() OR
  (
    is_internal = FALSE AND
    EXISTS (
      SELECT 1 FROM public.issues
      WHERE issues.id = issue_updates.issue_id AND issues.reporter_id = auth.uid()
    )
  )
);

-- Ensure only admins can write internal notes
DROP POLICY IF EXISTS "updates_insert_policy" ON public.issue_updates;
CREATE POLICY "updates_insert_policy"
ON public.issue_updates FOR INSERT
TO authenticated
WITH CHECK (
  public.is_admin() OR
  (
    is_internal = FALSE AND
    auth.uid() = author_id AND
    EXISTS (
      SELECT 1 FROM public.issues
      WHERE issues.id = issue_updates.issue_id AND issues.reporter_id = auth.uid()
    )
  )
);

-- 10. ALLOW REPORTER PHOTO ATTACHMENT ON NEWLY SUBMITTED (REPORTED) ISSUES ONLY
CREATE OR REPLACE FUNCTION public.protect_issue_integrity()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  caller_is_admin BOOLEAN := FALSE;
BEGIN
  IF auth.uid() IS NULL AND COALESCE(current_setting('request.jwt.claim.role', true), '') NOT IN ('anon', 'authenticated') THEN
    caller_is_admin := TRUE;
  ELSIF auth.uid() IS NOT NULL THEN
    SELECT EXISTS (
      SELECT 1 FROM public.profiles
      WHERE id = auth.uid() AND role = 'ADMIN'
    ) INTO caller_is_admin;
  END IF;

  IF caller_is_admin THEN
    IF NEW.status = 'RESOLVED' AND OLD.status != 'RESOLVED' AND NEW.resolved_at IS NULL THEN
      NEW.resolved_at := NOW();
    END IF;
    NEW.updated_at := NOW();
    RETURN NEW;
  END IF;

  IF auth.uid() = OLD.reporter_id THEN
    -- Case A: Attaching uploaded defect photo paths right after submission while status is REPORTED
    IF OLD.status = 'REPORTED' AND NEW.status = 'REPORTED' AND NEW.photo_urls IS DISTINCT FROM OLD.photo_urls THEN
      IF COALESCE(array_length(NEW.photo_urls, 1), 0) > 3 THEN
        RAISE EXCEPTION 'Photo Limit Exceeded: Maximum 3 attachments per issue.';
      END IF;
      IF NEW.title != OLD.title OR
         NEW.description != OLD.description OR
         NEW.category != OLD.category OR
         NEW.priority != OLD.priority OR
         NEW.building != OLD.building OR
         NEW.floor != OLD.floor OR
         NEW.room_or_area != OLD.room_or_area OR
         NEW.assigned_department IS DISTINCT FROM OLD.assigned_department OR
         NEW.assigned_to_name IS DISTINCT FROM OLD.assigned_to_name OR
         NEW.resolution_notes IS DISTINCT FROM OLD.resolution_notes THEN
        RAISE EXCEPTION 'Tampering Blocked: Students cannot modify issue metadata while attaching photos.';
      END IF;
      NEW.updated_at := NOW();
      RETURN NEW;
    END IF;

    -- Case B: Reopening a resolved report within 7 days
    IF OLD.status = 'RESOLVED' AND NEW.status = 'REOPENED' THEN
      IF NEW.reopened_reason IS NULL OR char_length(trim(NEW.reopened_reason)) < 5 THEN
        RAISE EXCEPTION 'A detailed justification (minimum 5 characters) is required to reopen a resolved report.';
      END IF;

      IF OLD.resolved_at IS NOT NULL AND (NOW() - OLD.resolved_at) > INTERVAL '7 days' THEN
        RAISE EXCEPTION 'Reopen Window Expired: Reports may only be reopened within 7 days of resolution.';
      END IF;

      IF NEW.title != OLD.title OR
         NEW.description != OLD.description OR
         NEW.category != OLD.category OR
         NEW.priority != OLD.priority OR
         NEW.building != OLD.building OR
         NEW.floor != OLD.floor OR
         NEW.room_or_area != OLD.room_or_area OR
         NEW.assigned_department IS DISTINCT FROM OLD.assigned_department OR
         NEW.assigned_to_name IS DISTINCT FROM OLD.assigned_to_name OR
         NEW.resolution_notes IS DISTINCT FROM OLD.resolution_notes THEN
        RAISE EXCEPTION 'Tampering Blocked: Students cannot modify core issue metadata or administrative notes.';
      END IF;

      NEW.reopened_at := NOW();
      NEW.updated_at := NOW();
      RETURN NEW;
    ELSE
      RAISE EXCEPTION 'Unauthorized: Students can only attach initial photos or reopen their own resolved tickets.';
    END IF;
  END IF;

  RAISE EXCEPTION 'Unauthorized: Only campus administrators may update this issue.';
END;
$$;

DROP POLICY IF EXISTS "issues_update_policy" ON public.issues;
CREATE POLICY "issues_update_policy"
ON public.issues FOR UPDATE
TO authenticated
USING (
  public.is_admin() OR
  (auth.uid() = reporter_id AND status IN ('RESOLVED', 'REPORTED'))
)
WITH CHECK (
  public.is_admin() OR
  (auth.uid() = reporter_id AND status IN ('REOPENED', 'REPORTED'))
);
