import {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  useMemo,
  useRef,
  type ReactNode,
} from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation, useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import type { Guild, User } from '@/lib/auth'
import type { GuildDetail, ModuleState, Channel, Role, ModuleConfig, GuildStats, GuildPremium } from '@/types/api'
import {
  getGuildDiscordData,
  getGuild,
  getChannels,
  getRoles,
  getModules,
  getGuildStats,
  getGuildPremium,
  updateModule as apiUpdateModule,
  disableModule as apiDisableModule,
  setModuleState as apiSetModuleState,
} from '@/services/guilds'
import { ApiError, refreshGuilds as apiRefreshGuilds } from '@/lib/auth'
import { usePremiumGuilds } from '@/hooks/usePremiumGuilds'
import { useSanctions } from '@/contexts/SanctionContext'
import { levelRank, sanctionBlockedError } from '@/lib/sanctions'
import { logger } from '@/lib/logger'

// ─── Types du contexte ────────────────────────────────────────────────────────

export interface GuildContextValue {
  // Données globales
  guilds: Guild[]
  user: User
  // Serveur sélectionné
  selectedGuildId: string | null
  selectGuild: (id: string) => void
  // Données du serveur sélectionné
  guildDetail: GuildDetail | null
  channels: Channel[]
  roles: Role[]
  modules: Record<string, ModuleConfig>
  stats: GuildStats | null
  /** Serveur premium (attribut PREMIUM, stats, ou abonnement actif lié). */
  isPremium: boolean
  isLoadingGuild: boolean
  /**
   * `true` seulement quand les données du serveur *sélectionné* ont fini d'être
   * chargées (succès ou échec). Sert de garde aux pages de configuration : tant
   * que c'est `false`, elles ne doivent pas monter leurs formulaires, sinon
   * ceux-ci s'initialisent sur des `channels`/`modules` vides (cas typique :
   * arrivée directe sur l'URL d'un module).
   */
  isGuildReady: boolean
  guildError: string | null
  // Actions
  refreshGuildData: () => Promise<void>
  /** Redemande la liste des serveurs à Discord, sans recharger la page, et dit le résultat. */
  refreshGuildList: () => Promise<void>
  /** Vrai aussi pendant l'actualisation automatique du chargement. */
  isRefreshingGuilds: boolean
  updateModule: (moduleId: string, config: Record<string, unknown>) => Promise<void>
  disableModule: (moduleId: string) => Promise<void>
  /**
   * Change l'état d'un module (actif / en pause / simulation) en gardant sa
   * config : l'API remplace tout, la config est donc relue puis renvoyée en
   * entier avec le nouveau `state`. `modules` est aligné sur la réponse.
   */
  setModuleState: (moduleId: string, state: ModuleState) => Promise<void>
  /**
   * Aligne l'état local sur une écriture faite hors du contexte (module ayant
   * son propre service, comme `altguard`). `null` = module supprimé. Sans ça,
   * la vue d'ensemble et la sidebar gardent l'état d'avant la sauvegarde
   * jusqu'au prochain chargement du serveur.
   */
  syncModule: (moduleId: string, config: Record<string, unknown> | null) => void
}

// eslint-disable-next-line react-refresh/only-export-components -- fourni en données fictives par la galerie /design
export const GuildContext = createContext<GuildContextValue | null>(null)

// ─── Actualisation automatique ────────────────────────────────────────────────

const LAST_REFRESH_KEY = 'moddy_guilds_refreshed_at'
/** Recharger en boucle, ou rouvrir plusieurs onglets d'un coup, n'interroge Discord qu'une fois. */
const AUTO_REFRESH_GAP_MS = 10_000

/** Réserve l'actualisation automatique : faux si un autre chargement vient de la faire. */
function claimAutoRefresh(): boolean {
  try {
    const elapsed = Date.now() - Number(localStorage.getItem(LAST_REFRESH_KEY))
    if (elapsed >= 0 && elapsed < AUTO_REFRESH_GAP_MS) return false
    localStorage.setItem(LAST_REFRESH_KEY, String(Date.now()))
  } catch {
    /* stockage indisponible : on actualise */
  }
  return true
}

// ─── Provider ────────────────────────────────────────────────────────────────

interface GuildProviderProps {
  guilds: Guild[]
  user: User
  children: ReactNode
}

