import { useState } from "react"

import { Action, DockItem, EditorDock, EditorPage, EditorPanel, EditorStage, EditorTools, EmptyState, Section, Segmented, PickGrid, Reveal, StepCard, Steps, SwatchRow, SwitchRow, TextRow } from "@/components/kit"
import { ComputerIcon, DeleteIcon, ExternalIcon, MessageIcon, ImageIcon, PhoneIcon, SendIcon, TextIcon, UndoIcon } from "@/components/kit/icons"

export function DocumentSample() {
  const [screen, setScreen] = useState<"computer" | "phone">("computer")
  const [mode, setMode] = useState<"edit" | "try">("edit")
  const [open, setOpen] = useState(false)
  const [label, setLabel] = useState("J'accepte")
  const [off, setOff] = useState(false)
  const [color, setColor] = useState("green")
  const [link, setLink] = useState(false)
  const [warn, setWarn] = useState(false)
  const [text, setText] = useState("Vous quittez le serveur.")
  return (
    <EditorPage
      title="Règlement"
      back={{ label: "Messages", onClick: () => {} }}
      primary={{ label: "Envoyer", icon: SendIcon, onClick: () => {} }}
      mode={
        <Segmented
          label="Affichage"
          value={mode}
          onChange={setMode}
          options={[
            { value: "edit", label: "Modifier" },
            { value: "try", label: "Essayer" },
          ]}
        />
      }
      tools={
        <EditorTools>
          <Action iconOnly icon={UndoIcon} label="Annuler la modification" onClick={() => {}} />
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
              <SwatchRow
                label="Couleur"
                value={color}
                onChange={setColor}
                options={[
                  { value: "blue", label: "Bleu", color: "#5865f2" },
                  { value: "green", label: "Vert", color: "#008545" },
                ]}
              />
              <SwitchRow label="Désactivé" value={off} onChange={setOff} />
            </Section>
            {link && (
              <Steps title="Quand on clique">
                <StepCard icon={ExternalIcon} title="Ouvrir un lien" removeLabel="Retirer" onRemove={() => setLink(false)}>
                  <SwitchRow label="Prévenir avant" value={warn} onChange={setWarn} />
                  <Reveal open={warn}>
                    <TextRow label="Avertissement" value={text} onChange={setText} />
                  </Reveal>
                </StepCard>
              </Steps>
            )}
            {!link && (
              <PickGrid
                title="Quand on clique"
                options={[
                  { icon: ExternalIcon, label: "Ouvrir un lien", onClick: () => setLink(true) },
                  { icon: MessageIcon, label: "Répondre", onClick: () => {} },
                ]}
              />
            )}
          </EditorPanel>
        )
      }
      panelOpen={open}
      onPanelClose={() => setOpen(false)}
    >
      <EditorStage
        narrow={screen === "phone"}
        dock={
          mode === "edit" && (
            <EditorDock label="Éléments à ajouter">
              <DockItem icon={TextIcon} label="Texte" title="Texte" hint="Titres, listes, liens" onClick={() => {}} />
              <DockItem icon={ImageIcon} label="Images" title="Images" hint="De 1 à 10 images" onClick={() => {}} />
            </EditorDock>
          )
        }
      >
        <EmptyState icon={MessageIcon} title="Règlement" description="Respectez les autres membres." action={<Action label={label || "Bouton"} disabled={off} onClick={() => setOpen(true)} />} />
      </EditorStage>
    </EditorPage>
  )
}
