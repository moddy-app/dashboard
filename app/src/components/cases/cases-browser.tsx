import { useCallback, useEffect, useMemo, useState } from "react"
import { useTranslation } from "react-i18next"
import { useSearchParams } from "react-router-dom"
import { toast } from "sonner"

import { Action, ConfirmDialog, EmptyState, LoadMore, MoreMenu, SelectionBar, SplitPage } from "@/components/kit"
import { AddIcon, CasesIcon, LockIcon, RefreshIcon, SearchIcon, SelectIcon, UnlockIcon } from "@/components/kit/icons"
import { useCasesMeta } from "@/hooks/useCasesMeta"
import { patchCase } from "@/services/cases"
import type { CaseFilters, CaseListItem, CaseStatus } from "@/types/cases"
import { CaseDetailView } from "./case-detail"
import { CaseFilterMenu, CaseFilterTags } from "./case-filter"
import { filterValuesToApi, type CaseFilterValues } from "./case-filters"
import { CreateCaseForm, type CreateDefaults } from "./case-forms"
import { CaseRow } from "./case-row"
import { useCaseList } from "./use-case-list"

interface CasesBrowserProps {
  title: string
  /** Périmètre de la page, que les filtres ne peuvent pas élargir. */
  baseFilters: CaseFilters
  /** Peut écrire dans les dossiers. */
  canModerate: boolean
  /** Peut en ouvrir un nouveau. */
  canCreate?: boolean
  /** Faux quand tous les dossiers visent la même personne. */
  showSubject?: boolean
  /** Vrai quand des dossiers de portées différentes se côtoient. */
  showType?: boolean
  emptyTitle: string
  emptyDescription: string
  /** Seul type de dossier créable ici. */
  lockCaseType?: "global" | "network"
  createDefaults?: CreateDefaults
}

/**
 * Dossiers de modération : la liste reste visible pendant qu'on en lit un.
 * Le dossier ouvert vit dans l'adresse (`?case=REF`, `?new=1` pour la création).
 */
