import { useLayoutEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from "react"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Switch } from "@/components/ui/switch"
import { AddIcon, ArrowDownIcon, ArrowUpIcon, CloseIcon, CopyIcon, GripIcon, TrashIcon } from "@/components/kit/icons"
import { ConfirmDialog } from "@/components/kit/section"
import { cn } from "@/lib/utils"

export interface BuilderQuestion {
  key?: string
  label: string
  help: string
  type: string
  required: boolean
  choices: string[]
}

export interface BuilderSection<Q extends BuilderQuestion> {
  key?: string
  title: string
  description: string
  questions: Q[]
}

export interface FormBuilderLabels {
  step: (index: number, count: number) => string
  stepTitle: string
  stepDescription: string
  question: string
  help: string
  type: string
  required: string
  choice: (index: number) => string
  addChoice: string
  removeChoice: string
  addQuestion: string
  addStep: string
  duplicate: string
  remove: string
  up: string
  down: string
  drag: string
  labelError: string
  choicesError: string
  removeStepTitle: string
  removeStepDescription: string
  scaleNote: string
}

interface Props<Q extends BuilderQuestion, S extends BuilderSection<Q>> {
  sections: S[]
  onChange: (sections: S[]) => void
  types: { value: string; label: string }[]
  choiceTypes: string[]
  scaleType?: string
  limits: { sections: number; questions: number; choices: number; title: number; description: number; label: number; help: number; choice: number }
  labels: FormBuilderLabels
  newSection: () => S
  newQuestion: () => Q
  clone: <T extends Q | S>(item: T) => T
  /** Montrer les oublis, après un enregistrement refusé. */
  showErrors?: boolean
}

interface Drag {
  kind: "step" | "question"
  from: [number, number]
  to: [number, number] | null
}

function moved<T>(items: T[], from: number, to: number) {
  const next = [...items]
  const [item] = next.splice(from, 1)
  next.splice(to, 0, item)
  return next
}

/** Fait glisser les cartes vers leur nouvelle place après un déplacement. */
function useFlip(root: React.RefObject<HTMLDivElement | null>) {
  const places = useRef(new Map<string, number>())
  useLayoutEffect(() => {
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches
    const next = new Map<string, number>()
    root.current?.querySelectorAll<HTMLElement>("[data-flip]").forEach((el) => {
      const key = el.dataset.flip as string
      const top = el.offsetTop
      const before = places.current.get(key)
      next.set(key, top)
      if (!still && before !== undefined && Math.abs(before - top) > 1) {
        el.animate([{ transform: `translateY(${before - top}px)` }, { transform: "none" }], { duration: 200, easing: "ease-out" })
      }
    })
    places.current = next
  })
}

const FIELD = "h-10 bg-background px-3.5"
const CARD = "rounded-2xl bg-card animate-in fade-in-0 slide-in-from-bottom-1 motion-reduce:animate-none"

