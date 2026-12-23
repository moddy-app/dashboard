import type { ReactNode } from "react"
import { useTranslation } from "react-i18next"

import {
  ChannelRow,
  ChecksRow,
  ChoiceRow,
  InfoRow,
  Notice,
  NumberRow,
  RolesRow,
  Section,
  SelectRow,
  SettingsPage,
  SwitchRow,
  TextRow,
  type KitBack,
  type KitForm,
} from "@/components/kit"
import { delayParts, exampleChannelName, tempVoiceRoles } from "@/lib/temp-voice"
import type { TempVoiceField, TempVoiceView } from "@/lib/temp-voice"
import type { TempVoiceAction, TempVoiceCatalog, TempVoiceConfig } from "@/types/temp-voice"

const E = "modules.temp_voice"

interface SettingsViewProps {
  view: TempVoiceView
  draft: TempVoiceConfig
  catalog: TempVoiceCatalog
  errors: Partial<Record<TempVoiceField, string>>
  roleOptions: ReturnType<typeof tempVoiceRoles>
  patch: (changes: Partial<TempVoiceConfig>) => void
  back: KitBack
  form: KitForm
  notice: ReactNode
}

/** Une sous-page de réglages, dans le même brouillon que l'accueil du module. */
export function SettingsView({ view, back, form, notice, ...props }: SettingsViewProps) {
  const { t } = useTranslation()
  const Body = BODIES[view]
  return (
    <SettingsPage
      title={t(`${E}.views.${view}.title`)}
      description={t(`${E}.views.${view}.description`)}
      back={back}
      form={form}
      notice={notice}
    >
      <Body {...props} />
    </SettingsPage>
  )
}

type BodyProps = Pick<SettingsViewProps, "draft" | "catalog" | "errors" | "roleOptions" | "patch">

function NameBody({ draft, catalog, errors, patch }: BodyProps) {
  const { t } = useTranslation()
  const variables = catalog.placeholders.map((key) => `{${key}}`).join(", ")
  return (
    <Section>
      <TextRow
        label={t(`${E}.template`)}
        description={t(`${E}.templateVariables`, { variables })}
        error={errors.name_template}
        value={draft.name_template}
        onChange={(name_template) => patch({ name_template })}
        maxLength={catalog.name_template_max + 20}
        placeholder="{user}"
      />
      <InfoRow label={t(`${E}.preview`)} value={exampleChannelName(draft.name_template)} />
    </Section>
  )
}

function LimitsBody({ draft, catalog, errors, patch }: BodyProps) {
  const { t } = useTranslation()
  return (
    <Section>
      <NumberRow
        label={t(`${E}.defaultLimit`)}
        description={t(`${E}.defaultLimitDescription`, { unlimited: t(`${E}.unlimited`) })}
        error={errors.default_limit}
        value={draft.default_limit}
        onChange={(default_limit) => patch({ default_limit })}
        min={0}
        max={draft.max_limit}
      />
      <NumberRow
        label={t(`${E}.maxLimit`)}
        description={t(`${E}.maxLimitDescription`)}
        error={errors.max_limit}
        value={draft.max_limit}
        onChange={(max_limit) => patch({ max_limit })}
        min={catalog.limit_min_max}
        max={catalog.limit_max}
      />
      <SwitchRow
        label={t(`${E}.defaultLocked`)}
        description={t(`${E}.defaultLockedDescription`)}
        error={errors.default_locked}
        value={draft.default_locked}
        onChange={(default_locked) => patch({ default_locked })}
      />
    </Section>
  )
}

function ActionsBody({ draft, catalog, errors, patch }: BodyProps) {
  const { t } = useTranslation()
  return (
    <>
      {errors.actions && <Notice tone="danger" title={errors.actions} />}
      <Section>
        <ChecksRow
          label={t(`${E}.views.actions.title`)}
          options={catalog.actions.map((value) => ({ value, label: t(`${E}.panelActions.${value}`) }))}
          value={draft.actions}
          onChange={(actions) => patch({ actions: actions as TempVoiceAction[] })}
        />
      </Section>
    </>
  )
}

function BehaviourBody({ draft, catalog, errors, roleOptions, patch }: BodyProps) {
  const { t } = useTranslation()
  return (
    <Section>
      <ChoiceRow
        label={t(`${E}.waitingRoom`)}
        description={t(`${E}.waitingRoomChoices.${draft.waiting_room}Description`)}
        error={errors.waiting_room}
        value={draft.waiting_room}
        onChange={(waiting_room) => patch({ waiting_room })}
        options={catalog.waiting_room.map((value) => ({ value, label: t(`${E}.waitingRoomChoices.${value}`) }))}
      />
      <ChoiceRow
        label={t(`${E}.ownerLeft`)}
        description={t(`${E}.ownerLeftChoices.${draft.owner_left}Description`)}
        error={errors.owner_left}
        value={draft.owner_left}
        onChange={(owner_left) => patch({ owner_left })}
        options={catalog.owner_left.map((value) => ({ value, label: t(`${E}.ownerLeftChoices.${value}`) }))}
      />
      <ChoiceRow
        label={t(`${E}.maxPerUser`)}
        description={t(`${E}.maxPerUserDescription`)}
        error={errors.max_per_user}
        value={String(draft.max_per_user)}
        onChange={(value) => patch({ max_per_user: Number(value) })}
        options={catalog.max_per_user.map((value) => ({ value: String(value), label: String(value) }))}
      />
      <SelectRow
        label={t(`${E}.emptyDelay`)}
        description={t(`${E}.emptyDelayDescription`)}
        error={errors.empty_delay}
        value={String(draft.empty_delay)}
        onChange={(value) => patch({ empty_delay: Number(value) })}
        options={catalog.empty_delays.map((seconds) => {
          const { unit, value } = delayParts(seconds)
          return { value: String(seconds), label: t(`${E}.delay.${unit}`, { count: value }) }
        })}
      />
      <RolesRow
        label={t(`${E}.managers`)}
        description={t(`${E}.managersDescription`)}
        error={errors.manager_role_ids}
        value={draft.manager_role_ids}
        roles={roleOptions}
        max={catalog.manager_roles_max}
        onChange={(manager_role_ids) => patch({ manager_role_ids })}
        placeholder={t(`${E}.addRole`)}
      />
    </Section>
  )
}

function LogsBody({ draft, errors, patch }: BodyProps) {
  const { t } = useTranslation()
  const toggles = [
    ["log_lifecycle", "lifecycle"],
    ["log_settings", "settings"],
    ["log_members", "members"],
  ] as const
  return (
    <Section>
      <ChannelRow
        label={t(`${E}.logs.channel`)}
        description={t(`${E}.logs.channelDescription`)}
        error={errors.logs_channel_id}
        value={draft.logs_channel_id}
        onChange={(logs_channel_id) => patch({ logs_channel_id })}
        placeholder={t(`${E}.logs.noChannel`)}
        optional
      />
      {/* Sans salon, ces choix n'ont aucun effet. */}
      {draft.logs_channel_id &&
        toggles.map(([key, group]) => (
          <SwitchRow
            key={key}
            label={t(`${E}.logs.${group}`)}
            description={t(`${E}.logs.${group}Description`)}
            value={draft[key]}
            onChange={(on) => patch({ [key]: on })}
          />
        ))}
    </Section>
  )
}

const BODIES: Record<TempVoiceView, (props: BodyProps) => ReactNode> = {
  name: NameBody,
  limits: LimitsBody,
  actions: ActionsBody,
  behaviour: BehaviourBody,
  logs: LogsBody,
}
