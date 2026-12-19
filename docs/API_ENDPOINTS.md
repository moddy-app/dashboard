# Moddy Backend — Reference complete des endpoints

Toutes les reponses sont en JSON. Les erreurs suivent le format `{"error": "message"}`.

**Sanctions globales** — un compte ou un serveur sous sanction globale se voit
refuser certaines requetes avec un `403` dont le `error` est un **objet**
(`{"code", "level", "subject_type", "subject_id", "references", "expires_at",
"message", "violations_url"}`). Le niveau retenu est le plus severe entre
l'utilisateur agissant et le serveur ou il agit.

- *suspendu* (`ban`) : bloque sur tous les endpoints authentifies, sauf
  `GET /auth/me`, `POST /auth/refresh`, `POST /auth/logout`, les lectures de
  `/cases` (ses propres dossiers) et tout `/violations` ;
- *limite* (`restrict`) : rien n'est coupe cote interactions — seuls le premium et
  la configuration d'un **nouveau** module sont refuses (un module deja configure
  reste pleinement modifiable, sous-ressources comprises). L'automod IA n'est coupe
  que si c'est le SERVEUR qui est limite.

Codes possibles :

| `code` | Quand |
|---|---|
| `user_suspended` | compte suspendu — sur tout endpoint authentifie non exempte |
| `guild_suspended` | serveur suspendu — sur tout endpoint du serveur |
| `premium_blocked_user` / `premium_blocked_guild` | souscription ou liaison d'un serveur a un abonnement, par un compte ou pour un serveur limite |
| `new_module_blocked` | configurer un module qui n'existe pas encore, quand l'utilisateur agissant OU le serveur est limite |
| `automod_ai_blocked` | ecrire sur `automod_ai` quand le SERVEUR est limite |

Voir `docs/GLOBAL_SANCTIONS.md` (regles backend) et
`docs/DASHBOARD_SANCTIONS_INTEGRATION.md` (guide front).

---

## Stats publiques

### `GET /public/stats`

Aucune authentification. Mis en cache Redis 10 minutes (`public:stats:v2`) pour
ne jamais taper PostgreSQL sur un endpoint public ; la réponse porte
`Cache-Control: public, max-age=600`.

```json
{
  "guilds": 72,
  "users": 11211,
  "commands_30d": 112,
  "moderation_cases": 675,
  "measured_at": "2026-09-24",
  "updated_at": "2026-09-24T17:00:03+00:00"
}
```

- `guilds` : dernière valeur de la jauge `bot.guilds` (serveurs qui ont Moddy) ;
- `users` : **membres cumulés de tous ces serveurs** (jauge `bot.members`, somme
  des `member_count` calculée par le bot) — le chiffre « utilisateurs » habituel
  d'un bot Discord. Une personne présente sur deux serveurs compte deux fois.
  Ce n'est PAS le nombre de lignes de la table `users` (`bot.known_users`, les
  seules personnes ayant déjà interagi avec Moddy), qui n'est plus exposé ici ;
- les deux jauges sont mises à jour par le bot une fois par jour ;
- `commands_30d` : commandes exécutées sur les 30 derniers jours UTC, tous
  serveurs confondus (`command.used`). Pas de total « depuis toujours » : les
  compteurs n'existent que depuis la mise en service des stats ;
- `moderation_cases` : nombre total de dossiers de modération (table `cases`) ;
- `measured_at` : jour (`day`) de la jauge en base ;
- `updated_at` : horodatage de calcul de cette réponse (change au plus toutes
  les 10 minutes, durée du cache).

Une valeur indisponible (table absente, bot jamais démarré) vaut `0`, jamais une 500.

### `GET /public/stats/top-guilds`

Aucune authentification. Les 60 plus gros serveurs qui ont Moddy, du plus
peuplé au moins peuplé. Liste **recalculée une fois par jour** par un worker
(`app/stats/showcase.py`) : la route ne fait que la lire dans Redis, sans jamais
appeler Discord. `Cache-Control: public, max-age=600`.

```json
{
  "guilds": [
    {
      "id": "123456789012345678",
      "name": "Mon Serveur",
      "icon_url": "https://cdn.discordapp.com/icons/123456789012345678/a_abc.gif?size=256",
      "member_count": 154320
    }
  ],
  "count": 60,
  "updated_at": "2026-09-24T03:12:45+00:00"
}
```

- `id` : snowflake **en chaîne** (un entier à 19 chiffres déborde un `Number` JS) ;
- `icon_url` : `null` si le serveur n'a pas d'icône (afficher un avatar de
  repli, par exemple ses initiales) ; `.gif` si l'icône est animée. Changer
  `?size=` (puissance de 2, 16 à 4096) pour une autre taille ;
- `member_count` : `approximate_member_count` de Discord au moment du calcul ;
- `updated_at` : date du dernier rafraîchissement réussi, `null` si aucune
  liste n'a encore été calculée (`guilds` vide, premier démarrage).

Sont écartés : les serveurs que le bot a quittés, ceux qui portent
`BLACKLISTED` et ceux sous une sanction globale active. Si un rafraîchissement
échoue (Discord indisponible), la liste de la veille reste servie.
Voir `docs/STATS.md` §5 bis.

---

## Auth

### `GET /auth/login`

Redirige vers la page d'autorisation Discord OAuth2.

**Auth :** aucune
**Scopes Discord demandes :** `identify email guilds` (pas
`role_connections.write` : il n'est demande que par `GET /linked-roles`)
**Reponse :** Redirect 302 vers `https://discord.com/oauth2/authorize?...`

Pour **installer** le bot en meme temps que se connecter, c'est `GET /install`
(section Installation) : meme callback, meme session, plus la source
d'acquisition.

---

### `GET /auth/discord/callback?code={code}`

Callback OAuth2 Discord. Echange le code, cree la session, redirige vers le dashboard.

**Auth :** aucune
**Query params :**

| Param | Type | Description |
|---|---|---|
| `code` | string | Code d'autorisation Discord |
| `state` | string | Jeton anti-CSRF, consomme (usage unique). Porte aussi la destination et le contexte d'acquisition |
| `guild_id` | string | Ajoute par Discord quand l'autorisation portait le scope `bot` — donc quand le lien etait un lien d'installation |
| `error` | string | Refus de l'utilisateur sur l'ecran Discord |

**Flux interne :**
1. Echange le code contre un access_token via `POST /oauth2/token`
2. Recupere le profil Discord via `GET /users/@me`
3. Recupere les guilds via `GET /users/@me/guilds`
4. Filtre les guilds avec permission MANAGE_GUILD (0x20), ADMINISTRATOR (0x8) ou owner
5. Croise avec les guilds du bot (via bot token + cache Redis `moddy:bot_guilds` TTL 5min)
6. Ne garde que les guilds ou l'utilisateur est admin ET le bot est present
7. Verifie le statut staff dans `staff_permissions`
8. Cree la session Redis (`session:{token}` → JSON, TTL 30j)
9. Set le cookie `session_token` (HttpOnly, Secure, SameSite=Lax, Domain=.moddy.app)

**Si `guild_id` est present** (installation) :

- verifie que ce serveur figure dans la liste Discord de l'appelant AVEC le
  droit d'y ajouter un bot (`MANAGE_GUILD`, admin ou proprietaire). Le
  `guild_id` vient du navigateur : sans ce controle, n'importe qui pourrait
  reecrire la source d'acquisition d'un serveur qui n'est pas le sien ;
- ecrit `guild_installs` (source + UTM figes dans le `state`) ;
- invalide le cache `moddy:bot_guilds` et ajoute le serveur a la session, sinon
  le bouton « configurer » de l'ecran de remerciement tombe sur un 403 ;
- redirige avec `?installed=<guild_id>`.

**Reponse :** Redirect 302 vers `https://dashboard.moddy.app`
(`?installed=<guild_id>` apres une installation, `?auth_error=access_denied` si
l'utilisateur a refuse sur l'ecran Discord)

---

### `POST /auth/logout`

Invalide la session et supprime le cookie.

**Auth :** session cookie
**Reponse :**

```json
// Status 200 (body vide, le cookie est supprime via Set-Cookie)
```

---

### `POST /auth/refresh`

Remet le TTL de la session a sa valeur initiale (30 jours).

**Auth :** session cookie
**Reponse :**

```json
{"status": "refreshed"}
```

**Erreur :** `401 {"error": "Session invalide"}`

---

### `POST /auth/refresh-guilds`

Rafraichit la liste des serveurs de l'utilisateur depuis l'API Discord. Utilise le `access_token` stocke en session, ou le `refresh_token` si le token est expire. Filtre par permission MANAGE_GUILD (ou ADMINISTRATOR/owner) + presence du bot.

**Auth :** session cookie
**Reponse :**

```json
{
  "guilds": [
    {"id": 111222333444, "name": "Mon Serveur", "icon": "abc123"},
    {"id": 555666777888, "name": "Autre Serveur", "icon": null}
  ],
  "stale": false
}
```

`stale: true` veut dire que **Discord n'a pas pu etre interroge** (limite de debit,
panne) et que `guilds` est la liste precedente de la session, inchangee. Ce n'est
pas une erreur : le dashboard doit l'afficher normalement, eventuellement avec un
discret « donnees non rafraichies », et surtout **ne pas reessayer en boucle** —
c'est ce martelement qui entretient la limite. Une liste vide avec
`stale: false` est, elle, une vraie reponse : ce compte n'administre aucun serveur
ou Moddy n'y est pas.

Le `refresh_token` n'est utilise que si Discord repond **401**. Un 429 ne
declenche jamais d'echange de jeton : le quota `/oauth2/token` est celui de
l'application entiere, donc le consommer ici empecherait tout le monde de se
connecter.

**Erreur :** `401 {"error": "Non authentifie"}` ou `401 {"error": "Session expiree"}`

---

### `GET /auth/me`

Retourne le profil complet de l'utilisateur connecte (donnees issues de la session Redis, capturees au moment du login Discord).

**Auth :** session cookie
**Reponse :**

```json
{
  "user_id": "123456789012345678",
  "username": "johndoe",
  "global_name": "John Doe",
  "discriminator": "0",
  "avatar": "a_d5efa99b3eeaa7dd43acca82f5692432",
  "avatar_url": "https://cdn.discordapp.com/avatars/123456789012345678/a_d5efa99b3eeaa7dd43acca82f5692432.gif",
  "banner": null,
  "banner_url": null,
  "accent_color": 5793266,
  "avatar_decoration_data": null,
  "email": "john@example.com",
  "verified": true,
  "locale": "fr",
  "mfa_enabled": true,
  "premium_type": 2,
  "public_flags": 4194304,
  "flags": 4194308,
  "discord_badges": ["BUG_HUNTER_LEVEL_1", "ACTIVE_DEVELOPER"],
  "guilds": [
    {"id": 111222333444, "name": "Mon Serveur", "icon": "abc123"},
    {"id": 555666777888, "name": "Autre Serveur", "icon": null}
  ],
  "is_staff": true,
  "staff_roles": ["Manager", "Dev"],
  "verification": "VERIFIED",
  "sanction": {
    "subject_type": "discord_user",
    "subject_id": "123456789012345678",
    "level": "none",
    "action": null,
    "suspended": false,
    "restricted": false,
    "sanctions": []
  }
}
```

**Champs :**

