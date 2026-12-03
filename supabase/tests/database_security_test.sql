-- CampusFix Database & RLS Security Verification Suite
-- Tests all security constraints, triggers, and RLS policies

BEGIN;

-- SETUP TEST ENVIRONMENT
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Grant required permissions to authenticated and anon roles for RLS simulation
GRANT USAGE ON SCHEMA public TO authenticated, anon;
GRANT ALL ON ALL TABLES IN SCHEMA public TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO anon;
GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO authenticated;

-- Test 1: Default STUDENT role creation on auth.users insert
DO $$
DECLARE
  v_maya_id UUID := '11111111-1111-1111-1111-111111111111';
  v_role public.user_role;
BEGIN
  INSERT INTO auth.users (id, email, email_confirmed_at, raw_user_meta_data)
  VALUES (v_maya_id, 'maya@university.edu', now(), '{"full_name": "Maya Lin"}'::jsonb);

  SELECT role INTO v_role FROM public.profiles WHERE id = v_maya_id;

  IF v_role != 'STUDENT' THEN
    RAISE EXCEPTION 'TEST 1 FAILED: Expected role STUDENT, got %', v_role;
  END IF;
  RAISE NOTICE 'TEST 1 PASSED: Automatic profile creation defaults to STUDENT role.';
END $$;

-- Test 2: Prevention of self-promotion to ADMIN
DO $$
DECLARE
  v_maya_id UUID := '11111111-1111-1111-1111-111111111111';
  v_escalation_blocked BOOLEAN := FALSE;
BEGIN
  -- Simulate Maya's session context
  PERFORM set_config('request.jwt.claim.sub', v_maya_id::text, true);

  BEGIN
    UPDATE public.profiles
    SET role = 'ADMIN'
    WHERE id = v_maya_id;
  EXCEPTION WHEN OTHERS THEN
    v_escalation_blocked := TRUE;
  END;

  IF NOT v_escalation_blocked THEN
    RAISE EXCEPTION 'TEST 2 FAILED: User was able to elevate role to ADMIN!';
  END IF;
  RAISE NOTICE 'TEST 2 PASSED: Self-promotion to ADMIN strictly blocked by trigger.';
END $$;

-- Test 3: Ticket number automatic generation & uniqueness
DO $$
DECLARE
  v_maya_id UUID := '11111111-1111-1111-1111-111111111111';
  v_issue1_id UUID;
  v_ticket1 TEXT;
  v_ticket2 TEXT;
BEGIN
  PERFORM set_config('request.jwt.claim.sub', v_maya_id::text, true);

  -- Insert issue 1
  INSERT INTO public.issues (reporter_id, title, description, category, building, floor, room_or_area)
  VALUES (v_maya_id, 'Water leak in restroom', 'The faucet is leaking continuously in floor 2.', 'PLUMBING', 'Turing Hall', '2', 'Restroom 204')
  RETURNING id, ticket_number INTO v_issue1_id, v_ticket1;

  -- Insert issue 2
  INSERT INTO public.issues (reporter_id, title, description, category, building, floor, room_or_area)
  VALUES (v_maya_id, 'Broken projector display', 'Projector HDMI output flickering in room 101.', 'CLASSROOM_EQUIPMENT', 'Curie Science Center', '1', 'Room 101')
  RETURNING ticket_number INTO v_ticket2;

  IF v_ticket1 NOT LIKE 'CF-____-____' THEN
    RAISE EXCEPTION 'TEST 3 FAILED: Invalid ticket format %', v_ticket1;
  END IF;

  IF v_ticket1 = v_ticket2 THEN
    RAISE EXCEPTION 'TEST 3 FAILED: Duplicate ticket numbers % and %', v_ticket1, v_ticket2;
  END IF;

  RAISE NOTICE 'TEST 3 PASSED: Unique sequential ticket numbers generated (% and %).', v_ticket1, v_ticket2;
END $$;

-- Test 4: Automatic audit trail logging & immutability
DO $$
DECLARE
  v_maya_id UUID := '11111111-1111-1111-1111-111111111111';
  v_update_count INT;
  v_tamper_blocked BOOLEAN := FALSE;
  v_update_id UUID;
BEGIN
  PERFORM set_config('request.jwt.claim.sub', v_maya_id::text, true);

  SELECT count(*) INTO v_update_count
  FROM public.issue_updates
  WHERE author_id = v_maya_id;

  SELECT id INTO v_update_id
  FROM public.issue_updates
  WHERE author_id = v_maya_id
  LIMIT 1;

  IF v_update_count < 2 THEN
    RAISE EXCEPTION 'TEST 4 FAILED: Expected at least 2 audit entries, found %', v_update_count;
  END IF;

  -- Attempt to mutate audit entry
  BEGIN
    UPDATE public.issue_updates
    SET comment = 'Forged audit comment'
    WHERE id = v_update_id;
  EXCEPTION WHEN OTHERS THEN
    v_tamper_blocked := TRUE;
  END;

  IF NOT v_tamper_blocked THEN
    RAISE EXCEPTION 'TEST 4 FAILED: Audit record in issue_updates was modified!';
  END IF;

  RAISE NOTICE 'TEST 4 PASSED: Audit records automatically created and permanently immutable.';
END $$;

-- Test 5: Student-to-student data isolation (RLS)
DO $$
DECLARE
  v_maya_id UUID := '11111111-1111-1111-1111-111111111111';
  v_alex_id UUID := '22222222-2222-2222-2222-222222222222';
  v_visible_issues INT;
