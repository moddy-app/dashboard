import { useCallback, useEffect, useMemo, useState } from "react"
import { useTranslation } from "react-i18next"
import { toast } from "sonner"
import { AlertCircleIcon, ClockIcon, TriangleAlertIcon } from "@/components/icons"
import { ActiveChannels } from "@/components/temp-voice/active-channels"
import { ActivityLog } from "@/components/temp-voice/activity-log"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
  FieldLegend,
  FieldSet,
} from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Switch } from "@/components/ui/switch"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { ModulePage } from "@/components/module/module-page"
import { ModuleStateControl } from "@/components/module/module-state-control"
import { ChannelMultiPicker, ChannelPicker, RoleMultiPicker } from "@/components/pickers"
import { UnsavedBar } from "@/components/unsaved-bar"
import { useGuildContext } from "@/contexts/GuildContext"
import { useSanctionGates } from "@/contexts/SanctionContext"
import { ApiError } from "@/lib/auth"
import { handleSaveError } from "@/lib/handle-error"
import { logger } from "@/lib/logger"
import { sanctionBlockedError } from "@/lib/sanctions"
import {
  delayParts,
  emptyTempVoiceConfig,
  FALLBACK_TEMP_VOICE_CATALOG,
  isSameTempVoiceConfig,
  resolveChannelName,
  tempVoiceCreatorChannels,
  tempVoiceNotices,
  tempVoiceRoles,
  TEMP_VOICE_FIELDS,
  validateTempVoice,
} from "@/lib/temp-voice"
import type { TempVoiceField, TempVoiceIssue } from "@/lib/temp-voice"
import {
  deleteTempVoiceConfig,
  getTempVoiceCatalog,
  getTempVoiceConfig,
  getTempVoiceDiagnostics,
  saveTempVoiceConfig,
} from "@/services/temp-voice"
import type {
  TempVoiceAction,
  TempVoiceCatalog,
  TempVoiceConfig,
  TempVoiceDiagnostics,
} from "@/types/temp-voice"

const MODULE_ID = "temp_voice"
const E = "modules.temp_voice"

/** Erreurs rattachées aux champs : issues locales + 422 Pydantic (`loc`). */
type FieldErrors = Partial<Record<TempVoiceField, string>>

/** Exemple fixe de l'aperçu : le nom d'un membre n'est pas connu ici. */
const PREVIEW_MEMBER = { displayName: "Camille", username: "camille_92" }
const PREVIEW_COUNT = 3

export function TempVoicePage() {
  const { isLoadingGuild, isGuildReady, guildError, refreshGuildData } = useGuildContext()
  if (guildError || isLoadingGuild || !isGuildReady) {
    return <ModulePage moduleId={MODULE_ID} loading={!guildError} error={guildError} onRetry={refreshGuildData}>{null}</ModulePage>
  }
  return <TempVoiceView />
}

