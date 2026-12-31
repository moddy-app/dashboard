import { useCallback, useEffect, useState, type ReactNode } from "react"
import { useTranslation } from "react-i18next"
import { useSearchParams } from "react-router-dom"
import { toast } from "sonner"

import {
  Action,
  ChannelRow,
  ChecksRow,
  ChoiceRow,
  ColorRow,
  DangerRow,
  DiscordMessageRow,
  EmptyState,
  ItemRow,
  LinkRow,
  ModulePage,
  Notice,
  NumberRow,
  PreviewRow,
  RolesRow,
  Section,
  SelectRow,
  SettingsPage,
  SwitchRow,
  TextRow,
  type KitIcon,
} from "@/components/kit"
import { AddIcon, DocsIcon, SocialIcon } from "@/components/kit/icons"
import { SocialMessagePreview } from "@/components/social/message-preview"
import { BlueskyIcon, InstagramIcon, RssIcon, TwitchIcon, YoutubeIcon } from "@/components/social-icons"
import { useGuildContext } from "@/contexts/GuildContext"
import { useSanctionGates } from "@/contexts/SanctionContext"
import { ApiError } from "@/lib/auth"
import { handleSaveError } from "@/lib/handle-error"
import { logger } from "@/lib/logger"
import { sanctionBlockedError } from "@/lib/sanctions"
import { customMessage, defaultMessage, PLATFORM_META, PLATFORM_ORDER, hexToInt, intToHex } from "@/lib/social-platforms"
import {
  addSocialSubscription,
  createCheckout,
  deleteSocialSubscription,
  getSocialCatalog,
  getSocialSubscriptions,
  updateSocialSubscription,
} from "@/services/guilds"
import type {
  SocialCatalog,
  SocialPlatform,
  SocialSubscription,
  SocialSubscriptionCreate,
  SocialSubscriptionUpdate,
} from "@/types/api"

// Module Social Notifications : la liste des comptes suivis, et la page d'un
// abonnement (`?item=<plateforme>:<cible>`, ou `?item=new`), dont le message a
// sa sous-page (`&view=message`) sur le même brouillon.

const MODULE_ID = "social_notifications"
const MESSAGE_MAX = 1500
const DESCRIPTION_LENGTH = { min: 20, default: 500, max: MESSAGE_MAX }
const NEW = "new"
const DOCS_URL = "https://docs.moddy.app"

const PLATFORM_ICONS: Record<SocialPlatform, KitIcon> = {
  youtube: YoutubeIcon,
  twitch: TwitchIcon,
  bluesky: BlueskyIcon,
  rss: RssIcon,
  instagram: InstagramIcon,
}

/** Ce que publie une plateforme, tant que le catalogue n'est pas là. */
const FALLBACK_KIND: Record<SocialPlatform, string> = {
  youtube: "video",
  twitch: "live",
  bluesky: "post",
  rss: "article",
  instagram: "post",
}

/** Erreurs d'ajout qui concernent le compte saisi. */
const ACCOUNT_ERRORS = [
  "handle_not_found",
  "channel_not_found",
  "user_not_found",
  "unsafe_url",
  "no_entries",
  "missing_identifier",
]
/** Erreurs qui concernent le choix de la plateforme. */
const PLATFORM_ERRORS = ["platform_disabled", "unknown_platform"]
const OTHER_ERRORS = ["invalid_content_types", "invalid_description_length", "not_supported", "twitch_not_configured", "fetch_failed", "bot_timeout"]

const subKey = (s: SocialSubscription) => `${s.platform}:${s.target_id}`

