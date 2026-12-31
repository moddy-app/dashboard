// Ce que devient un message d'abonnement une fois rempli. Miroir de
// `core/social/message.py` du bot : changer les deux ensemble, sinon l'aperçu ment.

const VARIABLES = [
  'author', 'title', 'description', 'url', 'link', 'type', 'duration', 'game', 'viewers',
  'thumbnail', 'image', 'author_url', 'platform', 'timestamp',
]

/** Sans valeur, toute la ligne part, son nom compris (« Jeu : {game} »). */
const DETAILS = ['description', 'duration', 'game', 'viewers', 'thumbnail', 'image', 'author_url']

const MIN_DESCRIPTION = 20

export type MessageValues = Partial<Record<string, string>>

const pattern = () => new RegExp(`\\{(${VARIABLES.join('|')})\\}`, 'g')

const replace = (text: string, values: MessageValues) => text.replace(pattern(), (_, name: string) => values[name] ?? '')

/** Coupe à un espace ou un retour à la ligne, jamais dans un mot. */
export function truncateWords(text: string, limit: number): string {
  const chars = [...text]
  if (chars.length <= limit) return text
  let cut = chars.slice(0, limit - 1).join('')
  if (!/\s/.test(chars[limit - 1])) {
    const shorter = cut.replace(/\S+$/, '')
    if (shorter.trim()) cut = shorter
  }
  return `${cut.replace(/[\s,;:.\-\\]+$/, '')}…`
}

function keepLine(line: string, values: MessageValues): boolean {
  const names = [...line.matchAll(pattern())].map((match) => match[1])
  if (names.length === 0 || names.some((name) => values[name])) return true
  if (names.some((name) => DETAILS.includes(name))) return false
  return /[\p{L}\p{N}_]/u.test(line.replace(pattern(), ''))
}

interface Limits {
  message: number
  description: number
}

/** Remplit `template` comme le bot : lignes vides retirées, description à la bonne longueur. */
export function fillTemplate(template: string, input: MessageValues, limits: Limits): string {
  let values = input
  let lines = template.split('\n').filter((line) => keepLine(line, values))
  const uses = lines.join('\n').split('{description}').length - 1
  if (values.description && uses > 0) {
    const room = limits.message - [...replace(lines.join('\n'), { ...values, description: '' })].length
    const limit = Math.min(limits.description, Math.floor(room / uses))
    values = { ...values, description: limit >= MIN_DESCRIPTION ? truncateWords(values.description ?? '', limit) : '' }
    lines = lines.filter((line) => keepLine(line, values))
  }
  return lines
    .map((line) => {
      const text = replace(line, values)
      // « > {description} » : chaque ligne de la description est dans la citation.
      const prefix = /^(?:>\s|-#\s)/.exec(line)?.[0]
      return prefix ? text.replaceAll('\n', `\n${prefix}`) : text
    })
    .join('\n')
    .trim()
}
