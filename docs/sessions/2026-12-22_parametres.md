# Paramètres du compte dans une fenêtre à menu

**Date** : 2026-12-22. **Objectif** : refaire les paramètres sur le modèle du bloc shadcn `sidebar-13`, avec plus d'options.

## Tâches accomplies

- Fenêtre à neuf sections : Compte, Général, Apparence, Notifications, Brocoli (si disponible), Raccourcis clavier,
  Abonnement, Confidentialité, Aide. Sur téléphone, la liste des sections puis la section.
- Nouvelles options : page d'ouverture, état de la barre latérale, message de bienvenue, taille du texte, animations
  réduites, pastille de non-lues, notifications du navigateur, mode et touche d'envoi de Brocoli, rapports d'erreur,
  effacement des données du navigateur, copie de l'identifiant, actualisation des serveurs.
- « Gérer l'abonnement » ouvre la fenêtre sans quitter le serveur. Une seule instance, dans `DashboardPage`.
- Le retrait d'un serveur de l'abonnement demande confirmation.
- Le thème automatique suit le système en direct.

## Fichiers

- Créés : `src/components/settings/{settings-dialog,views,billing-view}.tsx`, `src/components/kit/window.tsx`,
  `src/components/ui/kbd.tsx`, `src/components/pickers/guild-picker.tsx`, `src/hooks/useBrowserNotifications.ts`,
  `src/lib/browser-notifications.ts`, `src/pages/design/samples/window.tsx`.
- Supprimé : `src/components/settings-dialog.tsx`.
- Modifiés : `lib/preferences.ts`, `main.tsx`, `HomePage`, `DashboardPage`, `BrocoliPage`, `useBrocoli`,
  `useNotifications`, `brocoli-composer`, `app-sidebar`, `nav-user`, `theme-provider`, `kit.css`, `index.css`, i18n.
- Briques du kit : `SettingsWindow`, `ActionRow`, `ShortcutRow`, `GuildAddRow`, `ModalSkeleton`, titre de `ModalFields`.

## Fonctionnement

- L'API n'a pas de préférences de compte : tout est dans le cookie `moddy_preferences`, donc propre au navigateur.
  Une clé absente vaut le comportement par défaut. `usePreference(clé)` se met à jour dès qu'elle change.
- Taille du texte : `--text-scale` sur `<html>`, appliquée au corps et aux tailles de `kit.css`.
- Notifications du navigateur : relève de `GET /notifications` toutes les 60 s tant que le dashboard est ouvert, et
  seulement si l'option est active. Il n'y a pas de push : dashboard fermé, rien n'arrive.
- Dernier serveur : redirection une fois, à une vraie arrivée sur `/` (ni rechargement, ni adresse avec paramètres).

## Problème rencontré

Le mode par défaut de Brocoli était figé avant la réponse de `GET /ai/status` ; il est maintenant lu à chaque rendu tant
que la personne n'a rien choisi dans la conversation.

## Prochaines étapes

- Un stockage côté backend permettrait de retrouver ses paramètres d'un appareil à l'autre.
- Tests faits sur données fictives : le portail de paiement et l'abonnement réels restent à vérifier.