export function SocialNotificationsPage() {
  const { t } = useTranslation()
  const {
    selectedGuildId,
    modules,
    channels,
    isPremium,
    isLoadingGuild,
    isGuildReady,
    guildError,
    refreshGuildData,
    updateModule,
    disableModule,
  } = useGuildContext()
  const gates = useSanctionGates(selectedGuildId)
  const [searchParams, setSearchParams] = useSearchParams()

  const [loaded, setLoaded] = useState<{ guildId: string; items: SocialSubscription[] } | null>(null)
  const [catalog, setCatalog] = useState<SocialCatalog | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [pendingKey, setPendingKey] = useState<string | null>(null)
  const [upgrading, setUpgrading] = useState(false)

  /** `null` = pas encore chargés pour ce serveur. */
  const subscriptions = loaded && loaded.guildId === selectedGuildId ? loaded.items : null

  const setSubscriptions = (next: (items: SocialSubscription[]) => SocialSubscription[]) =>
    setLoaded((prev) => (prev ? { ...prev, items: next(prev.items) } : prev))

  const loadSubscriptions = useCallback(async () => {
    if (!selectedGuildId) return
    setLoadError(null)
    // Sans catalogue, l'écran marche : ni variables proposées, ni choix des contenus.
    getSocialCatalog(selectedGuildId)
      .then(setCatalog)
      .catch((e) => logger.warn(`module:${MODULE_ID}`, "Load catalog failed", e))
    try {
      const items = await getSocialSubscriptions(selectedGuildId)
      setLoaded({ guildId: selectedGuildId, items })
    } catch (e) {
      if (e instanceof ApiError && e.isNotFound) {
        setLoaded({ guildId: selectedGuildId, items: [] })
      } else {
        logger.error(`module:${MODULE_ID}`, "Load subscriptions failed", e)
        setLoadError(e instanceof Error ? e.message : "Failed to load subscriptions")
      }
    }
  }, [selectedGuildId])

  useEffect(() => {
    if (isGuildReady) void loadSubscriptions()
  }, [loadSubscriptions, isGuildReady])

  const list = subscriptions ?? []
  const limit = isPremium ? 5 : 1
  const isAtLimit = (platform: SocialPlatform) => list.filter((s) => s.platform === platform).length >= limit
  const canAddAny = PLATFORM_ORDER.some((p) => !PLATFORM_META[p].disabled && !isAtLimit(p))

  const open = (key: string | null) => setSearchParams(key ? { item: key } : {})

  const upgrade = async () => {
    setUpgrading(true)
    try {
      window.location.href = await createCheckout("monthly")
    } catch (e) {
      handleSaveError(e, { title: t("modules.social_notifications.errorGeneric") })
      setUpgrading(false)
    }
  }

  // Sous sanction, la souscription n'est pas proposée.
  const quotaNotice = (
    <Notice
      title={t("modules.social_notifications.quotaUpsell")}
      action={
        gates.canSubscribe
          ? { label: t("modules.social_notifications.upgrade"), onClick: () => void upgrade(), pending: upgrading }
          : undefined
      }
    />
  )

  // ── Écritures ─────────────────────────────────────────────────────────────

  const add = async (payload: SocialSubscriptionCreate) => {
    if (!selectedGuildId) return
    // Sous sanction, un module jamais configuré ne s'active pas : on le dit
    // avant de créer l'abonnement.
    if (!(MODULE_ID in modules) && list.length === 0 && !gates.canEnableNewModule) {
      throw sanctionBlockedError("new_module_blocked", gates.effective)
    }
    logger.event(`module:${MODULE_ID}`, "Add subscription", payload)
    const result = await addSocialSubscription(selectedGuildId, payload)
    const { platform, identifier, ...values } = payload
    setSubscriptions((items) => [
      ...items,
      {
        ...values,
        id: Date.now(),
        platform: result.platform ?? platform,
        target_id: result.target_id,
        identifier,
        display_name: result.display_name,
        avatar_url: result.avatar_url,
        enabled: true,
        created_at: new Date().toISOString(),
      },
    ])
    // Le module est implicitement activé dès qu'il existe une configuration.
    if (!(MODULE_ID in modules)) {
      try {
        await updateModule(MODULE_ID, { enabled: true, default_message: null })
      } catch (e) {
        logger.warn(`module:${MODULE_ID}`, "Could not enable module config", e)
      }
    }
    toast.success(t("modules.social_notifications.addedSuccess", { name: result.display_name ?? identifier }))
  }

  const update = async (sub: SocialSubscription, changes: SocialSubscriptionUpdate) => {
    if (!selectedGuildId) return
    logger.event(`module:${MODULE_ID}`, "Update subscription", { target: subKey(sub), update: changes })
    await updateSocialSubscription(selectedGuildId, sub.platform, sub.target_id, changes)
    setSubscriptions((items) => items.map((s) => (subKey(s) === subKey(sub) ? { ...s, ...changes } : s)))
  }

  const toggle = async (sub: SocialSubscription, enabled: boolean) => {
    setPendingKey(subKey(sub))
    try {
      await update(sub, { enabled })
      toast.success(t(`modules.social_notifications.${enabled ? "resumedSuccess" : "pausedSuccess"}`))
    } catch (e) {
      handleSaveError(e, { title: t("modules.saveError") })
    } finally {
      setPendingKey(null)
    }
  }

  const remove = async (sub: SocialSubscription) => {
    if (!selectedGuildId) return
    try {
      await deleteSocialSubscription(selectedGuildId, sub.platform, sub.target_id)
      const remaining = list.filter((s) => subKey(s) !== subKey(sub))
      setSubscriptions(() => remaining)
      // Plus aucune configuration → le module est implicitement désactivé.
      if (remaining.length === 0 && MODULE_ID in modules) {
        try {
          await disableModule(MODULE_ID)
        } catch (e) {
          logger.warn(`module:${MODULE_ID}`, "Could not disable module config", e)
        }
      }
      toast.success(t("modules.social_notifications.removedSuccess"))
      open(null)
    } catch (e) {
      handleSaveError(e, { title: t("modules.saveError") })
    }
  }

  // ── Rendu ─────────────────────────────────────────────────────────────────

  const loading = isLoadingGuild || !isGuildReady || (!subscriptions && !loadError)
  const ready = !loading && !guildError && !loadError
  const openKey = searchParams.get("item")
  const source = list.find((s) => subKey(s) === openKey)

  if (ready && openKey === NEW && canAddAny) {
    return (
      <NewSubscription
        catalog={catalog}
        isAtLimit={isAtLimit}
        upsell={!isPremium && PLATFORM_ORDER.some((p) => !PLATFORM_META[p].disabled && isAtLimit(p)) && quotaNotice}
        onAdd={add}
        onClose={() => open(null)}
      />
    )
  }

  if (ready && source) {
    return (
      <EditSubscription
        key={openKey}
        catalog={catalog}
        source={source}
        onSave={(changes) => update(source, changes)}
        onDelete={() => remove(source)}
        onClose={() => open(null)}
      />
    )
  }

  const describe = (sub: SocialSubscription) =>
    [
      t(`modules.social_notifications.platforms.${sub.platform}`),
      `#${channels.find((c) => String(c.id) === String(sub.channel_id))?.name ?? sub.channel_id}`,
      !!sub.content_types?.length &&
        sub.content_types.map((kind) => t(`modules.social_notifications.types.${kind}`)).join(", "),
      sub.mention_role_ids.length > 0 &&
        t("modules.social_notifications.rolesCount", { count: sub.mention_role_ids.length }),
    ]
      .filter(Boolean)
      .join(" · ")

  return (
    <ModulePage
      moduleId={MODULE_ID}
      loading={loading}
      error={guildError ?? loadError}
      onRetry={guildError ? refreshGuildData : loadSubscriptions}
      notice={!isPremium && !canAddAny && list.length > 0 && quotaNotice}
    >
      <Section
        title={t("modules.social_notifications.subscriptionsTitle")}
        description={t("modules.social_notifications.subscriptionsDescription", { limit })}
        action={
          list.length > 0 && (
            <Action
              label={t("modules.social_notifications.add")}
              icon={AddIcon}
              onClick={() => open(NEW)}
              disabled={!canAddAny}
            />
          )
        }
      >
        {list.length === 0 ? (
          <EmptyState
            icon={SocialIcon}
            title={t("modules.social_notifications.empty")}
            description={t("modules.social_notifications.emptyDescription")}
            action={<Action label={t("modules.social_notifications.add")} icon={AddIcon} onClick={() => open(NEW)} />}
          />
        ) : (
          list.map((sub) => (
            <ItemRow
              key={subKey(sub)}
              image={sub.avatar_url}
              icon={PLATFORM_ICONS[sub.platform]}
              title={sub.display_name || sub.identifier}
              description={describe(sub)}
              enabled={sub.enabled}
              onEnabledChange={(enabled) => void toggle(sub, enabled)}
              pending={pendingKey === subKey(sub)}
              onOpen={() => open(subKey(sub))}
            />
          ))
        )}
      </Section>
    </ModulePage>
  )
}

