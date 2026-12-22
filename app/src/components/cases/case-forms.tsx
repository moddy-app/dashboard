import { useState } from "react"
import { useTranslation } from "react-i18next"
import { toast } from "sonner"

import { DurationRow, Modal, ModalFields, ModalText, SelectRow, TextRow, UserRow } from "@/components/kit"
import { actionLabelKey } from "@/lib/cases"
import { handleSaveError } from "@/lib/handle-error"
import { addSanction, createCase, patchCase } from "@/services/cases"
import type { CaseDetail, CasesMeta, CaseType, SanctionAction, ScopeType, SubjectType } from "@/types/cases"
import { TEMPORARY } from "./case-appearance"

const TEXT_MAX = 2000
const HOUR = 3600
const DAY = 24 * HOUR
/** Durées proposées d'emblée, en secondes. */
const PRESETS = { hour: HOUR, day: DAY, week: 7 * DAY, month: 30 * DAY } as const

interface Measure {
  action: SanctionAction
  /** `null` = sans fin. En secondes. */
  duration: number | null
  /** La durée est saisie à la main. */
  custom: boolean
  note: string
}

const emptyMeasure = (action: SanctionAction | undefined): Measure => ({ action: action ?? "warn", duration: null, custom: false, note: "" })

const validDuration = (m: Measure) => !TEMPORARY.includes(m.action) || m.duration === null || m.duration > 0

function measureBody(m: Measure) {
  const ends = TEMPORARY.includes(m.action) && m.duration !== null
  return {
    action: m.action,
    expires_at: ends ? new Date(Date.now() + (m.duration ?? 0) * 1000).toISOString() : null,
    note: m.note.trim() || undefined,
  }
}

interface MeasureFieldsProps {
  actions: SanctionAction[]
  caseType: CaseType
  value: Measure
  onChange: (value: Measure) => void
}

/** Lignes d'une mesure, à poser dans `<ModalFields>`. */
function MeasureFields({ actions, caseType, value, onChange }: MeasureFieldsProps) {
  const { t } = useTranslation()
  const temporary = TEMPORARY.includes(value.action)
  const preset = value.custom
    ? "custom"
    : (Object.entries(PRESETS).find(([, seconds]) => seconds === value.duration)?.[0] ?? "never")
  return (
    <>
      <SelectRow
        label={t("cases.form.measure")}
        value={value.action}
        onChange={(action) => onChange({ ...value, action: action as SanctionAction })}
        options={actions.map((a) => ({ value: a, label: t(actionLabelKey(a, caseType)) }))}
      />
      {temporary && (
        <SelectRow
          label={t("cases.form.end")}
          value={preset}
          onChange={(v) =>
            onChange({
              ...value,
              custom: v === "custom",
              duration: v === "never" ? null : v === "custom" ? (value.duration ?? DAY) : PRESETS[v as keyof typeof PRESETS],
            })
          }
          options={["never", ...Object.keys(PRESETS), "custom"].map((v) => ({ value: v, label: t(`cases.form.durations.${v}`) }))}
        />
      )}
      {temporary && value.custom && value.duration !== null && (
        <DurationRow
          label={t("cases.form.duration")}
          units={["min", "h", "d"]}
          value={value.duration}
          onChange={(duration) => onChange({ ...value, duration })}
          error={validDuration(value) ? undefined : t("cases.form.errorDuration")}
        />
      )}
    </>
  )
}

function NoteText({ value, onChange }: Pick<MeasureFieldsProps, "value" | "onChange">) {
  const { t } = useTranslation()
  return (
    <ModalText
      secondary
      label={t("cases.form.note")}
      value={value.note}
      onChange={(note) => onChange({ ...value, note })}
      placeholder={t("cases.form.notePlaceholder")}
      maxLength={TEXT_MAX}
    />
  )
}

interface CaseFormProps {
  data: CaseDetail
  onCancel: () => void
  onDone: (detail: CaseDetail) => void
}

export function AddSanctionForm({ data, actions, onCancel, onDone }: CaseFormProps & { actions: SanctionAction[] }) {
  const { t } = useTranslation()
  const [measure, setMeasure] = useState(() => emptyMeasure(actions[0]))
  const [pending, setPending] = useState(false)
  const submit = async () => {
    setPending(true)
    try {
      onDone(await addSanction(data.reference, measureBody(measure)))
    } catch (e) {
      handleSaveError(e, { title: t("cases.addSanction.error") })
      setPending(false)
    }
  }
  return (
    <Modal
      title={t("cases.addSanction.title")}
      description={data.status === "closed" ? t("cases.addSanction.reopens") : undefined}
      onClose={onCancel}
      submit={{ label: t("cases.addSanction.confirm"), onClick: () => void submit(), pending, disabled: !validDuration(measure) }}
    >
      <ModalFields>
        <MeasureFields actions={actions} caseType={data.type} value={measure} onChange={setMeasure} />
      </ModalFields>
      <NoteText value={measure} onChange={setMeasure} />
    </Modal>
  )
}

