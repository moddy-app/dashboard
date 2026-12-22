import { useState } from "react"

import {
  Action,
  ChannelRow,
  ColorRow,
  DangerRow,
  ItemRow,
  LinkRow,
  MessageRow,
  MoreMenu,
  PreviewRow,
  Section,
  SettingsPage,
  Status,
} from "@/components/kit"
import { AddIcon, WelcomeIcon } from "@/components/kit/icons"

const START = [
  { id: "a", title: "# bienvenue", text: "Bienvenue sur Café des Devs ! Heureux de vous accueillir parmi nous.", on: true },
  { id: "b", title: "# discussion", text: "@Jules vient de nous rejoindre, dites-lui bonjour.", on: false },
]

/** Collection : une carte de lignes ; ouvrir une ligne mène à sa page d'édition. */
export function CollectionSample({ onOpen }: { onOpen: () => void }) {
  const [items, setItems] = useState(START)
  return (
    <SettingsPage
      title="Messages de bienvenue"
      description="Accueillez les nouveaux membres dans vos salons."
      status={<Status tone="success" label="Actif" />}
      actions={<MoreMenu items={[{ label: "Mettre en pause", onSelect: () => undefined }]} />}
    >
      <Section title="Messages" description="2 sur 5" action={<Action label="Ajouter" icon={AddIcon} onClick={onOpen} />}>
        {items.map((item) => (
          <ItemRow
            key={item.id}
            icon={WelcomeIcon}
            title={item.title}
            description={item.text}
            enabled={item.on}
            onEnabledChange={(on) => setItems((all) => all.map((i) => (i.id === item.id ? { ...i, on } : i)))}
            onOpen={onOpen}
          />
        ))}
      </Section>
    </SettingsPage>
  )
}

const TEXT = "Bienvenue sur {server} !\nHeureux de vous accueillir {user}, vous êtes notre {member_count}e membre."

/** Édition d'un élément : même page, mêmes sections, avec un texte long et son aperçu. */
export function EditorSample() {
  const [saved, setSaved] = useState(TEXT)
  const [text, setText] = useState(TEXT)
  const [channel, setChannel] = useState<string | null>("12")
  const [color, setColor] = useState<string | null>("#5865F2")
  return (
    <SettingsPage
      title="# bienvenue"
      status={<Status tone="success" label="Actif" />}
      form={{ dirty: text !== saved, onSave: () => setSaved(text), onDiscard: () => setText(saved) }}
    >
      <Section>
        <ChannelRow label="Salon" value={channel} onChange={setChannel} />
        <ColorRow label="Couleur" description="Barre à gauche du message" value={color} onChange={setColor} />
        <LinkRow label="Boutons" description="Affichés sous le message" value="Aucun" />
      </Section>
      <Section title="Contenu">
        <MessageRow label="Message" value={text} onChange={setText} maxLength={2000} />
      </Section>
      <Section title="Aperçu">
        <PreviewRow>
          {text.replace("{server}", "Café des Devs").replace("{user}", "@Jules").replace("{member_count}", "15240")}
        </PreviewRow>
      </Section>
      <Section title="Suppression">
        <DangerRow
          label="Supprimer ce message"
          action="Supprimer"
          confirm={{ title: "Supprimer ce message ?", description: "Il ne sera plus envoyé aux nouveaux membres." }}
          onConfirm={() => undefined}
        />
      </Section>
    </SettingsPage>
  )
}
