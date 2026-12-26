import { useCallback, useEffect, useRef, useState } from "react"
import type { TFunction } from "i18next"
import { useTranslation } from "react-i18next"
import { useSearchParams } from "react-router-dom"
import { toast } from "sonner"

import {
  Action,
  AnswerCard,
  Detail,
  DetailSection,
  DetailSkeleton,
  EmptyState,
  ErrorState,
  FilterSelect,
  ListPage,
  LoadMore,
  Modal,
  ModalText,
  Person,
  Property,
  RecordCard,
  RecordRow,
  SplitPage,
  SplitRow,
  Tag,
  type Tone,
} from "@/components/kit"
import { BanIcon, CheckIcon, DurationIcon, ExternalIcon, RecruitmentIcon, SettingsIcon } from "@/components/kit/icons"
import { useEntity } from "@/components/cases/use-entity"
import { ApiError } from "@/lib/auth"
import { absoluteTime, relativeTime } from "@/lib/cases"
import { logger } from "@/lib/logger"
import { describeRequirement } from "@/lib/requirements"
import { RECRUITMENT_LIMITS } from "@/lib/recruitment"
import { decideApplication, getApplication, getRecruitmentAccess, listApplications } from "@/services/recruitment"
import type {
  ApplicationStatus,
  RecruitmentAccess,
  RecruitmentApplication,
  RecruitmentApplicationList,
} from "@/types/recruitment"

const PAGE_SIZE = 50
const ALL = "all"
const STATUSES: ApplicationStatus[] = ["pending", "accepted", "refused", "expired", "withdrawn"]

const STATUS = {
  pending: { icon: DurationIcon, tone: "warning" as Tone },
  accepted: { icon: CheckIcon, tone: "success" as Tone },
  refused: { icon: BanIcon, tone: "danger" as Tone },
  expired: { icon: DurationIcon, tone: "neutral" as Tone },
  withdrawn: { icon: BanIcon, tone: "neutral" as Tone },
}

const CHECK = {
  met: { icon: CheckIcon, tone: "success" as Tone },
  unmet: { icon: BanIcon, tone: "danger" as Tone },
  confirm: { icon: CheckIcon, tone: "neutral" as Tone },
  unknown: { icon: DurationIcon, tone: "neutral" as Tone },
}

function describeStatus(status: ApplicationStatus, t: TFunction) {
  return { ...STATUS[status], label: t(`recruitment.status.${status}`) }
}

interface ApplicationsProps {
  guildId: string
  /** Candidature ouverte, lue dans l'adresse par la page. */
  openId: string | null
  onOpen: (id: string | null) => void
}

/**
 * Les candidatures que ce compte traite. Utilisée dans le dashboard, et hors du
 * cadre par les recruteurs qui ne gèrent pas le serveur.
 */
export function Applications({ guildId, openId, onOpen }: ApplicationsProps) {
  const { t } = useTranslation()
  const [access, setAccess] = useState<RecruitmentAccess | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [denied, setDenied] = useState(false)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let active = true
    getRecruitmentAccess(guildId).then(
      (value) => {
        if (!active) return
        setAccess(value)
        setError(null)
      },
      (e) => {
        logger.error("recruitment", "Access failed", e)
        if (!active) return
        if (e instanceof ApiError && e.isForbidden) setDenied(true)
        else setError(e instanceof Error ? e.message : "Failed to load")
      }
    )
    return () => {
      active = false
    }
  }, [guildId, attempt])

  if (denied) {
    return (
      <ListPage title={t("recruitment.title")}>
        <EmptyState icon={RecruitmentIcon} title={t("recruitment.deniedTitle")} description={t("recruitment.deniedDescription")} />
      </ListPage>
    )
  }
  if (!access) {
    return (
      <ListPage
        title={t("recruitment.title")}
        loading={!error}
        error={error}
        onRetry={() => setAttempt((n) => n + 1)}
      />
    )
  }
  return <List guildId={guildId} access={access} openId={openId} onOpen={onOpen} />
}

