import { useState } from "react"

import { Action, EmptyState, FilterSelect, Notice, Section, SettingsPage, SwitchRow } from "@/components/kit"
import { AddIcon, WelcomeIcon } from "@/components/kit/icons"

/** États : ils sont portés par la page, un module n'a rien à dessiner. */
export function StatesSample() {
  const [state, setState] = useState("empty")
  return (
    <SettingsPage
      title="États"
      description="Vide, alerte, verrouillé, chargement et erreur."
      actions={
        <FilterSelect
          label="État"
          value={state}
          onChange={setState}
          options={[
            { value: "empty", label: "Vide" },
            { value: "notice", label: "Alerte" },
            { value: "locked", label: "Verrouillé" },
            { value: "loading", label: "Chargement" },
            { value: "error", label: "Erreur" },
          ]}
        />
      }
      loading={state === "loading"}
      error={state === "error" ? "Discord ne répond pas. Réessayez dans un instant." : null}
      onRetry={() => setState("empty")}
      locked={
        state === "locked"
          ? { title: "Module verrouillé", description: "Ce serveur est limité, la configuration ne peut pas être modifiée." }
          : null
      }
      notice={
        state === "notice" && (
          <Notice tone="warning" title="Il manque une permission">
            Moddy ne peut pas gérer les rôles de ce serveur. Donnez-lui la permission dans Discord.
          </Notice>
        )
      }
    >
      <Section title="Messages">
        {state === "empty" ? (
          <EmptyState
            icon={WelcomeIcon}
            title="Aucun message"
            description="Ajoutez un message pour accueillir vos membres."
            action={<Action label="Ajouter un message" icon={AddIcon} />}
          />
        ) : (
          <SwitchRow label="Envoyer un message" description="À chaque arrivée" value onChange={() => undefined} />
        )}
      </Section>
    </SettingsPage>
  )
}
