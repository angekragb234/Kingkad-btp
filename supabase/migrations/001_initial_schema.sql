-- Initial KINGKAD BTP database schema.
-- Generated from the canonical supabase/schema.sql so Supabase CLI can apply it
-- before migrations 002 and 003. Keep schema.sql in sync when making future changes.

-- KINGKAD BTP — Supabase/PostgreSQL schema
-- Apply this file in Supabase SQL Editor before enabling cloud accounts.
create extension if not exists pgcrypto;

create table if not exists public.organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  country_code text not null default 'CI',
  currency text not null default 'XOF',
  created_at timestamptz not null default now()
);

create table if not exists public.organization_members (
  organization_id uuid not null references public.organizations(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null default 'owner' check (role in ('owner','admin','manager','member','viewer')),
  created_at timestamptz not null default now(),
  primary key (organization_id, user_id)
);

create table if not exists public.projects (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  name text not null,
  client_name text,
  location text,
  budget numeric(14,2) not null default 0 check (budget >= 0),
  start_date date,
  end_date date,
  status text not null default 'En préparation',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.quotes (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  project_id uuid references public.projects(id) on delete set null,
  reference text,
  object text not null,
  client_name text,
  tax_percent numeric(5,2) not null default 0,
  total numeric(14,2) not null default 0,
  status text not null default 'Brouillon',
  created_at timestamptz not null default now()
);

create table if not exists public.quote_items (
  id uuid primary key default gen_random_uuid(),
  quote_id uuid not null references public.quotes(id) on delete cascade,
  description text not null,
  unit text,
  quantity numeric(14,3) not null default 1,
  unit_price numeric(14,2) not null default 0,
  sort_order integer not null default 0
);

create table if not exists public.expenses (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  project_id uuid references public.projects(id) on delete set null,
  expense_date date not null default current_date,
  category text not null default 'Autre',
  description text not null,
  amount numeric(14,2) not null check (amount >= 0),
  receipt_url text,
  created_at timestamptz not null default now()
);

create table if not exists public.tasks (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  project_id uuid references public.projects(id) on delete cascade,
  name text not null,
  start_date date,
  due_date date,
  status text not null default 'À faire',
  assigned_to uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.subscription_plans (
  id text primary key,
  name text not null,
  monthly_price_xof integer not null check (monthly_price_xof >= 0),
  max_projects integer,
  max_members integer,
  features jsonb not null default '[]'::jsonb,
  active boolean not null default true
);

insert into public.subscription_plans (id,name,monthly_price_xof,max_projects,max_members,features)
values
 ('free','Découverte',0,1,1,'["Chantier et devis de base"]'),
 ('starter','Professionnel',5000,10,3,'["Chantiers","Devis et DQE","Dépenses","Planning","Rapports"]'),
 ('business','Entreprise',10000,50,10,'["Tous les modules","Équipe","Suivi avancé"]'),
 ('premium','Entreprise Plus',20000,null,30,'["Tous les modules","Équipe étendue","Assistance prioritaire"]')
on conflict (id) do nothing;

create table if not exists public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null unique references public.organizations(id) on delete cascade,
  plan_id text not null references public.subscription_plans(id),
  status text not null default 'trialing' check (status in ('trialing','active','past_due','cancelled','expired')),
  current_period_start timestamptz,
  current_period_end timestamptz,
  provider text,
  created_at timestamptz not null default now()
);

create table if not exists public.payment_transactions (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  subscription_id uuid references public.subscriptions(id) on delete set null,
  plan_id text not null references public.subscription_plans(id),
  provider text not null default 'cinetpay',
  provider_reference text not null unique,
  amount_xof integer not null check (amount_xof > 0),
  status text not null default 'pending' check (status in ('pending','succeeded','failed','cancelled')),
  checkout_url text,
  provider_payload jsonb,
  created_at timestamptz not null default now(),
  confirmed_at timestamptz
);

create or replace function public.is_org_member(target_org uuid)
returns boolean language sql stable security definer set search_path = public
as $$
  select exists (
    select 1 from public.organization_members m
    where m.organization_id = target_org and m.user_id = auth.uid()
  );
$$;

create or replace function public.is_org_admin(target_org uuid)
returns boolean language sql stable security definer set search_path = public
as $$
  select exists (
    select 1 from public.organization_members m
    where m.organization_id = target_org and m.user_id = auth.uid()
      and m.role in ('owner','admin')
  );
$$;

alter table public.organizations enable row level security;
alter table public.organization_members enable row level security;
alter table public.projects enable row level security;
alter table public.quotes enable row level security;
alter table public.quote_items enable row level security;
alter table public.expenses enable row level security;
alter table public.tasks enable row level security;
alter table public.subscription_plans enable row level security;
alter table public.subscriptions enable row level security;
alter table public.payment_transactions enable row level security;

create policy "members read own organizations" on public.organizations for select to authenticated
using (public.is_org_member(id));
create policy "owners update organization" on public.organizations for update to authenticated
using (exists(select 1 from public.organization_members m where m.organization_id=id and m.user_id=auth.uid() and m.role in ('owner','admin')))
with check (exists(select 1 from public.organization_members m where m.organization_id=id and m.user_id=auth.uid() and m.role in ('owner','admin')));

create policy "members read memberships" on public.organization_members for select to authenticated
using (public.is_org_member(organization_id));
create policy "owners manage memberships" on public.organization_members for all to authenticated
using (public.is_org_admin(organization_members.organization_id))
with check (public.is_org_admin(organization_members.organization_id));

create policy "members manage projects" on public.projects for all to authenticated
using (public.is_org_member(organization_id)) with check (public.is_org_member(organization_id));
create policy "members manage quotes" on public.quotes for all to authenticated
using (public.is_org_member(organization_id)) with check (public.is_org_member(organization_id));
create policy "members manage expenses" on public.expenses for all to authenticated
using (public.is_org_member(organization_id)) with check (public.is_org_member(organization_id));
create policy "members manage tasks" on public.tasks for all to authenticated
using (public.is_org_member(organization_id)) with check (public.is_org_member(organization_id));
create policy "members manage quote items" on public.quote_items for all to authenticated
using (exists(select 1 from public.quotes q where q.id=quote_id and public.is_org_member(q.organization_id)))
with check (exists(select 1 from public.quotes q where q.id=quote_id and public.is_org_member(q.organization_id)));
create policy "plans visible to everyone" on public.subscription_plans for select using (active);
create policy "members read subscriptions" on public.subscriptions for select to authenticated
using (public.is_org_member(organization_id));
create policy "members read payments" on public.payment_transactions for select to authenticated
using (public.is_org_member(organization_id));

grant select on public.subscription_plans to anon, authenticated;
grant select, insert, update, delete on public.projects, public.quotes, public.quote_items, public.expenses, public.tasks to authenticated;
grant select on public.organizations, public.organization_members, public.subscriptions, public.payment_transactions to authenticated;

-- NOTE: Create organizations and memberships through a trusted server-side onboarding function.
-- Never expose the service_role key in the browser. Payment status must only be changed by a verified server webhook.
