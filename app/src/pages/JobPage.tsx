import { useCallback, useEffect, useState, type ReactNode } from "react"
import { useTranslation } from "react-i18next"
import { useParams } from "react-router-dom"

import {
  Action,
  ConfirmDialog,
  EmptyState,
  Notice,
  PreviewRow,
  QuestionField,
  Questions,
  RecordRow,
  Section,
  StandalonePage,
  SurveyCheck,
  SurveyPage,
  type KitIcon,
  type Tone,
} from "@/components/kit"
import { BanIcon, CalendarIcon, CheckIcon, DurationIcon, ErrorIcon, FormsIcon, RecruitmentIcon, UsersIcon } from "@/components/kit/icons"
import { useAuth } from "@/hooks/useAuth"
import { useViewportHeight } from "@/hooks/useViewportHeight"
import { ApiError, login, logout } from "@/lib/auth"
import { answerHint, answerProblem, emptyAnswers, readDraft, writeDraft } from "@/lib/job"
import { logger } from "@/lib/logger"
import { describeRequirement } from "@/lib/requirements"
import { getJob, sendApplication, withdrawApplication, type JobRef } from "@/services/recruitment"
import type { Answer, JobPage as Job } from "@/types/recruitment"

const E = "job"

const MET = {
  met: { icon: CheckIcon, tone: "success" as Tone },
  unmet: { icon: BanIcon, tone: "danger" as Tone },
  unknown: { icon: DurationIcon, tone: "neutral" as Tone },
}

/** Refus après lesquels ce que montre la page n'est plus vrai. */
const STALE = ["already_pending", "closed", "inactive", "form_changed", "not_member", "bot_timeout", "requirements_unmet", "not_pending"]

const errorOf = (e: unknown): string => {
  if (!(e instanceof ApiError)) return "generic"
  // Une sanction répond avec un objet, le reste avec un code.
  return typeof e.detail === "string" ? e.detail : e.isForbidden ? "account_suspended" : "generic"
}

/**
 * `/job/<serveur>/<poste>/<membre>` : le formulaire de candidature. Le lien est
 * au nom du membre ; il ne gère pas le serveur, la page vit hors du cadre.
 */
export function JobPage() {
  const { t } = useTranslation()
  const { guildId = "", slug = "", userId = "" } = useParams<{ guildId: string; slug: string; userId: string }>()
  const auth = useAuth()
  useViewportHeight()

  useEffect(() => {
    if (auth.status === "unauthenticated") login(window.location.href)
  }, [auth.status])

  if (auth.status !== "authenticated") return <StandalonePage loading />
  if (String(auth.user.user_id) !== userId) {
    return (
      <Message
        icon={UsersIcon}
        title={t(`${E}.wrongTitle`)}
        description={t(`${E}.wrongText`, { user: auth.user.username })}
        action={<Action label={t(`${E}.switchAccount`)} onClick={() => void logout().then(() => login(window.location.href))} />}
      />
    )
  }
  return <JobView key={`${guildId}:${slug}`} guildId={guildId} slug={slug} userId={userId} />
}

function Message({ icon, title, description, action }: { icon: KitIcon; title: string; description?: string; action?: ReactNode }) {
  return (
    <StandalonePage>
      <EmptyState icon={icon} title={title} description={description} action={action} />
    </StandalonePage>
  )
}

