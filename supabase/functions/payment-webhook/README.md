# Webhook CinetPay — activation à terminer avant production

Le webhook de paiement doit vérifier la signature et/ou interroger l'API officielle de statut CinetPay côté serveur avant de modifier une transaction en `succeeded` ou d'activer un abonnement.

**Ne jamais activer un abonnement à partir de la seule URL de retour du navigateur.** Une redirection vers `success_url` n'est pas une preuve de paiement.

Avant de publier :
1. Obtenir auprès de CinetPay la documentation exacte de signature et de vérification de statut correspondant au compte marchand KINGKAD.
2. Implémenter la vérification cryptographique côté serveur.
3. Vérifier le montant, la devise XOF, la référence marchande et l'état final auprès de CinetPay.
4. Rendre le traitement idempotent (un même webhook reçu plusieurs fois ne doit pas prolonger plusieurs fois l'abonnement).
5. N'activer l'abonnement qu'après validation serveur-à-serveur.

Le endpoint de notification n'est volontairement pas implémenté ici : mieux vaut ne pas encaisser plutôt que d'activer un abonnement sur une notification non vérifiée.
