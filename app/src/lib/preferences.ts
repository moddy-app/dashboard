import { useSyncExternalStore } from 'react'

import type { AiMode } from '@/types/ai'

// Choix de la personne, gardés dans ce navigateur : l'API n'a pas de préférences
// de compte. Une clé absente vaut toujours le comportement par défaut.

const COOKIE_NAME = 'moddy_preferences'
const COOKIE_MAX_AGE = 60 * 60 * 24 * 365 // 1 year

export interface UserPreferences {
  language?: string // 'en' | 'fr' | undefined (auto)
  theme?: 'light' | 'dark' // undefined = system/auto
  textSize?: 'large' | 'larger'
  motion?: 'reduced'
  /** Page d'arrivée : la liste des serveurs, ou le dernier serveur ouvert. */
  startPage?: 'last'
  lastServer?: string
  /** Barre latérale à l'arrivée : ouverte, repliée, ou comme elle était. */
  sidebar?: 'closed' | 'last'
  welcomeToast?: false
  notificationBadge?: false
  browserNotifications?: true
  /** Envoi d'un message à Brocoli : Entrée, ou Ctrl/⌘ + Entrée. */
  brocoliSend?: 'modifier'
  brocoliMode?: AiMode
  errorReports?: false
}

const listeners = new Set<() => void>()

export function getPreferences(): UserPreferences {
  const match = document.cookie.match(new RegExp(`(?:^|; )${COOKIE_NAME}=([^;]*)`))
  if (!match) return {}
  try {
    return JSON.parse(decodeURIComponent(match[1]))
  } catch {
    return {}
  }
}

export function setPreferences(updates: Partial<UserPreferences>): void {
  // Une clé à `undefined` disparaît de l'objet écrit : retour au défaut.
  const value = encodeURIComponent(JSON.stringify({ ...getPreferences(), ...updates }))
  document.cookie = `${COOKIE_NAME}=${value}; path=/; max-age=${COOKIE_MAX_AGE}; SameSite=Lax`
  applyDisplay()
  listeners.forEach((notify) => notify())
}

const subscribe = (notify: () => void) => {
  listeners.add(notify)
  return () => {
    listeners.delete(notify)
  }
}

/** Une préférence, à jour dès qu'elle change dans les paramètres. */
export function usePreference<K extends keyof UserPreferences>(key: K): UserPreferences[K] {
  return useSyncExternalStore(subscribe, () => getPreferences()[key])
}

/** Taille du texte et animations : le reste est dans `index.css` et `kit.css`. */
export function applyDisplay(): void {
  const { textSize, motion } = getPreferences()
  const { dataset } = document.documentElement
  if (textSize) dataset.textSize = textSize
  else delete dataset.textSize
  if (motion) dataset.motion = motion
  else delete dataset.motion
}

/** État de la barre latérale au chargement. shadcn écrit ce cookie à chaque bascule. */
export function sidebarStartsOpen(): boolean {
  const { sidebar } = getPreferences()
  if (sidebar === 'closed') return false
  return sidebar !== 'last' || !document.cookie.includes('sidebar_state=false')
}

/** Oublie tout ce que le dashboard a gardé dans ce navigateur. La session reste ouverte. */
export function clearBrowserData(): void {
  for (const name of [COOKIE_NAME, 'sidebar_state']) document.cookie = `${name}=; path=/; max-age=0`
  for (const storage of [localStorage, sessionStorage]) {
    for (const key of Object.keys(storage)) if (key.startsWith('moddy_')) storage.removeItem(key)
  }
}

export function detectBrowserLanguage(supportedLanguages: string[], fallback: string): string {
  for (const lang of navigator.languages) {
    const short = lang.split('-')[0]
    if (supportedLanguages.includes(short)) return short
  }
  return fallback
}
