# Mise en service SaaS KINGKAD BTP

Projet Supabase : `bfusxuelcbqljmrzjpmp`

## 1. Base de données

Dans Supabase > SQL Editor, exécuter dans cet ordre :
1. `supabase/schema.sql`
2. `supabase/migrations/002_confirm_subscription_payment.sql`
3. `supabase/migrations/003_harden_role_policies.sql`

Ne pas exécuter ces scripts dans un autre projet.

## 2. Fonctions Edge

Avec Supabase CLI, depuis la racine du dépôt :
```bash
supabase login
supabase link --project-ref bfusxuelcbqljmrzjpmp
supabase functions deploy create-organization
supabase functions deploy create-payment
supabase functions deploy payment-webhook --no-verify-jwt
```
Le fichier `supabase/config.toml` conserve aussi le réglage JWT du webhook.

## 3. Secrets serveur

Dans Supabase > Edge Functions > Secrets, configurer :
- `CINETPAY_API_TOKEN` : jeton API serveur CinetPay, jamais la clé publique.
- `APP_ORIGIN` : `https://angekragb234.github.io`
- `APP_URL` : `https://angekragb234.github.io/Kingkad-btp`

Les variables système Supabase `SUPABASE_URL`, `SUPABASE_ANON_KEY` et `SUPABASE_SERVICE_ROLE_KEY` doivent être disponibles aux fonctions. Ne jamais les publier dans GitHub ou le navigateur.

## 4. CinetPay

Créer/valider un compte marchand ivoirien, activer les moyens de paiement voulus, obtenir les identifiants API et effectuer les tests sandbox. Configurer l'URL de notification :
`https://bfusxuelcbqljmrzjpmp.supabase.co/functions/v1/payment-webhook`

Wave, Orange Money et les cartes ne sont disponibles que si CinetPay les active pour le compte marchand. Un paiement n'active un abonnement qu'après vérification serveur.

## 5. Publication frontend

Dans GitHub > Settings > Pages :
- Build and deployment : Deploy from a branch
- Branch : `main`
- Folder : `/(root)`

Adresse attendue : https://angekragb234.github.io/Kingkad-btp/

## 6. Test obligatoire avant commercialisation

1. Créer un compte test et confirmer l'e-mail si Supabase le demande.
2. Créer l'espace entreprise.
3. Créer un chantier, un devis, une dépense et une tâche.
4. Se connecter depuis un second navigateur/appareil et vérifier la synchronisation.
5. Effectuer un paiement sandbox pour chaque moyen activé.
6. Vérifier qu'un paiement échoué ou une notification falsifiée n'active jamais l'abonnement.
7. Vérifier les rôles : viewer en lecture seule, membre/manager/admin selon permissions.
8. Passer en production uniquement après validation de CinetPay.

## Limites connues

- Le dépôt contient le frontend et le backend préparé, mais les scripts SQL et Edge Functions doivent encore être déployés sur le projet Supabase.
- Les clés et le compte marchand sont des secrets propres au propriétaire et ne peuvent pas être créés à sa place.
- Le reversement automatique des revenus collectés vers un portefeuille Wave/Orange Money n'est pas inclus. Les paiements d'abonnement encaissés par CinetPay sont distincts des transferts sortants.
- Les prix d'abonnement sont des tarifs initiaux à confirmer avant ouverture au public.
