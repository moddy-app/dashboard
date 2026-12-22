import { useState } from "react"

import {
  Action,
  CatalogCard,
  CatalogGrid,
  CatalogPage,
  Comment,
  Composer,
  Detail,
  DetailSection,
  EmptyState,
  ListGroup,
  ListPage,
  ListRow,
  MoreMenu,
  Person,
  Property,
  SplitPage,
  SplitRow,
  Status,
  Tag,
  Timeline,
  TimelineEvent,
  type KitIcon,
  type Tone,
} from "@/components/kit"
import {
  AddIcon,
  BanIcon,
  CheckIcon,
  DurationIcon,
  FilterIcon,
  LogsIcon,
  MessageIcon,
  MuteIcon,
  OpenIcon,
  RobotIcon,
  SearchIcon,
  SettingsIcon,
  ShieldIcon,
  StarIcon,
  TicketIcon,
  UserAddIcon,
  WarningIcon,
  WelcomeIcon,
} from "@/components/kit/icons"

const TICKETS = [
  { ref: "0148", title: "Impossible de lier mon compte", by: "pixelle", cat: "Aide générale", staff: null, at: "12 min" },
  { ref: "0147", title: "Signalement dans #vocal", by: "oriane", cat: "Signalement", staff: null, at: "1 h" },
  { ref: "0145", title: "Question sur les rôles", by: "marius_", cat: "Aide générale", staff: "nox", at: "3 h" },
  { ref: "0143", title: "Demande de partenariat", by: "studio.k", cat: "Aide générale", staff: "sarah", at: "6 h" },
  { ref: "0141", title: "Compte volé", by: "tomfoo", cat: "Signalement", staff: "sarah", at: "1 j" },
  { ref: "0138", title: "Accès au salon bêta", by: "kiwi_dev", cat: "Aide générale", staff: "nox", at: "2 j" },
]

/** Données réelles : pleine largeur, sans carte, et un simple lien vers la configuration. */
export function ListSample() {
  const [tab, setTab] = useState("open")
  const [query, setQuery] = useState("")
  const shown = TICKETS.filter((t) => `${t.ref} ${t.title} ${t.by}`.toLowerCase().includes(query.toLowerCase()))
  const groups = [
    { label: "À prendre en charge", rows: shown.filter((t) => !t.staff) },
    { label: "En cours", rows: shown.filter((t) => t.staff) },
  ].filter((g) => g.rows.length > 0)

  return (
    <ListPage
      title="Tickets"
      actions={<Action label="Configurer" icon={SettingsIcon} />}
      tabs={{
        value: tab,
        onChange: setTab,
        items: [
          { value: "open", label: "Ouverts", count: 6 },
          { value: "archives", label: "Archives" },
          { value: "ratings", label: "Avis" },
        ],
      }}
      search={{ value: query, onChange: setQuery, placeholder: "Rechercher un ticket" }}
      filters={<Action label="Filtrer" icon={FilterIcon} />}
    >
      {tab !== "open" || groups.length === 0 ? (
        <EmptyState
          icon={MessageIcon}
          title={tab === "open" ? "Aucun ticket trouvé" : "Rien ici pour le moment"}
          description={tab === "open" ? "Essayez un autre mot ou un numéro." : "Les tickets fermés apparaîtront ici."}
        />
      ) : (
        groups.map((g) => (
          <ListGroup key={g.label} label={g.label} count={g.rows.length}>
            {g.rows.map((t) => (
              <ListRow
                key={t.ref}
                reference={t.ref}
                title={t.title}
                cells={[<Person name={t.by} />, t.cat, t.staff ? <Person name={t.staff} /> : "Non attribué"]}
                meta={t.at}
                onOpen={() => undefined}
              />
            ))}
          </ListGroup>
        ))
      )}
    </ListPage>
  )
}

interface CaseSample {
  id: string
  title: string
  member: string
  action: string
  icon: KitIcon
  tone: Tone
  at: string
  duration: string
  open: boolean
  text: string
}

const CASES: CaseSample[] = [
  { id: "A7F2K9", title: "Spam massif de liens frauduleux", member: "lea.m", action: "Bannissement", icon: BanIcon, tone: "danger", at: "5 h", duration: "Permanent", open: true, text: "Vingt liens de faux cadeaux Nitro envoyés dans quatre salons en moins d'une minute. Le compte a été créé la veille." },
  { id: "B8G3L2", title: "Insultes répétées dans #discussion", member: "nox", action: "Silence", icon: MuteIcon, tone: "info", at: "1 j", duration: "24 heures", open: true, text: "Insultes envers deux membres après un premier rappel dans le salon." },
  { id: "E3K6P9", title: "Harcèlement", member: "pixelle", action: "Silence", icon: MuteIcon, tone: "info", at: "13 j", duration: "7 jours", open: true, text: "Messages privés insistants signalés par trois membres." },
  { id: "C1H4M7", title: "Publicité non sollicitée", member: "tomfoo", action: "Avertissement", icon: WarningIcon, tone: "warning", at: "3 j", duration: "Sans durée", open: false, text: "Lien d'invitation vers un autre serveur posté dans #présentations." },
  { id: "D2J5N8", title: "Hors sujet persistant malgré plusieurs rappels", member: "kiwi_dev", action: "Avertissement", icon: WarningIcon, tone: "warning", at: "8 j", duration: "Sans durée", open: false, text: "Hors sujet malgré plusieurs rappels de la modération." },
]