export function EditReasonForm({ data, onCancel, onDone }: CaseFormProps) {
  const { t } = useTranslation()
  const [reason, setReason] = useState(data.reason)
  const [pending, setPending] = useState(false)
  const submit = async () => {
    setPending(true)
    try {
      onDone(await patchCase(data.reference, { reason: reason.trim() }))
    } catch (e) {
      handleSaveError(e, { title: t("cases.detail.reasonError") })
      setPending(false)
    }
  }
  return (
    <Modal
      title={t("cases.detail.editReason")}
      onClose={onCancel}
      submit={{
        label: t("cases.detail.save"),
        onClick: () => void submit(),
        pending,
        disabled: !reason.trim() || reason.trim() === data.reason,
      }}
    >
      <ModalText
        label={t("cases.form.reason")}
        value={reason}
        onChange={setReason}
        placeholder={t("cases.form.reasonPlaceholder")}
        maxLength={TEXT_MAX}
      />
    </Modal>
  )
}

export type CreateDefaults = Partial<{
  case_type: CaseType
  subject_type: SubjectType
  subject_id: string
  scope_type: ScopeType
  scope_id: string
}>

interface CreateCaseFormProps {
  meta: CasesMeta
  lockCaseType?: "global" | "network"
  /** Ce que la page impose déjà n'est pas redemandé. */
  defaults?: CreateDefaults
  onCancel: () => void
  onCreated: (created: CaseDetail) => void
}

type Writable = "global" | "network"

export function CreateCaseForm({ meta, lockCaseType, defaults, onCancel, onCreated }: CreateCaseFormProps) {
  const { t } = useTranslation()
  const writable = meta.writable_case_types.filter((c): c is Writable => c === "global" || c === "network")
  const [type, setType] = useState<Writable>(
    lockCaseType ?? (defaults?.case_type === "network" ? "network" : (writable[0] ?? "global"))
  )
  const [subjectType, setSubjectType] = useState<SubjectType>(defaults?.subject_type ?? "discord_user")
  const [subjectId, setSubjectId] = useState(defaults?.subject_id ?? "")
  const [scopeType, setScopeType] = useState<ScopeType>(defaults?.scope_type ?? (type === "global" ? "platform" : "network"))
  const [scopeId, setScopeId] = useState(defaults?.scope_id ?? "")
  const [reason, setReason] = useState("")
  const [measure, setMeasure] = useState(() => emptyMeasure(meta.case_type_actions[type]?.[0]))
  const [checked, setChecked] = useState(false)
  const [pending, setPending] = useState(false)

  const actions = meta.case_type_actions[type] ?? []
  const missingSubject = checked && !subjectId.trim() ? t("cases.create.errorSubject") : undefined
  const missingReason = checked && !reason.trim() ? t("cases.create.errorReason") : undefined

  const submit = async () => {
    setChecked(true)
    if (!subjectId.trim() || !reason.trim() || !validDuration(measure)) return
    setPending(true)
    try {
      const created = await createCase({
        case_type: type,
        subject_type: subjectType,
        subject_id: subjectId.trim(),
        scope_type: scopeType,
        scope_id: scopeId.trim() || null,
        reason: reason.trim(),
        ...measureBody(measure),
      })
      toast.success(t("cases.create.success", { reference: created.reference }))
      onCreated(created)
    } catch (e) {
      handleSaveError(e, { title: t("cases.create.error") })
      setPending(false)
    }
  }

  return (
    <Modal
      title={t("cases.create.new")}
      description={lockCaseType === "global" ? t("cases.create.descriptionGlobal") : undefined}
      onClose={onCancel}
      submit={{ label: t("cases.create.confirm"), onClick: () => void submit(), pending }}
    >
      <ModalText
        label={t("cases.form.reason")}
        value={reason}
        onChange={setReason}
        placeholder={t("cases.form.reasonPlaceholder")}
        maxLength={TEXT_MAX}
        error={missingReason}
      />
      <ModalFields>
        {!lockCaseType && !defaults?.case_type && writable.length > 1 && (
          <SelectRow
            label={t("cases.detail.type")}
            value={type}
            onChange={(v) => {
              const next = v as Writable
              setType(next)
              const allowed = meta.case_type_actions[next] ?? []
              if (!allowed.includes(measure.action)) setMeasure(emptyMeasure(allowed[0]))
            }}
            options={writable.map((c) => ({ value: c, label: t(`cases.type.${c}`) }))}
          />
        )}
        {meta.enums.subject_type.length > 1 && (
          <SelectRow
            label={t("cases.form.target")}
            value={subjectType}
            onChange={(v) => {
              setSubjectType(v as SubjectType)
              setSubjectId("")
            }}
            options={meta.enums.subject_type.map((s) => ({ value: s, label: t(`cases.subjectType.${s}`) }))}
          />
        )}
        {subjectType === "discord_user" ? (
          <UserRow label={t("cases.subject.member")} value={subjectId || null} onChange={(v) => setSubjectId(v ?? "")} error={missingSubject} />
        ) : (
          <TextRow label={t("cases.form.targetId")} value={subjectId} onChange={setSubjectId} error={missingSubject} />
        )}
        {!defaults?.scope_type && (
          <>
            <SelectRow
              label={t("cases.detail.scope")}
              value={scopeType}
              onChange={(v) => setScopeType(v as ScopeType)}
              options={meta.enums.scope_type.map((s) => ({ value: s, label: t(`cases.scopeType.${s}`) }))}
            />
            <TextRow label={t("cases.form.scopeId")} description={t("cases.form.optional")} value={scopeId} onChange={setScopeId} />
          </>
        )}
        <MeasureFields actions={actions} caseType={type} value={measure} onChange={setMeasure} />
      </ModalFields>
      <NoteText value={measure} onChange={setMeasure} />
    </Modal>
  )
}