function TempVoiceView() {
  const { t } = useTranslation()
  const { selectedGuildId, channels, roles, syncModule } = useGuildContext()
  const guildId = selectedGuildId as string
  const gates = useSanctionGates(guildId)

  const [saved, setSaved] = useState<TempVoiceConfig | null>(null)
  const [draft, setDraft] = useState<TempVoiceConfig | null>(null)
  /** `false` tant que le serveur n'a jamais configuré le module (GET → 404). */
  const [isConfigured, setIsConfigured] = useState(false)
  const [isLoading, setIsLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [isSaving, setIsSaving] = useState(false)
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({})
  /** Refus Discord (permission, salon, rôle) : texte lisible du backend. */
  const [serverError, setServerError] = useState<string | null>(null)
  const [diagnostics, setDiagnostics] = useState<TempVoiceDiagnostics | null>(null)
  const [catalog, setCatalog] = useState<TempVoiceCatalog>(FALLBACK_TEMP_VOICE_CATALOG)

  const voiceChannels = useMemo(() => tempVoiceCreatorChannels(channels), [channels])
  const roleOptions = useMemo(() => tempVoiceRoles(roles, guildId), [roles, guildId])

  // ── Chargement ────────────────────────────────────────────────────────────

  const loadDiagnostics = useCallback(async () => {
    try {
      setDiagnostics(await getTempVoiceDiagnostics(guildId))
    } catch (e) {
      // Complément, pas une condition : son échec ne casse pas la page.
      logger.warn("module:temp_voice", "Diagnostics failed", e)
    }
  }, [guildId])

  useEffect(() => {
    let cancelled = false
    const load = async () => {
      setIsLoading(true)
      setLoadError(null)
      try {
        const config = await getTempVoiceConfig(guildId)
        if (cancelled) return
        const initial = config ?? emptyTempVoiceConfig()
        setIsConfigured(config !== null)
        setSaved(initial)
        setDraft(initial)
      } catch (e) {
        if (cancelled) return
        logger.error("module:temp_voice", "Load failed", e)
        setLoadError(e instanceof Error ? e.message : "Failed to load module config")
      } finally {
        if (!cancelled) setIsLoading(false)
      }
    }
    void load()
    void loadDiagnostics()
    getTempVoiceCatalog(guildId)
      .then((value) => !cancelled && setCatalog(value))
      .catch((e) => logger.warn("module:temp_voice", "Catalog failed", e))
    return () => {
      cancelled = true
    }
  }, [guildId, loadDiagnostics])

  // ── Brouillon ─────────────────────────────────────────────────────────────

  const patch = useCallback((changes: Partial<TempVoiceConfig>) => {
    setDraft((prev) => (prev ? { ...prev, ...changes } : prev))
    setFieldErrors((prev) => {
      const next = { ...prev }
      for (const key of Object.keys(changes) as TempVoiceField[]) delete next[key]
      return next
    })
    setServerError(null)
  }, [])

  const isDirty = Boolean(saved && draft && !isSameTempVoiceConfig(saved, draft))

  const applyIssues = useCallback(
    (issues: TempVoiceIssue[]) => {
      const mapped: FieldErrors = {}
      for (const issue of issues) {
        mapped[issue.field] ??= t(`${E}.errors.${issue.key}`, issue.params)
      }
      setFieldErrors(mapped)
    },
    [t]
  )

  // ── Sauvegarde ────────────────────────────────────────────────────────────

  const handleSave = useCallback(async () => {
    if (!draft) return

    if (!isConfigured && !gates.canEnableNewModule) {
      handleSaveError(sanctionBlockedError("new_module_blocked", gates.effective), {
        title: t("modules.saveError"),
      })
      return
    }

    const issues = validateTempVoice(draft, catalog, guildId)
    if (issues.length > 0) {
      applyIssues(issues)
      toast.error(t("modules.saveError"), { description: t(`${E}.errors.fixFields`) })
      return
    }

    logger.event("module:temp_voice", "Save", { creators: draft.creator_channel_ids.length })
    setIsSaving(true)
    setFieldErrors({})
    setServerError(null)
    try {
      const config = await saveTempVoiceConfig(guildId, draft)
      setSaved(config)
      setDraft(config)
      setIsConfigured(true)
      syncModule(MODULE_ID, { ...config })
      toast.success(t(`${E}.saved`), { description: t(`${E}.savedHint`) })
      void loadDiagnostics()
    } catch (e) {
      logger.error("module:temp_voice", "Save failed", e)
      if (e instanceof ApiError && e.status === 422) {
        const pydantic = e.validationIssues
        if (pydantic.length > 0) {
          const mapped: FieldErrors = {}
          for (const issue of pydantic) {
            const field = issue.loc?.find((p): p is TempVoiceField =>
              (TEMP_VOICE_FIELDS as readonly unknown[]).includes(p)
            )
            if (field) mapped[field] ??= issue.msg
          }
          setFieldErrors(mapped)
          if (Object.keys(mapped).length > 0) {
            toast.error(t("modules.saveError"), { description: t(`${E}.errors.fixFields`) })
            return
          }
        } else {
          // Vérification Discord : le texte est lisible, affiché tel quel.
          setServerError(e.message)
          toast.error(t("modules.saveError"), { description: e.message })
          return
        }
      }
      handleSaveError(e, { title: t("modules.saveError") })
    } finally {
      setIsSaving(false)
    }
  }, [draft, isConfigured, gates, catalog, guildId, applyIssues, syncModule, loadDiagnostics, t])

  const handleDiscard = useCallback(() => {
    if (!saved) return
    setDraft(saved)
    setFieldErrors({})
    setServerError(null)
  }, [saved])

  /** Réinitialisation (menu de l'en-tête) : DELETE, puis formulaire vierge. */
  const handleReset = useCallback(async () => {
    logger.event("module:temp_voice", "Delete")
    await deleteTempVoiceConfig(guildId)
    const fresh = emptyTempVoiceConfig()
    setSaved(fresh)
    setDraft(fresh)
    setIsConfigured(false)
    setFieldErrors({})
    setServerError(null)
    syncModule(MODULE_ID, null)
    void loadDiagnostics()
  }, [guildId, syncModule, loadDiagnostics])

  // ── Rendu ─────────────────────────────────────────────────────────────────

  const notices = tempVoiceNotices(diagnostics)

  return (
    <ModulePage
      moduleId={MODULE_ID}
      loading={isLoading || !draft || !saved}
      error={loadError}
      onRetry={() => window.location.reload()}
      actions={<ModuleStateControl moduleId={MODULE_ID} onReset={handleReset} />}
    >
      {draft && saved && (
        <>
          {notices.map((notice, index) => (
            <Alert key={`${notice.key}-${index}`} variant={notice.level === "error" ? "destructive" : "default"}>
              {notice.level === "error" ? <AlertCircleIcon /> : <TriangleAlertIcon />}
              <AlertTitle>{t(`${E}.diagnostics.${notice.key}Title`)}</AlertTitle>
              <AlertDescription>{t(`${E}.diagnostics.${notice.key}`, notice.params)}</AlertDescription>
            </Alert>
          ))}

          {serverError && (
            <Alert variant="destructive">
              <AlertCircleIcon />
              <AlertTitle>{t(`${E}.errors.discordCheckTitle`)}</AlertTitle>
              <AlertDescription>{serverError}</AlertDescription>
            </Alert>
          )}

          <Tabs defaultValue="settings">
            <div className="overflow-x-auto">
              <TabsList>
                <TabsTrigger value="settings">{t(`${E}.tabs.settings`)}</TabsTrigger>
                <TabsTrigger value="active">{t(`${E}.tabs.active`)}</TabsTrigger>
                <TabsTrigger value="activity">{t(`${E}.tabs.activity`)}</TabsTrigger>
              </TabsList>
            </div>

            <TabsContent value="settings" className="flex flex-col gap-4 pt-4">
              <CreationCard
                draft={draft}
                catalog={catalog}
                errors={fieldErrors}
                voiceChannels={voiceChannels}
                patch={patch}
              />
              <ManagementCard
                draft={draft}
                catalog={catalog}
                errors={fieldErrors}
                roleOptions={roleOptions}
                patch={patch}
              />
              <LogsCard draft={draft} errors={fieldErrors} patch={patch} />

              <p className="flex items-center gap-2 text-xs text-muted-foreground">
                <ClockIcon className="size-3.5 shrink-0" />
                {t(`${E}.existingHint`)}
              </p>
            </TabsContent>

            <TabsContent value="active" className="pt-4">
              <ActiveChannels guildId={guildId} />
            </TabsContent>

            <TabsContent value="activity" className="pt-4">
              <ActivityLog guildId={guildId} />
            </TabsContent>
          </Tabs>

          <UnsavedBar isDirty={isDirty} isSaving={isSaving} onSave={handleSave} onDiscard={handleDiscard} />
        </>
      )}
    </ModulePage>
  )
}

// ─── Sections ─────────────────────────────────────────────────────────────────

interface SectionProps {
  draft: TempVoiceConfig
  errors: FieldErrors
  patch: (changes: Partial<TempVoiceConfig>) => void
}

function CreationCard({
  draft,
  catalog,
  errors,
  voiceChannels,
  patch,
}: SectionProps & { catalog: TempVoiceCatalog; voiceChannels: ReturnType<typeof tempVoiceCreatorChannels> }) {
  const { t } = useTranslation()
  const preview = resolveChannelName(draft.name_template, PREVIEW_MEMBER, PREVIEW_COUNT)
  const unlimited = t(`${E}.unlimited`)

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t(`${E}.creation.title`)}</CardTitle>
        <CardDescription>{t(`${E}.creation.description`)}</CardDescription>
      </CardHeader>
      <CardContent>
        <FieldGroup>
          <Field data-invalid={errors.creator_channel_ids ? true : undefined}>
            <FieldLabel htmlFor="tv-creators">{t(`${E}.creators`)}</FieldLabel>
            <ChannelMultiPicker
              id="tv-creators"
              value={draft.creator_channel_ids}
              channels={voiceChannels}
              types={["voice"]}
              max={catalog.creators_max}
              onChange={(creator_channel_ids) => patch({ creator_channel_ids })}
              placeholder={t(`${E}.addCreator`)}
              aria-invalid={Boolean(errors.creator_channel_ids) || undefined}
            />
            <FieldDescription>{t(`${E}.creatorsDescription`, { max: catalog.creators_max })}</FieldDescription>
            <FieldError>{errors.creator_channel_ids}</FieldError>
          </Field>

          <Field data-invalid={errors.category_id ? true : undefined}>
            <FieldLabel htmlFor="tv-category">{t(`${E}.category`)}</FieldLabel>
            <ChannelPicker
              id="tv-category"
              value={draft.category_id}
              types={["category"]}
              onChange={(category_id) => patch({ category_id })}
              placeholder={t(`${E}.categoryPlaceholder`)}
              allowNone
              noneLabel={t(`${E}.noCategory`)}
              aria-invalid={Boolean(errors.category_id) || undefined}
            />
            <FieldDescription>{t(`${E}.categoryDescription`)}</FieldDescription>
            <FieldError>{errors.category_id}</FieldError>
          </Field>

          <Field data-invalid={errors.name_template ? true : undefined}>
            <FieldLabel htmlFor="tv-template">{t(`${E}.template`)}</FieldLabel>
            <Input
              id="tv-template"
              value={draft.name_template}
              maxLength={catalog.name_template_max + 20}
              placeholder="{user}"
              aria-invalid={Boolean(errors.name_template) || undefined}
              onChange={(e) => patch({ name_template: e.target.value })}
            />
            <div className="flex flex-wrap items-center gap-2">
              {catalog.placeholders.map((key) => (
                <Button
                  key={key}
                  type="button"
                  variant="outline"
                  size="xs"
                  onClick={() =>
                    patch({ name_template: `${draft.name_template.trimEnd()} {${key}}`.trimStart() })
                  }
                >
                  {`{${key}}`}
                </Button>
              ))}
            </div>
            <div
              className="flex items-center gap-2 rounded-lg border bg-muted/50 px-3 py-2 text-sm"
              aria-live="polite"
            >
              <span className="shrink-0 text-muted-foreground">{t(`${E}.preview`)}</span>
              <span className="truncate font-medium">{preview}</span>
            </div>
            <FieldDescription>{t(`${E}.templateDescription`)}</FieldDescription>
            <FieldError>{errors.name_template}</FieldError>
          </Field>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field data-invalid={errors.default_limit ? true : undefined}>
              <FieldLabel htmlFor="tv-default-limit">{t(`${E}.defaultLimit`)}</FieldLabel>
              <Input
                id="tv-default-limit"
                type="number"
                inputMode="numeric"
                min={0}
                max={draft.max_limit}
                value={draft.default_limit}
                aria-invalid={Boolean(errors.default_limit) || undefined}
                onChange={(e) => patch({ default_limit: toInteger(e.target.value) })}
              />
              <FieldDescription>{t(`${E}.defaultLimitDescription`, { unlimited })}</FieldDescription>
              <FieldError>{errors.default_limit}</FieldError>
            </Field>
            <Field data-invalid={errors.max_limit ? true : undefined}>
              <FieldLabel htmlFor="tv-max-limit">{t(`${E}.maxLimit`)}</FieldLabel>
              <Input
                id="tv-max-limit"
                type="number"
                inputMode="numeric"
                min={catalog.limit_min_max}
                max={catalog.limit_max}
                value={draft.max_limit}
                aria-invalid={Boolean(errors.max_limit) || undefined}
                onChange={(e) => patch({ max_limit: toInteger(e.target.value) })}
              />
              <FieldDescription>{t(`${E}.maxLimitDescription`)}</FieldDescription>
              <FieldError>{errors.max_limit}</FieldError>
            </Field>
          </div>

          <Field orientation="horizontal">
            <FieldContent>
              <FieldLabel htmlFor="tv-default-locked">{t(`${E}.defaultLocked`)}</FieldLabel>
              <FieldDescription>{t(`${E}.defaultLockedDescription`)}</FieldDescription>
            </FieldContent>
            <Switch
              id="tv-default-locked"
              checked={draft.default_locked}
              onCheckedChange={(default_locked) => patch({ default_locked })}
            />
          </Field>
        </FieldGroup>
      </CardContent>
    </Card>
  )
}

