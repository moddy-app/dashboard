import { logger } from '@/lib/logger'

export const browserNotificationsSupported = () => 'Notification' in window

/** Affiche une notification du système. `false` : ce navigateur ne le permet pas. */
export function showBrowserNotification(title: string, body: string, tag: string, onClick?: () => void): boolean {
  if (!browserNotificationsSupported() || Notification.permission !== 'granted') return false
  try {
    // `tag` : le dashboard ouvert deux fois n'affiche pas deux fois le même message.
    const shown = new Notification(title, { body, tag, icon: '/favicon.svg' })
    shown.onclick = () => {
      window.focus()
      onClick?.()
      shown.close()
    }
    return true
  } catch (e) {
    // Chrome sur Android déclare l'API mais refuse ce constructeur.
    logger.warn('notifications', 'browser notification refused', e)
    return false
  }
}
