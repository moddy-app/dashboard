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
  Figures,
  FilterMenu,
  FilterSelect,
  FilterTags,
  ListGroup,
  ListPage,
  ListRow,
  MoreMenu,
  Person,
  Property,
  QuoteCard,
  AnswerCard,
  RecordCard,
  RecordRow,
  SelectRow,
  SplitPage,
  SplitRow,
  Status,
  Tag,
  Timeline,
  TimelineEvent,
  type KitIcon,
  type Tone,
  LauncherGrid,
  LauncherPage,
  LauncherTile,
  ReaderPage,
  LinkRow,
  Section,
  SettingsPage,
  Standing,
  Tile,
  Tiles,
} from "@/components/kit"
import { CrownIcon, DownloadIcon,
  AddIcon,
  BanIcon,
  CheckIcon,
  LogsIcon,
  MessageIcon,
  MuteIcon,
  OpenIcon,
  RobotIcon,
  SettingsIcon,
  ShieldIcon,
  StarIcon,
  TicketIcon,
  UserAddIcon,
  WarningIcon,
  WelcomeIcon } from "@/components/kit/icons"

const TICKETS = [
  { ref: "0148", title: "Impossible de lier mon compte", by: "pixelle", dm: true, cat: "Aide générale", staff: null, at: "12 min" },
  { ref: "0147", title: "Signalement dans #vocal", by: "oriane", cat: "Signalement", staff: null, at: "1 h" },
  { ref: "0145", title: "Question sur les rôles", by: "marius_", cat: "Aide générale", staff: "nox", at: "3 h" },
  { ref: "0143", title: "Demande de partenariat", by: "studio.k", cat: "Aide générale", staff: "sarah", at: "6 h" },
  { ref: "0141", title: "Compte volé", by: "tomfoo", cat: "Signalement", staff: "sarah", at: "1 j" },
  { ref: "0138", title: "Accès au salon bêta", by: "kiwi_dev", cat: "Aide générale", staff: "nox", at: "2 j" },
]