/** Un formulaire qui s'écrit sur place : des étapes, leurs questions, l'ordre au glisser. */
export function FormBuilder<Q extends BuilderQuestion, S extends BuilderSection<Q>>(props: Props<Q, S>) {
  const { sections, onChange, limits, labels, choiceTypes } = props
  const root = useRef<HTMLDivElement>(null)
  const [drag, setDrag] = useState<Drag | null>(null)
  const [removing, setRemoving] = useState<number | null>(null)
  useFlip(root)

  const setSection = (i: number, changes: Partial<BuilderSection<Q>>) =>
    onChange(sections.map((s, n) => (n === i ? { ...s, ...changes } : s)))
  const setQuestion = (i: number, j: number, changes: Partial<BuilderQuestion>) =>
    setSection(i, { questions: sections[i].questions.map((q, n) => (n === j ? { ...q, ...changes } : q)) })

  const moveQuestion = (from: [number, number], to: [number, number]) => {
    const item = sections[from[0]].questions[from[1]]
    const next = sections.map((s) => ({ ...s, questions: [...s.questions] }))
    next[from[0]].questions.splice(from[1], 1)
    // Retirer avant décale ce qui suivait dans la même étape.
    const at = from[0] === to[0] && from[1] < to[1] ? to[1] - 1 : to[1]
    if (next[to[0]].questions.length >= limits.questions) return
    next[to[0]].questions.splice(at, 0, item)
    onChange(next)
  }

  const startDrag = (kind: Drag["kind"], from: [number, number]) => (event: ReactPointerEvent) => {
    if (event.button !== 0) return
    event.preventDefault()
    const scroller = root.current?.closest("[data-kit]")
    let current: Drag = { kind, from, to: null }
    setDrag(current)
    const move = (e: PointerEvent) => {
      if (scroller) {
        if (e.clientY > window.innerHeight - 64) scroller.scrollBy(0, 12)
        else if (e.clientY < 96) scroller.scrollBy(0, -12)
      }
      const over = document.elementFromPoint(e.clientX, e.clientY)
      const card = over?.closest<HTMLElement>(kind === "step" ? "[data-step]" : "[data-q]")
      let to: Drag["to"] = null
      if (card) {
        const box = card.getBoundingClientRect()
        const after = e.clientY > box.top + box.height / 2 ? 1 : 0
        const [i, j] = (card.dataset[kind === "step" ? "step" : "q"] as string).split("-").map(Number)
        to = kind === "step" ? [i + after, 0] : [i, j + after]
      } else if (kind === "question") {
        const step = over?.closest<HTMLElement>("[data-step]")
        if (step) {
          const i = Number(step.dataset.step)
          to = [i, sections[i].questions.length]
        }
      }
      current = { ...current, to }
      setDrag(current)
    }
    const up = () => {
      window.removeEventListener("pointermove", move)
      window.removeEventListener("pointerup", up)
      setDrag(null)
      const { to } = current
      if (!to) return
      if (kind === "step") onChange(moved(sections, from[0], to[0] > from[0] ? to[0] - 1 : to[0]))
      else moveQuestion(from, to)
    }
    window.addEventListener("pointermove", move)
    window.addEventListener("pointerup", up)
  }

  const line = <span aria-hidden className="block h-1 rounded-full bg-primary" />
  const at = (kind: Drag["kind"], i: number, j = 0) => drag?.kind === kind && drag.to?.[0] === i && drag.to[1] === j && line

  const grip = (kind: Drag["kind"], i: number, j: number) => (
    <Button type="button" variant="ghost" size="icon-sm" aria-label={labels.drag} onPointerDown={startDrag(kind, [i, j])} className="shrink-0 cursor-grab touch-none text-muted-foreground active:cursor-grabbing">
      <GripIcon />
    </Button>
  )
  const tool = (label: string, icon: ReactNode, onClick: () => void, disabled?: boolean) => (
    <Button type="button" variant="ghost" size="icon-sm" aria-label={label} title={label} onClick={onClick} disabled={disabled}>
      {icon}
    </Button>
  )
  const error = (text: string) => <p role="alert" className="text-sm text-destructive">{text}</p>

  return (
    <div ref={root} className="@container/form flex flex-col gap-10">
      {sections.map((section, i) => (
        <section key={section.key ?? i} data-flip={section.key} data-step={i} className={cn("flex flex-col gap-3", drag?.kind === "step" && drag.from[0] === i && "opacity-40")}>
          {at("step", i)}
          <div className="flex items-center gap-1 px-4">
            <h2 className="flex-1 font-medium text-muted-foreground">{labels.step(i + 1, sections.length)}</h2>
            {sections.length > 1 && grip("step", i, 0)}
            {tool(labels.up, <ArrowUpIcon />, () => onChange(moved(sections, i, i - 1)), i === 0)}
            {tool(labels.down, <ArrowDownIcon />, () => onChange(moved(sections, i, i + 1)), i === sections.length - 1)}
            {tool(labels.duplicate, <CopyIcon />, () => onChange([...sections.slice(0, i + 1), props.clone(section), ...sections.slice(i + 1)]), sections.length >= limits.sections)}
            {tool(labels.remove, <TrashIcon />, () => (section.questions.length ? setRemoving(i) : onChange(sections.filter((_, n) => n !== i))))}
          </div>

          <div className={cn(CARD, "flex flex-col gap-2 border-t-4 border-primary p-4")}>
            <Input aria-label={labels.stepTitle} placeholder={labels.stepTitle} value={section.title} maxLength={limits.title} onChange={(e) => setSection(i, { title: e.target.value })} className={cn(FIELD, "h-11 text-lg font-medium md:text-lg")} aria-invalid={props.showErrors && !section.title.trim() ? true : undefined} />
            <Input aria-label={labels.stepDescription} placeholder={labels.stepDescription} value={section.description} maxLength={limits.description} onChange={(e) => setSection(i, { description: e.target.value })} className={FIELD} />
          </div>

          {section.questions.map((q, j) => {
            const hasChoices = choiceTypes.includes(q.type)
            return (
              <div key={q.key ?? j} data-flip={q.key} data-q={`${i}-${j}`} className="flex flex-col gap-3">
                {at("question", i, j)}
                <div className={cn(CARD, "flex flex-col gap-2 p-4 pt-2 transition-shadow focus-within:shadow-md", drag?.kind === "question" && drag.from[0] === i && drag.from[1] === j && "opacity-40")}>
                  <div className="-my-0.5 flex justify-center">{grip("question", i, j)}</div>
                  <div className="flex flex-col gap-2 @min-[520px]/form:flex-row">
                    <Input aria-label={labels.question} placeholder={labels.question} value={q.label} maxLength={limits.label} onChange={(e) => setQuestion(i, j, { label: e.target.value })} className={cn(FIELD, "flex-1 font-medium")} aria-invalid={props.showErrors && !q.label.trim() ? true : undefined} />
                    <Select value={q.type} onValueChange={(type) => setQuestion(i, j, { type, choices: choiceTypes.includes(type) && q.choices.length < 2 ? ["", ""] : q.choices })}>
                      <SelectTrigger aria-label={labels.type} className="h-10! w-full @min-[520px]/form:w-48">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {props.types.map((o) => (
                          <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <Input aria-label={labels.help} placeholder={labels.help} value={q.help} maxLength={limits.help} onChange={(e) => setQuestion(i, j, { help: e.target.value })} className="h-9 border-transparent bg-transparent px-3.5 text-muted-foreground shadow-none hover:bg-background focus-visible:bg-background" />
                  {props.showErrors && !q.label.trim() && error(labels.labelError)}
                  {hasChoices && (
                    <div className="flex flex-col gap-2 pl-1">
                      {q.choices.map((choice, c) => (
                        <div key={c} className="flex items-center gap-2 animate-in fade-in-0 motion-reduce:animate-none">
                          <span aria-hidden className={cn("size-4 shrink-0 border-2 border-foreground/25", q.type === "multiple" ? "rounded-sm" : "rounded-full")} />
                          <Input aria-label={labels.choice(c + 1)} placeholder={labels.choice(c + 1)} value={choice} maxLength={limits.choice} onChange={(e) => setQuestion(i, j, { choices: q.choices.map((v, n) => (n === c ? e.target.value : v)) })} className={cn(FIELD, "h-9")} />
                          {tool(labels.removeChoice, <CloseIcon />, () => setQuestion(i, j, { choices: q.choices.filter((_, n) => n !== c) }), q.choices.length <= 2)}
                        </div>
                      ))}
                      {q.choices.length < limits.choices && (
                        <Button type="button" variant="ghost" size="sm" className="self-start text-primary" onClick={() => setQuestion(i, j, { choices: [...q.choices, ""] })}>
                          <AddIcon data-icon="inline-start" />
                          {labels.addChoice}
                        </Button>
                      )}
                      {props.showErrors && q.choices.filter((c) => c.trim()).length < 2 && error(labels.choicesError)}
                    </div>
                  )}
                  {q.type === props.scaleType && (
                    <div className="flex items-center gap-2 pl-1">
                      {[1, 2, 3, 4, 5].map((n) => (
                        <span key={n} aria-hidden className="flex size-9 items-center justify-center rounded-full border text-muted-foreground">{n}</span>
                      ))}
                      <span className="ml-1 text-sm text-muted-foreground">{labels.scaleNote}</span>
                    </div>
                  )}
                  <div className="mt-1 flex items-center justify-end gap-1 border-t pt-2">
                    <label className="mr-auto flex items-center gap-2 pl-1 text-sm">
                      <Switch checked={q.required} onCheckedChange={(required) => setQuestion(i, j, { required })} />
                      {labels.required}
                    </label>
                    {tool(labels.up, <ArrowUpIcon />, () => setSection(i, { questions: moved(section.questions, j, j - 1) }), j === 0)}
                    {tool(labels.down, <ArrowDownIcon />, () => setSection(i, { questions: moved(section.questions, j, j + 1) }), j === section.questions.length - 1)}
                    {tool(labels.duplicate, <CopyIcon />, () => setSection(i, { questions: [...section.questions.slice(0, j + 1), props.clone(q), ...section.questions.slice(j + 1)] }), section.questions.length >= limits.questions)}
                    {tool(labels.remove, <TrashIcon />, () => setSection(i, { questions: section.questions.filter((_, n) => n !== j) }))}
                  </div>
                </div>
              </div>
            )
          })}
          {at("question", i, section.questions.length)}
          {section.questions.length < limits.questions && (
            <Button type="button" variant="ghost" className="self-center text-primary" onClick={() => setSection(i, { questions: [...section.questions, props.newQuestion()] })}>
              <AddIcon data-icon="inline-start" />
              {labels.addQuestion}
            </Button>
          )}
        </section>
      ))}
      {at("step", sections.length)}
      {sections.length < limits.sections && (
        <Button type="button" variant="outline" className="self-center" onClick={() => onChange([...sections, props.newSection()])}>
          <AddIcon data-icon="inline-start" />
          {labels.addStep}
        </Button>
      )}
      <ConfirmDialog
        open={removing !== null}
        onOpenChange={(open) => !open && setRemoving(null)}
        title={labels.removeStepTitle}
        description={labels.removeStepDescription}
        action={labels.remove}
        onConfirm={() => {
          onChange(sections.filter((_, n) => n !== removing))
          setRemoving(null)
        }}
      />
    </div>
  )
}
