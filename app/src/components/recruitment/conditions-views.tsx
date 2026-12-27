import { useState } from "react"
import { useTranslation } from "react-i18next"

import {
  AddRow,
  ChoiceRow,
  DangerRow,
  ItemRow,
  Modal,
  ModalFields,
  ModalOption,
  ModalText,
  NumberRow,
  RolesRow,
  Section,
  SelectRow,
  type KitIcon,
} from "@/components/kit"
import { BanIcon, BoostIcon, CakeIcon, CalendarIcon, DurationIcon, EconomyIcon, FingerprintIcon, InfractionIcon, LevelsIcon, MentionIcon, SelectIcon, TagIcon, UserAddIcon } from "@/components/kit/icons"
import { useGuildContext } from "@/contexts/GuildContext"
import { newRequirement, RECRUITMENT_LIMITS, REPEATABLE, REQUIREMENT_GROUPS, splitDays,
  durationField, UNIT_DAYS } from "@/lib/recruitment"
import { describeRequirement } from "@/lib/requirements"
import type { Requirement, RequirementType, RequirementTypes } from "@/types/recruitment"

const TYPE_ICON: Record<RequirementType, KitIcon> = {
  level: LevelsIcon,
  balance: EconomyIcon,
  invites: UserAddIcon,
  server_days: CalendarIcon,
  account_days: CakeIcon,
  role: MentionIcon,
  not_role: BanIcon,
  no_sanction: InfractionIcon,
  boosting: BoostIcon,
  server_tag: TagIcon,
  altguard: FingerprintIcon,
  cooldown: DurationIcon,
  custom: SelectIcon,
}

const E = "modules.recruitment.requirements"

interface Props {
  value: Requirement[]
  onChange: (value: Requirement[]) => void
  available: RequirementTypes | null
}

export function Requirements({ value, onChange, available }: Props) {
  const { t } = useTranslation()
  const { roles } = useGuildContext()
  const [picking, setPicking] = useState(false)
  const [editing, setEditing] = useState<Requirement | null>(null)
  const roleName = (id: string) => roles.find((r) => String(r.id) === id)?.name ?? id
  const full = value.length >= RECRUITMENT_LIMITS.requirements
  const row = (r: Requirement) => (
    <ItemRow
      key={r.id}
      icon={TYPE_ICON[r.type]}
      title={describeRequirement(r, t, roleName, available?.currency?.name)}
      tag={r.strict ? undefined : t(`${E}.indicative`)}
      onOpen={() => setEditing(r)}
    />
  )
  const reason = (type: RequirementType) => {
    const info = available?.types[type]
    if (info && !info.available) return t(`${E}.reasons.${info.reason ?? "module_off"}`, { context: type })
    if (!REPEATABLE.includes(type) && value.some((r) => r.type === type)) return t(`${E}.alreadyAdded`)
    return null
  }

  const submit = (next: Requirement) => {
    onChange(value.some((r) => r.id === next.id) ? value.map((r) => (r.id === next.id ? next : r)) : [...value, next])
    setEditing(null)
  }

  return (
    <>
      <Section title={t(`${E}.checkedTitle`)} description={t(`${E}.checkedDescription`)}>
        {value.filter((r) => r.type !== "custom").map(row)}
        {!full && <AddRow label={t(`${E}.add`)} onClick={() => setPicking(true)} />}
      </Section>
      <Section title={t(`${E}.customTitle`)} description={t(`${E}.customDescription`)}>
        {value.filter((r) => r.type === "custom").map(row)}
        {!full && <AddRow label={t(`${E}.addCustom`)} onClick={() => setEditing(newRequirement("custom"))} />}
      </Section>

      {picking && (
        <Modal title={t(`${E}.add`)} onClose={() => setPicking(false)}>
          {REQUIREMENT_GROUPS.map((group) => (
            <ModalFields key={group.id} title={t(`${E}.groups.${group.id}`)}>
              {group.types.map((type) => {
                const why = reason(type)
                return (
                  <ModalOption
                    key={type}
                    icon={TYPE_ICON[type]}
                    label={t(`${E}.types.${type}`)}
                    description={why ?? undefined}
                    disabled={Boolean(why)}
                    onClick={() => {
                      setPicking(false)
                      setEditing(newRequirement(type))
                    }}
                  />
                )
              })}
            </ModalFields>
          ))}
        </Modal>
      )}
      {editing && (
        <RequirementModal
          initial={editing}
          isNew={!value.some((r) => r.id === editing.id)}
          onClose={() => setEditing(null)}
          onSubmit={submit}
          onRemove={() => {
            onChange(value.filter((r) => r.id !== editing.id))
            setEditing(null)
          }}
        />
      )}
    </>
  )
}

