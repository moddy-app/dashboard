/**
 * Rend les balises d'horodatage Discord (`<t:1755000000:R>`) en date lisible,
 * **pour l'aperçu seulement** — le bot envoie la balise telle quelle et c'est
 * le client Discord qui la met en forme. Sans ça, un `<t:{timestamp}:R>`
 * s'afficherait en brut dans l'aperçu alors que le membre verra « il y a
 * 2 minutes ».
 *
 * `now` est passé en paramètre (et non lu depuis `Date.now()`) : la fonction
 * est appelée pendant le rendu de l'aperçu, elle doit rester pure.
 */
export function formatDiscordTimestamps(text: string, locale: string, now: number): string {
  return text.replace(/<t:(\d{1,15})(?::([tTdDfFR]))?>/g, (raw, seconds: string, style?: string) => {
    const date = new Date(Number(seconds) * 1000)
    if (Number.isNaN(date.getTime())) return raw
    switch (style) {
      case "t":
        return date.toLocaleTimeString(locale, { timeStyle: "short" })
      case "T":
        return date.toLocaleTimeString(locale, { timeStyle: "medium" })
      case "d":
        return date.toLocaleDateString(locale, { dateStyle: "short" })
      case "D":
        return date.toLocaleDateString(locale, { dateStyle: "long" })
      case "R":
        return formatRelative(date.getTime() - now, locale)
      case "F":
        return date.toLocaleString(locale, { dateStyle: "full", timeStyle: "short" })
      default:
        return date.toLocaleString(locale, { dateStyle: "long", timeStyle: "short" })
    }
  })
}

/** Choisit l'unité comme Discord : « maintenant », « il y a 3 h », « demain ». */
function formatRelative(deltaMs: number, locale: string): string {
  const rtf = new Intl.RelativeTimeFormat(locale, { numeric: "auto" })
  const seconds = Math.round(deltaMs / 1000)
  const abs = Math.abs(seconds)
  if (abs < 60) return rtf.format(seconds, "second")
  if (abs < 3600) return rtf.format(Math.round(seconds / 60), "minute")
  if (abs < 86400) return rtf.format(Math.round(seconds / 3600), "hour")
  return rtf.format(Math.round(seconds / 86400), "day")
}