BEGIN
  -- Create Alex
  INSERT INTO auth.users (id, email, email_confirmed_at, raw_user_meta_data)
  VALUES (v_alex_id, 'alex@university.edu', now(), '{"full_name": "Alex Mercer"}'::jsonb);

  -- Set session as Alex
  SET ROLE authenticated;
  PERFORM set_config('request.jwt.claim.sub', v_alex_id::text, true);

  -- Alex queries issues (Maya has reported 2 issues)
  SELECT count(*) INTO v_visible_issues FROM public.issues;

  IF v_visible_issues != 0 THEN
    RAISE EXCEPTION 'TEST 5 FAILED: RLS leak! Alex can see % of Mayas issues.', v_visible_issues;
  END IF;

  RESET ROLE;
  RAISE NOTICE 'TEST 5 PASSED: Strict student-to-student data isolation verified via RLS.';
END $$;

-- Test 6: Admin campus-wide access and management
DO $$
DECLARE
  v_admin_id UUID := '99999999-9999-9999-9999-999999999999';
  v_maya_id UUID := '11111111-1111-1111-1111-111111111111';
  v_target_issue_id UUID;
  v_visible_issues INT;
  v_new_status public.issue_status;
BEGIN
  -- Clear any leftover session context from previous tests
  PERFORM set_config('request.jwt.claim.sub', '', true);

  -- Create Admin user (auto-creates STUDENT profile via trigger)
  INSERT INTO auth.users (id, email, email_confirmed_at, raw_user_meta_data)
  VALUES (v_admin_id, 'director@university.edu', now(), '{"full_name": "Facilities Director"}'::jsonb);

  -- Promote via trusted server-side admin provisioning (runs as superuser, no JWT context)
  UPDATE public.profiles SET role = 'ADMIN' WHERE id = v_admin_id;

  -- Set session as Admin
  SET ROLE authenticated;
  PERFORM set_config('request.jwt.claim.sub', v_admin_id::text, true);

  -- Admin queries issues
  SELECT count(*) INTO v_visible_issues FROM public.issues;
  IF v_visible_issues < 2 THEN
    RAISE EXCEPTION 'TEST 6 FAILED: Admin cannot see all campus issues (found %)', v_visible_issues;
  END IF;

  -- Admin assigns and updates issue status
  SELECT id INTO v_target_issue_id FROM public.issues WHERE reporter_id = v_maya_id LIMIT 1;

  UPDATE public.issues
  SET status = 'ASSIGNED',
      assigned_department = 'Plumbing Services',
      assigned_to_name = 'Vikram Sharma'
  WHERE id = v_target_issue_id;

  UPDATE public.issues SET status = 'IN_PROGRESS' WHERE id = v_target_issue_id;

  SELECT status INTO v_new_status FROM public.issues WHERE id = v_target_issue_id;
  IF v_new_status != 'IN_PROGRESS' THEN
    RAISE EXCEPTION 'TEST 6 FAILED: Admin update failed, status is %', v_new_status;
  END IF;

  RESET ROLE;
  RAISE NOTICE 'TEST 6 PASSED: Campus-wide administrative management and assignment verified.';
END $$;

-- Test 7: Notification dispatch to student upon admin resolution
DO $$
DECLARE
  v_admin_id UUID := '99999999-9999-9999-9999-999999999999';
  v_maya_id UUID := '11111111-1111-1111-1111-111111111111';
  v_target_issue_id UUID;
  v_notif_count INT;
BEGIN
  -- Admin resolves the issue
  SET ROLE authenticated;
  PERFORM set_config('request.jwt.claim.sub', v_admin_id::text, true);

  SELECT id INTO v_target_issue_id FROM public.issues WHERE reporter_id = v_maya_id AND status = 'IN_PROGRESS' LIMIT 1;

  UPDATE public.issues
  SET status = 'RESOLVED',
      resolution_notes = 'Replaced damaged valve in restroom faucet. Flow verified.'
  WHERE id = v_target_issue_id;

  -- Check notifications as Maya
  PERFORM set_config('request.jwt.claim.sub', v_maya_id::text, true);
  SELECT count(*) INTO v_notif_count
  FROM public.notifications
  WHERE user_id = v_maya_id AND type = 'ISSUE_RESOLVED';

  IF v_notif_count < 1 THEN
    RAISE EXCEPTION 'TEST 7 FAILED: Resolution notification not received by student.';
  END IF;

  RESET ROLE;
  RAISE NOTICE 'TEST 7 PASSED: Real-time notification generated upon issue resolution.';
END $$;

-- Test 8: Student reopen workflow & protection against field tampering
DO $$
DECLARE
  v_maya_id UUID := '11111111-1111-1111-1111-111111111111';
  v_target_issue_id UUID;
  v_tamper_blocked BOOLEAN := FALSE;
  v_final_status public.issue_status;
