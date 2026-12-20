// KINGKAD BTP — authoritative CinetPay payment confirmation.
// The incoming notification is only a trigger. Never trust its status field.
// The transaction is confirmed by querying CinetPay from this server.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": Deno.env.get("APP_ORIGIN") ?? "https://angekragb234.github.io",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-cinetpay-signature",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
    status, headers: { ...cors, "Content-Type": "application/json" },
  });
  if (req.method !== "POST") return reply({ error: "Méthode non autorisée" }, 405);

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const cinetpayToken = Deno.env.get("CINETPAY_API_TOKEN");
  if (!supabaseUrl || !serviceKey || !cinetpayToken) {
    return reply({ error: "Configuration serveur incomplète" }, 503);
  }

  let incoming: Record<string, unknown>;
  try {
    const raw = await req.text();
    try { incoming = JSON.parse(raw); }
    catch {
      const params = new URLSearchParams(raw);
      incoming = Object.fromEntries(params.entries());
    }
  } catch {
    return reply({ error: "Notification invalide" }, 400);
  }

  const nested = (incoming.data && typeof incoming.data === "object")
    ? incoming.data as Record<string, unknown> : {};
  const reference = String(
    incoming.merchant_transaction_id ??
    incoming.client_transaction_id ??
    incoming.cpm_trans_id ??
    nested.merchant_transaction_id ??
    nested.client_transaction_id ??
    ""
  ).trim();
  if (!reference) return reply({ error: "Référence marchand manquante" }, 400);

  const admin = createClient(supabaseUrl, serviceKey);
  const { data: payment, error: lookupError } = await admin
    .from("payment_transactions")
    .select("id,organization_id,plan_id,amount_xof,status,provider_reference")
    .eq("provider_reference", reference)
    .maybeSingle();

  if (lookupError) return reply({ error: "Lecture de transaction impossible" }, 500);
  if (!payment) return reply({ error: "Transaction inconnue" }, 404);
  if (payment.status === "succeeded") return reply({ received: true, already_processed: true });
  if (payment.status !== "pending") return reply({ received: true, ignored: true });

  // CinetPay's server-side status endpoint is the source of truth.
  const verifyResponse = await fetch(
    `https://api.cinetpay.co/v1/payment/${encodeURIComponent(reference)}`,
    { method: "GET", headers: { Authorization: `Bearer ${cinetpayToken}`, Accept: "application/json" } },
  );
  const verified = await verifyResponse.json().catch(() => ({}));
  if (!verifyResponse.ok) {
    return reply({ error: "Vérification CinetPay temporairement indisponible" }, 502);
  }

  const verifiedData = (verified.data && typeof verified.data === "object")
    ? verified.data as Record<string, unknown> : verified;
  const status = String(verifiedData.status ?? verified.status ?? "").toUpperCase();
  const verifiedReference = String(
    verifiedData.merchant_transaction_id ??
    verifiedData.client_transaction_id ??
    verified.merchant_transaction_id ??
    verified.client_transaction_id ??
    ""
  ).trim();
  const amount = Number(verifiedData.amount ?? verified.amount);
  const currency = String(verifiedData.currency ?? verified.currency ?? "").toUpperCase();

  if (verifiedReference !== reference) {
    return reply({ error: "La référence vérifiée ne correspond pas à la transaction" }, 409);
  }
  if (status !== "SUCCESS") {
    // A notification reporting SUCCESS is not enough; only a successful API
    // verification can activate a subscription.
    if (["FAILED", "CANCELLED", "EXPIRED"].includes(status)) {
      const { error } = await admin.from("payment_transactions")
        .update({ status: "failed", provider_payload: verified })
        .eq("id", payment.id).eq("status", "pending");
      if (error) return reply({ error: "Mise à jour du paiement impossible" }, 500);
    }
    return reply({ received: true, verified_status: status || "UNKNOWN", activated: false });
  }

  if (!Number.isFinite(amount) || amount !== Number(payment.amount_xof) || currency !== "XOF") {
    return reply({ error: "Montant ou devise non conforme; abonnement non activé" }, 409);
  }

  const { error: applyError } = await admin.rpc("kingkad_confirm_subscription_payment", {
    p_provider_reference: reference,
    p_amount_xof: amount,
    p_provider_payload: verified,
  });
  if (applyError) {
    return reply({ error: "Paiement vérifié, mais activation à finaliser côté base de données" }, 500);
  }
  return reply({ received: true, verified_status: "SUCCESS", activated: true });
});
