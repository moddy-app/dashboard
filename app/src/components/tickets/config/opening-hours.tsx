import { useState } from "react"
import { useTranslation } from "react-i18next"

import { ChecksRow, LinkRow, Modal, ModalFields, Section, SelectRow } from "@/components/kit"
import {
  ALL_DAYS,
  HOURS,
  SCHEDULE_TIMEZONES,
  browserTimezone,
  formatHour,
  normalizeSchedule,
  weekDays,
} from "@/lib/ticket-schedule"
import type { TicketSchedule } from "@/types/api"

interface OpeningHoursProps {
  value: TicketSchedule | undefined
  onChange: (value: TicketSchedule | undefined) => void
}

/** Quand un panneau ouvre des tickets : les jours, puis les heures. */
export function OpeningHours({ value, onChange }: OpeningHoursProps) {
  const { t, i18n } = useTranslation()
  const [choosing, setChoosing] = useState<number[] | null>(null)

  const days = value?.days ?? ALL_DAYS
  const start = value?.start ?? 0
  const end = value?.end ?? 0
  const timezone = value?.timezone ?? browserTimezone()
  const patch = (changes: Partial<TicketSchedule>) =>
    onChange(normalizeSchedule({ days, start, end, timezone, ...changes }))

  const week = weekDays(i18n.language)
  const dayName = (day: number) => t(`modules.tickets.hours.days.${day}`)
  const hours = HOURS.map((hour) => ({ value: String(hour), label: formatHour(hour, i18n.language) }))
  // Un fuseau posé hors de la liste doit rester visible et survivre.
  const zones = SCHEDULE_TIMEZONES.includes(timezone) ? SCHEDULE_TIMEZONES : [timezone, ...SCHEDULE_TIMEZONES]

  return (
    <Section
      title={t("modules.tickets.hours.title")}
      description={t(value ? "modules.tickets.hours.description" : "modules.tickets.hours.always")}
    >
      <LinkRow
        label={t("modules.tickets.hours.date")}
        value={
          days.length === ALL_DAYS.length
            ? t("modules.tickets.hours.everyDay")
            : week.filter((d) => days.includes(d)).map(dayName).join(", ")
        }
        onClick={() => setChoosing(days)}
      />
      <SelectRow
        label={t("modules.tickets.hours.start")}
        value={String(start)}
        onChange={(v) => patch({ start: Number(v) })}
        options={hours}
      />
      <SelectRow
        label={t("modules.tickets.hours.end")}
        description={t(start === end ? "modules.tickets.hours.allDay" : "modules.tickets.hours.endHint")}
        value={String(end)}
        onChange={(v) => patch({ end: Number(v) })}
        options={hours}
      />
      {/* Sans restriction, le fuseau n'a aucun effet. */}
      {value && (
        <SelectRow
          label={t("modules.tickets.hours.timezone")}
          value={timezone}
          onChange={(v) => patch({ timezone: v })}
          options={zones.map((zone) => ({ value: zone, label: zone }))}
        />
      )}
      {choosing && (
        <Modal
          title={t("modules.tickets.hours.daysTitle")}
          onClose={() => setChoosing(null)}
          submit={{
            label: t("modules.tickets.hours.confirm"),
            disabled: choosing.length === 0,
            onClick: () => {
              patch({ days: choosing })
              setChoosing(null)
            },
          }}
        >
          <ModalFields>
            <ChecksRow
              label={t("modules.tickets.hours.daysTitle")}
              options={week.map((day) => ({ value: String(day), label: dayName(day) }))}
              value={choosing.map(String)}
              onChange={(next) => setChoosing(next.map(Number))}
            />
          </ModalFields>
        </Modal>
      )}
    </Section>
  )
}