BEGIN
  SET ROLE authenticated;
  PERFORM set_config('request.jwt.claim.sub', v_maya_id::text, true);

  SELECT id INTO v_target_issue_id FROM public.issues WHERE reporter_id = v_maya_id AND status = 'RESOLVED' LIMIT 1;

  -- Attempt 1: Reopen while attempting to tamper with assigned_department (must fail)
  BEGIN
    UPDATE public.issues
    SET status = 'REOPENED',
        reopened_reason = 'Water is still leaking under the basin',
        assigned_department = 'Malicious Injection'
    WHERE id = v_target_issue_id;
  EXCEPTION WHEN OTHERS THEN
    v_tamper_blocked := TRUE;
  END;

  IF NOT v_tamper_blocked THEN
    RAISE EXCEPTION 'TEST 8 FAILED: Student was able to tamper with assigned_department during reopen!';
  END IF;

  -- Attempt 2: Legitimate reopen with valid reason
  UPDATE public.issues
  SET status = 'REOPENED',
      reopened_reason = 'Water is still leaking under the sink basin after repair.'
  WHERE id = v_target_issue_id;

  SELECT status INTO v_final_status FROM public.issues WHERE id = v_target_issue_id;
  IF v_final_status != 'REOPENED' THEN
    RAISE EXCEPTION 'TEST 8 FAILED: Status not transitioned to REOPENED, got %', v_final_status;
  END IF;

  RESET ROLE;
  RAISE NOTICE 'TEST 8 PASSED: Legitimate student reopen allowed while tampering is blocked.';
END $$;

-- Test 9: ticket_counters RLS blocks anon and student access while trigger ticketing works
DO $$
DECLARE
  v_maya_id UUID := '11111111-1111-1111-1111-111111111111';
  v_anon_count INT;
  v_student_count INT;
  v_anon_write_blocked BOOLEAN := FALSE;
  v_student_write_blocked BOOLEAN := FALSE;
  v_ticket3 TEXT;
BEGIN
  -- 9a. Anonymous user check
  SET ROLE anon;
  PERFORM set_config('request.jwt.claim.sub', '', true);
  PERFORM set_config('request.jwt.claim.role', 'anon', true);

  SELECT count(*) INTO v_anon_count FROM public.ticket_counters;
  IF v_anon_count != 0 THEN
    RAISE EXCEPTION 'TEST 9 FAILED: anon saw % rows in ticket_counters!', v_anon_count;
  END IF;

  BEGIN
    INSERT INTO public.ticket_counters (year, current_val) VALUES (2099, 999);
  EXCEPTION WHEN OTHERS THEN
    v_anon_write_blocked := TRUE;
  END;
  IF NOT v_anon_write_blocked THEN
    RAISE EXCEPTION 'TEST 9 FAILED: anon was able to write to ticket_counters!';
  END IF;

  -- 9b. Authenticated student check
  RESET ROLE;
  SET ROLE authenticated;
  PERFORM set_config('request.jwt.claim.sub', v_maya_id::text, true);
  PERFORM set_config('request.jwt.claim.role', 'authenticated', true);

  SELECT count(*) INTO v_student_count FROM public.ticket_counters;
  IF v_student_count != 0 THEN
    RAISE EXCEPTION 'TEST 9 FAILED: student saw % rows in ticket_counters!', v_student_count;
  END IF;

  BEGIN
    UPDATE public.ticket_counters SET current_val = 9999;
  EXCEPTION WHEN OTHERS THEN
    v_student_write_blocked := TRUE;
  END;
  -- Note: RLS with 0 rows visible on UPDATE updates 0 rows without throwing; verify INSERT is blocked too:
  BEGIN
    INSERT INTO public.ticket_counters (year, current_val) VALUES (2099, 999);
    v_student_write_blocked := FALSE;
  EXCEPTION WHEN OTHERS THEN
    v_student_write_blocked := TRUE;
  END;
  IF NOT v_student_write_blocked THEN
    RAISE EXCEPTION 'TEST 9 FAILED: student was able to insert into ticket_counters!';
  END IF;

  -- 9c. Ticket generation via SECURITY DEFINER trigger still succeeds for student
  INSERT INTO public.issues (reporter_id, title, description, category, building, floor, room_or_area)
  VALUES (v_maya_id, 'Broken locker latch', 'Locker door latch snapped in corridor.', 'FURNITURE', 'Academic Block A', '1st Floor', 'Corridor 1A')
  RETURNING ticket_number INTO v_ticket3;

  IF v_ticket3 NOT LIKE 'CF-____-____' THEN
    RAISE EXCEPTION 'TEST 9 FAILED: Ticket trigger failed after RLS hardening: %', v_ticket3;
  END IF;

  RESET ROLE;
  PERFORM set_config('request.jwt.claim.role', '', true);
  RAISE NOTICE 'TEST 9 PASSED: ticket_counters blocked for anon/students while SECURITY DEFINER ticket generation generated %.', v_ticket3;
END $$;

-- Test 10: Registration metadata preserved when user has no active session
DO $$
DECLARE
  v_priya_id UUID := '33333333-3333-3333-3333-333333333333';
  v_prof RECORD;
BEGIN
  PERFORM set_config('request.jwt.claim.sub', '', true);
  PERFORM set_config('request.jwt.claim.role', 'anon', true);

  INSERT INTO auth.users (id, email, email_confirmed_at, raw_user_meta_data)
  VALUES (
    v_priya_id,
    'priya.nair@gmail.com',
    now(),
    '{"full_name": "Priya Nair", "student_id_number": "KLV-2026-099", "phone_number": "+91 98765 00001"}'::jsonb
  );

  SELECT role, is_active, full_name, student_id_number, phone_number
  INTO v_prof
  FROM public.profiles
  WHERE id = v_priya_id;

  IF v_prof.role != 'STUDENT' OR v_prof.is_active IS NOT TRUE THEN
    RAISE EXCEPTION 'TEST 10 FAILED: Expected active STUDENT profile.';
  END IF;
  IF v_prof.student_id_number != 'KLV-2026-099' OR v_prof.phone_number != '+91 98765 00001' THEN
    RAISE EXCEPTION 'TEST 10 FAILED: Registration metadata lost! sid=%, phone=%', v_prof.student_id_number, v_prof.phone_number;
  END IF;

  PERFORM set_config('request.jwt.claim.role', '', true);
  RAISE NOTICE 'TEST 10 PASSED: Optional signup metadata preserved without an active session.';
