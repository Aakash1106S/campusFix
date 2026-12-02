-- CampusFix Migration: Row Level Security (RLS) Policies
-- 20261130000003_row_level_security.sql
-- Enforces strict, zero-trust authorization at the PostgreSQL engine level across all 7 tables.

-- Ensure standard Supabase roles exist for portable execution
DO $$
BEGIN
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'authenticated') THEN
    CREATE ROLE authenticated NOLOGIN;
  END IF;
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'anon') THEN
    CREATE ROLE anon NOLOGIN;
  END IF;
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'service_role') THEN
    CREATE ROLE service_role NOLOGIN;
  END IF;
END
$$;

-- 1. HELPER FUNCTION: CHECK IF CURRENT USER IS ADMINISTRATOR
-- Marked SECURITY DEFINER with fixed search_path to eliminate recursive policy evaluation
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, auth
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND role = 'ADMIN'
  );
$$;

-- 2. ENABLE ROW LEVEL SECURITY ACROSS ALL ENTITIES
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.issues ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.issue_updates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.issue_groups ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.issue_group_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

-- 3. PROFILES POLICIES
-- Students can only read their own profile; Administrators have campus-wide read access.
CREATE POLICY "profiles_select_policy"
ON public.profiles FOR SELECT
TO authenticated
USING (
  auth.uid() = id OR public.is_admin()
);

-- Users can update only their own profile; triggers prevent role/security escalation.
CREATE POLICY "profiles_update_policy"
ON public.profiles FOR UPDATE
TO authenticated
USING (
  auth.uid() = id OR public.is_admin()
)
WITH CHECK (
  auth.uid() = id OR public.is_admin()
);

-- Profiles are inserted by trigger or admin
CREATE POLICY "profiles_insert_policy"
ON public.profiles FOR INSERT
TO authenticated
WITH CHECK (
  auth.uid() = id OR public.is_admin()
);

-- 4. ISSUES POLICIES
-- Students read only their own complaints; Admins have full visibility.
CREATE POLICY "issues_select_policy"
ON public.issues FOR SELECT
TO authenticated
USING (
  auth.uid() = reporter_id OR public.is_admin()
);

-- Students can insert complaints for themselves only.
-- Enforce that students cannot inject pre-assigned, pre-resolved, or administrative fields.
CREATE POLICY "issues_insert_policy"
ON public.issues FOR INSERT
TO authenticated
WITH CHECK (
  auth.uid() = reporter_id AND
  (status = 'REPORTED' OR public.is_admin()) AND
  (assigned_department IS NULL OR public.is_admin()) AND
  (assigned_to_name IS NULL OR public.is_admin()) AND
  (resolution_notes IS NULL OR public.is_admin())
);

-- Admins can update any issue. Students can ONLY update their own report when status is RESOLVED (to REOPENED).
CREATE POLICY "issues_update_policy"
ON public.issues FOR UPDATE
TO authenticated
USING (
  public.is_admin() OR
  (auth.uid() = reporter_id AND status = 'RESOLVED')
)
WITH CHECK (
  public.is_admin() OR
  (auth.uid() = reporter_id AND status = 'REOPENED')
);

-- Only admins may delete an issue (soft archive preferred).
CREATE POLICY "issues_delete_policy"
ON public.issues FOR DELETE
TO authenticated
USING (
  public.is_admin()
);

-- 5. ASSIGNMENTS POLICIES
-- Visible to Admins or the student who filed the associated issue.
CREATE POLICY "assignments_select_policy"
ON public.assignments FOR SELECT
TO authenticated
USING (
  public.is_admin() OR
  EXISTS (
    SELECT 1 FROM public.issues
    WHERE issues.id = assignments.issue_id AND issues.reporter_id = auth.uid()
  )
);

-- Only administrators can create, update, or remove assignments.
CREATE POLICY "assignments_admin_manage_policy"
ON public.assignments FOR ALL
TO authenticated
USING (public.is_admin())
WITH CHECK (public.is_admin());

-- 6. ISSUE UPDATES POLICIES (Audit History)
-- Visible to Admins or the student who filed the associated issue.
CREATE POLICY "updates_select_policy"
ON public.issue_updates FOR SELECT
TO authenticated
USING (
  public.is_admin() OR
  EXISTS (
    SELECT 1 FROM public.issues
    WHERE issues.id = issue_updates.issue_id AND issues.reporter_id = auth.uid()
  )
);

-- Insert permitted for Admins or the student adding authorized notes/reopen remarks
CREATE POLICY "updates_insert_policy"
ON public.issue_updates FOR INSERT
TO authenticated
WITH CHECK (
  public.is_admin() OR
  (
    auth.uid() = author_id AND
    EXISTS (
      SELECT 1 FROM public.issues
      WHERE issues.id = issue_updates.issue_id AND issues.reporter_id = auth.uid()
    )
  )
);

-- Note: No UPDATE or DELETE policies are declared for issue_updates because the audit log is immutable.

-- 7. ISSUE GROUPS & GROUP MEMBERS POLICIES (Clustering & Deduplication)
-- Exclusively administered by campus administrators.
CREATE POLICY "groups_admin_policy"
ON public.issue_groups FOR ALL
TO authenticated
USING (public.is_admin())
WITH CHECK (public.is_admin());

CREATE POLICY "group_members_admin_policy"
ON public.issue_group_members FOR ALL
TO authenticated
USING (public.is_admin())
WITH CHECK (public.is_admin());

-- 8. NOTIFICATIONS POLICIES
-- Strictly isolated to the recipient user.
CREATE POLICY "notifications_select_policy"
ON public.notifications FOR SELECT
TO authenticated
USING (
  auth.uid() = user_id
);

CREATE POLICY "notifications_update_policy"
ON public.notifications FOR UPDATE
TO authenticated
USING (
  auth.uid() = user_id
)
WITH CHECK (
  auth.uid() = user_id
);

CREATE POLICY "notifications_delete_policy"
ON public.notifications FOR DELETE
TO authenticated
USING (
  auth.uid() = user_id
);

-- System or admin notifications insertion
CREATE POLICY "notifications_insert_policy"
ON public.notifications FOR INSERT
TO authenticated
WITH CHECK (
  public.is_admin()
);