// ─── Brouillon d'un abonnement ────────────────────────────────────────────────

/** Ce qui se règle, à la création comme à la modification. */
interface Draft {
  channel_id: string | null
  /** `null` = message par défaut, qui suit le type publié. */
  message: string | null
  /** Vide = tout annoncer. */
  content_types: string[]
  /** Longueur maximale de `{description}`, `NaN` si le champ est vide. */
  description_length: number
  mention_role_ids: string[]
  /** Hex, `null` = couleur de la plateforme. */
  embed_color: string | null
  show_avatar: boolean
  show_media: boolean
}

/** Longueur de description à corriger ; elle ne compte que si le message s'en sert. */
function isLengthInvalid({ message, description_length: length }: Draft) {
  return (
    !!message?.includes("{description}") &&
    !(Number.isInteger(length) && length >= DESCRIPTION_LENGTH.min && length <= DESCRIPTION_LENGTH.max)
  )
}

function toBody(platform: SocialPlatform, draft: Draft, channelId: string) {
  return {
    channel_id: channelId,
    message: customMessage(platform, draft.message),
    content_types: draft.content_types,
    description_length: draft.message?.includes("{description}") ? draft.description_length : DESCRIPTION_LENGTH.default,
    mention_role_ids: draft.mention_role_ids,
    embed_color: draft.embed_color === null ? null : hexToInt(draft.embed_color),
    show_avatar: draft.show_avatar,
    show_media: draft.show_media,
  }
}