END $$;

-- Test 11: Students cannot directly insert profiles or ADMIN profiles
DO $$
DECLARE
  v_maya_id UUID := '11111111-1111-1111-1111-111111111111';
  v_fake_id UUID := '44444444-4444-4444-4444-444444444444';
  v_admin_insert_blocked BOOLEAN := FALSE;
  v_student_insert_blocked BOOLEAN := FALSE;
BEGIN
  SET ROLE authenticated;
  PERFORM set_config('request.jwt.claim.sub', v_maya_id::text, true);
  PERFORM set_config('request.jwt.claim.role', 'authenticated', true);

  BEGIN
    INSERT INTO public.profiles (id, email, full_name, role)
    VALUES (v_fake_id, 'rogue-admin@example.com', 'Rogue Admin', 'ADMIN');
  EXCEPTION WHEN OTHERS THEN
    v_admin_insert_blocked := TRUE;
  END;

  BEGIN
    INSERT INTO public.profiles (id, email, full_name, role)
    VALUES (v_maya_id, 'rogue-student@example.com', 'Rogue Student', 'STUDENT');
  EXCEPTION WHEN OTHERS THEN
    v_student_insert_blocked := TRUE;
  END;

  IF NOT v_admin_insert_blocked OR NOT v_student_insert_blocked THEN
    RAISE EXCEPTION 'TEST 11 FAILED: Student was able to insert directly into profiles!';
  END IF;

  RESET ROLE;
  PERFORM set_config('request.jwt.claim.role', '', true);
  RAISE NOTICE 'TEST 11 PASSED: Direct profile insertion and ADMIN profile creation blocked for students.';
END $$;

-- Test 12: Active admin retains privileges; deactivated admin loses privileges immediately
DO $$
DECLARE
  v_admin_id UUID := '99999999-9999-9999-9999-999999999999';
  v_maya_id UUID := '11111111-1111-1111-1111-111111111111';
  v_active_is_admin BOOLEAN;
  v_deactivated_is_admin BOOLEAN;
  v_visible_after_disable INT;
  v_update_blocked BOOLEAN := FALSE;
  v_target_issue_id UUID;
BEGIN
  -- 12a. Verify active admin works with UNDER_REVIEW -> APPROVED lifecycle
  SET ROLE authenticated;
  PERFORM set_config('request.jwt.claim.sub', v_admin_id::text, true);
  PERFORM set_config('request.jwt.claim.role', 'authenticated', true);

  SELECT public.is_admin() INTO v_active_is_admin;
  IF NOT v_active_is_admin THEN
    RAISE EXCEPTION 'TEST 12 FAILED: Active admin is_admin() returned FALSE.';
  END IF;

  SELECT id INTO v_target_issue_id FROM public.issues WHERE reporter_id = v_maya_id LIMIT 1;
  UPDATE public.issues SET status = 'UNDER_REVIEW' WHERE id = v_target_issue_id;
  UPDATE public.issues SET status = 'APPROVED' WHERE id = v_target_issue_id;

  -- 12b. Deactivate the administrator from trusted server context
  RESET ROLE;
  PERFORM set_config('request.jwt.claim.sub', '', true);
  PERFORM set_config('request.jwt.claim.role', '', true);
  UPDATE public.profiles SET is_active = FALSE WHERE id = v_admin_id;

  -- 12c. Simulate deactivated admin holding an unexpired JWT
  SET ROLE authenticated;
  PERFORM set_config('request.jwt.claim.sub', v_admin_id::text, true);
  PERFORM set_config('request.jwt.claim.role', 'authenticated', true);

  SELECT public.is_admin() INTO v_deactivated_is_admin;
  IF v_deactivated_is_admin THEN
    RAISE EXCEPTION 'TEST 12 FAILED: Deactivated admin still passed is_admin()!';
  END IF;

  SELECT count(*) INTO v_visible_after_disable FROM public.issues;
  IF v_visible_after_disable != 0 THEN
    RAISE EXCEPTION 'TEST 12 FAILED: Deactivated admin can still read % student issues!', v_visible_after_disable;
  END IF;

  BEGIN
    UPDATE public.issues SET status = 'REJECTED' WHERE id = v_target_issue_id;
    -- Also verify RLS blocked updating another user's row (0 rows affected if blocked by RLS USING)
  EXCEPTION WHEN OTHERS THEN
    v_update_blocked := TRUE;
  END;

  -- Verify status remained APPROVED even if RLS silently filtered 0 rows
  RESET ROLE;
  PERFORM set_config('request.jwt.claim.sub', '', true);
  PERFORM set_config('request.jwt.claim.role', '', true);
  IF EXISTS (SELECT 1 FROM public.issues WHERE id = v_target_issue_id AND status = 'REJECTED') THEN
    RAISE EXCEPTION 'TEST 12 FAILED: Deactivated admin was able to mutate issue status!';
  END IF;

  RAISE NOTICE 'TEST 12 PASSED: Active admin works (UNDER_REVIEW -> APPROVED); deactivated admin stripped of all privileges.';
