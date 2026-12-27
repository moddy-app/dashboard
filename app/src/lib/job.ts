import type { TFunction } from 'i18next'

import { DEFAULT_SCALE, isMultiple } from '@/lib/recruitment'
import type { Answer, JobPage, QuestionFormat, RecruitmentQuestion, RecruitmentQuestionType } from '@/types/recruitment'
import type { JobRef } from '@/services/recruitment'

// Page de candidature : contrôle des réponses avant l'envoi (le bot les refait)
// et brouillon gardé sur l'appareil.

export type AnswerProblem = { key: 'required' | 'number' | 'min' | 'max' | 'between' | 'tooShort' | 'link' | 'picks'; [value: string]: unknown }

export function answerProblem(question: RecruitmentQuestion, answer: Answer): AnswerProblem | null {
  const { min, max } = question
  if (Array.isArray(answer)) {
    if (!answer.length) return question.required ? { key: 'required' } : null
    const low = min ?? 1
    const high = max ?? question.choices.length
    return answer.length < low || answer.length > high ? { key: 'picks', context: min === null ? 'max' : max === null ? 'min' : min === max ? 'exact' : 'between', min, max } : null
  }
  const text = answer.trim()
  if (!text) return question.required ? { key: 'required' } : null
  if (question.type === 'number') {
    if (!/^-?\d+([.,]\d+)?$/.test(text)) return { key: 'number' }
    const value = Number(text.replace(',', '.'))
    if ((min !== null && value < min) || (max !== null && value > max)) {
      return min !== null && max !== null ? { key: 'between', min, max } : min !== null ? { key: 'min', min } : { key: 'max', max }
    }
  }
  if (question.type === 'text' && min !== null && text.length < min) return { key: 'tooShort', count: min }
  if (question.type === 'link' && !/^https?:\/\/[^\s.]+\.\S+$/i.test(text)) return { key: 'link' }
  return null
}

export function emptyAnswers(page: JobPage): Answer[][] {
  return (page.form?.sections ?? []).map((s) => s.questions.map((q) => (isMultiple(q) ? [] : '')))
}

interface Draft {
  version: string
  answers: Answer[][]
  confirmed: string[]
}

const draftKey = (ref: JobRef) => `moddy_job:${ref.guildId}:${ref.slug}:${ref.userId}`

/** Les réponses gardées, si le formulaire n'a pas changé depuis. */
export function readDraft(ref: JobRef, page: JobPage): Draft | null {
  try {
    const draft = JSON.parse(localStorage.getItem(draftKey(ref)) ?? 'null') as Draft | null
    if (!draft || draft.version !== page.form?.version) return null
    // Une forme inattendue ferait planter la page : chaque réponse est vérifiée.
    const answers = emptyAnswers(page).map((section, s) =>
      section.map((empty, q) => {
        const saved: unknown = draft.answers?.[s]?.[q]
        if (Array.isArray(empty)) return Array.isArray(saved) ? saved.filter((v): v is string => typeof v === 'string') : empty
        return typeof saved === 'string' ? saved : empty
      })
    )
    return { version: draft.version, answers, confirmed: Array.isArray(draft.confirmed) ? draft.confirmed : [] }
  } catch {
    return null
  }
}

export function writeDraft(ref: JobRef, draft: Draft | null) {
  try {
    if (draft) localStorage.setItem(draftKey(ref), JSON.stringify(draft))
    else localStorage.removeItem(draftKey(ref))
  } catch {
    // Navigation privée : les réponses vivent le temps de l'onglet.
  }
}

/** Une réponse envoyée, telle qu'on la lit. */
export function answerText(
  value: Answer | null | undefined,
  question: { type: RecruitmentQuestionType | string; format?: QuestionFormat | null; max?: number | null },
  t: TFunction,
  locale: string
): string {
  const values = (Array.isArray(value) ? value : [value]).filter((v): v is string => Boolean(v))
  if (!values.length) return '—'
  const [text] = values
  if (question.type === 'yes_no') return t(text === 'yes' ? 'common.yes' : 'common.no')
  if (question.type === 'scale') return `${text} / ${question.max ?? DEFAULT_SCALE}`
  if (question.type === 'date' && question.format !== 'time') {
    const withTime = text.includes('T')
    const date = new Date(withTime ? text : `${text}T00:00`)
    if (!Number.isNaN(date.getTime())) return new Intl.DateTimeFormat(locale, { dateStyle: 'long', ...(withTime ? { timeStyle: 'short' } : {}) }).format(date)
  }
  return values.join(', ')
}

/** Ce qu'une question accepte, dit avant l'envoi. */
export function answerHint(question: RecruitmentQuestion, answer: Answer, t: TFunction): string | undefined {
  const { type, min, max } = question
  if (type === 'text' && min) {
    const count = typeof answer === 'string' ? answer.trim().length : 0
    return count >= min ? undefined : t('job.hints.length', { value: count, count: min })
  }
  if (type === 'number' && (min !== null || max !== null)) {
    return bare(t(`job.problems.${min !== null && max !== null ? 'between' : min !== null ? 'min' : 'max'}`, { min, max }))
  }
  if (isMultiple(question)) return min === null && max === null ? t('job.hints.multiple') : bare(t('job.problems.picks', { context: min === null ? 'max' : max === null ? 'min' : min === max ? 'exact' : 'between', min, max }))
}

/** Une aide sous un champ ne porte pas de point. */
const bare = (text: string) => text.replace(/\.$/, '')
