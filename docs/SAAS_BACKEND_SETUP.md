# Déploiement du backend SaaS KINGKAD BTP

## État
Le dépôt contient le frontend V1, le schéma multi-entreprise Supabase, la création sécurisée d'espace entreprise, la page de connexion cloud, la synchronisation des chantiers/devis/dépenses/tâches, le démarrage de paiement et un webhook qui confirme les paiements auprès de l'API CinetPay avant activation.

## 1. Base Supabase
Dans le tableau de bord Supabase du projet **KINGKAD-BTP** :
1. Ouvrir **SQL Editor**.
2. Exécuter d'abord `supabase/schema.sql` si ce n'est pas déjà fait.
3. Exécuter ensuite `supabase/migrations/002_confirm_subscription_payment.sql`.

La migration crée une fonction atomique d'activation. Elle est exécutable uniquement par `service_role`.

## 2. Secrets serveur
Configurer dans **Supabase → Edge Functions → Secrets** :
- `SUPABASE_URL`
- `SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY` (secret serveur seulement)
- `CINETPAY_API_TOKEN`
- `APP_ORIGIN=https://angekragb234.github.io` (origine CORS, sans chemin)
- `APP_URL=https://angekragb234.github.io/Kingkad-btp` (URL complète de l’application pour les retours de paiement)

Ne jamais mettre la clé `service_role`, le token CinetPay, un code PIN ou un OTP dans le frontend ou dans GitHub.

## 3. Déployer les Edge Functions
Déployer les dossiers :
- `supabase/functions/create-organization`
- `supabase/functions/create-payment`
- `supabase/functions/payment-webhook`

La notification CinetPay doit pointer vers :
`https://<PROJECT_REF>.supabase.co/functions/v1/payment-webhook`

## 4. CinetPay
Créer/valider le compte marchand et activer les moyens de paiement voulus (Wave, Orange Money, Visa/Mastercard) pour la Côte d'Ivoire. Commencer par les clés sandbox et les paiements tests. La disponibilité dépend du compte marchand et de son contrat.

Le webhook ne fait pas confiance au statut reçu dans la notification : il relit la transaction auprès de CinetPay, contrôle la référence, le montant et XOF, puis appelle la fonction SQL idempotente. Tester les succès, échecs, notifications dupliquées et montants non conformes avant toute activation commerciale.

## 5. Limite restante
Les données restent aussi en cache local pour permettre un usage sur l'appareil, mais la connexion cloud et la synchronisation des chantiers/devis/dépenses/tâches sont désormais raccordées au frontend. Il reste à saisir les paramètres publics du projet dans la page « Compte cloud », appliquer les SQL, déployer les fonctions et effectuer les tests réels. L'interface d'administration des comptes et le reversement automatique des gains vers les portefeuilles Wave/Orange Money ne sont pas encore implémentés.
