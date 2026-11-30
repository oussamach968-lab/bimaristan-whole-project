-- Interface language (French / English) remembered on the account.
-- Students start in French; staff (admins, moderators, instructors) keep English.
alter table public.users add column if not exists ui_lang text not null default 'fr';
alter table public.users drop constraint if exists users_ui_lang_check;
alter table public.users add constraint users_ui_lang_check check (ui_lang in ('fr', 'en'));
update public.users set ui_lang = 'en' where role::text <> 'student' and ui_lang = 'fr';
