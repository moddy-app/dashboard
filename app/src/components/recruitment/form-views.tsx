import { useState } from "react"
import { useTranslation } from "react-i18next"

import {
  Action,
  AddRow,
  ChoiceRow,
  DangerRow,
  EmptyState,
  ItemRow,
  Modal,
  ModalFields,
  ModalOption,
  MoreMenu,
  NumberRow,
  Section,
  SelectRow,
  SettingsPage,
  SwitchRow,
  TextListRow,
  TextRow,
  type KitBack,
  type KitIcon,
  type SettingsPageProps,
} from "@/components/kit"
import {
  AddIcon,
  ArrowDownIcon,
  ArrowUpIcon,
  CalendarIcon,
  ChecklistIcon,
  CopyIcon,
  EditIcon,
  FormsIcon,
  LinkIcon,
  NumberIcon,
  ParagraphIcon,
  RatingIcon,
  ToggleIcon,
  TrashIcon,
} from "@/components/kit/icons"
import { isMultiple, localKey, move, newQuestion, QUESTION_FORMATS, QUESTION_TYPES, RECRUITMENT_LIMITS as MAX, withType, type RecruitmentIssue } from "@/lib/recruitment"
import type { QuestionFormat, RecruitmentQuestion, RecruitmentQuestionType, RecruitmentSection } from "@/types/recruitment"

const E = "modules.recruitment"

const TYPE_ICON: Record<RecruitmentQuestionType, KitIcon> = {
  text: ParagraphIcon,
  number: NumberIcon,
  choice: ChecklistIcon,
  yes_no: ToggleIcon,
  date: CalendarIcon,
  scale: RatingIcon,
  link: LinkIcon,
}

/** Question ouverte, comptée à partir de 0. */
export interface FormPlace {
  step: number
  question: number
}

interface Props {
  sections: RecruitmentSection[]
  onChange: (sections: RecruitmentSection[]) => void
  place: FormPlace | null
  onPlace: (place: FormPlace | null) => void
  /** Problèmes de ce poste. */
  issues: RecruitmentIssue[]
  page: Pick<SettingsPageProps, "form" | "notice"> & { back: KitBack }
}