export function GuildProvider({ guilds: initialGuilds, user: initialUser, children }: GuildProviderProps) {
  const { t } = useTranslation()
  const location = useLocation()
  const navigate = useNavigate()

  // Extrait le guildId depuis l'URL : /servers/:guildId/...
  const urlGuildId =
    location.pathname.match(/^\/servers\/(\d+)/)?.[1] ?? null

  const [guilds, setGuilds] = useState(initialGuilds)
  const user = useMemo(() => ({ ...initialUser, guilds }), [initialUser, guilds])
  const [isRefreshingGuilds, setIsRefreshingGuilds] = useState(false)
  const refreshInFlight = useRef(false)
  // Retour d'installation : la session contient déjà le nouveau serveur, que Discord
  // peut ne pas encore lister. L'adresse est lue ici, avant d'être nettoyée.
  const [justInstalled] = useState(() => new URLSearchParams(location.search).has('installed'))

  const [selectedGuildId, setSelectedGuildId] = useState<string | null>(urlGuildId)
  const [guildDetail, setGuildDetail] = useState<GuildDetail | null>(null)
  const [channels, setChannels] = useState<Channel[]>([])
  const [roles, setRoles] = useState<Role[]>([])
  const [modules, setModules] = useState<Record<string, ModuleConfig>>({})
  const [stats, setStats] = useState<GuildStats | null>(null)
  const [premium, setPremium] = useState<GuildPremium | null>(null)
  // Démarre à `true` quand l'URL cible déjà un serveur : le chargement est lancé
  // dans un effet, donc sans ça le premier rendu passerait pour « chargé ».
  const [isLoadingGuild, setIsLoadingGuild] = useState(urlGuildId !== null)
  // Dernier serveur dont le chargement est allé au bout (succès ou erreur).
  const [loadedGuildId, setLoadedGuildId] = useState<string | null>(null)
  const [guildError, setGuildError] = useState<string | null>(null)

  // Charge les données du serveur sélectionné
  const loadGuildData = useCallback(async (guildId: string, silent = false) => {
    logger.event('guild', `Loading data for guild ${guildId}`)
    const start = performance.now()
    // Actualiser ne démonte pas les pages : leurs brouillons seraient perdus.
    if (!silent) setIsLoadingGuild(true)
    setGuildError(null)
    try {
      // Essaie l'endpoint combiné /discord d'abord (guild + channels + roles en 1 appel)
      // Si 404 (guild pas en base), fallback sur les appels séparés
      let guildInfo = null
      let channelList: Channel[] = []
      let roleList: Role[] = []

      try {
        const discordData = await getGuildDiscordData(guildId)
        guildInfo = discordData.guild
        channelList = discordData.channels
        roleList = discordData.roles
      } catch (e) {
        if (e instanceof ApiError && e.isNotFound) {
          logger.warn('guild', `Guild ${guildId} not in DB — falling back to separate calls`)
          // Guild pas en base → on récupère juste les infos de base Discord
          guildInfo = await getGuild(guildId)
          // Channels et roles peuvent ne pas être disponibles non plus
          try {
            [channelList, roleList] = await Promise.all([
              getChannels(guildId),
              getRoles(guildId),
            ])
          } catch (err) {
            logger.warn('guild', `Channels/roles unavailable for ${guildId}`, err)
          }
        } else {
          throw e
        }
      }

      // Modules, stats et premium — pas critiques, on les charge en parallèle
      const [modulesData, statsData, premiumData] = await Promise.allSettled([
        getModules(guildId),
        getGuildStats(guildId),
        getGuildPremium(guildId),
      ])

      if (modulesData.status === 'rejected') logger.warn('guild', `Modules failed for ${guildId}`, modulesData.reason)
      if (statsData.status === 'rejected') logger.warn('guild', `Stats failed for ${guildId}`, statsData.reason)
      if (premiumData.status === 'rejected') logger.warn('guild', `Premium failed for ${guildId}`, premiumData.reason)

      setGuildDetail(guildInfo)
      setChannels(channelList)
      setRoles(roleList)
      const loadedModules = modulesData.status === 'fulfilled' ? (modulesData.value ?? {}) : {}
      setModules(loadedModules)
      setStats(statsData.status === 'fulfilled' ? statsData.value : null)
      setPremium(premiumData.status === 'fulfilled' ? premiumData.value : null)

      const duration = Math.round(performance.now() - start)
      logger.success('guild', `Loaded guild ${guildId} in ${duration}ms`, {
        channels: channelList.length,
        roles: roleList.length,
        modules: Object.keys(loadedModules).length,
        hasStats: statsData.status === 'fulfilled',
      })
    } catch (e) {
      const duration = Math.round(performance.now() - start)
      logger.error('guild', `Failed to load guild ${guildId} after ${duration}ms`, e)
      setGuildError(e instanceof Error ? e.message : 'Failed to load guild data')
      setGuildDetail(null)
      setChannels([])
      setRoles([])
      setModules({})
      setStats(null)
      setPremium(null)
    } finally {
      setLoadedGuildId(guildId)
      setIsLoadingGuild(false)
    }
  }, [])

  // Synchronise le guildId depuis l'URL
  useEffect(() => {
    if (urlGuildId !== selectedGuildId) {
      setSelectedGuildId(urlGuildId)
    }
  }, [urlGuildId]) // eslint-disable-line react-hooks/exhaustive-deps

  // Un serveur ouvert par son adresse peut n'entrer dans la liste qu'une fois celle-ci
  // actualisée : son premier chargement a été refusé, il faut le refaire.
  const isListed = guilds.some((g) => String(g.id) === selectedGuildId)

  // Charge les données quand le guildId change
  useEffect(() => {
    if (selectedGuildId) {
      setIsLoadingGuild(true)
      loadGuildData(selectedGuildId)
    } else {
      setLoadedGuildId(null)
      setGuildDetail(null)
      setChannels([])
      setRoles([])
      setModules({})
      setStats(null)
      setPremium(null)
    }
  }, [selectedGuildId, isListed, loadGuildData])

  const selectGuild = useCallback(
    (id: string) => {
      logger.event('guild', `Selecting guild ${id}`)
      // Le serveur suit l'URL : si un brouillon retient la navigation, rien ne change.
      // Préserve ?debug=true si présent dans l'URL actuelle
      const debugParam = new URLSearchParams(location.search).get('debug')
      const query = debugParam ? `?debug=${debugParam}` : ''
      navigate(`/servers/${id}${query}`)
    },
    [navigate, location.search]
  )

  const refreshGuildData = useCallback(async () => {
    if (selectedGuildId) {
      logger.event('guild', `Manually refreshing guild ${selectedGuildId}`)
      await loadGuildData(selectedGuildId, guildError === null)
    }
  }, [selectedGuildId, loadGuildData, guildError])

  const reloadGuildList = useCallback(async (announce: boolean) => {
    if (refreshInFlight.current) return
    refreshInFlight.current = true
    setIsRefreshingGuilds(true)
    try {
      const { guilds: fresh, stale } = await apiRefreshGuilds()
      setGuilds(fresh)
      if (announce && stale) toast.warning(t('guildSelection.refreshStale'))
      else if (announce) toast.success(t('guildSelection.refreshed'))
    } catch (e) {
      logger.warn('guild', 'Guild list refresh failed', e)
      if (announce) toast.error(t('guildSelection.refreshError'))
    } finally {
      refreshInFlight.current = false
      setIsRefreshingGuilds(false)
    }
  }, [t])

  const refreshGuildList = useCallback(() => reloadGuildList(true), [reloadGuildList])

  // `/auth/me` rend la liste enregistrée à la connexion : à chaque chargement, on la
  // réaligne sur Discord en arrière-plan, sans retarder l'affichage.
  useEffect(() => {
    // Le créneau est pris même après une installation : un rechargement immédiat attend aussi.
    if (claimAutoRefresh() && !justInstalled) void reloadGuildList(false)
  }, [reloadGuildList, justInstalled])

  // ── Sanctions globales ──────────────────────────────────────────────────
  // Une sanction (compte OU serveur, le plus sévère des deux) interdit
  // *l'activation* d'un module qui n'existe pas encore. Un module déjà
  // configuré reste pleinement modifiable, sous-ressources comprises.
  const sanctions = useSanctions()
  const { ensureGuild } = sanctions

  // Le statut du serveur sélectionné est chargé dès qu'on entre dessus (cache
  // 60 s côté back-end comme côté client) : les verrous d'UI n'attendent pas
  // qu'un composant particulier le demande.
  useEffect(() => {
    ensureGuild(selectedGuildId)
  }, [selectedGuildId, ensureGuild])

  const newModuleBlock = useCallback(
    (moduleId: string) => {
      if (sanctions.isExempt || !selectedGuildId) return null
      if (modules[moduleId]) return null // déjà configuré → édition libre
      const guild = sanctions.guildStatus(selectedGuildId)
      const guildRestricted =
        levelRank(guild?.level ?? sanctions.guildLevel(selectedGuildId)) >= levelRank('limited')
      if (sanctions.user.restricted) return sanctions.user
      if (guildRestricted && guild) return guild
      if (guildRestricted) {
        return {
          subject_type: 'discord_guild' as const,
          subject_id: String(selectedGuildId),
          level: sanctions.guildLevel(selectedGuildId),
          action: null,
          suspended: sanctions.guildLevel(selectedGuildId) === 'suspended',
          restricted: true,
          sanctions: [],
        }
      }
      return null
    },
    [sanctions, selectedGuildId, modules]
  )

  const updateModule = useCallback(
    async (moduleId: string, config: Record<string, unknown>) => {
      if (!selectedGuildId) return
      // Sous sanction, on ne peut plus *créer* un module — l'éditer reste permis.
      // On refuse ici plutôt que d'attendre le 403 : le message est le même,
      // mais le formulaire n'est pas envoyé pour rien.
      const blocked = newModuleBlock(moduleId)
      if (blocked) {
        logger.warn('module', `Blocked new module ${moduleId} — global sanction`, blocked.level)
        throw sanctionBlockedError('new_module_blocked', blocked)
      }
      logger.event('module', `Updating ${moduleId} for guild ${selectedGuildId}`, config)
      try {
        await apiUpdateModule(selectedGuildId, moduleId, config)
        setModules((prev) => ({ ...prev, [moduleId]: config as unknown as ModuleConfig }))
        logger.success('module', `Updated ${moduleId} for guild ${selectedGuildId}`)
      } catch (e) {
        logger.error('module', `Failed to update ${moduleId} for guild ${selectedGuildId}`, e)
        throw e
      }
    },
    [selectedGuildId, newModuleBlock]
  )

  const disableModule = useCallback(
    async (moduleId: string) => {
      if (!selectedGuildId) return
      logger.event('module', `Disabling ${moduleId} for guild ${selectedGuildId}`)
      try {
        await apiDisableModule(selectedGuildId, moduleId)
        setModules((prev) => {
          const next = { ...prev }
          delete next[moduleId]
          return next
        })
        logger.success('module', `Disabled ${moduleId} for guild ${selectedGuildId}`)
      } catch (e) {
        logger.error('module', `Failed to disable ${moduleId} for guild ${selectedGuildId}`, e)
        throw e
      }
    },
    [selectedGuildId]
  )

  const setModuleState = useCallback(
    async (moduleId: string, state: ModuleState) => {
      if (!selectedGuildId) return
      logger.event('module', `Setting ${moduleId} to ${state} for guild ${selectedGuildId}`)
      try {
        const saved = await apiSetModuleState(selectedGuildId, moduleId, state)
        setModules((prev) => ({ ...prev, [moduleId]: saved as unknown as ModuleConfig }))
      } catch (e) {
        logger.error('module', `Failed to set state of ${moduleId}`, e)
        throw e
      }
    },
    [selectedGuildId]
  )

  const syncModule = useCallback(
    (moduleId: string, config: Record<string, unknown> | null) => {
      setModules((prev) => {
        const next = { ...prev }
        if (config === null) delete next[moduleId]
        else next[moduleId] = config as unknown as ModuleConfig
        return next
      })
    },
    []
  )

  // Premium = le serveur est lié à l'abonnement Max actif de l'utilisateur
  // (cf. API_ENDPOINTS.md → GET /stripe/subscription). On n'utilise PAS l'attribut
  // PREMIUM de la guilde. `/guilds/{id}/premium` (jointure subscription_servers)
  // sert de signal de secours côté serveur.
  const premiumIds = usePremiumGuilds()
  const isPremium =
    (selectedGuildId != null && premiumIds.has(String(selectedGuildId))) ||
    premium?.is_premium === true

  return (
    <GuildContext.Provider
      value={{
        guilds,
        user,
        selectedGuildId,
        selectGuild,
        guildDetail,
        channels,
        roles,
        modules,
        stats,
        isPremium,
        isLoadingGuild,
        isGuildReady: selectedGuildId !== null && loadedGuildId === selectedGuildId,
        guildError,
        refreshGuildData,
        refreshGuildList,
        isRefreshingGuilds,
        updateModule,
        disableModule,
        setModuleState,
        syncModule,
      }}
    >
      {children}
    </GuildContext.Provider>
  )
}

// ─── Hook ─────────────────────────────────────────────────────────────────────

export function useGuildContext() {
  const ctx = useContext(GuildContext)
  if (!ctx) throw new Error('useGuildContext must be used within GuildProvider')
  return ctx
}
