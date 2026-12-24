import { useCallback, useEffect, useMemo, useState } from "react"
import { useTranslation } from "react-i18next"
import { useSearchParams } from "react-router-dom"
import { toast } from "sonner"

import {
  Action,
  ChannelRow,
  ChoiceRow,
  ColorRow,
  DangerRow,
  ItemRow,
  LinkRow,
  MessageRow,
  ModulePage,
  Notice,
  NumberRow,
  RoleRow,
  RolesRow,
  Section,
  SelectRow,
  SettingsPage,
  SwitchRow,
  TextRow,
} from "@/components/kit"
import { AddIcon, RecruitmentIcon } from "@/components/kit/icons"
import { QuestionModal } from "@/components/recruitment/question-modal"
import { useGuildContext } from "@/contexts/GuildContext"
import { useSanctionGates } from "@/contexts/SanctionContext"
import { ApiError } from "@/lib/auth"
import { handleSaveError } from "@/lib/handle-error"
import { logger } from "@/lib/logger"
import {
  move,
  newPosition,
  questionCount,
  RECRUITMENT_LIMITS,
  RETENTION_CHOICES,
  validateRecruitment,
} from "@/lib/recruitment"
import { sanctionBlockedError } from "@/lib/sanctions"
import { getRecruitmentConfig, saveRecruitmentConfig } from "@/services/recruitment"
import { CHANNEL_TYPES } from "@/types/api"
import type {
  RecruitmentConfig,
  RecruitmentPanel,
  RecruitmentPanelStyle,
  RecruitmentPosition,
  RecruitmentQuestion,
  RecruitmentSection,
} from "@/types/recruitment"

const MODULE_ID = "recruitment"
const E = "modules.recruitment"
const DEFAULT_COLOR = "#5865F2"

export function RecruitmentPage() {
  const { isLoadingGuild, isGuildReady, guildError, refreshGuildData } = useGuildContext()
  if (guildError || isLoadingGuild || !isGuildReady) {
    return <ModulePage moduleId={MODULE_ID} loading={!guildError} error={guildError} onRetry={refreshGuildData}>{null}</ModulePage>
  }
  return <RecruitmentView />
}

