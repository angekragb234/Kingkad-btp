// KINGKAD BTP — safe public readiness check.
// Exposes configuration booleans and table availability only; never returns secrets or user data.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": Deno.env.get("APP_ORIGIN") ?? "https://angekragb234.github.io",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
    status, headers: { ...cors, "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
  if (req.method !== "GET") return reply({ error: "Méthode non autorisée" }, 405);

  const url = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const token = Deno.env.get("CINETPAY_API_TOKEN");
  const appUrl = Deno.env.get("APP_URL");
  const baseUrl = Deno.env.get("CINETPAY_API_BASE_URL") ?? "https://api.cinetpay.co";
  if (!url || !serviceKey) return reply({ status: "not_ready", database: false, reason: "Configuration Supabase manquante" }, 503);

  const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const checks = [
    ["organizations", "id"],
    ["organization_members", "organization_id"],
    ["projects", "id"],
    ["quotes", "id"],
    ["quote_items", "id"],
    ["expenses", "id"],
    ["tasks", "id"],
    ["subscription_plans", "id"],
    ["subscriptions", "id"],
    ["payment_transactions", "id"],
  ] as const;

  const tables: Record<string, boolean> = {};
  const errors: string[] = [];
  for (const [table, column] of checks) {
    const { error } = await admin.from(table).select(column, { head: true, count: "exact" }).limit(1);
    tables[table] = !error;
    if (error) errors.push(table);
  }

  const { data: plans, error: plansError } = await admin
    .from("subscription_plans").select("id,monthly_price_xof,active").eq("active", true);
  const expectedPlans = ["starter", "business", "premium"];
  const plansReady = !plansError && expectedPlans.every(id => plans?.some(plan => plan.id === id && Number(plan.monthly_price_xof) > 0));
  const databaseReady = Object.values(tables).every(Boolean) && plansReady;
  const paymentConfigReady = Boolean(token && appUrl && /^https:\/\/(api\.cinetpay\.co|api\.cinetpay\.net)$/.test(baseUrl));

  return reply({
    status: databaseReady && paymentConfigReady ? "ready_for_sandbox_test" : "not_ready",
    database: databaseReady,
    tables,
    plans: plansReady,
    payment_configuration: paymentConfigReady,
    payment_environment: baseUrl.endsWith(".net") ? "sandbox" : "production",
    missing_tables: errors,
    checked_at: new Date().toISOString(),
  }, databaseReady ? 200 : 503);
});