function List({ guildId, access, openId, onOpen }: ApplicationsProps & { access: RecruitmentAccess }) {
  const { t, i18n } = useTranslation()
  const [params, setParams] = useSearchParams()
  const status = STATUSES.find((s) => s === params.get("status"))
  const positionId = access.positions.find((p) => p.id === params.get("position"))?.id
  const { items, counts, hasMore, loading, error, reload, loadMore, replace } = useApplications(guildId, status, positionId)

  const filter = (key: "status" | "position", value: string) =>
    setParams((prev) => {
      const next = new URLSearchParams(prev)
      if (value === ALL) next.delete(key)
      else next.set(key, value)
      return next
    })

  // Seul « Gérer le serveur » a accès à la page de réglages du dashboard.
  const settings = access.manage_guild && (
    <Action iconOnly label={t("recruitment.configure")} icon={SettingsIcon} to={`/servers/${guildId}/modules/staff?view=recruitment`} />
  )
  const title = t("recruitment.title")
  const filtered = Boolean(status || positionId)

  // Aucune candidature du tout : pas de colonnes, la barre ne séparerait rien.
  if (!loading && !error && !filtered && !openId && items.length === 0) {
    return (
      <ListPage title={title} actions={settings}>
        <EmptyState icon={RecruitmentIcon} title={t("recruitment.emptyTitle")} description={t("recruitment.emptyDescription")} />
      </ListPage>
    )
  }

  return (
    <SplitPage
      title={title}
      actions={settings}
      filter={
        <>
          <FilterSelect
            label={t("recruitment.detail.status")}
            value={status ?? ALL}
            onChange={(value) => filter("status", value)}
            options={[
              { value: ALL, label: t("recruitment.allStatuses") },
              ...STATUSES.map((s) => ({
                value: s,
                label: counts
                  ? t("recruitment.withCount", { label: t(`recruitment.status.${s}`), count: counts[s] ?? 0 })
                  : t(`recruitment.status.${s}`),
              })),
            ]}
          />
          {access.positions.length > 1 && (
            <FilterSelect
              label={t("recruitment.detail.position")}
              value={positionId ?? ALL}
              onChange={(value) => filter("position", value)}
              options={[
                { value: ALL, label: t("recruitment.allPositions") },
                ...access.positions.map((p) => ({ value: p.id, label: p.name })),
              ]}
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
            icon={RecruitmentIcon}
            title={t(filtered ? "recruitment.noMatchTitle" : "recruitment.emptyTitle")}
            description={t(filtered ? "recruitment.noMatchDescription" : "recruitment.emptyDescription")}
          />
        ) : (
          <>
            {items.map((application) => (
              <SplitRow
                key={application.id}
                person={{ name: application.member.name ?? application.user_id, image: application.member.avatar_url }}
                title={application.member.name ?? application.user_id}
                description={application.position_name ?? ""}
                icon={describeStatus(application.status, t)}
                meta={relativeTime(application.submitted_at ?? application.created_at, i18n.language)}
                selected={application.id === openId}
                muted={application.status !== "pending"}
                onOpen={() => onOpen(application.id)}
              />
            ))}
            {hasMore && <LoadMore key={items.length} onVisible={loadMore} />}
          </>
        )
      }
      placeholder={
        items.length > 0 && (
          <EmptyState icon={RecruitmentIcon} title={t("recruitment.pick")} description={t("recruitment.pickDescription")} />
        )
      }
      onBack={() => onOpen(null)}
      detail={openId ? <ApplicationDetail key={openId} guildId={guildId} applicationId={openId} onDecided={replace} /> : null}
    />
  )
}

interface DetailProps {
  guildId: string
  applicationId: string
  onDecided: (application: RecruitmentApplication) => void
}

/** Chargée par son identifiant : elle peut ne pas être dans la liste affichée. */
function ApplicationDetail({ guildId, applicationId, onDecided }: DetailProps) {
  const [data, setData] = useState<RecruitmentApplication | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let active = true
    getApplication(guildId, applicationId).then(
      (application) => {
        if (!active) return
        setData(application)
        setError(null)
      },
      (e) => {
        logger.error("recruitment", "Load failed", e)
        if (active) setError(e instanceof Error ? e.message : "Failed to load")
      }
    )
    return () => {
      active = false
    }
  }, [guildId, applicationId, attempt])

  if (error) return <ErrorState message={error} onRetry={() => setAttempt((n) => n + 1)} />
  if (!data) return <DetailSkeleton />
  return (
    <Application
      guildId={guildId}
      application={data}
      onDecided={(next) => {
        setData(next)
        onDecided(next)
      }}
      onStale={() => setAttempt((n) => n + 1)}
    />
  )
}

