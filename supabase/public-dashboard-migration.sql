alter table public.airwatch_readings
  alter column user_id drop not null;

create index if not exists airwatch_readings_time_idx
  on public.airwatch_readings (observed_at desc);
