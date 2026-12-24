import { useCallback, useEffect, useState } from "react"
import { useTranslation } from "react-i18next"
import { toast } from "sonner"

import {
  Action,
  Composer,
  ConfirmDialog,
  Detail,
  DetailSection,
  DetailSkeleton,
  ErrorState,
  MoreMenu,
  Person,
  Property,
  RecordCard,
  RecordRow,
  Tag,
  type KitIcon,
} from "@/components/kit"
import { AddIcon, CopyIcon, EditIcon, LockIcon, UnlockIcon } from "@/components/kit/icons"
import { useCasesMeta } from "@/hooks/useCasesMeta"
import { absoluteTime, copyText } from "@/lib/cases"
import { handleSaveError } from "@/lib/handle-error"
import { addNote, getCase, patchCase, revokeSanction } from "@/services/cases"
import type { CaseDetail, Sanction } from "@/types/cases"
import { CaseActivity, CaseAppeals } from "./case-activity"
import { CaseSanctionAppeals } from "./case-appeal"
import { describeAction, describeStatus, splitReason } from "./case-appearance"
import { CaseEvidence } from "./case-evidence"
import { AddSanctionForm, EditReasonForm } from "./case-forms"
import { useEntity } from "./use-entity"

const COMMENT_MAX = 2000

interface CaseDetailViewProps {
  reference: string
  /** Formulaire ouvert par-dessus le dossier : `sanction` ou `reason`. */
  edit: string | null
  onEdit: (edit: string | null) => void
  /** Le dossier vient d'être modifié. */
  onChange: (detail: CaseDetail) => void
  /** Change quand le dossier a pu être modifié ailleurs. */
  revision: number
  canModerate: boolean
  showSubject: boolean
  showType: boolean
  showScope: boolean
  guildId?: string
}

export function CaseDetailView({ reference, edit, onEdit, onChange, revision, canModerate, ...show }: CaseDetailViewProps) {
  const { t } = useTranslation()
  const { meta } = useCasesMeta()
  const [data, setData] = useState<CaseDetail | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let active = true
    getCase(reference)
      .then((detail) => {
        if (!active) return
        setData(detail)
        setError(null)
      })
      .catch((e) => active && setError(e instanceof Error ? e.message : "Failed to load case"))
    return () => {
      active = false
    }
  }, [reference, revision, attempt])

  const update = useCallback(
    (detail: CaseDetail) => {
      setData(detail)
      onChange(detail)
    },
    [onChange]
  )

  if (!data) {
    if (!error) return <DetailSkeleton />
    return (
      <ErrorState
        message={error}
        onRetry={() => {
          setError(null)
          setAttempt((n) => n + 1)
        }}
      />
    )
  }

  const actions = meta?.case_type_actions[data.type] ?? []
  const done = (message: string) => (detail: CaseDetail) => {
    update(detail)
    toast.success(message)
    onEdit(null)
  }
  const canSanction = canModerate && actions.length > 0
  return (
    <>
      <Opened data={data} onUpdate={update} onEdit={onEdit} canModerate={canModerate} canSanction={canSanction} {...show} />
      {canSanction && edit === "sanction" && (
        <AddSanctionForm data={data} actions={actions} onCancel={() => onEdit(null)} onDone={done(t("cases.addSanction.success"))} />
      )}
      {canModerate && edit === "reason" && (
        <EditReasonForm data={data} onCancel={() => onEdit(null)} onDone={done(t("cases.detail.reasonSaved"))} />
      )}
    </>
  )
}

interface OpenedProps extends Pick<CaseDetailViewProps, "showSubject" | "showType" | "showScope" | "guildId" | "canModerate" | "onEdit"> {
  data: CaseDetail
  canSanction: boolean
  onUpdate: (detail: CaseDetail) => void
}

