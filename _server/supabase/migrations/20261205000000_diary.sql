-- Integrator Diary server function tables. Only the server function (service role) can read or write them.

-- A daily count per kind ("ai-check", "ask"), so a flood of visitors can't run up the AI bill.
create table if not exists public.diary_usage (
  day date not null,
  kind text not null,
  count integer not null default 0,
  primary key (day, kind)
);

-- Free check requests from the ask form.
create table if not exists public.diary_asks (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  name text not null,
  business text not null,
  reach text not null,
  contact text not null,
  help text,
  note text,
  writeup boolean not null default false
);

alter table public.diary_usage enable row level security;
alter table public.diary_asks enable row level security;
-- No policies on purpose: nothing but the service role gets in.

-- Adds one to today's count and says whether it's still under the cap.
create or replace function public.diary_bump(p_kind text, p_cap integer)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare n integer;
begin
  insert into public.diary_usage (day, kind, count)
  values (current_date, p_kind, 1)
  on conflict (day, kind) do update set count = public.diary_usage.count + 1
  returning count into n;
  return n <= p_cap;
end;
$$;

revoke execute on function public.diary_bump(text, integer) from public, anon, authenticated;
