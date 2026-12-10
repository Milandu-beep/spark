-- =====================================================================
-- SPARK – Mise à niveau : code de suivi des demandes de devis
-- À exécuter une fois dans Supabase › SQL Editor › New query › Run.
-- (Même contenu que la section 4 de schema.sql ; peut être relancé.)
-- =====================================================================
-- Code de suivi des demandes de devis : SPARK-AAMM-XX (ex. SPARK-2612-KB)
--   AAMM = année et mois de la demande, XX = deux lettres tirées au hasard
--   (sans I ni O, pour éviter la confusion avec 1 et 0).
-- Le code est généré par la base elle-même : il est unique quel que soit
-- le chemin d’envoi (fonction /api/demande ou insertion directe).
alter table public.contact_requests add column if not exists code text;
create unique index if not exists contact_requests_code_key on public.contact_requests (code);
alter table public.contact_requests drop constraint if exists contact_requests_code_format;
alter table public.contact_requests add constraint contact_requests_code_format
  check (code is null or code ~ '^SPARK-[0-9]{4}-[A-Z]{2,3}$');
create index if not exists contact_requests_email_recent on public.contact_requests (lower(email), created_at desc);

create or replace function public.spark_request_code()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  letters constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  prefix text := 'SPARK-' || to_char(now() at time zone 'Africa/Kinshasa', 'YYMM') || '-';
  candidate text;
  n int := 2;
begin
  if new.kind <> 'quote' then new.code := null; return new; end if;
  -- Toujours généré ici : un code envoyé par le navigateur est ignoré.
  for attempt in 1..60 loop
    if attempt > 40 then n := 3; end if;   -- mois très chargé : passage à 3 lettres
    candidate := prefix;
    for i in 1..n loop
      candidate := candidate || substr(letters, 1 + floor(random() * length(letters))::int, 1);
    end loop;
    if not exists (select 1 from public.contact_requests where code = candidate) then
      new.code := candidate;
      return new;
    end if;
  end loop;
  raise exception 'Impossible de générer un code de suivi unique';
end;
$$;
drop trigger if exists contact_requests_code on public.contact_requests;
create trigger contact_requests_code before insert on public.contact_requests
  for each row execute function public.spark_request_code();