function JobView(ref: JobRef) {
  const { guildId, slug, userId } = ref
  const { t } = useTranslation()
  const [job, setJob] = useState<Job | null>(null)
  const [failed, setFailed] = useState(false)
  /** Code du dernier refus, montré au-dessus de la page. */
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    try {
      setJob(await getJob({ guildId, slug, userId }))
      setFailed(false)
    } catch (e) {
      logger.error("job", "Load failed", e)
      if (e instanceof ApiError && e.isUnauthorized) login(window.location.href)
      setFailed(true)
    }
  }, [guildId, slug, userId])

  useEffect(() => {
    // L'état n'est posé qu'après la réponse.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load()
  }, [load])

  const retry = <Action label={t(`${E}.retry`)} onClick={() => void load()} />
  if (failed) return <Message icon={ErrorIcon} title={t(`${E}.errorTitle`)} description={t(`${E}.errorText`)} action={retry} />
  if (!job) return <StandalonePage loading />

  const server = job.guild?.name ?? ""
  if (job.state === "not_member") return <Message icon={UsersIcon} title={t(`${E}.notMemberTitle`)} description={t(`${E}.notMemberText`)} action={retry} />
  if (job.state === "not_found" || !job.position) return <Message icon={RecruitmentIcon} title={t(`${E}.notFoundTitle`)} description={t(`${E}.notFoundText`)} />
  if (job.state === "closed") return <Message icon={RecruitmentIcon} title={t(`${E}.closedTitle`)} description={t(`${E}.closedText`, { server, position: job.position.name })} />

  const refuse = async (e: unknown) => {
    const code = errorOf(e)
    logger.error("job", "Refused", e)
    setError(code)
    if (STALE.includes(code)) await load()
  }
  const notice = error && (
    <Notice tone="danger" title={t(`${E}.failed`)}>
      {t(`${E}.errors.${error}`, { defaultValue: t(`${E}.errors.generic`) })}
    </Notice>
  )
  if (job.state !== "open" || !job.form?.sections.length) {
    return <Status job={job} notice={notice} onRefresh={() => void load()} onWithdraw={() => withdrawApplication(ref).then(load, refuse)} />
  }
  return (
    <Form
      // Un formulaire modifié repart de zéro.
      key={job.form.version}
      job={job}
      reference={ref}
      notice={notice}
      onSend={async (body) => {
        setError(null)
        try {
          await sendApplication(ref, body)
          writeDraft(ref, null)
          setJob({ ...job, state: "pending" })
        } catch (e) {
          await refuse(e)
        }
      }}
    />
  )
}

interface StatusProps {
  job: Job
  notice: ReactNode
  onRefresh: () => void
  onWithdraw: () => Promise<void>
}

/** Une candidature envoyée : où elle en est, et la réponse de l'équipe. */
function Status({ job, notice, onRefresh, onWithdraw }: StatusProps) {
  const { t } = useTranslation()
  const [asking, setAsking] = useState(false)
  const status = job.state === "open" ? "pending" : job.state
  const reason = job.last?.decision_reason
  const icon = status === "accepted" ? CheckIcon : status === "pending" ? DurationIcon : BanIcon
  const tone: Tone = status === "accepted" ? "success" : status === "refused" ? "danger" : status === "pending" ? "warning" : "neutral"
  return (
    <SurveyPage
      from={{ name: [job.guild?.name, job.position?.name].filter(Boolean).join(" · "), image: job.guild?.icon_url }}
      cover={[]}
      mark={{ icon, tone }}
      title={t(`${E}.status.${status}.title`)}
      description={t(status === "pending" ? `${E}.nextText` : `${E}.status.${status}.text`)}
      notice={notice}
      back={status === "pending" ? { label: t(`${E}.withdraw`), onClick: () => setAsking(true) } : undefined}
      next={status === "pending" ? { label: t(`${E}.refresh`), onClick: onRefresh } : undefined}
    >
      {reason && (
        <Section title={t(`${E}.teamAnswer`)}>
          <PreviewRow>{reason}</PreviewRow>
        </Section>
      )}
      <ConfirmDialog open={asking} onOpenChange={setAsking} title={t(`${E}.withdrawTitle`)} description={t(`${E}.withdrawText`)} action={t(`${E}.withdraw`)} onConfirm={onWithdraw} />
    </SurveyPage>
  )
}

interface FormProps {
  job: Job
  reference: JobRef
  notice: ReactNode
  onSend: (body: { version: string; answers: Answer[][]; confirmed: string[] }) => Promise<void>
}

