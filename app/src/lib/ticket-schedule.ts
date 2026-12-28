/**
 * Horaires d'ouverture d'un panneau. Mêmes règles que le bot
 * (`modules/ticket_schedule.py`) : pas d'interrupteur, « tous les jours, toute
 * la journée » veut dire aucune restriction et ne s'enregistre pas.
 */
import type { TicketSchedule } from '@/types/api'

/** 0 = lundi … 6 = dimanche, comme côté bot. */
export const ALL_DAYS = [0, 1, 2, 3, 4, 5, 6]

export const HOURS = Array.from({ length: 24 }, (_, hour) => hour)

/** Les mêmes fuseaux que `/config`. */
export const SCHEDULE_TIMEZONES = [
  'UTC', 'Europe/London', 'Europe/Paris', 'Europe/Athens', 'Europe/Moscow',
  'Africa/Casablanca', 'America/Sao_Paulo', 'America/Halifax', 'America/New_York',
  'America/Chicago', 'America/Denver', 'America/Los_Angeles', 'America/Anchorage',
  'Pacific/Honolulu', 'America/Martinique', 'Indian/Reunion', 'Asia/Dubai',
  'Asia/Karachi', 'Asia/Kolkata', 'Asia/Bangkok', 'Asia/Shanghai', 'Asia/Tokyo',
  'Australia/Sydney', 'Pacific/Noumea', 'Pacific/Auckland',
]

export function browserTimezone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone || 'Europe/Paris'
}

const isEnglish = (language: string) => language.startsWith('en')

/** Les jours dans l'ordre de lecture : dimanche d'abord en anglais. */
export function weekDays(language: string): number[] {
  return isEnglish(language) ? [6, 0, 1, 2, 3, 4, 5] : ALL_DAYS
}

/** « 6 PM » en anglais, « 18h » sinon. */
export function formatHour(hour: number, language: string): string {
  if (isEnglish(language)) return `${hour % 12 || 12} ${hour < 12 ? 'AM' : 'PM'}`
  return `${String(hour).padStart(2, '0')}h`
}

const asHour = (value: unknown): number =>
  typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 23 ? value : 0

/** `undefined` = toujours ouvert. */
export function normalizeSchedule(raw: unknown): TicketSchedule | undefined {
  if (!raw || typeof raw !== 'object') return undefined
  const entry = raw as Record<string, unknown>
  const listed: unknown[] = Array.isArray(entry.days) ? entry.days : []
  const chosen = ALL_DAYS.filter((day) => listed.includes(day))
  const days = chosen.length > 0 ? chosen : [...ALL_DAYS]
  let start = asHour(entry.start)
  let end = asHour(entry.end)
  if (start === end) {
    start = end = 0
    if (days.length === ALL_DAYS.length) return undefined
  }
  const timezone = typeof entry.timezone === 'string' && entry.timezone ? entry.timezone : 'Europe/Paris'
  return { days, start, end, timezone }
}