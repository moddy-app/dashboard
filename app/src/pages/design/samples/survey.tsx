import { useState } from "react"

import { QuestionField, Questions, Section, SurveyCheck, SurveyPage, type SurveyQuestion } from "@/components/kit"
import { CalendarIcon, FormsIcon, UsersIcon } from "@/components/kit/icons"

const FROM = { name: "Moddev" }
const QUESTIONS: SurveyQuestion[] = [
  { type: "text", format: "long", label: "Pourquoi voulez-vous nous rejoindre ?", help: "Quelques phrases suffisent.", required: true },
  { type: "choice", format: "multiple", label: "Vos langues", choices: ["Français", "Anglais", "Espagnol", "Allemand"], required: false },
  { type: "scale", max: 10, low: "Débutant", high: "Expert", label: "Notez votre expérience", required: true },
  { type: "yes_no", label: "Avez-vous déjà été modérateur ?", required: true },
]

/** Un formulaire à remplir : la présentation, puis une étape. */
export function SurveySample() {
  const [started, setStarted] = useState(false)
  const [sure, setSure] = useState(false)
  const [answers, setAnswers] = useState<(string | string[])[]>(QUESTIONS.map((q) => (q.format === "multiple" ? [] : "")))
  if (!started) {
    return (
      <SurveyPage
        from={FROM}
        title="Modérateur"
        description="Veiller au calme des salons et répondre aux membres."
        cover={[
          { icon: FormsIcon, label: "4 questions" },
          { icon: UsersIcon, label: "3 places" },
          { icon: CalendarIcon, label: "Ferme le 31 janvier" },
        ]}
        next={{ label: "Commencer", onClick: () => setStarted(true) }}
      >
        <Section title="À confirmer">
          <SurveyCheck label="J'ai lu le règlement du staff" value={sure} onChange={setSure} />
        </Section>
      </SurveyPage>
    )
  }
  return (
    <SurveyPage from={FROM} title="Votre expérience" step={{ index: 1, count: 2 }} back={{ label: "Retour", onClick: () => setStarted(false) }} next={{ label: "Continuer", onClick: () => setStarted(false) }}>
      <Questions>
        {QUESTIONS.map((q, i) => (
          <QuestionField key={q.label} question={q} value={answers[i]} onChange={(v) => setAnswers(answers.map((a, n) => (n === i ? v : a)))} />
        ))}
      </Questions>
    </SurveyPage>
  )
}
