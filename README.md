# KINGKAD BTP

**KINGKAD TECHNOLOGIES — L'excellence dans chaque projet.**

Application web de gestion BTP destinée aux entrepreneurs, conducteurs de travaux et petites entreprises du bâtiment en Côte d'Ivoire et sur les marchés francophones.

## Fonctionnalités de l'application

- Tableau de bord : chantiers, budgets, dépenses et devis.
- Gestion des chantiers : client, localité, budget, dates et statut.
- Devis / DQE simplifié avec quantités, prix unitaires et TVA.
- Dépenses : matériaux, main-d'œuvre, transport, location et autres.
- Planning des tâches.
- Rapport de synthèse imprimable depuis le navigateur.
- Interface responsive et installation PWA.
- Mode local et synchronisation cloud Supabase après configuration.

## Architecture SaaS présente dans le dépôt

- Supabase Auth pour les comptes utilisateurs.
- PostgreSQL avec organisations et séparation des données par RLS.
- Abonnements Professionnel, Entreprise et Entreprise Plus, avec essai Professionnel de 3 jours avant paiement.
- Les droits d'écriture sont contrôlés par PostgreSQL : les espaces sans abonnement valide ou dont la période est expirée passent en lecture seule.
- Edge Functions : création d'organisation, démarrage de paiement et webhook de confirmation.
- CinetPay comme passerelle prévue pour encaisser les paiements disponibles sur le compte marchand (Wave, Orange Money, cartes selon activation).

## Projet Supabase KINGKAD BTP

Référence du projet : `bfusxuelcbqljmrzjpmp`

Dashboard : https://supabase.com/dashboard/project/bfusxuelcbqljmrzjpmp

URL API : `https://bfusxuelcbqljmrzjpmp.supabase.co`

### Déploiement Supabase : fonctions et base de données

Le workflow `.github/workflows/supabase-deploy.yml` déploie les Edge Functions lorsque les fichiers de fonctions changent sur `main`. Il **n'applique pas les migrations SQL**. Le déploiement réussi des fonctions ne signifie donc pas que les tables, politiques RLS et fonctions SQL sont installées dans la base distante.

Pour la base de données, vérifier d'abord dans Supabase l'historique des migrations et l'existence des tables. Sur une base neuve uniquement, exécuter une seule fois le script consolidé `supabase/KINGKAD_INSTALLATION_UNE_SEULE_FOIS.sql` dans SQL Editor. Si certaines migrations sont déjà présentes, ne pas relancer le script complet : appliquer uniquement les migrations manquantes, dans l'ordre, après vérification.

Le jeton personnel Supabase utilisé pour l'automatisation antérieure ne disposait pas du droit `database_migrations_write`. L'automatisation SQL a donc été retirée pour éviter de présenter une installation échouée comme réussie.

Secrets requis côté Edge Functions Supabase :
- `CINETPAY_API_TOKEN` : jeton API CinetPay (test en sandbox, production après validation du compte marchand).
- `APP_ORIGIN=https://angekragb234.github.io`
- `APP_URL=https://angekragb234.github.io/Kingkad-btp`
- `CINETPAY_API_BASE_URL=https://api.cinetpay.net` pour sandbox ou `https://api.cinetpay.co` pour production.

Les variables système `SUPABASE_URL`, `SUPABASE_ANON_KEY` et `SUPABASE_SERVICE_ROLE_KEY` sont fournies par Supabase dans l'environnement Edge Functions. Ne jamais les copier dans le frontend.

Configurer également les secrets serveur des fonctions dans Supabase. Les variables système `SUPABASE_URL`, `SUPABASE_ANON_KEY` et `SUPABASE_SERVICE_ROLE_KEY` sont fournies par Supabase dans l'environnement Edge Functions.

Définir l'URL de notification CinetPay :
`https://bfusxuelcbqljmrzjpmp.supabase.co/functions/v1/payment-webhook`

Dans l'application publiée, ouvrir **Compte cloud** et saisir l'URL du projet ainsi que sa clé publique (publishable/anon), jamais une clé secrète. Créer un compte de test, vérifier l'essai de trois jours, puis tester le paiement en sandbox avant toute commercialisation.

### Paramètres d'origine de l'application

- `APP_ORIGIN=https://angekragb234.github.io`
- `APP_URL=https://angekragb234.github.io/Kingkad-btp`

## Paiements et limites à ne pas masquer

Le code de paiement est préparé pour CinetPay. Les encaissements ne sont pas opérationnels tant que le compte marchand, les clés, les fonctions et les tests sandbox n'ont pas été configurés et validés. Wave, Orange Money, Visa et Mastercard dépendent des moyens effectivement activés par CinetPay pour le compte marchand.

Le reversement automatique des recettes collectées vers le portefeuille Wave ou Orange Money du propriétaire n'est pas encore implémenté. Il s'agit d'une fonction de transfert distincte, qui exige la configuration et les validations du compte marchand.

Les prix des formules sont des valeurs initiales définies dans `supabase/schema.sql` ; les confirmer avant la commercialisation.

## Sécurité

- Ne jamais publier `service_role`, une clé Supabase secrète, un jeton CinetPay, un code PIN ou un OTP dans le frontend, dans GitHub ou dans une capture d'écran.
- Seule la clé publique publishable/anon peut être saisie dans **Compte cloud**.
- Le statut d'un paiement doit être confirmé côté serveur par CinetPay avant toute activation d'abonnement.
- Tester les paiements en sandbox avant de passer en production.

## Publication

Le dépôt est prévu pour GitHub Pages. Dans GitHub : **Settings → Pages → Build and deployment → Deploy from a branch → main → /(root)**.

URL prévue : https://angekragb234.github.io/Kingkad-btp/

## État réel

Le dépôt contient le frontend, le schéma SQL, une migration d'activation d'abonnement et trois fonctions serveur. Cela constitue une base SaaS intégrée au code, mais pas encore une plateforme commerciale entièrement activée : l'application Supabase distante doit recevoir le SQL, les fonctions doivent être déployées, les secrets et le compte marchand doivent être configurés, puis les parcours réels doivent être testés.