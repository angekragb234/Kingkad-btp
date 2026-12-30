-- KINGKAD BTP: align the three commercial plans with the owner's approved pricing.
-- Safe to apply after migrations 001-004. Does not alter existing subscriptions,
-- payment transactions, customer data, or activate real payments.
begin;

insert into public.subscription_plans
  (id, name, monthly_price_xof, max_projects, max_members, features, active)
values
  ('starter', 'Starter', 5000, 3, 1,
   '["1 utilisateur", "3 chantiers actifs", "Devis et DQE", "Dépenses et recettes", "Planning"]'::jsonb, true),
  ('business', 'Professionnelle', 15000, 15, 5,
   '["5 utilisateurs", "15 chantiers actifs", "Devis et DQE", "Dépenses et recettes", "Planning", "Rapports"]'::jsonb, true),
  ('premium', 'Entreprise', 40000, null, 20,
   '["20 utilisateurs", "Chantiers illimités", "Tous les modules", "Rapports avancés", "Gestion d'équipe"]'::jsonb, true)
on conflict (id) do update set
  name = excluded.name,
  monthly_price_xof = excluded.monthly_price_xof,
  max_projects = excluded.max_projects,
  max_members = excluded.max_members,
  features = excluded.features,
  active = excluded.active;

commit;
