import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react"
import { useTranslation } from "react-i18next"
import { useSearchParams } from "react-router-dom"
import { toast } from "sonner"

import {
  Action,
  ChannelRow,
  ChoiceRow,
  DangerRow,
  DurationRow,
  EmptyState,
  ItemRow,
  LinkRow,
  ModulePage,
  Notice,
  RolesRow,
  Section,
  SelectRow,
  SettingsPage,
  Status,
  SwitchRow,
} from "@/components/kit"
import { AddIcon, BumpIcon } from "@/components/kit/icons"
import { useGuildContext } from "@/contexts/GuildContext"
import { useSanctionGates } from "@/contexts/SanctionContext"
import { ApiError } from "@/lib/auth"
import {
  bumpChannels,
  bumpReminderNotices,
  bumpRoles,
  directoryIconUrl,
  formatInterval,
  hasDuplicateTarget,
  isBumpConfigValid,
  isSameBumpConfig,
  newBumpReminderDraft,
  overQuotaDirectories,
  serializeBumpConfig,
  usedByDirectory,
  validateBumpReminder,
} from "@/lib/bump-reminder"
import type { BumpNotice, BumpReminderDraft, BumpReminderField } from "@/lib/bump-reminder"
import { handleSaveError } from "@/lib/handle-error"
import { logger } from "@/lib/logger"
import { sanctionBlockedError } from "@/lib/sanctions"
import {
  deleteBumpConfig,
  getBumpCatalog,
  getBumpConfig,
  getBumpDiagnostics,
  saveBumpConfig,
} from "@/services/bump-reminder"
import type { Channel, Role } from "@/types/api"
import type { BumpCatalog, BumpDiagnostics } from "@/types/bump-reminder"

// Rappels de bump : la liste, la page d'un rappel (`?item=<id>`, ou
// `?item=new`) et ses mentions (`&view=mentions`), dans le même brouillon.
// Chaque écriture envoie la liste complète.

const MODULE_ID = "bump_reminder"
const K = "modules.bump_reminder"
const NEW = "new"

export function BumpReminderPage() {
  const { selectedGuildId, isLoadingGuild, isGuildReady, guildError, refreshGuildData } = useGuildContext()

  if (guildError || isLoadingGuild || !isGuildReady || !selectedGuildId) {
    return (
      <ModulePage moduleId={MODULE_ID} loading={!guildError} error={guildError} onRetry={refreshGuildData}>
        {null}
      </ModulePage>
    )
  }
  return <BumpReminderView key={selectedGuildId} guildId={selectedGuildId} />
}

