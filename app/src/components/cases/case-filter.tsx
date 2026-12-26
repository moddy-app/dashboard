import { useTranslation } from "react-i18next"

import { FilterMenu, FilterTags, SelectRow, TextRow, UserRow } from "@/components/kit"
import { useUserProfile } from "@/hooks/useProfile"
import { SANCTION_ACTIONS, type AppealStatus, type CaseStatus, type SanctionAction } from "@/types/cases"
import { DATE_PRESETS, type CaseFilterValues } from "./case-filters"

const ANY = "any"
const APPEALS: AppealStatus[] = ["pending", "accepted", "refused"]

interface CaseFilterProps {
  value: CaseFilterValues
  onChange: (value: CaseFilterValues) => void
}

interface CaseFilterMenuProps extends CaseFilterProps {
  actions?: SanctionAction[]
  /** Au moins un filtre a un effet. */
  active: boolean
  /** Faux quand la liste ne concerne qu'une personne. */
  bySubject: boolean
  /** Recherche des personnes par nom dans ce serveur. */
  guildId?: string
}

export function CaseFilterMenu({ value, onChange, active, actions, bySubject, guildId }: CaseFilterMenuProps) {
  const { t } = useTranslation()
  const patch = (next: CaseFilterValues) => onChange({ ...value, ...next })
  const pick = (v: string) => (v === ANY ? undefined : v)
  return (
    <FilterMenu label={t("cases.filters.open")} active={active}>
      <SelectRow
        label={t("cases.filters.status")}
        value={value.status ?? ANY}
        onChange={(v) => patch({ status: pick(v) as CaseStatus | undefined })}
        options={[
          { value: ANY, label: t("cases.filters.all") },
          { value: "open", label: t("cases.status.open") },
          { value: "closed", label: t("cases.status.closed") },
        ]}
      />
      <SelectRow
        label={t("cases.filters.action")}
        value={value.action ?? ANY}
        onChange={(v) => patch({ action: pick(v) as SanctionAction | undefined })}
        options={[
          { value: ANY, label: t("cases.filters.allActions") },
          ...(actions ?? SANCTION_ACTIONS).map((a) => ({ value: a, label: t(`cases.action.${a}`) })),
        ]}
      />
      <SelectRow
        label={t("cases.filters.appeal")}
        value={value.appeal ?? ANY}
        onChange={(v) => patch({ appeal: pick(v) as AppealStatus | undefined })}
        options={[
          { value: ANY, label: t("cases.filters.anyAppeal") },
          ...APPEALS.map((a) => ({ value: a, label: t(`appeals.status.${a}`) })),
        ]}
      />
      <SelectRow
        label={t("cases.filters.date")}
        value={value.date ?? ANY}
        onChange={(v) => patch({ date: pick(v) as CaseFilterValues["date"], from: undefined, to: undefined })}
        options={[
          { value: ANY, label: t("cases.filters.anyDate") },
          ...DATE_PRESETS.map((p) => ({ value: p, label: t(`cases.filters.datePreset.${p}`) })),
          { value: "custom", label: t("cases.filters.custom") },
        ]}
      />
      {value.date === "custom" && (
        <>
          <TextRow type="date" label={t("cases.filters.dateFrom")} value={value.from ?? ""} onChange={(v) => patch({ from: v || undefined })} />
          <TextRow type="date" label={t("cases.filters.dateTo")} value={value.to ?? ""} onChange={(v) => patch({ to: v || undefined })} />
        </>
      )}
      {bySubject && (
        <UserRow label={t("cases.filters.subject")} guildId={guildId} value={value.subject ?? null} onChange={(v) => patch({ subject: v ?? undefined })} />
      )}
      <UserRow label={t("cases.filters.issuer")} guildId={guildId} value={value.issuer ?? null} onChange={(v) => patch({ issuer: v ?? undefined })} />
    </FilterMenu>
  )
}

export function CaseFilterTags({ value, onChange }: CaseFilterProps) {
  const { t, i18n } = useTranslation()
  const subject = useUserProfile(value.subject)
  const issuer = useUserProfile(value.issuer)
  const tag = (label: string, keys: (keyof CaseFilterValues)[]) => ({
    label,
    onRemove: () => onChange({ ...value, ...Object.fromEntries(keys.map((k) => [k, undefined])) }),
  })
  const day = (iso?: string) =>
    iso ? new Date(`${iso}T12:00:00`).toLocaleDateString(i18n.language, { day: "numeric", month: "short" }) : "…"

  const items = []
  if (value.status) items.push(tag(t(`cases.status.${value.status}`), ["status"]))
  if (value.action) items.push(tag(t(`cases.action.${value.action}`), ["action"]))
  if (value.appeal) items.push(tag(t(`cases.appealTag.${value.appeal}`), ["appeal"]))
  if (value.from || value.to) items.push(tag(`${day(value.from)} – ${day(value.to)}`, ["date", "from", "to"]))
  else if (value.date && value.date !== "custom") items.push(tag(t(`cases.filters.datePreset.${value.date}`), ["date"]))
  if (value.subject) items.push(tag(subject.data?.display_name ?? value.subject, ["subject"]))
  if (value.issuer) items.push(tag(t("cases.filters.by", { name: issuer.data?.display_name ?? value.issuer }), ["issuer"]))
  return <FilterTags items={items} />
}