interface ApplicationViewProps {
  guildId: string
  application: RecruitmentApplication
  onDecided: (application: RecruitmentApplication) => void
  /** Quelqu'un d'autre a décidé entre-temps : relire. */
  onStale: () => void
}

function Application({ guildId, application, onDecided, onStale }: ApplicationViewProps) {
  const { t, i18n } = useTranslation()
  const decider = useEntity("discord_user", application.decided_by)
  /** Décision en cours de rédaction : accepter ou refuser. */
  const [deciding, setDeciding] = useState<boolean | null>(null)
  const [reason, setReason] = useState("")
  const [pending, setPending] = useState(false)

  const checks = application.requirements ?? application.form?.requirements ?? []
  const name = application.member.name ?? application.user_id
  const status = describeStatus(application.status, t)
  const at = (iso: string | null) => (iso ? absoluteTime(iso, i18n.language) : "—")

  const answer = (value: string | string[] | null | undefined, type: string) => {
    const values = (Array.isArray(value) ? value : [value]).filter((v): v is string => Boolean(v))
    if (values.length === 0) return "—"
    if (type === "yes_no") return t(values[0] === "yes" ? "common.yes" : "common.no")
    return values.join(", ")
  }

  const decide = async () => {
    const accept = deciding === true
    setPending(true)
    try {
      const next = await decideApplication(guildId, application.id, accept, reason)
      logger.event("recruitment", "Decided", { accept })
      toast.success(t(accept ? "recruitment.accepted" : "recruitment.refused"))
      setDeciding(null)
      onDecided(next)
    } catch (e) {
      logger.error("recruitment", "Decision failed", e)
      const code = e instanceof ApiError ? e.message : "unavailable"
      toast.error(t("recruitment.decisionFailed"), {
        description: t(`recruitment.errors.${code}`, { defaultValue: t("recruitment.errors.unavailable") }),
      })
      if (code === "already_decided") {
        setDeciding(null)
        onStale()
      }
    } finally {
      setPending(false)
    }
  }

  const openPost = () =>
    window.open(`https://discord.com/channels/${guildId}/${application.thread_id}`, "_blank", "noopener")
  const start = (accept: boolean) => {
    setReason("")
    setDeciding(accept)
  }

  return (
    <Detail
      title={name}
      description={application.position_name ?? undefined}
      actions={
        <>
          {application.thread_id && (
            <Action iconOnly label={t("recruitment.openPost")} icon={ExternalIcon} onClick={openPost} />
          )}
          {application.status === "pending" && (
            <>
              <Action label={t("recruitment.refuse")} icon={BanIcon} onClick={() => start(false)} />
              <Action label={t("recruitment.accept")} icon={CheckIcon} onClick={() => start(true)} />
            </>
          )}
        </>
      }
      properties={
        <>
          <Property label={t("recruitment.detail.status")}>
            <Tag {...status} />
          </Property>
          <Property label={t("recruitment.detail.member")}>
            <Person name={name} image={application.member.avatar_url} />
          </Property>
          <Property label={t("recruitment.detail.identifier")}>{application.user_id}</Property>
          <Property label={t("recruitment.detail.submitted")}>{at(application.submitted_at)}</Property>
          {application.decided_by && (
            <Property label={t("recruitment.detail.decidedBy")}>
              <Person {...decider} />
            </Property>
          )}
        </>
      }
    >
      {application.status !== "pending" && (
        <DetailSection title={t("recruitment.decision")}>
          <RecordCard>
            <RecordRow {...status} note={application.decision_reason} meta={at(application.decided_at)} />
          </RecordCard>
        </DetailSection>
      )}
      {checks.length > 0 && (
        <DetailSection title={t("recruitment.checks.title")}>
          <RecordCard>
            {checks.map((check) => (
              <RecordRow
                key={check.id}
                {...CHECK[check.status]}
                label={check.label || describeRequirement(check, t, (id) => check.role_names?.[check.role_ids?.indexOf(id) ?? -1] ?? t("recruitment.checks.role"))}
                note={[check.current === null || check.current === undefined ? null : t("recruitment.checks.current", { value: check.type === "server_days" || check.type === "account_days" ? t("modules.recruitment.requirements.duration.days", { count: check.current }) : check.current }), check.strict ? null : t("modules.recruitment.requirements.indicative")].filter(Boolean).join(" · ")}
                meta={t(`recruitment.checks.${check.status}`)}
              />
            ))}
          </RecordCard>
        </DetailSection>
      )}
      {application.sections.map((section, index) => (
        <DetailSection key={index} title={section.title}>
          <AnswerCard
            items={section.questions.map((question, i) => ({
              question: question.label,
              answer: answer(section.answers[i], question.type),
            }))}
          />
        </DetailSection>
      ))}
      {deciding !== null && (
        <Modal
          title={t(deciding ? "recruitment.acceptTitle" : "recruitment.refuseTitle")}
          description={t("recruitment.decisionDescription")}
          onClose={() => setDeciding(null)}
          submit={{ label: t(deciding ? "recruitment.accept" : "recruitment.refuse"), onClick: () => void decide(), pending }}
        >
          <ModalText
            label={t("recruitment.reason")}
            value={reason}
            onChange={setReason}
            placeholder={t("recruitment.reasonPlaceholder")}
            maxLength={RECRUITMENT_LIMITS.reason}
          />
        </Modal>
      )}
    </Detail>
  )
}

