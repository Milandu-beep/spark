-- =====================================================================
-- SPARK – CRÉER · Schéma Supabase (version 2)
-- À exécuter dans Supabase › SQL Editor › New query › Run.
-- Le script peut être relancé sans risque. Il met aussi à niveau une
-- base créée avec la version 1 (table « admins »).
--
-- Contenu :
--   1. Équipe (staff) : profils, rôles admin / adjoint, permissions
--   2. Fonctions de sécurité utilisées par toutes les règles (RLS)
--   3. Contenu du site (site_content)
--   4. Demandes reçues par les formulaires (contact_requests)
--      + code de suivi SPARK-AAMM-XX des demandes de devis
--   5. Images : bucket public « spark-media » (contenus + photos de profil)
--   6. Messagerie interne (conversations, membres, messages) + temps réel
--   7. Premier administrateur (à faire une fois, en bas du fichier)
-- =====================================================================


-- ---------------------------------------------------------------------
-- 1. ÉQUIPE
-- ---------------------------------------------------------------------
create table if not exists public.staff (
  user_id      uuid primary key references auth.users (id) on delete cascade,
  username     text unique,
  first_name   text not null default '',
  last_name    text not null default '',
  email        text,
  phone        text,
  job_title    text,
  avatar_url   text,
  bio          text,
  role         text not null default 'adjoint',
  permissions  text[] not null default array['content', 'requests']::text[],
  active       boolean not null default true,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  last_seen_at timestamptz,
  constraint staff_role_valid check (role in ('admin', 'adjoint')),
  constraint staff_username_format check (username is null or username ~ '^[a-z0-9][a-z0-9._-]{2,29}$'),
  constraint staff_permissions_valid check (permissions <@ array['content', 'requests']::text[]),
  constraint staff_text_lengths check (
    char_length(first_name) <= 80 and char_length(last_name) <= 80 and
    coalesce(char_length(phone), 0) <= 40 and coalesce(char_length(job_title), 0) <= 80 and
    coalesce(char_length(bio), 0) <= 600 and coalesce(char_length(avatar_url), 0) <= 600)
);


-- ---------------------------------------------------------------------
-- 2. FONCTIONS DE SÉCURITÉ
-- ---------------------------------------------------------------------
-- Membre actif de l’équipe ?
create or replace function public.is_staff()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.staff where user_id = auth.uid() and active);
$$;

-- Administrateur actif ?
create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.staff where user_id = auth.uid() and active and role = 'admin');
$$;

-- A la permission p (« content » ou « requests ») ? Un admin les a toutes.
create or replace function public.has_perm(p text)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.staff
    where user_id = auth.uid() and active and (role = 'admin' or p = any (permissions))
  );
$$;

-- Connexion par identifiant : renvoie l’e-mail du compte actif correspondant.
create or replace function public.staff_login_email(p_login text)
returns text language sql stable security definer set search_path = public as $$
  select u.email
  from public.staff s join auth.users u on u.id = s.user_id
  where s.active and lower(s.username) = lower(trim(p_login))
  limit 1;
$$;
revoke all on function public.staff_login_email(text) from public;
grant execute on function public.staff_login_email(text) to anon, authenticated;