export function CasesBrowser({
  title,
  baseFilters,
  canModerate,
  canCreate = false,
  showSubject = true,
  showType = false,
  emptyTitle,
  emptyDescription,
  lockCaseType,
  createDefaults,
}: CasesBrowserProps) {
  const { t } = useTranslation()
  const { meta } = useCasesMeta()
  const [params, setParams] = useSearchParams()
  const openRef = params.get("case")
  const creating = canCreate && !!meta && params.get("new") === "1"

  const [search, setSearch] = useState("")
  const [q, setQ] = useState("")
  const [values, setValues] = useState<CaseFilterValues>({})
  const [selection, setSelection] = useState<Set<string> | null>(null)
  const [confirmClose, setConfirmClose] = useState(false)
  const [bulkBusy, setBulkBusy] = useState(false)
  // Un dossier modifié depuis la liste est peut-être celui qui est ouvert : il se relit.
  const [revision, setRevision] = useState(0)

  useEffect(() => {
    const id = setTimeout(() => setQ(search.trim()), 350)
    return () => clearTimeout(id)
  }, [search])

  // Les bornes d'une période contiennent l'heure : figées tant que le filtre ne change pas.
  const picked = useMemo(() => filterValuesToApi(values), [values])
  const { items, hasMore, error, loading, reload, loadMore, sync } = useCaseList({
    ...picked,
    ...baseFilters,
    ...(q ? { q } : {}),
  })
  const narrowed = Object.keys(picked).length > 0
  const filtered = q !== "" || narrowed

  const go = useCallback(
    (next: { case?: string; new?: string; edit?: string }) =>
      setParams((prev) => {
        const p = new URLSearchParams(prev)
        for (const key of ["case", "new", "edit"]) p.delete(key)
        for (const [key, value] of Object.entries(next)) if (value) p.set(key, value)
        return p
      }),
    [setParams]
  )

  const setStatus = async (refs: string[], status: CaseStatus) => {
    setBulkBusy(true)
    const results = await Promise.allSettled(refs.map((ref) => patchCase(ref, { status })))
    setBulkBusy(false)
    const done = results.flatMap((r) => (r.status === "fulfilled" ? [r.value] : []))
    done.forEach(sync)
    setRevision((n) => n + 1)
    if (done.length > 0) toast.success(t(`cases.mass.${status === "closed" ? "closed" : "reopened"}`, { count: done.length }))
    if (done.length < refs.length) toast.error(t("cases.mass.failed", { count: refs.length - done.length }))
  }

  const setSelectionStatus = async (status: CaseStatus) => {
    const already = new Set(items.filter((c) => c.status === status).map((c) => c.reference))
    await setStatus([...(selection ?? [])].filter((ref) => !already.has(ref)), status)
    setSelection(null)
    // Un filtre par statut peut en écarter certains.
    reload()
  }

  const toggle = (ref: string) =>
    setSelection((prev) => {
      const next = new Set(prev)
      if (!next.delete(ref)) next.add(ref)
      return next
    })

  const row = (item: CaseListItem) => (
    <CaseRow
      key={item.id}
      item={item}
      showSubject={showSubject}
      showType={showType}
      selected={item.reference === openRef}
      checked={selection ? selection.has(item.reference) : undefined}
      onOpen={() => (selection ? toggle(item.reference) : go({ case: item.reference }))}
      onStatus={canModerate ? (status) => void setStatus([item.reference], status) : undefined}
    />
  )

  const more = [{ label: t("cases.toolbar.refresh"), icon: RefreshIcon, onSelect: reload }]
  if (canModerate) more.push({ label: t("cases.toolbar.select"), icon: SelectIcon, onSelect: () => setSelection(new Set()) })

  const empty = selection?.size === 0
  return (
    <>
      <SplitPage
        title={title}
        actions={
          <>
            {canCreate && meta && <Action iconOnly label={t("cases.create.new")} icon={AddIcon} onClick={() => go({ case: openRef ?? undefined, new: "1" })} />}
            <MoreMenu items={more} />
          </>
        }
        search={{ value: search, onChange: setSearch, placeholder: t("cases.list.search") }}
        filter={
          <CaseFilterMenu
            value={values}
            onChange={setValues}
            active={narrowed}
            actions={meta?.enums.sanction_action}
            bySubject={!baseFilters.subject_id}
            guildId={baseFilters.scope_type === "discord_guild" ? baseFilters.scope_id : undefined}
          />
        }
        toolbar={
          <>
            <CaseFilterTags value={values} onChange={setValues} />
            {selection && (
              <SelectionBar
                label={t("cases.mass.selected", { count: selection.size })}
                onClose={() => setSelection(null)}
                actions={
                  <>
                    <Action label={t("cases.mass.reopen")} icon={UnlockIcon} disabled={empty || bulkBusy} onClick={() => void setSelectionStatus("open")} />
                    <Action label={t("cases.mass.close")} icon={LockIcon} disabled={empty || bulkBusy} onClick={() => setConfirmClose(true)} />
                  </>
                }
              />
            )}
          </>
        }
        loading={loading}
        error={error}
        onRetry={reload}
        list={
          items.length === 0 ? (
            <EmptyState
              icon={filtered ? SearchIcon : CasesIcon}
              title={filtered ? t("cases.list.noMatch") : emptyTitle}
              description={filtered ? t("cases.list.noMatchDescription") : emptyDescription}
            />
          ) : (
            <>
              {items.map(row)}
              {hasMore && <LoadMore key={items.length} onVisible={loadMore} />}
            </>
          )
        }
        placeholder={
          items.length > 0 && (
            <EmptyState icon={CasesIcon} title={t("cases.list.pick")} description={t("cases.list.pickDescription")} />
          )
        }
        onBack={() => go({})}
        detail={
          openRef ? (
            <CaseDetailView
              key={openRef}
              reference={openRef}
              edit={params.get("edit")}
              onEdit={(edit) => go({ case: openRef, edit: edit ?? undefined })}
              onChange={sync}
              revision={revision}
              canModerate={canModerate}
              showSubject={showSubject}
              showType={showType}
              showScope={!baseFilters.scope_id}
              guildId={baseFilters.scope_type === "discord_guild" ? baseFilters.scope_id : undefined}
            />
          ) : null
        }
      />
      {creating && (
        <CreateCaseForm
          meta={meta}
          lockCaseType={lockCaseType}
          defaults={createDefaults}
          onCancel={() => go({ case: openRef ?? undefined })}
          onCreated={(created) => {
            reload()
            go({ case: created.reference })
          }}
        />
      )}
      <ConfirmDialog
        open={confirmClose}
        onOpenChange={setConfirmClose}
        title={t("cases.mass.confirmTitle", { count: selection?.size ?? 0 })}
        description={t("cases.mass.confirmDescription")}
        action={t("cases.mass.close")}
        onConfirm={() => setSelectionStatus("closed")}
      />
    </>
  )
}