interface ModalProps {
  initial: Requirement
  isNew: boolean
  onClose: () => void
  onSubmit: (r: Requirement) => void
  onRemove: () => void
}

const MAX_MIN: Partial<Record<RequirementType, number>> = { level: 1000, balance: 1e12, invites: 1000 }

function RequirementModal({ initial, isNew, onClose, onSubmit, onRemove }: ModalProps) {
  const { t } = useTranslation()
  const [draft, setDraft] = useState(initial)
  const [unit, setUnit] = useState(() => splitDays(initial[durationField(initial.type) ?? "days"] ?? 0).unit)
  const [tried, setTried] = useState(false)
  const change = (next: Partial<Requirement>) => setDraft((d) => ({ ...d, ...next }))
  const { type } = draft
  const isRole = type === "role" || type === "not_role"
  const textError = type === "custom" && !draft.text?.trim() ? t(`modules.recruitment.errors.customText`) : undefined
  const roleError = isRole && !draft.role_ids?.length ? t(`modules.recruitment.errors.requirementRole`) : undefined
  const field = durationField(type)
  const duration = (field && draft[field]) ?? 0
  const clamp = (v: number, min: number, max: number) => (Number.isFinite(v) ? Math.min(max, Math.max(min, Math.floor(v))) : min)
  const maxDays = type === "cooldown" ? 365 : 3650
  const minDays = type === "no_sanction" ? 0 : 1

  const submit = () => {
    if (textError || roleError) return setTried(true)
    onSubmit({ ...draft, text: draft.text?.trim() })
  }

  return (
    <Modal
      title={t(`${E}.types.${type}`)}
      description={t(`${E}.help.${type}`, { defaultValue: "" }) || undefined}
      onClose={onClose}
      submit={{ label: t(isNew ? `${E}.addConfirm` : `${E}.validate`), onClick: submit }}
    >
      {type === "custom" && (
        <ModalText
          label={t(`${E}.customLabel`)}
          placeholder={t(`${E}.customPlaceholder`)}
          value={draft.text ?? ""}
          onChange={(text) => change({ text })}
          maxLength={RECRUITMENT_LIMITS.customText}
          error={tried ? textError : undefined}
        />
      )}
      <ModalFields>
        {draft.min !== undefined && !field && (
          <NumberRow label={t(`${E}.minimum`)} value={draft.min} onChange={(v) => change({ min: clamp(v, 1, MAX_MIN[type] ?? 1000) })} min={1} max={MAX_MIN[type]} />
        )}
        {field && (
          <>
            <NumberRow
              label={t(`${E}.durationLabel`)}
              value={Math.round((duration / UNIT_DAYS[unit]) * 10) / 10}
              onChange={(v) => change({ [field]: clamp(v * UNIT_DAYS[unit], minDays, maxDays) })}
              min={minDays}
              error={type === "no_sanction" && duration === 0 ? t(`${E}.zeroNever`) : undefined}
            />
            <SelectRow
              label={t(`${E}.unit`)}
              value={unit}
              onChange={(next) => {
                const u = next as keyof typeof UNIT_DAYS
                const shown = Math.round(duration / UNIT_DAYS[unit])
                setUnit(u)
                change({ [field]: clamp(shown * UNIT_DAYS[u], minDays, maxDays) })
              }}
              options={Object.keys(UNIT_DAYS).map((u) => ({ value: u, label: t(`${E}.units.${u}`) }))}
            />
          </>
        )}
        {isRole && (
          <RolesRow
            label={t(`${E}.roleList`)}
            value={draft.role_ids ?? []}
            onChange={(role_ids) => change({ role_ids })}
            max={5}
            placeholder={t("modules.recruitment.addRole")}
            error={tried ? roleError : undefined}
          />
        )}
        <ChoiceRow
          label={t(`${E}.weight`)}
          description={t(draft.strict ? `${E}.strictHint` : `${E}.indicativeHint`)}
          value={draft.strict ? "strict" : "soft"}
          onChange={(v) => change({ strict: v === "strict" })}
          options={[
            { value: "strict", label: t(`${E}.strict`) },
            { value: "soft", label: t(`${E}.indicative`) },
          ]}
        />
      </ModalFields>
      {!isNew && (
        <ModalFields>
          <DangerRow
            label={t(`${E}.remove`)}
            action={t("modules.recruitment.remove")}
            confirm={{ title: t(`${E}.removeTitle`), description: t(`${E}.removeDescription`) }}
            onConfirm={onRemove}
          />
        </ModalFields>
      )}
    </Modal>
  )
}
