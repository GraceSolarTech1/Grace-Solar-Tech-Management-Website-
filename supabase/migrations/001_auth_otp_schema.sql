-- Grace Solar Tech — Supabase Auth & Server-Side Email OTP Challenge Schema
-- Run this migration in your Supabase SQL Editor when connecting live authentication.

create table if not exists public.authorized_employees (
  id uuid primary key default gen_random_uuid(),
  email text not null unique,
  employee_name text not null,
  role text not null check (role in (
    'Super Admin',
    'Branch Manager',
    'Sales Executive',
    'Project Manager',
    'Finance Executive',
    'Marketing Executive'
  )),
  assigned_branch text not null default 'All Branches',
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.email_otp_challenges (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  email text not null,
  otp_hash text not null,
  salt text not null,
  attempts integer not null default 0,
  max_attempts integer not null default 5,
  expires_at timestamptz not null,
  resend_available_at timestamptz not null,
  used_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists idx_email_otp_challenges_user_active
  on public.email_otp_challenges (user_id, email, expires_at desc)
  where used_at is null;

alter table public.authorized_employees enable row level security;
alter table public.email_otp_challenges enable row level security;

-- Lock down direct client access; only Edge Functions / Service Role may read or write OTP hashes.
revoke all on public.email_otp_challenges from anon, authenticated;
revoke all on public.authorized_employees from anon;
