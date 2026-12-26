import { useTranslation } from "react-i18next"
import { useSearchParams } from "react-router-dom"

import {
  Action,
  ChannelRow,
  ChoiceRow,
  ColorRow,
  DangerRow,
  EmptyState,
  FormBuilder,
  ItemRow,
  LinkRow,
  MessageRow,
  Notice,
  NumberRow,
  RoleRow,
  RolesRow,
  Section,
  SelectRow,
  SettingsPage,
  SwitchRow,
  TextRow,
  type KitBack,
  type SettingsPageProps,
} from "@/components/kit"
import { AddIcon, RecruitmentIcon } from "@/components/kit/icons"
import { Requirements } from "@/components/recruitment/conditions-views"
import { useRequirementTypes } from "@/components/recruitment/use-requirement-types"
import type { Recruitment } from "@/components/recruitment/use-recruitment"
import { useGuildContext } from "@/contexts/GuildContext"
import {
  hasChoices,
  localKey,
  move,
  newPosition,
  PENDING_CHOICES,
  QUESTION_TYPES,
  questionCount,
  RECRUITMENT_LIMITS,
  RETENTION_CHOICES,
} from "@/lib/recruitment"
import { allGrades } from "@/lib/staff"
import { CHANNEL_TYPES, roleColorToHex } from "@/types/api"
import type {
  RecruitmentPanel,
  RecruitmentPanelStyle,
  RecruitmentPosition,
  RecruitmentQuestion,
  RecruitmentSection,
} from "@/types/recruitment"
import type { StaffConfig } from "@/types/staff"

const E = "modules.recruitment"
const DEFAULT_COLOR = "#5865F2"

interface Props {
  recruitment: Recruitment
  staff: StaffConfig
  /** Retour vers l'accueil du module. */
  back: KitBack
  form: SettingsPageProps["form"]
}

const newQuestion = (): RecruitmentQuestion => ({ key: localKey(), label: "", help: "", type: "long", required: true, choices: [] })
const newStep = (): RecruitmentSection => ({ key: localKey(), title: "", description: "", questions: [newQuestion()] })

/** Une copie avec ses propres identités, pour l'éditeur. */
function cloneItem<T extends RecruitmentQuestion | RecruitmentSection>(item: T): T {
  if ("questions" in item) return { ...item, key: localKey(), questions: item.questions.map((q) => ({ ...q, key: localKey() })) }
  return { ...item, key: localKey() }
}

