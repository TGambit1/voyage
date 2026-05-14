-- Voyage staging schema
-- Target: hvukbgojfoencsazsuqj (STAGING ONLY)

create table if not exists trips (
  id          uuid primary key default gen_random_uuid(),
  status      text not null default 'intake',
  trip_data   jsonb not null default '{}',
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table if not exists trip_messages (
  id         uuid primary key default gen_random_uuid(),
  trip_id    uuid not null references trips(id) on delete cascade,
  role       text not null check (role in ('user', 'assistant')),
  content    jsonb not null,
  created_at timestamptz not null default now()
);

create index if not exists trip_messages_trip_id_idx on trip_messages(trip_id, created_at);

-- Auto-bump updated_at on trips
create or replace function update_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trips_updated_at on trips;
create trigger trips_updated_at
  before update on trips
  for each row execute function update_updated_at();