/** Traduit une erreur connue, sinon `null`. */
function useErrorText() {
  const { t } = useTranslation()
  return (code: string) => {
    if (code === "limit_reached_free") return t("modules.social_notifications.errorLimitFree")
    if (code === "limit_reached_premium") return t("modules.social_notifications.errorLimitPremium")
    if ([...ACCOUNT_ERRORS, ...PLATFORM_ERRORS, ...OTHER_ERRORS].includes(code)) {
      return t(`modules.social_notifications.errors.${code}`)
    }
    return null
  }
}

/** `&view=message` : la sous-page du message, sur le même brouillon. */
function useMessageView() {
  const [searchParams, setSearchParams] = useSearchParams()
  return {
    isOpen: searchParams.get("view") === "message",
    setOpen: (open: boolean) => {
      const next = new URLSearchParams(searchParams)
      if (open) next.set("view", "message")
      else next.delete("view")
      setSearchParams(next)
    },
  }
}

/** Le texte, la couleur ou les images s'écartent-ils des réglages d'origine ? */
function isCustomMessage(platform: SocialPlatform, draft: Draft) {
  const meta = PLATFORM_META[platform]
  return (
    customMessage(platform, draft.message) !== null ||
    draft.embed_color !== null ||
    // Un interrupteur que la plateforme ne propose pas ne compte pas.
    (meta.supportsAvatar && !draft.show_avatar) ||
    (meta.supportsMedia && !draft.show_media)
  )
}

interface DraftProps {
  catalog: SocialCatalog | null
  platform: SocialPlatform
  draft: Draft
  onChange: (changes: Partial<Draft>) => void
}

function RolesField({ draft, onChange }: Pick<DraftProps, "draft" | "onChange">) {
  const { t } = useTranslation()
  return (
    <RolesRow
      label={t("modules.social_notifications.mentionRoles")}
      value={draft.mention_role_ids}
      onChange={(mention_role_ids) => onChange({ mention_role_ids })}
    />
  )
}

function MessageLink({ custom, onClick }: { custom: boolean; onClick: () => void }) {
  const { t } = useTranslation()
  return (
    <LinkRow
      label={t("modules.social_notifications.message")}
      value={t(`modules.social_notifications.${custom ? "messageCustom" : "messageDefault"}`)}
      onClick={onClick}
    />
  )
}

/** Vidéos, shorts, lives : seulement si la plateforme en publie plusieurs. */
function TypesSection({ catalog, platform, draft, onChange }: DraftProps) {
  const { t } = useTranslation()
  const kinds = catalog?.platforms[platform]?.content_types ?? []
  if (kinds.length < 2) return null
  return (
    <Section title={t("modules.social_notifications.typesTitle")}>
      <ChecksRow
        required
        label={t("modules.social_notifications.typesTitle")}
        options={kinds.map((kind) => ({ value: kind, label: t(`modules.social_notifications.types.${kind}`) }))}
        value={draft.content_types.length > 0 ? draft.content_types : kinds}
        onChange={(next) => onChange({ content_types: next.length === kinds.length ? [] : kinds.filter((kind) => next.includes(kind)) })}
      />
    </Section>
  )
}

interface MessageSectionsProps extends DraftProps {
  withRoles?: boolean
  /** Le compte suivi, quand on le connaît. */
  account?: { name: string; avatar: string | null }
}

