-- Integrator Diary email list, kept in your own database. Only the server function (service role) can read or write it.
-- Nothing here sends email. "confirmed" stays false until a confirm step exists (for example when the list moves to an email service).
create table if not exists public.diary_subscribers (
  id bigint generated always as identity primary key,
  email text not null unique check (email = lower(email) and length(email) <= 254),
  created_at timestamptz not null default now(),
  source text,
  confirmed boolean not null default false
);

alter table public.diary_subscribers enable row level security;
-- No policies on purpose: nothing but the service role gets in.
