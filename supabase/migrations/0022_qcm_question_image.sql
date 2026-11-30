-- ============================================================================
-- 0022_qcm_question_image.sql
-- Adds image_url to qcm_questions so admins can attach a drawing/diagram.
-- Also creates the qcm-images storage bucket (public read, auth write).
-- ============================================================================

begin;

alter table public.qcm_questions
  add column if not exists image_url text;

-- Storage bucket for question images (public read so the img tag works).
insert into storage.buckets (id, name, public)
  values ('qcm-images', 'qcm-images', true)
  on conflict (id) do nothing;

-- Allow authenticated users (admins/mods) to upload.
drop policy if exists "qcm_images_upload" on storage.objects;
create policy "qcm_images_upload" on storage.objects
  for insert with check (
    bucket_id = 'qcm-images' and auth.role() = 'authenticated'
  );

-- Allow authenticated users to update/delete their uploads.
drop policy if exists "qcm_images_manage" on storage.objects;
create policy "qcm_images_manage" on storage.objects
  for all using (
    bucket_id = 'qcm-images' and auth.role() = 'authenticated'
  );

-- Public read (so the img src URL works without auth).
drop policy if exists "qcm_images_public_read" on storage.objects;
create policy "qcm_images_public_read" on storage.objects
  for select using (bucket_id = 'qcm-images');

commit;
