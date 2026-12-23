// Create a workspace for a newly registered KINGKAD BTP user.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
const cors = {
  "Access-Control-Allow-Origin": Deno.env.get("APP_ORIGIN") ?? "https://angekragb234.github.io",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
    status, headers: { ...cors, "Content-Type": "application/json" },
  });
  if (req.method !== "POST") return json({ error: "Méthode non autorisée" }, 405);
  const url = Deno.env.get("SUPABASE_URL");
  const anon = Deno.env.get("SUPABASE_ANON_KEY");
  const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !anon || !service) return json({ error: "Configuration serveur incomplète" }, 503);
  const authorization = req.headers.get("Authorization");
  if (!authorization) return json({ error: "Connexion requise" }, 401);
  const userClient = createClient(url, anon, { global: { headers: { Authorization: authorization } } });
  const { data: authData, error: authError } = await userClient.auth.getUser();
  if (authError || !authData.user) return json({ error: "Session invalide" }, 401);
  let body: { organization_name?: string };
  try { body = await req.json(); } catch { return json({ error: "Requête invalide" }, 400); }
  const name = String(body.organization_name ?? "").trim().slice(0, 100);
  if (name.length < 2) return json({ error: "Le nom de l'entreprise est obligatoire" }, 400);
  const admin = createClient(url, service);
  const { data: org, error: orgError } = await admin.from("organizations")
    .insert({ name, country_code: "CI", currency: "XOF" }).select("id,name").single();
  if (orgError || !org) return json({ error: "Création de l'espace entreprise impossible" }, 500);
  const { error: memberError } = await admin.from("organization_members").insert({
    organization_id: org.id, user_id: authData.user.id, role: "owner",
  });
  if (memberError) {
    await admin.from("organizations").delete().eq("id", org.id);
    return json({ error: "Création du propriétaire impossible" }, 500);
  }
  const trialStartedAt = new Date();
  const trialEndsAt = new Date(trialStartedAt.getTime() + 3 * 24 * 60 * 60 * 1000);
  const { error: subError } = await admin.from("subscriptions").insert({
    organization_id: org.id,
    plan_id: "starter",
    status: "trialing",
    current_period_start: trialStartedAt.toISOString(),
    current_period_end: trialEndsAt.toISOString(),
  });
  if (subError) {
    await admin.from("organizations").delete().eq("id", org.id);
    return json({ error: "Initialisation de l'essai gratuit impossible" }, 500);
  }
  return json({
    organization: org,
    role: "owner",
    plan: "starter",
    subscription_status: "trialing",
    trial_days: 3,
    trial_ends_at: trialEndsAt.toISOString(),
  }, 201);
});
