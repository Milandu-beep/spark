-- =====================================================================
-- SPARK – Mise à niveau : suivi des demandes de devis
-- À exécuter une fois dans Supabase › SQL Editor › New query › Run.
-- (Même contenu que la section 4 bis de schema.sql ; peut être relancé.)
-- =====================================================================
-- 3 états : new (reçue), review (en étude), done (traitée)
alter table public.contact_requests drop constraint if exists contact_requests_status_check;
alter table public.contact_requests add constraint contact_requests_status_check
  check (status in ('new', 'review', 'done'));
-- Réponse de l’équipe (le devis), visible par le client sur la page de suivi.
alter table public.contact_requests add column if not exists reply text;
alter table public.contact_requests add column if not exists replied_at timestamptz;
alter table public.contact_requests add column if not exists replied_by uuid references auth.users (id) on delete set null;
alter table public.contact_requests add column if not exists status_at timestamptz;
alter table public.contact_requests drop constraint if exists contact_requests_reply_check;
alter table public.contact_requests add constraint contact_requests_reply_check
  check (reply is null or char_length(reply) <= 8000);

-- Une demande envoyée depuis le site ne peut pas arriver avec une réponse.
create or replace function public.spark_request_clean()
returns trigger language plpgsql set search_path = public as $$
begin
  new.reply := null; new.replied_at := null; new.replied_by := null; new.status_at := null;
  return new;
end;
$$;
drop trigger if exists contact_requests_clean on public.contact_requests;
create trigger contact_requests_clean before insert on public.contact_requests
  for each row execute function public.spark_request_clean();

-- Date du dernier changement d’état.
create or replace function public.spark_request_status_at()
returns trigger language plpgsql set search_path = public as $$
begin
  if new.status is distinct from old.status then new.status_at := now(); end if;
  return new;
end;
$$;
drop trigger if exists contact_requests_status_at on public.contact_requests;
create trigger contact_requests_status_at before update on public.contact_requests
  for each row execute function public.spark_request_status_at();

-- Tentatives de suivi (limite contre les essais de codes au hasard).
create table if not exists public.request_track_attempts (
  id         bigint generated always as identity primary key,
  email      text not null,
  created_at timestamptz not null default now()
);
alter table public.request_track_attempts enable row level security;   -- aucun accès direct
create index if not exists request_track_attempts_recent on public.request_track_attempts (email, created_at desc);

-- Suivi public : le client donne son code ET l’adresse e-mail de la demande.
create or replace function public.track_request(p_code text, p_email text)
returns table (code text, status text, created_at timestamptz, status_at timestamptz,
               need text, reply text, replied_at timestamptz, lang text)
language plpgsql security definer set search_path = public as $$
#variable_conflict use_column
declare
  v_email text := lower(trim(coalesce(p_email, '')));
  v_code  text := upper(regexp_replace(coalesce(p_code, ''), '\s', '', 'g'));
begin
  if v_email = '' or v_code = '' then return; end if;
  if (select count(*) from public.request_track_attempts a
      where a.email = v_email and a.created_at > now() - interval '1 hour') >= 20 then
    raise exception 'too_many_attempts' using errcode = 'P0001';
  end if;
  return query
    select r.code, r.status, r.created_at, r.status_at, r.need, r.reply, r.replied_at, r.lang
    from public.contact_requests r
    where r.kind = 'quote' and r.code = v_code and lower(r.email) = v_email;
  if not found then
    insert into public.request_track_attempts (email) values (v_email);
    delete from public.request_track_attempts t where t.created_at < now() - interval '1 day';
  end if;
end;
$$;
revoke all on function public.track_request(text, text) from public;
grant execute on function public.track_request(text, text) to anon, authenticated;