function BumpReminderView({ guildId }: { guildId: string }) {
  const { t } = useTranslation()
  const { channels, roles, user, syncModule } = useGuildContext()
  const gates = useSanctionGates(guildId)
  const [searchParams, setSearchParams] = useSearchParams()

  const [catalog, setCatalog] = useState<BumpCatalog | null>(null)
  const [reminders, setReminders] = useState<BumpReminderDraft[] | null>(null)
  const [isConfigured, setIsConfigured] = useState(false)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [isSaving, setIsSaving] = useState(false)
  /** Refus du serveur (quota, vérification Discord) : texte lisible. */
  const [serverError, setServerError] = useState<string | null>(null)
  const [diagnostics, setDiagnostics] = useState<BumpDiagnostics | null>(null)

  const textChannels = useMemo(() => bumpChannels(channels), [channels])
  const roleOptions = useMemo(() => bumpRoles(roles, guildId), [roles, guildId])

  const loadDiagnostics = useCallback(async () => {
    try {
      setDiagnostics(await getBumpDiagnostics(guildId))
    } catch (e) {
      // Complément : un échec n'affiche rien, ce n'est pas un diagnostic négatif.
      logger.warn(`module:${MODULE_ID}`, "Diagnostics failed", e)
    }
  }, [guildId])

  const loadCatalog = useCallback(async () => {
    try {
      setCatalog(await getBumpCatalog(guildId))
    } catch (e) {
      logger.warn(`module:${MODULE_ID}`, "Catalog refresh failed", e)
    }
  }, [guildId])

  useEffect(() => {
    let cancelled = false
    const load = async () => {
      try {
        // Le catalogue d'abord : sans lui, ni annuaires ni limites.
        const [nextCatalog, config] = await Promise.all([getBumpCatalog(guildId), getBumpConfig(guildId)])
        if (cancelled) return
        setCatalog(nextCatalog)
        setIsConfigured(config !== null)
        setReminders(config ?? [])
      } catch (e) {
        if (cancelled) return
        logger.error(`module:${MODULE_ID}`, "Load failed", e)
        setLoadError(e instanceof Error ? e.message : "Failed to load module config")
      }
    }
    void load()
    void loadDiagnostics()
    return () => {
      cancelled = true
    }
  }, [guildId, loadDiagnostics])

  /**
   * Écrit la liste complète (PUT) et **remplace** l'état local par la réponse :
   * elle porte les `id` générés, sans quoi l'écriture suivante recréerait
   * l'entrée. Renvoie la liste enregistrée, ou `null` en cas d'échec.
   */
  const persist = async (next: BumpReminderDraft[], opts: { validate: boolean }) => {
    if (!catalog) return null
    if (!isConfigured && !gates.canEnableNewModule) {
      handleSaveError(sanctionBlockedError("new_module_blocked", gates.effective), {
        title: t("modules.saveError"),
      })
      return null
    }
    if (opts.validate && !isBumpConfigValid(next, catalog.limits, guildId)) {
      toast.error(t("modules.saveError"), { description: t(`${K}.errors.fixReminders`) })
      return null
    }
    logger.event(`module:${MODULE_ID}`, "Save", { count: next.length })
    setIsSaving(true)
    setServerError(null)
    try {
      const saved = await saveBumpConfig(guildId, next)
      setReminders(saved)
      setIsConfigured(true)
      syncModule(MODULE_ID, { ...serializeBumpConfig(saved) })
      toast.success(t(`${K}.saved`))
      void loadCatalog()
      void loadDiagnostics()
      return saved
    } catch (e) {
      logger.error(`module:${MODULE_ID}`, "Save failed", e)
      // 422 texte (quota, vérification Discord) : lisible, affiché tel quel.
      if (e instanceof ApiError && e.status === 422 && e.validationIssues.length === 0) {
        setServerError(e.message)
        toast.error(t("modules.saveError"), { description: e.message })
      } else {
        handleSaveError(e, { title: t("modules.saveError") })
      }
      return null
    } finally {
      setIsSaving(false)
    }
  }

  /** Réinitialisation (menu de l'en-tête) : DELETE, puis liste vide. */
  const reset = async () => {
    logger.event(`module:${MODULE_ID}`, "Delete")
    await deleteBumpConfig(guildId)
    setReminders([])
    setIsConfigured(false)
    setServerError(null)
    syncModule(MODULE_ID, null)
    void loadCatalog()
    void loadDiagnostics()
  }

  if (loadError || !reminders || !catalog) {
    return (
      <ModulePage moduleId={MODULE_ID} loading={!loadError} error={loadError} onRetry={() => window.location.reload()}>
        {null}
      </ModulePage>
    )
  }

  const { limits } = catalog
  const counts = usedByDirectory(reminders)
  const canAdd = catalog.directories.some((d) => (counts[d.key] ?? 0) < limits.per_directory)
  const overQuota = overQuotaDirectories(reminders, limits)
  const directoryName = (bot: string) => catalog.directories.find((d) => d.key === bot)?.name ?? bot
  const open = (key: string | null) => setSearchParams(key ? { item: key } : {})

  // Premium perdu : plus de rappels que le quota, rien ne s'enregistre tant
  // qu'ils n'ont pas été retirés.
  const banners = (
    <>
      {overQuota.length > 0 && (
        <Notice tone="danger" title={t(`${K}.overQuotaTitle`)}>
          {t(`${K}.overQuota`, { directories: overQuota.map(directoryName).join(", "), count: limits.per_directory })}
        </Notice>
      )}
      {serverError && (
        <Notice tone="danger" title={t(`${K}.errors.serverTitle`)}>
          {serverError}
        </Notice>
      )}
    </>
  )

  const openId = searchParams.get("item")
  const source = reminders.find((r) => r.key === openId) ?? null

  if (source || (openId === NEW && canAdd)) {
    return (
      <ReminderEditorPage
        key={openId}
        source={source}
        all={reminders}
        catalog={catalog}
        channels={textChannels}
        roles={roleOptions}
        guildId={guildId}
        createdBy={user.user_id ?? null}
        canSubscribe={gates.canSubscribe}
        saving={isSaving}
        banners={banners}
        notices={source ? bumpReminderNotices(diagnostics, source.id) : []}
        onPersist={persist}
        onClose={() => open(null)}
      />
    )
  }

  const add = () => open(NEW)
  const quota = t(`${K}.remindersDescription`, { count: limits.per_directory })
  const premiumHint = catalog.premium ? null : t(`${K}.premiumHint`, { max: limits.per_directory_premium })

  return (
    <ModulePage
      moduleId={MODULE_ID}
      onReset={reset}
      notice={banners}
    >
      <Section
        title={t(`${K}.remindersTitle`)}
        description={premiumHint && !gates.canSubscribe ? `${quota} ${premiumHint}` : quota}
        action={
          reminders.length > 0 && (
            <Action label={t(`${K}.add`)} icon={AddIcon} onClick={add} disabled={!canAdd} />
          )
        }
      >
        {reminders.length === 0 ? (
          <EmptyState
            icon={BumpIcon}
            title={t(`${K}.emptyTitle`)}
            description={t(`${K}.emptyDescription`)}
            action={<Action label={t(`${K}.add`)} icon={AddIcon} onClick={add} />}
          />
        ) : (
          reminders.map((reminder) => {
            const directory = catalog.directories.find((d) => d.key === reminder.bot)
            const channel = channels.find((c) => c.id === reminder.channel_id)
            const interval = reminder.interval ?? directory?.default_interval ?? null
            const summary = [
              channel ? `#${channel.name}` : reminder.channel_id ? `#${reminder.channel_id}` : t(`${K}.noChannel`),
              interval === null ? null : formatInterval(interval),
              ...reminder.role_ids.map((id) => `@${roles.find((r) => r.id === id)?.name ?? id}`),
            ]
            const invalid =
              validateBumpReminder(reminder, limits, guildId).length > 0 || hasDuplicateTarget(reminder, reminders)
            const notices = bumpReminderNotices(diagnostics, reminder.id)
            const failing = notices.find((n) => n.level === "error") ?? notices[0]
            return (
              <ItemRow
                key={reminder.key}
                icon={BumpIcon}
                image={directoryIconUrl(reminder.bot)}
                // Marque : jamais traduite.
                title={directory?.name ?? reminder.bot}
                description={summary.filter(Boolean).join(" · ")}
                tag={
                  overQuota.includes(reminder.bot) ? (
                    <Status tone="danger" label={t(`${K}.overQuotaBadge`)} />
                  ) : invalid ? (
                    <Status tone="danger" label={t(`${K}.toFix`)} />
                  ) : failing ? (
                    <Status
                      tone={failing.level === "error" ? "danger" : "warning"}
                      label={t(`${K}.tags.${failing.key}`)}
                    />
                  ) : reminder.id === null ? (
                    <Status label={t(`${K}.unsaved`)} />
                  ) : undefined
                }
                enabled={reminder.enabled}
                onEnabledChange={(enabled) =>
                  void persist(
                    reminders.map((r) => (r.key === reminder.key ? { ...r, enabled } : r)),
                    { validate: false }
                  )
                }
                pending={isSaving}
                onOpen={() => open(reminder.key)}
              />
            )
          })
        )}
      </Section>
      {premiumHint && gates.canSubscribe && (
        <Section>
          <LinkRow label={premiumHint} value={t(`${K}.premiumCta`)} to="/premium" />
        </Section>
      )}
    </ModulePage>
  )
}