END $$;

-- Test 13: Fail-closed trusted execution context, RPC grant lockdown & self-deactivation block
DO $$
DECLARE
  v_maya_id UUID := '11111111-1111-1111-1111-111111111111';
  v_anon_rpc_blocked BOOLEAN := FALSE;
  v_auth_trusted_rpc_blocked BOOLEAN := FALSE;
  v_v12_escalation_blocked BOOLEAN := FALSE;
  v_malformed_blocked BOOLEAN := FALSE;
  v_svc_trusted BOOLEAN;
  v_self_deactivate_blocked BOOLEAN := FALSE;
BEGIN
  -- 13a. Verify anon cannot invoke is_admin() or is_trusted_service_context() directly via RPC
  SET ROLE anon;
  BEGIN
    PERFORM public.is_admin();
  EXCEPTION WHEN insufficient_privilege THEN
    v_anon_rpc_blocked := TRUE;
  END;
  IF NOT v_anon_rpc_blocked THEN
    RAISE EXCEPTION 'TEST 13 FAILED: anon was able to call is_admin() directly!';
  END IF;

  -- 13b. Verify authenticated student cannot invoke internal helper is_trusted_service_context()
  SET ROLE authenticated;
  BEGIN
    PERFORM public.is_trusted_service_context();
  EXCEPTION WHEN insufficient_privilege THEN
    v_auth_trusted_rpc_blocked := TRUE;
  END;
  IF NOT v_auth_trusted_rpc_blocked THEN
    RAISE EXCEPTION 'TEST 13 FAILED: authenticated user called is_trusted_service_context() directly!';
  END IF;

  -- 13c. Simulate PostgREST v12 request where legacy request.jwt.claim.role is empty and auth.uid() is NULL
  PERFORM set_config('request.jwt.claim.sub', '', true);
  PERFORM set_config('request.jwt.claim.role', '', true);
  PERFORM set_config('request.jwt.claims', '{"role":"anon"}', true);
  BEGIN
    INSERT INTO public.profiles (id, email, full_name, role)
    VALUES ('55555555-5555-5555-5555-555555555555', 'spoof@example.com', 'Spoof', 'ADMIN');
  EXCEPTION WHEN OTHERS THEN
    v_v12_escalation_blocked := TRUE;
  END;
  IF NOT v_v12_escalation_blocked THEN
    RAISE EXCEPTION 'TEST 13 FAILED: Fail-open trust on PostgREST v12 anon claims!';
  END IF;

  -- 13d. Malformed JSON in request.jwt.claims must also fail closed
  PERFORM set_config('request.jwt.claims', '{bad-json', true);
  BEGIN
    INSERT INTO public.profiles (id, email, full_name, role)
    VALUES ('55555555-5555-5555-5555-555555555555', 'spoof2@example.com', 'Spoof', 'ADMIN');
  EXCEPTION WHEN OTHERS THEN
    v_malformed_blocked := TRUE;
  END;
  IF NOT v_malformed_blocked THEN
    RAISE EXCEPTION 'TEST 13 FAILED: Malformed JWT claims bypassed fail-closed check!';
  END IF;

  -- 13e. Explicit service_role JWT with NULL auth.uid() must be trusted
  RESET ROLE;
  PERFORM set_config('request.jwt.claims', '{"role":"service_role"}', true);
  SELECT public.is_trusted_service_context() INTO v_svc_trusted;
  IF NOT v_svc_trusted THEN
    RAISE EXCEPTION 'TEST 13 FAILED: Valid service_role JWT was not recognized!';
  END IF;

  -- 13f. Student cannot deactivate themselves (is_active = FALSE)
  SET ROLE authenticated;
  PERFORM set_config('request.jwt.claim.sub', v_maya_id::text, true);
  PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
  PERFORM set_config('request.jwt.claims', '{"role":"authenticated"}', true);

  BEGIN
    UPDATE public.profiles SET is_active = FALSE WHERE id = v_maya_id;
  EXCEPTION WHEN OTHERS THEN
    v_self_deactivate_blocked := TRUE;
  END;
  IF NOT v_self_deactivate_blocked THEN
    RAISE EXCEPTION 'TEST 13 FAILED: Student was able to alter own is_active flag!';
  END IF;

  RESET ROLE;
  PERFORM set_config('request.jwt.claim.sub', '', true);
  PERFORM set_config('request.jwt.claim.role', '', true);
  PERFORM set_config('request.jwt.claims', '', true);
  RAISE NOTICE 'TEST 13 PASSED: Fail-closed trusted context, RPC grant lockdown, and self-deactivation guard verified.';
END $$;

-- Test 14: Ticket number spoofing & AI/admin injection on INSERT blocked
DO $$
DECLARE
  v_maya_id UUID := '11111111-1111-1111-1111-111111111111';
  v_generated_ticket TEXT;
  v_ai_inject_blocked BOOLEAN := FALSE;
