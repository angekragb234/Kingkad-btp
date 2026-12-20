-- KINGKAD BTP: atomic, idempotent activation after server-side payment verification.
create or replace function public.kingkad_confirm_subscription_payment(
  p_provider_reference text,
  p_amount_xof integer,
  p_provider_payload jsonb default '{}'::jsonb
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_payment public.payment_transactions%rowtype;
begin
  select * into v_payment
  from public.payment_transactions
  where provider_reference = p_provider_reference
  for update;

  if not found then
    raise exception 'Unknown payment reference';
  end if;

  if v_payment.status = 'succeeded' then
    return;
  end if;

  if v_payment.status <> 'pending' then
    raise exception 'Payment is not pending';
  end if;

  if v_payment.amount_xof <> p_amount_xof then
    raise exception 'Payment amount mismatch';
  end if;

  update public.payment_transactions
  set status = 'succeeded',
      provider_payload = coalesce(p_provider_payload, '{}'::jsonb),
      confirmed_at = now()
  where id = v_payment.id and status = 'pending';

  insert into public.subscriptions (
    organization_id, plan_id, status, current_period_start,
    current_period_end, provider
  ) values (
    v_payment.organization_id, v_payment.plan_id, 'active', now(),
    now() + interval '1 month', 'cinetpay'
  )
  on conflict (organization_id) do update set
    plan_id = excluded.plan_id,
    status = 'active',
    current_period_start = now(),
    current_period_end = now() + interval '1 month',
    provider = 'cinetpay';
end;
$$;

revoke all on function public.kingkad_confirm_subscription_payment(text, integer, jsonb) from public, anon, authenticated;
grant execute on function public.kingkad_confirm_subscription_payment(text, integer, jsonb) to service_role;
