-- Studietimer: online leaderbord
-- Plak dit volledige bestand in Supabase → SQL Editor → New query → Run.
-- Je mag het gerust opnieuw uitvoeren: het is idempotent.
--
-- Beveiliging (Row Level Security):
--  * iedereen krijgt een anoniem account (geen e-mail, geen wachtwoord);
--  * je ziet enkel de scores van groepen waar je zelf lid van bent;
--  * je kan enkel je eigen score aanpassen of jezelf uit een groep halen;
--  * groepen kan je niet opsommen: je moet de code kennen om mee te doen.

create table if not exists public.groups (
  code        text primary key check (code ~ '^[A-HJ-NP-Z2-9]{6}$'),
  name        text not null check (char_length(name) between 1 and 40),
  created_by  uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at  timestamptz not null default now()
);

create table if not exists public.members (
  group_code    text not null references public.groups (code) on delete cascade,
  user_id       uuid not null default auth.uid() references auth.users (id) on delete cascade,
  nickname      text not null check (char_length(nickname) between 1 and 24),
  week_start    date not null,
  week_minutes  integer not null default 0 check (week_minutes between 0 and 10080),
  week_blocks   integer not null default 0 check (week_blocks between 0 and 1000),
  total_minutes integer not null default 0 check (total_minutes between 0 and 10000000),
  streak        integer not null default 0 check (streak between 0 and 10000),
  updated_at    timestamptz not null default now(),
  primary key (group_code, user_id)
);

create index if not exists members_user_idx on public.members (user_id);

alter table public.groups  enable row level security;
alter table public.members enable row level security;

-- Hulpfunctie (security definer om oneindige recursie in de RLS-regels te vermijden)
create or replace function public.is_member(g text)
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select exists (select 1 from public.members m where m.group_code = g and m.user_id = auth.uid());
$$;

revoke all on function public.is_member(text) from public, anon;
grant execute on function public.is_member(text) to authenticated;

-- Enkel ingelogde (ook anonieme) gebruikers; de rol "anon" krijgt niets.
revoke all on public.groups, public.members from anon;
grant select, insert on public.groups to authenticated;
grant select, insert, update, delete on public.members to authenticated;

-- groups
drop policy if exists groups_select on public.groups;
create policy groups_select on public.groups for select to authenticated
  using (created_by = auth.uid() or public.is_member(code));

drop policy if exists groups_insert on public.groups;
create policy groups_insert on public.groups for insert to authenticated
  with check (created_by = auth.uid());

-- members
drop policy if exists members_select on public.members;
create policy members_select on public.members for select to authenticated
  using (public.is_member(group_code));

drop policy if exists members_insert on public.members;
create policy members_insert on public.members for insert to authenticated
  with check (user_id = auth.uid());

drop policy if exists members_update on public.members;
create policy members_update on public.members for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists members_delete on public.members;
create policy members_delete on public.members for delete to authenticated
  using (user_id = auth.uid());

-- updated_at altijd door de server laten invullen
create or replace function public.touch_updated_at()
returns trigger language plpgsql set search_path = public as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists members_touch on public.members;
create trigger members_touch before insert or update on public.members
  for each row execute function public.touch_updated_at();
