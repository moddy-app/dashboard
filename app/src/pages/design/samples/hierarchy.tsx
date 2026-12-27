import { useState } from "react"

import { HierarchyView } from "@/components/staff/hierarchy-views"
import { normalizeStaffConfig } from "@/lib/staff"

const g = (id: string) => ({ id, role_id: id })

const START = normalizeStaffConfig({
  poles: [{ id: "p1", name: "Modération", color: 0x22a566 }],
  ladders: [
    { id: "l1", grades: [g("g1")] },
    { id: "l2", pole_id: "p1", manager_grade_id: "g1", grades: [g("g2")] },
    { id: "l3", pole_id: "p1", manager_grade_id: "g2", grades: [g("g3"), g("g4")] },
  ],
})

/** Carte mentale de l'équipe. Sans serveur, les rôles sont inconnus. */
export function HierarchySample() {
  const [config, setConfig] = useState(START)
  return <HierarchyView config={config} onChange={setConfig} form={undefined} notice={undefined} back={undefined} />
}