interface State {
  key: string
  items: RecruitmentApplication[]
  total: number
  counts: RecruitmentApplicationList["by_status"] | null
  error: string | null
}

/** La liste, page après page ; elle repart du début quand un filtre change. */
function useApplications(guildId: string, status: ApplicationStatus | undefined, positionId: string | undefined) {
  const [attempt, setAttempt] = useState(0)
  const key = `${status ?? ALL}:${positionId ?? ALL}:${attempt}`
  const [state, setState] = useState<State>({ key: "", items: [], total: 0, counts: null, error: null })

  const load = useCallback(
    (offset: number, isActive: () => boolean) =>
      listApplications(guildId, { status, positionId, limit: PAGE_SIZE, offset }).then(
        (page) => {
          if (!isActive()) return
          setState((prev) => ({
            key,
            items: offset === 0 ? page.applications : [...prev.items, ...page.applications],
            total: page.total,
            counts: page.by_status,
            error: null,
          }))
        },
        (e) => {
          logger.error("recruitment", "List failed", e)
          if (!isActive()) return
          setState((prev) => ({ ...prev, key, error: e instanceof Error ? e.message : "Failed to load" }))
        }
      ),
    [guildId, status, positionId, key]
  )

  useEffect(() => {
    let active = true
    void load(0, () => active)
    return () => {
      active = false
    }
  }, [load])

  const stale = state.key !== key
  const busy = useRef(false)
  const loadMore = useCallback(() => {
    if (busy.current) return
    busy.current = true
    void load(state.items.length, () => true).finally(() => {
      busy.current = false
    })
  }, [load, state.items.length])

  /** La candidature décidée change de statut sur place, les totaux aussi. */
  const replace = useCallback((application: RecruitmentApplication) => {
    setState((prev) => {
      const before = prev.items.find((a) => a.id === application.id)
      const counts =
        prev.counts && before && before.status !== application.status
          ? {
              ...prev.counts,
              [before.status]: (prev.counts[before.status] ?? 1) - 1,
              [application.status]: (prev.counts[application.status] ?? 0) + 1,
            }
          : prev.counts
      return { ...prev, counts, items: prev.items.map((a) => (a.id === application.id ? application : a)) }
    })
  }, [])

  return {
    items: stale ? [] : state.items,
    counts: state.counts,
    hasMore: !stale && state.items.length < state.total,
    loading: stale,
    error: stale ? null : state.error,
    reload: () => setAttempt((n) => n + 1),
    loadMore,
    replace,
  }
}
