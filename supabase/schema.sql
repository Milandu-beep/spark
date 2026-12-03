-- =====================================================================
-- SPARK – CRÉER · Schéma Supabase
-- À exécuter une fois dans Supabase › SQL Editor › New query › Run.
-- Crée : le contenu du site, la liste des administrateurs, les demandes
-- reçues par les formulaires, le bucket d’images et toutes les règles
-- de sécurité (RLS). Le script peut être relancé sans risque.
-- =====================================================================

-- 1. Administrateurs ---------------------------------------------------
create table if not exists public.admins (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

-- Fonction utilisée par toutes les règles : l’utilisateur connecté est-il admin ?
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.admins where user_id = auth.uid());
$$;

alter table public.admins enable row level security;
drop policy if exists "admins: lire sa propre ligne" on public.admins;
create policy "admins: lire sa propre ligne" on public.admins
  for select to authenticated using (user_id = auth.uid());
-- Aucune règle d’écriture : on ajoute un admin uniquement depuis le SQL Editor (étape 5).

-- 2. Contenu du site (une ligne JSON « main ») ---------------------------
create table if not exists public.site_content (
  id         text primary key,
  data       jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users (id)
);

alter table public.site_content enable row level security;
drop policy if exists "contenu: lecture publique" on public.site_content;
create policy "contenu: lecture publique" on public.site_content
  for select to anon, authenticated using (true);
drop policy if exists "contenu: création admin" on public.site_content;
create policy "contenu: création admin" on public.site_content
  for insert to authenticated with check (public.is_admin());
drop policy if exists "contenu: modification admin" on public.site_content;
create policy "contenu: modification admin" on public.site_content
  for update to authenticated using (public.is_admin()) with check (public.is_admin());

-- 3. Demandes envoyées par les formulaires ------------------------------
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
  status       text not null default 'new' check (status in ('new', 'done'))
);

alter table public.contact_requests enable row level security;
drop policy if exists "demandes: envoi public" on public.contact_requests;
create policy "demandes: envoi public" on public.contact_requests
  for insert to anon, authenticated with check (status = 'new');
drop policy if exists "demandes: lecture admin" on public.contact_requests;
create policy "demandes: lecture admin" on public.contact_requests
  for select to authenticated using (public.is_admin());
drop policy if exists "demandes: mise à jour admin" on public.contact_requests;
create policy "demandes: mise à jour admin" on public.contact_requests
  for update to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists "demandes: suppression admin" on public.contact_requests;
create policy "demandes: suppression admin" on public.contact_requests
  for delete to authenticated using (public.is_admin());

-- 4. Images : bucket public « spark-media » -----------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('spark-media', 'spark-media', true, 5242880, array['image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do update set public = true, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "images: lecture publique" on storage.objects;
create policy "images: lecture publique" on storage.objects
  for select to anon, authenticated using (bucket_id = 'spark-media');
drop policy if exists "images: ajout admin" on storage.objects;
create policy "images: ajout admin" on storage.objects
  for insert to authenticated with check (bucket_id = 'spark-media' and public.is_admin());
drop policy if exists "images: modification admin" on storage.objects;
create policy "images: modification admin" on storage.objects
  for update to authenticated using (bucket_id = 'spark-media' and public.is_admin());
drop policy if exists "images: suppression admin" on storage.objects;
create policy "images: suppression admin" on storage.objects
  for delete to authenticated using (bucket_id = 'spark-media' and public.is_admin());

-- 5. Déclarer un administrateur -----------------------------------------
-- a) Créez d’abord l’utilisateur : Authentication › Users › Add user
--    (e-mail + mot de passe, cochez « Auto Confirm User »).
-- b) Puis exécutez, en remplaçant l’adresse :
-- insert into public.admins (user_id)
-- select id from auth.users where email = 'admin@votre-domaine.com'
-- on conflict do nothing;
