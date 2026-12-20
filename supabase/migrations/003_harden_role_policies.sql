-- KINGKAD BTP: tighten write permissions by membership role.
-- Viewers can read workspace data but cannot mutate it.
create or replace function public.is_org_editor(target_org uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.organization_members m
    where m.organization_id = target_org
      and m.user_id = auth.uid()
      and m.role in ('owner','admin','manager','member')
  );
$$;

-- Replace broad "all members can write" policies with role-aware policies.
drop policy if exists "members manage projects" on public.projects;
create policy "members read projects" on public.projects
for select to authenticated
using (public.is_org_member(organization_id));
create policy "editors manage projects" on public.projects
for all to authenticated
using (public.is_org_editor(organization_id))
with check (public.is_org_editor(organization_id));

drop policy if exists "members manage quotes" on public.quotes;
create policy "members read quotes" on public.quotes
for select to authenticated
using (public.is_org_member(organization_id));
create policy "editors manage quotes" on public.quotes
for all to authenticated
using (public.is_org_editor(organization_id))
with check (public.is_org_editor(organization_id));

drop policy if exists "members manage expenses" on public.expenses;
create policy "members read expenses" on public.expenses
for select to authenticated
using (public.is_org_member(organization_id));
create policy "editors manage expenses" on public.expenses
for all to authenticated
using (public.is_org_editor(organization_id))
with check (public.is_org_editor(organization_id));

drop policy if exists "members manage tasks" on public.tasks;
create policy "members read tasks" on public.tasks
for select to authenticated
using (public.is_org_member(organization_id));
create policy "editors manage tasks" on public.tasks
for all to authenticated
using (public.is_org_editor(organization_id))
with check (public.is_org_editor(organization_id));

drop policy if exists "members manage quote items" on public.quote_items;
create policy "members read quote items" on public.quote_items
for select to authenticated
using (
  exists (
    select 1 from public.quotes q
    where q.id = quote_id and public.is_org_member(q.organization_id)
  )
);
create policy "editors manage quote items" on public.quote_items
for all to authenticated
using (
  exists (
    select 1 from public.quotes q
    where q.id = quote_id and public.is_org_editor(q.organization_id)
  )
)
with check (
  exists (
    select 1 from public.quotes q
    where q.id = quote_id and public.is_org_editor(q.organization_id)
  )
);

-- Memberships are provisioned and changed only by trusted server functions.
drop policy if exists "owners manage memberships" on public.organization_members;