-- Séparation des rôles : chacun gère seul ses informations personnelles.
--  * Un membre modifie lui-même nom, prénom, photo, téléphone, fonction, infos.
--    E-mail et identifiant de connexion passent par la fonction Edge
--    « staff-admin » (action self_login), qui vérifie son mot de passe actuel.
--  * Un administrateur ne peut plus modifier les informations personnelles
--    d’un AUTRE membre (ni son mot de passe) : il garde le rôle, les
--    autorisations, la fonction, l’activation et la suppression du compte.
create or replace function public.staff_before_update()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null then
    if old.user_id = auth.uid() then
      -- Sur sa propre fiche : jamais l’identifiant ni l’e-mail en direct (fonction Edge),
      -- et un non-admin ne touche ni à son rôle, ni à ses autorisations, ni à son statut.
      new.username := old.username;
      new.email    := old.email;
      if not public.is_admin() then
        new.role        := old.role;
        new.permissions := old.permissions;
        new.active      := old.active;
      end if;
    else
      -- Fiche d’un autre membre (admin seulement, cf. RLS) : informations personnelles verrouillées.
      new.first_name           := old.first_name;
      new.last_name            := old.last_name;
      new.email                := old.email;
      new.phone                := old.phone;
      new.avatar_url           := old.avatar_url;
      new.bio                  := old.bio;
      new.username             := old.username;
      new.must_change_password := old.must_change_password;
      new.last_seen_at         := old.last_seen_at;
    end if;
  end if;
  new.user_id    := old.user_id;
  new.created_at := old.created_at;
  new.updated_at := now();
  if old.role = 'admin' and old.active and (new.role <> 'admin' or not new.active)
     and not exists (select 1 from public.staff where role = 'admin' and active and user_id <> old.user_id) then
    raise exception 'Il doit rester au moins un administrateur actif.';
  end if;
  return new;
end;
$$;
drop trigger if exists staff_before_update on public.staff;
create trigger staff_before_update before update on public.staff
  for each row execute function public.staff_before_update();

create or replace function public.staff_before_delete()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if old.role = 'admin' and old.active
     and not exists (select 1 from public.staff where role = 'admin' and active and user_id <> old.user_id) then
    raise exception 'Impossible de supprimer le dernier administrateur actif.';
  end if;
  return old;
end;
$$;
drop trigger if exists staff_before_delete on public.staff;
create trigger staff_before_delete before delete on public.staff
  for each row execute function public.staff_before_delete();

alter table public.staff enable row level security;
drop policy if exists "staff: lecture équipe" on public.staff;
create policy "staff: lecture équipe" on public.staff
  for select to authenticated using (user_id = auth.uid() or public.is_staff());
drop policy if exists "staff: modifier son profil ou admin" on public.staff;
create policy "staff: modifier son profil ou admin" on public.staff
  for update to authenticated
  using (user_id = auth.uid() or public.is_admin())
  with check (user_id = auth.uid() or public.is_admin());
drop policy if exists "staff: création admin" on public.staff;
create policy "staff: création admin" on public.staff
  for insert to authenticated with check (public.is_admin());
drop policy if exists "staff: suppression admin" on public.staff;
create policy "staff: suppression admin" on public.staff
  for delete to authenticated using (public.is_admin() and user_id <> auth.uid());


-- ---------------------------------------------------------------------
-- 3. CONTENU DU SITE (une ligne JSON « main »)
-- ---------------------------------------------------------------------
create table if not exists public.site_content (
  id         text primary key,
  data       jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users (id) on delete set null
);
alter table public.site_content enable row level security;
drop policy if exists "contenu: lecture publique" on public.site_content;
create policy "contenu: lecture publique" on public.site_content
  for select to anon, authenticated using (true);
drop policy if exists "contenu: création admin" on public.site_content;
drop policy if exists "contenu: création équipe" on public.site_content;
create policy "contenu: création équipe" on public.site_content
  for insert to authenticated with check (public.has_perm('content'));
drop policy if exists "contenu: modification admin" on public.site_content;
drop policy if exists "contenu: modification équipe" on public.site_content;
create policy "contenu: modification équipe" on public.site_content
  for update to authenticated using (public.has_perm('content')) with check (public.has_perm('content'));


