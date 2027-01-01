# Moddy Dashboard - Documentation Technique

## Vue d'ensemble du projet

**Moddy Dashboard** est une interface web de gestion moderne pour le bot Discord Moddy. C'est un projet frontend développé avec React 19 et Vite, utilisant TypeScript et Tailwind CSS pour offrir une alternative web aux commandes Discord.

- **Créateur** : juthing
- **Licence** : CC BY-NC-SA 4.0 (Non-commercial)
- **Statut** : En développement actif
- **Branche principale** : `main`

> **Pour Claude, OBLIGATOIRE** : avant de créer ou modifier quoi que ce soit de visible dans le dashboard, lire en entier la compétence **`.claude/skills/moddy-design/SKILL.md`** et la suivre. C'est le design voulu par Jules : il ne se rediscute pas et ne se réinvente pas d'une session à l'autre. Lire ensuite `docs/design-system.md` (quelle brique pour quel besoin), puis `app/.agents/skills/shadcn/SKILL.md` si une brique manque au kit. `app/.agents/skills/migrate-radix-to-base/SKILL.md` sert aux migrations Radix vers Base UI. En cas de contradiction, `moddy-design` l'emporte.

## Architecture du projet

### Structure des dossiers

```
/workspaces/dashboard/
├── api/                    # Serverless Functions Vercel
│   └── backend-proxy.ts   # Proxy sécurisé pour signer les requêtes HMAC
├── app/                    # Application React + Vite principale
│   ├── src/
│   │   ├── components/     # Composants React réutilisables
│   │   │   ├── ui/        # Bibliothèque shadcn/ui
│   │   │   └── *.tsx      # Composants d'exemple
│   │   ├── pages/         # Pages de l'application
│   │   │   ├── HomePage.tsx      # Page d'accueil (auth guard + redirect → DashboardPage)
│   │   │   ├── DashboardPage.tsx # Dashboard principal (sidebar + breadcrumb + command menu)
│   │   │   └── DebugPage.tsx     # Page de debug (/debug)
│   │   ├── layouts/       # Composants de mise en page (vide)
│   │   ├── hooks/         # Hooks React personnalisés (useAuth, etc.)
│   │   ├── services/      # Services API (prêt pour extension)
│   │   ├── lib/          # Fonctions utilitaires (auth, utils, preferences)
│   │   ├── locales/      # Fichiers de traduction i18n
│   │   │   ├── en/translation.json  # Traductions anglais
│   │   │   └── fr/translation.json  # Traductions français
│   │   ├── assets/       # Ressources statiques
│   │   ├── App.tsx       # Routeur principal (react-router-dom)
│   │   ├── main.tsx      # Point d'entrée React (BrowserRouter)
│   │   ├── i18n.ts       # Configuration react-i18next
│   │   ├── fonts.css     # @font-face Google Sans (auto-généré, ne pas éditer)
│   │   └── index.css     # Styles globaux + design tokens
│   ├── public/           # Fichiers statiques publics
│   │   └── fonts/        # Google Sans variable en woff2 (16 fichiers, self-hostés)
│   ├── .env.local        # Variables d'environnement (dev local uniquement)
│   ├── index.html        # Point d'entrée HTML
│   ├── package.json      # Dépendances et scripts
│   ├── vite.config.ts    # Configuration Vite
│   ├── components.json   # Configuration shadcn/ui
│   ├── eslint.config.js  # Configuration ESLint
│   ├── vercel.json       # Rewrites SPA pour Vercel
│   └── tsconfig.*.json   # Configurations TypeScript
├── vercel.json           # Rewrites SPA pour Vercel (racine)
├── scripts/              # Outillage de build
│   └── build-fonts.py    # Génère les woff2 Google Sans variables
├── docs/                 # Documentation
│   ├── CLAUDE.md         # Documentation technique pour Claude (ce fichier)
│   ├── backend-integration/  # Documentation d'intégration API
│   └── sessions/         # Résumés des sessions de développement
│       └── YYYY-MM-DD_description.md  # Un fichier par session
└── README.md            # Documentation du projet
```

## Stack technologique

### Framework principal
- **React 19.2.0** - Bibliothèque UI (dernière version)
- **Vite 7.2.4** - Build tool ultra-rapide et serveur de développement
- **TypeScript 5.9.3** - Type safety strict dans tout le projet

### Styling et Design
- **Tailwind CSS 4.1.17** - Framework CSS utility-first
- **shadcn/ui 3.8.4** - Bibliothèque de composants pré-construits et personnalisables
- **Radix UI 1.4.3** - Composants UI headless (base de shadcn)
- **Lucide** - **Seule** librairie d'icônes du dashboard, compilée en composants SVG par `unplugin-icons` + `@iconify-json/lucide`, exposée uniquement par `src/components/kit/icons.ts` (kit) et `src/components/icons.ts` (écrans non convertis). Phosphor, Material Symbols, Hugeicons et le paquet `lucide-react` ne sont plus utilisés
- **react-colorful** - Zone de couleur du `ColorPicker`
- **emojibase-data** - Émojis Unicode du `EmojiPicker` (chargés en `import()` paresseux)
- **Recharts 3.8.0** - Moteur des graphiques, via le composant shadcn `chart`
- **Class Variance Authority (CVA) 0.7.1** - Gestion des variantes de composants
- **Tailwind Merge 3.4.0** - Fusion intelligente des classes Tailwind
- **tw-animate-css 1.4.0** - Utilitaires d'animation

### Outils de développement
- **ESLint 9.39.1** - Linting du code avec support TypeScript
- **TypeScript ESLint 8.46.4** - Règles de linting spécifiques à TypeScript
- **Vite React Plugin 5.1.1** - Support JSX dans Vite

### Routing
- **react-router-dom 7.13.0** - Routing côté client (SPA)

### Monitoring & Error Tracking
- **@sentry/react** - Capture et reporting d'erreurs en production (Sentry)

### Internationalisation (i18n)
- **react-i18next** - Intégration React pour i18next (hook `useTranslation`)
- **i18next** - Moteur de traduction (gestion des langues, interpolation, fallback)

### Autres dépendances
- **@base-ui/react 1.1.0** - Composants UI headless légers
- **Google Sans** - Police self-hostée en woff2 (voir la section Typographie), sans dépendance npm
- **clsx 2.1.1** - Utilitaire pour classes conditionnelles

## Fichiers de configuration clés

### `vite.config.ts`
Configuration du build Vite :
- Plugin React pour le support JSX
- Intégration du plugin Tailwind CSS
- Alias de chemin : `@` → `./src`

### `tsconfig.json` & `tsconfig.app.json`
Configuration TypeScript :
- Cible : ES2022 (JavaScript moderne)
- Mode strict activé (tous les checks de type activés)
- Résolution de module : mode bundler
- Alias pour les imports : `@/*` → `./src/*`
- Règles strictes (pas de variables/paramètres non utilisés)

### `components.json`
Configuration shadcn/ui :
- Style : "radix-maia" (système de design basé sur Radix)
- Framework CSS : Tailwind (avec variables CSS pour le theming)
- Bibliothèque d'icônes : `lucide` — les imports `lucide-react` posés par `npx shadcn add` sont **remplacés** par le barrel
- Alias pour les imports de composants :
  - `@/components` → composants
  - `@/lib/utils` → utilitaires
  - `@/components/ui` → composants UI
  - `@/lib` → bibliothèques
  - `@/hooks` → hooks

### `eslint.config.js`
Qualité du code :
- Règles ESLint recommandées
- Configurations TypeScript ESLint
- Règles React Hooks
- Règles React Refresh pour HMR

## Scripts disponibles

```bash
# Démarrer le serveur de développement
npm run dev

# Build de production (vérification TypeScript + build Vite)
npm run build

# Lancer ESLint
npm run lint

# Prévisualiser le build de production
npm run preview
```

## Système de design

### Palette de couleurs
Le projet utilise l'espace colorimétrique **OKLch** pour une gestion moderne et perceptuelle des couleurs.

Variables CSS définies dans `src/index.css` :
- Support des thèmes clair/dark
- Couleurs principales : Primary (bleu), Secondary, Destructive (rouge), tons Muted
- Couleurs de graphiques (5 couleurs pour la visualisation de données)
- Couleurs spécifiques à la sidebar

### Typographie
- **Police** : **Google Sans** (self-hostée, aucun CDN)
- **Police variable** : graisse 400 à 700, taille optique (`opsz`) 17 à 18, `GRAD`. `font-optical-sizing: auto` choisit le dessin selon la taille ; les anciens fichiers fixes utilisaient partout le dessin des grands titres, d'où des textes qui paraissaient petits
- **Échelle et usages** : voir « Texte et couleur » dans `docs/design-system.md`
- **Mono** : pas de Google Sans Mono fournie → `--font-mono` pointe vers la stack monospace système (`ui-monospace`, SF Mono, Menlo, Consolas…)

#### Intégration (self-host, façon shadcn/ui)

1. **Fichiers locaux** — `app/public/fonts/google-sans-*.woff2`, jamais de `<link>` vers `fonts.googleapis.com` ni de `@fontsource-*`.
2. **Découpage par plage Unicode** — 8 plages (`latin`, `latin-ext`, `greek`, `greek-ext`, `cyrillic`, `cyrillic-ext`, `vietnamese`, `symbols` pour les flèches) × normal et italique = **16 fichiers, 552 Ko sur disque** ; le navigateur ne télécharge que ce qu'il rend.
3. **`@font-face` générés** — `app/src/fonts.css` (16 blocs avec `font-display: swap` + `unicode-range`), importé par `index.css`. **Fichier auto-généré, ne pas éditer à la main.**

#### Polices des « name styles » Discord

Deux familles de polices supplémentaires vivent hors de la typographie du dashboard,
uniquement pour reproduire l'affichage de Discord dans le module Bot Customization :

- **`gg sans`** (`app/public/fonts/gg-sans/`, 4 graisses, ~153 Ko) — la police de
  Discord, passée open source. Elle n'est utilisée **que** sur les surfaces qui
  imitent Discord — la carte d'aperçu du profil (`.dpp-scope`) et les « name
  styles » (`--dns-ui-font`) — jamais dans le châssis du dashboard : sur Discord
  il n'y a pas de Google Sans, l'aperçu doit donc être en `gg sans`, y compris le
  pseudo. C'est désormais une règle de design, plus une contrainte de licence.
  `.dpp-scope` pose `font-family: var(--font-primary)` pour que les nœuds sans
  classe typographique (étiquette APP, initiales de repli) en héritent aussi,
  comme le `<body>` de Discord le fait.
- **Les 7 polices de « name styles »** (`app/public/fonts/name-styles/`), décrites
  ci-dessous.

Sept polices supplémentaires vivent dans `app/public/fonts/name-styles/`. Elles n'ont
**rien à voir avec la typographie du dashboard** : elles ne servent qu'à rendre le style
de pseudo Discord dans le module Bot Customization (voir la section dédiée). Familles
namespacées `DNS <x>` pour ne pas polluer l'espace de noms global, `@font-face` déclarés
dans `app/src/styles/discord-name-styles.css`, jamais préchargées. Sous-ensembles latins
uniquement (U+0020–U+0237) : ni cyrillique, ni grec, ni CJK — d'où la pile de repli vers
`--dns-ui-font` (Google Sans), à conserver.

> ⚠️ **Ajouter un caractère hors des plages = fallback système silencieux.** Un codépoint présent dans la police mais couvert par aucun `unicode-range` ne sera jamais téléchargé : il s'affichera dans la police système, au milieu d'un texte en Google Sans. C'est ce qui est arrivé aux flèches `→` / `←` (la plage `latin` de Google ne contient que `U+2191`/`U+2193`, elle a été élargie à `U+2190-2193`). Avant d'introduire un caractère non-ASCII dans l'UI, vérifier qu'il tombe dans une plage déclarée.
>
> Les scripts non couverts par le découpage Google Fonts (hébreu, arménien, géorgien, thaï, indiens, éthiopien, khmer) tombent volontairement en fallback système, comme c'était déjà le cas avec Inter/Geist.
4. **Branchement sur les tokens** — `--font-sans` / `--font-mono` sont redéfinis dans le bloc `@theme inline` de `index.css`, donc **tous** les composants shadcn héritent automatiquement via `font-sans` / `font-mono`, sans toucher un seul composant. Fallback système solide tant que la police n'a pas chargé.
5. **Preload ciblé** — `app/index.html` précharge uniquement `google-sans-latin.woff2`.

#### Régénérer les woff2

La source est le paquet npm `@fontsource-variable/google-sans` (licence OFL). Le mode d'emploi est en tête de `scripts/build-fonts.py`, qui écrit les woff2 et `app/src/fonts.css`.

### Design tokens
Variables CSS complètes pour :
- Couleurs
- Radius (border-radius)
- Bordures
- Inputs
- Rings (focus states)
- Breakpoints responsive Tailwind

## Architecture des composants

### Composants UI (dans `/app/src/components/ui/`)

Le projet utilise **shadcn/ui**, qui sont des composants Radix UI non-stylés et accessibles.

**Caractéristiques** :
- Utilisation de **CVA (Class Variance Authority)** pour gérer les variantes
- Attributs data pour les hooks de styling (`data-slot`, `data-variant`, `data-size`)
- Styling avec Tailwind CSS
- Support de la prop `asChild` via le composant Slot de Radix UI