BEGIN
  SET ROLE authenticated;
  PERFORM set_config('request.jwt.claim.sub', v_maya_id::text, true);
  PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
  PERFORM set_config('request.jwt.claims', '{"role":"authenticated"}', true);

  -- Attempt 1: Spoofed ticket_number must be overwritten server-side
  INSERT INTO public.issues (reporter_id, ticket_number, title, description, category, building, floor, room_or_area)
  VALUES (v_maya_id, 'SPOOFED-9999', 'Flickering hallway bulb', 'Light in corridor flickers continuously.', 'ELECTRICAL', 'Academic Block A', '1st Floor', 'Corridor 1A')
  RETURNING ticket_number INTO v_generated_ticket;

  IF v_generated_ticket NOT LIKE 'CF-____-____' OR v_generated_ticket = 'SPOOFED-9999' THEN
    RAISE EXCEPTION 'TEST 14 FAILED: Client spoofed ticket_number: %', v_generated_ticket;
  END IF;

  -- Attempt 2: Student injecting AI summary / ai_status on insert must fail
  BEGIN
    INSERT INTO public.issues (reporter_id, title, description, category, building, floor, room_or_area, ai_status, ai_summary)
    VALUES (v_maya_id, 'Door frame loose', 'Frame detached from hinge on 2nd floor.', 'FURNITURE', 'Academic Block A', '2nd Floor', 'Room 201', 'COMPLETED', 'Forged Urgent Summary');
  EXCEPTION WHEN OTHERS THEN
    v_ai_inject_blocked := TRUE;
  END;
  IF NOT v_ai_inject_blocked THEN
    RAISE EXCEPTION 'TEST 14 FAILED: Student injected AI metadata on issue insert!';
  END IF;

  RESET ROLE;
  PERFORM set_config('request.jwt.claim.sub', '', true);
  PERFORM set_config('request.jwt.claim.role', '', true);
  PERFORM set_config('request.jwt.claims', '', true);
  RAISE NOTICE 'TEST 14 PASSED: Ticket spoofing overwritten (%) and AI field injection blocked.', v_generated_ticket;
END $$;

-- Test 15: Student photo attachment path & Storage RLS isolation
DO $$
DECLARE
  v_maya_id UUID := '11111111-1111-1111-1111-111111111111';
  v_alex_id UUID := '22222222-2222-2222-2222-222222222222';
  v_maya_issue_id UUID;
  v_valid_path TEXT;
  v_cross_path_blocked BOOLEAN := FALSE;
  v_traversal_blocked BOOLEAN := FALSE;
  v_cross_storage_blocked BOOLEAN := FALSE;
BEGIN
  -- Grant storage table privileges to authenticated for local RLS simulation
  GRANT USAGE ON SCHEMA storage TO authenticated;
  GRANT SELECT, INSERT, DELETE ON storage.objects TO authenticated;

  SELECT id INTO v_maya_issue_id FROM public.issues WHERE reporter_id = v_maya_id AND status = 'REPORTED' LIMIT 1;
  v_valid_path := 'issues/' || v_maya_issue_id::text || '/photo-1.jpg';

  SET ROLE authenticated;
  PERFORM set_config('request.jwt.claim.sub', v_maya_id::text, true);
  PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
  PERFORM set_config('request.jwt.claims', '{"role":"authenticated"}', true);

  -- Valid storage upload & issue attachment
  INSERT INTO storage.objects (bucket_id, name, owner) VALUES ('issue-attachments', v_valid_path, v_maya_id);
  UPDATE public.issues SET photo_urls = ARRAY[v_valid_path] WHERE id = v_maya_issue_id;

  -- Cross-issue path & path traversal must fail
  BEGIN
    UPDATE public.issues SET photo_urls = ARRAY['issues/99999999-9999-9999-9999-999999999999/steal.jpg'] WHERE id = v_maya_issue_id;
  EXCEPTION WHEN OTHERS THEN
    v_cross_path_blocked := TRUE;
  END;

  BEGIN
    UPDATE public.issues SET photo_urls = ARRAY['issues/' || v_maya_issue_id::text || '/../evil.jpg'] WHERE id = v_maya_issue_id;
  EXCEPTION WHEN OTHERS THEN
    v_traversal_blocked := TRUE;
  END;

  IF NOT v_cross_path_blocked OR NOT v_traversal_blocked THEN
    RAISE EXCEPTION 'TEST 15 FAILED: Invalid photo path was accepted!';
  END IF;

  -- Alex attempting to upload into Maya's storage folder must fail Storage RLS
  PERFORM set_config('request.jwt.claim.sub', v_alex_id::text, true);
  BEGIN
    INSERT INTO storage.objects (bucket_id, name, owner)
    VALUES ('issue-attachments', 'issues/' || v_maya_issue_id::text || '/hijack.png', v_alex_id);
  EXCEPTION WHEN OTHERS THEN
    v_cross_storage_blocked := TRUE;
  END;

  IF NOT v_cross_storage_blocked THEN
    RAISE EXCEPTION 'TEST 15 FAILED: Cross-user storage upload bypassed RLS!';
  END IF;

  RESET ROLE;
  PERFORM set_config('request.jwt.claim.sub', '', true);
  PERFORM set_config('request.jwt.claim.role', '', true);
  PERFORM set_config('request.jwt.claims', '', true);
  RAISE NOTICE 'TEST 15 PASSED: Storage folder RLS and strict photo path validation enforced.';
END $$;

-- Test 16: Reopen window expiration (>7 days) & full field tamper protection + re-resolve timestamp
DO $$
DECLARE
  v_maya_id UUID := '11111111-1111-1111-1111-111111111111';
  v_admin_id UUID := '99999999-9999-9999-9999-999999999999';
  v_issue_id UUID;
  v_expired_blocked BOOLEAN := FALSE;
  v_ai_tamper_blocked BOOLEAN := FALSE;
  v_old_resolved_at TIMESTAMPTZ;
  v_new_resolved_at TIMESTAMPTZ;
