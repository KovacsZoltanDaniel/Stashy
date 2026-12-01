create table public.categories (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  preset_key text check (preset_key in ('food', 'car', 'bills')),
  name text check (char_length(name) between 1 and 40),
  archived boolean not null default false,
  created_at timestamptz not null default now(),
  check (preset_key is not null or name is not null)
);

create unique index categories_preset_uq
  on public.categories (household_id, preset_key) where preset_key is not null;

create table public.expenses (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  category_id uuid not null references public.categories (id),
  title text not null check (char_length(title) between 1 and 80),
  amount_cents bigint not null check (amount_cents > 0),
  paid_by uuid not null references public.members (id),
  spent_on date not null default current_date,
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);

create index expenses_household_idx on public.expenses (household_id, spent_on desc);

create table public.incomes (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  member_id uuid not null references public.members (id),
  amount_cents bigint not null check (amount_cents > 0),
  month date not null check (month = date_trunc('month', month)::date),
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);

create index incomes_household_idx on public.incomes (household_id, month desc);

create table public.corrections (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  member_id uuid not null references public.members (id),
  delta_cents bigint not null check (delta_cents <> 0),
  month date not null check (month = date_trunc('month', month)::date),
  note text check (char_length(note) <= 200),
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);

create index corrections_household_idx on public.corrections (household_id, month desc);

-- Alap kategóriák a már létező háztartásoknak is.
insert into public.categories (household_id, preset_key)
select h.id, v.k
from public.households h
cross join (values ('food'), ('car'), ('bills')) as v (k)
on conflict (household_id, preset_key) where preset_key is not null do nothing;

-- ------------------------------------------------- segédfüggvények (RLS-hez)

create or replace function public.member_in_household(hid uuid, mid uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.members
    where id = mid and household_id = hid and active
  );
$$;

-- Ki írhat egy tag nevében? A létrehozó mindenkiében, Egyedül/Pár módban bármelyik tag,
-- Barátok módban mindenki csak a sajátjában.
create or replace function public.can_write_for(hid uuid, mid uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.is_member(hid)
    and public.member_in_household(hid, mid)
    and (
      public.is_creator(hid)
      or exists (
        select 1 from public.households h
        where h.id = hid and h.usage_mode in ('solo', 'couple')
      )
      or exists (
        select 1 from public.members m where m.id = mid and m.user_id = auth.uid()
      )
    );
$$;

-- --------------------------------------------------------------- RLS szabályok

alter table public.categories enable row level security;
alter table public.expenses enable row level security;
alter table public.incomes enable row level security;
alter table public.corrections enable row level security;

create policy categories_select on public.categories
  for select to authenticated using (public.is_member(household_id));
create policy categories_insert on public.categories
  for insert to authenticated with check (public.is_member(household_id));
create policy categories_update on public.categories
  for update to authenticated
  using (public.is_member(household_id)) with check (public.is_member(household_id));

create policy expenses_select on public.expenses
  for select to authenticated using (public.is_member(household_id));
create policy expenses_insert on public.expenses
  for insert to authenticated
  with check (
    public.can_write_for(household_id, paid_by)
    and exists (
      select 1 from public.categories c
      where c.id = expenses.category_id and c.household_id = expenses.household_id
    )
  );
create policy expenses_update on public.expenses
  for update to authenticated
  using (public.can_write_for(household_id, paid_by))
  with check (
    public.can_write_for(household_id, paid_by)
    and exists (
      select 1 from public.categories c
      where c.id = expenses.category_id and c.household_id = expenses.household_id
    )
  );
create policy expenses_delete on public.expenses
  for delete to authenticated using (public.can_write_for(household_id, paid_by));

create policy incomes_select on public.incomes
  for select to authenticated using (public.is_member(household_id));
create policy incomes_insert on public.incomes
  for insert to authenticated with check (public.can_write_for(household_id, member_id));
create policy incomes_delete on public.incomes
  for delete to authenticated using (public.can_write_for(household_id, member_id));

create policy corrections_select on public.corrections
  for select to authenticated using (public.is_member(household_id));
create policy corrections_insert on public.corrections
  for insert to authenticated with check (public.can_write_for(household_id, member_id));
create policy corrections_delete on public.corrections
  for delete to authenticated using (public.can_write_for(household_id, member_id));

-- Jogosultságok oszlopszinten: a háztartás azonosítóját utólag senki nem írhatja át.
revoke all on public.categories, public.expenses, public.incomes, public.corrections
  from anon, authenticated;

grant select, insert on public.categories to authenticated;
grant update (name, archived) on public.categories to authenticated;

grant select, insert, delete on public.expenses to authenticated;
grant update (category_id, title, amount_cents, paid_by, spent_on) on public.expenses to authenticated;

grant select, insert, delete on public.incomes to authenticated;
grant select, insert, delete on public.corrections to authenticated;

-- ------------------------------------------ háztartás létrehozása alap kategóriákkal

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

  insert into public.categories (household_id, preset_key)
  values (hid, 'food'), (hid, 'car'), (hid, 'bills');

  return hid;
end;
$$;

-- --------------------------------------------- élő frissítés a másik telefonon

alter publication supabase_realtime
  add table public.categories, public.expenses, public.incomes, public.corrections;