**Composants disponibles** (22 composants) :
- `button.tsx` - Boutons avec variantes (default, outline, secondary, ghost, destructive, link)
- `card.tsx` - Cartes de contenu
- `field.tsx` - Champs de formulaire avec label et description
- `input.tsx` - Champs de saisie
- `textarea.tsx` - Zone de texte multiligne
- `select.tsx` - Menu déroulant de sélection
- `combobox.tsx` - Combo box avec recherche
- `alert-dialog.tsx` - Dialogues d'alerte modaux
- `dropdown-menu.tsx` - Menus déroulants
- `input-group.tsx` - Groupes d'inputs avec addons
- `badge.tsx` - Badges et étiquettes
- `label.tsx` - Labels de formulaire
- `separator.tsx` - Séparateurs visuels
- `sidebar.tsx` - Sidebar responsive avec collapse/expand (SidebarProvider, Sidebar, SidebarTrigger, etc.)
- `breadcrumb.tsx` - Fil d'Ariane (Breadcrumb, BreadcrumbItem, BreadcrumbLink, etc.)
- `command.tsx` - Palette de commandes (Command, CommandDialog, CommandInput, etc.)
- `collapsible.tsx` - Sections collapsibles (Collapsible, CollapsibleTrigger, CollapsibleContent)
- `avatar.tsx` - Avatars avec fallback (Avatar, AvatarImage, AvatarFallback)
- `tooltip.tsx` - Infobulles (Tooltip, TooltipContent, TooltipProvider, TooltipTrigger)
- `dialog.tsx` - Dialogues modaux (Dialog, DialogContent, DialogHeader, etc.)
- `skeleton.tsx` - Squelettes de chargement
- `sheet.tsx` - Panneaux latéraux (Sheet, SheetContent, etc.)
- `drawer.tsx` - Panneaux tiroirs (Drawer, DrawerContent, DrawerHeader, DrawerFooter, etc.) — via vaul
- `context-menu.tsx` - Menu contextuel (clic droit) — Radix ContextMenu
- `checkbox.tsx` - Case à cocher — Radix Checkbox
- `chart.tsx` - Graphiques (ChartContainer, ChartTooltip, ChartLegend) — Recharts v3
- `alert.tsx` - Encarts d'alerte (Alert, AlertTitle, AlertDescription, AlertAction)
- `progress.tsx` - Barre de progression — Radix Progress
- `item.tsx` - Lignes de liste (Item, ItemGroup, ItemMedia, ItemContent, ItemActions…) — ajouté via la CLI ; l'upstream importe `cn` depuis le paquet `cn`, l'import a été ramené sur `@/lib/utils` (et `separator.tsx` n'a **pas** été écrasé)

### Composants métier (dans `/app/src/components/`)

- `app-sidebar.tsx` - Sidebar principale de l'application (assemble team-switcher, nav-main, nav-projects, nav-user)
- `team-switcher.tsx` - Sélecteur de serveur/équipe dans la sidebar
- `nav-main.tsx` - Navigation principale avec sous-menus collapsibles
- `nav-projects.tsx` - Navigation des projets/raccourcis
- `nav-user.tsx` - Profil utilisateur en bas de la sidebar (avec dropdown : command menu, account, logout, notifications)
- `command-menu.tsx` - Palette de commandes globale (⌘K)
- `notification-drawer.tsx` - Boîte de réception (Dialog sur desktop, Drawer sur mobile) — branchée sur l'API
- `theme-provider.tsx` - Provider de thème (dark/light/system) avec persistance dans le cookie `moddy_preferences`

### Types (dans `/app/src/types/`)

- `types/notifications.ts` - Types du système de notifications (`NotificationItem`, `NotificationTemplate`, `NotificationContent`, `NotificationSource`, `NotificationDelivery`)

### Exemple de variantes de composant

```typescript
// button.tsx
variants: {
  variant: "default" | "outline" | "secondary" | "ghost" | "destructive" | "link"
  size: "default" | "xs" | "sm" | "lg" | "icon"
}
```

### Utilitaires

**`src/lib/utils.ts`** :
- Fonction `cn()` - Fusionne intelligemment les classes Tailwind avec clsx et tailwind-merge

**`src/lib/preferences.ts`** :
- Fonction `getPreferences()` - Lit le cookie `moddy_preferences` et retourne un objet `UserPreferences`
- Fonction `setPreferences()` - Met à jour le cookie avec les nouvelles préférences (merge)
- Fonction `detectBrowserLanguage()` - Détecte la langue du navigateur parmi les langues supportées

**`src/lib/auth.ts`** :
- Fonction `verifySession()` - Vérifie si l'utilisateur est connecté
- Fonction `signInWithDiscord()` - Démarre le flow d'authentification Discord OAuth (via proxy)
- Fonction `logout()` - Déconnecte l'utilisateur
- Fonction `getUserInfo()` - Récupère les informations complètes de l'utilisateur
- Fonction `callBackendProxy()` - Appelle le proxy Vercel pour signer les requêtes

### API Serverless (Vercel Functions)

**`/api/backend-proxy.ts`** :
- Proxy sécurisé pour les requêtes vers le backend Moddy
- Génère les signatures HMAC côté serveur (clé API jamais exposée au client)
- Utilise `crypto` Node.js pour HMAC-SHA256
- Forward les requêtes vers le backend avec signature
- **Sécurité** : La clé API reste côté serveur uniquement

### Hooks personnalisés

**`src/hooks/useAuth.ts`** :
- Hook `useAuth()` - Gère l'état d'authentification de l'utilisateur
- 3 états possibles : `loading`, `authenticated`, `unauthenticated`
- Vérifie automatiquement la session au chargement

**`src/hooks/use-media-query.ts`** :
- Hook `useMediaQuery(query)` - Réagit aux media queries CSS (SSR-safe)
- Utilisé par `notification-drawer.tsx` pour le comportement responsive Dialog/Drawer

## Intégration Backend

### Configuration

Le dashboard communique avec le backend Moddy via l'API `https://api.moddy.app`.

**Variables d'environnement (Vercel) :**

**Publiques** (préfixées par `VITE_`, exposées au client) :
- `VITE_API_URL` - URL de l'API backend (https://api.moddy.app)
- `VITE_DISCORD_CLIENT_ID` - ID client Discord OAuth

**Privées** (côté serveur uniquement, jamais exposées au client) :
- `API_URL` - URL de l'API backend (pour les serverless functions)
- `API_KEY` - Clé partagée pour signer les requêtes HMAC (⚠️ NE JAMAIS préfixer par `VITE_`)

### Authentification

Le système utilise :
- **Discord OAuth2** pour l'authentification
- **HMAC-SHA256** pour signer les requêtes API vers `/api/website/*`
- **Proxy Vercel** qui signe les requêtes côté serveur (la clé API n'est jamais exposée au client)
- **Cookies HTTP-only** (`moddy_session`) pour la gestion de session
- Le **backend gère la création des cookies**, le frontend ne fait que vérifier

### Flow d'authentification

1. User clique sur "Se connecter avec Discord"
2. Frontend → `POST /api/backend-proxy` (proxy Vercel)
3. Proxy Vercel → Signe la requête avec HMAC côté serveur
4. Proxy → `POST /api/website/auth/init` vers le backend Moddy
5. Backend → Retourne un `state` token
6. Frontend → Redirige vers Discord OAuth avec le `state`
7. Discord → User autorise l'application
8. Discord → Redirige vers le backend `/auth/discord/callback`
9. Backend → Crée la session et pose le cookie `moddy_session`
10. Backend → Redirige vers la page d'origine
11. Frontend → Vérifie la session avec `GET /auth/verify`

### Sécurité

- **Clé API jamais exposée** : La clé API reste côté serveur (proxy Vercel)
- **Signature HMAC côté serveur** : Les requêtes vers `/api/website/*` sont signées par le proxy
- **Cookies sécurisés** : `HttpOnly`, `Secure`, et `SameSite=Lax`
- **CORS strict** : Le backend n'accepte que les requêtes depuis `moddy.app`
- **Credentials include** : Le frontend utilise `credentials: 'include'` pour envoyer les cookies
- **Rate limiting** : Protection contre le spam (à implémenter côté backend)

## Statut du développement

### ✅ Actuellement implémenté
- Bibliothèque complète de composants shadcn/ui (21+ composants)
- Configuration Tailwind CSS avec design tokens
- Configuration ESLint pour la qualité du code
- TypeScript en mode strict
- Showcase de composants d'exemple
- **Intégration backend complète (proxy Vercel sécurisé, auth Discord, gestion de session)**
- **Hook useAuth pour la gestion d'état d'authentification**
- **Récupération des informations complètes de l'utilisateur (avatar, email, etc.)**
- **Routing SPA avec react-router-dom** (`/` et `/debug`)
- **Auth guard sur la page d'accueil** (redirect vers `moddy.app/sign-in` si non connecté)
- **Sentry intégré** pour le suivi des erreurs en production (initialisé dans `main.tsx`)
- **Internationalisation (i18n)** avec react-i18next (EN par défaut, FR en fallback, sélecteur de langue dans `/debug`)
- **Page de debug complète** (`/debug`) avec 11 sections : auth, API ping, env, router, browser, performance, cookies, storage, live logs, Sentry, UI showcase
- **Configuration Vercel SPA** (rewrites pour éviter les 404 sur les routes client-side)

- **Layout dashboard avec sidebar** (AppSidebar, TeamSwitcher, NavMain, NavProjects, NavUser)
- **Palette de commandes** (CommandMenu, raccourci ⌘K)
- **TooltipProvider** wrappant l'app dans `main.tsx`
- **Système de notifications** (boîte de réception branchée sur l'API — voir la section dédiée ci-dessous)
- **Dark mode** (ThemeProvider, cookie `moddy_preferences.theme`, sélecteur dans `/debug`)
- **Notifications** — boîte de réception du compte connecté (menu utilisateur → Notifications, ⌘K, pastille de non-lues ; liste groupée par période, puis le message ouvert à sa place, ce qui le marque lu ; l'ouverture de la boîte la rafraîchit). Ce n'est **pas** un module : le système est centralisé et partagé avec le bot (quatre tables PostgreSQL dont il est propriétaire), mais **contrairement au bot, l'API servie au dashboard rend déjà tout** — `content` n'a plus d'accolades `{like_this}`, `icon_url` est une URL CDN prête, `accent_color` un hex CSS. Le dashboard **ne fait aucune substitution** ; trois points portés par le code. **1. Le texte vient d'un admin de serveur** : `body`/`sections[].body` passent par `DiscordMarkup` (rendu contrôlé — jamais de `dangerouslySetInnerHTML`, donc jamais d'injection HTML même si le texte est hostile) ; les liens sont rendus avec `rel="noopener noreferrer"`, `isSafeNotificationUrl()` n'étant qu'une seconde ligne de défense (l'API filtre déjà `https://`). Le corps peut porter de la syntaxe que seul le client Discord sait rendre (`<@id>`, `<@&id>`, `<#id>`, `<t:…:R>`) — `DiscordMarkup` ne la comprend pas, `degradeDiscordSyntax()` la dégrade en texte lisible avant rendu ; seule la mention du lecteur est résolue (`selfId`), c'est la seule identité disponible et de loin la plus fréquente. **2. L'origine** (`source`) est **`null` uniquement** quand `kind = 'official'` — Moddy en tant qu'institution n'a personne d'autre à nommer ; sinon un serveur (icône via `getGuildIconUrl()` — `guild_icon` est un hash, pas une URL — nom, coche `verified`/`official`, lien `guild_url` déjà construit) prime sur un simple service (`service_label` déjà résolu par l'API). Une énumération inconnue (`kind`, `author`, `report_block`, `status` de livraison) dégrade silencieusement vers une valeur sûre — le bot peut livrer de nouveaux expéditeurs sans coordonner un déploiement de l'API. **3. `delivery.discord`** est optionnel et n'existe que quand le bot a quelque chose à en dire : un `failed`/`skipped` s'affiche (« Moddy n'a pas pu vous envoyer ce message sur Discord ») — c'est précisément ce qui justifie une boîte de réception sur le dashboard. Aucun accusé de lecture n'existe côté API : le lu/non-lu vit dans `localStorage` (`moddy_notifications_read`), avec une borne temporelle pour « tout marquer comme lu » plutôt qu'une énumération d'ids — les pages non encore chargées sont couvertes elles aussi ; confort d'affichage, pas une donnée de référence. Pagination **keyset** : `next` est un curseur opaque renvoyé par l'API et repassé tel quel dans `?before=` (jamais construit à la main, jamais d'`OFFSET` ; `next: null` = dernière page). La locale du **chrome** vient de `notification.locale` (la langue dans laquelle le message a été rendu), pas de celle du lecteur. **Pas de bouton « signaler »** : `reportable`/`report_block` n'expliquent aujourd'hui que l'absence du bouton — déposer un signalement publie aussi le panneau de revue Discord côté bot, cette tâche n'existe pas encore. Un `404` sur une notification illisible (pas la mienne, ou inexistante) reste un écran générique, jamais distingué. Endpoints `GET /notifications`, `GET /notifications/{id}`, `GET /guilds/{id}/notifications[?service=]` (envoyés par le serveur) et `.../notifications/inbox` (reçus par le serveur) — seuls les deux premiers sont branchés à ce stade, les deux derniers exposés en service pour un futur onglet serveur. Types dans `src/types/notifications.ts`, helpers `src/lib/notifications.ts` et `src/lib/notification-read-state.ts`, service `src/services/notifications.ts`, hook `src/hooks/useNotifications.ts`, composant `src/components/notification-drawer.tsx`.

- **Page Bienvenue** (`/servers/:guildId/modules/welcome_channel`) — **une page pour deux modules du bot** : `welcome_channel` (≤ 5 messages, un par salon) et `welcome_dm` (**un** seul message privé), réunis comme dans `/config`. L'ancienne adresse `…/welcome_dm` redirige. Les deux **configs restent séparées** (v2, `{version, messages}`) et s'écrivent chacune en liste complète ; une liste vidée = `DELETE` du module concerné ; `WELCOME_KINDS` (`src/lib/welcome.ts`) porte ce qui les distingue. Dans le registre, l'entrée `welcome_channel` déclare `modules: ['welcome_channel', 'welcome_dm']` : statut = actif dès que l'un l'est (`getPageStatus`), pause, reprise et remise à zéro touchent les configs qui existent, et un premier message ajouté à une page en pause naît en pause. Pas d'`enabled` à la racine. Ids `wm_` / `wdm_` + 8 hex générés une fois ; `id`, `created_by`, `created_at` repris tels quels. **Adresses** : `?message=<id>`, `?message=new-channel|new-dm`, `&view=image` ; l'éditeur reste monté quand `view` change, d'où un seul brouillon et une seule `UnsavedBar` (`useWelcomeEditor`). **Image de bienvenue** (salon seulement, objet `image` du message) : style (`glow`/`simple`/`centered`/`portrait`), fond (couleur, couleur de l'avatar, image envoyée), texte ≤ 60. Le texte vide = celui de Moddy, traduit, jamais recopié en valeur. L'image est cadrée en 1200 × 420 par `ImageRow crop`, envoyée **au moment d'enregistrer** : fichier d'abord, puis config avec le `sha256` rendu ; pour un nouveau message, le message est créé d'abord sans image (le backend refuse un fond sans message), et un envoi refusé laisse le message sans image en le disant. Le fond stocké est effacé quand il ne sert plus. `WelcomeImagePreview` (SVG) **reproduit le dessin du bot** (`tools/welcome_image.py`), avec l'avatar de la personne connectée : à resynchroniser quand ce dessin change (comparer les deux rendus). Couleurs communes avec les cartes de niveaux dans `src/lib/card-color.ts`. Libellés sous `modules.welcome_channel` ; `modules.welcome_dm` ne garde que son nom (statistiques staff). Helpers `src/lib/welcome.ts` / `welcome-image.ts`, service `src/services/welcome-image.ts`, composants `src/components/welcome/`, page `src/pages/modules/WelcomePage.tsx`.

- **Module Social Notifications** (`/servers/:guildId/modules/social_notifications`) — abonnements YouTube/Twitch/Bluesky/RSS (Instagram réservé) : liste, ajout (résolution synchrone via le bot), édition (PATCH partiel), pause/reprise, suppression, quota par plateforme (1 free / 5 premium), éditeur de message avec cheat-sheet de placeholders, couleur d'embed (marque ou custom), toggles avatar/média conditionnels. Métadonnées plateformes dans `src/lib/social-platforms.ts`, services dans `src/services/guilds.ts`. **Contenus annoncés** (`content_types`, YouTube : vidéos, shorts, lives ; vide = tous, au moins une case reste cochée) et **variables** viennent du catalogue (`GET …/social_notifications/catalog`), jamais d'une copie ici. `message: null` = texte par défaut, qui suit le type publié : l'éditeur l'affiche, et un texte par défaut non modifié repart en `null` (`customMessage()`). Aperçu : `src/components/social/message-preview.tsx` sur le rendu Discord partagé ; `src/lib/social-message.ts` est le miroir de `core/social/message.py` du bot (lignes vides retirées, description coupée entre deux mots à `description_length`, réglable par abonnement et affichée seulement si le message contient `{description}`), à changer avec lui.
- **Module Automod** (id `automod_ai`, nom affiché « Automod ») (`/servers/:guildId/modules/automod_ai`) — modération IA, config v3, **aucun onglet** : un accueil court et des sous-pages (`?view=`, `?family=`, `?item=`) ouvertes par des `LinkRow` qui affichent leur résumé, brouillon **unique** + une seule `UnsavedBar`, `PUT` complet. **État** (`active`/`paused`/`simulation`) : uniquement par le menu de `ModulePage` (route `PUT …/state`) ; le `PUT` de config d'un module déjà configuré **n'envoie pas `state`** (le backend conserve l'état enregistré). **Réglages** : salon d'alertes + « Niveau » Léger/Équilibré/Strict (`applyAutomodPreset()` reprend `catalog.presets[].config`) **affiché tant qu'aucun détecteur n'est activé** — démarrage rapide, puis il disparaît ; sur un module jamais configuré le preset pose `simulation`. **Surveillance** : deux sélections multiples — « Messages et images » (`content`, `image_nsfw`, `image_gore`, `image_scam`) et « Profil des membres » (avatar/bannière/pseudo → `features.profile.*`, `features.profile.enabled` = au moins un des trois). **Sanctions** : **une seule liste** mêlant infractions du catalogue et infractions perso (`perso:<id>`), recherche, résumé lisible de la sanction effective (`GET …/policies` via `useAutomodPolicies`, `summarizeSanction()`), interrupteur ; clic → sa page d'édition (réglage Moddy / personnalisé, actions cumulables avec « remplacé par X » via `effectiveActions()`, durée 60..2 419 200 s, récidive, validation par un modérateur grisée par `canRequireApproval()`, `action_profil` pour `profil_*`). Écriture **minimale** (`applySanctionChanges()` : n'écrire que les clés changées, réécrire `actions` supprime `by_gravity`, « Réinitialiser » supprime la clé). Infractions perso (≤ `limits.infractions_perso`) créées depuis un modèle ou de zéro sur leur page, contrôle `POST …/infractions/check` avant validation, supprimer retire aussi `sanctions['perso:<id>']`. **Exemptions** : une seule liste rôles + salons recopiée sur tous les blocs (`applyExemptions()`, salons de `profile` toujours `[]`), « Ignorer les modérateurs ». **Avancé** : sanction maximale, sensibilité 1–5, **`use_precedents`** (booléen strict, défaut `true`, toujours envoyé) — « Utiliser les précédents appris de ce serveur » : ne couvre que les décisions humaines du serveur, pas les références globales de l'équipe Moddy. **Supprimés** : l'assistant (`setup-wizard`), les onglets « Sanctions en attente » et « Profils en attente » (et leurs services). Le **catalogue** (`GET …/catalog`, caché pour la session) reste la source des libellés (`pickLocalized()`, jamais recopiés dans nos i18n). Erreurs du `PUT` → `automodErrorKey()` (`modules.automod_ai.errors.<code>`, jamais le code nu), infraction fautive marquée, et la ligne qui y mène aussi ; `503` = rien n'est enregistré. Sous sanction globale (`automod_ai_blocked`) : `<fieldset disabled>`, staff excepté. Types `src/types/api.ts`, helpers `src/lib/automod.ts` / `automod-labels.ts`, service `src/services/automod.ts`, composants `src/components/automod/*-views.tsx`, page `src/pages/modules/AutomodAiPage.tsx`.

- **Module Rôle automatique** (`/servers/:guildId/modules/auto_role`) — `{member_roles, bot_roles, tag_roles}` : rôles donnés aux humains / aux bots qui rejoignent, et **rôles du tag du serveur** (`tag_roles`, donnés tant que le membre affiche le tag du serveur, retirés quand il l'enlève — le bot les réconcilie) (≤ 25 par liste, sans doublon, au moins une liste non vide — sinon on propose « Réinitialiser » = `DELETE`). La section du tag s'affiche si `GET …/auto_role/tag` répond `supported: true` (feature `GUILD_TAGS` ; `null` = Discord injoignable → repli sur `guildDetail.features`) **ou si des `tag_roles` existent déjà** — sinon l'admin ne pourrait plus les retirer. `tag` (texte du tag, connu seulement si l'utilisateur connecté le porte) ne sert qu'à la description, service `src/services/auto-role.ts`. ⚠️ L'ancienne clé `role_ids` n'est **jamais lue par le bot** (elle est migrée en `member_roles` par le backend) : ne plus l'écrire. Deux `RoleMultiPicker`, rôles au-dessus du rôle du bot désactivés avec la raison (le backend refuse `auto_role_too_high`), rôle supprimé visible et retirable. Erreurs `422` `auto_role_role_not_found|everyone|managed|too_high|missing_permission` (+ `role_ids` fautifs) traduites. Page `src/pages/modules/AutoRolePage.tsx`.

- **Module Slowmode adaptatif** — délais **libres** : `min_delay` 0..21600 s, `max_delay` 1..21600 s, `max > min`, saisis en nombre + unité (s/min/h) ; plus de liste fixe ni de slider.

- **Système Cases / Modération** : nouveau modèle (case + sanctions + events + appeals). Trois vues sur **le même composant** `CasesBrowser` (`src/components/cases/`), bâti sur `SplitPage` du kit (liste à gauche, dossier à droite, `?case=<référence>`, `?new=1`, `&edit=reason|sanction`) : personnelle (`/cases`, lecture seule), serveur (`/servers/:guildId/cases`), staff (`/staff?tab=cases`, rendue **hors** de la mise en page des autres onglets staff). Liste : recherche serveur (`q`), filtres (`FilterMenu` + étiquettes retirables), chargement au défilement, clic droit, sélection multiple avec confirmation. Dossier, dans l'ordre : mesures (`RecordRow`, levée avec raison facultative), contestation d'automod, appel de la sanction (`sanction_appeals`, et `appeal_page` pour le membre visé ; état du dernier appel et filtre « Appel » dans la liste), preuves (`GET /cases/{id}/evidence` + détections automod, conversation repliée lue par `src/lib/automod-context.ts`), activité et commentaire. Titre = le motif s'il est court, sinon « mesure : membre » avec le motif dessous. Création, ajout de mesure et motif s'ouvrent dans une fenêtre (`Modal`) par-dessus. Formulaires pilotés par `GET /cases/meta`. Écriture réservée au staff modérateur sur les cases `global`/`network`. À l'écran on dit « dossier » et « mesure », et les actions se nomment (« Bannissement »), sans verbe.
- **Messages perso** (`/servers/:guildId/messages`, `GuildMessagesPage`) : entrée à part de la sidebar, au-dessus des modules : ce n'en est pas un. **Accueil** (`Tiles` et `MessageThumb`, le vrai message réduit ; clic droit) : brouillons, messages envoyés (`?view=sent` pour tous), modèles ; « Nouveau message » propose des messages déjà composés (`components/messages/starters.ts`). **Éditeur** (`Composer`, sur `EditorPage` du kit) : `?item=draft-…` (nouveau, gardé tout seul dans `localStorage` par `lib/message-drafts.ts`), `?item=<message_id>` (publié) et `?template=<id>` (ces deux-là s'enregistrent depuis l'en-tête, sans `UnsavedBar`). On écrit **dans** le message (`canvas.tsx`) ; l'élément choisi se règle à droite (`inspector-views.tsx`) : ce que fait un clic se choisit dans une `PickGrid`, puis une `StepCard` par action ; palette d'éléments en bas (`EditorDock`) ; tout se glisse (`Spot`, `accepts` et `drop` de `use-editor.ts` : entre deux blocs, à côté d'un bouton, à droite d'un texte), et le clic droit (`node-menu.tsx`) reprend ces actions ; `use-motion.ts` anime les déplacements (`data-key`) ; un texte avec quelque chose à droite est un bloc `section` ; `use-editor.ts` porte le brouillon, la sélection et l'historique (annuler / rétablir). **Essayer** (`try-view.tsx`) : tout se clique et rien n'est envoyé ; rôles, message et ticket sont simulés avec les phrases du bot, recopiées sous `messages.bot`, **à resynchroniser** avec `commands.message.effects`. **Boutons** : lien, action (`effects` : rôle, message dans un salon, ticket ; et / ou réponse) ou menu « … ». Un rôle qui donne des pouvoirs reste visible, désactivé (`use-pickable-role.ts`, miroir de `_SENSITIVE` côté bot). **Expéditeur** : nom et adresse d'image, publié par webhook, figé une fois envoyé. **Rendu Discord** : `components/discord-message/` et `styles/discord-message.css`, portés de `moddy/devtools/preview` (corriger les deux quand Discord change) ; il ne sert **pas** aux archives de tickets, qui gardent le leur. JSON à copier ou charger depuis « … » (`lib/custom-messages-json.ts`, lecture stricte : champ inconnu refusé). Format, limites et validation dans `lib/custom-messages.ts`, miroir du bot (`core/custommessages/model.py`) : une limite change aux trois endroits. Un refus arrive avec son code (`messages.errors.*`) et, si le bot le nomme, le champ fautif est sélectionné.

- **Sanctions globales & page `/violations`** — une sanction globale vise un **utilisateur** ou un **serveur** et se résout en un niveau (`none` < `warn` < `limited` < `suspended`). Le niveau qui s'applique à une action dans un serveur est **le plus sévère des deux**. Les verrous d'UI se testent sur le drapeau **`restricted`** (vrai pour `limited` *et* `suspended`), jamais sur `level === 'limited'` : premium (souscrire / lier un serveur), activation d'un module **jamais configuré** (un module en place reste pleinement modifiable, sous-ressources comprises), écriture sur `automod_ai` (qui suit le **serveur**, pas l'utilisateur), et serveurs `suspended` désactivés dans le sélecteur. Un `warn` ne verrouille **rien** et n'affiche aucun bandeau ; le **staff n'est jamais bloqué** (l'API ne le bloque pas non plus). Statut amorcé sur `sanction` de `GET /auth/me`, complété par `GET /violations/status` (cache 60 s, aligné sur le back-end) et par `GET /violations` — un seul appel qui donne le niveau de chaque serveur. Les `403` de sanction se reconnaissent à leur champ `error` **objet** (les autres gardent `{"error": "message"}`) : `asSanctionError()` les normalise, `showSanctionToast()` les rend via `violations.errors.<code>` (jamais le code nu) et déclenche une resynchronisation du statut. Un compte **suspendu** ne voit pas un dashboard grisé mais `SuspendedScreen`, substitué avant même le montage de `GuildProvider`. Page `/violations` : l'unité d'affichage est le **groupe**, jamais la case (une infraction peut viser le compte ET ses serveurs). `enforcement.premium` + `status: pending` = résiliation **sans remboursement** à l'échéance — c'est l'information mise en avant. Aucun endpoint d'appel : les appels sont traités par un humain sur le **serveur de support** (redirection vers `moddy.app/support`), sans rien promettre d'automatique. **Écrans** (kit, lecture seule) : `/violations` = `Standing` (échelle des quatre niveaux), « Ce que ça change » si `restricted`, puis infractions en cours et passées (`ViolationSection`) ; le détail (`?group=`) est une sous-page (motif, qui est visé avec la mesure **de chaque sujet**, détails). `group.level` n'est qu'un résumé, le plus sévère. Le fil d'Ariane affiche la référence, lue par `useCrumbs` (`trail={false}` sur la page). Compte à rebours et résiliation sans remboursement : dans le détail seulement, jamais sur une infraction terminée. « Contester » ouvre `ContestDialog` (référence à donner, puis le serveur de support), absent pendant l'examen (`halted`). Une liste en échec (`groupsFailed`) affiche une erreur, jamais « en règle ». **Ailleurs** : `SanctionNotice` (accueil, vue d'ensemble), `useSanctionLock` (dans `ModulePage` : module jamais configuré, ou Automod d'un serveur limité, en lecture seule), `SanctionGuard` (serveur suspendu : une explication remplace ses pages). Couleurs : `LEVEL_TONE` (tons du kit), rendu par `Status`. Vocabulaire : jamais « dossier » ni « case », `ban` = suspension, `restrict` = limitation, `revoked` = levée, « contester », et le compte connecté se dit « votre compte ». Une entrée de souscription **disparaît** sous sanction, sauf abonnement déjà payé. Lien vers `TERMS_URL` sur la page et sur l'écran suspendu ; ce dernier garde la facturation (`POST /stripe/portal` n'est bloqué par rien), masquée seulement si `GET /stripe/subscription` dit qu'il n'y a rien à gérer. Sous suspension, les profils se résolvent quand même : `useProfile` tente `GET /users/{id}/profile` puis retombe sur `GET /users/{id}` (**public**, sans authentification) ; idem `GET /guilds/{id}/profile` → `GET /guilds/{id}` (droits d'admin requis mais plus bloqué par une suspension). Sans ce repli, un compte suspendu ne verrait que des snowflakes là où l'écran parle de lui et de ses serveurs. Types `src/types/violations.ts`, helpers `src/lib/sanctions.ts`, service `src/services/violations.ts`, contexte `src/contexts/SanctionContext.tsx`, composants `src/components/violations/`, pages `src/pages/ViolationsPage.tsx` et `src/pages/SuspendedPage.tsx`.

- **Langue du serveur** (`/servers/:guildId/settings`) — **un seul** réglage de langue par serveur, stocké hors des modules dans `guilds.data.settings.language`. Il décide de ce que Moddy dit **collectivement** (bienvenue, panneau AltGuard, panneaux et salons de tickets, logs, DM et cartes automod, notifications sociales, transcriptions, starboard, raisons IA). Ce qui s'adresse à une personne en privé (réponses éphémères, `/config`, erreurs) reste dans **sa** langue Discord, et le dashboard dans celle de l'utilisateur connecté — **ne jamais choisir la langue de l'UI avec ce réglage**. Deux valeurs à ne pas confondre : `language` (ce qui est **stocké**, peut valoir `auto`) et `effective_language` (ce que le bot **parle**, jamais `auto`, **`null` si Discord est injoignable** → on masque le badge plutôt que de deviner ; la lecture n'est pas en échec pour autant). Le sélecteur est alimenté par **`choices`**, jamais par les 6 valeurs en dur (`GUILD_LANGUAGE_CHOICES` n'est qu'un repli anti-`<select>`-vide) ; libellés en **endonymes** (« Deutsch », pas « Allemand »), seul `auto` est traduit. **Aucun cache** : la langue est aussi modifiable depuis `/config` dans Discord et rien n'est publié vers le dashboard dans ce sens — un `GET` à chaque ouverture. Écriture **optimiste** avec **restauration de la valeur précédente** sur erreur (422 comme 500) : un `<select>` ne doit jamais afficher un choix non enregistré ; la réponse du `PUT` **est** le payload du `GET`, déjà rafraîchi, elle remplace l'état sans relecture. ⚠️ **Jamais `PATCH /guilds/{id}/settings`** pour la langue : merge de premier niveau dans `data`, donc `{settings: {language}}` **écrase tout le nœud `settings`** ; `PUT .../settings/language` écrit clé par clé. L'explication sous le champ est le vrai sujet de l'écran (`languageNotice()`) : sur `auto`, un serveur **non-Communauté** reçoit un **avertissement** (Moddy parlera anglais, la langue Discord du serveur n'est qu'un défaut de compte) — sans lui, ces admins croiront à un bug. Les **quatre sélecteurs de langue par module sont morts** et retirés (`altguard.panel_locale`, `automod_ai.langue_serveur`, `logs.locale`, `tickets.categories[].locale`) : Pydantic ignore les extras, donc un formulaire qui les envoie encore **n'est pas rejeté** — il semble marcher tout en ne réglant rien, d'où le nettoyage jusqu'aux corps de requête (`saveAutomodConfig()` retire explicitement la clé, l'index signature de la config la reconduirait). Rien ne les remplace dans les modules. `logs.catalog.locales` ne contient plus `auto` et n'alimente plus aucun sélecteur (il sert à résoudre les `locale_keys`). Types dans `src/types/api.ts`, helpers `src/lib/guild-language.ts`, service `src/services/guild-settings.ts`, page `src/pages/GuildSettingsPage.tsx`.

- **Module Bot Customization** (`/servers/:guildId/modules/bot_customization`) — apparence de Moddy dans la guilde : pseudo, bio, avatar, bannière (**premium**) + style du pseudo police/effet/couleurs (**toujours**). Formulaire **piloté par `limits`** (longueurs, types et taille d'image, `font_ids`, `effect_ids`, `gradient_effect_id`) : rien n'est codé en dur. Écriture en **diff strict** (clé absente = inchangé, `null` = reset) — jamais de sérialisation complète du formulaire. Sur une guilde qui n'a **jamais** configuré de style, `styleToDraft()` **amorce** le brouillon sur le style global du bot (pop, `#1C98EB`, identifiant relu depuis `limits.effect_ids`) : le menu déroulant ouvre donc sur Pop. L'amorce passe des deux côtés du diff, donc un formulaire non touché n'est pas « modifié ». Symétriquement, « Aucun effet » est *vraiment* aucun effet : il vide aussi les couleurs et se sérialise en `style: null`, et l'aperçu ne retombe plus sur un style de secours — il rend exactement l'état du formulaire. Images uploadées **au moment du save** (`POST .../uploads`, URL valable 15 min), aperçu local via `URL.createObjectURL`. Sans premium, les champs premium sont verrouillés avec CTA mais leur **réinitialisation reste permise**. Bio = partie serveur seule (≤ `bio_max_length`) ; `bio_attribution` affichée en aperçu non éditable (emoji animé + gras rendus) **uniquement quand une bio de serveur est saisie** — le bot n'appose l'attribution que sur ce qu'il écrit, une bio héritée du profil global n'en porte pas, donc l'aperçu la tait dès qu'il retombe sur le global. Erreurs : `{"error": "<code>"}` mappé sur `modules.bot_customization.errors.<code>` (jamais le code nu) ; **`bot_timeout` (504) n'est jamais rejoué**. `updated_by` reste une chaîne (profil via `useUserProfile`). Types dans `src/types/api.ts`, helpers `src/lib/bot-customization.ts`, service `src/services/bot-customization.ts`, page `src/pages/modules/BotCustomizationPage.tsx`.

- **Brocoli — assistant IA** (`/servers/:guildId/brocoli`) — conversation qui configure le serveur. **`EventSource` ne convient pas** : les deux endpoints de tour (`POST …/messages`, `POST …/actions/{id}/decision`) sont des `POST` à corps JSON répondant en `text/event-stream`, d'où un client SSE écrit à la main sur `fetch` + `ReadableStream` (`src/lib/ai-stream.ts`) **avec report du tampon incomplet** — un événement peut être coupé entre deux paquets réseau. **Sept événements**, et `run_end` a **quatre** statuts (`completed`, `awaiting_confirmation`, `max_iterations`, `error`) : il n'y a **ni `user_question`, ni `awaiting_answer`, ni `/questions/{id}/answer`, ni outil `ask_user`** — quand il manque une information à Brocoli, il **pose sa question dans son texte** et le tour finit en `completed`, c'est du texte comme le reste. À ne pas confondre avec `awaiting_confirmation`, qui reste et garde son écran : Brocoli ne demande jamais en texte la permission d'appliquer une modification, seulement ce qu'il doit faire. Un tour arrêté sur `awaiting_confirmation` **n'est pas terminé** (saisie bloquée, la suite arrive dans le flux de la décision) ; un envoi en échec n'est **jamais** rejoué (le message est peut-être enregistré — on relit `GET /ai/conversations/{id}`) ; rien n'est annoncé comme fait tant que ce n'est pas fait. Une étape d'outil est **appariée par `call_id`**, avec repli sur la dernière étape en cours du même nom : un `tool_result` inappariable laisserait sinon une roue de chargement éternelle. Et **rien ne tourne plus après un `run_end`** — toute étape encore `running` y passe en `done`, quatrième état qui dit « terminée, verdict inconnu » (ni `ok` ni `failed` : seul `tool_result.ok` peut trancher). `tool_call.name` est un identifiant technique, jamais affiché nu (`TOOL_META` + `brocoli.tools.<name>`) et `arguments` n'est **pas** un résultat — repli « détails » seulement. Le texte de Brocoli est du **markdown restreint rendu en nœuds React** (`brocoli-markdown.tsx`), jamais du HTML brut : il cite des pseudos et des noms de salons écrits par des tiers ; les `#salon` / `@rôle` sont résolus en pastilles et autocomplétés à la saisie (on insère le **nom**, pas `<#123>` — Brocoli résout lui-même). Confirmation : panneau **épinglé au-dessus de la saisie** (dans le fil, il défilerait hors écran), `summary` en titre, `risk` sur un `Badge` en variante stock, diff en trois colonnes, compte à rebours sur `expires_at`, « Appliquer » grisé sur `preview.valid === false` **explicite**, et un `critical` exige un **geste délibéré** (il reste confirmé même en mode `auto`). `diff` absent → on le dit, on n'invente aucun aperçu à partir de `kind`. Titre de conversation généré côté backend : **repli tant que `title` est `null`**, sa génération peut échouer silencieusement et ce n'est pas une erreur ; jamais régénéré côté client. `enabled: false` de `GET /ai/status` **masque** l'entrée (sidebar et ⌘K), un bouton qui répond `503` étant pire que pas de bouton. Le module est marqué **Beta** aux trois endroits où son nom s'affiche — entrée de sidebar, palette ⌘K et fil d'Ariane — via la clé `brocoli.beta` (`Beta` / `Bêta`), jamais un libellé en dur. La sidebar le rend par le champ générique `badge` de `NavMain` (masqué quand la sidebar est repliée en icônes : il n'y reste plus de titre à qualifier) et le fil d'Ariane par le champ `badge` d'un `Crumb`, **rendu sur le dernier segment uniquement** — c'est la page où l'on se trouve, pas le chemin qui y mène. Erreurs : toutes arrivent **avant** le flux, `403`/`404` **ferment** la conversation, le `409` a deux causes distinguées par son message, `429` lit `Retry-After`, et le message du backend fait foi quand il en porte un. Snowflakes en chaînes de bout en bout (`parseApiJson()` partagé avec `auth.ts`). Types `src/types/ai.ts`, helpers `src/lib/brocoli.ts` et `src/lib/brocoli-mentions.ts`, service `src/services/ai.ts`, hooks `src/hooks/useAiStatus.ts` et `src/hooks/useBrocoli.ts`, composants `src/components/brocoli/`, page `src/pages/BrocoliPage.tsx`.

- **Hauteur du châssis sur mobile** — `DashboardPage` se borne à `var(--app-height, 100dvh)`, posé par `useViewportHeight()` depuis `window.visualViewport`. `100vh` mesure le viewport **de mise en page**, qui ne bouge pas à l'ouverture du clavier logiciel : le châssis restait plus haut que la zone visible, le navigateur faisait défiler la page pour amener la saisie sous le clavier, et l'en-tête — fil d'Ariane et bouton de sidebar — sortait par le haut (`sticky top-0` n'y peut rien, son conteneur ne défile pas). C'est ce qu'on voyait en écrivant à Brocoli. Le recalage `scrollTo(0, 0)` n'a lieu qu'à `scale <= 1` : sur un viewport pincé, le décalage est voulu.

- **Module AltGuard** (`/servers/:guildId/modules/altguard`) — vérification anti multi-comptes à l'entrée : salon de vérification, rôle non vérifié, rôle vérifié, salon de logs (facultatif). Module **classique** (CRUD générique `GET/PUT/DELETE /guilds/{id}/modules/altguard`), avec deux particularités. **1. `_apply`** : la réponse d'une écriture porte l'accusé du bot — une sauvegarde peut réussir en base et échouer à moitié dans Discord. `panel: "failed"` et `permissions.failed > 0` sont les **seuls** signaux qu'il manque une permission au bot : sans les afficher, l'admin voit « Enregistré ✅ » alors que son serveur n'est pas protégé. `applyFeedback()` (`src/lib/altguard.ts`) les traduit en **clés i18n** (`modules.altguard.apply.*`), jamais en phrases en dur, et le résultat est doublé — toast + **encart persistant** sur la page, un avertissement de permission ne doit pas s'effacer au bout de 4 s. `bot_timeout` ne propose **aucun « Réessayer »** (la tâche reste dans le stream et sera rejouée) ; `_apply` est retiré du corps par le service, il n'entre jamais dans l'état du formulaire ni dans le body suivant. **2. Pas d'interrupteur** : `enabled` est **calculé** côté serveur (salon + les deux rôles), donc aucun switch — un badge d'état dérivé, et « Désactiver » = `DELETE`. Une config **incomplète est acceptée** (`200`, `enabled: false`) : le bouton Enregistrer n'est jamais bloqué, mais un encart nomme les champs manquants. `message_id` (bookkeeping du bot) n'est **ni affiché ni envoyé**, snowflakes gardés en chaînes, pas d'auto-save au `blur` (chaque écriture republie le panneau) et pas de timeout client (~25 s). Le texte du panneau n'est pas configurable, et sa langue ne l'est plus ici — elle suit la **langue du serveur** (`/servers/:guildId/settings`) : **pas d'aperçu du panneau** tant que le backend n'expose pas ce texte, en inventer un serait faux. Sélecteurs : salons texte/annonces, rôles hors `@everyone`/gérés, les deux rôles forcément différents ; la **hiérarchie** est *signalée, pas masquée* — le dashboard n'a aucune donnée sur le membre bot, seul son rôle d'intégration (`tags.bot_id === VITE_DISCORD_CLIENT_ID`) donne une borne **basse**, donc les rôles au-dessus sont désactivés avec une mention plutôt que retirés. Écriture via un service dédié (il faut `_apply`), donc `GuildContext.syncModule()` réaligne la sidebar et la vue d'ensemble sans relancer un chargement complet. Types dans `src/types/api.ts`, helpers `src/lib/altguard.ts`, service `src/services/altguard.ts`, page `src/pages/modules/AltGuardPage.tsx`.

- **Module Logs** (`/servers/:guildId/modules/logs`) — 18 catégories d'événements reliées à des salons, avec exclusions par catégorie. **Seul écran de logs du dashboard** : l'ancien module `logging` (`GET/PATCH /guilds/{id}/logging`, page `LoggingPage.tsx`) a été retiré — obsolète, il n'est plus exposé, et son ancienne URL redirige vers `logs`. Les endpoints `logging` existent peut-être encore côté backend, mais plus rien ne les appelle ici. Un seul document JSON, lu et **réécrit en entier** (`PUT` comme `PATCH` remplacent tout — jamais de patch partiel). Le **catalogue** (`GET .../logs/catalog`) est la source de vérité : catégories, ordre d'affichage, événements, locales et **limites** (3 salons/catégorie, 25 ignorés) en viennent, rien n'est codé en dur — `normalizeLogsCatalog()` ne porte des valeurs de repli que si la réponse ne sert pas `limits`. Il est mis en cache pour la session (identique à toutes les guildes), mais **un échec n'est jamais mis en cache**. **On ne persiste que les exclusions** : `disabled_events` = les cases *décochées*, si bien qu'un événement ajouté plus tard au registre du bot démarre allumé — écrire la liste des activés casserait cette propriété. **Pas d'interrupteur** : `enabled` est calculé (`any(categories[*].channel_ids)`), jamais envoyé, et un `enabled: false` après une sauvegarde réussie est **annoncé** (« enregistré, mais rien ne sera logué ») — c'est le piège n°1 du module. Deux arrêts distincts : retirer les salons (pause, décochages conservés, simple mutation du brouillon) ou `DELETE` (tout est perdu, dialogue de confirmation qui le dit). **La réponse du `PUT` remplace l'état local** : le backend retire les catégories sans salon ni exclusion, garder le brouillon ferait diverger l'écran de la base. Erreurs : le champ `error` a **deux formes** (tableau Pydantic / chaîne contextuelle Discord) — `mapLogsError()` les normalise, retire le préfixe `Value error, `, range par chemin et extrait catégorie/snowflakes du texte ; les messages à `loc: []` (validateurs de modèle) atterrissent dans un encart **global**, sans quoi ils disparaîtraient. `validateLogsBody()` refait les contrôles du backend avant l'appel (le 422 est le filet, pas l'UX). `GET /diagnostics` est appelé au montage **et** après chaque sauvegarde : il inspecte la config **en base**, `checked: false` n'affiche rien (Discord injoignable ≠ diagnostic négatif) et `manage_webhooks` reste un **avertissement jaune**, jamais un blocage. Les libellés ne sont **jamais réinventés** : les locales du bot (18 catégories `name`/`description`, 163 `events` et 163 `titles`) sont recopiées telles quelles dans `src/locales/{en,fr}` sous `modules.logs.{categories,events,titles}` et résolues via `locale_keys` du catalogue — `/config` sur Discord et le dashboard nomment donc un événement pareil. Repli en cascade : clé du bot → `modules.logs.eventNames.<event>` → `humanizeId()` (identifiant découpé et capitalisé), jamais un vide ni un `snake_case` brut ; un événement ajouté au registre du bot s'affiche donc lisiblement avant même d'être traduit. ⚠️ `modules.logs.events` est **l'arbre des libellés**, pas un titre de section — celui-ci vit sous `eventsLabel`. Événements `unimplemented` **grisés avec badge « bientôt »**, jamais masqués (`moderation.case_update` porte « partiel »). Destinations : texte, annonces, **forums** (Moddy y crée un post par catégorie, l'id du forum suffit ; l'aide `forumHint` ne s'affiche que si un forum est choisi) et **fils actifs** ; `ignored_channel_ids` accepte tous les types (exclusion, pas destination). Snowflakes en chaînes de bout en bout — aucun `Number()`, d'où le non-usage de `resolveChannelId` (qui compare via `Number`). **Aucun gating premium** ; seul verrou : la sanction globale sur l'activation d'un module jamais configuré. **Aucun accusé de réception** à attendre (`_apply` est propre à `altguard` et `tickets`). Les webhooks « Moddy Logs » des salons déliés ne sont supprimés par personne : le dashboard les **mentionne** après écriture. Types dans `src/types/api.ts`, helpers `src/lib/logs.ts`, service `src/services/logs.ts`, page `src/pages/modules/LogsPage.tsx`.

- **Module Tickets** (`/servers/:guildId/modules/tickets`) — des **panneaux** (un message posté par le bot dans un salon) portant chacun des **catégories** (un bouton ou une option de menu qui ouvre un salon de ticket). Un seul document JSON, lu et **réécrit en entier** (`PUT` comme `PATCH` remplacent tout — pas de patch partiel) : lire, muter le brouillon, renvoyer l'objet complet. Cinq pièges portés par le code. **1. Les ids sont générés ici** (`p_`/`c_` + 6 hex, `newTicketId()`) et **stables à vie** : le bot apparie les panneaux par id, un id regénéré vaut panneau neuf et laisse l'ancien message orphelin dans Discord. **2. `message_id` est la propriété du bot** — lu, gardé dans l'état, renvoyé tel quel ; le vider pour « forcer un repost » ne force rien (le bot republie de toute façon) et perd juste la trace de l'ancien message. **3. `buttons` a trois états** qu'aplatir serait faux : `null` (défauts du bot : close, claim, escalate, staff_thread, participants, nudge), `[]` (aucun bouton — tout passe par `/ticket`) et une liste explicite. D'où l'interrupteur « personnaliser » plutôt qu'un simple groupe de cases ; l'ordre envoyé est ignoré (pas de réordonnancement). **4. `open_message` est le message entier** — le bot n'ajoute ni titre ni ligne de méta : `MessageEditor` (l'éditeur de message commun du dashboard : multi-lignes, mise en forme Discord, émojis du serveur, placeholders surlignés et insérables), ligne `---` seule = vrai séparateur, champ vidé → `null` (jamais `""`), et le défaut n'est affiché qu'en **placeholder**. Les quatre défauts du bot sont recopiés dans les locales — `modules.tickets.channel.default_open_message` / `default_close_message` (`modules/tickets.py`) et `modules.tickets.panel.default_title` / `default_description` (`modules/configs/tickets_panel_config.py`) — **à resynchroniser** quand le wording du bot change ; les écrire en valeur les figerait dans la config. **5. Une seule sauvegarde en vol** : verrou Redis par serveur, un `409` signifie qu'une écriture est déjà en cours (peut-être depuis un autre onglet) → encart + bouton *Réessayer*, **jamais de retry automatique**, et rien n'est relu avant la réponse du `PUT` précédent. L'appel dure plusieurs secondes (le bot republie avant que le backend réponde) : aucun timeout côté client. La réponse **remplace l'état local** (elle porte les `message_id` frais) et son `_apply` est l'accusé du **bot** : `panels_failed > 0` = enregistré mais panneau invisible dans Discord — jamais noyé dans un toast vert ; `ok: false` + `bot_timeout` = enregistré, tâche en file, **ne pas rejouer**. Les champs que le bot remplit lui-même (messages d'ouverture/fermeture, titre, description et placeholder d'un panneau) affichent le **vrai** texte du bot en placeholder — jamais en valeur — et leur description dit de **laisser vide** (`modules.tickets.leaveEmptyForDefault`) : le défaut est traduit dans la langue du serveur et s'améliore d'une version à l'autre, un texte écrit à sa place est figé dans une seule langue. Rien n'est requis pour enregistrer (panneau sans salon, catégorie sans catégorie Discord = brouillons valides) ; `validateTicketsConfig()` ne bloque que les refus certains, le 422 restant le filet. Les erreurs ont trois formes : tableau Pydantic (`loc` remonté aux ids **envoyés** pour surligner le bon champ), chaîne métier (quota, salon, permission → bandeau) et `Validation error`+`detail` sur les query params des vues. Quotas lus dans `GET .../limits` (jamais codés en dur), plafond effectif d'un panneau = `min(quota module, plafond Discord du style)` recalculé à chaque changement de `style`, route rechargée après chaque sauvegarde. `enabled` est calculé côté serveur : pas d'interrupteur global, « désactiver » = `DELETE` (retire les panneaux de Discord, **ne ferme aucun ticket et ne supprime aucun salon** — dit dans la confirmation). Les trois vues sur la table `tickets` (liste, `stats`, `orphans`) sont **strictement en lecture** : aucune écriture n'existe côté API, donc aucun bouton d'action ; on affiche `number` (pas le snowflake), `category: null` = ticket orphelin, et la pastille d'état est **dérivée** de `status`/`escalated`/`claimed_by`, jamais parsée d'un nom de salon. Supprimer une catégorie ne ferme pas ses tickets ouverts : confirmation chiffrée avant, bandeau permanent tant que `/orphans` renvoie `count > 0`. Permissions : **10** clés par rôle **et par catégorie** (`stats` = lire les avis de la catégorie, ajoutée en avant-dernier — l'ordre de l'énumération est stable, ne jamais insérer au milieu), `admin` implique tout (seul `["admin"]` est envoyé), un rôle sans case cochée est retiré, `denied_role_ids` gagne toujours et `allowed_role_ids` vide = **tout le monde**, jamais « personne ». Snowflakes en chaînes de bout en bout. **Relance automatique** (`follow_up_*`, par catégorie, sous-page `?view=followUp`) : délai en minutes, un délai hors liste (posé ailleurs) reste proposé ; activée, l'équipe est mentionnée quand la demande est décrite et non à l'ouverture, et la section des mentions change de titre. Types dans `src/types/api.ts`, helpers `src/lib/tickets.ts`, service `src/services/tickets.ts`, composants `src/components/tickets/`, page `src/pages/modules/TicketsPage.tsx`. La page est découpée en sous-pages du kit (`src/components/tickets/config/`) ; les tickets, archives et avis vivent sur **leur propre page** `/servers/:guildId/tickets` (`GuildTicketsPage`), jamais avec la configuration.


- **Tickets par MP (modmail)** : un second mode d'ouverture du module Tickets, pas un module. `TicketsConfig.modmail` est un `TicketPanel` à id réservé (`MODMAIL_PANEL_ID`), `name`/`style`/`placeholder` figés, éteint par défaut, `channel_id` facultatif (salon du « Message de contact »). Il part dans le **même `PUT`** que les panneaux ; `allPanels()` parcourt panneaux **et** MP (ids, validation, erreurs, première erreur), alors que le quota ne compte que `panels`. L'activer exige une catégorie active avec une destination, sauf si l'état enregistré était déjà incomplet (même règle que le backend). Page `?panel=modmail` (`src/components/tickets/config/modmail-views.tsx`), sous-page `view=look` pour le message de contact ; les catégories réutilisent `category-views`, sans « Tickets ouverts par membre » : le bot n'autorise qu'une conversation à la fois par membre, tous serveurs confondus, et ignore ce champ. Textes par défaut recopiés du bot sous `modules.tickets.modmail.default_*`, à resynchroniser avec lui. `source: 'modmail'` sur un ticket ou une archive affiche la pastille « MP » ; le filtre « Panneau » accepte `modmail`. Dans l'archive, `internal` (notes de l'équipe et messages de Moddy non reçus par le membre) n'est servi qu'à l'équipe et vit sur sa page (`?thread=internal`), jamais fusionné. `internal_withheld` n'est pas affiché : il est presque toujours vrai (cartes de Moddy), le dire au membre lui ferait croire à des notes cachées. Déployer bot, puis backend, puis dashboard.
- **Tickets par MP : l'équipe sur un autre serveur** : tout se règle depuis le serveur des membres, jamais depuis celui de l'équipe. `modmail.staff_guild_id` (`null` = ce serveur). Sur un autre, `discord_category_id`, `permissions` et `ping_role_ids` des catégories sont des ids **de ce serveur-là** ; rôles autorisés/interdits et message de contact restent ici. `useStaffServer` (exposé par `config.staff`) donne les listes du bon serveur : ne jamais lire `channels`/`roles` du `GuildContext` pour ces trois champs. Sans accès à ce serveur, il ne contient que ce que la config cite (`GET …/modules/tickets/staff-server`) et la page est en lecture seule. Changer de serveur vide les trois champs (`withStaffServer`), et revenir au serveur enregistré les restaure. Impossible avec des conversations ouvertes, sauf si Moddy a quitté l'ancien. Lien vers un salon : `channel_guild_id ?? guild_id`.

- **Tickets — réglages, archives et avis** — trois moitiés de plus, toutes greffées sur le même module. **1. Les réglages (`settings`) n'ont pas d'endpoint** : ils vivent dans la config du module et partent dans le **même `PUT`** que les panneaux, sous la clé groupée — les omettre les **remet aux défauts** (archivage réactivé, rétention illimitée, journal perdu). Le bot accepte encore les cinq clés à plat à la racine, donc `normalizeTicketsSettings()` lit les deux formes (`settings` gagne) mais `serializeTicketsConfig()` n'écrit **que** la forme groupée. Un seul brouillon, un seul bouton « enregistrer », et **abaisser `transcript_retention_days` supprime des conversations** (purge du bot, quotidienne, irréversible) : `retentionShrinks()` le détecte — `0` = illimité, donc `0 → 30` resserre et `30 → 0` élargit — et la sauvegarde passe par une confirmation explicite, doublée d'un encart dès la saisie. `keep_channel_on_close` (défaut `false`) n'affecte ni le salon Discord (jamais auto-supprimé, dans un cas comme dans l'autre) ni les archives : à `true`, la ligne interne du ticket fermé ne disparaît des vues « tickets » qu'à la suppression du salon ; à `false`, elle disparaît immédiatement à la fermeture — un ticket qui « s'efface » plus vite qu'avant, une fois activé, n'est donc pas un bug. **2. Les archives** (`GET .../tickets/transcripts`, corps sur `GET /transcripts/{key}`) sont **une ligne par fermeture**, pas par salon. Le listing sert ses `settings` **avec** la liste pour qu'un vide s'explique (archivage coupé vs rétention passée), `category_name` est l'instantané de la fermeture et `category` la catégorie actuelle — on affiche les deux quand elles divergent. **Mise en page** : `ReaderPage` du kit (feuille claire sur le fond du cadre, infos à droite sans carte, dans une fenêtre sur mobile). Le rendu des messages est volontairement hors de `[data-kit]` : Jules veut qu'il ne change pas. Le lecteur vit sur **`https://dashboard.moddy.app/transcripts/<uuid>`**, route **hors du châssis** (`TranscriptPage`, pas d'enfant de `HomePage`) : le bot donne ce lien au salon de journal *et* au DM de fermeture, donc à quelqu'un qui n'administre peut-être aucun serveur. Le `404` est **volontairement indistinguable** (clé inconnue, mal formée, ou lecteur non autorisé) → « archive introuvable ou lien expiré », **jamais** « accès refusé » ; le `422` est l'autre cas (corps non rendable) et ne se rejoue pas. `staff_thread` n'arrive que si `viewer.is_staff` et vit sur **sa propre page** (`?thread=staff`, jamais un onglet) — jamais fusionné dans `messages`, l'export texte compris ; sinon `staff_thread_withheld` donne une propriété « Fil de l'équipe ». `truncated: true` est affiché (le début est réellement perdu), `authors` est rendu **tel quel** (instantané, pas de lookup Discord), et une URL de pièce jointe **expire** — l'aperçu bascule sur une fiche « lien expiré » plutôt qu'une image cassée. Le rendu couvre **tout ce que Discord sait produire** : markdown via `DiscordMarkup` (nœuds React, jamais de HTML injecté), embeds riches (accent, auteur, champs `inline`, image, pied, horodatage) et **Components V2** — conteneurs à barre d'accent, sections à accessoire, galeries, séparateurs, fichiers, boutons, spoilers —, normalisés en formes **nommées** dans `lib/transcripts.ts` : les types numériques de Discord ne vivent qu'à cet endroit, et un type inconnu ressort en `unsupported` plutôt que de disparaître. Un message sans texte porte déjà son cadre (conteneur V2, embed) : sa bulle passe en `ghost`, sinon ce serait un cadre dans un cadre. Une archive peut atteindre 20 000 messages : le fil n'en monte qu'une **fenêtre**, qui s'étend **toute seule en remontant** — une sentinelle en haut du fil, dont la visibilité est lue sur `useMessageScrollerVisibility()` (l'échappatoire du scroller, jamais un `IntersectionObserver` maison), charge la tranche suivante et affiche un `Spinner` ; `preserveScrollOnPrepend` garde la position, et le nombre restant fait partie des dépendances de l'effet, sans quoi une tranche de blocs trop courts pour masquer la sentinelle arrêterait le chargement. Une recherche déplie tout — sinon un résultat resterait hors du DOM. **`system_type` ne veut pas dire « événement système »** : il dit seulement « type Discord non-défaut ». Une réponse (`reply`) et les invocations de commande sont des messages écrits par quelqu'un — rendus en ligne système, ils perdaient auteur, texte, images et citation. `isSystemEvent()` porte seul cette distinction, et c'est lui que le regroupement interroge. Deux clés additives du corps stocké (schéma v1, PR moddy#401) rendent ces lignes utiles : **`pr`** (`reference_preview`) est un aperçu **autonome** du message référencé — il couvre la réponse *et* le `pin_add`, Discord y attachant la même `message_reference` —, avec `{deleted: true}` quand l'original n'existait plus à l'export (une réponse, pas un trou) et une **absence** quand Discord n'a pas su résoudre la référence ; **`tg`** (`system_target`) nomme la personne concernée par un `recipient_add`/`recipient_remove`, sans quoi « quelqu'un a été ajouté » n'apprend rien. Les deux noms courts **et** développés sont lus : le backend peut renommer ces clés en les servant, et deviner laquelle arrivera coûterait un aperçu vide. Les **mentions** sont rendues (`<@id>`, `<@&id>`, `<#id>`, `@everyone`, `@here`, `</commande:id>`, `<t:…>`) : un utilisateur est **résolu** — les auteurs de l'archive d'abord, sinon `useUserProfile` (`GET /users/{id}/profile`, repli sur `GET /users/{id}` **public**, cache module) — tandis qu'un rôle ou un salon reste son **identifiant nu**, aucun endpoint ne les résolvant hors d'un serveur qu'on administre ; un nom inventé serait pire. **Clic droit** (`ContextMenu`) sur un message, une pastille de mention ou un participant : copier l'identifiant du message, de l'auteur, du salon, du serveur, le texte, ou ouvrir le message dans Discord — tout est rendu lisible à l'écran, l'identifiant n'apparaît nulle part ailleurs. La page **n'a pas de barre de marque** (le logo ne portait aucune navigation que le bouton retour n'offre déjà) et la feuille du fil passe **pleine largeur** sur petit écran : sur un téléphone, chaque bande prise à l'en-tête l'est sur la conversation. **3. Les avis** : rendre `score_key` depuis **nos** traductions, **jamais `n/5`** (la personne n'a vu que cinq appréciations, localisées côté bot) ; `rated_staff_id: null` = « personne en particulier », une vraie réponse ; `transcript_key: null` = archive purgée (la note survit, le lien disparaît) ; `by_staff` arrive **classé par volume** et ne se re-trie jamais par moyenne, `low_sample` se signale sans classer, et une ligne `ratings: 0, handled > 0` **reste affichée** (`handled` vient des archives — la masquer effacerait le travail de quelqu'un). Types `src/types/transcripts.ts`, helpers `src/lib/transcripts.ts`, services dans `src/services/tickets.ts`, composants `src/components/tickets/{settings-panel,transcript-list,transcript-view,discord-message,ratings-panel}.tsx`, page `src/pages/TranscriptPage.tsx`.

- **Rendu des « name styles » Discord** — l'aperçu du style de pseudo utilise le **vrai moteur de rendu Discord** (CSS + 7 polices extraits du build web d'août 2026), pas une approximation. CSS repris tel quel dans `src/styles/discord-name-styles.css` (importé par `index.css`) : **ne pas le « nettoyer »**, chaque marge négative et chaque keyframe vient du CSS réel. Trois adaptations Moddy seulement (familles namespacées `DNS <x>`, `url()` vers `/fonts/name-styles/`, `gg sans` servie via `--dns-ui-font` depuis `/fonts/gg-sans/`), **plus une correction** : `pop` dimensionne sa copie colorée à `width: calc(100% - stroke)`, soit 2 px de moins que le texte. Chez Discord le popout est large, ça ne se voit pas ; ici la boîte est toujours ajustée au texte (ligne de pseudo en flex, option de `Select`), donc `overflow: hidden` rognait la copie — dernière lettre renvoyée à la ligne et coupée en `wrap` (l'effet manquait sur le « y » de Moddy), ellipse en `nowrap`. Les 2 px sont rendus en `padding-inline-end` et repris en marge négative : la boîte peinte s'élargit, la mise en page ne bouge pas. **Deuxième correction** : `.dns-animated.dns-loop > *` ne pèse que deux classes (`*` n'ajoute rien), soit le poids de `.dns-animated .dns--pop` qui suit et dont la propriété raccourcie `animation` remet le compteur à 1 — à spécificité égale l'ordre tranche, donc les effets ne jouaient qu'une fois. La règle est réaffirmée après les règles d'animation. Pas d'`animation-delay` : il ne vaudrait que pour le premier passage ; la pause entre deux boucles (~2 s) est déjà dans les keyframes, qui tiennent l'effet immobile sur la seconde moitié du cycle. Discord ne transmet qu'**une couleur de base** : les 6 autres variables (`--dns-light-1`, `--dns-dark-2`, `--dns-toon-stroke-color`, `--dns-neon-stroke`…) sont dérivées en HSL par `derivePalette()` (`src/lib/discord-name-styles.ts`) — formules recalées sur 4 palettes réelles, 24 valeurs sur 24 exactes. Le dégradé est le seul effet qui n'utilise **pas** la palette dérivée (deux arrêts explicites). La correspondance `font_id`/`effect_id` → classe CSS est **isolée dans deux tables** (`FONT_ID_TO_SLUG`, `EFFECT_ID_TO_SLUG`) : c'est le seul endroit du code qui connaît les identifiants, un id inconnu retombe silencieusement sur `default`/`solid`. Le dégradé est relu depuis `limits.gradient_effect_id`, jamais codé en dur. Composants `src/components/name-style-preview.tsx` (`NameStylePreview` par slugs, `NameStyleFromIds` par identifiants d'API). `data-dns-text` doit rester **strictement identique** au contenu du span (effets `toon` et `pop` dupliquent le texte dans un `::before`).

- **Aperçu du profil Discord** (module Bot Customization) — l'aperçu n'est plus une carte maison : c'est le **vrai popout de profil Discord**, CSS et polices repris du DOM du client web (août 2026). `src/styles/discord-profile.css` contient les règles Discord **verbatim**, noms de classes hachés compris (`.outer_c0bea0`, `.body__5be3e`, `.displayNameRow__26b1f`…) — `src/components/discord-profile-preview.tsx` reproduit l'arbre DOM et s'aligne sur ces classes, il ne décide d'aucun style. **Trois adaptations seulement**, listées en tête du CSS : `gg sans` self-hostée au lieu d'être en base64, le bloc de variables déplacé de `:root` vers `.dpp-scope` (Discord y définit `--radius-lg`, `--text-default`, `--font-primary`… qui écraseraient les tokens du dashboard), et un bloc `.theme-light` — **seule invention du fichier**, le dump n'ayant été capturé qu'en « midnight » ; il réutilise l'échelle `--neutral-*` en miroir. Le thème suit celui du dashboard via la classe `theme-dark`/`theme-light` sur la carte, c'est-à-dire le mécanisme de Discord lui-même. Les additions Moddy sont regroupées en fin de fichier et se limitent à `font-family: var(--font-primary)` sur `.dpp-scope` (Discord pose `gg sans` sur son `<body>` : sans cette règle, les nœuds sans classe typographique — étiquette APP, initiales de repli — retombaient sur Google Sans au milieu d'une carte en `gg sans`), à des replis (pas d'avatar, pas d'icône de serveur) et au déclampage de la bio. ⚠️ Les variables de découpe de la bannière (`--custom-cutout-*`) sont posées **en style inline** sur `.fill_b83360`, comme chez Discord : sans elles le `mask-image` est invalide et la bannière passe derrière l'avatar.

- **Profil global du bot** (`GET /bot/profile`) — profil Discord **global** de l'application (avatar, bannière, `accent_color`, bio, username), à ne pas confondre avec le module `bot_customization` qui personnalise le bot **par guilde**. Sert de **valeur de repli à chaque champ vide** de l'aperçu, exactement comme Discord affiche le profil global là où aucune personnalisation de guilde ne s'applique. `bio` peut être `null` (RPC Discord best-effort). Service `src/services/bot.ts`, hook `src/hooks/useBotProfile.ts` (cache module, une requête par session, échec silencieux — l'aperçu doit rester utilisable sans).

- **Écran de remerciement après installation** — le lien d'installation est `GET /install` (une seule autorisation Discord ajoute le bot **et** connecte la personne : elle revient déjà authentifiée). Au retour, l'URL porte `?installed=<guild_id>` ; `useInstallWelcome` le lit, **le retire aussitôt** (`history.replaceState`) — sans quoi l'écran reviendrait à chaque rafraîchissement — et retombe sinon sur `GET /install/latest` (dernière installation du compte, **30 minutes** max, `null` au-delà : l'écran ne doit pas ressurgir des semaines plus tard sur une simple reconnexion). Trois points portés par le code. **1. Le nom et l'icône du serveur ne sont pas dans la réponse** : la base ne stocke que des ids ; ils viennent de `/auth/me` → `guilds[]`, où le backend a inséré exprès le serveur fraîchement ajouté (sa liste est en cache 5 min, sans ça « Configurer » tomberait sur un `403`). Correspondance par id, **en chaîne**. **2. La confirmation du bot n'est jamais attendue.** `confirmed` dit seulement si la passerelle Discord a livré l'événement au bot : un détail interne, invisible pour la personne, qui n'a pas à conditionner l'écran — l'installation a réussi, elle revient de l'écran d'autorisation. La pastille « en attente », sa roue de chargement et la relecture de `/install/latest` ~3 s plus tard ont donc été **retirées** : elles faisaient douter d'un succès. L'écran est aussi **responsive** — `Dialog` au-dessus de `sm`, `Drawer` en dessous, la convention de la boîte de réception — et propose **par où commencer** (Tickets, Logs, AltGuard) plutôt que de laisser devant un dashboard vide. `manageable: false` (Discord n'a pas encore répercuté l'ajout) grise « Configurer » et propose `POST /auth/refresh-guilds` plutôt que de masquer l'écran. **3. `?auth_error=access_denied`** = la personne a cliqué « Annuler » : message neutre et bouton pour relancer, pas une erreur technique. Une installation acquittée est mémorisée dans `localStorage` (`moddy_install_ack`) — confort d'affichage, pas une donnée de référence : un stockage indisponible dégrade sans casser. Le `source` d'un lien d'installation a un **vocabulaire fermé** (`topgg`, `discovery`, `profile`, `ads`, `command`, `direct`) : en inventer une la fait tomber sous `other` et la rend incomparable — `buildInstallUrl()` ne l'accepte que typée. Types dans `src/types/stats.ts`, service `src/services/install.ts`, hook `src/hooks/useInstallWelcome.ts`, composant `src/components/install/install-welcome-dialog.tsx`, monté par `DashboardPage`.

- **Module Équipe** (`/servers/:guildId/modules/staff`) — **une page pour deux modules du bot**, `staff` et `recruitment` (`with` dans le registre), chacun avec son brouillon, une seule barre d'enregistrement. Accueil de `LinkRow` : Hiérarchie, Rangs, Absences, Recrutement (`?view=`), et Rôles communs (équipe et pôles). La hiérarchie (`Hierarchy` du kit, carte mentale où tout se fait directement ; position des cartes dans `ladders[].x/y`, sans superposition ; rôles communs dans `staff_role_ids` et `poles[].role_ids`, opérations pures dans `src/lib/staff.ts`) enregistre par la route générique des modules ; un grade porte le nom et la couleur de son rôle. Recrutement : poste → `?part=presentation|conditions|form|applications` ; conditions structurées (`requirements`, types indisponibles grisés avec la raison), formulaire en lignes (`form-views.tsx` : une section par étape, une page par question ; 7 types, le détail dans `format`/`min`/`max`), conditions vérifiées par Moddy et conditions à cocher séparées, accepté = grade, rôle ou rien. `…/modules/recruitment` redirige. Contrat : `website-backend/docs/STAFF_TEAM.md` et `RECRUITMENT.md`.
- **Page Équipe** (`/servers/:guildId/team`, données réelles `/team`) — personnes par pôle avec tous leurs postes, fiche (`?member=`) avec historique (`next` opaque renvoyé en `before`) et actions en `Modal` (ajouter, promouvoir, rétrograder, retirer, virer), absences (`?view=absences`). Les candidatures reçues ont **leur page**, `/servers/:guildId/recruitment` (« Recrutement ») ; `/recruitment/:guildId/:applicationId` reste hors cadre. Dans la barre latérale, le fonctionnel est au premier niveau (« Équipe », « Recrutement »), la configuration des deux dans Modules → « Équipe » : ne jamais mêler les deux.
- **Module Candidatures** (`/servers/:guildId/modules/member_applications`) — **configuration seule** : les onglets Candidatures et Statistiques (et leurs composants/services) ont été retirés, toutes les décisions se prennent dans Discord. Actif dès qu'un salon est configuré (`channel_id !== null`), clé `enabled` jamais écrite, `PUT` de l'objet complet. Limites lues dans `/diagnostics → limits`. Validation miroir (`validateMemberApplications()` : rôles sans doublon ni `@everyone`, motifs 1–100 caractères, doublons insensibles à la casse signalés **à la saisie** — la contrainte n'est pas annoncée d'avance). La description du champ des motifs dit que le candidat voit le motif choisi. `/diagnostics` à l'ouverture et après chaque écriture ; `manual_approval_enabled === false` est l'alerte principale, `checked: false` n'affiche rien. Page `src/pages/modules/MemberApplicationsPage.tsx`.

- **Module Rappels de bump** (`/servers/:guildId/modules/bump_reminder`) — catalogue (`GET …/catalog`) d'abord : annuaires, limites, `ping_modes`, premium ; `name` est une marque jamais traduite, émojis d'annuaire via `DIRECTORY_EMOJI_IDS`. **Collection** : chaque rappel s'édite sur sa page (`?item=`) et **s'enregistre à la validation** (PUT de la liste complète, la réponse remplace l'état local — sinon une entrée sans `id` serait recréée) ; pause et suppression enregistrent aussi tout de suite. Une nouvelle entrée n'envoie pas d'`id` (le backend génère `br_` + 8 hex), clé React locale distincte. Quota par annuaire, « hors quota » si le premium est perdu. Le compte à rebours « Prochains bumps » (`/state`) a été **retiré**. `/diagnostics` : alertes par entrée, `checked: false` n'affiche rien. Types `src/types/bump-reminder.ts`, helpers `src/lib/bump-reminder.ts`, service `src/services/bump-reminder.ts`, composants `src/components/bump-reminder/`, page `src/pages/modules/BumpReminderPage.tsx`.

- **Module Vocaux temporaires** (`/servers/:guildId/modules/temp_voice`) — salons « rejoindre pour créer » : **réglages + lecture seule du bot**. Page du kit : accueil de trois sections, réglages détaillés sur `?view=name|limits|actions|behaviour|logs` (un seul brouillon, une seule barre d'enregistrement), données sur `?view=active|activity` (`ListPage`, jamais mêlées aux réglages). Aucune route n'écrit sur un vocal : la ligne en base est ce qui le rend temporaire, son propriétaire le gère depuis le panneau posté dans le chat du vocal (supprimer ou renommer depuis le dashboard demanderait une tâche signée `moddy:tasks` exécutée par le bot). Actif dès qu'**un salon créateur** est configuré (`creator_channel_ids` non vide), pas de clé `enabled`, `PUT` de l'objet complet. Bornes et valeurs permises lues dans `GET …/catalog` (repli `FALLBACK_TEMP_VOICE_CATALOG`). Validation miroir (`validateTempVoice()`). **Aperçu du nom** (`resolveChannelName()`, miroir de `tempvoice/template.py`). `/diagnostics` à l'ouverture et après chaque écriture (`checked: false` n'affiche rien). Page `src/pages/modules/TempVoicePage.tsx`, vues `src/components/temp-voice/*-views.tsx`.

- **Modules Niveaux et Économie** (`/servers/:guildId/modules/levels` et `/economy`) — jumeaux : mêmes sources de gains, même carte, mêmes exclusions, d'où un socle commun dans `src/components/rewards/` (`use-reward-config` : chargement, brouillon, `PUT` complet **sans `state`**). Pages du kit : accueil de `LinkRow` vers `?view=…`, un seul brouillon et une `UnsavedBar` ; non configuré = « Activer » (`PUT {}`), et le module est actif dès que sa config existe. Bornes, sources et choix viennent du **catalogue** ; une source liée à un module inactif n'y est pas. **Niveaux** : niveaux triés par XP, édités dans une fenêtre, exemple de 10 niveaux ; l'exemple de baisse (`xpAfterDecay()`) refait le calcul du bot. **Économie** : Oddies (gains fixés par Moddy, affichés sans être modifiables) ou monnaie du serveur ; chaque **article s'enregistre seul** sur sa page (`?view=shop&item=<id>|new&kind=`), à partir de la config *enregistrée* : config d'abord, puis contenu caché et image avec l'`id` rendu. Un contenu caché n'est **jamais** relu. L'image des cartes est **commune** aux deux modules, envoyée au moment d'enregistrer ; `card-preview.tsx` reproduit la carte du bot, à resynchroniser si son dessin change. **Classement** (`?view=leaderboard`, `leaderboard-view.tsx`) en lecture seule, recherche par `/members/search` puis `?member_ids=`. Modifier l'XP ou un solde n'est pas possible ici : le bot n'a pas de tâche pour le recevoir. Refus `422` → `modules.rewards.errors.<code>`. Types `src/types/rewards.ts`, helpers `src/lib/rewards.ts`, service `src/services/rewards.ts`.

- **Module Surveillance** (`/servers/:guildId/modules/surveillance`) : `{forum_channel_id, ping_role_ids (≤ 5), staff_role_ids (≤ 10), max_duration_days, retention_days}` (1 à 90 jours). Un forum ou un rôle à mentionner suffit. Tant que le module n'est pas configuré, la page rappelle les obligations sur les données personnelles. Le mode, la mention et les actions suivies se choisissent **par surveillance**, dans Discord : ils ne sont pas dans la config. La liste (`/servers/:guildId/surveillance`, `GuildSurveillancePage`) est en lecture seule, chaque ligne ouvre le post du forum quand il y en a un. Types `src/types/surveillance.ts`, helpers `src/lib/surveillance.ts`, service `src/services/surveillance.ts`.

- **Châssis des modules et sélecteurs partagés** — voir « Règles UI obligatoires ». `src/lib/modules.ts` (registre `MODULES`, `getModuleStatus()`, `readModuleState()`), `ModulePage` du kit (en-tête, état, pause, réinitialisation), `src/components/module/module-status-dot.tsx` (point de la barre latérale), `src/components/pickers/` (`ChannelPicker`/`ChannelMultiPicker`, `RolePicker`/`RoleMultiPicker`, `MemberPicker`/`MemberMultiPicker` sur `GET /members/search` + `/members/resolve` via `src/services/members.ts`, `EmojiPicker` avec `unicodeOnly`, émojis serveur via `useGuildEmojis`, `ColorPicker` sur `react-colorful`), `src/lib/color.ts`. L'état d'un module s'écrit par `PUT /guilds/{id}/modules/{id}/state` (`setModuleState` du `GuildContext`, repli GET + PUT complet seulement si la route répond 404/405 sur un module configuré).

- **Paramètres du compte** : `SettingsDialog` (`src/components/settings/`), sur `SettingsWindow` du kit (menu à gauche, une section à droite). Une seule instance, dans `DashboardPage` ; on l'ouvre par `onOpenSettings(section?)` ou `?openSettings=<section>` (`billing` = Abonnement). L'API n'a **aucune préférence de compte** : tout vit dans le cookie `moddy_preferences` (`src/lib/preferences.ts`, hook `usePreference(clé)`, clé absente = défaut), donc propre au navigateur. N'ajouter qu'une option qui a un effet réel. Notifications du navigateur : relève toutes les 60 s tant que le dashboard est ouvert, sans push.

- **Onglets du cadre** : la barre du haut fonctionne comme les onglets d'un navigateur. Chaque onglet garde sa page **montée et cachée**, donc son brouillon ; liste dans `sessionStorage` (`moddy_tabs`), logique dans `src/lib/workspace-tabs.ts`, routes des pages dans `dashboard-routes.tsx`. Un seul `useBlocker` central demande confirmation avant de perdre un brouillon. Ce sont les **seuls** onglets du dashboard : jamais d'onglets dans une page. Le fil d'Ariane descend jusqu'à la sous-page : `useTrail()` (`WorkspaceContext`), appelé par l'en-tête du kit, publie `title` et la chaîne `back` → `back.parent`.

- **Recherche et nouvel onglet** : le « + » des onglets ouvre la palette de commandes en mode « nouvel onglet » (`newTab` de `CommandMenu`, `openNew(path)` du `WorkspaceContext`) ; une page déjà ouverte est affichée, jamais dupliquée. ⌘K navigue dans l'onglet en cours. Pages proposées : `src/hooks/useSearchPages.ts`. Barre repliée, `NavMain` ouvre une section en menu (`NavFlyout`).

- **Liste des serveurs** : `/auth/me` rend celle de la connexion ; `GuildContext` la réaligne sur Discord à chaque chargement (10 s minimum entre deux, sauté après `?installed=`). Tout bouton « Actualiser » passe par `refreshGuildList` / `isRefreshingGuilds`, jamais par un rechargement de page. Lire `user` et `guilds` depuis le contexte, pas depuis `useAuth`.

- **Accueil** (`GuildSelectionView`) : `LauncherPage` du kit, un serveur par tuile, recherche à partir de 7 serveurs. L'arrivée n'affiche qu'un `Spinner` (`HomePage`).

- **Images Discord** : `AvatarImage` mesure sa taille et demande l'image adaptée (`src/lib/discord-image.ts`), sinon une grande image réduite pixelise.

- **Vue d'ensemble du serveur** (`GuildOverviewPage`) : page du kit, ce qui demande un geste d'abord, puis les derniers dossiers et tickets.

- **Statistiques internes (staff)** — onglet `/staff?tab=analytics`, cinq vues (vue d'ensemble, acquisition, cycle de vie, explorateur de métriques, IA) sur `GET /staff/stats/*`, **toutes en lecture seule** et réservées au staff (`403` sinon). Graphiques en **shadcn `chart`** (Recharts v3), tokens `--chart-*` déjà présents. Le **catalogue** (`GET /staff/stats/catalog`) est la source de vérité — métriques, `dims` proposées en filtre, `scopes` (pas de sélecteur de serveur si `guild` n'y est pas), `unit`, `additive`, `sparse`, `approximate` : rien n'est codé en dur, et c'est aussi l'**allowlist** du backend (une métrique hors catalogue est un `422`, pas une requête SQL). Mis en cache pour la session, **jamais en échec**. Quatre règles de lecture, portées par `src/lib/stats.ts` pour qu'aucun écran n'ait à s'en souvenir. **1. Ne jamais sommer une jauge** : un compteur répond à « combien de fois » (ça s'additionne), une jauge à « combien y en a-t-il » (c'est un état) — `additive: false` ⇒ l'écran montre l'**état courant**, jamais un total. **2. La journée en cours est toujours incomplète** (`partial_day`) : `toChartRows()` la sépare en séries distinctes pour la tracer en pointillé (courbes) ou en barre atténuée (histogrammes) — sans ça, chaque matin le dashboard donnerait l'impression d'un effondrement. Corollaire : une jauge peut porter `day` = hier, le rollup passe toutes les 6 h, ce n'est pas un bug. **3. `value: null` est un trou, pas un zéro** : `connectNulls={false}` le laisse visible — un serveur n'a jamais zéro membre, une courbe qui plonge à zéro se lit comme un incident ; les points `filled: true` d'une jauge éparse s'affichent normalement mais sans marqueur. **4. Toutes les valeurs de `dims` sont des chaînes**, booléens compris (`{"ok": "true"}`) — `normalizeDims()` s'en charge, `{"ok": true}` serait un `422`. Les identifiants (`guild_id`, `installer_id`, `owner_id`) restent des **chaînes** de bout en bout : aucun `Number()`. L'écran acquisition met `conversion_pct` et `retention_pct` côte à côte — c'est tout son intérêt — mais **ils ne portent pas sur la même période** (fenêtre vs toute l'histoire) et les en-têtes le disent ; `clicks` est un compteur best-effort (`null` = indisponible, signalé dans l'UI, on ne construit rien dessus) et une source à zéro installation reste affichée, c'est le signal d'un lien cassé. Le coût IA est stocké en **micro-dollars** et le backend rend les deux formes : on affiche `*_usd` tel quel. Le bandeau de santé (`GET /staff/stats/health`) ne s'affiche **que** si `ok: false`, avec les `alerts` déjà rédigées ; une base où le bot n'a jamais tourné rend un état vide propre, pas un écran cassé. ⚠️ Ne pas confondre avec l'onglet `?tab=stats`, qui n'est qu'un `COUNT(*)` sur les tables métier. Types dans `src/types/stats.ts`, helpers `src/lib/stats.ts`, service `src/services/stats.ts`, hooks `src/hooks/useStatsCatalog.ts` et `src/hooks/useStatsResource.ts`, composants `src/components/stats/`.

- **Markdown Discord** (`src/components/discord-markup.tsx`) — rendu du markdown des bios : gras, italique, souligné, barré, spoiler, code inline et bloc, citations, titres `#`/`##`/`###`, petit texte `-#`, liens `[texte](url)`, liens nus et émojis custom. ⚠️ Le parseur est **récursif** : les `RegExp` globales sont instanciées à chaque appel, jamais partagées au niveau module — un `lastIndex` écrasé par un appel imbriqué produit une boucle infinie qui fait planter l'onglet.

- **Bandeau d'annonce** (`InfoBanner`, tout en haut de `DashboardPage`) — alimenté par `GET /banners/active` (`api.moddy.app`, public, sans auth), poll 60 s (`useBanner('show_dashboard')`). Rendu conditionnel selon `type` (`announcement`/`incident`/`maintenance`/`information`/`warning`/`resolved`, palette dédiée par type) ou, si `type: null`, `icon_svg` + `color` fournis par le backend. **Un seul bandeau à la fois**, fermeture (`X`) mémorisée en **state React** (id de la bannière), donc reperdue au rechargement — pas encore de persistance `sessionStorage`. Service `src/services/banner.ts`, hook `src/hooks/useBanner.ts`, composant `src/components/info-banner.tsx`. ⚠️ Si `GET /banners/active` répond `null` (200), c'est qu'**aucune bannière n'est active côté backend** — le dashboard ne fait alors qu'obéir, ce n'est pas un bug frontend.

- **Bandeau de statut** (`StatusBanner`, au-dessus de `InfoBanner`) — source **indépendante** : `GET /v1/status/banner?service=moddy-dashboard` sur `health.moddy.app` (`VITE_STATUS_API_URL`, défaut `https://health.moddy.app`), poll 60 s (`useStatusBanner`). Payload minimal : `level` (niveau de l'incident en cours, sinon niveau global), `title`, `url`, `message` — **`message` est déjà le markdown final** (gras + lien `[View status](url)` inclus, verbe et fenêtre de maintenance déjà résolus côté backend selon `starts_at`/`ends_at`) : le dashboard ne fait **que le rendre**, aucune logique de libellé ou de service affecté ici, tout vit côté `health.moddy.app`. `level: 'operational'` ⇒ `message: null` ⇒ rien ne s'affiche (le hook filtre sur `message`, pas sur `level`, au cas où un futur niveau silencieux n'ait pas non plus de message). Style par `level` connu (`degraded_performance` ambre, `partial_outage` orange, `major_outage` destructive, `maintenance` bleu ciel) ; un niveau inconnu retombe sur un style neutre générique, jamais une erreur — le backend peut faire évoluer l'énumération sans coordination. Pas d'id dans le payload : la fermeture (`X`) mémorise une clé dérivée du contenu (`url` ?? `title` ?? `message`), en state React comme `InfoBanner` — donc reperdue au rechargement, et une même clé qui réapparaît après fermeture signifie que le message a changé. **Priorité exclusive sur `InfoBanner`** : les deux ne s'empilent pas — tant qu'un incident/une maintenance est actif ici, l'annonce éditoriale reste masquée (`DashboardPage` calcule `activeBanner` à `null` si `activeStatusBanner` existe), un statut de service dégradé rendant une annonce à côté hors sujet. Parseur markdown inline (gras, italique, lien) partagé entre les deux bandeaux dans `src/lib/inline-markdown.ts`. Service `src/services/status-banner.ts`, hook `src/hooks/useStatusBanner.ts`, composant `src/components/status-banner.tsx`.

### 🚧 Prêt pour le développement
- Gestion et validation de formulaires
- Contenu du dashboard (pages fonctionnelles, remplir les placeholders)

## Guidelines de développement

### Conventions de code

1. **TypeScript strict** : Toujours typer correctement, pas de `any`
2. **Composants fonctionnels** : Utiliser les functional components avec hooks
3. **Props interfaces** : Définir des interfaces pour toutes les props de composants
4. **CSS Modules** : Préférer Tailwind, éviter le CSS inline
5. **Imports** : Utiliser les alias `@/` pour les imports relatifs

### Ajout de nouveaux composants shadcn/ui

```bash
# Depuis le dossier /app
npx shadcn@latest add [component-name]
```

### Ajout de nouvelles pages

1. Créer le composant dans `src/pages/`
2. Ajouter la `<Route>` dans `src/App.tsx`
3. Ajouter les layouts nécessaires dans `src/layouts/`
4. **Obligatoire : supporter l'i18n** — Utiliser `useTranslation()` pour tous les textes affichés, ajouter les clés dans `locales/en/translation.json` et `locales/fr/translation.json`

### Ajout de services API

1. Créer le service dans `src/services/`
2. Utiliser des hooks personnalisés pour la gestion d'état
3. Gérer les erreurs de manière cohérente

### Bonnes pratiques

- **Composition** : Composer les composants plutôt que créer des monolithes
- **Accessibilité** : Radix UI fournit l'accessibilité de base, la maintenir
- **Responsive** : Utiliser les breakpoints Tailwind (`sm:`, `md:`, `lg:`, etc.)
- **Performance** : Lazy loading pour les pages, memo pour les composants lourds
- **Tests** : À implémenter (React Testing Library recommandé)

## Routing

### Architecture
- **`main.tsx`** — `<BrowserRouter>` wrapping l'app
- **`App.tsx`** — `<Routes>` avec les routes définies
- **`vercel.json`** — Rewrites SPA (`/*` → `index.html`, `/api/*` → serverless)

### Routes actuelles
| Route | Page | Auth requise | Description |
|-------|------|-------------|-------------|
| `/` | `HomePage` → `DashboardPage` | Oui (redirect vers `moddy.app/sign-in`) | Dashboard avec sidebar, breadcrumb et command menu |
| `/violations` | `ViolationsPage` | Oui | Infractions & sanctions globales (compte + serveurs) |
| `/servers/:guildId/brocoli` | `BrocoliPage` | Oui | Brocoli — assistant IA de configuration |
| `/servers/:guildId/modules/altguard` | `AltGuardPage` | Oui | Module AltGuard (vérification anti multi-comptes) |
| `/servers/:guildId/modules/logs` | `LogsPage` | Oui | Module Logs (événements → salons) |
| `/servers/:guildId/modules/tickets` | `TicketsPage` | Oui | Module Tickets (panneaux et réglages) |
| `/servers/:guildId/tickets` | `GuildTicketsPage` | Oui | Tickets, archives et avis (données réelles) |
| `/servers/:guildId/cases` | `GuildCasesPage` | Oui | Dossiers de modération du serveur |
| `/cases` | `MyCasesPage` | Oui | Sanctions de la personne connectée |
| `/transcripts/:key` | `TranscriptPage` | Oui (session seule) | Lecture d'une archive de ticket — **hors du châssis** : le lien va aussi au DM de l'auteur du ticket |
| `/servers/:guildId/modules/member_applications` | `MemberApplicationsPage` | Oui | Module Candidatures (configuration) |
| `/servers/:guildId/modules/levels` | `LevelsPage` | Oui | Module Niveaux |
| `/servers/:guildId/modules/economy` | `EconomyPage` | Oui | Module Économie |
| `/servers/:guildId/modules/bump_reminder` | `BumpReminderPage` | Oui | Module Rappels de bump |
| `/servers/:guildId/modules/temp_voice` | `TempVoicePage` | Oui | Module Vocaux temporaires (réglages, vocaux actifs, activité) |
| `/servers/:guildId/modules/surveillance` | `SurveillancePage` | Oui | Module Surveillance (réglages) |
| `/servers/:guildId/surveillance` | `GuildSurveillancePage` | Oui | Surveillances en cours, en pause et terminées |
| `/job/:guildId/:slug/:userId` | `JobPage` | Oui (session seule) | Formulaire de candidature, au nom du membre, **hors du cadre** (remplace la page du site) |
| `/servers/:guildId/settings` | `GuildSettingsPage` | Oui | Réglages du serveur (langue) |
| `/servers/:guildId/modules/staff` | `TeamPage` | Oui | Module Équipe (hiérarchie, rangs, absences, recrutement) |
| `/servers/:guildId/team` | `GuildTeamPage` | Oui | Membres de l'équipe, absences, candidatures |
| `/design` | `DesignPage` | Non | Galerie du kit de page (données fictives) |
| `/debug` | `DebugPage` | Non | Panneau de debug complet |

### Auth Guard
La page d'accueil vérifie l'authentification :
- **Loading** → `Spinner` centré, rien d'autre
- **Non connecté** → Redirect vers `https://moddy.app/sign-in?url=<URL actuelle encodée>`
- **Connecté** → Affiche le contenu de la page

## Monitoring & Error Tracking (Sentry)

### Configuration
- **SDK** : `@sentry/react`
- **Initialisation** : Dans `main.tsx`, avant le rendu de l'app
- **DSN** : Configuré en dur (projet Sentry dédié au dashboard Moddy)
- **PII** : `sendDefaultPii: true` (collecte les IP et données utilisateur par défaut)

### Fonctionnement
- Sentry capture automatiquement les erreurs JavaScript non gérées
- Les erreurs sont envoyées au projet Sentry sur `o4510617959202816.ingest.de.sentry.io`
- La DebugPage (`/debug`) contient une section "Sentry Error Tracking" avec :
  - Affichage du DSN et du statut d'initialisation
  - Bouton "Throw Test Error" pour tester la capture d'erreurs
  - Bouton "Send Test Message" pour envoyer un message de test via `Sentry.captureMessage()`

## Internationalisation (i18n)

### Configuration
- **Moteur** : i18next + react-i18next
- **Fichier de config** : `src/i18n.ts` (importé dans `main.tsx` avant le render)
- **Langue de secours** : `en` (anglais)
- **Détection auto** : détecte la langue du navigateur (`navigator.languages`)
- **Cookie de préférences** : `moddy_preferences` (JSON, 1 an, voir `UserPreferences`)
- **Interpolation** : `escapeValue: false` (React gère l'échappement)

### Logique de résolution de la langue
1. Si le cookie `moddy_preferences` contient une clé `language` → utilise cette langue
2. Sinon, détecte la langue du navigateur parmi les langues supportées (en, fr)
3. Si aucune langue supportée n'est détectée → fallback `en`

### Cookie `moddy_preferences`
- **Format** : JSON encodé (`{ "language": "fr" }`)
- **Durée** : 1 an (`max-age=31536000`)
- **Attributs** : `path=/; SameSite=Lax`
- **Clés** : `language`, `theme` (`"light"` | `"dark"` | absent = system), et les autres réglages décrits par `UserPreferences`
- **Mode Auto** : si l'utilisateur choisit "Auto", la clé `language` est supprimée du cookie
- **Utilitaires** : `src/lib/preferences.ts` (`getPreferences()`, `setPreferences()`, `detectBrowserLanguage()`)

### Structure des traductions
```
src/locales/
├── en/translation.json   # Textes anglais (source)
└── fr/translation.json   # Textes français
```

Les clés sont organisées par page/section :
- `home.*` — Page d'accueil
- `debug.*` — Page de debug (auth, api, router, browser, performance, cookies, storage, logs, sentry, components)
- `common.*` — Textes communs (yes, no, empty, clear)

### Utilisation dans les composants
```tsx
import { useTranslation } from 'react-i18next'

const { t, i18n } = useTranslation()

// Traduction simple
<p>{t('home.loggedIn')}</p>

// Avec interpolation
<p>{t('debug.auth.id', { id: userId })}</p>
<p>{t('debug.storage.localStorage', { count: 5 })}</p>

// Changer la langue
i18n.changeLanguage('fr')
```

### Fichiers traduits
- `HomePage.tsx` — 3 textes traduits
- `DebugPage.tsx` — ~60 textes traduits + sélecteur de langue Auto/EN/FR avec persistance cookie

### Fichiers exclus de la traduction
- `component-example.tsx` — Textes de démonstration (showcase), restent en anglais
- `auth.ts` / `useAuth.ts` — Logs console développeur, restent en anglais

### Conventions i18n
1. **Clés en camelCase** organisées par page puis par section
2. **Interpolation** avec double accolades : `{{variable}}`
3. **Hook `useTranslation()`** dans chaque composant qui affiche du texte
4. **Pas de traduction des logs console** (messages développeur)
5. **Ajouter les nouvelles clés** dans les deux fichiers JSON (en + fr) simultanément

## Intégration Git

### Workflow Git
- Branche principale : `main`
- Commits récents montrent l'ajout progressif de composants UI
- Messages de commit en français

### Commits récents
1. Documentation technique et instructions de build
2. Correction de la commande de démarrage
3. Ajout de composants UI (forms, input groups, selects)
4. Ajout du projet shadcn Vite de base
5. Ajout du sous-projet Vite

## Règles UI obligatoires (refonte 2026-10)

> Ces règles ne se discutent pas : elles existent parce que le dashboard était devenu
> incohérent d'un module à l'autre. Tout écran nouveau ou modifié les respecte.
> Lire aussi `app/.agents/skills/shadcn/SKILL.md` et ses `rules/*.md`.

### Kit de page (à lire en premier : `.claude/skills/moddy-design/SKILL.md`, puis `docs/design-system.md`, galerie `/design`)
- Toute page nouvelle ou refaite s'assemble **uniquement** avec `@/components/kit` ; ces règles **priment** sur les suivantes pour les pages converties (listées dans `KIT_PAGES`, `app/eslint.config.js`) : icônes `kit/icons` (Lucide), `ModulePage` du kit, édition d'un élément de collection sur sa propre page.
- Le kit assemble les composants shadcn **Maia tels quels** (angles très arrondis) : ne jamais les redessiner.
- Une page = un sujet, courte (un écran environ, 8 lignes et 3 sections au plus) ; le reste s'ouvre sur sa propre page par `LinkRow`.
- Champ à droite du nom, carte sans contour, configuration et données réelles jamais sur la même page.
- Cadre (barre latérale, fil d'Ariane) : structure conservée, léger et peu chargé, voir « Le cadre » dans `docs/design-system.md`. Icônes `kit/icons` dans le cadre et dans le registre `MODULES`.
- Messages d'un dossier : composants shadcn `Message` / `Bubble` / `Marker`.
- Brique manquante : l'ajouter au kit et à la galerie, jamais dans la page. Ne pas convertir un module sans demande.

### Icônes
- **Une seule librairie : Lucide**, par `@/components/kit/icons` (pages du kit) ou `@/components/icons` (le reste). Icônes en couleur de texte, **jamais grises**. Les logos de marque (`social-icons.tsx`, Moddy, Discord) sont les seuls SVG à part.
- Icône manquante : l'ajouter au barrel (`import X from '~icons/lucide/<nom>'`, nom vérifié dans `@iconify-json/lucide/icons.json`).
- Un composant ajouté par `npx shadcn add` importe `lucide-react` : **remplacer** par le barrel avant de commiter.
- Dans un `Button` : `data-icon="inline-start|inline-end"`, **aucune** classe de taille.

### Pages de module
- Toute page de module = `ModulePage` de `@/components/kit`. Pas d'en-tête fait main, pas de tuile d'icône colorée.
- Le statut vient **uniquement** de `getModuleStatus()` / registre `MODULES` (`src/lib/modules.ts`) et s'affiche **toujours** dans l'en-tête et la vue d'ensemble ; dans la sidebar, un point seulement pour un état à signaler (pause, simulation, à compléter). Une règle « actif » se modifie dans le registre, jamais dans une page.
- Pause / reprise / simulation / réinitialisation : le menu « … » de `ModulePage`, fourni par le kit. L'état s'écrit par `PUT /guilds/{id}/modules/{id}/state` (`setModuleState` du `GuildContext`) — **jamais** `{state}` seul au PUT générique (il remplace toute la config). `bot_customization` ne se met pas en pause.
- Deux modules du bot réglés sur une même page : une seule entrée, avec `modules` (`with` dans `def()`).
- Nouveau module : l'ajouter à `MODULES` (id, groupe, icône, `isActive`, `supportsPause`, `supportsSimulation`) — la sidebar et la vue d'ensemble suivent.

### Sélecteurs
- Salon, rôle, membre, emoji, couleur : **uniquement** `src/components/pickers/*` (`ChannelPicker`/`ChannelMultiPicker`, `RolePicker`/`RoleMultiPicker`, `MemberPicker`/`MemberMultiPicker`, `EmojiPicker` avec `unicodeOnly` quand le champ refuse les émojis perso, `ColorPicker`). Popover + Command : liste bornée, recherche, clavier.
- Jamais un `Select` sur une liste Discord (il s'ouvre pleine hauteur sans recherche), jamais `<input type="color">`, jamais une grille d'émojis en dur.
- Identifiant d'utilisateur : **jamais d'`Input` brut** : `MemberPicker`/`MemberMultiPicker` dans un serveur, `UserIdPicker` (`pickers/user-id-picker.tsx`, accepte un id ou une mention `<@id>`, résout le profil via `useUserProfile`) sinon. Seul un sujet qui n'est pas un utilisateur Discord (serveur, service externe) garde sa saisie libre.
- Pastilles des sélecteurs multiples : `Badge variant="outline"` + `bg-background`, jamais `secondary` (gris sur gris). Une case à cocher dans un `CommandItem` suffit : pas de `CheckIcon` en plus (`CommandItem` rend déjà sa coche via `data-checked`).
- Choix de couleur « marque ou personnalisée » : un seul `ColorPicker` avec `defaultColor` + `allowReset` + `resetLabel` (valeur `null` = couleur par défaut, placée en tête du nuancier).
- Couleurs : `src/lib/color.ts` (`hexToInt`, `intToHex`, `normalizeHex`) — pas de nouveau convertisseur local.

### Enregistrement
- Page de réglages : brouillon + `UnsavedBar`. Éditeur de document (`EditorPage`) : « Enregistrer » dans l'en-tête, rien ne flotte sur le document.
- Collection d'éléments (messages de bienvenue, abonnements, rappels de bump, panneaux) : une liste d'`ItemRow`, chaque élément a **sa propre page** (`?item=`) ; à la création, bouton « Ajouter » en haut à droite, sans barre d'enregistrement.
- Action courte (créer, ajouter, choisir) : `Modal` du kit. Élément complet : sa page. Action destructive : confirmation (`ConfirmDialog` du kit, `AlertDialog` ailleurs) qui dit ce qui est perdu.

### Composants
- Formulaire : `FieldGroup` / `Field` / `FieldSet` / `FieldLegend` / `FieldDescription`. Encart : `Alert`. État vide : `Empty`. Chargement de page : `Skeleton` ; dans un bouton : `Spinner` + `disabled`. Statut : `Badge` en variantes stock. 2–5 choix : `ToggleGroup`. Ligne de liste : `Item`.
- Pas de composant « maison » quand shadcn en a un (`Notice`, badge en `span`, état vide en `div` pointillé…).

### Style
- Tokens sémantiques uniquement (`bg-muted`, `text-muted-foreground`, `--success`, `--warning`, `--destructive`…) : **aucune** couleur de palette brute (`bg-emerald-500`, `text-amber-600`…), **aucun** `dark:` manuel. Seule exception : une couleur qui est une **donnée** (couleur d'un rôle Discord, d'accent d'un message) en style inline.
- `flex flex-col gap-*` (jamais `space-y-*`), `size-*`, `truncate`, `cn()` (jamais de template literal), jamais `uppercase`.

### Textes
- Vouvoiement partout. Une description apporte une information que le titre ne donne pas — sinon pas de description.
- Pas de détail d'implémentation (bot, Redis, stream, « en vol », « côté backend »), pas d'auto-justification, pas de phrase décorative, pas de tiret cadratin pour faire style, pas de majuscules d'emphase.
- Une contrainte se dit au moment où elle s'applique (message d'erreur à la saisie), pas en avance dans une description.
- Toute clé dans `en` **et** `fr`.

## Notes importantes pour Claude

### Documentation de session (OBLIGATOIRE)

**À la fin de chaque session de travail**, Claude doit créer un fichier de résumé dans `/docs/sessions/` :

**Format du nom de fichier** : `YYYY-MM-DD_nom-descriptif.md`

**Contenu requis** :
1. **Date et objectif** de la session
2. **Tâches accomplies** (liste détaillée)
3. **Fichiers créés/modifiés** avec leurs chemins complets
4. **Changements dans la structure** du projet
5. **Fonctionnalités ajoutées** avec explication technique
6. **Documentation technique** (flow, algorithmes, etc.)
7. **Technologies utilisées**
8. **Notes importantes** et décisions prises
9. **Problèmes rencontrés** et solutions
10. **Prochaines étapes** suggérées

**Exemple** : `/docs/sessions/2026-02-12_integration-backend.md`

Ce fichier sert de :
- Historique du développement
- Documentation pour les futures sessions
- Référence pour comprendre les décisions passées
- Guide pour reprendre le travail

### Lors de modifications de code

0. **Écran, composant ou texte visible : appliquer la compétence `moddy-design`**
1. **Toujours lire les fichiers avant de les modifier**
2. **Respecter les patterns existants** (CVA pour les variantes, Radix UI pour l'accessibilité)
3. **Maintenir la cohérence TypeScript** (mode strict activé)
4. **Suivre la structure des dossiers** établie
5. **Utiliser les alias d'imports** (`@/components`, `@/lib`, etc.)
6. **Mettre à jour CLAUDE.md** si la structure ou les conventions changent

### Lors de l'ajout de fonctionnalités

1. Vérifier si un composant shadcn/ui existe déjà
2. Créer des composants réutilisables dans `components/`
3. Placer la logique métier dans `services/`
4. Créer des hooks personnalisés dans `hooks/` pour la logique réutilisable
5. Ajouter les pages dans `pages/`

### Styling

- Utiliser **Tailwind CSS** en priorité
- Utiliser les **variables CSS** définies dans `index.css` pour les couleurs
- Respecter le **design system** (palette de couleurs, espacements, etc.)
- Utiliser **CVA** pour les variantes de composants
- ⛔ **Jamais de texte tout en majuscules.** La classe `uppercase` est proscrite
  partout dans le site — titres de section, en-têtes de colonne, étiquettes,
  badges, pastilles. Un intitulé se distingue par sa **taille**, sa **graisse**
  et sa **couleur** (`text-xs font-medium text-muted-foreground`), jamais en
  criant. Les petites majuscules abîment la lisibilité, cassent le rendu des
  langues accentuées et jurent avec Google Sans. Un texte capitalisé dans la
  **donnée** (un sigle, des initiales d'avatar via `toUpperCase()`) n'est pas
  concerné : la règle vise la mise en forme, pas le contenu.

### TypeScript

- Mode strict activé : tous les checks de type sont obligatoires
- Pas de variables ou paramètres non utilisés
- Toujours typer les props des composants
- Utiliser les types Radix UI fournis pour les composants UI

## Ressources

- [Documentation shadcn/ui](https://ui.shadcn.com)
- [Documentation Radix UI](https://www.radix-ui.com)
- [Documentation Tailwind CSS](https://tailwindcss.com)
- [Documentation Vite](https://vitejs.dev)
- [Documentation React](https://react.dev)

## Contact et licence

- **Créateur** : juthing
- **Licence** : CC BY-NC-SA 4.0 (Attribution - Pas d'utilisation commerciale - Partage dans les mêmes conditions)
- **Projet** : Non-commercial uniquement

---

*Dernière mise à jour : 2026-12-22 (kit de page, onglets du cadre, modules et modération convertis, Lucide, police variable, accueil, notifications et paramètres refaits)*