/** Le formulaire d'un poste : ses étapes et leurs questions, puis une page par question. */
export function FormViews({ sections, onChange, place, onPlace, issues, page }: Props) {
  const { t } = useTranslation()
  /** Étape où la question va s'ajouter. */
  const [adding, setAdding] = useState<number | null>(null)
  /** Étape en cours d'édition ; égale au nombre d'étapes pour une nouvelle. */
  const [step, setStep] = useState<number | null>(null)
  const title = t(`${E}.formTitle`)
  const setQuestions = (s: number, questions: RecruitmentQuestion[]) => onChange(sections.map((x, i) => (i === s ? { ...x, questions } : x)))
  const question = place && sections[place.step]?.questions[place.question]

  if (place && question) {
    const siblings = sections[place.step].questions
    const go = (at: number) => onPlace({ ...place, question: at })
    return (
      <QuestionView
        key={question.key}
        question={question}
        issues={issues.filter((i) => i.section === place.step && i.question === place.question).map((i) => i.key)}
        onChange={(next) => setQuestions(place.step, siblings.map((q, i) => (i === place.question ? next : q)))}
        onMove={(by) => {
          setQuestions(place.step, move(siblings, place.question, place.question + by))
          go(place.question + by)
        }}
        first={place.question === 0}
        last={place.question === siblings.length - 1}
        onDuplicate={
          siblings.length < MAX.questions
            ? () => {
                setQuestions(place.step, [...siblings.slice(0, place.question + 1), { ...question, key: localKey() }, ...siblings.slice(place.question + 1)])
                go(place.question + 1)
              }
            : undefined
        }
        onRemove={() => {
          setQuestions(place.step, siblings.filter((_, i) => i !== place.question))
          onPlace(null)
        }}
        page={{ ...page, back: { label: title, onClick: () => onPlace(null), parent: page.back } }}
      />
    )
  }

  const add = (type: RecruitmentQuestionType) => {
    const s = adding ?? 0
    // Un formulaire sans étape en reçoit une : on commence par une question.
    const current = sections.length ? sections : [{ key: localKey(), title: t(`${E}.firstStep`), description: "", questions: [] }]
    onChange(current.map((x, i) => (i === s ? { ...x, questions: [...x.questions, newQuestion(type)] } : x)))
    setAdding(null)
    onPlace({ step: s, question: current[s].questions.length })
  }

  return (
    <>
      <SettingsPage
        title={title}
        description={sections.length > 1 ? t(`${E}.formDescription`) : undefined}
        actions={sections.length > 0 && sections.length < MAX.sections && <Action label={t(`${E}.addStep`)} icon={AddIcon} onClick={() => setStep(sections.length)} />}
        {...page}
      >
        {sections.length === 0 ? (
          <Section>
            <EmptyState
              icon={FormsIcon}
              title={t(`${E}.noStep`)}
              description={t(`${E}.noStepHint`)}
              action={<Action label={t(`${E}.addQuestion`)} icon={AddIcon} onClick={() => setAdding(0)} />}
            />
          </Section>
        ) : (
          sections.map((section, s) => (
            <Section
              key={section.key}
              title={section.title || t(`${E}.untitledStep`, { index: s + 1 })}
              description={issues.some((i) => i.key === "sectionTitle" && i.section === s) ? t(`${E}.errors.sectionTitle`) : section.description || undefined}
              action={
                <MoreMenu
                  items={[
                    { label: t(`${E}.editStep`), icon: EditIcon, onSelect: () => setStep(s) },
                    ...(s > 0 ? [{ label: t(`${E}.up`), icon: ArrowUpIcon, onSelect: () => onChange(move(sections, s, s - 1)) }] : []),
                    ...(s < sections.length - 1 ? [{ label: t(`${E}.down`), icon: ArrowDownIcon, onSelect: () => onChange(move(sections, s, s + 1)) }] : []),
                  ]}
                />
              }
            >
              {section.questions.map((q, i) => {
                const issue = issues.find((x) => x.section === s && x.question === i)
                return (
                  <ItemRow
                    key={q.key}
                    icon={TYPE_ICON[q.type]}
                    title={q.label || t(`${E}.untitledQuestion`)}
                    description={issue ? t(`${E}.errors.${issue.key}`) : q.format ? t(`${E}.formats.${q.format}`) : t(`${E}.types.${q.type}`)}
                    tag={q.required ? undefined : t(`${E}.optional`)}
                    onOpen={() => onPlace({ step: s, question: i })}
                  />
                )
              })}
              {section.questions.length < MAX.questions && <AddRow label={t(`${E}.addQuestion`)} onClick={() => setAdding(s)} />}
            </Section>
          ))
        )}
      </SettingsPage>

      {adding !== null && (
        <Modal title={t(`${E}.addQuestion`)} onClose={() => setAdding(null)}>
          <ModalFields>
            {QUESTION_TYPES.map((type) => (
              <ModalOption key={type} icon={TYPE_ICON[type]} label={t(`${E}.types.${type}`)} description={t(`${E}.typeHints.${type}`)} onClick={() => add(type)} />
            ))}
          </ModalFields>
        </Modal>
      )}
      {step !== null && (
        <StepModal
          initial={sections[step]}
          onClose={() => setStep(null)}
          onSubmit={(next) => {
            onChange(sections[step] ? sections.map((x, i) => (i === step ? { ...x, ...next } : x)) : [...sections, { key: localKey(), questions: [], ...next }])
            setStep(null)
          }}
          onRemove={() => {
            onChange(sections.filter((_, i) => i !== step))
            setStep(null)
          }}
        />
      )}
    </>
  )
}

