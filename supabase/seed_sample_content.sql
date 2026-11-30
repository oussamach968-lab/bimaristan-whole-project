-- ============================================================================
-- seed_sample_content.sql   (OPTIONAL — run after the 000x migrations)
-- Adds a little real, published content so the app shows something instead of
-- empty states. Safe to run once. Delete these rows later if you want.
--
-- It does NOT create users. To attribute the course to a real instructor,
-- replace v_instructor with one of your user ids (or leave null).
-- ============================================================================

do $$
declare
  v_cat       uuid;
  v_course    uuid;
  v_section   uuid;
  v_module    uuid;
  v_q1        uuid;
  v_q2        uuid;
  v_instructor uuid := null;  -- optional: set to a users.id with role 'instructor'
begin
  -- Category ------------------------------------------------------------------
  insert into public.categories (id, name, slug, sort_order)
  values (gen_random_uuid(), 'Cardiology', 'cardiology', 1)
  returning id into v_cat;

  -- Course (published so students can see it) ---------------------------------
  insert into public.courses
    (id, instructor_id, category_id, title, slug, description, language,
     access_model, price, status, published_at)
  values
    (gen_random_uuid(), v_instructor, v_cat,
     'Advanced Clinical Neurology & Diagnostics',
     'advanced-clinical-neurology',
     'A comprehensive exploration of neuroanatomy, localized diagnosis, and management of common neurological disorders.',
     'en', 'lifetime', 149.00, 'published', now())
  returning id into v_course;

  -- Section + lessons ---------------------------------------------------------
  insert into public.course_sections (id, course_id, title, sort_order)
  values (gen_random_uuid(), v_course, 'Foundations of Neuroanatomy', 1)
  returning id into v_section;

  insert into public.course_lessons
    (id, section_id, title, content_type, content_url, duration_seconds, is_free_preview, sort_order)
  values
    (gen_random_uuid(), v_section, 'Functional Anatomy of the Cerebral Cortex',
     'video', 'https://example.com/video1', 930, true, 1),
    (gen_random_uuid(), v_section, 'The Spinal Cord and Ascending Pathways',
     'video', 'https://example.com/video2', 735, false, 2);

  -- QCM module (active so it appears in the bank) ------------------------------
  insert into public.qcm_modules
    (id, title, study_year, specialty, description, is_active, created_by)
  values
    (gen_random_uuid(), 'Cardiologie', 3, 'Cardiology',
     'Cardiology question bank', true, v_instructor)
  returning id into v_module;

  -- Question 1 + options ------------------------------------------------------
  insert into public.qcm_questions
    (id, module_id, question_text, explanation, difficulty, is_active, created_by)
  values
    (gen_random_uuid(), v_module,
     'A 62-year-old male presents with sudden chest pain and ST-elevation in V1-V4. Most likely culprit artery?',
     'Anterior STEMI (V1-V4) localises to the LAD territory.',
     'medium', true, v_instructor)
  returning id into v_q1;

  insert into public.qcm_options (id, question_id, option_text, is_correct, sort_order) values
    (gen_random_uuid(), v_q1, 'Right Coronary Artery (RCA)',    false, 1),
    (gen_random_uuid(), v_q1, 'Left Anterior Descending (LAD)', true,  2),
    (gen_random_uuid(), v_q1, 'Circumflex Artery (LCx)',        false, 3),
    (gen_random_uuid(), v_q1, 'Left Main Coronary Artery',      false, 4);

  -- Question 2 + options ------------------------------------------------------
  insert into public.qcm_questions
    (id, module_id, question_text, explanation, difficulty, is_active, created_by)
  values
    (gen_random_uuid(), v_module,
     'Which beta-blocker is proven to reduce mortality in heart failure?',
     'Carvedilol, bisoprolol and metoprolol succinate have mortality benefit.',
     'hard', true, v_instructor)
  returning id into v_q2;

  insert into public.qcm_options (id, question_id, option_text, is_correct, sort_order) values
    (gen_random_uuid(), v_q2, 'Atenolol',    false, 1),
    (gen_random_uuid(), v_q2, 'Carvedilol',  true,  2),
    (gen_random_uuid(), v_q2, 'Esmolol',     false, 3),
    (gen_random_uuid(), v_q2, 'Sotalol',     false, 4);

  raise notice 'Seed complete: 1 category, 1 published course, 1 active QCM module with 2 questions.';
end $$;
