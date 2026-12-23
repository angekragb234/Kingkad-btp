// KINGKAD BTP — server-side CinetPay checkout
// Deploy as a Supabase Edge Function. Never put CINETPAY_API_TOKEN in browser code.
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

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const token = Deno.env.get("CINETPAY_API_TOKEN");
  const cinetpayBaseUrl = Deno.env.get("CINETPAY_API_BASE_URL") ?? "https://api.cinetpay.co";
  if (!["https://api.cinetpay.co", "https://api.cinetpay.net"].includes(cinetpayBaseUrl)) {
    return json({ error: "URL API CinetPay non autorisée" }, 500);
  }
  if (!supabaseUrl || !anonKey || !serviceRoleKey || !token) return json({ error: "Configuration serveur incomplète" }, 503);

  const auth = req.headers.get("Authorization");
  if (!auth) return json({ error: "Connexion requise" }, 401);
  const userClient = createClient(supabaseUrl, anonKey, { global: { headers: { Authorization: auth } } });
  const { data: userData, error: userError } = await userClient.auth.getUser();
  if (userError || !userData.user) return json({ error: "Session invalide" }, 401);

  let input: { organization_id?: string; plan_id?: string };
  try { input = await req.json(); } catch { return json({ error: "Requête invalide" }, 400); }
  if (!input.organization_id || !input.plan_id) return json({ error: "Organisation et formule requises" }, 400);

  const adminClient = createClient(supabaseUrl, serviceRoleKey);
  const { data: membership } = await adminClient.from("organization_members")
    .select("organization_id,role")
    .eq("organization_id", input.organization_id)
    .eq("user_id", userData.user.id)
    .in("role", ["owner", "admin"])
    .maybeSingle();
  if (!membership) return json({ error: "Seul le propriétaire ou un administrateur peut modifier l'abonnement" }, 403);

  const { data: plan, error: planError } = await adminClient.from("subscription_plans")
    .select("id,name,monthly_price_xof,active").eq("id", input.plan_id).eq("active", true).single();
  if (planError || !plan || plan.monthly_price_xof <= 0) return json({ error: "Formule payante introuvable" }, 404);

  // CinetPay limits merchant_transaction_id to 30 characters.
  // 28 hexadecimal characters after the KK prefix keep 112 bits of randomness.
  const reference = "KK" + crypto.randomUUID().replaceAll("-", "").slice(0, 28);
  const { error: insertError } = await adminClient.from("payment_transactions").insert({
    organization_id: input.organization_id, plan_id: plan.id, provider: "cinetpay",
    provider_reference: reference, amount_xof: plan.monthly_price_xof, status: "pending",
  });
  if (insertError) return json({ error: "Impossible de créer la transaction" }, 500);

  const appUrl = (Deno.env.get("APP_URL") ?? "https://angekragb234.github.io/Kingkad-btp").replace(/\/$/, "");
  const response = await fetch(`${cinetpayBaseUrl}/v1/payment`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      merchant_transaction_id: reference,
      amount: plan.monthly_price_xof,
      currency: "XOF",
      designation: `Abonnement KINGKAD BTP — ${plan.name}`,
      success_url: `${appUrl}/?payment=return&reference=${encodeURIComponent(reference)}`,
      failed_url: `${appUrl}/?payment=failed&reference=${encodeURIComponent(reference)}`,
      notify_url: `${supabaseUrl}/functions/v1/payment-webhook`,
    }),
  });

  const providerBody = await response.json().catch(() => ({}));
  if (!response.ok) {
    await adminClient.from("payment_transactions").update({ status: "failed", provider_payload: providerBody }).eq("provider_reference", reference);
    return json({ error: "Le prestataire n'a pas accepté la demande de paiement", details: providerBody }, 502);
  }

  // CinetPay API Direct documents a camelCase paymentUrl response.
  // Keep compatible fallbacks for older/alternate response envelopes.
  const checkoutUrl = providerBody.paymentUrl ?? providerBody.payment_url ??
    providerBody.data?.paymentUrl ?? providerBody.data?.payment_url ??
    providerBody.checkout_url ?? providerBody.data?.checkout_url;
  const notifyToken = providerBody.notify_token ?? providerBody.notifyToken ??
    providerBody.data?.notify_token ?? providerBody.data?.notifyToken;
  if (!checkoutUrl || typeof checkoutUrl !== "string" || !checkoutUrl.startsWith("https://") ||
      typeof notifyToken !== "string" || !notifyToken.trim()) {
    await adminClient.from("payment_transactions")
      .update({ status: "failed", provider_payload: providerBody })
      .eq("provider_reference", reference).eq("status", "pending");
    return json({
      error: "Réponse CinetPay incomplète : lien de paiement ou jeton de notification absent. Aucun paiement ne doit être lancé.",
      reference,
    }, 502);
  }

  const { error: updateError } = await adminClient.from("payment_transactions")
    .update({ checkout_url: checkoutUrl, provider_payload: providerBody })
    .eq("provider_reference", reference).eq("status", "pending");
  if (updateError) {
    return json({ error: "Impossible d'enregistrer les informations de paiement de façon sécurisée.", reference }, 500);
  }
  return json({ reference, checkout_url: checkoutUrl, amount_xof: plan.monthly_price_xof, status: "pending" });
});