interface StepModalProps {
  /** Absente pour une nouvelle étape. */
  initial?: RecruitmentSection
  onClose: () => void
  onSubmit: (step: { title: string; description: string }) => void
  onRemove: () => void
}

function StepModal({ initial, onClose, onSubmit, onRemove }: StepModalProps) {
  const { t } = useTranslation()
  const [title, setTitle] = useState(initial?.title ?? "")
  const [description, setDescription] = useState(initial?.description ?? "")
  const [tried, setTried] = useState(false)
  return (
    <Modal
      title={t(initial ? `${E}.editStep` : `${E}.addStep`)}
      description={initial ? undefined : t(`${E}.formDescription`)}
      onClose={onClose}
      submit={{ label: t(initial ? `${E}.requirements.validate` : `${E}.requirements.addConfirm`), onClick: () => (title.trim() ? onSubmit({ title: title.trim(), description: description.trim() }) : setTried(true)) }}
    >
      <ModalFields>
        <TextRow label={t(`${E}.stepTitle`)} value={title} onChange={setTitle} maxLength={MAX.sectionTitle} error={tried && !title.trim() ? t(`${E}.errors.sectionTitle`) : undefined} />
        <TextRow label={t(`${E}.stepDescription`)} value={description} onChange={setDescription} placeholder={t(`${E}.optionalPlaceholder`)} maxLength={MAX.sectionDescription} />
      </ModalFields>
      {initial && (
        <ModalFields>
          <DangerRow label={t(`${E}.removeStep`)} action={t(`${E}.remove`)} confirm={{ title: t(`${E}.removeStepTitle`), description: t(`${E}.removeStepDescription`) }} onConfirm={onRemove} />
        </ModalFields>
      )}
    </Modal>
  )
}

interface QuestionViewProps {
  question: RecruitmentQuestion
  issues: string[]
  onChange: (question: RecruitmentQuestion) => void
  onMove: (by: -1 | 1) => void
  first: boolean
  last: boolean
  onDuplicate?: () => void
  onRemove: () => void
  page: Pick<SettingsPageProps, "form" | "notice" | "back">
}

