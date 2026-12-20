# KINGKAD BTP

**L'excellence dans chaque projet.**

Application web de gestion BTP destinée aux entrepreneurs, conducteurs de travaux et petites entreprises du bâtiment.

## Version 1 — fonctionnalités disponibles
- Tableau de bord : nombre de chantiers, budgets, dépenses et devis.
- Gestion des chantiers : client, localité, budget, dates et statut.
- Devis / DQE simplifié : quantité × prix unitaire, avec TVA configurable.
- Dépenses : matériaux, main-d'œuvre, transport, location et autres.
- Planning : tâches, dates et statuts.
- Rapport de synthèse imprimable ou exportable en PDF depuis le navigateur.
- Interface responsive pour téléphone, tablette et ordinateur.
- Enregistrement local des données dans le navigateur (localStorage).

## Démarrage
Aucune installation ni clé API n'est nécessaire. Ouvrir `index.html` dans un navigateur récent.

## Publication GitHub Pages
Dans le dépôt GitHub : **Settings → Pages → Build and deployment → Deploy from a branch → main → /(root) → Save**. Le site sera publié à l'adresse :
`https://angekragb234.github.io/Kingkad-btp/`

## Limites de cette version
Cette V1 est un prototype fonctionnel local. Les données restent dans le navigateur utilisé et ne sont pas synchronisées entre plusieurs appareils. Les comptes utilisateurs, la base de données en ligne, les sauvegardes cloud, les paiements Wave / Orange Money / cartes et les droits d'accès doivent être ajoutés avant une exploitation commerciale.

## Identité
KINGKAD TECHNOLOGIES — Côte d'Ivoire  
Slogan : « L'excellence dans chaque projet. »


## Préparation SaaS — backend cloud (en cours)

Le dépôt contient maintenant une première base Supabase :
- schéma PostgreSQL multi-entreprise avec séparation des données par organisation (RLS) ;
- tables pour chantiers, devis, lignes de devis, dépenses, tâches, abonnements et transactions ;
- fonction serveur de création d'espace entreprise après authentification ;
- fonction serveur de démarrage de paiement CinetPay ;
- secrets serveur documentés dans `.env.example`.

### Configuration à réaliser avant utilisation réelle
1. Créer un projet Supabase et appliquer `supabase/schema.sql` dans le SQL Editor.
2. Déployer les fonctions `create-organization` et `create-payment`.
3. Configurer les secrets Supabase côté serveur : `SUPABASE_SERVICE_ROLE_KEY`, `CINETPAY_API_TOKEN`, `APP_ORIGIN`.
4. Brancher l'interface web sur Supabase Auth et synchroniser ses données avec les tables cloud.
5. Terminer et tester le webhook de confirmation CinetPay avant d'activer les abonnements payants.

**Important :** cette base est une préparation technique, pas encore un SaaS commercial opérationnel. L'interface actuelle utilise encore le stockage local. Le webhook de confirmation de paiement n'est pas encore implémenté ; aucune transaction ne doit être considérée comme payée ni aucun abonnement activé automatiquement à ce stade. Les prix insérés dans `subscription_plans` sont des propositions de départ à valider avant commercialisation.


## Connexion cloud et abonnements — intégration frontend
- La page « Compte cloud » permet de saisir l'URL Supabase et la clé publique publishable/anon, de créer un compte ou de se connecter.
- Après connexion, l'application retrouve l'espace entreprise et charge les chantiers, devis, dépenses et tâches depuis Supabase.
- Les modifications sont sauvegardées localement puis synchronisées dans les tables cloud.
- Les boutons d'abonnement appellent la fonction serveur `create-payment` et redirigent vers le guichet CinetPay si la configuration serveur est valide.
- Le webhook `payment-webhook` vérifie la transaction auprès de CinetPay avant d'activer la formule.

**À ne pas confondre avec une mise en production :** les migrations SQL doivent être appliquées, les trois Edge Functions déployées, les secrets configurés et les paiements testés dans la sandbox. Le compte marchand doit ensuite être validé pour les moyens de paiement effectivement souhaités. Le reversement des gains vers Wave/Orange Money n'est pas encore implémenté.
