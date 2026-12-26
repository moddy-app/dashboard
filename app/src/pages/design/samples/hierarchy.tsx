import { useState } from "react"

import { Hierarchy, SettingsPage, type HierarchyLadder } from "@/components/kit"

const grade = (id: string, name: string, color: string, count: number) => ({ id, name, color, count })

const START: HierarchyLadder[] = [
  { id: "l1", poleId: null, managerId: null, grades: [grade("g1", "Fondateur", "#e67e22", 1)] },
  { id: "l2", poleId: "p1", managerId: "g1", grades: [grade("g2", "Responsable", "#2ecc71", 1)] },
  { id: "l3", poleId: "p1", managerId: "g2", grades: [grade("g3", "Modérateur", "#3498db", 3), grade("g4", "Modérateur test", "#9b59b6", 2)] },
]

/** Organigramme : poser sur un grade le place sous lui. Données fictives. */
export function HierarchySample() {
  const [ladders, setLadders] = useState(START)
  const all = ladders.flatMap((l) => l.grades)
  const move = (id: string, target: string) => {
    const moved = all.find((g) => g.id === id)
    if (!moved || id === "g1") return
    setLadders((list) => [
      ...list.map((l) => ({ ...l, grades: l.grades.filter((g) => g.id !== id) })).filter((l) => l.grades.length),
      { id: `l-${id}`, poleId: "p1", managerId: target, grades: [moved] },
    ])
  }
  return (
    <SettingsPage title="Hiérarchie" description="Qui gère qui, et la progression des grades." width="wide">
      <Hierarchy
        poles={[{ id: "p1", name: "Modération", color: "#22a566", note: "6 membres" }]}
        ladders={ladders}
        labels={{
          menu: (name) => `Actions pour ${name}`,
          members: "Membres",
          editPole: (name) => `Modifier le pôle ${name}`,
          emptyPole: "Glissez un grade ici",
          nowhere: "Déposez sur un grade",
          drop: { child: (n) => `Géré par ${n}`, above: (n) => `Juste au-dessus de ${n}`, below: (n) => `Juste en dessous de ${n}` },
          dropPole: (n) => `Dans le pôle ${n}`,
        }}
        canDrop={(a, b) => a !== b && a !== "g1"}
        onDrop={move}
        onDropPole={() => {}}
        onOpen={() => {}}
        onEditPole={() => {}}
        menu={() => [{ label: "Voir le grade" }]}
      />
    </SettingsPage>
  )
}
