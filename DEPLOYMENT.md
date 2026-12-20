# Mise en service SaaS KINGKAD BTP

Projet Supabase : `bfusxuelcbqljmrzjpmp`
Dépôt GitHub : https://github.com/angekragb234/Kingkad-btp
Application : https://angekragb234.github.io/Kingkad-btp/

## État du déploiement

Le frontend est publié sur GitHub Pages. Le dépôt contient les migrations SQL et les fonctions Supabase. Le workflow `.github/workflows/supabase-deploy.yml` déploie automatiquement le backend après configuration des secrets GitHub.

## 1. Secrets GitHub indispensables

Ouvrir https://github.com/angekragb234/Kingkad-btp/settings/secrets/actions et créer ces trois **Repository secrets** :

- `SUPABASE_ACCESS_TOKEN` : jeton personnel créé dans Supabase > Account > Access Tokens.
- `SUPABASE_DB_PASSWORD` : mot de passe de la base de données défini à la création du projet Supabase (ou réinitialisé dans les paramètres du projet).
- `SUPABASE_PROJECT_REF` : `bfusxuelcbqljmrzjpmp`.

Ne jamais publier ces valeurs dans le dépôt, dans le code frontend ou dans une conversation. Une fois les trois secrets enregistrés, le workflow pourra appliquer les migrations et déployer les trois fonctions Edge.

## 2. Base de données et fonctions

Le workflow exécute `supabase db push --linked`, qui applique les migrations de `supabase/migrations/` dans l'ordre, puis déploie :
- `create-organization`
- `create-payment`
- `payment-webhook` (sans vérification JWT, car CinetPay doit pouvoir notifier le webhook).

Ne pas exécuter en parallèle le fichier `supabase/schema.sql` dans le SQL Editor : la migration initiale `001_initial_schema.sql` contient déjà le schéma. Cela éviterait de créer deux fois les mêmes tables.

## 3. Secrets des fonctions Supabase

Dans Supabase > Edge Functions > Secrets, configurer :
- `CINETPAY_API_TOKEN` : jeton API serveur CinetPay (à obtenir auprès du compte marchand).
- `APP_ORIGIN` : `https://angekragb234.github.io`
- `APP_URL` : `https://angekragb234.github.io/Kingkad-btp`

Les variables système `SUPABASE_URL`, `SUPABASE_ANON_KEY` et `SUPABASE_SERVICE_ROLE_KEY` sont fournies par Supabase aux fonctions. Ne jamais exposer la clé `service_role` dans le navigateur ou GitHub.

## 4. Paiements CinetPay

Créer et faire valider un compte marchand ivoirien, obtenir le jeton API, activer les moyens de paiement autorisés et réaliser les tests sandbox. URL de notification à enregistrer chez CinetPay :

`https://bfusxuelcbqljmrzjpmp.supabase.co/functions/v1/payment-webhook`

Wave, Orange Money et les cartes ne sont disponibles que si CinetPay les active pour le compte marchand. L'abonnement est activé uniquement après vérification serveur du paiement. Ne pas lancer la commercialisation avant les tests.

## 5. Publication frontend

GitHub Pages doit utiliser la branche `main` et le dossier `/(root)`. Le déploiement du frontend est confirmé comme réussi.

## 6. Vérifications avant commercialisation

1. Créer un compte de test et confirmer l'e-mail si Supabase le demande.
2. Créer l'espace entreprise.
3. Créer un chantier, un devis, une dépense et une tâche.
4. Vérifier la synchronisation depuis un second navigateur/appareil.
5. Tester un paiement sandbox pour chaque moyen activé.
6. Vérifier qu'un paiement échoué ou une notification falsifiée n'active jamais l'abonnement.
7. Vérifier les droits des rôles (owner/admin/manager/member/viewer).
8. Passer en production uniquement après validation des tests et du compte marchand.

## Limites et éléments non automatisables sans accès propriétaire

- Les secrets GitHub et le jeton CinetPay doivent être fournis par le propriétaire dans leurs espaces sécurisés. Ils ne peuvent pas être inventés ni récupérés depuis le dépôt.
- Le reversement automatique des recettes vers un portefeuille Wave/Orange Money n'est pas inclus. Les encaissements d'abonnements et les transferts sortants sont deux services distincts nécessitant un contrat/API de paiement sortant.
- Les tarifs affichés sont des tarifs de départ à confirmer avant ouverture commerciale.
