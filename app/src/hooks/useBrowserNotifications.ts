import { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'

import { showBrowserNotification } from '@/lib/browser-notifications'
import { logger } from '@/lib/logger'
import { degradeDiscordSyntax } from '@/lib/notifications'
import { getNotifications } from '@/services/notifications'
import type { NotificationItem } from '@/types/notifications'

const INTERVAL = 60_000

/**
 * Tant que le dashboard est ouvert, relève la boîte de réception et signale les
 * nouveaux messages par une notification du système. L'API n'a pas de push : fermé,
 * le dashboard ne peut rien annoncer.
 */
export function useBrowserNotifications(
  enabled: boolean,
  receive: (items: NotificationItem[]) => void,
  onOpen: () => void
) {
  const { t, i18n } = useTranslation()
  // Dernière version des rappels, sans relancer la minuterie à chaque rendu.
  const latest = useRef({ receive, onOpen, t, locale: i18n.language })
  useEffect(() => {
    latest.current = { receive, onOpen, t, locale: i18n.language }
  })

  useEffect(() => {
    if (!enabled) return
    const since = Date.now()
    const announced = new Set<string>()
    const check = async () => {
      try {
        const { items } = await getNotifications({ limit: 10 })
        const { receive, onOpen, t, locale } = latest.current
        receive(items)
        for (const item of items) {
          if (Date.parse(item.created_at) <= since || announced.has(item.id)) continue
          announced.add(item.id)
          const text = degradeDiscordSyntax(item.content.body, {
            locale,
            now: Date.now(),
            labels: {
              user: t('notifications.mention.user'),
              role: t('notifications.mention.role'),
              channel: t('notifications.mention.channel'),
            },
          })
            .replace(/^\s*(#{1,3}|>|-#)\s+/gm, '')
            .replace(/[*_~`|]/g, '').trim()
          showBrowserNotification(item.content.title, text.slice(0, 180), item.id, onOpen)
        }
      } catch (e) {
        logger.warn('notifications', 'background check failed', e)
      }
    }
    const timer = window.setInterval(() => void check(), INTERVAL)
    return () => window.clearInterval(timer)
  }, [enabled])
}
