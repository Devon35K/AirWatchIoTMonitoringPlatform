alter table public.airwatch_readings
  add column if not exists client_record_id text,
  add column if not exists session_id text;

create unique index if not exists airwatch_readings_client_record_id_idx
  on public.airwatch_readings (client_record_id)
  where client_record_id is not null;

create table if not exists public.airwatch_device_sessions (
  session_id text primary key,
  device_id text not null,
  device_name text not null,
  opened_at timestamptz not null,
  closed_at timestamptz,
  peak_co2 integer check (peak_co2 is null or peak_co2 >= 0),
  peak_at timestamptz
);

create index if not exists airwatch_device_sessions_opened_idx
  on public.airwatch_device_sessions (opened_at desc);

create table if not exists public.airwatch_device_power_events (
  event_id text primary key,
  device_id text not null,
  system_on boolean not null,
  event_kind text not null check (event_kind in ('observed', 'transition')),
  observed_at timestamptz not null
);

create index if not exists airwatch_device_power_events_time_idx
  on public.airwatch_device_power_events (observed_at desc);

alter table public.airwatch_device_sessions enable row level security;
alter table public.airwatch_device_power_events enable row level security;

grant select, insert, update on public.airwatch_readings to service_role;
grant select, insert, update on public.airwatch_device_sessions to service_role;
grant select, insert, update on public.airwatch_device_power_events to service_role;
