create extension if not exists pgcrypto;

-- ---------------------------------------------------------------- táblák

create table public.households (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 60),
  currency text not null default 'RON' check (currency in ('RON', 'HUF', 'EUR')),
  usage_mode text not null default 'couple' check (usage_mode in ('solo', 'couple', 'friends')),
  pot_mode text not null default 'shared' check (pot_mode in ('shared', 'tracking')),
  modules jsonb not null default
    '{"food": true, "car": true, "bills": false, "vacation": true, "piggy": true, "chart": true}'::jsonb,
  created_by uuid not null references auth.users (id),
  created_at timestamptz not null default now()
);

create table public.members (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  display_name text not null check (char_length(display_name) between 1 and 40),
  avatar_url text,
  color text not null default '#B0DFF3',
  role text not null default 'member' check (role in ('creator', 'member')),
  pay_day int check (pay_day between 1 and 28),
  pay_day_last boolean not null default false,
  active boolean not null default true,
  joined_at timestamptz not null default now(),
  unique (household_id, user_id)
);

create index members_user_idx on public.members (user_id);

create table public.invites (
  code text primary key,
  household_id uuid not null references public.households (id) on delete cascade,
  created_by uuid not null references auth.users (id),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '7 days',
  used_by uuid references auth.users (id),
  used_at timestamptz
);

-- ------------------------------------------------- segédfüggvények (RLS-hez)

create or replace function public.is_member(hid uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.members
    where household_id = hid and user_id = auth.uid() and active
  );
$$;

create or replace function public.is_creator(hid uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.members
    where household_id = hid and user_id = auth.uid() and active and role = 'creator'
  );
$$;

-- --------------------------------------------------------------- RLS szabályok

alter table public.households enable row level security;
alter table public.members enable row level security;
alter table public.invites enable row level security;

create policy households_select on public.households
  for select to authenticated using (public.is_member(id));

create policy households_update on public.households
  for update to authenticated
  using (public.is_creator(id)) with check (public.is_creator(id));

create policy members_select on public.members
  for select to authenticated using (public.is_member(household_id));

create policy members_update_self on public.members
  for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy invites_select on public.invites
  for select to authenticated using (public.is_creator(household_id));

-- Jogosultságok: közvetlen írás csak a felsorolt oszlopokra, minden más függvényen át megy.
revoke all on public.households, public.members, public.invites from anon, authenticated;

grant select on public.households, public.members, public.invites to authenticated;
grant update (name, currency, usage_mode, pot_mode, modules) on public.households to authenticated;
grant update (display_name, avatar_url, color, pay_day, pay_day_last) on public.members to authenticated;

-- ---------------------------------------------------------------- függvények

create or replace function public.create_household(
  p_name text,
  p_currency text,
  p_usage_mode text,
  p_pot_mode text,
  p_display_name text
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  hid uuid;
begin
  if auth.uid() is null then
    raise exception 'not_authenticated';
  end if;

  insert into public.households (name, currency, usage_mode, pot_mode, created_by)
  values (p_name, p_currency, p_usage_mode, p_pot_mode, auth.uid())
  returning id into hid;

  insert into public.members (household_id, user_id, display_name, role)
  values (hid, auth.uid(), p_display_name, 'creator');

  return hid;
end;
$$;

create or replace function public.create_invite(p_household uuid)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  new_code text;
  alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  i int;
begin
  if not public.is_creator(p_household) then
    raise exception 'not_creator';
  end if;

  if (select count(*) from public.members where household_id = p_household and active) >= 6 then
    raise exception 'household_full';
  end if;

  loop
    new_code := '';
    for i in 1..6 loop
      new_code := new_code || substr(alphabet, 1 + floor(random() * length(alphabet))::int, 1);
    end loop;
    exit when not exists (select 1 from public.invites where code = new_code);
  end loop;

  insert into public.invites (code, household_id, created_by)
  values (new_code, p_household, auth.uid());

  return new_code;
end;
$$;

create or replace function public.join_household(p_code text, p_display_name text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  inv public.invites%rowtype;
begin
  if auth.uid() is null then
    raise exception 'not_authenticated';
  end if;

  select * into inv from public.invites
  where code = upper(trim(p_code)) for update;

  if not found or inv.used_by is not null or inv.expires_at < now() then
    raise exception 'invalid_code';
  end if;

  if exists (
    select 1 from public.members
    where household_id = inv.household_id and user_id = auth.uid() and active
  ) then
    raise exception 'already_member';
  end if;

  if (select count(*) from public.members where household_id = inv.household_id and active) >= 6 then
    raise exception 'household_full';
  end if;

  insert into public.members (household_id, user_id, display_name, role)
  values (inv.household_id, auth.uid(), p_display_name, 'member')
  on conflict (household_id, user_id)
    do update set active = true, display_name = excluded.display_name;

  update public.invites set used_by = auth.uid(), used_at = now() where code = inv.code;

  return inv.household_id;
end;
$$;

revoke all on function public.create_household(text, text, text, text, text) from public, anon;
revoke all on function public.create_invite(uuid) from public, anon;
revoke all on function public.join_household(text, text) from public, anon;
grant execute on function public.create_household(text, text, text, text, text) to authenticated;
grant execute on function public.create_invite(uuid) to authenticated;
grant execute on function public.join_household(text, text) to authenticated;
