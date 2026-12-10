-- Container Intake schema. All access goes through the Next.js server using the
-- service-role key; RLS is enabled with no policies so the public anon key can't read anything.

create table app_users (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  pin_hash text not null,
  is_admin boolean not null default false,
  active boolean not null default true,
  failed_attempts int not null default 0,
  locked_until timestamptz,
  created_at timestamptz not null default now()
);

create table settings (
  id int primary key default 1 check (id = 1),
  retail_factor numeric not null default 0.55 check (retail_factor > 0 and retail_factor <= 1),
  wholesale_factor numeric not null default 0.65 check (wholesale_factor > 0 and wholesale_factor <= 1),
  claim_timeout_min int not null default 15 check (claim_timeout_min between 1 and 240)
);
insert into settings (id) values (1);

create table containers (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  source_filename text,
  headers jsonb not null default '[]'::jsonb,
  uploaded_by uuid references app_users(id),
  archived boolean not null default false,
  created_at timestamptz not null default now()
);

create table items (
  id uuid primary key default gen_random_uuid(),
  container_id uuid not null references containers(id) on delete cascade,
  seq int not null,
  source_row int,
  supplier_sku text,
  description text not null,
  pack_text text,
  pcs_per_case numeric not null default 1 check (pcs_per_case > 0),
  qty_cases numeric,
  case_cost numeric not null check (case_cost >= 0),
  raw jsonb,
  is_added boolean not null default false,
  note text,
  status text not null default 'pending' check (status in ('pending','in_progress','done')),
  claimed_by uuid references app_users(id),
  claimed_at timestamptz,
  item_code text,
  cost_pc numeric,
  retail_pc numeric,
  wholesale_case numeric,
  done_by uuid references app_users(id),
  done_at timestamptz,
  updated_at timestamptz not null default now(),
  unique (container_id, seq)
);
create index items_container_updated on items (container_id, updated_at);
create index items_container_code on items (container_id, item_code);

create table sku_map (
  supplier_sku text primary key,
  item_code text not null,
  last_description text,
  last_retail_pc numeric,
  last_wholesale_case numeric,
  updated_at timestamptz not null default now()
);

create table item_history (
  id bigint generated always as identity primary key,
  item_id uuid not null references items(id) on delete cascade,
  user_id uuid references app_users(id),
  action text not null,
  detail jsonb,
  at timestamptz not null default now()
);
create index item_history_item on item_history (item_id);

create or replace function touch_updated_at() returns trigger
language plpgsql set search_path = public as $$
begin new.updated_at := clock_timestamp(); return new; end $$;
create trigger items_touch before update on items for each row execute function touch_updated_at();

alter table app_users enable row level security;
alter table settings enable row level security;
alter table containers enable row level security;
alter table items enable row level security;
alter table sku_map enable row level security;
alter table item_history enable row level security;

-- Atomic claim: succeeds if pending, already mine, or someone else's claim expired.
-- Done items can be claimed only with p_reopen = true (edit/undo).
create or replace function claim_item(p_item uuid, p_user uuid, p_reopen boolean default false)
returns setof items language plpgsql set search_path = public as $$
declare t int;
begin
  select claim_timeout_min into t from settings where id = 1;
  return query
  update items set status = 'in_progress', claimed_by = p_user, claimed_at = clock_timestamp()
  where id = p_item and (
    status = 'pending'
    or (status = 'in_progress' and (claimed_by = p_user or claimed_at < clock_timestamp() - make_interval(mins => t)))
    or (status = 'done' and p_reopen)
  )
  returning *;
end $$;

-- Release my claim: back to done if it had a code (cancelled edit), else pending.
create or replace function release_item(p_item uuid, p_user uuid)
returns setof items language plpgsql set search_path = public as $$
begin
  return query
  update items set
    status = case when item_code is not null then 'done' else 'pending' end,
    claimed_by = null, claimed_at = null
  where id = p_item and status = 'in_progress' and claimed_by = p_user
  returning *;
