# 2026-12-20 — Vocaux temporaires (MDY-224)

## 1. En-tête
- Date : 2026-12-20
- Objectif : page de configuration du module Vocaux temporaires (`temp_voice`), avec aperçu du nom en direct et liste des vocaux actifs (MDY-224).
- Branche : `feature/temporary-voice` (le bot est sur la même branche, le backend aussi).

## 2. Tâches accomplies
- Page `TempVoicePage` : trois onglets (Réglages, Vocaux actifs, Activité).
- Réglages en trois cartes : création (salons créateurs, catégorie, modèle de nom avec aperçu, limites, verrouillage au départ), gestion par le propriétaire (12 actions du panneau, rôles gestionnaires, départ du propriétaire, salle d'attente, vocaux par membre, suppression d'un vocal vide), journal (salon + trois familles d'événements).
- Onglet Vocaux actifs : totaux, liste paginée (propriétaire, limite, verrouillé, masqué, salle d'attente, compte à rebours, invités et bloqués).
- Onglet Activité : journal de 30 jours, paginé.
- Diagnostics à l'ouverture et après chaque écriture (permissions du serveur, de chaque salon créateur, de la catégorie et du salon de logs).
- Enregistrement du module : route, registre `MODULES` (groupe Communauté), type d'identifiant, traductions en/fr.

## 3. Documentation technique
- Le module n'a pas de clé `enabled` : actif dès qu'un salon créateur est configuré (`isTempVoiceActive`). La pause passe par `ModuleStateControl`.
- `PUT` de l'objet complet, jamais `enabled` ni `state` ; le backend conserve l'état enregistré.
- L'aperçu du nom reprend `tempvoice/template.py` du bot : un seul passage de remplacement (un pseudo qui contient `{count}` reste tel quel), caractères invisibles retirés, 100 caractères, repli sur le nom du compte puis « voice ».
- Les bornes viennent de `GET …/catalog` ; `FALLBACK_TEMP_VOICE_CATALOG` ne sert que si l'appel échoue.

## 4. Changements structurels
- Nouveaux fichiers : `src/types/temp-voice.ts`, `src/lib/temp-voice.ts`, `src/services/temp-voice.ts`, `src/pages/modules/TempVoicePage.tsx`, `src/components/temp-voice/{active-channels,activity-log}.tsx`.
- Modifiés : `src/main.tsx`, `src/lib/modules.ts`, `src/types/api.ts`, `src/locales/{en,fr}/translation.json`, `CLAUDE.md`, `docs/API_ENDPOINTS.md`.
- Aucune dépendance ajoutée, aucune icône ajoutée (icônes existantes : `VolumeUpIcon`, `LockIcon`, `VisibilityOffIcon`, `HourglassIcon`, `GroupIcon`…).

## 5. Notes importantes
- Lecture seule côté bot : le dashboard ne crée, ne renomme et ne supprime aucun vocal. Le faire demanderait une tâche signée `moddy:tasks` exécutée par le bot (non faite).
- Le membre de l'aperçu est un exemple fixe (« Camille ») : le nom d'un membre qui rejoindra n'est pas connu ici.
- Les listes se rechargent à l'ouverture de l'onglet et au bouton Actualiser, sans interrogation automatique.
- Dépendance de déploiement : bot (tables `temp_voice_*`) puis backend, puis dashboard.

## 6. Problèmes rencontrés
- Aucun blocage. Le sélecteur de salons gérait déjà `voice` et `category` via sa propriété `types`, aucun composant partagé n'a été modifié.

## 7. Prochaines étapes
- Vérifier la page avec un serveur réel (permissions réelles, salons vocaux vivants).
- Action « supprimer ce vocal » depuis la liste, via une tâche signée côté bot.

## 8. Vérifications
`tsc -b`, `eslint` et `npm run build` OK. Pas de test visuel : l'écran est derrière l'authentification Discord et le backend local est arrêté.

## 9. Impact
Nouvelle page de module, sans effet sur les pages existantes.

## 10. Liens
- Linear : MDY-224 (backend : MDY-223, bot : MDY-222), parent MDY-195.

## 2026-12-23 — portage sur le kit de page

`main` a remplacé le châssis des modules par le kit (`components/kit`). La page a été réécrite avec ses briques : accueil de trois sections, réglages détaillés sur `?view=…`, vocaux actifs et activité sur leurs propres pages à la place des onglets. Vérifié avec de fausses données (ordinateur, mobile, sombre) ; pas revérifié contre le backend réel.