| Champ | Type | Description |
|---|---|---|
| `user_id` | string | Discord ID (Snowflake) |
| `username` | string | Nom d'utilisateur Discord (unique) |
| `global_name` | string\|null | Nom d'affichage (peut differer du username) |
| `discriminator` | string | Discriminateur (`"0"` sur les nouveaux comptes) |
| `avatar` | string\|null | Hash de l'avatar |
| `avatar_url` | string\|null | URL CDN complete (`.png` ou `.gif` si hash commence par `a_`) |
| `banner` | string\|null | Hash de la banniere de profil |
| `banner_url` | string\|null | URL CDN complete de la banniere |
| `accent_color` | int\|null | Couleur d'accent du profil (valeur RGB entiere) |
| `avatar_decoration_data` | object\|null | Decoration d'avatar (`asset`, `sku_id`) |
| `email` | string\|null | Email Discord (scope `email`) |
| `verified` | bool\|null | Email Discord verifie |
| `locale` | string\|null | Langue de l'interface (ex: `"fr"`, `"en-US"`) |
| `mfa_enabled` | bool\|null | 2FA activee sur le compte |
| `premium_type` | int\|null | Nitro : `0`=Aucun, `1`=Classic, `2`=Nitro, `3`=Basic |
| `public_flags` | int\|null | Bitmask flags publics |
| `flags` | int\|null | Bitmask tous les flags (publics + prives) |
| `discord_badges` | string[] | Noms lisibles des flags actifs (voir ci-dessous) |
| `guilds` | array | Serveurs ou l'utilisateur est admin ET le bot est present |
| `is_staff` | bool | Statut staff Moddy |
| `staff_roles` | string[] | Roles staff Moddy (vide si non-staff) |
| `verification` | string\|null | Badge verifie Moddy, lu dans `users.attributes` : `VERIFIED_ORG` (organisation verifiee), `VERIFIED_ORG_MEMBER` (membre d'une organisation verifiee), `VERIFIED` (compte verifie), ou `null`. Un seul, le plus fort dans cet ordre (meme priorite que le bot). L'equipe Moddy se lit dans `is_staff` |
| `sanction` | object | Sanction globale du compte (`level` = `none`/`warn`/`limited`/`suspended`) — voir §Violations |

**Note :** `GET /auth/me` reste accessible a un compte suspendu, justement pour que
le dashboard puisse afficher l'ecran de suspension plutot qu'une erreur. Idem pour
`POST /auth/refresh` (garder la session vivante) et `POST /auth/logout`.

**Valeurs possibles de `discord_badges` :**

| Valeur | Description |
|---|---|
| `DISCORD_STAFF` | Employe Discord |
| `PARTNERED_SERVER_OWNER` | Proprietaire de serveur partenaire |
| `HYPESQUAD_EVENTS` | Membre HypeSquad Events |
| `BUG_HUNTER_LEVEL_1` | Bug Hunter niveau 1 |
| `HYPESQUAD_HOUSE_BRAVERY` | Maison HypeSquad Bravery |
| `HYPESQUAD_HOUSE_BRILLIANCE` | Maison HypeSquad Brilliance |
| `HYPESQUAD_HOUSE_BALANCE` | Maison HypeSquad Balance |
| `EARLY_SUPPORTER` | Supporter precoce Nitro |
| `TEAM_PSEUDO_USER` | Compte equipe Discord |
| `BUG_HUNTER_LEVEL_2` | Bug Hunter niveau 2 (or) |
| `VERIFIED_BOT` | Bot verifie |
| `EARLY_VERIFIED_BOT_DEVELOPER` | Developpeur de bot verifie (early) |
| `DISCORD_CERTIFIED_MODERATOR` | Moderateur certifie Discord |
| `BOT_HTTP_INTERACTIONS` | Bot interactions HTTP uniquement |
| `ACTIVE_DEVELOPER` | Developpeur actif |

**Note :** Les donnees sont issues de la session Redis capturee au login. Pour rafraichir les guilds, utiliser `POST /auth/refresh-guilds`. Les donnees de profil (badges, email, etc.) sont mises a jour a la prochaine connexion.

---

## Installation

Voir `docs/STATS.md` §4 pour le contrat complet (partage backend / bot).

### `GET /install`

**LE** lien a partager partout (top.gg, profil du bot, site, publicites, bouton
d'une commande). Une seule autorisation Discord ajoute le bot, connecte la
personne au dashboard et rattache l'installation a sa source.

**Auth :** aucune — c'est souvent le tout premier contact avec Moddy
**Query params :**

| Param | Type | Description |
|---|---|---|
| `source` | string | Vocabulaire **ferme** : `topgg`, `discord`, `ads`, `command`, `direct`, `outreach`. Hors vocabulaire -> `other` (brut conserve dans `utm.source_raw`). Absent -> `direct` |
| `utm_medium` / `utm_campaign` / `utm_content` / `utm_term` | string | Libres, tronques a 200 caracteres. **Jamais** une dimension |
| `guild_id` | int | Preselectionne un serveur sur l'ecran Discord |
| `redirect` | string | Destination finale (allowlist `*.moddy.app`) |

**Reponse :** Redirect 302 vers l'ecran d'autorisation Discord
(`scope=bot applications.commands identify email guilds`,
`permissions=DISCORD_BOT_PERMISSIONS`)

La source voyage dans le `state` (Redis, TTL 5 min), **jamais** dans l'URL de
retour : une source reecrite par le navigateur entre l'aller et le retour n'est
pas une mesure.

---

### `GET /install/latest`

Derniere installation lancee par l'appelant (30 min max), ou `null`. Sert
l'ecran « merci d'avoir ajoute Moddy » quand le `?installed=` de l'URL de retour
a ete perdu (rafraichissement, redirection intermediaire).

**Auth :** session

```json
{
  "install": {
    "guild_id": "123456789",
    "source": "topgg",
    "utm": {"campaign": "hiver"},
    "first_seen_at": "2026-09-07T17:00:00+00:00",
    "confirmed_at": null,
    "confirmed": false,
    "manageable": true
  }
}
```

`confirmed: false` juste apres le retour est **normal** : c'est le bot qui pose
`confirmed_at` a `on_guild_join`. `manageable` dit si le serveur est deja dans
la liste de la session, donc si le bouton « configurer » peut etre actif. Le nom
et l'icone ne sont pas renvoyes (la base ne stocke que des ids) : le dashboard
les a dans `/auth/me`.

---

### `GET /install/sources`

Vocabulaire des sources et parametres UTM reconnus, pour construire les liens.

**Auth :** aucune
**Reponse :** `{"sources": [...], "default": "direct", "utm_params": ["utm_medium", ...]}`

---

## Guilds

### `GET /guilds`

Liste les serveurs accessibles par l'utilisateur connecte (ceux ou il a MANAGE_GUILD (ou ADMINISTRATOR/owner) et ou le bot est present).

**Auth :** session cookie
**Reponse :** Combine les metadonnees Discord (nom, icone) avec la config DB (attributes, data).

```json
[
  {
    "guild_id": 123456789,
    "name": "Mon Serveur",
    "icon": "abc123def456",
    "attributes": {"PREMIUM": true},
    "data": {
      "modules": {
        "starboard": {"channel_id": 999, "reaction_count": 5, "emoji": "⭐"}
      }
    },
    "in_database": true
  }
]
```

---

### `GET /guilds/{guild_id}`

Detail d'un serveur. Combine les infos Discord (via bot token) avec la config DB.

**Auth :** guild_access (MANAGE_GUILD ou ADMINISTRATOR ou owner ou staff)
**Path params :**

| Param | Type | Description |
|---|---|---|
| `guild_id` | int | ID Discord du serveur |

**Cache :** Redis `discord:guild:{guild_id}:info` (TTL 5min)
**Reponse :**

```json
{
  "guild_id": 123456789,
  "name": "Mon Serveur",
  "icon": "abc123def456",
  "banner": "def456abc789",
  "splash": null,
  "description": "Un serveur communautaire",
  "owner_id": "987654321012345678",
  "premium_tier": 2,
  "premium_subscription_count": 14,
  "preferred_locale": "fr",
  "verification_level": 2,
  "vanity_url_code": "monserveur",
  "features": ["COMMUNITY", "INVITE_SPLASH", "VANITY_URL"],
  "member_count": 1500,
  "presence_count": 342,
  "system_channel_id": "111222333444555666",
  "attributes": {"PREMIUM": true, "BETA": true},
  "data": {
    "modules": {
      "starboard": {"channel_id": 999, "reaction_count": 5, "emoji": "⭐"},
      "welcome_channel": {
        "version": 2,
        "messages": [
          {"id": "wm_3f9a1c72", "channel_id": "888", "message": "Bienvenue {user} !", "accent_color": null, "enabled": true, "created_by": null, "created_at": null}
        ]
      }
    }
  },
  "in_database": true
}
```

**Erreurs :** `403` si pas acces, `404` si serveur introuvable dans Discord

---

### `GET /guilds/{guild_id}/channels`

Liste tous les salons d'un serveur depuis l'API Discord via le bot token.

**Auth :** guild_access
**Cache :** Redis `discord:guild:{guild_id}:channels` (TTL 2min)
**Reponse :** Array d'objets channel Discord (id, name, type, position, parent_id, permission_overwrites, etc.)

```json
[
  {"id": "999888777", "name": "general", "type": 0, "position": 0, "parent_id": "111222333"},
  {"id": "999888778", "name": "announcements", "type": 5, "position": 1, "parent_id": "111222333"}
]
```

---

### `GET /guilds/{guild_id}/roles`

Liste tous les roles d'un serveur depuis l'API Discord via le bot token.

**Auth :** guild_access
**Cache :** Redis `discord:guild:{guild_id}:roles` (TTL 2min)
**Reponse :** Array d'objets role Discord (id, name, color, position, permissions, mentionable, etc.)

```json
[
  {"id": "111222333", "name": "@everyone", "color": 0, "position": 0, "permissions": "104324673"},
  {"id": "444555666", "name": "Moderateur", "color": 3447003, "position": 5, "permissions": "1099511627775"}
]
```

---

### `GET /guilds/{guild_id}/emojis`

Liste tous les emojis personnalises d'un serveur.

**Auth :** guild_access
**Cache :** Redis `discord:guild:{guild_id}:emojis` (TTL 5min)
**Reponse :** Array d'objets emoji Discord

---

### Membres d'un serveur (sélecteurs du dashboard)

Quatre lectures pour construire un sélecteur de membre : recherche à la frappe,
affichage des membres déjà choisis dans une config (qui ne garde que leurs ids),
parcours page par page, et un membre précis. Tout passe par le jeton du bot,
rien n'est écrit. Routeur `app/routers/guild_members.py`.

**Auth :** guild_access (`guild_user`, comme `/channels` et `/roles`)

Chaque membre a toujours la même forme :

```json
{
  "id": "222222222222222222",
  "username": "alice",
  "global_name": "Alice",
  "nick": "Ali",
  "display_name": "Ali",
  "avatar": "f00ba4",
  "guild_avatar": null,
  "avatar_url": "https://cdn.discordapp.com/avatars/222222222222222222/f00ba4.png",
  "bot": false,
  "role_ids": ["333333333333333333"],
  "joined_at": "2026-01-01T00:00:00+00:00",
  "premium_since": null,
  "pending": false,
  "communication_disabled_until": null
}
```

- Tous les ids sont des **chaînes** (un snowflake dépasse `Number`).
- `display_name` = ce que Discord affiche sur ce serveur : `nick`, sinon
  `global_name`, sinon `username`.
- `avatar_url` est déjà résolue : avatar de serveur > avatar du compte > avatar
  par défaut. `.gif` si animé ; ajouter `?size=64` côté front au besoin.
- `pending` : membre qui n'a pas encore passé le filtrage d'adhésion.
- `communication_disabled_until` : fin d'exclusion temporaire (timeout), sinon `null`.

**Erreurs communes :** `403` sans accès au serveur, `503` + `Retry-After` quand
Discord limite nos appels (patienter, ne pas réessayer en boucle), `502` si
Discord refuse ou répond mal.

#### `GET /guilds/{guild_id}/members/search?q={texte}&limit={n}`

Membres dont le **pseudo ou le surnom commence par** `q` (seule recherche que
Discord propose : pas de « contient »). Un identifiant ou une mention collés
(`222…`, `<@222…>`, `<@!222…>`) visent directement le membre.

| Param | Type | Défaut | Description |
|---|---|---|---|
| `q` | string (1..100) | requis | Début du pseudo / surnom, ou id / mention |
| `limit` | int (1..100) | `25` | Nombre maximum de résultats |

```json
{"query": "ali", "match": "name", "members": [{"id": "222222222222222222", "display_name": "Ali", "...": "..."}]}
```

`match` vaut `name` (recherche par nom) ou `id` (id / mention ; `members` vide
si la personne n'est pas sur le serveur).

**Cache :** 30 s par requête exacte, sans copie de secours. Le front doit quand
même **temporiser la frappe** (≈ 300 ms) : chaque requête différente est un
appel Discord.

#### `GET /guilds/{guild_id}/members/resolve?ids={id1},{id2},...`

Résout jusqu'à **25** ids (doublons ignorés) — typiquement les membres déjà
sélectionnés dans une config, pour afficher leur nom et leur avatar.

```json
{
  "members": [{"id": "222222222222222222", "...": "..."}],
  "not_found": ["444444444444444444"],
  "unavailable": [],
  "partial": false
}
```

- `not_found` : pas (ou plus) membre du serveur — à signaler, la config vise un absent.
- `unavailable` : Discord n'a pas pu répondre pour ces ids ; **ne pas** les
  traiter comme absents (`partial: true`). Afficher l'id brut et relire plus tard.

**Cache :** 60 s par membre (clé `discord:guild:{guild_id}:member:{user_id}`,
partagée avec le reste du backend, copie de secours comprise).
**Erreurs :** `422` si un id n'est pas un snowflake, ou plus de 25 ids.

#### `GET /guilds/{guild_id}/members?limit={n}&after={user_id}`

Parcours page par page, **dans l'ordre des ids** (ordre de Discord, pas
alphabétique — pour trouver quelqu'un, utiliser `/members/search`).

| Param | Type | Défaut | Description |
|---|---|---|---|
| `limit` | int (1..100) | `50` | Taille de page |
| `after` | snowflake | — | `next_after` de la page précédente |

```json
{"members": [{"id": "...", "...": "..."}], "next_after": "666666666666666666"}
```

`next_after: null` = dernière page. Demande l'intent privilégié
`GUILD_MEMBERS` côté application (sinon `502`). **Cache :** 60 s par page.

#### `GET /guilds/{guild_id}/members/{user_id}`

Un membre précis, même forme que ci-dessus. **Erreur :** `404` s'il n'est pas
(ou plus) sur le serveur. **Cache :** 60 s (même clé que `/resolve`).

---

### `GET /guilds/{guild_id}/discord`

Recupere toutes les infos Discord d'un serveur en un seul appel (guild info, channels, roles).

**Auth :** guild_access
**Reponse :**

```json
{
  "guild": {"id": "123456789", "name": "Mon Serveur", "icon": "abc123", "member_count": 1500, "...": "..."},
  "channels": [{"id": "999888777", "name": "general", "type": 0, "...": "..."}],
  "roles": [{"id": "444555666", "name": "Moderateur", "color": 3447003, "...": "..."}],
  "partial": false
}
```

`partial: true` veut dire qu'au moins un bloc Discord n'a pas pu etre lu. Une
liste vide signifie alors **inconnu**, pas « aucun » : ne pas vider un menu
deroulant ni conclure a une mauvaise configuration. L'endpoint prefere repondre
partiellement plutot que d'echouer — une page en erreur relance ses appels, donc
entretient la limite de debit qui l'a mise en erreur.

**Erreur :** `503 {"error": "Discord limite temporairement nos appels..."}` avec
`Retry-After` quand aucune donnee, meme ancienne, n'est disponible.

---

### `GET /guilds/{guild_id}/premium`

Verifie si un serveur a un abonnement premium actif et quel utilisateur l'a lie.

**Auth :** guild_access

**Reponse (premium actif) :**
```json
{
  "guild_id": "123456789",
  "is_premium": true,
  "subscriber_id": "987654321098765432",
  "tier": "monthly",
  "expires_at": "2026-07-01T00:00:00+00:00",
  "linked_at": "2026-06-01T12:34:56+00:00"
}
```

**Reponse (pas de premium) :**
```json
{
  "guild_id": "123456789",
  "is_premium": false,
  "subscriber_id": null,
  "tier": null,
  "expires_at": null,
  "linked_at": null
}
```

**Logique :**
1. Lit `guilds.attributes` pour `PREMIUM`
2. Joint `subscription_servers` + `users` sur `server_id` pour trouver l'abonne dont l'abonnement est encore actif (`subscription_tier IS NOT NULL AND subscription_expires_at > NOW()`)
3. Si un subscriber actif est trouve, `is_premium = true` meme si l'attribut `PREMIUM` n'est pas encore positionne
4. **Sanctions globales** : `is_premium` retombe a `false` si le serveur est limite/suspendu OU si l'abonne qui l'a lie l'est — « aucun abonnement actif, meme paye ». Les champs `subscriber_id`/`tier`/`expires_at` restent affiches : l'abonnement n'est pas encore resilie, seulement inoperant (`docs/GLOBAL_SANCTIONS.md`)

---

### `PATCH /guilds/{guild_id}/settings`

Modifie la config du serveur (merge dans le champ JSONB `data`).

**Auth :** guild_access
**Body (JSON) :** objet a merger dans `guilds.data`

```json
{
  "some_setting": "value",
  "nested": {"key": true}
}
```

**Actions declenchees :**
1. `UPDATE guilds SET data = data || $2::jsonb WHERE guild_id = $1`
2. Invalide le cache : `DEL guild:{id}:config`
3. Notifie le bot : `PUBLISH moddy:bot {"type": "config_updated", "guild_id": 123}`

**Reponse :**

```json
{"guild_id": 123456789, "status": "updated"}
```

> Si le body contient une cle `settings`, un `settings_updated` est publie **en
> plus** de `config_updated` : le cache de langue du bot n'expire pas et
> `config_updated` ne vide que le cache des modules. Ecrire la langue par ici
> reste deconseille — utiliser `PUT /guilds/{id}/settings/language`.

---

### `GET /guilds/{guild_id}/settings/language`

Langue que Moddy parle **collectivement** sur le serveur (`guilds.data.settings.language`).

**Auth :** guild_read (lecture seule : un utilisateur suspendu voit encore ses serveurs)

```json
{
  "guild_id": "123456789012345678",
  "language": "auto",
  "effective_language": "en-US",
  "preferred_locale": "fr",
  "is_community": false,
  "choices": ["auto", "en-US", "fr", "es-ES", "pt-BR", "de"]
}
```

| Champ | Type | Description |
|---|---|---|
| `language` | str | Valeur **stockee**, normalisee comme le bot la lira (`en-GB` -> `en-US`, `es-419` -> `es-ES`, `pt-PT` -> `pt-BR`, tout le reste -> `auto`) |
| `effective_language` | str\|null | Langue reellement parlee. `null` si Discord est injoignable — on ne devine pas |
| `preferred_locale` | str\|null | `guild.preferred_locale` cote Discord, pour l'affichage |
| `is_community` | bool\|null | Feature `COMMUNITY` : sans elle, `auto` ne suit **pas** `preferred_locale` |
| `choices` | str[] | Les 6 valeurs canoniques a proposer dans le formulaire |

> Le bot ne publie **rien** quand un admin change la langue depuis `/config` :
> si le dashboard cache la valeur, il doit relire cet endpoint.

---

### `PUT /guilds/{guild_id}/settings/language`

**Auth :** guild_access
**Body :** `{"language": "fr"}` — une des 6 valeurs canoniques (`auto` + les 5 locales livrees)

**Actions declenchees :**
1. `jsonb_set(data, '{settings,language}', ...)` (upsert de la ligne guilde ; les autres cles de `settings` sont preservees)
2. Invalide le cache : `DEL guild:{id}:config`
3. Notifie le bot : `PUBLISH moddy:bot {"type": "settings_updated", "guild_id": "123456789012345678"}`

**Reponse :** identique a `GET`.

**Erreurs :** `422` valeur hors des 6 canoniques (le bot lirait `it` comme `auto`
sans rien dire — mieux vaut le refuser ici).

> `settings_updated` est **obligatoire** : le bot cache le reglage en memoire,
> une lecture par guilde, **sans expiration**. En le recevant il invalide ce
> cache puis re-poste les messages deja ecrits dans l'ancienne langue (panneau
> de verification AltGuard, panneaux de tickets). `config_updated` ne suffit
> pas — il ne touche ni le cache de langue ni les panneaux.

**Ce qui suit la langue du serveur :** bienvenue (salon et DM), panneau AltGuard
et ses cartes, panneaux et salons de tickets, logs serveur, DM et cartes de
sanction automod, notifications sociales, cartes de transcription vocale,
starboard, DM d'expiration de sanction, suggestions de raison IA.

**Ce qui ne suit pas :** tout ce qui s'adresse a une personne en prive (reponses
ephemeres, ecrans `/config`, erreurs) reste dans la langue Discord de cette
personne.

---

## Modules

### `GET /guilds/{guild_id}/modules`

Retourne toutes les configs modules du serveur.

**Auth :** guild_access
**Reponse :** objet avec chaque module_id comme cle

```json
{
  "starboard": {"channel_id": 999, "reaction_count": 5, "emoji": "⭐"},
  "welcome_channel": {"version": 2, "messages": [{"id": "wm_3f9a1c72", "channel_id": "888", "message": "Bienvenue {user} !", "accent_color": null, "enabled": true, "created_by": null, "created_at": null}]},
  "auto_role": {"member_roles": ["111"], "bot_roles": ["222"]}
}
```

Retourne `{}` si aucun module configure.

---

### `GET /guilds/{guild_id}/modules/{module_id}`

> **Modules retirés :** un module supprimé du backend (aujourd'hui `logging`,
> remplacé par `logs`) renvoie `404 {"error": "Module 'logging' supprimé — utiliser 'logs'"}`
> sur **toutes** les routes de modules, et n'apparaît plus dans
> `GET /guilds/{id}/modules` même si des données subsistent en base.


Config d'un module specifique.

**Auth :** guild_access
**Path params :**

| Param | Type | Description |
|---|---|---|
| `module_id` | string | ID du module (`starboard`, `welcome_channel`, etc.) |

**Reponse :**

```json
{"channel_id": 999, "reaction_count": 5, "emoji": "⭐"}
```

**Erreur :** `404 {"error": "Module introuvable"}`

---

### `PUT` / `PATCH /guilds/{guild_id}/modules/{module_id}`

Modifier la config d'un module. Remplace entierement la config du module. `PUT`
et `PATCH` sont equivalents ici.

**Auth :** guild_access
**Body (JSON) :** nouvelle config complete du module

```json
{
  "channel_id": 999,
  "reaction_count": 3,
  "emoji": "🌟",
  "update_panel": true
}
```

**Validation par schema (Module Registry) :** si le module a un `ModuleSpec`
enregistre (`app/modules/specs/<module_id>.py`), le body est valide contre son
schema Pydantic avant ecriture — un body invalide renvoie **422**. Les modules
sans spec sont stockes tels quels (passthrough legacy, aucune validation).

**Actions declenchees :**
1. Validation du body contre le schema du module (si enregistre)
2. `UPDATE guilds SET data = jsonb_set(data, '{modules,starboard}', $3::jsonb) WHERE guild_id = $1`
3. Invalide le cache : `DEL guild:{id}:config`
4. Notifie le bot (Pub/Sub) : `PUBLISH moddy:bot {"type": "module_updated", "guild_id": 123, "module_id": "starboard"}`
5. Execute le hook `on_save` du module (si defini) — ex: appliquer un slowmode Discord
6. Si `update_panel: true` dans le body → ajoute une tache critique (Redis Stream) : `XADD moddy:tasks * type update_panel guild_id 123 payload {...}`

**Reponse :** config mise a jour

```json
{"channel_id": 999, "reaction_count": 3, "emoji": "🌟"}
```

**Livraison garantie (`notify`) :** un module dont la config a un pendant *dans
Discord* (panneau poste, permissions de salons) ne peut pas se contenter du
Pub/Sub de l'etape 4 — un message publie pendant un redemarrage du bot est perdu
silencieusement. Ces modules declarent un hook `notify` qui **remplace** la
publication Pub/Sub par une tache sur le stream `moddy:tasks` (rejouee au
redemarrage) et attend l'accuse du bot sur `moddy:dashboard`. L'accuse est alors
renvoye dans la reponse sous la cle **`_apply`** :

```json
{
  "channel_id": "999",
  "_apply": {"type": "module_config_applied", "ok": true, "enabled": true,
             "panel": "posted", "panel_message_id": "1416…",
             "permissions": {"updated": 12, "failed": 0, "skipped": 30}}
}
```

`_apply` n'est jamais stocke en base et n'apparait que pour les modules
concernes (aujourd'hui **`altguard`**, voir plus bas). Le renvoyer tel quel dans
un `PUT` suivant est sans effet : les cles inconnues sont ignorees.

**Erreurs (sanctions globales) :**

| Code | Cas |
|---|---|
| `403 new_module_blocked` | le module n'existe pas encore ET l'utilisateur agissant ou le serveur est **limite**. Un module deja configure reste pleinement modifiable. |
| `403 automod_ai_blocked` | `module_id = automod_ai` et le **serveur** est limite (une sanction d'utilisateur ne coupe pas l'automod) |

`DELETE` n'est jamais bloque : desactiver un module reste possible sous sanction.

---

### État d'un module : `state` (actif / en pause / simulation)

Clé **générique** de la config de **tout** module : `guilds.data.modules.<module_id>.state`.
Elle fait partie de la config (se lit et s'écrit par les routes ci-dessus) mais n'est
dans le schéma d'**aucun** module : le registre la valide à part
(`app/modules/registry.py`), puis la remet dans la config écrite.

| Valeur | Effet |
|---|---|
| `"active"` ou clé absente | Le module tourne (comportement d'avant) |
| `"paused"` | La config est conservée, le module est arrêté et ses commandes sont masquées sur le serveur |
| `"simulation"` | Le module tourne sans rien appliquer. **Seul l'Automod** (`automod_ai`) la gère ; pour les autres modules la valeur est acceptée mais compte comme `active` |

- **Lecture** : une valeur inconnue compte comme `active` (une faute de frappe n'éteint jamais une modération). La clé n'est pas ajoutée quand elle est absente : « clé absente » = actif.
- **Écriture** : une valeur autre que `active` / `paused` / `simulation` est refusée —
  `422 {"error": "État de module invalide (active, paused ou simulation)", "code": "module_state_invalid", "field": "state", "value": "…", "allowed": ["active", "paused", "simulation"]}`.
- **Une écriture qui ne porte pas `state` CONSERVE l'état déjà enregistré** (même règle que le bot) : sauvegarder des réglages ne relance donc jamais un module en pause, et l'état n'apparaît pas comme « supprimé » dans le diff d'une validation à blanc. **Pour changer l'état, écrire `state` explicitement.** Un `PUT` qui renvoie la config lue contient déjà la clé, donc un écran de config qui reste ouvert pendant qu'un modérateur met le module en pause depuis Discord peut le relancer : renvoyer `state` seulement quand l'utilisateur le change.
- La notification Redis habituelle (`module_updated`) suffit : le bot recharge le module, applique l'état et resynchronise les commandes du serveur (`/ticket`, `/altguard`, `/clear-saved-roles`, `/view-saved-roles`, commandes inter-serveur ; le menu « Transcrire » reste global).
- **Désactiver** (`DELETE`) retire la config : pour arrêter un module en gardant ses réglages, écrire `state: "paused"`.
- Le schéma JSON de chaque module (`/schema`, `/schemas`) expose la propriété `state` (`enum`, `default`, et `x-supports-simulation`).
- **`voice_transcription`** (sans `ModuleSpec`) : l'ancienne clé `enabled` n'existe plus. `enabled: false` se lit `state: "paused"` et la clé disparaît à la prochaine écriture.
- **`social_notifications`** : le bot écrit lui-même la config minimale `{"configured": true, "state": …}` dès qu'un serveur ajoute un abonnement ou ouvre son panneau (pour qu'un module sans autre réglage puisse être mis en pause). Le backend reconduit `configured` à chaque sauvegarde et refuse `configured: false`. En pause, le bot n'envoie pas les publications reçues, et elles ne sont **pas** rejouées à la reprise ; les abonnements (table `social_subscriptions`) ne changent pas.

Guide d'intégration front : `docs/MODULE_STATE.md`.

### `PUT /guilds/{guild_id}/modules/{module_id}/state`

Change **uniquement** l'état. Corps `{"state": "active" | "paused" | "simulation"}`. La config stockée est reprise telle quelle (ni validation de schéma, ni `pre_save`/`on_save`) : une pause marche même si la config est devenue invalide.

**Réponse 200 :** la config **complète** (forme du `GET`, avec `state`) ; `altguard` et `tickets` ajoutent `_apply`.

| Erreur | Cas |
|---|---|
| `404 Module introuvable` | jamais configuré, ou config vide (`logs` désactivé écrit `{}`) ; module retiré |
| `422 module_state_invalid` (+ `allowed`) | valeur inconnue |
| `422 module_state_unsupported` (+ `allowed`) | `simulation` hors `automod_ai` ; `bot_customization` quel que soit l'état (pas de pause depuis le dashboard) |
| `403` | utilisateur suspendu, ou `automod_ai` sur un serveur limité |

Ne jamais envoyer `{"state": …}` seul au `PUT`/`PATCH` générique : il **remplace** toute la config.

## Module — Auto Role

`auto_role` a un `ModuleSpec` : `{"member_roles": ["…"], "bot_roles": ["…"]}` — rôles donnés aux humains / aux bots qui rejoignent. Ids en chaînes en lecture (entiers ou chaînes acceptés en écriture), ≤ 20 par liste, pas de doublon dans une liste, au moins une liste non vide (sinon `422`). Pas de clé `enabled` : actif dès qu'un rôle est configuré ; pause par la route d'état, suppression par `DELETE`. L'ancien `{"role_ids": […]}` est lu comme `member_roles` et disparaît à la prochaine écriture.

Erreurs `422` de vérification Discord (sautées si Discord est injoignable), corps `{"error", "code", "role_ids": [rôles fautifs]}` : `auto_role_role_not_found`, `auto_role_everyone`, `auto_role_managed`, `auto_role_too_high` (au-dessus ou au niveau du rôle du bot). Bot sans « Gérer les rôles » : `422` **sans** `code`, lire `error`. Ids invalides, doublon, > 20 ou aucune liste : erreurs Pydantic.

---

### `GET /guilds/{guild_id}/modules/schemas`

Schemas JSON de **tous** les modules pilotes par schema (registry complet). Le
dashboard s'en sert pour generer ses formulaires automatiquement.

**Auth :** guild_access
**Reponse :** `{ "<module_id>": <json_schema>, ... }`

---

### `GET /guilds/{guild_id}/modules/{module_id}/schema`

Schema JSON d'un seul module pilote par schema (genere via Pydantic
`model_json_schema()`). **404** si le module n'a pas de `ModuleSpec` enregistre.

**Auth :** guild_access

---

### `DELETE /guilds/{guild_id}/modules/{module_id}`

Desactive un module (supprime sa config).

**Auth :** guild_access
**Actions declenchees :**
1. `UPDATE guilds SET data = data #- '{modules,starboard}' WHERE guild_id = $1`
2. Invalide le cache
3. Notifie le bot : `PUBLISH moddy:bot {"type": "module_disabled", ...}` — ou,
   pour un module a hook `notify`, une tache `update_panel` avec
   `action: "deleted"` sur `moddy:tasks`, dont l'accuse est renvoye sous `_apply`

**Reponse :**

```json
{"guild_id": 123456789, "module_id": "starboard", "status": "disabled"}
```

---

## Module — Starboard

Le module `starboard` épingle un message dans un salon dédié quand il reçoit
assez de réactions. Depuis 2026-08 il est piloté par un `ModuleSpec`
(`app/modules/specs/starboard.py`) : validation + effet de bord passent par le
endpoint **générique** `GET/PUT/PATCH/DELETE /guilds/{id}/modules/starboard` —
pas de routeur dédié.

**Structure stockée en DB** (`guilds.data.modules.starboard`) :

```json
{
  "channel_id": 123456789012345678,
  "reaction_count": 5,
  "emoji": "⭐"
}
```

| Champ | Type | Défaut | Contrainte |
|---|---|---|---|
| `channel_id` | snowflake (int64) \| `null` | `null` | Obligatoire pour activer le module. Vérifié en `pre_save` : doit résoudre à un salon texte/annonces existant de la guilde (`fetch_guild_channels`) — sinon **422**. Si Discord est injoignable, la vérification est ignorée (n'échoue pas la sauvegarde). |
| `reaction_count` | int | `5` | Doit être dans `[1, 100]`. |
| `emoji` | string | `"⭐"` | Doit être un emoji Unicode standard. Rejeté (**422**) si custom/de serveur (motif `<:name:id>` / `<a:name:id>`) ou s'il contient un caractère ASCII alphanumérique — mirror best-effort côté backend du check bot-side (`is_standard_discord_emoji`), pas identique bit à bit ; le bot reste juge final. |

> **IDs Discord : chaînes en JSON, entiers en base.** Comme les autres modules,
> `channel_id` est renvoyé en **chaîne** par l'API (snowflake > `Number.MAX_SAFE_INTEGER`)
> et accepté en écriture aussi bien en chaîne qu'en nombre ; le stockage JSONB
> reste en entier.

> **Non couvert côté backend :** la permission `send_messages` du bot dans le
> salon choisi n'est pas vérifiée ici (nécessiterait de calculer les
> permission overwrites Discord) — seul le bot la contrôle à l'exécution.

---

### `GET /guilds/{guild_id}/modules/starboard`

Config du module. Endpoint générique (voir `GET /guilds/{guild_id}/modules/{module_id}`).

**Auth :** guild_access
**Reponse :**

```json
{"channel_id": "123456789012345678", "reaction_count": 5, "emoji": "⭐"}
```

---

### `PUT` / `PATCH /guilds/{guild_id}/modules/starboard`

Sauvegarde complète de la config. Endpoint générique : validation contre le
schéma `ModuleSpec`, puis `pre_save` (vérifie `channel_id`).

**Auth :** guild_access
**Body :**

```json
{"channel_id": 123456789012345678, "reaction_count": 3, "emoji": "🌟"}
```

**Actions déclenchées :**
1. Validation Pydantic (`reaction_count` ∈ [1,100], `emoji` standard) — **422** si invalide
2. `pre_save` : `channel_id` doit être un salon texte/annonces de la guilde — **422** sinon
3. `UPDATE guilds SET data = jsonb_set(data, '{modules,starboard}', $2::jsonb) WHERE guild_id = $1`
4. Invalide le cache : `DEL guild:{id}:config`
5. Notifie le bot (Pub/Sub) : `PUBLISH moddy:bot {"type": "module_updated", "guild_id": 123, "module_id": "starboard"}`

**Reponse :** config mise à jour (channel_id en chaîne)

```json
{"channel_id": "123456789012345678", "reaction_count": 3, "emoji": "🌟"}
```

**Erreurs :** `422` validation ou salon invalide, `404` serveur introuvable

---

### `DELETE /guilds/{guild_id}/modules/starboard`

Désactive le module entier. Endpoint générique (voir `DELETE /guilds/{guild_id}/modules/{module_id}`).

**Reponse :**

```json
{"guild_id": "123456789", "module_id": "starboard", "status": "disabled"}
```

---

## Module — Welcome Messages : image de bienvenue

Chaque message de `welcome_channel` peut joindre une **image** que le bot dessine à
chaque arrivée : l'avatar rond du nouveau membre, son nom et une ligne de texte, sur un
fond au choix. Elle est envoyée en pièce jointe du même message et affichée dans le même
conteneur.

> **À implémenter côté backend (MDY-214).** Le dashboard (MDY-215) s'appuie sur le
> contrat ci-dessous ; sans lui, l'envoi du fond échoue et la config avec `image` peut
> être rejetée ou amputée par la validation du module. Le côté bot est livré
> (`docs/features/WELCOME_MESSAGES.md` §7 et §8 dans le dépôt du bot).

**Objet `image` de chaque message** (facultatif ; absent = désactivée) :

```json
"image": {
  "enabled": true,
  "background_type": "preset",
  "background_preset": "blurple",
  "background_color": null,
  "background_image": null,
  "text": ""
}
```

| Champ | Type | Défaut | Description |
|---|---|---|---|
| `enabled` | `bool` | `false` | Désactiver conserve les autres réglages |
| `background_type` | `"preset" \| "color" \| "image"` | `"preset"` | Fond prédéfini, couleur libre ou image envoyée |
| `background_preset` | `string` | `"blurple"` | `blurple`, `dark`, `grey`, `green`, `teal`, `yellow`, `orange`, `red`, `pink`, `purple` |
| `background_color` | `integer \| null` | `null` | Entier `0`–`0xFFFFFF`, utilisé par `"color"` |
| `background_image` | `string \| null` | `null` | Empreinte sha256 (hex, 64 caractères) renvoyée par l'envoi, utilisée par `"image"` |
| `text` | `string` | `""` | Ligne sous le nom, **≤ 60 caractères** ; vide = texte par défaut dans la langue du serveur |

**Validation (miroir du bot)** — en plus des règles du module : `text` ≤ 60 caractères ;
avec `enabled: true`, un fond `"color"` exige une `background_color` entière dans
`[0, 0xFFFFFF]` et un fond `"image"` exige une `background_image` dont l'image est
stockée. Le backend **conserve** l'objet `image` quand il réécrit un message (la
réécriture est un remplacement complet).

### `POST /guilds/{guild_id}/modules/welcome_channel/messages/{entry_id}/background`

Envoie (ou remplace) l'image de fond d'un message. `multipart/form-data`, champ `file`.
Le backend relaie les octets au bot (`PUT /welcome/{guild_id}/{entry_id}/background`,
corps brut, `Content-Type: image/*`, secret interne), qui normalise l'image (recadrage
1000 × 360, JPEG, métadonnées retirées) et la stocke durablement. Le dashboard envoie un
fichier déjà recadré par la personne (JPEG 1000 × 360, voir `welcome-image-cropper.tsx`) ;
un format que le navigateur ne décode pas part tel quel et le bot le recadre au centre.

**Le message doit déjà exister dans la config** (sinon `404 unknown_entry`) : le dashboard
enregistre d'abord un nouveau message, envoie l'image, puis écrit la config qui la référence.

**Réponse :**

```json
{ "sha256": "9f2c…", "width": 1000, "height": 360, "size_bytes": 84213 }
```

| Code | HTTP | Quand |
|---|---|---|
| `invalid_image_type` | `422` | le fichier n'est pas une image lisible (le bot répond `415`) |
| `image_too_large` | `422` | plus de 8 Mio, ou trop de pixels (le bot répond `413`) |
| `unknown_entry` | `404` | aucun message avec cet `entry_id` dans la guilde |

Le dashboard reconnaît aussi `too_large`, `too_many_pixels`, `unsupported_media_type` et
`unsupported_image` (codes du bot, si le backend les relaie tels quels) ; toute autre
erreur est affichée avec le message du backend.

### `GET /guilds/{guild_id}/modules/welcome_channel/messages/{entry_id}/background`

L'image stockée (`image/jpeg`), avec la session du dashboard (cookie). `404` quand il n'y en
a pas. Sert l'aperçu d'un message déjà configuré.

### `DELETE /guilds/{guild_id}/modules/welcome_channel/messages/{entry_id}/background`

Supprime l'image stockée ; sans effet quand il n'y en a pas. Appelé quand le fond n'est
plus une image, quand l'envoi suivi d'une config refusée laisse une image orpheline, et
quand le message est supprimé.

---

## Module — Welcome DM

Le module `welcome_dm` envoie jusqu'à **3** messages en DM au membre qui
rejoint le serveur. Il est piloté par un `ModuleSpec`
(`app/modules/specs/welcome_dm.py`) : aucun routeur dédié, tout passe par les
endpoints **génériques** `GET/PUT/PATCH/DELETE /guilds/{id}/modules/welcome_dm`.

C'est le jumeau de `welcome_channel` à une différence structurelle près :
**il n'y a pas de `channel_id`** (le message part en DM). Ne pas croiser les
deux : préfixe d'id `wdm_` ici, `wm_` là-bas, et 3 messages max contre 5.

**Structure stockée en DB** (`guilds.data.modules.welcome_dm`) :

```json
{
  "version": 2,
  "messages": [
    {
      "id": "wdm_3f9a1c72",
      "message": "Bienvenue sur **{server}**, {display_name} !\n-# Tu es le **{member_count}**ᵉ membre à nous rejoindre.",
      "accent_color": 5793266,
      "enabled": true,
      "created_by": 987654321098765432,
      "created_at": "2026-08-21T12:34:56.789012+00:00"
    }
  ]
}
```

| Champ | Type | Défaut | Description |
|---|---|---|---|
| `version` | `integer` | `2` | Version du schéma, toujours écrire `2` |
| `messages` | `array` | `[]` | **Max 3** entrées ; tableau vide = module désactivé |
| `messages[].id` | `string` | — | `"wdm_"` + 8 hex minuscules, unique dans la guilde |
| `messages[].message` | `string` | — | Texte + placeholders, non vide après trim, `≤ 1500` caractères |
| `messages[].accent_color` | `integer \| null` | `null` (= `0x5865F2` à l'usage) | `0`–`0xFFFFFF`, **entier** (pas `#RRGGBB`) |
| `messages[].enabled` | `bool` | `true` | Pause sans supprimer |
| `messages[].created_by` | `integer \| null` | `null` | Informatif — exposé en **chaîne** en réponse |
| `messages[].created_at` | `string \| null` | `null` | ISO 8601 UTC, informatif |

**Pas de clé racine `enabled`** : l'état « module actif » est **calculé** (au
moins une entrée `enabled: true`). Un on/off dans le dashboard doit mettre en
pause / réactiver les entrées ; une clé `enabled` racine serait ignorée par le
bot (et n'est pas persistée par le schéma).

**Écriture = remplacement complet.** Il n'existe pas de patch par entrée :
`PUT`/`PATCH` remplacent tout l'objet, `version` comprise. Un message supprimé
doit disparaître du tableau — un merge clé à clé le ressusciterait. Le
dashboard génère l'`id` des nouvelles entrées (`wdm_` + 8 hex) et ne doit
**jamais** réutiliser ni renuméroter un id existant : le bot matche les entrées
par `id`.

**Validation (miroir de `WelcomeDmModule.validate_config()` côté bot)** — toute
violation rejette la config **entière** en `422` :

| # | Règle |
|---|---|
| 1 | au plus 3 entrées |
| 2 | pas de doublon d'`id` dans la guilde |
| 3 | `message` non vide après trim |
| 4 | `message` ≤ 1500 caractères |
| 5 | `accent_color` vaut `null` ou un entier dans `[0, 0xFFFFFF]` |

Rien d'autre n'est contraint : markdown, titres (`#`, `##`, `###`), subtext
(`-#`) et `{tokens}` inconnus sont autorisés dans `message`.

**Migration v1 → v2 (lecture seule).** Une guilde qui n'a pas resauvegardé
depuis le rework a encore l'ancien objet (`message_template` + `embed_*`). Il
est migré **à la volée** à chaque lecture (`GET /modules`, `GET
/modules/welcome_dm`) et avant validation d'une écriture — la base n'est
réécrite qu'à la prochaine sauvegarde :

| Clé v1 | Devient |
|---|---|
| `embed_title` (si `embed_enabled`) | titre `### ` en première ligne de `messages[0].message` |
| `message_template` | corps du message |
| `embed_description` (si `embed_enabled` et différent du corps) | ajouté à la suite |
| `embed_color` (si `embed_enabled`) | `messages[0].accent_color` |
| `embed_footer`, `embed_image_url`, `embed_thumbnail_enabled`, `embed_author_enabled` | abandonnées |

Le texte composé est tronqué à 1500 caractères et reçoit l'id `wdm_00000000`
(déterministe : la migration tourne à chaque lecture, un id aléatoire changerait
d'un `GET` à l'autre). Si la composition est vide, le résultat est
`{"version": 2, "messages": []}` (module éteint).

**Placeholders** (substitution littérale au moment de l'envoi, jamais un
`format()` — un `{` isolé est inoffensif, un token inconnu reste visible dans le
DM). Un aperçu dashboard doit faire exactement le même remplacement :

| Placeholder | Valeur |
|---|---|
| `{server}` | nom du serveur |
| `{user}` | mention du membre (`<@id>`) |
| `{display_name}` | pseudo / nom affiché |
| `{username}` | nom de compte |
| `{member_count}` | nombre de membres après l'arrivée |
| `{timestamp}` | heure d'arrivée en **secondes Unix** — à envelopper : `<t:{timestamp}:R>` |

**Constantes à garder synchronisées avec le bot :** `MAX_WELCOME_DMS = 3`,
`MAX_MESSAGE_LENGTH = 1500`, `DEFAULT_ACCENT_COLOR = 0x5865F2` (5793266),
`CONFIG_VERSION = 2`, préfixe d'id `wdm_`.

**Réponse.** `created_by` est renvoyé en **chaîne** (snowflake > `Number.MAX_SAFE_INTEGER`)
et une `accent_color` stockée sous une forme aberrante (héritage) est exposée à
`null` — comme le fait le bot à la lecture. Cette normalisation est en lecture
seule : une écriture avec une couleur invalide reste refusée en `422`.

**Invalidation du cache :** le endpoint générique invalide `guild:{id}:config`
et publie `{"type": "module_updated", "guild_id": …, "module_id": "welcome_dm"}`
sur `moddy:bot` après **chaque** écriture — sans ça le bot continuerait
d'envoyer les anciens DM jusqu'à son redémarrage.

**Désactiver le module :** `messages: []`, ou toutes les entrées `enabled: false`,
ou `DELETE /guilds/{id}/modules/welcome_dm`.

---

## Module — Adaptive Slowmode

Le module `adaptive_slowmode` ajuste automatiquement le délai d'envoi d'un salon Discord en fonction de son activité, dans les bornes `min_delay` / `max_delay` définies par le serveur. C'est le **module de référence du Module Registry** : sa validation (valeurs Discord valides) et son effet de bord (application immédiate du slowmode) sont déclarés via un `ModuleSpec` dans `app/modules/specs/adaptive_slowmode.py`. La sauvegarde de la config complète passe donc par le endpoint **générique** `PUT /guilds/{id}/modules/adaptive_slowmode`. Seules les sous-ressources « par salon » (`/channels/{id}`) gardent un routeur dédié.

**Application immédiate :** à la réception d'une config (`PUT` complet ou par salon), le backend applique tout de suite le **slowmode minimal** (`min_delay`) sur le ou les salons concernés via l'API Discord (`PATCH /channels/{id}` avec le token du bot). Cette opération est best-effort : si Discord refuse (permission `MANAGE_CHANNELS` manquante, salon introuvable...), la config reste persistée et la requête réussit quand même — l'échec est seulement loggué côté backend.

**Délais (secondes) :** `min_delay` entier `0..21600`, `max_delay` entier `1..21600`, `max_delay > min_delay` — valeurs libres (la liste fixe a été retirée en 2026-10). Les paliers intermédiaires choisis par le bot restent pris dans sa liste standard.

**Structure stockée en DB** (`guilds.data.modules.adaptive_slowmode`) :

```json
{
  "channels": {
    "123456789012345678": {
      "min_delay": 0,
      "max_delay": 30,
      "sensitivity": "high"
    },
    "987654321098765432": {
      "min_delay": 5,
      "max_delay": 300,
      "sensitivity": "low"
    }
  }
}
```

---

### `GET /guilds/{guild_id}/modules/adaptive_slowmode`

Config complète du module. Endpoint générique (voir `GET /guilds/{guild_id}/modules/{module_id}`).

**Auth :** guild_access
**Reponse :** config du module ou `404` si jamais configuré.

```json
{
  "channels": {
    "123456789012345678": {"min_delay": 0, "max_delay": 30, "sensitivity": "high"}
  }
}
```

---

### `PUT /guilds/{guild_id}/modules/adaptive_slowmode`

Sauvegarde complète de la config (remplace tout le module d'un coup). Sert via
le endpoint générique `PUT/PATCH /guilds/{id}/modules/{module_id}` : validation
contre le schéma du `ModuleSpec`, puis exécution du hook `on_save` qui applique
le slowmode minimal de chaque salon.

**Auth :** guild_access
**Body :**

```json
{
  "channels": {
    "123456789012345678": {
      "min_delay": 0,
      "max_delay": 30,
      "sensitivity": "high"
    },
    "987654321098765432": {
      "min_delay": 5,
      "max_delay": 300,
      "sensitivity": "low"
    }
  }
}
```

**Champs du body :**

| Champ | Type | Contrainte |
|---|---|---|
| `channels` | object | Au moins 1 entrée |
| clé | string | Snowflake Discord valide (numérique) |
| `min_delay` | int | Parmi les valeurs Discord valides (`0 ≤ x ≤ 21600`) |
| `max_delay` | int | Parmi les valeurs Discord valides, doit être `> min_delay` |
| `sensitivity` | string | `"low"` \| `"medium"` \| `"high"` |

**Actions déclenchées :**
1. `UPDATE guilds SET data = jsonb_set(data, '{modules,adaptive_slowmode}', $2::jsonb) WHERE guild_id = $1`
2. Invalide le cache : `DEL guild:{id}:config`
3. Notifie le bot (Pub/Sub) : `PUBLISH moddy:bot {"type": "module_updated", "guild_id": 123, "module_id": "adaptive_slowmode"}`

**Reponse :** config complète mise à jour

```json
{
  "channels": {
    "123456789012345678": {"min_delay": 0, "max_delay": 30, "sensitivity": "high"}
  }
}
```

**Erreurs :** `422` validation, `404` serveur introuvable

---

### `PUT /guilds/{guild_id}/modules/adaptive_slowmode/channels/{channel_id}`

Ajoute ou met à jour la config d'un seul salon.

**Auth :** guild_access
**Path params :**

| Param | Type | Description |
|---|---|---|
| `channel_id` | string | Snowflake Discord du salon (numérique) |

**Body :**

```json
{
  "min_delay": 0,
  "max_delay": 60,
  "sensitivity": "medium"
}
```

**Actions déclenchées :**
1. `UPDATE guilds SET data = jsonb_set(data, '{modules,adaptive_slowmode,channels,<channel_id>}', $3::jsonb, true)`
2. Invalide le cache + notifie le bot

**Reponse :** config complète du module après mise à jour

```json
{
  "channels": {
    "123456789012345678": {"min_delay": 0, "max_delay": 60, "sensitivity": "medium"}
  }
}
```

**Erreurs :** `400` channel_id invalide, `422` validation, `404` serveur introuvable,
`403 new_module_blocked` si le module `adaptive_slowmode` n'est pas encore configure
et que l'utilisateur agissant ou le serveur est **limite** (une fois le module en
place, ajouter ou modifier un salon reste permis).

---

### `DELETE /guilds/{guild_id}/modules/adaptive_slowmode/channels/{channel_id}`

Supprime la config d'un seul salon.

**Auth :** guild_access
**Path params :**

| Param | Type | Description |
|---|---|---|
| `channel_id` | string | Snowflake Discord du salon (numérique) |

**Actions déclenchées :**
1. `UPDATE guilds SET data = data #- '{modules,adaptive_slowmode,channels,<channel_id>}'`
2. Invalide le cache + notifie le bot

**Reponse :**

```json
{"guild_id": "123456789", "channel_id": "123456789012345678", "status": "removed"}
```

**Erreur :** `400` channel_id invalide

---

### `DELETE /guilds/{guild_id}/modules/adaptive_slowmode`

Désactive le module entier. Endpoint générique (voir `DELETE /guilds/{guild_id}/modules/{module_id}`).

**Reponse :**

```json
{"guild_id": "123456789", "module_id": "adaptive_slowmode", "status": "disabled"}
```

---

## Module — Automod (`automod_ai`)

Nom affiché : **Automod** (anciennement « Automod AI » — l'id `automod_ai` ne change pas). C'est la modération IA de contenu. Sa config est pilotée par un `ModuleSpec` (`app/modules/specs/automod_ai.py`) : elle se lit et s'écrit par le endpoint **générique** des modules (`GET/PUT /guilds/{id}/modules/automod_ai`). Les routes dédiées ci-dessous ne couvrent que des sous-ressources propres au module (état réel, catalogue, politique de sanction effective, contrôle des infractions personnalisées, budget IA, membres retenus pour leur profil, sanctions en attente de validation). Contrat côté bot : `docs/integration/AUTOMOD_CONFIG.md` (dépôt `moddy-app/moddy`).

**Renommage (2026-08).** Le module s'appelait `automod` ; l'id est désormais `automod_ai` (un automod *classique*, à règles, prendra l'id `automod`). Le bot migre lui-même une config restée sous `data.modules.automod`. **Le backend ne lit et n'écrit que `automod_ai`** ; un `data.modules.automod` résiduel est du legacy en lecture seule.

> **Changements de contrat (2026-10-16) — ce que le dashboard doit suivre.**
>
> | Avant | Maintenant |
> |---|---|
> | `enabled` + `dry_run` à la racine | **`state`** : `active` \| `paused` \| `simulation` (voir *État du module*). Le backend n'écrit plus jamais `enabled` ni `dry_run`. |
> | `indications` (consignes libres) et `rules` | **Supprimés.** Ignorés à la lecture, retirés à la prochaine écriture. Les infractions personnalisées les remplacent. |
> | `POST …/indications/check` | **Supprimée** (le bot répond `400 missing_infraction` à l'ancien corps). `POST …/infractions/check` reste. |
> | `sanctions.<id>.crans` | **`actions`** (liste cumulable) + **`timeout_seconds`** (durée exacte) + `require_approval` (+ `by_gravity`). L'ancien `crans` est lu et converti, jamais réécrit. |
> | type `violation_indications` | **Retiré** du catalogue (écarté à la lecture et à l'écriture). |
> | `GET …/status` : `enabled`, `dry_run`, warning `dry_run` | `state`, warning **`simulation`**. |
> | « Défaut de Moddy » affiché | `GET …/policies` donne les vraies valeurs. |
>
> Lecture legacy : une config stockée **sans** `state` est convertie comme le fait le bot (`effective_state`) — `enabled: false` → `paused`, sinon `dry_run: true` → `simulation`, sinon `active` ; la pause l'emporte, et si `state` est présent les anciennes clés sont ignorées. Elles disparaissent à la prochaine écriture. **Déployer le bot avant le backend.**

**Structure stockée en DB** (`guilds.data.modules.automod_ai`) :

```json
{
  "state": "simulation",
  "notify_channel_id": null,
  "ignore_moderators": true,
  "severity": 3,
  "max_action": "ban",
  "sanctions": {},
  "infractions_perso": [],
  "features": {
    "content":    { "enabled": false, "exempt_roles": [], "exempt_channels": [] },
    "image_nsfw": { "enabled": false, "exempt_roles": [], "exempt_channels": [] },
    "image_gore": { "enabled": false, "exempt_roles": [], "exempt_channels": [] },
    "image_scam": { "enabled": false, "exempt_roles": [], "exempt_channels": [], "scan_all": false },
    "profile":    { "enabled": false, "exempt_roles": [], "exempt_channels": [], "avatar": true, "banner": true, "pseudo": true }
  }
}
```

| Champ | Type | Défaut | Notes |
|---|---|---|---|
| `state` | `active`\|`paused`\|`simulation` | absent = `active` | État générique du module (voir *État du module*). **Hors schéma** du module mais présent dans sa config. Absent d'une écriture = l'état enregistré est conservé. |
| `notify_channel_id` | int \| null | `null` | **Obligatoire pour que le module tourne.** Salon texte/annonces où sont postées décisions, cartes de simulation et alertes budget. |
| `ignore_moderators` | bool | `true` | Ignore les membres avec `manage_messages`. |
| `severity` | int 1–5 | `3` | Sensibilité (seuil embedding + décalage de cran du barème). |
| `max_action` | `warn`\|`mute`\|`ban` | `ban` | Plafond dur du barème. |
| `use_precedents` | bool **strict** | `true` | Utiliser les précédents appris **de ce serveur** (appels, annotations en simulation). `false` = plus consultés (toujours enregistrés). Ne couvre pas les références apprises par l'équipe Moddy (globales). `"false"`, `0`, `null` → `422`. |
| `categories_desactivees` | string[] | — | **LEGACY, ne plus écrire.** Remplacé par `sanctions[<id>].enabled = false`. Repliée à la lecture et retirée à l'écriture. |
| `sanctions` | objet | `{}` | Politique de sanction par infraction, clé = id du catalogue (`insulte`, `menace`, `harcelement`, `harcelement_sexuel`, `haine_discrimination`, `incitation_automutilation`, `doxxing`, `arnaque_scam`, `contenu_nsfw`, `contenu_choquant`, `profil_avatar_nsfw`, `profil_avatar_choquant`, `profil_pseudo`) ou `perso:<id>`. Entrée absente = barème de Moddy. Détail ci-dessous. |
| `infractions_perso` | objet[] ≤ 10 | `[]` | Infractions définies par le serveur. Détail ci-dessous. |
| `features.<id>.enabled` | bool | `false` | Feature de détection (**sans rapport** avec l'ancien `enabled` racine, qui n'existe plus). Ids connus : `content`, `image_nsfw`, `image_gore`, `image_scam`, `profile`. |
| `features.<id>.exempt_roles` | int[] ≤ 25 | `[]` | Rôles non modérés. |
| `features.<id>.exempt_channels` | int[] ≤ 25 | `[]` | Salons exemptés (+ threads dont le parent est listé). |
| `features.content` | bloc | désactivé | Détecteur IA du texte des messages. |
| `features.image_nsfw` | bloc | désactivé | Images explicites (Google SafeSearch, budget mensuel partagé). Les salons soumis à une limite d'âge sont toujours ignorés. |
| `features.image_gore` | bloc | désactivé | Images choquantes / violentes (catégorie `contenu_choquant`), même appel SafeSearch que `image_nsfw`. Salons soumis à une limite d'âge ignorés. |
| `features.profile` | bloc | désactivé | Modération des profils (photo, bannière, pseudo), déclenchée par les événements de membre. Compte comme une feature pour l'état réel. |
| `features.profile.avatar` / `.banner` / `.pseudo` | bool | `true` | Quelles vérifications de profil tournent. |
| `features.profile.exempt_roles` | int[] ≤ 25 | `[]` | Membres non vérifiés. `exempt_channels` reste `[]` (un profil n'a pas de salon). |
| `features.image_scam` | bloc | désactivé | Captures d'arnaque (fausses offres crypto, faux concours) : hash connu → OCR → funnel IA. |
| `features.image_scam.scan_all` | bool | `false` | OCR de **toutes** les images au lieu des seules images que les pré-règles gratuites jugent risquées. Champ ops (pas de sélecteur dans le panel du bot, qui préserve la valeur). Coûte du quota `automod_image_ocr`. N'existe **que** sur `image_scam`. |

**État du module.** `state` remplace `enabled` et `dry_run` :

| `state` | Effet |
|---|---|
| `active` (ou absent) | L'Automod tourne et applique. |
| `paused` | La config est conservée, le module est arrêté et ses commandes masquées. |
| `simulation` | L'ancien `dry_run` : le funnel et le barème tournent, mais **rien n'est appliqué** (ni suppression, ni sanction, ni case, ni DM) ; une carte SIMULATION avec boutons d'annotation est postée dans `notify_channel_id` à la place. |

> **Exemptions.** Le panneau du bot écrit **la même** liste d'exemptions sur toutes les features (rôles seulement pour `profile`, dont `exempt_channels` vaut toujours `[]`) ; le dashboard fait pareil (une seule liste dans l'UI, recopiée sur chaque bloc) — des listes différentes seraient aplaties à la prochaine sauvegarde depuis Discord. Le backend ne l'impose pas.
>
> **Compatibilité (2026-09).** Chaque bloc a une valeur par défaut : une config stockée avant les features image (`content` seul) reste valide, et la prochaine écriture pose `image_nsfw` / `image_scam` désactivés. La lecture renvoie la config stockée telle quelle — un bloc absent vaut « désactivé », le dashboard prend les défauts dans `GET /guilds/{id}/modules/automod_ai/schema`.
>
> **Rôles protégés.** Les membres dont le rôle le plus haut est supérieur ou égal à celui du bot, ainsi que le propriétaire du serveur, ne sont jamais sanctionnés. Les dossiers créés ne reflètent que ce qui a réellement été appliqué sur Discord.

**`sanctions[<id>]`** :

```json
"sanctions": {
  "doxxing": {
    "enabled": true,
    "mode": "perso",
    "actions": ["delete", "warn", "timeout"],
    "timeout_seconds": 60780,
    "recidive": true,
    "require_approval": false,
    "by_gravity": { "critique": { "actions": ["delete", "ban"], "timeout_seconds": null } }
  },
  "profil_avatar_nsfw": { "action_profil": "hold" }
}
```

| Champ | Valeurs | Notes |
|---|---|---|
| `enabled` | bool, défaut `true` | `false` = suppression seule (interrupteur du type). |
| `mode` | `auto` (défaut) \| `perso` | `auto` = barème de Moddy (`actions`, `timeout_seconds`, `by_gravity` ignorés) ; `perso` = les actions du serveur, qui servent de **plancher** : la récidive, les plafonds de confiance et `max_action` s'appliquent par-dessus. |
| `actions` | liste de `delete`\|`warn`\|`timeout`\|`kick`\|`ban` | Cumulables. Les combinaisons contradictoires sont **acceptées** à l'écriture, le bot les résout au chargement : `ban` remplace `kick` ; `kick`/`ban` remplacent `timeout` et `warn` ; `delete` se combine avec tout ; `warn` + `timeout` se combinent. Liste vide = `["delete"]`. Un **kick** n'ouvre pas de dossier de sanction et n'envoie pas de MP permettant de faire appel. Sous un `max_action` inférieur à `ban`, un kick devient une exclusion de 28 jours. |
| `timeout_seconds` | entier 60..2 419 200 \| `null` | Durée **exacte** de l'exclusion (ici 16 h 53 min), seulement avec l'action `timeout`. Absente = 3600. |
| `recidive` | bool, défaut `true` | Mode `perso` : les récidives font monter l'ensemble de sanctions. |
| `require_approval` | bool, défaut `false` | Un modérateur valide la sanction dans le salon d'alertes avant qu'elle soit appliquée (cartes Approuver / Refuser, 48 h). **Stocké `false`** par le backend — comme le fait le bot — pour un type de profil et pour un plan sans `warn`/`timeout`/`kick`/`ban` (ni dans le plan de base, ni dans un `by_gravity`) : une validation qui ne se produira jamais ne doit pas s'afficher. |
| `by_gravity.<gravité>` | `{"actions": […], "timeout_seconds": …}` | Optionnel, mode `perso` : un autre plan pour une gravité (`basse`/`moyenne`/`haute`/`critique`). Produit par la conversion de l'ancien format. Un dashboard peut l'ignorer, mais **doit le supprimer s'il réécrit `actions`** (sinon l'ancien plan par gravité continue de s'appliquer par-dessus). |
| `action_profil` | `hold` \| `rename_warn` \| `alert` \| `bareme` | **`profil_*` uniquement.** `hold` = exclusion temporaire jusqu'à correction du profil (défaut des deux photos, refusé sur `profil_pseudo`), `rename_warn` = réinitialiser le pseudo et avertir (défaut du pseudo), `alert` = alerte seulement, `bareme` = l'échelle de Moddy. |

Une clé `perso:<id>` doit désigner une entrée de `infractions_perso` (sinon `422`).

**Ancien format** (`mode: "perso"` + `crans: {basse, moyenne, haute, critique}`, entiers 0..7) : toujours **lu** et converti à la lecture — le plan de base est celui du cran `moyenne`, chaque gravité dont le cran donne un autre plan va dans `by_gravity`, ce qui donne exactement les mêmes sanctions que l'ancienne échelle — mais **jamais réécrit sous cette forme**. `crans` sur une entrée `auto` est ignoré (et retiré). Un `crans` invalide n'est pas converti en silence : la validation donne son code (`sanctions_crans_invalid`, `sanctions_cran_range`).

**Échelle de Moddy** (mode `auto`, et plancher par défaut) : cran `0` suppression seule · `1` suppression + avertissement · `2..6` suppression + exclusion de 2 h / 12 h / 48 h / 7 j / 28 j · `7` suppression + bannissement. Chaque infraction a un cran par défaut par gravité (`default_crans`, et `default_plans` au format d'un plan, dans `GET …/catalog`).

Une infraction personnalisée sans entrée de barème : crans `0/1/2/4`.

**Valeurs à afficher.** Le dashboard n'écrit plus « défaut de Moddy » : les vraies valeurs — défauts de Moddy compris, par gravité — sont dans `GET …/policies` (port de `automod.infractions.effective_policy`).

**`infractions_perso[]`** (≤ 10) : `id` (`[a-z0-9]{1,12}`, unique, stable, **généré aléatoirement (4 caractères suffisent) et jamais réutilisé**, même après suppression ; ne jamais changer l'`id` d'une entrée existante), `nom` (1..40), `description` (1..300, lue par l'IA), `exemples` (≤ 5 × 200, lus par l'IA), `mots_cles` (≤ 20 × 60, jamais envoyés à l'IA), `modele` (`null` ou `pub_serveur`, `spoilers`, `politique_religion`, `demande_dm`, `langue`, `liens`). Catégorie en aval : `perso:<id>`, barème par défaut 0/1/2/4. **Supprimer une infraction supprime `sanctions["perso:<id>"]` dans la même écriture.**

> **IDs Discord : chaînes en JSON, entiers en base.** Un snowflake de 19 chiffres dépasse `Number.MAX_SAFE_INTEGER` — renvoyé en nombre JSON il serait silencieusement arrondi par un client JS, qui réécrirait ensuite un ID faux. L'API renvoie donc `notify_channel_id`, `exempt_roles` et `exempt_channels` en **chaînes** (`"1234567890123456789"`), et accepte en écriture aussi bien la chaîne que le nombre. Le stockage JSONB, lui, reste en entiers (c'est ce que lit le bot) : l'aller-retour `GET` → `PUT` est sans perte.

`features` est une map indexée par feature id (`content`, `image_nsfw`, `image_gore`, `image_scam`, `profile`) ; une clé inconnue est **rejetée** (`422 Fonctionnalité inconnue : <id>`). Le bloc `features.situation` (supprimé en 2026-08) est retiré automatiquement à la lecture et à la prochaine écriture, comme les clés legacy `enabled` / `dry_run` (→ `state`), `indications` / `rules` (supprimées), `log_channel_id` (→ `notify_channel_id`) et `categories_desactivees` (→ `sanctions`). **`langue_serveur` a été supprimée en 2026-08** : la langue des DM, cartes et raisons IA est celle du serveur (`GET/PUT /guilds/{id}/settings/language`).

**État réel du module.** Ni `state` ni `notify_channel_id` ne suffisent seuls :

```
running = state != "paused" ET au moins une features[*].enabled ET notify_channel_id != null
```

`features[*]` couvre `content`, `image_nsfw`, `image_gore`, `image_scam` **et** `profile` : un serveur qui n'active que l'analyse d'images, ou que les profils, tourne. En `simulation`, le module « tourne » mais n'applique rien.

**Validation à l'écriture** (`PUT/PATCH /guilds/{id}/modules/automod_ai`) :

| Règle | Erreur |
|---|---|
| `state` ∈ `active`/`paused`/`simulation` | `422 module_state_invalid` |
| `notify_channel_id` est un salon texte/annonces du serveur | `422 Salon d'alertes invalide` (non bloquant si Discord est injoignable) |
| `severity` ∈ 1..5, `max_action` ∈ warn/mute/ban | `422` |
| chaque clé de `features` est un feature id connu | `422 Fonctionnalité inconnue : <id>` |
| `sanctions` : voir le tableau des codes ci-dessous ; clé `perso:<id>` rattachée à une infraction existante | `422` |
| `infractions_perso` : ≤ 10, `id` unique `[a-z0-9]{1,12}`, `nom`/`description`/`exemples`/`mots_cles` dans leurs bornes, `modele` connu | `422` |
| `features.profile.avatar\|banner\|pseudo` booléens | `422` |
| chaque infraction perso nouvelle ou modifiée passe le contrôle anti-injection du bot (`nom`, `description`, `exemples`) | `422` avec la raison, ou `503` si le bot est injoignable |

**Codes de validation des `sanctions`** — `422 Barème personnalisé invalide (<code>)`, ceux du bot mot pour mot, dans l'ordre où le bot les évalue (le premier échec est renvoyé) :

| Code | Cause |
|---|---|
| `sanctions_invalid` | `sanctions` n'est pas un objet (`null` accepté) |
| `sanctions_unknown_id` | clé qui n'est ni un id du catalogue ni un `perso:<[a-z0-9]{1,12}>` bien formé |
| `sanctions_entry_invalid` | une entrée n'est pas un objet |
| `sanctions_mode_invalid` | `mode` ∉ `auto`/`perso` |
| `sanctions_flag_invalid` | `enabled`, `recidive` ou `require_approval` n'est pas un booléen |
| `sanctions_crans_invalid` / `sanctions_cran_range` | ancien `crans` mal formé / hors 0..7 |
| `sanctions_actions_invalid` | `actions` (ou celui d'un plan `by_gravity`) n'est pas une liste de chaînes |
| `sanctions_action_unknown` | action ∉ `delete`/`warn`/`timeout`/`kick`/`ban` |
| `sanctions_timeout_invalid` | `timeout_seconds` n'est pas un entier (booléens refusés ; `null` accepté) |
| `sanctions_timeout_range` | `timeout_seconds` hors 60..2 419 200 |
| `sanctions_by_gravity_invalid` | `by_gravity` n'est pas un objet indexé par gravité dont les valeurs sont des objets |
| `sanctions_action_profil_invalid` | `action_profil` inconnue, sur un type qui n'est pas de profil, ou `hold` sur `profil_pseudo` |

**Quelle infraction est fautive (2026-10).** Les erreurs `422`/`503` d'une sauvegarde qui concernent UNE infraction portent, en plus de `error`, `code`, `infraction_id` (l'`id` de l'entrée, `null` si illisible) et `index` (position dans `infractions_perso`, `null` pour une erreur de liste) :

| Cas | Statut | Corps |
|---|---|---|
| Refus IA | `422` | `{"error": "<reason du bot>", "code": "unsafe"\|"too_long"\|"invalid_infraction", "infraction_id": "b", "index": 1}` |
| Contrôle indisponible | `503` | `{"error": "Contrôle de sécurité des infractions personnalisées indisponible …", "code": "unavailable", "infraction_id": "b", "index": 1}` |
| Structure (`infraction_*`, `infractions_perso_*`) | `422` | `{"error": "Infractions personnalisées invalides (infraction_nom_invalid)", "code": "infraction_nom_invalid", "infraction_id": "b", "index": 1}` — `infraction_id_duplicate` pointe la 2e occurrence |
| `sanctions` référence un `perso:<id>` inconnu | `422` | `{"error": "Barème d'une infraction personnalisée inconnue (perso:zz)", "code": "sanction_infraction_unknown", "infraction_id": "zz", "index": null, "sanction_key": "perso:zz"}` |
| `state` invalide | `422` | `{"error": "État de module invalide (active, paused ou simulation)", "code": "module_state_invalid", "field": "state", "allowed": […]}` |

Les autres erreurs de validation (`severity`, `sanctions_*`, features…) restent `422 {"error": [<erreurs Pydantic>]}`. En cas de plusieurs infractions fautives, c'est la première dans l'ordre de la liste. Mécanisme générique : `app.errors.ExtraHTTPException(status, detail, extra={…})`, fusionné dans le corps par `http_exception_handler` sans jamais écraser `error` ; une erreur Pydantic `PydanticCustomError` dont le `ctx` porte `api_extra` est rendue de même par `service._validate`.

> **Contrôle anti-injection (infractions personnalisées).** `nom`, `description` et `exemples` d'une infraction atteignent le system prompt de l'IA : toute entrée **nouvelle ou modifiée** est envoyée au bot (`POST {BOT_INTERNAL_URL}/automod/rules_check`, call type `automod_rules_check`) avant d'être persistée — le même contrôle que le panel du bot. On échoue **fermé** : si le contrôle ne peut pas tourner, la sauvegarde est refusée (`503`) plutôt que d'écrire du texte non vérifié. Le contrôle n'est rejoué que pour une entrée modifiée (activer une feature ne relance pas dix appels IA). Un modèle de Moddy laissé intact est de confiance (pas d'appel IA).
>
> Appel : `Authorization: Bearer {INTERNAL_API_SECRET}` (secret partagé avec le bot ; **sans lui le bot répond 401** et toute écriture d'infraction échoue en `503`), corps `{guild_id, infraction, locale}` — `locale` est dérivée de la **langue du serveur** (`fr` → `fr`, `en-US` → `en-US`, tout le reste → défaut du bot) pour que la raison du refus soit affichable telle quelle.
>
> **Il n'y a plus de contrôle d'un texte libre** : l'ancien corps `{"indications": …}` reçoit `400 missing_infraction` du bot, le backend ne l'envoie plus.
>
> Interprétation de la réponse du bot :
>
> | Réponse du bot | Backend |
> |---|---|
> | `200 {"ok": true}` | sauvegarde |
> | `200 {"ok": false, "code": "unsafe"\|"too_long", "reason": …}` | `422` avec `reason` |
> | `400 {"error": "invalid_infraction", …}` | `422` (`code: invalid_infraction`) |
> | `200 {"ok": false, "code": "unavailable", …}` | `503` — **panne du bot, pas un texte refusé** |
> | `401`/`404`/`503` (`unauthorized`, `unknown_guild`, `bot_not_ready`) | `503` |
>
> Le point d'attention : le bot signale sa propre indisponibilité par un **`200` avec `ok: false`**. Ne jamais déduire « texte refusé » du seul `ok: false`.

Comme pour tout module, une écriture invalide le cache et publie `{"type": "module_updated", "guild_id": ..., "module_id": "automod_ai"}` sur `moddy:bot` — sans cet événement le bot ne relirait la config qu'au redémarrage (il recharge le module, applique l'état et resynchronise les commandes). `PUT` et `PATCH` ont la même sémantique : le corps **remplace** la config (le dashboard envoie toujours l'objet complet, comme le bot) — sauf `state`, conservé s'il est omis.

**Niveaux de protection (assistant du bot).** Léger / Équilibré / Strict sont de simples configs (`GET …/catalog` → `presets[].config`, produites par `preset_config(preset, channel_id, state=…, base=…)`, miroir de `automod/presets.py`). **Léger** : `content` + `image_nsfw` + `image_scam`, sévérité 2, et `sanctions.insulte = {enabled, mode: "perso", actions: ["delete"], timeout_seconds: null, recidive: true, require_approval: false, by_gravity: {haute: delete+timeout 2 h, critique: delete+timeout 12 h}}` (une insulte ordinaire est seulement supprimée, les graves sont sanctionnées). **Équilibré** (recommandé) : + `image_gore`, sévérité 3, barème par défaut. **Strict** : + `profile`, sévérité 4. L'assistant applique un niveau avec `state: "paused"` puis son dernier écran choisit `simulation` (recommandé) ou `active` ; le bouton **« Passer »** applique Équilibré en **`simulation`** (le seul état où personne ne peut être sanctionné par erreur). Un dashboard qui propose les mêmes niveaux doit produire les mêmes données (`state` par défaut du catalogue : `simulation`).

---

### `GET /guilds/{guild_id}/modules/automod_ai/status`

État réel du module + avertissements de configuration (à afficher tel quel dans le dashboard).

**Auth :** guild_access

**Reponse :**

```json
{
  "guild_id": "123456789",
  "module_id": "automod_ai",
  "state": "active",
  "running": false,
  "blocked_by_global_sanction": false,
  "notify_channel_id": null,
  "active_features": ["content"],
  "warnings": ["missing_notify_channel"]
}
```

`state` est l'état **effectif** (`active`/`paused`/`simulation`), anciennes configs comprises. `enabled` et `dry_run` n'existent plus.

`active_features` liste les ids activés dans l'ordre `content`, `image_nsfw`, `image_gore`, `image_scam`, `profile`.

`warnings` : `missing_notify_channel` (mauvaise config la plus fréquente), `no_feature_enabled`, `simulation` (le module tourne mais n'applique rien — remplace `dry_run`), `blocked_by_global_sanction`. Un module **en pause** n'émet ni `missing_notify_channel` ni `no_feature_enabled` : la pause explique à elle seule que rien ne tourne.

`blocked_by_global_sanction: true` = le serveur est sous sanction globale
`restrict`/`ban` : l'automod est coupé côté bot, `running` est donc forcé à
`false` quelle que soit la config stockée, et toute écriture sur
`automod_ai` est refusée (`403 automod_ai_blocked`). Voir `docs/GLOBAL_SANCTIONS.md`.

---

### `GET /guilds/{guild_id}/modules/automod_ai/policies`

Politique de sanction **effective** de chaque infraction du serveur — celle que le bot appliquera vraiment, **défauts de Moddy compris** (c'est ce que le dashboard affiche à la place de « défaut de Moddy »). Port de `automod.infractions.effective_policy`.

**Auth :** guild_access
**Reponse :**

```json
{
  "guild_id": "123456789",
  "module_id": "automod_ai",
  "policies": {
    "insulte": {
      "mode": "auto",
      "enabled": true,
      "recidive": true,
      "require_approval": false,
      "family": "message",
      "by_gravity": {
        "basse":    {"actions": ["delete", "warn"],    "timeout_seconds": null},
        "moyenne":  {"actions": ["delete", "warn"],    "timeout_seconds": null},
        "haute":    {"actions": ["delete", "timeout"], "timeout_seconds": 7200},
        "critique": {"actions": ["delete", "timeout"], "timeout_seconds": 43200}
      }
    },
    "profil_avatar_nsfw": { "mode": "auto", "…": "…", "family": "profile", "action_profil": "hold", "by_gravity": {"…": "…"} },
    "perso:k3x9": { "mode": "perso", "…": "…", "family": "custom", "by_gravity": {"…": "…"} }
  }
}
```

Une entrée par type du catalogue plus une par infraction personnalisée du serveur. Règles : entrée absente = barème de Moddy ; ancien `crans` converti ; **type désactivé** (`enabled: false`) = `["delete"]` seulement ; `require_approval` vaut `false` pour un type désactivé ; `actions` est toujours résolu (les conflits `kick`/`ban`… sont déjà tranchés) et `timeout_seconds` borné à 60..2 419 200 (`null` sans l'action `timeout`). `action_profil` n'est présent que sur les types `profil_*`.

---

### `GET /guilds/{guild_id}/modules/automod_ai/catalog`

Catalogue statique (identique pour tous les serveurs, jamais lu en base) pour construire le formulaire sans en coder une copie : types d'infraction (message, image, profil) avec leurs plans par défaut, échelle de Moddy, actions possibles, modèles d'infraction personnalisée, actions de profil et bornes des champs.

**Libellés (2026-10).** Tous les textes sont **les mots exacts du bot**, par locale : `{"fr": "…", "en-US": "…", "es-ES": "…", "pt-BR": "…", "de": "…"}` (toujours les 5 clés ; locale manquante côté bot = repli `en-US` puis `fr`). Ils sont dans `app/modules/automod_ai_catalog_labels.py`, **généré** depuis les locales du bot par `python scripts/sync_automod_ai_labels.py <chemin du repo bot>` (ne pas l'éditer à la main, relancer le script quand le bot change). Les libellés des gravités et des crans n'existent plus dans les locales du bot : le script reprend ceux déjà générés.

| Clé | Élément |
|---|---|
| `infractions[]` | `{"id": "insulte", "family": "message", "name": {…}, "description": {…}, "default_crans": {"basse": 1, "moyenne": 1, "haute": 2, "critique": 3}, "default_plans": {"basse": {"actions": ["delete","warn"], "timeout_seconds": null}, …}, "sensitive": false, "ban_on_sight": false}` (+ `profile_actions: ["alert","rename_warn","bareme"]` et `default_action_profil` pour les `profil_*`). `violation_indications` n'existe plus. |
| `custom_infraction` | `{"id_prefix": "perso:", "family": "custom", "name": {…}, "description": {…}, "default_crans": {…}, "default_plans": {…}}` |
| `families[]` | `{"id": "message"\|"image"\|"profile"\|"custom", "name": {…}}` |
| `gravities[]` | `{"id": "basse", "name": {"fr": "Faible", …}, "label": {"fr": "Gravité faible", …}, "description": {"fr": "Limite ou léger : …", …}}` |
| `cran_ladder[]` | `{"cran": 4, "action": "mute", "duration_hours": 48, "actions": ["delete","timeout"], "timeout_seconds": 172800, "name": {…}}` — `action`/`duration_hours` sont l'ancienne lecture, `actions`/`timeout_seconds` le même cran au format d'un plan |
| `actions[]` | `{"id": "delete"\|"warn"\|"timeout"\|"kick"\|"ban", "name": {…5 locales}}` |
| `action_rules` | `{"ban_supersedes": ["kick"], "kick_or_ban_supersede": ["timeout","warn"], "empty_means": ["delete"], "kick_opens_case": false}` — les règles de conflit que le bot applique au chargement |
| `profile_actions[]` | `{"id": "hold", "name": {…}, "description": {…}}` |
| `features[]` | `{"id": "content", "name": {…}, "description": {…}}` ; `profile` n'a pas de description côté bot : `"description": null` |
| `templates[]` | `{"id": "spoilers", "nom": {…5 locales}, "description": {…5 locales}, "exemples": ["…"], "mots_cles": ["…"]}` — `exemples` / `mots_cles` sont des listes de chaînes **identiques dans toutes les langues** (bilingues FR+EN, comme dans le bot) |
| `presets[]` | `{"id": "light", "name": {…}, "description": {…}, "features": [...], "severity": 2, "sanctions": {...}, "config": {…, "state": "simulation"}}` |
| `limits` | bornes des champs : `infractions_perso`, `nom`, `description`, `exemples`, `exemple`, `mots_cles`, `mot_cle`, `exemptions`, `perso_id_pattern`, et pour les durées `timeout_seconds_min` (60), `timeout_seconds_max` (2 419 200), `timeout_seconds_default` (3600). `indications` n'existe plus. |

Les libellés sont des données : aucun placeholder `{…}` ne s'y trouve.

**Auth :** guild_access

### `POST /guilds/{guild_id}/modules/automod_ai/infractions/check`

Passe **une** infraction personnalisée au contrôle anti-injection **sans rien sauvegarder** (retour immédiat dans le formulaire). `nom`, `description` et `exemples` atteignent le prompt de l'IA ; les mots-clés ne sont pas envoyés. Le contrôle est rejoué à la sauvegarde pour toute entrée nouvelle ou modifiée.

**Auth :** guild_access
**Body :** `{"infraction": {"id": "k3x9", "nom": "Publicité", "description": "…", "exemples": ["…"], "mots_cles": ["discord.gg/"], "modele": null}}`

**Reponse :** `{"ok": true}` ou `{"ok": false, "code": "unsafe"\|"too_long"\|"invalid_infraction", "reason": "..."}` (`code` = celui du bot). Une entrée structurellement invalide répond `200 {"ok": false, "code": "invalid_infraction", "reason": "Infraction personnalisée invalide (<code>)"}` sans appel IA. Un modèle de Moddy non modifié est de confiance (`ok: true` sans appel IA).
**Erreur :** `503` contrôle indisponible (bot injoignable, échec fermé).

> `POST …/indications/check` a été **supprimée** (2026-10) avec le champ `indications`.

---

### `GET /guilds/{guild_id}/automod-ai/profile-holds`

Membres actuellement retenus (timeout Discord) jusqu'à ce qu'ils corrigent leur photo de profil ou leur bannière. Lit la table `automod_profile_holds`, **propriété du bot** (le backend ne l'écrit jamais). Table absente (bot pas encore déployé) -> liste vide.

**Auth :** guild_access (lecture, droits de gestion du serveur)
**Query :** `limit` (1..200, défaut 50), `offset` (défaut 0). Tri : `created_at` décroissant.

**Reponse :**

```json
{
  "holds": [
    {
      "user_id": "123456789012345678",
      "kind": "avatar",
      "categorie": "profil_avatar_nsfw",
      "case_id": "0b0f6b3e-…",
      "sanction_id": "5c1e9a77-…",
      "created_at": "2026-10-10T12:00:00+00:00",
      "timeout_until": "2026-10-10T12:30:00+00:00",
      "last_checked": null
    }
  ],
  "total": 1
}
```

`kind` : `avatar` \| `banner`. `categorie`, `case_id`, `sanction_id`, `timeout_until` et `last_checked` peuvent être `null`.

---

### `GET /guilds/{guild_id}/automod-ai/pending-approvals`

Sanctions qui attendent la validation d'un modérateur (`sanctions[<id>].require_approval`). Lit la table `automod_pending_approvals`, **propriété du bot**. Table absente (bot pas encore déployé) -> liste vide.

> **Le dashboard LISTE, il ne RÉSOUT jamais.** Il n'y a aucune route d'écriture. C'est le bot qui applique la sanction quand un modérateur clique sur la carte du salon d'alertes, avec les permissions Discord **de ce modérateur** (`ban_members` pour un bannissement, `kick_members` pour une expulsion, `moderate_members` sinon). Une décision prise avec le token du bot contournerait cette vérification, et le bot ignore les décisions attribuées à lui-même (carte « en attente » pour toujours). Une décision depuis le dashboard passerait par une tâche signée `moddy:tasks`, à coordonner avec le bot.

**Auth :** guild_access (lecture, droits de gestion du serveur)
**Query :** `status` (`pending`\|`approved`\|`rejected`\|`expired`, sans lui tout l'historique), `limit` (1..200, défaut 50), `offset` (défaut 0). Tri : `created_at` décroissant. Une demande expire après 48 h.

**Reponse :**

```json
{
  "approvals": [
    {
      "id": "42",
      "user_id": "123456789012345678",
      "status": "approved",
      "channel_id": "223456789012345678",
      "card_message_id": "323456789012345678",
      "categorie": "doxxing",
      "gravite": "haute",
      "actions": ["delete", "warn", "timeout"],
      "timeout_seconds": 60780,
      "message_deleted": true,
      "created_at": "2026-10-16T12:00:00+00:00",
      "expires_at": "2026-10-18T12:00:00+00:00",
      "resolved_at": "2026-10-16T12:05:00+00:00",
      "resolved_by": "987654321098765432",
      "result": {"applied": ["delete", "timeout"], "failed": {"warn": "hierarchy"}, "case_ref": "A7F2K9"}
    }
  ],
  "total": 1
}
```

`actions` : les sanctions **prévues**, en noms stockés (`delete`/`warn`/`timeout`/`kick`/`ban`, ordre canonique). `result` est `null` tant que la demande n'est pas traitée ; ensuite `applied` (ce qui a réellement eu lieu), `failed` (code de raison par action : `hierarchy`, `permission`, `absent`, `discord`, `unverified`, `case`) et `case_ref` (référence du dossier ouvert, `null` si aucun — un kick n'en ouvre pas). `channel_id` / `card_message_id` situent la carte (`null` avant qu'elle soit postée).

> **Contenu des messages : jamais exposé.** `payload` garde le texte du message supprimé, son contexte et ses pièces jointes ; le modérateur le lit sur la carte Discord, le dashboard n'a pas à le copier. La requête ne sélectionne que `payload->'bareme'`, `payload->'decision'` et `payload->'deleted'`.

---

### `GET` / `PUT /guilds/{guild_id}/modules/automod_ai/budget`

Soft cap quotidien d'appels IA (en « unités » ; un appel `mini` en coûte 4). Au-delà du cap, le bot **dégrade** le funnel (IA réservée aux cas flagrants) au lieu de s'arrêter. Stocké dans Redis : `automod:budget:cap:{guild_id}` (override) et `automod:budget:{guild_id}:{YYYYMMDD}` (consommation du jour).

**Auth :** staff — un admin de serveur ne relève pas son propre plafond.
**Body du `PUT` :** `{"cap": 500}` ou `{"cap": null}` pour restaurer le défaut.

**Reponse :**

```json
{
  "guild_id": "123456789",
  "cap": 500,
  "cap_overridden": true,
  "default_cap": 300,
  "used_today": 128,
  "day": "20260806"
}
```

> Les plafonds **durs** par type d'appel (`automod_decision`, `automod_decision_mini`, `automod_confirm`, `automod_rules_check`, `automod_image_ocr`, `automod_safesearch`, `automod_profile_safesearch`) vivent dans `quota_limits` / `quota_overrides` (scope `guild`, `-1` = illimité) et ne sont pas exposés ici. `automod_embed` n'est pas soumis à quota.

**Quotas ajoutés en 2026-09** (`quota_limits`, écrits par le bot) :

| Type | Utilisateur / jour | Serveur / jour | Global |
|---|---|---|---|
| `automod_image_ocr` | — | 300 | illimité |
| `automod_safesearch` | — | illimité | illimité |
| `automod_profile_safesearch` (2026-10, photos et bannières de membres) | — | illimité | illimité |
| `ocr_command` | 10 | 100 | illimité |

Le vrai plafond Google Vision n'est pas là : c'est une règle **mensuelle** du gateway, dont les compteurs Redis sont `ratelimit:google_vision:safe_search:rpmo:YYYYMM` et `ratelimit:google_vision:document_text:rpmo:YYYYMM` — mois calculé en **heure du Pacifique**, pas en UTC.

**Clés Redis de l'analyse d'images** (toutes écrites par le bot ; le backend n'y touche pas) :

| Clé | TTL | Contenu |
|---|---|---|
| `automod:img:{scam\|nsfw\|gore}:{phash}` | 30 j | Cache du résultat par image. **Contient le texte OCR de l'image** — à traiter comme le contenu d'un message, jamais à exposer. |
| `automod:img:xp:…` | 10 min | Suivi des cross-posts (même image postée sur plusieurs salons). |
| `automod:nsfw:share:{guild_id}:{jour}` | — | Part du budget SafeSearch consommée par le serveur. |
| `automod:label:hour:…` | — | Plafond horaire d'entrées dans la file d'étiquetage de l'équipe Moddy. |
| `automod:avatar:{asset}` / `automod:pseudo:…` / `automod:pseudo:allow:…` | 30 j | Verdicts des profils (images et noms jugés), partagés entre serveurs. |
| `automod:profile:allow:…` / `automod:profile:done:…` / `automod:profile:share:{guild_id}:{jour}` | 90 j / 7 j (24 h pour un nom) / 2 j | Exceptions accordées par appel, marqueur « déjà sanctionné », part du quota SafeSearch de profils. Bot seul. |

Tables de l'automod (file d'étiquetage, hash d'images, références et termes appris) : `docs/MODDY_DB.md` §25.

---

## Module — Social Notifications

Le module `social_notifications` poste une notification Discord dès qu'un compte social suivi (YouTube, Twitch, Bluesky, RSS ; Instagram réservé) publie du nouveau contenu. La détection est faite par le service `moddy-feeds`, auquel **seul le bot** parle. Le backend **ne touche jamais** les streams `feeds:*` ni la table `social_subscriptions` en écriture : il **délègue** chaque écriture au bot via une tâche sur `moddy:tasks`, puis attend le résultat publié par le bot sur le Pub/Sub `moddy:dashboard` (corrélé par `request_id`). La lecture des abonnements se fait directement sur la table partagée. Détails complets : `docs/SOCIAL_NOTIFICATIONS.md`.

La **config globale** du module (`enabled`, `default_message`, et l'état générique `state` — voir *État d'un module* plus haut) passe par le endpoint générique des modules (`PUT /guilds/{id}/modules/social_notifications`). Le bot y écrit aussi le marqueur `configured: true` (reconduit par le backend). Les **abonnements** ci-dessous sont une sous-ressource dédiée.

### `GET /guilds/{guild_id}/modules/social_notifications/subscriptions`

Liste les abonnements de la guilde. Query optionnelle `?platform=youtube|twitch|bluesky|rss|instagram`. Lecture directe de la table `social_subscriptions`.

**Reponse :**

```json
[
  {
    "id": 12,
    "guild_id": "123456789",
    "platform": "youtube",
    "target_id": "UCX6OQ3DkcsbYNE6H8uQQuVA",
    "identifier": "@mrbeast",
    "display_name": "MrBeast",
    "avatar_url": "https://...",
    "channel_id": "987654321",
    "message": null,
    "mention_role_ids": ["111", "222"],
    "poll_interval": 60,
    "enabled": true,
    "embed_color": null,
    "show_avatar": true,
    "show_media": true,
    "created_by": "555",
    "created_at": "2026-06-14T10:00:00Z",
    "updated_at": "2026-06-14T10:00:00Z"
  }
]
```

### `POST /guilds/{guild_id}/modules/social_notifications/subscriptions`

Crée (ou ré-active) un abonnement. Émet une tâche `social_subscribe` au bot, qui résout la cible via le service, calcule le `poll_interval` selon le premium de la guilde, écrit la table et émet la commande Redis. La réponse est le résultat **résolu** par le bot.

**Corps :**

```json
{
  "platform": "youtube",
  "identifier": "@mrbeast",
  "channel_id": 987654321,
  "message": "## <:youtube:…> Nouvelle vidéo !\n{author} a posté {title}\n{url}",
  "mention_role_ids": [111, 222],
  "embed_color": 16711680,
  "show_avatar": true,
  "show_media": true
}
```

- `message` ≤ 1500 car. Corps complet de la notification (heading Markdown inclus). `NULL` ⇒ le bot utilise le template par défaut de la plateforme. Placeholders : `{author}` `{title}` `{url}` (alias `{link}`) `{platform}` `{timestamp}` (unix epoch, ex. `<t:{timestamp}:R>`). Disponibilité des placeholders varie par plateforme — voir `docs/SOCIAL_NOTIFICATIONS.md`.
- `embed_color` : entier 24-bit (`#FF0000` → `16711680`). `NULL` = couleur de marque de la plateforme.
- `show_avatar` / `show_media` : exposer uniquement pour les plateformes qui les supportent.
- `channel_id` / `mention_role_ids` sont des snowflakes Discord.

**Reponse (succès) :**

```json
{
  "type": "social_subscribe_result", "request_id": "…", "guild_id": 123,
  "ok": true, "platform": "youtube", "target_id": "UCX6OQ3DkcsbYNE6H8uQQuVA",
  "display_name": "MrBeast", "avatar_url": "https://..."
}
```

### `PATCH /guilds/{guild_id}/modules/social_notifications/subscriptions/{platform}/{target_id}`

Modifie salon / rôles / message / pause d'un abonnement (DB only — la cible reste souscrite côté service). Émet une tâche `social_update`. Tous les champs sont optionnels ; seuls ceux fournis sont transmis.

**Corps :**

```json
{ "channel_id": 987654321, "message": "…", "mention_role_ids": [333], "enabled": false,
  "embed_color": null, "show_avatar": true, "show_media": false }
```

`enabled=false` met en pause (le dispatch ignore la ligne) sans désabonner la cible. `embed_color: null` réinitialise à la couleur de marque de la plateforme.

### `DELETE /guilds/{guild_id}/modules/social_notifications/subscriptions/{platform}/{target_id}`

Supprime un abonnement. Émet une tâche `social_remove` ; le bot supprime la ligne puis réconcilie la cible côté service (unsubscribe total si plus aucune guilde ne la suit, sinon recalcul du `poll_interval`).

### Codes d'erreur (abonnements)

La réponse du bot `{"ok": false, "error": "<code>"}` est mappée :

| Cas | HTTP | Détail |
|---|---|---|
| `guild_not_found` | `404` | — |
| `module_unavailable`, `twitch_not_configured`, `twitch_auth_failed`, `fetch_failed`, `bad_status`, `internal_error` | `502` | — |
| `limit_reached_free` | `422` | `{"error":"limit_reached_free","limit":1}` — quota 1 compte/plateforme dépassé |
| `limit_reached_premium` | `422` | `{"error":"limit_reached_premium","limit":5}` — quota 5 comptes/plateforme dépassé |
| autres (`unknown_platform`, `platform_disabled`, `channel_not_found`, `user_not_found`, `handle_not_found`, `unsafe_url`, `no_entries`, `missing_identifier`, `not_supported`, …) | `422` | — |
| Bot ne répond pas dans le délai | `504` | `bot_timeout` |
| Sanction globale : module pas encore configure, utilisateur agissant ou serveur **limite** | `403` | `new_module_blocked` (objet, cf. en-tete du document). Sur un module deja en place, ajouter un abonnement reste permis. |

---

## Module — Bot Customization

Le module `bot_customization` personnalise l'apparence de Moddy **dans une guilde** : pseudo, bio, avatar, bannière (premium) et style du pseudo (gratuit).

Le backend **n'écrit jamais** `guilds.data.modules.bot_customization` : les hashes d'avatar/bannière ne peuvent venir que de Discord. Chaque écriture est **déléguée** au bot via une tâche `bot_customization_update` sur `moddy:tasks`, dont le résultat revient sur `moddy:dashboard` (corrélé par `request_id`). Ces routes **masquent** les routes génériques des modules pour ce `module_id`. Détails complets : `docs/BOT_CUSTOMIZATION.md`.

| Champ | Condition |
|---|---|
| `nickname`, `bio`, `avatar_url`, `banner_url` | guilde premium |
| `style` | toujours |

Le gating premium fait ici est un **filtre UX** ; le bot re-vérifie. Réinitialiser un champ premium (`null`) reste permis sans premium.

### `GET /guilds/{guild_id}/modules/bot_customization`

État courant + tout ce qu'il faut au formulaire (aucun appel au bot).

**Reponse :**

```json
{
  "guild_id": "123456789",
  "config": {
    "nickname": "Guardian",
    "bio": "Le bot de notre serveur",
    "avatar_hash": "a_1c9e4f2b",
    "banner_hash": "b_77f2a91d",
    "avatar_source": "https://api.moddy.app/uploads/abc.png",
    "banner_source": null,
    "style": { "font_id": 7, "effect_id": 2, "colors": [16711680, 255] },
    "updated_at": "2026-08-08T14:31:07+00:00",
    "updated_by": "942386103000000000"
  },
  "avatar_url": "https://cdn.discordapp.com/guilds/123456789/users/<bot_id>/avatars/a_1c9e4f2b.gif",
  "banner_url": "https://cdn.discordapp.com/guilds/123456789/users/<bot_id>/banners/b_77f2a91d.png",
  "is_premium": true,
  "premium_fields_unlocked": true,
  "limits": {
    "nickname_max_length": 32,
    "bio_max_length": 137,
    "bio_attribution": "<a:Rocket:1535783839870353499> Powered by @**Moddy**",
    "image_max_bytes": 8388608,
    "image_content_types": ["image/png", "image/jpeg", "image/gif", "image/webp"],
    "font_ids": [3, 4, 6, 7, 8, 10, 12],
    "effect_ids": [2, 3, 4, 5],
    "gradient_effect_id": 2
  },
  "premium_fields": ["nickname", "bio", "avatar_url", "banner_url"]
}
```

- `config` = bloc stocké tel quel (`{}` si jamais personnalisé), `updated_by` exposé en **chaîne**.
- `avatar_url` / `banner_url` sont calculées depuis les hashes (`.gif` si le hash commence par `a_`), `null` sans hash. **Aucune image n'est stockée côté Moddy.**
- `bio_max_length` ne compte **que la partie serveur** : le bot ajoute lui-même `bio_attribution` en dernière ligne. Ne jamais l'envoyer dans `bio`.
- `is_premium` = statut premium réel du serveur. `premium_fields_unlocked` = si les champs de `premium_fields` sont réellement utilisables — peut être `true` sans premium réel via l'attribut guilde `BOT_CUSTOMIZATION` (dérogation limitée à ce module, voir `docs/BOT_CUSTOMIZATION.md` §1). C'est ce second champ qu'il faut lire pour décider d'afficher un verrou premium.

### `GET /guilds/{guild_id}/modules/bot_customization/schema`

Schéma JSON du corps accepté en écriture (masque le `/schema` générique, qui décrit la forme stockée avec les hashes — inutilisable pour un formulaire).

### `PUT` / `PATCH /guilds/{guild_id}/modules/bot_customization`

Applique la personnalisation. Les deux verbes sont identiques : **c'est la présence des clés qui fait foi**.

| Cas | Effet |
|---|---|
| clé absente | champ inchangé |
| clé à `null` | champ réinitialisé |
| clé avec valeur | champ appliqué |

**Corps :**

```json
{
  "nickname": "Guardian",
  "bio": "Le bot de notre serveur",
  "avatar_url": "https://api.moddy.app/uploads/abc.png",
  "banner_url": "https://api.moddy.app/uploads/def.png",
  "style": { "font_id": 7, "effect_id": 2, "colors": ["#FF0000", "#0000FF"] }
}
```

- `nickname` ≤ 32 car. — `bio` ≤ 137 car. (partie serveur seule).
- `style.colors` accepte des entiers 24-bit **ou** des `"#RRGGBB"` ; le backend normalise en entiers. `effect_id=2` (dégradé) exige exactement 2 couleurs, tout autre effet exactement 1.
- `avatar_url` / `banner_url` doivent être publiques et sans auth — utiliser `POST .../uploads` ci-dessous.
- Corps vide → `422 empty_update`.

**Reponse :** le résultat publié par le bot (`bot_customization_update_result`), avec les `avatar_hash` / `banner_hash` fraîchement renvoyés par Discord.

### `DELETE /guilds/{guild_id}/modules/bot_customization`

Reset complet : émet la tâche avec `nickname`, `bio`, `avatar_url`, `banner_url`, `style` tous à `null`. Masque le `DELETE` générique, qui supprimerait le bloc en base sans rien remettre à zéro côté Discord.

### `POST /guilds/{guild_id}/modules/bot_customization/uploads`

Héberge temporairement une image (avatar ou bannière) pour que le bot la télécharge. `multipart/form-data`, champ `file`. Premium requis.

**Reponse :**

```json
{ "url": "https://api.moddy.app/uploads/3f1a….png", "content_type": "image/png", "size": 104832, "expires_in": 900 }
```

- Types acceptés : `image/png`, `image/jpeg`, `image/gif`, `image/webp` → sinon `422 invalid_image_type`.
- Taille ≤ 8 Mio, vérifiée sur les octets réellement lus → sinon `422 image_too_large`.
- L'URL est publique et **expire** (15 min) : elle sert une seule fois, au téléchargement par le bot.

### `GET /uploads/{token}`

Sert l'image hébergée. **Public, sans authentification** (le bot n'a ni session ni `Authorization`). `404 upload_not_found` une fois expirée.

### Codes d'erreur (bot customization)

| Code | HTTP |
|---|---|
| `premium_required`, `missing_permissions` | `403` |
| `new_module_blocked` (sanction globale, module pas encore configure) | `403` |
| `guild_not_found` | `404` |
| `rate_limited` | `429` |
| `empty_update`, `nickname_too_long`, `bio_too_long`, `invalid_color`, `invalid_font`, `invalid_effect`, `gradient_needs_two_colors`, `effect_needs_color`, `invalid_image_type`, `image_too_large`, `invalid_config` | `422` |
| `image_download_failed`, `rejected_by_discord`, `discord_error`, `save_failed`, `internal_error` | `502` |
| `bot_timeout` (aucun résultat en 25 s) | `504` |

`premium_required` couvre aussi le cas d'une **sanction globale** : un serveur limite
ou suspendu, ou dont l'abonne l'est, n'est plus premium (« aucun abonnement actif,
meme paye ») — la remise a `null` d'un champ premium reste possible.

Le corps d'erreur est toujours `{"error": "<code>"}` — les codes sont aussi des clés i18n. (Exception : les blocages par sanction globale, dont `error` est un objet.) Sur `bot_timeout`, la tâche reste dans le stream et sera rejouée : **ne pas ré-émettre**, prévoir un simple message côté dashboard.

---

## Module — AltGuard

`altguard` retient chaque humain qui rejoint le serveur derrière une
vérification anti multi-comptes. Tout le parcours (panneau, consentement, jeton,
verdict, DM) est géré **par le bot** ; le backend ne gère que la config, via le
endpoint **générique** `GET/PUT/PATCH/DELETE /guilds/{id}/modules/altguard` — pas
de routeur dédié. Détails complets : `docs/ALTGUARD.md`.

**Structure stockée en DB** (`guilds.data.modules.altguard`) :

```json
{
  "channel_id": 111111111111111111,
  "unverified_role_id": 222222222222222222,
  "verified_role_id": 333333333333333333,
  "log_channel_id": 444444444444444444,
  "message_id": 1416000000000000000
}
```

| Champ | Type | Requis | Rôle |
|---|---|---|---|
| `channel_id` | int | ✅ | Salon de vérification — seul salon visible par le rôle non vérifié |
| `unverified_role_id` | int | ✅ | Donné au join, bloque l'accès |
| `verified_role_id` | int | ✅ | Donné quand la vérification passe |
| `log_channel_id` | int | — | Verdicts + décisions manuelles |
| `message_id` | int | — | Bookkeeping du bot (id du panneau posté). **Jamais géré à la main** |

`enabled` n'est **pas stocké** : il est calculé (`channel_id` + les deux rôles) et
ajouté en lecture seule dans les réponses `GET`/`PUT`. Ni le texte du panneau ni sa
langue ne sont configurables ici.

> **Langue.** Ce module n'a plus de langue à lui depuis 2026-08 : les textes suivent la langue du **serveur** (`GET/PUT /guilds/{id}/settings/language`). `panel_locale` a été supprimée : elle est retirée à la lecture comme avant écriture, et une écriture qui la porte encore n'est pas rejetée — elle est sans effet.

**Snowflakes en chaînes :** en lecture, `channel_id`, `unverified_role_id`,
`verified_role_id`, `log_channel_id` et `message_id` sont renvoyés en **string**
(un id de 19 chiffres déborde `Number` en JS). En écriture, les deux formes sont
acceptées.

### `PUT` / `PATCH /guilds/{guild_id}/modules/altguard`

**Validation (422) :** les deux rôles différents ; et,
quand Discord répond : salons = salons texte/annonces du serveur, rôles
existants, ni `@everyone` ni gérés par une intégration, **sous** le rôle le plus
haut du bot, et bot disposant de « Gérer les rôles ». Si Discord est injoignable,
la sauvegarde passe (le bot reste juge final).

Une config **incomplète** est acceptée (le dashboard sauvegarde au fil de l'eau) :
elle désactive simplement le gate et fait retirer le panneau par le bot.

**Reponse :** config + accusé du bot sous `_apply`

```json
{
  "channel_id": "111111111111111111",
  "unverified_role_id": "222222222222222222",
  "verified_role_id": "333333333333333333",
  "log_channel_id": "444444444444444444",
  "message_id": "1416000000000000000",
  "enabled": true,
  "_apply": {
    "type": "module_config_applied", "ok": true, "action": "updated",
    "enabled": true, "panel": "posted", "panel_message_id": "1416…",
    "permissions": {"updated": 12, "failed": 0, "skipped": 30}
  }
}
```

**À afficher côté dashboard :** `panel: "failed"` et `permissions.failed > 0`
sont les **seuls** signaux qu'il manque une permission au bot — sans eux la
sauvegarde a l'air réussie alors qu'elle ne l'est qu'à moitié.

| `_apply.error` | Sens |
|---|---|
| `unknown_module`, `no_database`, `invalid_config`, `config_unreadable`, `invalid_guild`, `internal_error` | Le bot a refusé/raté le reload (`ok: false`) |
| `hook_error` (champ à part) | Le côté Discord a planté ; la config reste stockée et chargée |
| `bot_timeout` | Pas d'accusé en 25 s. **La config est enregistrée** et la tâche reste dans le stream : ne pas ré-émettre |
| `task_transport_unavailable` | `TASK_STREAM_SECRET` absent/trop court. Config enregistrée, rien appliqué dans Discord |

### `DELETE /guilds/{guild_id}/modules/altguard`

Supprime la config et demande au bot de retirer le panneau (`action: "deleted"`).
Réponse standard + `_apply`. Le bot ne réécrit **rien** en base sur une suppression.

> **Limite connue :** une suppression qui arrive avec un cache bot froid
> (redémarrage entre les deux) ne peut rien nettoyer — la config est déjà vide,
> le bot ne sait plus quel `message_id` chercher. L'accusé renvoie
> `cleaned: false` et le panneau reste orphelin dans Discord.

---

## Module — Logs (logs serveur)

`logs` journalise les événements du serveur : **18 catégories, 163 événements**,
routés vers un ou plusieurs salons. Config stockée dans `guilds.data.modules.logs`,
lue/écrite par le endpoint **générique** `GET/PUT/PATCH /guilds/{id}/modules/logs`.
Trois routes s'y ajoutent (`app/routers/logs.py`) : `/catalog`, `/diagnostics` et
un `DELETE` qui écrit `{}`. Détails complets : `docs/LOGS.md`.

> Remplace l'ancien module `logging` (`GET`/`PATCH /guilds/{id}/logging`, clé
> `data.modules.logging`), **supprimé** du backend en 2026-08. Ces deux routes
> n'existent plus ; `data.modules.logging` n'est plus ni lu ni écrit ici.

**Structure stockée en DB** (`guilds.data.modules.logs`) :

```json
{
  "categories": {
    "server":   { "channel_ids": ["123456789012345678"], "disabled_events": ["user_kick"] },
    "messages": { "channel_ids": ["456789012345678901"], "disabled_events": [] }
  },
  "ignored_channel_ids": ["789012345678901234"],
  "ignored_role_ids": [],
  "ignore_bots": false,
  "attach_transcripts": true,
  "merge_duplicates": true
}
```

| Champ | Type | Défaut | Contrainte |
|---|---|---|---|
| `categories` | object | `{}` | Clés = ids du catalogue. Clé inconnue → 422 |
| `categories.<id>.channel_ids` | array de string | `[]` | **3 max**, dédupliqués (ordre conservé) |
| `categories.<id>.disabled_events` | array de string | `[]` | **Exclusions uniquement**. Nom hors catégorie → 422 |
| `ignored_channel_ids` | array de string | `[]` | **25 max** |
| `ignored_role_ids` | array de string | `[]` | **25 max** |
| `ignore_bots` | bool | `false` | |
| `attach_transcripts` | bool | `true` | `false` → les `.txt` sont retirés avant envoi |
| `merge_duplicates` | bool | `true` | Un log par *acte* au lieu d'un par événement |

**Snowflakes en chaînes** en base comme en réponse (les entiers envoyés sont
acceptés et convertis). `enabled` n'est **pas stocké** : il est calculé
(`any(cat.channel_ids)`) et ajouté en lecture seule aux réponses ; envoyé par un
client, il est ignoré.

**Trois règles qui ne se devinent pas :** seules les **exclusions** sont
persistées (un événement ajouté plus tard au registre démarre *activé*) ; une
catégorie sans salon est retirée à l'écriture *sauf* si elle porte des
`disabled_events` ; la **catégorie est l'unité de routage** (deux événements d'une
même catégorie ne peuvent pas viser deux salons différents).

Pas de gating premium sur ce module.

> **Langue.** Ce module n'a plus de langue à lui depuis 2026-08 : les textes suivent la langue du **serveur** (`GET/PUT /guilds/{id}/settings/language`). `locale` a été supprimée : elle est retirée à la lecture comme avant écriture, n'est plus validée, et une écriture qui la porte est sans effet.

### `PUT` / `PATCH /guilds/{guild_id}/modules/logs`

⚠️ **Remplacement complet de l'objet**, pour les deux verbes. Un corps
`{"ignore_bots": true}` efface les catégories : lire, muter, réécrire en entier.

**Validation (422) :** catégories et événements du catalogue, limites de listes,
et, quand Discord répond, pour chaque salon de destination —
il existe dans la guilde (**les fils sont acceptés**), c'est un salon
texte/annonces ou un fil, et le bot y a `view_channel`, `send_messages` (ou
`send_messages_in_threads` pour un fil) **et** `embed_links`. Si Discord est
injoignable, la sauvegarde passe (le bot reste juge final).

`manage_webhooks` n'est **pas** exigée : sans elle le bot dégrade sur
`channel.send` (perte du bucket de rate-limit dédié et du batching de 10 embeds).
Elle remonte comme avertissement sur `/diagnostics`.

**Réponse :** config stockée + `enabled`.

```json
{
  "categories": {"server": {"channel_ids": ["123456789012345678"], "disabled_events": ["user_kick"]}},
  "ignored_channel_ids": [], "ignored_role_ids": [],
  "ignore_bots": false, "attach_transcripts": true, "merge_duplicates": true,
  "enabled": true
}
```

**Actions :** écrit `data.modules.logs`, invalide `guild:{id}:config`, publie
`module_updated` (avec `module_id: "logs"`) sur `moddy:bot`. Pub/Sub best-effort :
si le bot est down le message est perdu, mais la config est en base et sera relue
à la prochaine lecture de la guilde — **ne pas réécrire**.

### `GET /guilds/{guild_id}/modules/logs/catalog`

Catalogue complet + limites + locales. **Source unique du dashboard** : il ne doit
pas en garder sa propre copie, sinon il dérive à chaque ajout d'événement.

```json
{
  "categories": {
    "server": {"events": ["ban_add", "ban_remove", "…"], "unimplemented": []},
    "moderation": {"events": ["…"], "unimplemented": ["case_delete", "…"]}
  },
  "category_count": 18,
  "event_count": 163,
  "locales": ["en-US", "fr", "es-ES", "pt-BR", "de"],
  "locale_keys": {
    "event": "modules.logs.events.{category}.{event}",
    "title": "modules.logs.titles.{category}.{event}"
  },
  "limits": {"channels_per_category": 3, "ignored_channels": 25, "ignored_roles": 25},
  "required_channel_permissions": ["view_channel", "send_messages", "embed_links"],
  "recommended_channel_permissions": ["manage_webhooks"]
}
```

Les **libellés** ne sont pas renvoyés : ils viennent des locales du bot, à
résoudre avec `locale_keys`. `unimplemented` liste les événements déclarés dont
aucune source n'émet aujourd'hui (9 dans `moderation`) — à griser, pas à masquer.

### `GET /guilds/{guild_id}/modules/logs/diagnostics`

État réel de chaque salon de destination de la config **actuellement en base**. À
afficher après une sauvegarde : les permissions peuvent disparaître *après* coup,
et `manage_webhooks` n'a jamais bloqué.

```json
{
  "guild_id": "123456789012345678",
  "enabled": true,
  "checked": true,
  "channels": [
    {
      "channel_id": "111111111111111111",
      "exists": true, "is_thread": false, "unsupported_type": false,
      "ok": true,
      "missing_permissions": [],
      "degraded_permissions": ["manage_webhooks"],
      "categories": ["server", "moderation"]
    }
  ]
}
```

`checked: false` = Discord n'a pas pu être interrogé (token absent, API
injoignable) : rien à conclure, ce n'est pas un diagnostic négatif.

### `DELETE /guilds/{guild_id}/modules/logs`

Désactive le module en écrivant `{}` dans `data.modules.logs` — **sans retirer la
clé**, contrairement au `DELETE` générique : côté bot une config vide *est* une
suppression, et c'est la forme qu'écrit `/config`.

```json
{"guild_id": "123…", "module_id": "logs", "status": "disabled", "config": {}, "enabled": false}
```

**Actions :** écrit `{}`, invalide le cache, publie `module_disabled` sur `moddy:bot`.

> **Webhooks orphelins :** délier un salon ne supprime pas le webhook `Moddy Logs`
> que le bot y avait créé — il devient inerte mais reste visible dans les
> intégrations du salon. Le backend n'en supprime aucun ; si le dashboard veut
> nettoyer, c'est à lui de le faire, et seulement pour le salon délié.

---

## Module — Tickets

`tickets` gère les panneaux de tickets (un message Discord porteur de boutons ou
d'un menu) et les salons de support qu'ils créent. Le module a **deux moitiés
d'état** : la **configuration** (`guilds.data.modules.tickets`, lue/écrite par le
endpoint générique) et l'**état vivant** (table `tickets`, propriété du bot,
**lecture seule** côté backend). Détails complets : `docs/TICKETS.md`.

**Structure stockée** (`guilds.data.modules.tickets`) :

```json
{
  "panels": [
    {
      "id": "p_a1b2c3",
      "name": "Support",
      "channel_id": "123456789012345678",
      "message_id": "987654321098765432",
      "title": "Besoin d'aide ?",
      "description": "Choisis une catégorie",
      "accent_color": 5793266,
      "style": "buttons",
      "placeholder": null,
      "enabled": true,
      "categories": [
        {
          "id": "c_d4e5f6",
          "name": "Support général",
          "emoji": "<:support:123456789012345678>",
          "description": "Une question, un souci",
          "button_style": "primary",
          "discord_category_id": "111111111111111111",
          "allowed_role_ids": [], "denied_role_ids": [], "ping_role_ids": ["222222222222222222"],
          "permissions": {"222222222222222222": ["view", "close", "staff_thread"]},
          "ping_staff_roles": true,
          "claim_enabled": true,
          "claim_lock": false,
          "buttons": null,
          "open_message": null, "close_message": null,
          "name_format": "ticket-{number}",
          "max_open_per_user": 1,
          "enabled": true
        }
      ]
    }
  ],
  "settings": {
    "log_channel_id": "333333333333333333",
    "transcripts_enabled": true,
    "transcript_retention_days": 0,
    "closure_detection_enabled": false,
    "rating_enabled": true
  },
  "enabled": true
}
```

| Champ | Type | Défaut | Contrainte |
|---|---|---|---|
| `panels[].id` | str | généré `p_` + 6 hex | **Stable** (voyage dans les `custom_id`). Doublon → 422 |
| `panels[].name` | str | — | **Requis**, ≤60. Vide → 422 (le bot supprimerait le panneau) |
| `panels[].channel_id` | str \| null | `null` | Salon texte/annonces du serveur. `null` = brouillon valide |
| `panels[].message_id` | str \| null | reconduit | **Écrit par le bot** — à round-tripper, jamais inventé |
| `panels[].title` / `description` | str \| null | `null` | ≤100 / ≤2000 |
| `panels[].accent_color` | int \| null | `null` | `0..0xFFFFFF` |
| `panels[].style` | str | `buttons` | `buttons` \| `select` |
| `panels[].placeholder` | str \| null | `null` | ≤150, style `select` uniquement |
| `panels[].enabled` | bool | `true` | |
| `categories[].id` | str | généré `c_` + 6 hex | **Stable** (référencé par `tickets.category_id`). Doublon → 422 |
| `categories[].name` | str | — | **Requis**, ≤60 |
| `categories[].emoji` | str \| null | `null` | ≤64 |
| `categories[].description` | str \| null | `null` | ≤100 (option du menu) |
| `categories[].button_style` | str | `primary` | `primary` \| `secondary` \| `success` \| `danger` |
| `categories[].discord_category_id` | str \| null | `null` | Doit être une **catégorie** Discord |
| `categories[].allowed_role_ids` | array de str | `[]` | `[]` = tout le monde |
| `categories[].denied_role_ids` | array de str | `[]` | Gagne toujours, même sur un admin |
| `categories[].ping_role_ids` | array de str | `[]` | Mentionnés à l'ouverture |
| `categories[].permissions` | object | `{}` | Clés = role_id **en chaîne**, valeurs parmi `view`, `close`, `claim`, `unclaim_others`, `staff_thread`, `rename`, `move`, `participants`, `stats`, `admin`. Inconnue → 422 |
| `categories[].ping_staff_roles` | bool | `true` | Mentionne aussi, à l'ouverture, les rôles qui ont `view` sur la catégorie |
| `categories[].claim_enabled` | bool | `true` | Prise en charge + pastille de couleur dans le nom du salon |
| `categories[].claim_lock` | bool | `false` | Claim ⇒ seuls claimeur, responsables, auteur et participants manuels **écrivent** ; les autres lisent |
| `categories[].buttons` | array de str \| null | `null` | `close`, `claim`, `escalate`, `staff_thread`, `participants`, `close_request`. Inconnu → 422. **`null` ≠ `[]`** (voir ci-dessous) |
| `categories[].open_message` | str \| null | `null` | ≤2000 — **le message entier** (titre + corps + footer) |
| `categories[].close_message` | str \| null | `null` | ≤2000 |
| `categories[].name_format` | str | `ticket-{number}` | ≤90 |
| `categories[].max_open_per_user` | int | `1` | `1..10` |
| `categories[].enabled` | bool | `true` | |
| `settings.log_channel_id` | str \| null | `null` | Salon texte du **journal des tickets** (fiche de fermeture + lien d'archive). Inconnu ou non texte → 422 |
| `settings.transcripts_enabled` | bool | `true` | Archiver la conversation à la fermeture |
| `settings.transcript_retention_days` | int | `0` | `0..3650`, `0` = illimité. **Purge faite par le bot** : l'abaisser supprime des conversations |
| `settings.closure_detection_enabled` | bool | `false` | Détection IA d'une conversation terminée (consomme du quota IA) |
| `settings.rating_enabled` | bool | `true` | Proposer un avis à la fermeture |

**Snowflakes** : entiers ou chaînes acceptés à l'écriture, **stockés en entiers**,
**renvoyés en chaînes**. `enabled` (racine) est **calculé** (au moins un panneau
`enabled`), jamais stocké : envoyé par un client, il est ignoré.

**`settings`** : toutes les clés sont optionnelles (une config écrite avant leur
existence se charge avec les défauts ci-dessus). Le bot accepte encore ces cinq
clés **à plat à la racine** ; le backend les remonte dans `settings` à la lecture
comme avant une écriture (`settings` gagne sur la clé plate) et **n'écrit plus que
la forme groupée**.

**Quotas** : 3 panneaux / 5 catégories par panneau en free, 10 / 15 en premium.
Plafonds Discord par-dessus : 15 catégories en style `buttons`, 25 en `select`.

> **Langue.** Les textes générés par le bot dans un ticket (panneaux, messages
> d'ouverture par défaut, cartes) suivent la langue du **serveur**
> (`GET/PUT /guilds/{id}/settings/language`) depuis 2026-08. `categories[].locale`
> a été supprimée : elle est retirée à la lecture comme avant écriture, n'est plus
> validée, et une écriture qui la porte est sans effet.

**`buttons` — trois cas non équivalents** : clé absente ou `null` → les défauts du
bot (`close`, `claim`, `escalate`, `staff_thread`, `participants`) ; `[]` → aucun
bouton, tout passe par les commandes `/ticket` ; une liste → exactement ces
boutons. L'ordre stocké est ignoré (c'est celui du bot qui rend), les doublons
sont retirés, un bouton inconnu part en 422.

**`open_message` est le message entier** : le bot n'ajoute plus ni titre
(`### Ticket #42`) ni ligne meta autour. Une ligne contenant uniquement `---` y
devient un vrai séparateur Components V2. `null` = le défaut **localisé** du bot :
à round-tripper tel quel, jamais à recopier — le dashboard qui veut le pré-remplir
lit les fichiers de locale, sinon les deux textes divergent au prochain wording.

### `GET /guilds/{guild_id}/modules/tickets`

Config stockée, snowflakes en chaînes, plus `enabled`.

### `PUT` / `PATCH /guilds/{guild_id}/modules/tickets`

⚠️ **Remplacement complet de l'objet**, pour les deux verbes : lire, muter,
réécrire en entier.

**Validation (422)** : schéma ci-dessus, puis quotas free/premium et — quand
Discord répond — le salon du panneau existe, est un salon texte/annonces et le bot
y a `view_channel` + `send_messages` + `embed_links` ; la `discord_category_id`
existe et est bien une catégorie. Discord injoignable → les contrôles Discord sont
sautés (le bot reste juge final), les quotas restent appliqués.

**409** : une sauvegarde des tickets est déjà en vol pour ce serveur. Le bot
réécrit tout le nœud `modules.tickets` après avoir republié les panneaux
(last-writer-wins) : deux sauvegardes concurrentes s'écrasent, donc le backend
n'en laisse passer qu'une à la fois (verrou Redis, TTL 45 s). À retenter dans
quelques secondes.

**Actions** : écrit `data.modules.tickets`, invalide `guild:{id}:config`, pousse
une tâche **signée** `update_panel` sur `moddy:tasks` (payload
`{module_id: "tickets", action: "updated", request_id}` — jamais de valeurs de
config, le bot relit la base), attend l'accusé `module_config_applied` sur
`moddy:dashboard` (25 s) et le renvoie sous `_apply`.

**Réponse** : config + `enabled` + `_apply`.

```json
{
  "panels": [ "…" ],
  "enabled": true,
  "_apply": {
    "type": "module_config_applied", "ok": true, "action": "updated",
    "enabled": true, "panels": 2, "panels_posted": 2, "panels_failed": 0
  }
}
```

> **`_apply.panels_failed > 0` doit être affiché à l'admin** : la sauvegarde est
> enregistrée mais le panneau n'est pas visible (cause n°1 : le bot n'a pas
> *Envoyer des messages* dans le salon, permission perdue après la sauvegarde).
> `_apply.ok: false` + `error` = le bot n'a pas rechargé.
> `_apply.error: "bot_timeout"` = pas d'accusé dans les 25 s ; la tâche reste dans
> le stream et sera exécutée au redémarrage du bot — **ne pas réécrire**.

### `DELETE /guilds/{guild_id}/modules/tickets`

Retire `data.modules.tickets` et demande au bot de retirer **tous** les messages
de panneau (`action: "deleted"`). Réponse : `{guild_id, module_id, status, _apply}`.

> Supprimer la config **ne ferme pas** les tickets ouverts et ne supprime aucun
> salon : les lignes de la table `tickets` restent.

### `GET /guilds/{guild_id}/modules/tickets/limits`

Quotas applicables **et** consommation actuelle, pour griser « Ajouter un
panneau / une catégorie » avant l'envoi.

```json
{
  "guild_id": "123456789012345678",
  "premium": false,
  "enabled": true,
  "max_panels": 3,
  "max_categories_per_panel": 5,
  "discord_max_categories_per_panel": {"buttons": 15, "select": 25},
  "panels": 2,
  "categories": {"p_a1b2c3": 4, "p_9f8e7d": 1}
}
```

### `GET /guilds/{guild_id}/tickets`

Tickets qui existent réellement, les plus récents d'abord (par `number`).
**Lecture seule** — la table appartient au bot.

Query : `status` (`open`\|`closed`), `panel_id`, `category_id`, `owner_id`,
`limit` (1..200, défaut 50), `offset`.

```json
{
  "tickets": [
    {
      "id": 42,
      "guild_id": "123456789012345678",
      "channel_id": "444444444444444444",
      "panel_id": "p_a1b2c3", "category_id": "c_d4e5f6",
      "number": 42,
      "owner_id": "555555555555555555",
      "status": "open",
      "escalated": false,
      "claimed_by": "666666666666666666", "claimed_at": "2026-08-23T10:05:00Z",
      "pre_escalation_claim": null, "escalation_mute": false,
      "staff_thread_id": null,
      "participants": [], "participant_roles": [],
      "close_requested_by": null, "close_request_reason": null,
      "opened_at": "2026-08-23T10:00:00Z",
      "closed_at": null, "closed_by": null, "close_reason": null,
      "category": {"name": "Support général", "panel_id": "p_a1b2c3", "panel_name": "Support"}
    }
  ],
  "total": 1, "limit": 50, "offset": 0
}
```

`category: null` = la catégorie a disparu de la config (ticket **orphelin**).
`number` est le compteur par serveur — c'est ce que les humains citent.

`claimed_by` = l'agent qui s'en occupe maintenant (`null` = non pris en charge) ;
`pre_escalation_claim` = le claim mis de côté pendant une escalade. Les deux ne
sont **jamais** renseignés en même temps. La pastille de couleur du nom du salon
(`🔴🟢🟣⚫`) est dérivée de cet état côté bot, jamais stockée : ne pas la parser.

> Ces quatre champs sont ajoutés à la table par le bot à son démarrage. Si le
> backend tourne avant lui, ils sont servis à `null` / `false` (et
> `stats.claimed` à `0`) plutôt que de faire échouer la route — l'état réel d'une
> base non migrée. **Déployer le bot en premier** pour les voir.

### `GET /guilds/{guild_id}/tickets/stats`

Compteurs du serveur + volume par catégorie sur `days` jours (1..365, défaut 30).

```json
{
  "guild_id": "123456789012345678",
  "total": 128, "open": 12, "closed": 116, "escalated": 3, "close_requested": 1,
  "claimed": 5,
  "avg_resolution_seconds": 7412.5,
  "window_days": 30,
  "by_category": [
    {"panel_id": "p_a1b2c3", "category_id": "c_d4e5f6", "total": 61,
     "category": {"name": "Support général", "panel_id": "p_a1b2c3", "panel_name": "Support"}}
  ]
}
```

`claimed` compte les tickets **ouverts** actuellement pris en charge.
`avg_resolution_seconds` est `null` tant qu'aucun ticket n'a été fermé. `closed`
compte des salons qui **existent toujours** dans Discord : fermer ne supprime pas
le salon.

### `GET /guilds/{guild_id}/tickets/orphans`

Tickets **ouverts** dont la catégorie n'existe plus dans la config (`limit`
1..200, défaut 100). Supprimer une catégorie ne ferme pas ses tickets : le bot
répond « catégorie disparue » à toute action tant qu'ils n'ont pas été déplacés.
À proposer dans l'UI **avant** toute suppression de catégorie.

```json
{"guild_id": "123…", "tickets": [ "…" ], "count": 2}
```

### `GET /guilds/{guild_id}/tickets/transcripts`

Archives des tickets fermés, les plus récemment fermées d'abord. **Lecture
seule** — les tables appartiennent au bot. Une ligne par **fermeture** : un
ticket rouvert puis refermé apparaît deux fois.

Query : `category_id`, `owner_id`, `staff_id` (l'agent du ticket : celui qui l'a
pris en charge, sinon celui qui l'a fermé), `ticket_number`, `limit` (1..100,
défaut 25), `offset`.

```json
{
  "guild_id": "123456789012345678",
  "settings": {"transcripts_enabled": true, "transcript_retention_days": 0, "rating_enabled": true},
  "transcripts": [
    {
      "key": "3f6f1f2e-6c7a-4a1d-9b0e-7c0b5d2a1e44",
      "guild_id": "123456789012345678",
      "channel_id": "444444444444444444",
      "ticket_number": 42,
      "panel_id": "p_a1b2c3", "category_id": "c_d4e5f6",
      "category_name": "Support général",
      "category": {"name": "Support général", "panel_id": "p_a1b2c3", "panel_name": "Support"},
      "owner_id": "555555555555555555",
      "participants": ["555555555555555555"],
      "claimed_by": "666666666666666666", "closed_by": "666666666666666666",
      "close_reason": "résolu",
      "opened_at": "2026-09-01T10:00:00Z", "closed_at": "2026-09-01T11:02:00Z",
      "message_count": 31, "truncated": false, "payload_size": 1584,
      "speakers": [
        {"author_id": "555555555555555555", "username": "membre",
         "display_name": "Membre", "avatar_url": null, "is_bot": false}
      ],
      "rating": {"score": 4, "score_key": "good", "comment": "rapide",
                 "created_at": "2026-09-01T11:05:00Z"}
    }
  ],
  "total": 1, "limit": 25, "offset": 0
}
```

`settings` est servi avec la liste pour qu'un **vide s'explique** : archives
coupées, ou rétention déjà passée. `category_name` est un **instantané** pris à
la fermeture ; `category` est la catégorie actuelle de la config, `null` si elle
n'existe plus. `truncated: true` = plus de 20 000 messages, seuls les plus
récents ont été gardés (à afficher, le début est perdu). `payload_size` est la
taille **décompressée**. `speakers` et `rating` sont joints ici : un listing
répond « qui a parlé, quelle note » **sans décompresser un octet**.

Le **corps** d'une archive se lit sur `GET /transcripts/{key}`.

### `GET /transcripts/{key}`

Une archive complète : métadonnées, auteurs, conversation, note. Route **hors
`/guilds`** : le bot donne ce lien au salon de journal (l'équipe) **et** au DM de
fermeture (l'auteur du ticket).

**Autorisation** : l'auteur du ticket (`owner_id`), ou l'équipe du serveur —
équipe Moddy, administrateur du serveur (session), ou membre dont un rôle est
administrateur Discord ou porte une permission de tickets dans la config. Tout le
reste est un **404**, identique à celui d'une clé inconnue ou mal formée :
confirmer qu'une clé existe est déjà une fuite. La `key` est le seul élément
secret du lien — à traiter comme sensible au partage.

```json
{
  "key": "3f6f1f2e-6c7a-4a1d-9b0e-7c0b5d2a1e44",
  "guild_id": "123456789012345678", "channel_id": "444444444444444444",
  "ticket_number": 42, "panel_id": "p_a1b2c3", "category_id": "c_d4e5f6",
  "category_name": "Support général",
  "owner_id": "555555555555555555", "participants": ["555555555555555555"],
  "claimed_by": "666666666666666666", "closed_by": "666666666666666666",
  "close_reason": "résolu",
  "opened_at": "2026-09-01T10:00:00Z", "closed_at": "2026-09-01T11:02:00Z",
  "message_count": 31, "truncated": false, "payload_size": 1584,
  "viewer": {"is_staff": false, "is_owner": true},
  "authors": [
    {"author_id": "555555555555555555", "username": "membre",
     "display_name": "Membre", "avatar_url": null, "is_bot": false}
  ],
  "version": 1,
  "messages": [
    {
      "id": "1234567890123456789",
      "author_id": "555555555555555555",
      "created_at": "2026-09-01T10:00:04Z",
      "content": "bonjour", "edited_at": null,
      "attachments": [{"filename": "capture.png", "url": "https://cdn.discordapp.com/…",
                       "size": 20481, "content_type": "image/png"}],
      "embeds": [], "reactions": [{"emoji": "👍", "count": 2}],
      "reply_to": null, "system_type": null
    }
  ],
  "has_staff_thread": true,
  "staff_thread_withheld": true,
  "rating": {"score": 4, "score_key": "good", "comment": "rapide", "trigger": "dm_button",
             "rated_staff_id": "666666666666666666", "rated_by": "555555555555555555",
             "ticket_number": 42, "category_id": "c_d4e5f6", "category_name": "Support général",
             "channel_id": "444444444444444444",
             "transcript_key": "3f6f1f2e-6c7a-4a1d-9b0e-7c0b5d2a1e44",
             "created_at": "2026-09-01T11:05:00Z"}
}
```

> ⚠️ **`staff_thread` est réservé à l'équipe.** Il n'est présent que si
> `viewer.is_staff` ; pour l'auteur du ticket la clé est **absente** et seul
> `staff_thread_withheld: true` dit qu'il en existait un. Le fusionner dans
> `messages` livrerait à un membre la conversation que l'équipe a eue à son sujet.

`messages` est ordonné du plus ancien au plus récent. `authors` est un
**instantané** pris à la fermeture : à rendre tel quel, pas à relire chez
Discord. Les pièces jointes sont des **références** — l'URL est le CDN de
Discord, elle expire et personne ne la re-signe.

**422** : l'archive existe et l'appelant a le droit de la lire, mais son corps
n'est pas rendable (codec inconnu, version de schéma plus récente que ce backend,
données corrompues). Pas un 404 : ce n'est pas un problème de droits.

### `GET /guilds/{guild_id}/tickets/ratings`

Notes laissées par les auteurs de tickets, les plus récentes d'abord.

Query : `rated_staff_id`, `category_id`, `trigger` (`close_request` \|
`self_close` \| `dm_button`), `max_score` (1..5 — `2` sert la vue des tickets mal
vécus), `days` (1..365), `limit` (1..200, défaut 50), `offset`.

```json
{
  "guild_id": "123456789012345678",
  "ratings": [
    {
      "id": 12, "ticket_number": 42,
      "category_id": "c_d4e5f6", "category_name": "Support général",
      "channel_id": "444444444444444444",
      "transcript_key": "3f6f1f2e-6c7a-4a1d-9b0e-7c0b5d2a1e44",
      "rated_staff_id": "666666666666666666", "rated_by": "555555555555555555",
      "score": 4, "score_key": "good", "comment": "rapide",
      "trigger": "dm_button", "created_at": "2026-09-01T11:05:00Z"
    }
  ],
  "total": 1, "limit": 50, "offset": 0
}
```

**Rendre l'appréciation, pas `n/5`** : la personne n'a jamais vu de chiffre, la
fenêtre du bot propose cinq appréciations. `score_key`
(`very_bad`/`poor`/`fair`/`good`/`excellent`) est là pour que le dashboard rende
l'adjectif depuis **ses** traductions — le texte du bot est localisé dans cinq
langues et s'améliore avec le produit.

`rated_staff_id: null` = « personne en particulier », une réponse réelle et non
une donnée manquante. `transcript_key: null` = l'archive a été purgée par la
rétention (la note lui survit).

### `GET /guilds/{guild_id}/tickets/ratings/summary`

Agrégats sur `days` jours (1..365, défaut 30) — les mêmes que `/ticket stats`
dans Discord.

```json
{
  "guild_id": "123456789012345678",
  "window_days": 30,
  "score_keys": {"1": "very_bad", "2": "poor", "3": "fair", "4": "good", "5": "excellent"},
  "guild": {"ratings": 37, "average": 4.24, "negative": 3,
            "distribution": {"1": 1, "2": 2, "3": 4, "4": 12, "5": 18}},
  "by_staff": [
    {"staff_id": "666666666666666666", "ratings": 21, "average": 4.4,
     "negative": 1, "handled": 34, "low_sample": false},
    {"staff_id": "777777777777777777", "ratings": 0, "average": null,
     "negative": 0, "handled": 6, "low_sample": true}
  ]
}
```

`guild` **garde** les notes sans agent désigné ; `by_staff` les **exclut** (ce
n'est pas un agent) et se classe **par volume, jamais par moyenne** — un unique
5/5 ne doit pas devancer cinquante tickets. `low_sample: true` (moins de 3 avis)
est à signaler plutôt qu'à classer. `negative` compte les notes ≤ 2.

`handled` vient des **archives**, pas de la table `tickets` : un ticket fermé
dont le salon a été rangé compte quand même dans le travail de son agent — d'où
des agents à `ratings: 0` et `handled > 0`, qu'il ne faut pas masquer.

---

## Module — Member Applications (candidatures)

`member_applications` publie chaque candidature d'adhésion dans un salon de
l'équipe (carte + boutons). Config via le endpoint **générique**
`GET/PUT/PATCH/DELETE /guilds/{id}/modules/member_applications` ; lectures de la
table `member_applications` (propriété du bot) en **lecture seule**. Détails
complets : `docs/MEMBER_APPLICATIONS.md`.

```json
{
  "enabled": true,
  "channel_id": "123456789012345678",
  "ping_role_ids": ["111111111111111111"],
  "reviewer_role_ids": ["222222222222222222"],
  "rejection_reasons": ["Compte trop récent", "Réponses incomplètes"]
}
```

**Validation (422) :** `channel_id` obligatoire si `enabled` ; 5 `ping_role_ids`,
10 `reviewer_role_ids`, 10 `rejection_reasons` de 100 caractères max (ni vides
ni en double) ; si activé et Discord joignable : salon texte/annonces où le bot
voit et écrit, rôles existants (pas `@everyone`), bot avec « Expulser des
membres ». Écriture → `module_updated` sur `moddy:bot`. `DELETE` écrit `{}`.

| Méthode | Route | Rôle |
|---|---|---|
| `GET` | `/guilds/{guild_id}/modules/member_applications/applications?status=&user_id=&limit=50&offset=0` | Candidatures paginées (`status=SUBMITTED` = en attente), réponses du formulaire comprises |
| `GET` | `/guilds/{guild_id}/modules/member_applications/applications/{request_id}` | Une candidature (404 hors du serveur) |
| `GET` | `/guilds/{guild_id}/modules/member_applications/stats` | Totaux par statut / origine, décisions par modérateur |
| `GET` | `/guilds/{guild_id}/modules/member_applications/diagnostics` | Feature `MEMBER_VERIFICATION_MANUAL_APPROVAL`, `kick_members`, salon |

Aucune route n'accepte ni ne refuse : une décision prise avec le token du bot
laisserait la carte « en attente » pour toujours (voir la doc dédiée).

---

## Module — Bump Reminder (rappels de bump)

`bump_reminder` rappelle dans un salon quand le serveur peut de nouveau être
bumpé sur un annuaire (DISBOARD, DiscordL…). Config via le endpoint
**générique** `GET/PUT/PATCH/DELETE /guilds/{id}/modules/bump_reminder` ; lecture
de la table `bump_reminders` (propriété du bot) en **lecture seule**. Détails
complets : `docs/BUMP_REMINDER.md`.

```json
{
  "version": 1,
  "reminders": [
    { "id": "br_a1b2c3d4", "bot": "disboard", "channel_id": "123456789012345678",
      "role_ids": [], "ping_mode": "button", "interval": 7200, "enabled": true }
  ]
}
```

**Validation (422) :** annuaire connu, `channel_id` obligatoire, `interval`
300–86 400 s (défaut = délai de l'annuaire), 5 rôles, `ping_mode` dans
`auto`/`button`/`never`, `id` unique (`br_` + 8 hex, **généré** si absent,
jamais modifié), pas deux entrées même annuaire + même salon, **1 rappel par
annuaire en gratuit, 3 en premium** ; entrées actives : salon postable et rôles
existants. Écriture → `module_updated` sur `moddy:bot` (le bot purge les lignes
des annuaires retirés). `DELETE` écrit `{}`. `enabled` de module calculé.

| Méthode | Route | Rôle |
|---|---|---|
| `GET` | `/guilds/{guild_id}/modules/bump_reminder/catalog` | Annuaires, bornes, quota applicable et consommation |
| `GET` | `/guilds/{guild_id}/modules/bump_reminder/state` | Prochain rappel par annuaire (`scheduled` / `due` / `sent` / `never_bumped`) |
| `GET` | `/guilds/{guild_id}/modules/bump_reminder/diagnostics` | Salons, permissions, rôles non notifiables |

---

## Cases (moderation)

Schéma unifié `cases`/`case_sanctions`/`case_events`/`case_appeals`, partagé avec
le bot. **Lecture** en SQL direct ; **écriture** directe en base pour les cases
globales/réseau (référence unique, event `sanction_added`, recalcul de statut
réimplémentés). Les cases `guild` sont éditables (raison/statut/notes en direct DB)
mais leurs **sanctions** sont déléguées au bot via `moddy:tasks`. Détails :
`docs/MODERATION_CASES.md` (§4.2). **Note :** `case_type = platform` et
`sanction_action = kick` sont retirés du flux actif (lecture d'historique seulement).

**Les lectures restent accessibles à un utilisateur suspendu** (son périmètre
habituel : ses propres cases et celles de ses serveurs) — c'est l'équivalent du
`/mycases` que le bot laisse ouvert pour contester une sanction. Les écritures
restent réservées au staff modérateur.

### `GET /cases/meta`

Métadonnées pour construire les formulaires côté dashboard (source unique alignée
sur le bot). **Auth : utilisateur connecté.**

**Réponse :**
- `case_type_actions` : map `case_type → [actions autorisées]` (`global` → `warn`,
  `restrict`, `ban` ; `network` → `warn`, `mute`, `ban` ; etc.)
- `temporary_actions` : actions acceptant un `expires_at` (`ban`, `mute`, `restrict`)
- `writable_case_types` : types dont les sanctions s'écrivent en direct DB (`global`, `network`)
- `legacy` : valeurs encore dans les ENUM Postgres mais retirées du flux actif
  (`case_type: ["platform"]`, `sanction_action: ["kick"]`) — à afficher en lecture
  seule pour l'historique, à **exclure** des pickers de création/édition
- `enums` : toutes les valeurs d'enum, historique inclus (`case_type`, `subject_type`,
  `scope_type`, `sanction_action`, `sanction_status`, `case_status`, `event_type`,
  `appeal_route`, `appeal_status`)

> Le front doit construire ses pickers à partir de cet endpoint plutôt que de coder
> les listes en dur : ainsi backend, bot et dashboard restent alignés.

---

### `GET /cases`

Recherche filtrée + paginée. **Auth : utilisateur connecté.**

- **Staff** : voit toutes les cases, filtres libres.
- **Utilisateur normal** : périmètre restreint automatiquement aux cases qui le
  concernent (sujet = lui) et à celles des serveurs qu'il administre. Les filtres
  s'appliquent à l'intérieur de ce périmètre.

**Query params (tous optionnels) :**

| Param | Type | Description |
|---|---|---|
| `subject_type` | enum | `discord_user` / `discord_guild` / `moddy_user` / `external` |
| `subject_id` | string | ID (TEXT) du sujet visé |
| `scope_type` | enum | `discord_guild` / `network` / `platform` / `external_service` |
| `scope_id` | string | ID du scope (ex: guild_id) |
| `type` | enum | `global` / `network` / `guild` / `platform` / `external` |
| `status` | enum | `open` / `closed` |
| `action` | enum | `warn`/`mute`/`ban`/`kick`/`restrict`/`revoke_access` (au moins une sanction avec cette action) |
| `issuer_type` | string | Type d'émetteur |
| `issuer_id` | string | ID de l'émetteur |
| `group_id` | uuid | Affaire liée (plusieurs cases) |
| `since` / `until` | datetime ISO | Bornes sur `created_at` |
| `q` | string, 1–200 | Recherche texte libre (insensible à la casse) sur la `reference` publique OU un sous-texte de `reason` |
| `limit` | int | 1–100, défaut 50 |
| `offset` | int | Défaut 0 |

Exemples : `?scope_type=discord_guild&scope_id=123` (cases d'un serveur),
`?subject_type=discord_user&subject_id=456` (cases d'un membre), `?type=global`,
`?q=A7F2K9` (retrouve la case par sa référence publique), `?q=spam` (cases dont
la raison contient "spam").

**Réponse :** array de cases. Chaque case inclut `actions` (array des actions de
ses sanctions) et `has_active` (bool).

```json
[
  {
    "id": "3f9c...-uuid", "reference": "A7F2K9", "type": "global",
    "subject_type": "discord_user", "subject_id": "123456789",
    "issuer_type": "moddy_staff", "issuer_id": "987654321",
    "scope_type": "platform", "scope_id": null,
    "reason": "Spam massif", "status": "open", "status_locked": false,
    "group_id": null, "created_at": "2026-07-01T00:00:00+00:00",
    "updated_at": "2026-07-01T00:00:00+00:00",
    "actions": ["ban"], "has_active": true
  }
]
```

---

### `GET /cases/{identifier}`

Détail complet d'une case par sa **référence publique** (6 car.) ou son **UUID**.
Renvoie le dossier + `sanctions` + `events` (timeline) + `appeals`.

**Auth :** utilisateur connecté (staff, ou sujet du case, ou admin du serveur scopé).
Un utilisateur qui consulte uniquement SON propre case ne reçoit pas les
commentaires/notes ni les champs internes des appels. Case hors périmètre → **404**.

**Path params :**

| Param | Type | Description |
|---|---|---|
| `identifier` | string | Référence 6 car. (ex: `A7F2K9`) ou UUID |

---

### `GET /cases/{identifier}/evidence`

Preuves **affichables** d'une case (projection alignée sur le bot). **Auth :** même
visibilité que `GET /cases/{identifier}`.

Renvoie les `case_events` de `type='evidence'` portant soit une `payload.url`,
soit `payload.kind == "message_link"` (les events d'évidence internes — contexte
automod sans ces clés — sont exclus : ils restent dans la timeline via
`GET /cases/{id}`).

**Réponse :** array, deux formes selon `kind` :

- Pièce jointe classique (`image`/`video`/`evidence`) : `{ event_id, created_at,
  author_type, author_id, url, kind, media }`. `media=true` si l'URL finit par une
  extension média (`.png/.jpg/.jpeg/.gif/.webp/.mp4/.webm/.mov`) → à afficher en
  galerie ; sinon lien cliquable préfixé par `kind`.
- Lien de message (`kind: "message_link"`) — snapshot figé au moment de l'ajout,
  jamais mis à jour ensuite (le message a pu être édité/supprimé depuis) :
  `{ event_id, created_at, author_type, author_id, kind: "message_link", jump_url,
  channel_id, message_id, content, message_author_id, message_author_name,
  attachments: string[], message_created_at }`. `author_id`/`author_type` =
  modérateur qui a ajouté la preuve ; `message_author_id`/`message_author_name` =
  auteur du message cité. `content` peut être `""`. `message_created_at` = epoch
  seconds de création du message d'origine (≠ `created_at`, qui est l'ajout de la
  preuve). `attachments` = URLs CDN Discord brutes, peuvent expirer.

---

### `POST /cases`

Crée une case **globale ou réseau** + sa première sanction. **Auth : staff avec
permission de modération.**

**Body :** `{ case_type: "global"|"network", subject_type, subject_id, scope_type,
scope_id?, reason, action, expires_at?, note?, group_id? }`

**Validation `action` (alignée sur le bot, cf. `GET /cases/meta`) :**
- `action` doit appartenir à `case_type_actions[case_type]` (ex. `global` → seulement
  `warn`/`restrict`/`ban`) — sinon **422**.
- `expires_at` n'est accepté que pour `ban`/`mute`/`restrict` (actions temporisables) —
  sinon **422**.

**Réponse :** `201` — le case complet (dossier + `sanctions` + `events`).

---

### `PATCH /cases/{identifier}`

Modifie la `reason` et/ou le `status` d'une case (`global`, `network` **ou `guild`** —
l'édition n'a aucun effet Discord). Fixer un `status` **verrouille** la case
(`status_locked`, plus de recalcul auto). **Auth : staff mod.** Body :
`{ reason?, status? }`. Réponse : le case complet.

### `POST /cases/{identifier}/sanctions`

Ajoute une sanction (rouvre le case si nécessaire). **Auth : staff mod.**
Body : `{ action, expires_at?, note? }`. Même validation `action`×`type` que
`POST /cases` (selon le `type` de la case existante).
- Cases `global`/`network` : écriture directe, réponse `201` (case complet).
- Cases `guild` : **déléguée au bot** (il applique le ban/timeout + DM). Réponse `201`
  (case complet renvoyé par le bot). Erreurs : `504 bot_timeout` si le bot ne répond
  pas, `502` si l'action Discord échoue. Voir `docs/MODERATION_CASES.md` §4.2.

### `POST /cases/{identifier}/sanctions/{sanction_id}/revoke`

Révoque une sanction ; le statut du case est recalculé automatiquement.
**Auth : staff mod.** Body : `{ note? }`. Réponse : le case complet. Cases `guild` :
**déléguée au bot** (unban / retrait timeout), mêmes codes d'erreur que l'ajout.

### `POST /cases/{identifier}/notes`

Ajoute un commentaire à la timeline (interne, sans effet Discord ; `global`/`network`/`guild`).
**Auth : staff mod.** Body : `{ content }`.
Réponse `201` : le case complet.

---

## Violations (sanctions globales)

Projection en **lecture seule** de `cases` + `case_sanctions` + `case_enforcements`,
filtrée sur `type = 'global'` et groupée par `cases.group_id` : une infraction =
plusieurs cases partageant un groupe (l'utilisateur ET ses serveurs, par exemple).
C'est ce qui alimente moddy.app/violations. Rien ne s'écrit ici (les sanctions se
posent via `POST /cases` ou le bot).

**Auth : session** — accessible même à un compte **suspendu** : il doit pouvoir
consulter ce qu'on lui reproche. Un non-staff ne voit que ses propres infractions
et celles des serveurs qu'il administre ; le staff voit tout.

Niveaux : `none` < `warn` < `limited` (`restrict`) < `suspended` (`ban`).
Effets et blocages : `docs/GLOBAL_SANCTIONS.md`.

### `GET /violations`

Query : `subject_type` (`discord_user`|`discord_guild`), `subject_id`,
`level` (`warn`|`restrict`|`ban`), `limit` (≤100), `offset`.

```json
[
  {
    "group_id": "0e5f6b0a-…",
    "grouped": true,
    "level": "suspended",
    "actions": ["ban", "restrict"],
    "active_actions": ["ban"],
    "active": true,
    "reason": "Coordinated raid",
    "case_count": 2,
    "references": ["A7F2K9", "B8G3L2"],
    "subjects": [
      {"subject_type": "discord_guild", "subject_id": "222"},
      {"subject_type": "discord_user", "subject_id": "111"}
    ],
    "created_at": "2026-08-10T12:00:00Z",
    "updated_at": "2026-08-10T12:00:00Z",
    "enforcement": {
      "group_id": "0e5f6b0a-…",
      "level": "suspended",
      "status": "pending",
      "deadline": "2026-08-12T12:00:00Z",
      "premium": true,
      "notified": true,
      "halted_by": null,
      "halted_reason": null,
      "halted_at": null,
      "executed_at": null
    }
  }
]
```

`grouped: false` = ancienne case globale sans `group_id` : le `group_id` renvoyé est
alors l'UUID de la case. `enforcement` vaut `null` pour un `warn` (pas de compte à
rebours) et tant que la table `case_enforcements` n'existe pas.
`status` ∈ `pending` | `halted` | `executed` | `cancelled`.

### `GET /violations/status`

Query : `guild_id` (optionnel, doit être un serveur de l'utilisateur).

```json
{
  "user": {
    "subject_type": "discord_user",
    "subject_id": "111",
    "level": "limited",
    "action": "restrict",
    "suspended": false,
    "restricted": true,
    "sanctions": [
      {
        "case_id": "…", "reference": "A7F2K9", "group_id": "…",
        "action": "restrict", "level": "limited", "reason": "Coordinated raid",
        "sanctioned_at": "2026-08-10T12:00:00Z",
        "expires_at": "2026-08-17T12:00:00Z", "expires_in_seconds": 518400
      }
    ]
  },
  "guild": { "…": "même forme, présent seulement si guild_id est fourni" }
}
```

Le dashboard s'en sert pour son bandeau et pour griser ce qui est bloqué, sans
attendre un `403`.

### `GET /violations/{group_id}`

Détail d'une infraction : `group_id`, `level`, `actions`, `active_actions`,
`active`, `cases` (chaque case avec ses `sanctions`), `enforcement`, et
`appeal_url` (moddy.app/support — l'appel est traité par un humain).
`404` si l'infraction n'existe pas **ou** n'est pas visible par l'appelant.

---

## Notifications

Tout ce que Moddy dit à un humain (DM Discord, avis à un serveur, mail, carte du
dashboard) est **une** notification : une ligne avec un uuid, un template et les
variables substituées pour ce destinataire-là. **Le bot écrit, le backend lit et
rend** — voir `docs/NOTIFICATIONS.md`.

Règles communes à tous les endpoints ci-dessous :

- le champ `content` est **résolu** (plus aucune accolade), jamais le template ;
- `accent_color` est un hex CSS, `icon_url` une URL CDN Discord ou `null` ;
- snowflakes en **chaînes**, dates en ISO-8601 UTC suffixé `Z` ;
- pagination **keyset** : `next` vaut `"<created_at>,<uuid>"`, à repasser en
  `?before=`. `next: null` = dernière page. Un curseur illisible → `422` ;
- une notification qu'on n'a pas le droit de lire répond **404** (jamais 403 :
  l'endpoint ne doit pas servir à tester l'existence d'un uuid) ;
- accessible à un compte **suspendu** (`session`) : l'avis de suspension est
  lui-même une notification.

### `GET /notifications`

Mes notifications, les plus récentes d'abord. Query : `limit` (≤100, défaut 25),
`before`.

```json
{
  "items": [
    {
      "id": "0f2a4e2e-…",
      "created_at": "2026-08-26T10:14:03Z",
      "locale": "fr",
      "kind": "guild",
      "author": "guild",
      "reportable": true,
      "report_block": null,
      "source": {
        "service_id": "welcome_dm",
        "service_label": "Welcome message",
        "guild_id": "1421493239579676682",
        "guild_name": "Moddy",
        "guild_icon": "a1b2c3",
        "verified": true,
        "official": false,
        "guild_url": "https://discord.com/channels/1421493239579676682"
      },
      "content": {
        "title": "Moddy",
        "body": "Bienvenue <@7> sur **Moddy** !",
        "sections": [{"title": "Règles", "body": "Lis #rules"}],
        "links": [{"label": "Ouvrir le serveur", "url": "https://discord.com/channels/1421493239579676682"}],
        "footer": "Envoyé par Moddy",
        "icon_url": "https://cdn.discordapp.com/emojis/1519789691711393982.webp",
        "accent_color": "#5865F2",
        "template_id": "welcome_dm.wdm_a1b2"
      },
      "delivery": {"discord": {"status": "sent", "message_id": "1554444444444444444"}}
    }
  ],
  "next": "2026-08-26T10:14:03Z,0f2a4e2e-…"
}
```

`kind = "official"` (Moddy en tant qu'institution) → `source: null` : il n'y a
aucun tiers à nommer.

`report_block` explique l'absence du bouton « signaler » avec les mots du bot :
`moddy_authored` (les mots sont ceux de Moddy) ou `official_guild` (serveur
officiel). `null` = signalable. **Le dépôt d'un signalement n'existe pas encore
côté dashboard** (il poste aussi un panneau Discord, côté bot) : `reportable` est
une information affichée, pas une action offerte.

`delivery.discord.status` vaut `sent` / `failed` / `skipped` / `pending` : un
membre dont les DM sont fermés voit ici le message qu'il n'a jamais reçu.

### `GET /notifications/{id}`

Une notification dont je suis le destinataire — ou dont j'administre le serveur
destinataire. Même objet qu'un `items[]` ci-dessus. `404` sinon.

### `GET /guilds/{guild_id}/notifications`

**Auth : admin du serveur.** Ce que CE serveur a envoyé à travers Moddy
(bienvenue, tickets, automod…). Ce sont ses propres mots, mais ils nomment ses
membres : données personnelles. Query : `service`, `limit`, `before`.

### `GET /guilds/{guild_id}/notifications/inbox`

**Auth : admin du serveur.** Ce que Moddy a adressé à ce serveur (avis de
sanction globale, annonces). Query : `limit`, `before`.

### Staff

**Auth : staff.** Rien ne s'écrit : `notification_reports` en particulier est en
lecture seule (décider édite aussi le panneau Discord, les logs et le DM au
signaleur).

| Endpoint | Contenu |
|---|---|
| `GET /staff/notifications` | recherche : `recipient_id`, `guild_id`, `service`, `batch_id`, `kind`, `limit`, `offset` |
| `GET /staff/notifications/{id}` | vue complète : livraisons par plateforme, template brut, `content_hash` + `content_uses`, `variables`, `actor_id`, signalements |
| `GET /staff/notifications/campaigns` | diffusions récentes (une ligne par `batch_id`) |
| `GET /staff/notifications/campaigns/{batch_id}` | avancement : compteurs par (plateforme, statut) |
| `GET /staff/notifications/templates` | formulations les plus envoyées (`hash`, `uses`, `template_id`) |
| `GET /staff/notifications/reports` | signalements (`status`, `notification_id`, `limit`, `offset`) + `review_url` vers le fil Discord |
| `GET /staff/notifications/metrics` | file de livraison `email` / `dashboard` et signalements ouverts |

`actor_id`, `variables`, le `recipient_id` d'un tiers et les raisons de
signalement **ne sortent jamais** de ces surfaces.

```json
// GET /staff/notifications/metrics
{
  "platforms": {
    "email": {"pending": 3, "oldest_seconds": 42},
    "dashboard": {"pending": 0, "oldest_seconds": null}
  },
  "reports_open": 1
}
```

`oldest_seconds` est la métrique à alarmer : une ligne `pending` de plus d'une
heure est un bug du worker de livraison, pas un fournisseur lent.

## Brocoli (assistant IA)

Assistant conversationnel du backend. Le **genre** (`kind`) est décidé à partir
de l'authentification, jamais du corps de la requête, et revérifié à **chaque**
requête — voir `docs/AI_ASSISTANT.md`.

Règles communes à tous les endpoints ci-dessous :

- **Auth : `current_user`** partout (cookie de session ou `Authorization: Bearer`) ;
- une conversation appartient à la personne qui l'a ouverte : la reprendre depuis
  un autre compte répond **403** ;
- snowflakes en **chaînes**, dates en ISO-8601 UTC ;
- assistant non configuré (`OPENAI_API_KEY` absente) ou coupe-circuit armé
  (`AI_ASSISTANT_ENABLED=false`) → **503** sur les trois endpoints d'écriture
  (`POST /ai/conversations`, `POST …/messages`, `POST …/decision`).
  `GET /ai/status` répond toujours ;
- les deux endpoints de tour rendent un flux **`text/event-stream`**, pas du
  JSON (7 types d'événements, §SSE plus bas).

### `GET /ai/status`

Disponibilité de l'assistant et quota restant de l'appelant.

**Auth :** connecté

**Réponse :**

```json
{
  "enabled": true,
  "model": "gpt-5.6-luna",
  "modes": ["read_only", "ask", "auto"],
  "default_mode": "ask",
  "quota": {
    "available": true,
    "messages_used_today": 12,
    "messages_limit": 100,
    "guild_messages_used_today": null,
    "guild_messages_limit": null,
    "resets_in_seconds": 41230
  }
}
```

`model` vaut `null` si `enabled` est `false`. Redis indisponible → `quota` vaut
`{"available": true, "detail": "compteurs indisponibles"}`.

---

### `POST /ai/conversations`

Ouvre une conversation.

**Auth :** connecté ; staff si `kind = support_staff` ; accès au serveur si
`kind = guild_config`

**Body :**

```json
{
  "kind": "guild_config",
  "mode": "ask",
  "guild_id": "1421493239579676682",
  "title": "Mise en place des tickets"
}
```

| Champ | Type | Défaut | Note |
|---|---|---|---|
| `kind` | string | `guild_config` | `guild_config`, `support_user`, `support_staff` |
| `mode` | string | `ask` | `read_only`, `ask`, `auto` |
| `guild_id` | string (optionnel) | `null` | **requis** pour `guild_config` |
| `subject_user_id` | string (optionnel) | `null` | `support_staff` ; forcé à l'appelant en `support_user` |
| `subject_guild_id` | string (optionnel) | `null` | `support_staff` |
| `title` | string (optionnel) | `null` | tronqué à 120. Laissé vide, **généré automatiquement** après le premier message |

Une conversation `support_staff` doit désigner **au moins un** sujet
(`subject_user_id` et/ou `subject_guild_id`). Le sujet est figé : aucun endpoint
ne le modifie.

**Réponse :**

```json
{
  "id": "0f2a4e2e-8c1d-4c2b-9d3a-6b5e1f0a7c44",
  "kind": "guild_config",
  "mode": "ask",
  "guild_id": "1421493239579676682",
  "user_id": "708006478807793776",
  "subject_user_id": null,
  "subject_guild_id": null,
  "actor_is_staff": false,
  "title": "Mise en place des tickets",
  "created_at": "2026-08-29T10:14:03+00:00",
  "updated_at": "2026-08-29T10:14:03+00:00",
  "archived_at": null
}
```

**Erreurs :** `422` (mode ou genre inconnu, `guild_id` manquant pour
`guild_config`, sujet manquant pour `support_staff`, identifiant non numérique),
`403` (pas staff, pas d'accès au serveur, serveur suspendu), `503`

---

### `GET /ai/conversations`

Les 30 conversations non archivées de l'appelant, `updated_at` décroissant.

**Auth :** connecté

**Réponse :** `{ "conversations": [ … ] }` (même objet que ci-dessus)

---

### `GET /ai/conversations/{conversation_id}`

Conversation et transcript affichable.

**Auth :** propriétaire de la conversation

**Réponse :**

```json
{
  "conversation": { "…": "…" },
  "messages": [
    { "id": 41, "seq": 1, "role": "user",
      "content": {"text": "Active les tickets"},
      "tokens_in": null, "tokens_out": null,
      "created_at": "2026-08-29T10:14:05+00:00" },
    { "id": 45, "seq": 5, "role": "action",
      "content": {"action_id": "6d1c8f0a-…", "kind": "set_module_config",
                  "risk": "high", "status": "pending",
                  "summary": "Crée un panneau « Support » dans #aide",
                  "call_id": "call_3"},
      "tokens_in": null, "tokens_out": null,
      "created_at": "2026-08-29T10:14:20+00:00" }
  ]
}
```

Seuls les rôles `user`, `assistant` et `action` sont rendus : les `tool_call` et
`tool_result` bruts ne servent pas au dashboard.

**Erreurs :** `404` conversation inexistante, `403` conversation d'un autre

---

### `PATCH /ai/conversations/{conversation_id}`

Change le mode et/ou le titre.

**Auth :** propriétaire de la conversation

**Body :**

```json
{ "mode": "auto", "title": "Tickets — support" }
```

| Champ | Type | Valeurs acceptées |
|---|---|---|
| `mode` | string (optionnel) | `read_only`, `ask`, `auto` |
| `title` | string (optionnel) | texte libre, tronqué à 120 |

Un champ absent n'est pas modifié.

**Réponse :** la conversation mise à jour

**Erreurs :** `422` mode inconnu, `404`, `403`

---

### `DELETE /ai/conversations/{conversation_id}`

Archive la conversation (`archived_at` posé, sortie du listing). Rien n'est
supprimé.

**Auth :** propriétaire de la conversation

**Réponse :**

```json
{ "conversation_id": "0f2a4e2e-…", "status": "archived" }
```

**Erreurs :** `404`, `403`

---

### `POST /ai/conversations/{conversation_id}/messages`

Envoie un message et rend la réponse en **SSE**.

**Auth :** propriétaire de la conversation

**Body :**

```json
{ "message": "Active le starboard à partir de 5 étoiles", "mode": "auto" }
```

| Champ | Type | Note |
|---|---|---|
| `message` | string | requis, non vide après nettoyage (max 8 000 caractères) |
| `mode` | string (optionnel) | **persisté** sur la conversation avant le tour |

**Réponse :** `200`, `Content-Type: text/event-stream`,
`Cache-Control: no-store`, `X-Accel-Buffering: no`

**Erreurs :** `422` message vide ou mode inconnu · `429` quota du jour atteint,
avec en-tête **`Retry-After`** (secondes jusqu'à minuit UTC) · `409` un tour est
déjà en cours sur cette conversation (un seul en vol, verrou Redis) · `503` ·
`404` / `403`

---

### `POST /ai/conversations/{conversation_id}/actions/{action_id}/decision`

Approuve ou refuse une action en attente et **reprend le tour**, en SSE.

**Auth :** propriétaire de la conversation

**Body :**

```json
{ "decision": "approve" }
```

| Champ | Type | Valeurs acceptées |
|---|---|---|
| `decision` | string | `approve`, `deny` |

La transition `pending` → `approved`/`denied` se fait par un `UPDATE … WHERE
status = 'pending' AND expires_at > now()` : deux clics simultanés ne peuvent pas
exécuter l'action deux fois.

**Réponse :** `200`, flux SSE (même contrat que ci-dessus)

**Erreurs :** `422` décision invalide · `404` action inexistante ou rattachée à
une autre conversation · `409` « Action déjà traitée » ou « Action expirée —
redemande à Brocoli de la reformuler » · `409` un tour est déjà en cours ·
`503` · `403`

---

### Flux SSE — 7 événements

Noms du backend, pas ceux d'OpenAI. `data` est du JSON compact ; les entiers
dépassant 2^53-1 sont convertis en chaînes comme sur les autres réponses.

| Événement | `data` |
|---|---|
| `message_start` | `{"conversation_id": "<uuid>"}` |
| `text_delta` | `{"delta": "…"}` — fragment à concaténer |
| `tool_call` | `{"call_id": "call_1", "name": "get_module_config", "arguments": "{\"module_id\":\"tickets\"}"}` — `arguments` est une **chaîne JSON** |
| `tool_result` | `{"call_id": "call_1", "name": "get_module_config", "ok": true}` — jamais le contenu du résultat |
| `permission_request` | `{"action_id", "kind", "risk", "status", "preview", "expires_at", "requires_confirmation": true}` |
| `run_end` | `{"status": "completed" \| "awaiting_confirmation" \| "max_iterations" \| "error", "usage": {…}}` |
| `error` | `{"code", "message"}` — codes : `timeout`, `network`, `rate_limited`, `upstream`, `bad_request`, `stream_error`, `ai_unavailable`, `internal` |

`usage` (`{"input_tokens", "output_tokens", "total_tokens"}`) n'accompagne que
`completed` et `awaiting_confirmation`. Un `error` est toujours suivi d'un
`run_end`.

`permission_request.preview` porte `{"summary"}` pour la plupart des actions, et
pour une config de module `{"summary", "module_id", "valid", "errors", "diff"}`
où `diff` est une liste plate `{"path", "op", "before", "after"}` (`op` :
`added` / `removed` / `changed`, 200 entrées au maximum). `params` n'est jamais
exposé.

Un tour arrêté sur une confirmation se termine par `permission_request` puis
`run_end: awaiting_confirmation`, et la connexion est fermée : la suite arrive
dans le flux de `POST …/decision`. Voir `docs/AI_ASSISTANT.md` §6 pour la
séquence complète et §7 pour le guide d'intégration dashboard.


## Roles lies (linked roles)

Rôles Discord attribués automatiquement selon nos données : `team` (membre de
l'équipe Moddy) et `manager` (rôle `Manager` dans `staff_permissions.roles`).
Le backend publie ces valeurs chez Discord avec un jeton OAuth2 **de
l'utilisateur** — voir `docs/LINKED_ROLES.md`.

Toutes les routes répondent `503` si `LINKED_ROLES_ENABLED` est `false`. Aucune
réponse ne contient de jeton.

### `GET /linked-roles`

URL de vérification déclarée dans le portail développeur : Discord y envoie un
membre qui clique « Se connecter » sur un rôle lié. Redirige (302) vers l'écran
de consentement Discord (`identify role_connections.write`).

**Auth :** aucune (ouverte dans un navigateur)

### `GET /linked-roles/callback`

Retour du consentement. Query : `code`, `state` (ou `error` si refus). Échange
le code, enregistre les jetons et publie les métadonnées. Réponse **texte
brut** — l'API ne sert aucun document HTML.

**Auth :** aucune — l'identité vient du jeton OAuth2, jamais d'un paramètre

| Code | Quand |
|---|---|
| `200` | connecté (ou refus assumé de l'utilisateur) |
| `400` | `code` manquant, `state` invalide/expiré, ou autorisation sans le scope d'écriture |
| `502` | Discord n'a pas validé l'échange |

### `GET /linked-roles/status`

**Auth :** session (accessible à un compte sanctionné — c'est lui qui doit
comprendre pourquoi son rôle lié a changé)

```json
{
  "connected": true,
  "metadata": { "team": "0", "manager": "1" },
  "pushed_metadata": { "team": "0", "manager": "1" },
  "connected_at": "2026-09-01T10:00:00Z",
  "pushed_at": "2026-09-01T10:00:01Z",
  "expires_at": "2026-09-08T10:00:00Z",
  "last_error": null
}
```

`metadata` = ce qui est vrai maintenant, `pushed_metadata` = ce que Discord a
accepté en dernier. Un écart entre les deux signifie une republication en
attente (file ou erreur, voir `last_error`).

### `POST /linked-roles/sync`

Republie immédiatement. `{"status": "pushed" | "unchanged" | "revoked"}`.
`404` si le compte n'est pas lié, `502` si Discord refuse.

### `DELETE /linked-roles`

Vide les métadonnées (toutes les clés à `"0"`), révoque l'autorisation et
supprime la connexion. `{"status": "disconnected"}`, `404` si rien n'était lié.

---

## Stats

> Le systeme de statistiques collecte par le bot (compteurs, jauges, cycle de
> vie, acquisition) est servi par les endpoints `/staff/stats/*` (section Staff
> Panel). Contrat complet : `docs/STATS.md`. L'endpoint ci-dessous est
> anterieur et ne lit que les tables metier.

### `GET /guilds/{guild_id}/stats`

Stats de base d'un serveur.

**Auth :** guild_access
**Reponse :**

```json
{
  "guild_id": 123456789,
  "is_premium": true,
  "total_cases": 15,
  "open_cases": 3
}
```

---

## Banners

### `GET /banners/active`

Retourne la banniere actuellement active, ou `null` si aucune n'est active.

**Auth :** aucune
**Cache :** Redis `moddy:banner:active` TTL 60s (invalide a chaque activation/desactivation/modification/suppression)

**Reponse (banniere active) :**

```json
{
  "id": 3,
  "message": "Maintenance prevue le 28 mai de 02h a 04h UTC.",
  "type": "maintenance",
  "icon_svg": null,
  "color": null,
  "show_dashboard": true,
  "show_website": true,
  "is_active": true,
  "updated_at": "2026-05-27T10:00:00+00:00"
}
```

**Reponse (aucune banniere active) :** `null`

Le frontend doit cacher le bandeau si la reponse est `null` ou si le champ correspondant a sa surface (`show_dashboard` / `show_website`) est `false`.

**Types predéfinis (`type`) :**

| Valeur | Usage |
|---|---|
| `announcement` | Annonce generale |
| `incident` | Incident en cours |
| `maintenance` | Maintenance planifiee |
| `information` | Info neutre |
| `warning` | Avertissement |
| `resolved` | Incident resolu |

**Banniere custom (`type = null`) :** `icon_svg` contient le SVG brut, `color` contient la couleur hex `#RRGGBB`.

---

## Users (public)

### `GET /users/{user_id}`

Retourne les informations publiques d'un utilisateur Discord via le bot token. Endpoint public, sans authentification, concu pour la documentation et les intégrations tierces.

**Auth :** aucune
**Cache :** Redis `discord:user:{user_id}` TTL 5min
**Path params :**

| Param | Type | Description |
|---|---|---|
| `user_id` | int | ID Discord de l'utilisateur (Snowflake) |

**Reponse :**

```json
{
  "user_id": "123456789012345678",
  "username": "johndoe",
  "global_name": "John Doe",
  "discriminator": "0",
  "avatar": "a_d5efa99b3eeaa7dd43acca82f5692432",
  "avatar_url": "https://cdn.discordapp.com/avatars/123456789012345678/a_d5efa99b3eeaa7dd43acca82f5692432.gif?size=256",
  "banner": null,
  "banner_url": null,
  "accent_color": 5793266,
  "avatar_decoration_data": {
    "asset": "a_abc123def456",
    "sku_id": "123456789",
    "asset_url": "https://cdn.discordapp.com/avatar-decoration-presets/a_abc123def456.png"
  },
  "public_flags": 4194304,
  "badges": ["ACTIVE_DEVELOPER"],
  "bot": false
}
```

**Champs :**

| Champ | Type | Description |
|---|---|---|
| `user_id` | string | Discord ID (Snowflake) |
| `username` | string | Nom d'utilisateur Discord (unique) |
| `global_name` | string\|null | Nom d'affichage |
| `discriminator` | string | Discriminateur (`"0"` sur les nouveaux comptes) |
| `avatar` | string\|null | Hash de l'avatar |
| `avatar_url` | string\|null | URL CDN (`.png` ou `.gif` si hash commence par `a_`), `?size=256` |
| `banner` | string\|null | Hash de la banniere de profil |
| `banner_url` | string\|null | URL CDN de la banniere |
| `accent_color` | int\|null | Couleur d'accent (valeur RGB entiere) |
| `avatar_decoration_data` | object\|null | Decoration d'avatar : `asset`, `sku_id`, `asset_url` (URL CDN calculee) |
| `public_flags` | int\|null | Bitmask des flags publics |
| `badges` | string[] | Noms lisibles des flags publics actifs (meme valeurs que `discord_badges` dans `/auth/me`) |
| `bot` | bool | `true` si compte bot |

**Erreurs :**

| Code | Description |
|---|---|
| `404` | Utilisateur introuvable sur Discord |
| `429` | Rate limit Discord atteint |
| `502` | Erreur API Discord |
| `503` | Bot token non configure |

---

### `GET /users/{user_id}/profile`

Profil enrichi d'un **autre** utilisateur : identité Discord publique + statut Moddy
(premium, staff). **Auth : utilisateur connecté.** Ne divulgue aucune donnée
sensible (email, client Stripe, cases privées).

**Réponse :** tous les champs de `GET /users/{user_id}` + :

| Champ | Type | Description |
|---|---|---|
| `display_name` | string | `global_name` sinon `username` |
| `is_premium` | bool | Abonnement actif OU attribut `PREMIUM` |
| `is_beta` | bool | Attribut `BETA` |
| `is_staff` | bool | Membre du staff Moddy |
| `staff_roles` | string[] | Rôles staff (vide si non-staff) |
| `in_database` | bool | L'utilisateur existe dans `users` |

---

### `GET /guilds/{guild_id}/profile`

Infos publiques d'un **autre** serveur : identité + statut premium. Contrairement à
`GET /guilds/{id}` (réservé aux serveurs de l'utilisateur), n'expose que les
métadonnées publiques. **Auth : utilisateur connecté.**

**Réponse :** `guild_id`, `name`, `icon`, `banner`, `splash`, `description`,
`member_count`, `presence_count`, `features`, `vanity_url_code`, `is_premium`,
`is_beta`, `in_database`.

`is_premium` tient compte des sanctions globales, comme
`GET /guilds/{id}/premium` : un serveur limité/suspendu, ou dont l'abonné l'est,
n'est plus premium.

---

## Bot (profil global)

### `GET /bot/profile`

Avatar, banniere et bio **actuels** du bot, lus **en direct sur Discord** (pas en
DB). A ne pas confondre avec `guilds.data.modules.bot_customization` (personnalisation
PAR GUILDE, ecrite par le bot) : ceci reflete le profil GLOBAL de l'application,
tel qu'affiche par Discord partout ou aucune personnalisation de guilde ne
s'applique.

Combine `GET /users/{id}` (bot token — avatar/banniere globaux, meme cache que
`GET /users/{user_id}`) et `GET /applications/{id}/rpc` (public Discord — bio,
onglet "A propos" du profil de l'application).

**Auth :** utilisateur connecte (session cookie)
**Cache :** Redis `discord:user:{bot_id}` (avatar/banniere, TTL 5min) + `discord:app:{bot_id}:rpc` (bio, TTL 5min)

**Reponse :**

```json
{
  "id": "942386103000000000",
  "username": "moddy",
  "avatar_url": "https://cdn.discordapp.com/avatars/942386103000000000/a_1c9e4f2b.gif?size=256",
  "banner_url": "https://cdn.discordapp.com/banners/942386103000000000/b_77f2a91d.png?size=256",
  "accent_color": 5793266,
  "bio": "Le bot de moderation tout-en-un pour Discord."
}
```

| Champ | Type | Description |
|---|---|---|
| `id` | string | Discord ID du bot (= `DISCORD_CLIENT_ID`) |
| `username` | string | Nom d'utilisateur Discord du bot |
| `avatar_url` | string\|null | URL CDN de l'avatar global |
| `banner_url` | string\|null | URL CDN de la banniere globale |
| `accent_color` | int\|null | Couleur d'accent (si pas de banniere) |
| `bio` | string\|null | Description de l'application (`null` si le RPC Discord est injoignable — best-effort, ne fait pas echouer l'appel) |

**Erreurs :**

| Code | Description |
|---|---|
| `404` | Bot introuvable sur Discord |
| `429` | Rate limit Discord atteint |
| `502` | Erreur API Discord |
| `503` | Bot token non configure |

---

## Redirections

### `GET /redirects/lookup?domain={domain}&path={path}`

Retourne une redirection si elle existe pour le couple domaine + path, `null` sinon.

**Auth :** aucune
**Query params :**

| Param | Type | Description |
|---|---|---|
| `domain` | string | Domaine sans protocole, ex : `moddy.app` |
| `path` | string | Chemin absolu prefixe par `/`, ex : `/privacy` |

**Reponse (redirection trouvee) :**

```json
{
  "id": 1,
  "domain": "moddy.app",
  "path": "/privacy",
  "description": "Privacy policy"
}
```

**Reponse (aucune redirection) :** `null`

Le site appelle cet endpoint avant d'afficher une 404 pour verifier si le chemin courant est une redirection connue.

---

## Health

### `GET /health`

**Auth :** aucune
**Reponse :**

```json
{"status": "healthy", "environment": "production"}
```

### `GET /`

**Auth :** aucune
**Reponse :**

```json
{"message": "Moddy Backend API", "version": "2.0.0", "status": "running"}
```

---

## Stripe

Les abonnements Stripe sont lies a l'**utilisateur** (pas au serveur directement — le lien user ↔ serveurs se fait via `subscription_servers`).

### Flux client Stripe (commun a checkout et portal)

Les deux endpoints (`/create-checkout` et `/portal`) appliquent le meme flux de resolution du client :

1. Lecture de `users.stripe_customer_id` dans la DB (par `user_id` Discord)
2. Si present : le client Stripe existant est reutilise
3. Si absent : creation d'un nouveau client Stripe avec l'email Discord + metadata `discord_id` (ex: `"discord_id": "1164597199594852395"`), puis sauvegarde de `stripe_customer_id` dans `users`

Ce mecanisme garantit qu'un seul client Stripe existe par utilisateur Discord.

---

### `POST /stripe/create-checkout`

Cree une session Stripe Checkout pour un abonnement premium utilisateur.

**Auth :** session cookie
**Body :**

```json
{
  "plan": "monthly",
  "return_url": "https://dashboard.moddy.app/premium"
}
```

| Champ | Type | Obligatoire | Description |
|---|---|---|---|
| `plan` | string | non | `"monthly"` (defaut) ou `"yearly"` |
| `return_url` | string | non | URL de base pour les redirections post-paiement (defaut: `https://moddy.app/dashboard`) |

**Flux interne :**
1. Resolution du client Stripe (voir flux commun ci-dessus)
2. Creation de la session Checkout liee a ce client — l'email est pre-rempli depuis le compte Stripe, l'utilisateur ne peut pas le modifier
3. `success_url` = `{return_url}?premium=success`
4. `cancel_url` = `{return_url}?premium=cancel`

**Redirections post-paiement :**

| Query param | Valeur | Declenchement |
|---|---|---|
| `premium` | `success` | Paiement valide, abonnement actif |
| `premium` | `cancel` | Utilisateur a ferme la page Stripe sans payer |

**Reponse :**

```json
{"url": "https://checkout.stripe.com/c/pay/cs_test_xxx"}
```

**Erreur (sanction globale) :** `403 premium_blocked_user` — un compte **limite** ou
**suspendu** ne peut pas souscrire (« pas de premium ») : aucun lien de paiement
n'est cree, la session Stripe n'est meme pas ouverte. Le portail
(`POST /stripe/portal`) reste accessible pour resilier.

Le frontend redirige l'utilisateur vers cette URL.

---

### `POST /webhooks/stripe`

Webhook Stripe principal. **Pas d'auth session** — authentifie via `Stripe-Signature`.

**Headers requis :** `Stripe-Signature: t=...,v1=...`
**Body :** raw JSON (ne pas parser avant la verification de signature)

**Comportement :**
- Verifie la signature → 400 si invalide
- Controle l'idempotence (Redis SET NX, TTL 7j) — double livraison ignoree silencieusement
- Traite l'event AVANT d'accuser reception : un echec libere la reservation et
  repond 503, pour que Stripe rejoue (une reponse 200 puis un worker tue perdrait
  l'event)

**Events traites :**

| Event | Action DB | Redis | Pub/Sub |
|---|---|---|---|
| `invoice.payment_succeeded` | `subscription_tier` + `subscription_expires_at` mis a jour | Ecrit `sub:user:{id}` avec TTL | `notify_subscription_started` ou `notify_subscription_renewed`, puis `notify_invoice` |
| `customer.subscription.deleted` | `subscription_tier = NULL`, `subscription_expires_at = NOW()` | Supprime `sub:user:{id}` | `refresh` |
| `invoice.payment_failed` | Aucune modification | Aucune modification | `notify_payment_late` |

**Facture.** Sur `invoice.payment_succeeded`, le backend envoie en plus le mail
de facture (Resend, meme gabarit que les autres mails transactionnels) et publie
`notify_invoice` pour le DM du bot — pour toute facture, **montant nul compris**
(un essai gratuit produit une vraie facture Stripe ; le champ `variant` dit au
bot de ne pas l'annoncer comme un paiement recu). Les deux sont best-effort : un
incident d'envoi est journalise, jamais remonte en 503 — le premium reste active.
Voir `app/support/invoices.py`.

**Reponse :**

```json
{"received": true}
```

---

### `POST /stripe/webhook` *(legacy)*

Ancien endpoint conserve pour compatibilite. Ne traite plus les evenements — loggue uniquement.
Privilegier `POST /webhooks/stripe`.

---

### `GET /stripe/subscription`

Statut d'abonnement complet de l'utilisateur connecte.

**Auth :** session cookie

**Reponse :**

```json
{
  "user_id": "123456789012345678",
  "tier": "monthly",
  "expires_at": "2026-06-01T00:00:00+00:00",
  "is_active": true,
  "blocked_by_global_sanction": false,
  "stripe_customer_id": "cus_UAf6a2WKTw6yCI",
  "servers": [
    {"server_id": "111222333444555666", "added_at": "2026-05-01T00:00:00+00:00"},
    {"server_id": "999888777666555444", "added_at": "2026-05-10T14:30:00+00:00"}
  ],
  "max_servers": 5
}
```

| Champ | Type | Description |
|---|---|---|
| `tier` | string\|null | `"monthly"`, `"yearly"`, `"free_trial"` ou `null` si pas d'abonnement |
| `expires_at` | ISO 8601\|null | Date d'expiration UTC ; `null` = pas d'expiration (lifetime) |
| `is_active` | bool | `tier != null AND (expires_at == null OR expires_at > now())`, **et** aucune sanction globale en cours |
| `blocked_by_global_sanction` | bool | `true` = compte limite/suspendu : l'abonnement existe mais ne donne plus rien (il sera resilie a l'echeance de l'appel) |
| `stripe_customer_id` | string\|null | ID client Stripe |
| `servers` | array | Serveurs lies a l'abonnement |
| `max_servers` | int | Limite maximale (actuellement 5) |

---

### `GET /stripe/subscription/servers`

Liste les serveurs lies a l'abonnement de l'utilisateur.

**Auth :** session cookie

**Reponse :**

```json
{
  "servers": [
    {"server_id": "111222333444555666", "added_at": "2026-05-01T00:00:00+00:00"}
  ],
  "count": 1,
  "max_servers": 5
}
```

---

### `POST /stripe/subscription/servers`

Lie un serveur a l'abonnement de l'utilisateur.

**Auth :** session cookie
**Conditions :**
- L'abonnement doit etre actif
- Le serveur doit etre dans la liste des guilds de session (admin + bot present)
- Limite de 5 serveurs par abonnement

**Body :**

```json
{"server_id": "111222333444555666"}
```

**Reponse (201-like) :**

```json
{"server_id": "111222333444555666", "added_at": "2026-05-26T12:00:00+00:00"}
```

**Erreurs :**

| Code | Description |
|---|---|
| `400` | `server_id` manquant ou invalide |
| `403` | Acces au serveur refuse ou bot absent |
| `403` | `premium_blocked_user` / `premium_blocked_guild` — abonne ou serveur sous sanction globale **limite**/**suspendu** |
| `403` | Abonnement inactif |
| `409` | Limite de 5 serveurs atteinte |
| `409` | Serveur deja lie |

**Actions :** INSERT dans `subscription_servers` + publie `refresh` sur `moddy:subscription:updates`

---

### `DELETE /stripe/subscription/servers/{server_id}`

Delie un serveur de l'abonnement.

**Auth :** session cookie
**Path params :**

| Param | Type | Description |
|---|---|---|
| `server_id` | string | ID Discord du serveur (snowflake) |

**Reponse :**

```json
{"server_id": "111222333444555666", "removed": true}
```

**Erreur :** `404` si le serveur n'est pas dans l'abonnement de l'utilisateur

**Actions :** DELETE dans `subscription_servers` + publie `refresh` sur `moddy:subscription:updates`

---

### `POST /stripe/portal`

Cree une session Stripe Customer Portal pour gerer/annuler l'abonnement.

Volontairement **non bloque** par une sanction globale « limite » : on n'empeche pas
quelqu'un de resilier. C'est la creation d'un paiement (`create-checkout`) qui est
refusee.

**Auth :** session cookie
**Body (optionnel) :**

```json
{"return_url": "https://dashboard.moddy.app/premium"}
```

| Champ | Type | Obligatoire | Description |
|---|---|---|---|
| `return_url` | string | non | URL vers laquelle Stripe redirige quand l'utilisateur clique "Retour" dans le portail (defaut: `https://moddy.app/dashboard`) |

**Flux interne :**
1. Resolution du client Stripe (voir flux commun ci-dessus) — le client est cree si inexistant
2. Creation d'une session Customer Portal liee a ce client
3. `return_url` est fourni a Stripe comme URL de retour du portail

**Reponse :**

```json
{"url": "https://billing.stripe.com/p/session/xxx"}
```

---

## Staff Panel

Tous les endpoints staff necessitent `is_staff: true` dans la session.

### `GET /staff/guilds`

Tous les serveurs de Moddy.

**Auth :** staff
**Query params :**

| Param | Type | Description |
|---|---|---|
| `search` | string | Recherche par ID (LIKE %search%) |
| `limit` | int | Max 200, defaut 50 |
| `offset` | int | Defaut 0 |

**Reponse :** array d'objets guild complets (avec attributes et data)

---

### `GET /staff/guilds/{guild_id}`

Vue detaillee staff d'un serveur.

**Auth :** staff
**Reponse :** objet guild complet

```json
{
  "guild_id": 123456789,
  "attributes": {"PREMIUM": true, "BETA": true},
  "data": {"modules": {...}},
  "created_at": "2024-01-01T00:00:00+00:00",
  "updated_at": "2025-06-15T12:00:00+00:00"
}
```

---

### `PATCH /staff/guilds/{guild_id}`

Modifier les attributs d'un serveur (PREMIUM, BETA, BLACKLISTED, etc.).

**Auth :** staff
**Body :** attributs a modifier

```json
{
  "PREMIUM": true,
  "BETA": null
}
```

- `true` → active l'attribut
- `null` ou `false` → supprime l'attribut

**Actions :** pour chaque attribut modifie, log dans `attribute_changes` (old_value, new_value, changed_by)

**Reponse :** guild mise a jour (objet complet)

---

### `GET /staff/blacklist`

Liste des entités actuellement blacklistées globalement, c.-à-d. les cases
`global`/`platform` portant une sanction `ban` **active** (cf. `docs/MODERATION_CASES.md` §7).

**Projection en lecture uniquement.** Il n'y a **pas** d'endpoint d'écriture dédié :
une blacklist EST une case globale avec un ban. Pour blacklister → `POST /cases`
(`case_type=global`, `scope_type=platform`, `action=ban`) ; pour dé-blacklister →
révoquer la sanction via `POST /cases/{identifier}/sanctions/{sanction_id}/revoke`.

**Auth :** staff
**Query params :** `limit` (max 200), `offset`
**Réponse :** array joignant le case + sa sanction (`reference`, `subject_type/id`,
`action`, `expires_at`, `sanctioned_at`, …).

---

### `GET /staff/users?q={query}`

Recherche d'utilisateurs par ID.

**Auth :** staff
**Query params :**

| Param | Type | Obligatoire | Description |
|---|---|---|---|
| `q` | string | oui | Recherche (match partiel sur user_id) |
| `limit` | int | non | Max 200, defaut 50 |
| `offset` | int | non | Defaut 0 |

**Reponse :**

```json
[
  {"user_id": 123456789, "attributes": {"PREMIUM": true}, "email": null, "created_at": "..."}
]
```

---

### `GET /staff/users/{user_id}`

Profil complet d'un utilisateur (jointure users + staff_permissions + count cases).

**Auth :** staff
**Reponse :**

```json
{
  "user_id": 123456789,
  "attributes": {"PREMIUM": true, "TEAM": true},
  "stripe_customer_id": "cus_xxx",
  "email": "user@example.com",
  "created_at": "2024-01-01T00:00:00+00:00",
  "staff_roles": ["Manager", "Dev"],
  "denied_commands": ["d.sql"],
  "total_cases": 3,
  "open_cases": 1
}
```

---

### `PATCH /staff/users/{user_id}`

Modifier les attributs d'un utilisateur.

**Auth :** staff
**Body :**

```json
{
  "PREMIUM": true,
  "LANG": "EN",
  "BLACKLISTED": null
}
```

**Protection :** l'attribut `TEAM` ne peut PAS etre modifie via cet endpoint (gere automatiquement par le systeme staff).

**Actions :** pour chaque attribut, log dans `attribute_changes`
**Erreur :** `400 {"error": "TEAM est gere automatiquement par le systeme staff"}`

---

### `GET /staff/stats`

Stats globales de Moddy.

**Auth :** staff
**Reponse :**

```json
{
  "total_users": 150000,
  "premium_users": 1200,
  "blacklisted_users": 45,
  "stripe_users": 800,
  "total_guilds": 5000,
  "premium_guilds": 300,
  "total_staff": 12,
  "open_cases": 67
}
```

**Requete SQL sous-jacente :**

```sql
SELECT
  (SELECT COUNT(*) FROM users) AS total_users,
  (SELECT COUNT(*) FROM users WHERE attributes ? 'PREMIUM') AS premium_users,
  (SELECT COUNT(*) FROM users WHERE attributes ? 'BLACKLISTED') AS blacklisted_users,
  (SELECT COUNT(*) FROM users WHERE stripe_customer_id IS NOT NULL) AS stripe_users,
  (SELECT COUNT(*) FROM guilds) AS total_guilds,
  (SELECT COUNT(*) FROM guilds WHERE attributes ? 'PREMIUM') AS premium_guilds,
  (SELECT COUNT(*) FROM staff_permissions) AS total_staff,
  (SELECT COUNT(*) FROM cases WHERE status = 'open') AS open_cases;
```

---

> Le bloc ci-dessus n'est PAS le systeme de stats : c'est un `COUNT(*)` sur les
> tables metier. Les mesures collectees par le bot (compteurs, jauges, cycle de
> vie, acquisition) sont servies par les endpoints ci-dessous. Contrat complet :
> `docs/STATS.md`.

### `GET /staff/stats/catalog`

Catalogue des metriques : type, portees, bucket, dimensions, unite.

**Auth :** staff
**Pourquoi :** le dashboard construit ses ecrans avec — quelle metrique propose
quel filtre, laquelle se somme (`additive: true`), laquelle est approximative.
C'est aussi l'allowlist du backend : un `metric` hors catalogue est un **422**,
jamais une requete SQL.

```json
{
  "metrics": [
    {"metric": "command.used", "type": "counter", "scopes": ["guild"], "bucket": "day",
     "label": "Commandes executees", "dims": ["command", "kind"], "unit": "count",
     "additive": true, "sparse": false, "approximate": false, "notes": ""}
  ],
  "types": {"counter": "...", "gauge": "...", "unique": "..."},
  "install_sources": ["topgg", "discord", "ads", "command", "direct", "outreach", "other"]
}
```

---

### `GET /staff/stats/overview`

En-tete du panneau : jauges globales et leur variation, cycle de vie, usage,
cout IA, adoption des modules.

**Auth :** staff
**Query params :** `days` (2-400, defaut 30)

```json
{
  "window": {"from": "2026-08-09", "to": "2026-09-07", "days": 30, "partial_day": "2026-09-07"},
  "gauges": [
    {"metric": "bot.guilds", "label": "Serveurs", "value": 5210,
     "day": "2026-09-07", "previous": 4980, "delta": 230}
  ],
  "guilds": {"joins": 312, "leaves": 88, "net": 224,
             "churn": {"left_count": 88, "avg_lifetime_seconds": 1209600,
                       "median_lifetime_seconds": 864000}},
  "usage": {"commands": 128400, "command_errors": 312, "error_rate": 0.0024},
  "ai": {"cost_micro_usd": 4120000, "cost_usd": 4.12},
  "modules": [{"module": "logs", "guilds": 1830, "day": "2026-09-07"}]
}
```

`gauges[].day` peut dater d'hier : le rollup passe toutes les 6 h, ce n'est pas
un bug. Une jauge ne se somme jamais.

---

### `GET /staff/stats/series`

Serie journaliere d'une metrique, quel que soit son etage de stockage.

**Auth :** staff
**Query params :**

| Param | Type | Description |
|---|---|---|
| `metric` | string | Nom du catalogue. Hors catalogue -> 422 |
| `days` | int | 1-400, defaut 30 |
| `scope` | string | `global` (defaut) ou `guild` |
| `scope_id` | int | Requis si `scope=guild` |
| `dims` | string | Filtre JSON, valeurs **toutes des chaines** : `{"command":"config"}`, `{"ok":"true"}` |

```json
{
  "metric": "command.used", "type": "counter", "unit": "count",
  "label": "Commandes executees", "additive": true, "approximate": false,
  "from": "2026-08-09", "to": "2026-09-07", "partial_day": "2026-09-07",
  "points": [{"day": "2026-08-09", "value": 0}, {"day": "2026-08-10", "value": 412}]
}
```

- **Compteur** : axe des jours complet, un jour sans ligne vaut **zero**.
- **Jauge / unique** : lu dans `stats_snapshots`. Pour une jauge eparse
  (`guild.members`), le backend reporte la derniere valeur connue et marque les
  points reconstruits `"filled": true` — `null` tant qu'aucune valeur n'est
  connue, jamais zero.
- `ai.cost` ajoute `total_usd`.

**Erreurs :** `422` metrique inconnue, metrique hors de sa portee, `scope_id`
manquant en portee guild, `dims` mal forme ou portant une valeur non-chaine.

---

### `GET /staff/stats/breakdown`

Repartition d'un compteur par valeur d'une dimension.

**Auth :** staff
**Query params :** `metric`, `by` (dimension declaree par la metrique),
`days`, `scope`, `scope_id`, `dims`, `limit` (1-100, defaut 20)

```json
{
  "metric": "command.used", "unit": "count", "dimension": "command",
  "from": "2026-08-09", "to": "2026-09-07", "total": 18,
  "items": [{"key": "config", "value": 12, "share": 0.6667},
            {"key": "unknown", "value": 6, "share": 0.3333}]
}
```

`unknown` = lignes sans cette dimension. `by` hors des dimensions declarees -> 422.

---

### `GET /staff/stats/top-guilds`

Serveurs les plus actifs sur un compteur.

**Auth :** staff
**Query params :** `metric` (defaut `command.used`, portee guild obligatoire),
`days`, `dims`, `limit` (1-100, defaut 20)
**Reponse :** `{"metric", "unit", "from", "to", "items": [{"guild_id", "value"}]}`
(`value_usd` en plus pour `ai.cost`)

---

### `GET /staff/stats/guilds/lifecycle`

Ajouts, departs, solde net par jour, plus le cumul sur la fenetre.

**Auth :** staff
**Query params :** `days` (1-400, defaut 30)

```json
{
  "days": 30, "partial_day": "2026-09-07",
  "points": [{"day": "2026-09-06", "joins": 12, "leaves": 3, "net": 9, "cumulative_net": 224}],
  "totals": {"joins": 312, "leaves": 88, "net": 224}
}
```

---

### `GET /staff/stats/guilds/retention`

Retention par cohorte mensuelle d'acquisition.

**Auth :** staff
**Reponse :** `{"cohorts": [{"cohort": "2026-08-01", "acquired": 420, "retained": 361, "rate": 0.8595}]}`

L'etat courant d'un serveur est son **dernier** evenement : un serveur peut
partir et revenir.

---

### `GET /staff/stats/guilds/events`

Journal brut des ajouts et departs (le detail derriere les courbes).

**Auth :** staff
**Query params :** `guild_id`, `event` (`join`/`leave`), `limit` (1-200, defaut 50), `offset`
**Reponse :** `{"events": [{"id", "guild_id", "event", "member_count", "owner_id",
"guild_age_seconds", "lifetime_seconds", "source", "created_at"}]}`

---

### `GET /staff/stats/acquisition`

Conversion et retention par source d'installation.

**Auth :** staff
**Query params :** `days` (1-400, defaut 30)

```json
{
  "window": {"days": 30, "partial_day": "2026-09-07"},
  "sources": [
    {"source": "topgg", "clicks": 1840, "started": 210, "installed": 173,
     "conversion_pct": 82.4, "acquired_all_time": 980, "still_here": 612,
     "retention_pct": 62.4}
  ],
  "notes": {"clicks": "...", "started": "...", "installed": "..."}
}
```

Il faut les trois chiffres : `clicks` (liens ouverts, compteur Redis
best-effort, `null` si indisponible), `started` (autorisation Discord accordee)
et `installed` (le bot a vraiment rejoint, confirme par lui). `retention_pct`
vient de `guild_events`, sur toute l'histoire — une source qui convertit bien
mais retient mal achete les mauvais serveurs.

---

### `GET /staff/stats/installs`

Installations avec leurs UTM complets.

**Auth :** staff
**Query params :** `source` (vocabulaire ferme, sinon 422), `confirmed` (bool),
`days`, `limit` (1-200, defaut 50), `offset`
**Reponse :** `{"installs": [{"guild_id", "installer_id", "source", "utm",
"first_seen_at", "confirmed_at", "confirmed"}]}`

C'est ici qu'on lit le detail d'une campagne : `source` est volontairement
pauvre (c'est une dimension), le contenu est dans `utm`.

---

### `GET /staff/stats/ai`

Consommation IA : cout (converti en dollars), tokens, appels, par modele.

**Auth :** staff
**Query params :** `days` (1-400, defaut 30), `guild_id` (optionnel)
**Reponse :** `{"window", "guild_id", "cost_micro_usd", "cost_usd", "tokens",
"calls", "failed_calls", "failure_rate", "by_model": [...], "daily_cost": [...]}`

`ai.cost` est stocke en **micro-dollars** : les deux formes sont rendues pour
que la conversion ne depende pas du front.

---

### `GET /staff/stats/health`

Fraicheur de la collecte et alerte sur les partitions de secours.

**Auth :** staff
**Reponse :** `{"counters", "snapshots", "guild_events", "guild_installs",
"default_partitions", "alerts": [], "ok": true}`

`stats_counters_default` non vide = une creation de partition a ete ratee cote
bot : les lignes y sont lisibles mais ne seront plus purgeables par `DROP`.
C'est le seul signal d'alerte de cette page.

---

### `GET /staff/stats/showcase`

Etat de la vitrine publique (`GET /public/stats/top-guilds`) : ce que le site
affiche, et le compte rendu de la derniere tentative de calcul. C'est ce qui
explique une vitrine vide sans fouiller les logs.

**Auth :** staff
**Reponse :**

```json
{
  "published": {"count": 60, "updated_at": "2026-09-24T17:12:03+00:00"},
  "last_run": {
    "started_at": "2026-09-24T17:11:10+00:00",
    "finished_at": "2026-09-24T17:12:03+00:00",
    "outcome": "ok",
    "published": 60,
    "counts": {"candidates": 150, "excluded": 2, "asked": 148,
               "gone": 31, "skipped": 0, "errors": 1}
  }
}
```

- `outcome` : `ok`, `aborted` (Discord gele globalement, jeton refuse, plus de
  20 % d'appels en erreur — la liste precedente reste servie) ou `error`
  (exception inattendue) ; `detail` en donne la raison hors `ok` ;
- `counts.gone` : serveurs que le bot a quittes (403/404 Discord),
  `skipped` : serveurs dont la route Discord etait gelee a ce moment-la ;
- `last_run` vaut `null` si aucune tentative n'a eu lieu depuis 7 jours.

---

### `POST /staff/stats/showcase/refresh`

Recalcule la vitrine tout de suite, en arriere-plan (environ une minute), au
lieu d'attendre le prochain passage du worker.

**Auth :** staff
**Reponse :** `202 {"started": true}` — le resultat se lit ensuite sur
`GET /staff/stats/showcase`.
**Erreur :** `409` si un calcul tourne deja.

---

### `GET /staff/bot/status`

Statut du bot Discord (appel HTTP interne vers le bot).

**Auth :** staff
**Appel interne :** `GET {BOT_INTERNAL_URL}/status` (timeout 10s)
**Reponse :** JSON retourne directement par le bot (shards, latence, uptime, memoire, etc.)
**Erreur :** `502 {"error": "Bot non disponible"}` ou `502 {"error": "Impossible de joindre le bot"}`

---

### `GET /staff/banners`

Liste toutes les bannières (actives et inactives).

**Auth :** staff
**Query params :** `limit` (max 200, defaut 50), `offset`
**Reponse :** array de bannières triées par `created_at DESC`

```json
[
  {
    "id": 3,
    "message": "Maintenance prevue le 28 mai.",
    "type": "maintenance",
    "icon_svg": null,
    "color": null,
    "show_dashboard": true,
    "show_website": true,
    "is_active": true,
    "created_at": "2026-05-27T09:00:00+00:00",
    "updated_at": "2026-05-27T10:00:00+00:00"
  }
]
```

---

### `POST /staff/banners`

Creer une nouvelle banniere.

**Auth :** staff
**Body :**

Mode typé :

```json
{
  "message": "Maintenance prevue le 28 mai de 02h a 04h UTC.",
  "type": "maintenance",
  "show_dashboard": true,
  "show_website": true
}
```

Mode custom (SVG + couleur) :

```json
{
  "message": "Evenement special ce weekend !",
  "icon_svg": "<svg>...</svg>",
  "color": "#FF6600",
  "show_dashboard": false,
  "show_website": true
}
```

| Champ | Type | Description |
|---|---|---|
| `message` | string | Contenu du bandeau (Markdown supporte cote frontend) |
| `type` | string\|null | Type predéfini. Mutuellement exclusif avec `icon_svg`/`color` |
| `icon_svg` | string\|null | SVG brut. Requis si pas de `type` |
| `color` | string\|null | Hex `#RRGGBB`. Requis si pas de `type` |
| `show_dashboard` | bool | Defaut `true` |
| `show_website` | bool | Defaut `true` |

**Contrainte :** `type` OU (`icon_svg` + `color`) — jamais les deux, jamais ni l'un ni l'autre.
**Reponse :** la banniere creee (status 201), non active par defaut.

---

### `PATCH /staff/banners/{id}`

Modifier le contenu d'une banniere.

**Auth :** staff
**Body :** tous les champs sont optionnels

```json
{
  "message": "Incident resolu.",
  "type": "resolved"
}
```

**Reponse :** la banniere mise a jour
**Erreur :** `404` si introuvable
**Cache :** invalide `moddy:banner:active` si la banniere etait active

---

### `POST /staff/banners/{id}/activate`

Active cette banniere. Desactive automatiquement toute autre banniere active (operation atomique en transaction).

**Auth :** staff
**Reponse :** la banniere activee
**Erreur :** `404` si introuvable
**Cache :** invalide `moddy:banner:active`

---

### `POST /staff/banners/{id}/deactivate`

Desactive cette banniere sans en activer une autre (bandeau cache partout).

**Auth :** staff
**Reponse :** la banniere desactivee
**Erreur :** `404` si introuvable
**Cache :** invalide `moddy:banner:active`

---

### `DELETE /staff/banners/{id}`

Supprime une banniere.

**Auth :** staff
**Reponse :** 204 No Content
**Erreur :** `404` si introuvable
**Cache :** invalide `moddy:banner:active`

---

### `GET /staff/redirects`

Liste toutes les redirections enregistrees.

**Auth :** staff
**Query params :** `limit` (max 500, defaut 100), `offset`
**Reponse :** array de redirections triees par `domain, path`

```json
[
  {
    "id": 1,
    "domain": "moddy.app",
    "path": "/privacy",
    "description": "Privacy policy",
    "added_by": "123456789012345678",
    "added_at": "2026-05-27T09:00:00+00:00"
  }
]
```

---

### `POST /staff/redirects`

Creer une nouvelle redirection.

**Auth :** staff
**Body :**

```json
{
  "domain": "moddy.app",
  "path": "/privacy",
  "description": "Privacy policy"
}
```

| Champ | Type | Description |
|---|---|---|
| `domain` | string | Sans protocole (ex: `moddy.app`) |
| `path` | string | Doit commencer par `/` |
| `description` | string | Description lisible |

**Contraintes :**
- `domain` sans `http://` ni `https://`
- `path` toujours prefixe par `/`
- Paire `(domain, path)` unique — `409` si doublon

**Reponse :** la redirection creee (status 201)
**Erreur :** `409 {"error": "Redirection moddy.app/privacy existe deja"}`

---

### `DELETE /staff/redirects/{id}`

Supprimer une redirection.

**Auth :** staff
**Reponse :** 204 No Content
**Erreur :** `404` si introuvable

---

### `POST /staff/bot/announce`

Envoyer une annonce via le bot (tache critique Redis Stream).

**Auth :** staff
**Body :**

```json
{
  "message": "Maintenance prevue demain a 14h",
  "guild_ids": [111222333, 444555666]
}
```

| Champ | Type | Obligatoire | Description |
|---|---|---|---|
| `message` | string | oui | Contenu de l'annonce |
| `guild_ids` | int[] | non | Serveurs cibles (null = tous) |

**Action :** `XADD moddy:tasks * type send_announcement guild_id 0 payload {"message":"...", "guild_ids":[...], "staff_id":"..."}`

**Reponse :**

```json
{"status": "queued"}
```

---

### Staff — Roles lies

Toutes sous `staff_user`. Voir `docs/LINKED_ROLES.md`.

| Methode | Route | Role |
|---|---|---|
| `GET` | `/staff/linked-roles/metrics` | comptes lies (`connected`, `expired`, `in_error`, `never_pushed`, `next_expiry`, `last_push`), taille de la file, schema local |
| `GET` | `/staff/linked-roles/schema` | compare le schema du code (`local`) a celui enregistre chez Discord (`registered`), avec `in_sync` |
| `POST` | `/staff/linked-roles/schema` | declare le schema a Discord. **Geste explicite** : le `PUT` remplace TOUT le schema, jamais automatique au demarrage |
| `GET` | `/staff/linked-roles/register` | enregistre le schema **depuis un navigateur** (enregistre, relit chez Discord, confirme). Reponse en texte brut. Reservee au seul compte `SCHEMA_REGISTRAR_ID` (en dur) : `403` pour tout autre, staff compris. Idempotente |
| `POST` | `/staff/linked-roles/resync` | remet tous les comptes lies dans la file (`{"status":"queued","accounts":N}`) |
| `GET` | `/staff/linked-roles/users/{user_id}` | etat du lien d'un compte (jamais de jeton) |
| `POST` | `/staff/linked-roles/users/{user_id}/sync` | republie les metadonnees d'un compte |

`502` quand Discord refuse (schema invalide, jeton de bot absent, panne).

---

## Tally — Formulaires

### `POST /webhooks/tally`

Reçoit une soumission Tally. Identifie le formulaire via `formId`, vérifie la signature HMAC-SHA256 (base64) avec le `signing_secret` du formulaire, valide le champ caché `session` pour extraire et authentifier le `discord_id`, puis persiste la soumission et ses réponses.

**Auth :** aucune (signature Tally via `X-Tally-Signature`)

**Headers requis :**

| Header | Description |
|---|---|
| `X-Tally-Signature` | HMAC-SHA256 du body brut, encodé en base64 |

**Payload Tally (exemple) :**

```json
{
  "eventId": "...",
  "eventType": "FORM_RESPONSE",
  "data": {
    "responseId": "abc123",
    "submissionId": "abc123",
    "formId": "mYfOrM",
    "formName": "Mon formulaire",
    "fields": [
      { "key": "session", "label": "session", "type": "HIDDEN_FIELDS", "value": "123456789:hmac_hex" },
      { "key": "question_abc", "label": "Pseudo", "type": "INPUT_TEXT", "value": "John" }
    ]
  }
}
```

**Champ `session` :** format `discord_id:hmac_hex` — le HMAC est `HMAC-SHA256(TALLY_SESSION_SECRET, discord_id)`.

**Comportement :**
- Formulaire inconnu → ignoré silencieusement (200)
- Signature invalide → ignoré silencieusement (200)
- Session invalide → ignoré silencieusement (200)
- Soumission dupliquée → ignorée (idempotent)

**Réponse :** `{"received": true}`

---

### `GET /tally/session-hash`

Génère le token de session à injecter dans le champ caché `session` d'un formulaire Tally.

**Auth :** session cookie

**Réponse :**

```json
{ "session": "123456789012345678:abcdef1234567890abcdef1234567890abcdef1234567890abcdef1234567890" }
```

Format : `discord_id:hmac_hex` (HMAC-SHA256 du discord_id signé avec `TALLY_SESSION_SECRET`)

---

### `GET /staff/tally/forms`

Liste tous les formulaires enregistrés avec leur nombre de soumissions.

**Auth :** staff

**Réponse :**

```json
[
  { "form_id": "mYfOrM", "title": "Candidature", "created_at": "2026-06-01T00:00:00Z", "submission_count": 42 }
]
```

---

### `GET /staff/tally/forms/{form_id}`

Infos générales d'un formulaire (sans le `signing_secret`).

**Auth :** staff

**Réponse :**

```json
{ "form_id": "mYfOrM", "title": "Candidature", "created_at": "2026-06-01T00:00:00Z" }
```

**Erreurs :** `404` si formulaire inexistant

---

### `PUT /staff/tally/forms/{form_id}`

Crée ou met à jour un formulaire (enregistrement du `signing_secret` Tally).

**Auth :** staff

**Body :**

```json
{ "title": "Candidature modérateur", "signing_secret": "tally_secret_..." }
```

**Réponse :** formulaire créé/mis à jour (sans `signing_secret`)

**Erreurs :** `400` si `title` ou `signing_secret` manquant

---

### `GET /staff/tally/forms/{form_id}/submissions`

Liste les soumissions d'un formulaire avec pagination.

**Auth :** staff

**Query params :**

| Param | Type | Défaut | Description |
|---|---|---|---|
| `limit` | int | 50 | Max 200 |
| `offset` | int | 0 | Décalage |

**Réponse :**

```json
{
  "total": 42,
  "limit": 50,
  "offset": 0,
  "items": [
    {
      "submission_id": "abc123",
      "form_id": "mYfOrM",
      "discord_id": 123456789012345678,
      "status": "pending",
      "note": null,
      "created_at": "2026-06-07T12:00:00Z"
    }
  ]
}
```

**Erreurs :** `404` si formulaire inexistant

---

### `GET /staff/tally/submissions/{submission_id}`

Charge les infos générales d'une soumission + toutes ses réponses.

**Auth :** staff

**Réponse :**

```json
{
  "submission_id": "abc123",
  "form_id": "mYfOrM",
  "discord_id": 123456789012345678,
  "status": "pending",
  "note": null,
  "created_at": "2026-06-07T12:00:00Z",
  "answers": [
    { "id": 1, "submission_id": "abc123", "form_id": "mYfOrM", "key": "question_abc", "type": "INPUT_TEXT", "label": "Pseudo", "value": "John" }
  ]
}
```

**Erreurs :** `404` si soumission inexistante

---

### `PATCH /staff/tally/submissions/{submission_id}`

Met à jour le statut et/ou la note d'une soumission.

**Auth :** staff

**Body :**

```json
{ "status": "done", "note": "Candidature acceptée" }
```

| Champ | Type | Valeurs acceptées |
|---|---|---|
| `status` | string (optionnel) | `pending`, `done`, `rejected` |
| `note` | string (optionnel) | texte libre |

**Réponse :** soumission mise à jour

**Erreurs :** `400` si statut invalide ou ni `status` ni `note` fourni, `404` si soumission inexistante
