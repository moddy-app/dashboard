import { useState } from "react"

import { Action, ActionRow, ChoiceRow, ModalFields, SettingsWindow, ShortcutRow, SwitchRow } from "@/components/kit"
import { KeyboardIcon, PaletteIcon, UserIcon } from "@/components/kit/icons"

export function WindowSample({ onClose }: { onClose: () => void }) {
  const [section, setSection] = useState<string | null>(null)
  const [theme, setTheme] = useState("auto")
  const [motion, setMotion] = useState(false)
  return (
    <SettingsWindow
      title="Paramètres"
      sections={[
        { id: "account", label: "Compte", icon: UserIcon },
        { id: "look", label: "Apparence", icon: PaletteIcon },
        { id: "keys", label: "Raccourcis clavier", icon: KeyboardIcon },
      ]}
      current={section}
      onCurrentChange={setSection}
      onClose={onClose}
    >
      {(id) => (
        <ModalFields title={id === "account" ? "Votre compte" : undefined} note={id === "account" ? "1 sur 3" : undefined}>
          {id === "account" && (
            <ActionRow label="Jules" description="@jules" image={null}>
              <Action label="Copier l'identifiant" onClick={() => {}} />
            </ActionRow>
          )}
          {id === "look" && (
            <>
              <ChoiceRow
                label="Thème"
                value={theme}
                onChange={setTheme}
                options={[
                  { value: "auto", label: "Automatique" },
                  { value: "light", label: "Clair" },
                  { value: "dark", label: "Sombre" },
                ]}
              />
              <SwitchRow label="Réduire les animations" value={motion} onChange={setMotion} />
            </>
          )}
          {id === "keys" && <ShortcutRow label="Rechercher" keys={["Ctrl", "K"]} />}
        </ModalFields>
      )}
    </SettingsWindow>
  )
}