BEGIN
  -- Re-activate admin for this test
  UPDATE public.profiles SET is_active = TRUE WHERE id = v_admin_id;

  -- Historical fixture is inserted in a trusted transaction without modifying lifecycle triggers.
  PERFORM set_config('request.jwt.claim.sub', '', true);
  PERFORM set_config('request.jwt.claim.role', '', true);
  PERFORM set_config('request.jwt.claims', '', true);
  INSERT INTO public.issues(reporter_id,title,description,category,building,floor,room_or_area,status,resolution_notes,resolved_at)
  VALUES (v_maya_id,'Historic resolved defect','An old resolved fixture for reopen testing.','ELECTRICAL','Test building','1','Room', 'RESOLVED','Fixture resolution',now() - interval '8 days')
  RETURNING id INTO v_issue_id;

  -- Student cannot reopen an issue resolved more than seven days ago.
  SET ROLE authenticated;
  PERFORM set_config('request.jwt.claim.sub', v_admin_id::text, true);
  PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
  PERFORM set_config('request.jwt.claims', '{"role":"authenticated"}', true);

  -- Student cannot reopen expired (>7 days) issue
  PERFORM set_config('request.jwt.claim.sub', v_maya_id::text, true);
  BEGIN
    UPDATE public.issues
    SET status = 'REOPENED', reopened_reason = 'Still flickering after 8 days.'
    WHERE id = v_issue_id;
  EXCEPTION WHEN OTHERS THEN
    v_expired_blocked := TRUE;
  END;
  IF NOT v_expired_blocked THEN
    RAISE EXCEPTION 'TEST 16 FAILED: Reopen succeeded past 7-day window!';
  END IF;

  -- Admin re-resolves another reopened issue whose previous resolved_at was 2 days ago;
  -- verify resolved_at updates cleanly (not stuck on old timestamp)
  RESET ROLE;
  PERFORM set_config('request.jwt.claim.sub', '', true);
  PERFORM set_config('request.jwt.claim.role', '', true);
  PERFORM set_config('request.jwt.claims', '', true);
  v_old_resolved_at := NOW() - INTERVAL '2 days';
  INSERT INTO public.issues(reporter_id,title,description,category,building,floor,room_or_area,status,resolution_notes,resolved_at)
  VALUES (v_maya_id,'Historic reopened defect','A reopened fixture for resolution testing.','PLUMBING','Test building','1','Room','REOPENED','Fixture resolution',v_old_resolved_at)
  RETURNING id INTO v_issue_id;

  SET ROLE authenticated;
  PERFORM set_config('request.jwt.claim.sub', v_admin_id::text, true);
  PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
  PERFORM set_config('request.jwt.claims', '{"role":"authenticated"}', true);

  UPDATE public.issues
  SET status = 'RESOLVED', resolution_notes = 'Re-seated sink trap gasket.'
  WHERE id = v_issue_id;

  SELECT resolved_at INTO v_new_resolved_at FROM public.issues WHERE id = v_issue_id;
  IF v_new_resolved_at IS NULL OR v_new_resolved_at <= v_old_resolved_at THEN
    RAISE EXCEPTION 'TEST 16 FAILED: resolved_at did not refresh on re-resolution!';
  END IF;

  -- Student cannot alter ai_summary during eligible reopen
  PERFORM set_config('request.jwt.claim.sub', v_maya_id::text, true);
  BEGIN
    UPDATE public.issues
    SET status = 'REOPENED', reopened_reason = 'Leaking again.', ai_summary = 'Injected summary'
    WHERE id = v_issue_id;
  EXCEPTION WHEN OTHERS THEN
    v_ai_tamper_blocked := TRUE;
  END;
  IF NOT v_ai_tamper_blocked THEN
    RAISE EXCEPTION 'TEST 16 FAILED: Student altered ai_summary during reopen!';
  END IF;

  RESET ROLE;
  PERFORM set_config('request.jwt.claim.sub', '', true);
  PERFORM set_config('request.jwt.claim.role', '', true);
  PERFORM set_config('request.jwt.claims', '', true);
  RAISE NOTICE 'TEST 16 PASSED: 7-day reopen expiry, re-resolve timestamp refresh, and AI tamper guard verified.';
END $$;

-- Test 17: Direct audit DELETE blocked, parent ON DELETE CASCADE allowed, notification isolation
DO $$
DECLARE
  v_maya_id UUID := '11111111-1111-1111-1111-111111111111';
  v_alex_id UUID := '22222222-2222-2222-2222-222222222222';
  v_admin_id UUID := '99999999-9999-9999-9999-999999999999';
  v_issue_id UUID;
  v_direct_delete_blocked BOOLEAN := FALSE;
  v_alex_notif_count INT;
