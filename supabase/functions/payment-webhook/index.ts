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
  const cinetpayBaseUrl = Deno.env.get("CINETPAY_API_BASE_URL") ?? "https://api.cinetpay.co";
  if (!["https://api.cinetpay.co", "https://api.cinetpay.net"].includes(cinetpayBaseUrl)) {
    return reply({ error: "URL API CinetPay non autorisée" }, 500);
  }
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
    .select("id,organization_id,plan_id,amount_xof,status,provider_reference,provider_payload")
    .eq("provider_reference", reference)
    .maybeSingle();

  if (lookupError) return reply({ error: "Lecture de transaction impossible" }, 500);
  if (!payment) return reply({ error: "Transaction inconnue" }, 404);

  // Authenticate the notification with the one-time notify_token returned
  // by CinetPay when this exact payment was initialized.
  const expectedNotifyToken = String(
    payment.provider_payload?.notify_token ??
    payment.provider_payload?.notifyToken ??
    payment.provider_payload?.data?.notify_token ??
    payment.provider_payload?.data?.notifyToken ??
    ""
  );
  const receivedNotifyToken = String(
    incoming.notify_token ??
    incoming.notifyToken ??
    nested.notify_token ??
    nested.notifyToken ??
    ""
  );
  if (!expectedNotifyToken || !receivedNotifyToken ||
      expectedNotifyToken.length !== receivedNotifyToken.length) {
    return reply({ error: "Notification CinetPay non authentifiée" }, 401);
  }
  let tokenDiff = 0;
  for (let i = 0; i < expectedNotifyToken.length; i++) {
    tokenDiff |= expectedNotifyToken.charCodeAt(i) ^ receivedNotifyToken.charCodeAt(i);
  }
  if (tokenDiff !== 0) return reply({ error: "Signature/token de notification invalide" }, 401);

  const notifiedTransactionId = String(
    incoming.transaction_id ?? incoming.transactionId ??
    nested.transaction_id ?? nested.transactionId ?? ""
  ).trim();
  if (!notifiedTransactionId) {
    return reply({ error: "Identifiant de transaction CinetPay manquant" }, 400);
  }

  if (payment.status === "succeeded") return reply({ received: true, already_processed: true });
  if (payment.status !== "pending") return reply({ received: true, ignored: true });

  // CinetPay API Direct resolves the canonical status by merchant_transaction_id.
  // The notification's transaction_id is checked against the canonical response below.
  const verifyResponse = await fetch(
    `${cinetpayBaseUrl}/v1/payment/${encodeURIComponent(reference)}`,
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
  // CinetPay's payment-status response may omit amount/currency (the
  // official SDK status type exposes status + transaction identifiers only).
  // The amount to activate is therefore the immutable amount stored when this
  // exact merchant reference was initialized. If CinetPay does return amount
  // or currency, enforce both as additional checks.
  const reportedAmount = verifiedData.amount ?? verified.amount;
  const reportedCurrency = verifiedData.currency ?? verified.currency;

  const verifiedTransactionId = String(
    verifiedData.transaction_id ?? verifiedData.transactionId ??
    verified.transaction_id ?? verified.transactionId ?? ""
  ).trim();
  if (verifiedReference !== reference) {
    return reply({ error: "La référence vérifiée ne correspond pas à la transaction" }, 409);
  }
  if (verifiedTransactionId && verifiedTransactionId !== notifiedTransactionId) {
    return reply({ error: "L'identifiant vérifié ne correspond pas à la notification" }, 409);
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

  if (reportedAmount !== undefined && reportedAmount !== null &&
      (!Number.isFinite(Number(reportedAmount)) || Number(reportedAmount) !== Number(payment.amount_xof))) {
    return reply({ error: "Montant non conforme; abonnement non activé" }, 409);
  }
  if (reportedCurrency !== undefined && reportedCurrency !== null &&
      String(reportedCurrency).toUpperCase() !== "XOF") {
    return reply({ error: "Devise non conforme; abonnement non activé" }, 409);
  }

  const { error: applyError } = await admin.rpc("kingkad_confirm_subscription_payment", {
    p_provider_reference: reference,
    p_amount_xof: Number(payment.amount_xof),
    p_provider_payload: verified,
  });
  if (applyError) {
    return reply({ error: "Paiement vérifié, mais activation à finaliser côté base de données" }, 500);
  }
  return reply({ received: true, verified_status: "SUCCESS", activated: true });
});