-- ---------------------------------------------------------------------
-- 4. DEMANDES REÇUES (formulaires de devis et de contact)
-- ---------------------------------------------------------------------
create table if not exists public.contact_requests (
  id           bigint generated always as identity primary key,
  created_at   timestamptz not null default now(),
  kind         text not null check (kind in ('quote', 'contact')),
  name         text not null check (char_length(name) between 1 and 200),
  email        text not null check (char_length(email) between 3 and 200),
  organisation text check (char_length(organisation) <= 200),
  need         text check (char_length(need) <= 200),
  subject      text check (char_length(subject) <= 200),
  message      text not null check (char_length(message) between 1 and 5000),
  lang         text check (char_length(lang) <= 5),
  page         text check (char_length(page) <= 30),
  status       text not null default 'new' check (status in ('new', 'review', 'done'))
);
alter table public.contact_requests enable row level security;
drop policy if exists "demandes: envoi public" on public.contact_requests;
create policy "demandes: envoi public" on public.contact_requests
  for insert to anon, authenticated with check (status = 'new');
drop policy if exists "demandes: lecture admin" on public.contact_requests;
drop policy if exists "demandes: lecture équipe" on public.contact_requests;
create policy "demandes: lecture équipe" on public.contact_requests
  for select to authenticated using (public.has_perm('requests'));
drop policy if exists "demandes: mise à jour admin" on public.contact_requests;
drop policy if exists "demandes: mise à jour équipe" on public.contact_requests;
create policy "demandes: mise à jour équipe" on public.contact_requests
  for update to authenticated using (public.has_perm('requests')) with check (public.has_perm('requests'));
drop policy if exists "demandes: suppression admin" on public.contact_requests;
drop policy if exists "demandes: suppression équipe" on public.contact_requests;
create policy "demandes: suppression équipe" on public.contact_requests
  for delete to authenticated using (public.has_perm('requests'));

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

-- ---------------------------------------------------------------------
-- 4 bis. SUIVI DES DEMANDES (états, réponse, page de suivi)
-- ---------------------------------------------------------------------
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