/** Une question : ce qu'on demande, puis les seuls réglages de son type. */
function QuestionView({ question, issues, onChange, onMove, first, last, onDuplicate, onRemove, page }: QuestionViewProps) {
  const { t } = useTranslation()
  const change = (next: Partial<RecruitmentQuestion>) => onChange({ ...question, ...next })
  const error = (key: string) => (issues.includes(key) ? t(`${E}.errors.${key}`) : undefined)
  const { type, format } = question
  const formats = QUESTION_FORMATS[type]
  const count = question.choices.length
  /** Un nombre facultatif : le champ vide veut dire « pas de limite ». */
  const bound = (key: "min" | "max", label: string, cap?: number, withError?: string) => (
    <TextRow
      label={label}
      value={question[key] === null ? "" : String(question[key])}
      onChange={(v) => {
        const digits = v.replace(/\D/g, "").slice(0, 12)
        const n = digits ? Math.min(Number(digits), cap ?? Infinity) : null
        change({ [key]: n || (type === "number" && n === 0 ? 0 : null) })
      }}
      placeholder={t(`${E}.noLimit`)}
      error={withError}
    />
  )
  const choiceCounts = [{ value: "0", label: t(`${E}.noLimit`) }, ...Array.from({ length: count }, (_, i) => ({ value: String(i + 1), label: String(i + 1) }))]

  return (
    <SettingsPage
      title={question.label || t(`${E}.untitledQuestion`)}
      actions={
        <MoreMenu
          items={[
            ...(first ? [] : [{ label: t(`${E}.up`), icon: ArrowUpIcon, onSelect: () => onMove(-1) }]),
            ...(last ? [] : [{ label: t(`${E}.down`), icon: ArrowDownIcon, onSelect: () => onMove(1) }]),
            ...(onDuplicate ? [{ label: t(`${E}.duplicate`), icon: CopyIcon, onSelect: onDuplicate }] : []),
            { label: t(`${E}.remove`), icon: TrashIcon, onSelect: onRemove, destructive: true },
          ]}
        />
      }
      {...page}
    >
      <Section>
        <TextRow label={t(`${E}.question`)} value={question.label} onChange={(label) => change({ label })} placeholder={t(`${E}.questionPlaceholder.${type}`)} maxLength={MAX.question} error={error("questionLabel")} />
        <TextRow label={t(`${E}.help`)} description={t(`${E}.helpDescription`)} value={question.help} onChange={(help) => change({ help })} placeholder={t(`${E}.optionalPlaceholder`)} maxLength={MAX.help} />
        <SwitchRow label={t(`${E}.required`)} value={question.required} onChange={(required) => change({ required })} />
      </Section>
      <Section title={t(`${E}.questionType`)}>
        <SelectRow label={t(`${E}.type`)} value={type} onChange={(v) => onChange(withType(question, v as RecruitmentQuestionType))} options={QUESTION_TYPES.map((v) => ({ value: v, label: t(`${E}.types.${v}`), icon: TYPE_ICON[v] }))} />
        {formats && (
          <ChoiceRow
            label={t(`${E}.formatLabel.${type}`)}
            value={format ?? formats[0]}
            onChange={(v) => change({ format: v as QuestionFormat, min: null, max: null })}
            options={formats.map((v) => ({ value: v, label: t(`${E}.formatShort.${v}`) }))}
          />
        )}
        {type === "text" && bound("min", t(`${E}.minLength`), format === "short" ? MAX.shortAnswer : MAX.minLength)}
        {type === "number" && bound("min", t(`${E}.minimum`), undefined, error("bounds"))}
        {type === "number" && bound("max", t(`${E}.maximum`))}
        {type === "scale" && <NumberRow label={t(`${E}.scaleMax`)} description={t(`${E}.scaleMaxDescription`)} value={question.max ?? 5} onChange={(max) => change({ max: Math.min(10, Math.max(3, Math.floor(max) || 3)) })} min={3} max={10} />}
        {type === "scale" && <TextRow label={t(`${E}.scaleLow`)} value={question.low} onChange={(low) => change({ low })} placeholder={t(`${E}.scaleLowPlaceholder`)} maxLength={MAX.scaleLabel} />}
        {type === "scale" && <TextRow label={t(`${E}.scaleHigh`)} value={question.high} onChange={(high) => change({ high })} placeholder={t(`${E}.scaleHighPlaceholder`)} maxLength={MAX.scaleLabel} />}
      </Section>
      {type === "choice" && (
        <Section>
          <TextListRow
            label={t(`${E}.choices`)}
            value={question.choices}
            onChange={(choices) => change({ choices, min: cap(question.min, choices), max: cap(question.max, choices) })}
            addLabel={t(`${E}.addChoice`)}
            itemLabel={(i) => t(`${E}.choice`, { index: i + 1 })}
            placeholder={t(`${E}.choicePlaceholder`)}
            removeLabel={t(`${E}.removeChoice`)}
            max={MAX.choices}
            maxLength={MAX.choice}
            error={error("choices")}
          />
          {isMultiple(question) && (
            <SelectRow label={t(`${E}.minPicks`)} value={String(question.min ?? 0)} onChange={(v) => change({ min: Number(v) || null })} options={choiceCounts} error={error("bounds")} />
          )}
          {isMultiple(question) && <SelectRow label={t(`${E}.maxPicks`)} value={String(question.max ?? 0)} onChange={(v) => change({ max: Number(v) || null })} options={choiceCounts} />}
        </Section>
      )}
    </SettingsPage>
  )
}

/** Jamais plus de choix à cocher que de choix proposés. */
const cap = (value: number | null, choices: string[]) => (value === null || value <= choices.length ? value : null)
