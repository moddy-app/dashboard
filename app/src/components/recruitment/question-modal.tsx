import { useState } from "react"
import { useTranslation } from "react-i18next"

import { DangerRow, Modal, ModalFields, ModalText, SelectRow, SwitchRow, TextListRow } from "@/components/kit"
import { hasChoices, QUESTION_TYPES, RECRUITMENT_LIMITS } from "@/lib/recruitment"
import type { RecruitmentQuestion, RecruitmentQuestionType } from "@/types/recruitment"

const E = "modules.recruitment"

interface QuestionModalProps {
  /** `null` : une nouvelle question. */
  question: RecruitmentQuestion | null
  /** Place actuelle et nombre de questions de l'étape. */
  index: number
  count: number
  onClose: () => void
  onSubmit: (question: RecruitmentQuestion, index: number) => void
  onRemove?: () => void
}

/** Une question du formulaire : son texte, sa réponse attendue, sa place. */
export function QuestionModal({ question, index, count, onClose, onSubmit, onRemove }: QuestionModalProps) {
  const { t } = useTranslation()
  const [draft, setDraft] = useState<RecruitmentQuestion>(
    question ?? { label: "", type: "long", required: true, choices: ["", ""] }
  )
  const [place, setPlace] = useState(index)
  const [tried, setTried] = useState(false)

  const change = (changes: Partial<RecruitmentQuestion>) => setDraft((prev) => ({ ...prev, ...changes }))
  const choices = [...new Set(draft.choices.map((c) => c.trim()).filter(Boolean))]
  const labelError = !draft.label.trim() ? t(`${E}.errors.questionLabel`) : undefined
  const choicesError = hasChoices(draft.type) && choices.length < 2 ? t(`${E}.errors.choices`) : undefined
  const positions = question ? count : count + 1

  const submit = () => {
    if (labelError || choicesError) return setTried(true)
    onSubmit({ ...draft, label: draft.label.trim(), choices: hasChoices(draft.type) ? choices : [] }, place)
  }

  return (
    <Modal
      title={t(question ? `${E}.editQuestion` : `${E}.addQuestion`)}
      onClose={onClose}
      submit={{ label: t(`${E}.validate`), onClick: submit }}
    >
      <ModalText
        label={t(`${E}.questionLabel`)}
        value={draft.label}
        onChange={(label) => change({ label })}
        placeholder={t(`${E}.questionPlaceholder`)}
        maxLength={RECRUITMENT_LIMITS.question}
        error={tried ? labelError : undefined}
      />
      <ModalFields>
        <SelectRow
          label={t(`${E}.questionType`)}
          value={draft.type}
          onChange={(type) =>
            change({
              type: type as RecruitmentQuestionType,
              choices: draft.choices.length >= 2 ? draft.choices : ["", ""],
            })
          }
          options={QUESTION_TYPES.map((type) => ({ value: type, label: t(`${E}.types.${type}`) }))}
        />
        <SwitchRow label={t(`${E}.required`)} value={draft.required} onChange={(required) => change({ required })} />
        {positions > 1 && (
          <SelectRow
            label={t(`${E}.order`)}
            value={String(place)}
            onChange={(value) => setPlace(Number(value))}
            options={Array.from({ length: positions }, (_, i) => ({ value: String(i), label: String(i + 1) }))}
          />
        )}
      </ModalFields>
      {hasChoices(draft.type) && (
        <ModalFields>
          <TextListRow
            label={t(`${E}.choices`)}
            error={tried ? choicesError : undefined}
            value={draft.choices}
            onChange={(next) => change({ choices: next })}
            addLabel={t(`${E}.addChoice`)}
            itemLabel={(i) => t(`${E}.choice`, { index: i + 1 })}
            removeLabel={t(`${E}.removeChoice`)}
            max={RECRUITMENT_LIMITS.choices}
            maxLength={RECRUITMENT_LIMITS.choice}
          />
        </ModalFields>
      )}
      {onRemove && (
        <ModalFields>
          <DangerRow
            label={t(`${E}.removeQuestion`)}
            action={t(`${E}.remove`)}
            confirm={{ title: t(`${E}.removeQuestionTitle`), description: t(`${E}.removeQuestionDescription`) }}
            onConfirm={onRemove}
          />
        </ModalFields>
      )}
    </Modal>
  )
}