-- ---------------------------------------------------------------------
-- 5. IMAGES (bucket public « spark-media »)
--    - dossiers settings/, products/, projects/… : membres ayant « content »
--    - dossier avatars/<identifiant utilisateur>/ : chaque membre, pour sa photo
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('spark-media', 'spark-media', true, 5242880, array['image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do update set public = true, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "images: lecture publique" on storage.objects;
create policy "images: lecture publique" on storage.objects
  for select to anon, authenticated using (bucket_id = 'spark-media');
drop policy if exists "images: ajout admin" on storage.objects;
drop policy if exists "images: ajout équipe" on storage.objects;
create policy "images: ajout équipe" on storage.objects
  for insert to authenticated with check (
    bucket_id = 'spark-media' and (
      (public.has_perm('content') and name not like 'avatars/%')
      or (public.is_staff() and name like 'avatars/' || auth.uid()::text || '/%')));
drop policy if exists "images: modification admin" on storage.objects;
drop policy if exists "images: modification équipe" on storage.objects;
create policy "images: modification équipe" on storage.objects
  for update to authenticated using (
    bucket_id = 'spark-media' and (
      (public.has_perm('content') and name not like 'avatars/%')
      or (public.is_staff() and name like 'avatars/' || auth.uid()::text || '/%')));
drop policy if exists "images: suppression admin" on storage.objects;
drop policy if exists "images: suppression équipe" on storage.objects;
create policy "images: suppression équipe" on storage.objects
  for delete to authenticated using (
    bucket_id = 'spark-media' and (
      (public.has_perm('content') and name not like 'avatars/%')
      or (public.is_staff() and name like 'avatars/' || auth.uid()::text || '/%')));


-- ---------------------------------------------------------------------
-- 6. MESSAGERIE INTERNE
-- ---------------------------------------------------------------------
create table if not exists public.chat_conversations (
  id              uuid primary key default gen_random_uuid(),
  kind            text not null check (kind in ('direct', 'group')),
  title           text check (char_length(title) <= 80),
  direct_key      text unique,                 -- « uuidA:uuidB » pour une discussion à deux
  created_by      uuid references auth.users (id) on delete set null,
  created_at      timestamptz not null default now(),
  last_message_at timestamptz not null default now()
);

create table if not exists public.chat_members (
  conversation_id uuid not null references public.chat_conversations (id) on delete cascade,
  user_id         uuid not null references public.staff (user_id) on delete cascade,
  joined_at       timestamptz not null default now(),
  last_read_at    timestamptz not null default now(),
  primary key (conversation_id, user_id)
);
create index if not exists chat_members_user_idx on public.chat_members (user_id);

create table if not exists public.chat_messages (
  id              bigint generated always as identity primary key,
  conversation_id uuid not null references public.chat_conversations (id) on delete cascade,
  sender_id       uuid default auth.uid() references public.staff (user_id) on delete set null,
  body            text not null check (char_length(body) between 1 and 4000),
  created_at      timestamptz not null default now()
);
create index if not exists chat_messages_conv_idx on public.chat_messages (conversation_id, created_at desc);

-- Membre (actif) de la conversation ?
create or replace function public.is_member(conv uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.is_staff() and exists (
    select 1 from public.chat_members where conversation_id = conv and user_id = auth.uid());
$$;

alter table public.chat_conversations enable row level security;
drop policy if exists "chat: voir ses conversations" on public.chat_conversations;
create policy "chat: voir ses conversations" on public.chat_conversations
  for select to authenticated using (public.is_member(id));

alter table public.chat_members enable row level security;
drop policy if exists "chat: voir les membres" on public.chat_members;
create policy "chat: voir les membres" on public.chat_members
  for select to authenticated using (public.is_member(conversation_id));
drop policy if exists "chat: marquer comme lu" on public.chat_members;
create policy "chat: marquer comme lu" on public.chat_members
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
-- Seule la colonne last_read_at est modifiable par un membre.
revoke insert, update, delete on public.chat_members from anon, authenticated;
grant update (last_read_at) on public.chat_members to authenticated;
revoke insert, update, delete on public.chat_conversations from anon, authenticated;

alter table public.chat_messages enable row level security;
drop policy if exists "chat: lire les messages" on public.chat_messages;
create policy "chat: lire les messages" on public.chat_messages
  for select to authenticated using (public.is_member(conversation_id));
drop policy if exists "chat: envoyer un message" on public.chat_messages;
create policy "chat: envoyer un message" on public.chat_messages
  for insert to authenticated with check (sender_id = auth.uid() and public.is_member(conversation_id));
drop policy if exists "chat: supprimer son message" on public.chat_messages;
create policy "chat: supprimer son message" on public.chat_messages
  for delete to authenticated using (sender_id = auth.uid());
revoke update on public.chat_messages from anon, authenticated;

-- Après chaque message : date de la conversation, et l’expéditeur l’a « lu ».
create or replace function public.chat_after_message()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  update public.chat_conversations set last_message_at = new.created_at where id = new.conversation_id;
  update public.chat_members set last_read_at = new.created_at
    where conversation_id = new.conversation_id and user_id = new.sender_id;
  return new;
end;
$$;
drop trigger if exists chat_after_message on public.chat_messages;
create trigger chat_after_message after insert on public.chat_messages
  for each row execute function public.chat_after_message();

-- Ouvrir (ou retrouver) une discussion à deux.
create or replace function public.chat_open_direct(p_other uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare k text; conv uuid;
begin
  if not public.is_staff() then raise exception 'Accès refusé'; end if;
  if p_other = auth.uid() then raise exception 'Choisissez un autre membre'; end if;
  if not exists (select 1 from public.staff where user_id = p_other and active) then
    raise exception 'Membre introuvable ou inactif';
  end if;
  k := least(auth.uid()::text, p_other::text) || ':' || greatest(auth.uid()::text, p_other::text);
  insert into public.chat_conversations (kind, direct_key, created_by)
    values ('direct', k, auth.uid()) on conflict (direct_key) do nothing;
  select id into conv from public.chat_conversations where direct_key = k;
  insert into public.chat_members (conversation_id, user_id)
    values (conv, auth.uid()), (conv, p_other) on conflict do nothing;
  return conv;
end;
$$;

-- Créer un groupe de discussion.
create or replace function public.chat_create_group(p_title text, p_members uuid[])
returns uuid language plpgsql security definer set search_path = public as $$
declare conv uuid;
begin
  if not public.is_staff() then raise exception 'Accès refusé'; end if;
  if coalesce(trim(p_title), '') = '' then raise exception 'Donnez un nom au groupe'; end if;
  insert into public.chat_conversations (kind, title, created_by)
    values ('group', left(trim(p_title), 80), auth.uid()) returning id into conv;
  insert into public.chat_members (conversation_id, user_id)
    select conv, s.user_id from public.staff s
    where s.active and (s.user_id = auth.uid() or s.user_id = any (p_members))
    on conflict do nothing;
  return conv;
end;
$$;

-- Boîte de réception : conversations, dernier message, non-lus (remplacée en version 3).
drop function if exists public.chat_inbox();
create or replace function public.chat_inbox()
returns table (id uuid, kind text, title text, last_message_at timestamptz, last_body text,
               last_sender uuid, unread integer, other_id uuid, member_count integer)
language sql stable security definer set search_path = public as $$
  select c.id, c.kind, c.title, c.last_message_at, lm.body, lm.sender_id,
    (select count(*) from public.chat_messages m
      where m.conversation_id = c.id and m.created_at > me.last_read_at
        and m.sender_id is distinct from auth.uid())::int,
    (select cm.user_id from public.chat_members cm
      where cm.conversation_id = c.id and cm.user_id <> auth.uid() limit 1),
    (select count(*) from public.chat_members cm where cm.conversation_id = c.id)::int
  from public.chat_members me
  join public.chat_conversations c on c.id = me.conversation_id
  left join lateral (
    select m.body, m.sender_id from public.chat_messages m
    where m.conversation_id = c.id order by m.created_at desc, m.id desc limit 1) lm on true
  where me.user_id = auth.uid() and public.is_staff()
  order by c.last_message_at desc;
$$;

-- Marquer une conversation comme lue (heure du serveur).
create or replace function public.chat_mark_read(p_conv uuid)
returns void language sql security definer set search_path = public as $$
  update public.chat_members set last_read_at = now()
  where conversation_id = p_conv and user_id = auth.uid() and public.is_staff();
$$;

revoke all on function public.chat_open_direct(uuid), public.chat_create_group(text, uuid[]), public.chat_inbox(), public.chat_mark_read(uuid) from public, anon;
grant execute on function public.chat_open_direct(uuid), public.chat_create_group(text, uuid[]), public.chat_inbox(), public.chat_mark_read(uuid) to authenticated;

-- Groupe « Équipe Spark » : chaque membre y est ajouté automatiquement.
insert into public.chat_conversations (id, kind, title)
values ('00000000-0000-0000-0000-00000000a001', 'group', 'Équipe Spark')
on conflict (id) do nothing;

create or replace function public.staff_after_insert()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.chat_members (conversation_id, user_id)
    values ('00000000-0000-0000-0000-00000000a001', new.user_id) on conflict do nothing;
  return new;
end;
$$;
drop trigger if exists staff_after_insert on public.staff;
create trigger staff_after_insert after insert on public.staff
  for each row execute function public.staff_after_insert();

-- Temps réel pour les nouveaux messages (les règles RLS restent appliquées).
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables
                     where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'chat_messages') then
    alter publication supabase_realtime add table public.chat_messages;
  end if;
end $$;


-- ---------------------------------------------------------------------
-- Mise à niveau depuis la version 1 (table « admins ») : chaque ancien
-- admin devient administrateur dans « staff ». La table « admins » n’est
-- plus utilisée et peut être supprimée ensuite.
-- ---------------------------------------------------------------------
do $$
begin
  if to_regclass('public.admins') is not null then
    insert into public.staff (user_id, role, email, username)
      select a.user_id, 'admin', u.email, null
      from public.admins a join auth.users u on u.id = a.user_id
    on conflict (user_id) do nothing;
  end if;
end $$;

insert into public.chat_members (conversation_id, user_id)
  select '00000000-0000-0000-0000-00000000a001', user_id from public.staff
on conflict do nothing;


-- ---------------------------------------------------------------------
-- 7. PREMIER ADMINISTRATEUR (une seule fois)
-- a) Authentication › Users › Add user : e-mail + mot de passe,
--    cochez « Auto Confirm User ».
-- b) Exécutez ensuite (en adaptant l’e-mail, l’identifiant, le nom) :
--
-- insert into public.staff (user_id, role, username, first_name, last_name, email)
-- select id, 'admin', 'admin', 'Prénom', 'Nom', email
-- from auth.users where email = 'admin@votre-domaine.com'
-- on conflict (user_id) do update set role = 'admin', active = true;
--
-- Les membres suivants (administrateurs ou adjoints) se créent depuis
-- l’admin › Équipe, grâce à la fonction Edge « staff-admin ».
-- ---------------------------------------------------------------------


-- =====================================================================
-- VERSION 3
--   8. Changement de mot de passe obligatoire à la première connexion
--   9. Demandes de réinitialisation adressées à l’administrateur (sans e-mail)
--  10. Journal d’activité (qui a fait quoi) et historique des publications
--  11. Messagerie : thèmes de discussion, retrait de messages
-- =====================================================================

-- 8. --------------------------------------------------------------------
alter table public.staff add column if not exists must_change_password boolean not null default false;


-- 9. --------------------------------------------------------------------
create table if not exists public.password_reset_requests (
  id         bigint generated always as identity primary key,
  user_id    uuid not null references public.staff (user_id) on delete cascade,
  created_at timestamptz not null default now(),
  status     text not null default 'pending' check (status in ('pending', 'done'))
);
alter table public.password_reset_requests enable row level security;
drop policy if exists "réinitialisation: lecture admin" on public.password_reset_requests;
create policy "réinitialisation: lecture admin" on public.password_reset_requests
  for select to authenticated using (public.is_admin());
drop policy if exists "réinitialisation: traitement admin" on public.password_reset_requests;
create policy "réinitialisation: traitement admin" on public.password_reset_requests
  for update to authenticated using (public.is_admin()) with check (public.is_admin());

-- Appelée depuis « Mot de passe oublié ». Ne révèle jamais si le compte existe.
create or replace function public.request_password_reset(p_login text)
returns void language plpgsql security definer set search_path = public as $$
declare uid uuid;
begin
  select s.user_id into uid
  from public.staff s join auth.users u on u.id = s.user_id
  where s.active and (lower(s.username) = lower(trim(p_login)) or lower(u.email) = lower(trim(p_login)))
  limit 1;
  if uid is null then return; end if;
  if exists (select 1 from public.password_reset_requests
             where user_id = uid and status = 'pending' and created_at > now() - interval '15 minutes') then
    return;
  end if;
  insert into public.password_reset_requests (user_id) values (uid);
end;
$$;
revoke all on function public.request_password_reset(text) from public;
grant execute on function public.request_password_reset(text) to anon, authenticated;


-- 10. -------------------------------------------------------------------
create table if not exists public.activity_log (
  id         bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  actor_id   uuid default auth.uid() references public.staff (user_id) on delete set null,
  action     text not null check (char_length(action) <= 60),
  target     text check (char_length(target) <= 300),
  details    jsonb
);
create index if not exists activity_log_created_idx on public.activity_log (created_at desc);
alter table public.activity_log enable row level security;
drop policy if exists "journal: écrire ses actions" on public.activity_log;
create policy "journal: écrire ses actions" on public.activity_log
  for insert to authenticated with check (actor_id = auth.uid() and public.is_staff());
drop policy if exists "journal: lecture" on public.activity_log;
create policy "journal: lecture" on public.activity_log
  for select to authenticated using (public.is_admin() or actor_id = auth.uid());
revoke update, delete on public.activity_log from anon, authenticated;

-- Chaque publication du contenu est conservée (50 dernières), avec son auteur.
create table if not exists public.site_content_history (
  id           bigint generated always as identity primary key,
  content_id   text not null,
  data         jsonb not null,
  published_at timestamptz not null default now(),
  published_by uuid references auth.users (id) on delete set null
);
create index if not exists site_content_history_idx on public.site_content_history (content_id, published_at desc);
alter table public.site_content_history enable row level security;
drop policy if exists "historique: lecture équipe contenu" on public.site_content_history;
create policy "historique: lecture équipe contenu" on public.site_content_history
  for select to authenticated using (public.has_perm('content'));
revoke insert, update, delete on public.site_content_history from anon, authenticated;

create or replace function public.site_content_after_write()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.site_content_history (content_id, data, published_at, published_by)
    values (new.id, new.data, coalesce(new.updated_at, now()), coalesce(new.updated_by, auth.uid()));
  delete from public.site_content_history h
    where h.content_id = new.id and h.id not in (
      select id from public.site_content_history where content_id = new.id order by published_at desc, id desc limit 50);
  return new;
end;
$$;
drop trigger if exists site_content_after_write on public.site_content;
create trigger site_content_after_write after insert or update on public.site_content
  for each row execute function public.site_content_after_write();


-- 11. -------------------------------------------------------------------
alter table public.chat_conversations add column if not exists theme text not null default 'spark';
alter table public.chat_conversations drop constraint if exists chat_conversations_theme_check;
alter table public.chat_conversations add constraint chat_conversations_theme_check
  check (theme in ('spark', 'ocean', 'foret', 'lavande', 'corail', 'rose', 'nuit'));

alter table public.chat_messages add column if not exists kind text not null default 'text';
alter table public.chat_messages add column if not exists deleted_at timestamptz;
alter table public.chat_messages drop constraint if exists chat_messages_kind_check;
alter table public.chat_messages add constraint chat_messages_kind_check check (kind in ('text', 'system'));
alter table public.chat_messages drop constraint if exists chat_messages_body_check;
alter table public.chat_messages add constraint chat_messages_body_check
  check (char_length(body) <= 4000 and (deleted_at is not null or char_length(body) >= 1));

-- Les membres n’envoient que des messages texte ; les messages système viennent des fonctions.
drop policy if exists "chat: envoyer un message" on public.chat_messages;
create policy "chat: envoyer un message" on public.chat_messages
  for insert to authenticated
  with check (sender_id = auth.uid() and kind = 'text' and deleted_at is null and public.is_member(conversation_id));
drop policy if exists "chat: supprimer son message" on public.chat_messages;

-- Messages masqués « pour moi ».
create table if not exists public.chat_hidden (
  message_id bigint not null references public.chat_messages (id) on delete cascade,
  user_id    uuid not null default auth.uid() references public.staff (user_id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (message_id, user_id)
);
alter table public.chat_hidden enable row level security;
drop policy if exists "chat: voir ses messages masqués" on public.chat_hidden;
create policy "chat: voir ses messages masqués" on public.chat_hidden
  for select to authenticated using (user_id = auth.uid());
revoke insert, update, delete on public.chat_hidden from anon, authenticated;

-- Retirer pour tout le monde (ses propres messages) : le texte est effacé.
create or replace function public.chat_unsend(p_msg bigint)
returns void language plpgsql security definer set search_path = public as $$
begin
  update public.chat_messages set body = '', deleted_at = now()
    where id = p_msg and sender_id = auth.uid() and kind = 'text' and deleted_at is null and public.is_staff();
  if not found then raise exception 'Message introuvable ou déjà retiré'; end if;
end;
$$;

-- Retirer pour moi (n’importe quel message de mes conversations).
create or replace function public.chat_hide(p_msg bigint)
returns void language plpgsql security definer set search_path = public as $$
declare conv uuid;
begin
  select conversation_id into conv from public.chat_messages where id = p_msg;
  if conv is null or not public.is_member(conv) then raise exception 'Accès refusé'; end if;
  insert into public.chat_hidden (message_id, user_id) values (p_msg, auth.uid()) on conflict do nothing;
end;
$$;

-- Changer le thème d’une discussion (visible par tous ses membres).
create or replace function public.chat_set_theme(p_conv uuid, p_theme text)
returns void language plpgsql security definer set search_path = public as $$
declare who text;
begin
  if not public.is_member(p_conv) then raise exception 'Accès refusé'; end if;
  update public.chat_conversations set theme = p_theme where id = p_conv;
  select coalesce(nullif(first_name, ''), username, 'Quelqu’un') into who from public.staff where user_id = auth.uid();
  insert into public.chat_messages (conversation_id, sender_id, kind, body)
    values (p_conv, auth.uid(), 'system', who || ' a changé le thème de la discussion.');
end;
$$;

revoke all on function public.chat_unsend(bigint), public.chat_hide(bigint), public.chat_set_theme(uuid, text) from public, anon;
grant execute on function public.chat_unsend(bigint), public.chat_hide(bigint), public.chat_set_theme(uuid, text) to authenticated;

-- Boîte de réception enrichie (thème, type du dernier message, message retiré).
drop function if exists public.chat_inbox();
create or replace function public.chat_inbox()
returns table (id uuid, kind text, title text, theme text, last_message_at timestamptz, last_body text,
               last_sender uuid, last_kind text, last_deleted boolean, unread integer, other_id uuid, member_count integer)
language sql stable security definer set search_path = public as $$
  select c.id, c.kind, c.title, c.theme, c.last_message_at, lm.body, lm.sender_id, lm.kind, lm.deleted_at is not null,
    (select count(*) from public.chat_messages m
      where m.conversation_id = c.id and m.created_at > me.last_read_at
        and m.sender_id is distinct from auth.uid() and m.deleted_at is null and m.kind = 'text'
        and not exists (select 1 from public.chat_hidden h where h.message_id = m.id and h.user_id = auth.uid()))::int,
    (select cm.user_id from public.chat_members cm
      where cm.conversation_id = c.id and cm.user_id <> auth.uid() limit 1),
    (select count(*) from public.chat_members cm where cm.conversation_id = c.id)::int
  from public.chat_members me
  join public.chat_conversations c on c.id = me.conversation_id
  left join lateral (
    select m.body, m.sender_id, m.kind, m.deleted_at from public.chat_messages m
    where m.conversation_id = c.id
      and not exists (select 1 from public.chat_hidden h where h.message_id = m.id and h.user_id = auth.uid())
    order by m.created_at desc, m.id desc limit 1) lm on true
  where me.user_id = auth.uid() and public.is_staff()
  order by c.last_message_at desc;
$$;
revoke all on function public.chat_inbox() from public, anon;
grant execute on function public.chat_inbox() to authenticated;

-- Temps réel : changements de thème.
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables
                     where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'chat_conversations') then
    alter publication supabase_realtime add table public.chat_conversations;
  end if;
end $$;

-- Durcissement : fonctions de déclencheur jamais appelables par l’API,
-- fonctions de contrôle d’accès réservées aux utilisateurs connectés.
revoke execute on function public.chat_after_message(), public.site_content_after_write(), public.staff_after_insert(),
  public.staff_before_delete(), public.staff_before_update() from public, anon, authenticated;
revoke execute on function public.is_staff(), public.is_admin(), public.has_perm(text), public.is_member(uuid) from public, anon;
grant execute on function public.is_staff(), public.is_admin(), public.has_perm(text), public.is_member(uuid) to authenticated;
