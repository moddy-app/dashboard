/**
 * `GET /ai/status` — disponibilité de Brocoli et budget du serveur.
 *
 * Appelé au chargement du dashboard : `enabled: false` **masque complètement**
 * l'entrée Brocoli. Un bouton qui répond `503` est pire que pas de bouton.
 *
 * Le résultat est mis en cache pour la session et partagé entre les abonnés :
 * la sidebar, le menu de commandes et la page consomment le même objet, et un
 * rafraîchissement (après un tour, qui consomme du quota) les met tous à jour
 * d'un coup.
 */

import { useCallback, useEffect, useState } from 'react'
import { getAiStatus } from '@/services/ai'
import { logger } from '@/lib/logger'
import type { AiStatus } from '@/types/ai'

/** Un statut par serveur : le budget lui est propre. `''` = sans serveur. */
const cache = new Map<string, AiStatus>()
const inflight = new Map<string, Promise<AiStatus | null>>()
const subscribers = new Set<() => void>()

function publish(key: string, status: AiStatus): void {
  cache.set(key, status)
  subscribers.forEach((notify) => notify())
}

async function load(key: string): Promise<AiStatus | null> {
  const pending = inflight.get(key)
  if (pending) return pending
  const request = getAiStatus(key || null)
    .then((status) => {
      publish(key, status)
      return status
    })
    .catch((e) => {
      // Échec silencieux : cet endpoint répond toujours en temps normal, donc
      // un échec est un problème de transport. On traite l'assistant comme
      // indisponible plutôt que d'afficher une entrée qui mènerait à une
      // erreur — mais sans mettre l'échec en cache, pour laisser une seconde
      // chance à la prochaine tentative.
      logger.warn('brocoli', 'GET /ai/status a échoué — assistant traité comme indisponible', e)
      return null
    })
    .finally(() => {
      inflight.delete(key)
    })
  inflight.set(key, request)
  return request
}

export interface AiStatusState {
  status: AiStatus | null
  loading: boolean
  /** `true` seulement quand le backend l'affirme — jamais par défaut. */
  enabled: boolean
  refresh: () => Promise<void>
}

export function useAiStatus(guildId?: string | null): AiStatusState {
  const key = guildId ?? ''
  const [, setVersion] = useState(0)
  /** La clé dont le chargement a fini, réussi ou non. */
  const [settled, setSettled] = useState<string | null>(null)

  useEffect(() => {
    const notify = () => setVersion((v) => v + 1)
    subscribers.add(notify)
    return () => {
      subscribers.delete(notify)
    }
  }, [])

  useEffect(() => {
    if (cache.has(key)) return
    let active = true
    load(key).then(() => {
      if (active) setSettled(key)
    })
    return () => {
      active = false
    }
  }, [key])

  /** Relit le statut — surtout le quota, qui bouge à chaque tour. */
  const refresh = useCallback(async () => {
    // Court-circuite le cache : `load()` ne rappellerait pas le backend.
    try {
      publish(key, await getAiStatus(key || null))
    } catch (e) {
      logger.warn('brocoli', 'Rafraîchissement de /ai/status impossible', e)
    }
  }, [key])

  const status = cache.get(key) ?? null
  return {
    status,
    loading: !status && settled !== key,
    enabled: status?.enabled === true,
    refresh,
  }
}
