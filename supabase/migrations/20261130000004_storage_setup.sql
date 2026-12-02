-- CampusFix Migration: Private Storage Bucket & Policies
-- 20261130000004_storage_setup.sql
-- Enforces zero-trust storage access for private campus damage and resolution photographs.

-- 1. CREATE PRIVATE STORAGE BUCKET
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'issue-attachments',
  'issue-attachments',
  FALSE,
  5242880, -- 5 Megabytes maximum
  ARRAY['image/jpeg', 'image/png', 'image/webp']
)
ON CONFLICT (id) DO UPDATE
SET public = FALSE,
    file_size_limit = 5242880,
    allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp'];

-- 2. STORAGE POLICIES: AUTHENTICATED UPLOAD
-- Users can only upload attachments to folders matching issue IDs they reported, or if they are Admins.
-- Path convention: issues/{issue_id}/{filename}
CREATE POLICY "issue_attachments_insert"
ON storage.objects FOR INSERT
TO authenticated
WITH CHECK (
  bucket_id = 'issue-attachments' AND
  (
    public.is_admin() OR
    EXISTS (
      SELECT 1 FROM public.issues
      WHERE issues.id::text = (storage.foldername(name))[2]
        AND issues.reporter_id = auth.uid()
    )
  )
);

-- 3. STORAGE POLICIES: AUTHORIZED READ
-- Only authorized Administrators or the student who filed the report can access photos.
CREATE POLICY "issue_attachments_select"
ON storage.objects FOR SELECT
TO authenticated
USING (
  bucket_id = 'issue-attachments' AND
  (
    public.is_admin() OR
    EXISTS (
      SELECT 1 FROM public.issues
      WHERE issues.id::text = (storage.foldername(name))[2]
        AND issues.reporter_id = auth.uid()
    )
  )
);

-- 4. STORAGE POLICIES: ADMIN-ONLY DELETION
CREATE POLICY "issue_attachments_delete"
ON storage.objects FOR DELETE
TO authenticated
USING (
  bucket_id = 'issue-attachments' AND
  public.is_admin()
);
