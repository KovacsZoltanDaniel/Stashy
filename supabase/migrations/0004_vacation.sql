create table public.vacation_funds (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null unique references public.households (id) on delete cascade,
  title text not null default '' check (char_length(title) <= 60),
  goal_cents bigint check (goal_cents is null or goal_cents > 0),
  starting_cents bigint not null default 0 check (starting_cents >= 0),
  created_at timestamptz not null default now()
);

-- Mozgások:
--   deposit = a tag "most nálam" pénzéből a keretbe kerül
--   return  = a keretből visszakerül a tag "most nálam" összegébe (vissza a közös összegbe)
--   spent   = elköltöttük, a pénz kikerül a rendszerből (a member_id az, aki felvezette)
create table public.vacation_moves (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  member_id uuid not null references public.members (id),
  kind text not null check (kind in ('deposit', 'return', 'spent')),
  amount_cents bigint not null check (amount_cents > 0),
  moved_on date not null default current_date,
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);

create index vacation_moves_household_idx on public.vacation_moves (household_id, moved_on desc);

-- A keretet a létrehozó állíthatja; egyedül és párban bármelyik tag; baráti módban csak a létrehozó.
create function public.can_manage_vacation(hid uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.is_member(hid)
    and (
      public.is_creator(hid)
      or exists (select 1 from public.households h where h.id = hid and h.usage_mode <> 'friends')
    );
$$;

-- --------------------------------------------------------------- RLS szabályok

alter table public.vacation_funds enable row level security;
alter table public.vacation_moves enable row level security;

create policy vacation_funds_select on public.vacation_funds
  for select to authenticated using (public.is_member(household_id));
create policy vacation_funds_insert on public.vacation_funds
  for insert to authenticated with check (public.can_manage_vacation(household_id));
create policy vacation_funds_update on public.vacation_funds
  for update to authenticated
  using (public.can_manage_vacation(household_id))
  with check (public.can_manage_vacation(household_id));

create policy vacation_moves_select on public.vacation_moves
  for select to authenticated using (public.is_member(household_id));
create policy vacation_moves_insert on public.vacation_moves
  for insert to authenticated with check (public.can_write_for(household_id, member_id));
create policy vacation_moves_delete on public.vacation_moves
  for delete to authenticated using (public.can_write_for(household_id, member_id));

revoke all on public.vacation_funds, public.vacation_moves from anon, authenticated;
grant select on public.vacation_funds to authenticated;
grant insert (household_id, title, goal_cents, starting_cents) on public.vacation_funds to authenticated;
grant update (title, goal_cents, starting_cents) on public.vacation_funds to authenticated;
grant select, insert, delete on public.vacation_moves to authenticated;

-- --------------------------------------------- élő frissítés a másik telefonon

alter publication supabase_realtime
  add table public.vacation_funds, public.vacation_moves;