end $$;

create or replace function heartbeat_item(p_item uuid, p_user uuid)
returns setof items language sql set search_path = public as $$
  update items set claimed_at = clock_timestamp()
  where id = p_item and status = 'in_progress' and claimed_by = p_user
  returning *;
$$;

-- Complete: only the current claimant can finish.
create or replace function complete_item(
  p_item uuid, p_user uuid, p_code text, p_pcs numeric,
  p_cost_pc numeric, p_retail_pc numeric, p_wholesale_case numeric)
returns setof items language plpgsql set search_path = public as $$
declare r items;
begin
  update items set status = 'done', item_code = p_code, pcs_per_case = p_pcs,
    cost_pc = p_cost_pc, retail_pc = p_retail_pc, wholesale_case = p_wholesale_case,
    done_by = p_user, done_at = clock_timestamp(), claimed_by = null, claimed_at = null
  where id = p_item and status = 'in_progress' and claimed_by = p_user
  returning * into r;
  if not found then return; end if;
  if r.supplier_sku is not null and r.supplier_sku <> '' then
    insert into sku_map (supplier_sku, item_code, last_description, last_retail_pc, last_wholesale_case, updated_at)
    values (r.supplier_sku, p_code, r.description, p_retail_pc, p_wholesale_case, now())
    on conflict (supplier_sku) do update set item_code = excluded.item_code,
      last_description = excluded.last_description, last_retail_pc = excluded.last_retail_pc,
      last_wholesale_case = excluded.last_wholesale_case, updated_at = now();
  end if;
  insert into item_history (item_id, user_id, action, detail)
  values (p_item, p_user, 'done', jsonb_build_object('item_code', p_code, 'pcs', p_pcs,
    'cost_pc', p_cost_pc, 'retail_pc', p_retail_pc, 'wholesale_case', p_wholesale_case));
  return next r;
end $$;

-- Undo: clear a done item back to pending (wrong code entered).
create or replace function undo_item(p_item uuid, p_user uuid)
returns setof items language plpgsql set search_path = public as $$
declare r items;
begin
  update items set status = 'pending', item_code = null, cost_pc = null, retail_pc = null,
    wholesale_case = null, done_by = null, done_at = null, claimed_by = null, claimed_at = null
  where id = p_item and (status = 'done' or (status = 'in_progress' and claimed_by = p_user))
  returning * into r;
  if not found then return; end if;
  insert into item_history (item_id, user_id, action) values (p_item, p_user, 'undo');
  return next r;
end $$;

-- Add an item that was physically received but is not in the list.
create or replace function add_item(
  p_container uuid, p_user uuid, p_description text, p_sku text, p_pcs numeric,
  p_qty numeric, p_case_cost numeric, p_note text)
returns setof items language plpgsql set search_path = public as $$
declare next_seq int; r items;
begin
  perform pg_advisory_xact_lock(hashtext(p_container::text));
  select coalesce(max(seq), 0) + 1 into next_seq from items where container_id = p_container;
  insert into items (container_id, seq, supplier_sku, description, pcs_per_case, qty_cases,
    case_cost, is_added, note, status, claimed_by, claimed_at)
  values (p_container, next_seq, nullif(p_sku, ''), p_description, p_pcs, p_qty,
    p_case_cost, true, p_note, 'in_progress', p_user, clock_timestamp())
  returning * into r;
  insert into item_history (item_id, user_id, action) values (r.id, p_user, 'added');
  return next r;
end $$;

-- Only the server (service role) may call these.
revoke execute on function claim_item, release_item, heartbeat_item, complete_item, undo_item, add_item, touch_updated_at from public, anon, authenticated;

create view container_stats with (security_invoker = true) as
select c.id, c.name, c.source_filename, c.created_at, c.archived,
  count(i.id)::int as total,
  count(i.id) filter (where i.status = 'done')::int as done
from containers c left join items i on i.container_id = c.id
group by c.id;
revoke all on container_stats from anon, authenticated;