function RecruitmentView() {
  const { t } = useTranslation()
  const { selectedGuildId, channels, roles, modules, syncModule, disableModule } = useGuildContext()
  const guildId = selectedGuildId as string
  const gates = useSanctionGates(guildId)
  const [searchParams, setSearchParams] = useSearchParams()

  const [saved, setSaved] = useState<RecruitmentConfig | null>(null)
  const [draft, setDraft] = useState<RecruitmentConfig | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)
  const [isSaving, setIsSaving] = useState(false)
  /** Un enregistrement refusé : les oublis sont signalés jusqu'à correction. */
  const [tried, setTried] = useState(false)
  /** Refus Discord (permission, forum, rôle) : texte lisible du backend. */
  const [serverError, setServerError] = useState<string | null>(null)

  const forums = useMemo(() => channels.filter((c) => c.type === CHANNEL_TYPES.FORUM), [channels])
  const roleOptions = useMemo(
    () => roles.filter((r) => r.id !== guildId).sort((a, b) => b.position - a.position),
    [roles, guildId]
  )
  const isConfigured = Boolean(modules[MODULE_ID] && Object.keys(modules[MODULE_ID]).length > 0)

  useEffect(() => {
    let cancelled = false
    getRecruitmentConfig(guildId).then(
      (config) => {
        if (cancelled) return
        setSaved(config)
        setDraft(config)
        setLoadError(null)
        setIsLoading(false)
      },
      (e) => {
        if (cancelled) return
        logger.error("module:recruitment", "Load failed", e)
        setLoadError(e instanceof Error ? e.message : "Failed to load module config")
        setIsLoading(false)
      }
    )
    return () => {
      cancelled = true
    }
  }, [guildId, attempt])

  const patch = useCallback((changes: Partial<RecruitmentConfig>) => {
    setDraft((prev) => (prev ? { ...prev, ...changes } : prev))
    setServerError(null)
  }, [])

  const isDirty = Boolean(saved && draft && JSON.stringify(saved) !== JSON.stringify(draft))
  const issues = tried && draft ? validateRecruitment(draft) : []

  const handleSave = useCallback(async () => {
    if (!draft) return

    if (!isConfigured && !gates.canEnableNewModule) {
      handleSaveError(sanctionBlockedError("new_module_blocked", gates.effective), { title: t("modules.saveError") })
      return
    }

    const found = validateRecruitment(draft)
    if (found.length > 0) {
      setTried(true)
      toast.error(t("modules.saveError"), { description: t(`${E}.errors.${found[0].key}`) })
      return
    }

    logger.event("module:recruitment", "Save", { positions: draft.positions.length })
    setIsSaving(true)
    setServerError(null)
    try {
      const stored = await saveRecruitmentConfig(guildId, draft)
      setSaved(stored)
      setDraft(stored)
      setTried(false)
      syncModule(MODULE_ID, { ...(modules[MODULE_ID] ?? {}), ...stored })
      toast.success(t(`${E}.saved`))
    } catch (e) {
      logger.error("module:recruitment", "Save failed", e)
      // Vérification Discord : le texte est lisible, affiché tel quel.
      if (e instanceof ApiError && e.status === 422 && e.validationIssues.length === 0) {
        setServerError(e.message)
        toast.error(t("modules.saveError"), { description: e.message })
        return
      }
      handleSaveError(e, { title: t("modules.saveError") })
    } finally {
      setIsSaving(false)
    }
  }, [draft, isConfigured, gates, guildId, modules, syncModule, t])

  const handleDiscard = useCallback(() => {
    if (!saved) return
    setDraft(saved)
    setTried(false)
    setServerError(null)
  }, [saved])

  const handleReset = useCallback(async () => {
    logger.event("module:recruitment", "Delete")
    await disableModule(MODULE_ID)
    const fresh = await getRecruitmentConfig(guildId)
    setSaved(fresh)
    setDraft(fresh)
    setTried(false)
  }, [guildId, disableModule])

  const form = { dirty: isDirty, saving: isSaving, onSave: handleSave, onDiscard: handleDiscard }
  const serverNotice = serverError && (
    <Notice tone="danger" title={t(`${E}.errors.discordCheckTitle`)}>
      {serverError}
    </Notice>
  )

  const positions = draft?.positions ?? []
  const positionName = (position: RecruitmentPosition, index: number) =>
    position.name.trim() || t(`${E}.position`, { index: index + 1 })
  const issueFor = (position: number, section?: number) => {
    const issue = issues.find((i) => i.position === position && (section === undefined || i.section === section))
    return issue ? t(`${E}.errors.${issue.key}`) : undefined
  }
  const fieldError = (key: string, position: number, section?: number) =>
    issues.some((i) => i.key === key && i.position === position && i.section === section)
      ? t(`${E}.errors.${key}`)
      : undefined

  const setPositions = (next: RecruitmentPosition[]) => patch({ positions: next })
  const changePosition = (index: number, changes: Partial<RecruitmentPosition>) =>
    setPositions(positions.map((p, i) => (i === index ? { ...p, ...changes } : p)))

  const positionIndex = Number(searchParams.get("position")) - 1
  const position = positions[positionIndex]

  const addPosition = () => {
    setPositions([...positions, newPosition()])
    setSearchParams({ position: String(positions.length + 1) })
  }
  /** Un poste ajouté puis laissé vierge : il disparaît en revenant. */
  const closePosition = () => {
    setPositions(positions.filter((p) => p.name.trim() || p.sections.length > 0))
    setSearchParams({})
  }

  if (!isLoading && draft && position) {
    const sections = position.sections
    const sectionIndex = Number(searchParams.get("section")) - 1
    const section = sections[sectionIndex]
    const setSections = (next: RecruitmentSection[]) => changePosition(positionIndex, { sections: next })
    const toPosition = () => setSearchParams({ position: String(positionIndex + 1) })
    const moduleBack = { label: t(`${E}.name`), onClick: closePosition }

    if (section) {
      return (
        <SectionPage
          key={`${positionIndex}-${sectionIndex}`}
          section={section}
          index={sectionIndex}
          count={sections.length}
          titleError={fieldError("sectionTitle", positionIndex, sectionIndex)}
          back={{ label: positionName(position, positionIndex), onClick: toPosition, parent: moduleBack }}
          form={form}
          notice={serverNotice}
          onChange={(changes) =>
            setSections(sections.map((s, i) => (i === sectionIndex ? { ...s, ...changes } : s)))
          }
          onMove={(to) => {
            setSections(move(sections, sectionIndex, to))
            setSearchParams({ position: String(positionIndex + 1), section: String(to + 1) })
          }}
          onRemove={() => {
            setSections(sections.filter((_, i) => i !== sectionIndex))
            toPosition()
          }}
        />
      )
    }

    const addSection = () => {
      setSections([...sections, { title: "", description: "", questions: [] }])
      setSearchParams({ position: String(positionIndex + 1), section: String(sections.length + 1) })
    }
    const change = (changes: Partial<RecruitmentPosition>) => changePosition(positionIndex, changes)

    return (
      <SettingsPage title={positionName(position, positionIndex)} back={moduleBack} form={form} notice={serverNotice}>
        <Section title={t(`${E}.positionTitle`)}>
          <TextRow
            label={t(`${E}.positionName`)}
            error={fieldError("positionName", positionIndex)}
            value={position.name}
            onChange={(name) => change({ name })}
            placeholder={t(`${E}.positionNamePlaceholder`)}
            maxLength={RECRUITMENT_LIMITS.name}
          />
          <MessageRow
            label={t(`${E}.positionDescription`)}
            value={position.description}
            onChange={(description) => change({ description })}
            maxLength={RECRUITMENT_LIMITS.description}
          />
          <MessageRow
            label={t(`${E}.conditions`)}
            description={t(`${E}.conditionsDescription`)}
            value={position.conditions}
            onChange={(conditions) => change({ conditions })}
            maxLength={RECRUITMENT_LIMITS.conditions}
          />
          <NumberRow
            label={t(`${E}.places`)}
            description={t(`${E}.placesDescription`)}
            value={position.places ?? 0}
            onChange={(places) => change({ places: places > 0 ? Math.min(Math.floor(places), RECRUITMENT_LIMITS.places) : null })}
            min={0}
            max={RECRUITMENT_LIMITS.places}
          />
          <SwitchRow label={t(`${E}.listed`)} value={position.listed} onChange={(listed) => change({ listed })} />
          {positions.length > 1 && (
            <SelectRow
              label={t(`${E}.order`)}
              value={String(positionIndex)}
              onChange={(value) => {
                setPositions(move(positions, positionIndex, Number(value)))
                setSearchParams({ position: String(Number(value) + 1) })
              }}
              options={positions.map((_, i) => ({ value: String(i), label: String(i + 1) }))}
            />
          )}
        </Section>

        <Section title={t(`${E}.applicationsTitle`)}>
          <SwitchRow
            label={t(`${E}.open`)}
            description={t(`${E}.openDescription`)}
            value={position.open}
            onChange={(open) => change({ open })}
          />
          <ChannelRow
            label={t(`${E}.forum`)}
            description={t(`${E}.forumDescription`)}
            error={fieldError("openNoForum", positionIndex)}
            value={position.forum_channel_id}
            channels={forums}
            types={["forum"]}
            onChange={(forum_channel_id) => change({ forum_channel_id })}
            placeholder={t(`${E}.forumPlaceholder`)}
          />
          <RolesRow
            label={t(`${E}.reviewerRoles`)}
            description={t(`${E}.reviewerRolesDescription`)}
            value={position.reviewer_role_ids}
            roles={roleOptions}
            max={RECRUITMENT_LIMITS.roles}
            onChange={(reviewer_role_ids) => change({ reviewer_role_ids })}
            placeholder={t(`${E}.addRole`)}
          />
          <RolesRow
            label={t(`${E}.pingRoles`)}
            value={position.ping_role_ids}
            roles={roleOptions}
            max={RECRUITMENT_LIMITS.roles}
            onChange={(ping_role_ids) => change({ ping_role_ids })}
            placeholder={t(`${E}.addRole`)}
          />
          <RoleRow
            label={t(`${E}.acceptedRole`)}
            description={t(`${E}.acceptedRoleDescription`)}
            value={position.accepted_role_id}
            onChange={(accepted_role_id) => change({ accepted_role_id })}
            placeholder={t(`${E}.noRole`)}
            optional
          />
        </Section>

        <Section
          title={t(`${E}.formTitle`)}
          description={t(`${E}.formDescription`)}
          action={
            sections.length > 0 &&
            sections.length < RECRUITMENT_LIMITS.sections && (
              <Action label={t(`${E}.addStep`)} icon={AddIcon} onClick={addSection} />
            )
          }
        >
          {sections.length === 0 ? (
            <LinkRow
              label={t(`${E}.addStep`)}
              error={fieldError("openNoQuestion", positionIndex)}
              value={t(`${E}.noStep`)}
              onClick={addSection}
            />
          ) : (
            sections.map((s, i) => (
              <ItemRow
                key={i}
                title={s.title.trim() || t(`${E}.step`, { index: i + 1 })}
                description={issueFor(positionIndex, i) ?? t(`${E}.questionCount`, { count: s.questions.length })}
                onOpen={() => setSearchParams({ position: String(positionIndex + 1), section: String(i + 1) })}
              />
            ))
          )}
        </Section>

        <Section>
          <DangerRow
            label={t(`${E}.removePosition`)}
            action={t(`${E}.remove`)}
            confirm={{ title: t(`${E}.removePositionTitle`), description: t(`${E}.removePositionDescription`) }}
            onConfirm={() => {
              setPositions(positions.filter((_, i) => i !== positionIndex))
              setSearchParams({})
            }}
          />
        </Section>
      </SettingsPage>
    )
  }

  if (!isLoading && draft && searchParams.get("view") === "panel") {
    const panel = draft.panel
    const change = (changes: Partial<RecruitmentPanel>) => patch({ panel: { ...panel, ...changes } })
    return (
      <SettingsPage
        title={t(`${E}.panelTitle`)}
        back={{ label: t(`${E}.name`), onClick: () => setSearchParams({}) }}
        form={form}
        notice={serverNotice}
      >
        <Section>
          <TextRow
            label={t(`${E}.panelHeading`)}
            value={panel.title}
            onChange={(title) => change({ title })}
            placeholder={t(`${E}.panelHeadingPlaceholder`)}
            maxLength={RECRUITMENT_LIMITS.panelTitle}
          />
          <MessageRow
            label={t(`${E}.panelText`)}
            value={panel.description}
            onChange={(description) => change({ description })}
            placeholder={t(`${E}.panelTextPlaceholder`)}
            maxLength={RECRUITMENT_LIMITS.panelDescription}
          />
          <ColorRow
            label={t(`${E}.color`)}
            value={panel.color === null ? null : `#${panel.color.toString(16).padStart(6, "0").toUpperCase()}`}
            defaultColor={DEFAULT_COLOR}
            onChange={(hex) => change({ color: hex ? parseInt(hex.slice(1), 16) : null })}
          />
          <TextRow
            label={t(`${E}.image`)}
            description={t(`${E}.imageDescription`)}
            error={issues.some((i) => i.key === "imageUrl") ? t(`${E}.errors.imageUrl`) : undefined}
            type="url"
            value={panel.image_url ?? ""}
            onChange={(url) => change({ image_url: url || null })}
            placeholder="https://"
            maxLength={RECRUITMENT_LIMITS.imageUrl}
          />
        </Section>
        <Section>
          <ChoiceRow
            label={t(`${E}.style`)}
            value={panel.style}
            onChange={(style) => change({ style: style as RecruitmentPanelStyle })}
            options={[
              { value: "buttons", label: t(`${E}.styles.buttons`) },
              { value: "select", label: t(`${E}.styles.select`) },
            ]}
          />
          {panel.style === "buttons" ? (
            <TextRow
              label={t(`${E}.buttonLabel`)}
              description={t(`${E}.buttonLabelDescription`)}
              value={panel.button_label}
              onChange={(button_label) => change({ button_label })}
              maxLength={RECRUITMENT_LIMITS.buttonLabel}
            />
          ) : (
            <TextRow
              label={t(`${E}.placeholder`)}
              value={panel.placeholder}
              onChange={(placeholder) => change({ placeholder })}
              placeholder={t(`${E}.placeholderDefault`)}
              maxLength={RECRUITMENT_LIMITS.placeholder}
            />
          )}
        </Section>
      </SettingsPage>
    )
  }

  return (
    <ModulePage
      moduleId={MODULE_ID}
      loading={isLoading || !draft}
      error={loadError}
      onRetry={() => {
        setIsLoading(true)
        setAttempt((n) => n + 1)
      }}
      onReset={handleReset}
      resetNote={t(`${E}.resetNote`)}
      form={form}
      link={{ label: t(`${E}.viewApplications`), to: `/servers/${guildId}/recruitment`, icon: RecruitmentIcon }}
      notice={
        <>
          {forums.length === 0 && (
            <Notice tone="warning" title={t(`${E}.noForumTitle`)}>
              {t(`${E}.noForumDescription`)}
            </Notice>
          )}
          {serverNotice}
        </>
      }
    >
      {draft && (
        <>
          <Section title={t(`${E}.announcementTitle`)}>
            <ChannelRow
              label={t(`${E}.channel`)}
              description={t(`${E}.channelDescription`)}
              value={draft.channel_id}
              onChange={(channel_id) => patch({ channel_id })}
              placeholder={t(`${E}.noChannel`)}
              optional
            />
            <LinkRow
              label={t(`${E}.panelTitle`)}
              value={t(`${E}.styles.${draft.panel.style}`)}
              error={issues.some((i) => i.key === "imageUrl") ? t(`${E}.errors.imageUrl`) : undefined}
              onClick={() => setSearchParams({ view: "panel" })}
            />
          </Section>

          <Section
            title={t(`${E}.positionsTitle`)}
            action={
              positions.length > 0 &&
              positions.length < RECRUITMENT_LIMITS.positions && (
                <Action label={t(`${E}.addPosition`)} icon={AddIcon} onClick={addPosition} />
              )
            }
          >
            {positions.length === 0 ? (
              <LinkRow label={t(`${E}.addPosition`)} value={t(`${E}.noPosition`)} onClick={addPosition} />
            ) : (
              positions.map((p, i) => (
                <ItemRow
                  key={p.id || i}
                  title={positionName(p, i)}
                  description={
                    issueFor(i) ??
                    `${t(p.open ? `${E}.isOpen` : `${E}.isClosed`)} · ${t(`${E}.questionCount`, { count: questionCount(p) })}`
                  }
                  enabled={p.open}
                  onEnabledChange={(open) => changePosition(i, { open })}
                  onOpen={() => setSearchParams({ position: String(i + 1) })}
                />
              ))
            )}
          </Section>

          <Section title={t(`${E}.accessTitle`)}>
            <RolesRow
              label={t(`${E}.adminRoles`)}
              description={t(`${E}.adminRolesDescription`)}
              value={draft.admin_role_ids}
              roles={roleOptions}
              max={RECRUITMENT_LIMITS.roles}
              onChange={(admin_role_ids) => patch({ admin_role_ids })}
              placeholder={t(`${E}.addRole`)}
            />
            <SelectRow
              label={t(`${E}.retention`)}
              description={t(`${E}.retentionDescription`)}
              value={String(draft.retention_days)}
              onChange={(value) => patch({ retention_days: Number(value) })}
              options={RETENTION_CHOICES.map((days) => ({
                value: String(days),
                label: days === 0 ? t(`${E}.forever`) : t(`${E}.days`, { count: days }),
              }))}
            />
          </Section>
        </>
      )}
    </ModulePage>
  )
}

