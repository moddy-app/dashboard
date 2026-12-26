import { useTranslation } from "react-i18next"

import {
  ChannelRow,
  ChoiceRow,
  ColorRow,
  DangerRow,
  DiscordMessageRow,
  ImageRow,
  LinkRow,
  PreviewRow,
  Section,
  SettingsPage,
  SwitchRow,
  TextRow,
  type KitBack,
} from "@/components/kit"
import type { Welcome } from "@/components/welcome/use-welcome"
import { useWelcomeEditor, type WelcomeEditor } from "@/components/welcome/use-welcome-editor"
import { WelcomeImagePreview, WelcomePreview } from "@/components/welcome/welcome-image-preview"
import { useGuildContext } from "@/contexts/GuildContext"
import { hexToInt } from "@/lib/color"
import { WELCOME_MESSAGE_MAX, WELCOME_PLACEHOLDERS, accentToHex, type WelcomeEntry, type WelcomeKind } from "@/lib/welcome"
import {
  WELCOME_IMAGE_SIZE,
  WELCOME_IMAGE_STYLES,
  WELCOME_IMAGE_SWATCHES,
  WELCOME_IMAGE_TEXT_MAX,
  WELCOME_IMAGE_TYPES,
  imageBackground,
  imageColor,
  withBackground,
  type ImageBackground,
} from "@/lib/welcome-image"

const K = "modules.welcome_channel"
const BACKGROUNDS: ImageBackground[] = ["color", "avatar", "image"]

interface MessageEditorProps {
  kind: WelcomeKind
  /** `null` = nouveau message. */
  source: WelcomeEntry | null
  welcome: Welcome
  view: string | null
  goTo: (place: "home" | "message" | "image", id?: string) => void
}

/** Un message de bienvenue : sa page, et celle de son image. Un seul brouillon pour les deux. */
export function MessageEditor({ kind, source, welcome, view, goTo }: MessageEditorProps) {
  const { t } = useTranslation()
  const { selectedGuildId, channels } = useGuildContext()
  const editor = useWelcomeEditor({ kind, source, welcome, goTo })
  const { draft, patch, errors, form } = editor

  const channel = channels.find((c) => String(c.id) === source?.channel_id)?.name ?? source?.channel_id
  const title = kind === "dm" ? t(`${K}.dmTitle`) : source ? `# ${channel}` : t(`${K}.addTitle`)
  const home: KitBack = { label: t(`${K}.name`), onClick: () => goTo("home") }

  if (kind === "channel" && view === "image") {
    return (
      <ImageView editor={editor} back={{ label: title, onClick: () => goTo("message"), parent: home }} editing={!!source} />
    )
  }

  const duplicate = welcome.entries.channel.some((m) => m.id !== source?.id && m.channel_id === draft.channel_id)
  return (
    <SettingsPage
      title={title}
      back={home}
      primary={source ? undefined : { label: t(`${K}.add`), onClick: () => void editor.save(), pending: editor.saving }}
      form={source ? form : undefined}
    >
      <Section>
        {kind === "channel" && (
          <ChannelRow
            label={t(`${K}.channel`)}
            description={duplicate ? t(`${K}.duplicateChannelHint`) : undefined}
            error={errors.channel}
            value={draft.channel_id}
            onChange={(channel_id) => patch({ channel_id })}
            placeholder={t("modules.selectChannel")}
          />
        )}
        <DiscordMessageRow
          label={t(`${K}.message`)}
          description={t(`${K}.placeholdersHint`)}
          error={errors.message}
          value={draft.message}
          onChange={(message) => patch({ message })}
          placeholder={t(`${K}.messagePlaceholder`)}
          maxLength={WELCOME_MESSAGE_MAX}
          variables={[...WELCOME_PLACEHOLDERS]}
          guildId={selectedGuildId ?? undefined}
        />
        <ColorRow
          label={t(`${K}.accentColor`)}
          value={draft.accent_color}
          onChange={(accent_color) => patch({ accent_color })}
          defaultColor={accentToHex(null)}
        />
        {kind === "channel" && (
          <LinkRow
            label={t(`${K}.image.title`)}
            description={t(`${K}.image.description`)}
            value={draft.image.enabled ? t(`${K}.image.styles.${draft.image.style}`) : t(`${K}.image.none`)}
            error={errors.picture}
            onClick={() => goTo("image")}
          />
        )}
      </Section>
      <Section title={t(`${K}.preview`)}>
        <PreviewRow accent={draft.accent_color ?? accentToHex(null)}>
          <WelcomePreview
            message={draft.message}
            image={kind === "channel" ? draft.image : null}
            picture={editor.picture.url}
          />
        </PreviewRow>
      </Section>
      {source && (
        <Section>
          <DangerRow
            label={t(`${K}.deleteTitle`)}
            action={t(`${K}.delete`)}
            confirm={{ title: t(`${K}.confirmDeleteTitle`), description: t(`${K}.confirmDeleteDescription`) }}
            onConfirm={editor.remove}
          />
        </Section>
      )}
    </SettingsPage>
  )
}

function ImageView({ editor, back, editing }: { editor: WelcomeEditor; back: KitBack; editing: boolean }) {
  const { t } = useTranslation()
  const { draft, patch, patchImage, errors, picture, form } = editor
  const { image } = draft
  const background = imageBackground(image)

  return (
    <SettingsPage title={t(`${K}.image.title`)} back={back} form={editing ? form : undefined}>
      {image.enabled && <WelcomeImagePreview image={image} picture={picture.url} />}
      <Section>
        <SwitchRow
          label={t(`${K}.image.enabled`)}
          description={t(`${K}.image.enabledHint`)}
          value={image.enabled}
          onChange={(enabled) => patchImage({ enabled })}
        />
        {image.enabled && (
          <>
            <ChoiceRow
              label={t(`${K}.image.style`)}
              value={image.style}
              onChange={(style) => patchImage({ style })}
              options={WELCOME_IMAGE_STYLES.map((value) => ({ value, label: t(`${K}.image.styles.${value}`) }))}
            />
            <ChoiceRow
              label={t(`${K}.image.background`)}
              description={background === "avatar" ? t(`${K}.image.avatarHint`) : undefined}
              value={background}
              onChange={(next) => patch({ image: withBackground(image, next) })}
              options={BACKGROUNDS.map((value) => ({ value, label: t(`${K}.image.backgrounds.${value}`) }))}
            />
            {background === "color" && (
              <ColorRow
                label={t(`${K}.image.color`)}
                value={imageColor(image)}
                onChange={(hex) => hex && patchImage({ background_type: "color", background_color: hexToInt(hex) })}
                swatches={WELCOME_IMAGE_SWATCHES}
              />
            )}
            {background === "image" && (
              <ImageRow
                label={t(`${K}.image.picture`)}
                error={errors.picture}
                value={picture.url}
                accept={WELCOME_IMAGE_TYPES}
                wide
                crop={WELCOME_IMAGE_SIZE}
                onPick={picture.onPick}
                onRemove={picture.onRemove}
              />
            )}
            <TextRow
              label={t(`${K}.image.text`)}
              description={t(`${K}.image.textHint`)}
              value={image.text}
              onChange={(text) => patchImage({ text })}
              placeholder={t(`${K}.image.defaultText`)}
              maxLength={WELCOME_IMAGE_TEXT_MAX}
            />
          </>
        )}
      </Section>
    </SettingsPage>
  )
}
