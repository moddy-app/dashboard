import { useState } from "react"

import { Action, EditorFrame, EditorPage, EditorPanel, EditorTools, EmptyState, Section, Segmented, SwitchRow, TextRow } from "@/components/kit"
import { ComputerIcon, DeleteIcon, MessageIcon, PhoneIcon, SendIcon, UndoIcon } from "@/components/kit/icons"

export function DocumentSample() {
  const [screen, setScreen] = useState<"computer" | "phone">("computer")
  const [mode, setMode] = useState<"edit" | "try">("edit")
  const [open, setOpen] = useState(false)
  const [label, setLabel] = useState("J'accepte")
  const [off, setOff] = useState(false)
  return (
    <EditorPage
      title="Règlement"
      back={{ label: "Messages", onClick: () => {} }}
      primary={{ label: "Envoyer", icon: SendIcon, onClick: () => {} }}
      toolbar={
        <>
          <EditorTools>
            <Segmented
              label="Affichage"
              value={mode}
              onChange={setMode}
              options={[
                { value: "edit", label: "Modifier" },
                { value: "try", label: "Essayer" },
              ]}
            />
            <Action iconOnly icon={UndoIcon} label="Annuler la modification" onClick={() => {}} />
          </EditorTools>
          <EditorTools>
            <Segmented
              label="Écran"
              value={screen}
              onChange={setScreen}
              options={[
                { value: "computer", label: "Ordinateur", icon: ComputerIcon },
                { value: "phone", label: "Téléphone", icon: PhoneIcon },
              ]}
            />
          </EditorTools>
        </>
      }
      panel={
        mode === "edit" && (
          <EditorPanel
            title="Bouton"
            back={{ label: "Boutons", onClick: () => setOpen(false) }}
            actions={<Action iconOnly icon={DeleteIcon} label="Supprimer" onClick={() => {}} />}
          >
            <Section>
              <TextRow label="Texte" value={label} onChange={setLabel} />
              <SwitchRow label="Désactivé" value={off} onChange={setOff} />
            </Section>
          </EditorPanel>
        )
      }
      panelOpen={open}
      onPanelClose={() => setOpen(false)}
    >
      <EditorFrame narrow={screen === "phone"}>
        <EmptyState icon={MessageIcon} title="Règlement" description="Respectez les autres membres." action={<Action label={label || "Bouton"} disabled={off} onClick={() => setOpen(true)} />} />
      </EditorFrame>
    </EditorPage>
  )
}
