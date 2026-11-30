-- 0053: let admins and moderators delete a specialty or a lesson safely.
-- Safe to run more than once. It only ADDS one function; it changes no data and no table.
--
-- qcm_delete_content(specialty, lesson)
--   * lesson given    -> deletes that lesson and its questions
--   * only specialty  -> deletes the specialty, all its lessons and their questions
-- Everything happens in ONE step: either it all goes, or nothing does.
--
-- Protection for students: if any student has ever answered one of the questions
-- that would be deleted, NOTHING is deleted and the function says so (their results
-- and statistics are never wiped by accident).
--
-- Only the website server can call it (after it has checked the person is an admin
-- or an approved moderator). Students and visitors cannot.
--
-- Rollback (only if ever needed):
--   drop function if exists public.qcm_delete_content(uuid, uuid);

create or replace function public.qcm_delete_content(p_module_id uuid default null, p_lesson_id uuid default null)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_lessons uuid[];
  v_questions uuid[];
  v_answered int;
begin
  if p_lesson_id is not null then
    select coalesce(array_agg(id), '{}') into v_lessons from qcm_lessons where id = p_lesson_id;
  elsif p_module_id is not null then
    select coalesce(array_agg(id), '{}') into v_lessons from qcm_lessons where module_id = p_module_id;
  else
    return jsonb_build_object('ok', false, 'reason', 'nothing');
  end if;

  select coalesce(array_agg(id), '{}') into v_questions from qcm_questions where lesson_id = any (v_lessons);

  select count(distinct a.question_id) into v_answered
  from qcm_attempt_answers a where a.question_id = any (v_questions);

  if v_answered > 0 then
    return jsonb_build_object('ok', false, 'reason', 'answered', 'answered', v_answered);
  end if;

  delete from qcm_options where question_id = any (v_questions);
  delete from qcm_questions where id = any (v_questions);
  delete from qcm_lessons where id = any (v_lessons);
  if p_lesson_id is null and p_module_id is not null then
    delete from qcm_modules where id = p_module_id;
  end if;

  return jsonb_build_object('ok', true, 'lessons', coalesce(array_length(v_lessons, 1), 0), 'questions', coalesce(array_length(v_questions, 1), 0));
end;
$$;

revoke all on function public.qcm_delete_content(uuid, uuid) from public, anon, authenticated;
grant execute on function public.qcm_delete_content(uuid, uuid) to service_role;