function ManagementCard({
  draft,
  catalog,
  errors,
  roleOptions,
  patch,
}: SectionProps & { catalog: TempVoiceCatalog; roleOptions: ReturnType<typeof tempVoiceRoles> }) {
  const { t } = useTranslation()

  const toggleAction = (action: TempVoiceAction, on: boolean) =>
    patch({ actions: on ? [...draft.actions, action] : draft.actions.filter((a) => a !== action) })

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t(`${E}.management.title`)}</CardTitle>
        <CardDescription>{t(`${E}.management.description`)}</CardDescription>
      </CardHeader>
      <CardContent>
        <FieldGroup>
          <FieldSet data-invalid={errors.actions ? true : undefined}>
            <FieldLegend variant="label">{t(`${E}.actions`)}</FieldLegend>
            <FieldDescription>{t(`${E}.actionsDescription`)}</FieldDescription>
            <FieldGroup className="gap-3">
              {catalog.actions.map((action) => (
                <Field key={action} orientation="horizontal">
                  <FieldContent>
                    <FieldLabel htmlFor={`tv-action-${action}`}>{t(`${E}.panelActions.${action}`)}</FieldLabel>
                    <FieldDescription>{t(`${E}.panelActions.${action}Description`)}</FieldDescription>
                  </FieldContent>
                  <Switch
                    id={`tv-action-${action}`}
                    checked={draft.actions.includes(action)}
                    onCheckedChange={(on) => toggleAction(action, on)}
                  />
                </Field>
              ))}
            </FieldGroup>
            <FieldError>{errors.actions}</FieldError>
          </FieldSet>

          <Field data-invalid={errors.manager_role_ids ? true : undefined}>
            <FieldLabel htmlFor="tv-managers">{t(`${E}.managers`)}</FieldLabel>
            <RoleMultiPicker
              id="tv-managers"
              value={draft.manager_role_ids}
              roles={roleOptions}
              max={catalog.manager_roles_max}
              onChange={(manager_role_ids) => patch({ manager_role_ids })}
              placeholder={t(`${E}.addRole`)}
              aria-invalid={Boolean(errors.manager_role_ids) || undefined}
            />
            <FieldDescription>{t(`${E}.managersDescription`)}</FieldDescription>
            <FieldError>{errors.manager_role_ids}</FieldError>
          </Field>

          <Field data-invalid={errors.owner_left ? true : undefined}>
            <FieldLabel>{t(`${E}.ownerLeft`)}</FieldLabel>
            <ToggleGroup
              type="single"
              variant="outline"
              value={draft.owner_left}
              onValueChange={(value) => value && patch({ owner_left: value as TempVoiceConfig["owner_left"] })}
              className="w-full"
            >
              {catalog.owner_left.map((choice) => (
                <ToggleGroupItem key={choice} value={choice} className="flex-1">
                  {t(`${E}.ownerLeftChoices.${choice}`)}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
            <FieldDescription>{t(`${E}.ownerLeftChoices.${draft.owner_left}Description`)}</FieldDescription>
            <FieldError>{errors.owner_left}</FieldError>
          </Field>

          <Field data-invalid={errors.waiting_room ? true : undefined}>
            <FieldLabel>{t(`${E}.waitingRoom`)}</FieldLabel>
            <ToggleGroup
              type="single"
              variant="outline"
              value={draft.waiting_room}
              onValueChange={(value) =>
                value && patch({ waiting_room: value as TempVoiceConfig["waiting_room"] })
              }
              className="w-full"
            >
              {catalog.waiting_room.map((choice) => (
                <ToggleGroupItem key={choice} value={choice} className="flex-1">
                  {t(`${E}.waitingRoomChoices.${choice}`)}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
            <FieldDescription>{t(`${E}.waitingRoomChoices.${draft.waiting_room}Description`)}</FieldDescription>
            <FieldError>{errors.waiting_room}</FieldError>
          </Field>

          <Field data-invalid={errors.max_per_user ? true : undefined}>
            <FieldLabel>{t(`${E}.maxPerUser`)}</FieldLabel>
            <ToggleGroup
              type="single"
              variant="outline"
              value={String(draft.max_per_user)}
              onValueChange={(value) => value && patch({ max_per_user: Number(value) })}
              className="w-full"
            >
              {catalog.max_per_user.map((choice) => (
                <ToggleGroupItem key={choice} value={String(choice)} className="flex-1">
                  {choice}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
            <FieldDescription>{t(`${E}.maxPerUserDescription`)}</FieldDescription>
            <FieldError>{errors.max_per_user}</FieldError>
          </Field>

          <Field data-invalid={errors.empty_delay ? true : undefined}>
            <FieldLabel htmlFor="tv-empty-delay">{t(`${E}.emptyDelay`)}</FieldLabel>
            <Select
              value={String(draft.empty_delay)}
              onValueChange={(value) => patch({ empty_delay: Number(value) })}
            >
              <SelectTrigger id="tv-empty-delay" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent position="popper">
                <SelectGroup>
                  {catalog.empty_delays.map((seconds) => (
                    <SelectItem key={seconds} value={String(seconds)}>
                      <DelayLabel seconds={seconds} />
                    </SelectItem>
                  ))}
                </SelectGroup>
              </SelectContent>
            </Select>
            <FieldDescription>{t(`${E}.emptyDelayDescription`)}</FieldDescription>
            <FieldError>{errors.empty_delay}</FieldError>
          </Field>
        </FieldGroup>
      </CardContent>
    </Card>
  )
}

function LogsCard({ draft, errors, patch }: SectionProps) {
  const { t } = useTranslation()
  const toggles = [
    ["log_lifecycle", "lifecycle"],
    ["log_settings", "settings"],
    ["log_members", "members"],
  ] as const

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t(`${E}.logs.title`)}</CardTitle>
        <CardDescription>{t(`${E}.logs.description`)}</CardDescription>
      </CardHeader>
      <CardContent>
        <FieldGroup>
          <Field data-invalid={errors.logs_channel_id ? true : undefined}>
            <FieldLabel htmlFor="tv-logs-channel">{t(`${E}.logs.channel`)}</FieldLabel>
            <ChannelPicker
              id="tv-logs-channel"
              value={draft.logs_channel_id}
              onChange={(logs_channel_id) => patch({ logs_channel_id })}
              placeholder={t("modules.selectChannel")}
              allowNone
              noneLabel={t(`${E}.logs.noChannel`)}
              aria-invalid={Boolean(errors.logs_channel_id) || undefined}
            />
            <FieldDescription>{t(`${E}.logs.channelDescription`)}</FieldDescription>
            <FieldError>{errors.logs_channel_id}</FieldError>
          </Field>

          {toggles.map(([key, group]) => (
            <Field key={key} orientation="horizontal">
              <FieldContent>
                <FieldLabel htmlFor={`tv-${key}`}>{t(`${E}.logs.${group}`)}</FieldLabel>
                <FieldDescription>{t(`${E}.logs.${group}Description`)}</FieldDescription>
              </FieldContent>
              <Switch
                id={`tv-${key}`}
                checked={draft[key]}
                onCheckedChange={(on) => patch({ [key]: on })}
              />
            </Field>
          ))}
        </FieldGroup>
      </CardContent>
    </Card>
  )
}

// ─── Utilitaires ──────────────────────────────────────────────────────────────

/** Entier saisi : un champ vidé ou illisible vaut `0`. */
function toInteger(raw: string): number {
  const value = Number.parseInt(raw, 10)
  return Number.isFinite(value) ? value : 0
}

function DelayLabel({ seconds }: { seconds: number }) {
  const { t } = useTranslation()
  const { unit, value } = delayParts(seconds)
  return <>{t(`${E}.delay.${unit}`, { count: value })}</>
}