/** Dossiers : la liste reste visible pendant qu'on en lit un. */
export function SplitSample() {
  const [openId, setOpenId] = useState<string | null>("A7F2K9")
  const [draft, setDraft] = useState("")
  const [sent, setSent] = useState<string[]>([])
  const current = CASES.find((c) => c.id === openId)

  return (
    <SplitPage
      title="Modération"
      actions={
        <>
          <Action iconOnly label="Rechercher" icon={SearchIcon} />
          <Action iconOnly label="Filtrer" icon={FilterIcon} />
          <Action iconOnly label="Nouveau cas" icon={AddIcon} />
        </>
      }
      list={CASES.map((c) => (
        <SplitRow
          key={c.id}
          person={{ name: c.member }}
          title={c.title}
          description={`${c.member} · ${c.action}`}
          icon={<Tag icon={c.icon} tone={c.open ? c.tone : "neutral"} label="" />}
          meta={c.at}
          muted={!c.open}
          selected={c.id === openId}
          onOpen={() => setOpenId(c.id)}
        />
      ))}
      placeholder={<EmptyState icon={ShieldIcon} title="Aucun dossier ouvert" description="Choisissez un dossier dans la liste." />}
      onBack={() => setOpenId(null)}
      detail={
        current ? (
          <Detail
            title={current.title}
            description={current.text}
            actions={<MoreMenu items={[{ label: "Copier la référence", onSelect: () => undefined }]} />}
            properties={
              <>
                <Property label="Statut">
                  <Tag
                    icon={current.open ? OpenIcon : CheckIcon}
                    tone={current.open ? "success" : "neutral"}
                    label={current.open ? "Ouvert" : "Fermé"}
                  />
                </Property>
                <Property label="Mesure">
                  <Tag icon={current.icon} tone={current.tone} label={current.action} />
                  <Tag icon={DurationIcon} label={current.duration} />
                </Property>
                <Property label="Membre">
                  <Person name={current.member} />
                </Property>
                <Property label="Modérateur">
                  <Person name="sarah" />
                </Property>
                <Property label="Référence">{current.id}</Property>
              </>
            }
          >
            <DetailSection title="Activité">
              <Timeline>
                <TimelineEvent person={{ name: "sarah" }} meta={`il y a ${current.at}`}>
                  sarah a ouvert le dossier
                </TimelineEvent>
                <TimelineEvent icon={<Tag icon={current.icon} tone={current.tone} label="" />} meta={`il y a ${current.at}`}>
                  sarah a appliqué la mesure {`«\u00a0${current.action}\u00a0»`}
                </TimelineEvent>
                <Comment person={{ name: "nox" }} meta="il y a 2 h">
                  Vu avec l'équipe, on garde la mesure telle quelle.
                </Comment>
                <Comment person={{ name: "Jules" }} meta="il y a 1 h" own>
                  D'accord avec vous, je laisse le dossier ouvert jusqu'à demain.
                </Comment>
                {sent.map((text, i) => (
                  <Comment key={i} person={{ name: "Jules" }} meta="à l'instant" own>
                    {text}
                  </Comment>
                ))}
              </Timeline>
              <Composer
                value={draft}
                onChange={setDraft}
                placeholder="Laisser un commentaire"
                onSubmit={() => {
                  setSent((all) => [...all, draft.trim()])
                  setDraft("")
                }}
              />
            </DetailSection>
          </Detail>
        ) : null
      }
    />
  )
}

const MODULES: { title: string; items: { icon: KitIcon; title: string; description: string; tone: Tone; label: string }[] }[] = [
  {
    title: "Modération",
    items: [
      { icon: RobotIcon, title: "Automod", description: "Analyse les messages et les images.", tone: "warning", label: "Simulation" },
      { icon: ShieldIcon, title: "AltGuard", description: "Vérifie les nouveaux membres à l'entrée.", tone: "success", label: "Actif" },
      { icon: LogsIcon, title: "Logs", description: "Garde une trace de ce qui se passe.", tone: "success", label: "Actif" },
    ],
  },
  {
    title: "Communauté",
    items: [
      { icon: TicketIcon, title: "Tickets", description: "Ouvre un salon privé entre un membre et l'équipe.", tone: "success", label: "Actif" },
      { icon: WelcomeIcon, title: "Messages de bienvenue", description: "Accueille les nouveaux membres.", tone: "success", label: "Actif" },
      { icon: UserAddIcon, title: "Rôle automatique", description: "Donne des rôles à l'arrivée.", tone: "neutral", label: "En pause" },
      { icon: StarIcon, title: "Starboard", description: "Met en avant les meilleurs messages.", tone: "neutral", label: "Non configuré" },
    ],
  },
]

/** Catalogue : la seule page où l'on choisit parmi des cartes. */
export function CatalogSample() {
  return (
    <CatalogPage title="Modules" description="Tout ce que Moddy peut faire sur votre serveur.">
      {MODULES.map((group) => (
        <CatalogGrid key={group.title} title={group.title}>
          {group.items.map((m) => (
            <CatalogCard
              key={m.title}
              icon={m.icon}
              title={m.title}
              description={m.description}
              status={<Status tone={m.tone} label={m.label} />}
              to="#"
            />
          ))}
        </CatalogGrid>
      ))}
    </CatalogPage>
  )
}
