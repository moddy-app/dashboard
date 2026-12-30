import type { TFunction } from 'i18next'

/** « Ta limite sera réinitialisée demain à 16h00 », à l'heure du navigateur. */
export function limitResetMessage(resetsAt: number, t: TFunction, language: string): string {
  // Arrondi à la minute supérieure : l'heure annoncée ne doit pas être trop tôt.
  const reset = new Date(Math.ceil(resetsAt / 60_000) * 60_000)
  const time = language.startsWith('fr')
    ? `${String(reset.getHours()).padStart(2, '0')}h${String(reset.getMinutes()).padStart(2, '0')}`
    : reset.toLocaleTimeString(language, { hour: 'numeric', minute: '2-digit' })
  const today = reset.toDateString() === new Date().toDateString()
  return t(today ? 'brocoli.limit.today' : 'brocoli.limit.tomorrow', { time })
}