/** Données réelles : pleine largeur, sans carte, et un simple lien vers la configuration. */
export function ListSample() {
  const [state, setState] = useState("open")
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
      search={{ value: query, onChange: setQuery, placeholder: "Rechercher un ticket" }}
      filters={
        <FilterSelect
          label="État"
          value={state}
          onChange={setState}
          options={[
            { value: "open", label: "Tickets ouverts" },
            { value: "closed", label: "Tickets fermés" },
          ]}
        />
      }
    >
      <Figures
        items={[
          { label: "Ouverts", value: "6" },
          { label: "Première réponse", value: "14 min" },
          { label: "Satisfaction", value: "92 %" },
        ]}
      />
      {state !== "open" || groups.length === 0 ? (
        <EmptyState
          icon={MessageIcon}
          title={state === "open" ? "Aucun ticket trouvé" : "Rien ici pour le moment"}
          description={state === "open" ? "Essayez un autre mot ou un numéro." : "Les tickets fermés apparaîtront ici."}
        />
      ) : (
        groups.map((g) => (
          <ListGroup key={g.label} label={g.label} count={g.rows.length}>
            {g.rows.map((t) => (
              <ListRow
                key={t.ref}
                reference={t.ref}
                title={t.title}
                tag={t.dm && <Status label="MP" />}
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
  const [query, setQuery] = useState("")
  const [status, setStatus] = useState("all")
  const current = CASES.find((c) => c.id === openId)
  const shown = CASES.filter(
    (c) => `${c.title} ${c.member} ${c.id}`.toLowerCase().includes(query.toLowerCase()) && (status === "all" || c.open === (status === "open"))
  )
  const options = [
    { value: "all", label: "Tous" },
    { value: "open", label: "Ouvert" },
    { value: "closed", label: "Fermé" },
  ]

  return (
    <SplitPage
      title="Modération"
      actions={<Action iconOnly label="Nouveau dossier" icon={AddIcon} />}
      search={{ value: query, onChange: setQuery, placeholder: "Rechercher" }}
      filter={
        <FilterMenu label="Filtrer" active={status !== "all"}>
          <SelectRow label="Statut" value={status} onChange={setStatus} options={options} />
        </FilterMenu>
      }
      toolbar={
        <FilterTags
          items={status === "all" ? [] : [{ label: options.find((o) => o.value === status)?.label ?? "", onRemove: () => setStatus("all") }]}
        />
      }
      list={shown.map((c) => (
        <SplitRow
          key={c.id}
          person={{ name: c.member }}
          title={c.title}
          description={`${c.member} · ${c.action}`}
          icon={{ icon: c.icon, tone: c.open ? c.tone : "neutral", label: c.action }}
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
            <DetailSection title="Mesures" action={<Action label="Ajouter" icon={AddIcon} />}>
              <RecordCard>
                <RecordRow
                  icon={current.icon}
                  tone={current.tone}
                  label={current.action}
                  meta={current.duration}
                  muted={!current.open}
                  action={current.open ? { label: "Lever", onClick: () => undefined } : undefined}
                />
              </RecordCard>
            </DetailSection>
            <DetailSection title="Formulaire">
              <AnswerCard
                items={[{ question: "Pourquoi revenir sur cette sanction ?", answer: "Mon compte avait été volé, je l'ai récupéré." }]}
              />
            </DetailSection>
            <DetailSection title="Preuves">
              <QuoteCard
                person={{ name: current.member }}
                meta={`il y a ${current.at}`}
                emptyText="Message sans texte"
                text="Vous avez vu ? Il en reste cinq, dépêchez-vous."
                details={[{ label: "Salon", value: "#discussion" }]}
                source="Ajoutée par sarah"
                link={{ label: "Voir sur Discord", href: "https://discord.com" }}
              />
            </DetailSection>
            <DetailSection title="Activité">
              <Timeline>
                <TimelineEvent person={{ name: "sarah" }} meta={`il y a ${current.at}`}>
                  sarah a ouvert le dossier
                </TimelineEvent>
                <TimelineEvent icon={current.icon} tone={current.tone} meta={`il y a ${current.at}`}>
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
      <Tiles title="Modèles de message">
        <Tile icon={AddIcon} title="Message vide" description="Partir de zéro." onOpen={() => {}} />
        <Tile
          title="Règlement"
          tag="Modifié"
          description="#règlement"
          preview={<EmptyState icon={AddIcon} title="Règlement" description="Le document, en petit." />}
          onOpen={() => {}}
          menu={[{ label: "Dupliquer", icon: AddIcon, onSelect: () => {} }]}
        />
      </Tiles>
    </CatalogPage>
  )
}

/** Page d'arrivée : qui l'on est, puis où l'on va. */
export function LauncherSample() {
  const [query, setQuery] = useState("")
  const servers = ["Café des Devs", "Studio Pixel", "Club de lecture", "Les Randonneurs", "Atelier photo"]
  return (
    <LauncherPage
      person={{ name: "Jules" }}
      title="Bonjour Jules"
      description="Quel serveur voulez-vous gérer ?"
      refresh={{ label: "Actualiser la liste", onClick: () => undefined, pending: false }}
      search={{ value: query, onChange: setQuery, placeholder: "Rechercher un serveur", onSubmit: () => undefined }}
    >
      <LauncherGrid>
        {servers
          .filter((name) => name.toLowerCase().includes(query.toLowerCase()))
          .map((name, i) => (
            <LauncherTile key={name} title={name} tag={i === 0 && <Tag icon={CrownIcon} label="Moddy Max" />} onOpen={() => undefined} />
          ))}
      </LauncherGrid>
    </LauncherPage>
  )
}

/** Où l'on en est sur une échelle : état du compte. */
export function StandingSample() {
  return (
    <SettingsPage title="Situation" description="Une phrase, puis sa place sur une échelle courte.">
      <Standing
        title="Votre compte est en règle"
        description="Rien ne vous est reproché, vous avez accès à tout Moddy."
        steps={["Tout va bien", "Avertissement", "Limité", "Suspendu"]}
        current={0}
        tone="success"
      />
      <Standing
        title="Votre accès est limité"
        description="Moddy continue de fonctionner sur vos serveurs."
        steps={["Tout va bien", "Avertissement", "Limité", "Suspendu"]}
        current={2}
        tone="warning"
      />
      <Section>
        <LinkRow label="Conditions d'utilisation" href="https://moddy.app/terms" />
      </Section>
    </SettingsPage>
  )
}

/** Lecture d'un document hors du cadre : l'archive d'un ticket. */
export function ReaderSample() {
  const [query, setQuery] = useState("")
  return (
    <ReaderPage
      title="Ticket #42"
      description="Support · 12 messages"
      back={{ label: "Retour", onClick: () => undefined }}
      search={{ value: query, onChange: setQuery, placeholder: "Rechercher dans la conversation" }}
      actions={<Action icon={DownloadIcon} iconOnly label="Télécharger" onClick={() => undefined} />}
      properties={{
        title: "Détails du ticket",
        content: (
          <>
            <Property label="Auteur du ticket">
              <Person name="sinalys" />
            </Property>
            <Property label="Durée">2 h 10 min</Property>
          </>
        ),
      }}
    >
      {null}
    </ReaderPage>
  )
}