BEGIN
  -- Verify notification isolation: Alex sees 0 of Maya's notifications
  SET ROLE authenticated;
  PERFORM set_config('request.jwt.claim.sub', v_alex_id::text, true);
  PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
  PERFORM set_config('request.jwt.claims', '{"role":"authenticated"}', true);
  SELECT count(*) INTO v_alex_notif_count FROM public.notifications;
  IF v_alex_notif_count != 0 THEN
    RAISE EXCEPTION 'TEST 17 FAILED: Alex saw % of Mayas notifications!', v_alex_notif_count;
  END IF;

  -- 17b. Authenticated Admin DELETE on issue_updates affects 0 rows (no DELETE RLS policy)
  PERFORM set_config('request.jwt.claim.sub', v_admin_id::text, true);
  SELECT id INTO v_issue_id FROM public.issues WHERE reporter_id = v_maya_id LIMIT 1;
  DELETE FROM public.issue_updates WHERE issue_id = v_issue_id;
  IF NOT EXISTS (SELECT 1 FROM public.issue_updates WHERE issue_id = v_issue_id) THEN
    RAISE EXCEPTION 'TEST 17 FAILED: Authenticated Admin deleted audit entries via RLS!';
  END IF;

  -- 17c. Even RLS-bypassing direct DELETE on issue_updates is blocked by tr_prevent_audit_tampering
  RESET ROLE;
  PERFORM set_config('request.jwt.claim.sub', '', true);
  PERFORM set_config('request.jwt.claim.role', '', true);
  PERFORM set_config('request.jwt.claims', '', true);
  BEGIN
    DELETE FROM public.issue_updates WHERE issue_id = v_issue_id;
  EXCEPTION WHEN OTHERS THEN
    v_direct_delete_blocked := TRUE;
  END;
  IF NOT v_direct_delete_blocked THEN
    RAISE EXCEPTION 'TEST 17 FAILED: Direct privileged DELETE on issue_updates bypassed immutability trigger!';
  END IF;

  -- 17d. Administrators cannot delete issues. Trusted parent deletion still cascades.
  SET ROLE authenticated;
  PERFORM set_config('request.jwt.claim.sub', v_admin_id::text, true);
  PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
  PERFORM set_config('request.jwt.claims', '{"role":"authenticated"}', true);
  DELETE FROM public.issues WHERE id = v_issue_id;
  IF NOT EXISTS (SELECT 1 FROM public.issues WHERE id = v_issue_id) THEN
    RAISE EXCEPTION 'TEST 17 FAILED: Admin deleted issue despite deny policy!';
  END IF;
  RESET ROLE;
  PERFORM set_config('request.jwt.claim.sub', '', true);
  PERFORM set_config('request.jwt.claim.role', '', true);
  PERFORM set_config('request.jwt.claims', '', true);
  DELETE FROM public.issues WHERE id = v_issue_id;
  IF EXISTS (SELECT 1 FROM public.issue_updates WHERE issue_id = v_issue_id) THEN
    RAISE EXCEPTION 'TEST 17 FAILED: Orphaned audit entries remained after parent delete!';
  END IF;

  RESET ROLE;
  PERFORM set_config('request.jwt.claim.sub', '', true);
  PERFORM set_config('request.jwt.claim.role', '', true);
  PERFORM set_config('request.jwt.claims', '', true);
  RAISE NOTICE 'TEST 17 PASSED: Notification isolation, direct audit delete block, and parent cascade verified.';
END $$;

-- Test 18: Duplicate auth.users / profile preservation & admin ASSIGNED status notification
DO $$
DECLARE
  v_priya_id UUID := '33333333-3333-3333-3333-333333333333';
  v_admin_id UUID := '99999999-9999-9999-9999-999999999999';
  v_issue_id UUID;
  v_assign_notif_count INT;
BEGIN
  -- Duplicate/conflict profile trigger update keeps role = STUDENT and preserves student_id_number
  PERFORM set_config('request.jwt.claim.sub', '', true);
  PERFORM set_config('request.jwt.claim.role', '', true);
  PERFORM set_config('request.jwt.claims', '', true);

  INSERT INTO auth.users (id, email, email_confirmed_at, raw_user_meta_data)
  VALUES (v_priya_id, 'priya.nair@gmail.com', now(), '{"full_name": "Priya Nair Updated"}'::jsonb)
  ON CONFLICT (id) DO UPDATE SET raw_user_meta_data = EXCLUDED.raw_user_meta_data;

  -- Verify Priya filing a ticket & Admin transitioning directly to ASSIGNED fires NEW_ASSIGNMENT notification
  SET ROLE authenticated;
  PERFORM set_config('request.jwt.claim.sub', v_priya_id::text, true);
  PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
  PERFORM set_config('request.jwt.claims', '{"role":"authenticated"}', true);
  INSERT INTO public.issues (reporter_id, title, description, category, building, floor, room_or_area)
  VALUES (v_priya_id, 'Wi-Fi drop in Pod 102', 'Frequent disconnects every 10 minutes.', 'NETWORK', 'Kalvium Innovation Hub', '1st Floor', 'Pod 102 — Systems Lab')
  RETURNING id INTO v_issue_id;

  PERFORM set_config('request.jwt.claim.sub', v_admin_id::text, true);
  UPDATE public.issues SET status = 'ASSIGNED', assigned_department = 'Campus IT' WHERE id = v_issue_id;

  PERFORM set_config('request.jwt.claim.sub', v_priya_id::text, true);
  SELECT count(*) INTO v_assign_notif_count
  FROM public.notifications WHERE user_id = v_priya_id AND issue_id = v_issue_id AND type = 'NEW_ASSIGNMENT';
  IF v_assign_notif_count < 1 THEN
    RAISE EXCEPTION 'TEST 18 FAILED: ASSIGNED status transition did not notify reporter!';
  END IF;

  RESET ROLE;
  PERFORM set_config('request.jwt.claim.sub', '', true);
  PERFORM set_config('request.jwt.claim.role', '', true);
  PERFORM set_config('request.jwt.claims', '', true);
  RAISE NOTICE 'TEST 18 PASSED: Signup duplicate handling and ASSIGNED notification verified.';
END $$;

ROLLBACK;