/** Contenu de la sous-page du message. */
function MessageSections({ catalog, platform, draft, onChange, withRoles, account }: MessageSectionsProps) {
  const { t } = useTranslation()
  const { selectedGuildId } = useGuildContext()
  const meta = PLATFORM_META[platform]
  const known = catalog?.platforms[platform]
  const kinds = draft.content_types.length > 0 ? draft.content_types : (known?.content_types ?? [FALLBACK_KIND[platform]])
  const [chosenKind, setKind] = useState<string | null>(null)
  const kind = chosenKind && kinds.includes(chosenKind) ? chosenKind : kinds[0]
  const maxLength = catalog?.max_message_length ?? MESSAGE_MAX
  return (
    <>
      <Section>
        {withRoles && <RolesField draft={draft} onChange={onChange} />}
        <DiscordMessageRow
          label={t("modules.social_notifications.messageText")}
          description={t("modules.social_notifications.messageHint")}
          value={draft.message ?? defaultMessage(platform, kinds[0])}
          onChange={(message) => onChange({ message })}
          placeholder={t("modules.social_notifications.messagePlaceholder")}
          maxLength={maxLength}
          variables={known?.variables.map((name) => `{${name}}`)}
          guildId={selectedGuildId ?? undefined}
        />
        {draft.message?.includes("{description}") && (
          <NumberRow
            label={t("modules.social_notifications.descriptionLength")}
            unit={t("modules.social_notifications.characters")}
            error={isLengthInvalid(draft) ? t("modules.social_notifications.errors.invalid_description_length", DESCRIPTION_LENGTH) : undefined}
            value={draft.description_length}
            onChange={(description_length) => onChange({ description_length })}
            min={DESCRIPTION_LENGTH.min}
            max={DESCRIPTION_LENGTH.max}
          />
        )}
      </Section>
      <Section title={t("modules.social_notifications.appearanceTitle")}>
        <ColorRow
          label={t("modules.social_notifications.embedColor")}
          value={draft.embed_color}
          onChange={(embed_color) => onChange({ embed_color })}
          defaultColor={meta.brandColor}
        />
        {meta.supportsAvatar && (
          <SwitchRow
            label={t("modules.social_notifications.showAvatar")}
            value={draft.show_avatar}
            onChange={(show_avatar) => onChange({ show_avatar })}
          />
        )}
        {meta.supportsMedia && (
          <SwitchRow
            label={t("modules.social_notifications.showMedia")}
            value={draft.show_media}
            onChange={(show_media) => onChange({ show_media })}
          />
        )}
      </Section>
      <Section title={t("modules.social_notifications.preview.title")} description={t("modules.social_notifications.preview.description")}>
        {kinds.length > 1 && (
          <ChoiceRow
            label={t("modules.social_notifications.preview.kind")}
            value={kind}
            onChange={setKind}
            options={kinds.map((value) => ({ value, label: t(`modules.social_notifications.types.${value}`) }))}
          />
        )}
        <PreviewRow>
          <SocialMessagePreview
            platform={platform}
            kind={kind}
            template={customMessage(platform, draft.message) ?? defaultMessage(platform, kind)}
            accent={hexToInt(draft.embed_color ?? meta.brandColor)}
            avatar={meta.supportsAvatar && draft.show_avatar}
            media={meta.supportsMedia && draft.show_media}
            limits={{ message: maxLength, description: isLengthInvalid(draft) ? DESCRIPTION_LENGTH.default : draft.description_length }}
            account={account}
          />
        </PreviewRow>
      </Section>
    </>
  )
}

function HelpAction() {
  const { t } = useTranslation()
  return (
    <Action
      label={t("modules.social_notifications.help")}
      icon={DocsIcon}
      onClick={() => window.open(DOCS_URL, "_blank", "noopener,noreferrer")}
    />
  )
}

// ─── Nouvel abonnement ────────────────────────────────────────────────────────

interface NewSubscriptionProps {
  catalog: SocialCatalog | null
  isAtLimit: (platform: SocialPlatform) => boolean
  /** Encart de passage à Max, quand une plateforme est pleine. */
  upsell: ReactNode
  onAdd: (payload: SocialSubscriptionCreate) => Promise<void>
  onClose: () => void
}