export function RecruitmentViews({ recruitment, staff, back, form }: Props) {
  const { t, i18n } = useTranslation()
  const { selectedGuildId, channels, roles, modules, setModuleState } = useGuildContext()
  const guildId = selectedGuildId as string
  const [params, setParams] = useSearchParams()
  const available = useRequirementTypes(guildId)
  const { draft, patch, issues, serverError, loadError, reload } = recruitment

  const notice = serverError && (
    <Notice tone="danger" title={t(`${E}.errors.discordCheckTitle`)}>
      {serverError}
    </Notice>
  )
  const go = (next: Record<string, string>) => setParams({ view: "recruitment", ...next })
  const toHome: KitBack = { label: t(`${E}.name`), onClick: () => go({}), parent: back }

  if (!draft) {
    return <SettingsPage title={t(`${E}.name`)} back={back} loading={!loadError} error={loadError} onRetry={reload}>{null}</SettingsPage>
  }

  const forums = channels.filter((c) => c.type === CHANNEL_TYPES.FORUM)
  const roleOptions = roles.filter((r) => String(r.id) !== guildId).sort((a, b) => b.position - a.position)
  const positions = draft.positions
  const positionName = (p: RecruitmentPosition, i: number) => p.name.trim() || t(`${E}.position`, { index: i + 1 })
  const index = Number(params.get("position")) - 1
  const position = positions[index]
  const part = params.get("part")
  const setPositions = (next: RecruitmentPosition[]) => patch({ positions: next })
  const change = (changes: Partial<RecruitmentPosition>) => setPositions(positions.map((p, i) => (i === index ? { ...p, ...changes } : p)))
  const errorFor = (...keys: string[]) => {
    const found = issues.find((i) => i.position === index && keys.includes(i.key))
    return found ? t(`${E}.errors.${found.key}`) : undefined
  }

  if (position) {
    const here = { position: String(index + 1) }
    const name = positionName(position, index)
    const toPosition: KitBack = { label: name, onClick: () => go(here), parent: toHome }
    const sub = { back: toPosition, form, notice }
    const count = questionCount(position)

    if (part === "presentation") {
      return (
        <SettingsPage title={t(`${E}.presentation`)} {...sub}>
          <Section>
            <TextRow label={t(`${E}.positionName`)} error={errorFor("positionName")} value={position.name} onChange={(v) => change({ name: v })} placeholder={t(`${E}.positionNamePlaceholder`)} maxLength={RECRUITMENT_LIMITS.name} />
            <MessageRow label={t(`${E}.positionDescription`)} value={position.description} onChange={(description) => change({ description })} maxLength={RECRUITMENT_LIMITS.description} />
            <SwitchRow label={t(`${E}.listed`)} value={position.listed} onChange={(listed) => change({ listed })} />
            {positions.length > 1 && (
              <SelectRow
                label={t(`${E}.order`)}
                value={String(index)}
                onChange={(v) => {
                  setPositions(move(positions, index, Number(v)))
                  go({ position: String(Number(v) + 1), part })
                }}
                options={positions.map((_, i) => ({ value: String(i), label: String(i + 1) }))}
              />
            )}
          </Section>
        </SettingsPage>
      )
    }

    if (part === "conditions") {
      return (
        <SettingsPage title={t(`${E}.conditions`)} description={t(`${E}.conditionsDescription`)} {...sub}>
          <Requirements value={position.requirements} onChange={(requirements) => change({ requirements })} available={available} />
        </SettingsPage>
      )
    }

    if (part === "form") {
      return (
        <SettingsPage title={t(`${E}.formTitle`)} description={t(`${E}.formDescription`)} {...sub}>
          {position.sections.length === 0 ? (
            <EmptyState
              icon={RecruitmentIcon}
              title={t(`${E}.noStep`)}
              description={t(`${E}.noStepHint`)}
              action={<Action label={t(`${E}.addStep`)} icon={AddIcon} onClick={() => change({ sections: [newStep()] })} />}
            />
          ) : (
            <FormBuilder<RecruitmentQuestion, RecruitmentSection>
              sections={position.sections}
              onChange={(sections) => change({ sections })}
              types={QUESTION_TYPES.map((type) => ({ value: type, label: t(`${E}.types.${type}`) }))}
              choiceTypes={QUESTION_TYPES.filter(hasChoices)}
              scaleType="scale"
              limits={{ sections: RECRUITMENT_LIMITS.sections, questions: RECRUITMENT_LIMITS.questions, choices: RECRUITMENT_LIMITS.choices, title: RECRUITMENT_LIMITS.sectionTitle, description: RECRUITMENT_LIMITS.sectionDescription, label: RECRUITMENT_LIMITS.question, help: RECRUITMENT_LIMITS.help, choice: RECRUITMENT_LIMITS.choice }}
              newSection={newStep}
              newQuestion={newQuestion}
              clone={cloneItem}
              showErrors={issues.some((i) => i.position === index)}
              labels={{
                step: (i, n) => t(`${E}.builder.step`, { index: i, count: n }),
                stepTitle: t(`${E}.builder.stepTitle`),
                stepDescription: t(`${E}.builder.stepDescription`),
                question: t(`${E}.builder.question`),
                help: t(`${E}.builder.help`),
                type: t(`${E}.questionType`),
                required: t(`${E}.required`),
                choice: (i) => t(`${E}.choice`, { index: i }),
                addChoice: t(`${E}.addChoice`),
                removeChoice: t(`${E}.removeChoice`),
                addQuestion: t(`${E}.addQuestion`),
                addStep: t(`${E}.addStep`),
                duplicate: t(`${E}.builder.duplicate`),
                remove: t(`${E}.remove`),
                up: t(`${E}.builder.up`),
                down: t(`${E}.builder.down`),
                drag: t(`${E}.builder.drag`),
                labelError: t(`${E}.errors.questionLabel`),
                choicesError: t(`${E}.errors.choices`),
                removeStepTitle: t(`${E}.removeStepTitle`),
                removeStepDescription: t(`${E}.removeStepDescription`),
                scaleNote: t(`${E}.builder.scaleNote`),
              }}
            />
          )}
        </SettingsPage>
      )
    }

    if (part === "applications") {
      const grades = allGrades(staff).map((g) => {
        const role = roles.find((r) => String(r.id) === g.role_id)
        return { value: g.id, label: role?.name ?? g.id, preview: undefined, color: roleColorToHex(role?.color ?? 0) }
      })
      const outcome = position.grade_id ? "grade" : position.accepted_role_id !== null ? "role" : params.get("outcome") ?? "none"
      const chooseOutcome = (next: string) => {
        setParams({ view: "recruitment", ...here, part, outcome: next }, { replace: true })
        change({ grade_id: next === "grade" ? (grades[0]?.value ?? null) : null, accepted_role_id: next === "role" ? position.accepted_role_id : null })
      }
      return (
        <SettingsPage title={t(`${E}.applicationsTitle`)} {...sub}>
          <Section>
            <ChannelRow label={t(`${E}.forum`)} description={t(`${E}.forumDescription`)} error={errorFor("openNoForum")} value={position.forum_channel_id} channels={forums} types={["forum"]} onChange={(forum_channel_id) => change({ forum_channel_id })} placeholder={t(`${E}.forumPlaceholder`)} />
            <RolesRow label={t(`${E}.reviewerRoles`)} description={t(`${E}.reviewerRolesDescription`)} value={position.reviewer_role_ids} roles={roleOptions} max={RECRUITMENT_LIMITS.roles} onChange={(reviewer_role_ids) => change({ reviewer_role_ids })} placeholder={t(`${E}.addRole`)} />
            <RolesRow label={t(`${E}.pingRoles`)} value={position.ping_role_ids} roles={roleOptions} max={RECRUITMENT_LIMITS.roles} onChange={(ping_role_ids) => change({ ping_role_ids })} placeholder={t(`${E}.addRole`)} />
          </Section>
          <Section title={t(`${E}.outcome.title`)}>
            <ChoiceRow
              label={t(`${E}.outcome.label`)}
              value={outcome}
              onChange={chooseOutcome}
              options={[
                { value: "grade", label: t(`${E}.outcome.grade`), disabled: grades.length === 0 },
                { value: "role", label: t(`${E}.outcome.role`) },
                { value: "none", label: t(`${E}.outcome.none`) },
              ]}
            />
            {outcome === "grade" && (
              <SelectRow label={t(`${E}.outcome.gradeLabel`)} description={t(`${E}.outcome.gradeHint`)} value={position.grade_id ?? ""} onChange={(grade_id) => change({ grade_id })} options={grades} />
            )}
            {outcome === "role" && (
              <RoleRow label={t(`${E}.acceptedRole`)} value={position.accepted_role_id} onChange={(accepted_role_id) => change({ accepted_role_id })} placeholder={t(`${E}.noRole`)} optional />
            )}
          </Section>
          <Section title={t(`${E}.closing`)}>
            <NumberRow label={t(`${E}.places`)} description={t(`${E}.placesDescription`)} value={position.places ?? 0} onChange={(v) => change({ places: v > 0 ? Math.min(Math.floor(v), RECRUITMENT_LIMITS.places) : null })} min={0} max={RECRUITMENT_LIMITS.places} />
            {position.places !== null && (
              <SwitchRow label={t(`${E}.autoClose`)} description={t(`${E}.autoCloseHint`)} value={position.auto_close} onChange={(auto_close) => change({ auto_close })} />
            )}
            <TextRow
              label={t(`${E}.closesAt`)}
              type="date"
              value={position.closes_at?.slice(0, 10) ?? ""}
              onChange={(v) => change({ closes_at: v ? `${v}T23:59:00Z` : null })}
            />
          </Section>
          <Section>
            <LinkRow label={t(`${E}.viewApplications`)} to={`/servers/${guildId}/team?view=applications&position=${position.id}`} />
          </Section>
        </SettingsPage>
      )
    }

    const closes = position.closes_at ? new Date(position.closes_at).toLocaleDateString(i18n.language, { day: "numeric", month: "long" }) : null
    return (
      <SettingsPage title={name} back={toHome} form={form} notice={notice}>
        <Section>
          <SwitchRow label={t(`${E}.open`)} description={closes ? t(`${E}.closesOn`, { date: closes }) : t(`${E}.openDescription`)} value={position.open} onChange={(open) => change({ open })} />
        </Section>
        <Section>
          <LinkRow label={t(`${E}.presentation`)} error={errorFor("positionName")} value={position.description || t(`${E}.noDescription`)} onClick={() => go({ ...here, part: "presentation" })} />
          <LinkRow label={t(`${E}.conditions`)} error={errorFor("customText", "requirementRole")} value={position.requirements.length ? t(`${E}.requirements.count`, { count: position.requirements.length }) : t(`${E}.requirements.none`)} onClick={() => go({ ...here, part: "conditions" })} />
          <LinkRow label={t(`${E}.formTitle`)} error={errorFor("openNoQuestion", "questionLabel", "choices", "sectionTitle")} value={count ? `${t(`${E}.stepCount`, { count: position.sections.length })} · ${t(`${E}.questionCount`, { count })}` : t(`${E}.noStep`)} onClick={() => go({ ...here, part: "form" })} />
          <LinkRow label={t(`${E}.applicationsTitle`)} error={errorFor("openNoForum")} value={position.forum_channel_id ? `# ${channels.find((c) => String(c.id) === position.forum_channel_id)?.name ?? "?"}` : t(`${E}.forumPlaceholder`)} onClick={() => go({ ...here, part: "applications" })} />
        </Section>
        <Section>
          <DangerRow
            label={t(`${E}.removePosition`)}
            action={t(`${E}.remove`)}
            confirm={{ title: t(`${E}.removePositionTitle`), description: t(`${E}.removePositionDescription`) }}
            onConfirm={() => {
              setPositions(positions.filter((_, i) => i !== index))
              go({})
            }}
          />
        </Section>
      </SettingsPage>
    )
  }

  if (part === "panel") {
    const panel = draft.panel
    const changePanel = (changes: Partial<RecruitmentPanel>) => patch({ panel: { ...panel, ...changes } })
    return (
      <SettingsPage title={t(`${E}.panelTitle`)} back={toHome} form={form} notice={notice}>
        <Section>
          <TextRow label={t(`${E}.panelHeading`)} value={panel.title} onChange={(title) => changePanel({ title })} placeholder={t(`${E}.panelHeadingPlaceholder`)} maxLength={RECRUITMENT_LIMITS.panelTitle} />
          <MessageRow label={t(`${E}.panelText`)} value={panel.description} onChange={(description) => changePanel({ description })} placeholder={t(`${E}.panelTextPlaceholder`)} maxLength={RECRUITMENT_LIMITS.panelDescription} />
          <ColorRow label={t(`${E}.color`)} value={panel.color === null ? null : `#${panel.color.toString(16).padStart(6, "0").toUpperCase()}`} defaultColor={DEFAULT_COLOR} onChange={(hex) => changePanel({ color: hex ? parseInt(hex.slice(1), 16) : null })} />
          <TextRow label={t(`${E}.image`)} description={t(`${E}.imageDescription`)} error={issues.some((i) => i.key === "imageUrl") ? t(`${E}.errors.imageUrl`) : undefined} type="url" value={panel.image_url ?? ""} onChange={(url) => changePanel({ image_url: url || null })} placeholder="https://" maxLength={RECRUITMENT_LIMITS.imageUrl} />
        </Section>
        <Section>
          <ChoiceRow
            label={t(`${E}.style`)}
            value={panel.style}
            onChange={(style) => changePanel({ style: style as RecruitmentPanelStyle })}
            options={[
              { value: "buttons", label: t(`${E}.styles.buttons`) },
              { value: "select", label: t(`${E}.styles.select`) },
            ]}
          />
          {panel.style === "buttons" ? (
            <TextRow label={t(`${E}.buttonLabel`)} description={t(`${E}.buttonLabelDescription`)} value={panel.button_label} onChange={(button_label) => changePanel({ button_label })} maxLength={RECRUITMENT_LIMITS.buttonLabel} />
          ) : (
            <TextRow label={t(`${E}.placeholder`)} value={panel.placeholder} onChange={(placeholder) => changePanel({ placeholder })} placeholder={t(`${E}.placeholderDefault`)} maxLength={RECRUITMENT_LIMITS.placeholder} />
          )}
        </Section>
      </SettingsPage>
    )
  }

  const addPosition = () => {
    setPositions([...positions, newPosition()])
    go({ position: String(positions.length + 1), part: "presentation" })
  }
  const add = <Action label={t(`${E}.addPosition`)} icon={AddIcon} onClick={addPosition} />
  const paused = (modules.recruitment as { state?: string } | undefined)?.state === "paused"
  const configured = Boolean(modules.recruitment && Object.keys(modules.recruitment).length)

  return (
    <SettingsPage title={t(`${E}.name`)} description={t(`${E}.description`)} back={back} form={form} notice={notice}>
      {forums.length === 0 && (
        <Notice tone="warning" title={t(`${E}.noForumTitle`)}>
          {t(`${E}.noForumDescription`)}
        </Notice>
      )}
      <Section title={t(`${E}.positionsTitle`)} action={positions.length > 0 && positions.length < RECRUITMENT_LIMITS.positions && add}>
        {positions.length === 0 ? (
          <EmptyState icon={RecruitmentIcon} title={t(`${E}.noPosition`)} description={t(`${E}.noPositionHint`)} action={add} />
        ) : (
          positions.map((p, i) => {
            const issue = issues.find((x) => x.position === i)
            return (
              <ItemRow
                key={p.id || i}
                title={positionName(p, i)}
                description={issue ? t(`${E}.errors.${issue.key}`) : `${t(p.open ? `${E}.isOpen` : `${E}.isClosed`)} · ${t(`${E}.questionCount`, { count: questionCount(p) })}`}
                enabled={p.open}
                onEnabledChange={(open) => setPositions(positions.map((x, n) => (n === i ? { ...x, open } : x)))}
                onOpen={() => go({ position: String(i + 1) })}
              />
            )
          })
        )}
      </Section>
      <Section title={t(`${E}.announcementTitle`)}>
        <ChannelRow label={t(`${E}.channel`)} description={t(`${E}.channelDescription`)} value={draft.channel_id} onChange={(channel_id) => patch({ channel_id })} placeholder={t(`${E}.noChannel`)} optional />
        <LinkRow label={t(`${E}.panelTitle`)} value={t(`${E}.styles.${draft.panel.style}`)} error={issues.some((i) => i.key === "imageUrl") ? t(`${E}.errors.imageUrl`) : undefined} onClick={() => go({ part: "panel" })} />
      </Section>
      <Section title={t(`${E}.accessTitle`)}>
        <RolesRow label={t(`${E}.adminRoles`)} description={t(`${E}.adminRolesDescription`)} value={draft.admin_role_ids} roles={roleOptions} max={RECRUITMENT_LIMITS.roles} onChange={(admin_role_ids) => patch({ admin_role_ids })} placeholder={t(`${E}.addRole`)} />
        <SelectRow
          label={t(`${E}.pending`)}
          description={t(`${E}.pendingDescription`)}
          value={String(draft.pending_days)}
          onChange={(v) => patch({ pending_days: Number(v) })}
          options={PENDING_CHOICES.map((days) => ({ value: String(days), label: days === 0 ? t(`${E}.never`) : t(`${E}.days`, { count: days }) }))}
        />
        <SelectRow
          label={t(`${E}.retention`)}
          description={t(`${E}.retentionDescription`)}
          value={String(draft.retention_days)}
          onChange={(v) => patch({ retention_days: Number(v) })}
          options={RETENTION_CHOICES.map((days) => ({ value: String(days), label: days === 0 ? t(`${E}.forever`) : t(`${E}.days`, { count: days }) }))}
        />
        {configured && (
          <SwitchRow label={t(`${E}.running`)} description={t(`${E}.runningHint`)} value={!paused} onChange={(on) => void setModuleState("recruitment", on ? "active" : "paused")} />
        )}
      </Section>
    </SettingsPage>
  )
}
