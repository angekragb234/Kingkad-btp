-- KINGKAD BTP: 3-day paid-plan trial and server-side write entitlement.
-- Apply after migrations 001, 002 and 003.

-- Existing free workspaces receive one transition trial from deployment.
update public.subscriptions
set plan_id = 'starter',
    status = 'trialing',
    current_period_start = now(),
    current_period_end = now() + interval '3 days'
where plan_id = 'free' and status = 'active';

-- Central entitlement check. Expired or missing subscriptions are read-only.
create or replace function public.is_org_subscription_writable(target_org uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.subscriptions s
    where s.organization_id = target_org
      and s.status in ('trialing', 'active')
      and s.current_period_end is not null
      and s.current_period_end > now()
  );
$$;

-- Editors can mutate business data only while the trial/subscription is valid.
create or replace function public.is_org_editor(target_org uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select
    public.is_org_subscription_writable(target_org)
    and exists (
      select 1
      from public.organization_members m
      where m.organization_id = target_org
        and m.user_id = auth.uid()
        and m.role in ('owner','admin','manager','member')
    );
$$;

revoke all on function public.is_org_subscription_writable(uuid) from public, anon;
grant execute on function public.is_org_subscription_writable(uuid) to authenticated, service_role;