// ─── Un rappel ────────────────────────────────────────────────────────────────

interface ReminderEditorPageProps {
  /** `null` = nouveau rappel. */
  source: BumpReminderDraft | null
  /** Liste complète : quota et doublons se calculent dessus. */
  all: BumpReminderDraft[]
  catalog: BumpCatalog
  channels: Channel[]
  roles: Role[]
  guildId: string
  createdBy: string | null
  canSubscribe: boolean
  saving: boolean
  banners: ReactNode
  /** Alertes du diagnostic, sur la configuration enregistrée. */
  notices: BumpNotice[]
  onPersist: (next: BumpReminderDraft[], opts: { validate: boolean }) => Promise<BumpReminderDraft[] | null>
  onClose: () => void
}

function ReminderEditorPage({
  source,
  all,
  catalog,
  channels,
  roles,
  guildId,
  createdBy,
  canSubscribe,
  saving,
  banners,
  notices,
  onPersist,
  onClose,
}: ReminderEditorPageProps) {
  const { t } = useTranslation()
  const [searchParams, setSearchParams] = useSearchParams()
  const { limits } = catalog

  const [saved, setSaved] = useState<BumpReminderDraft>(() => {
    if (source) return source
    const counts = usedByDirectory(all)
    const firstFree = catalog.directories.find((d) => (counts[d.key] ?? 0) < limits.per_directory)?.key ?? ""
    return newBumpReminderDraft(firstFree, catalog.default_ping_mode, createdBy)
  })
  const [draft, setDraft] = useState(saved)
  const [errors, setErrors] = useState<Partial<Record<BumpReminderField, string>>>({})

  /** Rappels par annuaire **hors** celui qu'on modifie (pauses comprises). */
  const usedByOthers = usedByDirectory(all.filter((r) => r.key !== saved.key))
  const isFull = (bot: string) => (usedByOthers[bot] ?? 0) >= limits.per_directory
  const anyFull = catalog.directories.some((d) => isFull(d.key))

  const directory = catalog.directories.find((d) => d.key === draft.bot)
  const dirty = !isSameBumpConfig([draft], [saved])
  const invalid =
    source !== null && (validateBumpReminder(source, limits, guildId).length > 0 || hasDuplicateTarget(source, all))

  const item = searchParams.get("item") ?? NEW
  const openView = (view: "mentions" | null) => setSearchParams(view ? { item, view } : { item })

  const patch = (changes: Partial<BumpReminderDraft>) => {
    setDraft((prev) => ({ ...prev, ...changes }))
    setErrors((prev) => {
      const next = { ...prev }
      for (const key of Object.keys(changes) as BumpReminderField[]) delete next[key]
      return next
    })
  }

  const save = async () => {
    // Champ de durée vidé (`NaN`) : hors bornes, signalé sur le champ.
    const candidate = Number.isNaN(draft.interval) ? { ...draft, interval: -1 } : draft
    const found: Partial<Record<BumpReminderField, string>> = {}
    for (const issue of validateBumpReminder(candidate, limits, guildId)) {
      found[issue.field] ??= t(`${K}.errors.${issue.key}`, issue.params)
    }
    if (hasDuplicateTarget(candidate, all)) found.channel_id ??= t(`${K}.errors.duplicateTarget`)
    if (candidate.bot && isFull(candidate.bot) && (!source || candidate.bot !== saved.bot)) {
      found.bot ??= t(`${K}.errors.quota`, { count: limits.per_directory })
    }
    setErrors(found)
    if (Object.keys(found).length > 0) {
      // Une erreur d'un champ de la page principale doit y être vue.
      if (found.bot || found.channel_id || found.interval) openView(null)
      return
    }

    const next = source ? all.map((r) => (r.key === source.key ? candidate : r)) : [...all, candidate]
    const result = await onPersist(next, { validate: true })
    if (!result) return
    if (!source) {
      onClose()
      return
    }
    const fresh = result.find((r) => r.key === source.key)
    if (fresh) {
      setSaved(fresh)
      setDraft(fresh)
    }
  }

  const remove = async () => {
    if (!source) return
    const result = await onPersist(
      all.filter((r) => r.key !== source.key),
      { validate: false }
    )
    if (result) onClose()
  }

  const title = source ? (directory?.name ?? draft.bot) : t(`${K}.add`)
  const form = source
    ? {
        dirty,
        saving,
        onSave: save,
        onDiscard: () => {
          setDraft(saved)
          setErrors({})
        },
      }
    : undefined
  const pingModeLabel = (mode: string) => t(`${K}.pingModes.${mode}.label`)

  if (searchParams.get("view") === "mentions") {
    return (
      <SettingsPage
        title={t(`${K}.mentionsTitle`)}
        back={{ label: title, onClick: () => openView(null) }}
        form={form}
        notice={banners}
      >
        <Section>
          <RolesRow
            label={t(`${K}.fields.roles`)}
            error={errors.role_ids}
            value={draft.role_ids}
            onChange={(role_ids) => patch({ role_ids })}
            roles={roles}
            max={limits.roles}
            placeholder={t(`${K}.fields.rolesPlaceholder`)}
          />
          <ChoiceRow
            label={t(`${K}.fields.pingMode`)}
            description={t(`${K}.pingModes.${draft.ping_mode}.description`)}
            value={draft.ping_mode}
            onChange={(ping_mode) => patch({ ping_mode })}
            options={catalog.ping_modes.map((mode) => ({ value: mode, label: pingModeLabel(mode) }))}
          />
        </Section>
      </SettingsPage>
    )
  }

  const mentions =
    draft.role_ids.length > 0
      ? `${t(`${K}.rolesCount`, { count: draft.role_ids.length })} · ${pingModeLabel(draft.ping_mode)}`
      : t(`${K}.noRole`)

  return (
    <SettingsPage
      title={title}
      back={{ label: t(`${K}.name`), onClick: onClose }}
      primary={source ? undefined : { label: t(`${K}.submit`), onClick: () => void save(), pending: saving }}
      form={form}
      notice={
        <>
          {banners}
          {invalid && <Notice tone="danger" title={t(`${K}.errors.rowInvalid`)} />}
          {notices.length > 0 && (
            <Notice
              tone={notices.some((n) => n.level === "error") ? "danger" : "warning"}
              title={t(`${K}.toFix`)}
              items={notices.map((notice) =>
                t(`${K}.diagnostics.${notice.key}`, {
                  roles: notice.roleIds?.map((id) => `@${roles.find((r) => r.id === id)?.name ?? id}`).join(", ") ?? "",
                })
              )}
            />
          )}
        </>
      }
    >
      <Section>
        <SelectRow
          label={t(`${K}.fields.bot`)}
          description={anyFull ? t(`${K}.fields.botFull`, { max: limits.per_directory }) : undefined}
          error={errors.bot}
          value={draft.bot}
          onChange={(bot) => patch({ bot })}
          placeholder={t(`${K}.fields.botPlaceholder`)}
          options={catalog.directories.map((d) => ({
            value: d.key,
            // Marque : jamais traduite.
            label: d.name,
            // Un rappel existant garde son annuaire même si le quota est plein
            // (cas du premium perdu) : il doit rester modifiable.
            disabled: isFull(d.key) && (!source || d.key !== saved.bot),
          }))}
        />
        <ChannelRow
          label={t(`${K}.fields.channel`)}
          description={t(`${K}.fields.channelDescription`)}
          error={errors.channel_id}
          value={draft.channel_id}
          onChange={(channel_id) => patch({ channel_id })}
          channels={channels}
          placeholder={t("modules.selectChannel")}
        />
        <SwitchRow label={t(`${K}.fields.enabled`)} value={draft.enabled} onChange={(enabled) => patch({ enabled })} />
        {anyFull && !catalog.premium && canSubscribe && (
          <LinkRow
            label={t(`${K}.premiumHint`, { max: limits.per_directory_premium })}
            value={t(`${K}.premiumCta`)}
            to="/premium"
          />
        )}
      </Section>
      <Section title={t(`${K}.reminderTitle`)}>
        <ChoiceRow
          label={t(`${K}.fields.interval`)}
          description={t(`${K}.fields.intervalAnnounced`)}
          value={draft.interval === null ? "default" : "custom"}
          onChange={(mode) =>
            patch({ interval: mode === "default" ? null : (saved.interval ?? directory?.default_interval ?? 7200) })
          }
          options={[
            {
              value: "default",
              label: directory
                ? t(`${K}.fields.intervalDefault`, { interval: formatInterval(directory.default_interval) })
                : t(`${K}.fields.intervalDefaultUnknown`),
            },
            { value: "custom", label: t(`${K}.fields.intervalCustom`) },
          ]}
        />
        {draft.interval !== null && (
          <DurationRow
            label={t(`${K}.fields.intervalValue`)}
            error={errors.interval}
            value={draft.interval}
            onChange={(interval) => patch({ interval })}
            units={["min", "h"]}
          />
        )}
        <LinkRow
          label={t(`${K}.mentionsTitle`)}
          value={mentions}
          error={errors.role_ids}
          onClick={() => openView("mentions")}
        />
      </Section>
      {source && (
        <Section>
          <DangerRow
            label={t(`${K}.removeTitle`)}
            action={t(`${K}.remove`)}
            confirm={{ title: t(`${K}.confirmRemoveTitle`), description: t(`${K}.confirmRemoveDescription`) }}
            onConfirm={remove}
          />
        </Section>
      )}
    </SettingsPage>
  )
}