function NewSubscription({ catalog, isAtLimit, upsell, onAdd, onClose }: NewSubscriptionProps) {
  const { t } = useTranslation()
  const errorText = useErrorText()
  const messageView = useMessageView()

  const blank = (platform: SocialPlatform): Draft => ({
    channel_id: null,
    message: null,
    content_types: [],
    description_length: DESCRIPTION_LENGTH.default,
    mention_role_ids: [],
    embed_color: null,
    show_avatar: PLATFORM_META[platform].supportsAvatar,
    show_media: PLATFORM_META[platform].supportsMedia,
  })

  const [platform, setPlatform] = useState<SocialPlatform>(
    () => PLATFORM_ORDER.find((p) => !PLATFORM_META[p].disabled && !isAtLimit(p)) ?? "youtube"
  )
  const [identifier, setIdentifier] = useState("")
  const [draft, setDraft] = useState(() => blank(platform))
  const [errors, setErrors] = useState<{ platform?: string; identifier?: string; channel?: string }>({})
  const [saving, setSaving] = useState(false)

  const patch = (changes: Partial<Draft>) => {
    setDraft((prev) => ({ ...prev, ...changes }))
    if (changes.channel_id !== undefined) setErrors((prev) => ({ ...prev, channel: undefined }))
  }

  const changePlatform = (value: string) => {
    const next = value as SocialPlatform
    const fresh = blank(next)
    setPlatform(next)
    setErrors({})
    setDraft((prev) => ({
      ...prev,
      embed_color: null,
      show_avatar: fresh.show_avatar,
      show_media: fresh.show_media,
      content_types: [],
      message: customMessage(platform, prev.message),
    }))
  }

  const submit = async () => {
    const found = {
      identifier: identifier.trim() ? undefined : t("modules.social_notifications.errorIdentifierRequired"),
      channel: draft.channel_id ? undefined : t("modules.social_notifications.errorChannelRequired"),
    }
    setErrors(found)
    if (found.identifier || !draft.channel_id) return
    if (isLengthInvalid(draft)) {
      messageView.setOpen(true)
      return
    }

    setSaving(true)
    try {
      await onAdd({ platform, identifier: identifier.trim(), ...toBody(platform, draft, draft.channel_id) })
      onClose()
    } catch (e) {
      logger.error(`module:${MODULE_ID}`, "Save failed", e)
      const code = e instanceof ApiError ? e.message : ""
      const text = errorText(code)
      if (!text) handleSaveError(e, { title: t("modules.social_notifications.errorGeneric") })
      else if (ACCOUNT_ERRORS.includes(code)) setErrors({ identifier: text })
      else if (PLATFORM_ERRORS.includes(code) || code.startsWith("limit_reached")) setErrors({ platform: text })
      else toast.error(text)
    } finally {
      setSaving(false)
    }
  }

  if (messageView.isOpen) {
    return (
      <SettingsPage
        title={t("modules.social_notifications.message")}
        back={{ label: t("modules.social_notifications.addTitle"), onClick: () => messageView.setOpen(false), parent: { label: t("modules.social_notifications.name"), onClick: onClose } }}
        actions={<HelpAction />}
      >
        <MessageSections catalog={catalog} platform={platform} draft={draft} onChange={patch} withRoles />
      </SettingsPage>
    )
  }

  return (
    <SettingsPage
      title={t("modules.social_notifications.addTitle")}
      back={{ label: t("modules.social_notifications.name"), onClick: onClose }}
      primary={{ label: t("modules.social_notifications.add"), onClick: () => void submit(), pending: saving }}
      notice={upsell}
    >
      <Section>
        <SelectRow
          label={t("modules.social_notifications.platform")}
          error={errors.platform}
          value={platform}
          onChange={changePlatform}
          options={PLATFORM_ORDER.map((p) => {
            const name = t(`modules.social_notifications.platforms.${p}`)
            const reason = PLATFORM_META[p].disabled ? "reserved" : isAtLimit(p) ? "full" : null
            return {
              value: p,
              label: reason ? `${name} · ${t(`modules.social_notifications.${reason}`)}` : name,
              icon: PLATFORM_ICONS[p],
              disabled: reason !== null,
            }
          })}
        />
        <TextRow
          label={t("modules.social_notifications.identifier")}
          description={t(`modules.social_notifications.identifierHint.${platform}`)}
          error={errors.identifier}
          value={identifier}
          onChange={(value) => {
            setIdentifier(value)
            setErrors((prev) => ({ ...prev, identifier: undefined }))
          }}
          placeholder={t(`modules.social_notifications.identifierPlaceholder.${platform}`)}
        />
        <ChannelRow
          label={t("modules.social_notifications.channel")}
          error={errors.channel}
          value={draft.channel_id}
          onChange={(channel_id) => patch({ channel_id })}
          placeholder={t("modules.selectChannel")}
        />
        <MessageLink
          custom={isCustomMessage(platform, draft) || draft.mention_role_ids.length > 0}
          onClick={() => messageView.setOpen(true)}
        />
      </Section>
      <TypesSection catalog={catalog} platform={platform} draft={draft} onChange={patch} />
    </SettingsPage>
  )
}

