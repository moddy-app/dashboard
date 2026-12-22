import { useCallback, useEffect, useState } from "react"

import { getCases } from "@/services/cases"
import type { CaseDetail, CaseFilters, CaseListItem } from "@/types/cases"

const PAGE_SIZE = 50

interface Loaded {
  /** Demande à laquelle ces lignes répondent. */
  key: string
  items: CaseListItem[]
  hasMore: boolean
  error: string | null
}

const message = (e: unknown) => (e instanceof Error ? e.message : "Failed to load cases")

/** Liste des dossiers, par pages de 50. Les lignes affichées restent pendant qu'un filtre change. */
export function useCaseList(filters: CaseFilters) {
  const [attempt, setAttempt] = useState(0)
  const [loaded, setLoaded] = useState<Loaded | null>(null)
  const query = JSON.stringify(filters)
  const key = `${attempt}:${query}`

  useEffect(() => {
    let active = true
    getCases({ ...(JSON.parse(query) as CaseFilters), limit: PAGE_SIZE, offset: 0 })
      .then((items) => active && setLoaded({ key, items, hasMore: items.length === PAGE_SIZE, error: null }))
      .catch((e) => active && setLoaded({ key, items: [], hasMore: false, error: message(e) }))
    return () => {
      active = false
    }
  }, [query, key])

  const count = loaded?.items.length ?? 0
  const loadMore = useCallback(() => {
    getCases({ ...(JSON.parse(query) as CaseFilters), limit: PAGE_SIZE, offset: count })
      .then((next) =>
        setLoaded((prev) => {
          // Un filtre a changé entre-temps : cette page ne le concerne plus.
          if (prev?.key !== key || prev.items.length !== count) return prev
          const known = new Set(prev.items.map((c) => c.id))
          return { ...prev, items: [...prev.items, ...next.filter((c) => !known.has(c.id))], hasMore: next.length === PAGE_SIZE }
        })
      )
      .catch(() => setLoaded((prev) => (prev?.key === key ? { ...prev, hasMore: false } : prev)))
  }, [query, key, count])

  /** Le dossier vient de changer à droite : sa ligne suit, sans recharger. */
  const sync = useCallback((detail: CaseDetail) => {
    setLoaded(
      (prev) =>
        prev && {
          ...prev,
          items: prev.items.map((c) =>
            c.id === detail.id
              ? {
                  ...c,
                  reason: detail.reason,
                  status: detail.status,
                  status_locked: detail.status_locked,
                  actions: detail.sanctions.map((s) => s.action),
                  has_active: detail.sanctions.some((s) => s.status === "active"),
                }
              : c
          ),
        }
    )
  }, [])

  return {
    items: loaded?.items ?? [],
    hasMore: !!loaded?.hasMore && loaded.key === key,
    error: loaded?.key === key ? loaded.error : null,
    loading: !loaded || (loaded.key !== key && loaded.items.length === 0),
    reload: useCallback(() => setAttempt((n) => n + 1), []),
    loadMore,
    sync,
  }
}
