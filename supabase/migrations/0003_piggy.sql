create table public.piggy_moves (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  member_id uuid not null references public.members (id),
  kind text not null check (kind in ('deposit', 'withdraw')),
  amount_cents bigint not null check (amount_cents > 0),
  moved_on date not null default current_date,
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);

create index piggy_moves_household_idx on public.piggy_moves (household_id, moved_on desc);

-- Saját költés: a saját pénzből fizetett dolog. Először a "most nálam" összegből vonódik le,
-- ha az nem elég, a perselyből. A bontást a beíráskor mentjük el.
create table public.own_spendings (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  member_id uuid not null references public.members (id),
  title text not null check (char_length(title) between 1 and 80),
  amount_cents bigint not null check (amount_cents > 0),
  from_current_cents bigint not null check (from_current_cents >= 0),
  from_piggy_cents bigint not null check (from_piggy_cents >= 0),
  spent_on date not null default current_date,
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  check (from_current_cents + from_piggy_cents = amount_cents)
);

create index own_spendings_household_idx on public.own_spendings (household_id, spent_on desc);

-- --------------------------------------------------------------- RLS szabályok

alter table public.piggy_moves enable row level security;
alter table public.own_spendings enable row level security;

create policy piggy_moves_select on public.piggy_moves
  for select to authenticated using (public.is_member(household_id));
create policy piggy_moves_insert on public.piggy_moves
  for insert to authenticated with check (public.can_write_for(household_id, member_id));
create policy piggy_moves_delete on public.piggy_moves
  for delete to authenticated using (public.can_write_for(household_id, member_id));

create policy own_spendings_select on public.own_spendings
  for select to authenticated using (public.is_member(household_id));
create policy own_spendings_insert on public.own_spendings
  for insert to authenticated with check (public.can_write_for(household_id, member_id));
create policy own_spendings_delete on public.own_spendings
  for delete to authenticated using (public.can_write_for(household_id, member_id));

revoke all on public.piggy_moves, public.own_spendings from anon, authenticated;
grant select, insert, delete on public.piggy_moves to authenticated;
grant select, insert, delete on public.own_spendings to authenticated;

-- --------------------------------------------- élő frissítés a másik telefonon

alter publication supabase_realtime
  add table public.piggy_moves, public.own_spendings;