// ─── Abonnement existant ──────────────────────────────────────────────────────

interface EditSubscriptionProps {
  catalog: SocialCatalog | null
  source: SocialSubscription
  onSave: (changes: SocialSubscriptionUpdate) => Promise<void>
  onDelete: () => Promise<void>
  onClose: () => void
}

function EditSubscription({ catalog, source, onSave, onDelete, onClose }: EditSubscriptionProps) {
  const { t } = useTranslation()
  const errorText = useErrorText()
  const messageView = useMessageView()
  const name = source.display_name || source.identifier

  const saved: Draft = {
    channel_id: String(source.channel_id),
    message: customMessage(source.platform, source.message),
    content_types: source.content_types ?? [],
    description_length: source.description_length ?? DESCRIPTION_LENGTH.default,
    mention_role_ids: source.mention_role_ids.map(String),
    embed_color: source.embed_color === null ? null : intToHex(source.embed_color),
    show_avatar: source.show_avatar,
    show_media: source.show_media,
  }
  const [draft, setDraft] = useState(saved)
  const [saving, setSaving] = useState(false)

  const patch = (changes: Partial<Draft>) => setDraft((prev) => ({ ...prev, ...changes }))
  const dirty =
    !!draft.channel_id &&
    JSON.stringify(toBody(source.platform, draft, draft.channel_id)) !== JSON.stringify(toBody(source.platform, saved, String(source.channel_id)))

  const save = async () => {
    if (!draft.channel_id) return
    if (isLengthInvalid(draft)) {
      toast.error(t("modules.social_notifications.errors.invalid_description_length", DESCRIPTION_LENGTH))
      return
    }
    setSaving(true)
    try {
      await onSave({ ...toBody(source.platform, draft, draft.channel_id), enabled: source.enabled })
      toast.success(t("modules.saved"))
    } catch (e) {
      logger.error(`module:${MODULE_ID}`, "Save failed", e)
      const text = errorText(e instanceof ApiError ? e.message : "")
      if (text) toast.error(text)
      else handleSaveError(e, { title: t("modules.social_notifications.errorGeneric") })
    } finally {
      setSaving(false)
    }
  }

  const form = { dirty, saving, onSave: save, onDiscard: () => setDraft(saved) }

  if (messageView.isOpen) {
    return (
      <SettingsPage
        title={t("modules.social_notifications.message")}
        back={{ label: name, onClick: () => messageView.setOpen(false), parent: { label: t("modules.social_notifications.name"), onClick: onClose } }}
        actions={<HelpAction />}
        form={form}
      >
        <MessageSections
          catalog={catalog}
          platform={source.platform}
          draft={draft}
          onChange={patch}
          account={{ name, avatar: source.avatar_url }}
        />
      </SettingsPage>
    )
  }

  return (
    <SettingsPage
      title={name}
      description={`${t(`modules.social_notifications.platforms.${source.platform}`)} · ${source.identifier}`}
      back={{ label: t("modules.social_notifications.name"), onClick: onClose }}
      form={form}
    >
      <Section>
        <ChannelRow
          label={t("modules.social_notifications.channel")}
          value={draft.channel_id}
          onChange={(channel_id) => patch({ channel_id })}
          placeholder={t("modules.selectChannel")}
        />
        <RolesField draft={draft} onChange={patch} />
        <MessageLink custom={isCustomMessage(source.platform, draft)} onClick={() => messageView.setOpen(true)} />
      </Section>
      <TypesSection catalog={catalog} platform={source.platform} draft={draft} onChange={patch} />
      <Section>
        <DangerRow
          label={t("modules.social_notifications.deleteTitle")}
          action={t("modules.social_notifications.delete")}
          confirm={{
            title: t("modules.social_notifications.confirmDeleteTitle"),
            description: t("modules.social_notifications.confirmDeleteDescription", { name }),
          }}
          onConfirm={onDelete}
        />
      </Section>
    </SettingsPage>
  )
}