function Opened({ data, canModerate, canSanction, showSubject, showType, showScope, guildId, onUpdate, onEdit }: OpenedProps) {
  const { t, i18n } = useTranslation()
  const [draft, setDraft] = useState("")
  const [sending, setSending] = useState(false)
  const [revoking, setRevoking] = useState<Sanction | null>(null)
  const subject = useEntity(data.subject_type, data.subject_id)
  const issuer = useEntity(data.issuer_type, data.issuer_id)
  const scope = useEntity("discord_guild", data.scope_type === "discord_guild" ? data.scope_id : null)

  const open = data.status === "open"
  const reason = splitReason(data.reason)
  const main = data.sanctions[0]
  const longTitle = main
    ? t("cases.detail.titleFor", { action: describeAction(main.action, data.type, t).label, name: subject.name })
    : t("cases.detail.titleOf", { name: subject.name })

  const copy = async (value: string) => {
    if (await copyText(value)) toast.success(t("cases.copied"))
  }

  const toggleStatus = async () => {
    try {
      onUpdate(await patchCase(data.reference, { status: open ? "closed" : "open" }))
      toast.success(t(open ? "cases.detail.closedSuccess" : "cases.detail.reopenedSuccess"))
    } catch (e) {
      handleSaveError(e, { title: t("cases.detail.statusError") })
    }
  }

  const send = async () => {
    setSending(true)
    try {
      onUpdate(await addNote(data.reference, draft.trim()))
      setDraft("")
    } catch (e) {
      // Le texte reste dans le champ.
      handleSaveError(e, { title: t("cases.composer.error") })
    } finally {
      setSending(false)
    }
  }

  const revoke = async (note: string) => {
    if (!revoking) return
    try {
      onUpdate(await revokeSanction(data.reference, revoking.id, note || undefined))
      toast.success(t("cases.sanctions.revokeSuccess"))
    } catch (e) {
      handleSaveError(e, { title: t("cases.sanctions.revokeError") })
      throw e
    }
  }

  const duration = (s: Sanction) => {
    if (s.status !== "active") return t(`cases.sanctionStatus.${s.status}`)
    if (s.expires_at) return t("cases.sanctions.until", { date: absoluteTime(s.expires_at, i18n.language) })
    return s.action === "warn" || s.action === "kick" ? undefined : t("cases.sanctions.permanent")
  }

  const menu: { label: string; icon: KitIcon; onSelect: () => void }[] = [
    { label: t("cases.copyReference"), icon: CopyIcon, onSelect: () => void copy(data.reference) },
    { label: t("cases.copySubjectId"), icon: CopyIcon, onSelect: () => void copy(data.subject_id) },
  ]
  if (data.group_id) menu.push({ label: t("cases.copyGroupId"), icon: CopyIcon, onSelect: () => void copy(data.group_id ?? "") })
  if (canModerate) {
    menu.unshift(
      { label: t("cases.detail.editReason"), icon: EditIcon, onSelect: () => onEdit("reason") },
      { label: t(open ? "cases.detail.close" : "cases.detail.reopen"), icon: open ? LockIcon : UnlockIcon, onSelect: () => void toggleStatus() }
    )
  }

  return (
    <>
      <Detail
        title={reason.short ? data.reason : longTitle}
        description={reason.short ? undefined : data.reason}
        actions={<MoreMenu items={menu} />}
        properties={
          <>
            <Property label={t("cases.detail.status")}>
              <Tag {...describeStatus(data.status, t)} />
            </Property>
            {showSubject && (
              <Property label={t(`cases.subject.${data.subject_type === "discord_guild" ? "guild" : "member"}`)}>
                <Person {...subject} />
              </Property>
            )}
            <Property label={t("cases.detail.issuer")}>
              <Person {...issuer} />
            </Property>
            {showScope && (
              <Property label={t("cases.detail.scope")}>
                {data.scope_type === "discord_guild" && data.scope_id ? <Person {...scope} /> : t(`cases.scopeType.${data.scope_type}`)}
              </Property>
            )}
            {showType && <Property label={t("cases.detail.type")}>{t(`cases.type.${data.type}`)}</Property>}
            <Property label={t("cases.detail.created")}>{absoluteTime(data.created_at, i18n.language)}</Property>
            <Property label={t("cases.detail.reference")}>{data.reference}</Property>
          </>
        }
      >
        <DetailSection
          title={t("cases.detail.sanctions")}
          action={canSanction && <Action label={t("cases.addSanction.confirm")} icon={AddIcon} onClick={() => onEdit("sanction")} />}
        >
          {data.sanctions.length === 0 ? (
            t("cases.sanctions.empty")
          ) : (
            <RecordCard>
              {data.sanctions.map((s) => (
                <RecordRow
                  key={s.id}
                  {...describeAction(s.action, data.type, t)}
                  note={s.note}
                  meta={duration(s)}
                  muted={s.status !== "active"}
                  action={
                    canModerate && s.status === "active"
                      ? { label: t("cases.sanctions.revoke"), onClick: () => setRevoking(s) }
                      : undefined
                  }
                />
              ))}
            </RecordCard>
          )}
        </DetailSection>
        {data.appeals.length > 0 && (
          <DetailSection title={t("cases.detail.appeals")}>
            <CaseAppeals data={data} />
          </DetailSection>
        )}
        {guildId && <CaseSanctionAppeals guildId={guildId} caseId={data.id} />}
        <CaseEvidence reference={data.reference} events={data.events} guildId={guildId} />
        <DetailSection title={t("cases.detail.activity")}>
          <CaseActivity data={data} />
          {canModerate && (
            <Composer
              value={draft}
              onChange={setDraft}
              onSubmit={() => void send()}
              placeholder={t("cases.composer.placeholder")}
              pending={sending}
              maxLength={COMMENT_MAX}
            />
          )}
        </DetailSection>
      </Detail>
      <ConfirmDialog
        open={revoking !== null}
        onOpenChange={(next) => !next && setRevoking(null)}
        title={t("cases.sanctions.revokeTitle")}
        description={t("cases.sanctions.revokeDescription", { action: revoking ? describeAction(revoking.action, data.type, t).label : "" })}
        action={t("cases.sanctions.revoke")}
        note={{ placeholder: t("cases.sanctions.revokeNote"), maxLength: COMMENT_MAX }}
        onConfirm={revoke}
      />
    </>
  )
}