interface SectionPageProps {
  section: RecruitmentSection
  index: number
  count: number
  titleError?: string
  back: Parameters<typeof SettingsPage>[0]["back"]
  form: Parameters<typeof SettingsPage>[0]["form"]
  notice: Parameters<typeof SettingsPage>[0]["notice"]
  onChange: (changes: Partial<RecruitmentSection>) => void
  onMove: (to: number) => void
  onRemove: () => void
}

/** Une étape du formulaire : une page côté candidat, sur le site. */
function SectionPage({ section, index, count, titleError, back, form, notice, onChange, onMove, onRemove }: SectionPageProps) {
  const { t } = useTranslation()
  /** Question ouverte ; `questions.length` pour une nouvelle. */
  const [editing, setEditing] = useState<number | null>(null)
  const { questions } = section

  const save = (question: RecruitmentQuestion, place: number) => {
    const current = editing as number
    const next = [...questions]
    if (current >= questions.length) next.splice(place, 0, question)
    else next[current] = question
    onChange({ questions: current >= questions.length ? next : move(next, current, place) })
    setEditing(null)
  }

  return (
    <SettingsPage
      title={section.title.trim() || t(`${E}.step`, { index: index + 1 })}
      back={back}
      form={form}
      notice={notice}
    >
      <Section>
        <TextRow
          label={t(`${E}.stepTitle`)}
          error={titleError}
          value={section.title}
          onChange={(title) => onChange({ title })}
          placeholder={t(`${E}.stepTitlePlaceholder`)}
          maxLength={RECRUITMENT_LIMITS.sectionTitle}
        />
        <MessageRow
          label={t(`${E}.stepDescription`)}
          value={section.description}
          onChange={(description) => onChange({ description })}
          maxLength={RECRUITMENT_LIMITS.sectionDescription}
        />
        {count > 1 && (
          <SelectRow
            label={t(`${E}.order`)}
            value={String(index)}
            onChange={(value) => onMove(Number(value))}
            options={Array.from({ length: count }, (_, i) => ({ value: String(i), label: String(i + 1) }))}
          />
        )}
      </Section>

      <Section
        title={t(`${E}.questions`)}
        action={
          questions.length > 0 &&
          questions.length < RECRUITMENT_LIMITS.questions && (
            <Action label={t(`${E}.addQuestion`)} icon={AddIcon} onClick={() => setEditing(questions.length)} />
          )
        }
      >
        {questions.length === 0 ? (
          <LinkRow label={t(`${E}.addQuestion`)} value={t(`${E}.noQuestion`)} onClick={() => setEditing(0)} />
        ) : (
          questions.map((q, i) => (
            <ItemRow
              key={i}
              title={q.label}
              description={`${t(`${E}.types.${q.type}`)} · ${t(q.required ? `${E}.required` : `${E}.optional`)}`}
              onOpen={() => setEditing(i)}
            />
          ))
        )}
      </Section>

      <Section>
        <DangerRow
          label={t(`${E}.removeStep`)}
          action={t(`${E}.remove`)}
          confirm={{ title: t(`${E}.removeStepTitle`), description: t(`${E}.removeStepDescription`) }}
          onConfirm={onRemove}
        />
      </Section>

      {editing !== null && (
        <QuestionModal
          question={questions[editing] ?? null}
          index={editing}
          count={questions.length}
          onClose={() => setEditing(null)}
          onSubmit={save}
          onRemove={
            editing < questions.length
              ? () => {
                  onChange({ questions: questions.filter((_, i) => i !== editing) })
                  setEditing(null)
                }
              : undefined
          }
        />
      )}
    </SettingsPage>
  )
}