/** Le poste et ses conditions, puis une étape à la fois. */
function Form({ job, reference, notice, onSend }: FormProps) {
  const { t, i18n } = useTranslation()
  const form = job.form!
  const position = job.position!
  const [saved] = useState(() => readDraft(reference, job))
  const [answers, setAnswers] = useState(() => saved?.answers ?? emptyAnswers(job))
  const [confirmed, setConfirmed] = useState<string[]>(() => saved?.confirmed ?? [])
  /** -1 : la présentation du poste. */
  const [step, setStep] = useState(-1)
  const [tried, setTried] = useState(false)
  const [sending, setSending] = useState(false)

  const keep = (nextAnswers: Answer[][], nextConfirmed: string[]) => {
    setAnswers(nextAnswers)
    setConfirmed(nextConfirmed)
    writeDraft(reference, { version: form.version, answers: nextAnswers, confirmed: nextConfirmed })
  }
  const go = (to: number) => {
    setStep(to)
    setTried(false)
  }
  const checked = job.requirements.filter((r) => r.type !== "custom")
  const custom = job.requirements.filter((r) => r.type === "custom")
  const unmet = !job.can_apply || checked.some((r) => r.strict && r.status === "unmet")
  const toConfirm = custom.some((r) => r.strict && !confirmed.includes(r.id))
  const from = { name: job.guild?.name ?? "", image: job.guild?.icon_url }

  if (step < 0) {
    const count = form.sections.reduce((n, s) => n + s.questions.length, 0)
    const cover = [
      { icon: FormsIcon, label: t("modules.recruitment.questionCount", { count }) },
      ...(position.places ? [{ icon: UsersIcon, label: t(`${E}.places`, { count: position.places }) }] : []),
      ...(position.closes_at ? [{ icon: CalendarIcon, label: t(`${E}.closesAt`, { date: new Intl.DateTimeFormat(i18n.language, { dateStyle: "long" }).format(new Date(position.closes_at)) }) }] : []),
    ]
    return (
      <SurveyPage
        from={from}
        title={position.name}
        description={position.description || undefined}
        cover={cover}
        notice={notice || (unmet && (
          <Notice tone="warning" title={t(`${E}.unmetTitle`)}>
            {t(`${E}.unmetText`)}
          </Notice>
        ))}
        next={{ label: t(saved ? `${E}.resume` : `${E}.start`), disabled: unmet, onClick: () => (toConfirm ? setTried(true) : go(0)) }}
      >
        {checked.length > 0 && (
          <Section title={t(`${E}.conditions`)}>
            {checked.map((r) => (
              <RecordRow
                key={r.id}
                {...MET[r.status === "confirm" ? "unknown" : r.status]}
                label={describeRequirement(r, t, (id) => r.role_names?.[r.role_ids?.indexOf(id) ?? -1] ?? t("recruitment.checks.role"), typeof r.currency === "string" ? r.currency : r.currency?.name)}
                note={r.status === "unmet" && !r.strict ? t(`${E}.notBlocking`) : null}
              />
            ))}
          </Section>
        )}
        {custom.length > 0 && (
          <Section title={t(`${E}.confirmTitle`)} description={t(`${E}.confirmText`)}>
            {custom.map((r) => (
              <SurveyCheck
                key={r.id}
                label={r.text ?? ""}
                error={tried && r.strict && !confirmed.includes(r.id) ? t(`${E}.confirmMissing`) : undefined}
                hint={r.strict ? undefined : t(`${E}.optional`)}
                value={confirmed.includes(r.id)}
                onChange={(on) => keep(answers, on ? [...confirmed, r.id] : confirmed.filter((id) => id !== r.id))}
              />
            ))}
          </Section>
        )}
      </SurveyPage>
    )
  }

  const section = form.sections[step]
  const last = step === form.sections.length - 1
  const problems = section.questions.map((q, i) => answerProblem(q, answers[step][i]))
  const next = async () => {
    if (problems.some(Boolean)) {
      setTried(true)
      // Après le rendu des erreurs : la première à corriger.
      requestAnimationFrame(() => document.querySelector('[data-question][data-invalid="true"]')?.scrollIntoView({ block: "center" }))
      return
    }
    if (!last) return go(step + 1)
    setSending(true)
    await onSend({ version: form.version, answers, confirmed: confirmed.filter((id) => custom.some((r) => r.id === id)) })
    setSending(false)
  }

  return (
    <SurveyPage
      key={step}
      from={from}
      title={section.title}
      description={section.description || undefined}
      step={{ index: step + 1, count: form.sections.length }}
      notice={notice}
      back={{ label: t("kit.back"), onClick: () => go(step - 1) }}
      next={{ label: t(last ? `${E}.send` : `${E}.next`), onClick: () => void next(), pending: sending }}
    >
      <Questions>
        {section.questions.map((question, i) => {
          const problem = tried ? problems[i] : null
          return (
            <QuestionField
              key={question.key}
              question={question}
              value={answers[step][i]}
              onChange={(value) => keep(answers.map((s, n) => (n === step ? s.map((a, k) => (k === i ? value : a)) : s)), confirmed)}
              maxLength={question.type === "link" ? 500 : question.format === "short" ? form.max_short : form.max_long}
              hint={answerHint(question, answers[step][i], t)}
              error={problem ? t(`${E}.problems.${problem.key}`, problem) : undefined}
            />
          )
        })}
      </Questions>
    </SurveyPage>
  )
}
